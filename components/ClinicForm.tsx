'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { addClinic, updateClinic } from '@/lib/store';
import type { Clinic, ClinicInput, Hours, Service, Weekday } from '@/lib/types';
import { SLOT_OPTIONS, WEEKDAYS } from '@/lib/types';
import { defaultGreeting, defaultHours, formatPrice, formatTime, minutesFromTime } from '@/lib/time';
import { makeId } from '@/lib/id';
import { Icon } from './Icons';

interface ClinicFormProps {
  clinic?: Clinic;
}

interface FormValues {
  name: string;
  phone: string;
  address: string;
  greeting: string;
  slotMinutes: number;
  hours: Hours;
  services: Service[];
}

function initialValues(clinic?: Clinic): FormValues {
  if (clinic) {
    return {
      name: clinic.name,
      phone: clinic.phone,
      address: clinic.address,
      greeting: clinic.greeting,
      slotMinutes: clinic.slotMinutes,
      hours: clinic.hours,
      services: clinic.services.map((service) => ({ ...service })),
    };
  }
  return {
    name: '',
    phone: '',
    address: '',
    greeting: '',
    slotMinutes: 15,
    hours: defaultHours(),
    services: [
      { id: 'svc-general', name: 'General consultation', durationMin: 30, price: '' },
      { id: 'svc-followup', name: 'Follow-up visit', durationMin: 15, price: '' },
    ],
  };
}

