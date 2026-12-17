# PROJECT_STATUS — PeoplePulse

_Last updated: 2026-12-17_

## 1. Overview and requirements

PeoplePulse is a prototype HR operations platform with two AI workflows and a two-tab React client.

**Workflow A — candidate screening.** Accept a job description, resume text, and candidate email. Strip PII deterministically before the model sees anything. Produce Zod-validated structured output: step-by-step reasoning, 0–100 match score, matched skills with evidence, missing must-haves, exactly 3 interview questions, and a decision. On `SHORTLIST`, autonomously draft a pending interview invite.

**Workflow B — employee HR copilot.** Answer leave and policy questions using RAG over company policy documents and live employee data in MongoDB. Enforce leave rules deterministically. Use a bounded tool-calling agent (5 steps) with citations and a tool trace. Escalate sensitive matters (compensation, harassment, discrimination, discipline, policy exceptions) to a human HR partner. Pre-route sensitive intent deterministically before retrieval.

**Policy rules encoded**

| Rule | Source |
| --- | --- |
| CL capped at 2 consecutive days per request | `DOC-LEAVE` |
| EL longer than 3 days requires 7 days' advance notice | `DOC-LEAVE` |
| Employees on probation cannot take EL | `DOC-LEAVE` |
| Cannot request more days than the available balance | balance guardrail |
| Remote work > 5 consecutive days needs Department Head approval | `DOC-HYBRID` |
| Outstation interview travel reimbursed up to ₹8,000 with GST invoices | `DOC-TRAVEL` |

## 2. Technology stack

- **Backend:** Node 22, Express 5, TypeScript (NodeNext ESM), Mongoose 9, Zod 4, `@google/genai` 3.10.
- **AI:** `gemini-3.5-flash-lite` (structured output + function calling); `Xenova/all-MiniLM-L6-v2` via `@huggingface/transformers` 4 for 384-dim embeddings (ONNX, local, no Python sidecar).
- **Database:** MongoDB Atlas, database `peoplepulse`.
- **Frontend:** React 19, Vite 8, Tailwind CSS 3.4, TypeScript. No state library or component kit.
- **Testing:** Vitest 5 (unit), Supertest installed, custom live eval script.

## 3. Architecture

```
peoplepulse-express-server/src
├─ app.ts / server.ts            Express wiring, startup, graceful shutdown
├─ config/                       env (Zod), Mongo connection
├─ middleware/                   requestTrace (traceId + finish-hook logs), errorHandler (AppError)
├─ routes/                       screening.ts, hrCopilot.ts
├─ schemas/                      Zod request/response/tool contracts
├─ models/                       Employee, PolicyChunk, InterviewInvite,
│                                LeaveRequest, Escalation
├─ data/mockHrData.ts            Seed employees + 3 policy docs
├─ services/
│  ├─ gemini.ts                  Structured/text generation, retry, usage
│  ├─ embeddings.ts              Lazy ONNX pipeline, mean pooling, normalize
│  ├─ ragScoring.ts              Chunking, cosine, lexical scoring
│  ├─ rag.ts                     Embedding persistence, top-k search, fallback
│  ├─ seed.ts                    Idempotent upserts
│  └─ leavePolicy.ts             Deterministic leave validation
├─ tools/                        searchHrPolicies, getEmployeeLeaveBalance,
│                                applyLeaveRequest, escalateToHrPartner,
│                                draftInterviewInvite, registry (index.ts)
├─ workflows/
│  ├─ screening/                 stripPII, prompt, screeningService
│  └─ hrCopilot/                 sensitiveIntent, prompt, agentLoop
└─ scripts/                      seed.ts, evalScenarios.ts
```

```
peoplepulse-react-client/src
├─ App.tsx                       Header, tab switch, health pill
├─ services/api.ts               Typed fetch envelope + ApiError
└─ components/
   ├─ RecruiterView.tsx          JD/resume form, samples, loading/error states
   ├─ ScoreCard.tsx              Score ring, chips, questions, invite panel
   ├─ EmployeeView.tsx           Employee switcher, chat, quick prompts
   ├─ CitationList.tsx           Policy citations with relevance
   └─ ToolTrace.tsx              Step-by-step tool orchestration trace
```

## 4. Implemented features

**Backend**

