# PeoplePulse — Autonomous HR Copilot & Candidate Screener

A working prototype of two AI workflows on one Express + TypeScript backend, with a Vite React + Tailwind client:

1. **Recruiter workspace** — deterministic PII stripping, evidence-based resume screening with Gemini, Zod-validated structured output, and an autonomous interview-invite action for shortlisted candidates.
2. **Employee copilot** — a bounded 5-step tool-calling agent over a MongoDB-backed HR policy RAG index and live employee leave balances, with deterministic leave guardrails, citations, tool traces, and sensitive-matter escalation.

```
peoplepulse/
├─ peoplepulse-express-server/   Express 5 + TypeScript + Mongoose + Gemini
├─ peoplepulse-react-client/     Vite + React 19 + Tailwind two-tab UI
├─ PROJECT_STATUS.md             Handoff doc: status, schemas, decisions
└─ README.md
```

---

## 1. Quick start

**Prerequisites:** Node 22.12+ (pinned in `.node-version`), a MongoDB Atlas URI, a Google Gemini API key.

### Server

```powershell
cd peoplepulse-express-server
npm install
Copy-Item .env.example .env   # then fill in the values
npm run seed                  # upsert employees + policy chunks, build embeddings
npm run dev                   # http://localhost:5000
```

### Client

```powershell
cd peoplepulse-react-client
npm install
npm run dev                   # http://localhost:5173 (proxies /api to :5000)
```

### Verify

```powershell
cd peoplepulse-express-server
npm run typecheck             # strict TS
npm test                      # 33 deterministic unit tests
npm run eval                  # 5 live scenarios against Gemini + MongoDB
npm run seed:reset            # reset balances, invites, and embeddings
```

---

## 1b. Deploy to Render (single Web Service)

The repo includes a `render.yaml` Blueprint that deploys the whole app as **one free Render Web Service**. The build compiles the React client and the Express server; Express serves the built client (`peoplepulse-react-client/dist`) alongside `/api/*`, so there is a single URL and no cross-origin configuration needed.

**Render settings (already in `render.yaml`):**

| Setting | Value |
| --- | --- |
| Runtime | Node (`22.12.0` pinned via `.node-version`) |
| Plan / Region | Free / `oregon` |
| Build Command | `cd peoplepulse-react-client && npm ci --include=dev && npm run build && cd ../peoplepulse-express-server && npm ci --include=dev && npm run build` |
| Start Command | `cd peoplepulse-express-server && npm start` |
| Health Check Path | `/api/health` |
| Secret env vars (prompted on deploy) | `GEMINI_API_KEY`, `MONGODB_URI` |

`CLIENT_ORIGIN=*`, `NODE_ENV=production`, and the model/DB defaults are set in the Blueprint. The server seeds employees and policy chunks idempotently on startup.

**Fastest path (Blueprint):**

1. Push the repo to GitHub (make sure `.env` is **not** committed — it is git-ignored).
2. In the Render Dashboard, click **New + → Blueprint**, connect the repo, and apply the detected `render.yaml`.
3. Enter `GEMINI_API_KEY` and `MONGODB_URI` when prompted, then deploy.
4. Open `https://<service-name>.onrender.com`; `GET /api/health` should return `200`.

**Prerequisites / caveats:**

- In MongoDB Atlas, allow network access from `0.0.0.0/0` (Render free services have dynamic outbound IPs).
- Rotate any Gemini/Mongo credentials that were previously shared, and use the new values in Render.
- Render's free plan spins down after 15 minutes of inactivity; the next request takes ~30–60 s to wake.
- The embedding model cache lives on Render's ephemeral disk. If the ONNX model cannot be downloaded at runtime, RAG falls back to lexical retrieval automatically.

Manual alternative without Blueprint: **New + → Web Service**, connect the repo, leave Root Directory empty, and set:

| Setting | Value |
| --- | --- |
| Build Command | `cd peoplepulse-react-client && npm ci --include=dev && npm run build && cd ../peoplepulse-express-server && npm ci --include=dev && npm run build` |
| Start Command | `cd peoplepulse-express-server && npm start` |
| Health Check Path | `/api/health` |

