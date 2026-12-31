import type { Appointment, Clinic, DayHours, Service, Weekday } from './types';
import { addDaysKey, minutesFromTime, timeFromMinutes, toDateKey, weekdayOfKey } from './time';

export interface SlotOptions {
  /** Do not count this appointment as busy (used when moving it). */
  excludeAppointmentId?: string;
  now?: Date;
}

export type SlotCheck =
  | { ok: true }
  | { ok: false; reason: 'invalid' | 'past' | 'closed' | 'outside_hours' | 'not_grid' | 'taken' };

export const MIN_LEAD_MINUTES = 30;

/** Appointments with this status still hold their slot. Cancelled ones do not. */
export function isActiveAppointment(appointment: Pick<Appointment, 'status'>): boolean {
  return appointment.status !== 'cancelled';
}

export function getDayHours(clinic: Clinic, dateKey: string): DayHours | null {
  const weekday = weekdayOfKey(dateKey) as Weekday;
  return clinic.hours[weekday] ?? null;
}

export function getService(clinic: Clinic, serviceId?: string): Service | undefined {
  return clinic.services.find((service) => service.id === serviceId);
}

export function getDuration(clinic: Clinic, serviceId?: string): number {
  return Math.max(5, getService(clinic, serviceId)?.durationMin ?? clinic.slotMinutes ?? 15);
}

/**
 * All free start times for one service on one date, in "HH:MM" order.
 * Start times sit on the clinic's slot grid. A service blocks all slots it overlaps.
 */
export function slotsForDate(
  clinic: Clinic,
  dateKey: string,
  durationMin: number,
  appointments: Appointment[],
  options: SlotOptions = {},
): string[] {
  const now = options.now ?? new Date();
  const todayKey = toDateKey(now);
  if (dateKey < todayKey) return [];

  const day = getDayHours(clinic, dateKey);
  if (!day || !day.open) return [];

  const open = minutesFromTime(day.start);
  const close = minutesFromTime(day.end);
  const slot = Math.max(5, clinic.slotMinutes || 15);
  const duration = Math.max(5, durationMin);
  if (!Number.isFinite(open) || !Number.isFinite(close) || close <= open) return [];

  const earliestToday = dateKey === todayKey ? now.getHours() * 60 + now.getMinutes() + MIN_LEAD_MINUTES : -Infinity;

  const busy = appointments
    .filter(
      (appointment) =>
        appointment.clinicId === clinic.id &&
        appointment.date === dateKey &&
        isActiveAppointment(appointment) &&
        appointment.id !== options.excludeAppointmentId,
    )
    .map((appointment) => {
      const start = minutesFromTime(appointment.time);
      return [start, start + appointment.durationMin] as const;
    })
    .filter(([start]) => Number.isFinite(start));

  const result: string[] = [];
  for (let start = open; start + duration <= close; start += slot) {
    if (start < earliestToday) continue;
    const end = start + duration;
    const overlaps = busy.some(([busyStart, busyEnd]) => start < busyEnd && end > busyStart);
    if (!overlaps) result.push(timeFromMinutes(start));
  }
  return result;
}

/** Check one requested start time. Gives a reason when it cannot be booked. */
export function validateBookingSlot(
  clinic: Clinic,
  dateKey: string,
  time: string,
  durationMin: number,
  appointments: Appointment[],
  options: SlotOptions = {},
): SlotCheck {
  const now = options.now ?? new Date();
  const todayKey = toDateKey(now);
  const start = minutesFromTime(time);
  const duration = Math.max(5, durationMin);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey) || !Number.isFinite(start)) return { ok: false, reason: 'invalid' };
  if (dateKey < todayKey) return { ok: false, reason: 'past' };

  const day = getDayHours(clinic, dateKey);
  if (!day || !day.open) return { ok: false, reason: 'closed' };

  const open = minutesFromTime(day.start);
  const close = minutesFromTime(day.end);
  const end = start + duration;
  if (!Number.isFinite(open) || !Number.isFinite(close) || start < open || end > close) {
    return { ok: false, reason: 'outside_hours' };
  }

  if (dateKey === todayKey) {
    const earliest = now.getHours() * 60 + now.getMinutes() + MIN_LEAD_MINUTES;
    if (start < earliest) return { ok: false, reason: 'past' };
  }

  const slot = Math.max(5, clinic.slotMinutes || 15);
  if ((start - open) % slot !== 0) return { ok: false, reason: 'not_grid' };

  const taken = appointments.some((appointment) => {
    if (appointment.clinicId !== clinic.id) return false;
    if (appointment.date !== dateKey) return false;
    if (!isActiveAppointment(appointment)) return false;
    if (appointment.id === options.excludeAppointmentId) return false;
    const busyStart = minutesFromTime(appointment.time);
    const busyEnd = busyStart + appointment.durationMin;
    return start < busyEnd && end > busyStart;
  });
  if (taken) return { ok: false, reason: 'taken' };

  return { ok: true };
}

export interface AvailableDay {
  date: string;
  slots: string[];
}

/** First day on or after fromDateKey that has at least one free slot. */
export function getNextOpenDay(
  clinic: Clinic,
  durationMin: number,
  appointments: Appointment[],
  fromDateKey: string,
  options: SlotOptions & { maxDays?: number } = {},
): AvailableDay | null {
  const maxDays = options.maxDays ?? 30;
  for (let offset = 0; offset <= maxDays; offset += 1) {
    const date = addDaysKey(fromDateKey, offset);
    const slots = slotsForDate(clinic, date, durationMin, appointments, options);
    if (slots.length > 0) return { date, slots };
  }
  return null;
}

/** Available start times closest to a requested time, earlier or later. */
export function closestSlots(slots: string[], targetTime: string, count = 2): string[] {
  const target = minutesFromTime(targetTime);
  if (!Number.isFinite(target)) return slots.slice(0, count);
  return [...slots]
    .sort((a, b) => Math.abs(minutesFromTime(a) - target) - Math.abs(minutesFromTime(b) - target) || minutesFromTime(a) - minutesFromTime(b))
    .slice(0, count)
    .sort((a, b) => minutesFromTime(a) - minutesFromTime(b));
}

/** Filter slots into a part of the day. */
export function slotsInPeriod(slots: string[], period: 'morning' | 'afternoon' | 'evening' | null): string[] {
  if (!period) return slots;
  return slots.filter((time) => {
    const minutes = minutesFromTime(time);
    if (period === 'morning') return minutes < 12 * 60;
    if (period === 'afternoon') return minutes >= 12 * 60 && minutes < 17 * 60;
    return minutes >= 17 * 60;
  });
}
