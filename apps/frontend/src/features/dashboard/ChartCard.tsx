'use client';

import { useState, type ReactNode } from 'react';

/** Card frame for a chart with a chart/table toggle, so every figure has a non-visual equivalent. */
export function ChartCard({ title, description, chart, table, className }: { title: string; description?: string; chart: ReactNode; table: ReactNode; className?: string }) {
  const [view, setView] = useState<'chart' | 'table'>('chart');
  return (
    <section className={`glow-frame rounded-xl border border-line bg-surface p-5 shadow-card ${className ?? ''}`} aria-label={title}>
      <header className="mb-5 flex items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-bold">{title}</h2>
          {description && <p className="mt-0.5 text-[13px] text-ink-3">{description}</p>}
        </div>
        <button
          type="button"
          onClick={() => setView((v) => (v === 'chart' ? 'table' : 'chart'))}
          className="shrink-0 rounded-full border border-line bg-surface-2 px-3 py-1 text-[12px] font-semibold text-accent-text transition-colors hover:border-accent/50"
          aria-pressed={view === 'table'}
        >
          {view === 'chart' ? 'View as table' : 'View as chart'}
        </button>
      </header>
      {view === 'chart' ? chart : table}
    </section>
  );
}

export function DataTableSimple({ caption, headers, rows }: { caption: string; headers: string[]; rows: (string | number)[][] }) {
  return (
    <div className="max-h-72 overflow-auto">
      <table className="w-full text-sm">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr className="border-b border-line text-left text-xs text-ink-3">
            {headers.map((h, i) => (
              <th key={h} scope="col" className={`py-2 font-medium ${i > 0 ? 'text-right' : ''}`}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={String(row[0])} className="border-b border-line last:border-0">
              {row.map((cell, i) => (
                <td key={i} className={`tabular py-2 ${i > 0 ? 'text-right' : ''}`}>
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
