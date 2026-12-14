import dotenv from 'dotenv';
import express from 'express';
import type { Request, Response } from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import type {
  AppMode,
  AppSettings,
  AppThemeId,
  CalendarCategory,
  CalendarEvent,
  CalendarStore,
  CategoryColorKey,
  EnergyImpact,
  ExperimentsVisualMode,
  KanbanColumn,
  MusicLibraryState,
  PactCheckIn,
  PactCheckInStatus,
  RecurrenceFrequency,
  RecurrenceRule,
  SheetAccountLocation,
  SheetMovement,
  SheetMovementType,
  SheetRecurringRule,
  SheetSavingsGoal,
  Sprint,
  SprintStatus,
  StoryBibleCard,
  SubtaskItem,
  TaskItem,
  TaskModeTag,
  TaskPriority,
  WritingCardCategory,
  WritingChapter,
  WritingFontFamily,
  WritingProject,
  WritingScene,
  WritingSceneStatus,
  WritingSnapshot,
} from './src/types/calendar.ts';
import { normalizeModeTabOrder } from './src/utils/taskMode.ts';
import {
  DEFAULT_MUSIC_VAULT_PATH,
  initializeMusicVaultStructure,
  readMusicLibrary,
  sanitizeObsidianName,
  sanitizeVaultPath,
  saveAlbumToVault,
  saveArtistToVault,
} from './musicVault.ts';
import {
  exportExperimentMarkdownToFolder,
  validateFieldNotePayload,
  validatePactPayload,
  validatePlusMinusNextPayload,
  validateResistancePayload,
  validateScriptPayload,
} from './experimentsStore.ts';
import {
  buildPortableFullBundle,
  createFullBackupSnapshot,
  listBackupSnapshots,
  readAndRestoreSnapshotAssets,
  resolveBackupRoot,
  restorePortableAssetsFromBundle,
  sanitizeBackupPath,
} from './backupService.ts';
import {
  LocalWritingStore,
  applyDailyWordDelta,
  countWordsAndCharsFromHtml,
  exportWritingProjectToFolder,
  sanitizeWritingHtml,
  sanitizeWritingStore,
  validateCreateProjectPayload,
} from './writingStore.ts';
import {
  LocalSheetsStore,
  applyFinanceImportToStore,
  buildFinanceExportPayload,
  parseFinanceImportInput,
  previewFinanceImport,
  sanitizeSheetsStore,
} from './sheetsStore.ts';
import {
  findMissingRecurringOccurrences,
  getCurrentMonthKey,
  normalizeMonthKey,
  roundEur,
} from './src/utils/sheetsEngine.ts';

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

const VALID_PRIORITIES: ReadonlySet<TaskPriority> = new Set([
  'low',
  'medium',
  'high',
  'urgent',
]);

const VALID_SPRINT_STATUSES: ReadonlySet<SprintStatus> = new Set([
  'planned',
  'active',
  'completed',
]);

const VALID_THEME_IDS: ReadonlySet<AppThemeId> = new Set([
  'midnight-blue',
  'lavender-dusk',
  'sage-forest',
  'rose-plum',
  'peach-sand',
  'mist-teal',
]);

const VALID_EXPERIMENTS_VISUAL_MODES: ReadonlySet<ExperimentsVisualMode> = new Set([
  'city',
  'graph',
  'both',
  'none',
]);

const VALID_APP_MODES: ReadonlySet<AppMode> = new Set(['work', 'hobby']);

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const DEFAULT_CATEGORIES: CalendarCategory[] = [
  { id: 'cat-focus', name: 'Focus & Deep Work', colorKey: 'cobalt', visible: true },
  { id: 'cat-meetings', name: 'Meetings', colorKey: 'violet', visible: true },
  { id: 'cat-personal', name: 'Personal', colorKey: 'emerald', visible: true },
  { id: 'cat-health', name: 'Health & Exercise', colorKey: 'amber', visible: true },
  { id: 'cat-errands', name: 'Errands & Admin', colorKey: 'cyan', visible: true },
];

const DEFAULT_KANBAN_COLUMNS: KanbanColumn[] = [
  { id: 'col-backlog', name: 'Backlog', colorKey: 'cobalt', order: 0, isDoneColumn: false },
  { id: 'col-todo', name: 'To Do', colorKey: 'cyan', order: 1, isDoneColumn: false },
  { id: 'col-progress', name: 'In Progress', colorKey: 'amber', order: 2, isDoneColumn: false },
  { id: 'col-done', name: 'Done', colorKey: 'emerald', order: 3, isDoneColumn: true },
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

const COVER_FILENAME_RE = /^cover-[a-f0-9-]+\.(png|jpg|webp|gif)$/i;
const MAX_COVER_IMAGE_BYTES = 6 * 1024 * 1024;

function sanitizeAlbumCoversMap(raw: unknown): Record<string, string> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {};
  }
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    const cleanKey = sanitizeObsidianName(k, 140).toLowerCase();
    if (!cleanKey || typeof v !== 'string') continue;
    const cleanFile = v.trim();
    if (COVER_FILENAME_RE.test(cleanFile)) {
      out[cleanKey] = cleanFile;
    }
  }
  return out;
}

function detectImageExtensionFromBuffer(
  buf: Buffer
): { ext: 'png' | 'jpg' | 'webp' | 'gif'; mime: string } | null {
  if (
    buf.length >= 8 &&
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return { ext: 'png', mime: 'image/png' };
  }
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { ext: 'jpg', mime: 'image/jpeg' };
  }
  if (
    buf.length >= 12 &&
    buf.toString('ascii', 0, 4) === 'RIFF' &&
    buf.toString('ascii', 8, 12) === 'WEBP'
  ) {
    return { ext: 'webp', mime: 'image/webp' };
  }
  if (
    buf.length >= 6 &&
    (buf.toString('ascii', 0, 6) === 'GIF87a' || buf.toString('ascii', 0, 6) === 'GIF89a')
  ) {
    return { ext: 'gif', mime: 'image/gif' };
  }
  return null;
}

function coverMimeFromFilename(fileName: string): string {
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.jpg')) return 'image/jpeg';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.gif')) return 'image/gif';
  return 'application/octet-stream';
}

function attachAlbumCovers(
  library: MusicLibraryState,
  covers?: Record<string, string>
): MusicLibraryState {
  if (!covers) return library;
  return {
    ...library,
    albums: library.albums.map((album) => {
      const fileName = covers[album.title.toLowerCase()];
      return fileName && COVER_FILENAME_RE.test(fileName)
        ? { ...album, coverUrl: `/api/music/covers/${encodeURIComponent(fileName)}` }
        : album;
    }),
  };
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
    ...(linkedPactId ? { linkedPactId } : {}),
    ...(existing?.seriesMasterId ? { seriesMasterId: existing.seriesMasterId } : {}),
    ...(existing?.originalDate ? { originalDate: existing.originalDate } : {}),
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  };
}

