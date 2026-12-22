import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import type {
  AppSettings,
  BackupManifest,
  BackupsState,
  BackupTrigger,
  CalendarStore,
  SheetsStore,
  WritingStore,
} from '../../../src/shared/types/index.ts';

const BACKUP_FOLDER_RE = /^backup-[a-zA-Z0-9._-]+$/;
const COVER_FILENAME_RE = /^cover-[a-f0-9-]+\.(png|jpg|webp|gif)$/i;
const MAX_RESTORE_IMAGE_BYTES = 6 * 1024 * 1024;
const DEFAULT_MAX_BACKUPS = 30;

let backupWriteQueue: Promise<void> = Promise.resolve();

function withBackupLock<T>(fn: () => Promise<T>): Promise<T> {
  const next = backupWriteQueue.then(fn);
  backupWriteQueue = next.then(
    () => undefined,
    () => undefined
  );
  return next;
}

export function assertInsideTargetDir(baseDir: string, targetPath: string): string {
  const resolvedBase = path.resolve(baseDir);
  const resolvedTarget = path.resolve(targetPath);
  const cmpBase =
    process.platform === 'win32' ? resolvedBase.toLowerCase() : resolvedBase;
  const cmpTarget =
    process.platform === 'win32' ? resolvedTarget.toLowerCase() : resolvedTarget;
  if (cmpTarget !== cmpBase && !cmpTarget.startsWith(cmpBase + path.sep)) {
    throw new Error('Target path escapes configured directory');
  }
  return resolvedTarget;
}

export function sanitizeBackupPath(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed || trimmed.includes('\0') || trimmed.length > 500) {
    return '';
  }
  return /^[a-zA-Z]:[\\/]/.test(trimmed) && process.platform !== 'win32'
    ? trimmed
    : path.normalize(trimmed);
}

function isForeignWindowsPath(p: string): boolean {
  return process.platform !== 'win32' && /^[a-zA-Z]:[\\/]/.test(p);
}

export function resolveBackupRoot(dataDir: string, customFolderPath?: string): {
  defaultBackupDir: string;
  activeBackupDir: string;
} {
  const defaultBackupDir = path.resolve(dataDir, 'backups');
  const cleanCustom = sanitizeBackupPath(customFolderPath);
  if (!cleanCustom || isForeignWindowsPath(cleanCustom)) {
    return { defaultBackupDir, activeBackupDir: defaultBackupDir };
  }
  return {
    defaultBackupDir,
    activeBackupDir: path.resolve(cleanCustom),
  };
}

async function pathExists(p: string): Promise<boolean> {
  try {
    await fs.access(p);
    return true;
  } catch {
    return false;
  }
}

function formatBackupTimestampId(): string {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  const hh = String(now.getHours()).padStart(2, '0');
  const min = String(now.getMinutes()).padStart(2, '0');
  const ss = String(now.getSeconds()).padStart(2, '0');
  const rand = crypto.randomBytes(2).toString('hex');
  return `backup-${yyyy}-${mm}-${dd}_${hh}-${min}-${ss}-${rand}`;
}

