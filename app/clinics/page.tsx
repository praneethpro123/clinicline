'use client';

import Link from 'next/link';
import { AppHeader } from '@/components/AppHeader';
import { Icon } from '@/components/Icons';
import { PortalLoading } from '@/components/PortalStates';
import { useDB } from '@/hooks/useDB';
import { isUpcoming } from '@/lib/store';
import type { Clinic } from '@/lib/types';
import { describeDayHours, formatDateShort, formatTime, formatTimestamp, toDateKey, weekdayOfKey } from '@/lib/time';

export default function ClinicsPage() {
  const db = useDB();
  if (!db) return <PortalLoading label="Opening your clinics…" />;

  const todayKey = toDateKey(new Date());

  return (
    <>
      <AppHeader />
      <main className="workspace">
        <div className="workspace-top">
          <div>
            <span className="eyebrow">Clinic portal</span>
            <h1>Your clinics</h1>
            <p>Each clinic has its own greeting, services, hours, bookings and call history. Pick one to open its dashboard.</p>
          </div>
          <div className="workspace-actions">
            <Link href="/clinics/new" className="btn btn-primary">
              <Icon name="plus" size={18} />
              Add clinic
            </Link>
          </div>
        </div>

        {db.clinics.length === 0 ? (
          <div className="empty-state empty-large">
            <span className="empty-icon">
              <Icon name="calendar" size={26} />
            </span>
            <h2>No clinics yet.</h2>
            <p>Add your first clinic to get a call page, a booking schedule and a dashboard.</p>
            <Link href="/clinics/new" className="btn btn-primary">
              <Icon name="plus" size={17} />
              Add your first clinic
            </Link>
          </div>
        ) : (
          <div className="clinic-grid">
            {db.clinics.map((clinic) => (
              <ClinicCard key={clinic.id} clinic={clinic} db={db} todayKey={todayKey} />
            ))}
          </div>
        )}

        <div className="info-strip">
          <span className="info-strip-icon">
            <Icon name="shield" size={19} />
          </span>
          <p>
            <strong>Demo data lives in this browser.</strong> No account or server database is needed. Clearing this
            browser&apos;s site data resets the two sample clinics. The <Link href="/#contact">sales page</Link> has a
            contact form you can test too.
          </p>
        </div>

        <section className="leads-section" id="leads">
          <div className="section-row">
            <div>
              <h2>Sales leads</h2>
              <p>Requests sent from the form on the sales page appear here so you can test the full sign-up path.</p>
            </div>
            <span className="count-pill">{db.leads.length} total</span>
          </div>
          {db.leads.length === 0 ? (
            <div className="empty-state">
              <span className="empty-icon">
                <Icon name="inbox" size={24} />
              </span>
              <h3>No demo requests yet.</h3>
              <p>Open the sales page, submit the contact form, and it will show up in this list.</p>
              <Link href="/#contact" className="btn btn-secondary btn-sm">
                Open the contact form
                <Icon name="arrowRight" size={15} />
              </Link>
            </div>
          ) : (
            <div className="lead-list">
              {db.leads.map((lead) => (
                <article className="lead-card" key={lead.id}>
                  <div className="lead-card-head">
                    <div>
                      <h3>{lead.clinicName}</h3>
                      <p>
                        {lead.name} · <a href={`mailto:${lead.email}`}>{lead.email}</a>
                        {lead.phone ? ` · ${lead.phone}` : ''}
                      </p>
                    </div>
                    <span className="badge badge-lead">{lead.plan}</span>
                  </div>
                  {lead.message ? <p className="lead-message">“{lead.message}”</p> : null}
                  <span className="lead-time">Received {formatTimestamp(lead.createdAt)}</span>
                </article>
              ))}
            </div>
          )}
        </section>
      </main>
    </>
  );
}

function ClinicCard({
  clinic,
  db,
  todayKey,
}: {
  clinic: Clinic;
  db: NonNullable<ReturnType<typeof useDB>>;
  todayKey: string;
}) {
  const calls = db.calls.filter((call) => call.clinicId === clinic.id);
  const upcoming = db.appointments
    .filter((appointment) => appointment.clinicId === clinic.id && isUpcoming(appointment))
    .sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`));
  const next = upcoming[0];
  const dayHours = clinic.hours[weekdayOfKey(todayKey)];
  const todayLabel = dayHours?.open ? `Open today, ${describeDayHours(dayHours)}` : 'Closed today';
  const initial = clinic.name.trim().charAt(0).toUpperCase() || 'C';

  return (
    <article className="clinic-card">
      <div className="clinic-card-top">
        <span className="clinic-avatar clinic-avatar-lg">{initial}</span>
        <div className="clinic-card-title">
          <h2>{clinic.name}</h2>
          <p>
            <Icon name="mapPin" size={14} />
            {clinic.address}
          </p>
        </div>
      </div>

      <div className="clinic-facts">
        <div>
          <span className="fact-label">Today</span>
          <strong>{todayLabel}</strong>
        </div>
        <div>
          <span className="fact-label">Next appointment</span>
          <strong>
            {next ? `${formatDateShort(next.date)} at ${formatTime(next.time)}` : 'Nothing booked yet'}
          </strong>
        </div>
        <div>
          <span className="fact-label">Activity</span>
          <strong>
            {calls.length} {calls.length === 1 ? 'call' : 'calls'} · {upcoming.length} upcoming
          </strong>
        </div>
      </div>

      <div className="clinic-card-tags">
        <span>{clinic.services.length} services</span>
        <span>{clinic.slotMinutes}-minute slots</span>
        {clinic.phone ? <span>{clinic.phone}</span> : null}
      </div>

      <div className="clinic-card-actions">
        <Link href={`/clinics/${clinic.id}`} className="btn btn-primary btn-sm">
          Dashboard
          <Icon name="arrowRight" size={15} />
        </Link>
        <Link href={`/clinics/${clinic.id}/call`} className="btn btn-secondary btn-sm">
          <Icon name="mic" size={16} />
          Test call
        </Link>
        <Link href={`/clinics/${clinic.id}/settings`} className="icon-btn" aria-label={`Settings for ${clinic.name}`} title="Clinic settings">
          <Icon name="settings" size={18} />
        </Link>
      </div>
    </article>
  );
}
