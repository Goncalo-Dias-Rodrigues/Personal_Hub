import { Plus, Repeat, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useCalendar } from '../context/CalendarContext';
import type { ExpandedCalendarEvent } from '../types/calendar';
import { CATEGORY_COLORS } from '../utils/categoryColors';
import {
  formatMinutes,
  getMonthGridDays,
  getTodayKey,
} from '../utils/dateUtils';
import { expandEventsForRange } from '../utils/recurrence';

interface MonthViewProps {
  onCreateOnDate: (dateKey: string) => void;
  onSelectEvent: (eventId: string, occurrenceDate: string) => void;
}

const WEEKDAY_HEADERS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function MonthView({ onCreateOnDate, onSelectEvent }: MonthViewProps) {
  const {
    events,
    categories,
    anchorDate,
    setAnchorDate,
    setViewMode,
    searchQuery,
    use24h,
  } = useCalendar();

  const [overflowDay, setOverflowDay] = useState<string | null>(null);
  const todayKey = getTodayKey();

  const cells = useMemo(() => getMonthGridDays(anchorDate), [anchorDate]);
  const rangeStart = cells[0]?.dateKey ?? anchorDate;
  const rangeEnd = cells[cells.length - 1]?.dateKey ?? anchorDate;

  const categoryMap = useMemo(
    () => new Map(categories.map((c) => [c.id, c])),
    [categories]
  );

  const visibleCategoryIds = useMemo(
    () => new Set(categories.filter((c) => c.visible).map((c) => c.id)),
    [categories]
  );

  const eventsByDate = useMemo(() => {
    const expanded = expandEventsForRange(events, rangeStart, rangeEnd);
    const q = searchQuery.trim().toLowerCase();
    const map = new Map<string, ExpandedCalendarEvent[]>();

    for (const ev of expanded) {
      if (!visibleCategoryIds.has(ev.categoryId)) continue;
      if (
        q &&
        !ev.title.toLowerCase().includes(q) &&
        !ev.description.toLowerCase().includes(q) &&
        !ev.location.toLowerCase().includes(q)
      ) {
        continue;
      }
      const list = map.get(ev.occurrenceDate) ?? [];
      list.push(ev);
      map.set(ev.occurrenceDate, list);
    }
    return map;
  }, [events, rangeStart, rangeEnd, visibleCategoryIds, searchQuery]);

  const overflowEvents = overflowDay ? eventsByDate.get(overflowDay) ?? [] : [];

  return (
    <div className="flex flex-col h-full bg-[#090D16] select-none overflow-hidden relative">
      {/* Weekday Header Row */}
      <div className="grid grid-cols-7 border-b border-white/[0.08] bg-[#0B101B] shrink-0">
        {WEEKDAY_HEADERS.map((dayName) => (
          <div
            key={dayName}
            className="px-3 py-2 text-xs font-medium text-slate-400 border-r last:border-r-0 border-white/[0.06]"
          >
            {dayName}
          </div>
        ))}
      </div>

      {/* 6-Row Month Grid */}
      <div className="flex-1 grid grid-cols-7 grid-rows-6 min-h-0">
        {cells.map((cell) => {
          const dayEvents = eventsByDate.get(cell.dateKey) ?? [];
          const isToday = cell.dateKey === todayKey;
          const isSelected = cell.dateKey === anchorDate;
          const maxVisible = 3;
          const visibleList = dayEvents.slice(0, maxVisible);
          const hiddenCount = Math.max(0, dayEvents.length - maxVisible);

          return (
            <div
              key={cell.dateKey}
              onClick={() => setAnchorDate(cell.dateKey)}
              onDoubleClick={() => onCreateOnDate(cell.dateKey)}
              className={`group border-r border-b border-white/[0.06] [&:nth-child(7n)]:border-r-0 p-2 flex flex-col min-h-0 transition-colors ${
                cell.inMonth ? 'bg-[#090D16]' : 'bg-[#070A12]'
              } ${isSelected ? 'ring-1 ring-inset ring-blue-500/50 bg-blue-500/[0.03]' : ''}`}
            >
              <div className="flex items-center justify-between mb-1.5 shrink-0">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setAnchorDate(cell.dateKey);
                    setViewMode('day');
                  }}
                  title="Open Day view"
                  className={`font-mono-tabular text-xs font-semibold h-6 min-w-6 px-1.5 rounded flex items-center justify-center transition-colors ${
                    isToday
                      ? 'bg-blue-600 text-white'
                      : cell.inMonth
                        ? 'text-slate-200 hover:bg-white/[0.08]'
                        : 'text-slate-600 hover:bg-white/[0.05]'
                  }`}
                >
                  {cell.dayNumber}
                </button>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onCreateOnDate(cell.dateKey);
                  }}
                  aria-label={`Add event on ${cell.dateKey}`}
                  className="opacity-0 group-hover:opacity-100 focus:opacity-100 p-1 rounded text-slate-400 hover:text-white hover:bg-white/[0.08] transition-opacity"
                >
                  <Plus size={12} />
                </button>
              </div>

              <div className="space-y-1 overflow-hidden flex-1 min-h-0">
                {visibleList.map((ev) => {
                  const cat = categoryMap.get(ev.categoryId);
                  const style =
                    CATEGORY_COLORS[cat?.colorKey ?? 'cobalt'] ??
                    CATEGORY_COLORS.cobalt;
                  return (
                    <button
                      key={ev.instanceKey}
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectEvent(ev.id, ev.occurrenceDate);
                      }}
                      className={`w-full text-left px-1.5 py-0.5 rounded border text-[11px] flex items-center gap-1.5 truncate transition-colors ${style.monthChipClass}`}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full shrink-0 ${style.swatchClass}`}
                      />
                      {!ev.isAllDay && (
                        <span className="font-mono-tabular text-[10px] opacity-80 shrink-0">
                          {formatMinutes(ev.startMinutes, use24h)}
                        </span>
                      )}
                      <span className="truncate font-medium">{ev.title}</span>
                      {ev.recurrence.frequency !== 'none' && (
                        <Repeat size={10} className="shrink-0 opacity-70 ml-auto" />
                      )}
                    </button>
                  );
                })}

                {hiddenCount > 0 && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setOverflowDay(cell.dateKey);
                    }}
                    className="w-full text-left px-1.5 py-0.5 text-[11px] font-medium text-slate-400 hover:text-slate-100 transition-colors"
                  >
                    +{hiddenCount} more
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Overflow Day Events Modal */}
      {overflowDay && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setOverflowDay(null);
          }}
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-sm rounded-xl bg-[#111827] border border-white/[0.12] shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3 border-b border-white/[0.08]">
              <span className="font-mono-tabular text-sm font-semibold text-white">
                {overflowDay}
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    const target = overflowDay;
                    setOverflowDay(null);
                    onCreateOnDate(target);
                  }}
                  className="px-2.5 py-1 rounded text-xs font-medium text-blue-300 hover:bg-blue-500/15"
                >
                  + Add
                </button>
                <button
                  type="button"
                  onClick={() => setOverflowDay(null)}
                  aria-label="Close"
                  className="p-1 rounded text-slate-400 hover:text-white"
                >
                  <X size={15} />
                </button>
              </div>
            </div>
            <div className="p-3 space-y-1.5 max-h-80 overflow-y-auto">
              {overflowEvents.map((ev) => {
                const cat = categoryMap.get(ev.categoryId);
                const style =
                  CATEGORY_COLORS[cat?.colorKey ?? 'cobalt'] ??
                  CATEGORY_COLORS.cobalt;
                return (
                  <button
                    key={ev.instanceKey}
                    type="button"
                    onClick={() => {
                      setOverflowDay(null);
                      onSelectEvent(ev.id, ev.occurrenceDate);
                    }}
                    className={`w-full text-left px-3 py-2 rounded-lg border flex items-center justify-between gap-2 ${style.blockClass} ${style.hoverBlockClass}`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`w-2 h-2 rounded-full shrink-0 ${style.swatchClass}`}
                      />
                      <span
                        className={`text-xs font-medium truncate ${style.titleClass}`}
                      >
                        {ev.title}
                      </span>
                    </div>
                    <span
                      className={`font-mono-tabular text-[11px] shrink-0 ${style.metaClass}`}
                    >
                      {ev.isAllDay
                        ? 'All day'
                        : `${formatMinutes(ev.startMinutes, use24h)}`}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
