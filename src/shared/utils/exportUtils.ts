import type {
  CalendarCategory,
  CalendarEvent,
  CognitiveScript,
  ExperimentPact,
  FieldNote,
  KanbanColumn,
  PlusMinusNextEntry,
  ResistanceCheckIn,
  Sprint,
  TaskItem,
} from '../types/index.ts';
import { pad2, parseDateKey } from './dateUtils.ts';

export function downloadJsonBackup(payloadData: {
  events: CalendarEvent[];
  categories: CalendarCategory[];
  tasks: TaskItem[];
  kanbanColumns: KanbanColumn[];
  sprints: Sprint[];
  pacts?: ExperimentPact[];
  fieldNotes?: FieldNote[];
  cognitiveScripts?: CognitiveScript[];
  resistanceLogs?: ResistanceCheckIn[];
  plusMinusNext?: PlusMinusNextEntry[];
}): void {
  const payload = {
    version: 2,
    exportedAt: new Date().toISOString(),
    ...payloadData,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: 'application/json',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const today = new Date();
  link.href = url;
  link.download = `tempo-hub-${today.getFullYear()}-${pad2(today.getMonth() + 1)}-${pad2(today.getDate())}.json`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function downloadMarkdownFile(fileName: string, markdown: string): void {
  const safeName =
    fileName
      .trim()
      .replace(/[<>:"/\\|?*]+/g, ' ')
      .replace(/\.md$/i, '')
      .trim() || 'tiny-experiment';
  const blob = new Blob([markdown], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${safeName}.md`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function escapeIcsText(text: string): string {
  return text
    .replace(/\\/g, '\\\\')
    .replace(/\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

function formatIcsDate(dateKey: string): string {
  return dateKey.replace(/-/g, '');
}

function formatIcsDateTime(dateKey: string, minutes: number): string {
  const h = Math.floor(minutes / 60) % 24;
  const m = minutes % 60;
  return `${formatIcsDate(dateKey)}T${pad2(h)}${pad2(m)}00`;
}

export function downloadIcsCalendar(
  events: CalendarEvent[],
  categories: CalendarCategory[]
): void {
  const catMap = new Map(categories.map((c) => [c.id, c.name]));
  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Tempo Calendar//EN',
    'CALSCALE:GREGORIAN',
  ];

  for (const ev of events) {
    lines.push('BEGIN:VEVENT');
    lines.push(`UID:${ev.id}@tempo.local`);
    lines.push(`SUMMARY:${escapeIcsText(ev.title)}`);
    if (ev.description) {
      lines.push(`DESCRIPTION:${escapeIcsText(ev.description)}`);
    }
    if (ev.location) {
      lines.push(`LOCATION:${escapeIcsText(ev.location)}`);
    }
    const catName = catMap.get(ev.categoryId);
    if (catName) {
      lines.push(`CATEGORIES:${escapeIcsText(catName)}`);
    }
    if (ev.isAllDay) {
      const next = parseDateKey(ev.date);
      next.setDate(next.getDate() + 1);
      const nextStr = `${next.getFullYear()}${pad2(next.getMonth() + 1)}${pad2(next.getDate())}`;
      lines.push(`DTSTART;VALUE=DATE:${formatIcsDate(ev.date)}`);
      lines.push(`DTEND;VALUE=DATE:${nextStr}`);
    } else {
      lines.push(`DTSTART:${formatIcsDateTime(ev.date, ev.startMinutes)}`);
      lines.push(`DTEND:${formatIcsDateTime(ev.date, ev.endMinutes)}`);
    }

    if (ev.recurrence.frequency === 'daily') {
      let rrule = `RRULE:FREQ=DAILY;INTERVAL=${ev.recurrence.interval || 1}`;
      if (ev.recurrence.count) rrule += `;COUNT=${ev.recurrence.count}`;
      if (ev.recurrence.endDate) rrule += `;UNTIL=${formatIcsDate(ev.recurrence.endDate)}T235959`;
      lines.push(rrule);
    } else if (ev.recurrence.frequency === 'weekdays') {
      let rrule = `RRULE:FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR;INTERVAL=${ev.recurrence.interval || 1}`;
      if (ev.recurrence.count) rrule += `;COUNT=${ev.recurrence.count}`;
      if (ev.recurrence.endDate) rrule += `;UNTIL=${formatIcsDate(ev.recurrence.endDate)}T235959`;
      lines.push(rrule);
    } else if (ev.recurrence.frequency === 'weekly') {
      let rrule = `RRULE:FREQ=WEEKLY;INTERVAL=${ev.recurrence.interval || 1}`;
      if (ev.recurrence.count) rrule += `;COUNT=${ev.recurrence.count}`;
      if (ev.recurrence.endDate) rrule += `;UNTIL=${formatIcsDate(ev.recurrence.endDate)}T235959`;
      lines.push(rrule);
    } else if (ev.recurrence.frequency === 'biweekly') {
      let rrule = `RRULE:FREQ=WEEKLY;INTERVAL=${(ev.recurrence.interval || 1) * 2}`;
      if (ev.recurrence.count) rrule += `;COUNT=${ev.recurrence.count}`;
      if (ev.recurrence.endDate) rrule += `;UNTIL=${formatIcsDate(ev.recurrence.endDate)}T235959`;
      lines.push(rrule);
    } else if (ev.recurrence.frequency === 'monthly') {
      let rrule = `RRULE:FREQ=MONTHLY;INTERVAL=${ev.recurrence.interval || 1}`;
      if (ev.recurrence.count) rrule += `;COUNT=${ev.recurrence.count}`;
      if (ev.recurrence.endDate) rrule += `;UNTIL=${formatIcsDate(ev.recurrence.endDate)}T235959`;
      lines.push(rrule);
    } else if (ev.recurrence.frequency === 'quarterly') {
      let rrule = `RRULE:FREQ=MONTHLY;INTERVAL=${(ev.recurrence.interval || 1) * 3}`;
      if (ev.recurrence.count) rrule += `;COUNT=${ev.recurrence.count}`;
      if (ev.recurrence.endDate) rrule += `;UNTIL=${formatIcsDate(ev.recurrence.endDate)}T235959`;
      lines.push(rrule);
    } else if (ev.recurrence.frequency === 'yearly') {
      let rrule = `RRULE:FREQ=YEARLY;INTERVAL=${ev.recurrence.interval || 1}`;
      if (ev.recurrence.count) rrule += `;COUNT=${ev.recurrence.count}`;
      if (ev.recurrence.endDate) rrule += `;UNTIL=${formatIcsDate(ev.recurrence.endDate)}T235959`;
      lines.push(rrule);
    }

    lines.push('END:VEVENT');
  }

  lines.push('END:VCALENDAR');
  const blob = new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'tempo-schedule.ics';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
