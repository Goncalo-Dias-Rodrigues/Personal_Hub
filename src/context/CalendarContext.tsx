import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type {
  AppMode,
  AppSettings,
  AppThemeId,
  AppWorkspaceMode,
  BackupManifest,
  BackupsState,
  CalendarCategory,
  CalendarEvent,
  CalendarViewMode,
  CategoryColorKey,
  CognitiveScript,
  CognitiveScriptType,
  EnergyImpact,
  ExperimentPact,
  ExperimentsVisualMode,
  FieldNote,
  FieldNoteType,
  GrowthLoopDecision,
  KairosEnergyMode,
  KanbanColumn,
  PactCheckInStatus,
  PactFrequency,
  PactStatus,
  PlusMinusNextEntry,
  RecurrenceRule,
  ResistanceCheckIn,
  ResistanceLens,
  Sprint,
  SprintStatus,
  StorageInfo,
  SubtaskItem,
  TaskItem,
  TaskModeTag,
  TaskPriority,
} from '../types/calendar';
import { addDays, addMonths, getTodayKey } from '../utils/dateUtils';
import {
  isWorkspaceTabAllowedInMode,
  normalizeModeTabOrder,
} from '../utils/taskMode';
import {
  applyThemeToDocument,
  getSavedAppMode,
  getSavedHobbyThemeId,
  getSavedThemeId,
  isPastelThemeId,
  saveAndApplyTheme,
} from '../utils/themes';

export interface EventDraftInput {
  title: string;
  description: string;
  location: string;
  date: string;
  startMinutes: number;
  endMinutes: number;
  isAllDay: boolean;
  categoryId: string;
  recurrence: RecurrenceRule;
  linkedTaskId?: string | null;
  linkedPactId?: string | null;
}

export interface TaskDraftInput {
  title: string;
  description?: string;
  completed?: boolean;
  mode?: TaskModeTag;
  columnId?: string;
  order?: number;
  priority?: TaskPriority;
  dueDate?: string | null;
  estimatedMinutes?: number | null;
  storyPoints?: number | null;
  categoryId?: string;
  labels?: string[];
  sprintId?: string | null;
  linkedPactId?: string | null;
  subtasks?: SubtaskItem[];
}

export interface SprintDraftInput {
  name: string;
  goal?: string;
  startDate: string;
  endDate: string;
  status?: SprintStatus;
}

export interface PactDraftInput {
  action: string;
  durationLabel: string;
  targetDays: number;
  frequency: PactFrequency;
  kairosMode: KairosEnergyMode;
  hypothesis?: string;
  purposefulWhy?: string;
  categoryId?: string;
  status?: PactStatus;
  startDate?: string;
  endDate?: string;
  linkedScriptId?: string;
  growthDecision?: GrowthLoopDecision;
  reflectionSummary?: string;
  statement?: string;
}

export interface FieldNoteDraftInput {
  text: string;
  noteType?: FieldNoteType;
  energyImpact?: EnergyImpact;
  date?: string;
  time?: string;
  linkedPactId?: string;
}

export interface CognitiveScriptDraftInput {
  scriptType: CognitiveScriptType;
  oldBelief: string;
  curiosityReframe?: string;
  convertedPactId?: string;
  unlearned?: boolean;
}

export interface ResistanceDraftInput {
  lens: ResistanceLens;
  signal: string;
  adjustment?: string;
  date?: string;
  pactId?: string;
  taskId?: string;
}

export interface PlusMinusNextDraftInput {
  title?: string;
  date?: string;
  pactId?: string;
  plus: string[];
  minus: string[];
  next: string[];
  learnInPublicSummary?: string;
}

export interface ToastNotice {
  id: string;
  message: string;
  tone: 'neutral' | 'error';
  undoLabel?: string;
  onUndo?: () => Promise<void> | void;
}

