import type { CalendarEvent, ExpandedCalendarEvent } from '../types/index.ts';
import { addDays, addMonths, diffDays, getDayOfWeek } from './dateUtils.ts';

export function resolveOccurrenceTaskId(
  event: CalendarEvent,
  occurrenceDate: string
): string | undefined {
  if (event.recurrence.frequency === 'none') {
    return event.linkedTaskId;
  }
  if (event.occurrenceTaskIds && event.occurrenceTaskIds[occurrenceDate]) {
    return event.occurrenceTaskIds[occurrenceDate];
  }
  if (occurrenceDate === event.date) {
    return event.linkedTaskId;
  }
  return undefined;
}

export function getEventOccurrenceDatesInRange(
  event: CalendarEvent,
  rangeStart: string,
  rangeEnd: string
): string[] {
  const { frequency, interval, endDate, count, excludedDates } = event.recurrence;
  const safeInterval = Math.max(1, interval || 1);
  const excludedSet = new Set(excludedDates ?? []);

  if (frequency === 'none') {
    if (event.date >= rangeStart && event.date <= rangeEnd) {
      return [event.date];
    }
    return [];
  }

  const effectiveStart = event.date > rangeStart ? event.date : rangeStart;
  const effectiveEnd = endDate && endDate < rangeEnd ? endDate : rangeEnd;

  if (effectiveStart > effectiveEnd) {
    return [];
  }

  const dates: string[] = [];

  if (frequency === 'daily' || frequency === 'weekly' || frequency === 'biweekly') {
    const stepDays =
      frequency === 'daily'
        ? safeInterval
        : frequency === 'weekly'
          ? safeInterval * 7
          : safeInterval * 14;
    const minDelta = Math.max(0, diffDays(effectiveStart, event.date));
    const kStart = Math.ceil(minDelta / stepDays);
    for (let k = kStart; k < kStart + 5000; k += 1) {
      if (count && count > 0 && k + 1 > count) break;
      const occDate = addDays(event.date, k * stepDays);
      if (occDate > effectiveEnd) break;
      if (!excludedSet.has(occDate)) {
        dates.push(occDate);
      }
    }
    return dates;
  }

  if (frequency === 'monthly' || frequency === 'quarterly' || frequency === 'yearly') {
    const stepMonths =
      frequency === 'monthly'
        ? safeInterval
        : frequency === 'quarterly'
          ? safeInterval * 3
          : safeInterval * 12;
    const [y0, m0] = event.date.split('-').map(Number);
    const [ys, ms] = effectiveStart.split('-').map(Number);
    const mDiff = (ys - y0) * 12 + (ms - m0);
    const kStart = Math.max(0, Math.floor(mDiff / stepMonths));
    for (let k = kStart; k < kStart + 2000; k += 1) {
      if (count && count > 0 && k + 1 > count) break;
      const occDate = addMonths(event.date, k * stepMonths);
      if (occDate < effectiveStart) continue;
      if (occDate > effectiveEnd) break;
      if (!excludedSet.has(occDate)) {
        dates.push(occDate);
      }
    }
    return dates;
  }

  if (frequency === 'weekdays') {
    const startDow = getDayOfWeek(event.date);
    if (count && count > 0) {
      let occCount = 0;
      let cursor = event.date;
      let safety = 0;
      while (cursor <= effectiveEnd && occCount < count && safety < 10000) {
        safety += 1;
        const dow = getDayOfWeek(cursor);
        if (dow >= 1 && dow <= 5) {
          const delta = diffDays(cursor, event.date);
          const weekIndex = Math.floor((delta + startDow) / 7);
          if (safeInterval === 1 || weekIndex % safeInterval === 0) {
            occCount += 1;
            if (cursor >= effectiveStart && !excludedSet.has(cursor)) {
              dates.push(cursor);
            }
          }
        }
        cursor = addDays(cursor, 1);
      }
    } else {
      let cursor = effectiveStart;
      let safety = 0;
      while (cursor <= effectiveEnd && safety < 10000) {
        safety += 1;
        if (!excludedSet.has(cursor)) {
          const dow = getDayOfWeek(cursor);
          if (dow >= 1 && dow <= 5) {
            const delta = diffDays(cursor, event.date);
            const weekIndex = Math.floor((delta + startDow) / 7);
            if (safeInterval === 1 || weekIndex % safeInterval === 0) {
              dates.push(cursor);
            }
          }
        }
        cursor = addDays(cursor, 1);
      }
    }
    return dates;
  }

  return dates;
}

