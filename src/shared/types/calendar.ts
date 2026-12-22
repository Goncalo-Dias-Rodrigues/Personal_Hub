import type { CategoryColorKey } from './common.ts';

export type RecurrenceFrequency =
  | 'none'
  | 'daily'
  | 'weekdays'
  | 'weekly'
  | 'biweekly'
  | 'monthly'
  | 'quarterly'
  | 'yearly';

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
  linkedTaskId?: string;
  occurrenceTaskIds?: Record<string, string>;
  skippedTaskDates?: string[];
  autoCreateOccurrenceTasks?: boolean;
  linkedPactId?: string;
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
