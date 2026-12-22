import { AlertTriangle, CheckCircle2, Info, ShieldAlert } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { SheetsStore } from '../../shared/types/index.ts';
import type { SheetsDerivedState } from './sheetsEngine.ts';
import { formatEur, formatMonthLabel } from './sheetsEngine.ts';

interface SheetsChartsPanelProps {
  store: SheetsStore;
  derived: SheetsDerivedState;
  onJumpToTab: (tab: 'movements' | 'summary' | 'goals' | 'charts') => void;
  onUpdateThreshold: (val: number) => Promise<void>;
}

const ACCOUNT_LINE_COLORS = ['#60A5FA', '#34D399', '#FBBF24', '#F472B6', '#A78BFA', '#2DD4BF'];

export function SheetsChartsPanel({
  store,
  derived,
  onJumpToTab,
  onUpdateThreshold,
}: SheetsChartsPanelProps) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [wealthHoverIdx, setWealthHoverIdx] = useState<number | null>(null);
  const [thresholdInput, setThresholdInput] = useState(
    String(store.configuration.lowBalanceThresholdEur || 0)
  );

  // Show up to the latest 18 months in charts for clean readability
  const chartMonths = useMemo(() => {
    const all = derived.monthlySummaries;
    return all.length > 18 ? all.slice(all.length - 18) : all;
  }, [derived.monthlySummaries]);

  const cashflowScale = useMemo(() => {
    let maxVal = 100;
    for (const m of chartMonths) {
      maxVal = Math.max(maxVal, m.income, m.expenses);
    }
    return maxVal;
  }, [chartMonths]);

  const wealthBounds = useMemo(() => {
    let minVal = 0;
    let maxVal = 100;
    for (const m of chartMonths) {
      minVal = Math.min(minVal, m.totalBalance, m.freeBalance, m.inGoals);
      maxVal = Math.max(maxVal, m.totalBalance, m.freeBalance, m.inGoals);
      for (const val of Object.values(m.locationBalances)) {
        minVal = Math.min(minVal, val);
        maxVal = Math.max(maxVal, val);
      }
    }
    if (maxVal === minVal) maxVal = minVal + 100;
    return { minVal, maxVal };
  }, [chartMonths]);

  const activeLocations = useMemo(
    () => store.locations.filter((l) => !l.archived).sort((a, b) => a.order - b.order),
    [store.locations]
  );

  const customGoals = useMemo(
    () =>
      store.goals
        .filter((g) => !g.archived && !g.isDefaultFree)
        .sort((a, b) => a.order - b.order),
    [store.goals]
  );

  const hoveredMonth = hoverIdx !== null ? chartMonths[hoverIdx] : null;
  const hoveredWealthMonth = wealthHoverIdx !== null ? chartMonths[wealthHoverIdx] : null;

  // SVG dimensions
  const W = 680;
  const H = 220;
  const padL = 56;
  const padR = 16;
  const padT = 18;
  const padB = 34;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const mapWealthY = (v: number) => {
    const ratio = (v - wealthBounds.minVal) / (wealthBounds.maxVal - wealthBounds.minVal);
    return padT + plotH - ratio * plotH;
  };

  const buildPolyline = (getter: (m: (typeof chartMonths)[number]) => number) => {
    if (chartMonths.length === 0) return '';
    return chartMonths
      .map((m, idx) => {
        const x =
          chartMonths.length === 1
            ? padL + plotW / 2
            : padL + (idx / (chartMonths.length - 1)) * plotW;
        const y = mapWealthY(getter(m));
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');
  };

  return (
    <div className="space-y-6">
      {/* Top 2 Charts Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        {/* Chart 1: Income vs Expenses */}
        <section className="p-4 rounded-xl bg-[#0D1320] border border-white/[0.08] space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-sm font-semibold text-slate-100">
                Monthly Cashflow
              </h3>
              <p className="text-[11px] text-slate-400">
                Income vs. Expenses across dynamic months
              </p>
            </div>
            <div className="flex items-center gap-3 text-[11px] text-slate-400">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-emerald-500/80" />
                Income
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-rose-500/80" />
                Expenses
              </span>
            </div>
          </div>

          <div className="relative">
            <svg
              viewBox={`0 0 ${W} ${H}`}
              className="w-full h-56 overflow-visible select-none"
              onMouseLeave={() => setHoverIdx(null)}
            >
              {[0, 0.25, 0.5, 0.75, 1].map((t) => {
                const y = padT + plotH * (1 - t);
                const val = cashflowScale * t;
                return (
                  <g key={t}>
                    <line
                      x1={padL}
                      y1={y}
                      x2={W - padR}
                      y2={y}
                      stroke="rgba(255,255,255,0.06)"
                      strokeWidth="1"
                    />
                    <text
                      x={padL - 8}
                      y={y + 3}
                      textAnchor="end"
                      className="fill-slate-500 text-[10px] font-mono-tabular"
                    >
                      €{Math.round(val)}
                    </text>
                  </g>
                );
              })}

              {chartMonths.map((m, idx) => {
                const slotW = plotW / Math.max(1, chartMonths.length);
                const barW = Math.max(6, Math.min(20, slotW * 0.34));
                const cx = padL + slotW * idx + slotW / 2;
                const incH = (m.income / cashflowScale) * plotH;
                const expH = (m.expenses / cashflowScale) * plotH;
                const isHovered = hoverIdx === idx;
                const showLabel =
                  chartMonths.length <= 10 ||
                  idx === 0 ||
                  idx === chartMonths.length - 1 ||
                  idx % Math.ceil(chartMonths.length / 6) === 0;

                return (
                  <g
                    key={m.month}
                    onMouseEnter={() => setHoverIdx(idx)}
                    className="cursor-pointer"
                  >
                    <rect
                      x={padL + slotW * idx}
                      y={padT}
                      width={slotW}
                      height={plotH}
                      fill={isHovered ? 'rgba(255,255,255,0.04)' : 'transparent'}
                    />
                    <rect
                      x={cx - barW - 1}
                      y={padT + plotH - incH}
                      width={barW}
                      height={Math.max(1, incH)}
                      rx={2}
                      fill="#16A34A"
                      fillOpacity={isHovered ? 0.95 : 0.78}
                    />
                    <rect
                      x={cx + 1}
                      y={padT + plotH - expH}
                      width={barW}
                      height={Math.max(1, expH)}
                      rx={2}
                      fill="#DC2626"
                      fillOpacity={isHovered ? 0.95 : 0.78}
                    />
                    {showLabel && (
                      <text
                        x={cx}
                        y={H - 12}
                        textAnchor="middle"
                        className="fill-slate-400 text-[10px] font-mono-tabular"
                      >
                        {m.month.slice(2)}
                      </text>
                    )}
                  </g>
                );
              })}
            </svg>

            <div className="h-6 flex items-center justify-between text-[11px] font-mono-tabular text-slate-300 border-t border-white/[0.06] pt-2">
              {hoveredMonth ? (
                <>
                  <span className="font-medium text-slate-100">
                    {formatMonthLabel(hoveredMonth.month)}
                  </span>
                  <span>
                    In {formatEur(hoveredMonth.income)} · Out {formatEur(hoveredMonth.expenses)} · Net{' '}
                    <span
                      className={
                        hoveredMonth.netFlow >= 0 ? 'text-emerald-400' : 'text-rose-400'
                      }
                    >
                      {formatEur(hoveredMonth.netFlow)}
                    </span>
                  </span>
                </>
              ) : (
                <span className="text-slate-500">
                  Hover any month bar to inspect Income, Expenses &amp; Net Flow
                </span>
              )}
            </div>
          </div>
        </section>

        {/* Chart 2: Total Balance & Account Split */}
        <section className="p-4 rounded-xl bg-[#0D1320] border border-white/[0.08] space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-sm font-semibold text-slate-100">
                Balance &amp; Account Trajectory
              </h3>
              <p className="text-[11px] text-slate-400">
                Cumulative closing balances across Total Cash, Free &amp; Accounts
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-400">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-0.5 bg-white" />
                Total
              </span>
              {activeLocations.slice(0, 4).map((loc, i) => (
                <span key={loc.id} className="inline-flex items-center gap-1.5">
                  <span
                    className="w-3 h-0.5"
                    style={{
                      backgroundColor: ACCOUNT_LINE_COLORS[i % ACCOUNT_LINE_COLORS.length],
                    }}
                  />
                  {loc.name}
                </span>
              ))}
            </div>
          </div>

          <div className="relative">
            <svg
              viewBox={`0 0 ${W} ${H}`}
              className="w-full h-56 overflow-visible select-none"
              onMouseLeave={() => setWealthHoverIdx(null)}
            >
              {[0, 0.25, 0.5, 0.75, 1].map((t) => {
                const val =
                  wealthBounds.minVal + t * (wealthBounds.maxVal - wealthBounds.minVal);
                const y = mapWealthY(val);
                return (
                  <g key={t}>
                    <line
                      x1={padL}
                      y1={y}
                      x2={W - padR}
                      y2={y}
                      stroke="rgba(255,255,255,0.06)"
                      strokeWidth="1"
                    />
                    <text
                      x={padL - 8}
                      y={y + 3}
                      textAnchor="end"
                      className="fill-slate-500 text-[10px] font-mono-tabular"
                    >
                      €{Math.round(val)}
                    </text>
                  </g>
                );
              })}

              {activeLocations.slice(0, 4).map((loc, i) => (
                <polyline
                  key={loc.id}
                  fill="none"
                  stroke={ACCOUNT_LINE_COLORS[i % ACCOUNT_LINE_COLORS.length]}
                  strokeWidth="1.75"
                  strokeOpacity="0.75"
                  points={buildPolyline((m) => m.locationBalances[loc.id] ?? 0)}
                />
              ))}

              <polyline
                fill="none"
                stroke="#F8FAFC"
                strokeWidth="2.4"
                points={buildPolyline((m) => m.totalBalance)}
              />

              {chartMonths.map((m, idx) => {
                const x =
                  chartMonths.length === 1
                    ? padL + plotW / 2
                    : padL + (idx / (chartMonths.length - 1)) * plotW;
                const y = mapWealthY(m.totalBalance);
                const slotW = plotW / Math.max(1, chartMonths.length);
                const showLabel =
                  chartMonths.length <= 10 ||
                  idx === 0 ||
                  idx === chartMonths.length - 1 ||
                  idx % Math.ceil(chartMonths.length / 6) === 0;
                return (
                  <g
                    key={m.month}
                    onMouseEnter={() => setWealthHoverIdx(idx)}
                    className="cursor-pointer"
                  >
                    <rect
                      x={x - slotW / 2}
                      y={padT}
                      width={slotW}
                      height={plotH}
                      fill="transparent"
                    />
                    {wealthHoverIdx === idx && (
                      <>
                        <line
                          x1={x}
                          y1={padT}
                          x2={x}
                          y2={padT + plotH}
                          stroke="rgba(255,255,255,0.2)"
                          strokeDasharray="3 3"
                        />
                        <circle cx={x} cy={y} r={4} fill="#F8FAFC" />
                      </>
                    )}
                    {showLabel && (
                      <text
                        x={x}
                        y={H - 12}
                        textAnchor="middle"
                        className="fill-slate-400 text-[10px] font-mono-tabular"
                      >
                        {m.month.slice(2)}
                      </text>
                    )}
                  </g>
                );
              })}
            </svg>

            <div className="h-6 flex items-center justify-between text-[11px] font-mono-tabular text-slate-300 border-t border-white/[0.06] pt-2">
              {hoveredWealthMonth ? (
                <>
                  <span className="font-medium text-slate-100">
                    {formatMonthLabel(hoveredWealthMonth.month)}
                  </span>
                  <span>
                    Total {formatEur(hoveredWealthMonth.totalBalance)} · In Goals{' '}
                    {formatEur(hoveredWealthMonth.inGoals)} · Free{' '}
                    {formatEur(hoveredWealthMonth.freeBalance)}
                  </span>
                </>
              ) : (
                <span className="text-slate-500">
                  Hover any point to inspect closing account and total balances
                </span>
              )}
            </div>
          </div>
        </section>
      </div>

      {/* Bottom 2 Panels: Goal Progress & Alerts/Threshold */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <section className="p-4 rounded-xl bg-[#0D1320] border border-white/[0.08] space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-sm font-semibold text-slate-100">
                Goal Progress &amp; Allocation
              </h3>
              <p className="text-[11px] text-slate-400">
                Live balance per savings goal vs. optional target
              </p>
            </div>
            <button
              type="button"
              onClick={() => onJumpToTab('goals')}
              className="text-xs text-blue-400 hover:text-blue-300 font-medium"
            >
              Manage Goals
            </button>
          </div>

          {customGoals.length === 0 ? (
            <div className="py-6 text-center text-xs text-slate-400">
              Only the Free envelope exists right now. Create a named goal in Goals &amp; Accounts to track savings targets.
            </div>
          ) : (
            <div className="space-y-3">
              {customGoals.map((g) => {
                const bal = derived.currentGoalBalances[g.id] ?? 0;
                const pct =
                  g.targetEur && g.targetEur > 0
                    ? Math.max(0, Math.min(100, (bal / g.targetEur) * 100))
                    : null;
                const reached = pct !== null && pct >= 100;
                return (
                  <div key={g.id} className="space-y-1">
                    <div className="flex items-center justify-between text-xs gap-2">
                      <span className="font-medium text-slate-100 truncate">{g.name}</span>
                      <span className="font-mono-tabular text-slate-300 shrink-0">
                        {formatEur(bal)}
                        {g.targetEur ? ` / ${formatEur(g.targetEur)} (${Math.round(pct ?? 0)}%)` : ''}
                      </span>
                    </div>
                    {pct !== null && (
                      <div className="h-1.5 w-full rounded-full bg-[#090D16] overflow-hidden">
                        <div
                          className={`h-full transition-all ${
                            reached ? 'bg-emerald-500' : 'bg-blue-500'
                          }`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section className="p-4 rounded-xl bg-[#0D1320] border border-white/[0.08] space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-sm font-semibold text-slate-100">
                Balance &amp; Goal Alerts
              </h3>
              <p className="text-[11px] text-slate-400">
                Real-time integrity, threshold, and milestone checks
              </p>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const parsed = Number(thresholdInput.replace(',', '.'));
                if (Number.isFinite(parsed) && parsed >= 0) {
                  void onUpdateThreshold(parsed);
                }
              }}
              className="flex items-center gap-1.5"
            >
              <label htmlFor="low-balance-threshold" className="text-[11px] text-slate-400">
                Low alert €:
              </label>
              <input
                id="low-balance-threshold"
                type="number"
                min={0}
                step={10}
                value={thresholdInput}
                onChange={(e) => setThresholdInput(e.target.value)}
                className="w-20 h-7 px-2 rounded bg-[#090D16] border border-white/[0.1] font-mono-tabular text-xs text-slate-100"
              />
              <button
                type="submit"
                className="h-7 px-2.5 rounded bg-[#141C2B] hover:bg-[#1C273C] border border-white/[0.08] text-[11px] font-medium text-slate-200"
              >
                Set
              </button>
            </form>
          </div>

          {derived.alerts.length === 0 ? (
            <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/30 flex items-center gap-2 text-xs text-emerald-200">
              <CheckCircle2 size={15} className="shrink-0" />
              <span>All accounts, goals, and monthly balances reconcile cleanly with no warnings.</span>
            </div>
          ) : (
            <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
              {derived.alerts.map((alert) => {
                const tone =
                  alert.severity === 'error'
                    ? 'bg-rose-500/12 border-rose-500/35 text-rose-200'
                    : alert.severity === 'warning'
                      ? 'bg-amber-500/12 border-amber-500/35 text-amber-200'
                      : alert.severity === 'success'
                        ? 'bg-emerald-500/12 border-emerald-500/35 text-emerald-200'
                        : 'bg-blue-500/12 border-blue-500/35 text-blue-200';
                const Icon =
                  alert.severity === 'error'
                    ? ShieldAlert
                    : alert.severity === 'warning'
                      ? AlertTriangle
                      : alert.severity === 'success'
                        ? CheckCircle2
                        : Info;

                return (
                  <div
                    key={alert.id}
                    className={`p-2.5 rounded-lg border flex items-start justify-between gap-3 text-xs ${tone}`}
                  >
                    <div className="flex items-start gap-2 min-w-0">
                      <Icon size={14} className="shrink-0 mt-0.5" />
                      <div className="min-w-0">
                        <p className="font-medium">{alert.title}</p>
                        <p className="text-[11px] opacity-85 mt-0.5">{alert.detail}</p>
                      </div>
                    </div>
                    {alert.targetTab && (
                      <button
                        type="button"
                        onClick={() => onJumpToTab(alert.targetTab!)}
                        className="text-[11px] font-semibold underline underline-offset-2 shrink-0"
                      >
                        View
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
