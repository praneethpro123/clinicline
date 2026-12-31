import type { Call, Clinic, DayHours, Hours, Weekday } from './types';
import { WEEKDAYS } from './types';

export const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export const MONTH_NAMES = [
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

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

/** Local date key, "YYYY-MM-DD". Never uses UTC conversion. */
export function toDateKey(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

/** Parse a local date key into a local Date at midnight. */
export function fromDateKey(key: string): Date {
  const [year, month, day] = key.split('-').map(Number);
  return new Date(year, (month || 1) - 1, day || 1);
}

export function addDaysKey(key: string, days: number): string {
  const date = fromDateKey(key);
  date.setDate(date.getDate() + days);
  return toDateKey(date);
}

export function weekdayOfKey(key: string): Weekday {
  return fromDateKey(key).getDay() as Weekday;
}

/** "09:30" -> 570. Returns NaN for bad input. */
export function minutesFromTime(time: string): number {
  const match = /^(\d{1,2}):(\d{2})$/.exec(time.trim());
  if (!match) return NaN;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (!Number.isFinite(hours) || !Number.isFinite(minutes) || minutes > 59 || hours > 24) return NaN;
  return hours * 60 + minutes;
}

/** 570 -> "09:30". Handles 1440 as "24:00". */
export function timeFromMinutes(minutes: number): string {
  return `${pad2(Math.floor(minutes / 60))}:${pad2(minutes % 60)}`;
}

/** "14:30" -> "2:30 PM" */
export function formatTime(time: string): string {
  const total = minutesFromTime(time);
  if (!Number.isFinite(total)) return time;
  const normalized = ((total % 1440) + 1440) % 1440;
  const hours24 = Math.floor(normalized / 60);
  const minutes = normalized % 60;
  const suffix = hours24 >= 12 ? 'PM' : 'AM';
  const hours12 = hours24 % 12 === 0 ? 12 : hours24 % 12;
  return `${hours12}:${pad2(minutes)} ${suffix}`;
}

/** "2026-01-05" -> "Monday, January 5, 2026" */
export function formatDateLong(key: string, includeYear = true): string {
  const date = fromDateKey(key);
  const weekday = DAY_NAMES[date.getDay()];
  const month = MONTH_NAMES[date.getMonth()];
  const base = `${weekday}, ${month} ${date.getDate()}`;
  return includeYear ? `${base}, ${date.getFullYear()}` : base;
}

/** "2026-01-05" -> "Mon, Jan 5" */
export function formatDateShort(key: string): string {
  const date = fromDateKey(key);
  const weekday = WEEKDAYS[date.getDay()].short;
  const month = MONTH_NAMES[date.getMonth()].slice(0, 3);
  return `${weekday}, ${month} ${date.getDate()}`;
}

/** "2026-01-05" -> { month: "Jan", day: "05" } for date tiles. */
export function dateTile(key: string): { month: string; day: string } {
  const date = fromDateKey(key);
  return { month: MONTH_NAMES[date.getMonth()].slice(0, 3).toUpperCase(), day: pad2(date.getDate()) };
}

/** ISO timestamp -> "Today, 2:14 PM", "Yesterday, 9:03 AM", or "Dec 30, 2:14 PM". */
export function formatTimestamp(iso: string, now = new Date()): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  const time = formatTime(`${pad2(date.getHours())}:${pad2(date.getMinutes())}`);
  const key = toDateKey(date);
  const today = toDateKey(now);
  if (key === today) return `Today, ${time}`;
  if (key === addDaysKey(today, -1)) return `Yesterday, ${time}`;
  const month = MONTH_NAMES[date.getMonth()].slice(0, 3);
  const year = date.getFullYear() !== now.getFullYear() ? `, ${date.getFullYear()}` : '';
  return `${month} ${date.getDate()}${year}, ${time}`;
}

/** ISO timestamp -> "2:14 PM" */
export function formatClock(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return formatTime(`${pad2(date.getHours())}:${pad2(date.getMinutes())}`);
}

/** 10 digits -> "(555) 123-4567". Other lengths are returned with spaces grouped. */
export function formatPhone(digits: string): string {
  const only = digits.replace(/\D/g, '');
  if (only.length === 10) return `(${only.slice(0, 3)}) ${only.slice(3, 6)}-${only.slice(6)}`;
  if (only.length === 11 && only.startsWith('1')) return formatPhone(only.slice(1));
  return digits.trim();
}

export function digitsOnly(value: string): string {
  return value.replace(/\D/g, '');
}

/** Normalize a typed phone number to 10 digits, or null. */
export function normalizePhone(value: string): string | null {
  let digits = digitsOnly(value);
  if (digits.length === 11 && digits.startsWith('1')) digits = digits.slice(1);
  return digits.length === 10 ? digits : null;
}

/** Display price: "120" -> "$120"; "$120" stays "$120". */
export function formatPrice(price?: string): string {
  const value = (price ?? '').trim();
  if (!value) return '';
  if (/^\d+(\.\d{1,2})?$/.test(value)) return `$${value}`;
  return value;
}

/** Human-friendly duration for a call, for example "2 min 14 sec". */
export function formatCallDuration(call: Pick<Call, 'startedAt' | 'endedAt'>): string {
  const start = new Date(call.startedAt).getTime();
  const end = call.endedAt ? new Date(call.endedAt).getTime() : Date.now();
  if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) return '—';
  const seconds = Math.round((end - start) / 1000);
  if (seconds < 60) return `${seconds} sec`;
  return `${Math.floor(seconds / 60)} min ${seconds % 60} sec`;
}

