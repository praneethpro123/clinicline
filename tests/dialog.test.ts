import test from 'node:test';
import assert from 'node:assert/strict';
import {
  initialDialogState,
  parseDateInput,
  parseTimeInput,
  respond,
  type DialogAction,
  type DialogState,
} from '../lib/dialog';
import {
  closestSlots,
  getNextOpenDay,
  slotsForDate,
  validateBookingSlot,
} from '../lib/availability';
import { createSeedData } from '../lib/seed';
import type { Appointment, CallOutcome, Clinic, Hours, Service, Weekday } from '../lib/types';

// Monday, January 5, 2026, 8:00 AM local time.
const NOW = new Date(2026, 0, 5, 8, 0, 0, 0);
const TODAY = '2026-01-05';
const TOMORROW = '2026-01-06';

function makeHours(openDays: Partial<Record<Weekday, [string, string]>>): Hours {
  const result = {} as Hours;
  for (const day of [0, 1, 2, 3, 4, 5, 6] as Weekday[]) {
    const spec = openDays[day];
    result[day] = spec ? { open: true, start: spec[0], end: spec[1] } : { open: false, start: '09:00', end: '17:00' };
  }
  return result;
}

const services: Service[] = [
  { id: 'general', name: 'General consultation', durationMin: 30, price: '$100' },
  { id: 'cleaning', name: 'Dental check-up and cleaning', durationMin: 45, price: '$120' },
  { id: 'vaccine', name: 'Vaccination', durationMin: 15, price: '$40' },
];

const clinic: Clinic = {
  id: 'clinic-test',
  name: 'Test Clinic',
  phone: '5550100000',
  address: '123 Main Street, Springfield',
  greeting: 'Hello! You have reached Test Clinic. How can I help you today?',
  slotMinutes: 30,
  hours: makeHours({
    1: ['09:00', '17:00'],
    2: ['09:00', '17:00'],
    3: ['09:00', '17:00'],
    4: ['09:00', '17:00'],
    5: ['09:00', '17:00'],
    6: ['10:00', '14:00'],
  }),
  services,
  createdAt: NOW.toISOString(),
  updatedAt: NOW.toISOString(),
};

function makeAppointment(overrides: Partial<Appointment> & Pick<Appointment, 'id' | 'date' | 'time'>): Appointment {
  const service = services.find((item) => item.id === (overrides.serviceId ?? 'general')) ?? services[0];
  return {
    clinicId: clinic.id,
    patientName: 'Existing Patient',
    patientPhone: '5550102202',
    serviceId: service.id,
    serviceName: service.name,
    reason: 'Existing reason',
    durationMin: service.durationMin,
    status: 'confirmed',
    source: 'text',
    createdAt: NOW.toISOString(),
    updatedAt: NOW.toISOString(),
    ...overrides,
  };
}

interface RunOptions {
  appointments?: Appointment[];
  now?: Date;
}

interface RunResult {
  state: DialogState;
  replies: string[];
  actions: DialogAction[];
  outcome?: CallOutcome;
  ended: boolean;
  appointments: Appointment[];
}