- `POST /api/screen-candidate`: PII stripping, Gemini structured JSON with `responseSchema`, Zod validation with one repair attempt, decision derived from score, autonomous invite on SHORTLIST.
- `POST /api/hr-copilot`: deterministic sensitive pre-router, 5-step function-calling loop, four tools, citations, tool trace, escalation.
- `GET /api/health`: DB status, RAG mode/chunk count, model, step ceiling.
- Atomic leave application: validation, balance check, `$inc` decrement with `$gte` filter and probation filter, `APPLIED`/`REJECTED` audit rows.
- RAG: chunking, embedding persistence with model-version check, cosine top-2, lexical fallback if ONNX fails.
- Request validation, centralized errors (`AppError`, plus `400 INVALID_JSON` / `413 PAYLOAD_TOO_LARGE` for body-parser failures), CORS allowlist.
- Observability: `requestTrace` mounted before CORS/JSON parsing assigns `traceId` and `x-trace-id`, and emits exactly one single-line JSON completion log per request from the `finish` event (covers health, 404, validation errors, malformed JSON, and workflow calls). Telemetry (`workflow`, tokens, `toolsInvoked`, `errorCode`) is stashed in `res.locals` by routes/handlers; routes do not log directly.
- Graceful shutdown; idempotent seeding; `seed:reset`; live scenario evaluation script.
- Production single-service deployment: `src/app.ts` serves the built React client from `../../peoplepulse-react-client/dist` when it exists (with SPA fallback for non-`/api` GET routes), and CORS automatically allows same-origin requests in addition to the `CLIENT_ORIGIN` allowlist. Root `render.yaml` Blueprint deploys one free Render Web Service; `.node-version` pins Node 22.12.0.
- Embedding pipeline resets its cached promise after a failed load so later requests can retry the model download instead of permanently falling back to lexical retrieval.

**Frontend**

- Two-tab SaaS layout, responsive, Tailwind design system.
- Recruiter tab: sample loaders (strong fit, keyword stuffing), client validation, skeletons, score ring, verified/missing skill chips, 3 questions, collapsible evidence trail, invite success panel.
- Employee tab: EMP-101/EMP-102 switcher, live balances/probation badge, chat with typing state, quick prompts, escalation banner, citations, expandable tool trace, per-response latency/tokens/trace.
- Header health pill reflects semantic/lexical RAG and model; offline state handled.

**Tests**

- 33 unit tests across 5 files: PII stripping, leave policy, sensitive intent, Zod schemas/decision/role extraction, chunking/cosine/lexical scoring.
- Live eval: 5 scenarios, all passing (see §8). Assertions mirror the assignment's expected behavior exactly (invite persisted; evidence gap in reasoning; RAG + balance + no `applyLeaveRequest` for probation EL; `applyLeaveRequest` invoked, blocked, and 2 CL + 1 EL recommended; zero citations/tokens and direct escalation for salary discrepancy).

## 5. Pending features

Nothing from the assignment is outstanding. Optional hardening:

1. Rotate the Gemini key and Mongo credentials exposed in chat; use a secret manager.
2. Authentication/RBAC and server-derived `employeeId`.
3. Atlas Vector Search (`$vectorSearch`) once the policy corpus grows.
4. Background sending for invites and escalations (email/Slack, idempotent).
5. Persist chat sessions and add prompt-regression fixtures.

## 6. Database schemas

**employees**

| Field | Type | Notes |
| --- | --- | --- |
| `employeeId` | string | unique, indexed, `EMP-###` |
| `name` | string | required |
| `role` | string | required |
| `department` | string | required |
| `onProbation` | boolean | required, default false |
| `leaveBalance.CL` / `.EL` | number | min 0 |
| timestamps | | |

**policychunks**

| Field | Type | Notes |
| --- | --- | --- |
| `docId` | string | indexed (`DOC-LEAVE`, `DOC-HYBRID`, `DOC-TRAVEL`) |
| `title` | string | required |
| `chunkIndex` | number | unique with `docId` |
| `content` | string | required |
| `embedding` | number[] | 384-dim, default `[]` |
| `embeddingModel` | string | model version guard |

**interviewinvites**: `inviteId` (unique), `candidateEmail`, `roleTitle`, `suggestedQuestions` (3), `matchScore` (0–100), `status` (`PENDING|SENT|CANCELLED`).

**leaverequests**: `employeeId` (indexed), `leaveType` (`CL|EL`), `days` (min 1), `startDate` (YYYY-MM-DD), `status` (`APPLIED|REJECTED`), `reason`.

**escalations**: `escalationId` (unique), `employeeId` (indexed), `topic`, `summary`, `status` (`OPEN|ACKNOWLEDGED|CLOSED`).

Seed: `EMP-101` Aarav Sharma (confirmed, CL 3 / EL 10), `EMP-102` Meera Nair (probation, CL 2 / EL 0).

## 7. API endpoints

All responses use `{ success, data }` / `{ success: false, error: { code, message, details? } }`.

