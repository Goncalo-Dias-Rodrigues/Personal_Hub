import fs from 'node:fs/promises';
import path from 'node:path';
import type {
  AppMode,
  AppSettings,
  AppThemeId,
  ExperimentsVisualMode,
} from '../../../src/shared/types/index.ts';
import { normalizeModeTabOrder } from '../../../src/shared/utils/taskMode.ts';
import { assertInsideDir, sanitizeVaultPath } from '../../shared/storage/pathSecurity.ts';

export const VALID_THEME_IDS: ReadonlySet<AppThemeId> = new Set([
  'midnight-blue',
  'lavender-dusk',
  'sage-forest',
  'rose-plum',
  'peach-sand',
  'mist-teal',
]);

export const VALID_EXPERIMENTS_VISUAL_MODES: ReadonlySet<ExperimentsVisualMode> = new Set([
  'city',
  'graph',
  'both',
  'none',
]);

export const VALID_APP_MODES: ReadonlySet<AppMode> = new Set(['work', 'hobby']);

export function createDefaultSettings(): AppSettings {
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

export function sanitizeSettings(raw: unknown, fallback?: AppSettings): AppSettings {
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
    const cleanBackup = sanitizeVaultPath(obj.backupFolderPath);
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

export class LocalSettingsStore {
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
