import { useCallback, useEffect, useState } from 'react';
import type { Dispatch, SetStateAction } from 'react';
import { requestJsonWithToast, type ShowToastFn } from '../../shared/api/httpClient.ts';
import type {
  AppMode,
  AppSettings,
  AppThemeId,
  AppWorkspaceMode,
  BackupManifest,
  BackupsState,
  CalendarCategory,
  CalendarEvent,
  CognitiveScript,
  ExperimentPact,
  ExperimentsVisualMode,
  FieldNote,
  KanbanColumn,
  PlusMinusNextEntry,
  ResistanceCheckIn,
  Sprint,
  TaskItem,
} from '../../shared/types/index.ts';
import {
  isWorkspaceTabAllowedInMode,
  normalizeModeTabOrder,
} from '../../shared/utils/taskMode.ts';
import {
  applyThemeToDocument,
  getSavedAppMode,
  getSavedHobbyThemeId,
  getSavedThemeId,
  isPastelThemeId,
  saveAndApplyTheme,
} from '../../shared/utils/themes.ts';

function readCachedSettings(): AppSettings {
  const themeId: AppThemeId = getSavedThemeId();
  const hobbyThemeId: AppThemeId = getSavedHobbyThemeId();
  const appMode: AppMode = getSavedAppMode();
  let sidebarDefaultOpen = false;
  let use24h = false;
  let showEarlyHours = false;
  let experimentsVisualMode: ExperimentsVisualMode = 'both';
  let autoBackupOnClose = true;
  let backupFolderPath: string | undefined;
  let workTabOrder = normalizeModeTabOrder('work');
  let hobbyTabOrder = normalizeModeTabOrder('hobby');

  try {
    sidebarDefaultOpen = window.localStorage.getItem('tempo-sidebar-default-open') === 'true';
    use24h = window.localStorage.getItem('tempo-use-24h') === 'true';
    showEarlyHours = window.localStorage.getItem('tempo-show-early-hours') === 'true';
    const vis = window.localStorage.getItem('tempo-experiments-visual-mode');
    if (vis === 'city' || vis === 'graph' || vis === 'both' || vis === 'none') {
      experimentsVisualMode = vis;
    }
    const autoBk = window.localStorage.getItem('tempo-auto-backup-close');
    if (autoBk === 'false') {
      autoBackupOnClose = false;
    }
    const storedBkPath = window.localStorage.getItem('tempo-backup-folder-path');
    if (storedBkPath) {
      backupFolderPath = storedBkPath;
    }
    const rawWorkTabs = window.localStorage.getItem('tempo-work-tab-order');
    if (rawWorkTabs) {
      const parsedWork = JSON.parse(rawWorkTabs);
      if (Array.isArray(parsedWork)) {
        workTabOrder = normalizeModeTabOrder('work', parsedWork);
      }
    }
    const rawHobbyTabs = window.localStorage.getItem('tempo-hobby-tab-order');
    if (rawHobbyTabs) {
      const parsedHobby = JSON.parse(rawHobbyTabs);
      if (Array.isArray(parsedHobby)) {
        hobbyTabOrder = normalizeModeTabOrder('hobby', parsedHobby);
      }
    }
  } catch {
    // Ignore storage errors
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
    updatedAt: '',
  };
}

function mirrorSettingsToCache(next: AppSettings): void {
  saveAndApplyTheme(next.themeId, next.hobbyThemeId, next.appMode);
  try {
    window.localStorage.setItem('tempo-sidebar-default-open', String(next.sidebarDefaultOpen));
    window.localStorage.setItem('tempo-use-24h', String(next.use24h));
    window.localStorage.setItem('tempo-show-early-hours', String(next.showEarlyHours));
    window.localStorage.setItem('tempo-experiments-visual-mode', next.experimentsVisualMode);
    window.localStorage.setItem('tempo-auto-backup-close', String(next.autoBackupOnClose));
    if (next.backupFolderPath) {
      window.localStorage.setItem('tempo-backup-folder-path', next.backupFolderPath);
    } else {
      window.localStorage.removeItem('tempo-backup-folder-path');
    }
    if (next.workTabOrder) {
      window.localStorage.setItem('tempo-work-tab-order', JSON.stringify(next.workTabOrder));
    }
    if (next.hobbyTabOrder) {
      window.localStorage.setItem('tempo-hobby-tab-order', JSON.stringify(next.hobbyTabOrder));
    }
  } catch {
    // Ignore storage errors
  }
}

