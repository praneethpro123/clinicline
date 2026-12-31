'use client';

import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { addLead } from '@/lib/store';
import type { Lead } from '@/lib/types';
import { Icon } from './Icons';

const PLAN_OPTIONS = [
  'Starter — $49/month',
  'Growth — $99/month',
  'Multi-site — $199/month',
  'Not sure yet',
];

const EMPTY_FORM = {
  name: '',
  clinicName: '',
  email: '',
  phone: '',
  plan: PLAN_OPTIONS[1],
  message: '',
};

export function ContactForm() {
  const [values, setValues] = useState(EMPTY_FORM);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState<Lead | null>(null);

  function update(field: keyof typeof EMPTY_FORM, value: string) {
    setValues((current) => ({ ...current, [field]: value }));
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = values.name.trim();
    const clinicName = values.clinicName.trim();
    const email = values.email.trim();
    const phone = values.phone.trim();
    const message = values.message.trim();

    if (!name || !clinicName || !email) {
      setError('Please fill in your name, clinic name, and email.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setError('Please enter a valid email address.');
      return;
    }
    setError('');
    const lead = addLead({ name, clinicName, email, phone, plan: values.plan, message });
    setSaved(lead);
  }

  if (saved) {
    return (
      <div className="form-success" role="status">
        <span className="success-icon">
          <Icon name="check" size={26} />
        </span>
        <h3>Request saved, {saved.name.split(' ')[0]}.</h3>
        <p>
          We have your request for <strong>{saved.clinicName}</strong> on the <strong>{saved.plan}</strong> plan.
        </p>
        <p className="demo-note">
          Demo mode: this form has no email server yet. The request is stored in this browser and appears in the{' '}
          <Link href="/clinics#leads">clinic portal under Sales leads</Link>.
        </p>
        <button
          type="button"
          className="btn btn-secondary"
          onClick={() => {
            setSaved(null);
            setValues({ ...EMPTY_FORM, plan: saved.plan });
          }}
        >
          Send another request
        </button>
      </div>
    );
  }

  return (
    <form className="contact-form" onSubmit={handleSubmit} noValidate>
      <div className="form-row">
        <div className="field">
          <label htmlFor="lead-name">Your name</label>
          <input
            id="lead-name"
            name="name"
            autoComplete="name"
            placeholder="Alex Morgan"
            value={values.name}
            onChange={(event) => update('name', event.target.value)}
          />
        </div>
        <div className="field">
          <label htmlFor="lead-clinic">Clinic or business name</label>
          <input
            id="lead-clinic"
            name="clinicName"
            autoComplete="organization"
            placeholder="Harbor Family Clinic"
            value={values.clinicName}
            onChange={(event) => update('clinicName', event.target.value)}
          />
        </div>
      </div>
      <div className="form-row">
        <div className="field">
          <label htmlFor="lead-email">Work email</label>
          <input
            id="lead-email"
            name="email"
            type="email"
            autoComplete="email"
            placeholder="alex@yourclinic.com"
            value={values.email}
            onChange={(event) => update('email', event.target.value)}
          />
        </div>
        <div className="field">
          <label htmlFor="lead-phone">
            Phone <span className="optional">(optional)</span>
          </label>
          <input
            id="lead-phone"
            name="phone"
            type="tel"
            autoComplete="tel"
            placeholder="(555) 010-0000"
            value={values.phone}
            onChange={(event) => update('phone', event.target.value)}
          />
        </div>
      </div>
      <div className="field">
        <label htmlFor="lead-plan">Plan you are interested in</label>
        <select id="lead-plan" name="plan" value={values.plan} onChange={(event) => update('plan', event.target.value)}>
          {PLAN_OPTIONS.map((plan) => (
            <option key={plan} value={plan}>
              {plan}
            </option>
          ))}
        </select>
      </div>
      <div className="field">
        <label htmlFor="lead-message">
          What would you like to fix? <span className="optional">(optional)</span>
        </label>
        <textarea
          id="lead-message"
          name="message"
          rows={3}
          placeholder="We miss calls at lunch and after 5 pm. We would like to book appointments automatically."
          value={values.message}
          onChange={(event) => update('message', event.target.value)}
        />
      </div>
      {error ? (
        <p className="form-error" role="alert">
          {error}
        </p>
      ) : null}
      <button type="submit" className="btn btn-primary btn-lg btn-block">
        Request early access
        <Icon name="arrowRight" size={18} />
      </button>
      <p className="form-fineprint">
        Free demo version. No payment is taken. Requests stay in this browser until a form backend is connected.
      </p>
    </form>
  );
}
