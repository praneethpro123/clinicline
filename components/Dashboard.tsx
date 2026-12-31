'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import type { Appointment, Call, Clinic } from '@/lib/types';
import { formatDateShort, formatPhone, formatTime, formatTimestamp, minutesFromTime, timeFromMinutes, toDateKey } from '@/lib/time';
import { AppointmentBadge, CallOutcomeBadge, ChannelBadge } from './Badges';
import { Icon, type IconName } from './Icons';

type BookingFilter = 'upcoming' | 'all' | 'cancelled';

export function Dashboard({
  clinic,
  appointments,
  calls,
}: {
  clinic: Clinic;
  appointments: Appointment[];
  calls: Call[];
}) {
  const now = new Date();
  const todayKey = toDateKey(now);
  const [bookingFilter, setBookingFilter] = useState<BookingFilter>('upcoming');
  const [selectedCallId, setSelectedCallId] = useState<string | null>(null);
  const transcriptRef = useRef<HTMLDivElement | null>(null);

  const clinicAppointments = appointments.filter((appointment) => appointment.clinicId === clinic.id);
  const upcoming = clinicAppointments
    .filter((appointment) => appointment.status !== 'cancelled' && appointment.date >= todayKey)
    .sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`));
  const cancelled = clinicAppointments
    .filter((appointment) => appointment.status === 'cancelled')
    .sort((a, b) => `${b.date} ${b.time}`.localeCompare(`${a.date} ${a.time}`));
  const allBookings = [...clinicAppointments].sort((a, b) => `${b.date} ${b.time}`.localeCompare(`${a.date} ${a.time}`));
  const shownBookings = bookingFilter === 'upcoming' ? upcoming : bookingFilter === 'cancelled' ? cancelled : allBookings;

  const sortedCalls = [...calls]
    .filter((call) => call.clinicId === clinic.id)
    .sort((a, b) => b.startedAt.localeCompare(a.startedAt));
  const selectedCall = sortedCalls.find((call) => call.id === selectedCallId) ?? sortedCalls[0];
  const linkedAppointment = selectedCall?.appointmentId
    ? appointments.find((appointment) => appointment.id === selectedCall.appointmentId)
    : undefined;

  useEffect(() => {
    const element = transcriptRef.current;
    if (element) element.scrollTop = element.scrollHeight;
  }, [selectedCall?.id, selectedCall?.turns.length]);

  const voiceCalls = sortedCalls.filter((call) => call.channel === 'voice').length;
  const textCalls = sortedCalls.length - voiceCalls;
  const bookedCalls = sortedCalls.filter((call) => call.outcome === 'booked').length;
  const cancelledCalls = sortedCalls.filter((call) => call.outcome === 'cancelled').length;
  const nextAppointment = upcoming[0];

  const stats: { icon: IconName; label: string; value: string; sub: string }[] = [
    {
      icon: 'phone',
      label: 'Calls handled',
      value: String(sortedCalls.length),
      sub: `${voiceCalls} voice · ${textCalls} text`,
    },
    {
      icon: 'calendar',
      label: 'Upcoming appointments',
      value: String(upcoming.length),
      sub: nextAppointment ? `Next: ${formatDateShort(nextAppointment.date)}, ${formatTime(nextAppointment.time)}` : 'No upcoming bookings',
    },
    {
      icon: 'checkCircle',
      label: 'Booked by receptionist',
      value: String(bookedCalls),
      sub: bookedCalls === 1 ? '1 call ended in a new booking' : `${bookedCalls} calls ended in a new booking`,
    },
    {
      icon: 'refresh',
      label: 'Cancelled by caller',
      value: String(cancelledCalls),
      sub: `${cancelled.length} cancelled ${cancelled.length === 1 ? 'appointment' : 'appointments'} on record`,
    },
  ];

  return (
    <>
      <div className="stat-grid">
        {stats.map((stat) => (
          <article className="stat-card" key={stat.label}>
            <div className="stat-top">
              <span className="stat-label">{stat.label}</span>
              <span className="stat-icon">
                <Icon name={stat.icon} size={19} />
              </span>
            </div>
            <strong className="stat-value">{stat.value}</strong>
            <span className="stat-sub">{stat.sub}</span>
          </article>
        ))}
      </div>

      {/* Appointments */}
      <section className="panel" id="appointments">
        <div className="panel-head">
          <div>
            <h2>Appointments</h2>
            <p>Bookings made by the receptionist land here, in your real availability.</p>
          </div>
          <div className="filter-pills" aria-label="Filter appointments">
            {(
              [
                ['upcoming', 'Upcoming', upcoming.length],
                ['all', 'All', allBookings.length],
                ['cancelled', 'Cancelled', cancelled.length],
              ] as [BookingFilter, string, number][]
            ).map(([value, label, count]) => (
              <button
                key={value}
                type="button"
                className={`filter-pill${bookingFilter === value ? ' is-active' : ''}`}
                aria-pressed={bookingFilter === value}
                onClick={() => setBookingFilter(value)}
              >
                {label}
                <span>{count}</span>
              </button>
            ))}
          </div>
        </div>

        {shownBookings.length === 0 ? (
          <div className="empty-state">
            <span className="empty-icon">
              <Icon name="calendar" size={24} />
            </span>
            <h3>
              {bookingFilter === 'upcoming'
                ? 'No upcoming appointments yet.'
                : bookingFilter === 'cancelled'
                  ? 'No cancelled appointments.'
                  : 'No appointments yet.'}
            </h3>
            <p>Start a test call as a patient and make a booking. It will appear here at once.</p>
            <Link href={`/clinics/${clinic.id}/call`} className="btn btn-primary btn-sm">
              <Icon name="mic" size={16} />
              Start a test call
            </Link>
          </div>
        ) : (
          <div className="appointment-list">
            {shownBookings.map((appointment) => {
              const endTime = timeFromMinutes(minutesFromTime(appointment.time) + appointment.durationMin);
              return (
                <article
                  className={`appointment-row${appointment.status === 'cancelled' ? ' is-cancelled' : ''}`}
                  key={appointment.id}
                >
                  <div className="date-tile" aria-hidden="true">
                    <span>{formatDateShort(appointment.date).split(', ')[1].split(' ')[0].toUpperCase()}</span>
                    <strong>{appointment.date.slice(-2)}</strong>
                  </div>
                  <div className="appointment-main">
                    <div className="appointment-title">
                      <h3>{appointment.patientName}</h3>
                      <AppointmentBadge status={appointment.status} />
                    </div>
                    <p className="appointment-service">
                      <strong>{formatDateShort(appointment.date)}</strong> · {formatTime(appointment.time)} to{' '}
                      {formatTime(endTime)} · {appointment.serviceName}
                    </p>
                    <p className="appointment-reason">“{appointment.reason}”</p>
                    <div className="appointment-meta">
                      <span>
                        <Icon name="phone" size={14} />
                        {formatPhone(appointment.patientPhone)}
                      </span>
                      <ChannelBadge channel={appointment.source} muted />
                      <span>{appointment.durationMin} min</span>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Calls and transcripts */}
      <div className="calls-grid">
        <section className="panel call-history-panel">
          <div className="panel-head">
            <div>
              <h2>Call history</h2>
              <p>Select a call to read its transcript.</p>
            </div>
            <span className="count-pill">{sortedCalls.length} total</span>
          </div>

          {sortedCalls.length === 0 ? (
            <div className="empty-state">
              <span className="empty-icon">
                <Icon name="phone" size={24} />
              </span>
              <h3>No calls yet.</h3>
              <p>Your first test call will show up here with the full transcript.</p>
              <Link href={`/clinics/${clinic.id}/call`} className="btn btn-primary btn-sm">
                <Icon name="mic" size={16} />
                Start a test call
              </Link>
            </div>
          ) : (
            <div className="call-list">
              {sortedCalls.map((call) => {
                const lastCallerTurn = [...call.turns].reverse().find((turn) => turn.role === 'caller');
               const isSelected = selectedCall?.id === call.id;
                return (
                  <button
                    key={call.id}
                    type="button"
                    className={`call-row${isSelected ? ' is-selected' : ''}`}
                    onClick={() => setSelectedCallId(call.id)}
                    aria-pressed={isSelected}
                  >
                    <div className="call-row-top">
                      <ChannelBadge channel={call.channel} muted />
                      <span className="call-row-time">{formatTimestamp(call.startedAt, now)}</span>
                    </div>
                    <div className="call-row-mid">
                      <strong>{call.callerName ?? 'Unknown caller'}</strong>
                      <CallOutcomeBadge outcome={call.outcome} />
                    </div>
                    <p className="call-row-preview">{lastCallerTurn?.text ?? 'The caller hung up before speaking.'}</p>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        <section className="panel transcript-panel">
          <div className="panel-head">
            <div>
              <h2>Transcript</h2>
              <p>Every word from the call, saved as it happened.</p>
            </div>
            {selectedCall ? <ChannelBadge channel={selectedCall.channel} muted /> : null}
          </div>

          {!selectedCall ? (
            <div className="empty-state transcript-empty">
              <span className="empty-icon">
                <Icon name="message" size={24} />
              </span>
              <h3>Nothing to read yet.</h3>
              <p>Make a call, then come back to see the transcript here.</p>
            </div>
          ) : (
            <>
              <div className="transcript-summary">
                <div>
                  <strong>{selectedCall.callerName ?? 'Unknown caller'}</strong>
                  <span>{formatTimestamp(selectedCall.startedAt, now)}</span>
                </div>
                <CallOutcomeBadge outcome={selectedCall.outcome} />
              </div>
              {linkedAppointment ? (
                <div className="transcript-linked">
                  <Icon name="calendar" size={15} />
                  <span>
                    {linkedAppointment.patientName} · {linkedAppointment.serviceName} · {formatDateShort(linkedAppointment.date)} at{' '}
                    {formatTime(linkedAppointment.time)}
                  </span>
                </div>
              ) : null}
              <div className="transcript-body" ref={transcriptRef} tabIndex={0} aria-label="Call transcript">
                {selectedCall.turns.map((turn) => (
                  <div className={`turn turn-${turn.role}`} key={turn.id}>
                    <span className="turn-who">{turn.role === 'bot' ? 'Receptionist' : 'Caller'}</span>
                    <p>{turn.text}</p>
                  </div>
                ))}
              </div>
            </>
          )}
        </section>
      </div>
    </>
  );
}
