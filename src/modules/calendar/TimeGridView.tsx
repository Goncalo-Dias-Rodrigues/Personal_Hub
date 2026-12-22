import { Check, Plus, Repeat } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import { useCalendar } from '../../context/CalendarContext.tsx';
import type { ExpandedCalendarEvent, TaskItem } from '../../shared/types/index.ts';
import { CATEGORY_COLORS } from '../../shared/utils/categoryColors.ts';
import {
  formatDuration,
  formatHourLabel,
  formatMinutes,
  formatShortDayHeader,
  getTodayKey,
  getWeekDays,
  snapMinutes,
} from '../../shared/utils/dateUtils.ts';
import {
  computeOverlapLayout,
  expandEventsForRange,
  getEventOccurrenceDatesInRange,
} from '../../shared/utils/recurrence.ts';
import { isTaskInAppMode } from '../../shared/utils/taskMode.ts';

const HOUR_HEIGHT = 64; // px per hour
const DEFAULT_START_HOUR = 7;

interface TimeGridViewProps {
  mode: 'day' | 'week';
  onCreateRange: (preset: {
    date: string;
    startMinutes: number;
    endMinutes: number;
    isAllDay?: boolean;
  }) => void;
  onSelectEvent: (eventId: string, occurrenceDate: string) => void;
  onSelectTask: (task: TaskItem) => void;
}

type DragOperation =
  | {
      kind: 'create';
      dateKey: string;
      anchorMinutes: number;
      currentMinutes: number;
      moved: boolean;
      startY: number;
    }
  | {
      kind: 'move';
      event: ExpandedCalendarEvent;
      origColIndex: number;
      targetColIndex: number;
      origStart: number;
      origEnd: number;
      deltaMinutes: number;
      startX: number;
      startY: number;
      moved: boolean;
    }
  | {
      kind: 'resize';
      event: ExpandedCalendarEvent;
      origEnd: number;
      currentEnd: number;
      startY: number;
      moved: boolean;
    };

interface PendingRecurringMove {
  event: ExpandedCalendarEvent;
  nextDate: string;
  nextStart: number;
  nextEnd: number;
}