/** Run a typed conversation and apply booking actions the same way the app does. */
function runScript(steps: string[], options: RunOptions = {}): RunResult {
  const now = options.now ?? NOW;
  let state: DialogState = initialDialogState;
  const appointments = (options.appointments ?? []).map((appointment) => ({ ...appointment }));
  const replies: string[] = [];
  const actions: DialogAction[] = [];
  let outcome: CallOutcome | undefined;
  let ended = false;

  steps.forEach((step, index) => {
    const result = respond(clinic, appointments, state, step, now);
    state = result.state;
    replies.push(result.reply);
    if (result.outcome) outcome = result.outcome;
    if (result.ended) ended = true;

    const action = result.action;
    if (action) {
      actions.push(action);
      const stamp = new Date(now.getTime() + (index + 1) * 60_000).toISOString();
      if (action.type === 'book') {
        const service = services.find((item) => item.id === action.serviceId);
        assert.ok(service, 'booked service must exist');
        const check = validateBookingSlot(clinic, action.date, action.time, service.durationMin, appointments, { now });
        assert.equal(check.ok, true, `test booking action must be valid (${check.ok ? '' : check.reason})`);
        appointments.push(
          makeAppointment({
            id: `apt-${appointments.length + 1}`,
            patientName: action.patientName,
            patientPhone: action.patientPhone,
            serviceId: service.id,
            serviceName: service.name,
            reason: action.reason,
            date: action.date,
            time: action.time,
            durationMin: service.durationMin,
            status: 'confirmed',
            source: 'text',
            createdAt: stamp,
            updatedAt: stamp,
          }),
        );
      } else if (action.type === 'reschedule') {
        let found = false;
        for (const appointment of appointments) {
          if (appointment.id !== action.appointmentId) continue;
          found = true;
          const check = validateBookingSlot(clinic, action.date, action.time, appointment.durationMin, appointments, {
            now,
            excludeAppointmentId: appointment.id,
          });
          assert.equal(check.ok, true, `test reschedule action must be valid (${check.ok ? '' : check.reason})`);
          appointment.date = action.date;
          appointment.time = action.time;
          appointment.status = 'rescheduled';
          appointment.updatedAt = stamp;
        }
        assert.ok(found, 'rescheduled appointment must exist');
      } else {
        const appointment = appointments.find((item) => item.id === action.appointmentId);
        assert.ok(appointment, 'cancelled appointment must exist');
        appointment.status = 'cancelled';
        appointment.updatedAt = stamp;
      }
    }
  });

  return { state, replies, actions, outcome, ended, appointments };
}

// ---------------------------------------------------------------------------
// Date and time parsing
// ---------------------------------------------------------------------------

test('date parser handles common caller phrases', () => {
  assert.equal(parseDateInput('tomorrow', NOW), TOMORROW);
  assert.equal(parseDateInput('today', NOW), TODAY);
  assert.equal(parseDateInput('Friday', NOW), '2026-01-09');
  assert.equal(parseDateInput('this Friday at 2 pm', NOW), '2026-01-09');
  assert.equal(parseDateInput('next Monday', NOW), '2026-01-12');
  assert.equal(parseDateInput('Monday', NOW), '2026-01-12');
  assert.equal(parseDateInput('January 20', NOW), '2026-01-20');
  assert.equal(parseDateInput('Jan 20th, 2027', NOW), '2027-01-20');
  assert.equal(parseDateInput('20 January', NOW), '2026-01-20');
  assert.equal(parseDateInput('2027-02-03', NOW), '2027-02-03');
  assert.equal(parseDateInput('12/25', NOW), '2026-12-25');
  assert.equal(parseDateInput('the 10th', NOW), '2026-01-10');
  assert.equal(parseDateInput('the 2nd', NOW), '2026-02-02');
  assert.equal(parseDateInput('in a while', NOW), null);
  assert.equal(parseDateInput('February 30', NOW), null);
});

test('time parser handles common caller phrases', () => {
  assert.equal(parseTimeInput('2 pm'), '14:00');
  assert.equal(parseTimeInput('2:30 PM'), '14:30');
  assert.equal(parseTimeInput('10 am'), '10:00');
  assert.equal(parseTimeInput('10:30am'), '10:30');
  assert.equal(parseTimeInput('noon'), '12:00');
  assert.equal(parseTimeInput('14:15'), '14:15');
  assert.equal(parseTimeInput('at 3'), '15:00');
  assert.equal(parseTimeInput('tomorrow at 2'), '14:00');
  assert.equal(parseTimeInput('7'), '07:00');
  assert.equal(parseTimeInput('10'), '10:00');
  assert.equal(parseTimeInput('2'), '14:00');
  assert.equal(parseTimeInput('at 12'), '12:00');
  assert.equal(parseTimeInput('whenever'), null);
});

// ---------------------------------------------------------------------------
// Availability
// ---------------------------------------------------------------------------

test('availability uses opening hours, slot length and service duration', () => {
  const generalSlots = slotsForDate(clinic, TODAY, 30, [], { now: NOW });
  assert.equal(generalSlots[0], '09:00');
  assert.equal(generalSlots[generalSlots.length - 1], '16:30');
  assert.equal(generalSlots.length, 16);

  const cleaningSlots = slotsForDate(clinic, TODAY, 45, [], { now: NOW });
  assert.equal(cleaningSlots[cleaningSlots.length - 1], '16:00');
  assert.ok(!cleaningSlots.includes('16:30'), 'a 45-minute service cannot start at 16:30 when the clinic closes at 17:00');

  assert.deepEqual(slotsForDate(clinic, '2026-01-11', 30, [], { now: NOW }), [], 'Sunday is closed');
  assert.deepEqual(slotsForDate(clinic, '2026-01-04', 30, [], { now: NOW }), [], 'past dates cannot be booked');
});

