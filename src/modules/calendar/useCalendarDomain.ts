import { useCallback, useEffect, useRef, useState } from 'react';
import type { Dispatch, SetStateAction } from 'react';
import { requestJsonWithToast, type ShowToastFn } from '../../shared/api/httpClient.ts';
import type {
  CalendarCategory,
  CalendarEvent,
  CalendarViewMode,
  CategoryColorKey,
  KanbanColumn,
  RecurrenceRule,
  Sprint,
  TaskItem,
} from '../../shared/types/index.ts';
import { addDays, addMonths, getTodayKey } from '../../shared/utils/dateUtils.ts';
import type { TaskDraftInput } from '../tasks/useTasksDomain.ts';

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
  occurrenceTaskIds?: Record<string, string> | null;
  skippedTaskDates?: string[] | null;
  autoCreateOccurrenceTasks?: boolean;
  linkedPactId?: string | null;
}

export interface CalendarUndoSnapshot {
  events: CalendarEvent[];
  categories: CalendarCategory[];
  tasks: TaskItem[];
  kanbanColumns: KanbanColumn[];
  sprints: Sprint[];
}

interface UseCalendarDomainOptions {
  showToast: ShowToastFn;
  reload: () => Promise<void>;
  setTasks: Dispatch<SetStateAction<TaskItem[]>>;
  getUndoSnapshot: () => CalendarUndoSnapshot;
}