export function TimeGridView({
  mode,
  onCreateRange,
  onSelectEvent,
  onSelectTask,
}: TimeGridViewProps) {
  const {
    appMode,
    events,
    tasks,
    categories,
    anchorDate,
    searchQuery,
    use24h,
    showDueTasksOnCalendar,
    settings,
    updateSettings,
    updateEvent,
    updateTask,
    setAnchorDate,
    materializeTasksForRange,
  } = useCalendar();

  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const columnsContainerRef = useRef<HTMLDivElement | null>(null);

  const showEarlyHours = settings.showEarlyHours;
  const setShowEarlyHours = (
    updater: boolean | ((prev: boolean) => boolean)
  ) => {
    const nextVal =
      typeof updater === 'function' ? updater(showEarlyHours) : updater;
    void updateSettings({ showEarlyHours: nextVal });
  };
  const [dragOp, setDragOp] = useState<DragOperation | null>(null);
  const [pendingRecurring, setPendingRecurring] =
    useState<PendingRecurringMove | null>(null);
  const [nowMinutes, setNowMinutes] = useState(() => {
    const now = new Date();
    return now.getHours() * 60 + now.getMinutes();
  });

  const startHour = showEarlyHours ? 0 : DEFAULT_START_HOUR;
  const startMinutesOffset = startHour * 60;
  const visibleMinutes = (24 - startHour) * 60;
  const hours = useMemo(
    () => Array.from({ length: 24 - startHour }, (_, i) => startHour + i),
    [startHour]
  );
  const gridHeight = hours.length * HOUR_HEIGHT;

  const todayKey = getTodayKey();

  useEffect(() => {
    const id = window.setInterval(() => {
      const now = new Date();
      setNowMinutes(now.getHours() * 60 + now.getMinutes());
    }, 30_000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = 0;
    }
  }, [mode]);

  const visibleDays = useMemo(() => {
    return mode === 'day' ? [anchorDate] : getWeekDays(anchorDate);
  }, [mode, anchorDate]);

  const rangeStart = visibleDays[0];
  const rangeEnd = visibleDays[visibleDays.length - 1];

  useEffect(() => {
    const needsMaterialize = events.some((ev) => {
      if (ev.recurrence.frequency === 'none') return false;
      if (ev.autoCreateOccurrenceTasks === false) return false;
      const enabled = Boolean(
        ev.autoCreateOccurrenceTasks ||
          ev.linkedTaskId ||
          (ev.occurrenceTaskIds && Object.keys(ev.occurrenceTaskIds).length > 0)
      );
      if (!enabled) return false;
      const occs = getEventOccurrenceDatesInRange(ev, rangeStart, rangeEnd);
      const skipped = new Set(ev.skippedTaskDates ?? []);
      return occs.some(
        (d) => !skipped.has(d) && !ev.occurrenceTaskIds?.[d]
      );
    });
    if (needsMaterialize) {
      void materializeTasksForRange(rangeStart, rangeEnd);
    }
  }, [events, rangeStart, rangeEnd, materializeTasksForRange]);

  const categoryMap = useMemo(
    () => new Map(categories.map((c) => [c.id, c])),
    [categories]
  );

  const taskMap = useMemo(
    () => new Map(tasks.map((t) => [t.id, t])),
    [tasks]
  );

  const visibleCategoryIds = useMemo(
    () => new Set(categories.filter((c) => c.visible).map((c) => c.id)),
    [categories]
  );

  const filteredEvents = useMemo(() => {
    const expanded = expandEventsForRange(events, rangeStart, rangeEnd);
    const q = searchQuery.trim().toLowerCase();
    return expanded.filter((ev) => {
      if (!visibleCategoryIds.has(ev.categoryId)) return false;
      if (!q) return true;
      return (
        ev.title.toLowerCase().includes(q) ||
        ev.description.toLowerCase().includes(q) ||
        ev.location.toLowerCase().includes(q)
      );
    });
  }, [events, rangeStart, rangeEnd, visibleCategoryIds, searchQuery]);

  const dueTasksByDay = useMemo(() => {
    const map = new Map<string, TaskItem[]>();
    if (!showDueTasksOnCalendar) return map;
    const q = searchQuery.trim().toLowerCase();
    for (const t of tasks) {
      if (!isTaskInAppMode(t, appMode)) continue;
      if (!t.dueDate || t.dueDate < rangeStart || t.dueDate > rangeEnd) continue;
      if (!visibleCategoryIds.has(t.categoryId)) continue;
      if (q && !t.title.toLowerCase().includes(q)) continue;
      const list = map.get(t.dueDate) ?? [];
      list.push(t);
      map.set(t.dueDate, list);
    }
    return map;
  }, [
    tasks,
    appMode,
    showDueTasksOnCalendar,
    rangeStart,
    rangeEnd,
    visibleCategoryIds,
    searchQuery,
  ]);

  const eventsByDay = useMemo(() => {
    const map = new Map<
      string,
      {
        allDay: ExpandedCalendarEvent[];
        positioned: ReturnType<typeof computeOverlapLayout>;
      }
    >();
    for (const day of visibleDays) {
      const dayAll = filteredEvents.filter((e) => e.occurrenceDate === day);
      const allDay = dayAll.filter((e) => e.isAllDay);
      const timed = dayAll.filter((e) => !e.isAllDay);
      map.set(day, {
        allDay,
        positioned: computeOverlapLayout(timed),
      });
    }
    return map;
  }, [filteredEvents, visibleDays]);

  const earlyHiddenCount = useMemo(() => {
    if (showEarlyHours) return 0;
    return filteredEvents.filter(
      (e) => !e.isAllDay && e.startMinutes < startMinutesOffset
    ).length;
  }, [filteredEvents, showEarlyHours, startMinutesOffset]);

  const hasAllDayOrDueStrip = useMemo(() => {
    for (const day of visibleDays) {
      if ((eventsByDay.get(day)?.allDay.length ?? 0) > 0) return true;
      if ((dueTasksByDay.get(day)?.length ?? 0) > 0) return true;
    }
    return false;
  }, [eventsByDay, dueTasksByDay, visibleDays]);

  useEffect(() => {
    if (!dragOp) return;

    function getMinutesFromClientY(clientY: number): number {
      const container = columnsContainerRef.current;
      if (!container) return 540;
      const rect = container.getBoundingClientRect();
      const relY = clientY - rect.top;
      const rawMinutes = startMinutesOffset + (relY / gridHeight) * visibleMinutes;
      return Math.max(
        startMinutesOffset,
        Math.min(1440, snapMinutes(rawMinutes, 15))
      );
    }

    function getColIndexFromClientX(clientX: number): number {
      const container = columnsContainerRef.current;
      if (!container) return 0;
      const rect = container.getBoundingClientRect();
      const relX = Math.max(0, Math.min(rect.width - 1, clientX - rect.left));
      return Math.max(
        0,
        Math.min(visibleDays.length - 1, Math.floor((relX / rect.width) * visibleDays.length))
      );
    }

    function onPointerMove(e: PointerEvent) {
      setDragOp((prev) => {
        if (!prev) return null;
        if (prev.kind === 'create') {
          const nextMins = getMinutesFromClientY(e.clientY);
          const moved = prev.moved || Math.abs(e.clientY - prev.startY) > 6;
          return { ...prev, currentMinutes: nextMins, moved };
        }
        if (prev.kind === 'move') {
          const moved =
            prev.moved ||
            Math.hypot(e.clientX - prev.startX, e.clientY - prev.startY) > 5;
          const dy = e.clientY - prev.startY;
          const deltaMins = snapMinutes((dy / gridHeight) * visibleMinutes, 15);
          const duration = prev.origEnd - prev.origStart;
          const clampedDelta = Math.max(
            startMinutesOffset - prev.origStart,
            Math.min(1440 - duration - prev.origStart, deltaMins)
          );
          const nextCol = getColIndexFromClientX(e.clientX);
          return {
            ...prev,
            moved,
            deltaMinutes: clampedDelta,
            targetColIndex: nextCol,
          };
        }
        if (prev.kind === 'resize') {
          const moved = prev.moved || Math.abs(e.clientY - prev.startY) > 4;
          const nextEnd = Math.max(
            prev.event.startMinutes + 15,
            Math.min(1440, getMinutesFromClientY(e.clientY))
          );
          return { ...prev, moved, currentEnd: nextEnd };
        }
        return prev;
      });
    }

    function onPointerUp() {
      setDragOp((current) => {
        if (!current) return null;

        if (current.kind === 'create') {
          if (!current.moved) {
            const start = Math.min(1380, current.anchorMinutes);
            const end = Math.min(1440, start + 60);
            onCreateRange({
              date: current.dateKey,
              startMinutes: start,
              endMinutes: end,
            });
          } else {
            const start = Math.min(current.anchorMinutes, current.currentMinutes);
            const rawEnd = Math.max(current.anchorMinutes, current.currentMinutes);
            const end = Math.min(1440, Math.max(start + 15, rawEnd));
            onCreateRange({
              date: current.dateKey,
              startMinutes: start,
              endMinutes: end,
            });
          }
          return null;
        }

        if (current.kind === 'move') {
          if (!current.moved) {
            onSelectEvent(current.event.id, current.event.occurrenceDate);
            return null;
          }
          const nextDate = visibleDays[current.targetColIndex] ?? current.event.occurrenceDate;
          const nextStart = current.origStart + current.deltaMinutes;
          const nextEnd = current.origEnd + current.deltaMinutes;
          if (
            nextDate !== current.event.occurrenceDate ||
            nextStart !== current.origStart
          ) {
            if (current.event.recurrence.frequency !== 'none') {
              setPendingRecurring({
                event: current.event,
                nextDate,
                nextStart,
                nextEnd,
              });
            } else {
              updateEvent(current.event.id, {
                date: nextDate,
                startMinutes: nextStart,
                endMinutes: nextEnd,
              });
            }
          }
          return null;
        }

        if (current.kind === 'resize') {
          if (current.moved && current.currentEnd !== current.origEnd) {
            if (current.event.recurrence.frequency !== 'none') {
              setPendingRecurring({
                event: current.event,
                nextDate: current.event.occurrenceDate,
                nextStart: current.event.startMinutes,
                nextEnd: current.currentEnd,
              });
            } else {
              updateEvent(current.event.id, {
                endMinutes: current.currentEnd,
              });
            }
          }
          return null;
        }

        return null;
      });
    }

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
    };
  }, [
    dragOp,
    visibleDays,
    onCreateRange,
    onSelectEvent,
    updateEvent,
    gridHeight,
    startMinutesOffset,
    visibleMinutes,
  ]);

  function handleSlotPointerDown(
    e: ReactPointerEvent<HTMLDivElement>,
    dateKey: string
  ) {
    if (e.button !== 0) return;
    const container = columnsContainerRef.current;
    if (!container) return;
    const rect = container.getBoundingClientRect();
    const relY = e.clientY - rect.top;
    const anchorMins = Math.max(
      startMinutesOffset,
      Math.min(
        1425,
        snapMinutes(startMinutesOffset + (relY / gridHeight) * visibleMinutes, 15)
      )
    );
    setDragOp({
      kind: 'create',
      dateKey,
      anchorMinutes: anchorMins,
      currentMinutes: Math.min(1440, anchorMins + 60),
      moved: false,
      startY: e.clientY,
    });
  }

  async function resolvePendingRecurring(scope: 'single' | 'series') {
    if (!pendingRecurring) return;
    const { event, nextDate, nextStart, nextEnd } = pendingRecurring;
    setPendingRecurring(null);
    await updateEvent(
      event.id,
      {
        date: scope === 'series' ? event.date : nextDate,
        startMinutes: nextStart,
        endMinutes: nextEnd,
      },
      {
        scope,
        occurrenceDate: event.occurrenceDate,
      }
    );
  }

  return (
    <div className="flex flex-col h-full bg-[#090D16] select-none overflow-hidden relative">
      {/* Sticky Day Column Headers */}
      <div className="shrink-0 border-b border-white/[0.08] bg-[#0B101B]">
        <div className="flex">
          <div className="w-16 shrink-0 border-r border-white/[0.06] flex flex-col items-end justify-end pr-2 pb-1.5 gap-0.5">
            <button
              type="button"
              onClick={() => setShowEarlyHours((prev) => !prev)}
              title={
                showEarlyHours
                  ? 'Hide 00:00–07:00 early hours'
                  : 'Show 00:00–07:00 early hours'
              }
              aria-pressed={showEarlyHours}
              className={`font-mono-tabular text-[10px] px-1.5 py-0.5 rounded border transition-colors ${
                showEarlyHours
                  ? 'bg-blue-500/20 border-blue-400/50 text-blue-200'
                  : earlyHiddenCount > 0
                    ? 'bg-amber-500/15 border-amber-400/40 text-amber-200'
                    : 'bg-white/[0.04] border-white/[0.08] text-slate-400 hover:text-slate-100'
              }`}
            >
              {showEarlyHours ? '00–24h' : '07–24h'}
            </button>
          </div>

          <div
            className="flex-1 grid"
            style={{ gridTemplateColumns: `repeat(${visibleDays.length}, minmax(0, 1fr))` }}
          >
            {visibleDays.map((day) => {
              const { weekday, dayNum } = formatShortDayHeader(day);
              const isToday = day === todayKey;
              const isSelected = day === anchorDate;
              return (
                <div
                  key={day}
                  className={`px-3 py-2.5 border-r last:border-r-0 border-white/[0.06] flex items-center justify-between gap-2 ${
                    isToday ? 'bg-blue-500/[0.06]' : ''
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setAnchorDate(day)}
                    className="flex items-center gap-2 text-left group"
                  >
                    <span
                      className={`text-xs font-medium ${
                        isToday ? 'text-blue-300' : 'text-slate-400 group-hover:text-slate-200'
                      }`}
                    >
                      {weekday}
                    </span>
                    <span
                      className={`font-mono-tabular text-sm font-semibold w-7 h-7 rounded-md flex items-center justify-center transition-colors ${
                        isToday
                          ? 'bg-blue-600 text-white'
                          : isSelected
                            ? 'bg-white/[0.09] text-slate-100'
                            : 'text-slate-200 group-hover:bg-white/[0.06]'
                      }`}
                    >
                      {dayNum}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      onCreateRange({
                        date: day,
                        startMinutes: 540,
                        endMinutes: 600,
                      })
                    }
                    title={`Schedule event on ${day}`}
                    aria-label={`Schedule event on ${day}`}
                    className="p-1 rounded text-slate-500 hover:text-slate-100 hover:bg-white/[0.07] transition-colors"
                  >
                    <Plus size={13} />
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        {/* All-Day Events & Due Tasks Strip */}
        {hasAllDayOrDueStrip && (
          <div className="flex border-t border-white/[0.06] bg-[#0D1320]">
            <div className="w-16 shrink-0 border-r border-white/[0.06] flex items-center justify-end pr-2.5 py-1.5">
              <span className="font-mono-tabular text-[10px] text-slate-500">
                DAY / DUE
              </span>
            </div>
            <div
              className="flex-1 grid"
              style={{
                gridTemplateColumns: `repeat(${visibleDays.length}, minmax(0, 1fr))`,
              }}
            >
              {visibleDays.map((day) => {
                const allDayEvents = eventsByDay.get(day)?.allDay ?? [];
                const dueTasks = dueTasksByDay.get(day) ?? [];
                return (
                  <div
                    key={day}
                    onDoubleClick={() =>
                      onCreateRange({
                        date: day,
                        startMinutes: 0,
                        endMinutes: 1440,
                        isAllDay: true,
                      })
                    }
                    className="p-1.5 border-r last:border-r-0 border-white/[0.06] space-y-1 min-h-[34px]"
                  >
                    {allDayEvents.map((ev) => {
                      const cat = categoryMap.get(ev.categoryId);
                      const style =
                        CATEGORY_COLORS[cat?.colorKey ?? 'cobalt'] ??
                        CATEGORY_COLORS.cobalt;
                      return (
                        <button
                          key={ev.instanceKey}
                          type="button"
                          onClick={() =>
                            onSelectEvent(ev.id, ev.occurrenceDate)
                          }
                          className={`w-full text-left px-2 py-1 rounded text-xs font-medium border truncate flex items-center gap-1.5 transition-colors ${style.blockClass} ${style.hoverBlockClass} ${style.titleClass}`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full shrink-0 ${style.swatchClass}`}
                          />
                          <span className="truncate">{ev.title}</span>
                        </button>
                      );
                    })}

                    {dueTasks.map((task) => {
                      const cat = categoryMap.get(task.categoryId);
                      const style =
                        CATEGORY_COLORS[cat?.colorKey ?? 'cobalt'] ??
                        CATEGORY_COLORS.cobalt;
                      return (
                        <div
                          key={task.id}
                          className="w-full px-2 py-1 rounded text-xs border border-white/[0.09] bg-[#131B2C] hover:border-white/[0.2] flex items-center gap-1.5"
                        >
                          <button
                            type="button"
                            onClick={() =>
                              updateTask(task.id, { completed: !task.completed })
                            }
                            aria-label={`Toggle ${task.title}`}
                            className={`w-3.5 h-3.5 rounded-[3px] border flex items-center justify-center shrink-0 ${
                              task.completed
                                ? 'bg-emerald-500 border-emerald-500 text-slate-950'
                                : 'border-slate-500 hover:border-blue-400'
                            }`}
                          >
                            {task.completed && <Check size={10} strokeWidth={2.8} />}
                          </button>
                          <span
                            className={`w-1.5 h-1.5 rounded-full shrink-0 ${style.swatchClass}`}
                          />
                          <button
                            type="button"
                            onClick={() => onSelectTask(task)}
                            className={`truncate text-left flex-1 ${
                              task.completed
                                ? 'line-through text-slate-500'
                                : 'text-slate-200 hover:text-blue-300'
                            }`}
                          >
                            Due: {task.title}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Empty-state hint banner */}
      {filteredEvents.length === 0 && (
        <div className="shrink-0 px-4 py-2 bg-[#0F1624] border-b border-white/[0.06] flex items-center justify-between gap-4 text-xs">
          <span className="text-slate-400">
            {searchQuery.trim()
              ? `No events match "${searchQuery.trim()}" in this ${mode}.`
              : `No events scheduled for this ${mode}. Click and drag anywhere on the timeline below to block time.`}
          </span>
          <button
            type="button"
            onClick={() =>
              onCreateRange({
                date: anchorDate,
                startMinutes: 540,
                endMinutes: 600,
              })
            }
            className="text-blue-400 hover:text-blue-300 font-medium whitespace-nowrap shrink-0"
          >
            + Add Event
          </button>
        </div>
      )}

      {/* Scrollable Time Grid (07:00–24:00 by default, or full 24h when toggled) */}
      <div
        ref={scrollContainerRef}
        className="flex-1 overflow-y-auto overflow-x-hidden relative"
      >
        <div className="flex relative" style={{ height: `${gridHeight}px` }}>
          <div className="w-16 shrink-0 border-r border-white/[0.06] bg-[#090D16] relative">
            {hours.map((hour) => (
              <div
                key={hour}
                style={{ height: `${HOUR_HEIGHT}px` }}
                className="relative pr-2.5 flex justify-end"
              >
                {(hour > 0 || startHour > 0) && (
                  <span
                    className={`font-mono-tabular text-[11px] text-slate-500 ${
                      hour === startHour ? 'mt-0.5' : '-translate-y-2'
                    }`}
                  >
                    {formatHourLabel(hour, use24h)}
                  </span>
                )}
              </div>
            ))}
          </div>

          <div
            ref={columnsContainerRef}
            className="flex-1 grid relative"
            style={{
              gridTemplateColumns: `repeat(${visibleDays.length}, minmax(0, 1fr))`,
            }}
          >
            <div className="absolute inset-0 pointer-events-none">
              {hours.map((hour) => (
                <div
                  key={hour}
                  style={{ height: `${HOUR_HEIGHT}px` }}
                  className="border-b border-white/[0.06] relative"
                >
                  <div className="absolute inset-x-0 top-1/2 border-b border-dashed border-white/[0.03]" />
                </div>
              ))}
            </div>

            {visibleDays.map((day, colIdx) => {
              const positioned = eventsByDay.get(day)?.positioned ?? [];
              const isToday = day === todayKey;

              const createGhost =
                dragOp?.kind === 'create' && dragOp.dateKey === day
                  ? {
                      start: dragOp.moved
                        ? Math.min(dragOp.anchorMinutes, dragOp.currentMinutes)
                        : dragOp.anchorMinutes,
                      end: dragOp.moved
                        ? Math.max(
                            Math.min(dragOp.anchorMinutes, dragOp.currentMinutes) + 15,
                            Math.max(dragOp.anchorMinutes, dragOp.currentMinutes)
                          )
                        : Math.min(1440, dragOp.anchorMinutes + 60),
                    }
                  : null;

              const moveGhost =
                dragOp?.kind === 'move' &&
                dragOp.moved &&
                dragOp.targetColIndex === colIdx
                  ? {
                      event: dragOp.event,
                      start: dragOp.origStart + dragOp.deltaMinutes,
                      end: dragOp.origEnd + dragOp.deltaMinutes,
                    }
                  : null;

              return (
                <div
                  key={day}
                  onPointerDown={(e) => handleSlotPointerDown(e, day)}
                  className={`relative border-r last:border-r-0 border-white/[0.06] cursor-crosshair ${
                    isToday ? 'bg-blue-500/[0.02]' : ''
                  }`}
                >
                  {isToday && nowMinutes >= startMinutesOffset && (
                    <div
                      style={{
                        top: `${
                          ((nowMinutes - startMinutesOffset) / visibleMinutes) * 100
                        }%`,
                      }}
                      className="absolute inset-x-0 z-20 pointer-events-none flex items-center"
                    >
                      <span className="w-2.5 h-2.5 -ml-1.5 rounded-full bg-amber-400 shadow-sm shadow-amber-500/40" />
                      <div className="flex-1 h-[1.5px] bg-amber-400/90" />
                    </div>
                  )}

                  {createGhost && (
                    <div
                      style={{
                        top: `${
                          ((Math.max(startMinutesOffset, createGhost.start) -
                            startMinutesOffset) /
                            visibleMinutes) *
                          100
                        }%`,
                        height: `${Math.max(
                          ((createGhost.end -
                            Math.max(startMinutesOffset, createGhost.start)) /
                            visibleMinutes) *
                            100,
                          1.2
                        )}%`,
                      }}
                      className="absolute inset-x-1 z-30 rounded-md bg-blue-500/25 border border-blue-400 px-2 py-1 pointer-events-none"
                    >
                      <div className="font-mono-tabular text-[11px] font-medium text-blue-100 truncate">
                        {formatMinutes(createGhost.start, use24h)} –{' '}
                        {formatMinutes(createGhost.end, use24h)} (
                        {formatDuration(createGhost.start, createGhost.end)})
                      </div>
                    </div>
                  )}

                  {moveGhost && moveGhost.end > startMinutesOffset && (
                    <div
                      style={{
                        top: `${
                          ((Math.max(startMinutesOffset, moveGhost.start) -
                            startMinutesOffset) /
                            visibleMinutes) *
                          100
                        }%`,
                        height: `${
                          ((moveGhost.end -
                            Math.max(startMinutesOffset, moveGhost.start)) /
                            visibleMinutes) *
                          100
                        }%`,
                      }}
                      className="absolute inset-x-1 z-30 rounded-md bg-blue-500/30 border border-dashed border-blue-300 px-2 py-1 pointer-events-none"
                    >
                      <p className="text-xs font-medium text-white truncate">
                        {moveGhost.event.title}
                      </p>
                      <p className="font-mono-tabular text-[11px] text-blue-100 truncate">
                        {formatMinutes(moveGhost.start, use24h)} –{' '}
                        {formatMinutes(moveGhost.end, use24h)}
                      </p>
                    </div>
                  )}

                  {positioned.map(({ event, columnIndex, totalColumns }) => {
                    const isBeingMoved =
                      dragOp?.kind === 'move' &&
                      dragOp.moved &&
                      dragOp.event.instanceKey === event.instanceKey;

                    const isBeingResized =
                      dragOp?.kind === 'resize' &&
                      dragOp.event.instanceKey === event.instanceKey;

                    const effectiveEnd = isBeingResized
                      ? dragOp.currentEnd
                      : event.endMinutes;
                    if (effectiveEnd <= startMinutesOffset) {
                      return null;
                    }
                    const clampedStart = Math.max(
                      startMinutesOffset,
                      event.startMinutes
                    );
                    const durationMins = effectiveEnd - clampedStart;

                    const topPct =
                      ((clampedStart - startMinutesOffset) / visibleMinutes) * 100;
                    const heightPct = Math.max(
                      (durationMins / visibleMinutes) * 100,
                      1.3
                    );
                    const widthPct = 100 / totalColumns;
                    const leftPct = columnIndex * widthPct;

                    const cat = categoryMap.get(event.categoryId);
                    const style =
                      CATEGORY_COLORS[cat?.colorKey ?? 'cobalt'] ??
                      CATEGORY_COLORS.cobalt;

                    const linkedTask = event.linkedTaskId
                      ? taskMap.get(event.linkedTaskId)
                      : undefined;
                    const isCompact = durationMins <= 40;

                    return (
                      <div
                        key={event.instanceKey}
                        onPointerDown={(e) => {
                          if (e.button !== 0) return;
                          e.stopPropagation();
                          setDragOp({
                            kind: 'move',
                            event,
                            origColIndex: colIdx,
                            targetColIndex: colIdx,
                            origStart: event.startMinutes,
                            origEnd: event.endMinutes,
                            deltaMinutes: 0,
                            startX: e.clientX,
                            startY: e.clientY,
                            moved: false,
                          });
                        }}
                        style={{
                          top: `${topPct}%`,
                          height: `${heightPct}%`,
                          left: `calc(${leftPct}% + 2px)`,
                          width: `calc(${widthPct}% - 4px)`,
                        }}
                        className={`group absolute z-10 rounded-md border px-2 py-1 cursor-grab active:cursor-grabbing overflow-hidden transition-colors ${
                          style.blockClass
                        } ${style.hoverBlockClass} ${
                          isBeingMoved ? 'opacity-35' : ''
                        }`}
                      >
                        <div className="flex items-start justify-between gap-1">
                          <div className="flex items-center gap-1.5 min-w-0">
                            {linkedTask ? (
                              <button
                                type="button"
                                onPointerDown={(e) => e.stopPropagation()}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  updateTask(linkedTask.id, {
                                    completed: !linkedTask.completed,
                                  });
                                }}
                                aria-label="Toggle linked task completion"
                                className={`w-3.5 h-3.5 rounded-[3px] border flex items-center justify-center shrink-0 ${
                                  linkedTask.completed
                                    ? 'bg-emerald-500 border-emerald-500 text-slate-950'
                                    : 'border-white/50 hover:border-white'
                                }`}
                              >
                                {linkedTask.completed && (
                                  <Check size={9} strokeWidth={3} />
                                )}
                              </button>
                            ) : (
                              <span
                                className={`w-1.5 h-1.5 rounded-full shrink-0 ${style.swatchClass}`}
                              />
                            )}
                            <span
                              className={`text-xs font-medium truncate ${
                                style.titleClass
                              } ${linkedTask?.completed ? 'line-through opacity-60' : ''}`}
                            >
                              {event.title}
                            </span>
                          </div>
                          {event.recurrence.frequency !== 'none' && (
                            <Repeat
                              size={11}
                              className={`shrink-0 mt-0.5 ${style.metaClass}`}
                            />
                          )}
                        </div>

                        {!isCompact && (
                          <p
                            className={`font-mono-tabular text-[11px] truncate mt-0.5 ${style.metaClass}`}
                          >
                            {formatMinutes(event.startMinutes, use24h)} –{' '}
                            {formatMinutes(effectiveEnd, use24h)}
                          </p>
                        )}

                        {durationMins >= 75 && event.location && (
                          <p
                            className={`text-[11px] truncate mt-0.5 ${style.metaClass}`}
                          >
                            {event.location}
                          </p>
                        )}

                        <div
                          onPointerDown={(e) => {
                            if (e.button !== 0) return;
                            e.stopPropagation();
                            setDragOp({
                              kind: 'resize',
                              event,
                              origEnd: event.endMinutes,
                              currentEnd: event.endMinutes,
                              startY: e.clientY,
                              moved: false,
                            });
                          }}
                          title="Drag to resize duration"
                          className="absolute inset-x-0 bottom-0 h-2 cursor-ns-resize opacity-0 group-hover:opacity-100 flex items-center justify-center"
                        >
                          <span className="w-6 h-0.5 rounded-full bg-white/50" />
                        </div>
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {pendingRecurring && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-sm rounded-xl bg-[#111827] border border-white/[0.12] p-5 space-y-4 shadow-2xl">
            <h3 className="font-display text-sm font-semibold text-white">
              Update Recurring Event
            </h3>
            <p className="text-xs text-slate-300 leading-relaxed">
              Apply this time change to only{' '}
              <span className="font-mono-tabular text-slate-100">
                {pendingRecurring.event.occurrenceDate}
              </span>{' '}
              or the entire series?
            </p>
            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={() => resolvePendingRecurring('single')}
                className="w-full py-2 px-3 rounded-lg bg-[#1A2438] hover:bg-[#24324E] border border-white/[0.1] text-xs font-medium text-slate-100 text-left"
              >
                This occurrence only
              </button>
              <button
                type="button"
                onClick={() => resolvePendingRecurring('series')}
                className="w-full py-2 px-3 rounded-lg bg-blue-600/20 hover:bg-blue-600/30 border border-blue-400/40 text-xs font-medium text-blue-100 text-left"
              >
                Entire series
              </button>
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setPendingRecurring(null)}
                className="text-xs text-slate-400 hover:text-white px-2 py-1"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