export function normalizeClientSettings(
  raw: unknown,
  fallback: AppSettings
): AppSettings {
  if (!raw || typeof raw !== 'object') return fallback;
  const obj = raw as Record<string, unknown>;
  const themeId =
    typeof obj.themeId === 'string' && isPastelThemeId(obj.themeId)
      ? obj.themeId
      : fallback.themeId;
  const hobbyThemeId =
    typeof obj.hobbyThemeId === 'string' && isPastelThemeId(obj.hobbyThemeId)
      ? obj.hobbyThemeId
      : fallback.hobbyThemeId;
  const appMode: AppMode =
    obj.appMode === 'hobby' || obj.appMode === 'work'
      ? obj.appMode
      : fallback.appMode;
  const sidebarDefaultOpen =
    typeof obj.sidebarDefaultOpen === 'boolean'
      ? obj.sidebarDefaultOpen
      : fallback.sidebarDefaultOpen;
  const use24h = typeof obj.use24h === 'boolean' ? obj.use24h : fallback.use24h;
  const showEarlyHours =
    typeof obj.showEarlyHours === 'boolean'
      ? obj.showEarlyHours
      : fallback.showEarlyHours;
  const experimentsVisualMode =
    obj.experimentsVisualMode === 'city' ||
    obj.experimentsVisualMode === 'graph' ||
    obj.experimentsVisualMode === 'both' ||
    obj.experimentsVisualMode === 'none'
      ? obj.experimentsVisualMode
      : fallback.experimentsVisualMode;
  const autoBackupOnClose =
    typeof obj.autoBackupOnClose === 'boolean'
      ? obj.autoBackupOnClose
      : fallback.autoBackupOnClose;

  let backupFolderPath = fallback.backupFolderPath;
  if (obj.backupFolderPath === null || obj.backupFolderPath === '') {
    backupFolderPath = undefined;
  } else if (typeof obj.backupFolderPath === 'string') {
    backupFolderPath = obj.backupFolderPath.trim() || undefined;
  }

  const workTabOrder =
    obj.workTabOrder === null
      ? normalizeModeTabOrder('work')
      : Array.isArray(obj.workTabOrder)
        ? normalizeModeTabOrder(
            'work',
            obj.workTabOrder.filter((v): v is string => typeof v === 'string')
          )
        : normalizeModeTabOrder('work', fallback.workTabOrder);

  const hobbyTabOrder =
    obj.hobbyTabOrder === null
      ? normalizeModeTabOrder('hobby')
      : Array.isArray(obj.hobbyTabOrder)
        ? normalizeModeTabOrder(
            'hobby',
            obj.hobbyTabOrder.filter((v): v is string => typeof v === 'string')
          )
        : normalizeModeTabOrder('hobby', fallback.hobbyTabOrder);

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
      typeof obj.updatedAt === 'string' ? obj.updatedAt : fallback.updatedAt,
  };
}

export interface ImportedWorkspacePayload {
  events?: CalendarEvent[];
  categories?: CalendarCategory[];
  tasks?: TaskItem[];
  kanbanColumns?: KanbanColumn[];
  sprints?: Sprint[];
  pacts?: ExperimentPact[];
  fieldNotes?: FieldNote[];
  cognitiveScripts?: CognitiveScript[];
  resistanceLogs?: ResistanceCheckIn[];
  plusMinusNext?: PlusMinusNextEntry[];
  musicVaultPath?: string;
  importedCount?: number;
  restoredMdCount?: number;
  restoredPhotoCount?: number;
}

interface UseSettingsAndBackupOptions {
  showToast: ShowToastFn;
  reload: () => Promise<void>;
  setWorkspaceMode: Dispatch<SetStateAction<AppWorkspaceMode>>;
  applyImportedData: (data: ImportedWorkspacePayload) => void;
}

