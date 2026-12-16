import React, { useEffect, useState } from 'react';
import { Database, Sparkles } from 'lucide-react';
import AsinForm from './components/AsinForm';
import ComparisonView from './components/ComparisonView';
import HistoryPanel from './components/HistoryPanel';
import { checkHealth, fetchAsinHistory, optimizeListing } from './services/api';

export default function App() {
  const [activeAsin, setActiveAsin] = useState('');
  const [activeMarketplace, setActiveMarketplace] = useState('com');
  const [selectedRun, setSelectedRun] = useState(null);
  const [selectedRunLabel, setSelectedRunLabel] = useState('');
  const [historyRuns, setHistoryRuns] = useState([]);

  const [isOptimizing, setIsOptimizing] = useState(false);
  const [isLoadingHistory, setIsLoadingHistory] = useState(false);
  const [error, setError] = useState('');
  const [healthStatus, setHealthStatus] = useState('checking');

  useEffect(() => {
    let cancelled = false;

    async function probeHealth() {
      try {
        await checkHealth();
        if (!cancelled) setHealthStatus('connected');
      } catch {
        if (!cancelled) setHealthStatus('unavailable');
      }
    }

    probeHealth();
    return () => {
      cancelled = true;
    };
  }, []);

  async function loadHistoryForAsin(asin, { selectNewest = false } = {}) {
    setIsLoadingHistory(true);
    try {
      const data = await fetchAsinHistory(asin);
      const runs = Array.isArray(data.runs) ? data.runs : [];
      setActiveAsin(asin);
      setHistoryRuns(runs);

      if (selectNewest) {
        if (runs.length > 0) {
          setSelectedRun(runs[0]);
          setSelectedRunLabel(`Run #${runs.length}`);
        } else {
          setSelectedRun(null);
          setSelectedRunLabel('');
        }
      }
      return runs;
    } catch (err) {
      setError(err.message);
      return [];
    } finally {
      setIsLoadingHistory(false);
    }
  }

  async function handleOptimize(asin, domain) {
    setError('');
    setIsOptimizing(true);
    setActiveAsin(asin);
    setActiveMarketplace(domain);

    try {
      const newRecord = await optimizeListing(asin, domain);
      setSelectedRun(newRecord);
      setHealthStatus('connected');

      const runs = await loadHistoryForAsin(asin, { selectNewest: false });
      const idx = runs.findIndex((r) => r.id === newRecord.id);
      if (idx !== -1) {
        setSelectedRunLabel(`Run #${runs.length - idx}`);
      } else {
        setSelectedRunLabel('Latest Run');
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setIsOptimizing(false);
    }
  }

  async function handleLoadHistoryOnly(asin) {
    setError('');
    await loadHistoryForAsin(asin, { selectNewest: true });
  }

  function handleSelectHistoricalRun(run, label) {
    setSelectedRun(run);
    setSelectedRunLabel(label);
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Top Bar */}
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-sm">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-lg font-bold tracking-tight text-slate-900 sm:text-xl">
                Amazon Listing Optimizer
              </h1>
              <p className="text-xs text-slate-500">
                Live ASIN Extraction · Gemini AI Copywriting · MySQL Version History
              </p>
            </div>
          </div>

          <div
            className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-medium ${
              healthStatus === 'connected'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                : healthStatus === 'unavailable'
                ? 'border-amber-200 bg-amber-50 text-amber-800'
                : 'border-slate-200 bg-slate-50 text-slate-600'
            }`}
          >
            <Database className="h-3.5 w-3.5" />
            <span>
              {healthStatus === 'connected'
                ? 'API & MySQL Connected'
                : healthStatus === 'unavailable'
                ? 'API / MySQL Unreachable'
                : 'Checking Backend...'}
            </span>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6 lg:px-8">
        <AsinForm
          initialAsin={activeAsin}
          initialDomain={activeMarketplace}
          isOptimizing={isOptimizing}
          isLoadingHistory={isLoadingHistory}
          error={error}
          onClearError={() => setError('')}
          onOptimize={handleOptimize}
          onLoadHistory={handleLoadHistoryOnly}
        />

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="lg:col-span-8 xl:col-span-9">
            <ComparisonView
              record={selectedRun}
              runLabel={selectedRunLabel}
              marketplace={activeMarketplace}
            />
          </div>

          <div className="lg:col-span-4 xl:col-span-3">
            <HistoryPanel
              asin={activeAsin}
              runs={historyRuns}
              selectedRunId={selectedRun?.id ?? null}
              isLoading={isLoadingHistory}
              onSelectRun={handleSelectHistoricalRun}
              onRefresh={(asin) => loadHistoryForAsin(asin, { selectNewest: false })}
            />
          </div>
        </div>
      </main>
    </div>
  );
}
