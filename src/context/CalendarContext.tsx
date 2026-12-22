import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { Dispatch, SetStateAction } from 'react';
import {
  useCalendarDomain,
  type CalendarUndoSnapshot,
  type EventDraftInput,
} from '../modules/calendar/useCalendarDomain.ts';
import {
  useExperimentsDomain,
  type CognitiveScriptDraftInput,
  type FieldNoteDraftInput,
  type PactDraftInput,
  type PlusMinusNextDraftInput,
  type ResistanceDraftInput,
} from '../modules/experiments/useExperimentsDomain.ts';
import {
  useSettingsAndBackup,
  type ImportedWorkspacePayload,
} from '../modules/settings/useSettingsAndBackup.ts';
import {
  useTasksDomain,
  type SprintDraftInput,
  type TaskDraftInput,
} from '../modules/tasks/useTasksDomain.ts';
import type { ToastOptions } from '../shared/api/httpClient.ts';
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
  EnergyImpact,
  ExperimentPact,
  FieldNote,
  KanbanColumn,
  PactCheckInStatus,
  PlusMinusNextEntry,
  ResistanceCheckIn,
  Sprint,
  StorageInfo,
  TaskItem,
} from '../shared/types/index.ts';
import { getTodayKey } from '../shared/utils/dateUtils.ts';

export type {
  CognitiveScriptDraftInput,
  EventDraftInput,
  FieldNoteDraftInput,
  PactDraftInput,
  PlusMinusNextDraftInput,
  ResistanceDraftInput,
  SprintDraftInput,
  TaskDraftInput,
};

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
  experimentsLoaded: boolean;
  experimentsLoading: boolean;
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
  showToast: (message: string, options?: ToastOptions) => void;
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
  materializeTasksForRange: (rangeStart: string, rangeEnd: string) => Promise<void>;
  ensureEventOccurrenceTask: (
    eventId: string,
    payload: {
      occurrenceDate: string;
      taskId?: string;
      task?: TaskDraftInput;
    }
  ) => Promise<TaskItem>;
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
  ensureExperimentsLoaded: (options?: { force?: boolean }) => Promise<void>;
  runFullBackup: () => Promise<{
    manifest: BackupManifest;
    backupsState: BackupsState;
  }>;
  importBackup: (
    payload: Record<string, unknown> & { mode: 'merge' | 'replace' }
  ) => Promise<number>;
}

const CalendarContext = createContext<CalendarContextValue | null>(null);