| Method | Path | Body | Success |
| --- | --- | --- | --- |
| POST | `/api/screen-candidate` | `jobDescription` 30–12000, `resumeText` 30–20000, `candidateEmail` | `evaluation`, `invite`, `meta` |
| POST | `/api/hr-copilot` | `employeeId` (`EMP-###`), `message` 2–4000 | `answer`, `citations`, `toolTrace`, `escalated`, `employee`, `meta` |
| GET | `/api/health` | — | `status`, `database`, `rag`, `model`, `maxAgentSteps` |

Meta fields: screening — `traceId`, `latencyMs`, `promptTokens`, `completionTokens`, `toolsInvoked`, `modelAttempts`, `piiSanitized`; copilot — same core plus `steps`, `preRouted`.

Errors: `400 VALIDATION_ERROR` / `INVALID_JSON`, `404 EMPLOYEE_NOT_FOUND`/`NOT_FOUND`, `413 PAYLOAD_TOO_LARGE`, `429 LLM_RATE_LIMITED`, `502 LLM_REQUEST_FAILED`/`LLM_INVALID_OUTPUT`, `500 INTERNAL_ERROR`.

Every response carries `x-trace-id`, equal to `meta.traceId` on workflow responses and to `traceId` in the completion log line. Log fields: `traceId`, `workflow` (`screen-candidate` | `hr-copilot` | `health` | `not-found` | `http`), `method`, `path`, `statusCode`, `latencyMs`, `promptTokens`, `completionTokens`, `toolsInvoked`, `status`, optional `errorCode`.

## 8. Verification results

- `npm run typecheck` (server and client): clean.
- `npm test`: **33 passed / 5 files**.
- `npm run eval`: **5/5 passed, ~33 s** after tightening assertions.
  - Strong candidate: SHORTLIST (80), invite persisted as `PENDING`.
  - Keyword stuffing: REJECT (0), reasoning exposes missing evidence, no invite.
  - Probation EL (EMP-102): `getEmployeeLeaveBalance` + `searchHrPolicies`, `DOC-LEAVE` cited, `applyLeaveRequest` never called, 2 steps, balance unchanged.
  - 3-day CL (EMP-101): `applyLeaveRequest` invoked and returned `POLICY_VIOLATION`, answer recommends 2 CL + 1 EL, balance unchanged, 3 steps.
  - Salary discrepancy: pre-routed escalation in 1 step, 0 tokens, no citations, `ESC-…` persisted.
- HTTP smoke tests: health, hybrid-policy copilot answer with `DOC-HYBRID` citations, screening (85/SHORTLIST), `400` validation envelope, `404` route envelope.
- Trace verification (Supertest in-process against `src/app.ts`):
  - `GET /api/health` → `workflow: "health"`, 200, `status: "success"`.
  - `GET /api/nope` → `workflow: "not-found"`, 404, `errorCode: "NOT_FOUND"`.
  - Zod-invalid `POST /api/hr-copilot` → `workflow: "hr-copilot"`, 400, `errorCode: "VALIDATION_ERROR"`.
  - Malformed JSON → `workflow: "http"`, 400, `errorCode: "INVALID_JSON"`.
  - Pre-routed escalation → 200, `toolsInvoked: ["escalateToHrPartner"]`, log `traceId` equals `meta.traceId` and `x-trace-id`.
- Client production build: ~254 kB JS / 20 kB CSS.
- Production single-service smoke test (exact Render build commands under `NODE_ENV=production`, built server with `PORT=5055`, `CLIENT_ORIGIN=*`):
  - `GET /` and `GET /assets/*.js` serve the built client; `GET /employee/EMP-101` returns `index.html` (SPA fallback).
  - `GET /api/does-not-exist` → JSON `404 NOT_FOUND` (API routes never fall through to the SPA).
  - `GET /api/health` → `status: "ok"`, `database: "connected"`, `rag.mode: "semantic"`, `chunks: 6`.
  - `POST /api/hr-copilot` Zod-invalid → `400 VALIDATION_ERROR`; salary discrepancy → `200 escalated: true`, `toolsInvoked: ["escalateToHrPartner"]`, 1 step.
  - Every response logged one trace line with `x-trace-id` present.

## 9. Commands

```powershell
# Server
cd peoplepulse-express-server
npm install
npm run dev            # tsx watch
npm run build          # tsc → dist
npm start              # node dist/server.js
npm run seed           # upsert seed data, embed missing chunks
npm run seed:reset     # wipe employees + policy chunks, re-seed, re-embed
npm test               # Vitest unit suite
npm run eval           # live 5-scenario evaluation (--verbose for payloads)
npm run typecheck

# Client
cd peoplepulse-react-client
npm install
npm run dev            # http://localhost:5173
npm run build          # typecheck + vite build
npm run typecheck

# Production locally (Express serves API + built client on one port)
cd peoplepulse-react-client; npm run build
cd ../peoplepulse-express-server; npm run build; npm start   # http://localhost:5000
```

