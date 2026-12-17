import type { ToolTraceEntry } from '../services/api';

const toolLabels: Record<string, string> = {
  searchHrPolicies: 'Search HR policies',
  getEmployeeLeaveBalance: 'Get leave balance',
  applyLeaveRequest: 'Apply leave request',
  escalateToHrPartner: 'Escalate to HR partner',
  draftInterviewInvite: 'Draft interview invite',
};

function toolLabel(name: string): string {
  return toolLabels[name] ?? name;
}

export function ToolTrace({ entries }: { entries: ToolTraceEntry[] }) {
  if (!entries.length) return null;

  return (
    <details open className="mt-3 rounded-xl border border-slate-200 bg-slate-50/80">
      <summary className="cursor-pointer list-none px-3 py-2 text-xs font-semibold text-slate-600 marker:hidden">
        <span className="inline-flex items-center gap-2">
          <span className="text-slate-400">▸</span>
          Agent orchestration · {entries.length} tool{entries.length === 1 ? '' : 's'}
        </span>
      </summary>
      <div className="space-y-2 border-t border-slate-200 px-3 py-3">
        {entries.map((entry, index) => (
          <div key={`${entry.step}-${entry.tool}-${index}`} className="flex gap-3">
            <div className="flex flex-col items-center">
              <span
                className={
                  entry.status === 'success'
                    ? 'mt-1 h-2 w-2 rounded-full bg-emerald-500'
                    : 'mt-1 h-2 w-2 rounded-full bg-rose-500'
                }
              />
              {index < entries.length - 1 ? <span className="mt-1 h-full w-px bg-slate-200" /> : null}
            </div>
            <div className="min-w-0 flex-1 pb-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-semibold text-slate-700">{toolLabel(entry.tool)}</span>
                <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide text-slate-400 ring-1 ring-inset ring-slate-200">
                  step {entry.step}
                </span>
                <span
                  className={
                    entry.status === 'success'
                      ? 'text-[10px] font-medium uppercase tracking-wide text-emerald-600'
                      : 'text-[10px] font-medium uppercase tracking-wide text-rose-600'
                  }
                >
                  {entry.status}
                </span>
              </div>
              <pre className="scrollbar-thin mt-1 max-h-36 overflow-auto whitespace-pre-wrap break-words rounded-lg bg-white p-2 text-[11px] leading-5 text-slate-500 ring-1 ring-inset ring-slate-100">
                {JSON.stringify({ args: entry.args, result: entry.result }, null, 2)}
              </pre>
            </div>
          </div>
        ))}
      </div>
    </details>
  );
}
