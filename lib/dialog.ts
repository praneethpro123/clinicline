import {
  closestSlots,
  getDayHours,
  getDuration,
  getNextOpenDay,
  getService,
  slotsForDate,
  slotsInPeriod,
  validateBookingSlot,
} from './availability';
import type { Appointment, CallOutcome, Clinic, Service } from './types';
import {
  DAY_NAMES,
  MONTH_NAMES,
  addDaysKey,
  describeDayHours,
  describeHours,
  formatDateLong,
  formatList,
  formatPhone,
  formatPrice,
  formatTime,
  fromDateKey,
  toDateKey,
} from './time';

export type DialogIntent = 'book' | 'reschedule' | 'cancel';

export type DialogStep =
  | 'intent'
  | 'service'
  | 'reason'
  | 'date'
  | 'time'
  | 'name'
  | 'phone'
  | 'confirm'
  | 'change'
  | 'manage_phone'
  | 'manage_pick'
  | 'cancel_confirm'
  | 'reschedule_date'
  | 'reschedule_time'
  | 'reschedule_confirm'
  | 'reschedule_change'
  | 'anything_else'
  | 'ended';

export interface DialogState {
  step: DialogStep;
  intent?: DialogIntent;
  serviceId?: string;
  reason?: string;
  /** Booking flow: chosen date, "YYYY-MM-DD". */
  date?: string;
  /** Booking flow: chosen time, "HH:MM". */
  time?: string;
  name?: string;
  /** Stored as 10 digits. */
  phone?: string;
  /** Appointment being rescheduled or cancelled. */
  appointmentId?: string;
  /** Reschedule flow: proposed new date and time. */
  pendingDate?: string;
  pendingTime?: string;
  /** Multiple appointments found for the same phone number. */
  manageIds?: string[];
  lastAction?: 'booked' | 'rescheduled' | 'cancelled';
}

export const initialDialogState: DialogState = { step: 'intent' };

export type DialogAction =
  | {
      type: 'book';
      serviceId: string;
      date: string;
      time: string;
      patientName: string;
      patientPhone: string;
      reason: string;
    }
  | { type: 'reschedule'; appointmentId: string; date: string; time: string }
  | { type: 'cancel'; appointmentId: string };

export interface DialogResult {
  state: DialogState;
  reply: string;
  action?: DialogAction;
  ended?: boolean;
  outcome?: CallOutcome;
}

type Mode = 'book' | 'reschedule';

const MONTH_PATTERN =
  'january|jan|february|feb|march|mar|april|apr|may|june|jun|july|jul|august|aug|september|sept|sep|october|oct|november|nov|december|dec';

const MONTHS: Record<string, number> = {
  january: 0,
  jan: 0,
  february: 1,
  feb: 1,
  march: 2,
  mar: 2,
  april: 3,
  apr: 3,
  may: 4,
  june: 5,
  jun: 5,
  july: 6,
  jul: 6,
  august: 7,
  aug: 7,
  september: 8,
  sept: 8,
  sep: 8,
  october: 9,
  oct: 9,
  november: 10,
  nov: 10,
  december: 11,
  dec: 11,
};

// ---------------------------------------------------------------------------
// Text helpers
// ---------------------------------------------------------------------------

