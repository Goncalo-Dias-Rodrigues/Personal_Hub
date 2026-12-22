import fs from 'node:fs/promises';
import path from 'node:path';
import type {
  CalendarCategory,
  CalendarStore,
  CategoryColorKey,
  KanbanColumn,
} from '../../../src/shared/types/index.ts';
import { assertInsideDir } from '../../shared/storage/pathSecurity.ts';
import {
  DEFAULT_MUSIC_VAULT_PATH,
  sanitizeAlbumCoversMap,
} from '../music/musicCoverService.ts';

export const VALID_COLOR_KEYS: ReadonlySet<CategoryColorKey> = new Set([
  'cobalt',
  'emerald',
  'amber',
  'rose',
  'violet',
  'cyan',
]);

export const DEFAULT_CATEGORIES: CalendarCategory[] = [
  { id: 'cat-focus', name: 'Focus & Deep Work', colorKey: 'cobalt', visible: true },
  { id: 'cat-meetings', name: 'Meetings', colorKey: 'violet', visible: true },
  { id: 'cat-personal', name: 'Personal', colorKey: 'emerald', visible: true },
  { id: 'cat-health', name: 'Health & Exercise', colorKey: 'amber', visible: true },
  { id: 'cat-errands', name: 'Errands & Admin', colorKey: 'cyan', visible: true },
];

export const DEFAULT_KANBAN_COLUMNS: KanbanColumn[] = [
  { id: 'col-backlog', name: 'Backlog', colorKey: 'cobalt', order: 0, isDoneColumn: false },
  { id: 'col-todo', name: 'To Do', colorKey: 'cyan', order: 1, isDoneColumn: false },
  { id: 'col-progress', name: 'In Progress', colorKey: 'amber', order: 2, isDoneColumn: false },
  { id: 'col-done', name: 'Done', colorKey: 'emerald', order: 3, isDoneColumn: true },
];

export class LocalCalendarStore {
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
