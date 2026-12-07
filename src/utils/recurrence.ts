import type { CalendarEvent, ExpandedCalendarEvent } from '../types/calendar';
import { addDays, diffDays, getDayOfWeek } from './dateUtils';

function matchesRecurrenceDay(
  event: CalendarEvent,
  candidateKey: string
): { matches: boolean; occurrenceIndex: number } {
  const delta = diffDays(candidateKey, event.date);
  if (delta < 0) {
    return { matches: false, occurrenceIndex: -1 };
  }

  const { frequency, interval } = event.recurrence;
  const safeInterval = Math.max(1, interval || 1);

  if (frequency === 'none') {
    return { matches: delta === 0, occurrenceIndex: delta === 0 ? 1 : -1 };
  }

  if (frequency === 'daily') {
    if (delta % safeInterval !== 0) {
      return { matches: false, occurrenceIndex: -1 };
    }
    return { matches: true, occurrenceIndex: Math.floor(delta / safeInterval) + 1 };
  }

  if (frequency === 'weekly') {
    const stepDays = safeInterval * 7;
    if (delta % stepDays !== 0) {
      return { matches: false, occurrenceIndex: -1 };
    }
    return { matches: true, occurrenceIndex: Math.floor(delta / stepDays) + 1 };
  }

  if (frequency === 'weekdays') {
    const dow = getDayOfWeek(candidateKey);
    if (dow === 0 || dow === 6) {
      return { matches: false, occurrenceIndex: -1 };
    }
    // Count weekday occurrences from event.date to candidateKey
    if (safeInterval > 1) {
      const startDow = getDayOfWeek(event.date);
      const daysSinceStartWeek = delta + startDow;
      const weekIndex = Math.floor(daysSinceStartWeek / 7);
      if (weekIndex % safeInterval !== 0) {
        return { matches: false, occurrenceIndex: -1 };
      }
    }
    // Approximate occurrence index accurately by counting matching weekdays if count limit is set
    return { matches: true, occurrenceIndex: -1 };
  }

  return { matches: false, occurrenceIndex: -1 };
}

function countWeekdayOccurrences(
  startKey: string,
  endKey: string,
  interval: number
): number {
  let count = 0;
  let cursor = startKey;
  const safeInterval = Math.max(1, interval || 1);
  const startDow = getDayOfWeek(startKey);
  while (cursor <= endKey && count < 400) {
    const dow = getDayOfWeek(cursor);
    if (dow >= 1 && dow <= 5) {
      const delta = diffDays(cursor, startKey);
      const weekIndex = Math.floor((delta + startDow) / 7);
      if (weekIndex % safeInterval === 0) {
        count += 1;
      }
    }
    cursor = addDays(cursor, 1);
  }
  return count;
}

export function expandEventsForRange(
  events: CalendarEvent[],
  rangeStart: string,
  rangeEnd: string
): ExpandedCalendarEvent[] {
  const expanded: ExpandedCalendarEvent[] = [];

  for (const event of events) {
    const { frequency, interval, endDate, count, excludedDates } = event.recurrence;
    const excludedSet = new Set(excludedDates ?? []);

    if (frequency === 'none') {
      if (event.date >= rangeStart && event.date <= rangeEnd) {
        expanded.push({
          ...event,
          occurrenceDate: event.date,
          instanceKey: `${event.id}::${event.date}`,
          isRecurringInstance: Boolean(event.seriesMasterId),
        });
      }
      continue;
    }

    const effectiveStart = event.date > rangeStart ? event.date : rangeStart;
    const effectiveEnd = endDate && endDate < rangeEnd ? endDate : rangeEnd;

    if (effectiveStart > effectiveEnd) {
      continue;
    }

    let cursor = effectiveStart;
    let safety = 0;
    while (cursor <= effectiveEnd && safety < 500) {
      safety += 1;
      if (!excludedSet.has(cursor)) {
        const match = matchesRecurrenceDay(event, cursor);
        if (match.matches) {
          let withinCount = true;
          if (count && count > 0) {
            const occIndex =
              match.occurrenceIndex > 0
                ? match.occurrenceIndex
                : countWeekdayOccurrences(event.date, cursor, interval);
            withinCount = occIndex <= count;
          }

          if (withinCount) {
            expanded.push({
              ...event,
              occurrenceDate: cursor,
              instanceKey: `${event.id}::${cursor}`,
              isRecurringInstance: true,
            });
          }
        }
      }
      cursor = addDays(cursor, 1);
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
