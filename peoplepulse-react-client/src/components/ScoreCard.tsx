import type { ScreeningEvaluation, ScreeningInvite, WorkflowMeta } from '../services/api';

const decisionStyles = {
  SHORTLIST: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  HOLD: 'bg-amber-50 text-amber-700 ring-amber-200',
  REJECT: 'bg-rose-50 text-rose-700 ring-rose-200',
} as const;

const ringStyles = {
  SHORTLIST: '#059669',
  HOLD: '#d97706',
  REJECT: '#e11d48',
} as const;

function ScoreRing({ score, decision }: { score: number; decision: ScreeningEvaluation['decision'] }) {
  const radius = 52;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (Math.max(0, Math.min(100, score)) / 100) * circumference;

  return (
    <div className="relative h-36 w-36 shrink-0">
      <svg viewBox="0 0 128 128" className="h-36 w-36 -rotate-90" aria-hidden="true">
        <circle cx="64" cy="64" r={radius} fill="none" stroke="#e2e8f0" strokeWidth="10" />
        <circle
          cx="64"
          cy="64"
          r={radius}
          fill="none"
          stroke={ringStyles[decision]}
          strokeWidth="10"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-4xl font-semibold tracking-tight text-slate-900">{score}</span>
        <span className="text-[11px] font-medium uppercase tracking-[0.18em] text-slate-400">match</span>
      </div>
    </div>
  );
}

function SkillChips({
  items,
  tone,
  emptyLabel,
}: {
  items: string[];
  tone: 'positive' | 'negative';
  emptyLabel: string;
}) {
  if (!items.length) {
    return <p className="text-sm text-slate-400">{emptyLabel}</p>;
  }

  return (
    <div className="flex flex-wrap gap-2">
      {items.map((item) => (
        <span
          key={item}
          className={
            tone === 'positive'
              ? 'rounded-full bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-700 ring-1 ring-inset ring-emerald-100'
              : 'rounded-full bg-rose-50 px-3 py-1 text-xs font-medium text-rose-700 ring-1 ring-inset ring-rose-100'
          }
        >
          {item}
        </span>
      ))}
    </div>
  );
}

export function ScoreCard({
  evaluation,
  invite,
  meta,
}: {
  evaluation: ScreeningEvaluation;
  invite: ScreeningInvite | null;
  meta: WorkflowMeta;
}) {
  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-card">
        <div className="flex flex-col gap-6 sm:flex-row sm:items-center">
          <ScoreRing score={evaluation.matchScore} decision={evaluation.decision} />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`rounded-full px-3 py-1 text-xs font-semibold uppercase tracking-[0.14em] ring-1 ring-inset ${decisionStyles[evaluation.decision]}`}
              >
                {evaluation.decision}
              </span>
              {invite ? (
                <span className="rounded-full bg-indigo-50 px-3 py-1 text-xs font-medium text-indigo-700 ring-1 ring-inset ring-indigo-100">
                  Invite drafted
                </span>
              ) : null}
            </div>
            <h3 className="mt-3 text-lg font-semibold tracking-tight text-slate-900">
              Evidence-based evaluation
            </h3>
            <p className="mt-1 text-sm leading-6 text-slate-500">
              PII was stripped before the model saw the resume. Skills are only counted when the
              resume contains verifiable project or role evidence.
            </p>
            <div className="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-400">
              <span>{(meta.latencyMs / 1000).toFixed(1)}s</span>
              <span>{meta.promptTokens + meta.completionTokens} tokens</span>
              <span>{meta.toolsInvoked.length} tool action(s)</span>
              <span className="font-mono">trace {meta.traceId.slice(0, 8)}</span>
            </div>
          </div>
        </div>
      </div>

      <div className="grid gap-5 md:grid-cols-2">
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card">
          <h4 className="text-sm font-semibold text-slate-900">Matched skills</h4>
          <p className="mt-1 text-xs text-slate-400">Verified in the candidate&apos;s experience.</p>
          <div className="mt-4">
            <SkillChips
              items={evaluation.matchedSkills}
              tone="positive"
              emptyLabel="No must-have skills were verified."
            />
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card">
          <h4 className="text-sm font-semibold text-slate-900">Missing must-haves</h4>
          <p className="mt-1 text-xs text-slate-400">Absent or not supported by evidence.</p>
          <div className="mt-4">
            <SkillChips
              items={evaluation.missingMustHaves}
              tone="negative"
              emptyLabel="No gaps identified."
            />
          </div>
        </section>
      </div>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h4 className="text-sm font-semibold text-slate-900">Targeted interview questions</h4>
            <p className="mt-1 text-xs text-slate-400">Exactly 3 probes built from the gap analysis.</p>
          </div>
          <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-500">
            3 questions
          </span>
        </div>
        <ol className="mt-4 space-y-3">
          {evaluation.interviewQuestions.map((question, index) => (
            <li key={question} className="flex gap-3 rounded-xl bg-slate-50 p-3">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white text-xs font-semibold text-indigo-600 ring-1 ring-inset ring-slate-200">
                {index + 1}
              </span>
              <p className="text-sm leading-6 text-slate-700">{question}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card">
        <details>
          <summary className="cursor-pointer list-none text-sm font-semibold text-slate-900 marker:hidden">
            <span className="inline-flex items-center gap-2">
              <span className="text-slate-400">▸</span> View evidence trail
            </span>
          </summary>
          <p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-slate-600">
            {evaluation.reasoningStepByStep}
          </p>
        </details>
      </section>

      {invite ? (
        <section className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h4 className="text-sm font-semibold text-emerald-900">Autonomous action completed</h4>
              <p className="mt-1 text-sm text-emerald-800">
                A pending interview invite was drafted for {invite.candidateEmail} for the role of{' '}
                <strong>{invite.roleTitle}</strong>.
              </p>
            </div>
            <span className="rounded-full bg-white px-3 py-1 text-xs font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-200">
              {invite.status}
            </span>
          </div>
          <div className="mt-3 rounded-xl bg-white/80 p-3 font-mono text-xs text-emerald-800 ring-1 ring-inset ring-emerald-100">
            inviteId: {invite.inviteId}
          </div>
        </section>
      ) : (
        <section className="rounded-2xl border border-slate-200 bg-slate-50 p-5">
          <h4 className="text-sm font-semibold text-slate-700">No invite drafted</h4>
          <p className="mt-1 text-sm text-slate-500">
            The autonomous invite action runs only when the decision is SHORTLIST.
          </p>
        </section>
      )}
    </div>
  );
}
