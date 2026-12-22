import {
  Check,
  ChevronLeft,
  ChevronRight,
  Compass,
  Database,
  Eye,
  Plus,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { useCalendar } from '../context/CalendarContext.tsx';
import type {
  CalendarCategory,
  EnergyImpact,
  TaskItem,
} from '../shared/types/index.ts';
import { CATEGORY_COLORS } from '../shared/utils/categoryColors.ts';
import {
  addMonths,
  formatMinutes,
  formatMonthYear,
  getMonthGridDays,
  getTodayKey,
} from '../shared/utils/dateUtils.ts';
import { expandEventsForRange } from '../shared/utils/recurrence.ts';
import { isTaskInAppMode } from '../shared/utils/taskMode.ts';

interface SidebarProps {
  onOpenNewEvent: (preset?: { date?: string }) => void;
  onOpenCategoryModal: (category?: CalendarCategory) => void;
  onOpenBackupModal: () => void;
  onSelectEvent: (eventId: string, occurrenceDate: string) => void;
  onSelectTask: (task: TaskItem) => void;
}

export function Sidebar({
  onOpenNewEvent,
  onOpenCategoryModal,
  onOpenBackupModal,
  onSelectEvent,
  onSelectTask,
}: SidebarProps) {
  const {
    appMode,
    events,
    tasks,
    categories,
    pacts,
    anchorDate,
    setAnchorDate,
    searchQuery,
    setSearchQuery,
    use24h,
    setUse24h,
    toggleCategoryVisibility,
    updateTask,
    checkInPact,
    createFieldNote,
    setWorkspaceMode,
  } = useCalendar();

  const [miniMonthAnchor, setMiniMonthAnchor] = useState(anchorDate);
  const [quickNote, setQuickNote] = useState('');
  const [quickEnergy, setQuickEnergy] = useState<EnergyImpact>('fueled');
  const todayKey = getTodayKey();

  const miniDays = useMemo(
    () => getMonthGridDays(miniMonthAnchor),
    [miniMonthAnchor]
  );

  const anchorMonthPrefix = anchorDate.slice(0, 7);
  const miniMonthPrefix = miniMonthAnchor.slice(0, 7);

  const visibleCategoryIds = useMemo(
    () => new Set(categories.filter((c) => c.visible).map((c) => c.id)),
    [categories]
  );

  const monthEventDateSet = useMemo(() => {
    const first = miniDays[0]?.dateKey ?? miniMonthAnchor;
    const last = miniDays[miniDays.length - 1]?.dateKey ?? miniMonthAnchor;
    const expanded = expandEventsForRange(events, first, last);
    const set = new Set<string>();
    for (const ev of expanded) {
      if (visibleCategoryIds.has(ev.categoryId)) {
        set.add(ev.occurrenceDate);
      }
    }
    for (const t of tasks) {
      if (
        !t.completed &&
        t.dueDate &&
        visibleCategoryIds.has(t.categoryId) &&
        isTaskInAppMode(t, appMode)
      ) {
        set.add(t.dueDate);
      }
    }
    return set;
  }, [events, tasks, appMode, miniDays, miniMonthAnchor, visibleCategoryIds]);

  const selectedDayEvents = useMemo(() => {
    const dayEvents = expandEventsForRange(events, anchorDate, anchorDate);
    const q = searchQuery.trim().toLowerCase();
    return dayEvents.filter((ev) => {
      if (!visibleCategoryIds.has(ev.categoryId)) return false;
      if (!q) return true;
      return (
        ev.title.toLowerCase().includes(q) ||
        ev.description.toLowerCase().includes(q) ||
        ev.location.toLowerCase().includes(q)
      );
    });
  }, [events, anchorDate, searchQuery, visibleCategoryIds]);

  const openPriorityTasks = useMemo(() => {
    return tasks
      .filter(
        (t) =>
          !t.completed &&
          visibleCategoryIds.has(t.categoryId) &&
          isTaskInAppMode(t, appMode)
      )
      .slice(0, 5);
  }, [tasks, visibleCategoryIds, appMode]);

  const activePacts = useMemo(
    () => pacts.filter((p) => p.status === 'active').slice(0, 3),
    [pacts]
  );

  const categoryMap = useMemo(
    () => new Map(categories.map((c) => [c.id, c])),
    [categories]
  );

  async function handleQuickFieldNote(e: FormEvent) {
    e.preventDefault();
    const clean = quickNote.trim();
    if (!clean) return;
    await createFieldNote({
      text: clean,
      noteType: 'curiosity',
      energyImpact: quickEnergy,
    });
    setQuickNote('');
  }

  return (
    <aside className="w-[268px] shrink-0 h-full bg-[#0D1320] border-r border-white/[0.08] flex flex-col select-none">
      <div className="p-4 space-y-5 flex-1 overflow-y-auto">
        {/* Search Input */}
        <div>
          <label htmlFor="calendar-search" className="sr-only">
            Search events and tasks
          </label>
          <div className="relative">
            <Search
              size={14}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
            />
            <input
              id="calendar-search"
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search events & tasks..."
              className="w-full h-9 pl-8 pr-8 rounded-lg bg-[#141C2B] border border-white/[0.08] text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-blue-500/70 focus:ring-1 focus:ring-blue-500/40 transition-colors"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-100 rounded"
              >
                <X size={13} />
              </button>
            )}
          </div>
        </div>

        {/* Mini Month Picker */}
        <div>
          <div className="flex items-center justify-between mb-2.5">
            <span className="font-display text-xs font-semibold text-slate-200 tracking-wide">
              {formatMonthYear(
                anchorMonthPrefix !== miniMonthPrefix ? miniMonthAnchor : anchorDate
              )}
            </span>
            <div className="flex items-center gap-0.5">
              <button
                type="button"
                onClick={() => setMiniMonthAnchor((d) => addMonths(d, -1))}
                aria-label="Previous month"
                className="p-1.5 rounded-md text-slate-400 hover:text-slate-100 hover:bg-white/[0.06] transition-colors"
              >
                <ChevronLeft size={14} />
              </button>
              <button
                type="button"
                onClick={() => setMiniMonthAnchor((d) => addMonths(d, 1))}
                aria-label="Next month"
                className="p-1.5 rounded-md text-slate-400 hover:text-slate-100 hover:bg-white/[0.06] transition-colors"
              >
                <ChevronRight size={14} />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-y-1 text-center mb-1">
            {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, i) => (
              <span
                key={i}
                className="text-[11px] font-medium text-slate-500 py-0.5"
              >
                {d}
              </span>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-y-0.5 text-center">
            {miniDays.map((cell) => {
              const isToday = cell.dateKey === todayKey;
              const isSelected = cell.dateKey === anchorDate;
              const hasActivity = monthEventDateSet.has(cell.dateKey);

              return (
                <button
                  key={cell.dateKey}
                  type="button"
                  onClick={() => {
                    setAnchorDate(cell.dateKey);
                    setMiniMonthAnchor(cell.dateKey);
                  }}
                  className={`relative h-7 w-7 mx-auto rounded-md font-mono-tabular text-xs flex items-center justify-center transition-colors ${
                    isSelected
                      ? 'bg-blue-600 text-white font-semibold'
                      : isToday
                        ? 'bg-amber-500/15 text-amber-300 border border-amber-400/50 font-semibold'
                        : cell.inMonth
                          ? 'text-slate-200 hover:bg-white/[0.07]'
                          : 'text-slate-600 hover:bg-white/[0.04]'
                  }`}
                >
                  {cell.dayNumber}
                  {hasActivity && !isSelected && (
                    <span className="absolute bottom-0.5 left-1/2 -translate-x-1/2 w-1 h-1 rounded-full bg-blue-400" />
                  )}
                </button>
              );
            })}
          </div>
        </div>

        <div className="h-px bg-white/[0.07]" />

        {/* Categories Filter */}
        <div>
          <div className="flex items-center justify-between mb-2.5">
            <h2 className="font-display text-xs font-semibold text-slate-300 tracking-wide">
              Categories
            </h2>
            <button
              type="button"
              onClick={() => onOpenCategoryModal()}
              className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-slate-100 px-1.5 py-1 rounded hover:bg-white/[0.06] transition-colors whitespace-nowrap shrink-0"
            >
              <Plus size={12} />
              <span>Add</span>
            </button>
          </div>

          <ul className="space-y-1">
            {categories.map((cat) => {
              const style = CATEGORY_COLORS[cat.colorKey] ?? CATEGORY_COLORS.cobalt;
              return (
                <li
                  key={cat.id}
                  className="group flex items-center justify-between gap-2 rounded-md px-2 py-1.5 hover:bg-white/[0.04] transition-colors"
                >
                  <button
                    type="button"
                    onClick={() => toggleCategoryVisibility(cat.id)}
                    className="flex items-center gap-2.5 min-w-0 flex-1 text-left"
                    aria-pressed={cat.visible}
                  >
                    <span
                      className={`w-3.5 h-3.5 rounded-[4px] border flex items-center justify-center shrink-0 transition-colors ${
                        cat.visible
                          ? `${style.swatchClass} border-transparent`
                          : 'border-slate-600 bg-transparent'
                      }`}
                    >
                      {cat.visible && (
                        <svg
                          viewBox="0 0 12 12"
                          className="w-2.5 h-2.5 text-slate-950"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2.2"
                        >
                          <path d="M2.5 6l2.5 2.5 4.5-5" />
                        </svg>
                      )}
                    </span>
                    <span
                      className={`text-xs truncate ${
                        cat.visible ? 'text-slate-200' : 'text-slate-500'
                      }`}
                    >
                      {cat.name}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onOpenCategoryModal(cat)}
                    aria-label={`Edit ${cat.name}`}
                    className="opacity-0 group-hover:opacity-100 focus:opacity-100 p-1 rounded text-slate-400 hover:text-slate-100 hover:bg-white/[0.08] transition-opacity"
                  >
                    <SlidersHorizontal size={12} />
                  </button>
                </li>
              );
            })}
          </ul>
        </div>

        <div className="h-px bg-white/[0.07]" />

        {/* Selected Day Agenda */}
        <div>
          <div className="flex items-center justify-between mb-2">
            <h2 className="font-display text-xs font-semibold text-slate-300 tracking-wide">
              {anchorDate === todayKey ? 'Today’s Schedule' : `Schedule · ${anchorDate}`}
            </h2>
            <span className="font-mono-tabular text-[11px] text-slate-500">
              {selectedDayEvents.length}
            </span>
          </div>

          {selectedDayEvents.length === 0 ? (
            <div className="py-1.5 text-xs text-slate-500 space-y-1.5">
              <p>No blocks scheduled.</p>
              <button
                type="button"
                onClick={() => onOpenNewEvent({ date: anchorDate })}
                className="text-blue-400 hover:text-blue-300 font-medium transition-colors"
              >
                + Schedule block
              </button>
            </div>
          ) : (
            <ul className="space-y-1">
              {selectedDayEvents.slice(0, 4).map((ev) => {
                const cat = categoryMap.get(ev.categoryId);
                const style =
                  CATEGORY_COLORS[cat?.colorKey ?? 'cobalt'] ??
                  CATEGORY_COLORS.cobalt;
                return (
                  <li key={ev.instanceKey}>
                    <button
                      type="button"
                      onClick={() => onSelectEvent(ev.id, ev.occurrenceDate)}
                      className="w-full text-left px-2 py-1.5 rounded-md hover:bg-white/[0.05] transition-colors flex items-start gap-2"
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full mt-1.5 shrink-0 ${style.swatchClass}`}
                      />
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-medium text-slate-100 truncate">
                          {ev.title}
                        </p>
                        <p className="font-mono-tabular text-[11px] text-slate-400 truncate">
                          {ev.isAllDay
                            ? 'All day'
                            : `${formatMinutes(ev.startMinutes, use24h)} – ${formatMinutes(ev.endMinutes, use24h)}`}
                        </p>
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="h-px bg-white/[0.07]" />

        {/* Quick Open Tasks Summary */}
        <div>
          <div className="flex items-center justify-between mb-2">
            <h2 className="font-display text-xs font-semibold text-slate-300 tracking-wide">
              {appMode === 'hobby' ? 'Hobby Tasks' : 'Open Tasks'}
            </h2>
            <button
              type="button"
              onClick={() => setWorkspaceMode('tasks')}
              className="text-[11px] text-blue-400 hover:text-blue-300 font-medium"
            >
              View all
            </button>
          </div>

          {openPriorityTasks.length === 0 ? (
            <p className="text-xs text-slate-500">
              {appMode === 'hobby'
                ? 'All hobby tasks completed.'
                : 'All tasks completed.'}
            </p>
          ) : (
            <ul className="space-y-1">
              {openPriorityTasks.map((t) => (
                <li
                  key={t.id}
                  className="flex items-center gap-2 px-1.5 py-1 rounded hover:bg-white/[0.04]"
                >
                  <button
                    type="button"
                    onClick={() => updateTask(t.id, { completed: !t.completed })}
                    aria-label={`Complete ${t.title}`}
                    className="w-3.5 h-3.5 rounded border border-slate-500 hover:border-blue-400 flex items-center justify-center shrink-0"
                  >
                    {t.completed && <Check size={10} />}
                  </button>
                  <button
                    type="button"
                    onClick={() => onSelectTask(t)}
                    className="text-xs text-slate-200 hover:text-blue-300 truncate text-left flex-1"
                  >
                    {t.title}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        {appMode === 'work' && (
          <>
            <div className="h-px bg-white/[0.07]" />

            {/* Tiny Experiments Companion */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-xs font-semibold text-slate-300 tracking-wide flex items-center gap-1.5">
                  <Compass size={13} className="text-emerald-400" />
              <span>Tiny Experiments</span>
            </h2>
            <button
              type="button"
              onClick={() => setWorkspaceMode('experiments')}
              className="text-[11px] text-emerald-400 hover:text-emerald-300 font-medium"
            >
              Open Lab
            </button>
          </div>

          {activePacts.length === 0 ? (
            <p className="text-xs text-slate-500">
              No active Pacts yet.{' '}
              <button
                type="button"
                onClick={() => setWorkspaceMode('experiments')}
                className="text-emerald-400 hover:text-emerald-300 font-medium"
              >
                Start one
              </button>
            </p>
          ) : (
            <ul className="space-y-1.5">
              {activePacts.map((pact) => {
                const todayCi = pact.checkIns.find((c) => c.date === todayKey);
                return (
                  <li
                    key={pact.id}
                    className="p-2 rounded-md bg-[#111827] border border-white/[0.06] space-y-1.5"
                  >
                    <p className="text-xs text-slate-100 truncate" title={pact.statement}>
                      {pact.action}
                    </p>
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="font-mono-tabular text-[10px] text-slate-400">
                        {pact.checkIns.length}/{pact.targetDays}
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() =>
                            checkInPact(pact.id, { date: todayKey, status: 'done' })
                          }
                          className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium ${
                            todayCi?.status === 'done'
                              ? 'bg-emerald-500 text-slate-950'
                              : 'bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25'
                          }`}
                        >
                          <Check size={10} />
                          <span>Done</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            checkInPact(pact.id, {
                              date: todayKey,
                              status: 'skipped-data',
                            })
                          }
                          title="Skip as neutral data"
                          className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] ${
                            todayCi?.status === 'skipped-data'
                              ? 'bg-slate-200 text-slate-950'
                              : 'bg-white/[0.05] text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          <Eye size={10} />
                          <span>Skip</span>
                        </button>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}

          <form onSubmit={handleQuickFieldNote} className="space-y-1.5 pt-1">
            <input
              type="text"
              maxLength={400}
              value={quickNote}
              onChange={(e) => setQuickNote(e.target.value)}
              placeholder="Quick field note..."
              className="w-full h-8 px-2.5 rounded-md bg-[#141C2B] border border-white/[0.08] text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-500/70"
            />
            <div className="flex items-center justify-between gap-1.5">
              <select
                aria-label="Field note energy"
                value={quickEnergy}
                onChange={(e) => setQuickEnergy(e.target.value as EnergyImpact)}
                className="h-7 px-2 rounded bg-[#141C2B] border border-white/[0.08] text-[11px] text-slate-300"
              >
                <option value="fueled">Fueled</option>
                <option value="neutral">Neutral</option>
                <option value="drained">Drained</option>
              </select>
              <button
                type="submit"
                className="h-7 px-2.5 rounded bg-cyan-600/80 hover:bg-cyan-500 text-[11px] font-medium text-white"
              >
                Capture
              </button>
            </div>
          </form>
        </div>
          </>
        )}
      </div>

      {/* Sidebar Footer Utility Controls */}
      <div className="p-3 border-t border-white/[0.07] flex items-center justify-between gap-2 bg-[#0B101B]">
        <button
          type="button"
          onClick={onOpenBackupModal}
          className="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-md text-xs text-slate-300 hover:text-white hover:bg-white/[0.06] transition-colors whitespace-nowrap shrink-0"
        >
          <Database size={13} className="text-slate-400" />
          <span>Local Data</span>
        </button>

        <button
          type="button"
          onClick={() => setUse24h(!use24h)}
          title="Toggle 12h / 24h clock format"
          className="px-2.5 py-1.5 rounded-md font-mono-tabular text-[11px] text-slate-300 hover:text-white bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] transition-colors whitespace-nowrap shrink-0"
        >
          {use24h ? '24H' : '12H'}
        </button>
      </div>
    </aside>
  );
}