/** Lowercase, remove apostrophes, turn punctuation into spaces, collapse spaces. */
function norm(input: string): string {
  return input
    .toLowerCase()
    .replace(/[’']/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function hasPhrase(text: string, phrase: string): boolean {
  const escaped = phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(^|\\s)${escaped}($|\\s)`).test(text);
}

function hasAny(text: string, phrases: string[]): boolean {
  return phrases.some((phrase) => hasPhrase(text, phrase));
}

function isYes(text: string): boolean {
  const t = norm(text);
  if (/^(yes|yeah|yep|yup|sure|ok|okay|correct|confirm|absolutely|definitely|please|sounds good|that works|thats right|right|fine|go ahead|do it|book it|yes please)\b/.test(t)) return true;
  return /\b(yes please|book it|confirm it|go ahead|sounds good|that works|please do|i confirm|id like that|ill take it)\b/.test(t);
}

function isNo(text: string): boolean {
  const t = norm(text);
  return (
    /^(no|nope|nah|not really|no thanks|no thank you|nothing else|thats all|that is all|im good|all good|were good|we are good|not now|no i'm good|no im good)\b/.test(t) ||
    /\b(no thanks|no thank you|nothing else|thats all|thats it|that is all|i am done|im done|all set|leave it as is|keep it as is)\b/.test(t)
  );
}

const STOP_WORDS = new Set(['a', 'an', 'the', 'and', 'or', 'of', 'for', 'with', 'to', 'at', 'in', 'on', 'by', 'my', 'your', 'our', 'is', 'it', 'up']);

/** Words too general to pick a service on their own at the first turn. */
const GENERIC_SERVICE_WORDS = new Set([
  'new',
  'visit',
  'consultation',
  'appointment',
  'appointments',
  'exam',
  'examination',
  'booking',
  'office',
  'doctor',
  'clinic',
  'time',
  'today',
  'tomorrow',
  'please',
  'need',
  'want',
  'schedule',
  'see',
  'service',
  'services',
]);

function expandServiceWords(text: string): string {
  return norm(text)
    .replace(/\bcheckups?\b/g, 'check up')
    .replace(/\bcheck ups\b/g, 'check up')
    .replace(/\bcleanings?\b/g, 'cleaning')
    .replace(/\bshots?\b/g, 'vaccination')
    .replace(/\bvaccines?\b/g, 'vaccination')
    .replace(/\bvaccinations?\b/g, 'vaccination')
    .replace(/\bimmunisations?\b|\bimmunizations?\b/g, 'vaccination')
    .replace(/\bfollowups?\b/g, 'follow up')
    .replace(/\bfollow ups\b/g, 'follow up')
    .replace(/\byearly\b/g, 'annual')
    .replace(/\btooth ache\b/g, 'toothache');
}

function tokenMatches(a: string, b: string): boolean {
  if (a === b) return true;
  const shortest = Math.min(a.length, b.length);
  return shortest >= 4 && a.slice(0, shortest) === b.slice(0, shortest);
}

interface ServiceScore {
  service: Service;
  score: number;
  hits: number;
  full: boolean;
  distinctive: boolean;
}

function scoreServices(clinic: Clinic, input: string): ServiceScore[] {
  const userText = expandServiceWords(input);
  const userTokens = userText.split(' ').filter(Boolean);
  return clinic.services
    .map((service) => {
      const nameText = expandServiceWords(service.name);
      const tokens = Array.from(new Set(nameText.split(' ').filter((token) => token.length >= 3 && !STOP_WORDS.has(token))));
      const matched = tokens.filter((token) => userTokens.some((word) => tokenMatches(token, word)));
      const full = nameText.length > 0 && ` ${userText} `.includes(` ${nameText} `);
      const distinctive = matched.some((token) => !GENERIC_SERVICE_WORDS.has(token));
      return {
        service,
        full,
        hits: matched.length,
        distinctive,
        score: (full ? 100 : 0) + matched.length * 10 + (tokens.length ? matched.length / tokens.length : 0),
      };
    })
    .filter((item) => item.hits > 0)
    .sort((a, b) => b.score - a.score || a.service.name.length - b.service.name.length);
}

function findService(clinic: Clinic, input: string, requireDistinctive: boolean): Service | null {
  for (const item of scoreServices(clinic, input)) {
    if (item.full) return item.service;
    if (!requireDistinctive || item.distinctive) return item.service;
  }
  return null;
}

/** Parse a name; returns null when the text does not look like a name. */
export function parseName(raw: string): string | null {
  let text = raw.trim().replace(/[.!?,;]+$/g, '');
  const patterns = [
    /my name(?:'s| is)\s+(.+)/i,
    /(?:you can )?call me\s+(.+)/i,
    /this is\s+(.+)/i,
    /name is\s+(.+)/i,
    /i(?:'m| am)\s+(.+)/i,
  ];
  for (const pattern of patterns) {
    const match = pattern.exec(text);
    if (match) {
      text = match[1];
      break;
    }
  }
  text = text
    .replace(/^(?:please\s+)?(?:it(?:'s| is)\s+|its\s+)/i, '')
    .replace(/^please\s+/i, '')
    .replace(/\s+please$/i, '')
    .trim();
  if (!text || text.length > 60 || /\d/.test(text)) return null;
  if (!/^[\p{L}][\p{L}' .-]*$/u.test(text)) return null;
  const letters = (text.match(/\p{L}/gu) ?? []).length;
  if (letters < 2) return null;
  if (text.split(/\s+/).length > 6) return null;
  if (/^(yes|no|yeah|nope|ok|okay|sure|thanks|thank you|hello|hi|hey)$/i.test(text)) return null;
  if (text === text.toLowerCase()) {
    text = text.replace(/(^|[\s'-])(\p{L})/gu, (_match, prefix: string, letter: string) => prefix + letter.toUpperCase());
  }
  return text;
}

const SPOKEN_DIGITS: Record<string, string> = {
  zero: '0',
  oh: '0',
  o: '0',
  one: '1',
  two: '2',
  three: '3',
  four: '4',
  five: '5',
  six: '6',
  seven: '7',
  eight: '8',
  nine: '9',
};

/** Pull a 10-digit US-style phone number out of typed or spoken text. */
export function extractPhone(raw: string): string | null {
  const mapped = raw
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
    .map((token) => SPOKEN_DIGITS[token] ?? token)
    .join('');
  let digits = mapped.replace(/\D/g, '');
  if (digits.length === 11 && digits.startsWith('1')) digits = digits.slice(1);
  return digits.length === 10 ? digits : null;
}

function validLocalDate(year: number, monthIndex: number, day: number): Date | null {
  if (!Number.isInteger(year) || !Number.isInteger(monthIndex) || !Number.isInteger(day)) return null;
  if (year < 100 || monthIndex < 0 || monthIndex > 11 || day < 1 || day > 31) return null;
  const date = new Date(year, monthIndex, day);
  if (date.getFullYear() !== year || date.getMonth() !== monthIndex || date.getDate() !== day) return null;
  return date;
}

function monthDayToKey(monthIndex: number, day: number, year: number | undefined, now: Date): string | null {
  const todayKey = toDateKey(now);
  if (year !== undefined) {
    const date = validLocalDate(year, monthIndex, day);
    return date ? toDateKey(date) : null;
  }
  let date = validLocalDate(now.getFullYear(), monthIndex, day);
  if (!date) return null;
  if (toDateKey(date) < todayKey) date = validLocalDate(now.getFullYear() + 1, monthIndex, day);
  return date ? toDateKey(date) : null;
}

/** Parse common date phrases. Returns a local "YYYY-MM-DD" key or null. */
export function parseDateInput(raw: string, now = new Date()): string | null {
  const text = raw.toLowerCase().replace(/[.,]/g, ' ').replace(/\s+/g, ' ').trim();
  const todayKey = toDateKey(now);
  const todayDow = fromDateKey(todayKey).getDay();

  if (/\bday after tomorrow\b/.test(text)) return addDaysKey(todayKey, 2);
  if (/\btoday\b|\btonight\b/.test(text)) return todayKey;
  if (/\btomorrow\b/.test(text)) return addDaysKey(todayKey, 1);

  // "January 12", "Jan 12th, 2027"
  const monthFirst = new RegExp(`\\b(${MONTH_PATTERN})\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:\\s+(\\d{4}))?\\b`).exec(text);
  if (monthFirst) {
    const key = monthDayToKey(MONTHS[monthFirst[1]], Number(monthFirst[2]), monthFirst[3] ? Number(monthFirst[3]) : undefined, now);
    if (key) return key;
    return null;
  }
  // "12 January", "12th of January 2027"
  const dayFirst = new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?(${MONTH_PATTERN})(?:\\s+(\\d{4}))?\\b`).exec(text);
  if (dayFirst) {
    const key = monthDayToKey(MONTHS[dayFirst[2]], Number(dayFirst[1]), dayFirst[3] ? Number(dayFirst[3]) : undefined, now);
    if (key) return key;
    return null;
  }

  // ISO date, "2027-01-12"
  const iso = /\b(\d{4})-(\d{1,2})-(\d{1,2})\b/.exec(text);
  if (iso) {
    const date = validLocalDate(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]));
    return date ? toDateKey(date) : null;
  }

  // US numeric date, "1/12" or "1/12/2027"
  const slash = /\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/.exec(text);
  if (slash) {
    const yearPart = slash[3] ? Number(slash[3]) : undefined;
    const year = yearPart !== undefined ? (yearPart < 100 ? 2000 + yearPart : yearPart) : undefined;
    return monthDayToKey(Number(slash[1]) - 1, Number(slash[2]), year, now);
  }

  // "the 12th" or "on the 12": this month if still ahead, otherwise next month.
  const dayOnly = /\b(?:the\s+)?(\d{1,2})(?:st|nd|rd|th)\b/.exec(text) ?? /\bthe\s+(\d{1,2})\b/.exec(text);
  if (dayOnly) {
    const day = Number(dayOnly[1]);
    let year = now.getFullYear();
    let monthIndex = now.getMonth();
    let date = validLocalDate(year, monthIndex, day);
    if (date && date.getDate() < now.getDate()) {
      monthIndex += 1;
      if (monthIndex > 11) {
        monthIndex = 0;
        year += 1;
      }
      date = validLocalDate(year, monthIndex, day);
    }
    return date ? toDateKey(date) : null;
  }

  const weekday = /\b(sunday|monday|tuesday|wednesday|thursday|friday|saturday)\b/.exec(text);
  if (weekday) {
    const target = DAY_NAMES.findIndex((name) => name.toLowerCase() === weekday[1]);
    let delta = (target - todayDow + 7) % 7;
    if (delta === 0) delta = 7;
    return addDaysKey(todayKey, delta);
  }

  if (/\bnext week\b/.test(text)) {
    let delta = (1 - todayDow + 7) % 7;
    if (delta === 0) delta = 7;
    return addDaysKey(todayKey, delta);
  }
  if (/\bweekend\b/.test(text)) {
    let delta = (6 - todayDow + 7) % 7;
    if (delta === 0 && /\bnext weekend\b/.test(text)) delta = 7;
    return addDaysKey(todayKey, delta);
  }
  return null;
}

