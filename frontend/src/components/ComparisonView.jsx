import React, { useState } from 'react';
import {
  Check,
  Copy,
  ExternalLink,
  FileText,
  ListChecks,
  Sparkles,
  Tag,
  Type,
} from 'lucide-react';

function CopyButton({ text, label = 'Copy' }) {
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard API unavailable in non-secure contexts
    }
  }

  return (
    <button
      type="button"
      onClick={handleCopy}
      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-600 transition hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900"
    >
      {copied ? (
        <>
          <Check className="h-3.5 w-3.5 text-emerald-600" />
          <span className="text-emerald-700">Copied</span>
        </>
      ) : (
        <>
          <Copy className="h-3.5 w-3.5" />
          <span>{label}</span>
        </>
      )}
    </button>
  );
}

function formatBulletText(bullet) {
  const colonIdx = bullet.indexOf(':');
  if (colonIdx > 2 && colonIdx <= 48) {
    const lead = bullet.slice(0, colonIdx + 1);
    const rest = bullet.slice(colonIdx + 1);
    return (
      <span>
        <strong className="font-semibold text-slate-900">{lead}</strong>
        {rest}
      </span>
    );
  }
  return bullet;
}

function formatTimestamp(ts) {
  if (!ts) return '';
  const date = new Date(ts);
  if (Number.isNaN(date.getTime())) return String(ts);
  return date.toLocaleString(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

export default function ComparisonView({ record, runLabel, marketplace = 'com' }) {
  const [copiedKeyword, setCopiedKeyword] = useState('');

  if (!record) {
    return (
      <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white/80 px-6 py-16 text-center">
        <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600">
          <Sparkles className="h-6 w-6" />
        </div>
        <h2 className="text-lg font-semibold text-slate-900">
          Ready to Optimize an Amazon Listing
        </h2>
        <p className="mt-1.5 max-w-md text-sm text-slate-500">
          Enter a 10-character Amazon ASIN above to fetch live product details, generate
          policy-compliant AI copy with keyword suggestions, and persist the run to MySQL.
        </p>
      </div>
    );
  }

  const activeMarketplace = record.marketplace || marketplace || 'com';
  const amazonUrl = `https://www.amazon.${activeMarketplace}/dp/${record.asin}`;
  const originalBullets = Array.isArray(record.originalBullets) ? record.originalBullets : [];
  const optimizedBullets = Array.isArray(record.optimizedBullets) ? record.optimizedBullets : [];
  const suggestedKeywords = Array.isArray(record.suggestedKeywords) ? record.suggestedKeywords : [];
  const optimizedTitleLength = (record.optimizedTitle || '').length;

  async function handleCopyKeyword(keyword) {
    try {
      await navigator.clipboard.writeText(keyword);
      setCopiedKeyword(keyword);
      setTimeout(() => setCopiedKeyword(''), 1600);
    } catch {
      // Ignore clipboard failure
    }
  }

  return (
    <div className="space-y-5">
      {/* Snapshot Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-5 py-4 shadow-sm">
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center rounded-lg bg-slate-900 px-3 py-1 font-mono text-xs font-semibold tracking-wider text-white">
            ASIN: {record.asin}
          </span>
          {runLabel && (
            <span className="inline-flex items-center rounded-lg bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700">
              {runLabel}
            </span>
          )}
          <span className="text-xs text-slate-500">
            Captured {formatTimestamp(record.created_at)}
          </span>
        </div>

        <a
          href={amazonUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 transition hover:text-indigo-800"
        >
          <span>View on amazon.{activeMarketplace}</span>
          <ExternalLink className="h-3.5 w-3.5" />
        </a>
      </div>

      {/* Suggested Keywords Card */}
      <section className="rounded-2xl border border-indigo-200/80 bg-gradient-to-br from-indigo-50/70 via-white to-white p-5 shadow-sm">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Tag className="h-4 w-4 text-indigo-600" />
            <h3 className="text-sm font-semibold text-slate-900">
              Suggested High-Intent Keywords ({suggestedKeywords.length})
            </h3>
          </div>
          {suggestedKeywords.length > 0 && (
            <CopyButton
              text={suggestedKeywords.join(', ')}
              label="Copy All Keywords"
            />
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          {suggestedKeywords.map((keyword) => {
            const isCopied = copiedKeyword === keyword;
            return (
              <button
                key={keyword}
                type="button"
                onClick={() => handleCopyKeyword(keyword)}
                title="Click to copy keyword"
                className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
                  isCopied
                    ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                    : 'border-indigo-200 bg-white text-indigo-800 shadow-2xs hover:border-indigo-400 hover:bg-indigo-50'
                }`}
              >
                <span>{keyword}</span>
                {isCopied ? (
                  <Check className="h-3 w-3 text-emerald-600" />
                ) : (
                  <Copy className="h-3 w-3 text-indigo-400" />
                )}
              </button>
            );
          })}
        </div>
      </section>

      {/* Side-by-Side Comparison Sections */}
      {/* 1. Title */}
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50/80 px-5 py-3">
          <div className="flex items-center gap-2">
            <Type className="h-4 w-4 text-slate-600" />
            <h3 className="text-sm font-semibold text-slate-900">Product Title</h3>
          </div>
          <span
            className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
              optimizedTitleLength < 200
                ? 'bg-emerald-50 text-emerald-700'
                : 'bg-amber-50 text-amber-700'
            }`}
          >
            AI Title: {optimizedTitleLength} / 200 chars
          </span>
        </div>

        <div className="grid grid-cols-1 divide-y divide-slate-200 lg:grid-cols-2 lg:divide-x lg:divide-y-0">
          <div className="p-5">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Original Title
              </span>
              <span className="text-xs text-slate-400">
                {(record.originalTitle || '').length} chars
              </span>
            </div>
            <p className="text-sm leading-relaxed text-slate-700">{record.originalTitle}</p>
          </div>

          <div className="bg-emerald-50/25 p-5">
            <div className="mb-2 flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1 text-xs font-semibold uppercase tracking-wider text-emerald-700">
                <Sparkles className="h-3.5 w-3.5" />
                AI-Optimized Title
              </span>
              <CopyButton text={record.optimizedTitle} />
            </div>
            <p className="text-sm font-medium leading-relaxed text-slate-900">
              {record.optimizedTitle}
            </p>
          </div>
        </div>
      </section>

      {/* 2. Bullet Points */}
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50/80 px-5 py-3">
          <div className="flex items-center gap-2">
            <ListChecks className="h-4 w-4 text-slate-600" />
            <h3 className="text-sm font-semibold text-slate-900">Feature Bullet Points</h3>
          </div>
          <span className="text-xs text-slate-500">
            {originalBullets.length} original → {optimizedBullets.length} optimized
          </span>
        </div>

        <div className="grid grid-cols-1 divide-y divide-slate-200 lg:grid-cols-2 lg:divide-x lg:divide-y-0">
          <div className="p-5">
            <span className="mb-3 block text-xs font-semibold uppercase tracking-wider text-slate-400">
              Original Bullets
            </span>
            {originalBullets.length > 0 ? (
              <ul className="space-y-2.5 text-sm leading-relaxed text-slate-700">
                {originalBullets.map((bullet, idx) => (
                  <li key={`${idx}-${bullet.slice(0, 16)}`} className="flex gap-2.5">
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-slate-400" />
                    <span>{bullet}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm italic text-slate-400">
                No bullet points were listed on the source Amazon page.
              </p>
            )}
          </div>

          <div className="bg-emerald-50/25 p-5">
            <div className="mb-3 flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1 text-xs font-semibold uppercase tracking-wider text-emerald-700">
                <Sparkles className="h-3.5 w-3.5" />
                AI-Optimized Bullets
              </span>
              <CopyButton text={optimizedBullets.map((b) => `• ${b}`).join('\n')} />
            </div>
            <ul className="space-y-2.5 text-sm leading-relaxed text-slate-700">
              {optimizedBullets.map((bullet, idx) => (
                <li key={`${idx}-${bullet.slice(0, 16)}`} className="flex gap-2.5">
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500" />
                  <span>{formatBulletText(bullet)}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* 3. Product Description */}
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50/80 px-5 py-3">
          <div className="flex items-center gap-2">
            <FileText className="h-4 w-4 text-slate-600" />
            <h3 className="text-sm font-semibold text-slate-900">Product Description</h3>
          </div>
        </div>

        <div className="grid grid-cols-1 divide-y divide-slate-200 lg:grid-cols-2 lg:divide-x lg:divide-y-0">
          <div className="p-5">
            <span className="mb-3 block text-xs font-semibold uppercase tracking-wider text-slate-400">
              Original Description
            </span>
            <p className="whitespace-pre-line text-sm leading-relaxed text-slate-700">
              {record.originalDescription}
            </p>
          </div>

          <div className="bg-emerald-50/25 p-5">
            <div className="mb-3 flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1 text-xs font-semibold uppercase tracking-wider text-emerald-700">
                <Sparkles className="h-3.5 w-3.5" />
                AI-Optimized Description
              </span>
              <CopyButton text={record.optimizedDescription} />
            </div>
            <p className="whitespace-pre-line text-sm leading-relaxed text-slate-800">
              {record.optimizedDescription}
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