test('today needs a 30-minute lead time', () => {
  const lateMorning = new Date(2026, 0, 5, 10, 10, 0);
  const slots = slotsForDate(clinic, TODAY, 30, [], { now: lateMorning });
  assert.equal(slots[0], '11:00');
  assert.equal(validateBookingSlot(clinic, TODAY, '10:30', 30, [], { now: lateMorning }).ok, false);
  assert.equal(validateBookingSlot(clinic, TODAY, '11:00', 30, [], { now: lateMorning }).ok, true);
});

test('busy appointments block every slot they overlap', () => {
  const existing = [makeAppointment({ id: 'existing', date: TOMORROW, time: '10:00', durationMin: 30, serviceId: 'general' })];
  const cleaningSlots = slotsForDate(clinic, TOMORROW, 45, existing, { now: NOW });
  assert.ok(!cleaningSlots.includes('09:30'), '09:30 to 10:15 overlaps the 10:00 appointment');
  assert.ok(!cleaningSlots.includes('10:00'), '10:00 is taken');
  assert.ok(cleaningSlots.includes('10:30'), '10:30 starts exactly when the existing appointment ends');
  assert.ok(cleaningSlots.includes('09:00'), '09:00 ends before the existing appointment');
});

test('slot validation gives clear reasons', () => {
  const existing = [makeAppointment({ id: 'existing', date: TOMORROW, time: '10:00', durationMin: 30 })];
  assert.deepEqual(validateBookingSlot(clinic, '2026-01-11', '10:00', 30, existing, { now: NOW }), { ok: false, reason: 'closed' });
  assert.deepEqual(validateBookingSlot(clinic, TOMORROW, '10:15', 30, existing, { now: NOW }), { ok: false, reason: 'not_grid' });
  assert.deepEqual(validateBookingSlot(clinic, TOMORROW, '17:00', 30, existing, { now: NOW }), { ok: false, reason: 'outside_hours' });
  assert.deepEqual(validateBookingSlot(clinic, TOMORROW, '10:00', 30, existing, { now: NOW }), { ok: false, reason: 'taken' });
  assert.deepEqual(validateBookingSlot(clinic, TOMORROW, '11:00', 30, existing, { now: NOW }), { ok: true });
  assert.deepEqual(
    validateBookingSlot(clinic, TOMORROW, '10:00', 30, existing, { now: NOW, excludeAppointmentId: 'existing' }),
    { ok: true },
    'an appointment can be rescheduled into its own slot',
  );
  assert.deepEqual(validateBookingSlot(clinic, '2026-01-04', '10:00', 30, [], { now: NOW }), { ok: false, reason: 'past' });
});

