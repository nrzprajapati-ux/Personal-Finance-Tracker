import { useTheme } from '../hooks/useTheme.js';

/** Theme-aware colours for Recharts axes and grids. */
export function useChartTheme() {
  const { resolvedTheme } = useTheme();
  const dark = resolvedTheme === 'dark';
  return {
    grid: dark ? 'rgba(220,225,230,0.07)' : 'rgba(104,116,138,0.16)',
    axis: dark ? '#929cad' : '#68748a',
    income: '#4f9a7c',
    expense: '#c4594f',
    brand: '#b8734f',
    accent: dark ? '#dce1e6' : '#68748a',
    cursor: dark ? 'rgba(220,225,230,0.05)' : 'rgba(184,115,79,0.07)',
  };
}

export function ChartTooltip({ active, payload, label, format, labelFormat }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="glass-strong rounded-xl px-3 py-2 text-xs">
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
