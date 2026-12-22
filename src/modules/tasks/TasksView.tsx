import {
  ArrowUpDown,
  CalendarPlus,
  Check,
  ChevronDown,
  ChevronRight,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { useCalendar } from '../../context/CalendarContext.tsx';
import type { TaskItem, TaskPriority } from '../../shared/types/index.ts';
import { CATEGORY_COLORS } from '../../shared/utils/categoryColors.ts';
import { addDays, formatMinutes, getTodayKey } from '../../shared/utils/dateUtils.ts';
import { isTaskInAppMode } from '../../shared/utils/taskMode.ts';

interface TasksViewProps {
  onOpenTaskModal: (task?: TaskItem) => void;
  onScheduleTask: (task: TaskItem) => void;
}

type SmartFilter =
  | 'open'
  | 'today'
  | 'upcoming'
  | 'unscheduled'
  | 'high'
  | 'completed';

type SortOption = 'priority' | 'dueDate' | 'estimate' | 'newest';

const PRIORITY_WEIGHT: Record<TaskPriority, number> = {
  urgent: 4,
  high: 3,
  medium: 2,
  low: 1,
};

const PRIORITY_META: Record<TaskPriority, { label: string; colorClass: string }> = {
  urgent: { label: 'Urgent', colorClass: 'text-rose-400' },
  high: { label: 'High', colorClass: 'text-amber-400' },
  medium: { label: 'Medium', colorClass: 'text-blue-300' },
  low: { label: 'Low', colorClass: 'text-slate-400' },
};

export function TasksView({
  onOpenTaskModal,
  onScheduleTask,
}: TasksViewProps) {
  const {
    appMode,
    tasks,
    events,
    categories,
    kanbanColumns,
    sprints,
    searchQuery,
    use24h,
    createTask,
    updateTask,
    deleteTask,
  } = useCalendar();

  const [filter, setFilter] = useState<SmartFilter>('open');
  const [sortBy, setSortBy] = useState<SortOption>('priority');
  const [labelFilter, setLabelFilter] = useState<string>('all');
  const [expandedSubtasks, setExpandedSubtasks] = useState<Record<string, boolean>>({});

  // Quick-add state
  const [quickTitle, setQuickTitle] = useState('');
  const [quickPriority, setQuickPriority] = useState<TaskPriority>('medium');
  const [quickDueDate, setQuickDueDate] = useState('');
  const [quickCategory, setQuickCategory] = useState('');
  const [quickEstimate, setQuickEstimate] = useState('30');
  const [isAdding, setIsAdding] = useState(false);

  const todayKey = getTodayKey();
  const nextWeekKey = addDays(todayKey, 7);

  const categoryMap = useMemo(
    () => new Map(categories.map((c) => [c.id, c])),
    [categories]
  );

  const sprintMap = useMemo(
    () => new Map(sprints.map((s) => [s.id, s])),
    [sprints]
  );

  const visibleCategoryIds = useMemo(
    () => new Set(categories.filter((c) => c.visible).map((c) => c.id)),
    [categories]
  );

  const columnMap = useMemo(
    () => new Map(kanbanColumns.map((c) => [c.id, c])),
    [kanbanColumns]
  );

  const eventsByTaskId = useMemo(() => {
    const map = new Map<string, typeof events>();
    for (const ev of events) {
      if (ev.recurrence.frequency === 'none') {
        if (!ev.linkedTaskId) continue;
        const list = map.get(ev.linkedTaskId) ?? [];
        list.push(ev);
        map.set(ev.linkedTaskId, list);
        continue;
      }
      if (ev.occurrenceTaskIds && Object.keys(ev.occurrenceTaskIds).length > 0) {
        for (const [occDate, tid] of Object.entries(ev.occurrenceTaskIds)) {
          const list = map.get(tid) ?? [];
          list.push({ ...ev, date: occDate });
          map.set(tid, list);
        }
        if (ev.linkedTaskId && !Object.values(ev.occurrenceTaskIds).includes(ev.linkedTaskId)) {
          const list = map.get(ev.linkedTaskId) ?? [];
          list.push(ev);
          map.set(ev.linkedTaskId, list);
        }
      } else if (ev.linkedTaskId) {
        const list = map.get(ev.linkedTaskId) ?? [];
        list.push(ev);
        map.set(ev.linkedTaskId, list);
      }
    }
    return map;
  }, [events]);

  const modeTasks = useMemo(
    () => tasks.filter((t) => isTaskInAppMode(t, appMode)),
    [tasks, appMode]
  );

  const allLabels = useMemo(() => {
    const set = new Set<string>();
    for (const t of modeTasks) {
      for (const l of t.labels) set.add(l);
    }
    return Array.from(set).sort();
  }, [modeTasks]);

  const counts = useMemo(() => {
    let open = 0;
    let today = 0;
    let upcoming = 0;
    let unscheduled = 0;
    let high = 0;
    let completed = 0;

    for (const t of modeTasks) {
      if (!visibleCategoryIds.has(t.categoryId)) continue;
      if (t.completed) {
        completed += 1;
        continue;
      }
      open += 1;
      if (t.dueDate && t.dueDate <= todayKey) today += 1;
      if (t.dueDate && t.dueDate > todayKey && t.dueDate <= nextWeekKey) upcoming += 1;
      if (!(eventsByTaskId.get(t.id)?.length)) unscheduled += 1;
      if (t.priority === 'urgent' || t.priority === 'high') high += 1;
    }

    return { open, today, upcoming, unscheduled, high, completed };
  }, [modeTasks, visibleCategoryIds, todayKey, nextWeekKey, eventsByTaskId]);

  const filteredTasks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = modeTasks.filter((t) => {
      if (!visibleCategoryIds.has(t.categoryId)) return false;

      if (filter === 'completed' && !t.completed) return false;
      if (filter !== 'completed' && t.completed) return false;

      if (filter === 'today' && (!t.dueDate || t.dueDate > todayKey)) return false;
      if (
        filter === 'upcoming' &&
        (!t.dueDate || t.dueDate <= todayKey || t.dueDate > nextWeekKey)
      ) {
        return false;
      }
      if (filter === 'unscheduled' && (eventsByTaskId.get(t.id)?.length ?? 0) > 0) {
        return false;
      }
      if (
        filter === 'high' &&
        t.priority !== 'urgent' &&
        t.priority !== 'high'
      ) {
        return false;
      }

      if (labelFilter !== 'all' && !t.labels.includes(labelFilter)) {
        return false;
      }

      if (q) {
        const matchesTitle = t.title.toLowerCase().includes(q);
        const matchesDesc = t.description.toLowerCase().includes(q);
        const matchesLabel = t.labels.some((l) => l.toLowerCase().includes(q));
        if (!matchesTitle && !matchesDesc && !matchesLabel) return false;
      }

      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'priority') {
        const diff = PRIORITY_WEIGHT[b.priority] - PRIORITY_WEIGHT[a.priority];
        if (diff !== 0) return diff;
        if (a.dueDate && b.dueDate) return a.dueDate.localeCompare(b.dueDate);
        if (a.dueDate) return -1;
        if (b.dueDate) return 1;
        return b.createdAt.localeCompare(a.createdAt);
      }
      if (sortBy === 'dueDate') {
        if (a.dueDate && b.dueDate) return a.dueDate.localeCompare(b.dueDate);
        if (a.dueDate) return -1;
        if (b.dueDate) return 1;
        return PRIORITY_WEIGHT[b.priority] - PRIORITY_WEIGHT[a.priority];
      }
      if (sortBy === 'estimate') {
        return (b.estimatedMinutes ?? 0) - (a.estimatedMinutes ?? 0);
      }
      return b.createdAt.localeCompare(a.createdAt);
    });
  }, [
    modeTasks,
    visibleCategoryIds,
    filter,
    todayKey,
    nextWeekKey,
    eventsByTaskId,
    labelFilter,
    searchQuery,
    sortBy,
  ]);

  async function handleQuickAdd(e: FormEvent) {
    e.preventDefault();
    const trimmed = quickTitle.trim();
    if (!trimmed) return;
    setIsAdding(true);
    try {
      const est = quickEstimate ? Number(quickEstimate) : undefined;
      await createTask({
        title: trimmed,
        mode: appMode,
        priority: quickPriority,
        dueDate: quickDueDate || (filter === 'today' ? todayKey : null),
        categoryId: quickCategory || categories[0]?.id,
        estimatedMinutes: est && est >= 5 ? est : undefined,
      });
      setQuickTitle('');
    } finally {
      setIsAdding(false);
    }
  }

  async function handleToggleSubtask(task: TaskItem, subtaskId: string) {
    const nextSubtasks = task.subtasks.map((s) =>
      s.id === subtaskId ? { ...s, completed: !s.completed } : s
    );
    await updateTask(task.id, { subtasks: nextSubtasks });
  }

  const filterTabs: { id: SmartFilter; label: string; count: number }[] = [
    { id: 'open', label: 'All Open', count: counts.open },
    { id: 'today', label: 'Today', count: counts.today },
    { id: 'upcoming', label: 'Next 7 Days', count: counts.upcoming },
    { id: 'unscheduled', label: 'Unscheduled', count: counts.unscheduled },
    { id: 'high', label: 'High Priority', count: counts.high },
    { id: 'completed', label: 'Completed', count: counts.completed },
  ];

  return (
    <div className="h-full flex flex-col bg-[#090D16] overflow-hidden">
      {/* Top Quick-Add Bar */}
      <div className="shrink-0 px-6 py-4 bg-[#0B101B] border-b border-white/[0.08]">
        <form
          onSubmit={handleQuickAdd}
          className="flex flex-wrap items-center gap-2.5 max-w-6xl"
        >
          <div className="flex-1 min-w-[240px] relative">
            <Plus
              size={15}
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
            />
            <input
              type="text"
              value={quickTitle}
              onChange={(e) => setQuickTitle(e.target.value)}
              placeholder={
                appMode === 'hobby'
                  ? 'Add a hobby task... (Press Enter to save)'
                  : 'Add a work task... (Press Enter to save)'
              }
              maxLength={180}
              className="w-full h-10 pl-9 pr-3 rounded-lg bg-[#141C2B] border border-white/[0.1] text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500/40"
            />
          </div>

          <select
            aria-label="Quick add priority"
            value={quickPriority}
            onChange={(e) => setQuickPriority(e.target.value as TaskPriority)}
            className="h-10 px-2.5 rounded-lg bg-[#141C2B] border border-white/[0.1] text-xs text-slate-200"
          >
            <option value="urgent">Urgent</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </select>

          <input
            aria-label="Quick add due date"
            type="date"
            value={quickDueDate}
            onChange={(e) => setQuickDueDate(e.target.value)}
            className="h-10 px-2.5 rounded-lg bg-[#141C2B] border border-white/[0.1] font-mono-tabular text-xs text-slate-200 [color-scheme:dark]"
          />

          <select
            aria-label="Quick add category"
            value={quickCategory || categories[0]?.id || ''}
            onChange={(e) => setQuickCategory(e.target.value)}
            className="h-10 px-2.5 rounded-lg bg-[#141C2B] border border-white/[0.1] text-xs text-slate-200 max-w-[150px]"
          >
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Quick add duration estimate"
            value={quickEstimate}
            onChange={(e) => setQuickEstimate(e.target.value)}
            className="h-10 px-2.5 rounded-lg bg-[#141C2B] border border-white/[0.1] font-mono-tabular text-xs text-slate-200"
          >
            <option value="15">15m</option>
            <option value="30">30m</option>
            <option value="45">45m</option>
            <option value="60">1h</option>
            <option value="90">1.5h</option>
            <option value="120">2h</option>
          </select>

          <button
            type="submit"
            disabled={isAdding || !quickTitle.trim()}
            className="h-10 px-4 rounded-lg text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
          >
            {appMode === 'hobby' ? 'Add Hobby Task' : 'Add Task'}
          </button>
        </form>
      </div>

      {/* Filter & Sort Toolbar */}
      <div className="shrink-0 px-6 py-3 border-b border-white/[0.06] flex flex-wrap items-center justify-between gap-3 bg-[#090D16]">
        <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[#111827] border border-white/[0.07]">
          {filterTabs.map((tab) => {
            const active = filter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`font-mono-tabular text-[11px] ${
                    active ? 'text-blue-100' : 'text-slate-500'
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2.5">
          {allLabels.length > 0 && (
            <select
              aria-label="Filter by label"
              value={labelFilter}
              onChange={(e) => setLabelFilter(e.target.value)}
              className="h-8 px-2.5 rounded-lg bg-[#111827] border border-white/[0.08] text-xs text-slate-200"
            >
              <option value="all">All Labels</option>
              {allLabels.map((lbl) => (
                <option key={lbl} value={lbl}>
                  {lbl}
                </option>
              ))}
            </select>
          )}

          <div className="flex items-center gap-1.5">
            <ArrowUpDown size={13} className="text-slate-500" />
            <select
              aria-label="Sort tasks"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortOption)}
              className="h-8 px-2.5 rounded-lg bg-[#111827] border border-white/[0.08] text-xs text-slate-200"
            >
              <option value="priority">Sort: Priority</option>
              <option value="dueDate">Sort: Due Date</option>
              <option value="estimate">Sort: Estimate</option>
              <option value="newest">Sort: Newest</option>
            </select>
          </div>
        </div>
      </div>

      {/* Main Task List */}
      <div className="flex-1 overflow-y-auto px-6 py-4">
        <div className="max-w-6xl space-y-2">
          {filteredTasks.length === 0 ? (
            <div className="py-16 px-6 rounded-xl border border-dashed border-white/[0.08] bg-[#0C121E] text-center space-y-3">
              <p className="font-display text-sm font-medium text-slate-200">
                {searchQuery.trim()
                  ? `No ${appMode === 'hobby' ? 'hobby ' : ''}tasks match "${searchQuery.trim()}".`
                  : filter === 'completed'
                    ? `No completed ${appMode === 'hobby' ? 'hobby ' : ''}tasks yet.`
                    : appMode === 'hobby'
                      ? 'Your hobby task list is clear.'
                      : 'Your task list is clear.'}
              </p>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Add a {appMode === 'hobby' ? 'hobby ' : ''}task in the quick bar above or open the detailed editor to attach subtasks, priorities, and calendar time blocks.
              </p>
              <button
                type="button"
                onClick={() => onOpenTaskModal()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 transition-colors"
              >
                <Plus size={14} />
                <span>
                  {appMode === 'hobby' ? 'Create Hobby Task' : 'Create Detailed Task'}
                </span>
              </button>
            </div>
          ) : (
            filteredTasks.map((task) => {
              const cat = categoryMap.get(task.categoryId);
              const catStyle =
                CATEGORY_COLORS[cat?.colorKey ?? 'cobalt'] ??
                CATEGORY_COLORS.cobalt;
              const prio = PRIORITY_META[task.priority];
              const linked = eventsByTaskId.get(task.id) ?? [];
              const subtasksDone = task.subtasks.filter((s) => s.completed).length;
              const isExpanded = Boolean(expandedSubtasks[task.id]);
              const isOverdue = Boolean(
                !task.completed && task.dueDate && task.dueDate < todayKey
              );
              const sprint = task.sprintId ? sprintMap.get(task.sprintId) : undefined;
              const col = columnMap.get(task.columnId);
              const isInProgressCol =
                col &&
                !col.isDoneColumn &&
                (col.id === 'col-progress' || col.name.toLowerCase().includes('progress'));

              return (
                <div
                  key={task.id}
                  className="rounded-lg bg-[#111827] border border-white/[0.08] hover:border-white/[0.15] transition-colors"
                >
                  <div className="px-4 py-3 flex items-start justify-between gap-4">
                    <div className="flex items-start gap-3 min-w-0 flex-1">
                      <button
                        type="button"
                        onClick={() =>
                          updateTask(task.id, { completed: !task.completed })
                        }
                        aria-label={
                          task.completed ? 'Mark as incomplete' : 'Mark as complete'
                        }
                        className={`mt-0.5 w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                          task.completed
                            ? 'bg-emerald-500 border-emerald-500 text-slate-950'
                            : 'border-slate-500 hover:border-blue-400'
                        }`}
                      >
                        {task.completed && <Check size={13} strokeWidth={2.8} />}
                      </button>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span
                            className={`w-2 h-2 rounded-full shrink-0 ${catStyle.swatchClass}`}
                          />
                          <button
                            type="button"
                            onClick={() => onOpenTaskModal(task)}
                            className={`text-sm font-medium text-left truncate hover:text-blue-300 transition-colors ${
                              task.completed
                                ? 'line-through text-slate-500'
                                : 'text-slate-100'
                            }`}
                          >
                            {task.title}
                          </button>
                        </div>

                        {/* Unboxed Zero-Pill Metadata Line */}
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-400 mt-1">
                          <span className={`font-medium ${prio.colorClass}`}>
                            {prio.label}
                          </span>
                          {col && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span
                                className={
                                  col.isDoneColumn
                                    ? 'text-emerald-400 font-medium'
                                    : isInProgressCol
                                      ? 'text-amber-300 font-medium'
                                      : 'text-slate-300'
                                }
                              >
                                {col.name}
                              </span>
                            </>
                          )}
                          {cat && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>{cat.name}</span>
                            </>
                          )}
                          {task.dueDate && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span
                                className={`font-mono-tabular ${
                                  isOverdue ? 'text-rose-400 font-medium' : ''
                                }`}
                              >
                                Due {task.dueDate}
                              </span>
                            </>
                          )}
                          {task.estimatedMinutes !== undefined && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono-tabular">
                                {task.estimatedMinutes}m
                              </span>
                            </>
                          )}
                          {appMode === 'work' &&
                            task.storyPoints !== undefined &&
                            task.storyPoints > 0 && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="font-mono-tabular">
                                  {task.storyPoints} pts
                                </span>
                              </>
                            )}
                          {appMode === 'work' && sprint && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-slate-300">{sprint.name}</span>
                            </>
                          )}
                          {task.labels.length > 0 && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-slate-400">
                                {task.labels.join(', ')}
                              </span>
                            </>
                          )}
                          {linked.length > 0 && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono-tabular text-blue-300">
                                Scheduled {linked[0].date}{' '}
                                {linked[0].isAllDay
                                  ? 'All day'
                                  : formatMinutes(linked[0].startMinutes, use24h)}
                                {linked.length > 1 ? ` (+${linked.length - 1})` : ''}
                              </span>
                            </>
                          )}
                        </div>

                        {task.subtasks.length > 0 && (
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedSubtasks((p) => ({
                                ...p,
                                [task.id]: !p[task.id],
                              }))
                            }
                            className="mt-2 inline-flex items-center gap-1 font-mono-tabular text-[11px] text-slate-400 hover:text-slate-200 transition-colors"
                          >
                            {isExpanded ? (
                              <ChevronDown size={12} />
                            ) : (
                              <ChevronRight size={12} />
                            )}
                            <span>
                              Subtasks {subtasksDone}/{task.subtasks.length}
                            </span>
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Row Actions */}
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => onScheduleTask(task)}
                        title="Time-block on Calendar"
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-[#161F30] hover:bg-blue-600/25 border border-white/[0.08] hover:border-blue-400/40 text-xs font-medium text-slate-200 hover:text-blue-100 transition-colors whitespace-nowrap shrink-0"
                      >
                        <CalendarPlus size={13} className="text-blue-400" />
                        <span className="hidden sm:inline">Time Block</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => onOpenTaskModal(task)}
                        aria-label={`Edit ${task.title}`}
                        className="p-1.5 rounded-md text-slate-400 hover:text-white hover:bg-white/[0.08] transition-colors"
                      >
                        <Pencil size={13} />
                      </button>

                      <button
                        type="button"
                        onClick={() => deleteTask(task.id)}
                        aria-label={`Delete ${task.title}`}
                        className="p-1.5 rounded-md text-slate-400 hover:text-rose-300 hover:bg-rose-500/15 transition-colors"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>

                  {/* Inline Expandable Subtasks */}
                  {isExpanded && task.subtasks.length > 0 && (
                    <div className="px-12 pb-3 pt-1 border-t border-white/[0.05] space-y-1.5">
                      {task.subtasks.map((sub) => (
                        <label
                          key={sub.id}
                          className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            checked={sub.completed}
                            onChange={() => handleToggleSubtask(task, sub.id)}
                            className="rounded border-slate-600 bg-slate-900 text-blue-600"
                          />
                          <span
                            className={
                              sub.completed ? 'line-through text-slate-500' : ''
                            }
                          >
                            {sub.title}
                          </span>
                        </label>
                      ))}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
