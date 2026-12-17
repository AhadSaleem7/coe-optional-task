import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  ApiError,
  askHrCopilot,
  type Citation,
  type EmployeeInfo,
  type ToolTraceEntry,
  type WorkflowMeta,
} from '../services/api';
import { CitationList } from './CitationList';
import { ToolTrace } from './ToolTrace';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  citations?: Citation[];
  toolTrace?: ToolTraceEntry[];
  escalated?: boolean;
  meta?: WorkflowMeta;
}

const INITIAL_PROFILES: Record<string, EmployeeInfo> = {
  'EMP-101': {
    employeeId: 'EMP-101',
    name: 'Aarav Sharma',
    role: 'Frontend Engineer',
    department: 'Engineering',
    onProbation: false,
    leaveBalance: { CL: 3, EL: 10 },
  },
  'EMP-102': {
    employeeId: 'EMP-102',
    name: 'Meera Nair',
    role: 'Product Analyst',
    department: 'Product',
    onProbation: true,
    leaveBalance: { CL: 2, EL: 0 },
  },
};

const QUICK_PROMPTS: Record<string, string[]> = {
  'EMP-101': [
    'How many casual leaves do I have left?',
    'I want to take 3 consecutive days of Casual Leave starting next Monday.',
    'I want to raise an inquiry into an offer letter salary discrepancy.',
  ],
  'EMP-102': [
    'I need 4 days of Earned Leave starting next Monday.',
    'Can I take 2 days of Casual Leave?',
    'What is the hybrid work policy for the Gurgaon office?',
  ],
};

function greeting(profile: EmployeeInfo): ChatMessage {
  const firstName = profile.name.split(' ')[0];
  return {
    id: crypto.randomUUID(),
    role: 'assistant',
    content: `Hi ${firstName} — I'm PeoplePulse, your HR self-service copilot. Ask me about leave balances, leave policy, hybrid work, travel reimbursement, or a sensitive people matter. I'll show you the policies and tools I used.`,
  };
}

