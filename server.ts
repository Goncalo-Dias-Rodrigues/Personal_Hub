import dotenv from 'dotenv';
import express from 'express';
import type { Request, Response } from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import type {
  CalendarCategory,
  CalendarEvent,
  CalendarStore,
  CategoryColorKey,
  RecurrenceFrequency,
  RecurrenceRule,
} from './src/types/calendar.ts';

dotenv.config();

const VALID_COLOR_KEYS: ReadonlySet<CategoryColorKey> = new Set([
  'cobalt',
  'emerald',
  'amber',
  'rose',
  'violet',
  'cyan',
]);

const VALID_FREQUENCIES: ReadonlySet<RecurrenceFrequency> = new Set([
  'none',
  'daily',
  'weekdays',
  'weekly',
]);

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const DEFAULT_CATEGORIES: CalendarCategory[] = [
  { id: 'cat-focus', name: 'Focus & Deep Work', colorKey: 'cobalt', visible: true },
  { id: 'cat-meetings', name: 'Meetings', colorKey: 'violet', visible: true },
  { id: 'cat-personal', name: 'Personal', colorKey: 'emerald', visible: true },
  { id: 'cat-health', name: 'Health & Exercise', colorKey: 'amber', visible: true },
  { id: 'cat-errands', name: 'Errands & Admin', colorKey: 'cyan', visible: true },
];

function isValidDateString(value: unknown): value is string {
  if (typeof value !== 'string' || !DATE_RE.test(value)) {
    return false;
  }
  const [yearStr, monthStr, dayStr] = value.split('-');
  const year = Number(yearStr);
  const month = Number(monthStr);
  const day = Number(dayStr);
  const d = new Date(Date.UTC(year, month - 1, day));
  return (
    d.getUTCFullYear() === year &&
    d.getUTCMonth() === month - 1 &&
    d.getUTCDate() === day
  );
}

function sanitizeText(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') {
    return '';
  }
  return value.trim().slice(0, maxLen);
}

function assertInsideDir(baseDir: string, targetPath: string): string {
  const resolvedBase = path.resolve(baseDir);
  const resolvedTarget = path.resolve(targetPath);
  if (
    resolvedTarget !== resolvedBase &&
    !resolvedTarget.startsWith(resolvedBase + path.sep)
  ) {
    throw new Error('Storage path escapes configured data directory');
  }
  return resolvedTarget;
}

function sanitizeRecurrence(raw: unknown): RecurrenceRule {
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
    Number.isInteger(rawInterval) && rawInterval >= 1 && rawInterval <= 52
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

function validateEventPayload(
  raw: unknown,
  categories: CalendarCategory[],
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
    ...(existing?.seriesMasterId ? { seriesMasterId: existing.seriesMasterId } : {}),
    ...(existing?.originalDate ? { originalDate: existing.originalDate } : {}),
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  };
}

class LocalCalendarStore {
  private readonly dataDir: string;
  private readonly filePath: string;
  private readonly tmpPath: string;
  private writeQueue: Promise<void> = Promise.resolve();

  constructor(customDataDir?: string) {
    const baseDir = customDataDir
      ? path.resolve(customDataDir)
      : process.env.DATA_DIR
        ? path.resolve(process.env.DATA_DIR)
        : path.resolve(process.cwd(), 'data');

    this.dataDir = baseDir;
    this.filePath = assertInsideDir(this.dataDir, path.join(this.dataDir, 'calendar.json'));
    this.tmpPath = assertInsideDir(this.dataDir, path.join(this.dataDir, 'calendar.json.tmp'));
  }

  getDataFilePath(): string {
    return this.filePath;
  }

  async ensureInitialized(): Promise<CalendarStore> {
    await fs.mkdir(this.dataDir, { recursive: true });
    try {
      const raw = await fs.readFile(this.filePath, 'utf-8');
      const parsed = JSON.parse(raw) as Partial<CalendarStore>;
      const categories =
        Array.isArray(parsed.categories) && parsed.categories.length > 0
          ? parsed.categories
          : DEFAULT_CATEGORIES;
      const events = Array.isArray(parsed.events) ? parsed.events : [];
      return {
        version: 1,
        categories,
        events,
        updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date().toISOString(),
      };
    } catch {
      const initial: CalendarStore = {
        version: 1,
        events: [],
        categories: DEFAULT_CATEGORIES.map((c) => ({ ...c })),
        updatedAt: new Date().toISOString(),
      };
      await this.persist(initial);
      return initial;
    }
  }

