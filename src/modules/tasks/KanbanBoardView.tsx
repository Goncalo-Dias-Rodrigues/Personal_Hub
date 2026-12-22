import {
  CalendarPlus,
  Check,
  Pencil,
  Plus,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { useCalendar } from '../../context/CalendarContext.tsx';
import type {
  CategoryColorKey,
  KanbanColumn,
  TaskItem,
} from '../../shared/types/index.ts';
import {
  CATEGORY_COLOR_LIST,
  CATEGORY_COLORS,
} from '../../shared/utils/categoryColors.ts';
import { formatMinutes } from '../../shared/utils/dateUtils.ts';
import { isTaskInAppMode } from '../../shared/utils/taskMode.ts';

interface KanbanBoardViewProps {
  onOpenTaskModal: (task?: TaskItem, presetColumnId?: string) => void;
  onScheduleTask: (task: TaskItem) => void;
}

export function KanbanBoardView({
  onOpenTaskModal,
  onScheduleTask,
}: KanbanBoardViewProps) {
  const {
    tasks,
    events,
    categories,
    kanbanColumns,
    sprints,
    searchQuery,
    use24h,
    createTask,
    updateTask,
    createColumn,
    updateColumn,
    deleteColumn,
  } = useCalendar();

  const [sprintScope, setSprintScope] = useState<string>('all');
  const [draggedTaskId, setDraggedTaskId] = useState<string | null>(null);
  const [dragOverColId, setDragOverColId] = useState<string | null>(null);

  // Quick inline card add per column
  const [inlineAddColId, setInlineAddColId] = useState<string | null>(null);
  const [inlineCardTitle, setInlineCardTitle] = useState('');

  // Column editor modal
  const [colModal, setColModal] = useState<{
    open: boolean;
    editing?: KanbanColumn;
  }>({ open: false });
  const [colName, setColName] = useState('');
  const [colColor, setColColor] = useState<CategoryColorKey>('cobalt');
  const [colIsDone, setColIsDone] = useState(false);

  const categoryMap = useMemo(
    () => new Map(categories.map((c) => [c.id, c])),
    [categories]
  );

  const visibleCategoryIds = useMemo(
    () => new Set(categories.filter((c) => c.visible).map((c) => c.id)),
    [categories]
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

  const activeSprint = useMemo(
    () => sprints.find((s) => s.status === 'active'),
    [sprints]
  );

  const workTasks = useMemo(
    () => tasks.filter((t) => isTaskInAppMode(t, 'work')),
    [tasks]
  );

  const filteredTasks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return workTasks.filter((t) => {
      if (!visibleCategoryIds.has(t.categoryId)) return false;
      if (sprintScope === 'backlog' && t.sprintId) return false;
      if (sprintScope === 'active' && activeSprint && t.sprintId !== activeSprint.id) {
        return false;
      }
      if (
        sprintScope !== 'all' &&
        sprintScope !== 'backlog' &&
        sprintScope !== 'active' &&
        t.sprintId !== sprintScope
      ) {
        return false;
      }
      if (q) {
        return (
          t.title.toLowerCase().includes(q) ||
          t.description.toLowerCase().includes(q) ||
          t.labels.some((l) => l.toLowerCase().includes(q))
        );
      }
      return true;
    });
  }, [workTasks, visibleCategoryIds, sprintScope, activeSprint, searchQuery]);

  const tasksByColumn = useMemo(() => {
    const map = new Map<string, TaskItem[]>();
    for (const col of kanbanColumns) {
      map.set(col.id, []);
    }
    for (const t of filteredTasks) {
      const bucket = map.get(t.columnId) ?? map.get(kanbanColumns[0]?.id ?? '');
      bucket?.push(t);
    }
    for (const list of map.values()) {
      list.sort((a, b) => a.order - b.order);
    }
    return map;
  }, [filteredTasks, kanbanColumns]);

  async function handleMoveToColumn(taskId: string, targetColId: string) {
    const col = kanbanColumns.find((c) => c.id === targetColId);
    if (!col) return;
    await updateTask(taskId, {
      columnId: col.id,
      completed: col.isDoneColumn,
    });
  }

  async function handleInlineAdd(e: FormEvent, columnId: string) {
    e.preventDefault();
    const trimmed = inlineCardTitle.trim();
    if (!trimmed) return;
    const col = kanbanColumns.find((c) => c.id === columnId);
    await createTask({
      title: trimmed,
      mode: 'work',
      columnId,
      completed: col?.isDoneColumn ?? false,
      sprintId:
        sprintScope === 'active' && activeSprint
          ? activeSprint.id
          : sprintScope !== 'all' && sprintScope !== 'backlog'
            ? sprintScope
            : null,
    });
    setInlineCardTitle('');
    setInlineAddColId(null);
  }

  function openColumnEditor(editing?: KanbanColumn) {
    if (editing) {
      setColName(editing.name);
      setColColor(editing.colorKey);
      setColIsDone(editing.isDoneColumn);
    } else {
      setColName('');
      setColColor('cobalt');
      setColIsDone(false);
    }
    setColModal({ open: true, editing });
  }

  async function handleSaveColumn(e: FormEvent) {
    e.preventDefault();
    const trimmed = colName.trim();
    if (!trimmed) return;
    if (colModal.editing) {
      await updateColumn(colModal.editing.id, {
        name: trimmed,
        colorKey: colColor,
        isDoneColumn: colIsDone,
      });
    } else {
      await createColumn(trimmed, colColor, colIsDone);
    }
    setColModal({ open: false });
  }

  return (
    <div className="h-full flex flex-col bg-[#090D16] overflow-hidden">
      {/* Board Controls */}
      <div className="shrink-0 px-6 py-3 bg-[#0B101B] border-b border-white/[0.08] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <h2 className="font-display text-sm font-semibold text-slate-100">
            Kanban Board
          </h2>
          <select
            aria-label="Filter board by sprint"
            value={sprintScope}
            onChange={(e) => setSprintScope(e.target.value)}
            className="h-8 px-2.5 rounded-lg bg-[#141C2B] border border-white/[0.08] text-xs text-slate-200"
          >
            <option value="all">All Tasks ({workTasks.length})</option>
            {activeSprint && (
              <option value="active">Active Sprint: {activeSprint.name}</option>
            )}
            <option value="backlog">Backlog (Unassigned)</option>
            {sprints.map((sp) => (
              <option key={sp.id} value={sp.id}>
                Sprint: {sp.name}
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={() => openColumnEditor()}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#141C2B] hover:bg-[#1C273C] border border-white/[0.08] text-xs font-medium text-slate-200 transition-colors whitespace-nowrap shrink-0"
        >
          <Plus size={13} />
          <span>Add Column</span>
        </button>
      </div>

      {/* Scrollable Columns Canvas */}
      <div className="flex-1 overflow-x-auto overflow-y-hidden p-5">
        <div className="flex items-stretch gap-4 h-full min-w-max">
          {kanbanColumns.map((col) => {
            const colStyle =
              CATEGORY_COLORS[col.colorKey] ?? CATEGORY_COLORS.cobalt;
            const colTasks = tasksByColumn.get(col.id) ?? [];
            const isOver = dragOverColId === col.id;

            return (
              <div
                key={col.id}
                onDragOver={(e) => {
                  e.preventDefault();
                  if (dragOverColId !== col.id) setDragOverColId(col.id);
                }}
                onDragLeave={() => {
                  if (dragOverColId === col.id) setDragOverColId(null);
                }}
                onDrop={async (e) => {
                  e.preventDefault();
                  setDragOverColId(null);
                  const tid = e.dataTransfer.getData('text/plain') || draggedTaskId;
                  setDraggedTaskId(null);
                  if (tid) {
                    await handleMoveToColumn(tid, col.id);
                  }
                }}
                className={`w-[304px] shrink-0 rounded-xl bg-[#0D1320] border flex flex-col max-h-full transition-colors ${
                  isOver
                    ? 'border-blue-500/70 bg-blue-500/[0.04]'
                    : 'border-white/[0.08]'
                }`}
              >
                {/* Column Header */}
                <div className="px-3.5 py-3 border-b border-white/[0.07] flex items-center justify-between gap-2 shrink-0">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className={`w-2.5 h-2.5 rounded-full shrink-0 ${colStyle.swatchClass}`}
                    />
                    <h3 className="font-display text-xs font-semibold text-slate-100 truncate">
                      {col.name}
                    </h3>
                    <span className="font-mono-tabular text-[11px] text-slate-500">
                      {colTasks.length}
                    </span>
                  </div>

                  <div className="flex items-center gap-0.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => openColumnEditor(col)}
                      aria-label={`Customize ${col.name}`}
                      className="p-1 rounded text-slate-400 hover:text-white hover:bg-white/[0.07]"
                    >
                      <SlidersHorizontal size={12} />
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenTaskModal(undefined, col.id)}
                      aria-label={`Add task to ${col.name}`}
                      className="p-1 rounded text-slate-400 hover:text-white hover:bg-white/[0.07]"
                    >
                      <Plus size={13} />
                    </button>
                  </div>
                </div>

                {/* Cards List */}
                <div className="flex-1 overflow-y-auto p-2.5 space-y-2.5">
                  {colTasks.length === 0 ? (
                    <div className="py-8 px-3 text-center text-xs text-slate-500">
                      Drop tasks here or add one below.
                    </div>
                  ) : (
                    colTasks.map((task) => {
                      const cat = categoryMap.get(task.categoryId);
                      const catStyle =
                        CATEGORY_COLORS[cat?.colorKey ?? 'cobalt'] ??
                        CATEGORY_COLORS.cobalt;
                      const linked = eventsByTaskId.get(task.id) ?? [];
                      const doneSubs = task.subtasks.filter((s) => s.completed).length;

                      return (
                        <div
                          key={task.id}
                          draggable
                          onDragStart={(e) => {
                            setDraggedTaskId(task.id);
                            e.dataTransfer.setData('text/plain', task.id);
                            e.dataTransfer.effectAllowed = 'move';
                          }}
                          onDragEnd={() => {
                            setDraggedTaskId(null);
                            setDragOverColId(null);
                          }}
                          className={`group rounded-lg bg-[#131B2C] border border-white/[0.08] hover:border-white/[0.18] p-3 cursor-grab active:cursor-grabbing transition-colors ${
                            draggedTaskId === task.id ? 'opacity-45' : ''
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-start gap-2 min-w-0 flex-1">
                              <button
                                type="button"
                                onClick={() =>
                                  updateTask(task.id, {
                                    completed: !task.completed,
                                  })
                                }
                                aria-label="Toggle complete"
                                className={`mt-0.5 w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                                  task.completed
                                    ? 'bg-emerald-500 border-emerald-500 text-slate-950'
                                    : 'border-slate-500 hover:border-blue-400'
                                }`}
                              >
                                {task.completed && (
                                  <Check size={11} strokeWidth={2.8} />
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={() => onOpenTaskModal(task)}
                                className={`text-xs font-medium text-left leading-snug hover:text-blue-300 ${
                                  task.completed
                                    ? 'line-through text-slate-500'
                                    : 'text-slate-100'
                                }`}
                              >
                                {task.title}
                              </button>
                            </div>

                            <button
                              type="button"
                              onClick={() => onOpenTaskModal(task)}
                              aria-label="Edit card"
                              className="opacity-0 group-hover:opacity-100 p-1 rounded text-slate-400 hover:text-white"
                            >
                              <Pencil size={12} />
                            </button>
                          </div>

                          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-slate-400 mt-2">
                            <span
                              className={`w-1.5 h-1.5 rounded-full ${catStyle.swatchClass}`}
                            />
                            <span className="capitalize">{task.priority}</span>
                            {task.dueDate && (
                              <>
                                <span>·</span>
                                <span className="font-mono-tabular">
                                  {task.dueDate}
                                </span>
                              </>
                            )}
                            {task.estimatedMinutes !== undefined && (
                              <>
                                <span>·</span>
                                <span className="font-mono-tabular">
                                  {task.estimatedMinutes}m
                                </span>
                              </>
                            )}
                            {task.storyPoints !== undefined && task.storyPoints > 0 && (
                              <>
                                <span>·</span>
                                <span className="font-mono-tabular">
                                  {task.storyPoints} pts
                                </span>
                              </>
                            )}
                            {task.subtasks.length > 0 && (
                              <>
                                <span>·</span>
                                <span className="font-mono-tabular">
                                  {doneSubs}/{task.subtasks.length}
                                </span>
                              </>
                            )}
                          </div>

                          {linked.length > 0 && (
                            <p className="font-mono-tabular text-[11px] text-blue-300 mt-1.5 truncate">
                              Cal: {linked[0].date}{' '}
                              {linked[0].isAllDay
                                ? 'All day'
                                : formatMinutes(linked[0].startMinutes, use24h)}
                            </p>
                          )}

                          <div className="mt-2.5 pt-2 border-t border-white/[0.06] flex items-center justify-between gap-2">
                            <select
                              aria-label="Move to column"
                              value={task.columnId}
                              onChange={(e) =>
                                handleMoveToColumn(task.id, e.target.value)
                              }
                              className="h-6 px-1.5 rounded bg-[#0B101B] border border-white/[0.08] text-[11px] text-slate-300 max-w-[130px]"
                            >
                              {kanbanColumns.map((target) => (
                                <option key={target.id} value={target.id}>
                                  {target.name}
                                </option>
                              ))}
                            </select>

                            <button
                              type="button"
                              onClick={() => onScheduleTask(task)}
                              className="inline-flex items-center gap-1 text-[11px] text-blue-400 hover:text-blue-300 font-medium whitespace-nowrap"
                            >
                              <CalendarPlus size={12} />
                              <span>Schedule</span>
                            </button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>

                {/* Inline Column Quick Add */}
                <div className="p-2.5 border-t border-white/[0.07] shrink-0">
                  {inlineAddColId === col.id ? (
                    <form
                      onSubmit={(e) => handleInlineAdd(e, col.id)}
                      className="space-y-2"
                    >
                      <input
                        type="text"
                        autoFocus
                        value={inlineCardTitle}
                        onChange={(e) => setInlineCardTitle(e.target.value)}
                        placeholder="Card title..."
                        className="w-full h-8 px-2.5 rounded-md bg-[#090D16] border border-white/[0.1] text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
                      />
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setInlineAddColId(null);
                            setInlineCardTitle('');
                          }}
                          className="px-2.5 py-1 text-xs text-slate-400 hover:text-white"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          className="px-3 py-1 rounded bg-blue-600 hover:bg-blue-500 text-xs font-medium text-white"
                        >
                          Add
                        </button>
                      </div>
                    </form>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setInlineAddColId(col.id);
                        setInlineCardTitle('');
                      }}
                      className="w-full py-1.5 px-2 rounded-md text-xs text-slate-400 hover:text-slate-100 hover:bg-white/[0.05] flex items-center gap-1.5 transition-colors"
                    >
                      <Plus size={13} />
                      <span>Add task</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Column Modal */}
      {colModal.open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setColModal({ open: false });
          }}
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-sm rounded-xl bg-[#111827] border border-white/[0.12] shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-white/[0.08]">
              <h3 className="font-display text-sm font-semibold text-white">
                {colModal.editing ? 'Edit Column' : 'New Kanban Column'}
              </h3>
              <button
                type="button"
                onClick={() => setColModal({ open: false })}
                className="p-1 text-slate-400 hover:text-white"
              >
                <X size={15} />
              </button>
            </div>
            <form onSubmit={handleSaveColumn} className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Column Name
                </label>
                <input
                  type="text"
                  autoFocus
                  maxLength={48}
                  value={colName}
                  onChange={(e) => setColName(e.target.value)}
                  placeholder="Review, Blocked, QA..."
                  className="w-full h-9 px-3 rounded-lg bg-[#0B101B] border border-white/[0.1] text-sm text-white"
                />
              </div>

              <div>
                <span className="block text-xs font-medium text-slate-300 mb-2">
                  Accent Color
                </span>
                <div className="grid grid-cols-3 gap-2">
                  {CATEGORY_COLOR_LIST.map((item) => (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => setColColor(item.key)}
                      className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs border ${
                        colColor === item.key
                          ? `${item.blockClass} ${item.titleClass}`
                          : 'bg-[#0B101B] border-white/[0.08] text-slate-300'
                      }`}
                    >
                      <span
                        className={`w-2 h-2 rounded-full ${item.swatchClass}`}
                      />
                      <span>{item.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={colIsDone}
                  onChange={(e) => setColIsDone(e.target.checked)}
                  className="rounded border-slate-600 bg-slate-900 text-blue-600"
                />
                <span>Tasks moved here count as Completed</span>
              </label>

              <div className="flex items-center justify-between pt-2 border-t border-white/[0.08]">
                {colModal.editing && kanbanColumns.length > 1 ? (
                  <button
                    type="button"
                    onClick={async () => {
                      await deleteColumn(colModal.editing!.id);
                      setColModal({ open: false });
                    }}
                    className="inline-flex items-center gap-1 text-xs text-rose-300 hover:text-rose-200 px-2 py-1"
                  >
                    <Trash2 size={13} />
                    <span>Delete</span>
                  </button>
                ) : (
                  <span />
                )}

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setColModal({ open: false })}
                    className="px-3 py-1.5 text-xs text-slate-300 hover:text-white"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white"
                  >
                    Save
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
