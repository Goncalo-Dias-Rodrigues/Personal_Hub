export type CategoryColorKey =
  | 'cobalt'
  | 'emerald'
  | 'amber'
  | 'rose'
  | 'violet'
  | 'cyan';

export type RecurrenceFrequency = 'none' | 'daily' | 'weekdays' | 'weekly';

export type CalendarViewMode = 'day' | 'week' | 'month';

export interface RecurrenceRule {
  frequency: RecurrenceFrequency;
  interval: number;
  endDate?: string;
  count?: number;
  excludedDates?: string[];
}

export interface CalendarCategory {
  id: string;
  name: string;
  colorKey: CategoryColorKey;
  visible: boolean;
}

export interface CalendarEvent {
  id: string;
  title: string;
  description: string;
  location: string;
  date: string; // YYYY-MM-DD
  startMinutes: number; // 0..1439
  endMinutes: number; // 1..1440
  isAllDay: boolean;
  categoryId: string;
  recurrence: RecurrenceRule;
  seriesMasterId?: string;
  originalDate?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ExpandedCalendarEvent extends CalendarEvent {
  occurrenceDate: string; // YYYY-MM-DD of this rendered occurrence
  instanceKey: string; // unique key for React rendering: `${id}::${occurrenceDate}`
  isRecurringInstance: boolean;
}

export interface CalendarStore {
  version: 1;
  events: CalendarEvent[];
  categories: CalendarCategory[];
  updatedAt: string;
}

export interface StorageInfo {
  dataFilePath: string;
  isDesktopApp: boolean;
  platform: string;
}
