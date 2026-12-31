import { validateBookingSlot } from './availability';
import type { DialogAction } from './dialog';
import type { Appointment, Call, Clinic, ClinicInput, DB, Lead, VisitSource } from './types';
import { makeId } from './id';
import { createSeedData } from './seed';
import { toDateKey } from './time';

/**
 * Browser-only data layer. Everything lives in localStorage under one key.
 * No server, account or paid database is needed. To move to a shared database
 * later, replace the read/write functions in this file and keep the same API.
 */
export const DB_KEY = 'clinicline.db.v1';
const DB_EVENT = 'clinicline:db-change';

let memoryDb: DB | null = null;

function isDB(value: unknown): value is DB {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Partial<DB>;
  return (
    candidate.version === 1 &&
    Array.isArray(candidate.clinics) &&
    Array.isArray(candidate.appointments) &&
    Array.isArray(candidate.calls) &&
    Array.isArray(candidate.leads)
  );
}

function canUseDOM(): boolean {
  return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined';
}

/** Load the database. On first use in a browser, seed two demo clinics. */
export function loadDB(): DB {
  if (!canUseDOM()) {
    // Server render safety net. Components only show data after mount.
    return memoryDb ?? { version: 1, clinics: [], appointments: [], calls: [], leads: [] };
  }
  if (memoryDb) return memoryDb;

  try {
    const raw = window.localStorage.getItem(DB_KEY);
    if (raw) {
      const parsed: unknown = JSON.parse(raw);
      if (isDB(parsed)) {
        memoryDb = parsed;
        return parsed;
      }
    }
  } catch {
    // Corrupt or blocked storage: fall through and reseed.
  }

  let seeded: DB;
  try {
    seeded = createSeedData(new Date());
  } catch {
    seeded = { version: 1, clinics: [], appointments: [], calls: [], leads: [] };
  }
  memoryDb = seeded;
  try {
    window.localStorage.setItem(DB_KEY, JSON.stringify(seeded));
  } catch {
    // Storage may be full or blocked. The in-memory copy still works for this tab.
  }
  return seeded;
}

function saveDB(db: DB): void {
  memoryDb = db;
  if (!canUseDOM()) return;
  try {
    window.localStorage.setItem(DB_KEY, JSON.stringify(db));
  } catch {
    // Keep working in memory if storage is blocked.
  }
  window.dispatchEvent(new Event(DB_EVENT));
}

/** Subscribe to changes in this tab and in other tabs. Returns an unsubscribe function. */
export function subscribeDB(listener: () => void): () => void {
  if (!canUseDOM()) return () => {};
  const onStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === DB_KEY) {
      memoryDb = null;
      listener();
    }
  };
  window.addEventListener(DB_EVENT, listener);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(DB_EVENT, listener);
    window.removeEventListener('storage', onStorage);
  };
}

/** Replace the whole store. Mainly useful for tests or a future import tool. */
export function replaceDB(db: DB): void {
  saveDB(db);
}

export function addClinic(input: ClinicInput): Clinic {
  const db = loadDB();
  const now = new Date().toISOString();
  const clinic: Clinic = {
    ...input,
    id: makeId('clinic'),
    name: input.name.trim(),
    phone: input.phone.trim(),
    address: input.address.trim(),
    greeting: input.greeting.trim(),
    createdAt: now,
    updatedAt: now,
  };
  saveDB({ ...db, clinics: [...db.clinics, clinic] });
  return clinic;
}

export function updateClinic(id: string, input: ClinicInput): Clinic | null {
  const db = loadDB();
  const index = db.clinics.findIndex((clinic) => clinic.id === id);
  if (index === -1) return null;
  const updated: Clinic = {
    ...db.clinics[index],
    ...input,
    id,
    name: input.name.trim(),
    phone: input.phone.trim(),
    address: input.address.trim(),
    greeting: input.greeting.trim(),
    updatedAt: new Date().toISOString(),
  };
  const clinics = [...db.clinics];
  clinics[index] = updated;
  saveDB({ ...db, clinics });
  return updated;
}

export function upsertCall(call: Call): void {
  const db = loadDB();
  const index = db.calls.findIndex((item) => item.id === call.id);
  const calls = [...db.calls];
  if (index === -1) calls.push(call);
  else calls[index] = call;
  saveDB({ ...db, calls });
}

export function addLead(input: Omit<Lead, 'id' | 'createdAt'>): Lead {
  const db = loadDB();
  const lead: Lead = { ...input, id: makeId('lead'), createdAt: new Date().toISOString() };
  saveDB({ ...db, leads: [lead, ...db.leads] });
  return lead;
}

export type ApplyActionResult =
  | { ok: true; appointment: Appointment; date: string; time: string }
  | { ok: false; error: string };

/**
 * Save a confirmed booking, reschedule or cancellation from the dialog engine.
 * This is the only place that writes appointments from a call, so the slot is
 * checked again right before the write.
 */
export function applyDialogAction(
  clinicId: string,
  action: DialogAction,
  callId: string,
  source: VisitSource,
): ApplyActionResult {
  const db = loadDB();
  const clinic = db.clinics.find((item) => item.id === clinicId);
  if (!clinic) return { ok: false, error: 'Clinic not found.' };

  const now = new Date();
  const nowIso = now.toISOString();

  if (action.type === 'book') {
    const service = clinic.services.find((item) => item.id === action.serviceId);
    if (!service) return { ok: false, error: 'Service not found.' };
    const check = validateBookingSlot(clinic, action.date, action.time, service.durationMin, db.appointments, { now });
    if (!check.ok) return { ok: false, error: check.reason };

    const appointment: Appointment = {
      id: makeId('apt'),
      clinicId: clinic.id,
      patientName: action.patientName,
      patientPhone: action.patientPhone,
      serviceId: service.id,
      serviceName: service.name,
      reason: action.reason,
      date: action.date,
      time: action.time,
      durationMin: service.durationMin,
      status: 'confirmed',
      source,
      callId,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    saveDB({ ...db, appointments: [...db.appointments, appointment] });
    return { ok: true, appointment, date: appointment.date, time: appointment.time };
  }

  const index = db.appointments.findIndex((item) => item.id === action.appointmentId && item.clinicId === clinicId);
  if (index === -1) return { ok: false, error: 'Appointment not found.' };
  const current = db.appointments[index];

  if (action.type === 'cancel') {
    if (current.status === 'cancelled') {
      return { ok: true, appointment: current, date: current.date, time: current.time };
    }
    const updated: Appointment = { ...current, status: 'cancelled', updatedAt: nowIso };
    const appointments = [...db.appointments];
    appointments[index] = updated;
    saveDB({ ...db, appointments });
    return { ok: true, appointment: updated, date: updated.date, time: updated.time };
  }

  if (current.status === 'cancelled') return { ok: false, error: 'This appointment is already cancelled.' };
  const check = validateBookingSlot(clinic, action.date, action.time, current.durationMin, db.appointments, {
    excludeAppointmentId: current.id,
    now,
  });
  if (!check.ok) return { ok: false, error: check.reason };

  const updated: Appointment = {
    ...current,
    date: action.date,
    time: action.time,
    status: 'rescheduled',
    updatedAt: nowIso,
  };
  const appointments = [...db.appointments];
  appointments[index] = updated;
  saveDB({ ...db, appointments });
  return { ok: true, appointment: updated, date: updated.date, time: updated.time };
}

/** True when an appointment is still active and on or after today. */
export function isUpcoming(appointment: Appointment, now = new Date()): boolean {
  return appointment.status !== 'cancelled' && appointment.date >= toDateKey(now);
}
