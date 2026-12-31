import { slotsForDate } from './availability';
import type { Appointment, Call, CallChannel, CallOutcome, Clinic, DB, Hours, Service, Weekday } from './types';
import { addDaysKey, describeHours, formatDateLong, formatTime, toDateKey } from './time';

function makeHours(openDays: Partial<Record<Weekday, [string, string]>>): Hours {
  const result = {} as Hours;
  for (const day of [0, 1, 2, 3, 4, 5, 6] as Weekday[]) {
    const spec = openDays[day];
    result[day] = spec ? { open: true, start: spec[0], end: spec[1] } : { open: false, start: '09:00', end: '17:00' };
  }
  return result;
}

function daysAgoIso(now: Date, days: number): string {
  return new Date(now.getTime() - days * 24 * 60 * 60 * 1000).toISOString();
}

function findSeedSlot(
  clinic: Clinic,
  durationMin: number,
  appointments: Appointment[],
  now: Date,
  slotIndex: number,
): { date: string; time: string } | null {
  for (let offset = 0; offset < 60; offset += 1) {
    const date = addDaysKey(toDateKey(now), offset);
    const slots = slotsForDate(clinic, date, durationMin, appointments, { now });
    if (slots.length > slotIndex) return { date, time: slots[slotIndex] };
  }
  return null;
}

type TurnSeed = [role: 'bot' | 'caller', text: string];

function makeTurns(callId: string, startedAt: Date, seeds: TurnSeed[]): Call['turns'] {
  return seeds.map(([role, text], index) => ({
    id: `${callId}_t${index + 1}`,
    role,
    text,
    at: new Date(startedAt.getTime() + index * 14_000).toISOString(),
  }));
}

function makeCall(params: {
  id: string;
  clinic: Clinic;
  channel: CallChannel;
  outcome: CallOutcome;
  startedAt: string;
  turns: TurnSeed[];
  appointmentId?: string;
  callerName?: string;
  callerPhone?: string;
}): Call {
  const start = new Date(params.startedAt);
  const turns = makeTurns(params.id, start, params.turns);
  const end = new Date(start.getTime() + params.turns.length * 14_000 + 4_000);
  return {
    id: params.id,
    clinicId: params.clinic.id,
    channel: params.channel,
    startedAt: params.startedAt,
    endedAt: end.toISOString(),
    outcome: params.outcome,
    turns,
    appointmentId: params.appointmentId,
    callerName: params.callerName,
    callerPhone: params.callerPhone,
  };
}

/**
 * Demo data for first launch. It gives a new visitor two clinics, a few calls
 * and upcoming bookings to look at. Nothing here is shared with a server.
 */