  async read(): Promise<CalendarStore> {
    return this.ensureInitialized();
  }

  async mutate<T>(fn: (store: CalendarStore) => Promise<{ store: CalendarStore; result: T }> | { store: CalendarStore; result: T }): Promise<T> {
    let outcome!: T;
    const next = this.writeQueue.then(async () => {
      const current = await this.ensureInitialized();
      const { store, result } = await fn(current);
      store.updatedAt = new Date().toISOString();
      await this.persist(store);
      outcome = result;
    });
    this.writeQueue = next.catch(() => {});
    await next;
    return outcome;
  }

  private async persist(store: CalendarStore): Promise<void> {
    await fs.mkdir(this.dataDir, { recursive: true });
    const serialized = JSON.stringify(store, null, 2);
    await fs.writeFile(this.tmpPath, serialized, 'utf-8');
    await fs.rename(this.tmpPath, this.filePath);
  }
}

export interface ServerOptions {
  port?: number;
  host?: string;
  dataDir?: string;
  forceStatic?: boolean;
}

export async function startServer(options: ServerOptions = {}): Promise<{
  app: express.Express;
  server: http.Server;
  port: number;
  dataFilePath: string;
}> {
  const app = express();
  const store = new LocalCalendarStore(options.dataDir);
  await store.ensureInitialized();

  app.use(express.json({ limit: '2mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true, dataFilePath: store.getDataFilePath() });
  });

  app.get('/api/calendar', async (_req: Request, res: Response) => {
    try {
      const data = await store.read();
      res.json({
        ...data,
        storage: {
          dataFilePath: store.getDataFilePath(),
          isDesktopApp: process.env.TEMPO_DESKTOP === '1',
          platform: process.platform,
        },
      });
    } catch (err) {
      res.status(500).json({ error: 'Failed to read local calendar store' });
    }
  });

  app.post('/api/events', async (req: Request, res: Response) => {
    try {
      const created = await store.mutate((current) => {
        const validated = validateEventPayload(req.body, current.categories);
        if ('error' in validated) {
          throw new Error(validated.error);
        }
        return {
          store: {
            ...current,
            events: [...current.events, validated],
          },
          result: validated,
        };
      });
      res.status(201).json({ event: created });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to create event' });
    }
  });

  app.put('/api/events/:id', async (req: Request, res: Response) => {
    const eventId = req.params.id;
    const scope = req.body?.scope === 'single' ? 'single' : 'series';
    const occurrenceDate = req.body?.occurrenceDate;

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
          const updatedMaster: CalendarEvent = {
            ...existing,
            recurrence: {
              ...existing.recurrence,
              excludedDates: excluded,
            },
            updatedAt: new Date().toISOString(),
          };

          const overridePayload = {
            ...req.body,
            recurrence: { frequency: 'none', interval: 1, excludedDates: [] },
          };
          const validatedOverride = validateEventPayload(
            overridePayload,
            current.categories,
            {
              ...existing,
              id: `evt-${crypto.randomUUID()}`,
              seriesMasterId: existing.id,
              originalDate: occurrenceDate,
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
            result: { events: nextEvents, updatedEvent: validatedOverride },
          };
        }

        const validated = validateEventPayload(req.body, current.categories, existing);
        if ('error' in validated) {
          throw new Error(validated.error);
        }

        const nextEvents = [...current.events];
        nextEvents[targetIndex] = validated;
        return {
          store: { ...current, events: nextEvents },
          result: { events: nextEvents, updatedEvent: validated },
        };
      });

      res.json(updated);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to update event';
      res.status(msg === 'Event not found' ? 404 : 400).json({ error: msg });
    }
  });

  app.delete('/api/events/:id', async (req: Request, res: Response) => {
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
          const nextEvents = [...current.events];
          nextEvents[targetIndex] = {
            ...existing,
            recurrence: {
              ...existing.recurrence,
              excludedDates: excluded,
            },
            updatedAt: new Date().toISOString(),
          };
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

  app.post('/api/categories', async (req: Request, res: Response) => {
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

  app.put('/api/categories/:id', async (req: Request, res: Response) => {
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

  app.delete('/api/categories/:id', async (req: Request, res: Response) => {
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
        return {
          store: {
            ...current,
            categories: remaining,
            events: reassignedEvents,
          },
          result: { categories: remaining, events: reassignedEvents },
        };
      });
      res.json(result);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to delete category';
      res.status(msg === 'Category not found' ? 404 : 400).json({ error: msg });
    }
  });

  app.post('/api/import', async (req: Request, res: Response) => {
    try {
      const mode = req.body?.mode === 'replace' ? 'replace' : 'merge';
      const rawCategories = Array.isArray(req.body?.categories) ? req.body.categories : [];
      const rawEvents = Array.isArray(req.body?.events) ? req.body.events : [];

      const result = await store.mutate((current) => {
        const sanitizedCats: CalendarCategory[] = [];
        for (const c of rawCategories) {
          if (!c || typeof c !== 'object') continue;
          const record = c as Record<string, unknown>;
          const id = sanitizeText(record.id, 80) || `cat-${crypto.randomUUID()}`;
          const name = sanitizeText(record.name, 48);
          if (!name) continue;
          const colorKey = VALID_COLOR_KEYS.has(record.colorKey as CategoryColorKey)
            ? (record.colorKey as CategoryColorKey)
            : 'cobalt';
          sanitizedCats.push({
            id,
            name,
            colorKey,
            visible: typeof record.visible === 'boolean' ? record.visible : true,
          });
        }

        const mergedCategories =
          mode === 'replace'
            ? sanitizedCats.length > 0
              ? sanitizedCats
              : current.categories
            : [
                ...current.categories,
                ...sanitizedCats.filter(
                  (nc) => !current.categories.some((ec) => ec.id === nc.id)
                ),
              ];

        const validEvents: CalendarEvent[] = [];
        for (const ev of rawEvents) {
          const validated = validateEventPayload(ev, mergedCategories);
          if (!('error' in validated)) {
            const rawId =
              ev && typeof ev === 'object' && typeof (ev as Record<string, unknown>).id === 'string'
                ? sanitizeText((ev as Record<string, unknown>).id, 80)
                : '';
            validEvents.push({
              ...validated,
              id: rawId || validated.id,
            });
          }
        }

        const mergedEvents =
          mode === 'replace'
            ? validEvents
            : [
                ...current.events,
                ...validEvents.filter(
                  (ne) => !current.events.some((ee) => ee.id === ne.id)
                ),
              ];

        const nextStore: CalendarStore = {
          version: 1,
          categories: mergedCategories,
          events: mergedEvents,
          updatedAt: new Date().toISOString(),
        };

        return {
          store: nextStore,
          result: {
            events: nextStore.events,
            categories: nextStore.categories,
            importedCount: validEvents.length,
          },
        };
      });

      res.json(result);
    } catch {
      res.status(400).json({ error: 'Invalid calendar backup file' });
    }
  });

  const distDir = path.resolve(process.cwd(), 'dist');
  let useStatic = Boolean(options.forceStatic || process.env.NODE_ENV === 'production');
  if (useStatic) {
    try {
      await fs.access(path.join(distDir, 'index.html'));
    } catch {
      useStatic = false;
    }
  }

  if (useStatic) {
    app.use(express.static(distDir));
    app.use('/src/assets', express.static(path.resolve(process.cwd(), 'src/assets')));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  const targetPort = options.port ?? (Number(process.env.PORT) || 3000);
  const targetHost = options.host ?? '0.0.0.0';

  const server = await new Promise<http.Server>((resolve, reject) => {
    const srv = app.listen(targetPort, targetHost, () => resolve(srv));
    srv.on('error', reject);
  });

  const addr = server.address();
  const actualPort = typeof addr === 'object' && addr ? addr.port : targetPort;

  return {
    app,
    server,
    port: actualPort,
    dataFilePath: store.getDataFilePath(),
  };
}

const isEntrypoint =
  typeof process.argv[1] === 'string' &&
  import.meta.url === pathToFileURL(process.argv[1]).href;

if (isEntrypoint && process.env.TEMPO_EMBEDDED !== '1') {
  startServer()
    .then(({ port, dataFilePath }) => {
      console.log(`Tempo server listening on http://localhost:${port} (data: ${dataFilePath})`);
    })
    .catch((err) => {
      console.error('Failed to start Tempo server:', err);
      process.exit(1);
    });
}