function sanitizeSubtasks(raw: unknown): SubtaskItem[] {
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

function sanitizeLabels(raw: unknown): string[] {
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

function validateTaskPayload(
  raw: unknown,
  categories: CalendarCategory[],
  columns: KanbanColumn[],
  sprints: Sprint[],
  existing?: TaskItem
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

  // Keep completed boolean and Done column synchronized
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
    subtasks,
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

  getDataDir(): string {
    return this.dataDir;
  }

  async ensureInitialized(): Promise<CalendarStore> {
    await fs.mkdir(this.dataDir, { recursive: true });
    try {
      const raw = await fs.readFile(this.filePath, 'utf-8');
      const parsed = JSON.parse(raw) as Partial<CalendarStore>;
      const categories =
        Array.isArray(parsed.categories) && parsed.categories.length > 0
          ? parsed.categories
          : DEFAULT_CATEGORIES.map((c) => ({ ...c }));
      const events = Array.isArray(parsed.events) ? parsed.events : [];
      const kanbanColumns =
        Array.isArray(parsed.kanbanColumns) && parsed.kanbanColumns.length > 0
          ? parsed.kanbanColumns
          : DEFAULT_KANBAN_COLUMNS.map((c) => ({ ...c }));
      const tasks = Array.isArray(parsed.tasks)
        ? parsed.tasks.map((t) => ({
            ...t,
            mode: t?.mode === 'hobby' ? ('hobby' as const) : ('work' as const),
          }))
        : [];
      const sprints = Array.isArray(parsed.sprints) ? parsed.sprints : [];

      const pacts = Array.isArray(parsed.pacts) ? parsed.pacts : [];
      const fieldNotes = Array.isArray(parsed.fieldNotes) ? parsed.fieldNotes : [];
      const cognitiveScripts = Array.isArray(parsed.cognitiveScripts)
        ? parsed.cognitiveScripts
        : [];
      const resistanceLogs = Array.isArray(parsed.resistanceLogs)
        ? parsed.resistanceLogs
        : [];
      const plusMinusNext = Array.isArray(parsed.plusMinusNext)
        ? parsed.plusMinusNext
        : [];

      const migrated: CalendarStore = {
        version: 2,
        categories,
        events,
        tasks,
        kanbanColumns,
        sprints,
        musicVaultPath:
          typeof parsed.musicVaultPath === 'string' && parsed.musicVaultPath.trim()
            ? parsed.musicVaultPath.trim()
            : DEFAULT_MUSIC_VAULT_PATH,
        musicAlbumCovers: sanitizeAlbumCoversMap(parsed.musicAlbumCovers),
        pacts,
        fieldNotes,
        cognitiveScripts,
        resistanceLogs,
        plusMinusNext,
        ...(typeof parsed.experimentsExportPath === 'string' &&
        parsed.experimentsExportPath.trim()
          ? { experimentsExportPath: parsed.experimentsExportPath.trim() }
          : {}),
        updatedAt:
          typeof parsed.updatedAt === 'string'
            ? parsed.updatedAt
            : new Date().toISOString(),
      };

      if (
        parsed.version !== 2 ||
        !Array.isArray(parsed.kanbanColumns) ||
        !Array.isArray(parsed.tasks) ||
        !Array.isArray(parsed.sprints) ||
        !Array.isArray(parsed.pacts) ||
        typeof parsed.musicVaultPath !== 'string'
      ) {
        await this.persist(migrated);
      }

      return migrated;
    } catch {
      const initial: CalendarStore = {
        version: 2,
        events: [],
        categories: DEFAULT_CATEGORIES.map((c) => ({ ...c })),
        tasks: [],
        kanbanColumns: DEFAULT_KANBAN_COLUMNS.map((c) => ({ ...c })),
        sprints: [],
        musicVaultPath: DEFAULT_MUSIC_VAULT_PATH,
        musicAlbumCovers: {},
        pacts: [],
        fieldNotes: [],
        cognitiveScripts: [],
        resistanceLogs: [],
        plusMinusNext: [],
        updatedAt: new Date().toISOString(),
      };
      await this.persist(initial);
      return initial;
    }
  }

  async read(): Promise<CalendarStore> {
    return this.ensureInitialized();
  }

  async mutate<T>(
    fn: (
      store: CalendarStore
    ) => Promise<{ store: CalendarStore; result: T }> | { store: CalendarStore; result: T }
  ): Promise<T> {
    let outcome!: T;
    const next = this.writeQueue.then(async () => {
      const current = await this.ensureInitialized();
      const { store, result } = await fn(current);
      store.version = 2;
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

function createDefaultSettings(): AppSettings {
  return {
    themeId: 'midnight-blue',
    hobbyThemeId: 'lavender-dusk',
    appMode: 'work',
    sidebarDefaultOpen: false,
    use24h: false,
    showEarlyHours: false,
    experimentsVisualMode: 'both',
    autoBackupOnClose: true,
    updatedAt: new Date().toISOString(),
  };
}

function sanitizeSettings(raw: unknown, fallback?: AppSettings): AppSettings {
  const base = fallback ?? createDefaultSettings();
  if (!raw || typeof raw !== 'object') {
    return base;
  }
  const obj = raw as Record<string, unknown>;
  const themeId =
    typeof obj.themeId === 'string' && VALID_THEME_IDS.has(obj.themeId as AppThemeId)
      ? (obj.themeId as AppThemeId)
      : base.themeId;
  const hobbyThemeId =
    typeof obj.hobbyThemeId === 'string' &&
    VALID_THEME_IDS.has(obj.hobbyThemeId as AppThemeId)
      ? (obj.hobbyThemeId as AppThemeId)
      : base.hobbyThemeId;
  const appMode =
    typeof obj.appMode === 'string' && VALID_APP_MODES.has(obj.appMode as AppMode)
      ? (obj.appMode as AppMode)
      : base.appMode;
  const sidebarDefaultOpen =
    typeof obj.sidebarDefaultOpen === 'boolean'
      ? obj.sidebarDefaultOpen
      : base.sidebarDefaultOpen;
  const use24h = typeof obj.use24h === 'boolean' ? obj.use24h : base.use24h;
  const showEarlyHours =
    typeof obj.showEarlyHours === 'boolean'
      ? obj.showEarlyHours
      : base.showEarlyHours;
  const experimentsVisualMode =
    typeof obj.experimentsVisualMode === 'string' &&
    VALID_EXPERIMENTS_VISUAL_MODES.has(
      obj.experimentsVisualMode as ExperimentsVisualMode
    )
      ? (obj.experimentsVisualMode as ExperimentsVisualMode)
      : base.experimentsVisualMode;
  const autoBackupOnClose =
    typeof obj.autoBackupOnClose === 'boolean'
      ? obj.autoBackupOnClose
      : base.autoBackupOnClose;

  let backupFolderPath = base.backupFolderPath;
  if (obj.backupFolderPath === null || obj.backupFolderPath === '') {
    backupFolderPath = undefined;
  } else if (typeof obj.backupFolderPath === 'string') {
    const cleanBackup = sanitizeBackupPath(obj.backupFolderPath);
    backupFolderPath = cleanBackup || undefined;
  }

  let workTabOrder = base.workTabOrder
    ? normalizeModeTabOrder('work', base.workTabOrder)
    : normalizeModeTabOrder('work');
  if (obj.workTabOrder === null) {
    workTabOrder = normalizeModeTabOrder('work');
  } else if (Array.isArray(obj.workTabOrder)) {
    workTabOrder = normalizeModeTabOrder(
      'work',
      obj.workTabOrder.filter((v): v is string => typeof v === 'string')
    );
  }

  let hobbyTabOrder = base.hobbyTabOrder
    ? normalizeModeTabOrder('hobby', base.hobbyTabOrder)
    : normalizeModeTabOrder('hobby');
  if (obj.hobbyTabOrder === null) {
    hobbyTabOrder = normalizeModeTabOrder('hobby');
  } else if (Array.isArray(obj.hobbyTabOrder)) {
    hobbyTabOrder = normalizeModeTabOrder(
      'hobby',
      obj.hobbyTabOrder.filter((v): v is string => typeof v === 'string')
    );
  }

  return {
    themeId,
    hobbyThemeId,
    appMode,
    sidebarDefaultOpen,
    use24h,
    showEarlyHours,
    experimentsVisualMode,
    autoBackupOnClose,
    workTabOrder,
    hobbyTabOrder,
    ...(backupFolderPath ? { backupFolderPath } : {}),
    updatedAt:
      typeof obj.updatedAt === 'string' && obj.updatedAt
        ? obj.updatedAt
        : new Date().toISOString(),
  };
}

class LocalSettingsStore {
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
    this.filePath = assertInsideDir(this.dataDir, path.join(this.dataDir, 'settings.json'));
    this.tmpPath = assertInsideDir(this.dataDir, path.join(this.dataDir, 'settings.json.tmp'));
  }

  getSettingsFilePath(): string {
    return this.filePath;
  }

  async ensureInitialized(): Promise<AppSettings> {
    await fs.mkdir(this.dataDir, { recursive: true });
    try {
      const raw = await fs.readFile(this.filePath, 'utf-8');
      const parsed = JSON.parse(raw) as unknown;
      return sanitizeSettings(parsed);
    } catch {
      const initial = createDefaultSettings();
      await this.persist(initial);
      return initial;
    }
  }

  async read(): Promise<AppSettings> {
    return this.ensureInitialized();
  }

  async update(patch: unknown): Promise<AppSettings> {
    let outcome!: AppSettings;
    const next = this.writeQueue.then(async () => {
      const current = await this.ensureInitialized();
      const updated = sanitizeSettings(patch, current);
      updated.updatedAt = new Date().toISOString();
      await this.persist(updated);
      outcome = updated;
    });
    this.writeQueue = next.catch(() => {});
    await next;
    return outcome;
  }

  private async persist(settings: AppSettings): Promise<void> {
    await fs.mkdir(this.dataDir, { recursive: true });
    const serialized = JSON.stringify(settings, null, 2);
    await fs.writeFile(this.tmpPath, serialized, 'utf-8');
    await fs.rename(this.tmpPath, this.filePath);
  }
}

export interface ServerOptions {
  port?: number;
  host?: string;
  dataDir?: string;
  distDir?: string;
  forceStatic?: boolean;
}

export async function startServer(options: ServerOptions = {}): Promise<{
  app: express.Express;
  server: http.Server;
  port: number;
  dataFilePath: string;
  runCloseBackup: () => Promise<void>;
}> {
  const app = express();
  const store = new LocalCalendarStore(options.dataDir);
  const settingsStore = new LocalSettingsStore(options.dataDir);
  const writingStore = new LocalWritingStore(options.dataDir);
  const sheetsStore = new LocalSheetsStore(options.dataDir);
  await Promise.all([
    store.ensureInitialized(),
    settingsStore.ensureInitialized(),
    writingStore.ensureInitialized(),
    sheetsStore.ensureInitialized(),
  ]);
  const coversDir = assertInsideDir(
    store.getDataDir(),
    path.join(store.getDataDir(), 'music-covers')
  );

  const jsonStandard = express.json({ limit: '2mb' });
  const jsonWriting = express.json({ limit: '6mb' });
  const jsonCoverUpload = express.json({ limit: '10mb' });
  const jsonSheetsImport = express.json({ limit: '15mb' });
  const jsonBundleImport = express.json({ limit: '50mb' });
  app.use((req, res, next) => {
    if (req.path === '/api/music/albums/cover' && req.method === 'POST') {
      jsonCoverUpload(req, res, next);
    } else if (req.path === '/api/import' && req.method === 'POST') {
      jsonBundleImport(req, res, next);
    } else if (req.path.startsWith('/api/sheets/import') && req.method === 'POST') {
      jsonSheetsImport(req, res, next);
    } else if (req.path.startsWith('/api/writing')) {
      jsonWriting(req, res, next);
    } else {
      jsonStandard(req, res, next);
    }
  });

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      dataFilePath: store.getDataFilePath(),
      settingsFilePath: settingsStore.getSettingsFilePath(),
    });
  });

  app.get('/api/settings', async (_req: Request, res: Response) => {
    try {
      const settings = await settingsStore.read();
      res.json({
        settings,
        settingsFilePath: settingsStore.getSettingsFilePath(),
      });
    } catch {
      res.status(500).json({ error: 'Failed to read settings file' });
    }
  });

  app.put('/api/settings', async (req: Request, res: Response) => {
    try {
      const settings = await settingsStore.update(req.body);
      res.json({
        settings,
        settingsFilePath: settingsStore.getSettingsFilePath(),
      });
    } catch {
      res.status(400).json({ error: 'Failed to update settings file' });
    }
  });

  app.get('/api/calendar', async (_req: Request, res: Response) => {
    try {
      const [data, settings] = await Promise.all([store.read(), settingsStore.read()]);
      const { activeBackupDir } = resolveBackupRoot(
        store.getDataDir(),
        settings.backupFolderPath
      );
      res.json({
        ...data,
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

  app.post('/api/events', async (req: Request, res: Response) => {
    try {
      const created = await store.mutate((current) => {
        const validated = validateEventPayload(
          req.body,
          current.categories,
          current.tasks
        );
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
            current.tasks,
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

        const validated = validateEventPayload(
          req.body,
          current.categories,
          current.tasks,
          existing
        );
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

  // --- CATEGORIES API ---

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

  // --- TASKS API ---

  app.post('/api/tasks', async (req: Request, res: Response) => {
    try {
      const created = await store.mutate((current) => {
        const validated = validateTaskPayload(
          req.body,
          current.categories,
          current.kanbanColumns,
          current.sprints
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

  app.put('/api/tasks/:id', async (req: Request, res: Response) => {
    const taskId = req.params.id;
    try {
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
          existing
        );
        if ('error' in validated) {
          throw new Error(validated.error);
        }

        const nextTasks = [...current.tasks];
        nextTasks[idx] = validated;

        // Keep linked calendar events synced with task title & category
        const nextEvents = current.events.map((ev) =>
          ev.linkedTaskId === taskId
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

  app.delete('/api/tasks/:id', async (req: Request, res: Response) => {
    const taskId = req.params.id;
    const removeLinkedEvents = req.query.removeLinkedEvents === 'true';

    try {
      const result = await store.mutate((current) => {
        const exists = current.tasks.some((t) => t.id === taskId);
        if (!exists) {
          throw new Error('Task not found');
        }
        const nextTasks = current.tasks.filter((t) => t.id !== taskId);
        const nextEvents = removeLinkedEvents
          ? current.events.filter((ev) => ev.linkedTaskId !== taskId)
          : current.events.map((ev) =>
              ev.linkedTaskId === taskId ? { ...ev, linkedTaskId: undefined } : ev
            );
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

  app.post('/api/tasks/:id/schedule', async (req: Request, res: Response) => {
    const taskId = req.params.id;
    try {
      const created = await store.mutate((current) => {
        const task = current.tasks.find((t) => t.id === taskId);
        if (!task) {
          throw new Error('Task not found');
        }
        const defaultEnd = Math.min(
          1440,
          (Number(req.body?.startMinutes) || 540) + (task.estimatedMinutes ?? 60)
        );
        const eventPayload = {
          title: task.title,
          description: task.description,
          location: typeof req.body?.location === 'string' ? req.body.location : '',
          date: req.body?.date,
          startMinutes: req.body?.startMinutes ?? 540,
          endMinutes: req.body?.endMinutes ?? defaultEnd,
          isAllDay: Boolean(req.body?.isAllDay),
          categoryId: task.categoryId,
          recurrence: req.body?.recurrence ?? { frequency: 'none', interval: 1 },
          linkedTaskId: task.id,
        };
        const validated = validateEventPayload(
          eventPayload,
          current.categories,
          current.tasks
        );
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
      const msg = err instanceof Error ? err.message : 'Unable to schedule task';
      res.status(msg === 'Task not found' ? 404 : 400).json({ error: msg });
    }
  });

  // --- KANBAN COLUMNS API ---

  app.post('/api/columns', async (req: Request, res: Response) => {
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

  app.put('/api/columns/:id', async (req: Request, res: Response) => {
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

  app.delete('/api/columns/:id', async (req: Request, res: Response) => {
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

  app.post('/api/sprints', async (req: Request, res: Response) => {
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

  app.put('/api/sprints/:id', async (req: Request, res: Response) => {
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

        // If completing a sprint and moveIncompleteToBacklog is true, unassign incomplete tasks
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

  app.delete('/api/sprints/:id', async (req: Request, res: Response) => {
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

  // --- OBSIDIAN MUSIC VAULT API ---

  app.get('/api/music', async (_req: Request, res: Response) => {
    try {
      const current = await store.read();
      const vaultPath = current.musicVaultPath || DEFAULT_MUSIC_VAULT_PATH;
      const library = await readMusicLibrary(vaultPath);
      res.json(attachAlbumCovers(library, current.musicAlbumCovers));
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to read Music vault',
      });
    }
  });

  app.put('/api/music/config', async (req: Request, res: Response) => {
    try {
      const cleanPath = sanitizeVaultPath(req.body?.vaultPath);
      if (!cleanPath) {
        res.status(400).json({ error: 'Valid Music folder path is required' });
        return;
      }
      const covers = await store.mutate((current) => ({
        store: { ...current, musicVaultPath: cleanPath },
        result: current.musicAlbumCovers,
      }));
      const library = await readMusicLibrary(cleanPath);
      res.json(attachAlbumCovers(library, covers));
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Failed to update Music folder path',
      });
    }
  });

  app.post('/api/music/init', async (req: Request, res: Response) => {
    try {
      const current = await store.read();
      const requested = sanitizeVaultPath(req.body?.vaultPath);
      const targetPath = requested || current.musicVaultPath || DEFAULT_MUSIC_VAULT_PATH;
      if (requested && requested !== current.musicVaultPath) {
        await store.mutate((st) => ({
          store: { ...st, musicVaultPath: requested },
          result: requested,
        }));
      }
      const library = await initializeMusicVaultStructure(targetPath);
      res.json(attachAlbumCovers(library, current.musicAlbumCovers));
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Failed to initialize Music folder',
      });
    }
  });

  app.post('/api/music/albums', async (req: Request, res: Response) => {
    try {
      const current = await store.read();
      const vaultPath = current.musicVaultPath || DEFAULT_MUSIC_VAULT_PATH;
      const newTitle = sanitizeObsidianName(String(req.body?.title ?? ''), 140);
      const origTitle =
        typeof req.body?.originalTitle === 'string'
          ? sanitizeObsidianName(req.body.originalTitle, 140)
          : '';

      const library = await saveAlbumToVault({
        vaultPath,
        title: String(req.body?.title ?? ''),
        originalTitle:
          typeof req.body?.originalTitle === 'string' ? req.body.originalTitle : undefined,
        artistName: String(req.body?.artistName ?? ''),
        date: String(req.body?.date ?? ''),
        rating: req.body?.rating,
        likedSongs: Array.isArray(req.body?.likedSongs) ? req.body.likedSongs : [],
      });

      let covers = current.musicAlbumCovers;
      if (
        origTitle &&
        newTitle &&
        origTitle.toLowerCase() !== newTitle.toLowerCase() &&
        covers?.[origTitle.toLowerCase()]
      ) {
        covers = await store.mutate((st) => {
          const nextCovers = { ...(st.musicAlbumCovers ?? {}) };
          const existingCover = nextCovers[origTitle.toLowerCase()];
          if (existingCover) {
            delete nextCovers[origTitle.toLowerCase()];
            nextCovers[newTitle.toLowerCase()] = existingCover;
          }
          return {
            store: { ...st, musicAlbumCovers: nextCovers },
            result: nextCovers,
          };
        });
      }

      res.status(201).json(attachAlbumCovers(library, covers));
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Unable to save album markdown',
      });
    }
  });

  app.get('/api/music/covers/:fileName', async (req: Request, res: Response) => {
    try {
      const rawName = String(req.params.fileName ?? '').trim();
      if (!COVER_FILENAME_RE.test(rawName)) {
        res.status(404).end();
        return;
      }
      const filePath = assertInsideDir(coversDir, path.join(coversDir, rawName));
      const data = await fs.readFile(filePath);
      res.setHeader('Content-Type', coverMimeFromFilename(rawName));
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      res.send(data);
    } catch {
      res.status(404).end();
    }
  });

  app.post('/api/music/albums/cover', async (req: Request, res: Response) => {
    try {
      const albumTitle = sanitizeObsidianName(req.body?.albumTitle, 140);
      if (!albumTitle) {
        res.status(400).json({ error: 'Album title is required to link a cover photo' });
        return;
      }
      const dataUrl = typeof req.body?.dataUrl === 'string' ? req.body.dataUrl.trim() : '';
      const match = /^data:(image\/(?:png|jpeg|jpg|webp|gif));base64,([A-Za-z0-9+/=\s]+)$/i.exec(
        dataUrl
      );
      if (!match) {
        res.status(400).json({
          error: 'Invalid image payload. Supported formats: PNG, JPG, WEBP, GIF.',
        });
        return;
      }

      const buf = Buffer.from(match[2].replace(/\s+/g, ''), 'base64');
      if (buf.length === 0 || buf.length > MAX_COVER_IMAGE_BYTES) {
        res.status(400).json({ error: 'Album cover image must be under 6 MB.' });
        return;
      }

      const detected = detectImageExtensionFromBuffer(buf);
      if (!detected) {
        res.status(400).json({
          error: 'Image file could not be verified as PNG, JPG, WEBP, or GIF.',
        });
        return;
      }

      await fs.mkdir(coversDir, { recursive: true });
      const newFileName = `cover-${crypto.randomUUID()}.${detected.ext}`;
      const newPath = assertInsideDir(coversDir, path.join(coversDir, newFileName));
      const tmpPath = assertInsideDir(coversDir, path.join(coversDir, `.tmp-${newFileName}`));
      await fs.writeFile(tmpPath, buf);
      await fs.rename(tmpPath, newPath);

      const key = albumTitle.toLowerCase();
      const { covers, oldFileToRemove } = await store.mutate((current) => {
        const nextCovers = { ...(current.musicAlbumCovers ?? {}) };
        const prevFile = nextCovers[key];
        nextCovers[key] = newFileName;
        const stillReferenced =
          prevFile &&
          prevFile !== newFileName &&
          Object.values(nextCovers).includes(prevFile);
        return {
          store: { ...current, musicAlbumCovers: nextCovers },
          result: {
            covers: nextCovers,
            oldFileToRemove: prevFile && !stillReferenced ? prevFile : undefined,
          },
        };
      });

      if (oldFileToRemove && COVER_FILENAME_RE.test(oldFileToRemove)) {
        try {
          await fs.unlink(assertInsideDir(coversDir, path.join(coversDir, oldFileToRemove)));
        } catch {
          // ignore cleanup failures
        }
      }

      const current = await store.read();
      const vaultPath = current.musicVaultPath || DEFAULT_MUSIC_VAULT_PATH;
      const library = await readMusicLibrary(vaultPath);
      res.status(201).json(attachAlbumCovers(library, covers));
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Unable to upload album cover photo',
      });
    }
  });

  app.delete('/api/music/albums/cover', async (req: Request, res: Response) => {
    try {
      const rawTitle =
        typeof req.body?.albumTitle === 'string'
          ? req.body.albumTitle
          : typeof req.query?.albumTitle === 'string'
            ? req.query.albumTitle
            : '';
      const albumTitle = sanitizeObsidianName(rawTitle, 140);
      if (!albumTitle) {
        res.status(400).json({ error: 'Album title is required' });
        return;
      }
      const key = albumTitle.toLowerCase();
      const { covers, oldFileToRemove } = await store.mutate((current) => {
        const nextCovers = { ...(current.musicAlbumCovers ?? {}) };
        const prevFile = nextCovers[key];
        delete nextCovers[key];
        const stillReferenced =
          prevFile && Object.values(nextCovers).includes(prevFile);
        return {
          store: { ...current, musicAlbumCovers: nextCovers },
          result: {
            covers: nextCovers,
            oldFileToRemove: prevFile && !stillReferenced ? prevFile : undefined,
          },
        };
      });

      if (oldFileToRemove && COVER_FILENAME_RE.test(oldFileToRemove)) {
        try {
          await fs.unlink(assertInsideDir(coversDir, path.join(coversDir, oldFileToRemove)));
        } catch {
          // ignore
        }
      }

      const current = await store.read();
      const vaultPath = current.musicVaultPath || DEFAULT_MUSIC_VAULT_PATH;
      const library = await readMusicLibrary(vaultPath);
      res.json(attachAlbumCovers(library, covers));
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Unable to remove album cover photo',
      });
    }
  });

  app.post('/api/music/artists', async (req: Request, res: Response) => {
    try {
      const current = await store.read();
      const vaultPath = current.musicVaultPath || DEFAULT_MUSIC_VAULT_PATH;
      const rawStatus = req.body?.status;
      const status =
        rawStatus === 'to-listen' || rawStatus === 'para-ouvir'
          ? 'to-listen'
          : 'listened';
      const library = await saveArtistToVault({
        vaultPath,
        name: String(req.body?.name ?? ''),
        status,
        albums: Array.isArray(req.body?.albums) ? req.body.albums : [],
        createFile: req.body?.createFile !== false,
      });
      res.status(201).json(attachAlbumCovers(library, current.musicAlbumCovers));
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Unable to save artist markdown',
      });
    }
  });

  // --- TINY EXPERIMENTS API ---

  app.post('/api/experiments/pacts', async (req: Request, res: Response) => {
    try {
      const result = await store.mutate((current) => {
        const validated = validatePactPayload(
          req.body,
          current.categories,
          current.cognitiveScripts ?? []
        );
        if ('error' in validated) {
          throw new Error(validated.error);
        }
        const nextPacts = [...(current.pacts ?? []), validated];
        return {
          store: { ...current, pacts: nextPacts },
          result: { pact: validated, pacts: nextPacts },
        };
      });
      res.status(201).json(result);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Unable to create pact',
      });
    }
  });

  app.put('/api/experiments/pacts/:id', async (req: Request, res: Response) => {
    const pactId = req.params.id;
    try {
      const result = await store.mutate((current) => {
        const list = current.pacts ?? [];
        const idx = list.findIndex((p) => p.id === pactId);
        if (idx === -1) {
          throw new Error('Pact not found');
        }
        const validated = validatePactPayload(
          req.body,
          current.categories,
          current.cognitiveScripts ?? [],
          list[idx]
        );
        if ('error' in validated) {
          throw new Error(validated.error);
        }
        const nextPacts = [...list];
        nextPacts[idx] = validated;
        return {
          store: { ...current, pacts: nextPacts },
          result: { pact: validated, pacts: nextPacts },
        };
      });
      res.json(result);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to update pact';
      res.status(msg === 'Pact not found' ? 404 : 400).json({ error: msg });
    }
  });

  app.post('/api/experiments/pacts/:id/checkin', async (req: Request, res: Response) => {
    const pactId = req.params.id;
    try {
      const result = await store.mutate((current) => {
        const list = current.pacts ?? [];
        const idx = list.findIndex((p) => p.id === pactId);
        if (idx === -1) {
          throw new Error('Pact not found');
        }
        const existing = list[idx];
        const date: string = isValidDateString(req.body?.date)
          ? req.body.date
          : new Date().toISOString().slice(0, 10);
        const status: PactCheckInStatus =
          req.body?.status === 'skipped-data' ? 'skipped-data' : 'done';
        const note = sanitizeText(req.body?.note, 400);
        const energy: EnergyImpact | undefined =
          req.body?.energy === 'fueled' ||
          req.body?.energy === 'neutral' ||
          req.body?.energy === 'drained'
            ? (req.body.energy as EnergyImpact)
            : undefined;

        const filtered = existing.checkIns.filter((c) => c.date !== date);
        const nextEntry: PactCheckIn = {
          date,
          status,
          ...(note ? { note } : {}),
          ...(energy ? { energy } : {}),
          createdAt: new Date().toISOString(),
        };
        const nextCheckIns: PactCheckIn[] =
          req.body?.remove === true
            ? filtered
            : [...filtered, nextEntry].sort((a, b) => a.date.localeCompare(b.date));

        const updated = {
          ...existing,
          checkIns: nextCheckIns,
          updatedAt: new Date().toISOString(),
        };
        const nextPacts = [...list];
        nextPacts[idx] = updated;
        return {
          store: { ...current, pacts: nextPacts },
          result: { pact: updated, pacts: nextPacts },
        };
      });
      res.json(result);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to log check-in';
      res.status(msg === 'Pact not found' ? 404 : 400).json({ error: msg });
    }
  });

  app.delete('/api/experiments/pacts/:id', async (req: Request, res: Response) => {
    const pactId = req.params.id;
    try {
      const result = await store.mutate((current) => {
        const list = current.pacts ?? [];
        const nextPacts = list.filter((p) => p.id !== pactId);
        if (nextPacts.length === list.length) {
          throw new Error('Pact not found');
        }
        return {
          store: { ...current, pacts: nextPacts },
          result: { pacts: nextPacts },
        };
      });
      res.json(result);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to delete pact';
      res.status(msg === 'Pact not found' ? 404 : 400).json({ error: msg });
    }
  });

  app.post('/api/experiments/field-notes', async (req: Request, res: Response) => {
    try {
      const result = await store.mutate((current) => {
        const validated = validateFieldNotePayload(
          req.body,
          current.pacts ?? []
        );
        if ('error' in validated) {
          throw new Error(validated.error);
        }
        const nextNotes = [validated, ...(current.fieldNotes ?? [])];
        return {
          store: { ...current, fieldNotes: nextNotes },
          result: { fieldNote: validated, fieldNotes: nextNotes },
        };
      });
      res.status(201).json(result);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Unable to save field note',
      });
    }
  });

  app.delete('/api/experiments/field-notes/:id', async (req: Request, res: Response) => {
    const noteId = req.params.id;
    try {
      const result = await store.mutate((current) => {
        const list = current.fieldNotes ?? [];
        const nextNotes = list.filter((n) => n.id !== noteId);
        if (nextNotes.length === list.length) {
          throw new Error('Field note not found');
        }
        return {
          store: { ...current, fieldNotes: nextNotes },
          result: { fieldNotes: nextNotes },
        };
      });
      res.json(result);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to delete field note';
      res.status(msg === 'Field note not found' ? 404 : 400).json({ error: msg });
    }
  });

  app.post('/api/experiments/scripts', async (req: Request, res: Response) => {
    try {
      const result = await store.mutate((current) => {
        const validated = validateScriptPayload(req.body);
        if ('error' in validated) {
          throw new Error(validated.error);
        }
        const nextScripts = [validated, ...(current.cognitiveScripts ?? [])];
        return {
          store: { ...current, cognitiveScripts: nextScripts },
          result: { script: validated, cognitiveScripts: nextScripts },
        };
      });
      res.status(201).json(result);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Unable to save cognitive script',
      });
    }
  });

  app.put('/api/experiments/scripts/:id', async (req: Request, res: Response) => {
    const scriptId = req.params.id;
    try {
      const result = await store.mutate((current) => {
        const list = current.cognitiveScripts ?? [];
        const idx = list.findIndex((s) => s.id === scriptId);
        if (idx === -1) {
          throw new Error('Cognitive script not found');
        }
        const validated = validateScriptPayload(req.body, list[idx]);
        if ('error' in validated) {
          throw new Error(validated.error);
        }
        const nextScripts = [...list];
        nextScripts[idx] = validated;
        return {
          store: { ...current, cognitiveScripts: nextScripts },
          result: { script: validated, cognitiveScripts: nextScripts },
        };
      });
      res.json(result);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to update script';
      res.status(msg === 'Cognitive script not found' ? 404 : 400).json({ error: msg });
    }
  });

  app.delete('/api/experiments/scripts/:id', async (req: Request, res: Response) => {
    const scriptId = req.params.id;
    try {
      const result = await store.mutate((current) => {
        const list = current.cognitiveScripts ?? [];
        const nextScripts = list.filter((s) => s.id !== scriptId);
        if (nextScripts.length === list.length) {
          throw new Error('Cognitive script not found');
        }
        return {
          store: { ...current, cognitiveScripts: nextScripts },
          result: { cognitiveScripts: nextScripts },
        };
      });
      res.json(result);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to delete script';
      res.status(msg === 'Cognitive script not found' ? 404 : 400).json({ error: msg });
    }
  });

  app.post('/api/experiments/resistance', async (req: Request, res: Response) => {
    try {
      const result = await store.mutate((current) => {
        const validated = validateResistancePayload(
          req.body,
          current.pacts ?? []
        );
        if ('error' in validated) {
          throw new Error(validated.error);
        }
        const nextLogs = [validated, ...(current.resistanceLogs ?? [])];
        return {
          store: { ...current, resistanceLogs: nextLogs },
          result: { resistanceLog: validated, resistanceLogs: nextLogs },
        };
      });
      res.status(201).json(result);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Unable to log resistance check-in',
      });
    }
  });

  app.post('/api/experiments/reviews', async (req: Request, res: Response) => {
    try {
      const result = await store.mutate((current) => {
        const validated = validatePlusMinusNextPayload(
          req.body,
          current.pacts ?? []
        );
        if ('error' in validated) {
          throw new Error(validated.error);
        }
        const nextReviews = [validated, ...(current.plusMinusNext ?? [])];
        return {
          store: { ...current, plusMinusNext: nextReviews },
          result: { review: validated, plusMinusNext: nextReviews },
        };
      });
      res.status(201).json(result);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Unable to save Plus-Minus-Next review',
      });
    }
  });

  app.delete('/api/experiments/reviews/:id', async (req: Request, res: Response) => {
    const reviewId = req.params.id;
    try {
      const result = await store.mutate((current) => {
        const list = current.plusMinusNext ?? [];
        const nextReviews = list.filter((r) => r.id !== reviewId);
        if (nextReviews.length === list.length) {
          throw new Error('Review not found');
        }
        return {
          store: { ...current, plusMinusNext: nextReviews },
          result: { plusMinusNext: nextReviews },
        };
      });
      res.json(result);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to delete review';
      res.status(msg === 'Review not found' ? 404 : 400).json({ error: msg });
    }
  });

  app.post('/api/experiments/export-markdown', async (req: Request, res: Response) => {
    try {
      const folderPath = sanitizeVaultPath(req.body?.folderPath);
      if (!folderPath) {
        res.status(400).json({ error: 'Valid Obsidian export folder path is required' });
        return;
      }
      const written = await exportExperimentMarkdownToFolder({
        folderPath,
        fileName: String(req.body?.fileName ?? 'Tiny Experiment Note'),
        markdown: String(req.body?.markdown ?? ''),
      });
      await store.mutate((current) => ({
        store: { ...current, experimentsExportPath: folderPath },
        result: folderPath,
      }));
      res.status(201).json({ filePath: written.filePath, folderPath });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Unable to export Markdown note',
      });
    }
  });

  // --- HOBBY WRITING STUDIO API ---

  app.get('/api/writing', async (_req: Request, res: Response) => {
    try {
      const data = await writingStore.read();
      res.json(data);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Unable to load writing store',
      });
    }
  });

  app.post('/api/writing/active-project', async (req: Request, res: Response) => {
    try {
      const projectId = typeof req.body?.projectId === 'string' ? req.body.projectId.trim() : '';
      const updated = await writingStore.mutate((current) => {
        const exists = current.projects.some((p) => p.id === projectId);
        return {
          store: {
            ...current,
            activeProjectId: exists ? projectId : current.activeProjectId,
          },
          result: exists ? projectId : current.activeProjectId,
        };
      });
      res.json({ activeProjectId: updated });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to switch project' });
    }
  });

  app.post('/api/writing/projects', async (req: Request, res: Response) => {
    try {
      const fields = validateCreateProjectPayload(req.body);
      const now = new Date().toISOString();
      const projectId = `proj-${crypto.randomUUID()}`;
      const chapterId = `chap-${crypto.randomUUID()}`;
      const sceneId = `scene-${crypto.randomUUID()}`;

      const outcome = await writingStore.mutate((current) => {
        const project: WritingProject = {
          id: projectId,
          title: fields.title,
          genre: fields.genre,
          logline: fields.logline,
          targetWordCount: fields.targetWordCount,
          dailyWordGoal: fields.dailyWordGoal,
          ...(fields.exportFolderPath ? { exportFolderPath: fields.exportFolderPath } : {}),
          activeSceneId: sceneId,
          preferredFont: 'serif',
          preferredFontSize: 17,
          createdAt: now,
          updatedAt: now,
        };
        const chapter: WritingChapter = {
          id: chapterId,
          projectId,
          title: 'Chapter 1',
          order: 0,
          summary: '',
          collapsed: false,
          createdAt: now,
          updatedAt: now,
        };
        const scene: WritingScene = {
          id: sceneId,
          projectId,
          chapterId,
          title: 'Opening Scene',
          order: 0,
          status: 'draft',
          contentHtml: '<p></p>',
          wordCount: 0,
          characterCount: 0,
          outlineNotes: '',
          storyNotes: '',
          linkedCardIds: [],
          createdAt: now,
          updatedAt: now,
        };
        const nextStore = {
          ...current,
          projects: [project, ...current.projects],
          chapters: [...current.chapters, chapter],
          scenes: [...current.scenes, scene],
          activeProjectId: project.id,
        };
        return { store: nextStore, result: nextStore };
      });
      res.status(201).json(outcome);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Failed to create writing project',
      });
    }
  });

  app.patch('/api/writing/projects/:id', async (req: Request, res: Response) => {
    try {
      const id = String(req.params.id ?? '').trim();
      const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
      const updated = await writingStore.mutate((current) => {
        const idx = current.projects.findIndex((p) => p.id === id);
        if (idx === -1) throw new Error('Writing project not found');
        const prev = current.projects[idx];
        const validFonts = new Set<WritingFontFamily>(['serif', 'sans', 'mono']);
        const nextProject: WritingProject = {
          ...prev,
          ...(typeof body.title === 'string' && body.title.trim()
            ? { title: body.title.trim().slice(0, 160) }
            : {}),
          ...(typeof body.genre === 'string' ? { genre: body.genre.trim().slice(0, 80) } : {}),
          ...(typeof body.logline === 'string'
            ? { logline: body.logline.replace(/\r\n/g, '\n').trim().slice(0, 1200) }
            : {}),
          ...(body.targetWordCount !== undefined && Number.isFinite(Number(body.targetWordCount))
            ? { targetWordCount: Math.max(0, Math.min(2_000_000, Math.round(Number(body.targetWordCount)))) }
            : {}),
          ...(body.dailyWordGoal !== undefined && Number.isFinite(Number(body.dailyWordGoal))
            ? { dailyWordGoal: Math.max(0, Math.min(100_000, Math.round(Number(body.dailyWordGoal)))) }
            : {}),
          ...(body.exportFolderPath === null || body.exportFolderPath === ''
            ? { exportFolderPath: undefined }
            : typeof body.exportFolderPath === 'string'
              ? { exportFolderPath: body.exportFolderPath.trim().slice(0, 400) }
              : {}),
          ...(typeof body.activeSceneId === 'string'
            ? { activeSceneId: body.activeSceneId.trim().slice(0, 80) }
            : {}),
          ...(typeof body.preferredFont === 'string' && validFonts.has(body.preferredFont as WritingFontFamily)
            ? { preferredFont: body.preferredFont as WritingFontFamily }
            : {}),
          ...(body.preferredFontSize !== undefined &&
          Number.isFinite(Number(body.preferredFontSize)) &&
          Number(body.preferredFontSize) >= 13 &&
          Number(body.preferredFontSize) <= 24
            ? { preferredFontSize: Math.round(Number(body.preferredFontSize)) }
            : {}),
          updatedAt: new Date().toISOString(),
        };
        const projects = [...current.projects];
        projects[idx] = nextProject;
        const nextStore = { ...current, projects };
        return { store: nextStore, result: nextProject };
      });
      res.json(updated);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to update project' });
    }
  });

  app.delete('/api/writing/projects/:id', async (req: Request, res: Response) => {
    try {
      const id = String(req.params.id ?? '').trim();
      const nextStore = await writingStore.mutate((current) => {
        if (!current.projects.some((p) => p.id === id)) {
          throw new Error('Writing project not found');
        }
        const projects = current.projects.filter((p) => p.id !== id);
        const storeOut = {
          ...current,
          projects,
          chapters: current.chapters.filter((c) => c.projectId !== id),
          scenes: current.scenes.filter((s) => s.projectId !== id),
          cards: current.cards.filter((c) => c.projectId !== id),
          snapshots: current.snapshots.filter((sn) => sn.projectId !== id),
          activeProjectId:
            current.activeProjectId === id ? projects[0]?.id : current.activeProjectId,
        };
        return { store: storeOut, result: storeOut };
      });
      res.json(nextStore);
    } catch (err) {
      res.status(404).json({ error: err instanceof Error ? err.message : 'Project not found' });
    }
  });

  app.post('/api/writing/chapters', async (req: Request, res: Response) => {
    try {
      const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
      const projectId = typeof body.projectId === 'string' ? body.projectId.trim() : '';
      const now = new Date().toISOString();
      const result = await writingStore.mutate((current) => {
        if (!current.projects.some((p) => p.id === projectId)) {
          throw new Error('Project not found');
        }
        const projectChapters = current.chapters.filter((c) => c.projectId === projectId);
        const nextOrder =
          projectChapters.reduce((max, c) => Math.max(max, c.order), -1) + 1;
        const chapterId = `chap-${crypto.randomUUID()}`;
        const chapter: WritingChapter = {
          id: chapterId,
          projectId,
          title:
            typeof body.title === 'string' && body.title.trim()
              ? body.title.trim().slice(0, 160)
              : `Chapter ${projectChapters.length + 1}`,
          order: nextOrder,
          summary: typeof body.summary === 'string' ? body.summary.slice(0, 4000) : '',
          collapsed: false,
          createdAt: now,
          updatedAt: now,
        };
        const sceneId = `scene-${crypto.randomUUID()}`;
        const firstScene: WritingScene = {
          id: sceneId,
          projectId,
          chapterId,
          title:
            typeof body.initialSceneTitle === 'string' && body.initialSceneTitle.trim()
              ? body.initialSceneTitle.trim().slice(0, 160)
              : 'Scene 1',
          order: 0,
          status: 'draft',
          contentHtml: '<p></p>',
          wordCount: 0,
          characterCount: 0,
          outlineNotes: '',
          storyNotes: '',
          linkedCardIds: [],
          createdAt: now,
          updatedAt: now,
        };
        const nextStore = {
          ...current,
          chapters: [...current.chapters, chapter],
          scenes: [...current.scenes, firstScene],
        };
        return { store: nextStore, result: { chapter, firstScene } };
      });
      res.status(201).json(result);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to create chapter' });
    }
  });

  app.patch('/api/writing/chapters/:id', async (req: Request, res: Response) => {
    try {
      const id = String(req.params.id ?? '').trim();
      const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
      const updated = await writingStore.mutate((current) => {
        const idx = current.chapters.findIndex((c) => c.id === id);
        if (idx === -1) throw new Error('Chapter not found');
        const prev = current.chapters[idx];
        const nextChapter: WritingChapter = {
          ...prev,
          ...(typeof body.title === 'string' && body.title.trim()
            ? { title: body.title.trim().slice(0, 160) }
            : {}),
          ...(typeof body.summary === 'string' ? { summary: body.summary.slice(0, 4000) } : {}),
          ...(typeof body.collapsed === 'boolean' ? { collapsed: body.collapsed } : {}),
          ...(typeof body.order === 'number' && Number.isFinite(body.order)
            ? { order: body.order }
            : {}),
          updatedAt: new Date().toISOString(),
        };
        const chapters = [...current.chapters];
        chapters[idx] = nextChapter;
        return { store: { ...current, chapters }, result: nextChapter };
      });
      res.json(updated);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to update chapter' });
    }
  });

  app.post('/api/writing/chapters/reorder', async (req: Request, res: Response) => {
    try {
      const orderedIds: string[] = Array.isArray(req.body?.orderedIds)
        ? (req.body.orderedIds as unknown[]).filter((x): x is string => typeof x === 'string')
        : [];
      const orderMap = new Map<string, number>(
        orderedIds.map((id, idx) => [id, idx])
      );
      const chapters = await writingStore.mutate((current) => {
        const nextChapters = current.chapters.map((c) =>
          orderMap.has(c.id) ? { ...c, order: orderMap.get(c.id)! } : c
        );
        return { store: { ...current, chapters: nextChapters }, result: nextChapters };
      });
      res.json({ chapters });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to reorder chapters' });
    }
  });

  app.delete('/api/writing/chapters/:id', async (req: Request, res: Response) => {
    try {
      const id = String(req.params.id ?? '').trim();
      const nextStore = await writingStore.mutate((current) => {
        const target = current.chapters.find((c) => c.id === id);
        if (!target) throw new Error('Chapter not found');
        const storeOut = {
          ...current,
          chapters: current.chapters.filter((c) => c.id !== id),
          scenes: current.scenes.filter((s) => s.chapterId !== id),
        };
        return { store: storeOut, result: storeOut };
      });
      res.json(nextStore);
    } catch (err) {
      res.status(404).json({ error: err instanceof Error ? err.message : 'Chapter not found' });
    }
  });

  app.post('/api/writing/scenes', async (req: Request, res: Response) => {
    try {
      const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
      const projectId = typeof body.projectId === 'string' ? body.projectId.trim() : '';
      const chapterId = typeof body.chapterId === 'string' ? body.chapterId.trim() : '';
      const now = new Date().toISOString();
      const scene = await writingStore.mutate((current) => {
        const chapter = current.chapters.find(
          (c) => c.id === chapterId && c.projectId === projectId
        );
        if (!chapter) throw new Error('Chapter not found');
        const chScenes = current.scenes.filter((s) => s.chapterId === chapterId);
        const nextOrder = chScenes.reduce((max, s) => Math.max(max, s.order), -1) + 1;
        const contentHtml = sanitizeWritingHtml(body.contentHtml);
        const counts = countWordsAndCharsFromHtml(contentHtml);
        const validStatuses = new Set<WritingSceneStatus>(['outline', 'draft', 'revising', 'final']);
        const newScene: WritingScene = {
          id: `scene-${crypto.randomUUID()}`,
          projectId,
          chapterId,
          title:
            typeof body.title === 'string' && body.title.trim()
              ? body.title.trim().slice(0, 160)
              : `Scene ${chScenes.length + 1}`,
          order: nextOrder,
          status:
            typeof body.status === 'string' && validStatuses.has(body.status as WritingSceneStatus)
              ? (body.status as WritingSceneStatus)
              : 'draft',
          contentHtml,
          wordCount: counts.wordCount,
          characterCount: counts.characterCount,
          outlineNotes: typeof body.outlineNotes === 'string' ? body.outlineNotes.slice(0, 20000) : '',
          storyNotes: typeof body.storyNotes === 'string' ? body.storyNotes.slice(0, 20000) : '',
          linkedCardIds: [],
          createdAt: now,
          updatedAt: now,
        };
        return {
          store: { ...current, scenes: [...current.scenes, newScene] },
          result: newScene,
        };
      });
      res.status(201).json(scene);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to create scene' });
    }
  });

  app.patch('/api/writing/scenes/:id', async (req: Request, res: Response) => {
    try {
      const id = String(req.params.id ?? '').trim();
      const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
      const validStatuses = new Set<WritingSceneStatus>(['outline', 'draft', 'revising', 'final']);
      const outcome = await writingStore.mutate((current) => {
        const idx = current.scenes.findIndex((s) => s.id === id);
        if (idx === -1) throw new Error('Scene not found');
        const prev = current.scenes[idx];
        const nextContent =
          body.contentHtml !== undefined ? sanitizeWritingHtml(body.contentHtml) : prev.contentHtml;
        const counts = countWordsAndCharsFromHtml(nextContent);
        const nextDailyLogs =
          body.contentHtml !== undefined
            ? applyDailyWordDelta(current.dailyWordLogs, prev.wordCount, counts.wordCount)
            : current.dailyWordLogs;

        const targetChapterId =
          typeof body.chapterId === 'string' &&
          current.chapters.some((c) => c.id === body.chapterId && c.projectId === prev.projectId)
            ? body.chapterId
            : prev.chapterId;

        const nextScene: WritingScene = {
          ...prev,
          chapterId: targetChapterId,
          ...(typeof body.title === 'string' && body.title.trim()
            ? { title: body.title.trim().slice(0, 160) }
            : {}),
          ...(typeof body.order === 'number' && Number.isFinite(body.order)
            ? { order: body.order }
            : {}),
          ...(typeof body.status === 'string' && validStatuses.has(body.status as WritingSceneStatus)
            ? { status: body.status as WritingSceneStatus }
            : {}),
          contentHtml: nextContent,
          wordCount: counts.wordCount,
          characterCount: counts.characterCount,
          ...(typeof body.outlineNotes === 'string'
            ? { outlineNotes: body.outlineNotes.slice(0, 20000) }
            : {}),
          ...(typeof body.storyNotes === 'string'
            ? { storyNotes: body.storyNotes.slice(0, 20000) }
            : {}),
          ...(Array.isArray(body.linkedCardIds)
            ? {
                linkedCardIds: body.linkedCardIds
                  .filter((cid): cid is string => typeof cid === 'string')
                  .slice(0, 50),
              }
            : {}),
          updatedAt: new Date().toISOString(),
        };

        const scenes = [...current.scenes];
        scenes[idx] = nextScene;

        const projects = current.projects.map((p) =>
          p.id === prev.projectId
            ? { ...p, updatedAt: nextScene.updatedAt }
            : p
        );

        return {
          store: {
            ...current,
            projects,
            scenes,
            dailyWordLogs: nextDailyLogs,
          },
          result: { scene: nextScene, dailyWordLogs: nextDailyLogs },
        };
      });
      res.json(outcome);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to save scene' });
    }
  });

  app.post('/api/writing/scenes/reorder', async (req: Request, res: Response) => {
    try {
      const updates = Array.isArray(req.body?.items) ? req.body.items : [];
      const updateMap = new Map<string, { order: number; chapterId?: string }>();
      for (const item of updates) {
        if (item && typeof item === 'object' && typeof item.id === 'string' && Number.isFinite(Number(item.order))) {
          updateMap.set(item.id, {
            order: Number(item.order),
            ...(typeof item.chapterId === 'string' ? { chapterId: item.chapterId } : {}),
          });
        }
      }
      const scenes = await writingStore.mutate((current) => {
        const nextScenes = current.scenes.map((s) => {
          const patch = updateMap.get(s.id);
          if (!patch) return s;
          return {
            ...s,
            order: patch.order,
            ...(patch.chapterId ? { chapterId: patch.chapterId } : {}),
          };
        });
        return { store: { ...current, scenes: nextScenes }, result: nextScenes };
      });
      res.json({ scenes });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to reorder scenes' });
    }
  });

  app.delete('/api/writing/scenes/:id', async (req: Request, res: Response) => {
    try {
      const id = String(req.params.id ?? '').trim();
      const nextStore = await writingStore.mutate((current) => {
        if (!current.scenes.some((s) => s.id === id)) {
          throw new Error('Scene not found');
        }
        const scenes = current.scenes.filter((s) => s.id !== id);
        return { store: { ...current, scenes }, result: scenes };
      });
      res.json({ scenes: nextStore });
    } catch (err) {
      res.status(404).json({ error: err instanceof Error ? err.message : 'Scene not found' });
    }
  });

  app.post('/api/writing/cards', async (req: Request, res: Response) => {
    try {
      const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
      const projectId = typeof body.projectId === 'string' ? body.projectId.trim() : '';
      const validCats = new Set<WritingCardCategory>(['character', 'setting', 'worldbuilding', 'plot']);
      const now = new Date().toISOString();
      const card = await writingStore.mutate((current) => {
        if (!current.projects.some((p) => p.id === projectId)) {
          throw new Error('Project not found');
        }
        const nextCard: StoryBibleCard = {
          id: `card-${crypto.randomUUID()}`,
          projectId,
          category:
            typeof body.category === 'string' && validCats.has(body.category as WritingCardCategory)
              ? (body.category as WritingCardCategory)
              : 'character',
          name:
            typeof body.name === 'string' && body.name.trim()
              ? body.name.trim().slice(0, 140)
              : 'New Character',
          roleOrTagline:
            typeof body.roleOrTagline === 'string' ? body.roleOrTagline.trim().slice(0, 180) : '',
          summary: typeof body.summary === 'string' ? body.summary.slice(0, 2000) : '',
          details: typeof body.details === 'string' ? body.details.slice(0, 16000) : '',
          tags: Array.isArray(body.tags)
            ? body.tags
                .filter((t): t is string => typeof t === 'string')
                .map((t) => t.trim().slice(0, 40))
                .filter(Boolean)
                .slice(0, 12)
            : [],
          createdAt: now,
          updatedAt: now,
        };
        return {
          store: { ...current, cards: [nextCard, ...current.cards] },
          result: nextCard,
        };
      });
      res.status(201).json(card);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to create Story Bible card' });
    }
  });

  app.patch('/api/writing/cards/:id', async (req: Request, res: Response) => {
    try {
      const id = String(req.params.id ?? '').trim();
      const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
      const validCats = new Set<WritingCardCategory>(['character', 'setting', 'worldbuilding', 'plot']);
      const updated = await writingStore.mutate((current) => {
        const idx = current.cards.findIndex((c) => c.id === id);
        if (idx === -1) throw new Error('Story Bible card not found');
        const prev = current.cards[idx];
        const nextCard: StoryBibleCard = {
          ...prev,
          ...(typeof body.category === 'string' && validCats.has(body.category as WritingCardCategory)
            ? { category: body.category as WritingCardCategory }
            : {}),
          ...(typeof body.name === 'string' && body.name.trim()
            ? { name: body.name.trim().slice(0, 140) }
            : {}),
          ...(typeof body.roleOrTagline === 'string'
            ? { roleOrTagline: body.roleOrTagline.trim().slice(0, 180) }
            : {}),
          ...(typeof body.summary === 'string' ? { summary: body.summary.slice(0, 2000) } : {}),
          ...(typeof body.details === 'string' ? { details: body.details.slice(0, 16000) } : {}),
          ...(Array.isArray(body.tags)
            ? {
                tags: body.tags
                  .filter((t): t is string => typeof t === 'string')
                  .map((t) => t.trim().slice(0, 40))
                  .filter(Boolean)
                  .slice(0, 12),
              }
            : {}),
          updatedAt: new Date().toISOString(),
        };
        const cards = [...current.cards];
        cards[idx] = nextCard;
        return { store: { ...current, cards }, result: nextCard };
      });
      res.json(updated);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to update card' });
    }
  });

  app.delete('/api/writing/cards/:id', async (req: Request, res: Response) => {
    try {
      const id = String(req.params.id ?? '').trim();
      await writingStore.mutate((current) => {
        if (!current.cards.some((c) => c.id === id)) throw new Error('Card not found');
        return {
          store: {
            ...current,
            cards: current.cards.filter((c) => c.id !== id),
            scenes: current.scenes.map((s) => ({
              ...s,
              linkedCardIds: s.linkedCardIds.filter((cid) => cid !== id),
            })),
          },
          result: true,
        };
      });
      res.json({ deleted: id });
    } catch (err) {
      res.status(404).json({ error: err instanceof Error ? err.message : 'Card not found' });
    }
  });

  app.post('/api/writing/snapshots', async (req: Request, res: Response) => {
    try {
      const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
      const sceneId = typeof body.sceneId === 'string' ? body.sceneId.trim() : '';
      const labelInput = typeof body.label === 'string' ? body.label.trim().slice(0, 140) : '';
      const snapshot = await writingStore.mutate((current) => {
        const scene = current.scenes.find((s) => s.id === sceneId);
        if (!scene) throw new Error('Scene not found');
        const contentHtml =
          body.contentHtml !== undefined ? sanitizeWritingHtml(body.contentHtml) : scene.contentHtml;
        const counts = countWordsAndCharsFromHtml(contentHtml);
        const now = new Date().toISOString();
        const snap: WritingSnapshot = {
          id: `snap-${crypto.randomUUID()}`,
          projectId: scene.projectId,
          sceneId: scene.id,
          sceneTitle: scene.title,
          label: labelInput || `Snapshot (${counts.wordCount} words)`,
          contentHtml,
          wordCount: counts.wordCount,
          createdAt: now,
        };
        const nextSnapshots = [snap, ...current.snapshots].slice(0, 500);
        return { store: { ...current, snapshots: nextSnapshots }, result: snap };
      });
      res.status(201).json(snapshot);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to create snapshot' });
    }
  });

  app.post('/api/writing/snapshots/:id/restore', async (req: Request, res: Response) => {
    try {
      const id = String(req.params.id ?? '').trim();
      const outcome = await writingStore.mutate((current) => {
        const snap = current.snapshots.find((s) => s.id === id);
        if (!snap) throw new Error('Snapshot not found');
        const sceneIdx = current.scenes.findIndex((s) => s.id === snap.sceneId);
        if (sceneIdx === -1) throw new Error('Target scene no longer exists');
        const currentScene = current.scenes[sceneIdx];
        const now = new Date().toISOString();

        // Save automatic safety backup snapshot before overwriting
        const safetySnap: WritingSnapshot = {
          id: `snap-${crypto.randomUUID()}`,
          projectId: currentScene.projectId,
          sceneId: currentScene.id,
          sceneTitle: currentScene.title,
          label: `Auto-backup before restoring "${snap.label}"`,
          contentHtml: currentScene.contentHtml,
          wordCount: currentScene.wordCount,
          createdAt: now,
        };

        const restoredHtml = sanitizeWritingHtml(snap.contentHtml);
        const counts = countWordsAndCharsFromHtml(restoredHtml);
        const updatedScene: WritingScene = {
          ...currentScene,
          contentHtml: restoredHtml,
          wordCount: counts.wordCount,
          characterCount: counts.characterCount,
          updatedAt: now,
        };
        const scenes = [...current.scenes];
        scenes[sceneIdx] = updatedScene;

        const snapshots = [safetySnap, ...current.snapshots].slice(0, 500);
        return {
          store: { ...current, scenes, snapshots },
          result: { scene: updatedScene, safetySnapshot: safetySnap, snapshots },
        };
      });
      res.json(outcome);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to restore snapshot' });
    }
  });

  app.delete('/api/writing/snapshots/:id', async (req: Request, res: Response) => {
    try {
      const id = String(req.params.id ?? '').trim();
      await writingStore.mutate((current) => {
        if (!current.snapshots.some((s) => s.id === id)) throw new Error('Snapshot not found');
        return {
          store: { ...current, snapshots: current.snapshots.filter((s) => s.id !== id) },
          result: true,
        };
      });
      res.json({ deleted: id });
    } catch (err) {
      res.status(404).json({ error: err instanceof Error ? err.message : 'Snapshot not found' });
    }
  });

  app.post('/api/writing/export-folder', async (req: Request, res: Response) => {
    try {
      const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
      const projectId = typeof body.projectId === 'string' ? body.projectId.trim() : '';
      const format =
        body.format === 'md' || body.format === 'txt' || body.format === 'html'
          ? body.format
          : 'html';
      const folderPath = typeof body.folderPath === 'string' ? body.folderPath.trim() : '';

      const data = await writingStore.read();
      const project = data.projects.find((p) => p.id === projectId);
      if (!project) {
        res.status(404).json({ error: 'Writing project not found' });
        return;
      }

      const targetFolder = folderPath || project.exportFolderPath || '';
      const result = await exportWritingProjectToFolder({
        folderPath: targetFolder,
        project,
        chapters: data.chapters.filter((c) => c.projectId === project.id),
        scenes: data.scenes.filter((s) => s.projectId === project.id),
        cards: data.cards.filter((c) => c.projectId === project.id),
        format,
      });

      if (folderPath && folderPath !== project.exportFolderPath) {
        await writingStore.mutate((current) => ({
          store: {
            ...current,
            projects: current.projects.map((p) =>
              p.id === project.id ? { ...p, exportFolderPath: folderPath } : p
            ),
          },
          result: true,
        }));
      }

      res.status(201).json(result);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Failed to export writing folder',
      });
    }
  });

  // --- FINANCE SHEETS API (Work Mode) ---

  const VALID_SHEET_TYPES: ReadonlySet<SheetMovementType> = new Set([
    'income',
    'expense',
    'transfer',
    'reserve',
  ]);

  app.get('/api/sheets', async (_req: Request, res: Response) => {
    try {
      // Automatically materialize any due monthly recurring occurrences when months arrive
      const currentMonth = getCurrentMonthKey();
      const data = await sheetsStore.mutate((current) => {
        const missing = findMissingRecurringOccurrences(current, currentMonth);
        if (missing.length === 0) {
          return { store: current, result: current };
        }
        const nextStore = {
          ...current,
          movements: [...current.movements, ...missing],
        };
        return { store: nextStore, result: nextStore };
      });
      res.json(data);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Unable to load sheets store',
      });
    }
  });

  app.put('/api/sheets/config', async (req: Request, res: Response) => {
    try {
      const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
      const updated = await sheetsStore.mutate((current) => {
        const startMonth =
          body.startMonth !== undefined
            ? normalizeMonthKey(String(body.startMonth)) ?? current.configuration.startMonth
            : current.configuration.startMonth;
        const extraFutureMonths =
          body.extraFutureMonths !== undefined && Number.isFinite(Number(body.extraFutureMonths))
            ? Math.max(0, Math.min(36, Math.round(Number(body.extraFutureMonths))))
            : current.configuration.extraFutureMonths;
        const lowBalanceThresholdEur =
          body.lowBalanceThresholdEur !== undefined && Number.isFinite(Number(body.lowBalanceThresholdEur))
            ? Math.max(0, Math.min(1_000_000, roundEur(Number(body.lowBalanceThresholdEur))))
            : current.configuration.lowBalanceThresholdEur;

        const nextStore = {
          ...current,
          configuration: {
            ...current.configuration,
            startMonth,
            extraFutureMonths,
            lowBalanceThresholdEur,
          },
        };
        return { store: nextStore, result: nextStore };
      });
      res.json(updated);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to update sheet settings' });
    }
  });

  app.post('/api/sheets/locations', async (req: Request, res: Response) => {
    try {
      const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
      const name = sanitizeText(body.name, 80);
      if (!name) throw new Error('Account name is required');
      const initialBalanceEur = Number.isFinite(Number(body.initialBalanceEur))
        ? roundEur(Number(body.initialBalanceEur))
        : 0;
      const updated = await sheetsStore.mutate((current) => {
        const now = new Date().toISOString();
        const maxOrder = current.locations.reduce((m, l) => Math.max(m, l.order), -1);
        const created: SheetAccountLocation = {
          id: `loc-${crypto.randomUUID()}`,
          name,
          initialBalanceEur,
          archived: false,
          order: maxOrder + 1,
          createdAt: now,
          updatedAt: now,
        };
        const nextStore = { ...current, locations: [...current.locations, created] };
        return { store: nextStore, result: nextStore };
      });
      res.status(201).json(updated);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to create account' });
    }
  });

  app.put('/api/sheets/locations/:id', async (req: Request, res: Response) => {
    try {
      const id = String(req.params.id ?? '').trim();
      const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
      const updated = await sheetsStore.mutate((current) => {
        const idx = current.locations.findIndex((l) => l.id === id);
        if (idx === -1) throw new Error('Account not found');
        const prev = current.locations[idx];
        const next: SheetAccountLocation = {
          ...prev,
          name: body.name !== undefined ? sanitizeText(body.name, 80) || prev.name : prev.name,
          initialBalanceEur:
            body.initialBalanceEur !== undefined && Number.isFinite(Number(body.initialBalanceEur))
              ? roundEur(Number(body.initialBalanceEur))
              : prev.initialBalanceEur,
          archived: typeof body.archived === 'boolean' ? body.archived : prev.archived,
          order:
            body.order !== undefined && Number.isFinite(Number(body.order))
              ? Number(body.order)
              : prev.order,
          updatedAt: new Date().toISOString(),
        };
        const locations = [...current.locations];
        locations[idx] = next;
        const nextStore = { ...current, locations };
        return { store: nextStore, result: nextStore };
      });
      res.json(updated);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to update account' });
    }
  });

  app.delete('/api/sheets/locations/:id', async (req: Request, res: Response) => {
    try {
      const id = String(req.params.id ?? '').trim();
      const updated = await sheetsStore.mutate((current) => {
        const activeCount = current.locations.filter((l) => !l.archived).length;
        const target = current.locations.find((l) => l.id === id);
        if (!target) throw new Error('Account not found');
        if (!target.archived && activeCount <= 1) {
          throw new Error('At least one active account is required');
        }
        const usedInMovements = current.movements.some(
          (m) => m.locationId === id || m.toLocationId === id
        );
        const locations = usedInMovements
          ? current.locations.map((l) => (l.id === id ? { ...l, archived: true } : l))
          : current.locations.filter((l) => l.id !== id);
        const nextStore = { ...current, locations };
        return { store: nextStore, result: nextStore };
      });
      res.json(updated);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to remove account' });
    }
  });

  app.post('/api/sheets/goals', async (req: Request, res: Response) => {
    try {
      const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
      const name = sanitizeText(body.name, 80);
      if (!name) throw new Error('Goal name is required');
      const initialBalanceEur = Number.isFinite(Number(body.initialBalanceEur))
        ? roundEur(Number(body.initialBalanceEur))
        : 0;
      const targetRaw =
        body.targetEur === null || body.targetEur === undefined || body.targetEur === ''
          ? null
          : Number(body.targetEur);
      const targetEur =
        targetRaw !== null && Number.isFinite(targetRaw) && targetRaw > 0
          ? roundEur(targetRaw)
          : null;

      const updated = await sheetsStore.mutate((current) => {
        const now = new Date().toISOString();
        const maxOrder = current.goals.reduce((m, g) => Math.max(m, g.order), -1);
        const created: SheetSavingsGoal = {
          id: `goal-${crypto.randomUUID()}`,
          name,
          initialBalanceEur,
          targetEur,
          isDefaultFree: false,
          archived: false,
          order: maxOrder + 1,
          createdAt: now,
          updatedAt: now,
        };
        const nextStore = { ...current, goals: [...current.goals, created] };
        return { store: nextStore, result: nextStore };
      });
      res.status(201).json(updated);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to create goal' });
    }
  });

  app.put('/api/sheets/goals/:id', async (req: Request, res: Response) => {
    try {
      const id = String(req.params.id ?? '').trim();
      const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
      const updated = await sheetsStore.mutate((current) => {
        const idx = current.goals.findIndex((g) => g.id === id);
        if (idx === -1) throw new Error('Goal not found');
        const prev = current.goals[idx];
        const targetEur =
          body.targetEur === undefined
            ? prev.targetEur
            : body.targetEur === null || body.targetEur === ''
              ? null
              : Number.isFinite(Number(body.targetEur)) && Number(body.targetEur) > 0
                ? roundEur(Number(body.targetEur))
                : null;
        const next: SheetSavingsGoal = {
          ...prev,
          name:
            prev.isDefaultFree
              ? prev.name
              : body.name !== undefined
                ? sanitizeText(body.name, 80) || prev.name
                : prev.name,
          initialBalanceEur:
            body.initialBalanceEur !== undefined && Number.isFinite(Number(body.initialBalanceEur))
              ? roundEur(Number(body.initialBalanceEur))
              : prev.initialBalanceEur,
          targetEur: prev.isDefaultFree ? null : targetEur,
          archived: prev.isDefaultFree
            ? false
            : typeof body.archived === 'boolean'
              ? body.archived
              : prev.archived,
          order:
            body.order !== undefined && Number.isFinite(Number(body.order))
              ? Number(body.order)
              : prev.order,
          updatedAt: new Date().toISOString(),
        };
        const goals = [...current.goals];
        goals[idx] = next;
        const nextStore = { ...current, goals };
        return { store: nextStore, result: nextStore };
      });
      res.json(updated);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to update goal' });
    }
  });

  app.delete('/api/sheets/goals/:id', async (req: Request, res: Response) => {
    try {
      const id = String(req.params.id ?? '').trim();
      const updated = await sheetsStore.mutate((current) => {
        const target = current.goals.find((g) => g.id === id);
        if (!target) throw new Error('Goal not found');
        if (target.isDefaultFree) throw new Error('The Free envelope cannot be deleted');
        const usedInMovements = current.movements.some(
          (m) => m.goalId === id || m.toGoalId === id
        );
        const goals = usedInMovements
          ? current.goals.map((g) => (g.id === id ? { ...g, archived: true } : g))
          : current.goals.filter((g) => g.id !== id);
        const nextStore = { ...current, goals };
        return { store: nextStore, result: nextStore };
      });
      res.json(updated);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to remove goal' });
    }
  });

  app.post('/api/sheets/movements', async (req: Request, res: Response) => {
    try {
      const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
      const date = typeof body.date === 'string' && isValidDateString(body.date) ? body.date : '';
      if (!date) throw new Error('Valid YYYY-MM-DD date is required');
      const type = VALID_SHEET_TYPES.has(body.type as SheetMovementType)
        ? (body.type as SheetMovementType)
        : 'expense';
      const amountEur = Number.isFinite(Number(body.amountEur))
        ? Math.max(0, roundEur(Math.abs(Number(body.amountEur))))
        : 0;
      if (amountEur <= 0) throw new Error('Amount must be greater than €0.00');
      const description = sanitizeText(body.description, 220);

      const updated = await sheetsStore.mutate((current) => {
        const now = new Date().toISOString();
        const freeGoalId = current.goals.find((g) => g.isDefaultFree)?.id ?? current.goals[0].id;
        const locationId = sanitizeText(body.locationId, 80);
        const toLocationId = sanitizeText(body.toLocationId, 80) || undefined;
        const goalId = sanitizeText(body.goalId, 80) || freeGoalId;
        const toGoalId = sanitizeText(body.toGoalId, 80) || undefined;

        const created: SheetMovement = {
          id: `mov-${crypto.randomUUID()}`,
          date,
          type,
          description,
          amountEur,
          locationId,
          ...(type === 'transfer' && toLocationId ? { toLocationId } : {}),
          goalId,
          ...(type === 'reserve' && toGoalId ? { toGoalId } : {}),
          createdAt: now,
          updatedAt: now,
        };
        const nextStore = { ...current, movements: [created, ...current.movements] };
        return { store: nextStore, result: nextStore };
      });
      res.status(201).json(updated);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to save movement' });
    }
  });

  app.put('/api/sheets/movements/:id', async (req: Request, res: Response) => {
    try {
      const id = String(req.params.id ?? '').trim();
      const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
      const updated = await sheetsStore.mutate((current) => {
        const idx = current.movements.findIndex((m) => m.id === id);
        if (idx === -1) throw new Error('Movement not found');
        const prev = current.movements[idx];
        const freeGoalId = current.goals.find((g) => g.isDefaultFree)?.id ?? current.goals[0].id;
        const nextType =
          body.type !== undefined && VALID_SHEET_TYPES.has(body.type as SheetMovementType)
            ? (body.type as SheetMovementType)
            : prev.type;
        const nextDate =
          body.date !== undefined
            ? isValidDateString(body.date)
              ? body.date
              : (() => {
                  throw new Error('Valid YYYY-MM-DD date is required');
                })()
            : prev.date;
        const nextAmount =
          body.amountEur !== undefined
            ? Number.isFinite(Number(body.amountEur)) && Number(body.amountEur) > 0
              ? roundEur(Math.abs(Number(body.amountEur)))
              : (() => {
                  throw new Error('Amount must be greater than €0.00');
                })()
            : prev.amountEur;

        const next: SheetMovement = {
          ...prev,
          date: nextDate,
          type: nextType,
          description:
            body.description !== undefined
              ? sanitizeText(body.description, 220)
              : prev.description,
          amountEur: nextAmount,
          locationId:
            body.locationId !== undefined
              ? sanitizeText(body.locationId, 80)
              : prev.locationId,
          toLocationId:
            nextType === 'transfer'
              ? body.toLocationId !== undefined
                ? sanitizeText(body.toLocationId, 80) || undefined
                : prev.toLocationId
              : undefined,
          goalId:
            body.goalId !== undefined
              ? sanitizeText(body.goalId, 80) || freeGoalId
              : prev.goalId || freeGoalId,
          toGoalId:
            nextType === 'reserve'
              ? body.toGoalId !== undefined
                ? sanitizeText(body.toGoalId, 80) || undefined
                : prev.toGoalId
              : undefined,
          updatedAt: new Date().toISOString(),
        };
        const movements = [...current.movements];
        movements[idx] = next;
        const nextStore = { ...current, movements };
        return { store: nextStore, result: nextStore };
      });
      res.json(updated);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to update movement' });
    }
  });

  app.delete('/api/sheets/movements/:id', async (req: Request, res: Response) => {
    try {
      const id = String(req.params.id ?? '').trim();
      const updated = await sheetsStore.mutate((current) => {
        const target = current.movements.find((m) => m.id === id);
        if (!target) throw new Error('Movement not found');
        const dismissed = new Set(current.dismissedRecurringKeys);
        if (target.recurringRuleId && target.recurringMonth) {
          dismissed.add(`${target.recurringRuleId}::${target.recurringMonth}`);
        }
        const nextStore = {
          ...current,
          movements: current.movements.filter((m) => m.id !== id),
          dismissedRecurringKeys: Array.from(dismissed).slice(-5000),
        };
        return { store: nextStore, result: nextStore };
      });
      res.json(updated);
    } catch (err) {
      res.status(404).json({ error: err instanceof Error ? err.message : 'Movement not found' });
    }
  });

  app.post('/api/sheets/recurring', async (req: Request, res: Response) => {
    try {
      const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
      const type = VALID_SHEET_TYPES.has(body.type as SheetMovementType)
        ? (body.type as SheetMovementType)
        : 'expense';
      const amountEur = Number.isFinite(Number(body.amountEur))
        ? Math.max(0, roundEur(Math.abs(Number(body.amountEur))))
        : 0;
      if (amountEur <= 0) throw new Error('Amount must be greater than €0.00');
      const description = sanitizeText(body.description, 220) || 'Monthly recurring entry';
      const dayOfMonth = Number.isFinite(Number(body.dayOfMonth))
        ? Math.max(1, Math.min(28, Math.round(Number(body.dayOfMonth))))
        : 1;
      const startMonth =
        normalizeMonthKey(String(body.startMonth ?? '')) ?? getCurrentMonthKey();
      const endMonth = normalizeMonthKey(String(body.endMonth ?? '')) ?? undefined;

      const updated = await sheetsStore.mutate((current) => {
        const now = new Date().toISOString();
        const freeGoalId = current.goals.find((g) => g.isDefaultFree)?.id ?? current.goals[0].id;
        const rule: SheetRecurringRule = {
          id: `rec-${crypto.randomUUID()}`,
          active: typeof body.active === 'boolean' ? body.active : true,
          dayOfMonth,
          type,
          description,
          amountEur,
          locationId: sanitizeText(body.locationId, 80) || current.locations[0].id,
          ...(type === 'transfer' && sanitizeText(body.toLocationId, 80)
            ? { toLocationId: sanitizeText(body.toLocationId, 80) }
            : {}),
          goalId: sanitizeText(body.goalId, 80) || freeGoalId,
          ...(type === 'reserve' && sanitizeText(body.toGoalId, 80)
            ? { toGoalId: sanitizeText(body.toGoalId, 80) }
            : {}),
          startMonth,
          ...(endMonth ? { endMonth } : {}),
          createdAt: now,
          updatedAt: now,
        };
        const withRule = { ...current, recurringRules: [rule, ...current.recurringRules] };
        const materialized =
          body.applyNow !== false
            ? findMissingRecurringOccurrences(withRule, getCurrentMonthKey())
            : [];
        const nextStore = {
          ...withRule,
          movements: [...materialized, ...withRule.movements],
        };
        return { store: nextStore, result: nextStore };
      });
      res.status(201).json(updated);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to create recurring rule' });
    }
  });

  app.put('/api/sheets/recurring/:id', async (req: Request, res: Response) => {
    try {
      const id = String(req.params.id ?? '').trim();
      const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
      const updated = await sheetsStore.mutate((current) => {
        const idx = current.recurringRules.findIndex((r) => r.id === id);
        if (idx === -1) throw new Error('Recurring rule not found');
        const prev = current.recurringRules[idx];
        const nextType =
          body.type !== undefined && VALID_SHEET_TYPES.has(body.type as SheetMovementType)
            ? (body.type as SheetMovementType)
            : prev.type;
        const next: SheetRecurringRule = {
          ...prev,
          active: typeof body.active === 'boolean' ? body.active : prev.active,
          dayOfMonth:
            body.dayOfMonth !== undefined && Number.isFinite(Number(body.dayOfMonth))
              ? Math.max(1, Math.min(28, Math.round(Number(body.dayOfMonth))))
              : prev.dayOfMonth,
          type: nextType,
          description:
            body.description !== undefined
              ? sanitizeText(body.description, 220) || prev.description
              : prev.description,
          amountEur:
            body.amountEur !== undefined && Number.isFinite(Number(body.amountEur)) && Number(body.amountEur) > 0
              ? roundEur(Math.abs(Number(body.amountEur)))
              : prev.amountEur,
          locationId:
            body.locationId !== undefined
              ? sanitizeText(body.locationId, 80) || prev.locationId
              : prev.locationId,
          toLocationId:
            nextType === 'transfer'
              ? body.toLocationId !== undefined
                ? sanitizeText(body.toLocationId, 80) || undefined
                : prev.toLocationId
              : undefined,
          goalId:
            body.goalId !== undefined
              ? sanitizeText(body.goalId, 80) || prev.goalId
              : prev.goalId,
          toGoalId:
            nextType === 'reserve'
              ? body.toGoalId !== undefined
                ? sanitizeText(body.toGoalId, 80) || undefined
                : prev.toGoalId
              : undefined,
          startMonth:
            body.startMonth !== undefined
              ? normalizeMonthKey(String(body.startMonth)) ?? prev.startMonth
              : prev.startMonth,
          endMonth:
            body.endMonth === null || body.endMonth === ''
              ? undefined
              : body.endMonth !== undefined
                ? normalizeMonthKey(String(body.endMonth)) ?? prev.endMonth
                : prev.endMonth,
          updatedAt: new Date().toISOString(),
        };
        const recurringRules = [...current.recurringRules];
        recurringRules[idx] = next;
        const nextStore = { ...current, recurringRules };
        return { store: nextStore, result: nextStore };
      });
      res.json(updated);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to update recurring rule' });
    }
  });

  app.delete('/api/sheets/recurring/:id', async (req: Request, res: Response) => {
    try {
      const id = String(req.params.id ?? '').trim();
      const updated = await sheetsStore.mutate((current) => {
        if (!current.recurringRules.some((r) => r.id === id)) {
          throw new Error('Recurring rule not found');
        }
        const nextStore = {
          ...current,
          recurringRules: current.recurringRules.filter((r) => r.id !== id),
        };
        return { store: nextStore, result: nextStore };
      });
      res.json(updated);
    } catch (err) {
      res.status(404).json({ error: err instanceof Error ? err.message : 'Recurring rule not found' });
    }
  });

  app.post('/api/sheets/recurring/apply', async (req: Request, res: Response) => {
    try {
      const upToMonth =
        typeof req.body?.upToMonth === 'string'
          ? normalizeMonthKey(req.body.upToMonth) ?? getCurrentMonthKey()
          : getCurrentMonthKey();
      const outcome = await sheetsStore.mutate((current) => {
        const created = findMissingRecurringOccurrences(current, upToMonth);
        const nextStore =
          created.length > 0
            ? { ...current, movements: [...created, ...current.movements] }
            : current;
        return {
          store: nextStore,
          result: { store: nextStore, appliedCount: created.length },
        };
      });
      res.json(outcome);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to apply recurring rules' });
    }
  });

  app.post('/api/sheets/import/preview', async (req: Request, res: Response) => {
    try {
      const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
      const parsed = await parseFinanceImportInput({
        fileName: typeof body.fileName === 'string' ? body.fileName : undefined,
        mimeType: typeof body.mimeType === 'string' ? body.mimeType : undefined,
        base64Content: typeof body.base64Content === 'string' ? body.base64Content : undefined,
        textContent: typeof body.textContent === 'string' ? body.textContent : undefined,
      });
      const current = await sheetsStore.read();
      const preview = previewFinanceImport(current, parsed);
      res.json({ preview, parsed });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Could not parse spreadsheet file',
      });
    }
  });

  app.post('/api/sheets/import/commit', async (req: Request, res: Response) => {
    try {
      const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
      const mode = body.mode === 'replace' ? 'replace' : 'merge';
      const parsed =
        body.parsed && typeof body.parsed === 'object'
          ? (body.parsed as Parameters<typeof applyFinanceImportToStore>[1])
          : await parseFinanceImportInput({
              fileName: typeof body.fileName === 'string' ? body.fileName : undefined,
              mimeType: typeof body.mimeType === 'string' ? body.mimeType : undefined,
              base64Content: typeof body.base64Content === 'string' ? body.base64Content : undefined,
              textContent: typeof body.textContent === 'string' ? body.textContent : undefined,
            });

      const outcome = await sheetsStore.mutate((current) => {
        const applied = applyFinanceImportToStore(current, parsed, mode);
        return { store: applied.store, result: applied };
      });
      res.json(outcome);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Failed to import finance sheet',
      });
    }
  });

  app.get('/api/sheets/export', async (req: Request, res: Response) => {
    try {
      const rawFmt = String(req.query?.format ?? 'xlsx').toLowerCase();
      const format = rawFmt === 'csv' || rawFmt === 'json' ? rawFmt : 'xlsx';
      const current = await sheetsStore.read();
      const payload = await buildFinanceExportPayload(current, format);
      res.setHeader('Content-Type', payload.contentType);
      res.setHeader('Content-Disposition', `attachment; filename="${payload.filename}"`);
      res.send(payload.buffer);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to export finance sheet',
      });
    }
  });

  // --- BACKUP & RESTORE API ---

  async function runFullBackupWithTrigger(trigger: 'manual' | 'on-close') {
    const [calendarData, settingsData, writingData, sheetsData] = await Promise.all([
      store.read(),
      settingsStore.read(),
      writingStore.read(),
      sheetsStore.read(),
    ]);
    return createFullBackupSnapshot({
      dataDir: store.getDataDir(),
      calendarData,
      settingsData,
      writingData,
      sheetsData,
      trigger,
    });
  }

  async function applyCalendarAndAssetImport(
    rawPayload: Record<string, unknown>,
    mode: 'merge' | 'replace',
    options?: { skipAssetRestore?: boolean; settingsPatch?: unknown }
  ) {
    const rawCategories = Array.isArray(rawPayload.categories) ? rawPayload.categories : [];
    const rawEvents = Array.isArray(rawPayload.events) ? rawPayload.events : [];
    const rawColumns = Array.isArray(rawPayload.kanbanColumns)
      ? rawPayload.kanbanColumns
      : [];
    const rawSprints = Array.isArray(rawPayload.sprints) ? rawPayload.sprints : [];
    const rawTasks = Array.isArray(rawPayload.tasks) ? rawPayload.tasks : [];

    const incomingVaultPath =
      typeof rawPayload.musicVaultPath === 'string' && rawPayload.musicVaultPath.trim()
        ? sanitizeVaultPath(rawPayload.musicVaultPath)
        : '';

    const result = await store.mutate(async (current) => {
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

      const sanitizedCols: KanbanColumn[] = [];
      for (const col of rawColumns) {
        if (!col || typeof col !== 'object') continue;
        const record = col as Record<string, unknown>;
        const id = sanitizeText(record.id, 80) || `col-${crypto.randomUUID()}`;
        const name = sanitizeText(record.name, 48);
        if (!name) continue;
        const colorKey = VALID_COLOR_KEYS.has(record.colorKey as CategoryColorKey)
          ? (record.colorKey as CategoryColorKey)
          : 'cobalt';
        sanitizedCols.push({
          id,
          name,
          colorKey,
          order:
            typeof record.order === 'number' && Number.isFinite(record.order)
              ? record.order
              : sanitizedCols.length,
          isDoneColumn: Boolean(record.isDoneColumn),
        });
      }

      const mergedColumns =
        mode === 'replace'
          ? sanitizedCols.length > 0
            ? sanitizedCols
            : current.kanbanColumns
          : [
              ...current.kanbanColumns,
              ...sanitizedCols.filter(
                (nc) => !current.kanbanColumns.some((ec) => ec.id === nc.id)
              ),
            ];

      const validSprints: Sprint[] = [];
      for (const sp of rawSprints) {
        if (!sp || typeof sp !== 'object') continue;
        const r = sp as Record<string, unknown>;
        const name = sanitizeText(r.name, 80);
        if (!name || !isValidDateString(r.startDate) || !isValidDateString(r.endDate)) {
          continue;
        }
        validSprints.push({
          id: sanitizeText(r.id, 80) || `spr-${crypto.randomUUID()}`,
          name,
          goal: sanitizeText(r.goal, 400),
          startDate: r.startDate,
          endDate: r.endDate,
          status: VALID_SPRINT_STATUSES.has(r.status as SprintStatus)
            ? (r.status as SprintStatus)
            : 'planned',
          createdAt:
            typeof r.createdAt === 'string' ? r.createdAt : new Date().toISOString(),
        });
      }

      const mergedSprints =
        mode === 'replace'
          ? validSprints
          : [
              ...current.sprints,
              ...validSprints.filter(
                (ns) => !current.sprints.some((es) => es.id === ns.id)
              ),
            ];

      const validTasks: TaskItem[] = [];
      for (const t of rawTasks) {
        const validated = validateTaskPayload(
          t,
          mergedCategories,
          mergedColumns,
          mergedSprints
        );
        if (!('error' in validated)) {
          const rawId =
            t && typeof t === 'object' && typeof (t as Record<string, unknown>).id === 'string'
              ? sanitizeText((t as Record<string, unknown>).id, 80)
              : '';
          validTasks.push({
            ...validated,
            id: rawId || validated.id,
          });
        }
      }

      const mergedTasks =
        mode === 'replace'
          ? validTasks
          : [
              ...current.tasks,
              ...validTasks.filter(
                (nt) => !current.tasks.some((et) => et.id === nt.id)
              ),
            ];

      const validEvents: CalendarEvent[] = [];
      for (const ev of rawEvents) {
        const validated = validateEventPayload(ev, mergedCategories, mergedTasks);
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

      const incomingCovers = sanitizeAlbumCoversMap(rawPayload.musicAlbumCovers);
      const mergedCovers =
        mode === 'replace'
          ? Object.keys(incomingCovers).length > 0 || rawPayload.musicAlbumCovers !== undefined
            ? incomingCovers
            : current.musicAlbumCovers ?? {}
          : { ...(current.musicAlbumCovers ?? {}), ...incomingCovers };

      const targetVaultPath =
        (mode === 'replace' && incomingVaultPath) ||
        current.musicVaultPath ||
        incomingVaultPath ||
        DEFAULT_MUSIC_VAULT_PATH;

      let restoredPhotoCount = 0;
      let restoredMdCount = 0;
      if (!options?.skipAssetRestore) {
        const assetStats = await restorePortableAssetsFromBundle({
          dataDir: store.getDataDir(),
          targetMusicVaultPath: targetVaultPath,
          rawMusicCovers: rawPayload.musicCovers,
          rawMusicVaultFiles: rawPayload.musicVaultFiles,
          mode,
        });
        restoredPhotoCount = assetStats.restoredPhotoCount;
        restoredMdCount = assetStats.restoredMdCount;
      }

      const nextStore: CalendarStore = {
        version: 2,
        categories: mergedCategories,
        events: mergedEvents,
        tasks: mergedTasks,
        kanbanColumns: mergedColumns,
        sprints: mergedSprints,
        musicVaultPath: targetVaultPath,
        musicAlbumCovers: mergedCovers,
        pacts:
          mode === 'replace' && Array.isArray(rawPayload.pacts)
            ? rawPayload.pacts
            : Array.isArray(rawPayload.pacts)
              ? [
                  ...(current.pacts ?? []),
                  ...rawPayload.pacts.filter(
                    (np) =>
                      np &&
                      typeof np === 'object' &&
                      !(current.pacts ?? []).some((ep) => ep.id === (np as { id?: string }).id)
                  ),
                ]
              : current.pacts ?? [],
        fieldNotes:
          mode === 'replace' && Array.isArray(rawPayload.fieldNotes)
            ? rawPayload.fieldNotes
            : Array.isArray(rawPayload.fieldNotes)
              ? [
                  ...(current.fieldNotes ?? []),
                  ...rawPayload.fieldNotes.filter(
                    (nf) =>
                      nf &&
                      typeof nf === 'object' &&
                      !(current.fieldNotes ?? []).some((ef) => ef.id === (nf as { id?: string }).id)
                  ),
                ]
              : current.fieldNotes ?? [],
        cognitiveScripts:
          mode === 'replace' && Array.isArray(rawPayload.cognitiveScripts)
            ? rawPayload.cognitiveScripts
            : Array.isArray(rawPayload.cognitiveScripts)
              ? [
                  ...(current.cognitiveScripts ?? []),
                  ...rawPayload.cognitiveScripts.filter(
                    (ns) =>
                      ns &&
                      typeof ns === 'object' &&
                      !(current.cognitiveScripts ?? []).some(
                        (es) => es.id === (ns as { id?: string }).id
                      )
                  ),
                ]
              : current.cognitiveScripts ?? [],
        resistanceLogs:
          mode === 'replace' && Array.isArray(rawPayload.resistanceLogs)
            ? rawPayload.resistanceLogs
            : Array.isArray(rawPayload.resistanceLogs)
              ? [
                  ...(current.resistanceLogs ?? []),
                  ...rawPayload.resistanceLogs.filter(
                    (nr) =>
                      nr &&
                      typeof nr === 'object' &&
                      !(current.resistanceLogs ?? []).some(
                        (er) => er.id === (nr as { id?: string }).id
                      )
                  ),
                ]
              : current.resistanceLogs ?? [],
        plusMinusNext:
          mode === 'replace' && Array.isArray(rawPayload.plusMinusNext)
            ? rawPayload.plusMinusNext
            : Array.isArray(rawPayload.plusMinusNext)
              ? [
                  ...(current.plusMinusNext ?? []),
                  ...rawPayload.plusMinusNext.filter(
                    (npm) =>
                      npm &&
                      typeof npm === 'object' &&
                      !(current.plusMinusNext ?? []).some(
                        (epm) => epm.id === (npm as { id?: string }).id
                      )
                  ),
                ]
              : current.plusMinusNext ?? [],
        ...(typeof rawPayload.experimentsExportPath === 'string' &&
        rawPayload.experimentsExportPath.trim()
          ? { experimentsExportPath: rawPayload.experimentsExportPath.trim() }
          : current.experimentsExportPath
            ? { experimentsExportPath: current.experimentsExportPath }
            : {}),
        updatedAt: new Date().toISOString(),
      };

      return {
        store: nextStore,
        result: {
          events: nextStore.events,
          categories: nextStore.categories,
          tasks: nextStore.tasks,
          kanbanColumns: nextStore.kanbanColumns,
          sprints: nextStore.sprints,
          pacts: nextStore.pacts,
          fieldNotes: nextStore.fieldNotes,
          cognitiveScripts: nextStore.cognitiveScripts,
          resistanceLogs: nextStore.resistanceLogs,
          plusMinusNext: nextStore.plusMinusNext,
          musicVaultPath: nextStore.musicVaultPath,
          importedCount: validEvents.length + validTasks.length,
          restoredPhotoCount,
          restoredMdCount,
          restoredPhotoLinksCount: Object.keys(mergedCovers).length,
        },
      };
    });

    const settingsInput = options?.settingsPatch ?? rawPayload.settings;
    if (mode === 'replace' && settingsInput && typeof settingsInput === 'object') {
      await settingsStore.update(settingsInput);
    }

    return result;
  }

  app.get('/api/backups', async (_req: Request, res: Response) => {
    try {
      const settings = await settingsStore.read();
      const state = await listBackupSnapshots(store.getDataDir(), settings);
      res.json(state);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Unable to list local backups',
      });
    }
  });

  app.post('/api/backups/run', async (req: Request, res: Response) => {
    try {
      const rawTrigger =
        req.query?.trigger === 'on-close' || req.body?.trigger === 'on-close'
          ? 'on-close'
          : 'manual';
      if (rawTrigger === 'on-close') {
        const settings = await settingsStore.read();
        if (!settings.autoBackupOnClose) {
          const state = await listBackupSnapshots(store.getDataDir(), settings);
          res.json({ skipped: true, backupsState: state });
          return;
        }
      }
      const outcome = await runFullBackupWithTrigger(rawTrigger);
      res.status(201).json(outcome);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to create full backup',
      });
    }
  });

  app.post('/api/backups/restore', async (req: Request, res: Response) => {
    try {
      const backupId = typeof req.body?.backupId === 'string' ? req.body.backupId : '';
      if (!backupId.trim()) {
        res.status(400).json({ error: 'Backup ID is required' });
        return;
      }
      const mode = req.body?.mode === 'merge' ? 'merge' : 'replace';
      const [currentStore, currentSettings] = await Promise.all([
        store.read(),
        settingsStore.read(),
      ]);
      const restored = await readAndRestoreSnapshotAssets({
        dataDir: store.getDataDir(),
        settings: currentSettings,
        backupId,
        fallbackMusicVaultPath: currentStore.musicVaultPath,
        restoreMusicVault: req.body?.restoreMusicVault !== false,
        mode,
      });

      const imported = await applyCalendarAndAssetImport(
        restored.calendarPayload as Record<string, unknown>,
        mode,
        {
          skipAssetRestore: true,
          settingsPatch:
            req.body?.restoreSettings !== false ? restored.settingsPayload : undefined,
        }
      );

      if (restored.writingPayload && mode === 'replace') {
        await writingStore.replaceStore(restored.writingPayload);
      } else if (restored.writingPayload && mode === 'merge') {
        const incoming = sanitizeWritingStore(restored.writingPayload);
        await writingStore.mutate((current) => {
          const existingProjIds = new Set(current.projects.map((p) => p.id));
          const existingChapIds = new Set(current.chapters.map((c) => c.id));
          const existingSceneIds = new Set(current.scenes.map((s) => s.id));
          const existingCardIds = new Set(current.cards.map((c) => c.id));
          const existingSnapIds = new Set(current.snapshots.map((sn) => sn.id));
          return {
            store: {
              ...current,
              projects: [...current.projects, ...incoming.projects.filter((p) => !existingProjIds.has(p.id))],
              chapters: [...current.chapters, ...incoming.chapters.filter((c) => !existingChapIds.has(c.id))],
              scenes: [...current.scenes, ...incoming.scenes.filter((s) => !existingSceneIds.has(s.id))],
              cards: [...current.cards, ...incoming.cards.filter((c) => !existingCardIds.has(c.id))],
              snapshots: [...current.snapshots, ...incoming.snapshots.filter((sn) => !existingSnapIds.has(sn.id))],
              dailyWordLogs: { ...incoming.dailyWordLogs, ...current.dailyWordLogs },
            },
            result: true,
          };
        });
      }

      if (restored.sheetsPayload && mode === 'replace') {
        await sheetsStore.replaceStore(restored.sheetsPayload);
      } else if (restored.sheetsPayload && mode === 'merge') {
        const incoming = sanitizeSheetsStore(restored.sheetsPayload);
        await sheetsStore.mutate((current) => {
          const existingMovIds = new Set(current.movements.map((m) => m.id));
          const existingRuleIds = new Set(current.recurringRules.map((r) => r.id));
          const existingLocIds = new Set(current.locations.map((l) => l.id));
          const existingGoalIds = new Set(current.goals.map((g) => g.id));
          const merged = sanitizeSheetsStore({
            ...current,
            locations: [...current.locations, ...incoming.locations.filter((l) => !existingLocIds.has(l.id))],
            goals: [...current.goals, ...incoming.goals.filter((g) => !existingGoalIds.has(g.id))],
            movements: [...current.movements, ...incoming.movements.filter((m) => !existingMovIds.has(m.id))],
            recurringRules: [
              ...current.recurringRules,
              ...incoming.recurringRules.filter((r) => !existingRuleIds.has(r.id)),
            ],
            dismissedRecurringKeys: Array.from(
              new Set([
                ...current.dismissedRecurringKeys,
                ...incoming.dismissedRecurringKeys,
              ])
            ),
          });
          return { store: merged, result: true };
        });
      }

      res.json({
        ...imported,
        restoredPhotoCount: restored.restoredPhotoCount,
        restoredMdCount: restored.restoredMdCount,
      });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Failed to restore backup snapshot',
      });
    }
  });

  app.get('/api/backups/export-bundle', async (_req: Request, res: Response) => {
    try {
      const [calendarData, settingsData, writingData, sheetsData] = await Promise.all([
        store.read(),
        settingsStore.read(),
        writingStore.read(),
        sheetsStore.read(),
      ]);
      const bundle = await buildPortableFullBundle(
        store.getDataDir(),
        calendarData,
        settingsData,
        writingData,
        sheetsData
      );
      const dateStr = new Date().toISOString().slice(0, 10);
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="tempo-full-backup-${dateStr}.json"`
      );
      res.send(JSON.stringify(bundle, null, 2));
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to build portable full backup',
      });
    }
  });

  app.post('/api/import', async (req: Request, res: Response) => {
    try {
      const mode = req.body?.mode === 'replace' ? 'replace' : 'merge';
      const payload =
        req.body && typeof req.body === 'object'
          ? (req.body as Record<string, unknown>)
          : {};
      const result = await applyCalendarAndAssetImport(payload, mode);
      if (payload.writingStore && typeof payload.writingStore === 'object') {
        if (mode === 'replace') {
          await writingStore.replaceStore(payload.writingStore);
        } else {
          const incoming = sanitizeWritingStore(payload.writingStore);
          await writingStore.mutate((current) => {
            const existingProjIds = new Set(current.projects.map((p) => p.id));
            const existingChapIds = new Set(current.chapters.map((c) => c.id));
            const existingSceneIds = new Set(current.scenes.map((s) => s.id));
            const existingCardIds = new Set(current.cards.map((c) => c.id));
            const existingSnapIds = new Set(current.snapshots.map((sn) => sn.id));
            return {
              store: {
                ...current,
                projects: [...current.projects, ...incoming.projects.filter((p) => !existingProjIds.has(p.id))],
                chapters: [...current.chapters, ...incoming.chapters.filter((c) => !existingChapIds.has(c.id))],
                scenes: [...current.scenes, ...incoming.scenes.filter((s) => !existingSceneIds.has(s.id))],
                cards: [...current.cards, ...incoming.cards.filter((c) => !existingCardIds.has(c.id))],
                snapshots: [...current.snapshots, ...incoming.snapshots.filter((sn) => !existingSnapIds.has(sn.id))],
                dailyWordLogs: { ...incoming.dailyWordLogs, ...current.dailyWordLogs },
              },
              result: true,
            };
          });
        }
      }
      if (payload.sheetsStore && typeof payload.sheetsStore === 'object') {
        if (mode === 'replace') {
          await sheetsStore.replaceStore(payload.sheetsStore);
        } else {
          const incoming = sanitizeSheetsStore(payload.sheetsStore);
          await sheetsStore.mutate((current) => {
            const existingMovIds = new Set(current.movements.map((m) => m.id));
            const existingRuleIds = new Set(current.recurringRules.map((r) => r.id));
            const existingLocIds = new Set(current.locations.map((l) => l.id));
            const existingGoalIds = new Set(current.goals.map((g) => g.id));
            const merged = sanitizeSheetsStore({
              ...current,
              locations: [...current.locations, ...incoming.locations.filter((l) => !existingLocIds.has(l.id))],
              goals: [...current.goals, ...incoming.goals.filter((g) => !existingGoalIds.has(g.id))],
              movements: [...current.movements, ...incoming.movements.filter((m) => !existingMovIds.has(m.id))],
              recurringRules: [
                ...current.recurringRules,
                ...incoming.recurringRules.filter((r) => !existingRuleIds.has(r.id)),
              ],
              dismissedRecurringKeys: Array.from(
                new Set([
                  ...current.dismissedRecurringKeys,
                  ...incoming.dismissedRecurringKeys,
                ])
              ),
            });
            return { store: merged, result: true };
          });
        }
      }
      res.json(result);
    } catch {
      res.status(400).json({ error: 'Invalid calendar backup file' });
    }
  });

  const distDir = (() => {
    if (options.distDir) {
      return path.resolve(options.distDir);
    }
    if (typeof __dirname !== 'undefined') {
      return path.basename(__dirname) === 'dist'
        ? __dirname
        : path.join(__dirname, 'dist');
    }
    const currentDir = path.dirname(fileURLToPath(import.meta.url));
    const appRoot =
      path.basename(currentDir) === 'dist'
        ? path.resolve(currentDir, '..')
        : currentDir;
    return path.join(appRoot, 'dist');
  })();

  let useStatic = Boolean(options.forceStatic || process.env.NODE_ENV === 'production');
  if (useStatic && !options.forceStatic) {
    try {
      await fs.access(path.join(distDir, 'index.html'));
    } catch {
      useStatic = false;
    }
  }

  if (useStatic) {
    await fs.access(path.join(distDir, 'index.html'));
    app.use(express.static(distDir));
    app.use('/src/assets', express.static(path.join(distDir, 'src', 'assets')));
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
    runCloseBackup: async () => {
      const settings = await settingsStore.read();
      if (!settings.autoBackupOnClose) return;
      await runFullBackupWithTrigger('on-close');
    },
  };
}

const isEntrypoint =
  typeof import.meta !== 'undefined' &&
  typeof import.meta.url === 'string' &&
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