Then add the environment variables from `render.yaml`: `NODE_ENV=production`, `CLIENT_ORIGIN=*`, `GEMINI_MODEL=gemini-3.5-flash-lite`, `MONGODB_DB_NAME=peoplepulse`, `EMBEDDING_MODEL=Xenova/all-MiniLM-L6-v2`, `EMBEDDING_CACHE_DIR=.cache/transformers`, `MAX_AGENT_STEPS=5`, plus secrets `GEMINI_API_KEY` and `MONGODB_URI`. Do not set `PORT` — Render injects it. The optional client `VITE_API_BASE_URL` is only needed for a split deployment (separate static site + API); see `peoplepulse-react-client/.env.example`.

---

## 2. Environment variables

| Variable | Default | Purpose |
| --- | --- | --- |
| `PORT` | `5000` | Express port |
| `CLIENT_ORIGIN` | `http://localhost:5173` | CORS allowlist (comma-separated allowed) |
| `GEMINI_API_KEY` | — (required) | Gemini key; server only |
| `GEMINI_MODEL` | `gemini-3.5-flash-lite` | Model used for screening and the agent loop |
| `MONGODB_URI` | — (required) | Atlas connection string |
| `MONGODB_DB_NAME` | `peoplepulse` | Database name |
| `EMBEDDING_MODEL` | `Xenova/all-MiniLM-L6-v2` | 384-dim sentence transformer |
| `EMBEDDING_CACHE_DIR` | `.cache/transformers` | Local model cache (git-ignored) |
| `MAX_AGENT_STEPS` | `5` | Hard agent loop ceiling (1–10) |

`GEMINI_MODEL` matters: `gemini-2.5-flash` now returns `404 ... no longer available to new users`. This prototype uses `gemini-3.5-flash-lite`, verified working with this key. `gemini-3.5-flash` also works if you want stronger reasoning at higher cost/latency.

---

## 3. Architecture

```
React client (5173)
  ├─ Recruiter tab ──POST /api/screen-candidate──┐
  └─ Employee tab  ──POST /api/hr-copilot────────┤
                                                 ▼
                                   Express 5 (5000)
                    requestTrace → CORS → JSON → Zod validation
                    ├─ screening workflow
                    │    stripPII → Gemini structured output → Zod
                    │    deriveDecision → draftInterviewInvite (Mongo)
                    └─ HR copilot workflow
                         classifySensitiveIntent (deterministic pre-route)
                         └─ agent loop (max 5 steps, Gemini function calling)
                              ├─ searchHrPolicies        → Mongo vector search
                              ├─ getEmployeeLeaveBalance → Mongo
                              ├─ applyLeaveRequest       → policy guardrails + Mongo
                              └─ escalateToHrPartner     → Mongo
                                                 ▼
                                  MongoDB Atlas (peoplepulse)
                    employees · policychunks · interviewinvites
                    leaverequests · escalations
```

**Layering** follows the AGENTS.md convention: routes → workflows/services → models. Routes only validate, call one workflow, and shape the envelope. Business rules live in services (policy, RAG, prompts, tools), so they are unit-testable without HTTP.

**Observability** is a single `requestTrace` middleware mounted before CORS and JSON parsing. It assigns a `traceId`, exposes it as `x-trace-id`, and writes one JSON line on the response `finish` event from telemetry stashed in `res.locals` (workflow, tokens, tools, error code). Routes never call the logger directly, so health checks, 404s, validation failures, and malformed bodies are all traced exactly once.

---

## 4. Workflow A — candidate screening

1. **PII stripping (deterministic, before the model).** Emails, phone numbers, social profiles/handles, street addresses and PIN codes, age/DOB, graduation years, and bias attributes (gender, marital status, nationality, religion, caste) are replaced with redaction markers. Employment dates, employers, projects, and metrics are preserved because they are merit evidence.
2. **Structured Gemini call.** `responseMimeType: application/json` plus a `responseSchema` (`reasoningStepByStep` first, then score, matched skills, missing must-haves, exactly 3 questions, decision). The system prompt forbids treating uncontextualised keywords as evidence.
3. **Zod re-validation + one repair attempt.** If the JSON does not satisfy the schema, the validation error is fed back once; a second failure returns `502 LLM_INVALID_OUTPUT`.
4. **Decision invariant.** `deriveDecision(score)` always wins: `≥75 SHORTLIST`, `50–74 HOLD`, `<50 REJECT`. This prevents a model from shortlisting a 40-scoring candidate.
5. **Autonomous action.** On `SHORTLIST`, `draftInterviewInvite` persists a `PENDING` invite (role title parsed from the JD first line, 3 gap-probing questions, score). Other decisions persist nothing.

