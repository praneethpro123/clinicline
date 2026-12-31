import Link from 'next/link';
import { ContactForm } from '@/components/ContactForm';
import { Icon, type IconName } from '@/components/Icons';
import { SiteHeader } from '@/components/SiteHeader';

const FEATURES: { icon: IconName; title: string; text: string }[] = [
  {
    icon: 'phone',
    title: 'Answers in your clinic name',
    text: 'Every call opens with your own greeting. Callers know they reached the right place, not a generic robot.',
  },
  {
    icon: 'calendar',
    title: 'Books real appointments',
    text: 'Collects the service, reason for visit, name and phone. Then it books the first free slot in your real schedule.',
  },
  {
    icon: 'refresh',
    title: 'Handles changes',
    text: 'Callers can move or cancel an appointment by phone number. The old slot opens up and the new slot is checked.',
  },
  {
    icon: 'message',
    title: 'Answers common questions',
    text: 'Hours, address, services and prices are answered from your clinic settings, so your team gets fewer repeat calls.',
  },
  {
    icon: 'clock',
    title: 'Follows your hours',
    text: 'Set opening hours, slot length and service lengths for each clinic. Closed days are never offered.',
  },
  {
    icon: 'grid',
    title: 'Shows every call and booking',
    text: 'The dashboard keeps every booking and the full transcript of every call, so nothing gets lost on a sticky note.',
  },
];

const STEPS = [
  {
    number: '01',
    title: 'Add your clinic',
    text: 'Enter the clinic name, address, greeting, services and hours. Sensible defaults make it a two-minute job.',
  },
  {
    number: '02',
    title: 'Share your call page',
    text: 'Callers open your page, tap Start voice call and talk. No microphone? The text chat does the same job.',
  },
  {
    number: '03',
    title: 'Check the dashboard',
    text: 'Bookings land in your schedule. Open any call to read the full transcript and see how it was handled.',
  },
];

const PRICING = [
  {
    name: 'Starter',
    price: '$49',
    tagline: 'For a solo practice that wants every call covered.',
    features: ['1 clinic location', 'Up to 5 services', 'Browser voice and text receptionist', 'Appointment dashboard', 'Full call transcripts', 'Email support'],
    cta: 'Start with Starter',
    featured: false,
  },
  {
    name: 'Growth',
    price: '$99',
    tagline: 'For busy clinics that run on their schedule.',
    features: ['Everything in Starter', 'Unlimited services', 'Custom greeting, hours and slots', 'Priority onboarding', 'Early access to real phone numbers', 'Email and chat support'],
    cta: 'Choose Growth',
    featured: true,
  },
  {
    name: 'Multi-site',
    price: '$199',
    tagline: 'For teams that manage more than one location.',
    features: ['Everything in Growth', 'Up to 5 clinic locations', 'One portal for every location', 'Separate settings for each clinic', 'Central setup and changes', 'Priority support'],
    cta: 'Talk to us',
    featured: false,
  },
];

