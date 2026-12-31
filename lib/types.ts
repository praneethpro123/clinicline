export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6;

export interface DayHours {
  open: boolean;
  /** Local opening time in 24-hour "HH:MM" format. */
  start: string;
  /** Local closing time in 24-hour "HH:MM" format. */
  end: string;
}

export type Hours = Record<Weekday, DayHours>;

export interface Service {
  id: string;
  name: string;
  durationMin: number;
  /** Display-only price text, for example "$120". */
  price?: string;
  description?: string;
}

export interface Clinic {
  id: string;
  name: string;
  phone: string;
  address: string;
  greeting: string;
  /** Appointments start every slotMinutes minutes. */
  slotMinutes: number;
  hours: Hours;
  services: Service[];
  createdAt: string;
  updatedAt: string;
}

export type AppointmentStatus = 'confirmed' | 'rescheduled' | 'cancelled';
export type VisitSource = 'voice' | 'text';

export interface Appointment {
  id: string;
  clinicId: string;
  patientName: string;
  patientPhone: string;
  serviceId: string;
  serviceName: string;
  reason: string;
  /** Local date, "YYYY-MM-DD". */
  date: string;
  /** Local start time, "HH:MM" (24-hour). */
  time: string;
  durationMin: number;
  status: AppointmentStatus;
  source: VisitSource;
  callId?: string;
  createdAt: string;
  updatedAt: string;
}

export type CallChannel = 'voice' | 'text';
export type CallOutcome = 'in_progress' | 'booked' | 'rescheduled' | 'cancelled' | 'answered';

export interface CallTurn {
  id: string;
  role: 'bot' | 'caller';
  text: string;
  at: string;
}

export interface Call {
  id: string;
  clinicId: string;
  channel: CallChannel;
  startedAt: string;
  endedAt?: string;
  outcome: CallOutcome;
  turns: CallTurn[];
  appointmentId?: string;
  callerName?: string;
  callerPhone?: string;
}

export interface Lead {
  id: string;
  name: string;
  clinicName: string;
  email: string;
  phone: string;
  plan: string;
  message: string;
  createdAt: string;
}

export interface DB {
  version: 1;
  clinics: Clinic[];
  appointments: Appointment[];
  calls: Call[];
  leads: Lead[];
}

export interface ClinicInput {
  name: string;
  phone: string;
  address: string;
  greeting: string;
  slotMinutes: number;
  hours: Hours;
  services: Service[];
}

export const WEEKDAYS: { value: Weekday; label: string; short: string }[] = [
  { value: 0, label: 'Sunday', short: 'Sun' },
  { value: 1, label: 'Monday', short: 'Mon' },
  { value: 2, label: 'Tuesday', short: 'Tue' },
  { value: 3, label: 'Wednesday', short: 'Wed' },
  { value: 4, label: 'Thursday', short: 'Thu' },
  { value: 5, label: 'Friday', short: 'Fri' },
  { value: 6, label: 'Saturday', short: 'Sat' },
];

export const SLOT_OPTIONS = [10, 15, 20, 30, 45, 60];