test('next open day skips closed and fully booked days', () => {
  // Saturday Jan 10 has 10:00 and 14:00 hours. Block every 30-minute slot for a 30-minute service.
  const busy: Appointment[] = [];
  for (let minutes = 10 * 60; minutes + 30 <= 14 * 60; minutes += 30) {
    const time = `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
    busy.push(makeAppointment({ id: `busy-${minutes}`, date: '2026-01-10', time, durationMin: 30 }));
  }
  const next = getNextOpenDay(clinic, 30, busy, '2026-01-10', { now: NOW });
  assert.ok(next);
  assert.equal(next?.date, '2026-01-12', 'next open day after a full Saturday is Monday');
  assert.ok(closestSlots(['09:00', '09:30', '10:30'], '10:20', 2).includes('10:30'));
});

// ---------------------------------------------------------------------------
// Booking flow
// ---------------------------------------------------------------------------

test('full booking by text: book, answer a question, then end the call', () => {
  const run = runScript([
    "I'd like to book an appointment.",
    'General consultation.',
    'I have had a headache for three days.',
    'Tomorrow at 2 pm.',
    'My name is Maria Lopez.',
    '555 010 1101',
    'Yes, please.',
    'What are your hours?',
    "No, that's all.",
  ]);

  assert.match(run.replies[0], /Which service would you like\?/);
  assert.match(run.replies[1], /main reason for your visit/);
  assert.match(run.replies[2], /What day would you like/);
  assert.match(run.replies[3], /Great, Tuesday, January 6 at 2:00 PM works/);
  assert.match(run.replies[4], /What's the best phone number/);
  assert.match(run.replies[5], /Let me confirm: General consultation for Maria Lopez/);
  assert.match(run.replies[6], /You're all set, Maria Lopez/);
  assert.match(run.replies[7], /Monday through Friday, 9:00 AM to 5:00 PM/);
  assert.match(run.replies[7], /Saturday, 10:00 AM to 2:00 PM/);
  assert.match(run.replies[8], /Thank you for calling Test Clinic/);

  assert.equal(run.actions.length, 1);
  assert.deepEqual(run.actions[0], {
    type: 'book',
    serviceId: 'general',
    date: TOMORROW,
    time: '14:00',
    patientName: 'Maria Lopez',
    patientPhone: '5550101101',
    reason: 'I have had a headache for three days',
  });
  assert.equal(run.outcome, 'booked');
  assert.equal(run.ended, true);
  assert.equal(run.appointments.length, 1);
  assert.equal(run.appointments[0].status, 'confirmed');
  assert.equal(run.appointments[0].time, '14:00');
});

test('closed day is refused, then first available books the cleaning with a spoken phone number', () => {
  const run = runScript([
    'book',
    'I need a cleaning',
    'Routine cleaning and a small toothache',
    'Sunday',
    'first available',
    'Priya Shah',
    'five five five zero one zero four four zero four',
    'yes',
  ]);

  assert.match(run.replies[0], /Which service would you like/);
  assert.match(run.replies[1], /Dental check-up and cleaning/);
  assert.match(run.replies[3], /We're closed on Sunday, January 11/);
  assert.match(run.replies[4], /The soonest we have is Monday, January 5 at 9:00 AM/);
  assert.match(run.replies[5], /Thanks, Priya/);
  assert.match(run.replies[6], /\(555\) 010-4404/);
  assert.match(run.replies[7], /You're all set, Priya Shah/);

  assert.equal(run.actions.length, 1);
  assert.equal(run.actions[0].type, 'book');
  if (run.actions[0].type === 'book') {
    assert.equal(run.actions[0].serviceId, 'cleaning');
    assert.equal(run.actions[0].date, TODAY);
    assert.equal(run.actions[0].time, '09:00');
    assert.equal(run.actions[0].patientPhone, '5550104404');
  }
  assert.equal(run.appointments[0].durationMin, 45);
});

test('taken and off-grid times get helpful replies without losing the date', () => {
  const existing = [makeAppointment({ id: 'existing', date: TOMORROW, time: '10:00', durationMin: 30 })];
  const run = runScript(
    ['book', 'general consultation', 'annual check', 'tomorrow at 10 am', '10:10', '10:30', 'Alex Morgan', '5550109999', 'yes'],
    { appointments: existing },
  );

  assert.match(run.replies[3], /10:00 AM is already booked/);
  assert.match(run.replies[3], /closest openings/);
  assert.match(run.replies[4], /Appointments start every 30 minutes/);
  assert.match(run.replies[5], /Great, Tuesday, January 6 at 10:30 AM works/);
  assert.equal(run.actions.length, 1);
  if (run.actions[0].type === 'book') {
    assert.equal(run.actions[0].date, TOMORROW);
    assert.equal(run.actions[0].time, '10:30');
  }
});

test('caller can change the time at the confirmation step', () => {
  const run = runScript([
    'book a general consultation',
    'sore knee',
    'tomorrow at 9 am',
    'Sam Lee',
    '555 010 7777',
    'No, change the time to 3 pm',
    'yes',
  ]);

  assert.match(run.replies[5], /Great, Tuesday, January 6 at 3:00 PM works/);
  assert.match(run.replies[6], /You're all set, Sam Lee/);
  assert.equal(run.actions.length, 1);
  if (run.actions[0].type === 'book') {
    assert.equal(run.actions[0].time, '15:00');
  }
});

// ---------------------------------------------------------------------------
// Reschedule and cancel
// ---------------------------------------------------------------------------

const existingForManage = [
  makeAppointment({
    id: 'apt-existing',
    patientName: 'James Carter',
    patientPhone: '5550102202',
    serviceId: 'general',
    date: '2026-01-07',
    time: '11:00',
  }),
];

test('reschedule finds the appointment by phone and moves it to a free slot', () => {
  const run = runScript(
    [
      'I need to reschedule my appointment.',
      '555 010 2202',
      'Thursday at 11 am',
      'yes',
      "No, that's all.",
    ],
    { appointments: existingForManage },
  );

  assert.match(run.replies[0], /What phone number did you use/);
  assert.match(run.replies[1], /I found your General consultation appointment on Wednesday, January 7 at 11:00 AM/);
  assert.match(run.replies[2], /I can move your appointment to Thursday, January 8 at 11:00 AM/);
  assert.match(run.replies[3], /Done\. Your General consultation appointment is now on Thursday, January 8 at 11:00 AM/);
  assert.match(run.replies[4], /Have a great day/);

  assert.equal(run.actions.length, 1);
  assert.deepEqual(run.actions[0], { type: 'reschedule', appointmentId: 'apt-existing', date: '2026-01-08', time: '11:00' });
  assert.equal(run.outcome, 'rescheduled');
  assert.equal(run.appointments[0].status, 'rescheduled');
  assert.equal(run.appointments[0].date, '2026-01-08');
});

test('reschedule can keep the same slot, then refuses a taken slot', () => {
  const appointments = [
    ...existingForManage,
    makeAppointment({ id: 'other', date: '2026-01-08', time: '15:00', durationMin: 30, patientPhone: '5550105555' }),
  ];
  const sameSlot = runScript(['reschedule my appointment', '5550102202', 'Wednesday at 11:00 am', 'yes'], { appointments });
  assert.match(sameSlot.replies[2], /I can move your appointment to Wednesday, January 7 at 11:00 AM/);
  assert.equal(sameSlot.actions.length, 1, 'moving to the same slot should be allowed');

  const taken = runScript(['reschedule my appointment', '5550102202', 'Thursday at 3 pm'], { appointments });
  assert.match(taken.replies[2], /3:00 PM is already booked/);
  assert.equal(taken.state.step, 'reschedule_time');
  assert.equal(taken.state.pendingDate, '2026-01-08');
  assert.equal(taken.actions.length, 0);
});

test('caller can say no to a reschedule, then pick another time', () => {
  const run = runScript(['reschedule my appointment', '5550102202', 'Thursday at 11 am', 'No, make it 2 pm', 'yes'], {
    appointments: existingForManage,
  });
  assert.match(run.replies[3], /I can move your appointment to Thursday, January 8 at 2:00 PM/);
  assert.match(run.replies[4], /Done/);
  assert.equal(run.actions.length, 1);
  if (run.actions[0].type === 'reschedule') assert.equal(run.actions[0].time, '14:00');
});

test('cancel finds the appointment, keeps it on "no", then cancels on "yes"', () => {
  const keep = runScript(['I want to cancel my appointment.', '5550102202', 'No.'], { appointments: existingForManage });
  assert.match(keep.replies[1], /Do you want me to cancel it\?/);
  assert.match(keep.replies[2], /I'll keep your appointment/);
  assert.equal(keep.actions.length, 0);
  assert.equal(keep.state.step, 'anything_else');

  const cancel = runScript(['I want to cancel my appointment.', '5550102202', 'Yes.'], { appointments: existingForManage });
  assert.match(cancel.replies[2], /is cancelled/);
  assert.deepEqual(cancel.actions[0], { type: 'cancel', appointmentId: 'apt-existing' });
  assert.equal(cancel.outcome, 'cancelled');
  assert.equal(cancel.appointments[0].status, 'cancelled');
});

test('cancel lets the caller pick between two appointments on the same phone', () => {
  const appointments = [
    existingForManage[0],
    makeAppointment({
      id: 'apt-second',
      patientName: 'James Carter',
      patientPhone: '5550102202',
      serviceId: 'cleaning',
      date: '2026-01-09',
      time: '10:00',
    }),
  ];
  const run = runScript(['cancel my appointment', '555 010 2202', 'the second one', 'yes'], { appointments });
  assert.match(run.replies[1], /I found 2 upcoming appointments/);
  assert.match(run.replies[1], /Which one would you like to cancel/);
  assert.match(run.replies[2], /Dental check-up and cleaning appointment on Friday, January 9 at 10:00 AM/);
  assert.deepEqual(run.actions[0], { type: 'cancel', appointmentId: 'apt-second' });
  assert.equal(run.appointments[0].status, 'confirmed');
  assert.equal(run.appointments[1].status, 'cancelled');
});

test('unknown phone number gets a clear retry message', () => {
  const run = runScript(['cancel my appointment', '555 010 0001'], { appointments: existingForManage });
  assert.match(run.replies[1], /couldn't find an upcoming appointment with that phone number/);
  assert.equal(run.state.step, 'manage_phone');
});

// ---------------------------------------------------------------------------
// Questions and fallbacks
// ---------------------------------------------------------------------------

test('questions about location, prices, services and phone are answered from clinic settings', () => {
  const location = runScript(['Where are you located?']);
  assert.match(location.replies[0], /We're at 123 Main Street, Springfield/);
  assert.match(location.replies[0], /\(555\) 010-0000/);
  assert.equal(location.state.step, 'anything_else');

  const prices = runScript(['How much is a cleaning?']);
  assert.match(prices.replies[0], /Dental check-up and cleaning, \$120/);
  assert.match(prices.replies[0], /General consultation, \$100/);

  const offered = runScript(['What services do you offer?']);
  assert.match(offered.replies[0], /We offer General consultation, Dental check-up and cleaning, and Vaccination/);

  const hours = runScript(['When are you open on Saturday?']);
  assert.match(hours.replies[0], /Saturday, 10:00 AM to 2:00 PM/);
});

test('an unknown question gets a helpful fallback and keeps the conversation open', () => {
  const run = runScript(['Do you treat turtles?']);
  assert.match(run.replies[0], /I can help with appointments, hours, location, services, and prices/);
  assert.equal(run.state.step, 'intent');
  assert.equal(run.ended, false);
});

test('a caller can ask a question in the middle of a booking without losing the booking', () => {
  const run = runScript([
    'book a general consultation',
    'sore throat',
    'Where are you located?',
    'tomorrow at 10 am',
    'Taylor Kim',
    '555 010 3333',
    'yes',
  ]);
  assert.match(run.replies[2], /Please tell me the day you'd like/);
  assert.match(run.replies[3], /Tuesday, January 6 at 10:00 AM works/);
  assert.equal(run.actions.length, 1);
});

test('"book" after a failed lookup starts a new booking', () => {
  const run = runScript(['cancel my appointment', 'book a new appointment']);
  assert.match(run.replies[1], /Which service would you like/);
  assert.equal(run.state.step, 'service');
});

// ---------------------------------------------------------------------------
// Seed data
// ---------------------------------------------------------------------------

test('seed data has two clinics, complete transcripts, and valid active bookings', () => {
  const seed = createSeedData(NOW);
  assert.equal(seed.clinics.length, 2);
  assert.equal(seed.calls.filter((call) => call.clinicId === 'harbor-family').length, 4);
  assert.equal(seed.calls.filter((call) => call.clinicId === 'bright-smile').length, 2);

  for (const call of seed.calls) {
    assert.ok(call.turns.length >= 4, `${call.id} should have a transcript`);
    assert.ok(call.turns.some((turn) => turn.role === 'caller'), `${call.id} should include caller turns`);
    assert.ok(call.endedAt, `${call.id} should be ended`);
  }

  for (const appointment of seed.appointments) {
    const seedClinic = seed.clinics.find((item) => item.id === appointment.clinicId);
    assert.ok(seedClinic, 'appointment clinic must exist');
    if (appointment.status === 'cancelled') continue;
    const check = validateBookingSlot(
      seedClinic,
      appointment.date,
      appointment.time,
      appointment.durationMin,
      seed.appointments,
      { now: NOW, excludeAppointmentId: appointment.id },
    );
    assert.equal(check.ok, true, `${appointment.id} should be in a valid free slot`);
    assert.ok(appointment.callId, 'appointment should link to the call that created it');
  }
});
