import { useMemo, useState } from 'react';
import type {
  CognitiveScript,
  ExperimentPact,
  FieldNote,
  PlusMinusNextEntry,
  ResistanceCheckIn,
} from '../../shared/types/index.ts';
import { addDays, getTodayKey, parseDateKey } from '../../shared/utils/dateUtils.ts';

interface CuriosityHeatmapProps {
  pacts: ExperimentPact[];
  fieldNotes: FieldNote[];
  cognitiveScripts: CognitiveScript[];
  resistanceLogs: ResistanceCheckIn[];
  plusMinusNext: PlusMinusNextEntry[];
}

interface DayBreakdown {
  dateKey: string;
  checkInsDone: number;
  checkInsObserved: number;
  fieldNotes: number;
  scripts: number;
  resistance: number;
  reviews: number;
  total: number;
}

const MONTH_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

function createEmptyDay(dateKey: string): DayBreakdown {
  return {
    dateKey,
    checkInsDone: 0,
    checkInsObserved: 0,
    fieldNotes: 0,
    scripts: 0,
    resistance: 0,
    reviews: 0,
    total: 0,
  };
}

export function CuriosityHeatmap({
  pacts,
  fieldNotes,
  cognitiveScripts,
  resistanceLogs,
  plusMinusNext,
}: CuriosityHeatmapProps) {
  const todayKey = getTodayKey();
  const [hoveredDate, setHoveredDate] = useState<string | null>(null);

  const { weeks, monthLabels, dayMap, activeDays, totalSignals } = useMemo(() => {
    const map = new Map<string, DayBreakdown>();
    const touch = (dateKey: string): DayBreakdown => {
      let entry = map.get(dateKey);
      if (!entry) {
        entry = createEmptyDay(dateKey);
        map.set(dateKey, entry);
      }
      return entry;
    };

    for (const pact of pacts) {
      for (const ci of pact.checkIns) {
        const entry = touch(ci.date);
        if (ci.status === 'skipped-data') {
          entry.checkInsObserved += 1;
        } else {
          entry.checkInsDone += 1;
        }
        entry.total += 1;
      }
    }

    for (const note of fieldNotes) {
      const entry = touch(note.date);
      entry.fieldNotes += 1;
      entry.total += 1;
    }

    for (const script of cognitiveScripts) {
      const dateKey = script.createdAt.slice(0, 10);
      if (/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) {
        const entry = touch(dateKey);
        entry.scripts += 1;
        entry.total += 1;
      }
    }

    for (const resLog of resistanceLogs) {
      const entry = touch(resLog.date);
      entry.resistance += 1;
      entry.total += 1;
    }

    for (const review of plusMinusNext) {
      const entry = touch(review.date);
      entry.reviews += 1;
      entry.total += 1;
    }

    const totalWeeks = 26;
    const todayDt = parseDateKey(todayKey);
    const todayDow = todayDt.getDay(); // 0=Sun..6=Sat
    const startSunday = addDays(todayKey, -((totalWeeks - 1) * 7 + todayDow));

    const builtWeeks: DayBreakdown[][] = [];
    const labels: { weekIndex: number; label: string }[] = [];
    let lastMonth = -1;

    for (let w = 0; w < totalWeeks; w++) {
      const col: DayBreakdown[] = [];
      for (let d = 0; d < 7; d++) {
        const dateKey = addDays(startSunday, w * 7 + d);
        if (d === 0) {
          const dt = parseDateKey(dateKey);
          const m = dt.getMonth();
          if (m !== lastMonth) {
            labels.push({ weekIndex: w, label: MONTH_SHORT[m] });
            lastMonth = m;
          }
        }
        col.push(map.get(dateKey) ?? createEmptyDay(dateKey));
      }
      builtWeeks.push(col);
    }

    let daysCount = 0;
    let signalsCount = 0;
    for (const col of builtWeeks) {
      for (const cell of col) {
        if (cell.dateKey <= todayKey && cell.total > 0) {
          daysCount += 1;
          signalsCount += cell.total;
        }
      }
    }

    return {
      weeks: builtWeeks,
      monthLabels: labels,
      dayMap: map,
      activeDays: daysCount,
      totalSignals: signalsCount,
    };
  }, [pacts, fieldNotes, cognitiveScripts, resistanceLogs, plusMinusNext, todayKey]);

  const inspected = useMemo(() => {
    const key = hoveredDate ?? todayKey;
    return dayMap.get(key) ?? createEmptyDay(key);
  }, [hoveredDate, todayKey, dayMap]);

  function getCellClass(day: DayBreakdown): string {
    if (day.dateKey > todayKey) {
      return 'bg-transparent border border-white/[0.03] opacity-30';
    }
    if (day.total === 0) {
      return 'bg-[#141C2B] border border-white/[0.06] hover:border-slate-500/50';
    }
    if (day.total === 1) {
      return 'bg-emerald-950/90 border border-emerald-700/50 hover:border-emerald-400';
    }
    if (day.total === 2) {
      return 'bg-emerald-800/80 border border-emerald-500/50 hover:border-emerald-300';
    }
    if (day.total <= 4) {
      return 'bg-emerald-600/85 border border-emerald-400/60 hover:border-emerald-200';
    }
    return 'bg-emerald-400 border border-emerald-200 hover:border-white';
  }

  return (
    <section className="rounded-xl bg-[#0F1624] border border-white/[0.08] p-4 flex flex-col justify-between gap-3">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <div>
          <h3 className="font-display text-sm font-semibold text-slate-100">
            Curiosity Contribution Grid
          </h3>
          <p className="text-xs text-slate-400 mt-0.5">
            Every Pact check-in, neutral skip observation, field note, and reflection adds data — quiet days never break progress.
          </p>
        </div>

        <div className="font-mono-tabular text-xs text-slate-300 flex items-center gap-2 shrink-0">
          <span>{totalSignals} signals</span>
          <span className="text-slate-600">·</span>
          <span>{activeDays} active days (6 mo)</span>
        </div>
      </div>

      {/* Heatmap Matrix */}
      <div className="overflow-x-auto pb-1">
        <div className="inline-flex flex-col gap-1 min-w-max">
          {/* Month Headers */}
          <div className="flex items-center pl-7 h-4 relative text-[10px] font-mono-tabular text-slate-500">
            {monthLabels.map((m) => (
              <span
                key={`${m.weekIndex}-${m.label}`}
                style={{ left: `${28 + m.weekIndex * 15}px` }}
                className="absolute top-0"
              >
                {m.label}
              </span>
            ))}
          </div>

          <div className="flex items-start gap-1.5">
            {/* Weekday Legend */}
            <div className="grid grid-rows-7 gap-[3px] text-[10px] text-slate-500 w-5 pt-[1px] select-none">
              <span className="h-[12px]" />
              <span className="h-[12px] leading-[12px]">M</span>
              <span className="h-[12px]" />
              <span className="h-[12px] leading-[12px]">W</span>
              <span className="h-[12px]" />
              <span className="h-[12px] leading-[12px]">F</span>
              <span className="h-[12px]" />
            </div>

            {/* 26 Week Columns */}
            <div className="flex gap-[3px]">
              {weeks.map((week, wIdx) => (
                <div key={wIdx} className="grid grid-rows-7 gap-[3px]">
                  {week.map((day) => {
                    const isFuture = day.dateKey > todayKey;
                    const isSelected = inspected.dateKey === day.dateKey;
                    return (
                      <button
                        key={day.dateKey}
                        type="button"
                        disabled={isFuture}
                        onMouseEnter={() => setHoveredDate(day.dateKey)}
                        onFocus={() => setHoveredDate(day.dateKey)}
                        aria-label={`${day.dateKey}: ${day.total} experiment signals`}
                        className={`w-[12px] h-[12px] rounded-[3px] transition-colors ${getCellClass(
                          day
                        )} ${isSelected && !isFuture ? 'ring-1 ring-white/80' : ''}`}
                      />
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Footer Inspection Readout + Legend */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-white/[0.06] text-xs">
        <div className="font-mono-tabular text-slate-300 flex flex-wrap items-center gap-2">
          <span className="text-slate-100 font-medium">{inspected.dateKey}</span>
          <span className="text-slate-600">·</span>
          {inspected.total === 0 ? (
            <span className="text-slate-500">Quiet observation day</span>
          ) : (
            <span className="text-emerald-300">
              {inspected.checkInsDone} done · {inspected.checkInsObserved} skipped-data ·{' '}
              {inspected.fieldNotes} notes · {inspected.scripts} scripts ·{' '}
              {inspected.resistance} triple-checks · {inspected.reviews} reviews
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 text-[11px] text-slate-400 shrink-0">
          <span>Rest</span>
          <span className="w-2.5 h-2.5 rounded-[2px] bg-[#141C2B] border border-white/[0.08]" />
          <span className="w-2.5 h-2.5 rounded-[2px] bg-emerald-950/90 border border-emerald-700/50" />
          <span className="w-2.5 h-2.5 rounded-[2px] bg-emerald-800/80" />
          <span className="w-2.5 h-2.5 rounded-[2px] bg-emerald-600/85" />
          <span className="w-2.5 h-2.5 rounded-[2px] bg-emerald-400" />
          <span>Flow</span>
        </div>
      </div>
    </section>
  );
}
