export interface BarPoint {
  label: string;
  value: number;
  color?: string;
}

const DEFAULT_PALETTE = [
  '#2563EB',
  '#0D9488',
  '#7C3AED',
  '#D97706',
  '#059669',
  '#E11D48',
  '#4F46E5',
  '#0284C7',
];

export function HorizontalBarChart({
  title,
  subtitle,
  data,
  emptyLabel = 'No records available yet.',
}: {
  title: string;
  subtitle?: string;
  data: BarPoint[];
  emptyLabel?: string;
}) {
  const maxVal = Math.max(...data.map((d) => d.value), 0);
  const total = data.reduce((sum, d) => sum + d.value, 0);

  return (
    <div className="bg-white border border-slate-200/90 rounded-xl p-5 shadow-xs">
      <div className="flex items-start justify-between gap-3 mb-4">
        <div>
          <h3 className="text-[15px] font-display font-bold text-slate-900">{title}</h3>
          {subtitle && <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>}
        </div>
        {total > 0 && (
          <span className="text-xs font-mono tabular-nums font-semibold text-slate-600 bg-slate-100 px-2 py-0.5 rounded">
            Total: {total}
          </span>
        )}
      </div>
      {data.length === 0 || maxVal === 0 ? (
        <p className="text-xs text-slate-500 py-8 text-center">{emptyLabel}</p>
      ) : (
        <div className="space-y-3">
          {data.map((item, idx) => {
            const pct = Math.round((item.value / maxVal) * 100);
            const share = total > 0 ? Math.round((item.value / total) * 100) : 0;
            const barColor = item.color || DEFAULT_PALETTE[idx % DEFAULT_PALETTE.length];
            return (
              <div key={item.label} className="space-y-1">
                <div className="flex items-center justify-between text-[13px]">
                  <span className="text-slate-700 font-medium truncate pr-3">{item.label}</span>
                  <span className="font-mono tabular-nums text-slate-900 font-semibold shrink-0">
                    {item.value}{' '}
                    <span className="text-slate-400 font-normal text-xs">({share}%)</span>
                  </span>
                </div>
                <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{
                      width: `${pct}%`,
                      backgroundColor: barColor,
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function CategoryDistributionChart({
  title,
  subtitle,
  data,
  emptyLabel = 'No category data available yet.',
}: {
  title: string;
  subtitle?: string;
  data: BarPoint[];
  emptyLabel?: string;
}) {
  const nonZero = data.filter((d) => d.value > 0);
  const total = nonZero.reduce((sum, d) => sum + d.value, 0);

  return (
    <div className="bg-white border border-slate-200/90 rounded-xl p-5 shadow-xs">
      <div className="flex items-start justify-between gap-3 mb-4">
        <div>
          <h3 className="text-[15px] font-display font-bold text-slate-900">{title}</h3>
          {subtitle && <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>}
        </div>
        {total > 0 && (
          <span className="text-xs font-mono tabular-nums font-semibold text-slate-700 bg-slate-100 px-2 py-0.5 rounded">
            {total} total
          </span>
        )}
      </div>

      {nonZero.length === 0 || total === 0 ? (
        <p className="text-xs text-slate-500 py-8 text-center">{emptyLabel}</p>
      ) : (
        <div className="space-y-4">
          <div className="w-full h-3.5 rounded-md overflow-hidden flex bg-slate-100">
            {nonZero.map((item, idx) => {
              const color = item.color || DEFAULT_PALETTE[idx % DEFAULT_PALETTE.length];
              return (
                <div
                  key={item.label}
                  title={`${item.label}: ${item.value}`}
                  className="h-full transition-all duration-300 first:rounded-l-md last:rounded-r-md"
                  style={{
                    width: `${Math.max((item.value / total) * 100, 3)}%`,
                    backgroundColor: color,
                  }}
                />
              );
            })}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {nonZero.map((item, idx) => {
              const color = item.color || DEFAULT_PALETTE[idx % DEFAULT_PALETTE.length];
              const pct = Math.round((item.value / total) * 100);
              return (
                <div
                  key={item.label}
                  className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-slate-50 border border-slate-200/70"
                >
                  <span className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 truncate">
                    <span
                      className="w-2.5 h-2.5 rounded-xs shrink-0"
                      style={{ backgroundColor: color }}
                    />
                    <span className="truncate">{item.label}</span>
                  </span>
                  <span className="font-mono tabular-nums text-xs font-semibold text-slate-900 shrink-0">
                    {item.value} ({pct}%)
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

export function ComparisonBarChart({
  title,
  seriesAName,
  seriesBName,
  categories,
  valuesA,
  valuesB,
}: {
  title: string;
  seriesAName: string;
  seriesBName: string;
  categories: string[];
  valuesA: number[];
  valuesB: number[];
}) {
  const maxVal = Math.max(...valuesA, ...valuesB, 1);
  const allZero = valuesA.every((v) => v === 0) && valuesB.every((v) => v === 0);

  return (
    <div className="bg-white border border-slate-200/90 rounded-xl p-5 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
        <h3 className="text-[15px] font-display font-bold text-slate-900">{title}</h3>
        <div className="flex items-center gap-4 text-xs text-slate-600">
          <span className="inline-flex items-center gap-1.5 font-medium">
            <span className="w-2.5 h-2.5 rounded-xs bg-teal-600 inline-block" />
            {seriesAName}
          </span>
          <span className="inline-flex items-center gap-1.5 font-medium">
            <span className="w-2.5 h-2.5 rounded-xs bg-violet-600 inline-block" />
            {seriesBName}
          </span>
        </div>
      </div>

      {allZero ? (
        <p className="text-xs text-slate-500 py-8 text-center">
          No comparative club data recorded yet.
        </p>
      ) : (
        <div className="space-y-4">
          {categories.map((cat, idx) => {
            const a = valuesA[idx] || 0;
            const b = valuesB[idx] || 0;
            return (
              <div key={cat} className="space-y-1.5">
                <div className="flex items-center justify-between text-[13px]">
                  <span className="font-medium text-slate-700">{cat}</span>
                  <span className="font-mono tabular-nums text-slate-600 text-xs">
                    {a} vs {b}
                  </span>
                </div>
                <div className="space-y-1">
                  <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-teal-600 rounded-full"
                      style={{ width: `${Math.round((a / maxVal) * 100)}%` }}
                    />
                  </div>
                  <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-violet-600 rounded-full"
                      style={{ width: `${Math.round((b / maxVal) * 100)}%` }}
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
