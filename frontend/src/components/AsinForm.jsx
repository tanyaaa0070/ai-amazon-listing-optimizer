import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Globe,
  History,
  Loader2,
  Search,
  Sparkles,
  X,
} from 'lucide-react';

const ASIN_REGEX = /^[A-Z0-9]{10}$/;

const MARKETPLACE_OPTIONS = [
  { value: 'com', label: 'amazon.com (US)' },
  { value: 'in', label: 'amazon.in (IN)' },
  { value: 'co.uk', label: 'amazon.co.uk (UK)' },
  { value: 'de', label: 'amazon.de (DE)' },
  { value: 'ca', label: 'amazon.ca (CA)' },
];

const EXAMPLE_ASINS = [
  { asin: 'B09B8V1LZ3', label: 'Echo Dot (5th Gen)' },
  { asin: 'B09G9FPHY6', label: 'iPad (9th Gen)' },
  { asin: 'B0BSHF7WHW', label: 'Apple Product' },
];

const LOADING_STEPS = [
  'Fetching live Amazon listing...',
  'Extracting title, bullets & description...',
  'Optimizing with AI...',
  'Saving optimization snapshot to MySQL...',
];

export default function AsinForm({
  initialAsin = '',
  initialDomain = 'com',
  isOptimizing = false,
  isLoadingHistory = false,
  error = '',
  onClearError,
  onOptimize,
  onLoadHistory,
}) {
  const [asinInput, setAsinInput] = useState(initialAsin);
  const [domain, setDomain] = useState(initialDomain);
  const [validationError, setValidationError] = useState('');
  const [stepIndex, setStepIndex] = useState(0);

  useEffect(() => {
    if (!isOptimizing) {
      setStepIndex(0);
      return undefined;
    }

    const interval = setInterval(() => {
      setStepIndex((prev) => (prev < LOADING_STEPS.length - 1 ? prev + 1 : prev));
    }, 2200);

    return () => clearInterval(interval);
  }, [isOptimizing]);

  function validateInput(raw) {
    const normalized = raw.trim().toUpperCase();
    if (!normalized) {
      return { valid: false, message: 'Please enter an Amazon ASIN.' };
    }
    if (!ASIN_REGEX.test(normalized)) {
      return {
        valid: false,
        message: 'ASIN must be exactly 10 alphanumeric characters (e.g., B08N5WRWNW).',
      };
    }
    return { valid: true, asin: normalized };
  }

  function handleOptimizeSubmit(e) {
    e.preventDefault();
    const result = validateInput(asinInput);
    if (!result.valid) {
      setValidationError(result.message);
      return;
    }
    setValidationError('');
    setAsinInput(result.asin);
    onOptimize(result.asin, domain);
  }

  function handleHistoryClick() {
    const result = validateInput(asinInput);
    if (!result.valid) {
      setValidationError(result.message);
      return;
    }
    setValidationError('');
    setAsinInput(result.asin);
    onLoadHistory(result.asin);
  }

  function handleQuickFill(exampleAsin) {
    setAsinInput(exampleAsin);
    setValidationError('');
    if (onClearError) onClearError();
  }

  const displayError = validationError || error;
  const busy = isOptimizing || isLoadingHistory;

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
      <form onSubmit={handleOptimizeSubmit} noValidate className="space-y-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-end">
          <div className="flex-1">
            <label
              htmlFor="asin-input"
              className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-500"
            >
              Amazon ASIN (10-Character Identifier)
            </label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                id="asin-input"
                type="text"
                maxLength={10}
                value={asinInput}
                onChange={(e) => {
                  setAsinInput(e.target.value.toUpperCase());
                  if (validationError) setValidationError('');
                }}
                placeholder="Enter ASIN, e.g. B08N5WRWNW"
                disabled={busy}
                className="w-full rounded-xl border border-slate-300 bg-slate-50 py-2.5 pl-10 pr-4 font-mono text-sm font-medium tracking-wider text-slate-900 placeholder:font-sans placeholder:tracking-normal placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 disabled:cursor-not-allowed disabled:opacity-60"
              />
            </div>
          </div>

          <div className="w-full lg:w-56">
            <label
              htmlFor="marketplace-select"
              className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-500"
            >
              Marketplace
            </label>
            <div className="relative">
              <Globe className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <select
                id="marketplace-select"
                value={domain}
                onChange={(e) => setDomain(e.target.value)}
                disabled={busy}
                className="w-full appearance-none rounded-xl border border-slate-300 bg-slate-50 py-2.5 pl-10 pr-8 text-sm font-medium text-slate-800 focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {MARKETPLACE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-wrap gap-2.5">
            <button
              type="submit"
              disabled={busy}
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2 disabled:cursor-not-allowed disabled:bg-indigo-400 sm:flex-initial"
            >
              {isOptimizing ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Optimizing...</span>
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" />
                  <span>Optimize Listing</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleHistoryClick}
              disabled={busy}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-slate-300 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isLoadingHistory ? (
                <Loader2 className="h-4 w-4 animate-spin text-slate-500" />
              ) : (
                <History className="h-4 w-4 text-slate-500" />
              )}
              <span>View History</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-1 text-xs text-slate-500">
          <span className="font-medium text-slate-600">Example ASINs:</span>
          {EXAMPLE_ASINS.map((item) => (
            <button
              key={item.asin}
              type="button"
              disabled={busy}
              onClick={() => handleQuickFill(item.asin)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 font-medium text-slate-700 transition hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <span className="font-mono">{item.asin}</span>
              <span className="text-slate-400">· {item.label}</span>
            </button>
          ))}
        </div>

        {isOptimizing && (
          <div
            role="status"
            aria-live="polite"
            className="flex flex-col gap-2 rounded-xl border border-indigo-200 bg-indigo-50/70 px-4 py-3 text-sm text-indigo-900 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="flex items-center gap-2.5">
              <Loader2 className="h-4 w-4 shrink-0 animate-spin text-indigo-600" />
              <span className="font-medium">{LOADING_STEPS[stepIndex]}</span>
            </div>
            <div className="flex items-center gap-1.5">
              {LOADING_STEPS.map((step, idx) => (
                <span
                  key={step}
                  className={`h-1.5 w-6 rounded-full transition-colors ${
                    idx <= stepIndex ? 'bg-indigo-600' : 'bg-indigo-200'
                  }`}
                />
              ))}
            </div>
          </div>
        )}

        {displayError && (
          <div
            role="alert"
            className="flex items-start justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
          >
            <div className="flex items-start gap-2.5">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
              <div>
                <p className="font-semibold">Unable to complete request</p>
                <p className="mt-0.5 text-rose-700">{displayError}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setValidationError('');
                if (onClearError) onClearError();
              }}
              aria-label="Dismiss error"
              className="rounded-lg p-1 text-rose-500 transition hover:bg-rose-100 hover:text-rose-700"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}
      </form>
    </section>
  );
}