interface CalendarContextValue {
  events: CalendarEvent[];
  categories: CalendarCategory[];
  tasks: TaskItem[];
  kanbanColumns: KanbanColumn[];
  sprints: Sprint[];
  pacts: ExperimentPact[];
  fieldNotes: FieldNote[];
  cognitiveScripts: CognitiveScript[];
  resistanceLogs: ResistanceCheckIn[];
  plusMinusNext: PlusMinusNextEntry[];
  experimentsExportPath: string;
  musicVaultPath: string;
  storageInfo: StorageInfo | null;
  settings: AppSettings;
  settingsLoaded: boolean;
  isLoading: boolean;
  reloadRevision: number;
  error: string | null;
  appMode: AppMode;
  activeThemeId: AppThemeId;
  workspaceMode: AppWorkspaceMode;
  viewMode: CalendarViewMode;
  anchorDate: string;
  searchQuery: string;
  use24h: boolean;
  showDueTasksOnCalendar: boolean;
  toast: ToastNotice | null;
  setAppMode: (mode: AppMode) => void;
  setWorkspaceMode: (mode: AppWorkspaceMode) => void;
  setViewMode: (view: CalendarViewMode) => void;
  setAnchorDate: (dateKey: string) => void;
  setSearchQuery: (q: string) => void;
  setUse24h: (val: boolean) => void;
  updateSettings: (patch: Partial<Omit<AppSettings, 'updatedAt'>>) => Promise<void>;
  setShowDueTasksOnCalendar: (val: boolean) => void;
  goToToday: () => void;
  navigatePeriod: (delta: -1 | 1) => void;
  showToast: (
    message: string,
    options?: {
      tone?: 'neutral' | 'error';
      undoLabel?: string;
      onUndo?: () => Promise<void> | void;
    }
  ) => void;
  dismissToast: () => void;
  reload: () => Promise<void>;
  createEvent: (input: EventDraftInput) => Promise<CalendarEvent>;
  updateEvent: (
    id: string,
    patch: Partial<EventDraftInput>,
    options?: { scope?: 'single' | 'series'; occurrenceDate?: string }
  ) => Promise<void>;
  deleteEvent: (
    id: string,
    options?: { scope?: 'single' | 'series'; occurrenceDate?: string; label?: string }
  ) => Promise<void>;
  createCategory: (name: string, colorKey: CategoryColorKey) => Promise<CalendarCategory>;
  updateCategory: (
    id: string,
    patch: Partial<Pick<CalendarCategory, 'name' | 'colorKey' | 'visible'>>
  ) => Promise<void>;
  deleteCategory: (id: string) => Promise<void>;
  toggleCategoryVisibility: (id: string) => Promise<void>;
  createTask: (input: TaskDraftInput) => Promise<TaskItem>;
  updateTask: (id: string, patch: Partial<TaskDraftInput>) => Promise<TaskItem>;
  deleteTask: (id: string, options?: { removeLinkedEvents?: boolean }) => Promise<void>;
  scheduleTaskOnCalendar: (
    taskId: string,
    schedule: {
      date: string;
      startMinutes: number;
      endMinutes: number;
      isAllDay?: boolean;
      location?: string;
    }
  ) => Promise<CalendarEvent>;
  createColumn: (
    name: string,
    colorKey: CategoryColorKey,
    isDoneColumn?: boolean
  ) => Promise<KanbanColumn>;
  updateColumn: (
    id: string,
    patch: Partial<Pick<KanbanColumn, 'name' | 'colorKey' | 'order' | 'isDoneColumn'>>
  ) => Promise<void>;
  deleteColumn: (id: string) => Promise<void>;
  createSprint: (input: SprintDraftInput) => Promise<Sprint>;
  updateSprint: (
    id: string,
    patch: Partial<SprintDraftInput> & { moveIncompleteToBacklog?: boolean }
  ) => Promise<void>;
  deleteSprint: (id: string) => Promise<void>;
  createPact: (input: PactDraftInput) => Promise<ExperimentPact>;
  updatePact: (id: string, patch: Partial<PactDraftInput>) => Promise<ExperimentPact>;
  checkInPact: (
    id: string,
    payload: {
      date?: string;
      status?: PactCheckInStatus;
      note?: string;
      energy?: EnergyImpact;
      remove?: boolean;
    }
  ) => Promise<ExperimentPact>;
  deletePact: (id: string) => Promise<void>;
  createFieldNote: (input: FieldNoteDraftInput) => Promise<FieldNote>;
  deleteFieldNote: (id: string) => Promise<void>;
  createCognitiveScript: (input: CognitiveScriptDraftInput) => Promise<CognitiveScript>;
  updateCognitiveScript: (
    id: string,
    patch: Partial<CognitiveScriptDraftInput>
  ) => Promise<CognitiveScript>;
  deleteCognitiveScript: (id: string) => Promise<void>;
  createResistanceLog: (input: ResistanceDraftInput) => Promise<ResistanceCheckIn>;
  createPlusMinusNext: (input: PlusMinusNextDraftInput) => Promise<PlusMinusNextEntry>;
  deletePlusMinusNext: (id: string) => Promise<void>;
  exportExperimentMarkdown: (payload: {
    folderPath: string;
    fileName: string;
    markdown: string;
  }) => Promise<{ filePath: string; folderPath: string }>;
  runFullBackup: () => Promise<{
    manifest: BackupManifest;
    backupsState: BackupsState;
  }>;
  importBackup: (
    payload: Record<string, unknown> & { mode: 'merge' | 'replace' }
  ) => Promise<number>;
}

const CalendarContext = createContext<CalendarContextValue | null>(null);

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

