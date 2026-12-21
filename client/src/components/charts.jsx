import { useTheme } from '../hooks/useTheme.js';

/** Theme-aware colours for Recharts axes and grids. */
export function useChartTheme() {
  const { resolvedTheme } = useTheme();
  const dark = resolvedTheme === 'dark';
  return {
    grid: dark ? 'rgba(255,255,255,0.06)' : '#e2e8f0',
    axis: dark ? '#64748b' : '#94a3b8',
    income: '#10b981',
    expense: '#f43f5e',
    brand: '#3b82f6',
    accent: '#14b8a6',
    cursor: dark ? 'rgba(255,255,255,0.04)' : 'rgba(15,23,42,0.04)',
  };
}

export function ChartTooltip({ active, payload, label, format, labelFormat }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs shadow-lg dark:border-white/10 dark:bg-ink-800">
      {label !== undefined && <p className="mb-1 font-medium text-slate-700 dark:text-slate-200">{labelFormat ? labelFormat(label) : label}</p>}
      {payload.map((p) => (
        <p key={p.dataKey ?? p.name} className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
          <span className="size-2 rounded-full" style={{ backgroundColor: p.color || p.payload?.color || p.fill }} />
          <span>{p.name}:</span>
          <span className="font-semibold tabular-nums text-slate-900 dark:text-white">{format ? format(p.value) : p.value}</span>
        </p>
      ))}
    </div>
  );
}

export function Legend({ items }) {
  return (
    <div className="flex flex-wrap items-center gap-4 text-xs text-slate-500 dark:text-slate-400">
      {items.map((i) => (
        <span key={i.label} className="inline-flex items-center gap-1.5">
          <span className="size-2.5 rounded-sm" style={{ backgroundColor: i.color }} />{i.label}
        </span>
      ))}
    </div>
  );
}