function detectImageTypeFromBuffer(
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

function mimeFromFileName(fileName: string): string {
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.gif')) return 'image/gif';
  return 'application/octet-stream';
}

async function collectMarkdownFilesRecursive(
  rootDir: string,
  currentDir: string = rootDir
): Promise<Array<{ relativePath: string; content: string; bytes: number }>> {
  const results: Array<{ relativePath: string; content: string; bytes: number }> = [];
  let entries;
  try {
    entries = await fs.readdir(currentDir, { withFileTypes: true });
  } catch {
    return results;
  }

  for (const ent of entries) {
    if (ent.name.startsWith('.') || ent.isSymbolicLink()) continue;
    const fullPath = assertInsideTargetDir(rootDir, path.join(currentDir, ent.name));
    if (ent.isDirectory()) {
      const nested = await collectMarkdownFilesRecursive(rootDir, fullPath);
      results.push(...nested);
    } else if (ent.isFile() && ent.name.toLowerCase().endsWith('.md')) {
      try {
        const content = await fs.readFile(fullPath, 'utf-8');
        const rel = path.relative(rootDir, fullPath).split(path.sep).join('/');
        results.push({
          relativePath: rel,
          content,
          bytes: Buffer.byteLength(content, 'utf-8'),
        });
      } catch {
        // skip unreadable md file
      }
    }
  }

  return results;
}

async function collectCoverPhotos(dataDir: string): Promise<
  Array<{ fileName: string; buffer: Buffer; mime: string }>
> {
  const coversDir = assertInsideTargetDir(dataDir, path.join(dataDir, 'music-covers'));
  const files: Array<{ fileName: string; buffer: Buffer; mime: string }> = [];
  if (!(await pathExists(coversDir))) return files;

  let entries;
  try {
    entries = await fs.readdir(coversDir, { withFileTypes: true });
  } catch {
    return files;
  }

  for (const ent of entries) {
    if (!ent.isFile() || !COVER_FILENAME_RE.test(ent.name)) continue;
    try {
      const fullPath = assertInsideTargetDir(coversDir, path.join(coversDir, ent.name));
      const buffer = await fs.readFile(fullPath);
      if (buffer.length > 0 && buffer.length <= MAX_RESTORE_IMAGE_BYTES) {
        files.push({
          fileName: ent.name,
          buffer,
          mime: mimeFromFileName(ent.name),
        });
      }
    } catch {
      // ignore unreadable cover file
    }
  }

  return files;
}

function normalizeRelativeMdPath(relPath: string): string | null {
  if (typeof relPath !== 'string') return null;
  const cleaned = relPath.replace(/\\/g, '/').replace(/^\/+/, '').trim();
  if (
    !cleaned ||
    cleaned.includes('\0') ||
    cleaned.includes('..') ||
    !cleaned.toLowerCase().endsWith('.md')
  ) {
    return null;
  }
  const parts = cleaned.split('/').filter(Boolean);
  if (parts.length === 0 || parts.some((p) => p === '.' || p === '..' || p.startsWith('.'))) {
    return null;
  }
  return parts.join('/');
}

async function pruneOldBackups(activeBackupDir: string, maxKeep: number): Promise<void> {
  const list = await readManifestsInDir(activeBackupDir);
  if (list.length <= maxKeep) return;
  const toDelete = list.slice(maxKeep);
  for (const item of toDelete) {
    if (!BACKUP_FOLDER_RE.test(item.id)) continue;
    try {
      const target = assertInsideTargetDir(activeBackupDir, path.join(activeBackupDir, item.id));
      await fs.rm(target, { recursive: true, force: true });
    } catch {
      // ignore prune error
    }
  }
}

async function readManifestsInDir(activeBackupDir: string): Promise<BackupManifest[]> {
  if (!(await pathExists(activeBackupDir))) return [];
  let entries;
  try {
    entries = await fs.readdir(activeBackupDir, { withFileTypes: true });
  } catch {
    return [];
  }

  const manifests: BackupManifest[] = [];
  for (const ent of entries) {
    if (!ent.isDirectory() || !BACKUP_FOLDER_RE.test(ent.name)) continue;
    try {
      const folderPath = assertInsideTargetDir(activeBackupDir, path.join(activeBackupDir, ent.name));
      const manifestRaw = await fs.readFile(path.join(folderPath, 'manifest.json'), 'utf-8');
      const parsed = JSON.parse(manifestRaw) as Partial<BackupManifest>;
      if (parsed && typeof parsed.createdAt === 'string') {
        manifests.push({
          id: ent.name,
          createdAt: parsed.createdAt,
          trigger: parsed.trigger === 'on-close' ? 'on-close' : 'manual',
          backupDir: folderPath,
          eventsCount: Number(parsed.eventsCount) || 0,
          tasksCount: Number(parsed.tasksCount) || 0,
          sprintsCount: Number(parsed.sprintsCount) || 0,
          pactsCount: Number(parsed.pactsCount) || 0,
          musicMarkdownCount: Number(parsed.musicMarkdownCount) || 0,
          photoLinksCount: Number(parsed.photoLinksCount) || 0,
          photoFilesCount: Number(parsed.photoFilesCount) || 0,
          ...(parsed.writingProjectsCount !== undefined
            ? { writingProjectsCount: Number(parsed.writingProjectsCount) || 0 }
            : {}),
          ...(parsed.writingWordsCount !== undefined
            ? { writingWordsCount: Number(parsed.writingWordsCount) || 0 }
            : {}),
          ...(parsed.sheetsMovementsCount !== undefined
            ? { sheetsMovementsCount: Number(parsed.sheetsMovementsCount) || 0 }
            : {}),
          totalBytes: Number(parsed.totalBytes) || 0,
        });
      }
    } catch {
      // skip incomplete folders
    }
  }

  manifests.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return manifests;
}

export async function listBackupSnapshots(
  dataDir: string,
  settings: AppSettings
): Promise<BackupsState> {
  const { defaultBackupDir, activeBackupDir } = resolveBackupRoot(
    dataDir,
    settings.backupFolderPath
  );
  const backups = await readManifestsInDir(activeBackupDir);
  return {
    defaultBackupDir,
    activeBackupDir,
    autoBackupOnClose: settings.autoBackupOnClose,
    backups,
  };
}

export async function createFullBackupSnapshot(options: {
  dataDir: string;
  calendarData: CalendarStore;
  settingsData: AppSettings;
  writingData?: WritingStore;
  sheetsData?: SheetsStore;
  trigger: BackupTrigger;
  maxKeep?: number;
}): Promise<{ manifest: BackupManifest; backupsState: BackupsState }> {
  return withBackupLock(async () => {
    const { defaultBackupDir, activeBackupDir } = resolveBackupRoot(
      options.dataDir,
      options.settingsData.backupFolderPath
    );
    await fs.mkdir(activeBackupDir, { recursive: true });

    const id = formatBackupTimestampId();
    const tmpDir = assertInsideTargetDir(
      activeBackupDir,
      path.join(activeBackupDir, `.tmp-${id}`)
    );
    const finalDir = assertInsideTargetDir(activeBackupDir, path.join(activeBackupDir, id));

    await fs.mkdir(tmpDir, { recursive: true });

    let totalBytes = 0;

    // 1. Write calendar.json (events, tasks, categories, sprints, experiments, musicAlbumCovers links)
    const calendarJson = JSON.stringify(options.calendarData, null, 2);
    totalBytes += Buffer.byteLength(calendarJson, 'utf-8');
    await fs.writeFile(path.join(tmpDir, 'calendar.json'), calendarJson, 'utf-8');

    // 2. Write settings.json
    const settingsJson = JSON.stringify(options.settingsData, null, 2);
    totalBytes += Buffer.byteLength(settingsJson, 'utf-8');
    await fs.writeFile(path.join(tmpDir, 'settings.json'), settingsJson, 'utf-8');

    // 2b. Write writing.json (stories, chapters, scenes, outlines, Story Bible, snapshots)
    if (options.writingData) {
      const writingJson = JSON.stringify(options.writingData, null, 2);
      totalBytes += Buffer.byteLength(writingJson, 'utf-8');
      await fs.writeFile(path.join(tmpDir, 'writing.json'), writingJson, 'utf-8');
    }

    // 2c. Write sheets.json (finance configuration, locations, goals, movements, recurring rules)
    if (options.sheetsData) {
      const sheetsJson = JSON.stringify(options.sheetsData, null, 2);
      totalBytes += Buffer.byteLength(sheetsJson, 'utf-8');
      await fs.writeFile(path.join(tmpDir, 'sheets.json'), sheetsJson, 'utf-8');
    }

    // 3. Copy album cover photos themselves
    const coverFiles = await collectCoverPhotos(options.dataDir);
    if (coverFiles.length > 0) {
      const targetCoversDir = path.join(tmpDir, 'music-covers');
      await fs.mkdir(targetCoversDir, { recursive: true });
      for (const cf of coverFiles) {
        totalBytes += cf.buffer.length;
        await fs.writeFile(path.join(targetCoversDir, cf.fileName), cf.buffer);
      }
    }

    // 4. Copy Music Obsidian .md files (preserving folder structure)
    const vaultRoot = sanitizeBackupPath(options.calendarData.musicVaultPath);
    let mdFiles: Array<{ relativePath: string; content: string; bytes: number }> = [];
    if (vaultRoot && !isForeignWindowsPath(vaultRoot) && (await pathExists(vaultRoot))) {
      mdFiles = await collectMarkdownFilesRecursive(path.resolve(vaultRoot));
      if (mdFiles.length > 0) {
        const targetVaultDir = path.join(tmpDir, 'music-vault');
        for (const md of mdFiles) {
          const cleanRel = normalizeRelativeMdPath(md.relativePath);
          if (!cleanRel) continue;
          const destPath = assertInsideTargetDir(
            targetVaultDir,
            path.join(targetVaultDir, ...cleanRel.split('/'))
          );
          await fs.mkdir(path.dirname(destPath), { recursive: true });
          await fs.writeFile(destPath, md.content, 'utf-8');
          totalBytes += md.bytes;
        }
      }
    }

    const photoLinksCount = Object.keys(
      options.calendarData.musicAlbumCovers ?? {}
    ).length;

    const writingProjectsCount = options.writingData?.projects.length ?? 0;
    const writingWordsCount = (options.writingData?.scenes ?? []).reduce(
      (sum, sc) => sum + (sc.wordCount || 0),
      0
    );

    const manifest: BackupManifest = {
      id,
      createdAt: new Date().toISOString(),
      trigger: options.trigger,
      backupDir: finalDir,
      eventsCount: options.calendarData.events.length,
      tasksCount: options.calendarData.tasks.length,
      sprintsCount: options.calendarData.sprints.length,
      pactsCount: (options.calendarData.pacts ?? []).length,
      musicMarkdownCount: mdFiles.length,
      photoLinksCount,
      photoFilesCount: coverFiles.length,
      writingProjectsCount,
      writingWordsCount,
      sheetsMovementsCount: options.sheetsData?.movements.length ?? 0,
      totalBytes,
    };

    const manifestJson = JSON.stringify(manifest, null, 2);
    manifest.totalBytes += Buffer.byteLength(manifestJson, 'utf-8');
    await fs.writeFile(
      path.join(tmpDir, 'manifest.json'),
      JSON.stringify(manifest, null, 2),
      'utf-8'
    );

    await fs.rename(tmpDir, finalDir);
    await pruneOldBackups(activeBackupDir, options.maxKeep ?? DEFAULT_MAX_BACKUPS);

    const backups = await readManifestsInDir(activeBackupDir);
    return {
      manifest,
      backupsState: {
        defaultBackupDir,
        activeBackupDir,
        autoBackupOnClose: options.settingsData.autoBackupOnClose,
        backups,
      },
    };
  });
}

export interface RestoredSnapshotAssets {
  calendarPayload: Partial<CalendarStore>;
  settingsPayload?: Partial<AppSettings>;
  writingPayload?: Partial<WritingStore>;
  sheetsPayload?: Partial<SheetsStore>;
  restoredMdCount: number;
  restoredPhotoCount: number;
}

export async function readAndRestoreSnapshotAssets(options: {
  dataDir: string;
  settings: AppSettings;
  backupId: string;
  fallbackMusicVaultPath?: string;
  restoreMusicVault?: boolean;
  mode?: 'merge' | 'replace';
}): Promise<RestoredSnapshotAssets> {
  return withBackupLock(async () => {
    const cleanId = options.backupId.trim();
    if (!BACKUP_FOLDER_RE.test(cleanId)) {
      throw new Error('Invalid backup snapshot identifier');
    }
    const { activeBackupDir } = resolveBackupRoot(
      options.dataDir,
      options.settings.backupFolderPath
    );
    const snapshotDir = assertInsideTargetDir(
      activeBackupDir,
      path.join(activeBackupDir, cleanId)
    );
    if (!(await pathExists(snapshotDir))) {
      throw new Error('Selected backup snapshot no longer exists');
    }

    const calRaw = await fs.readFile(path.join(snapshotDir, 'calendar.json'), 'utf-8');
    const calendarPayload = JSON.parse(calRaw) as Partial<CalendarStore>;

    let settingsPayload: Partial<AppSettings> | undefined;
    try {
      const settingsRaw = await fs.readFile(
        path.join(snapshotDir, 'settings.json'),
        'utf-8'
      );
      settingsPayload = JSON.parse(settingsRaw) as Partial<AppSettings>;
    } catch {
      // optional
    }

    let writingPayload: Partial<WritingStore> | undefined;
    try {
      const writingRaw = await fs.readFile(
        path.join(snapshotDir, 'writing.json'),
        'utf-8'
      );
      writingPayload = JSON.parse(writingRaw) as Partial<WritingStore>;
    } catch {
      // optional for older backups
    }

    let sheetsPayload: Partial<SheetsStore> | undefined;
    try {
      const sheetsRaw = await fs.readFile(
        path.join(snapshotDir, 'sheets.json'),
        'utf-8'
      );
      sheetsPayload = JSON.parse(sheetsRaw) as Partial<SheetsStore>;
    } catch {
      // optional for older backups
    }

    // Restore cover photos to dataDir/music-covers
    let restoredPhotoCount = 0;
    const snapCoversDir = path.join(snapshotDir, 'music-covers');
    if (await pathExists(snapCoversDir)) {
      const targetCoversDir = assertInsideTargetDir(
        options.dataDir,
        path.join(options.dataDir, 'music-covers')
      );
      await fs.mkdir(targetCoversDir, { recursive: true });
      const entries = await fs.readdir(snapCoversDir, { withFileTypes: true });
      for (const ent of entries) {
        if (!ent.isFile() || !COVER_FILENAME_RE.test(ent.name)) continue;
        const src = assertInsideTargetDir(snapCoversDir, path.join(snapCoversDir, ent.name));
        const buf = await fs.readFile(src);
        if (buf.length > 0 && buf.length <= MAX_RESTORE_IMAGE_BYTES && detectImageTypeFromBuffer(buf)) {
          const dest = assertInsideTargetDir(targetCoversDir, path.join(targetCoversDir, ent.name));
          await fs.writeFile(dest, buf);
          restoredPhotoCount++;
        }
      }
    }

    // Restore Music .md files if snapshot has them and target vault path is writable on this OS
    let restoredMdCount = 0;
    const snapVaultDir = path.join(snapshotDir, 'music-vault');
    const rawTargetVault =
      (typeof calendarPayload.musicVaultPath === 'string' && calendarPayload.musicVaultPath) ||
      options.fallbackMusicVaultPath ||
      '';
    const cleanTargetVault = sanitizeBackupPath(rawTargetVault);
    if (
      options.restoreMusicVault !== false &&
      cleanTargetVault &&
      !isForeignWindowsPath(cleanTargetVault) &&
      (await pathExists(snapVaultDir))
    ) {
      const resolvedVault = path.resolve(cleanTargetVault);
      const mdFiles = await collectMarkdownFilesRecursive(snapVaultDir);
      if (mdFiles.length > 0) {
        await fs.mkdir(resolvedVault, { recursive: true });
        for (const md of mdFiles) {
          const cleanRel = normalizeRelativeMdPath(md.relativePath);
          if (!cleanRel) continue;
          const destPath = assertInsideTargetDir(
            resolvedVault,
            path.join(resolvedVault, ...cleanRel.split('/'))
          );
          if (options.mode === 'merge' && (await pathExists(destPath))) {
            continue;
          }
          await fs.mkdir(path.dirname(destPath), { recursive: true });
          await fs.writeFile(destPath, md.content, 'utf-8');
          restoredMdCount++;
        }
      }
    }

    return {
      calendarPayload,
      settingsPayload,
      writingPayload,
      sheetsPayload,
      restoredMdCount,
      restoredPhotoCount,
    };
  });
}

export interface PortableFullBundle {
  version: 3;
  exportedAt: string;
  events: CalendarStore['events'];
  categories: CalendarStore['categories'];
  tasks: CalendarStore['tasks'];
  kanbanColumns: CalendarStore['kanbanColumns'];
  sprints: CalendarStore['sprints'];
  pacts: CalendarStore['pacts'];
  fieldNotes: CalendarStore['fieldNotes'];
  cognitiveScripts: CalendarStore['cognitiveScripts'];
  resistanceLogs: CalendarStore['resistanceLogs'];
  plusMinusNext: CalendarStore['plusMinusNext'];
  musicVaultPath?: string;
  musicAlbumCovers: Record<string, string>;
  experimentsExportPath?: string;
  settings: AppSettings;
  musicVaultFiles: Array<{ relativePath: string; content: string }>;
  musicCovers: Array<{ fileName: string; mime: string; base64: string }>;
  writingStore?: WritingStore;
  sheetsStore?: SheetsStore;
}

export async function buildPortableFullBundle(
  dataDir: string,
  calendarData: CalendarStore,
  settingsData: AppSettings,
  writingData?: WritingStore,
  sheetsData?: SheetsStore
): Promise<PortableFullBundle> {
  const coverFiles = await collectCoverPhotos(dataDir);
  const vaultRoot = sanitizeBackupPath(calendarData.musicVaultPath);
  const mdFiles =
    vaultRoot && !isForeignWindowsPath(vaultRoot) && (await pathExists(vaultRoot))
      ? await collectMarkdownFilesRecursive(path.resolve(vaultRoot))
      : [];

  return {
    version: 3,
    exportedAt: new Date().toISOString(),
    events: calendarData.events,
    categories: calendarData.categories,
    tasks: calendarData.tasks,
    kanbanColumns: calendarData.kanbanColumns,
    sprints: calendarData.sprints,
    pacts: calendarData.pacts ?? [],
    fieldNotes: calendarData.fieldNotes ?? [],
    cognitiveScripts: calendarData.cognitiveScripts ?? [],
    resistanceLogs: calendarData.resistanceLogs ?? [],
    plusMinusNext: calendarData.plusMinusNext ?? [],
    ...(calendarData.musicVaultPath
      ? { musicVaultPath: calendarData.musicVaultPath }
      : {}),
    musicAlbumCovers: calendarData.musicAlbumCovers ?? {},
    ...(calendarData.experimentsExportPath
      ? { experimentsExportPath: calendarData.experimentsExportPath }
      : {}),
    settings: settingsData,
    musicVaultFiles: mdFiles.map((m) => ({
      relativePath: m.relativePath,
      content: m.content,
    })),
    musicCovers: coverFiles.map((c) => ({
      fileName: c.fileName,
      mime: c.mime,
      base64: c.buffer.toString('base64'),
    })),
    ...(writingData ? { writingStore: writingData } : {}),
    ...(sheetsData ? { sheetsStore: sheetsData } : {}),
  };
}

export async function restorePortableAssetsFromBundle(options: {
  dataDir: string;
  targetMusicVaultPath?: string;
  rawMusicCovers?: unknown;
  rawMusicVaultFiles?: unknown;
  mode?: 'merge' | 'replace';
}): Promise<{ restoredPhotoCount: number; restoredMdCount: number }> {
  let restoredPhotoCount = 0;
  let restoredMdCount = 0;

  if (Array.isArray(options.rawMusicCovers) && options.rawMusicCovers.length > 0) {
    const targetCoversDir = assertInsideTargetDir(
      options.dataDir,
      path.join(options.dataDir, 'music-covers')
    );
    await fs.mkdir(targetCoversDir, { recursive: true });
    for (const entry of options.rawMusicCovers.slice(0, 1000)) {
      if (!entry || typeof entry !== 'object') continue;
      const rec = entry as Record<string, unknown>;
      const fileName = typeof rec.fileName === 'string' ? rec.fileName.trim() : '';
      const b64 = typeof rec.base64 === 'string' ? rec.base64.trim() : '';
      if (!COVER_FILENAME_RE.test(fileName) || !b64) continue;
      const buf = Buffer.from(b64, 'base64');
      if (buf.length === 0 || buf.length > MAX_RESTORE_IMAGE_BYTES) continue;
      if (!detectImageTypeFromBuffer(buf)) continue;
      const dest = assertInsideTargetDir(targetCoversDir, path.join(targetCoversDir, fileName));
      await fs.writeFile(dest, buf);
      restoredPhotoCount++;
    }
  }

  const cleanVault = sanitizeBackupPath(options.targetMusicVaultPath);
  if (
    Array.isArray(options.rawMusicVaultFiles) &&
    options.rawMusicVaultFiles.length > 0 &&
    cleanVault &&
    !isForeignWindowsPath(cleanVault)
  ) {
    const resolvedVault = path.resolve(cleanVault);
    await fs.mkdir(resolvedVault, { recursive: true });
    for (const entry of options.rawMusicVaultFiles.slice(0, 5000)) {
      if (!entry || typeof entry !== 'object') continue;
      const rec = entry as Record<string, unknown>;
      const rel = normalizeRelativeMdPath(String(rec.relativePath ?? ''));
      const content = typeof rec.content === 'string' ? rec.content : null;
      if (!rel || content === null) continue;
      const destPath = assertInsideTargetDir(
        resolvedVault,
        path.join(resolvedVault, ...rel.split('/'))
      );
      if (options.mode === 'merge' && (await pathExists(destPath))) {
        continue;
      }
      await fs.mkdir(path.dirname(destPath), { recursive: true });
      await fs.writeFile(destPath, content, 'utf-8');
      restoredMdCount++;
    }
  }

  return { restoredPhotoCount, restoredMdCount };
}
