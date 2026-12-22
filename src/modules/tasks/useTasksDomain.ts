import { useCallback, useState } from 'react';
import type { Dispatch, SetStateAction } from 'react';
import { requestJsonWithToast, type ShowToastFn } from '../../shared/api/httpClient.ts';
import type {
  AppMode,
  CalendarCategory,
  CalendarEvent,
  CategoryColorKey,
  KanbanColumn,
  Sprint,
  SprintStatus,
  SubtaskItem,
  TaskItem,
  TaskModeTag,
  TaskPriority,
} from '../../shared/types/index.ts';
import { getTodayKey } from '../../shared/utils/dateUtils.ts';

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

interface TasksUndoSnapshot {
  events: CalendarEvent[];
  categories: CalendarCategory[];
  tasks: TaskItem[];
  kanbanColumns: KanbanColumn[];
  sprints: Sprint[];
}

interface UseTasksDomainOptions {
  appMode: AppMode;
  showToast: ShowToastFn;
  setEvents: Dispatch<SetStateAction<CalendarEvent[]>>;
  getUndoSnapshot: () => TasksUndoSnapshot;
}

export function useTasksDomain({
  appMode,
  showToast,
  setEvents,
  getUndoSnapshot,
}: UseTasksDomainOptions) {
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [kanbanColumns, setKanbanColumns] = useState<KanbanColumn[]>([]);
  const [sprints, setSprints] = useState<Sprint[]>([]);

  const createTask = useCallback(
    async (input: TaskDraftInput): Promise<TaskItem> => {
      const payload = {
        ...input,
        mode: input.mode ?? appMode,
        today: getTodayKey(),
      };
      const data = await requestJsonWithToast<{ task: TaskItem }>(
        '/api/tasks',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        },
        'Could not create task',
        showToast
      );
      const created = data.task;
      setTasks((prev) => [...prev, created]);
      showToast(`Added task "${created.title}"`);
      return created;
    },
    [appMode, showToast]
  );

  const updateTask = useCallback(
    async (id: string, patch: Partial<TaskDraftInput>): Promise<TaskItem> => {
      const data = await requestJsonWithToast<{
        task: TaskItem;
        tasks?: TaskItem[];
        events?: CalendarEvent[];
      }>(
        `/api/tasks/${encodeURIComponent(id)}`,
        {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ...patch, today: getTodayKey() }),
        },
        'Could not update task',
        showToast
      );
      if (Array.isArray(data.tasks)) setTasks(data.tasks);
      if (Array.isArray(data.events)) setEvents(data.events);
      return data.task;
    },
    [setEvents, showToast]
  );

  const deleteTask = useCallback(
    async (id: string, options?: { removeLinkedEvents?: boolean }): Promise<void> => {
      const snapshot = getUndoSnapshot();
      const params = new URLSearchParams();
      if (options?.removeLinkedEvents) {
        params.set('removeLinkedEvents', 'true');
      }
      const target = snapshot.tasks.find((t) => t.id === id);
      const data = await requestJsonWithToast<{
        tasks?: TaskItem[];
        events?: CalendarEvent[];
      }>(
        `/api/tasks/${encodeURIComponent(id)}?${params.toString()}`,
        { method: 'DELETE' },
        'Could not delete task',
        showToast
      );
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
              events: snapshot.events,
              categories: snapshot.categories,
              tasks: snapshot.tasks,
              kanbanColumns: snapshot.kanbanColumns,
              sprints: snapshot.sprints,
            }),
          });
          setTasks(snapshot.tasks);
          setEvents(snapshot.events);
        },
      });
    },
    [getUndoSnapshot, setEvents, showToast]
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
      const data = await requestJsonWithToast<{
        event: CalendarEvent;
        events?: CalendarEvent[];
        tasks?: TaskItem[];
      }>(
        `/api/tasks/${encodeURIComponent(taskId)}/schedule`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ...schedule, today: getTodayKey() }),
        },
        'Could not schedule task',
        showToast
      );
      const created = data.event;
      if (Array.isArray(data.events)) {
        setEvents(data.events);
      } else {
        setEvents((prev) => [...prev, created]);
      }
      if (Array.isArray(data.tasks)) {
        setTasks(data.tasks);
      }
      showToast(`Time-blocked "${created.title}" on ${created.date}`);
      return created;
    },
    [setEvents, showToast]
  );

  const createColumn = useCallback(
    async (
      name: string,
      colorKey: CategoryColorKey,
      isDoneColumn = false
    ): Promise<KanbanColumn> => {
      const data = await requestJsonWithToast<{
        column: KanbanColumn;
        kanbanColumns?: KanbanColumn[];
      }>(
        '/api/columns',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name, colorKey, isDoneColumn }),
        },
        'Could not create column',
        showToast
      );
      if (Array.isArray(data.kanbanColumns)) {
        setKanbanColumns(data.kanbanColumns);
      }
      showToast(`Added column "${name}"`);
      return data.column;
    },
    [showToast]
  );

  const updateColumn = useCallback(
    async (
      id: string,
      patch: Partial<Pick<KanbanColumn, 'name' | 'colorKey' | 'order' | 'isDoneColumn'>>
    ): Promise<void> => {
      const data = await requestJsonWithToast<{ kanbanColumns?: KanbanColumn[] }>(
        `/api/columns/${encodeURIComponent(id)}`,
        {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(patch),
        },
        'Could not update column',
        showToast
      );
      if (Array.isArray(data.kanbanColumns)) {
        setKanbanColumns(data.kanbanColumns);
      }
    },
    [showToast]
  );

  const deleteColumn = useCallback(
    async (id: string): Promise<void> => {
      const data = await requestJsonWithToast<{
        kanbanColumns?: KanbanColumn[];
        tasks?: TaskItem[];
      }>(
        `/api/columns/${encodeURIComponent(id)}`,
        { method: 'DELETE' },
        'Could not delete column',
        showToast
      );
      if (Array.isArray(data.kanbanColumns)) setKanbanColumns(data.kanbanColumns);
      if (Array.isArray(data.tasks)) setTasks(data.tasks);
      showToast('Column removed');
    },
    [showToast]
  );

  const createSprint = useCallback(
    async (input: SprintDraftInput): Promise<Sprint> => {
      const data = await requestJsonWithToast<{
        sprint: Sprint;
        sprints?: Sprint[];
      }>(
        '/api/sprints',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(input),
        },
        'Could not create sprint',
        showToast
      );
      if (Array.isArray(data.sprints)) setSprints(data.sprints);
      showToast(`Created sprint "${input.name}"`);
      return data.sprint;
    },
    [showToast]
  );

  const updateSprint = useCallback(
    async (
      id: string,
      patch: Partial<SprintDraftInput> & { moveIncompleteToBacklog?: boolean }
    ): Promise<void> => {
      const data = await requestJsonWithToast<{
        sprints?: Sprint[];
        tasks?: TaskItem[];
      }>(
        `/api/sprints/${encodeURIComponent(id)}`,
        {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(patch),
        },
        'Could not update sprint',
        showToast
      );
      if (Array.isArray(data.sprints)) setSprints(data.sprints);
      if (Array.isArray(data.tasks)) setTasks(data.tasks);
    },
    [showToast]
  );

  const deleteSprint = useCallback(
    async (id: string): Promise<void> => {
      const data = await requestJsonWithToast<{
        sprints?: Sprint[];
        tasks?: TaskItem[];
      }>(
        `/api/sprints/${encodeURIComponent(id)}`,
        { method: 'DELETE' },
        'Could not delete sprint',
        showToast
      );
      if (Array.isArray(data.sprints)) setSprints(data.sprints);
      if (Array.isArray(data.tasks)) setTasks(data.tasks);
      showToast('Sprint deleted');
    },
    [showToast]
  );

  return {
    tasks,
    setTasks,
    kanbanColumns,
    setKanbanColumns,
    sprints,
    setSprints,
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
  };
}
