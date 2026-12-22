import crypto from 'node:crypto';
import type {
  AppMode,
  CalendarCategory,
  KanbanColumn,
  Sprint,
  SprintStatus,
  SubtaskItem,
  TaskItem,
  TaskModeTag,
  TaskPriority,
} from '../../../src/shared/types/index.ts';
import {
  getServerTodayKey,
  isValidDateString,
  sanitizeText,
} from '../../shared/storage/pathSecurity.ts';

export const VALID_PRIORITIES: ReadonlySet<TaskPriority> = new Set([
  'low',
  'medium',
  'high',
  'urgent',
]);

export const VALID_SPRINT_STATUSES: ReadonlySet<SprintStatus> = new Set([
  'planned',
  'active',
  'completed',
]);

const VALID_APP_MODES: ReadonlySet<AppMode> = new Set(['work', 'hobby']);

export function findInProgressColumn(columns: KanbanColumn[]): KanbanColumn | undefined {
  return (
    columns.find((c) => c.id === 'col-progress' && !c.isDoneColumn) ??
    columns.find(
      (c) => !c.isDoneColumn && c.name.trim().toLowerCase() === 'in progress'
    ) ??
    columns.find(
      (c) => !c.isDoneColumn && c.name.trim().toLowerCase().includes('progress')
    )
  );
}

export function sanitizeSubtasks(raw: unknown): SubtaskItem[] {
  if (!Array.isArray(raw)) return [];
  const items: SubtaskItem[] = [];
  for (const entry of raw.slice(0, 50)) {
    if (!entry || typeof entry !== 'object') continue;
    const obj = entry as Record<string, unknown>;
    const title = sanitizeText(obj.title, 160);
    if (!title) continue;
    const id = sanitizeText(obj.id, 80) || `sub-${crypto.randomUUID()}`;
    items.push({
      id,
      title,
      completed: Boolean(obj.completed),
    });
  }
  return items;
}

export function sanitizeLabels(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const out: string[] = [];
  const seen = new Set<string>();
  for (const item of raw.slice(0, 12)) {
    const clean = sanitizeText(item, 32);
    if (clean && !seen.has(clean.toLowerCase())) {
      seen.add(clean.toLowerCase());
      out.push(clean);
    }
  }
  return out;
}