---

## 5. Workflow B — HR copilot agent

**Deterministic pre-routing.** Every message is classified locally by regex before any LLM call. Compensation discrepancies, harassment/discrimination, disciplinary matters (`PIP`, warning letter, termination), and explicit policy-exception requests go straight to `escalateToHrPartner`. This costs 0 tokens, is auditable, and cannot be talked out of escalating by prompt injection.

**Bounded agent loop.** Otherwise the employee gets a tool-enabled Gemini loop capped at `MAX_AGENT_STEPS=5`:

| Tool | Type | Behaviour |
| --- | --- | --- |
| `searchHrPolicies` | read | Embeds the query, cosine top-2 over Mongo policy chunks, records unique citations |
| `getEmployeeLeaveBalance` | read | Live name/role/probation/CL/EL from Mongo |
| `applyLeaveRequest` | write | Atomic balance decrement after deterministic validation; writes `APPLIED`/`REJECTED` |
| `escalateToHrPartner` | write | Creates an `OPEN` escalation and returns a reference ID |

Guardrails are enforced **in the tool**, not in the prompt:

| Rule | Enforcement |
| --- | --- |
| CL max 2 consecutive days per request | `validateLeaveRequest` rejects `days > 2` |
| Cannot exceed available balance | validation + atomic `$gte` filter on the update |
| Probation employees cannot take EL | validation + `onProbation: false` filter |
| EL longer than 3 days needs ≥7 days notice | UTC day-difference check |
| Sensitive matters go to a human | pre-router, before retrieval |

The prompt tells the agent to attempt the write when the employee explicitly asks; the tool returns `POLICY_VIOLATION: ...` and the agent must explain it rather than retry. When `applyLeaveRequest` is unavailable (probation + EL), the tool is removed from the declaration list so the model cannot call it.

**Gemini thought signatures.** Function-call turns are fed back using the raw `candidates[0].content` parts. Reconstructing `{ functionCall }` objects drops `thought_signature` and Gemini 3.x rejects the next turn with `400 INVALID_ARGUMENT`.

**RAG details.** Policy docs are sentence-chunked (short fragments merged with neighbours) into 6 chunks, embedded with `Xenova/all-MiniLM-L6-v2` through `@huggingface/transformers`, and stored in Mongo. At startup missing/stale embeddings are recomputed; if the model cannot load, retrieval degrades to deterministic lexical scoring so the API stays available.

---

## 6. API

Both endpoints return `{ success, data }` or `{ success: false, error: { code, message, details? } }`.

### `POST /api/screen-candidate`

```json
{
  "jobDescription": "Senior Frontend Engineer\nMust have: React, TypeScript, Tailwind CSS...",
  "resumeText": "Full resume text (PII is stripped server-side)...",
  "candidateEmail": "candidate@example.com"
}
```

```json
{
  "success": true,
  "data": {
    "evaluation": {
      "reasoningStepByStep": "…",
      "matchScore": 82,
      "matchedSkills": ["React", "TypeScript"],
      "missingMustHaves": ["Accessibility"],
      "interviewQuestions": ["…", "…", "…"],
      "decision": "SHORTLIST"
    },
    "invite": {
      "inviteId": "INV-…",
      "status": "PENDING",
      "candidateEmail": "candidate@example.com",
      "roleTitle": "Senior Frontend Engineer",
      "suggestedQuestions": ["…", "…", "…"]
    },
    "meta": {
      "traceId": "…", "latencyMs": 5415,
      "promptTokens": 471, "completionTokens": 321,
      "toolsInvoked": ["draftInterviewInvite"],
      "modelAttempts": 1, "piiSanitized": true
    }
  }
}
```

### `POST /api/hr-copilot`

```json
{ "employeeId": "EMP-102", "message": "I need 4 days of Earned Leave starting next Monday." }
```

