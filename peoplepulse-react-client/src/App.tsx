import { useEffect, useState } from 'react';
import { RecruiterView } from './components/RecruiterView';
import { EmployeeView } from './components/EmployeeView';

type Tab = 'recruiter' | 'employee';

interface Health {
  database: string;
  rag: { mode: string; chunks: number };
  model: string;
}

const TABS: Array<{ id: Tab; label: string; hint: string }> = [
  { id: 'recruiter', label: 'Recruiter', hint: 'ATS screener' },
  { id: 'employee', label: 'Employee', hint: 'HR copilot' },
];

export default function App() {
  const [tab, setTab] = useState<Tab>('recruiter');
  const [health, setHealth] = useState<Health | null>(null);
  const [healthError, setHealthError] = useState(false);

  useEffect(() => {
    let cancelled = false;

    fetch('/api/health')
      .then((response) => (response.ok ? response.json() : Promise.reject(new Error('offline'))))
      .then((data: Health) => {
        if (!cancelled) setHealth(data);
      })
      .catch(() => {
        if (!cancelled) setHealthError(true);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-4 px-4 py-3 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 via-violet-500 to-fuchsia-500 text-sm font-bold text-white shadow-sm">
              PP
            </div>
            <div>
              <p className="text-sm font-semibold tracking-tight text-slate-900">PeoplePulse</p>
              <p className="text-[11px] text-slate-400">Autonomous HR operations</p>
            </div>
          </div>

          <nav
            aria-label="PeoplePulse workflows"
            className="order-3 flex w-full gap-1 rounded-xl bg-slate-100 p-1 sm:order-none sm:ml-6 sm:w-auto"
          >
            {TABS.map((item) => {
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={
                    active
                      ? 'flex-1 rounded-lg bg-white px-4 py-2 text-left shadow-sm ring-1 ring-slate-200 sm:flex-none'
                      : 'flex-1 rounded-lg px-4 py-2 text-left transition hover:bg-white/60 sm:flex-none'
                  }
                  aria-current={active ? 'page' : undefined}
                >
                  <span
                    className={
                      active
                        ? 'block text-sm font-semibold text-slate-900'
                        : 'block text-sm font-medium text-slate-500'
                    }
                  >
                    {item.label}
                  </span>
                  <span className="block text-[10px] text-slate-400">{item.hint}</span>
                </button>
              );
            })}
          </nav>

          <div className="ml-auto flex items-center gap-2">
            {health ? (
              <div className="flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-[10px] text-slate-500">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                <span className="font-medium text-slate-600">
                  {health.rag.mode === 'semantic' ? 'Semantic RAG' : 'Lexical RAG'}
                </span>
                <span className="text-slate-300">·</span>
                <span className="font-mono">{health.rag.chunks} chunks</span>
                <span className="text-slate-300">·</span>
                <span className="hidden font-mono sm:inline">{health.model}</span>
              </div>
            ) : healthError ? (
              <div className="flex items-center gap-2 rounded-full border border-rose-200 bg-rose-50 px-3 py-1.5 text-[10px] font-medium text-rose-600">
                <span className="h-1.5 w-1.5 rounded-full bg-rose-500" />
                API offline
              </div>
            ) : (
              <div className="h-7 w-40 animate-pulse rounded-full bg-slate-100" />
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-indigo-500">
              {tab === 'recruiter' ? 'Intelligent ATS screener' : 'Employee self-service agent'}
            </p>
            <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">
              {tab === 'recruiter'
                ? 'Screen candidates on evidence, not keywords'
                : 'Ask HR. See the policy and the tools behind the answer.'}
            </h1>
            <p className="mt-1 max-w-2xl text-sm leading-6 text-slate-500">
              {tab === 'recruiter'
                ? 'A deterministic PII stripper runs before Gemini evaluates the resume. Shortlisted candidates trigger an autonomous interview invite.'
                : 'A bounded five-step agent retrieves policy chunks, checks live balances in MongoDB, enforces leave rules, and escalates sensitive matters.'}
            </p>
          </div>
          <div className="flex items-center gap-2 text-[11px] text-slate-400">
            <span className="rounded-full bg-white px-3 py-1.5 ring-1 ring-inset ring-slate-200">
              Gemini + MongoDB
            </span>
            <span className="rounded-full bg-white px-3 py-1.5 ring-1 ring-inset ring-slate-200">
              Single-line JSON traces
            </span>
          </div>
        </div>

        {tab === 'recruiter' ? <RecruiterView /> : <EmployeeView />}
      </main>

      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-4 py-4 text-[11px] text-slate-400 sm:px-6 lg:px-8">
          <span>PeoplePulse prototype · Candidate screening + employee self-service</span>
          <span className="font-mono">MAX_STEPS=5 · Zod validated · PII stripped</span>
        </div>
      </footer>
    </div>
  );
}
