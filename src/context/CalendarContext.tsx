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
  CalendarCategory,
  CalendarEvent,
  CalendarViewMode,
  CategoryColorKey,
  RecurrenceRule,
  StorageInfo,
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
  storageInfo: StorageInfo | null;
  isLoading: boolean;
  error: string | null;
  viewMode: CalendarViewMode;
  anchorDate: string;
  searchQuery: string;
  use24h: boolean;
  toast: ToastNotice | null;
  setViewMode: (view: CalendarViewMode) => void;
  setAnchorDate: (dateKey: string) => void;
  setSearchQuery: (q: string) => void;
  setUse24h: (val: boolean) => void;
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
  importBackup: (
    payload: { events: unknown[]; categories: unknown[]; mode: 'merge' | 'replace' }
  ) => Promise<number>;
}

const CalendarContext = createContext<CalendarContextValue | null>(null);

export function CalendarProvider({ children }: { children: React.ReactNode }) {
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [categories, setCategories] = useState<CalendarCategory[]>([]);
  const [storageInfo, setStorageInfo] = useState<StorageInfo | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<CalendarViewMode>('week');
  const [anchorDate, setAnchorDate] = useState<string>(() => getTodayKey());
  const [searchQuery, setSearchQuery] = useState('');
  const [use24h, setUse24h] = useState(false);
  const [toast, setToast] = useState<ToastNotice | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback(
    (
      message: string,
      options?: { tone?: 'neutral' | 'error'; undoLabel?: string; onUndo?: () => Promise<void> | void }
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
        throw new Error('Failed to load calendar data');
      }
      const data = await res.json();
      setEvents(Array.isArray(data.events) ? data.events : []);
      setCategories(Array.isArray(data.categories) ? data.categories : []);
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
      const prevSnapshot = events;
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
              events: prevSnapshot,
              categories,
            }),
          });
          setEvents(prevSnapshot);
        },
      });
    },
    [events, categories, showToast]
  );

  const deleteEvent = useCallback(
    async (
      id: string,
      options?: { scope?: 'single' | 'series'; occurrenceDate?: string; label?: string }
    ): Promise<void> => {
      const prevSnapshot = events;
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
              events: prevSnapshot,
              categories,
            }),
          });
          setEvents(prevSnapshot);
        },
      });
    },
    [events, categories, showToast]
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
      showToast('Category deleted');
    },
    [showToast]
  );

  const importBackup = useCallback(
    async (payload: {
      events: unknown[];
      categories: unknown[];
      mode: 'merge' | 'replace';
    }): Promise<number> => {
      const res = await fetch('/api/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        const msg = data?.error || 'Failed to import calendar backup';
        showToast(msg, { tone: 'error' });
        throw new Error(msg);
      }
      if (Array.isArray(data.events)) setEvents(data.events);
      if (Array.isArray(data.categories)) setCategories(data.categories);
      const count = Number(data.importedCount) || 0;
      showToast(`Imported ${count} event${count === 1 ? '' : 's'}`);
      return count;
    },
    [showToast]
  );

  const value = useMemo<CalendarContextValue>(
    () => ({
      events,
      categories,
      storageInfo,
      isLoading,
      error,
      viewMode,
      anchorDate,
      searchQuery,
      use24h,
      toast,
      setViewMode,
      setAnchorDate,
      setSearchQuery,
      setUse24h,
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
      importBackup,
    }),
    [
      events,
      categories,
      storageInfo,
      isLoading,
      error,
      viewMode,
      anchorDate,
      searchQuery,
      use24h,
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