export function expandEventsForRange(
  events: CalendarEvent[],
  rangeStart: string,
  rangeEnd: string
): ExpandedCalendarEvent[] {
  const expanded: ExpandedCalendarEvent[] = [];

  for (const event of events) {
    const isMasterRecurring = event.recurrence.frequency !== 'none';
    const occurrences = getEventOccurrenceDatesInRange(event, rangeStart, rangeEnd);

    for (const occDate of occurrences) {
      const resolvedLinkedTaskId = resolveOccurrenceTaskId(event, occDate);
      expanded.push({
        ...event,
        linkedTaskId: resolvedLinkedTaskId,
        occurrenceDate: occDate,
        instanceKey: `${event.id}::${occDate}`,
        isRecurringInstance: isMasterRecurring || Boolean(event.seriesMasterId),
      });
    }
  }

  return expanded.sort((a, b) => {
    if (a.occurrenceDate !== b.occurrenceDate) {
      return a.occurrenceDate.localeCompare(b.occurrenceDate);
    }
    if (a.isAllDay !== b.isAllDay) {
      return a.isAllDay ? -1 : 1;
    }
    if (a.startMinutes !== b.startMinutes) {
      return a.startMinutes - b.startMinutes;
    }
    return a.endMinutes - b.endMinutes;
  });
}

export interface PositionedEvent {
  event: ExpandedCalendarEvent;
  columnIndex: number;
  totalColumns: number;
}

export function computeOverlapLayout(
  dayTimedEvents: ExpandedCalendarEvent[]
): PositionedEvent[] {
  if (dayTimedEvents.length === 0) return [];

  const sorted = [...dayTimedEvents].sort((a, b) => {
    if (a.startMinutes !== b.startMinutes) return a.startMinutes - b.startMinutes;
    return b.endMinutes - b.startMinutes - (a.endMinutes - a.startMinutes);
  });

  const clusters: ExpandedCalendarEvent[][] = [];
  let currentCluster: ExpandedCalendarEvent[] = [];
  let clusterEnd = -1;

  for (const ev of sorted) {
    if (currentCluster.length === 0 || ev.startMinutes < clusterEnd) {
      currentCluster.push(ev);
      clusterEnd = Math.max(clusterEnd, ev.endMinutes);
    } else {
      clusters.push(currentCluster);
      currentCluster = [ev];
      clusterEnd = ev.endMinutes;
    }
  }
  if (currentCluster.length > 0) {
    clusters.push(currentCluster);
  }

  const positioned: PositionedEvent[] = [];

  for (const cluster of clusters) {
    const columnEnds: number[] = [];
    const assignedCols: { event: ExpandedCalendarEvent; col: number }[] = [];

    for (const ev of cluster) {
      let placed = -1;
      for (let c = 0; c < columnEnds.length; c++) {
        if (columnEnds[c] <= ev.startMinutes) {
          placed = c;
          columnEnds[c] = ev.endMinutes;
          break;
        }
      }
      if (placed === -1) {
        placed = columnEnds.length;
        columnEnds.push(ev.endMinutes);
      }
      assignedCols.push({ event: ev, col: placed });
    }

    const totalCols = Math.max(1, columnEnds.length);
    for (const item of assignedCols) {
      positioned.push({
        event: item.event,
        columnIndex: item.col,
        totalColumns: totalCols,
      });
    }
  }

  return positioned;
}
