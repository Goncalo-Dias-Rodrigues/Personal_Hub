const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const SHORT_MONTH_NAMES = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

const SHORT_WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const FULL_WEEKDAYS = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];

export function pad2(n: number): string {
  return n < 10 ? `0${n}` : `${n}`;
}

export function toDateKey(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

export function getTodayKey(): string {
  return toDateKey(new Date());
}

export function parseDateKey(key: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function toUtcDayNumber(key: string): number {
  const [y, m, d] = key.split('-').map(Number);
  return Math.floor(Date.UTC(y, m - 1, d) / 86_400_000);
}

export function diffDays(aKey: string, bKey: string): number {
  return toUtcDayNumber(aKey) - toUtcDayNumber(bKey);
}

export function addDays(key: string, delta: number): string {
  const d = parseDateKey(key);
  d.setDate(d.getDate() + delta);
  return toDateKey(d);
}

export function addMonths(key: string, delta: number): string {
  const d = parseDateKey(key);
  const originalDay = d.getDate();
  d.setDate(1);
  d.setMonth(d.getMonth() + delta);
  const maxDay = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  d.setDate(Math.min(originalDay, maxDay));
  return toDateKey(d);
}

export function getDayOfWeek(key: string): number {
  return parseDateKey(key).getDay(); // 0 = Sun, 6 = Sat
}

export function getStartOfWeek(key: string, weekStartsOn: 0 | 1 = 0): string {
  const dow = getDayOfWeek(key);
  const diff = (dow - weekStartsOn + 7) % 7;
  return addDays(key, -diff);
}

export function getWeekDays(anchorKey: string, weekStartsOn: 0 | 1 = 0): string[] {
  const start = getStartOfWeek(anchorKey, weekStartsOn);
  return Array.from({ length: 7 }, (_, i) => addDays(start, i));
}

export interface MonthCell {
  dateKey: string;
  dayNumber: number;
  inMonth: boolean;
}

export function getMonthGridDays(
  anchorKey: string,
  weekStartsOn: 0 | 1 = 0
): MonthCell[] {
  const d = parseDateKey(anchorKey);
  const year = d.getFullYear();
  const month = d.getMonth();
  const firstOfMonth = toDateKey(new Date(year, month, 1));
  const gridStart = getStartOfWeek(firstOfMonth, weekStartsOn);

  return Array.from({ length: 42 }, (_, i) => {
    const cellKey = addDays(gridStart, i);
    const cellDate = parseDateKey(cellKey);
    return {
      dateKey: cellKey,
      dayNumber: cellDate.getDate(),
      inMonth: cellDate.getMonth() === month && cellDate.getFullYear() === year,
    };
  });
}

export function formatPeriodTitle(
  anchorKey: string,
  view: 'day' | 'week' | 'month'
): string {
  const d = parseDateKey(anchorKey);
  if (view === 'day') {
    return `${FULL_WEEKDAYS[d.getDay()]}, ${SHORT_MONTH_NAMES[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`;
  }
  if (view === 'month') {
    return `${MONTH_NAMES[d.getMonth()]} ${d.getFullYear()}`;
  }
  const week = getWeekDays(anchorKey);
  const first = parseDateKey(week[0]);
  const last = parseDateKey(week[6]);
  if (first.getMonth() === last.getMonth()) {
    return `${MONTH_NAMES[first.getMonth()]} ${first.getDate()} – ${last.getDate()}, ${first.getFullYear()}`;
  }
  if (first.getFullYear() === last.getFullYear()) {
    return `${SHORT_MONTH_NAMES[first.getMonth()]} ${first.getDate()} – ${SHORT_MONTH_NAMES[last.getMonth()]} ${last.getDate()}, ${first.getFullYear()}`;
  }
  return `${SHORT_MONTH_NAMES[first.getMonth()]} ${first.getDate()}, ${first.getFullYear()} – ${SHORT_MONTH_NAMES[last.getMonth()]} ${last.getDate()}, ${last.getFullYear()}`;
}

export function formatShortDayHeader(key: string): {
  weekday: string;
  dayNum: string;
} {
  const d = parseDateKey(key);
  return {
    weekday: SHORT_WEEKDAYS[d.getDay()],
    dayNum: String(d.getDate()),
  };
}

export function formatMonthYear(key: string): string {
  const d = parseDateKey(key);
  return `${MONTH_NAMES[d.getMonth()]} ${d.getFullYear()}`;
}

export function formatMinutes(minutes: number, use24h = false): string {
  const clamped = Math.max(0, Math.min(1440, Math.round(minutes)));
  const h24 = Math.floor(clamped / 60) % 24;
  const mins = clamped % 60;
  if (use24h) {
    return `${pad2(h24)}:${pad2(mins)}`;
  }
  const period = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${pad2(mins)} ${period}`;
}

export function formatHourLabel(hour: number, use24h = false): string {
  if (use24h) {
    return `${pad2(hour)}:00`;
  }
  if (hour === 0) return '12 AM';
  if (hour < 12) return `${hour} AM`;
  if (hour === 12) return '12 PM';
  return `${hour - 12} PM`;
}

export function formatDuration(startMinutes: number, endMinutes: number): string {
  const total = Math.max(0, endMinutes - startMinutes);
  const hours = Math.floor(total / 60);
  const mins = total % 60;
  if (hours === 0) return `${mins}m`;
  if (mins === 0) return `${hours}h`;
  return `${hours}h ${mins}m`;
}

export function snapMinutes(minutes: number, step = 15): number {
  return Math.round(minutes / step) * step;
}

export function minutesToTimeInput(minutes: number): string {
  const clamped = Math.max(0, Math.min(1439, minutes));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${pad2(h)}:${pad2(m)}`;
}

export function timeInputToMinutes(value: string): number {
  const [hStr, mStr] = value.split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (Number.isNaN(h) || Number.isNaN(m)) return 540;
  return Math.max(0, Math.min(1440, h * 60 + m));
}