export default function HomePage() {
  return (
    <>
      <SiteHeader />
      <main>
        {/* ---------- Hero ---------- */}
        <section className="hero">
          <div className="container hero-grid">
            <div className="hero-copy">
              <span className="eyebrow">
                <span className="eyebrow-dot" />
                AI phone receptionist for clinics
              </span>
              <h1>
                Every patient call <em>answered.</em> Every open slot <span className="marker">filled.</span>
              </h1>
              <p className="hero-lead">
                ClinicLine greets callers in your clinic&apos;s name, books real appointments into your schedule, and
                answers common questions. During lunch. After hours. On the weekend. Every day.
              </p>
              <div className="hero-actions">
                <Link href="/clinics/harbor-family/call" className="btn btn-primary btn-lg">
                  <Icon name="mic" size={19} />
                  Try a live call
                </Link>
                <a href="#pricing" className="btn btn-secondary btn-lg">
                  See pricing
                  <Icon name="arrowRight" size={17} />
                </a>
              </div>
              <ul className="hero-points">
                <li>
                  <Icon name="checkCircle" size={18} />
                  No phone hardware
                </li>
                <li>
                  <Icon name="checkCircle" size={18} />
                  No API keys
                </li>
                <li>
                  <Icon name="checkCircle" size={18} />
                  Free browser demo
                </li>
              </ul>
              <p className="hero-note">Voice works best in Chrome or Edge. Text chat works in every browser.</p>
            </div>

            <div className="hero-stage" aria-hidden="true">
              <div className="hero-orbit hero-orbit-one" />
              <div className="hero-orbit hero-orbit-two" />
              <div className="float-card float-top">
                <span className="float-icon">
                  <Icon name="clock" size={19} />
                </span>
                <div>
                  <strong>24/7</strong>
                  <span>Calls answered</span>
                </div>
              </div>
              <div className="float-card float-bottom">
                <span className="float-icon float-icon-accent">
                  <Icon name="calendar" size={19} />
                </span>
                <div>
                  <strong>Booked after hours</strong>
                  <span>Added to your schedule</span>
                </div>
              </div>

              <div className="call-demo-card">
                <div className="call-demo-head">
                  <span className="clinic-avatar">H</span>
                  <div className="call-demo-who">
                    <strong>Harbor Family Clinic</strong>
                    <span>Receptionist · on a call</span>
                  </div>
                  <span className="live-pill">
                    <span className="live-dot" />
                    Live
                  </span>
                </div>

                <div className="wave-row">
                  {[10, 22, 34, 18, 40, 26, 14, 30, 44, 20, 32, 16, 24, 10, 18].map((height, index) => (
                    <span key={index} style={{ height: `${height}px`, animationDelay: `${index * 0.08}s` }} />
                  ))}
                </div>

                <div className="mini-transcript">
                  <div className="mini-turn caller">
                    <span>Caller</span>
                    <p>Hi, I&apos;d like to book a check-up for tomorrow morning.</p>
                  </div>
                  <div className="mini-turn bot">
                    <span>ClinicLine</span>
                    <p>Of course. I have 9:30 AM or 10:15 AM. Which works better?</p>
                  </div>
                  <div className="mini-turn caller">
                    <span>Caller</span>
                    <p>9:30, please. My name is Maria Lopez.</p>
                  </div>
                  <div className="mini-turn bot">
                    <span>ClinicLine</span>
                    <p>You&apos;re booked for tomorrow at 9:30 AM. See you then, Maria.</p>
                  </div>
                </div>

                <div className="booked-toast">
                  <span className="booked-check">
                    <Icon name="check" size={18} />
                  </span>
                  <div>
                    <strong>Appointment booked</strong>
                    <span>General consultation · Tomorrow, 9:30 AM</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ---------- Audience strip ---------- */}
        <div className="audience-strip">
          <div className="container audience-inner">
            <span>Built for</span>
            <div className="audience-tags">
              <span>Dental practices</span>
              <span>Family medicine</span>
              <span>Physiotherapy</span>
              <span>Chiropractic</span>
              <span>Wellness studios</span>
              <span>Small service businesses</span>
            </div>
          </div>
        </div>

        {/* ---------- Benefits ---------- */}
        <section className="section" id="benefits">
          <div className="container benefit-band">
            <div className="benefit-copy">
              <span className="eyebrow eyebrow-light">
                <span className="eyebrow-dot" />
                Why clinics switch
              </span>
              <h2>A missed call is a missed patient.</h2>
              <p>
                Your front desk is helping the person in front of them. The phone rings. Someone is on lunch. It is
                6:10 pm. The caller hangs up and calls the next clinic. ClinicLine makes sure that call is still
                answered, booked and written down.
              </p>
              <Link href="/clinics/new" className="btn btn-light">
                Set up your clinic
                <Icon name="arrowRight" size={17} />
              </Link>
            </div>
            <div className="benefit-list">
              <div className="benefit-item">
                <span className="benefit-num">01</span>
                <div>
                  <h3>Never miss a call</h3>
                  <p>Every caller gets a friendly answer and a clear next step, even when your team is busy.</p>
                </div>
              </div>
              <div className="benefit-item">
                <span className="benefit-num">02</span>
                <div>
                  <h3>Book 24/7</h3>
                  <p>Appointments go into your real availability at night, on weekends and during holidays.</p>
                </div>
              </div>
              <div className="benefit-item">
                <span className="benefit-num">03</span>
                <div>
                  <h3>Free your front desk</h3>
                  <p>Your team stays with the patient in the room. Routine calls and questions handle themselves.</p>
                </div>
              </div>
              <div className="benefit-item">
                <span className="benefit-num">04</span>
                <div>
                  <h3>See everything</h3>
                  <p>Bookings, cancellations, questions and full transcripts sit in one calm dashboard.</p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ---------- Features ---------- */}
        <section className="section section-soft" id="features">
          <div className="container">
            <div className="section-head">
              <span className="eyebrow">What it does</span>
              <h2>One receptionist for every routine call.</h2>
              <p>
                ClinicLine handles the calls that fill your calendar, so your team can handle the people in your
                waiting room.
              </p>
            </div>
            <div className="feature-grid">
              {FEATURES.map((feature) => (
                <article className="feature-card" key={feature.title}>
                  <span className="feature-icon">
                    <Icon name={feature.icon} size={23} />
                  </span>
                  <h3>{feature.title}</h3>
                  <p>{feature.text}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* ---------- How it works ---------- */}
        <section className="section" id="how-it-works">
          <div className="container">
            <div className="section-head">
              <span className="eyebrow">How it works</span>
              <h2>From first login to first booking in minutes.</h2>
              <p>No new phone system. No hardware. Add your clinic and try a call in the browser right now.</p>
            </div>
            <div className="steps-grid">
              {STEPS.map((step) => (
                <article className="step-card" key={step.number}>
                  <span className="step-number">{step.number}</span>
                  <h3>{step.title}</h3>
                  <p>{step.text}</p>
                </article>
              ))}
            </div>
            <div className="steps-cta">
              <Link href="/clinics/harbor-family/call" className="btn btn-primary">
                <Icon name="mic" size={18} />
                Try the demo call
              </Link>
              <Link href="/clinics" className="btn btn-secondary">
                Open the clinic portal
                <Icon name="arrowRight" size={17} />
              </Link>
            </div>
          </div>
        </section>

        {/* ---------- Pricing ---------- */}
        <section className="section section-pricing" id="pricing">
          <div className="container">
            <div className="section-head">
              <span className="eyebrow">Simple pricing</span>
              <h2>Less than one missed patient.</h2>
              <p>Pick a plan that fits your clinic. Start with a free demo clinic today. No credit card needed to try it.</p>
            </div>
            <div className="pricing-grid">
              {PRICING.map((plan) => (
                <article className={`price-card${plan.featured ? ' is-featured' : ''}`} key={plan.name}>
                  {plan.featured ? <span className="popular-tag">Most popular</span> : null}
                  <h3>{plan.name}</h3>
                  <p className="price-tagline">{plan.tagline}</p>
                  <div className="price-row">
                    <span className="price-amount">{plan.price}</span>
                    <span className="price-unit">/ month</span>
                  </div>
                  <ul className="price-features">
                    {plan.features.map((feature) => (
                      <li key={feature}>
                        <Icon name="check" size={16} />
                        {feature}
                      </li>
                    ))}
                  </ul>
                  <a href="#contact" className={`btn btn-block ${plan.featured ? 'btn-light' : 'btn-secondary'}`}>
                    {plan.cta}
                  </a>
                </article>
              ))}
            </div>
            <p className="pricing-note">
              <Icon name="shield" size={17} />
              <span>
                <strong>Early-access note:</strong> this free version answers calls in a web browser. Real phone numbers
                and real phone minutes need a paid phone provider such as Twilio, billed separately. We will help pilot
                clinics connect a real line during onboarding.
              </span>
            </p>
          </div>
        </section>

        {/* ---------- FAQ ---------- */}
        <section className="section section-soft" id="faq">
          <div className="container faq-wrap">
            <div className="section-head section-head-left">
              <span className="eyebrow">Questions, answered</span>
              <h2>Good to know before you try it.</h2>
            </div>
            <div className="faq-list">
              <details open>
                <summary>Can I try it without a phone number or a credit card?</summary>
                <p>
                  Yes. Open the demo clinic, tap <strong>Start voice call</strong> or <strong>Start text chat</strong>, and
                  make a booking. The whole flow works in your browser with no accounts and no keys.
                </p>
              </details>
              <details>
                <summary>Is this a real phone number?</summary>
                <p>
                  Not yet. This version answers through your browser&apos;s microphone and speakers. A real phone line
                  needs a provider such as Twilio, which costs money. The receptionist logic and booking flow are the
                  same ones a real line would use.
                </p>
              </details>
              <details>
                <summary>Can I run more than one clinic?</summary>
                <p>
                  Yes. Each clinic has its own name, greeting, services, hours, address, bookings and call history. Add
                  as many as you like from the clinic portal and switch between them from the Clinics page.
                </p>
              </details>
              <details>
                <summary>Where does the demo keep my data?</summary>
                <p>
                  In this browser only. There is no server database and no login in the free demo. Clearing your browser
                  data resets the demo. A shared database and staff accounts are the next step for live clinics.
                </p>
              </details>
            </div>
          </div>
        </section>

        {/* ---------- Contact ---------- */}
        <section className="section section-contact" id="contact">
          <div className="container contact-grid">
            <div className="contact-copy">
              <span className="eyebrow eyebrow-light">
                <span className="eyebrow-dot" />
                Early access
              </span>
              <h2>Let your phones answer themselves.</h2>
              <p>
                Tell us about your clinic and the calls you miss most. We will help you set up your greeting, services
                and hours, then show you how a live phone line can connect.
              </p>
              <ul className="contact-points">
                <li>
                  <span>
                    <Icon name="check" size={16} />
                  </span>
                  A demo clinic set up with your services and hours
                </li>
                <li>
                  <span>
                    <Icon name="check" size={16} />
                  </span>
                  A walkthrough of calls, bookings and transcripts
                </li>
                <li>
                  <span>
                    <Icon name="check" size={16} />
                  </span>
                  A clear price for your call volume, with no long contract
                </li>
              </ul>
              <div className="contact-try">
                <p>Not ready to talk? Set up a clinic and test it first.</p>
                <Link href="/clinics/new" className="text-link text-link-light">
                  Create a free demo clinic
                  <Icon name="arrowRight" size={16} />
                </Link>
              </div>
            </div>
            <div className="contact-card">
              <div className="contact-card-head">
                <h3>Request early access</h3>
                <p>Tell us a little about your clinic. It takes under a minute.</p>
              </div>
              <ContactForm />
            </div>
          </div>
        </section>
      </main>

      <footer className="site-footer">
        <div className="container footer-grid">
          <div className="footer-brand">
            <span className="brand brand-light">
              <span className="brand-mark">
                <Icon name="phone" size={17} />
              </span>
              <span className="brand-word">
                Clinic<span>Line</span>
              </span>
            </span>
            <p>The friendly phone receptionist for clinics and small service businesses.</p>
          </div>
          <div className="footer-col">
            <strong>Product</strong>
            <a href="#features">What it does</a>
            <a href="#pricing">Pricing</a>
            <a href="#how-it-works">How it works</a>
            <a href="#faq">FAQ</a>
          </div>
          <div className="footer-col">
            <strong>Try it</strong>
            <Link href="/clinics/harbor-family/call">Demo call</Link>
            <Link href="/clinics">Clinic portal</Link>
            <Link href="/clinics/new">Add a clinic</Link>
            <Link href="/clinics/harbor-family">Sample dashboard</Link>
          </div>
          <div className="footer-col footer-note">
            <strong>A note on honesty</strong>
            <p>
              This early-access demo uses browser voice and local browser storage. Real phone numbers need a paid phone
              provider and are not connected yet.
            </p>
          </div>
        </div>
        <div className="container footer-bottom">
          <span>© {new Date().getFullYear()} ClinicLine. Early-access demo.</span>
          <span>Built to run free, from day one.</span>
        </div>
      </footer>
    </>
  );
}
