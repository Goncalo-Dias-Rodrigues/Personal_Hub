import crypto from 'node:crypto';
import type {
  CalendarCategory,
  CalendarEvent,
  CalendarStore,
  RecurrenceFrequency,
  RecurrenceRule,
  TaskItem,
} from '../../../src/shared/types/index.ts';
import { addDays, addMonths } from '../../../src/shared/utils/dateUtils.ts';
import { getEventOccurrenceDatesInRange } from '../../../src/shared/utils/recurrence.ts';
import { isValidDateString, sanitizeText } from '../../shared/storage/pathSecurity.ts';
import { findInProgressColumn } from '../tasks/index.ts';

export const VALID_FREQUENCIES: ReadonlySet<RecurrenceFrequency> = new Set([
  'none',
  'daily',
  'weekdays',
  'weekly',
  'biweekly',
  'monthly',
  'quarterly',
  'yearly',
]);

export function sanitizeRecurrence(raw: unknown): RecurrenceRule {
  if (!raw || typeof raw !== 'object') {
    return { frequency: 'none', interval: 1, excludedDates: [] };
  }
  const r = raw as Record<string, unknown>;
  const freq =
    typeof r.frequency === 'string' &&
    VALID_FREQUENCIES.has(r.frequency as RecurrenceFrequency)
      ? (r.frequency as RecurrenceFrequency)
      : 'none';

  const rawInterval = Number(r.interval);
  const interval =
    Number.isInteger(rawInterval) && rawInterval >= 1 && rawInterval <= 365
      ? rawInterval
      : 1;

  const endDate = isValidDateString(r.endDate) ? r.endDate : undefined;

  const rawCount = Number(r.count);
  const count =
    Number.isInteger(rawCount) && rawCount >= 1 && rawCount <= 365
      ? rawCount
      : undefined;

  const excludedDates = Array.isArray(r.excludedDates)
    ? Array.from(
        new Set(r.excludedDates.filter((d): d is string => isValidDateString(d)))
      ).slice(0, 500)
    : [];

  return {
    frequency: freq,
    interval,
    ...(endDate ? { endDate } : {}),
    ...(count ? { count } : {}),
    excludedDates,
  };
}