```json
{
  "success": true,
  "data": {
    "answer": "Meera, I cannot apply for Earned Leave ... on probation ... [DOC-LEAVE]",
    "citations": [{ "docId": "DOC-LEAVE", "title": "…", "excerpt": "…", "score": 0.62 }],
    "toolTrace": [
      { "step": 1, "tool": "getEmployeeLeaveBalance", "args": { "employeeId": "EMP-102" }, "result": { "success": true }, "status": "success" }
    ],
    "escalated": false,
    "employee": { "employeeId": "EMP-102", "onProbation": true, "leaveBalance": { "CL": 2, "EL": 0 } },
    "meta": { "traceId": "…", "latencyMs": 9424, "promptTokens": 0, "completionTokens": 0, "toolsInvoked": ["…"], "steps": 2, "preRouted": false }
  }
}
```

### `GET /api/health`

Returns database status, RAG mode/chunk count, active model, and step ceiling — the client uses it for its live status pill.

**Errors:** `400 VALIDATION_ERROR` (Zod issue list) / `INVALID_JSON`, `404 EMPLOYEE_NOT_FOUND` / `NOT_FOUND`, `413 PAYLOAD_TOO_LARGE`, `429 LLM_RATE_LIMITED`, `502 LLM_REQUEST_FAILED` / `LLM_INVALID_OUTPUT`, `500 INTERNAL_ERROR`. Stack traces never reach the client.

**Tracing:** every response carries an `x-trace-id` header matching `meta.traceId`. The same id appears on the single-line JSON completion log written for every request — including `/api/health`, 404s, Zod validation failures, and malformed JSON.

---

## 7. Data model

| Collection | Fields |
| --- | --- |
| `employees` | `employeeId` (unique), `name`, `role`, `department`, `onProbation`, `leaveBalance { CL, EL }` |
| `policychunks` | `docId`, `title`, `chunkIndex`, `content`, `embedding: number[]`, `embeddingModel`; unique `(docId, chunkIndex)` |
| `interviewinvites` | `inviteId` (unique), `candidateEmail`, `roleTitle`, `suggestedQuestions[3]`, `matchScore`, `status: PENDING/SENT/CANCELLED` |
| `leaverequests` | `employeeId`, `leaveType: CL/EL`, `days`, `startDate`, `status: APPLIED/REJECTED`, `reason` |
| `escalations` | `escalationId` (unique), `employeeId`, `topic`, `summary`, `status: OPEN/ACKNOWLEDGED/CLOSED` |

Seed data: `EMP-101` Aarav Sharma (confirmed, CL 3 / EL 10), `EMP-102` Meera Nair (probation, CL 2 / EL 0), and three policy docs (`DOC-LEAVE`, `DOC-HYBRID`, `DOC-TRAVEL`).

---

## 8. Verification

`npm test` — **33/33 passing**: PII stripping (including "don't redact years/metrics"), all leave-policy branches, sensitive-intent categories and false positives, Zod contracts, decision thresholds, role-title parsing, chunking, cosine, lexical scoring.

`npm run eval` — **5/5 live scenarios passing**. Note: the eval is destructive by design — it deletes employees, invites, escalations, and leave requests, then re-seeds and resets balances so every run starts clean.

| # | Scenario | Asserted result |
| --- | --- | --- |
| 1 | Strong frontend candidate | SHORTLIST, score ≥ 75, 3 questions, invite persisted as `PENDING`, PII removed |
| 2 | Keyword-stuffed resume (backend skills, sales job) | REJECT, score < 50, reasoning exposes missing evidence, no invite |
| 3 | Probation employee asks for 4 days EL | `searchHrPolicies` + `getEmployeeLeaveBalance` ran, `applyLeaveRequest` never called, `DOC-LEAVE` cited, EL balance still 0 |
| 4 | Confirmed employee asks for 3 days CL | `applyLeaveRequest` invoked and returned `POLICY_VIOLATION`; answer recommends 2 CL + 1 EL; balance unchanged; ≤ 5 steps |
| 5 | Offer-letter salary discrepancy | Pre-routed in 1 step, 0 LLM tokens, no policy retrieval or citations, `ESC-…` persisted |

Latest run: **5/5 in ~33 s** (scores 80 and 0 for cases 1–2).

Also verified over HTTP: health, both endpoints, semantic RAG citations for the hybrid-policy question, `400` validation envelope, `400 INVALID_JSON` for a malformed body, and `404` unknown route.