function normalizeClientSettings(raw: unknown, fallback: AppSettings): AppSettings {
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

export function CalendarProvider({ children }: { children: React.ReactNode }) {
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [categories, setCategories] = useState<CalendarCategory[]>([]);
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [kanbanColumns, setKanbanColumns] = useState<KanbanColumn[]>([]);
  const [sprints, setSprints] = useState<Sprint[]>([]);
  const [pacts, setPacts] = useState<ExperimentPact[]>([]);
  const [fieldNotes, setFieldNotes] = useState<FieldNote[]>([]);
  const [cognitiveScripts, setCognitiveScripts] = useState<CognitiveScript[]>([]);
  const [resistanceLogs, setResistanceLogs] = useState<ResistanceCheckIn[]>([]);
  const [plusMinusNext, setPlusMinusNext] = useState<PlusMinusNextEntry[]>([]);
  const [experimentsExportPath, setExperimentsExportPath] = useState('');
  const [musicVaultPath, setMusicVaultPath] = useState('');
  const [storageInfo, setStorageInfo] = useState<StorageInfo | null>(null);
  const [settings, setSettings] = useState<AppSettings>(() => {
    const cached = readCachedSettings();
    applyThemeToDocument(
      cached.appMode === 'hobby' ? cached.hobbyThemeId : cached.themeId
    );
    return cached;
  });
  const [settingsLoaded, setSettingsLoaded] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [reloadRevision, setReloadRevision] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [workspaceMode, setWorkspaceMode] = useState<AppWorkspaceMode>('dashboard');
  const [viewMode, setViewMode] = useState<CalendarViewMode>('week');
  const [anchorDate, setAnchorDate] = useState<string>(() => getTodayKey());
  const [searchQuery, setSearchQuery] = useState('');
  const [showDueTasksOnCalendar, setShowDueTasksOnCalendar] = useState(true);
  const [toast, setToast] = useState<ToastNotice | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback(
    (
      message: string,
      options?: {
        tone?: 'neutral' | 'error';
        undoLabel?: string;
        onUndo?: () => Promise<void> | void;
      }
    ) => {
      if (toastTimerRef.current) {
        window.clearTimeout(toastTimerRef.current);
      }
      const next: ToastNotice = {
        id: String(Date.now()),
        message,
        tone: options?.tone ?? 'neutral',
        undoLabel: options?.undoLabel,
        onUndo: options?.onUndo,
      };
      setToast(next);
      toastTimerRef.current = window.setTimeout(() => {
        setToast(null);
      }, 5000);
    },
    []
  );

  const dismissToast = useCallback(() => {
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    setToast(null);
  }, []);

  const reload = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/calendar');
      if (!res.ok) {
        throw new Error('Failed to load workspace data');
      }
      const data = await res.json();
      setEvents(Array.isArray(data.events) ? data.events : []);
      setCategories(Array.isArray(data.categories) ? data.categories : []);
      setTasks(Array.isArray(data.tasks) ? data.tasks : []);
      setKanbanColumns(
        Array.isArray(data.kanbanColumns)
          ? [...data.kanbanColumns].sort((a, b) => a.order - b.order)
          : []
      );
      setSprints(Array.isArray(data.sprints) ? data.sprints : []);
      setPacts(Array.isArray(data.pacts) ? data.pacts : []);
      setFieldNotes(Array.isArray(data.fieldNotes) ? data.fieldNotes : []);
      setCognitiveScripts(
        Array.isArray(data.cognitiveScripts) ? data.cognitiveScripts : []
      );
      setResistanceLogs(
        Array.isArray(data.resistanceLogs) ? data.resistanceLogs : []
      );
      setPlusMinusNext(
        Array.isArray(data.plusMinusNext) ? data.plusMinusNext : []
      );
      if (typeof data.experimentsExportPath === 'string') {
        setExperimentsExportPath(data.experimentsExportPath);
      }
      if (typeof data.musicVaultPath === 'string') {
        setMusicVaultPath(data.musicVaultPath);
      }
      if (data.settings) {
        setSettings((prev) => {
          const normalized = normalizeClientSettings(data.settings, prev);
          mirrorSettingsToCache(normalized);
          return normalized;
        });
        setSettingsLoaded(true);
      }
      if (data.storage) {
        setStorageInfo(data.storage);
      }
      setReloadRevision((r) => r + 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach local storage');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    reload();
  }, [reload]);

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
    [updateSettings]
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
  }, [settings.appMode]);

  const goToToday = useCallback(() => {
    setAnchorDate(getTodayKey());
  }, []);

  const navigatePeriod = useCallback(
    (delta: -1 | 1) => {
      setAnchorDate((prev) => {
        if (viewMode === 'day') return addDays(prev, delta);
        if (viewMode === 'week') return addDays(prev, delta * 7);
        return addMonths(prev, delta);
      });
    },
    [viewMode]
  );

  const createEvent = useCallback(
    async (input: EventDraftInput): Promise<CalendarEvent> => {
      const res = await fetch('/api/events', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      });
      const data = await res.json();
      if (!res.ok) {
        const msg = data?.error || 'Could not create event';
        showToast(msg, { tone: 'error' });
        throw new Error(msg);
      }
      const created = data.event as CalendarEvent;
      setEvents((prev) => [...prev, created]);
      showToast(`Scheduled "${created.title}"`);
      return created;
    },
    [showToast]
  );

  const updateEvent = useCallback(
    async (
      id: string,
      patch: Partial<EventDraftInput>,
      options?: { scope?: 'single' | 'series'; occurrenceDate?: string }
    ): Promise<void> => {
      const prevEvents = events;
      const res = await fetch(`/api/events/${encodeURIComponent(id)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...patch,
          scope: options?.scope ?? 'series',
          occurrenceDate: options?.occurrenceDate,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        const msg = data?.error || 'Could not update event';
        showToast(msg, { tone: 'error' });
        throw new Error(msg);
      }
      if (Array.isArray(data.events)) {
        setEvents(data.events);
      }
      showToast('Event updated', {
        undoLabel: 'Undo',
        onUndo: async () => {
          await fetch('/api/import', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              mode: 'replace',
              events: prevEvents,
              categories,
              tasks,
              kanbanColumns,
              sprints,
            }),
          });
          setEvents(prevEvents);
        },
      });
    },
    [events, categories, tasks, kanbanColumns, sprints, showToast]
  );

  const deleteEvent = useCallback(
    async (
      id: string,
      options?: { scope?: 'single' | 'series'; occurrenceDate?: string; label?: string }
    ): Promise<void> => {
      const prevEvents = events;
      const params = new URLSearchParams();
      if (options?.scope) params.set('scope', options.scope);
      if (options?.occurrenceDate) params.set('occurrenceDate', options.occurrenceDate);

      const res = await fetch(
        `/api/events/${encodeURIComponent(id)}?${params.toString()}`,
        { method: 'DELETE' }
      );
      const data = await res.json();
      if (!res.ok) {
        const msg = data?.error || 'Could not delete event';
        showToast(msg, { tone: 'error' });
        throw new Error(msg);
      }
      if (Array.isArray(data.events)) {
        setEvents(data.events);
      }
      showToast(options?.label ? `Removed "${options.label}"` : 'Event removed', {
        undoLabel: 'Undo',
        onUndo: async () => {
          await fetch('/api/import', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              mode: 'replace',
              events: prevEvents,
              categories,
              tasks,
              kanbanColumns,
              sprints,
            }),
          });
          setEvents(prevEvents);
        },
      });
    },
    [events, categories, tasks, kanbanColumns, sprints, showToast]
  );

  const createCategory = useCallback(
    async (name: string, colorKey: CategoryColorKey): Promise<CalendarCategory> => {
      const res = await fetch('/api/categories', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, colorKey }),
      });
      const data = await res.json();
      if (!res.ok) {
        const msg = data?.error || 'Could not create category';
        showToast(msg, { tone: 'error' });
        throw new Error(msg);
      }
      const created = data.category as CalendarCategory;
      setCategories((prev) => [...prev, created]);
      showToast(`Added category "${created.name}"`);
      return created;
    },
    [showToast]
  );

  const updateCategory = useCallback(
    async (
      id: string,
      patch: Partial<Pick<CalendarCategory, 'name' | 'colorKey' | 'visible'>>
    ): Promise<void> => {
      setCategories((prev) =>
        prev.map((c) => (c.id === id ? { ...c, ...patch } : c))
      );
      const res = await fetch(`/api/categories/${encodeURIComponent(id)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      });
      const data = await res.json();
      if (!res.ok) {
        await reload();
        const msg = data?.error || 'Could not update category';
        showToast(msg, { tone: 'error' });
        throw new Error(msg);
      }
      if (data.category) {
        setCategories((prev) =>
          prev.map((c) => (c.id === id ? (data.category as CalendarCategory) : c))
        );
      }
    },
    [reload, showToast]
  );

  const toggleCategoryVisibility = useCallback(
    async (id: string) => {
      const target = categories.find((c) => c.id === id);
      if (!target) return;
      await updateCategory(id, { visible: !target.visible });
    },
    [categories, updateCategory]
  );

  const deleteCategory = useCallback(
    async (id: string): Promise<void> => {
      const res = await fetch(`/api/categories/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      const data = await res.json();
      if (!res.ok) {
        const msg = data?.error || 'Could not delete category';
        showToast(msg, { tone: 'error' });
        throw new Error(msg);
      }
      if (Array.isArray(data.categories)) setCategories(data.categories);
      if (Array.isArray(data.events)) setEvents(data.events);
      if (Array.isArray(data.tasks)) setTasks(data.tasks);
      showToast('Category deleted');
    },
    [showToast]
  );

  // --- TASK ACTIONS ---

  const createTask = useCallback(
    async (input: TaskDraftInput): Promise<TaskItem> => {
      const payload: TaskDraftInput = {
        ...input,
        mode: input.mode ?? settings.appMode,
      };
      const res = await fetch('/api/tasks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        const msg = data?.error || 'Could not create task';
        showToast(msg, { tone: 'error' });
        throw new Error(msg);
      }
      const created = data.task as TaskItem;
      setTasks((prev) => [...prev, created]);
      showToast(`Added task "${created.title}"`);
      return created;
    },
    [settings.appMode, showToast]
  );

  const updateTask = useCallback(
    async (id: string, patch: Partial<TaskDraftInput>): Promise<TaskItem> => {
      const res = await fetch(`/api/tasks/${encodeURIComponent(id)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      });
      const data = await res.json();
      if (!res.ok) {
        const msg = data?.error || 'Could not update task';
        showToast(msg, { tone: 'error' });
        throw new Error(msg);
      }
      if (Array.isArray(data.tasks)) setTasks(data.tasks);
      if (Array.isArray(data.events)) setEvents(data.events);
      return data.task as TaskItem;
    },
    [showToast]
  );

  const deleteTask = useCallback(
    async (id: string, options?: { removeLinkedEvents?: boolean }): Promise<void> => {
      const prevTasks = tasks;
      const prevEvents = events;
      const params = new URLSearchParams();
      if (options?.removeLinkedEvents) {
        params.set('removeLinkedEvents', 'true');
      }
      const target = tasks.find((t) => t.id === id);
      const res = await fetch(
        `/api/tasks/${encodeURIComponent(id)}?${params.toString()}`,
        { method: 'DELETE' }
      );
      const data = await res.json();
      if (!res.ok) {
        const msg = data?.error || 'Could not delete task';
        showToast(msg, { tone: 'error' });
        throw new Error(msg);
      }
      if (Array.isArray(data.tasks)) setTasks(data.tasks);
      if (Array.isArray(data.events)) setEvents(data.events);
      showToast(target ? `Deleted "${target.title}"` : 'Task deleted', {
        undoLabel: 'Undo',
        onUndo: async () => {
          await fetch('/api/import', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              mode: 'replace',
              events: prevEvents,
              categories,
              tasks: prevTasks,
              kanbanColumns,
              sprints,
            }),
          });
          setTasks(prevTasks);
          setEvents(prevEvents);
        },
      });
    },
    [tasks, events, categories, kanbanColumns, sprints, showToast]
  );

  const scheduleTaskOnCalendar = useCallback(
    async (
      taskId: string,
      schedule: {
        date: string;
        startMinutes: number;
        endMinutes: number;
        isAllDay?: boolean;
        location?: string;
      }
    ): Promise<CalendarEvent> => {
      const res = await fetch(`/api/tasks/${encodeURIComponent(taskId)}/schedule`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(schedule),
      });
      const data = await res.json();
      if (!res.ok) {
        const msg = data?.error || 'Could not schedule task';
        showToast(msg, { tone: 'error' });
        throw new Error(msg);
      }
      const created = data.event as CalendarEvent;
      setEvents((prev) => [...prev, created]);
      showToast(`Time-blocked "${created.title}" on ${created.date}`);
      return created;
    },
    [showToast]
  );

  // --- KANBAN COLUMN ACTIONS ---

  const createColumn = useCallback(
    async (
      name: string,
      colorKey: CategoryColorKey,
      isDoneColumn = false
    ): Promise<KanbanColumn> => {
      const res = await fetch('/api/columns', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, colorKey, isDoneColumn }),
      });
      const data = await res.json();
      if (!res.ok) {
        const msg = data?.error || 'Could not create column';
        showToast(msg, { tone: 'error' });
        throw new Error(msg);
      }
      if (Array.isArray(data.kanbanColumns)) {
        setKanbanColumns(data.kanbanColumns);
      }
      showToast(`Added column "${name}"`);
      return data.column as KanbanColumn;
    },
    [showToast]
  );

  const updateColumn = useCallback(
    async (
      id: string,
      patch: Partial<Pick<KanbanColumn, 'name' | 'colorKey' | 'order' | 'isDoneColumn'>>
    ): Promise<void> => {
      const res = await fetch(`/api/columns/${encodeURIComponent(id)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      });
      const data = await res.json();
      if (!res.ok) {
        const msg = data?.error || 'Could not update column';
        showToast(msg, { tone: 'error' });
        throw new Error(msg);
      }
      if (Array.isArray(data.kanbanColumns)) {
        setKanbanColumns(data.kanbanColumns);
      }
    },
    [showToast]
  );

  const deleteColumn = useCallback(
    async (id: string): Promise<void> => {
      const res = await fetch(`/api/columns/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      const data = await res.json();
      if (!res.ok) {
        const msg = data?.error || 'Could not delete column';
        showToast(msg, { tone: 'error' });
        throw new Error(msg);
      }
      if (Array.isArray(data.kanbanColumns)) setKanbanColumns(data.kanbanColumns);
      if (Array.isArray(data.tasks)) setTasks(data.tasks);
      showToast('Column removed');
    },
    [showToast]
  );

  // --- SPRINT ACTIONS ---

  const createSprint = useCallback(
    async (input: SprintDraftInput): Promise<Sprint> => {
      const res = await fetch('/api/sprints', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      });
      const data = await res.json();
      if (!res.ok) {
        const msg = data?.error || 'Could not create sprint';
        showToast(msg, { tone: 'error' });
        throw new Error(msg);
      }
      if (Array.isArray(data.sprints)) setSprints(data.sprints);
      showToast(`Created sprint "${input.name}"`);
      return data.sprint as Sprint;
    },
    [showToast]
  );

  const updateSprint = useCallback(
    async (
      id: string,
      patch: Partial<SprintDraftInput> & { moveIncompleteToBacklog?: boolean }
    ): Promise<void> => {
      const res = await fetch(`/api/sprints/${encodeURIComponent(id)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      });
      const data = await res.json();
      if (!res.ok) {
        const msg = data?.error || 'Could not update sprint';
        showToast(msg, { tone: 'error' });
        throw new Error(msg);
      }
      if (Array.isArray(data.sprints)) setSprints(data.sprints);
      if (Array.isArray(data.tasks)) setTasks(data.tasks);
    },
    [showToast]
  );

  const deleteSprint = useCallback(
    async (id: string): Promise<void> => {
      const res = await fetch(`/api/sprints/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      const data = await res.json();
      if (!res.ok) {
        const msg = data?.error || 'Could not delete sprint';
        showToast(msg, { tone: 'error' });
        throw new Error(msg);
      }
      if (Array.isArray(data.sprints)) setSprints(data.sprints);
      if (Array.isArray(data.tasks)) setTasks(data.tasks);
      showToast('Sprint deleted');
    },
    [showToast]
  );

  // --- TINY EXPERIMENTS ACTIONS ---

  const createPact = useCallback(
    async (input: PactDraftInput): Promise<ExperimentPact> => {
      const res = await fetch('/api/experiments/pacts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      });
      const data = await res.json();
      if (!res.ok) {
        const msg = data?.error || 'Could not create pact';
        showToast(msg, { tone: 'error' });
        throw new Error(msg);
      }
      if (Array.isArray(data.pacts)) setPacts(data.pacts);
      const created = data.pact as ExperimentPact;
      showToast(`Started pact: "${created.statement}"`);
      return created;
    },
    [showToast]
  );

  const updatePact = useCallback(
    async (id: string, patch: Partial<PactDraftInput>): Promise<ExperimentPact> => {
      const res = await fetch(`/api/experiments/pacts/${encodeURIComponent(id)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      });
      const data = await res.json();
      if (!res.ok) {
        const msg = data?.error || 'Could not update pact';
        showToast(msg, { tone: 'error' });
        throw new Error(msg);
      }
      if (Array.isArray(data.pacts)) setPacts(data.pacts);
      return data.pact as ExperimentPact;
    },
    [showToast]
  );

  const checkInPact = useCallback(
    async (
      id: string,
      payload: {
        date?: string;
        status?: PactCheckInStatus;
        note?: string;
        energy?: EnergyImpact;
        remove?: boolean;
      }
    ): Promise<ExperimentPact> => {
      const res = await fetch(
        `/api/experiments/pacts/${encodeURIComponent(id)}/checkin`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        const msg = data?.error || 'Could not log check-in';
        showToast(msg, { tone: 'error' });
        throw new Error(msg);
      }
      if (Array.isArray(data.pacts)) setPacts(data.pacts);
      if (!payload.remove) {
        showToast(
          payload.status === 'skipped-data'
            ? 'Logged neutral observation — zero judgment'
            : 'Logged check-in (+1 data point)'
        );
      }
      return data.pact as ExperimentPact;
    },
    [showToast]
  );

  const deletePact = useCallback(
    async (id: string): Promise<void> => {
      const res = await fetch(`/api/experiments/pacts/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      const data = await res.json();
      if (!res.ok) {
        const msg = data?.error || 'Could not delete pact';
        showToast(msg, { tone: 'error' });
        throw new Error(msg);
      }
      if (Array.isArray(data.pacts)) setPacts(data.pacts);
      showToast('Pact archived');
    },
    [showToast]
  );

  const createFieldNote = useCallback(
    async (input: FieldNoteDraftInput): Promise<FieldNote> => {
      const res = await fetch('/api/experiments/field-notes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      });
      const data = await res.json();
      if (!res.ok) {
        const msg = data?.error || 'Could not save field note';
        showToast(msg, { tone: 'error' });
        throw new Error(msg);
      }
      if (Array.isArray(data.fieldNotes)) setFieldNotes(data.fieldNotes);
      showToast('Captured field note');
      return data.fieldNote as FieldNote;
    },
    [showToast]
  );

  const deleteFieldNote = useCallback(
    async (id: string): Promise<void> => {
      const res = await fetch(
        `/api/experiments/field-notes/${encodeURIComponent(id)}`,
        { method: 'DELETE' }
      );
      const data = await res.json();
      if (!res.ok) {
        const msg = data?.error || 'Could not delete field note';
        showToast(msg, { tone: 'error' });
        throw new Error(msg);
      }
      if (Array.isArray(data.fieldNotes)) setFieldNotes(data.fieldNotes);
    },
    [showToast]
  );

  const createCognitiveScript = useCallback(
    async (input: CognitiveScriptDraftInput): Promise<CognitiveScript> => {
      const res = await fetch('/api/experiments/scripts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      });
      const data = await res.json();
      if (!res.ok) {
        const msg = data?.error || 'Could not save script';
        showToast(msg, { tone: 'error' });
        throw new Error(msg);
      }
      if (Array.isArray(data.cognitiveScripts)) {
        setCognitiveScripts(data.cognitiveScripts);
      }
      showToast('Saved script examination');
      return data.script as CognitiveScript;
    },
    [showToast]
  );

  const updateCognitiveScript = useCallback(
    async (
      id: string,
      patch: Partial<CognitiveScriptDraftInput>
    ): Promise<CognitiveScript> => {
      const res = await fetch(
        `/api/experiments/scripts/${encodeURIComponent(id)}`,
        {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(patch),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        const msg = data?.error || 'Could not update script';
        showToast(msg, { tone: 'error' });
        throw new Error(msg);
      }
      if (Array.isArray(data.cognitiveScripts)) {
        setCognitiveScripts(data.cognitiveScripts);
      }
      return data.script as CognitiveScript;
    },
    [showToast]
  );

  const deleteCognitiveScript = useCallback(
    async (id: string): Promise<void> => {
      const res = await fetch(
        `/api/experiments/scripts/${encodeURIComponent(id)}`,
        { method: 'DELETE' }
      );
      const data = await res.json();
      if (!res.ok) {
        const msg = data?.error || 'Could not delete script';
        showToast(msg, { tone: 'error' });
        throw new Error(msg);
      }
      if (Array.isArray(data.cognitiveScripts)) {
        setCognitiveScripts(data.cognitiveScripts);
      }
    },
    [showToast]
  );

  const createResistanceLog = useCallback(
    async (input: ResistanceDraftInput): Promise<ResistanceCheckIn> => {
      const res = await fetch('/api/experiments/resistance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      });
      const data = await res.json();
      if (!res.ok) {
        const msg = data?.error || 'Could not log resistance check-in';
        showToast(msg, { tone: 'error' });
        throw new Error(msg);
      }
      if (Array.isArray(data.resistanceLogs)) {
        setResistanceLogs(data.resistanceLogs);
      }
      showToast('Logged Triple-Check adjustment');
      return data.resistanceLog as ResistanceCheckIn;
    },
    [showToast]
  );

  const createPlusMinusNext = useCallback(
    async (input: PlusMinusNextDraftInput): Promise<PlusMinusNextEntry> => {
      const res = await fetch('/api/experiments/reviews', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      });
      const data = await res.json();
      if (!res.ok) {
        const msg = data?.error || 'Could not save Plus-Minus-Next review';
        showToast(msg, { tone: 'error' });
        throw new Error(msg);
      }
      if (Array.isArray(data.plusMinusNext)) {
        setPlusMinusNext(data.plusMinusNext);
      }
      showToast('Saved Plus-Minus-Next reflection');
      return data.review as PlusMinusNextEntry;
    },
    [showToast]
  );

  const deletePlusMinusNext = useCallback(
    async (id: string): Promise<void> => {
      const res = await fetch(
        `/api/experiments/reviews/${encodeURIComponent(id)}`,
        { method: 'DELETE' }
      );
      const data = await res.json();
      if (!res.ok) {
        const msg = data?.error || 'Could not delete review';
        showToast(msg, { tone: 'error' });
        throw new Error(msg);
      }
      if (Array.isArray(data.plusMinusNext)) {
        setPlusMinusNext(data.plusMinusNext);
      }
    },
    [showToast]
  );

  const exportExperimentMarkdown = useCallback(
    async (payload: {
      folderPath: string;
      fileName: string;
      markdown: string;
    }): Promise<{ filePath: string; folderPath: string }> => {
      const res = await fetch('/api/experiments/export-markdown', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        const msg = data?.error || 'Could not write Markdown note';
        showToast(msg, { tone: 'error' });
        throw new Error(msg);
      }
      if (typeof data.folderPath === 'string') {
        setExperimentsExportPath(data.folderPath);
      }
      showToast(`Exported Markdown to ${data.filePath}`);
      return { filePath: data.filePath, folderPath: data.folderPath };
    },
    [showToast]
  );

  const runFullBackup = useCallback(async (): Promise<{
    manifest: BackupManifest;
    backupsState: BackupsState;
  }> => {
    const res = await fetch('/api/backups/run', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ trigger: 'manual' }),
    });
    const data = await res.json();
    if (!res.ok) {
      const msg = data?.error || 'Failed to create full backup';
      showToast(msg, { tone: 'error' });
      throw new Error(msg);
    }
    const m = data.manifest as BackupManifest;
    showToast(
      `Backup saved (${m.eventsCount} events, ${m.musicMarkdownCount} .md files, ${m.photoFilesCount} photos)`
    );
    return {
      manifest: m,
      backupsState: data.backupsState as BackupsState,
    };
  }, [showToast]);

  const importBackup = useCallback(
    async (
      payload: Record<string, unknown> & { mode: 'merge' | 'replace' }
    ): Promise<number> => {
      const res = await fetch('/api/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        const msg = data?.error || 'Failed to import backup';
        showToast(msg, { tone: 'error' });
        throw new Error(msg);
      }
      if (Array.isArray(data.events)) setEvents(data.events);
      if (Array.isArray(data.categories)) setCategories(data.categories);
      if (Array.isArray(data.tasks)) setTasks(data.tasks);
      if (Array.isArray(data.kanbanColumns)) setKanbanColumns(data.kanbanColumns);
      if (Array.isArray(data.sprints)) setSprints(data.sprints);
      if (Array.isArray(data.pacts)) setPacts(data.pacts);
      if (Array.isArray(data.fieldNotes)) setFieldNotes(data.fieldNotes);
      if (Array.isArray(data.cognitiveScripts)) {
        setCognitiveScripts(data.cognitiveScripts);
      }
      if (Array.isArray(data.resistanceLogs)) {
        setResistanceLogs(data.resistanceLogs);
      }
      if (Array.isArray(data.plusMinusNext)) setPlusMinusNext(data.plusMinusNext);
      if (typeof data.musicVaultPath === 'string') {
        setMusicVaultPath(data.musicVaultPath);
      }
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
    [showToast, reload]
  );

  const value = useMemo<CalendarContextValue>(
    () => ({
      events,
      categories,
      tasks,
      kanbanColumns,
      sprints,
      pacts,
      fieldNotes,
      cognitiveScripts,
      resistanceLogs,
      plusMinusNext,
      experimentsExportPath,
      musicVaultPath,
      storageInfo,
      settings,
      settingsLoaded,
      isLoading,
      reloadRevision,
      error,
      appMode: settings.appMode,
      activeThemeId:
        settings.appMode === 'hobby' ? settings.hobbyThemeId : settings.themeId,
      workspaceMode,
      viewMode,
      anchorDate,
      searchQuery,
      use24h: settings.use24h,
      showDueTasksOnCalendar,
      toast,
      setAppMode,
      setWorkspaceMode,
      setViewMode,
      setAnchorDate,
      setSearchQuery,
      setUse24h,
      updateSettings,
      setShowDueTasksOnCalendar,
      goToToday,
      navigatePeriod,
      showToast,
      dismissToast,
      reload,
      createEvent,
      updateEvent,
      deleteEvent,
      createCategory,
      updateCategory,
      deleteCategory,
      toggleCategoryVisibility,
      createTask,
      updateTask,
      deleteTask,
      scheduleTaskOnCalendar,
      createColumn,
      updateColumn,
      deleteColumn,
      createSprint,
      updateSprint,
      deleteSprint,
      createPact,
      updatePact,
      checkInPact,
      deletePact,
      createFieldNote,
      deleteFieldNote,
      createCognitiveScript,
      updateCognitiveScript,
      deleteCognitiveScript,
      createResistanceLog,
      createPlusMinusNext,
      deletePlusMinusNext,
      exportExperimentMarkdown,
      runFullBackup,
      importBackup,
    }),
    [
      events,
      categories,
      tasks,
      kanbanColumns,
      sprints,
      pacts,
      fieldNotes,
      cognitiveScripts,
      resistanceLogs,
      plusMinusNext,
      experimentsExportPath,
      musicVaultPath,
      storageInfo,
      settings,
      settingsLoaded,
      isLoading,
      reloadRevision,
      error,
      workspaceMode,
      viewMode,
      anchorDate,
      searchQuery,
      showDueTasksOnCalendar,
      toast,
      setAppMode,
      setUse24h,
      updateSettings,
      goToToday,
      navigatePeriod,
      showToast,
      dismissToast,
      reload,
      createEvent,
      updateEvent,
      deleteEvent,
      createCategory,
      updateCategory,
      deleteCategory,
      toggleCategoryVisibility,
      createTask,
      updateTask,
      deleteTask,
      scheduleTaskOnCalendar,
      createColumn,
      updateColumn,
      deleteColumn,
      createSprint,
      updateSprint,
      deleteSprint,
      createPact,
      updatePact,
      checkInPact,
      deletePact,
      createFieldNote,
      deleteFieldNote,
      createCognitiveScript,
      updateCognitiveScript,
      deleteCognitiveScript,
      createResistanceLog,
      createPlusMinusNext,
      deletePlusMinusNext,
      exportExperimentMarkdown,
      runFullBackup,
      importBackup,
    ]
  );

  return (
    <CalendarContext.Provider value={value}>{children}</CalendarContext.Provider>
  );
}

export function useCalendar(): CalendarContextValue {
  const ctx = useContext(CalendarContext);
  if (!ctx) {
    throw new Error('useCalendar must be used inside CalendarProvider');
  }
  return ctx;
}