export function useSettingsAndBackup({
  showToast,
  reload,
  setWorkspaceMode,
  applyImportedData,
}: UseSettingsAndBackupOptions) {
  const [settings, setSettings] = useState<AppSettings>(() => {
    const cached = readCachedSettings();
    applyThemeToDocument(
      cached.appMode === 'hobby' ? cached.hobbyThemeId : cached.themeId
    );
    return cached;
  });
  const [settingsLoaded, setSettingsLoaded] = useState(false);

  const applyLoadedSettings = useCallback((rawSettings: unknown) => {
    setSettings((prev) => {
      const normalized = normalizeClientSettings(rawSettings, prev);
      mirrorSettingsToCache(normalized);
      return normalized;
    });
    setSettingsLoaded(true);
  }, []);

  // Browser fallback for auto-backup on tab/window close (Electron handles close natively in main.cjs)
  useEffect(() => {
    const isDesktop = Boolean(
      (window as unknown as { tempoDesktop?: { isDesktop?: boolean } }).tempoDesktop
        ?.isDesktop
    );
    if (isDesktop) return;

    function handlePageHide() {
      if (!settings.autoBackupOnClose) return;
      if (typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
        navigator.sendBeacon('/api/backups/run?trigger=on-close');
      }
    }

    window.addEventListener('pagehide', handlePageHide);
    return () => window.removeEventListener('pagehide', handlePageHide);
  }, [settings.autoBackupOnClose]);

  const updateSettings = useCallback(
    async (patch: Partial<Omit<AppSettings, 'updatedAt'>>) => {
      let optimistic!: AppSettings;
      setSettings((prev) => {
        optimistic = normalizeClientSettings({ ...prev, ...patch }, prev);
        mirrorSettingsToCache(optimistic);
        return optimistic;
      });
      try {
        const res = await fetch('/api/settings', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(patch),
        });
        if (!res.ok) {
          throw new Error('Failed to save settings');
        }
        const payload = await res.json();
        if (payload?.settings) {
          setSettings((prev) => {
            const saved = normalizeClientSettings(payload.settings, prev);
            mirrorSettingsToCache(saved);
            return saved;
          });
        }
      } catch (err) {
        showToast(
          err instanceof Error ? err.message : 'Unable to persist settings',
          { tone: 'error' }
        );
      }
    },
    [showToast]
  );

  const setUse24h = useCallback(
    (val: boolean) => {
      void updateSettings({ use24h: val });
    },
    [updateSettings]
  );

  const setAppMode = useCallback(
    (nextMode: AppMode) => {
      setWorkspaceMode((currTab) =>
        isWorkspaceTabAllowedInMode(currTab, nextMode) ? currTab : 'dashboard'
      );
      void updateSettings({ appMode: nextMode });
    },
    [setWorkspaceMode, updateSettings]
  );

  useEffect(() => {
    const targetTheme =
      settings.appMode === 'hobby' ? settings.hobbyThemeId : settings.themeId;
    applyThemeToDocument(targetTheme);
  }, [settings.appMode, settings.themeId, settings.hobbyThemeId]);

  useEffect(() => {
    setWorkspaceMode((currTab) =>
      isWorkspaceTabAllowedInMode(currTab, settings.appMode) ? currTab : 'dashboard'
    );
  }, [setWorkspaceMode, settings.appMode]);

  const runFullBackup = useCallback(async (): Promise<{
    manifest: BackupManifest;
    backupsState: BackupsState;
  }> => {
    const data = await requestJsonWithToast<{
      manifest: BackupManifest;
      backupsState: BackupsState;
    }>(
      '/api/backups/run',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ trigger: 'manual' }),
      },
      'Failed to create full backup',
      showToast
    );
    const m = data.manifest;
    showToast(
      `Backup saved (${m.eventsCount} events, ${m.musicMarkdownCount} .md files, ${m.photoFilesCount} photos)`
    );
    return {
      manifest: m,
      backupsState: data.backupsState,
    };
  }, [showToast]);

  const importBackup = useCallback(
    async (
      payload: Record<string, unknown> & { mode: 'merge' | 'replace' }
    ): Promise<number> => {
      const data = await requestJsonWithToast<ImportedWorkspacePayload>(
        '/api/import',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        },
        'Failed to import backup',
        showToast
      );
      applyImportedData(data);
      await reload();
      const count = Number(data.importedCount) || 0;
      const mdCount = Number(data.restoredMdCount) || 0;
      const photoCount = Number(data.restoredPhotoCount) || 0;
      const extras = [
        mdCount > 0 ? `${mdCount} .md` : '',
        photoCount > 0 ? `${photoCount} photos` : '',
      ]
        .filter(Boolean)
        .join(', ');
      showToast(
        `Restored ${count} item${count === 1 ? '' : 's'}${extras ? ` + ${extras}` : ''}`
      );
      return count;
    },
    [applyImportedData, reload, showToast]
  );

  return {
    settings,
    settingsLoaded,
    applyLoadedSettings,
    updateSettings,
    setUse24h,
    setAppMode,
    runFullBackup,
    importBackup,
  };
}