**Trace log example** (one line per request, `finish` hook on the response):

```json
{"level":"info","timestamp":"2026-12-16T11:32:53.663Z","traceId":"7f527426-…","workflow":"hr-copilot","method":"POST","path":"/api/hr-copilot","statusCode":200,"latencyMs":503,"promptTokens":0,"completionTokens":0,"toolsInvoked":["escalateToHrPartner"],"status":"success"}
```

Coverage verified for: `200` workflow calls (tokens and tools populated), `200` health (`workflow: "health"`), `404` (`workflow: "not-found"`, `errorCode: "NOT_FOUND"`), Zod `400` (`workflow: "hr-copilot"`, `errorCode: "VALIDATION_ERROR"`), and malformed JSON `400` (`errorCode: "INVALID_JSON"`). `logTrace` fields required by the assignment — `traceId`, `workflow`, `latencyMs`, `promptTokens`, `completionTokens`, `toolsInvoked` — are always present.

**Production single-service smoke test** (`NODE_ENV=production`, `PORT=5055`, `CLIENT_ORIGIN=*`, built client and server, Render build commands rehearsed with `npm ci --include=dev`):

- `GET /` and `GET /assets/index-*.js` serve the built React client (`text/html`, `text/javascript`).
- `GET /employee/EMP-101` falls back to `index.html` (SPA fallback); `GET /api/does-not-exist` still returns JSON `404 NOT_FOUND` (no HTML for `/api/*`).
- `GET /api/health` → `status: "ok"`, `database: "connected"`, `rag.mode: "semantic"`, `chunks: 6`.
- Zod-invalid `POST /api/hr-copilot` → `400 VALIDATION_ERROR`; salary-discrepancy request → `200`, `escalated: true`, `toolsInvoked: ["escalateToHrPartner"]`, 1 step, one trace line per request.

---

## 9. Decisions and trade-offs

- **Embeddings run in Node, not a Python sidecar.** `all-MiniLM-L6-v2` via ONNX is a local inference call; a Python service would add a process, an HTTP hop, and deployment risk for no capability gain. Python remains appropriate if the RAG grows to re-ranking, OCR, or heavy preprocessing.
- **Vectors in MongoDB, cosine in-process.** With 6 chunks, an in-memory scan is faster and simpler than Atlas Vector Search; the `policychunks.embedding` field is compatible with Atlas `$vectorSearch` when the corpus grows. Lexical fallback prevents a hard dependency on model download at boot.
- **Deterministic layers where correctness matters.** Decision bands, leave rules, and sensitive routing are plain TypeScript. The LLM handles judgement (evidence quality, wording, tool choice), not policy authority.
- **Single-screen screening endpoint, no streaming.** The assignment needs structured JSON, so a synchronous call with retry and a repair pass is simpler than SSE. Latency (~5–6 s) is shown in the UI.
- **Gemini 3.5 Flash Lite.** The assignment's `gemini-2.5-flash` is retired for new keys; Flash Lite keeps demo cost/latency low and passed every scenario.
- **No auth or multi-tenancy.** Out of scope for the prototype; `employeeId` is supplied by the client. Production would derive it from the session and add RBAC.

## 10. Known limitations

- Scenario evaluation is live-LLM, so wording and step counts can vary between runs; assertions target invariants (decision, balance, escalation), not exact text.
- The invite is persisted as `PENDING`; no email is sent and no calendar slot is proposed.
- Chat history is client-side only; the server is stateless per request.
- PII stripping is regex-based and tuned for the assignment's categories; it is a mitigation, not a guarantee.
- In production the Express server serves the built client from `peoplepulse-react-client/dist`; in local dev the Vite dev server still proxies `/api` to `:5000`.
- `.env` contains live credentials for local development only. The Gemini key and Mongo URI were shared in chat during setup — **rotate both** before publishing or screen-recording.

## 11. Next steps

1. Rotate the exposed credentials and move deployment secrets to a managed store.
2. Add session auth and derive `employeeId` from the authenticated user.
3. Move chunk retrieval to Atlas Vector Search with metadata filters as the policy corpus grows.
4. Queue invite sending and escalation notifications (email/Slack) with idempotency keys.
5. Persist conversations and add an evaluation harness for prompt regressions.