function timeString(hours: number, minutes: number): string | null {
  if (!Number.isFinite(hours) || !Number.isFinite(minutes)) return null;
  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return null;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

/** A bare hour in a clinic context: 1–6 means afternoon, 7–12 stay as spoken. */
function bareHour(hours: number): string | null {
  if (!Number.isFinite(hours) || hours < 1 || hours > 23) return null;
  if (hours <= 6) return timeString(hours + 12, 0);
  return timeString(hours, 0);
}

/** Parse common time phrases. Returns "HH:MM" (24-hour) or null. */
export function parseTimeInput(raw: string): string | null {
  const text = raw.toLowerCase().replace(/\./g, '').replace(/\s+/g, ' ').trim();
  if (/\bnoon\b|\bmidday\b/.test(text)) return '12:00';
  if (/\bmidnight\b/.test(text)) return '00:00';

  const withSuffix = /\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/.exec(text);
  if (withSuffix) {
    let hours = Number(withSuffix[1]);
    const minutes = Number(withSuffix[2] ?? '0');
    if (hours < 1 || hours > 12 || minutes > 59) return null;
    if (withSuffix[3] === 'pm' && hours < 12) hours += 12;
    if (withSuffix[3] === 'am' && hours === 12) hours = 0;
    return timeString(hours, minutes);
  }

  const colon = /\b(\d{1,2}):(\d{2})\b/.exec(text);
  if (colon) return timeString(Number(colon[1]), Number(colon[2]));

  const atHour = /\bat\s+(\d{1,2})\b(?!\s*(?::|am|pm))/.exec(text);
  if (atHour) return bareHour(Number(atHour[1]));

  const bare = /^(?:(?:uh|um|around|about|maybe|how about|can i do|could i do|ill take|let's do|lets do|at)\s+)*(\d{1,2})(?:\s*o'?clock)?(?:\s+please)?$/.exec(text);
  if (bare) return bareHour(Number(bare[1]));
  return null;
}

type DayPeriod = 'morning' | 'afternoon' | 'evening';

function parsePeriod(text: string): DayPeriod | null {
  const t = norm(text);
  if (/\b(morning|mornings|before noon|early|earlier)\b/.test(t)) return 'morning';
  if (/\b(afternoon|afternoons|after lunch)\b/.test(t)) return 'afternoon';
  if (/\b(evening|evenings|tonight|after work|late afternoon)\b/.test(t)) return 'evening';
  return null;
}

function isFirstAvailable(text: string): boolean {
  const t = norm(text);
  return /\b(first available|next available|any day|anytime|any time|soonest|as soon as possible|asap|earliest|whatever works|whatever is available|no preference)\b/.test(t);
}

function isEndPhrase(text: string): boolean {
  const t = norm(text);
  return (
    isNo(t) ||
    /^(thanks|thank you|thankyou|bye|goodbye|good bye|cheers|ok thanks|okay thanks|great thanks|perfect thanks|thats it|thats all)\b/.test(t) ||
    /\b(thanks goodbye|thank you goodbye|thanks bye|that's it|thats it|thats all|nothing else|have a good (day|night)|have a great (day|night))\b/.test(t)
  );
}

// ---------------------------------------------------------------------------
// Spoken answers
// ---------------------------------------------------------------------------

function answerQuestion(clinic: Clinic, raw: string, t: string): string | null {
  const phone = clinic.phone ? formatPhone(clinic.phone) : '';
  const names = clinic.services.map((service) => service.name);

  if (/\b(hours|opening hours|open|opens|close|closes|closing|what time are you|when are you open)\b/.test(t)) {
    return describeHours(clinic);
  }
  if (/\b(where are you|where is the clinic|where is your|address|located|location|directions|how do i get there|how do i find you)\b/.test(t)) {
    if (!clinic.address) return phone ? `Please call the clinic at ${phone} for directions.` : 'Please check the clinic website for directions.';
    return `We're at ${clinic.address}.${phone ? ` Our phone number is ${phone}.` : ''}`;
  }
  if (/\b(how much|price|prices|cost|costs|fee|fees|charge|charges)\b/.test(t)) {
    const withPrices = clinic.services.filter((service) => (service.price ?? '').trim().length > 0);
    if (withPrices.length === 0) {
      return `Prices depend on the service.${phone ? ` Please call the clinic at ${phone} for a quote.` : ''} We offer ${formatList(names)}.`;
    }
    const list = clinic.services.map((service) => `${service.name}, ${service.price ? formatPrice(service.price) : 'price on request'}`);
    return `Our services and prices are: ${list.join('; ')}.`;
  }
  if (/\b(what services|which services|services do you|what do you offer|what treatments|list (?:your )?services|what kind of (?:appointments|services)|types of (?:appointments|services))\b/.test(t)) {
    return names.length > 0 ? `We offer ${formatList(names)}.` : 'Please call the clinic for the current list of services.';
  }
  if (/\b(phone number|your number|contact number|telephone|call you|reach you)\b/.test(t)) {
    return phone ? `You can reach ${clinic.name} at ${phone}.` : `Please check ${clinic.name}'s website for contact details.`;
  }
  return null;
}

function isQuestionLike(raw: string, t: string): boolean {
  return /\?\s*$/.test(raw.trim()) || /^(what|where|when|how|do you|does|are you|is there|can you tell|could you tell|tell me)\b/.test(t);
}

// ---------------------------------------------------------------------------
// Conversation engine
// ---------------------------------------------------------------------------

/**
 * The whole receptionist brain: a pure function from state + caller text to
 * state + reply + optional booking action. It uses rules and keywords only.
 * To plug in an AI model later, call it from a server route and map its
 * structured result onto DialogAction; this function can stay as the fallback.
 */
export function respond(
  clinic: Clinic,
  appointments: Appointment[],
  previousState: DialogState,
  rawInput: string,
  now = new Date(),
): DialogResult {
  const input = rawInput.trim();
  if (!input) return { state: previousState, reply: "I didn't catch that. Could you say that again?" };
  if (previousState.step === 'ended') {
    return { state: previousState, reply: 'This call has ended. Start a new call if you need more help.' };
  }

  const t = norm(input);
  const todayKey = toDateKey(now);
  const forClinic = appointments.filter((appointment) => appointment.clinicId === clinic.id);
  const lastAction = previousState.lastAction;

  // "Start over" works at any point in a flow.
  if (previousState.step !== 'intent' && previousState.step !== 'anything_else' && /\b(start over|restart|start again)\b/.test(t)) {
    return {
      state: { step: 'intent', lastAction },
      reply: "No problem, let's start over. Would you like to book, reschedule, or cancel an appointment, or ask a question?",
    };
  }

  const serviceName = (serviceId?: string): string => getService(clinic, serviceId)?.name ?? 'appointment';
  const serviceDuration = (state: DialogState): number => getDuration(clinic, state.serviceId);
  const askService = (): string =>
    clinic.services.length > 0
      ? `Which service would you like? We offer ${formatList(clinic.services.map((service) => service.name))}.`
      : 'Which service would you like? Please call the clinic if you need help choosing.';
  const phoneForHelp = clinic.phone ? ` at ${formatPhone(clinic.phone)}` : '';

  function sampleSlots(slots: string[]): string[] {
    return slots.length > 6 ? slots.slice(0, 6) : slots;
  }

  function openingsReply(dateKey: string, slots: string[]): string {
    const tail = slots.length > 6 ? ', plus later times' : '';
    const label = formatDateLong(dateKey, false);
    if (slots.length === 1) return `We have an opening on ${label} at ${formatTime(slots[0])}. What time works best?`;
    return `We have openings on ${label} at ${formatList(sampleSlots(slots).map(formatTime))}${tail}. What time works best?`;
  }

  function nextOpenSentence(afterDateKey: string, duration: number, excludeId?: string): string {
    const next = getNextOpenDay(clinic, duration, forClinic, addDaysKey(afterDateKey, 1), {
      excludeAppointmentId: excludeId,
      now,
      maxDays: 60,
    });
    return next ? ` The next open day is ${formatDateLong(next.date, false)}.` : ` Please call the clinic${phoneForHelp} for the next available day.`;
  }

  function startManage(base: DialogState, intent: 'cancel' | 'reschedule'): DialogResult {
    return {
      state: { step: 'manage_phone', intent, lastAction: base.lastAction },
      reply:
        intent === 'cancel'
          ? 'I can help you cancel that appointment. What phone number did you use when you booked?'
          : 'I can help you move your appointment. What phone number did you use when you booked?',
    };
  }

  // ----- Booking: service, reason, name, phone -----------------------------

  function handleServiceStep(state: DialogState, raw: string, text: string, switching: boolean): DialogResult {
    const service = findService(clinic, raw, false);
    if (service) {
      if (switching) {
        const next: DialogState = { ...state, step: 'date', serviceId: service.id };
        delete next.date;
        delete next.time;
        return {
          state: next,
          reply: `Okay, let's switch to ${service.name}. What day would you like? You can say tomorrow, Friday, or a date like January 12.`,
        };
      }
      return {
        state: { ...state, step: 'reason', serviceId: service.id },
        reply: `Great, ${service.name}. What is the main reason for your visit?`,
      };
    }

    if (answerQuestion(clinic, raw, text) && /\b(what|which|list|do you offer|services)\b/.test(text)) {
      return { state: { ...state, step: 'service' }, reply: `${answerQuestion(clinic, raw, text)} ${askService()}` };
    }
    return {
      state: { ...state, step: 'service' },
      reply: `I didn't catch which service you meant. ${askService()}`,
    };
  }

  function handleReasonStep(state: DialogState, raw: string, text: string): DialogResult {
    const reason = raw.replace(/\s+/g, ' ').replace(/[.!?]+$/g, '').trim().slice(0, 160);
    if (reason.length < 2 || /^(yes|no|ok|okay|sure|thanks|thank you|hello|hi|hey)$/.test(text)) {
      return { state, reply: 'Please tell me briefly what the reason for your visit is.' };
    }
    return {
      state: { ...state, step: 'date', reason },
      reply: "Got it. What day would you like to come in? You can say tomorrow, Friday, or a date like January 12.",
    };
  }

  function handleNameStep(state: DialogState, raw: string): DialogResult {
    const name = parseName(raw);
    if (!name) {
      return { state, reply: "I didn't catch your name. Please tell me the name for the appointment." };
    }
    const firstName = name.split(/\s+/)[0].replace(/\./g, '');
    return {
      state: { ...state, step: 'phone', name },
      reply: `Thanks, ${firstName}. What's the best phone number to reach you?`,
    };
  }

  function handlePhoneStep(state: DialogState, raw: string): DialogResult {
    const phone = extractPhone(raw);
    if (!phone) {
      return { state, reply: "Please tell me a 10-digit phone number, like 555 123 4567. You can also type it below." };
    }
    const next: DialogState = { ...state, step: 'confirm', phone };
    return {
      state: next,
      reply: `Let me confirm: ${serviceName(next.serviceId)} for ${next.name}, on ${formatDateLong(next.date ?? todayKey, false)} at ${formatTime(next.time ?? '09:00')}. I have your phone as ${formatPhone(phone)}. Shall I book it?`,
    };
  }

  // ----- Scheduling: shared by booking and rescheduling --------------------

  function handleTimeChoice(state: DialogState, dateKey: string, time: string, mode: Mode): DialogResult {
    const duration = serviceDuration(state);
    const excludeId = mode === 'reschedule' ? state.appointmentId : undefined;
    const options = { excludeAppointmentId: excludeId, now };
    const dateField = mode === 'book' ? 'date' : 'pendingDate';
    const timeField = mode === 'book' ? 'time' : 'pendingTime';
    const timeStep = mode === 'book' ? 'time' : 'reschedule_time';
    const dateStep = mode === 'book' ? 'date' : 'reschedule_date';

    const slots = slotsForDate(clinic, dateKey, duration, forClinic, options);
    const check = validateBookingSlot(clinic, dateKey, time, duration, forClinic, options);

    if (check.ok) {
      const next: DialogState = { ...state, [dateField]: dateKey, [timeField]: time };
      if (mode === 'book') {
        if (next.name && next.phone) {
          // The caller changed the day or time at the confirmation step. Keep their details.
          next.step = 'confirm';
          return {
            state: next,
            reply: `Great, ${formatDateLong(dateKey, false)} at ${formatTime(time)} works. ${buildBookingConfirm(next)}`,
          };
        }
        next.step = 'name';
        return {
          state: next,
          reply: `Great, ${formatDateLong(dateKey, false)} at ${formatTime(time)} works. What name should I use for the booking?`,
        };
      }
      next.step = 'reschedule_confirm';
      return {
        state: next,
        reply: `I can move your appointment to ${formatDateLong(dateKey, false)} at ${formatTime(time)}. Shall I confirm?`,
      };
    }

    const next: DialogState = { ...state, [dateField]: dateKey, step: timeStep };
    delete next[timeField];
    const sample = sampleSlots(slots).map(formatTime);
    const sampleTail = slots.length > 6 ? ', plus later times' : '';

    if (check.reason === 'taken') {
      const nearest = closestSlots(slots, time, 2).map(formatTime);
      return {
        state: next,
        reply: `${formatTime(time)} is already booked.${nearest.length ? ` The closest openings are ${formatList(nearest)}.` : ''} What time works best?`,
      };
    }
    if (check.reason === 'not_grid') {
      const nearest = closestSlots(slots, time, 2).map(formatTime);
      return {
        state: next,
        reply: `Appointments start every ${clinic.slotMinutes} minutes.${nearest.length ? ` The closest openings are ${formatList(nearest)}.` : ''} What time works best?`,
      };
    }
    if (check.reason === 'outside_hours' || check.reason === 'closed') {
      const hours = describeDayHours(getDayHours(clinic, dateKey) ?? { open: false, start: '', end: '' });
      return {
        state: next,
        reply: `We're open ${hours} on ${formatDateLong(dateKey, false)}.${sample.length ? ` Available times are ${formatList(sample)}${sampleTail}.` : ''} What time works best?`,
      };
    }
    if (check.reason === 'past') {
      return {
        state: next,
        reply: `That time has already passed or is less than 30 minutes away.${sample.length ? ` Available times are ${formatList(sample)}${sampleTail}.` : ''} What time works best?`,
      };
    }
    // Date might have filled up, or the date is invalid.
    if (!slots.length) {
      const cleared: DialogState = { ...state, step: dateStep };
      delete cleared[dateField];
      delete cleared[timeField];
      return {
        state: cleared,
        reply: `There are no openings left on ${formatDateLong(dateKey, false)}.${nextOpenSentence(dateKey, duration, excludeId)} What day works for you?`,
      };
    }
    return {
      state: next,
      reply: `That time isn't available.${sample.length ? ` We have ${formatList(sample)}${sampleTail}.` : ''} What time works best?`,
    };
  }

  function handleDateStep(state: DialogState, raw: string, text: string, mode: Mode): DialogResult {
    const duration = serviceDuration(state);
    const excludeId = mode === 'reschedule' ? state.appointmentId : undefined;
    const options = { excludeAppointmentId: excludeId, now };
    const dateField = mode === 'book' ? 'date' : 'pendingDate';
    const timeField = mode === 'book' ? 'time' : 'pendingTime';
    const timeStep = mode === 'book' ? 'time' : 'reschedule_time';
    const dateStep = mode === 'book' ? 'date' : 'reschedule_date';

    if (isFirstAvailable(text)) {
      const next = getNextOpenDay(clinic, duration, forClinic, todayKey, { ...options, maxDays: 60 });
      if (!next) {
        return {
          state,
          reply: `I don't have any openings in the next 60 days. Please call the clinic${phoneForHelp} for help.`,
        };
      }
      const first = next.slots[0];
      const nextState: DialogState = { ...state, [dateField]: next.date, [timeField]: first };
      if (mode === 'book') {
        if (nextState.name && nextState.phone) {
          nextState.step = 'confirm';
          return {
            state: nextState,
            reply: `The soonest we have is ${formatDateLong(next.date, false)} at ${formatTime(first)}. ${buildBookingConfirm(nextState)}`,
          };
        }
        nextState.step = 'name';
        return {
          state: nextState,
          reply: `The soonest we have is ${formatDateLong(next.date, false)} at ${formatTime(first)}. What name should I use for the booking?`,
        };
      }
      nextState.step = 'reschedule_confirm';
      return {
        state: nextState,
        reply: `The soonest I can move it to is ${formatDateLong(next.date, false)} at ${formatTime(first)}. Shall I confirm?`,
      };
    }

    const dateKey = parseDateInput(raw, now);
    if (!dateKey) {
      return {
        state: { ...state, step: dateStep },
        reply: "Please tell me the day you'd like. You can say tomorrow, Friday, or a date like January 12.",
      };
    }
    if (dateKey < todayKey) {
      return { state: { ...state, step: dateStep }, reply: 'That date has already passed. Please choose today or a later day.' };
    }

    const day = getDayHours(clinic, dateKey);
    if (!day || !day.open) {
      return {
        state: { ...state, step: dateStep },
        reply: `We're closed on ${formatDateLong(dateKey, false)}.${nextOpenSentence(dateKey, duration, excludeId)} What day works for you?`,
      };
    }

    const slots = slotsForDate(clinic, dateKey, duration, forClinic, options);
    if (slots.length === 0) {
      return {
        state: { ...state, step: dateStep },
        reply: `We're fully booked on ${formatDateLong(dateKey, false)}.${nextOpenSentence(dateKey, duration, excludeId)} What day works for you?`,
      };
    }

    const time = parseTimeInput(raw);
    if (time) {
      return handleTimeChoice({ ...state, [dateField]: dateKey }, dateKey, time, mode);
    }

    const next: DialogState = { ...state, [dateField]: dateKey, step: timeStep };
    const period = parsePeriod(text);
    if (period) {
      const inPeriod = slotsInPeriod(slots, period);
      if (inPeriod.length > 0) {
        return {
          state: next,
          reply: `In the ${period} on ${formatDateLong(dateKey, false)}, we have ${formatList(inPeriod.map(formatTime))}. What time works best?`,
        };
      }
      return {
        state: next,
        reply: `We don't have any ${period} openings on ${formatDateLong(dateKey, false)}. We do have ${formatList(sampleSlots(slots).map(formatTime))}${slots.length > 6 ? ', plus later times' : ''}. What time works best?`,
      };
    }
    return { state: next, reply: openingsReply(dateKey, slots) };
  }

  function handleTimeStep(state: DialogState, raw: string, text: string, mode: Mode): DialogResult {
    const duration = serviceDuration(state);
    const excludeId = mode === 'reschedule' ? state.appointmentId : undefined;
    const options = { excludeAppointmentId: excludeId, now };
    const dateField = mode === 'book' ? 'date' : 'pendingDate';
    const timeField = mode === 'book' ? 'time' : 'pendingTime';
    const timeStep = mode === 'book' ? 'time' : 'reschedule_time';
    const dateStep = mode === 'book' ? 'date' : 'reschedule_date';

    let dateKey = state[dateField];
    if (!dateKey) return handleDateStep(state, raw, text, mode);

    let next: DialogState = { ...state, step: timeStep };

    // The caller may switch to a different day while choosing a time.
    const newDate = parseDateInput(raw, now);
    if (newDate && newDate !== dateKey) {
      if (newDate < todayKey) {
        return { state: next, reply: 'That date has already passed. Please choose today or a later day.' };
      }
      const newDay = getDayHours(clinic, newDate);
      const cleared: DialogState = { ...state, step: dateStep };
      delete cleared[dateField];
      delete cleared[timeField];
      if (!newDay || !newDay.open) {
        return {
          state: cleared,
          reply: `We're closed on ${formatDateLong(newDate, false)}.${nextOpenSentence(newDate, duration, excludeId)} What day works for you?`,
        };
      }
      const newSlots = slotsForDate(clinic, newDate, duration, forClinic, options);
      if (newSlots.length === 0) {
        return {
          state: cleared,
          reply: `We're fully booked on ${formatDateLong(newDate, false)}.${nextOpenSentence(newDate, duration, excludeId)} What day works for you?`,
        };
      }
      next = { ...state, [dateField]: newDate, step: timeStep };
      delete next[timeField];
      dateKey = newDate;
    }

    const slots = slotsForDate(clinic, dateKey, duration, forClinic, options);
    if (slots.length === 0) {
      const cleared: DialogState = { ...state, step: dateStep };
      delete cleared[dateField];
      delete cleared[timeField];
      return {
        state: cleared,
        reply: `There are no openings left on ${formatDateLong(dateKey, false)}.${nextOpenSentence(dateKey, duration, excludeId)} What day works for you?`,
      };
    }

    if (isFirstAvailable(text)) {
      return handleTimeChoice(next, dateKey, slots[0], mode);
    }

    const time = parseTimeInput(raw);
    if (time) return handleTimeChoice(next, dateKey, time, mode);

    const period = parsePeriod(text);
    if (period) {
      const inPeriod = slotsInPeriod(slots, period);
      if (inPeriod.length > 0) {
        return {
          state: next,
          reply: `On ${formatDateLong(dateKey, false)}, the ${period} openings are ${formatList(inPeriod.map(formatTime))}. What time works best?`,
        };
      }
      return {
        state: next,
        reply: `There are no ${period} openings on ${formatDateLong(dateKey, false)}. We have ${formatList(sampleSlots(slots).map(formatTime))}${slots.length > 6 ? ', plus later times' : ''}. What time works best?`,
      };
    }

    // If they just named another day, list that day's openings.
    if (newDate && newDate !== state[dateField]) {
      return { state: next, reply: openingsReply(dateKey, slots) };
    }
    return {
      state: next,
      reply: `Please tell me a time, like 10:00 AM or 2:30 PM. On ${formatDateLong(dateKey, false)} we have ${formatList(sampleSlots(slots).map(formatTime))}${slots.length > 6 ? ', plus later times' : ''}.`,
    };
  }

  // ----- Confirmation and changes ------------------------------------------

  function handleBookConfirm(state: DialogState, raw: string, text: string): DialogResult {
    if (isYes(text)) {
      if (!state.serviceId || !state.date || !state.time || !state.name || !state.phone) {
        return { state: { step: 'intent', lastAction }, reply: 'Something was missing from the booking. Let me help you start again. Which service would you like?' };
      }
      const duration = getDuration(clinic, state.serviceId);
      const check = validateBookingSlot(clinic, state.date, state.time, duration, forClinic, { now });
      if (!check.ok) {
        return handleTimeChoice({ ...state, step: 'time' }, state.date, state.time, 'book');
      }
      const bookService = serviceName(state.serviceId);
      const dateLabel = formatDateLong(state.date, false);
      const timeLabel = formatTime(state.time);
      return {
        state: { step: 'anything_else', lastAction: 'booked', name: state.name, phone: state.phone },
        reply: `You're all set, ${state.name}. You're booked for ${bookService} on ${dateLabel} at ${timeLabel}.${clinic.address ? ` We're at ${clinic.address}.` : ''} Is there anything else I can help you with?`,
        action: {
          type: 'book',
          serviceId: state.serviceId,
          date: state.date,
          time: state.time,
          patientName: state.name,
          patientPhone: state.phone,
          reason: state.reason?.trim() || 'General visit',
        },
        outcome: 'booked',
      };
    }

    if (isNo(text) || /\b(change|different|instead|actually|another|move|switch)\b/.test(text) || parseDateInput(raw, now) || parseTimeInput(raw)) {
      return handleChange({ ...state, step: 'change' }, raw, text);
    }
    return {
      state,
      reply: `Please answer yes or no. ${buildBookingConfirm(state)}`,
    };
  }

  function buildBookingConfirm(state: DialogState): string {
    return `Let me confirm: ${serviceName(state.serviceId)} for ${state.name}, on ${formatDateLong(state.date ?? todayKey, false)} at ${formatTime(state.time ?? '09:00')}. I have your phone as ${formatPhone(state.phone ?? '')}. Shall I book it?`;
  }

  function handleChange(state: DialogState, raw: string, text: string): DialogResult {
    const date = parseDateInput(raw, now);
    const time = parseTimeInput(raw);
    const wantsName = /\b(name)\b/.test(text);
    const wantsPhone = /\b(phone|number)\b/.test(text);
    const wantsService = /\b(service|treatment|appointment type)\b/.test(text);

    if (wantsName && !date && !time) {
      return { state: { ...state, step: 'name' }, reply: 'No problem. What name should I use instead?' };
    }
    if (wantsPhone && !time) {
      return { state: { ...state, step: 'phone' }, reply: 'No problem. What phone number should I use instead?' };
    }
    if (wantsService) {
      return handleServiceStep({ ...state, step: 'service' }, raw, text, true);
    }
    if (date) return handleDateStep({ ...state, step: 'date' }, raw, text, 'book');
    if (time) return handleTimeStep({ ...state, step: 'time' }, raw, text, 'book');
    if (/\b(day|date)\b/.test(text)) {
      return { state: { ...state, step: 'date' }, reply: "No problem. What day would you like instead? You can say tomorrow, Friday, or a date like January 12." };
    }
    if (/\b(time)\b/.test(text)) {
      return { state: { ...state, step: 'time' }, reply: `No problem. What time would you like on ${formatDateLong(state.date ?? todayKey, false)}?` };
    }
    const maybeService = findService(clinic, raw, false);
    if (maybeService) return handleServiceStep({ ...state, step: 'service' }, raw, text, true);
    return { state, reply: 'What would you like to change: the service, day, time, name, or phone number?' };
  }

  function handleRescheduleChange(state: DialogState, raw: string, text: string): DialogResult {
    const date = parseDateInput(raw, now);
    const time = parseTimeInput(raw);
    if (/\b(keep|leave it|as is|never mind|nevermind|no change|dont change|do not change)\b/.test(text) || (isNo(text) && !date && !time)) {
      return {
        state: { step: 'anything_else', lastAction, name: state.name, phone: state.phone },
        reply: `Okay, I'll keep your ${serviceName(state.serviceId)} appointment where it is. Is there anything else I can help you with?`,
      };
    }
    if (date) return handleDateStep({ ...state, step: 'reschedule_date' }, raw, text, 'reschedule');
    if (time) return handleTimeStep({ ...state, step: 'reschedule_time' }, raw, text, 'reschedule');
    if (/\b(day|date)\b/.test(text)) return { state: { ...state, step: 'reschedule_date' }, reply: 'What new day would you like?' };
    if (/\b(time)\b/.test(text)) {
      return { state: { ...state, step: 'reschedule_time' }, reply: `What new time would you like on ${formatDateLong(state.pendingDate ?? todayKey, false)}?` };
    }
    return { state, reply: 'Please tell me the new day and time you would like, or say "keep it" to leave the appointment as it is.' };
  }

  function handleRescheduleConfirm(state: DialogState, raw: string, text: string): DialogResult {
    if (isYes(text)) {
      if (!state.appointmentId || !state.pendingDate || !state.pendingTime) {
        return { state: { step: 'intent', lastAction }, reply: "I lost track of that appointment. Let's start again. What phone number did you use when you booked?" };
      }
      const duration = serviceDuration(state);
      const check = validateBookingSlot(clinic, state.pendingDate, state.pendingTime, duration, forClinic, {
        excludeAppointmentId: state.appointmentId,
        now,
      });
      if (!check.ok) {
        return handleTimeChoice({ ...state, step: 'reschedule_time' }, state.pendingDate, state.pendingTime, 'reschedule');
      }
      const label = `${formatDateLong(state.pendingDate, false)} at ${formatTime(state.pendingTime)}`;
      return {
        state: { step: 'anything_else', lastAction: 'rescheduled', name: state.name, phone: state.phone },
        reply: `Done. Your ${serviceName(state.serviceId)} appointment is now on ${label}. Is there anything else I can help you with?`,
        action: { type: 'reschedule', appointmentId: state.appointmentId, date: state.pendingDate, time: state.pendingTime },
        outcome: 'rescheduled',
      };
    }

    if (isNo(text) || /\b(change|different|instead|actually|another|move)\b/.test(text) || parseDateInput(raw, now) || parseTimeInput(raw)) {
      return handleRescheduleChange({ ...state, step: 'reschedule_change' }, raw, text);
    }
    return {
      state,
      reply: `Please answer yes or no. I can move your appointment to ${formatDateLong(state.pendingDate ?? todayKey, false)} at ${formatTime(state.pendingTime ?? '09:00')}. Shall I confirm?`,
    };
  }

  // ----- Reschedule / cancel lookup ----------------------------------------

  function chooseManaged(state: DialogState, appointment: Appointment): DialogResult {
    const next: DialogState = {
      ...state,
      intent: state.intent === 'cancel' ? 'cancel' : 'reschedule',
      appointmentId: appointment.id,
      serviceId: appointment.serviceId,
      name: appointment.patientName,
      phone: appointment.patientPhone,
      reason: appointment.reason,
    };
    const label = `${appointment.serviceName} appointment on ${formatDateLong(appointment.date, false)} at ${formatTime(appointment.time)}`;
    if (next.intent === 'cancel') {
      next.step = 'cancel_confirm';
      return { state: next, reply: `I found your ${label}. Do you want me to cancel it?` };
    }
    next.step = 'reschedule_date';
    delete next.pendingDate;
    delete next.pendingTime;
    return { state: next, reply: `I found your ${label}. What new day would you like?` };
  }

  function findManagedForPhone(phone: string): Appointment[] {
    return forClinic
      .filter((appointment) => appointment.patientPhone === phone && appointment.status !== 'cancelled' && appointment.date >= todayKey)
      .sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`));
  }

  function handleManagePhone(state: DialogState, raw: string, text: string): DialogResult {
    const intent: 'cancel' | 'reschedule' = state.intent === 'cancel' ? 'cancel' : 'reschedule';
    const phone = extractPhone(raw);
    if (!phone) {
      if (/\b(book|new appointment|make an appointment|schedule)\b/.test(text) && !/\b(cancel|reschedule|change|move)\b/.test(text)) {
        return handleIntent({ step: 'intent', lastAction }, raw, text);
      }
      return {
        state: { ...state, step: 'manage_phone' },
        reply: 'Please tell me the 10-digit phone number you used for the appointment, like 555 123 4567.',
      };
    }

    const matches = findManagedForPhone(phone);
    if (matches.length === 0) {
      return {
        state: { ...state, step: 'manage_phone' },
        reply: `I couldn't find an upcoming appointment with that phone number. Please check the number and try again, or say "book" to make a new appointment.`,
      };
    }
    if (matches.length === 1) return chooseManaged(state, matches[0]);

    const list = matches
      .map((appointment, index) => `${index + 1}) ${appointment.serviceName} on ${formatDateLong(appointment.date, false)} at ${formatTime(appointment.time)}`)
      .join('. ');
    return {
      state: { ...state, step: 'manage_pick', manageIds: matches.map((appointment) => appointment.id) },
      reply: `I found ${matches.length} upcoming appointments with that number. ${list}. Which one would you like to ${intent === 'cancel' ? 'cancel' : 'change'}?`,
    };
  }

  function handleManagePick(state: DialogState, raw: string, text: string): DialogResult {
    const matches = (state.manageIds ?? [])
      .map((id) => forClinic.find((appointment) => appointment.id === id))
      .filter((appointment): appointment is Appointment => Boolean(appointment));
    if (matches.length === 0) {
      return { state: { ...state, step: 'manage_phone', manageIds: undefined }, reply: 'Please tell me the phone number you used when you booked.' };
    }

    let chosen: Appointment | undefined;
    const lower = norm(raw);
    const date = parseDateInput(raw, now);
    if (date) chosen = matches.find((appointment) => appointment.date === date);
    if (!chosen) {
      const service = findService(clinic, raw, false);
      if (service) chosen = matches.find((appointment) => appointment.serviceId === service.id);
    }
    if (!chosen) {
      // Pick the ordinal that appears first: "the second one" must beat the "one" inside it.
      const ordinals: [RegExp, number][] = [
        [/\b(first|1|one|earliest|soonest)\b/, 0],
        [/\b(second|2|two|later|last)\b/, 1],
        [/\b(third|3|three)\b/, 2],
        [/\b(fourth|4|four)\b/, 3],
      ];
      let best: { index: number; order: number } | null = null;
      for (const [pattern, order] of ordinals) {
        const match = pattern.exec(lower);
        if (!match || !matches[order]) continue;
        if (!best || match.index < best.index || (match.index === best.index && order < best.order)) {
          best = { index: match.index, order };
        }
      }
      if (best) chosen = matches[best.order];
    }
    if (!chosen) {
      return { state, reply: 'Please tell me which appointment you mean: the first, the second, or the third.' };
    }
    return chooseManaged(state, chosen);
  }

  function handleCancelConfirm(state: DialogState, text: string): DialogResult {
    if (isYes(text)) {
      const appointment = forClinic.find((item) => item.id === state.appointmentId);
      if (!appointment) {
        return { state: { step: 'anything_else', lastAction, name: state.name, phone: state.phone }, reply: "I couldn't find that appointment anymore, so nothing was changed. Is there anything else I can help you with?" };
      }
      return {
        state: { step: 'anything_else', lastAction: 'cancelled', name: state.name, phone: state.phone },
        reply: `Your ${appointment.serviceName} appointment on ${formatDateLong(appointment.date, false)} at ${formatTime(appointment.time)} is cancelled. Is there anything else I can help you with?`,
        action: { type: 'cancel', appointmentId: appointment.id },
        outcome: 'cancelled',
      };
    }
    if (isNo(text)) {
      return {
        state: { step: 'anything_else', lastAction, name: state.name, phone: state.phone },
        reply: "Okay, I'll keep your appointment. Is there anything else I can help you with?",
      };
    }
    return { state, reply: 'Please answer yes or no. Do you want me to cancel this appointment?' };
  }

  // ----- Entry point and "anything else?" -----------------------------------

  function handleIntent(base: DialogState, raw: string, text: string): DialogResult {
    if (/^(hi|hello|hey|hi there|hello there|hey there|good morning|good afternoon|good evening)$/.test(text)) {
      return {
        state: { ...base, step: 'intent' },
        reply: 'Hello! How can I help you today? You can book, reschedule, or cancel an appointment, or ask a question.',
      };
    }

    const wantsCancel =
      /\b(cancel|cancelled|call off)\b/.test(text) ||
      /\b(cant make it|cannot make it|wont make it|unable to make it|not able to make it|need to drop)\b/.test(text);
    const wantsReschedule =
      /\b(reschedule|re schedule|move (?:my |the |an )?appointment|change (?:my |the |an )?(?:appointment|booking|time|date)|different (?:day|time)|postpone|push (?:my |the )?appointment)\b/.test(text);

    if (wantsCancel && wantsReschedule) {
      return { state: { ...base, step: 'intent' }, reply: 'I can help with that. Would you like to reschedule or cancel the appointment?' };
    }
    if (wantsCancel) return startManage(base, 'cancel');
    if (wantsReschedule) return startManage(base, 'reschedule');

    const strongBook = /\b(book|booking|schedule|appointment|appointments|reserve)\b/.test(text);
    const service = findService(clinic, raw, true);
    const answer = answerQuestion(clinic, raw, text);
    const asks = isQuestionLike(raw, text);

    // Answer questions first unless the caller clearly wants to book.
    if (answer && (asks || !strongBook)) {
      return {
        state: { step: 'anything_else', lastAction },
        reply: `${answer} Is there anything else I can help you with?`,
      };
    }

    const softBook =
      /\b(available|availability|opening|openings|slot|slots|visit|consultation|see someone|come in|checkup|check up|cleaning|vaccination|physical|follow up)\b/.test(text) ||
      Boolean(service);

    if (strongBook || softBook) {
      const next: DialogState = { step: 'service', intent: 'book', lastAction };
      if (service) {
        next.step = 'reason';
        next.serviceId = service.id;
        return { state: next, reply: `Great, ${service.name}. What is the main reason for your visit?` };
      }
      return { state: next, reply: askService() };
    }

    if (answer) {
      return {
        state: { step: 'anything_else', lastAction },
        reply: `${answer} Is there anything else I can help you with?`,
      };
    }

    if (asks) {
      return {
        state: { ...base, step: 'intent' },
        reply: `I can help with appointments, hours, location, services, and prices. For anything else, please call the clinic${phoneForHelp}. What would you like to do?`,
      };
    }

    return {
      state: { ...base, step: 'intent' },
      reply: 'I can help you book, reschedule, or cancel an appointment, or answer questions about our hours, location, and services. What would you like to do?',
    };
  }

  function handleAnythingElse(state: DialogState, raw: string, text: string): DialogResult {
    const fresh: DialogState = { step: 'intent', lastAction: state.lastAction };
    const looksLikeRequest =
      /\b(book|booking|schedule|appointment|reschedule|move|cancel|change|hours|open|opens|close|closes|where|located|address|price|prices|cost|how much|services|offer|phone number|available|availability|opening|openings|slot|slots|cleaning|checkup|check up|vaccination|physical|follow up|visit|consultation|question)\b/.test(text);

    if (looksLikeRequest) return handleIntent(fresh, raw, text);

    if (isEndPhrase(text)) {
      return {
        state: { step: 'ended', lastAction: state.lastAction, name: state.name, phone: state.phone },
        reply: `Thank you for calling ${clinic.name}. Have a great day!`,
        ended: true,
      };
    }

    if (isYes(text)) {
      return { state: fresh, reply: 'Sure. Would you like to book, reschedule, or cancel an appointment, or ask a question?' };
    }

    return handleIntent(fresh, raw, text);
  }

  // ----- Main switch --------------------------------------------------------

  switch (previousState.step) {
    case 'intent':
      return handleIntent(previousState, input, t);

    case 'service':
      return handleServiceStep(previousState, input, t, false);

    case 'reason':
      return handleReasonStep(previousState, input, t);

    case 'date':
      return handleDateStep(previousState, input, t, 'book');

    case 'time':
      return handleTimeStep(previousState, input, t, 'book');

    case 'name':
      return handleNameStep(previousState, input);

    case 'phone':
      return handlePhoneStep(previousState, input);

    case 'confirm':
      return handleBookConfirm(previousState, input, t);

    case 'change':
      return handleChange(previousState, input, t);

    case 'manage_phone':
      return handleManagePhone(previousState, input, t);

    case 'manage_pick':
      return handleManagePick(previousState, input, t);

    case 'cancel_confirm':
      return handleCancelConfirm(previousState, t);

    case 'reschedule_date':
      return handleDateStep(previousState, input, t, 'reschedule');

    case 'reschedule_time':
      return handleTimeStep(previousState, input, t, 'reschedule');

    case 'reschedule_confirm':
      return handleRescheduleConfirm(previousState, input, t);

    case 'reschedule_change':
      return handleRescheduleChange(previousState, input, t);

    case 'anything_else':
      return handleAnythingElse(previousState, input, t);

    default:
      return { state: previousState, reply: 'This call has ended. Start a new call if you need more help.' };
  }
}