export function validateTaskPayload(
  raw: unknown,
  categories: CalendarCategory[],
  columns: KanbanColumn[],
  sprints: Sprint[],
  existing?: TaskItem,
  options?: { todayKey?: string; skipAutoPromote?: boolean }
): TaskItem | { error: string } {
  if (!raw || typeof raw !== 'object') {
    return { error: 'Invalid task payload' };
  }
  const body = raw as Record<string, unknown>;
  const title = sanitizeText(
    body.title !== undefined ? body.title : existing?.title,
    180
  );
  if (!title) {
    return { error: 'Task title is required' };
  }

  const description = sanitizeText(
    body.description !== undefined ? body.description : existing?.description,
    3000
  );

  const sortedCols = [...columns].sort((a, b) => a.order - b.order);
  const doneCol = sortedCols.find((c) => c.isDoneColumn) ?? sortedCols[sortedCols.length - 1];
  const openCol =
    sortedCols.find((c) => !c.isDoneColumn && c.id === 'col-todo') ??
    sortedCols.find((c) => !c.isDoneColumn) ??
    sortedCols[0];

  let columnId =
    typeof body.columnId === 'string' && columns.some((c) => c.id === body.columnId)
      ? body.columnId
      : existing?.columnId ?? (openCol?.id ?? 'col-todo');

  let completed =
    typeof body.completed === 'boolean' ? body.completed : existing?.completed ?? false;

  if (body.completed !== undefined && body.columnId === undefined) {
    if (completed && doneCol) {
      columnId = doneCol.id;
    } else if (!completed) {
      const currCol = columns.find((c) => c.id === columnId);
      if (currCol?.isDoneColumn && openCol) {
        columnId = openCol.id;
      }
    }
  } else if (body.columnId !== undefined && body.completed === undefined) {
    const targetCol = columns.find((c) => c.id === columnId);
    if (targetCol) {
      completed = targetCol.isDoneColumn;
    }
  }

  const priority =
    typeof body.priority === 'string' && VALID_PRIORITIES.has(body.priority as TaskPriority)
      ? (body.priority as TaskPriority)
      : existing?.priority ?? 'medium';

  const mode: TaskModeTag =
    typeof body.mode === 'string' && VALID_APP_MODES.has(body.mode as AppMode)
      ? (body.mode as TaskModeTag)
      : existing?.mode === 'hobby'
        ? 'hobby'
        : 'work';

  let dueDate = existing?.dueDate;
  if (body.dueDate !== undefined) {
    if (body.dueDate === null || body.dueDate === '') {
      dueDate = undefined;
    } else if (isValidDateString(body.dueDate)) {
      dueDate = body.dueDate;
    } else {
      return { error: 'Invalid due date (YYYY-MM-DD)' };
    }
  }

  let estimatedMinutes = existing?.estimatedMinutes;
  if (body.estimatedMinutes !== undefined) {
    if (body.estimatedMinutes === null || body.estimatedMinutes === '') {
      estimatedMinutes = undefined;
    } else {
      const est = Number(body.estimatedMinutes);
      if (!Number.isInteger(est) || est < 5 || est > 1440) {
        return { error: 'Estimate must be between 5 and 1440 minutes' };
      }
      estimatedMinutes = est;
    }
  }

  let storyPoints = existing?.storyPoints;
  if (body.storyPoints !== undefined) {
    if (body.storyPoints === null || body.storyPoints === '') {
      storyPoints = undefined;
    } else {
      const pts = Number(body.storyPoints);
      if (!Number.isInteger(pts) || pts < 0 || pts > 100) {
        return { error: 'Story points must be an integer between 0 and 100' };
      }
      storyPoints = pts;
    }
  }

  const fallbackCatId = categories[0]?.id ?? 'cat-focus';
  const reqCatId =
    typeof body.categoryId === 'string'
      ? body.categoryId
      : existing?.categoryId ?? fallbackCatId;
  const categoryId = categories.some((c) => c.id === reqCatId)
    ? reqCatId
    : fallbackCatId;

  const labels =
    body.labels !== undefined ? sanitizeLabels(body.labels) : existing?.labels ?? [];

  let sprintId = existing?.sprintId;
  if (body.sprintId !== undefined) {
    if (body.sprintId === null || body.sprintId === '') {
      sprintId = undefined;
    } else if (typeof body.sprintId === 'string') {
      sprintId = sprints.some((s) => s.id === body.sprintId) ? body.sprintId : undefined;
    }
  }

  let linkedPactId = existing?.linkedPactId;
  if (body.linkedPactId !== undefined) {
    if (body.linkedPactId === null || body.linkedPactId === '') {
      linkedPactId = undefined;
    } else if (typeof body.linkedPactId === 'string') {
      linkedPactId = sanitizeText(body.linkedPactId, 80) || undefined;
    }
  }

  const subtasks =
    body.subtasks !== undefined
      ? sanitizeSubtasks(body.subtasks)
      : existing?.subtasks ?? [];

  const order =
    typeof body.order === 'number' && Number.isFinite(body.order)
      ? Math.max(0, Math.round(body.order))
      : existing?.order ?? 0;

  let autoInProgressForDate =
    typeof body.autoInProgressForDate === 'string' &&
    isValidDateString(body.autoInProgressForDate)
      ? body.autoInProgressForDate
      : existing?.autoInProgressForDate;

  const today = options?.todayKey ?? getServerTodayKey();
  const inProgressCol = findInProgressColumn(columns);
  const resolvedTargetCol = columns.find((c) => c.id === columnId);

  if (
    !options?.skipAutoPromote &&
    inProgressCol &&
    !completed &&
    dueDate === today &&
    !resolvedTargetCol?.isDoneColumn
  ) {
    const dueChangedToToday =
      body.dueDate !== undefined && existing?.dueDate !== today;
    const isCreate = !existing;
    const columnNotOverridden =
      body.columnId === undefined || body.columnId === existing?.columnId;
    if (isCreate || (dueChangedToToday && columnNotOverridden)) {
      columnId = inProgressCol.id;
      autoInProgressForDate = today;
    }
  } else if (dueDate !== today && autoInProgressForDate === today) {
    autoInProgressForDate = undefined;
  }

  const now = new Date().toISOString();
  return {
    id: existing?.id ?? `tsk-${crypto.randomUUID()}`,
    title,
    description,
    completed,
    mode,
    columnId,
    order,
    priority,
    ...(dueDate ? { dueDate } : {}),
    ...(estimatedMinutes !== undefined ? { estimatedMinutes } : {}),
    ...(storyPoints !== undefined ? { storyPoints } : {}),
    categoryId,
    labels,
    ...(sprintId ? { sprintId } : {}),
    ...(linkedPactId ? { linkedPactId } : {}),
    ...(autoInProgressForDate ? { autoInProgressForDate } : {}),
    subtasks,
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  };
}
