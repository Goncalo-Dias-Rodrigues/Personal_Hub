import crypto from 'node:crypto';
import { Router } from 'express';
import type { Request, Response } from 'express';
import type {
  CalendarCategory,
  CalendarEvent,
  CalendarStore,
  CategoryColorKey,
  TaskItem,
} from '../../../src/shared/types/index.ts';
import {
  getServerTodayKey,
  isValidDateString,
  sanitizeText,
} from '../../shared/storage/pathSecurity.ts';
import type { LocalSettingsStore } from '../settings/index.ts';
import { validateTaskPayload } from '../tasks/index.ts';
import {
  materializeRecurringEventTasks,
  syncDueTodayTasksToInProgress,
  validateEventPayload,
} from './calendarService.ts';
import { VALID_COLOR_KEYS, type LocalCalendarStore } from './calendarStore.ts';

export function createCalendarRouter(deps: {
  store: LocalCalendarStore;
  settingsStore: LocalSettingsStore;
  resolveBackupRoot: (
    dataDir: string,
    customFolderPath?: string
  ) => { defaultBackupDir: string; activeBackupDir: string };
}): Router {
  const { store, settingsStore, resolveBackupRoot } = deps;
  const router = Router();

  router.get('/health', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      dataFilePath: store.getDataFilePath(),
      settingsFilePath: settingsStore.getSettingsFilePath(),
    });
  });

  router.get('/calendar', async (req: Request, res: Response) => {
    try {
      const todayKey = getServerTodayKey(req.query.today);
      let [data, settings] = await Promise.all([store.read(), settingsStore.read()]);

      const previewDue = syncDueTodayTasksToInProgress(data, todayKey);
      const previewMat = materializeRecurringEventTasks(previewDue.store, todayKey);

      if (previewDue.changed || previewMat.changed) {
        data = await store.mutate((current) => {
          const s1 = syncDueTodayTasksToInProgress(current, todayKey);
          const s2 = materializeRecurringEventTasks(s1.store, todayKey);
          return { store: s2.store, result: s2.store };
        });
      }

      const { activeBackupDir } = resolveBackupRoot(
        store.getDataDir(),
        settings.backupFolderPath
      );
      const isLazy = req.query.lazy === '1';
      const payloadData = isLazy
        ? {
            ...data,
            pacts: (data.pacts ?? []).filter((p) => p.status === 'active'),
            fieldNotes: (data.fieldNotes ?? []).slice(0, 1),
            cognitiveScripts: [],
            resistanceLogs: [],
            plusMinusNext: [],
          }
        : data;
      res.json({
        ...payloadData,
        experimentsDeferred: isLazy,
        settings,
        storage: {
          dataFilePath: store.getDataFilePath(),
          settingsFilePath: settingsStore.getSettingsFilePath(),
          backupDirPath: activeBackupDir,
          isDesktopApp: process.env.TEMPO_DESKTOP === '1',
          platform: process.platform,
        },
      });
    } catch {
      res.status(500).json({ error: 'Failed to read local calendar store' });
    }
  });

  // --- EVENTS API ---

  router.post('/events', async (req: Request, res: Response) => {
    try {
      const todayKey = getServerTodayKey(req.body?.today);
      const outcome = await store.mutate((current) => {
        const validated = validateEventPayload(
          req.body,
          current.categories,
          current.tasks
        );
        if ('error' in validated) {
          throw new Error(validated.error);
        }
        const nextStore: CalendarStore = {
          ...current,
          events: [...current.events, validated],
        };
        const mat = materializeRecurringEventTasks(nextStore, todayKey, {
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
      res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to create event' });
    }
  });

  router.post('/events/materialize-tasks', async (req: Request, res: Response) => {
    try {
      const todayKey = getServerTodayKey(req.body?.today);
      const rangeEnd = isValidDateString(req.body?.rangeEnd)
        ? req.body.rangeEnd
        : undefined;
      const currentRead = await store.read();
      const s1 = syncDueTodayTasksToInProgress(currentRead, todayKey);
      const s2 = materializeRecurringEventTasks(s1.store, todayKey, { rangeEnd });

      if (!s1.changed && !s2.changed) {
        res.json({
          changed: false,
          events: currentRead.events,
          tasks: currentRead.tasks,
        });
        return;
      }

      const persisted = await store.mutate((current) => {
        const m1 = syncDueTodayTasksToInProgress(current, todayKey);
        const m2 = materializeRecurringEventTasks(m1.store, todayKey, { rangeEnd });
        return {
          store: m2.store,
          result: {
            changed: m1.changed || m2.changed,
            events: m2.store.events,
            tasks: m2.store.tasks,
          },
        };
      });
      res.json(persisted);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Unable to materialize recurring tasks',
      });
    }
  });

  router.post('/events/:id/occurrence-task', async (req: Request, res: Response) => {
    const eventId = req.params.id;
    try {
      const todayKey = getServerTodayKey(req.body?.today);
      const outcome = await store.mutate((current) => {
        const idx = current.events.findIndex((e) => e.id === eventId);
        if (idx === -1) {
          throw new Error('Event not found');
        }
        const existing = current.events[idx];
        const occDate = isValidDateString(req.body?.occurrenceDate)
          ? req.body.occurrenceDate
          : existing.date;

        let targetTask: TaskItem | undefined;
        const nextTasks = [...current.tasks];

        if (typeof req.body?.taskId === 'string' && req.body.taskId.trim()) {
          targetTask = nextTasks.find((t) => t.id === req.body.taskId);
          if (!targetTask) {
            throw new Error('Linked task not found');
          }
        } else {
          const validatedTask = validateTaskPayload(
            req.body?.task ?? {
              title: existing.title,
              description: existing.description,
              categoryId: existing.categoryId,
              dueDate: occDate,
              estimatedMinutes: existing.isAllDay
                ? 30
                : Math.max(15, Math.min(480, existing.endMinutes - existing.startMinutes)),
            },
            current.categories,
            current.kanbanColumns,
            current.sprints,
            undefined,
            { todayKey }
          );
          if ('error' in validatedTask) {
            throw new Error(validatedTask.error);
          }
          const maxOrder = nextTasks
            .filter((t) => t.columnId === validatedTask.columnId)
            .reduce((m, t) => Math.max(m, t.order), -1);
          targetTask = {
            ...validatedTask,
            dueDate: validatedTask.dueDate ?? occDate,
            order: maxOrder + 1,
          };
          nextTasks.push(targetTask);
        }

        const now = new Date().toISOString();
        let updatedEvent: CalendarEvent;
        if (existing.recurrence.frequency === 'none') {
          updatedEvent = {
            ...existing,
            linkedTaskId: targetTask.id,
            updatedAt: now,
          };
        } else {
          const nextOccMap: Record<string, string> = {
            ...(existing.occurrenceTaskIds ?? {}),
            [occDate]: targetTask.id,
          };
          const nextSkipped = (existing.skippedTaskDates ?? []).filter(
            (d) => d !== occDate
          );
          updatedEvent = {
            ...existing,
            autoCreateOccurrenceTasks: true,
            occurrenceTaskIds: nextOccMap,
            ...(occDate === existing.date || !existing.linkedTaskId
              ? { linkedTaskId: nextOccMap[existing.date] ?? existing.linkedTaskId ?? targetTask.id }
              : {}),
            ...(nextSkipped.length > 0 ? { skippedTaskDates: nextSkipped } : {}),
            updatedAt: now,
          };
          if (nextSkipped.length === 0) {
            delete updatedEvent.skippedTaskDates;
          }
        }

        const nextEvents = [...current.events];
        nextEvents[idx] = updatedEvent;
        const intermediate: CalendarStore = {
          ...current,
          events: nextEvents,
          tasks: nextTasks,
        };
        const mat = materializeRecurringEventTasks(intermediate, todayKey, {
          eventIds: [updatedEvent.id],
        });
        const finalEvent =
          mat.store.events.find((e) => e.id === updatedEvent.id) ?? updatedEvent;

        return {
          store: mat.store,
          result: {
            task: targetTask,
            event: finalEvent,
            events: mat.store.events,
            tasks: mat.store.tasks,
          },
        };
      });
      res.status(201).json(outcome);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to attach occurrence task';
      res.status(msg === 'Event not found' ? 404 : 400).json({ error: msg });
    }
  });

  router.put('/events/:id', async (req: Request, res: Response) => {
    const eventId = req.params.id;
    const scope = req.body?.scope === 'single' ? 'single' : 'series';
    const occurrenceDate = req.body?.occurrenceDate;
    const todayKey = getServerTodayKey(req.body?.today);

    try {
      const updated = await store.mutate((current) => {
        const targetIndex = current.events.findIndex((e) => e.id === eventId);
        if (targetIndex === -1) {
          throw new Error('Event not found');
        }
        const existing = current.events[targetIndex];

        if (
          scope === 'single' &&
          existing.recurrence.frequency !== 'none' &&
          isValidDateString(occurrenceDate)
        ) {
          const excluded = Array.from(
            new Set([...(existing.recurrence.excludedDates ?? []), occurrenceDate])
          );
          const nextMasterOccMap = existing.occurrenceTaskIds
            ? { ...existing.occurrenceTaskIds }
            : undefined;
          const existingOccTaskId =
            nextMasterOccMap?.[occurrenceDate] ??
            (occurrenceDate === existing.date ? existing.linkedTaskId : undefined);
          if (nextMasterOccMap) {
            delete nextMasterOccMap[occurrenceDate];
          }
          const updatedMaster: CalendarEvent = {
            ...existing,
            recurrence: {
              ...existing.recurrence,
              excludedDates: excluded,
            },
            ...(nextMasterOccMap && Object.keys(nextMasterOccMap).length > 0
              ? { occurrenceTaskIds: nextMasterOccMap }
              : {}),
            ...(occurrenceDate === existing.date ? { linkedTaskId: undefined } : {}),
            updatedAt: new Date().toISOString(),
          };
          if (!nextMasterOccMap || Object.keys(nextMasterOccMap).length === 0) {
            delete updatedMaster.occurrenceTaskIds;
          }

          const overridePayload = {
            ...req.body,
            occurrenceTaskIds: null,
            skippedTaskDates: null,
            autoCreateOccurrenceTasks: false,
            recurrence: { frequency: 'none', interval: 1, excludedDates: [] },
          };
          const validatedOverride = validateEventPayload(
            overridePayload,
            current.categories,
            current.tasks,
            {
              ...existing,
              id: `evt-${crypto.randomUUID()}`,
              seriesMasterId: existing.id,
              originalDate: occurrenceDate,
              linkedTaskId: existingOccTaskId,
              occurrenceTaskIds: undefined,
              skippedTaskDates: undefined,
              autoCreateOccurrenceTasks: undefined,
              recurrence: { frequency: 'none', interval: 1, excludedDates: [] },
            }
          );

          if ('error' in validatedOverride) {
            throw new Error(validatedOverride.error);
          }

          const nextEvents = [...current.events];
          nextEvents[targetIndex] = updatedMaster;
          nextEvents.push(validatedOverride);
          return {
            store: { ...current, events: nextEvents },
            result: {
              events: nextEvents,
              updatedEvent: validatedOverride,
              tasks: current.tasks,
            },
          };
        }

        const bodyForValidation: Record<string, unknown> =
          req.body && typeof req.body === 'object' ? { ...(req.body as Record<string, unknown>) } : {};

        let extraSkippedDate: string | undefined;
        let removeSkippedDate: string | undefined;
        let patchedOccTask: { date: string; taskId: string | null } | undefined;

        if (
          existing.recurrence.frequency !== 'none' &&
          isValidDateString(occurrenceDate) &&
          bodyForValidation.linkedTaskId !== undefined &&
          bodyForValidation.autoCreateOccurrenceTasks !== false
        ) {
          const reqTid =
            typeof bodyForValidation.linkedTaskId === 'string' &&
            bodyForValidation.linkedTaskId.trim()
              ? sanitizeText(bodyForValidation.linkedTaskId, 80)
              : null;
          patchedOccTask = { date: occurrenceDate, taskId: reqTid };
          if (reqTid === null) {
            extraSkippedDate = occurrenceDate;
          } else {
            removeSkippedDate = occurrenceDate;
          }
          if (occurrenceDate !== existing.date) {
            delete bodyForValidation.linkedTaskId;
          }
        }

        const validated = validateEventPayload(
          bodyForValidation,
          current.categories,
          current.tasks,
          existing
        );
        if ('error' in validated) {
          throw new Error(validated.error);
        }

        if (patchedOccTask && validated.recurrence.frequency !== 'none') {
          const occMap = { ...(validated.occurrenceTaskIds ?? {}) };
          if (patchedOccTask.taskId === null) {
            delete occMap[patchedOccTask.date];
          } else if (current.tasks.some((t) => t.id === patchedOccTask!.taskId)) {
            occMap[patchedOccTask.date] = patchedOccTask.taskId;
            validated.autoCreateOccurrenceTasks = true;
          }
          validated.occurrenceTaskIds =
            Object.keys(occMap).length > 0 ? occMap : undefined;
        }

        if (extraSkippedDate && validated.recurrence.frequency !== 'none') {
          validated.skippedTaskDates = Array.from(
            new Set([...(validated.skippedTaskDates ?? []), extraSkippedDate])
          );
        } else if (removeSkippedDate && validated.skippedTaskDates) {
          const filtered = validated.skippedTaskDates.filter((d) => d !== removeSkippedDate);
          validated.skippedTaskDates = filtered.length > 0 ? filtered : undefined;
        }

        if (
          validated.recurrence.frequency !== 'none' &&
          bodyForValidation.autoCreateOccurrenceTasks === false
        ) {
          validated.autoCreateOccurrenceTasks = false;
        }

        const nextEvents = [...current.events];
        nextEvents[targetIndex] = validated;
        const intermediate: CalendarStore = { ...current, events: nextEvents };
        const mat = materializeRecurringEventTasks(intermediate, todayKey, {
          eventIds: [validated.id],
        });
        const finalUpdated =
          mat.store.events.find((e) => e.id === validated.id) ?? validated;
        return {
          store: mat.store,
          result: {
            events: mat.store.events,
            updatedEvent: finalUpdated,
            tasks: mat.store.tasks,
          },
        };
      });

      res.json(updated);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to update event';
      res.status(msg === 'Event not found' ? 404 : 400).json({ error: msg });
    }
  });

  router.delete('/events/:id', async (req: Request, res: Response) => {
    const eventId = req.params.id;
    const scope = req.query.scope === 'single' ? 'single' : 'series';
    const occurrenceDate =
      typeof req.query.occurrenceDate === 'string' ? req.query.occurrenceDate : '';

    try {
      const result = await store.mutate((current) => {
        const targetIndex = current.events.findIndex((e) => e.id === eventId);
        if (targetIndex === -1) {
          throw new Error('Event not found');
        }
        const existing = current.events[targetIndex];

        if (
          scope === 'single' &&
          existing.recurrence.frequency !== 'none' &&
          isValidDateString(occurrenceDate)
        ) {
          const excluded = Array.from(
            new Set([...(existing.recurrence.excludedDates ?? []), occurrenceDate])
          );
          const nextOccMap = existing.occurrenceTaskIds
            ? { ...existing.occurrenceTaskIds }
            : undefined;
          if (nextOccMap) {
            delete nextOccMap[occurrenceDate];
          }
          const nextMaster: CalendarEvent = {
            ...existing,
            recurrence: {
              ...existing.recurrence,
              excludedDates: excluded,
            },
            ...(nextOccMap && Object.keys(nextOccMap).length > 0
              ? { occurrenceTaskIds: nextOccMap }
              : {}),
            ...(occurrenceDate === existing.date ? { linkedTaskId: undefined } : {}),
            updatedAt: new Date().toISOString(),
          };
          if (!nextOccMap || Object.keys(nextOccMap).length === 0) {
            delete nextMaster.occurrenceTaskIds;
          }
          const nextEvents = [...current.events];
          nextEvents[targetIndex] = nextMaster;
          return {
            store: { ...current, events: nextEvents },
            result: { events: nextEvents },
          };
        }

        const nextEvents = current.events.filter(
          (e) => e.id !== eventId && e.seriesMasterId !== eventId
        );
        return {
          store: { ...current, events: nextEvents },
          result: { events: nextEvents },
        };
      });

      res.json(result);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to delete event';
      res.status(msg === 'Event not found' ? 404 : 400).json({ error: msg });
    }
  });

  // --- CATEGORIES API ---

  router.post('/categories', async (req: Request, res: Response) => {
    try {
      const name = sanitizeText(req.body?.name, 48);
      if (!name) {
        res.status(400).json({ error: 'Category name is required' });
        return;
      }
      const colorKey = VALID_COLOR_KEYS.has(req.body?.colorKey)
        ? (req.body.colorKey as CategoryColorKey)
        : 'cobalt';

      const created = await store.mutate((current) => {
        const category: CalendarCategory = {
          id: `cat-${crypto.randomUUID()}`,
          name,
          colorKey,
          visible: true,
        };
        return {
          store: { ...current, categories: [...current.categories, category] },
          result: category,
        };
      });

      res.status(201).json({ category: created });
    } catch {
      res.status(500).json({ error: 'Failed to create category' });
    }
  });

  router.put('/categories/:id', async (req: Request, res: Response) => {
    const categoryId = req.params.id;
    try {
      const updated = await store.mutate((current) => {
        const idx = current.categories.findIndex((c) => c.id === categoryId);
        if (idx === -1) {
          throw new Error('Category not found');
        }
        const existing = current.categories[idx];
        const nextName =
          req.body?.name !== undefined
            ? sanitizeText(req.body.name, 48)
            : existing.name;
        if (!nextName) {
          throw new Error('Category name cannot be empty');
        }
        const nextColor =
          req.body?.colorKey !== undefined && VALID_COLOR_KEYS.has(req.body.colorKey)
            ? (req.body.colorKey as CategoryColorKey)
            : existing.colorKey;
        const nextVisible =
          typeof req.body?.visible === 'boolean' ? req.body.visible : existing.visible;

        const nextCategories = [...current.categories];
        nextCategories[idx] = {
          ...existing,
          name: nextName,
          colorKey: nextColor,
          visible: nextVisible,
        };
        return {
          store: { ...current, categories: nextCategories },
          result: nextCategories[idx],
        };
      });
      res.json({ category: updated });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to update category';
      res.status(msg === 'Category not found' ? 404 : 400).json({ error: msg });
    }
  });

  router.delete('/categories/:id', async (req: Request, res: Response) => {
    const categoryId = req.params.id;
    try {
      const result = await store.mutate((current) => {
        if (current.categories.length <= 1) {
          throw new Error('At least one category must remain');
        }
        const remaining = current.categories.filter((c) => c.id !== categoryId);
        if (remaining.length === current.categories.length) {
          throw new Error('Category not found');
        }
        const fallbackId = remaining[0].id;
        const reassignedEvents = current.events.map((e) =>
          e.categoryId === categoryId ? { ...e, categoryId: fallbackId } : e
        );
        const reassignedTasks = current.tasks.map((t) =>
          t.categoryId === categoryId ? { ...t, categoryId: fallbackId } : t
        );
        return {
          store: {
            ...current,
            categories: remaining,
            events: reassignedEvents,
            tasks: reassignedTasks,
          },
          result: {
            categories: remaining,
            events: reassignedEvents,
            tasks: reassignedTasks,
          },
        };
      });
      res.json(result);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to delete category';
      res.status(msg === 'Category not found' ? 404 : 400).json({ error: msg });
    }
  });

  return router;
}
