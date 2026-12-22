import {
  Briefcase,
  CalendarPlus,
  CheckSquare,
  Headphones,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { useCalendar } from '../../context/CalendarContext.tsx';
import type {
  SubtaskItem,
  TaskItem,
  TaskModeTag,
  TaskPriority,
} from '../../shared/types/index.ts';
import { formatMinutes, getTodayKey } from '../../shared/utils/dateUtils.ts';
import { getTaskModeTag } from '../../shared/utils/taskMode.ts';

export interface TaskModalState {
  mode: 'create' | 'edit';
  task?: TaskItem;
  initialMode?: TaskModeTag;
  initialColumnId?: string;
  initialSprintId?: string;
  initialDueDate?: string;
  initialTitle?: string;
  initialDescription?: string;
  initialLabels?: string[];
  initialLinkedPactId?: string;
}

interface TaskModalProps {
  state: TaskModalState | null;
  onClose: () => void;
  onRequestSchedule: (task: TaskItem) => void;
}

const PRIORITY_OPTIONS: { id: TaskPriority; label: string }[] = [
  { id: 'urgent', label: 'Urgent' },
  { id: 'high', label: 'High' },
  { id: 'medium', label: 'Medium' },
  { id: 'low', label: 'Low' },
];

export function TaskModal({
  state,
  onClose,
  onRequestSchedule,
}: TaskModalProps) {
  const {
    appMode,
    categories,
    kanbanColumns,
    sprints,
    pacts,
    events,
    use24h,
    createTask,
    updateTask,
    deleteTask,
  } = useCalendar();

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [taskMode, setTaskMode] = useState<TaskModeTag>('work');
  const [priority, setPriority] = useState<TaskPriority>('medium');
  const [dueDate, setDueDate] = useState('');
  const [estimatedMinutes, setEstimatedMinutes] = useState('');
  const [storyPoints, setStoryPoints] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [columnId, setColumnId] = useState('');
  const [sprintId, setSprintId] = useState('');
  const [linkedPactId, setLinkedPactId] = useState('');
  const [labelInput, setLabelInput] = useState('');
  const [labels, setLabels] = useState<string[]>([]);
  const [subtasks, setSubtasks] = useState<SubtaskItem[]>([]);
  const [newSubtaskTitle, setNewSubtaskTitle] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const inProgressColumn = useMemo(
    () =>
      kanbanColumns.find((c) => c.id === 'col-progress' && !c.isDoneColumn) ??
      kanbanColumns.find(
        (c) => !c.isDoneColumn && c.name.toLowerCase().includes('progress')
      ),
    [kanbanColumns]
  );

  useEffect(() => {
    if (!state) return;
    setError(null);
    setLabelInput('');
    setNewSubtaskTitle('');

    if (state.mode === 'edit' && state.task) {
      const t = state.task;
      setTitle(t.title);
      setDescription(t.description || '');
      setTaskMode(getTaskModeTag(t));
      setPriority(t.priority);
      setDueDate(t.dueDate || '');
      setEstimatedMinutes(
        t.estimatedMinutes !== undefined ? String(t.estimatedMinutes) : ''
      );
      setStoryPoints(t.storyPoints !== undefined ? String(t.storyPoints) : '');
      setCategoryId(t.categoryId);
      setColumnId(t.columnId);
      setSprintId(t.sprintId || '');
      setLinkedPactId(t.linkedPactId || '');
      setLabels(t.labels || []);
      setSubtasks(t.subtasks || []);
    } else {
      const todayKey = getTodayKey();
      const initialDue = state.initialDueDate || '';
      const defaultCol =
        state.initialColumnId ||
        (initialDue === todayKey && inProgressColumn
          ? inProgressColumn.id
          : undefined) ||
        kanbanColumns.find((c) => c.id === 'col-todo')?.id ||
        kanbanColumns[0]?.id ||
        'col-todo';
      setTitle(state.initialTitle ?? '');
      setDescription(state.initialDescription ?? '');
      setTaskMode(state.initialMode ?? appMode);
      setPriority('medium');
      setDueDate(initialDue);
      setEstimatedMinutes('30');
      setStoryPoints('');
      setCategoryId(categories[0]?.id ?? 'cat-focus');
      setColumnId(defaultCol);
      setSprintId(state.initialSprintId || '');
      setLinkedPactId(state.initialLinkedPactId ?? '');
      setLabels(state.initialLabels ? [...state.initialLabels] : []);
      setSubtasks([]);
    }
  }, [state, appMode, categories, kanbanColumns, inProgressColumn]);

  useEffect(() => {
    if (!state) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [state, onClose]);

  const linkedEvents = useMemo(() => {
    const taskId = state?.task?.id;
    if (!taskId) return [];
    const blocks: typeof events = [];
    for (const ev of events) {
      if (ev.recurrence.frequency === 'none') {
        if (ev.linkedTaskId === taskId) blocks.push(ev);
        continue;
      }
      if (ev.occurrenceTaskIds) {
        let matched = false;
        for (const [occDate, tid] of Object.entries(ev.occurrenceTaskIds)) {
          if (tid === taskId) {
            blocks.push({ ...ev, date: occDate });
            matched = true;
          }
        }
        if (matched) continue;
      }
      if (ev.linkedTaskId === taskId) {
        blocks.push(ev);
      }
    }
    return blocks;
  }, [events, state?.task]);

  if (!state) return null;

  function addLabel() {
    const clean = labelInput.trim();
    if (!clean) return;
    if (!labels.some((l) => l.toLowerCase() === clean.toLowerCase())) {
      setLabels((prev) => [...prev, clean.slice(0, 32)]);
    }
    setLabelInput('');
  }

  function addSubtask() {
    const clean = newSubtaskTitle.trim();
    if (!clean) return;
    setSubtasks((prev) => [
      ...prev,
      { id: `sub-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, title: clean, completed: false },
    ]);
    setNewSubtaskTitle('');
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setError('Task title is required.');
      return;
    }

    const estNum = estimatedMinutes.trim() ? Number(estimatedMinutes) : null;
    if (estNum !== null && (!Number.isInteger(estNum) || estNum < 5 || estNum > 1440)) {
      setError('Estimate must be between 5 and 1440 minutes.');
      return;
    }

    const ptsNum = storyPoints.trim() ? Number(storyPoints) : null;
    if (ptsNum !== null && (!Number.isInteger(ptsNum) || ptsNum < 0 || ptsNum > 100)) {
      setError('Story points must be between 0 and 100.');
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const targetCol = kanbanColumns.find((c) => c.id === columnId);
      const payload = {
        title: cleanTitle,
        description: description.trim(),
        mode: taskMode,
        priority,
        dueDate: dueDate || null,
        estimatedMinutes: estNum,
        storyPoints: taskMode === 'work' ? ptsNum : null,
        categoryId,
        columnId,
        completed: targetCol ? targetCol.isDoneColumn : state?.task?.completed ?? false,
        sprintId: taskMode === 'work' ? sprintId || null : null,
        linkedPactId: taskMode === 'work' ? linkedPactId || null : null,
        labels,
        subtasks,
      };

      if (state?.mode === 'create') {
        await createTask(payload);
      } else if (state?.task) {
        await updateTask(state.task.id, payload);
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save task');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!state?.task) return;
    setSaving(true);
    try {
      await deleteTask(state.task.id, { removeLinkedEvents: false });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete task');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-[2px] p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="task-modal-heading"
    >
      <div className="w-full max-w-xl rounded-xl bg-[#111827] border border-white/[0.12] shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/[0.08]">
          <h2
            id="task-modal-heading"
            className="font-display text-base font-semibold text-slate-50"
          >
            {state.mode === 'create' ? 'New Task' : 'Edit Task'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="p-1.5 rounded-md text-slate-400 hover:text-white hover:bg-white/[0.08]"
          >
            <X size={16} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 max-h-[82vh] overflow-y-auto">
          {error && (
            <div className="px-3 py-2 rounded-lg bg-rose-500/15 border border-rose-400/40 text-xs text-rose-200">
              {error}
            </div>
          )}

          <div>
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <span className="text-xs font-medium text-slate-300">
                Workspace Super Tag
              </span>
              <span className="text-[11px] text-slate-500">
                Separate from Categories
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setTaskMode('work')}
                aria-pressed={taskMode === 'work'}
                className={`h-9 px-3 rounded-lg border text-xs font-medium inline-flex items-center justify-center gap-2 transition-colors ${
                  taskMode === 'work'
                    ? 'bg-blue-600/20 border-blue-500/60 text-white'
                    : 'bg-[#0B101B] border-white/[0.08] text-slate-400 hover:text-slate-200'
                }`}
              >
                <Briefcase size={13} />
                <span>Working Mode</span>
              </button>
              <button
                type="button"
                onClick={() => setTaskMode('hobby')}
                aria-pressed={taskMode === 'hobby'}
                className={`h-9 px-3 rounded-lg border text-xs font-medium inline-flex items-center justify-center gap-2 transition-colors ${
                  taskMode === 'hobby'
                    ? 'bg-blue-600/20 border-blue-500/60 text-white'
                    : 'bg-[#0B101B] border-white/[0.08] text-slate-400 hover:text-slate-200'
                }`}
              >
                <Headphones size={13} />
                <span>Hobby Mode</span>
              </button>
            </div>
          </div>

          <div>
            <label
              htmlFor="task-title-input"
              className="block text-xs font-medium text-slate-300 mb-1.5"
            >
              Task Title
            </label>
            <input
              id="task-title-input"
              type="text"
              autoFocus
              maxLength={180}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={
                taskMode === 'hobby'
                  ? 'Listen to album, practice riff, sketch idea...'
                  : 'Write API spec, prepare slides, review PR...'
              }
              className="w-full h-10 px-3 rounded-lg bg-[#0B101B] border border-white/[0.1] text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
            />
          </div>

          <div
            className={`grid grid-cols-2 ${
              taskMode === 'work' ? 'sm:grid-cols-4' : 'sm:grid-cols-3'
            } gap-3`}
          >
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Priority
              </label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as TaskPriority)}
                className="w-full h-9 px-2.5 rounded-lg bg-[#0B101B] border border-white/[0.1] text-xs text-slate-100"
              >
                {PRIORITY_OPTIONS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Due Date
              </label>
              <input
                type="date"
                value={dueDate}
                onChange={(e) => {
                  const nextDue = e.target.value;
                  setDueDate(nextDue);
                  if (nextDue === getTodayKey() && inProgressColumn) {
                    const currCol = kanbanColumns.find((c) => c.id === columnId);
                    if (!currCol?.isDoneColumn) {
                      setColumnId(inProgressColumn.id);
                    }
                  }
                }}
                className="w-full h-9 px-2.5 rounded-lg bg-[#0B101B] border border-white/[0.1] font-mono-tabular text-xs text-slate-100 [color-scheme:dark]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Estimate (min)
              </label>
              <input
                type="number"
                min={5}
                max={1440}
                step={5}
                value={estimatedMinutes}
                onChange={(e) => setEstimatedMinutes(e.target.value)}
                placeholder="30"
                className="w-full h-9 px-2.5 rounded-lg bg-[#0B101B] border border-white/[0.1] font-mono-tabular text-xs text-slate-100"
              />
            </div>

            {taskMode === 'work' && (
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Sprint Points
                </label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={storyPoints}
                  onChange={(e) => setStoryPoints(e.target.value)}
                  placeholder="0"
                  className="w-full h-9 px-2.5 rounded-lg bg-[#0B101B] border border-white/[0.1] font-mono-tabular text-xs text-slate-100"
                />
              </div>
            )}
          </div>

          <div
            className={`grid grid-cols-1 ${
              taskMode === 'work' ? 'sm:grid-cols-3' : 'sm:grid-cols-1'
            } gap-3`}
          >
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Category
              </label>
              <select
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="w-full h-9 px-2.5 rounded-lg bg-[#0B101B] border border-white/[0.1] text-xs text-slate-100"
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            {taskMode === 'work' && (
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Board Column
                </label>
                <select
                  value={columnId}
                  onChange={(e) => setColumnId(e.target.value)}
                  className="w-full h-9 px-2.5 rounded-lg bg-[#0B101B] border border-white/[0.1] text-xs text-slate-100"
                >
                  {kanbanColumns.map((col) => (
                    <option key={col.id} value={col.id}>
                      {col.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {taskMode === 'work' && (
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Sprint
                </label>
                <select
                  value={sprintId}
                  onChange={(e) => setSprintId(e.target.value)}
                  className="w-full h-9 px-2.5 rounded-lg bg-[#0B101B] border border-white/[0.1] text-xs text-slate-100"
                >
                  <option value="">Backlog (No sprint)</option>
                  {sprints.map((sp) => (
                    <option key={sp.id} value={sp.id}>
                      {sp.name} ({sp.status})
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {taskMode === 'work' && pacts.length > 0 && (
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Linked Tiny Experiment Pact (optional)
              </label>
              <select
                value={linkedPactId}
                onChange={(e) => setLinkedPactId(e.target.value)}
                className="w-full h-9 px-2.5 rounded-lg bg-[#0B101B] border border-white/[0.1] text-xs text-slate-200"
              >
                <option value="">None</option>
                {pacts.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.statement}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Subtasks Checklist */}
          <div className="p-3.5 rounded-lg bg-[#0B101B] border border-white/[0.08] space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-medium text-slate-300">
                <CheckSquare size={14} className="text-slate-400" />
                <span>Subtasks</span>
              </div>
              <span className="font-mono-tabular text-[11px] text-slate-500">
                {subtasks.filter((s) => s.completed).length}/{subtasks.length}
              </span>
            </div>

            {subtasks.length > 0 && (
              <ul className="space-y-1.5">
                {subtasks.map((sub) => (
                  <li
                    key={sub.id}
                    className="flex items-center justify-between gap-2 text-xs text-slate-200"
                  >
                    <label className="flex items-center gap-2 flex-1 min-w-0 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={sub.completed}
                        onChange={() =>
                          setSubtasks((prev) =>
                            prev.map((s) =>
                              s.id === sub.id ? { ...s, completed: !s.completed } : s
                            )
                          )
                        }
                        className="rounded border-slate-600 bg-slate-900 text-blue-600"
                      />
                      <span
                        className={`truncate ${
                          sub.completed ? 'line-through text-slate-500' : ''
                        }`}
                      >
                        {sub.title}
                      </span>
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        setSubtasks((prev) => prev.filter((s) => s.id !== sub.id))
                      }
                      aria-label="Remove subtask"
                      className="p-1 text-slate-500 hover:text-rose-300"
                    >
                      <X size={12} />
                    </button>
                  </li>
                ))}
              </ul>
            )}

            <div className="flex items-center gap-2">
              <input
                type="text"
                value={newSubtaskTitle}
                onChange={(e) => setNewSubtaskTitle(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addSubtask();
                  }
                }}
                placeholder="Add checklist item..."
                className="flex-1 h-8 px-2.5 rounded-md bg-[#111827] border border-white/[0.08] text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
              />
              <button
                type="button"
                onClick={addSubtask}
                className="px-2.5 h-8 rounded-md bg-[#161F30] hover:bg-[#1E2A40] border border-white/[0.08] text-xs text-slate-200 inline-flex items-center gap-1"
              >
                <Plus size={12} />
                <span>Add</span>
              </button>
            </div>
          </div>

          {/* Labels */}
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              Labels
            </label>
            <div className="flex flex-wrap items-center gap-2">
              {labels.map((lbl) => (
                <span
                  key={lbl}
                  className="inline-flex items-center gap-1 text-xs text-slate-300 bg-[#0B101B] border border-white/[0.08] px-2 py-1 rounded"
                >
                  <span>{lbl}</span>
                  <button
                    type="button"
                    onClick={() => setLabels((p) => p.filter((x) => x !== lbl))}
                    aria-label={`Remove ${lbl}`}
                    className="text-slate-500 hover:text-white"
                  >
                    <X size={11} />
                  </button>
                </span>
              ))}
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={labelInput}
                  onChange={(e) => setLabelInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addLabel();
                    }
                  }}
                  placeholder="Add label..."
                  className="h-8 w-32 px-2.5 rounded-md bg-[#0B101B] border border-white/[0.08] text-xs text-slate-100 placeholder:text-slate-500"
                />
                <button
                  type="button"
                  onClick={addLabel}
                  className="h-8 px-2.5 rounded-md bg-[#141C2B] hover:bg-[#1C273C] border border-white/[0.08] text-xs text-slate-200"
                >
                  Add
                </button>
              </div>
            </div>
          </div>

          {/* Linked Calendar Time Blocks (edit mode) */}
          {state.mode === 'edit' && state.task && (
            <div className="p-3 rounded-lg bg-[#0B101B] border border-white/[0.08] space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-300">
                  Scheduled Calendar Blocks
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const target = state.task!;
                    onClose();
                    onRequestSchedule(target);
                  }}
                  className="inline-flex items-center gap-1 text-xs text-blue-400 hover:text-blue-300 font-medium"
                >
                  <CalendarPlus size={13} />
                  <span>Schedule Time Block</span>
                </button>
              </div>

              {linkedEvents.length === 0 ? (
                <p className="text-xs text-slate-500">
                  Not time-blocked on the calendar yet.
                </p>
              ) : (
                <ul className="space-y-1">
                  {linkedEvents.map((ev) => (
                    <li
                      key={ev.id}
                      className="font-mono-tabular text-xs text-slate-300 flex items-center gap-2"
                    >
                      <span>{ev.date}</span>
                      <span className="text-slate-500">·</span>
                      <span>
                        {ev.isAllDay
                          ? 'All day'
                          : `${formatMinutes(ev.startMinutes, use24h)} – ${formatMinutes(ev.endMinutes, use24h)}`}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              Notes
            </label>
            <textarea
              rows={2}
              maxLength={3000}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Acceptance criteria, links, or context..."
              className="w-full p-2.5 rounded-lg bg-[#0B101B] border border-white/[0.1] text-sm text-slate-100 placeholder:text-slate-500 resize-none focus:outline-none focus:border-blue-500"
            />
          </div>

          <div className="flex items-center justify-between pt-2 border-t border-white/[0.08]">
            {state.mode === 'edit' ? (
              <button
                type="button"
                disabled={saving}
                onClick={handleDelete}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium text-rose-300 hover:bg-rose-500/15 transition-colors"
              >
                <Trash2 size={14} />
                <span>Delete Task</span>
              </button>
            ) : (
              <span />
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-lg text-xs font-medium text-slate-300 hover:text-white hover:bg-white/[0.06]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 rounded-lg text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 disabled:opacity-60"
              >
                {saving
                  ? 'Saving...'
                  : state.mode === 'create'
                    ? 'Create Task'
                    : 'Save Changes'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