## 9b. Deployment (Render)

- Blueprint file: `render.yaml` (root). One free Node Web Service named `peoplepulse`, region `oregon`, health check `/api/health`.
- Build: `cd peoplepulse-react-client && npm ci --include=dev && npm run build && cd ../peoplepulse-express-server && npm ci --include=dev && npm run build`.
- Start: `cd peoplepulse-express-server && npm start` (Express serves `peoplepulse-react-client/dist` on the same origin).
- Required secret env vars (`sync: false`, entered during Blueprint creation): `GEMINI_API_KEY`, `MONGODB_URI`.
- Blueprint env vars: `NODE_ENV=production`, `CLIENT_ORIGIN=*`, `GEMINI_MODEL=gemini-3.5-flash-lite`, `MONGODB_DB_NAME=peoplepulse`, `EMBEDDING_MODEL=Xenova/all-MiniLM-L6-v2`, `EMBEDDING_CACHE_DIR=.cache/transformers`, `MAX_AGENT_STEPS=5`. Node version pinned to `22.12.0` via root `.node-version`, plus `"engines": { "node": ">=22.12.0" }` in both `package.json` files.
- The client needs no env vars for this deployment (`VITE_API_BASE_URL` is optional and only for split deployments; see `peoplepulse-react-client/.env.example`).
- Atlas must allow `0.0.0.0/0` for Render's dynamic egress IPs.
- Deploy flow: push to GitHub → Render Dashboard → New + → Blueprint → select repo → enter secrets → Apply. Full steps in `README.md` §1b.

## 10. Known bugs and limitations

- No authentication; `employeeId` is client-supplied. Not production-safe as-is.
- Live eval depends on Gemini, so free-text wording and step counts vary run to run; assertions target invariants.
- `applyLeaveRequest` may be called with a future date relative to real "today"; the notice rule uses UTC day difference. Tests pin a fixed date.
- RAG uses in-process cosine over all chunks (fine for 6 chunks). Not yet Atlas Vector Search.
- Lexical fallback is a resilience path, not equivalent quality; `/api/health` exposes which mode is active.
- PII stripping is regex/heuristic and tuned to the assignment's categories; it is a mitigation, not a guarantee.
- Invites are persisted only; no email/calendar integration. Escalations create records only; no notifications.
- Chat history is client-side; the API is stateless per request.
- Client dev server proxies `/api` to `:5000`; in production Express serves the built client (`peoplepulse-react-client/dist`) so the app deploys as a single Render Web Service.
- `.env` holds live credentials. The Gemini key and Mongo URI appeared in chat during setup — **rotate them**. `.env` is git-ignored and must never be committed; set secrets in Render's environment instead.
- Render free plan: service sleeps after 15 min inactivity (~30–60 s cold start); `.cache/transformers` is ephemeral, so the ONNX model may be re-downloaded after restarts or the RAG request falls back to lexical mode.

## 11. Important implementation decisions

1. **`gemini-3.5-flash-lite` instead of `gemini-2.5-flash`.** The latter returns `404 ... no longer available to new users`. Flash Lite is verified working and keeps latency/cost low; `gemini-3.5-flash` is a drop-in upgrade.
2. **Preserve raw model parts when replaying function calls.** Gemini 3.x requires `thought_signature`; reconstructing `{ functionCall }` objects triggers `400 INVALID_ARGUMENT`. `agentLoop.ts` pushes `response.candidates[0].content` verbatim.
3. **Decision derived from score.** `deriveDecision` overrides the model's `decision`, guaranteeing the 75/50 bands.
4. **Guardrails in tools, not prompts.** Validation and atomic Mongo updates enforce policy; the LLM only explains outcomes. Probation + EL removes `applyLeaveRequest` from the declarations so it cannot be called.
5. **Sensitive pre-routing before retrieval.** Zero-token, deterministic, auditable; avoids the model deciding whether harassment "needs" policy search.
6. **Embeddings in Node, vectors in Mongo.** Avoids a Python sidecar for local ONNX inference; stored vectors are Atlas-compatible later. Lexical fallback keeps the API up if the model cannot load.
7. **Zod at every boundary.** Request bodies, model JSON, and tool arguments are validated; a single repair attempt handles occasional malformed model JSON.
8. **Traces as single-line JSON, emitted from a response `finish` hook.** `requestTrace` is mounted before CORS and `express.json`, so every request gets an `x-trace-id` and exactly one log line at completion — including health checks, 404s, CORS rejections, Zod failures, and malformed JSON. Routes only record telemetry (`setTraceTelemetry`) instead of logging directly; the error handler records `errorCode` and logs unexpected 500s with `logServerError`. This avoids duplicate or missing logs and gives a per-request `statusCode` without an APM dependency.
