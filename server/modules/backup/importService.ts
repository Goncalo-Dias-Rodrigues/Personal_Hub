import crypto from 'node:crypto';
import type {
  CalendarCategory,
  CalendarEvent,
  CalendarStore,
  CategoryColorKey,
  KanbanColumn,
  Sprint,
  SprintStatus,
  TaskItem,
} from '../../../src/shared/types/index.ts';
import { isValidDateString, sanitizeText } from '../../shared/storage/pathSecurity.ts';
import {
  VALID_COLOR_KEYS,
  validateEventPayload,
  type LocalCalendarStore,
} from '../calendar/index.ts';
import {
  DEFAULT_MUSIC_VAULT_PATH,
  sanitizeAlbumCoversMap,
  sanitizeVaultPath,
} from '../music/index.ts';
import type { LocalSettingsStore } from '../settings/index.ts';
import { sanitizeSheetsStore, type LocalSheetsStore } from '../sheets/index.ts';
import {
  VALID_SPRINT_STATUSES,
  validateTaskPayload,
} from '../tasks/index.ts';
import { sanitizeWritingStore, type LocalWritingStore } from '../writing/index.ts';
import {
  createFullBackupSnapshot,
  restorePortableAssetsFromBundle,
} from './backupService.ts';

export interface BackupModuleDeps {
  store: LocalCalendarStore;
  settingsStore: LocalSettingsStore;
  writingStore: LocalWritingStore;
  sheetsStore: LocalSheetsStore;
}

export async function runFullBackupWithTrigger(
  deps: BackupModuleDeps,
  trigger: 'manual' | 'on-close'
) {
  const [calendarData, settingsData, writingData, sheetsData] = await Promise.all([
    deps.store.read(),
    deps.settingsStore.read(),
    deps.writingStore.read(),
    deps.sheetsStore.read(),
  ]);
  return createFullBackupSnapshot({
    dataDir: deps.store.getDataDir(),
    calendarData,
    settingsData,
    writingData,
    sheetsData,
    trigger,
  });
}

export async function mergeOrReplaceWritingStore(
  writingStore: LocalWritingStore,
  rawWritingStore: unknown,
  mode: 'merge' | 'replace'
): Promise<void> {
  if (mode === 'replace') {
    await writingStore.replaceStore(rawWritingStore);
    return;
  }
  const incoming = sanitizeWritingStore(rawWritingStore);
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

export async function mergeOrReplaceSheetsStore(
  sheetsStore: LocalSheetsStore,
  rawSheetsStore: unknown,
  mode: 'merge' | 'replace'
): Promise<void> {
  if (mode === 'replace') {
    await sheetsStore.replaceStore(rawSheetsStore);
    return;
  }
  const incoming = sanitizeSheetsStore(rawSheetsStore);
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

export async function applyCalendarAndAssetImport(
  deps: Pick<BackupModuleDeps, 'store' | 'settingsStore'>,
  rawPayload: Record<string, unknown>,
  mode: 'merge' | 'replace',
  options?: { skipAssetRestore?: boolean; settingsPatch?: unknown }
) {
  const { store, settingsStore } = deps;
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
        mergedSprints,
        undefined,
        { skipAutoPromote: true }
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

    const mergeById = <T extends { id?: string }>(
      existingList: T[] | undefined,
      incomingRaw: unknown
    ): T[] => {
      if (!Array.isArray(incomingRaw)) return existingList ?? [];
      if (mode === 'replace') return incomingRaw as T[];
      const base = existingList ?? [];
      return [
        ...base,
        ...(incomingRaw as T[]).filter(
          (item) =>
            item &&
            typeof item === 'object' &&
            !base.some((existing) => existing.id === item.id)
        ),
      ];
    };

    const nextStore: CalendarStore = {
      version: 2,
      categories: mergedCategories,
      events: mergedEvents,
      tasks: mergedTasks,
      kanbanColumns: mergedColumns,
      sprints: mergedSprints,
      musicVaultPath: targetVaultPath,
      musicAlbumCovers: mergedCovers,
      pacts: mergeById(current.pacts, rawPayload.pacts),
      fieldNotes: mergeById(current.fieldNotes, rawPayload.fieldNotes),
      cognitiveScripts: mergeById(current.cognitiveScripts, rawPayload.cognitiveScripts),
      resistanceLogs: mergeById(current.resistanceLogs, rawPayload.resistanceLogs),
      plusMinusNext: mergeById(current.plusMinusNext, rawPayload.plusMinusNext),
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
