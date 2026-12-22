import crypto from 'node:crypto';
import { Router } from 'express';
import type { Request, Response } from 'express';
import type {
  CalendarEvent,
  CalendarStore,
  CategoryColorKey,
  KanbanColumn,
  Sprint,
  SprintStatus,
  TaskItem,
} from '../../../src/shared/types/index.ts';
import {
  getServerTodayKey,
  isValidDateString,
  sanitizeText,
} from '../../shared/storage/pathSecurity.ts';
import {
  VALID_COLOR_KEYS,
  materializeRecurringEventTasks,
  validateEventPayload,
  type LocalCalendarStore,
} from '../calendar/index.ts';
import { VALID_SPRINT_STATUSES, validateTaskPayload } from './tasksService.ts';

export function createTasksRouter(store: LocalCalendarStore): Router {
  const router = Router();

  // --- TASKS API ---

  router.post('/tasks', async (req: Request, res: Response) => {
    try {
      const todayKey = getServerTodayKey(req.body?.today);
      const created = await store.mutate((current) => {
        const validated = validateTaskPayload(
          req.body,
          current.categories,
          current.kanbanColumns,
          current.sprints,
          undefined,
          { todayKey }
        );
        if ('error' in validated) {
          throw new Error(validated.error);
        }
        const maxOrder = current.tasks
          .filter((t) => t.columnId === validated.columnId)
          .reduce((max, t) => Math.max(max, t.order), -1);
        const taskWithOrder: TaskItem = {
          ...validated,
          order:
            typeof req.body?.order === 'number' ? validated.order : maxOrder + 1,
        };
        return {
          store: {
            ...current,
            tasks: [...current.tasks, taskWithOrder],
          },
          result: taskWithOrder,
        };
      });
      res.status(201).json({ task: created });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to create task' });
    }
  });

  router.put('/tasks/:id', async (req: Request, res: Response) => {
    const taskId = req.params.id;
    try {
      const todayKey = getServerTodayKey(req.body?.today);
      const result = await store.mutate((current) => {
        const idx = current.tasks.findIndex((t) => t.id === taskId);
        if (idx === -1) {
          throw new Error('Task not found');
        }
        const existing = current.tasks[idx];
        const validated = validateTaskPayload(
          req.body,
          current.categories,
          current.kanbanColumns,
          current.sprints,
          existing,
          { todayKey }
        );
        if ('error' in validated) {
          throw new Error(validated.error);
        }

        const nextTasks = [...current.tasks];
        nextTasks[idx] = validated;

        const nextEvents = current.events.map((ev) =>
          ev.recurrence.frequency === 'none' && ev.linkedTaskId === taskId
            ? {
                ...ev,
                title: validated.title,
                categoryId: validated.categoryId,
                updatedAt: new Date().toISOString(),
              }
            : ev
        );

        return {
          store: {
            ...current,
            tasks: nextTasks,
            events: nextEvents,
          },
          result: {
            task: validated,
            tasks: nextTasks,
            events: nextEvents,
          },
        };
      });
      res.json(result);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to update task';
      res.status(msg === 'Task not found' ? 404 : 400).json({ error: msg });
    }
  });

  router.delete('/tasks/:id', async (req: Request, res: Response) => {
    const taskId = req.params.id;
    const removeLinkedEvents = req.query.removeLinkedEvents === 'true';

    try {
      const result = await store.mutate((current) => {
        const exists = current.tasks.some((t) => t.id === taskId);
        if (!exists) {
          throw new Error('Task not found');
        }
        const nextTasks = current.tasks.filter((t) => t.id !== taskId);
        const now = new Date().toISOString();
        const nextEvents: CalendarEvent[] = [];

        for (const ev of current.events) {
          if (ev.recurrence.frequency === 'none') {
            if (ev.linkedTaskId === taskId) {
              if (removeLinkedEvents) continue;
              const copy: CalendarEvent = { ...ev, updatedAt: now };
              delete copy.linkedTaskId;
              nextEvents.push(copy);
            } else {
              nextEvents.push(ev);
            }
            continue;
          }

          const removedDates: string[] = [];
          const nextOccMap: Record<string, string> = {};
          if (ev.occurrenceTaskIds) {
            for (const [d, tid] of Object.entries(ev.occurrenceTaskIds)) {
              if (tid === taskId) {
                removedDates.push(d);
              } else {
                nextOccMap[d] = tid;
              }
            }
          }
          if (ev.linkedTaskId === taskId && !removedDates.includes(ev.date)) {
            removedDates.push(ev.date);
          }

          if (removedDates.length === 0 && ev.linkedTaskId !== taskId) {
            nextEvents.push(ev);
            continue;
          }

          const nextSkipped = Array.from(
            new Set([...(ev.skippedTaskDates ?? []), ...removedDates])
          );
          const nextExcluded = removeLinkedEvents
            ? Array.from(new Set([...(ev.recurrence.excludedDates ?? []), ...removedDates]))
            : ev.recurrence.excludedDates ?? [];

          const updatedEv: CalendarEvent = {
            ...ev,
            recurrence: {
              ...ev.recurrence,
              excludedDates: nextExcluded,
            },
            ...(ev.linkedTaskId === taskId ? { linkedTaskId: nextOccMap[ev.date] } : {}),
            ...(Object.keys(nextOccMap).length > 0 ? { occurrenceTaskIds: nextOccMap } : {}),
            ...(nextSkipped.length > 0 ? { skippedTaskDates: nextSkipped } : {}),
            updatedAt: now,
          };
          if (Object.keys(nextOccMap).length === 0) {
            delete updatedEv.occurrenceTaskIds;
          }
          if (ev.linkedTaskId === taskId && !nextOccMap[ev.date]) {
            delete updatedEv.linkedTaskId;
          }
          nextEvents.push(updatedEv);
        }

        return {
          store: {
            ...current,
            tasks: nextTasks,
            events: nextEvents,
          },
          result: {
            tasks: nextTasks,
            events: nextEvents,
          },
        };
      });
      res.json(result);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to delete task';
      res.status(msg === 'Task not found' ? 404 : 400).json({ error: msg });
    }
  });

  router.post('/tasks/:id/schedule', async (req: Request, res: Response) => {
    const taskId = req.params.id;
    try {
      const todayKey = getServerTodayKey(req.body?.today);
      const outcome = await store.mutate((current) => {
        const task = current.tasks.find((t) => t.id === taskId);
        if (!task) {
          throw new Error('Task not found');
        }
        const defaultEnd = Math.min(
          1440,
          (Number(req.body?.startMinutes) || 540) + (task.estimatedMinutes ?? 60)
        );
        const rec = req.body?.recurrence ?? { frequency: 'none', interval: 1 };
        const isRecurring =
          rec && typeof rec === 'object' && rec.frequency && rec.frequency !== 'none';
        const eventPayload = {
          title: task.title,
          description: task.description,
          location: typeof req.body?.location === 'string' ? req.body.location : '',
          date: req.body?.date,
          startMinutes: req.body?.startMinutes ?? 540,
          endMinutes: req.body?.endMinutes ?? defaultEnd,
          isAllDay: Boolean(req.body?.isAllDay),
          categoryId: task.categoryId,
          recurrence: rec,
          linkedTaskId: task.id,
          ...(isRecurring ? { autoCreateOccurrenceTasks: true } : {}),
        };
        const validated = validateEventPayload(
          eventPayload,
          current.categories,
          current.tasks
        );
        if ('error' in validated) {
          throw new Error(validated.error);
        }
        const intermediate: CalendarStore = {
          ...current,
          events: [...current.events, validated],
        };
        const mat = materializeRecurringEventTasks(intermediate, todayKey, {
          eventIds: [validated.id],
        });
        const finalEvent =
          mat.store.events.find((e) => e.id === validated.id) ?? validated;
        return {
          store: mat.store,
          result: {
            event: finalEvent,
            events: mat.store.events,
            tasks: mat.store.tasks,
          },
        };
      });
      res.status(201).json(outcome);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to schedule task';
      res.status(msg === 'Task not found' ? 404 : 400).json({ error: msg });
    }
  });

  // --- KANBAN COLUMNS API ---

  router.post('/columns', async (req: Request, res: Response) => {
    try {
      const name = sanitizeText(req.body?.name, 48);
      if (!name) {
        res.status(400).json({ error: 'Column name is required' });
        return;
      }
      const colorKey = VALID_COLOR_KEYS.has(req.body?.colorKey)
        ? (req.body.colorKey as CategoryColorKey)
        : 'cobalt';
      const isDoneColumn = Boolean(req.body?.isDoneColumn);

      const created = await store.mutate((current) => {
        const maxOrder = current.kanbanColumns.reduce(
          (m, c) => Math.max(m, c.order),
          -1
        );
        const col: KanbanColumn = {
          id: `col-${crypto.randomUUID()}`,
          name,
          colorKey,
          order: maxOrder + 1,
          isDoneColumn,
        };
        const nextCols = [...current.kanbanColumns, col];
        return {
          store: { ...current, kanbanColumns: nextCols },
          result: { column: col, kanbanColumns: nextCols },
        };
      });
      res.status(201).json(created);
    } catch {
      res.status(500).json({ error: 'Failed to create column' });
    }
  });

  router.put('/columns/:id', async (req: Request, res: Response) => {
    const columnId = req.params.id;
    try {
      const result = await store.mutate((current) => {
        const idx = current.kanbanColumns.findIndex((c) => c.id === columnId);
        if (idx === -1) {
          throw new Error('Column not found');
        }
        const existing = current.kanbanColumns[idx];
        const nextName =
          req.body?.name !== undefined
            ? sanitizeText(req.body.name, 48)
            : existing.name;
        if (!nextName) {
          throw new Error('Column name cannot be empty');
        }
        const nextColor =
          req.body?.colorKey !== undefined && VALID_COLOR_KEYS.has(req.body.colorKey)
            ? (req.body.colorKey as CategoryColorKey)
            : existing.colorKey;
        const nextDone =
          typeof req.body?.isDoneColumn === 'boolean'
            ? req.body.isDoneColumn
            : existing.isDoneColumn;
        const nextOrder =
          typeof req.body?.order === 'number' && Number.isFinite(req.body.order)
            ? Math.max(0, Math.round(req.body.order))
            : existing.order;

        const nextCols = [...current.kanbanColumns];
        nextCols[idx] = {
          ...existing,
          name: nextName,
          colorKey: nextColor,
          isDoneColumn: nextDone,
          order: nextOrder,
        };
        nextCols.sort((a, b) => a.order - b.order);

        return {
          store: { ...current, kanbanColumns: nextCols },
          result: { column: nextCols.find((c) => c.id === columnId), kanbanColumns: nextCols },
        };
      });
      res.json(result);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to update column';
      res.status(msg === 'Column not found' ? 404 : 400).json({ error: msg });
    }
  });

  router.delete('/columns/:id', async (req: Request, res: Response) => {
    const columnId = req.params.id;
    try {
      const result = await store.mutate((current) => {
        if (current.kanbanColumns.length <= 1) {
          throw new Error('At least one column must remain');
        }
        const remaining = current.kanbanColumns
          .filter((c) => c.id !== columnId)
          .sort((a, b) => a.order - b.order)
          .map((c, idx) => ({ ...c, order: idx }));

        if (remaining.length === current.kanbanColumns.length) {
          throw new Error('Column not found');
        }
        const fallback = remaining[0];
        const nextTasks = current.tasks.map((t) =>
          t.columnId === columnId
            ? { ...t, columnId: fallback.id, completed: fallback.isDoneColumn }
            : t
        );
        return {
          store: {
            ...current,
            kanbanColumns: remaining,
            tasks: nextTasks,
          },
          result: { kanbanColumns: remaining, tasks: nextTasks },
        };
      });
      res.json(result);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to delete column';
      res.status(msg === 'Column not found' ? 404 : 400).json({ error: msg });
    }
  });

  // --- SPRINTS API ---

  router.post('/sprints', async (req: Request, res: Response) => {
    try {
      const name = sanitizeText(req.body?.name, 80);
      if (!name) {
        res.status(400).json({ error: 'Sprint name is required' });
        return;
      }
      const startDate = req.body?.startDate;
      const endDate = req.body?.endDate;
      if (!isValidDateString(startDate) || !isValidDateString(endDate)) {
        res.status(400).json({ error: 'Valid start and end dates are required' });
        return;
      }
      if (endDate < startDate) {
        res.status(400).json({ error: 'Sprint end date must be on or after start date' });
        return;
      }
      const goal = sanitizeText(req.body?.goal, 400);
      const status = VALID_SPRINT_STATUSES.has(req.body?.status)
        ? (req.body.status as SprintStatus)
        : 'planned';

      const result = await store.mutate((current) => {
        const sprint: Sprint = {
          id: `spr-${crypto.randomUUID()}`,
          name,
          goal,
          startDate,
          endDate,
          status,
          createdAt: new Date().toISOString(),
        };
        const baseSprints =
          status === 'active'
            ? current.sprints.map((s) =>
                s.status === 'active' ? { ...s, status: 'completed' as SprintStatus } : s
              )
            : current.sprints;
        const nextSprints = [...baseSprints, sprint];
        return {
          store: { ...current, sprints: nextSprints },
          result: { sprint, sprints: nextSprints },
        };
      });
      res.status(201).json(result);
    } catch {
      res.status(500).json({ error: 'Failed to create sprint' });
    }
  });

  router.put('/sprints/:id', async (req: Request, res: Response) => {
    const sprintId = req.params.id;
    try {
      const result = await store.mutate((current) => {
        const idx = current.sprints.findIndex((s) => s.id === sprintId);
        if (idx === -1) {
          throw new Error('Sprint not found');
        }
        const existing = current.sprints[idx];
        const name =
          req.body?.name !== undefined
            ? sanitizeText(req.body.name, 80)
            : existing.name;
        if (!name) {
          throw new Error('Sprint name cannot be empty');
        }
        const goal =
          req.body?.goal !== undefined
            ? sanitizeText(req.body.goal, 400)
            : existing.goal;
        const startDate =
          req.body?.startDate !== undefined ? req.body.startDate : existing.startDate;
        const endDate =
          req.body?.endDate !== undefined ? req.body.endDate : existing.endDate;
        if (!isValidDateString(startDate) || !isValidDateString(endDate) || endDate < startDate) {
          throw new Error('Invalid sprint date range');
        }
        const status =
          req.body?.status !== undefined && VALID_SPRINT_STATUSES.has(req.body.status)
            ? (req.body.status as SprintStatus)
            : existing.status;

        let nextSprints = [...current.sprints];
        if (status === 'active') {
          nextSprints = nextSprints.map((s) =>
            s.id !== sprintId && s.status === 'active'
              ? { ...s, status: 'completed' as SprintStatus }
              : s
          );
        }
        nextSprints[idx] = {
          ...existing,
          name,
          goal,
          startDate,
          endDate,
          status,
        };

        let nextTasks = current.tasks;
        if (status === 'completed' && req.body?.moveIncompleteToBacklog === true) {
          nextTasks = current.tasks.map((t) =>
            t.sprintId === sprintId && !t.completed
              ? { ...t, sprintId: undefined }
              : t
          );
        }

        return {
          store: { ...current, sprints: nextSprints, tasks: nextTasks },
          result: { sprint: nextSprints[idx], sprints: nextSprints, tasks: nextTasks },
        };
      });
      res.json(result);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to update sprint';
      res.status(msg === 'Sprint not found' ? 404 : 400).json({ error: msg });
    }
  });

  router.delete('/sprints/:id', async (req: Request, res: Response) => {
    const sprintId = req.params.id;
    try {
      const result = await store.mutate((current) => {
        const nextSprints = current.sprints.filter((s) => s.id !== sprintId);
        if (nextSprints.length === current.sprints.length) {
          throw new Error('Sprint not found');
        }
        const nextTasks = current.tasks.map((t) =>
          t.sprintId === sprintId ? { ...t, sprintId: undefined } : t
        );
        return {
          store: { ...current, sprints: nextSprints, tasks: nextTasks },
          result: { sprints: nextSprints, tasks: nextTasks },
        };
      });
      res.json(result);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to delete sprint';
      res.status(msg === 'Sprint not found' ? 404 : 400).json({ error: msg });
    }
  });

  return router;
}