export function ClinicForm({ clinic }: ClinicFormProps) {
  const router = useRouter();
  const editing = Boolean(clinic);
  const [values, setValues] = useState<FormValues>(() => initialValues(clinic));
  const [greetingTouched, setGreetingTouched] = useState(editing);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  function updateField<K extends keyof FormValues>(field: K, value: FormValues[K]) {
    setValues((current) => ({ ...current, [field]: value }));
  }

  function handleNameChange(name: string) {
    setValues((current) => ({
      ...current,
      name,
      greeting: greetingTouched ? current.greeting : defaultGreeting(name),
    }));
  }

  function handleHoursChange(day: Weekday, patch: Partial<Hours[Weekday]>) {
    setValues((current) => ({
      ...current,
      hours: { ...current.hours, [day]: { ...current.hours[day], ...patch } },
    }));
  }

  function updateService(index: number, patch: Partial<Service>) {
    setValues((current) => ({
      ...current,
      services: current.services.map((service, serviceIndex) => (serviceIndex === index ? { ...service, ...patch } : service)),
    }));
  }

  function addService() {
    setValues((current) => ({
      ...current,
      services: [
        ...current.services,
        { id: makeId('svc'), name: '', durationMin: Math.max(15, current.slotMinutes), price: '' },
      ],
    }));
  }

  function removeService(index: number) {
    setValues((current) => ({
      ...current,
      services: current.services.filter((_, serviceIndex) => serviceIndex !== index),
    }));
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = values.name.trim();
    const address = values.address.trim();
    const phone = values.phone.trim();

    if (!name) {
      setError('Please enter a clinic name.');
      return;
    }
    if (!address) {
      setError('Please enter the clinic address. Callers often ask for it.');
      return;
    }

    let openDays = 0;
    for (const day of WEEKDAYS) {
      const dayHours = values.hours[day.value];
      if (!dayHours.open) continue;
      openDays += 1;
      const start = minutesFromTime(dayHours.start);
      const end = minutesFromTime(dayHours.end);
      if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) {
        setError(`${day.label}: the closing time must be after the opening time.`);
        return;
      }
    }
    if (openDays === 0) {
      setError('Please open at least one day so callers can book.');
      return;
    }

    if (values.services.length === 0) {
      setError('Please add at least one service.');
      return;
    }
    const services: Service[] = [];
    for (let index = 0; index < values.services.length; index += 1) {
      const service = values.services[index];
      const serviceName = service.name.trim();
      const duration = Math.round(Number(service.durationMin));
      if (serviceName.length < 2) {
        setError(`Please give service ${index + 1} a name.`);
        return;
      }
      if (!Number.isFinite(duration) || duration < 5 || duration > 240) {
        setError(`${serviceName}: duration must be between 5 and 240 minutes.`);
        return;
      }
      services.push({
        id: service.id || makeId('svc'),
        name: serviceName,
        durationMin: duration,
        price: formatPrice(service.price ?? '') || undefined,
      });
    }

    const slotMinutes = Number(values.slotMinutes);
    if (!SLOT_OPTIONS.includes(slotMinutes)) {
      setError('Please choose a valid slot length.');
      return;
    }

    const input: ClinicInput = {
      name,
      phone,
      address,
      greeting: values.greeting.trim() || defaultGreeting(name),
      slotMinutes,
      hours: values.hours,
      services,
    };

    setError('');
    setSaving(true);
    try {
      if (clinic) {
        const updated = updateClinic(clinic.id, input);
        if (!updated) {
          setError('This clinic no longer exists. Go back to the clinic list and try again.');
          setSaving(false);
          return;
        }
        router.push(`/clinics/${clinic.id}`);
      } else {
        const created = addClinic(input);
        router.push(`/clinics/${created.id}/call`);
      }
    } catch {
      setError('Could not save. Your browser storage may be full or blocked.');
      setSaving(false);
    }
  }

  return (
    <form className="clinic-form" onSubmit={handleSubmit} noValidate autoComplete="off">
      {/* 1. Basics */}
      <section className="form-card">
        <div className="form-card-head">
          <span className="form-step">1</span>
          <div>
            <h2>Clinic basics</h2>
            <p>The name, address and greeting callers hear first.</p>
          </div>
        </div>
        <div className="form-grid">
          <div className="field">
            <label htmlFor="clinic-name">Clinic name</label>
            <input
              id="clinic-name"
              name="clinicName"
              maxLength={80}
              placeholder="Harbor Family Clinic"
              value={values.name}
              onChange={(event) => handleNameChange(event.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="clinic-phone">
              Clinic phone <span className="optional">(optional)</span>
            </label>
            <input
              id="clinic-phone"
              name="clinicPhone"
              type="tel"
              maxLength={30}
              placeholder="(555) 010-2233"
              value={values.phone}
              onChange={(event) => updateField('phone', event.target.value)}
            />
            <span className="field-hint">The bot shares this number when a caller asks for help.</span>
          </div>
          <div className="field field-full">
            <label htmlFor="clinic-address">Address</label>
            <input
              id="clinic-address"
              name="clinicAddress"
              maxLength={200}
              placeholder="120 Harbor Street, Suite 4, Portland, OR 97201"
              value={values.address}
              onChange={(event) => updateField('address', event.target.value)}
            />
            <span className="field-hint">The bot reads this when a caller asks where you are.</span>
          </div>
          <div className="field field-full">
            <label htmlFor="clinic-greeting">Greeting</label>
            <textarea
              id="clinic-greeting"
              name="clinicGreeting"
              rows={2}
              maxLength={400}
              placeholder={defaultGreeting(values.name || 'your clinic')}
              value={values.greeting}
              onChange={(event) => {
                setGreetingTouched(true);
                updateField('greeting', event.target.value);
              }}
            />
            <span className="field-hint">This is the first thing the receptionist says. Leave it blank to use the suggested greeting.</span>
          </div>
        </div>
      </section>

      {/* 2. Services */}
      <section className="form-card">
        <div className="form-card-head">
          <span className="form-step">2</span>
          <div>
            <h2>Services</h2>
            <p>What callers can book. Each service has its own length.</p>
          </div>
        </div>

        <div className="service-head-row" aria-hidden="true">
          <span>Service name</span>
          <span>Minutes</span>
          <span>Price (optional)</span>
          <span />
        </div>
        <div className="service-list">
          {values.services.map((service, index) => (
            <div className="service-row" key={service.id}>
              <div className="field">
                <label htmlFor={`service-name-${service.id}`} className="mini-label">
                  Service name
                </label>
                <input
                  id={`service-name-${service.id}`}
                  maxLength={80}
                  placeholder="General consultation"
                  value={service.name}
                  onChange={(event) => updateService(index, { name: event.target.value })}
                />
              </div>
              <div className="field">
                <label htmlFor={`service-min-${service.id}`} className="mini-label">
                  Minutes
                </label>
                <input
                  id={`service-min-${service.id}`}
                  type="number"
                  min={5}
                  max={240}
                  step={5}
                  inputMode="numeric"
                  value={service.durationMin}
                  onChange={(event) => updateService(index, { durationMin: Number(event.target.value) })}
                />
              </div>
              <div className="field">
                <label htmlFor={`service-price-${service.id}`} className="mini-label">
                  Price (optional)
                </label>
                <input
                  id={`service-price-${service.id}`}
                  maxLength={20}
                  placeholder="$120"
                  value={service.price ?? ''}
                  onChange={(event) => updateService(index, { price: event.target.value })}
                />
              </div>
              <button
                type="button"
                className="icon-btn icon-btn-danger service-remove"
                onClick={() => removeService(index)}
                disabled={values.services.length <= 1}
                aria-label={`Remove ${service.name || `service ${index + 1}`}`}
                title={values.services.length <= 1 ? 'At least one service is required' : 'Remove service'}
              >
                <Icon name="trash" size={18} />
              </button>
            </div>
          ))}
        </div>
        <button type="button" className="btn btn-secondary btn-sm add-service-btn" onClick={addService}>
          <Icon name="plus" size={16} />
          Add service
        </button>
      </section>

      {/* 3. Hours */}
      <section className="form-card">
        <div className="form-card-head">
          <span className="form-step">3</span>
          <div>
            <h2>Hours and slots</h2>
            <p>When callers can book, and how far apart appointment start times are.</p>
          </div>
        </div>

        <div className="slot-picker">
          <div className="field">
            <label htmlFor="clinic-slot">Appointment start times every</label>
            <select
              id="clinic-slot"
              value={values.slotMinutes}
              onChange={(event) => updateField('slotMinutes', Number(event.target.value))}
            >
              {SLOT_OPTIONS.map((minutes) => (
                <option key={minutes} value={minutes}>
                  {minutes} minutes
                </option>
              ))}
            </select>
          </div>
          <p className="field-hint slot-hint">
            Example: with 15-minute slots and 9:00 AM to 5:00 PM hours, a 30-minute service can start at 9:00 AM, 9:15 AM,
            9:30 AM, and so on. A longer service blocks every slot it overlaps.
          </p>
        </div>

        <div className="hours-list">
          {WEEKDAYS.map((day) => {
            const dayHours = values.hours[day.value];
            return (
              <div className={`hours-row${dayHours.open ? '' : ' is-closed'}`} key={day.value}>
                <label className="hours-toggle">
                  <input
                    type="checkbox"
                    checked={dayHours.open}
                    onChange={(event) => handleHoursChange(day.value, { open: event.target.checked })}
                  />
                  <span className="switch" aria-hidden="true" />
                  <span className="hours-day">{day.label}</span>
                </label>
                {dayHours.open ? (
                  <div className="hours-times">
                    <label className="sr-only" htmlFor={`open-${day.value}`}>
                      {day.label} opening time
                    </label>
                    <input
                      id={`open-${day.value}`}
                      type="time"
                      step={300}
                      value={dayHours.start}
                      onChange={(event) => handleHoursChange(day.value, { start: event.target.value })}
                    />
                    <span className="hours-dash">to</span>
                    <label className="sr-only" htmlFor={`close-${day.value}`}>
                      {day.label} closing time
                    </label>
                    <input
                      id={`close-${day.value}`}
                      type="time"
                      step={300}
                      value={dayHours.end}
                      onChange={(event) => handleHoursChange(day.value, { end: event.target.value })}
                    />
                    <span className="hours-preview">
                      {formatTime(dayHours.start)} – {formatTime(dayHours.end)}
                    </span>
                  </div>
                ) : (
                  <span className="hours-closed-label">Closed</span>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {error ? (
        <div className="form-error-box" role="alert">
          <Icon name="close" size={17} />
          <span>{error}</span>
        </div>
      ) : null}

      <div className="form-actions">
        <Link href={editing ? `/clinics/${clinic?.id}` : '/clinics'} className="btn btn-ghost">
          Cancel
        </Link>
        <button type="submit" className="btn btn-primary btn-lg" disabled={saving}>
          {saving ? 'Saving…' : editing ? 'Save changes' : 'Create clinic and try a call'}
          {!saving ? <Icon name={editing ? 'check' : 'arrowRight'} size={18} /> : null}
        </button>
      </div>
      {!editing ? (
        <p className="form-footnote">
          New clinics start with a few sample services and weekday hours. Change anything before you save.
        </p>
      ) : null}
    </form>
  );
}
