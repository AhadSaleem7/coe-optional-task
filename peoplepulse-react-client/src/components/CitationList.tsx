import type { Citation } from '../services/api';

export function CitationList({ citations }: { citations: Citation[] }) {
  if (!citations.length) return null;

  return (
    <div className="mt-3">
      <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-400">
        Policy citations
      </p>
      <div className="mt-2 grid gap-2">
        {citations.map((citation, index) => (
          <div
            key={`${citation.docId}-${index}`}
            className="rounded-xl border border-indigo-100 bg-indigo-50/50 p-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="rounded-full bg-white px-2 py-0.5 font-mono text-[10px] font-semibold text-indigo-700 ring-1 ring-inset ring-indigo-100">
                {citation.docId}
              </span>
              <span className="text-[10px] font-medium text-indigo-500">
                relevance {(citation.score * 100).toFixed(0)}%
              </span>
            </div>
            <p className="mt-1 text-xs font-medium text-indigo-900">{citation.title}</p>
            <p className="mt-1 text-xs leading-5 text-indigo-800/80">{citation.excerpt}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
