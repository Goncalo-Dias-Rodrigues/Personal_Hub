import {
  ArrowRight,
  CalendarPlus,
  Check,
  CheckCircle2,
  Play,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { useCalendar } from '../../context/CalendarContext.tsx';
import type { Sprint, TaskItem } from '../../shared/types/index.ts';
import { CATEGORY_COLORS } from '../../shared/utils/categoryColors.ts';
import { addDays, getTodayKey } from '../../shared/utils/dateUtils.ts';
import { isTaskInAppMode } from '../../shared/utils/taskMode.ts';

interface SprintsViewProps {
  onOpenTaskModal: (task?: TaskItem, presetSprintId?: string) => void;
  onScheduleTask: (task: TaskItem) => void;
}

export function SprintsView({
  onOpenTaskModal,
  onScheduleTask,
}: SprintsViewProps) {
  const {
    sprints,
    tasks,
    categories,
    searchQuery,
    createSprint,
    updateSprint,
    deleteSprint,
    updateTask,
    setWorkspaceMode,
  } = useCalendar();

  const [selectedSprintId, setSelectedSprintId] = useState<string>('');
  const [sprintModalOpen, setSprintModalOpen] = useState(false);
  const [name, setName] = useState('');
  const [goal, setGoal] = useState('');
  const [startDate, setStartDate] = useState(() => getTodayKey());
  const [endDate, setEndDate] = useState(() => addDays(getTodayKey(), 13));
  const [formError, setFormError] = useState<string | null>(null);

  const categoryMap = useMemo(
    () => new Map(categories.map((c) => [c.id, c])),
    [categories]
  );

  const sortedSprints = useMemo(() => {
    const rank = { active: 0, planned: 1, completed: 2 };
    return [...sprints].sort((a, b) => {
      if (rank[a.status] !== rank[b.status]) return rank[a.status] - rank[b.status];
      return b.startDate.localeCompare(a.startDate);
    });
  }, [sprints]);

  const activeSelection = useMemo(() => {
    if (selectedSprintId && sprints.some((s) => s.id === selectedSprintId)) {
      return sprints.find((s) => s.id === selectedSprintId) ?? null;
    }
    return sortedSprints[0] ?? null;
  }, [selectedSprintId, sprints, sortedSprints]);

  const q = searchQuery.trim().toLowerCase();

  const workTasks = useMemo(
    () => tasks.filter((t) => isTaskInAppMode(t, 'work')),
    [tasks]
  );

  const backlogTasks = useMemo(() => {
    return workTasks.filter((t) => {
      if (t.sprintId) return false;
      if (!q) return true;
      return (
        t.title.toLowerCase().includes(q) ||
        t.labels.some((l) => l.toLowerCase().includes(q))
      );
    });
  }, [workTasks, q]);

  const sprintTasks = useMemo(() => {
    if (!activeSelection) return [];
    return workTasks.filter((t) => {
      if (t.sprintId !== activeSelection.id) return false;
      if (!q) return true;
      return (
        t.title.toLowerCase().includes(q) ||
        t.labels.some((l) => l.toLowerCase().includes(q))
      );
    });
  }, [workTasks, activeSelection, q]);

  function getSprintMetrics(sprint: Sprint) {
    const list = workTasks.filter((t) => t.sprintId === sprint.id);
    const done = list.filter((t) => t.completed);
    const totalPoints = list.reduce((sum, t) => sum + (t.storyPoints ?? 0), 0);
    const donePoints = done.reduce((sum, t) => sum + (t.storyPoints ?? 0), 0);
    const pct =
      list.length === 0 ? 0 : Math.round((done.length / list.length) * 100);
    return {
      totalTasks: list.length,
      doneTasks: done.length,
      totalPoints,
      donePoints,
      pct,
    };
  }

  async function handleCreateSprint(e: FormEvent) {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setFormError('Sprint name is required.');
      return;
    }
    if (endDate < startDate) {
      setFormError('End date must be on or after start date.');
      return;
    }
    setFormError(null);
    const created = await createSprint({
      name: trimmed,
      goal: goal.trim(),
      startDate,
      endDate,
      status: sprints.some((s) => s.status === 'active') ? 'planned' : 'active',
    });
    setSelectedSprintId(created.id);
    setSprintModalOpen(false);
    setName('');
    setGoal('');
  }

  return (
    <div className="h-full flex flex-col bg-[#090D16] overflow-hidden">
      {/* Header Strip */}
      <div className="shrink-0 px-6 py-3 bg-[#0B101B] border-b border-white/[0.08] flex items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-sm font-semibold text-slate-100">
            Sprint Planner
          </h2>
          <p className="text-xs text-slate-400">
            Group backlog tasks into focused time-boxed sprints and track progress.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setName(`Sprint ${sprints.length + 1}`);
            setGoal('');
            setStartDate(getTodayKey());
            setEndDate(addDays(getTodayKey(), 13));
            setFormError(null);
            setSprintModalOpen(true);
          }}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white whitespace-nowrap shrink-0"
        >
          <Plus size={14} />
          <span>New Sprint</span>
        </button>
      </div>

      {/* Main Split Workspace */}
      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 overflow-hidden">
        {/* Left: Sprint List & Selected Sprint Scope */}
        <div className="lg:col-span-7 border-b lg:border-b-0 lg:border-r border-white/[0.08] flex flex-col min-h-0 overflow-y-auto p-5 space-y-5">
          {sortedSprints.length === 0 ? (
            <div className="py-12 px-6 rounded-xl border border-dashed border-white/[0.08] bg-[#0C121E] text-center space-y-3">
              <p className="font-display text-sm font-medium text-slate-200">
                No sprints created yet
              </p>
              <p className="text-xs text-slate-500 max-w-sm mx-auto">
                Create a 1-week or 2-week sprint to pull tasks from your backlog and track completion.
              </p>
              <button
                type="button"
                onClick={() => {
                  setName('Sprint 1');
                  setSprintModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white"
              >
                <Plus size={14} />
                <span>Create First Sprint</span>
              </button>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {sortedSprints.map((sp) => {
                  const m = getSprintMetrics(sp);
                  const selected = activeSelection?.id === sp.id;
                  return (
                    <div
                      key={sp.id}
                      onClick={() => setSelectedSprintId(sp.id)}
                      className={`rounded-xl p-3.5 border cursor-pointer transition-colors ${
                        selected
                          ? 'bg-[#141E33] border-blue-500/60'
                          : 'bg-[#111827] border-white/[0.08] hover:border-white/[0.16]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-display text-sm font-semibold text-slate-100 truncate">
                            {sp.name}
                          </p>
                          <p className="font-mono-tabular text-[11px] text-slate-400 mt-0.5">
                            {sp.startDate} – {sp.endDate} ·{' '}
                            <span
                              className={
                                sp.status === 'active'
                                  ? 'text-emerald-400 font-medium'
                                  : sp.status === 'completed'
                                    ? 'text-slate-400'
                                    : 'text-amber-300'
                              }
                            >
                              {sp.status === 'active'
                                ? 'Active'
                                : sp.status === 'completed'
                                  ? 'Completed'
                                  : 'Planned'}
                            </span>
                          </p>
                        </div>

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            deleteSprint(sp.id);
                          }}
                          aria-label={`Delete ${sp.name}`}
                          className="p-1 rounded text-slate-500 hover:text-rose-300"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>

                      <div className="mt-3 space-y-1.5">
                        <div className="flex items-center justify-between font-mono-tabular text-[11px] text-slate-400">
                          <span>
                            {m.doneTasks}/{m.totalTasks} tasks
                            {m.totalPoints > 0
                              ? ` · ${m.donePoints}/${m.totalPoints} pts`
                              : ''}
                          </span>
                          <span>{m.pct}%</span>
                        </div>
                        <div className="h-1.5 rounded-full bg-[#090D16] overflow-hidden">
                          <div
                            style={{ width: `${m.pct}%` }}
                            className="h-full bg-blue-500 transition-all duration-200"
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {activeSelection && (
                <div className="rounded-xl bg-[#0D1320] border border-white/[0.08] p-4 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="font-display text-sm font-semibold text-white">
                        {activeSelection.name} Tasks
                      </h3>
                      {activeSelection.goal && (
                        <p className="text-xs text-slate-400 mt-0.5">
                          {activeSelection.goal}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      {activeSelection.status !== 'active' && (
                        <button
                          type="button"
                          onClick={() =>
                            updateSprint(activeSelection.id, { status: 'active' })
                          }
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-400/40 text-xs font-medium text-emerald-200"
                        >
                          <Play size={12} />
                          <span>Start Sprint</span>
                        </button>
                      )}
                      {activeSelection.status === 'active' && (
                        <button
                          type="button"
                          onClick={() =>
                            updateSprint(activeSelection.id, {
                              status: 'completed',
                              moveIncompleteToBacklog: true,
                            })
                          }
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/40 text-xs font-medium text-amber-200"
                        >
                          <CheckCircle2 size={12} />
                          <span>Complete Sprint</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setWorkspaceMode('board')}
                        className="px-3 py-1.5 rounded-lg bg-[#161F30] hover:bg-[#1E2940] border border-white/[0.08] text-xs font-medium text-slate-200"
                      >
                        Open Board
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onOpenTaskModal(undefined, activeSelection.id)
                        }
                        className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white"
                      >
                        + Add Task
                      </button>
                    </div>
                  </div>

                  {sprintTasks.length === 0 ? (
                    <p className="text-xs text-slate-500 py-4 text-center">
                      No tasks assigned to this sprint yet. Pull tasks from the Backlog on the right.
                    </p>
                  ) : (
                    <ul className="space-y-2">
                      {sprintTasks.map((task) => {
                        const cat = categoryMap.get(task.categoryId);
                        const style =
                          CATEGORY_COLORS[cat?.colorKey ?? 'cobalt'] ??
                          CATEGORY_COLORS.cobalt;
                        return (
                          <li
                            key={task.id}
                            className="px-3 py-2.5 rounded-lg bg-[#131B2C] border border-white/[0.07] flex items-center justify-between gap-3"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <button
                                type="button"
                                onClick={() =>
                                  updateTask(task.id, {
                                    completed: !task.completed,
                                  })
                                }
                                className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                                  task.completed
                                    ? 'bg-emerald-500 border-emerald-500 text-slate-950'
                                    : 'border-slate-500'
                                }`}
                              >
                                {task.completed && <Check size={11} strokeWidth={2.8} />}
                              </button>
                              <span
                                className={`w-2 h-2 rounded-full shrink-0 ${style.swatchClass}`}
                              />
                              <button
                                type="button"
                                onClick={() => onOpenTaskModal(task)}
                                className={`text-xs font-medium truncate hover:text-blue-300 ${
                                  task.completed
                                    ? 'line-through text-slate-500'
                                    : 'text-slate-100'
                                }`}
                              >
                                {task.title}
                              </button>
                            </div>

                            <div className="flex items-center gap-2 shrink-0">
                              {task.storyPoints !== undefined && task.storyPoints > 0 && (
                                <span className="font-mono-tabular text-[11px] text-slate-400">
                                  {task.storyPoints} pts
                                </span>
                              )}
                              <button
                                type="button"
                                onClick={() => onScheduleTask(task)}
                                title="Schedule on Calendar"
                                className="p-1.5 rounded text-blue-400 hover:bg-blue-500/15"
                              >
                                <CalendarPlus size={13} />
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  updateTask(task.id, { sprintId: null })
                                }
                                className="text-[11px] text-slate-400 hover:text-slate-200 px-2 py-1 rounded hover:bg-white/[0.06]"
                              >
                                Unassign
                              </button>
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              )}
            </>
          )}
        </div>

        {/* Right: Backlog */}
        <div className="lg:col-span-5 flex flex-col min-h-0 overflow-y-auto p-5 bg-[#0B101B]/60">
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-display text-sm font-semibold text-slate-200">
              Backlog ({backlogTasks.length})
            </h3>
            <button
              type="button"
              onClick={() => onOpenTaskModal()}
              className="text-xs text-blue-400 hover:text-blue-300 font-medium"
            >
              + New Task
            </button>
          </div>

          {backlogTasks.length === 0 ? (
            <p className="text-xs text-slate-500 py-8 text-center">
              All open tasks are already assigned to sprints.
            </p>
          ) : (
            <ul className="space-y-2">
              {backlogTasks.map((task) => {
                const cat = categoryMap.get(task.categoryId);
                const style =
                  CATEGORY_COLORS[cat?.colorKey ?? 'cobalt'] ??
                  CATEGORY_COLORS.cobalt;
                return (
                  <li
                    key={task.id}
                    className="px-3 py-2.5 rounded-lg bg-[#111827] border border-white/[0.08] flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span
                          className={`w-2 h-2 rounded-full shrink-0 ${style.swatchClass}`}
                        />
                        <button
                          type="button"
                          onClick={() => onOpenTaskModal(task)}
                          className={`text-xs font-medium truncate hover:text-blue-300 ${
                            task.completed
                              ? 'line-through text-slate-500'
                              : 'text-slate-100'
                          }`}
                        >
                          {task.title}
                        </button>
                      </div>
                      <p className="text-[11px] text-slate-400 mt-0.5 capitalize">
                        {task.priority}
                        {task.estimatedMinutes ? ` · ${task.estimatedMinutes}m` : ''}
                        {task.storyPoints ? ` · ${task.storyPoints} pts` : ''}
                      </p>
                    </div>

                    {activeSelection && (
                      <button
                        type="button"
                        onClick={() =>
                          updateTask(task.id, { sprintId: activeSelection.id })
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#161F30] hover:bg-blue-600/25 border border-white/[0.08] text-[11px] font-medium text-slate-200 whitespace-nowrap shrink-0"
                      >
                        <span>Add to Sprint</span>
                        <ArrowRight size={11} />
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>

      {/* Create Sprint Modal */}
      {sprintModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setSprintModalOpen(false);
          }}
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-xl bg-[#111827] border border-white/[0.12] shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-white/[0.08]">
              <h3 className="font-display text-sm font-semibold text-white">
                Create Sprint
              </h3>
              <button
                type="button"
                onClick={() => setSprintModalOpen(false)}
                className="p-1 text-slate-400 hover:text-white"
              >
                <X size={15} />
              </button>
            </div>
            <form onSubmit={handleCreateSprint} className="p-5 space-y-4">
              {formError && (
                <div className="px-3 py-2 rounded-lg bg-rose-500/15 border border-rose-400/40 text-xs text-rose-200">
                  {formError}
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Sprint Name
                </label>
                <input
                  type="text"
                  autoFocus
                  maxLength={80}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg bg-[#0B101B] border border-white/[0.1] text-sm text-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">
                    Start Date
                  </label>
                  <input
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="w-full h-9 px-2.5 rounded-lg bg-[#0B101B] border border-white/[0.1] font-mono-tabular text-xs text-slate-100 [color-scheme:dark]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">
                    End Date
                  </label>
                  <input
                    type="date"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="w-full h-9 px-2.5 rounded-lg bg-[#0B101B] border border-white/[0.1] font-mono-tabular text-xs text-slate-100 [color-scheme:dark]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Goal (optional)
                </label>
                <textarea
                  rows={2}
                  maxLength={400}
                  value={goal}
                  onChange={(e) => setGoal(e.target.value)}
                  placeholder="Ship core milestone, finish study modules..."
                  className="w-full p-2.5 rounded-lg bg-[#0B101B] border border-white/[0.1] text-sm text-slate-100 resize-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-white/[0.08]">
                <button
                  type="button"
                  onClick={() => setSprintModalOpen(false)}
                  className="px-3.5 py-2 text-xs text-slate-300 hover:text-white"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white"
                >
                  Create Sprint
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