export function useCalendarDomain({
  showToast,
  reload,
  setTasks,
  getUndoSnapshot,
}: UseCalendarDomainOptions) {
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [categories, setCategories] = useState<CalendarCategory[]>([]);
  const [viewMode, setViewMode] = useState<CalendarViewMode>('week');
  const [anchorDate, setAnchorDate] = useState<string>(() => getTodayKey());
  const [searchQuery, setSearchQuery] = useState('');
  const [showDueTasksOnCalendar, setShowDueTasksOnCalendar] = useState(true);

  const lastTodayKeyRef = useRef<string>(getTodayKey());
  const inflightMaterializeRef = useRef<Set<string>>(new Set());

  const syncLastTodayKey = useCallback((todayKey: string) => {
    lastTodayKeyRef.current = todayKey;
  }, []);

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

  const materializeTasksForRange = useCallback(
    async (rangeStart: string, rangeEnd: string): Promise<void> => {
      const todayKey = getTodayKey();
      const reqKey = `${rangeEnd}:${todayKey}`;
      if (inflightMaterializeRef.current.has(reqKey)) return;
      inflightMaterializeRef.current.add(reqKey);
      try {
        const res = await fetch('/api/events/materialize-tasks', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ rangeStart, rangeEnd, today: todayKey }),
        });
        if (!res.ok) return;
        const data = await res.json();
        if (data?.changed) {
          if (Array.isArray(data.events)) setEvents(data.events);
          if (Array.isArray(data.tasks)) setTasks(data.tasks);
        }
      } catch {
        // Ignore background materialization errors
      } finally {
        inflightMaterializeRef.current.delete(reqKey);
      }
    },
    [setTasks]
  );

  useEffect(() => {
    const id = window.setInterval(() => {
      const currToday = getTodayKey();
      if (currToday !== lastTodayKeyRef.current) {
        lastTodayKeyRef.current = currToday;
        void materializeTasksForRange(currToday, addDays(currToday, 7));
      }
    }, 60_000);
    return () => window.clearInterval(id);
  }, [materializeTasksForRange]);

  const ensureEventOccurrenceTask = useCallback(
    async (
      eventId: string,
      payload: {
        occurrenceDate: string;
        taskId?: string;
        task?: TaskDraftInput;
      }
    ): Promise<TaskItem> => {
      const data = await requestJsonWithToast<{
        task: TaskItem;
        events?: CalendarEvent[];
        tasks?: TaskItem[];
      }>(
        `/api/events/${encodeURIComponent(eventId)}/occurrence-task`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ...payload,
            today: getTodayKey(),
          }),
        },
        'Could not link occurrence task',
        showToast
      );
      if (Array.isArray(data.events)) setEvents(data.events);
      if (Array.isArray(data.tasks)) setTasks(data.tasks);
      return data.task;
    },
    [setTasks, showToast]
  );

  const createEvent = useCallback(
    async (input: EventDraftInput): Promise<CalendarEvent> => {
      const data = await requestJsonWithToast<{
        event: CalendarEvent;
        events?: CalendarEvent[];
        tasks?: TaskItem[];
      }>(
        '/api/events',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ...input, today: getTodayKey() }),
        },
        'Could not create event',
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
      showToast(`Scheduled "${created.title}"`);
      return created;
    },
    [setTasks, showToast]
  );

  const updateEvent = useCallback(
    async (
      id: string,
      patch: Partial<EventDraftInput>,
      options?: { scope?: 'single' | 'series'; occurrenceDate?: string }
    ): Promise<void> => {
      const snapshot = getUndoSnapshot();
      const data = await requestJsonWithToast<{
        events?: CalendarEvent[];
        tasks?: TaskItem[];
      }>(
        `/api/events/${encodeURIComponent(id)}`,
        {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ...patch,
            scope: options?.scope ?? 'series',
            occurrenceDate: options?.occurrenceDate,
            today: getTodayKey(),
          }),
        },
        'Could not update event',
        showToast
      );
      if (Array.isArray(data.events)) {
        setEvents(data.events);
      }
      if (Array.isArray(data.tasks)) {
        setTasks(data.tasks);
      }
      showToast('Event updated', {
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
          setEvents(snapshot.events);
          setTasks(snapshot.tasks);
        },
      });
    },
    [getUndoSnapshot, setTasks, showToast]
  );

  const deleteEvent = useCallback(
    async (
      id: string,
      options?: { scope?: 'single' | 'series'; occurrenceDate?: string; label?: string }
    ): Promise<void> => {
      const snapshot = getUndoSnapshot();
      const params = new URLSearchParams();
      if (options?.scope) params.set('scope', options.scope);
      if (options?.occurrenceDate) params.set('occurrenceDate', options.occurrenceDate);

      const data = await requestJsonWithToast<{ events?: CalendarEvent[] }>(
        `/api/events/${encodeURIComponent(id)}?${params.toString()}`,
        { method: 'DELETE' },
        'Could not delete event',
        showToast
      );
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
              events: snapshot.events,
              categories: snapshot.categories,
              tasks: snapshot.tasks,
              kanbanColumns: snapshot.kanbanColumns,
              sprints: snapshot.sprints,
            }),
          });
          setEvents(snapshot.events);
        },
      });
    },
    [getUndoSnapshot, showToast]
  );

  const createCategory = useCallback(
    async (name: string, colorKey: CategoryColorKey): Promise<CalendarCategory> => {
      const data = await requestJsonWithToast<{ category: CalendarCategory }>(
        '/api/categories',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name, colorKey }),
        },
        'Could not create category',
        showToast
      );
      const created = data.category;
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
      const data = await requestJsonWithToast<{
        categories?: CalendarCategory[];
        events?: CalendarEvent[];
        tasks?: TaskItem[];
      }>(
        `/api/categories/${encodeURIComponent(id)}`,
        { method: 'DELETE' },
        'Could not delete category',
        showToast
      );
      if (Array.isArray(data.categories)) setCategories(data.categories);
      if (Array.isArray(data.events)) setEvents(data.events);
      if (Array.isArray(data.tasks)) setTasks(data.tasks);
      showToast('Category deleted');
    },
    [setTasks, showToast]
  );

  return {
    events,
    setEvents,
    categories,
    setCategories,
    viewMode,
    setViewMode,
    anchorDate,
    setAnchorDate,
    searchQuery,
    setSearchQuery,
    showDueTasksOnCalendar,
    setShowDueTasksOnCalendar,
    syncLastTodayKey,
    goToToday,
    navigatePeriod,
    materializeTasksForRange,
    ensureEventOccurrenceTask,
    createEvent,
    updateEvent,
    deleteEvent,
    createCategory,
    updateCategory,
    toggleCategoryVisibility,
    deleteCategory,
  };
}
