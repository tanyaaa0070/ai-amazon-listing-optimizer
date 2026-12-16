import React from 'react';
import { Clock, History, Loader2, RefreshCw } from 'lucide-react';

function formatRunDate(ts) {
  if (!ts) return 'Unknown time';
  const date = new Date(ts);
  if (Number.isNaN(date.getTime())) return String(ts);
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function HistoryPanel({
  asin,
  runs = [],
  selectedRunId = null,
  isLoading = false,
  onSelectRun,
  onRefresh,
}) {
  return (
    <aside className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="mb-4 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <History className="h-4 w-4 text-indigo-600" />
          <h2 className="text-sm font-semibold text-slate-900">
            Optimization History
          </h2>
        </div>

        {asin && (
          <button
            type="button"
            onClick={() => onRefresh(asin)}
            disabled={isLoading}
            title="Refresh history from MySQL"
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 transition hover:bg-slate-50 disabled:opacity-50"
          >
            <RefreshCw className={`h-3 w-3 ${isLoading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        )}
      </div>

      {asin && (
        <div className="mb-3 flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">
          <span>
            ASIN: <strong className="font-mono text-slate-900">{asin}</strong>
          </span>
          <span>
            {runs.length} {runs.length === 1 ? 'run' : 'runs'}
          </span>
        </div>
      )}

      {isLoading ? (
        <div className="flex items-center justify-center gap-2 py-10 text-sm text-slate-500">
          <Loader2 className="h-4 w-4 animate-spin text-indigo-600" />
          <span>Loading history...</span>
        </div>
      ) : !asin ? (
        <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-4 py-8 text-center">
          <Clock className="mx-auto mb-2 h-6 w-6 text-slate-400" />
          <p className="text-xs font-medium text-slate-600">No ASIN selected yet</p>
          <p className="mt-1 text-xs text-slate-400">
            Optimize a listing or click &ldquo;View History&rdquo; to inspect saved MySQL runs.
          </p>
        </div>
      ) : runs.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-4 py-8 text-center">
          <Clock className="mx-auto mb-2 h-6 w-6 text-slate-400" />
          <p className="text-xs font-medium text-slate-700">
            No prior runs for {asin}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            Run an optimization above to record the first timestamped snapshot.
          </p>
        </div>
      ) : (
        <ul className="space-y-2.5">
          {runs.map((run, index) => {
            const runNumber = runs.length - index;
            const isSelected = run.id === selectedRunId;

            return (
              <li key={run.id}>
                <button
                  type="button"
                  onClick={() => onSelectRun(run, `Run #${runNumber}`)}
                  className={`w-full rounded-xl border p-3.5 text-left transition ${
                    isSelected
                      ? 'border-indigo-500 bg-indigo-50/60 ring-1 ring-indigo-500/30'
                      : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`inline-flex items-center rounded-md px-2 py-0.5 text-xs font-semibold ${
                        isSelected
                          ? 'bg-indigo-600 text-white'
                          : 'bg-slate-100 text-slate-700'
                      }`}
                    >
                      Run #{runNumber}
                    </span>
                    <span className="text-[11px] text-slate-500">
                      {formatRunDate(run.created_at)}
                    </span>
                  </div>

                  <p className="mt-2 line-clamp-2 text-xs font-medium leading-snug text-slate-800">
                    {run.optimizedTitle}
                  </p>

                  <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500">
                    <span>
                      {(run.suggestedKeywords || []).length} keywords
                    </span>
                    {isSelected && (
                      <span className="font-semibold text-indigo-700">Viewing</span>
                    )}
                  </div>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </aside>
  );
}
