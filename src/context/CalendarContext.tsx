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
  AppWorkspaceMode,
  CalendarCategory,
  CalendarEvent,
  CalendarViewMode,
  CategoryColorKey,
  CognitiveScript,
  CognitiveScriptType,
  EnergyImpact,
  ExperimentPact,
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
  TaskPriority,
} from '../types/calendar';
import { addDays, addMonths, getTodayKey } from '../utils/dateUtils';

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
  isLoading: boolean;
  error: string | null;
  workspaceMode: AppWorkspaceMode;
  viewMode: CalendarViewMode;
  anchorDate: string;
  searchQuery: string;
  use24h: boolean;
  showDueTasksOnCalendar: boolean;
  toast: ToastNotice | null;
  setWorkspaceMode: (mode: AppWorkspaceMode) => void;
  setViewMode: (view: CalendarViewMode) => void;
  setAnchorDate: (dateKey: string) => void;
  setSearchQuery: (q: string) => void;
  setUse24h: (val: boolean) => void;
  setShowDueTasksOnCalendar: (val: boolean) => void;
  goToToday: () => void;
  navigatePeriod: (delta: -1 | 1) => void;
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
  importBackup: (payload: {
    events: unknown[];
    categories: unknown[];
    tasks?: unknown[];
    kanbanColumns?: unknown[];
    sprints?: unknown[];
    pacts?: unknown[];
    fieldNotes?: unknown[];
    cognitiveScripts?: unknown[];
    resistanceLogs?: unknown[];
    plusMinusNext?: unknown[];
    mode: 'merge' | 'replace';
  }) => Promise<number>;
}

const CalendarContext = createContext<CalendarContextValue | null>(null);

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
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [workspaceMode, setWorkspaceMode] = useState<AppWorkspaceMode>('dashboard');
  const [viewMode, setViewMode] = useState<CalendarViewMode>('week');
  const [anchorDate, setAnchorDate] = useState<string>(() => getTodayKey());
  const [searchQuery, setSearchQuery] = useState('');
  const [use24h, setUse24h] = useState(false);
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
      if (data.storage) {
        setStorageInfo(data.storage);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach local storage');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    reload();
  }, [reload]);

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
      const res = await fetch('/api/tasks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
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
    [showToast]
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

  const importBackup = useCallback(
    async (payload: {
      events: unknown[];
      categories: unknown[];
      tasks?: unknown[];
      kanbanColumns?: unknown[];
      sprints?: unknown[];
      pacts?: unknown[];
      fieldNotes?: unknown[];
      cognitiveScripts?: unknown[];
      resistanceLogs?: unknown[];
      plusMinusNext?: unknown[];
      mode: 'merge' | 'replace';
    }): Promise<number> => {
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
      const count = Number(data.importedCount) || 0;
      showToast(`Imported ${count} item${count === 1 ? '' : 's'}`);
      return count;
    },
    [showToast]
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
      isLoading,
      error,
      workspaceMode,
      viewMode,
      anchorDate,
      searchQuery,
      use24h,
      showDueTasksOnCalendar,
      toast,
      setWorkspaceMode,
      setViewMode,
      setAnchorDate,
      setSearchQuery,
      setUse24h,
      setShowDueTasksOnCalendar,
      goToToday,
      navigatePeriod,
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
      isLoading,
      error,
      workspaceMode,
      viewMode,
      anchorDate,
      searchQuery,
      use24h,
      showDueTasksOnCalendar,
      toast,
      goToToday,
      navigatePeriod,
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
