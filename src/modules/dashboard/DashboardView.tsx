import {
  ArrowRight,
  Briefcase,
  Calendar,
  CalendarPlus,
  Check,
  CheckSquare,
  Compass,
  Disc3,
  Eye,
  Feather,
  Flag,
  Headphones,
  Kanban,
  MapPin,
  Plus,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { useCalendar } from '../../context/CalendarContext.tsx';
import type {
  EnergyImpact,
  MusicLibraryState,
  TaskItem,
  TaskPriority,
  WritingStore,
} from '../../shared/types/index.ts';
import { CATEGORY_COLORS } from '../../shared/utils/categoryColors.ts';
import {
  formatDuration,
  formatMinutes,
  formatPeriodTitle,
  getTodayKey,
} from '../../shared/utils/dateUtils.ts';
import { expandEventsForRange } from '../../shared/utils/recurrence.ts';
import { getMusicRatingColorClass } from '../../modules/music/musicRating.ts';
import { isTaskInAppMode } from '../../shared/utils/taskMode.ts';

interface DashboardViewProps {
  onOpenNewEvent: (preset?: {
    date?: string;
    startMinutes?: number;
    endMinutes?: number;
    title?: string;
    description?: string;
  }) => void;
  onSelectEvent: (eventId: string, occurrenceDate: string) => void;
  onOpenTaskModal: (task?: TaskItem) => void;
  onScheduleTask: (task: TaskItem) => void;
}

const PRIORITY_WEIGHT: Record<TaskPriority, number> = {
  urgent: 4,
  high: 3,
  medium: 2,
  low: 1,
};

const PRIORITY_META: Record<TaskPriority, { label: string; colorClass: string }> = {
  urgent: { label: 'Urgent', colorClass: 'text-rose-400' },
  high: { label: 'High', colorClass: 'text-amber-300' },
  medium: { label: 'Medium', colorClass: 'text-blue-300' },
  low: { label: 'Low', colorClass: 'text-slate-400' },
};

export function DashboardView({
  onOpenNewEvent,
  onSelectEvent,
  onOpenTaskModal,
  onScheduleTask,
}: DashboardViewProps) {
  const {
    appMode,
    events,
    tasks,
    categories,
    kanbanColumns,
    sprints,
    pacts,
    fieldNotes,
    searchQuery,
    use24h,
    setWorkspaceMode,
    setAnchorDate,
    createTask,
    updateTask,
    checkInPact,
    createFieldNote,
  } = useCalendar();

  const todayKey = getTodayKey();
  const [nowMinutes, setNowMinutes] = useState(() => {
    const now = new Date();
    return now.getHours() * 60 + now.getMinutes();
  });

  // Quick add task for today
  const [quickTaskTitle, setQuickTaskTitle] = useState('');
  const [quickTaskPriority, setQuickTaskPriority] =
    useState<TaskPriority>('medium');
  const [addingTask, setAddingTask] = useState(false);

  // Quick field note capture
  const [noteText, setNoteText] = useState('');
  const [noteEnergy, setNoteEnergy] = useState<EnergyImpact>('fueled');
  const [addingNote, setAddingNote] = useState(false);

  // Music vault snapshot
  const [musicLibrary, setMusicLibrary] = useState<MusicLibraryState | null>(null);
  const [musicLoading, setMusicLoading] = useState(true);

  // Writing studio snapshot (Hobby Mode)
  const [writingStore, setWritingStore] = useState<WritingStore | null>(null);

  useEffect(() => {
    const id = window.setInterval(() => {
      const now = new Date();
      setNowMinutes(now.getHours() * 60 + now.getMinutes());
    }, 60_000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (appMode !== 'hobby') {
      setMusicLoading(false);
      return;
    }
    let active = true;
    setMusicLoading(true);
    fetch('/api/music')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && data) {
          setMusicLibrary(data as MusicLibraryState);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setMusicLoading(false);
      });
    fetch('/api/writing')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && data) {
          setWritingStore(data as WritingStore);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [appMode]);

  const q = searchQuery.trim().toLowerCase();

  const visibleCategoryIds = useMemo(
    () => new Set(categories.filter((c) => c.visible).map((c) => c.id)),
    [categories]
  );

  const categoryMap = useMemo(
    () => new Map(categories.map((c) => [c.id, c])),
    [categories]
  );

  const columnMap = useMemo(
    () => new Map(kanbanColumns.map((c) => [c.id, c])),
    [kanbanColumns]
  );

  // 1. Today's Calendar Events
  const todayEvents = useMemo(() => {
    const expanded = expandEventsForRange(events, todayKey, todayKey);
    return expanded.filter((ev) => {
      if (!visibleCategoryIds.has(ev.categoryId)) return false;
      if (!q) return true;
      return (
        ev.title.toLowerCase().includes(q) ||
        ev.description.toLowerCase().includes(q) ||
        ev.location.toLowerCase().includes(q)
      );
    });
  }, [events, todayKey, visibleCategoryIds, q]);

  const allDayToday = useMemo(
    () => todayEvents.filter((e) => e.isAllDay),
    [todayEvents]
  );
  const timedToday = useMemo(
    () => todayEvents.filter((e) => !e.isAllDay),
    [todayEvents]
  );

  // 2. Today's Tasks (Scoped by active Work / Hobby Super Tag)
  const visibleTasks = useMemo(() => {
    return tasks.filter((t) => {
      if (!isTaskInAppMode(t, appMode)) return false;
      if (!visibleCategoryIds.has(t.categoryId)) return false;
      if (!q) return true;
      return (
        t.title.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q) ||
        t.labels.some((l) => l.toLowerCase().includes(q))
      );
    });
  }, [tasks, appMode, visibleCategoryIds, q]);

  const workTasks = useMemo(
    () => tasks.filter((t) => isTaskInAppMode(t, 'work')),
    [tasks]
  );

  const overdueTasks = useMemo(() => {
    return visibleTasks
      .filter((t) => !t.completed && t.dueDate && t.dueDate < todayKey)
      .sort((a, b) => {
        const pw = PRIORITY_WEIGHT[b.priority] - PRIORITY_WEIGHT[a.priority];
        if (pw !== 0) return pw;
        return (a.dueDate ?? '').localeCompare(b.dueDate ?? '');
      });
  }, [visibleTasks, todayKey]);

  const dueTodayTasks = useMemo(() => {
    return visibleTasks
      .filter((t) => t.dueDate === todayKey)
      .sort((a, b) => {
        if (a.completed !== b.completed) return a.completed ? 1 : -1;
        return PRIORITY_WEIGHT[b.priority] - PRIORITY_WEIGHT[a.priority];
      });
  }, [visibleTasks, todayKey]);

  const activeSprint = useMemo(() => {
    return (
      sprints.find((s) => s.status === 'active') ??
      sprints.find((s) => s.status === 'planned') ??
      null
    );
  }, [sprints]);

  const upNextTasks = useMemo(() => {
    return visibleTasks
      .filter((t) => {
        if (t.completed) return false;
        if (t.dueDate && t.dueDate <= todayKey) return false;
        if (appMode === 'work' && activeSprint && t.sprintId === activeSprint.id) {
          return true;
        }
        return t.priority === 'urgent' || t.priority === 'high' || !t.dueDate;
      })
      .sort((a, b) => {
        if (appMode === 'work' && activeSprint) {
          const aInSprint = a.sprintId === activeSprint.id ? 1 : 0;
          const bInSprint = b.sprintId === activeSprint.id ? 1 : 0;
          if (bInSprint !== aInSprint) return bInSprint - aInSprint;
        }
        return PRIORITY_WEIGHT[b.priority] - PRIORITY_WEIGHT[a.priority];
      })
      .slice(0, 4);
  }, [visibleTasks, todayKey, appMode, activeSprint]);

  const openDueTodayCount = useMemo(
    () => dueTodayTasks.filter((t) => !t.completed).length,
    [dueTodayTasks]
  );

  // 3. Sprint & Board Metrics (Working Mode only)
  const sprintStats = useMemo(() => {
    if (!activeSprint) return null;
    const list = workTasks.filter((t) => t.sprintId === activeSprint.id);
    const done = list.filter((t) => t.completed);
    const totalPts = list.reduce((s, t) => s + (t.storyPoints ?? 0), 0);
    const donePts = done.reduce((s, t) => s + (t.storyPoints ?? 0), 0);
    const pct =
      list.length === 0 ? 0 : Math.round((done.length / list.length) * 100);
    return {
      totalTasks: list.length,
      doneTasks: done.length,
      totalPts,
      donePts,
      pct,
    };
  }, [activeSprint, workTasks]);

  const boardColumnCounts = useMemo(() => {
    return [...kanbanColumns]
      .sort((a, b) => a.order - b.order)
      .map((col) => ({
        column: col,
        count: workTasks.filter((t) => t.columnId === col.id).length,
      }));
  }, [kanbanColumns, workTasks]);

  // 4. Tiny Experiments Today
  const activePacts = useMemo(
    () => pacts.filter((p) => p.status === 'active'),
    [pacts]
  );

  const pactsCheckedInToday = useMemo(
    () =>
      activePacts.filter((p) => p.checkIns.some((c) => c.date === todayKey))
        .length,
    [activePacts, todayKey]
  );

  const latestFieldNote = fieldNotes[0] ?? null;

  // 5. Music Snapshot (Expanded in Hobby Mode)
  const toListenArtists = useMemo(
    () =>
      (musicLibrary?.artists ?? [])
        .filter((a) => a.status === 'to-listen')
        .slice(0, 6),
    [musicLibrary]
  );

  const listenedArtistCount = useMemo(
    () =>
      (musicLibrary?.artists ?? []).filter((a) => a.status === 'listened')
        .length,
    [musicLibrary]
  );

  const toListenCount = useMemo(
    () =>
      (musicLibrary?.artists ?? []).filter((a) => a.status === 'to-listen')
        .length,
    [musicLibrary]
  );

  const recentRatedAlbums = useMemo(() => {
    const list = [...(musicLibrary?.albums ?? [])];
    list.sort((a, b) => (b.rating ?? -1) - (a.rating ?? -1));
    return list.slice(0, 6);
  }, [musicLibrary]);

  const recentCatalogAlbums = useMemo(() => {
    const list = [...(musicLibrary?.albums ?? [])];
    list.sort((a, b) =>
      (b.updatedAt || b.date || '').localeCompare(a.updatedAt || a.date || '')
    );
    return list.slice(0, 6);
  }, [musicLibrary]);

  async function handleQuickAddTodayTask(e: FormEvent) {
    e.preventDefault();
    const clean = quickTaskTitle.trim();
    if (!clean || addingTask) return;
    setAddingTask(true);
    try {
      await createTask({
        title: clean,
        mode: appMode,
        priority: quickTaskPriority,
        dueDate: todayKey,
        categoryId: categories[0]?.id,
      });
      setQuickTaskTitle('');
    } finally {
      setAddingTask(false);
    }
  }

  async function handleQuickNoteSubmit(e: FormEvent) {
    e.preventDefault();
    const clean = noteText.trim();
    if (!clean || addingNote) return;
    setAddingNote(true);
    try {
      await createFieldNote({
        text: clean,
        noteType: 'curiosity',
        energyImpact: noteEnergy,
      });
      setNoteText('');
    } finally {
      setAddingNote(false);
    }
  }

  return (
    <div className="h-full overflow-y-auto bg-[#090D16] p-5 md:p-6 space-y-5">
      {/* Top Today Summary Strip */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-medium text-blue-300 mb-1">
            {appMode === 'hobby' ? (
              <Headphones size={13} />
            ) : (
              <Briefcase size={13} />
            )}
            <span>
              {appMode === 'hobby' ? 'Hobby Mode Overview' : 'Working Mode Overview'}
            </span>
          </div>
          <h1 className="font-display text-xl md:text-2xl font-bold text-slate-50 tracking-tight">
            Today · {formatPeriodTitle(todayKey, 'day')}
          </h1>
          <div className="font-mono-tabular text-xs text-slate-400 mt-1 flex flex-wrap items-center gap-2">
            <span>{todayEvents.length} scheduled</span>
            <span aria-hidden="true">·</span>
            <span>
              {openDueTodayCount + overdueTasks.length}{' '}
              {appMode === 'hobby' ? 'hobby tasks for today' : 'tasks for today'}
            </span>
            {appMode === 'work' ? (
              <>
                <span aria-hidden="true">·</span>
                <span>
                  {pactsCheckedInToday}/{activePacts.length} pacts logged
                </span>
                {activeSprint && sprintStats && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>
                      {activeSprint.name} {sprintStats.pct}%
                    </span>
                  </>
                )}
              </>
            ) : (
              musicLibrary?.exists && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{musicLibrary.albums.length} albums</span>
                  <span aria-hidden="true">·</span>
                  <span>{toListenCount} artists to listen</span>
                </>
              )
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onOpenNewEvent({ date: todayKey })}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#141C2B] hover:bg-[#1C273C] border border-white/[0.08] text-xs font-medium text-slate-100 transition-colors whitespace-nowrap"
          >
            <CalendarPlus size={14} className="text-blue-400" />
            <span>Add Event</span>
          </button>
          <button
            type="button"
            onClick={() => onOpenTaskModal()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white transition-colors whitespace-nowrap"
          >
            <Plus size={14} />
            <span>{appMode === 'hobby' ? 'Add Hobby Task' : 'Add Task'}</span>
          </button>
        </div>
      </div>

      {/* Primary Row: Today's Calendar + Today's Tasks (2 Columns) */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5 items-stretch">
        {/* Today's Calendar */}
        <section className="rounded-xl bg-[#0D1320] border border-white/[0.08] flex flex-col min-h-[340px]">
          <div className="px-4 py-3.5 border-b border-white/[0.08] flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Calendar size={15} className="text-blue-400 shrink-0" />
              <h2 className="font-display text-sm font-semibold text-slate-100 truncate">
                Today’s Calendar
              </h2>
              <span className="font-mono-tabular text-xs text-slate-500">
                {todayEvents.length}
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                setAnchorDate(todayKey);
                setWorkspaceMode('calendar');
              }}
              className="inline-flex items-center gap-1 text-xs font-medium text-blue-400 hover:text-blue-300 whitespace-nowrap shrink-0"
            >
              <span>Open Calendar</span>
              <ArrowRight size={12} />
            </button>
          </div>

          <div className="flex-1 p-4 flex flex-col gap-3">
            {todayEvents.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center text-center py-8 space-y-2.5">
                <p className="text-sm font-medium text-slate-300">
                  Nothing scheduled for today
                </p>
                <p className="text-xs text-slate-500 max-w-xs">
                  Add a focus block, meeting, or Pact session to anchor your day.
                </p>
                <button
                  type="button"
                  onClick={() => onOpenNewEvent({ date: todayKey })}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#141C2B] hover:bg-[#1C273C] border border-white/[0.08] text-xs font-medium text-slate-100"
                >
                  <Plus size={13} />
                  <span>Schedule Today</span>
                </button>
              </div>
            ) : (
              <>
                {allDayToday.length > 0 && (
                  <div className="space-y-1.5 pb-2 border-b border-white/[0.06]">
                    {allDayToday.map((ev) => {
                      const cat = categoryMap.get(ev.categoryId);
                      const style =
                        CATEGORY_COLORS[cat?.colorKey ?? 'cobalt'] ??
                        CATEGORY_COLORS.cobalt;
                      return (
                        <button
                          key={ev.instanceKey}
                          type="button"
                          onClick={() => onSelectEvent(ev.id, ev.occurrenceDate)}
                          className="w-full text-left px-3 py-2 rounded-lg bg-[#111827] hover:bg-[#162033] border border-white/[0.06] flex items-center justify-between gap-2 transition-colors"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span
                              className={`w-2 h-2 rounded-full shrink-0 ${style.swatchClass}`}
                            />
                            <span className="text-xs font-medium text-slate-100 truncate">
                              {ev.title}
                            </span>
                          </div>
                          <span className="font-mono-tabular text-[11px] text-slate-400 shrink-0">
                            All day
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}

                <ul className="divide-y divide-white/[0.05]">
                  {timedToday.map((ev) => {
                    const cat = categoryMap.get(ev.categoryId);
                    const style =
                      CATEGORY_COLORS[cat?.colorKey ?? 'cobalt'] ??
                      CATEGORY_COLORS.cobalt;
                    const isLive =
                      nowMinutes >= ev.startMinutes &&
                      nowMinutes < ev.endMinutes;
                    const isPast = nowMinutes >= ev.endMinutes;

                    return (
                      <li key={ev.instanceKey}>
                        <button
                          type="button"
                          onClick={() => onSelectEvent(ev.id, ev.occurrenceDate)}
                          className={`w-full text-left py-2.5 px-2 rounded-lg hover:bg-white/[0.04] transition-colors flex items-start justify-between gap-3 ${
                            isLive ? 'bg-blue-500/10' : ''
                          }`}
                        >
                          <div className="flex items-start gap-2.5 min-w-0">
                            <span
                              className={`w-2 h-2 rounded-full mt-1.5 shrink-0 ${style.swatchClass}`}
                            />
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span
                                  className={`text-sm font-medium truncate ${
                                    isPast ? 'text-slate-400' : 'text-slate-100'
                                  }`}
                                >
                                  {ev.title}
                                </span>
                                {isLive && (
                                  <span className="font-mono-tabular text-[11px] font-semibold text-blue-300 shrink-0">
                                    Now
                                  </span>
                                )}
                              </div>
                              <div className="font-mono-tabular text-xs text-slate-400 flex flex-wrap items-center gap-1.5 mt-0.5">
                                <span>
                                  {formatMinutes(ev.startMinutes, use24h)} –{' '}
                                  {formatMinutes(ev.endMinutes, use24h)}
                                </span>
                                <span aria-hidden="true">·</span>
                                <span>
                                  {formatDuration(ev.startMinutes, ev.endMinutes)}
                                </span>
                                {ev.location && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span className="inline-flex items-center gap-1 font-sans text-slate-400 truncate">
                                      <MapPin size={10} />
                                      {ev.location}
                                    </span>
                                  </>
                                )}
                              </div>
                            </div>
                          </div>

                          <span className="text-[11px] text-slate-500 shrink-0 mt-0.5">
                            {cat?.name ?? ''}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </>
            )}
          </div>
        </section>

        {/* Today's Tasks */}
        <section className="rounded-xl bg-[#0D1320] border border-white/[0.08] flex flex-col min-h-[340px]">
          <div className="px-4 py-3.5 border-b border-white/[0.08] flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <CheckSquare size={15} className="text-emerald-400 shrink-0" />
              <h2 className="font-display text-sm font-semibold text-slate-100 truncate">
                {appMode === 'hobby' ? 'Today’s Hobby Tasks' : 'Today’s Tasks'}
              </h2>
              <span className="font-mono-tabular text-xs text-slate-500">
                {openDueTodayCount + overdueTasks.length} open
              </span>
            </div>
            <div className="flex items-center gap-3 shrink-0">
              {appMode === 'work' && (
                <button
                  type="button"
                  onClick={() => setWorkspaceMode('board')}
                  className="text-xs font-medium text-slate-400 hover:text-slate-100 whitespace-nowrap"
                >
                  Board
                </button>
              )}
              <button
                type="button"
                onClick={() => setWorkspaceMode('tasks')}
                className="inline-flex items-center gap-1 text-xs font-medium text-blue-400 hover:text-blue-300 whitespace-nowrap"
              >
                <span>
                  {appMode === 'hobby' ? 'Open Hobby Tasks' : 'Open Tasks'}
                </span>
                <ArrowRight size={12} />
              </button>
            </div>
          </div>

          {/* Inline Quick Add for Today */}
          <form
            onSubmit={handleQuickAddTodayTask}
            className="px-4 py-3 border-b border-white/[0.06] flex items-center gap-2 bg-[#0B101B]/60"
          >
            <input
              type="text"
              maxLength={140}
              value={quickTaskTitle}
              onChange={(e) => setQuickTaskTitle(e.target.value)}
              placeholder={
                appMode === 'hobby'
                  ? 'Add a hobby task for today...'
                  : 'Add a task for today...'
              }
              className="flex-1 min-w-0 h-8 px-3 rounded-lg bg-[#090D16] border border-white/[0.1] text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
            />
            <select
              aria-label="New task priority"
              value={quickTaskPriority}
              onChange={(e) =>
                setQuickTaskPriority(e.target.value as TaskPriority)
              }
              className="h-8 px-2 rounded-lg bg-[#090D16] border border-white/[0.1] text-xs text-slate-200"
            >
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
              <option value="urgent">Urgent</option>
            </select>
            <button
              type="submit"
              disabled={addingTask || !quickTaskTitle.trim()}
              className="h-8 px-3 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-45 text-xs font-semibold text-white whitespace-nowrap shrink-0"
            >
              Add Today
            </button>
          </form>

          <div className="flex-1 p-4 space-y-4 overflow-y-auto max-h-[380px]">
            {overdueTasks.length === 0 && dueTodayTasks.length === 0 ? (
              <div className="py-5 text-center space-y-2 border-b border-white/[0.06]">
                <p className="text-sm font-medium text-slate-300">
                  No tasks due specifically today
                </p>
                <p className="text-xs text-slate-500">
                  Use the bar above to capture a task for today, or pick one from your active focus below.
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-white/[0.05]">
                {overdueTasks.map((task) => {
                  const cat = categoryMap.get(task.categoryId);
                  const style =
                    CATEGORY_COLORS[cat?.colorKey ?? 'cobalt'] ??
                    CATEGORY_COLORS.cobalt;
                  const pMeta = PRIORITY_META[task.priority];
                  const col = columnMap.get(task.columnId);
                  return (
                    <li
                      key={task.id}
                      className="py-2.5 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-2.5 min-w-0 flex-1">
                        <button
                          type="button"
                          onClick={() =>
                            updateTask(task.id, { completed: !task.completed })
                          }
                          aria-label={`Mark ${task.title} complete`}
                          className="w-4 h-4 rounded border border-slate-500 hover:border-blue-400 flex items-center justify-center shrink-0"
                        />
                        <span
                          className={`w-2 h-2 rounded-full shrink-0 ${style.swatchClass}`}
                        />
                        <div className="min-w-0 flex-1">
                          <button
                            type="button"
                            onClick={() => onOpenTaskModal(task)}
                            className="text-sm font-medium text-slate-100 hover:text-blue-300 truncate block text-left w-full"
                          >
                            {task.title}
                          </button>
                          <div className="font-mono-tabular text-[11px] flex flex-wrap items-center gap-1.5 mt-0.5">
                            <span className="text-rose-400 font-medium">
                              Overdue · {task.dueDate}
                            </span>
                            <span className="text-slate-600">·</span>
                            <span className={`font-sans ${pMeta.colorClass}`}>
                              {pMeta.label}
                            </span>
                            {col && (
                              <>
                                <span className="text-slate-600">·</span>
                                <span className="font-sans text-slate-400">
                                  {col.name}
                                </span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onScheduleTask(task)}
                        title="Schedule on Today's Calendar"
                        className="p-1.5 rounded-md text-slate-400 hover:text-blue-300 hover:bg-blue-500/15 shrink-0"
                      >
                        <CalendarPlus size={14} />
                      </button>
                    </li>
                  );
                })}

                {dueTodayTasks.map((task) => {
                  const cat = categoryMap.get(task.categoryId);
                  const style =
                    CATEGORY_COLORS[cat?.colorKey ?? 'cobalt'] ??
                    CATEGORY_COLORS.cobalt;
                  const pMeta = PRIORITY_META[task.priority];
                  const col = columnMap.get(task.columnId);
                  return (
                    <li
                      key={task.id}
                      className="py-2.5 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-2.5 min-w-0 flex-1">
                        <button
                          type="button"
                          onClick={() =>
                            updateTask(task.id, { completed: !task.completed })
                          }
                          aria-label={`Toggle ${task.title}`}
                          className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 transition-colors ${
                            task.completed
                              ? 'bg-emerald-500 border-emerald-500 text-slate-950'
                              : 'border-slate-500 hover:border-blue-400'
                          }`}
                        >
                          {task.completed && <Check size={11} strokeWidth={2.8} />}
                        </button>
                        <span
                          className={`w-2 h-2 rounded-full shrink-0 ${style.swatchClass}`}
                        />
                        <div className="min-w-0 flex-1">
                          <button
                            type="button"
                            onClick={() => onOpenTaskModal(task)}
                            className={`text-sm font-medium truncate block text-left w-full ${
                              task.completed
                                ? 'line-through text-slate-500'
                                : 'text-slate-100 hover:text-blue-300'
                            }`}
                          >
                            {task.title}
                          </button>
                          <div className="text-[11px] flex flex-wrap items-center gap-1.5 mt-0.5 text-slate-400">
                            <span className={pMeta.colorClass}>{pMeta.label}</span>
                            {col && (
                              <>
                                <span className="text-slate-600">·</span>
                                <span>{col.name}</span>
                              </>
                            )}
                            {task.estimatedMinutes ? (
                              <>
                                <span className="text-slate-600">·</span>
                                <span className="font-mono-tabular">
                                  {task.estimatedMinutes}m
                                </span>
                              </>
                            ) : null}
                          </div>
                        </div>
                      </div>
                      {!task.completed && (
                        <button
                          type="button"
                          onClick={() => onScheduleTask(task)}
                          title="Schedule on Calendar"
                          className="p-1.5 rounded-md text-slate-400 hover:text-blue-300 hover:bg-blue-500/15 shrink-0"
                        >
                          <CalendarPlus size={14} />
                        </button>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}

            {/* Active Sprint / Priority Queue */}
            {upNextTasks.length > 0 && (
              <div className="pt-2 border-t border-white/[0.06] space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-slate-400">
                    {appMode === 'work' && activeSprint
                      ? `Up Next · ${activeSprint.name} & Priority`
                      : appMode === 'hobby'
                        ? 'Up Next · Hobby Queue'
                        : 'Up Next · Priority Backlog'}
                  </span>
                </div>
                <ul className="space-y-1">
                  {upNextTasks.map((task) => {
                    const pMeta = PRIORITY_META[task.priority];
                    return (
                      <li
                        key={task.id}
                        className="px-2.5 py-1.5 rounded-md hover:bg-white/[0.03] flex items-center justify-between gap-2"
                      >
                        <div className="flex items-center gap-2 min-w-0 flex-1">
                          <button
                            type="button"
                            onClick={() =>
                              updateTask(task.id, { completed: true })
                            }
                            aria-label={`Complete ${task.title}`}
                            className="w-3.5 h-3.5 rounded border border-slate-600 hover:border-emerald-400 shrink-0"
                          />
                          <button
                            type="button"
                            onClick={() => onOpenTaskModal(task)}
                            className="text-xs text-slate-200 hover:text-blue-300 truncate text-left"
                          >
                            {task.title}
                          </button>
                        </div>
                        <div className="flex items-center gap-2 shrink-0 text-[11px]">
                          <span className={pMeta.colorClass}>{pMeta.label}</span>
                          <button
                            type="button"
                            onClick={() =>
                              updateTask(task.id, { dueDate: todayKey })
                            }
                            className="text-blue-400 hover:text-blue-300 font-medium"
                          >
                            Do Today
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Secondary Row: Work (Sprints & Board + Tiny Experiments) OR Hobby (Expanded Music Vault) */}
      {appMode === 'work' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 items-stretch">
          {/* Card 1: Sprints & Board */}
          <section className="rounded-xl bg-[#0D1320] border border-white/[0.08] p-4 flex flex-col justify-between gap-4">
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <Flag size={14} className="text-indigo-400 shrink-0" />
                  <h2 className="font-display text-sm font-semibold text-slate-100 truncate">
                    Sprints & Board
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setWorkspaceMode('sprints')}
                  className="inline-flex items-center gap-1 text-xs font-medium text-blue-400 hover:text-blue-300 shrink-0"
                >
                  <span>Sprints</span>
                  <ArrowRight size={12} />
                </button>
              </div>

              {activeSprint && sprintStats ? (
                <div className="space-y-2 pb-3 border-b border-white/[0.06]">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-100 truncate">
                        {activeSprint.name}
                      </p>
                      <p className="font-mono-tabular text-[11px] text-slate-400">
                        {activeSprint.startDate} – {activeSprint.endDate} ·{' '}
                        <span
                          className={
                            activeSprint.status === 'active'
                              ? 'text-emerald-300'
                              : 'text-amber-300'
                          }
                        >
                          {activeSprint.status}
                        </span>
                      </p>
                    </div>
                    <span className="font-mono-tabular text-xs font-semibold text-slate-200 shrink-0">
                      {sprintStats.pct}%
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-[#192338] overflow-hidden">
                    <div
                      className="h-full bg-blue-500 transition-all"
                      style={{ width: `${sprintStats.pct}%` }}
                    />
                  </div>
                  <p className="font-mono-tabular text-[11px] text-slate-400">
                    {sprintStats.doneTasks}/{sprintStats.totalTasks} tasks
                    {sprintStats.totalPts > 0
                      ? ` · ${sprintStats.donePts}/${sprintStats.totalPts} pts`
                      : ''}
                  </p>
                </div>
              ) : (
                <div className="pb-3 border-b border-white/[0.06] text-xs text-slate-400">
                  No active sprint. Plan a sprint to track milestone velocity.
                </div>
              )}

              {/* Board Columns Distribution */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="inline-flex items-center gap-1.5 text-slate-400 font-medium">
                    <Kanban size={12} />
                    <span>Board Snapshot</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setWorkspaceMode('board')}
                    className="text-blue-400 hover:text-blue-300 font-medium"
                  >
                    Open Board
                  </button>
                </div>

                <ul className="divide-y divide-white/[0.05]">
                  {boardColumnCounts.map(({ column, count }) => {
                    const style =
                      CATEGORY_COLORS[column.colorKey] ?? CATEGORY_COLORS.cobalt;
                    return (
                      <li
                        key={column.id}
                        className="py-1.5 flex items-center justify-between text-xs"
                      >
                        <span className="flex items-center gap-2 text-slate-200 truncate">
                          <span
                            className={`w-2 h-2 rounded-full shrink-0 ${style.swatchClass}`}
                          />
                          <span className="truncate">{column.name}</span>
                        </span>
                        <span className="font-mono-tabular text-slate-300 font-medium">
                          {count}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </div>
            </div>
          </section>

          {/* Card 2: Tiny Experiments Today */}
          <section className="rounded-xl bg-[#0D1320] border border-white/[0.08] p-4 flex flex-col justify-between gap-4">
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <Compass size={14} className="text-emerald-400 shrink-0" />
                  <h2 className="font-display text-sm font-semibold text-slate-100 truncate">
                    Tiny Experiments
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setWorkspaceMode('experiments')}
                  className="inline-flex items-center gap-1 text-xs font-medium text-emerald-400 hover:text-emerald-300 shrink-0"
                >
                  <span>Open Lab</span>
                  <ArrowRight size={12} />
                </button>
              </div>

              {activePacts.length === 0 ? (
                <div className="py-3 text-xs text-slate-400 space-y-2 border-b border-white/[0.06]">
                  <p>No active Pacts right now.</p>
                  <button
                    type="button"
                    onClick={() => setWorkspaceMode('experiments')}
                    className="text-emerald-400 hover:text-emerald-300 font-medium"
                  >
                    Design a tiny Pact →
                  </button>
                </div>
              ) : (
                <ul className="divide-y divide-white/[0.05] border-b border-white/[0.06]">
                  {activePacts.slice(0, 3).map((pact) => {
                    const todayCi = pact.checkIns.find((c) => c.date === todayKey);
                    return (
                      <li
                        key={pact.id}
                        className="py-2 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0 flex-1">
                          <p
                            className="text-xs font-medium text-slate-100 truncate"
                            title={pact.statement}
                          >
                            {pact.action}
                          </p>
                          <p className="font-mono-tabular text-[11px] text-slate-400">
                            {pact.checkIns.length}/{pact.targetDays} · {pact.kairosMode}
                          </p>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              checkInPact(pact.id, {
                                date: todayKey,
                                status: 'done',
                              })
                            }
                            className={`inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium transition-colors ${
                              todayCi?.status === 'done'
                                ? 'bg-emerald-500 text-slate-950'
                                : 'bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300'
                            }`}
                          >
                            <Check size={11} />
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
                            title="Skip as neutral observation"
                            className={`inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] transition-colors ${
                              todayCi?.status === 'skipped-data'
                                ? 'bg-slate-200 text-slate-950'
                                : 'bg-white/[0.05] text-slate-400 hover:text-slate-100'
                            }`}
                          >
                            <Eye size={11} />
                            <span>Skip</span>
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}

              {/* Quick Field Note Capture */}
              <form onSubmit={handleQuickNoteSubmit} className="space-y-2">
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    maxLength={300}
                    value={noteText}
                    onChange={(e) => setNoteText(e.target.value)}
                    placeholder="Capture quick field note..."
                    className="flex-1 min-w-0 h-8 px-2.5 rounded-lg bg-[#090D16] border border-white/[0.1] text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-500"
                  />
                  <select
                    aria-label="Field note energy"
                    value={noteEnergy}
                    onChange={(e) => setNoteEnergy(e.target.value as EnergyImpact)}
                    className="h-8 px-2 rounded-lg bg-[#090D16] border border-white/[0.1] text-xs text-slate-200"
                  >
                    <option value="fueled">Fueled</option>
                    <option value="neutral">Neutral</option>
                    <option value="drained">Drained</option>
                  </select>
                  <button
                    type="submit"
                    disabled={addingNote || !noteText.trim()}
                    className="h-8 px-2.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 disabled:opacity-45 text-xs font-semibold text-white shrink-0"
                  >
                    Log
                  </button>
                </div>
                {latestFieldNote && (
                  <p className="text-[11px] text-slate-400 truncate">
                    Latest ({latestFieldNote.energyImpact}):{' '}
                    <span className="text-slate-300">{latestFieldNote.text}</span>
                  </p>
                )}
              </form>
            </div>
          </section>
        </div>
      ) : (
        /* Hobby Mode: Expanded Music Vault Showcase */
        <section className="rounded-xl bg-[#0D1320] border border-white/[0.08] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <Disc3 size={16} className="text-amber-400 shrink-0" />
              <h2 className="font-display text-sm font-semibold text-slate-100 truncate">
                Expanded Music Vault
              </h2>
              {musicLibrary?.exists && (
                <span className="font-mono-tabular text-[11px] text-slate-400 hidden sm:inline">
                  · {musicLibrary.albums.length} Albums · {listenedArtistCount} Listened ·{' '}
                  {toListenCount} To Listen
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={() => setWorkspaceMode('music')}
              className="inline-flex items-center gap-1 text-xs font-medium text-blue-400 hover:text-blue-300 shrink-0 whitespace-nowrap"
            >
              <span>Open Music Vault</span>
              <ArrowRight size={12} />
            </button>
          </div>

          {musicLoading ? (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 pt-2 border-t border-white/[0.06]">
              <div className="h-32 rounded bg-[#141C2B] animate-pulse" />
              <div className="h-32 rounded bg-[#141C2B] animate-pulse" />
              <div className="h-32 rounded bg-[#141C2B] animate-pulse" />
            </div>
          ) : !musicLibrary || !musicLibrary.exists ? (
            <div className="py-6 flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.06] text-xs text-slate-400">
              <p>
                Obsidian Music folder is not connected on this host yet. Connect it to browse albums, cover artwork, and listening queues here.
              </p>
              <button
                type="button"
                onClick={() => setWorkspaceMode('music')}
                className="text-blue-400 hover:text-blue-300 font-medium whitespace-nowrap"
              >
                Configure Music Vault →
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 pt-3 border-t border-white/[0.06]">
              {/* Column 1: Up Next (To Listen Queue) */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-slate-300">
                    Up Next (To Listen)
                  </span>
                  <span className="font-mono-tabular text-[11px] text-slate-500">
                    {toListenCount}
                  </span>
                </div>
                {toListenArtists.length === 0 ? (
                  <p className="text-xs text-slate-500 py-2">
                    No artists queued in To Listen.
                  </p>
                ) : (
                  <ul className="divide-y divide-white/[0.05]">
                    {toListenArtists.map((artist) => (
                      <li
                        key={artist.id}
                        className="py-2 flex items-center justify-between gap-2 text-xs"
                      >
                        <span className="text-slate-100 truncate">
                          {artist.name}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            onOpenNewEvent({
                              date: todayKey,
                              startMinutes: 1200,
                              endMinutes: 1260,
                              title: `Listen: ${artist.name}`,
                              description: 'Obsidian Music discovery session',
                            })
                          }
                          className="inline-flex items-center gap-1 text-[11px] text-blue-400 hover:text-blue-300 shrink-0 whitespace-nowrap"
                        >
                          <CalendarPlus size={11} />
                          <span>Schedule Today</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {/* Column 2: Top Rated Albums */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-slate-300">
                    Top Rated Albums
                  </span>
                  <span className="font-mono-tabular text-[11px] text-slate-500">
                    {musicLibrary.albums.filter((a) => a.rating !== undefined).length} rated
                  </span>
                </div>
                {recentRatedAlbums.length === 0 ? (
                  <p className="text-xs text-slate-500 py-2">
                    No albums logged yet.
                  </p>
                ) : (
                  <ul className="divide-y divide-white/[0.05]">
                    {recentRatedAlbums.map((album) => (
                      <li
                        key={album.id}
                        className="py-2 flex items-center justify-between gap-2.5 text-xs"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          {album.coverUrl ? (
                            <img
                              src={album.coverUrl}
                              alt={`${album.title} cover`}
                              className="w-9 h-9 rounded object-cover border border-white/[0.12] shrink-0 bg-[#090D16]"
                            />
                          ) : (
                            <div className="w-9 h-9 rounded border border-white/[0.08] bg-[#090D16] flex items-center justify-center text-slate-600 shrink-0">
                              <Disc3 size={14} />
                            </div>
                          )}
                          <div className="min-w-0">
                            <p className="text-slate-100 truncate font-medium">
                              {album.title}
                            </p>
                            <p className="text-[11px] text-slate-400 truncate">
                              {album.artistName || 'Unknown artist'}
                            </p>
                          </div>
                        </div>
                        <span
                          className={`font-mono-tabular text-xs font-semibold shrink-0 ${
                            album.rating !== undefined
                              ? getMusicRatingColorClass(album.rating)
                              : 'text-slate-500'
                          }`}
                        >
                          {album.rating !== undefined ? `${album.rating}/10` : '—'}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {/* Column 3: Recently Logged & Releases */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-slate-300">
                    Recent Vault Additions
                  </span>
                  <span className="font-mono-tabular text-[11px] text-slate-500">
                    {musicLibrary.albums.length} total
                  </span>
                </div>
                {recentCatalogAlbums.length === 0 ? (
                  <p className="text-xs text-slate-500 py-2">
                    No albums in vault yet.
                  </p>
                ) : (
                  <ul className="divide-y divide-white/[0.05]">
                    {recentCatalogAlbums.map((album) => (
                      <li
                        key={album.id}
                        className="py-2 flex items-center justify-between gap-2.5 text-xs"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          {album.coverUrl ? (
                            <img
                              src={album.coverUrl}
                              alt={`${album.title} cover`}
                              className="w-9 h-9 rounded object-cover border border-white/[0.12] shrink-0 bg-[#090D16]"
                            />
                          ) : (
                            <div className="w-9 h-9 rounded border border-white/[0.08] bg-[#090D16] flex items-center justify-center text-slate-600 shrink-0">
                              <Disc3 size={14} />
                            </div>
                          )}
                          <div className="min-w-0">
                            <p className="text-slate-100 truncate font-medium">
                              {album.title}
                            </p>
                            <p className="text-[11px] text-slate-400 truncate">
                              {album.artistName || 'Unknown artist'}
                            </p>
                          </div>
                        </div>
                        <span className="font-mono-tabular text-[11px] text-slate-400 shrink-0">
                          {album.date || 'Saved'}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          )}
        </section>
      )}

      {appMode === 'hobby' && (
        <section className="rounded-xl bg-[#0D1320] border border-white/[0.08] p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <Feather size={16} className="text-blue-400 shrink-0" />
              <h2 className="font-display text-sm font-semibold text-slate-100 truncate">
                Writing Studio
              </h2>
              {writingStore && writingStore.projects.length > 0 && (
                <span className="font-mono-tabular text-[11px] text-slate-400 hidden sm:inline">
                  · {writingStore.projects.length}{' '}
                  {writingStore.projects.length === 1 ? 'Project' : 'Projects'} ·{' '}
                  {writingStore.scenes
                    .reduce((sum, s) => sum + (s.wordCount || 0), 0)
                    .toLocaleString()}{' '}
                  Words · {(writingStore.dailyWordLogs[todayKey] ?? 0).toLocaleString()} Today
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={() => setWorkspaceMode('writing')}
              className="inline-flex items-center gap-1 text-xs font-medium text-blue-400 hover:text-blue-300 shrink-0 whitespace-nowrap"
            >
              <span>Open Writing Studio</span>
              <ArrowRight size={12} />
            </button>
          </div>

          {!writingStore || writingStore.projects.length === 0 ? (
            <div className="py-3 flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.06] text-xs text-slate-400">
              <p>
                Draft stories, chapters, outlines, and worldbuilding notes with Word-style formatting and focus mode.
              </p>
              <button
                type="button"
                onClick={() => setWorkspaceMode('writing')}
                className="text-blue-400 hover:text-blue-300 font-medium whitespace-nowrap"
              >
                Start a Story →
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2 border-t border-white/[0.06]">
              {writingStore.projects.slice(0, 3).map((proj) => {
                const projWords = writingStore.scenes
                  .filter((s) => s.projectId === proj.id)
                  .reduce((sum, s) => sum + (s.wordCount || 0), 0);
                const projScenes = writingStore.scenes.filter((s) => s.projectId === proj.id).length;
                return (
                  <button
                    key={proj.id}
                    type="button"
                    onClick={() => setWorkspaceMode('writing')}
                    className="p-3 rounded-lg bg-[#111827] hover:bg-[#162033] border border-white/[0.06] text-left space-y-1 transition-colors"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-100 truncate">
                        {proj.title}
                      </span>
                      <span className="font-mono-tabular text-[11px] text-slate-400 shrink-0">
                        {projWords.toLocaleString()}w
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-400 truncate">
                      {proj.genre ? `${proj.genre} · ` : ''}
                      {projScenes} {projScenes === 1 ? 'scene' : 'scenes'}
                    </p>
                  </button>
                );
              })}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