export function CalendarProvider({ children }: { children: React.ReactNode }) {
  const [musicVaultPath, setMusicVaultPath] = useState('');
  const [storageInfo, setStorageInfo] = useState<StorageInfo | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [reloadRevision, setReloadRevision] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [workspaceMode, setWorkspaceMode] = useState<AppWorkspaceMode>('dashboard');
  const [toast, setToast] = useState<ToastNotice | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((message: string, options?: ToastOptions) => {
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
  }, []);

  const dismissToast = useCallback(() => {
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    setToast(null);
  }, []);

  const reloadRef = useRef<() => Promise<void>>(async () => undefined);
  const applyImportedRef = useRef<(data: ImportedWorkspacePayload) => void>(() => undefined);
  const setTasksRef = useRef<Dispatch<SetStateAction<TaskItem[]>>>(() => undefined);
  const setEventsRef = useRef<Dispatch<SetStateAction<CalendarEvent[]>>>(() => undefined);
  const snapshotRef = useRef<CalendarUndoSnapshot>({
    events: [],
    categories: [],
    tasks: [],
    kanbanColumns: [],
    sprints: [],
  });

  const stableReload = useCallback(() => reloadRef.current(), []);
  const stableApplyImported = useCallback(
    (data: ImportedWorkspacePayload) => applyImportedRef.current(data),
    []
  );
  const stableSetTasks = useCallback<Dispatch<SetStateAction<TaskItem[]>>>(
    (val) => setTasksRef.current(val),
    []
  );
  const stableSetEvents = useCallback<Dispatch<SetStateAction<CalendarEvent[]>>>(
    (val) => setEventsRef.current(val),
    []
  );
  const getUndoSnapshot = useCallback(() => snapshotRef.current, []);

  const settingsDomain = useSettingsAndBackup({
    showToast,
    reload: stableReload,
    setWorkspaceMode,
    applyImportedData: stableApplyImported,
  });

  const calendarDomain = useCalendarDomain({
    showToast,
    reload: stableReload,
    setTasks: stableSetTasks,
    getUndoSnapshot,
  });

  const tasksDomain = useTasksDomain({
    appMode: settingsDomain.settings.appMode,
    showToast,
    setEvents: stableSetEvents,
    getUndoSnapshot,
  });

  const experimentsDomain = useExperimentsDomain(showToast);

  const {
    events,
    setEvents,
    categories,
    setCategories,
    syncLastTodayKey,
  } = calendarDomain;
  const {
    tasks,
    setTasks,
    kanbanColumns,
    setKanbanColumns,
    sprints,
    setSprints,
  } = tasksDomain;
  const {
    setPacts,
    setFieldNotes,
    setCognitiveScripts,
    setResistanceLogs,
    setPlusMinusNext,
    setExperimentsExportPath,
    markExperimentsLoaded,
    ensureExperimentsLoaded,
  } = experimentsDomain;
  const { applyLoadedSettings } = settingsDomain;

  snapshotRef.current = {
    events,
    categories,
    tasks,
    kanbanColumns,
    sprints,
  };
  setTasksRef.current = setTasks;
  setEventsRef.current = setEvents;

  applyImportedRef.current = (data: ImportedWorkspacePayload) => {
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
  };

  const workspaceModeRef = useRef(workspaceMode);
  workspaceModeRef.current = workspaceMode;

  const reload = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const todayKey = getTodayKey();
      syncLastTodayKey(todayKey);
      const wantFullExperiments = workspaceModeRef.current === 'experiments';
      const query = wantFullExperiments
        ? `/api/calendar?today=${encodeURIComponent(todayKey)}`
        : `/api/calendar?today=${encodeURIComponent(todayKey)}&lazy=1`;
      const res = await fetch(query);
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
      markExperimentsLoaded(!data.experimentsDeferred);
      if (typeof data.experimentsExportPath === 'string') {
        setExperimentsExportPath(data.experimentsExportPath);
      }
      if (typeof data.musicVaultPath === 'string') {
        setMusicVaultPath(data.musicVaultPath);
      }
      if (data.settings) {
        applyLoadedSettings(data.settings);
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
  }, [
    applyLoadedSettings,
    markExperimentsLoaded,
    setCategories,
    setCognitiveScripts,
    setEvents,
    setExperimentsExportPath,
    setFieldNotes,
    setKanbanColumns,
    setPacts,
    setPlusMinusNext,
    setResistanceLogs,
    setSprints,
    setTasks,
    syncLastTodayKey,
  ]);

  reloadRef.current = reload;

  useEffect(() => {
    reload();
  }, [reload]);

  useEffect(() => {
    if (workspaceMode === 'experiments' && !experimentsDomain.experimentsLoaded) {
      void ensureExperimentsLoaded();
    }
  }, [workspaceMode, experimentsDomain.experimentsLoaded, ensureExperimentsLoaded]);

  const value = useMemo<CalendarContextValue>(
    () => ({
      events: calendarDomain.events,
      categories: calendarDomain.categories,
      tasks: tasksDomain.tasks,
      kanbanColumns: tasksDomain.kanbanColumns,
      sprints: tasksDomain.sprints,
      pacts: experimentsDomain.pacts,
      fieldNotes: experimentsDomain.fieldNotes,
      cognitiveScripts: experimentsDomain.cognitiveScripts,
      resistanceLogs: experimentsDomain.resistanceLogs,
      plusMinusNext: experimentsDomain.plusMinusNext,
      experimentsExportPath: experimentsDomain.experimentsExportPath,
      experimentsLoaded: experimentsDomain.experimentsLoaded,
      experimentsLoading: experimentsDomain.experimentsLoading,
      musicVaultPath,
      storageInfo,
      settings: settingsDomain.settings,
      settingsLoaded: settingsDomain.settingsLoaded,
      isLoading,
      reloadRevision,
      error,
      appMode: settingsDomain.settings.appMode,
      activeThemeId:
        settingsDomain.settings.appMode === 'hobby'
          ? settingsDomain.settings.hobbyThemeId
          : settingsDomain.settings.themeId,
      workspaceMode,
      viewMode: calendarDomain.viewMode,
      anchorDate: calendarDomain.anchorDate,
      searchQuery: calendarDomain.searchQuery,
      use24h: settingsDomain.settings.use24h,
      showDueTasksOnCalendar: calendarDomain.showDueTasksOnCalendar,
      toast,
      setAppMode: settingsDomain.setAppMode,
      setWorkspaceMode,
      setViewMode: calendarDomain.setViewMode,
      setAnchorDate: calendarDomain.setAnchorDate,
      setSearchQuery: calendarDomain.setSearchQuery,
      setUse24h: settingsDomain.setUse24h,
      updateSettings: settingsDomain.updateSettings,
      setShowDueTasksOnCalendar: calendarDomain.setShowDueTasksOnCalendar,
      goToToday: calendarDomain.goToToday,
      navigatePeriod: calendarDomain.navigatePeriod,
      showToast,
      dismissToast,
      reload,
      createEvent: calendarDomain.createEvent,
      updateEvent: calendarDomain.updateEvent,
      deleteEvent: calendarDomain.deleteEvent,
      materializeTasksForRange: calendarDomain.materializeTasksForRange,
      ensureEventOccurrenceTask: calendarDomain.ensureEventOccurrenceTask,
      createCategory: calendarDomain.createCategory,
      updateCategory: calendarDomain.updateCategory,
      deleteCategory: calendarDomain.deleteCategory,
      toggleCategoryVisibility: calendarDomain.toggleCategoryVisibility,
      createTask: tasksDomain.createTask,
      updateTask: tasksDomain.updateTask,
      deleteTask: tasksDomain.deleteTask,
      scheduleTaskOnCalendar: tasksDomain.scheduleTaskOnCalendar,
      createColumn: tasksDomain.createColumn,
      updateColumn: tasksDomain.updateColumn,
      deleteColumn: tasksDomain.deleteColumn,
      createSprint: tasksDomain.createSprint,
      updateSprint: tasksDomain.updateSprint,
      deleteSprint: tasksDomain.deleteSprint,
      createPact: experimentsDomain.createPact,
      updatePact: experimentsDomain.updatePact,
      checkInPact: experimentsDomain.checkInPact,
      deletePact: experimentsDomain.deletePact,
      createFieldNote: experimentsDomain.createFieldNote,
      deleteFieldNote: experimentsDomain.deleteFieldNote,
      createCognitiveScript: experimentsDomain.createCognitiveScript,
      updateCognitiveScript: experimentsDomain.updateCognitiveScript,
      deleteCognitiveScript: experimentsDomain.deleteCognitiveScript,
      createResistanceLog: experimentsDomain.createResistanceLog,
      createPlusMinusNext: experimentsDomain.createPlusMinusNext,
      deletePlusMinusNext: experimentsDomain.deletePlusMinusNext,
      exportExperimentMarkdown: experimentsDomain.exportExperimentMarkdown,
      ensureExperimentsLoaded,
      runFullBackup: settingsDomain.runFullBackup,
      importBackup: settingsDomain.importBackup,
    }),
    [
      calendarDomain,
      dismissToast,
      error,
      experimentsDomain,
      isLoading,
      musicVaultPath,
      reload,
      reloadRevision,
      settingsDomain,
      showToast,
      storageInfo,
      tasksDomain,
      toast,
      workspaceMode,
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