export function validateEventPayload(
  raw: unknown,
  categories: CalendarCategory[],
  tasks: TaskItem[],
  existing?: CalendarEvent
): CalendarEvent | { error: string } {
  if (!raw || typeof raw !== 'object') {
    return { error: 'Invalid event payload' };
  }
  const body = raw as Record<string, unknown>;
  const title = sanitizeText(
    body.title !== undefined ? body.title : existing?.title,
    160
  );
  if (!title) {
    return { error: 'Event title is required' };
  }

  const description = sanitizeText(
    body.description !== undefined ? body.description : existing?.description,
    2000
  );
  const location = sanitizeText(
    body.location !== undefined ? body.location : existing?.location,
    200
  );

  const dateVal = body.date !== undefined ? body.date : existing?.date;
  if (!isValidDateString(dateVal)) {
    return { error: 'Valid event date (YYYY-MM-DD) is required' };
  }

  const isAllDay =
    typeof body.isAllDay === 'boolean'
      ? body.isAllDay
      : existing?.isAllDay ?? false;

  let startMinutes =
    body.startMinutes !== undefined
      ? Number(body.startMinutes)
      : existing?.startMinutes ?? 540;
  let endMinutes =
    body.endMinutes !== undefined
      ? Number(body.endMinutes)
      : existing?.endMinutes ?? 600;

  if (isAllDay) {
    startMinutes = 0;
    endMinutes = 1440;
  } else {
    if (
      !Number.isInteger(startMinutes) ||
      !Number.isInteger(endMinutes) ||
      startMinutes < 0 ||
      startMinutes > 1425 ||
      endMinutes < 15 ||
      endMinutes > 1440 ||
      endMinutes <= startMinutes
    ) {
      return { error: 'Invalid start or end time range' };
    }
  }

  const fallbackCategoryId = categories[0]?.id ?? 'cat-focus';
  const requestedCategoryId =
    typeof body.categoryId === 'string'
      ? body.categoryId
      : existing?.categoryId ?? fallbackCategoryId;
  const categoryExists = categories.some((c) => c.id === requestedCategoryId);
  const categoryId = categoryExists ? requestedCategoryId : fallbackCategoryId;

  const recurrence =
    body.recurrence !== undefined
      ? sanitizeRecurrence(body.recurrence)
      : existing?.recurrence ?? { frequency: 'none', interval: 1, excludedDates: [] };

  let linkedTaskId = existing?.linkedTaskId;
  if (body.linkedTaskId !== undefined) {
    if (body.linkedTaskId === null || body.linkedTaskId === '') {
      linkedTaskId = undefined;
    } else if (typeof body.linkedTaskId === 'string') {
      const candidate = sanitizeText(body.linkedTaskId, 80);
      linkedTaskId = tasks.some((t) => t.id === candidate) ? candidate : undefined;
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

  let occurrenceTaskIds = existing?.occurrenceTaskIds
    ? { ...existing.occurrenceTaskIds }
    : undefined;
  if (body.occurrenceTaskIds !== undefined) {
    if (body.occurrenceTaskIds === null) {
      occurrenceTaskIds = undefined;
    } else if (
      typeof body.occurrenceTaskIds === 'object' &&
      !Array.isArray(body.occurrenceTaskIds)
    ) {
      const cleaned: Record<string, string> = {};
      for (const [k, v] of Object.entries(
        body.occurrenceTaskIds as Record<string, unknown>
      )) {
        if (isValidDateString(k) && typeof v === 'string' && v.trim()) {
          const cand = sanitizeText(v, 80);
          if (tasks.some((t) => t.id === cand)) {
            cleaned[k] = cand;
          }
        }
      }
      occurrenceTaskIds = Object.keys(cleaned).length > 0 ? cleaned : undefined;
    }
  }

  let skippedTaskDates = existing?.skippedTaskDates
    ? [...existing.skippedTaskDates]
    : undefined;
  if (body.skippedTaskDates !== undefined) {
    if (body.skippedTaskDates === null) {
      skippedTaskDates = undefined;
    } else if (Array.isArray(body.skippedTaskDates)) {
      const cleanedDates = Array.from(
        new Set(body.skippedTaskDates.filter((d): d is string => isValidDateString(d)))
      ).slice(0, 500);
      skippedTaskDates = cleanedDates.length > 0 ? cleanedDates : undefined;
    }
  }

  let autoCreateOccurrenceTasks = existing?.autoCreateOccurrenceTasks;
  if (typeof body.autoCreateOccurrenceTasks === 'boolean') {
    autoCreateOccurrenceTasks = body.autoCreateOccurrenceTasks;
  } else if (
    recurrence.frequency !== 'none' &&
    (linkedTaskId || (occurrenceTaskIds && Object.keys(occurrenceTaskIds).length > 0))
  ) {
    autoCreateOccurrenceTasks = true;
  }
  if (recurrence.frequency === 'none') {
    autoCreateOccurrenceTasks = false;
    occurrenceTaskIds = undefined;
    skippedTaskDates = undefined;
  }

  const now = new Date().toISOString();
  return {
    id: existing?.id ?? `evt-${crypto.randomUUID()}`,
    title,
    description,
    location,
    date: dateVal,
    startMinutes,
    endMinutes,
    isAllDay,
    categoryId,
    recurrence,
    ...(linkedTaskId ? { linkedTaskId } : {}),
    ...(occurrenceTaskIds && Object.keys(occurrenceTaskIds).length > 0
      ? { occurrenceTaskIds }
      : {}),
    ...(skippedTaskDates && skippedTaskDates.length > 0
      ? { skippedTaskDates }
      : {}),
    ...(typeof autoCreateOccurrenceTasks === 'boolean' && recurrence.frequency !== 'none'
      ? { autoCreateOccurrenceTasks }
      : {}),
    ...(linkedPactId ? { linkedPactId } : {}),
    ...(existing?.seriesMasterId ? { seriesMasterId: existing.seriesMasterId } : {}),
    ...(existing?.originalDate ? { originalDate: existing.originalDate } : {}),
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  };
}

export function syncDueTodayTasksToInProgress(
  store: CalendarStore,
  todayKey: string
): { store: CalendarStore; changed: boolean } {
  const inProgressCol = findInProgressColumn(store.kanbanColumns);
  if (!inProgressCol) {
    return { store, changed: false };
  }
  const colMap = new Map(store.kanbanColumns.map((c) => [c.id, c]));
  const now = new Date().toISOString();
  let changed = false;

  const nextTasks = store.tasks.map((task) => {
    if (
      !task.completed &&
      task.dueDate === todayKey &&
      task.columnId !== inProgressCol.id &&
      task.autoInProgressForDate !== todayKey
    ) {
      const currCol = colMap.get(task.columnId);
      if (!currCol?.isDoneColumn) {
        changed = true;
        return {
          ...task,
          columnId: inProgressCol.id,
          autoInProgressForDate: todayKey,
          updatedAt: now,
        };
      }
    }
    return task;
  });

  return {
    store: changed ? { ...store, tasks: nextTasks } : store,
    changed,
  };
}

function getDefaultMaterializeHorizon(
  event: CalendarEvent,
  todayKey: string
): string {
  const baseAnchor = event.date > todayKey ? event.date : todayKey;
  const { frequency, interval, endDate, count } = event.recurrence;
  const safeInterval = Math.max(1, interval || 1);

  if (count && count > 0) {
    const capped = Math.min(60, count);
    if (frequency === 'daily') return addDays(event.date, capped * safeInterval + 7);
    if (frequency === 'weekdays') return addDays(event.date, Math.ceil((capped * safeInterval * 7) / 5) + 14);
    if (frequency === 'weekly') return addDays(event.date, capped * safeInterval * 7 + 7);
    if (frequency === 'biweekly') return addDays(event.date, capped * safeInterval * 14 + 7);
    if (frequency === 'monthly') return addMonths(event.date, capped * safeInterval + 1);
    if (frequency === 'quarterly') return addMonths(event.date, capped * safeInterval * 3 + 1);
    if (frequency === 'yearly') return addMonths(event.date, capped * safeInterval * 12 + 1);
  }

  let horizon = addDays(baseAnchor, 30);
  if (frequency === 'daily' || frequency === 'weekdays') {
    horizon = addDays(baseAnchor, 14);
  } else if (frequency === 'weekly' || frequency === 'biweekly') {
    horizon = addDays(baseAnchor, 45);
  } else if (frequency === 'monthly') {
    horizon = addMonths(baseAnchor, 6);
  } else if (frequency === 'quarterly') {
    horizon = addMonths(baseAnchor, 12);
  } else if (frequency === 'yearly') {
    horizon = addMonths(baseAnchor, 24);
  }

  if (endDate && endDate < horizon) {
    return endDate;
  }
  return horizon;
}

export function materializeRecurringEventTasks(
  store: CalendarStore,
  todayKey: string,
  options?: { rangeEnd?: string; eventIds?: string[] }
): { store: CalendarStore; changed: boolean } {
  const filterSet = options?.eventIds ? new Set(options.eventIds) : null;
  const inProgressCol = findInProgressColumn(store.kanbanColumns);
  const sortedCols = [...store.kanbanColumns].sort((a, b) => a.order - b.order);
  const todoCol =
    sortedCols.find((c) => !c.isDoneColumn && c.id === 'col-todo') ??
    sortedCols.find((c) => !c.isDoneColumn) ??
    sortedCols[0];

  const nextTasks = [...store.tasks];
  const taskById = new Map(nextTasks.map((t) => [t.id, t]));
  const maxOrderByCol = new Map<string, number>();
  for (const t of nextTasks) {
    maxOrderByCol.set(
      t.columnId,
      Math.max(maxOrderByCol.get(t.columnId) ?? -1, t.order)
    );
  }

  let changed = false;
  const now = new Date().toISOString();

  const nextEvents = store.events.map((ev) => {
    if (ev.recurrence.frequency === 'none') return ev;
    if (filterSet && !filterSet.has(ev.id)) return ev;
    const wantsPerOccurrenceTasks =
      ev.autoCreateOccurrenceTasks === false
        ? false
        : Boolean(
            ev.autoCreateOccurrenceTasks ||
              ev.linkedTaskId ||
              (ev.occurrenceTaskIds && Object.keys(ev.occurrenceTaskIds).length > 0)
          );
    if (!wantsPerOccurrenceTasks) return ev;

    let evChanged = false;
    const occMap: Record<string, string> = {};
    if (ev.occurrenceTaskIds) {
      for (const [d, tid] of Object.entries(ev.occurrenceTaskIds)) {
        if (taskById.has(tid)) {
          occMap[d] = tid;
        } else {
          evChanged = true;
        }
      }
    }

    if (ev.linkedTaskId && taskById.has(ev.linkedTaskId)) {
      const alreadyMapped = Object.values(occMap).includes(ev.linkedTaskId);
      if (!alreadyMapped) {
        const linked = taskById.get(ev.linkedTaskId)!;
        const targetDate =
          linked.dueDate && !occMap[linked.dueDate] ? linked.dueDate : ev.date;
        occMap[targetDate] = ev.linkedTaskId;
        evChanged = true;
        if (!linked.dueDate) {
          const updatedLinked: TaskItem = {
            ...linked,
            dueDate: targetDate,
            ...(targetDate === todayKey && inProgressCol && !linked.completed
              ? { columnId: inProgressCol.id, autoInProgressForDate: todayKey }
              : {}),
            updatedAt: now,
          };
          const idx = nextTasks.findIndex((t) => t.id === linked.id);
          if (idx !== -1) nextTasks[idx] = updatedLinked;
          taskById.set(linked.id, updatedLinked);
          changed = true;
        }
      }
    }

    const templateTask =
      (occMap[ev.date] ? taskById.get(occMap[ev.date]) : undefined) ??
      (ev.linkedTaskId ? taskById.get(ev.linkedTaskId) : undefined) ??
      Object.values(occMap)
        .map((id) => taskById.get(id))
        .find((t): t is TaskItem => Boolean(t));

    const defaultHorizon = getDefaultMaterializeHorizon(ev, todayKey);
    const requestedEnd =
      options?.rangeEnd && isValidDateString(options.rangeEnd)
        ? options.rangeEnd
        : defaultHorizon;
    const effectiveEnd =
      requestedEnd > defaultHorizon && !ev.recurrence.endDate
        ? requestedEnd
        : ev.recurrence.endDate && requestedEnd > defaultHorizon
          ? requestedEnd < ev.recurrence.endDate
            ? requestedEnd
            : ev.recurrence.endDate
          : defaultHorizon;

    const occDates = getEventOccurrenceDatesInRange(ev, ev.date, effectiveEnd);
    const skippedSet = new Set(ev.skippedTaskDates ?? []);
    let createdForEvent = 0;

    for (const occDate of occDates) {
      if (createdForEvent >= 60) break;
      if (skippedSet.has(occDate)) continue;
      if (occMap[occDate] && taskById.has(occMap[occDate])) continue;

      const isToday = occDate === todayKey;
      const targetColId =
        isToday && inProgressCol
          ? inProgressCol.id
          : todoCol?.id ?? 'col-todo';
      const nextOrder = (maxOrderByCol.get(targetColId) ?? -1) + 1;
      maxOrderByCol.set(targetColId, nextOrder);

      const estMins =
        templateTask?.estimatedMinutes ??
        (!ev.isAllDay
          ? Math.max(15, Math.min(480, ev.endMinutes - ev.startMinutes))
          : 30);

      const newTask: TaskItem = {
        id: `tsk-${crypto.randomUUID()}`,
        title: ev.title,
        description: templateTask?.description ?? ev.description ?? '',
        completed: false,
        mode: templateTask?.mode ?? 'work',
        columnId: targetColId,
        order: nextOrder,
        priority: templateTask?.priority ?? 'medium',
        dueDate: occDate,
        ...(estMins !== undefined ? { estimatedMinutes: estMins } : {}),
        ...(templateTask?.storyPoints !== undefined
          ? { storyPoints: templateTask.storyPoints }
          : {}),
        categoryId: ev.categoryId,
        labels: templateTask?.labels ? [...templateTask.labels] : [],
        ...(templateTask?.sprintId ? { sprintId: templateTask.sprintId } : {}),
        ...(ev.linkedPactId || templateTask?.linkedPactId
          ? { linkedPactId: ev.linkedPactId || templateTask?.linkedPactId }
          : {}),
        ...(isToday && inProgressCol ? { autoInProgressForDate: todayKey } : {}),
        subtasks: templateTask?.subtasks
          ? templateTask.subtasks.map((s) => ({
              id: `sub-${crypto.randomUUID()}`,
              title: s.title,
              completed: false,
            }))
          : [],
        createdAt: now,
        updatedAt: now,
      };

      nextTasks.push(newTask);
      taskById.set(newTask.id, newTask);
      occMap[occDate] = newTask.id;
      createdForEvent += 1;
      evChanged = true;
      changed = true;
    }

    const nextFirstTaskId = skippedSet.has(ev.date)
      ? undefined
      : occMap[ev.date] ??
        (ev.linkedTaskId && taskById.has(ev.linkedTaskId)
          ? ev.linkedTaskId
          : undefined);
    if (
      evChanged ||
      !ev.autoCreateOccurrenceTasks ||
      ev.linkedTaskId !== nextFirstTaskId
    ) {
      changed = true;
      const outEv: CalendarEvent = {
        ...ev,
        autoCreateOccurrenceTasks: true,
        ...(nextFirstTaskId ? { linkedTaskId: nextFirstTaskId } : {}),
        ...(Object.keys(occMap).length > 0 ? { occurrenceTaskIds: occMap } : {}),
        updatedAt: now,
      };
      if (!nextFirstTaskId) delete outEv.linkedTaskId;
      if (Object.keys(occMap).length === 0) delete outEv.occurrenceTaskIds;
      return outEv;
    }

    return ev;
  });

  return {
    store: changed ? { ...store, events: nextEvents, tasks: nextTasks } : store,
    changed,
  };
}