export function createSeedData(now = new Date()): DB {
  const harborServices: Service[] = [
    {
      id: 'harbor-general',
      name: 'General consultation',
      durationMin: 30,
      price: '$140',
      description: 'Talk with a clinician about a new health concern.',
    },
    {
      id: 'harbor-followup',
      name: 'Follow-up visit',
      durationMin: 15,
      price: '$70',
      description: 'Review results or check on an ongoing issue.',
    },
    {
      id: 'harbor-physical',
      name: 'Annual physical',
      durationMin: 45,
      price: '$220',
      description: 'A full yearly wellness check.',
    },
    {
      id: 'harbor-vaccine',
      name: 'Vaccination',
      durationMin: 15,
      price: '$45',
      description: 'Flu shot and routine immunizations.',
    },
  ];

  const brightServices: Service[] = [
    {
      id: 'bright-checkup',
      name: 'Dental check-up and cleaning',
      durationMin: 45,
      price: '$120',
      description: 'Routine exam, scaling and polish.',
    },
    {
      id: 'bright-toothache',
      name: 'Toothache consultation',
      durationMin: 30,
      price: '$85',
      description: 'Quick assessment for tooth pain or swelling.',
    },
    {
      id: 'bright-whitening',
      name: 'Whitening consultation',
      durationMin: 30,
      price: 'Free',
      description: 'Talk through whitening options with our team.',
    },
  ];

  const harbor: Clinic = {
    id: 'harbor-family',
    name: 'Harbor Family Clinic',
    phone: '5550102233',
    address: '120 Harbor Street, Suite 4, Portland, OR 97201',
    greeting: 'Hello! You have reached Harbor Family Clinic. How can I help you today?',
    slotMinutes: 15,
    hours: makeHours({
      1: ['09:00', '17:00'],
      2: ['09:00', '17:00'],
      3: ['09:00', '17:00'],
      4: ['09:00', '17:00'],
      5: ['09:00', '14:00'],
      6: ['10:00', '14:00'],
    }),
    services: harborServices,
    createdAt: daysAgoIso(now, 45),
    updatedAt: daysAgoIso(now, 3),
  };

  const bright: Clinic = {
    id: 'bright-smile',
    name: 'Bright Smile Dental',
    phone: '5550103344',
    address: '48 Willow Lane, Portland, OR 97205',
    greeting: 'Hi there! You have reached Bright Smile Dental. How can I help you today?',
    slotMinutes: 30,
    hours: makeHours({
      1: ['08:00', '17:00'],
      2: ['08:00', '17:00'],
      3: ['08:00', '17:00'],
      4: ['08:00', '17:00'],
      5: ['08:00', '17:00'],
      6: ['09:00', '13:00'],
    }),
    services: brightServices,
    createdAt: daysAgoIso(now, 38),
    updatedAt: daysAgoIso(now, 5),
  };

  const clinics = [harbor, bright];
  const appointments: Appointment[] = [];
  const calls: Call[] = [];

  // ---- Harbor Family Clinic: booked by voice -------------------------------
  const general = harborServices[0];
  const slot1 = findSeedSlot(harbor, general.durationMin, appointments, now, 1);
  if (slot1) {
    const callId = 'seed-call-harbor-1';
    const started = daysAgoIso(now, 1);
    const ended = new Date(new Date(started).getTime() + 4 * 60 * 1000).toISOString();
    const appointment: Appointment = {
      id: 'seed-appt-harbor-1',
      clinicId: harbor.id,
      patientName: 'Maria Lopez',
      patientPhone: '5550101101',
      serviceId: general.id,
      serviceName: general.name,
      reason: 'Persistent cough for two weeks',
      date: slot1.date,
      time: slot1.time,
      durationMin: general.durationMin,
      status: 'confirmed',
      source: 'voice',
      callId,
      createdAt: ended,
      updatedAt: ended,
    };
    appointments.push(appointment);
    const dayLabel = formatDateLong(slot1.date, false);
    const timeLabel = formatTime(slot1.time);
    calls.push(
      makeCall({
        id: callId,
        clinic: harbor,
        channel: 'voice',
        outcome: 'booked',
        startedAt: started,
        appointmentId: appointment.id,
        callerName: appointment.patientName,
        callerPhone: appointment.patientPhone,
        turns: [
          ['bot', harbor.greeting],
          ['caller', "Hi, I'd like to book an appointment."],
          ['bot', 'Which service would you like? We offer General consultation, Follow-up visit, Annual physical, and Vaccination.'],
          ['caller', 'General consultation.'],
          ['bot', 'Great, General consultation. What is the main reason for your visit?'],
          ['caller', "I've had a persistent cough for two weeks."],
          ['bot', 'Got it. What day would you like to come in? You can say tomorrow, Friday, or a date like January 12.'],
          ['caller', 'First available, please.'],
          ['bot', `The soonest we have is ${dayLabel} at ${timeLabel}. What name should I use for the booking?`],
          ['caller', 'Maria Lopez.'],
          ['bot', "Thanks, Maria. What's the best phone number to reach you?"],
          ['caller', '555 010 1101.'],
          [
            'bot',
            `Let me confirm: General consultation for Maria Lopez, on ${dayLabel} at ${timeLabel}. I have your phone as (555) 010-1101. Shall I book it?`,
          ],
          ['caller', 'Yes, please.'],
          [
            'bot',
            `You're all set, Maria Lopez. You're booked for General consultation on ${dayLabel} at ${timeLabel}. We're at ${harbor.address}. Is there anything else I can help you with?`,
          ],
          ['caller', "No, that's all. Thank you."],
          ['bot', `Thank you for calling ${harbor.name}. Have a great day!`],
        ],
      }),
    );
  }

  // ---- Harbor: rescheduled by text -----------------------------------------
  const followup = harborServices[1];
  const slot2 = findSeedSlot(harbor, followup.durationMin, appointments, now, 2);
  const oldSlot2 = findSeedSlot(harbor, followup.durationMin, appointments, now, 3);
  if (slot2) {
    const callId = 'seed-call-harbor-2';
    const started = daysAgoIso(now, 2);
    const ended = new Date(new Date(started).getTime() + 3 * 60 * 1000).toISOString();
    const oldDate = oldSlot2?.date ?? addDaysKey(slot2.date, 2);
    const oldTime = oldSlot2?.time ?? '15:00';
    const appointment: Appointment = {
      id: 'seed-appt-harbor-2',
      clinicId: harbor.id,
      patientName: 'James Carter',
      patientPhone: '5550102202',
      serviceId: followup.id,
      serviceName: followup.name,
      reason: 'Blood pressure check',
      date: slot2.date,
      time: slot2.time,
      durationMin: followup.durationMin,
      status: 'rescheduled',
      source: 'text',
      callId,
      createdAt: ended,
      updatedAt: ended,
    };
    appointments.push(appointment);
    const newLabel = `${formatDateLong(slot2.date, false)} at ${formatTime(slot2.time)}`;
    calls.push(
      makeCall({
        id: callId,
        clinic: harbor,
        channel: 'text',
        outcome: 'rescheduled',
        startedAt: started,
        appointmentId: appointment.id,
        callerName: appointment.patientName,
        callerPhone: appointment.patientPhone,
        turns: [
          ['bot', harbor.greeting],
          ['caller', 'I need to reschedule my appointment.'],
          ['bot', 'I can help you move your appointment. What phone number did you use when you booked?'],
          ['caller', '555 010 2202'],
          ['bot', `I found your Follow-up visit appointment on ${formatDateLong(oldDate, false)} at ${formatTime(oldTime)}. What new day would you like?`],
          ['caller', 'First available.'],
          ['bot', `The soonest I can move it to is ${newLabel}. Shall I confirm?`],
          ['caller', 'Yes.'],
          ['bot', `Done. Your Follow-up visit appointment is now on ${newLabel}. Is there anything else I can help you with?`],
          ['caller', 'No, thanks.'],
          ['bot', `Thank you for calling ${harbor.name}. Have a great day!`],
        ],
      }),
    );
  }

  // ---- Harbor: cancelled by voice ------------------------------------------
  const physical = harborServices[2];
  const slot3 = findSeedSlot(harbor, physical.durationMin, appointments, now, 0);
  if (slot3) {
    const callId = 'seed-call-harbor-3';
    const started = daysAgoIso(now, 3);
    const ended = new Date(new Date(started).getTime() + 3 * 60 * 1000).toISOString();
    const appointment: Appointment = {
      id: 'seed-appt-harbor-3',
      clinicId: harbor.id,
      patientName: 'Ava Thompson',
      patientPhone: '5550103303',
      serviceId: physical.id,
      serviceName: physical.name,
      reason: 'Yearly wellness check',
      date: slot3.date,
      time: slot3.time,
      durationMin: physical.durationMin,
      status: 'cancelled',
      source: 'voice',
      callId,
      createdAt: daysAgoIso(now, 6),
      updatedAt: ended,
    };
    appointments.push(appointment);
    const label = `${formatDateLong(slot3.date, false)} at ${formatTime(slot3.time)}`;
    calls.push(
      makeCall({
        id: callId,
        clinic: harbor,
        channel: 'voice',
        outcome: 'cancelled',
        startedAt: started,
        appointmentId: appointment.id,
        callerName: appointment.patientName,
        callerPhone: appointment.patientPhone,
        turns: [
          ['bot', harbor.greeting],
          ['caller', 'I need to cancel my appointment.'],
          ['bot', 'I can help you cancel that appointment. What phone number did you use when you booked?'],
          ['caller', '555 010 3303.'],
          ['bot', `I found your Annual physical appointment on ${label}. Do you want me to cancel it?`],
          ['caller', 'Yes.'],
          ['bot', `Your Annual physical appointment on ${label} is cancelled. Is there anything else I can help you with?`],
          ['caller', "No, that's all."],
          ['bot', `Thank you for calling ${harbor.name}. Have a great day!`],
        ],
      }),
    );
  }

  // ---- Harbor: answered a question by text ---------------------------------
  {
    const callId = 'seed-call-harbor-4';
    const started = daysAgoIso(now, 4);
    calls.push(
      makeCall({
        id: callId,
        clinic: harbor,
        channel: 'text',
        outcome: 'answered',
        startedAt: started,
        turns: [
          ['bot', harbor.greeting],
          ['caller', 'What are your hours?'],
          ['bot', `${describeHours(harbor)} Is there anything else I can help you with?`],
          ['caller', 'No, thank you.'],
          ['bot', `Thank you for calling ${harbor.name}. Have a great day!`],
        ],
      }),
    );
  }

  // ---- Bright Smile Dental: booked by text ---------------------------------
  const checkup = brightServices[0];
  const brightSlot = findSeedSlot(bright, checkup.durationMin, appointments, now, 0);
  if (brightSlot) {
    const callId = 'seed-call-bright-1';
    const started = daysAgoIso(now, 1.4);
    const ended = new Date(new Date(started).getTime() + 4 * 60 * 1000).toISOString();
    const appointment: Appointment = {
      id: 'seed-appt-bright-1',
      clinicId: bright.id,
      patientName: 'Priya Shah',
      patientPhone: '5550104404',
      serviceId: checkup.id,
      serviceName: checkup.name,
      reason: 'Routine cleaning and a small toothache on the lower left side',
      date: brightSlot.date,
      time: brightSlot.time,
      durationMin: checkup.durationMin,
      status: 'confirmed',
      source: 'text',
      callId,
      createdAt: ended,
      updatedAt: ended,
    };
    appointments.push(appointment);
    const dayLabel = formatDateLong(brightSlot.date, false);
    const timeLabel = formatTime(brightSlot.time);
    calls.push(
      makeCall({
        id: callId,
        clinic: bright,
        channel: 'text',
        outcome: 'booked',
        startedAt: started,
        appointmentId: appointment.id,
        callerName: appointment.patientName,
        callerPhone: appointment.patientPhone,
        turns: [
          ['bot', bright.greeting],
          ['caller', 'Hi, I would like to book a dental check-up and cleaning as soon as possible.'],
          ['bot', 'Great, Dental check-up and cleaning. What is the main reason for your visit?'],
          ['caller', 'Routine cleaning and a small toothache on my lower left side.'],
          ['bot', 'Got it. What day would you like to come in? You can say tomorrow, Friday, or a date like January 12.'],
          ['caller', 'First available, please.'],
          ['bot', `The soonest we have is ${dayLabel} at ${timeLabel}. What name should I use for the booking?`],
          ['caller', 'Priya Shah.'],
          ['bot', "Thanks, Priya. What's the best phone number to reach you?"],
          ['caller', '555 010 4404.'],
          [
            'bot',
            `Let me confirm: Dental check-up and cleaning for Priya Shah, on ${dayLabel} at ${timeLabel}. I have your phone as (555) 010-4404. Shall I book it?`,
          ],
          ['caller', 'Yes.'],
          [
            'bot',
            `You're all set, Priya Shah. You're booked for Dental check-up and cleaning on ${dayLabel} at ${timeLabel}. We're at ${bright.address}. Is there anything else I can help you with?`,
          ],
          ['caller', "No, that's all."],
          ['bot', `Thank you for calling ${bright.name}. Have a great day!`],
        ],
      }),
    );
  }

  // ---- Bright Smile: answered a question by voice --------------------------
  {
    const callId = 'seed-call-bright-2';
    const started = daysAgoIso(now, 2.6);
    calls.push(
      makeCall({
        id: callId,
        clinic: bright,
        channel: 'voice',
        outcome: 'answered',
        startedAt: started,
        turns: [
          ['bot', bright.greeting],
          ['caller', 'Where are you located?'],
          ['bot', `We're at ${bright.address}. Our phone number is (555) 010-3344. Is there anything else I can help you with?`],
          ['caller', 'No, thanks.'],
          ['bot', `Thank you for calling ${bright.name}. Have a great day!`],
        ],
      }),
    );
  }

  return { version: 1, clinics, appointments, calls, leads: [] };
}