export function emptyHours(): Hours {
  const result = {} as Hours;
  for (const day of WEEKDAYS) {
    result[day.value] = { open: false, start: '09:00', end: '17:00' };
  }
  return result;
}

export function defaultHours(): Hours {
  const hours = emptyHours();
  for (const day of [1, 2, 3, 4, 5] as Weekday[]) {
    hours[day] = { open: true, start: '09:00', end: '17:00' };
  }
  return hours;
}

export function defaultGreeting(clinicName: string): string {
  const name = clinicName.trim() || 'our clinic';
  return `Hello! Thank you for calling ${name}. How can I help you today?`;
}

/** Describe one day's hours. */
export function describeDayHours(hours: DayHours): string {
  if (!hours.open) return 'Closed';
  return `${formatTime(hours.start)} to ${formatTime(hours.end)}`;
}

/** A spoken-friendly summary of opening hours, Monday first. */
export function describeHours(clinic: Pick<Clinic, 'hours'>): string {
  const order: Weekday[] = [1, 2, 3, 4, 5, 6, 0];
  const groups: { start: Weekday; end: Weekday; hours: DayHours }[] = [];
  for (const day of order) {
    const value = clinic.hours[day];
    if (!value) continue;
    const last = groups[groups.length - 1];
    const same =
      last && last.hours.open === value.open && (!value.open || (last.hours.start === value.start && last.hours.end === value.end));
    if (same) last.end = day;
    else groups.push({ start: day, end: day, hours: value });
  }
  const parts = groups.map((group) => {
    const names = [DAY_NAMES[group.start]];
    let cursor: Weekday = group.start;
    while (cursor !== group.end) {
      cursor = order[(order.indexOf(cursor) + 1) % order.length];
      names.push(DAY_NAMES[cursor]);
    }
    const label = names.length === 1 ? names[0] : names.length === 2 ? `${names[0]} and ${names[1]}` : `${names[0]} through ${names[names.length - 1]}`;
    return group.hours.open ? `${label}, ${describeDayHours(group.hours)}` : `${label}, closed`;
  });
  return `Our hours are: ${parts.join('. ')}.`;
}

/** "9:00 AM, 9:30 AM, and 10:00 AM". */
export function formatList(items: string[]): string {
  if (items.length === 0) return '';
  if (items.length === 1) return items[0];
  if (items.length === 2) return `${items[0]} and ${items[1]}`;
  return `${items.slice(0, -1).join(', ')}, and ${items[items.length - 1]}`;
}