function initials(name: string): string {
  return name
    .split(' ')
    .map((part) => part[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();
}

function TypingBubble() {
  return (
    <div className="flex items-start gap-2">
      <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-900 text-[10px] font-semibold text-white">
        PP
      </div>
      <div className="rounded-2xl rounded-tl-md border border-slate-200 bg-white px-4 py-3 shadow-sm">
        <div className="flex items-center gap-1.5">
          <span className="typing-dot h-1.5 w-1.5 rounded-full bg-slate-400" />
          <span className="typing-dot h-1.5 w-1.5 rounded-full bg-slate-400" />
          <span className="typing-dot h-1.5 w-1.5 rounded-full bg-slate-400" />
        </div>
      </div>
    </div>
  );
}

function MessageBubble({ message }: { message: ChatMessage }) {
  if (message.role === 'user') {
    return (
      <div className="flex justify-end">
        <div className="max-w-[85%] rounded-2xl rounded-tr-md bg-indigo-600 px-4 py-3 text-sm leading-6 text-white shadow-sm">
          <p className="whitespace-pre-wrap">{message.content}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex items-start gap-2">
      <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-900 text-[10px] font-semibold text-white">
        PP
      </div>
      <div className="min-w-0 max-w-[88%]">
        <div className="rounded-2xl rounded-tl-md border border-slate-200 bg-white px-4 py-3 shadow-sm">
          {message.escalated ? (
            <div className="mb-2 inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide text-amber-700 ring-1 ring-inset ring-amber-200">
              <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
              Escalated to HR partner
            </div>
          ) : null}
          <p className="whitespace-pre-wrap text-sm leading-6 text-slate-700">{message.content}</p>
          {message.citations?.length ? <CitationList citations={message.citations} /> : null}
          {message.toolTrace?.length ? <ToolTrace entries={message.toolTrace} /> : null}
          {message.meta ? (
            <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1 border-t border-slate-100 pt-2 text-[10px] text-slate-400">
              <span>{(message.meta.latencyMs / 1000).toFixed(1)}s</span>
              <span>{message.meta.promptTokens + message.meta.completionTokens} tokens</span>
              <span>{message.meta.steps ?? message.meta.toolsInvoked.length} step(s)</span>
              <span className="font-mono">trace {message.meta.traceId.slice(0, 8)}</span>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}

export function EmployeeView() {
  const [employeeId, setEmployeeId] = useState('EMP-101');
  const [profiles, setProfiles] = useState<Record<string, EmployeeInfo>>(INITIAL_PROFILES);
  const [messages, setMessages] = useState<ChatMessage[]>([greeting(INITIAL_PROFILES['EMP-101'])]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  const profile = profiles[employeeId] ?? INITIAL_PROFILES[employeeId];

  useEffect(() => {
    setMessages([greeting(INITIAL_PROFILES[employeeId])]);
    setInput('');
    setError(null);
  }, [employeeId]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages, loading]);

  async function sendMessage(textOverride?: string) {
    const text = (textOverride ?? input).trim();
    if (!text || loading) return;

    setInput('');
    setError(null);
    setMessages((current) => [
      ...current,
      { id: crypto.randomUUID(), role: 'user', content: text },
    ]);
    setLoading(true);

    try {
      const data = await askHrCopilot({ employeeId, message: text });
      setProfiles((current) => ({ ...current, [employeeId]: data.employee }));
      setMessages((current) => [
        ...current,
        {
          id: crypto.randomUUID(),
          role: 'assistant',
          content: data.answer,
          citations: data.citations,
          toolTrace: data.toolTrace,
          escalated: data.escalated,
          meta: data.meta,
        },
      ]);
    } catch (caught) {
      setError(
        caught instanceof ApiError ? caught.message : 'The copilot could not answer. Please retry.',
      );
    } finally {
      setLoading(false);
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void sendMessage();
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[300px_minmax(0,1fr)]">
      <aside className="space-y-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-slate-900">Employee view</h2>
            <span className="rounded-full bg-indigo-50 px-2.5 py-1 text-[10px] font-medium uppercase tracking-wide text-indigo-700 ring-1 ring-inset ring-indigo-100">
              Workflow B
            </span>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-2">
            {(Object.keys(INITIAL_PROFILES) as Array<keyof typeof INITIAL_PROFILES>).map((id) => {
              const item = profiles[id] ?? INITIAL_PROFILES[id];
              const active = id === employeeId;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setEmployeeId(id)}
                  className={
                    active
                      ? 'rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-2 text-left ring-2 ring-indigo-100'
                      : 'rounded-xl border border-slate-200 bg-white px-3 py-2 text-left transition hover:border-indigo-200'
                  }
                >
                  <span className="block text-xs font-semibold text-slate-800">{item.name}</span>
                  <span className="mt-0.5 block font-mono text-[10px] text-slate-400">{id}</span>
                </button>
              );
            })}
          </div>

          <div className="mt-4 rounded-xl bg-slate-50 p-3 ring-1 ring-inset ring-slate-100">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 text-xs font-semibold text-white">
                {initials(profile.name)}
              </div>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-slate-900">{profile.name}</p>
                <p className="truncate text-xs text-slate-500">
                  {profile.role} · {profile.department}
                </p>
              </div>
            </div>
            <div className="mt-3 flex flex-wrap gap-1.5">
              <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-medium text-slate-500 ring-1 ring-inset ring-slate-200">
                {profile.employeeId}
              </span>
              <span
                className={
                  profile.onProbation
                    ? 'rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-medium text-amber-700 ring-1 ring-inset ring-amber-200'
                    : 'rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-medium text-emerald-700 ring-1 ring-inset ring-emerald-200'
                }
              >
                {profile.onProbation ? 'On probation' : 'Confirmed'}
              </span>
            </div>
          </div>

          <div className="mt-3 grid grid-cols-2 gap-2">
            <div className="rounded-xl border border-slate-200 p-3">
              <p className="text-[10px] font-medium uppercase tracking-wide text-slate-400">
                Casual leave
              </p>
              <p className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">
                {profile.leaveBalance.CL}
              </p>
              <p className="text-[10px] text-slate-400">days available</p>
            </div>
            <div className="rounded-xl border border-slate-200 p-3">
              <p className="text-[10px] font-medium uppercase tracking-wide text-slate-400">
                Earned leave
              </p>
              <p className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">
                {profile.leaveBalance.EL}
              </p>
              <p className="text-[10px] text-slate-400">days available</p>
            </div>
          </div>
          <p className="mt-3 text-[10px] leading-4 text-slate-400">
            Balances come from MongoDB and update after a successful application.
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-card">
          <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400">
            Knowledge base
          </p>
          <ul className="mt-2 space-y-1.5 text-xs text-slate-500">
            <li className="flex items-center justify-between gap-2">
              <span>DOC-LEAVE</span>
              <span className="text-[10px] text-slate-400">Leave policy</span>
            </li>
            <li className="flex items-center justify-between gap-2">
              <span>DOC-HYBRID</span>
              <span className="text-[10px] text-slate-400">Hybrid work</span>
            </li>
            <li className="flex items-center justify-between gap-2">
              <span>DOC-TRAVEL</span>
              <span className="text-[10px] text-slate-400">Travel</span>
            </li>
          </ul>
        </div>
      </aside>

      <section className="flex min-h-[40rem] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-card">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-900 text-xs font-semibold text-white">
              PP
            </div>
            <div>
              <h2 className="text-sm font-semibold text-slate-900">PeoplePulse Copilot</h2>
              <p className="text-xs text-slate-400">
                Grounded in policy retrieval · {profile.employeeId}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 text-[10px] font-medium text-slate-400">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
            Agent ready
          </div>
        </header>

        <div className="scrollbar-thin flex-1 space-y-4 overflow-y-auto bg-slate-50/60 px-5 py-5">
          {messages.map((message) => (
            <MessageBubble key={message.id} message={message} />
          ))}
          {loading ? <TypingBubble /> : null}
          <div ref={endRef} />
        </div>

        <div className="border-t border-slate-200 bg-white px-5 py-4">
          <div className="mb-3 flex flex-wrap gap-2">
            {(QUICK_PROMPTS[employeeId] ?? []).map((prompt) => (
              <button
                key={prompt}
                type="button"
                disabled={loading}
                onClick={() => void sendMessage(prompt)}
                className="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-left text-[11px] font-medium text-slate-500 transition hover:border-indigo-200 hover:text-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {prompt}
              </button>
            ))}
          </div>

          {error ? (
            <div
              role="alert"
              className="mb-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700"
            >
              {error}
            </div>
          ) : null}

          <form onSubmit={handleSubmit} className="flex items-end gap-2">
            <label htmlFor="copilot-message" className="sr-only">
              Message the HR copilot
            </label>
            <textarea
              id="copilot-message"
              value={input}
              onChange={(event) => setInput(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && !event.shiftKey) {
                  event.preventDefault();
                  void sendMessage();
                }
              }}
              rows={2}
              placeholder="Ask about leave, policy, hybrid work, or a sensitive matter…"
              className="min-h-[2.75rem] flex-1 resize-none rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-800 outline-none transition focus:border-indigo-400 focus:bg-white focus:ring-4 focus:ring-indigo-50"
            />
            <button
              type="submit"
              disabled={loading || !input.trim()}
              className="inline-flex h-[2.75rem] items-center justify-center rounded-xl bg-indigo-600 px-4 text-sm font-semibold text-white transition hover:bg-indigo-700 focus:outline-none focus:ring-4 focus:ring-indigo-100 disabled:cursor-not-allowed disabled:bg-indigo-300"
            >
              Send
            </button>
          </form>
          <p className="mt-2 text-[10px] text-slate-400">
            Enter to send · Shift + Enter for a new line. The agent has a hard 5-step ceiling.
          </p>
        </div>
      </section>
    </div>
  );
}
