# ClinicLine — AI phone receptionist for clinics

ClinicLine is a multi-tenant receptionist demo for clinics and small service businesses. Each clinic gets its own name, greeting, services, opening hours, slot length, address and phone number. Callers can book, reschedule, cancel or ask questions by **voice in the browser** or by **text chat**. Every call and booking appears in a dashboard with the full transcript.

**It runs completely free.** No paid APIs, no paid voice minutes, no paid database, no paid hosting and no API keys. Voice uses the browser's built-in speech tools, the receptionist uses rules and keyword matching, and data is stored in the browser.

---

## What you get

- **Marketing and sales page** (`/`) with what the product does, benefits, three pricing tiers and an early-access contact form.
- **Clinic portal** (`/clinics`) listing every business. Two sample clinics are seeded on first launch.
- **Add a clinic** (`/clinics/new`) in about two minutes. Only the clinic name, address and one service are required. Sample services and weekday hours are pre-filled.
- **Settings per clinic** (`/clinics/[id]/settings`): clinic name, phone, address, greeting, services (name, minutes, optional price), opening hours for each weekday, and appointment slot length.
- **Call simulator** (`/clinics/[id]/call`):
  - **Voice call**: the browser listens with the Web Speech API (`SpeechRecognition`) and speaks replies with `speechSynthesis`.
  - **Text chat**: the same receptionist flow for callers with no microphone, or when voice is not supported.
  - Quick phrases, live captions while listening, a typing indicator, end-call and start-new-call controls.
- **Receptionist flow**:
  - Greets the caller with the clinic's own greeting.
  - Answers questions about opening hours, address, phone, services and prices.
  - **Books**: service → reason for visit → day → time → name → phone → confirm.
  - **Reschedules**: finds the appointment by 10-digit phone number, offers real openings, confirms, then moves it.
  - **Cancels**: finds the appointment, asks once more, then frees the slot.
  - Understands phrases like "tomorrow at 2 pm", "next Friday", "January 12", "first available", "the 2nd", spoken phone digits and "change the time to 3 pm".
  - Refuses closed days, past times, taken slots and times that do not fit the slot grid, and suggests nearby openings.
- **Dashboard** (`/clinics/[id]`): calls handled, upcoming appointments, bookings made by the receptionist, cancelled calls, a filterable appointment list, call history and the full transcript for each call.
- **Availability guard**: every booking action is checked again when it is saved, so two bookings cannot take the same slot (for example from two open tabs).
- **Sales leads list**: contact-form requests appear at the bottom of `/clinics` so you can test the sign-up path.

---

## Free stack

| Part | What it uses | Cost |
| --- | --- | --- |
| App | Next.js 16 (App Router), React 19, TypeScript, plain CSS | Free |
| Voice input | Browser `SpeechRecognition` / `webkitSpeechRecognition` | Free, no key |
| Voice output | Browser `speechSynthesis` | Free, no key |
| Receptionist logic | Rules and keyword matching in `lib/dialog.ts` | Free, no key |
| Data | Browser `localStorage` (one database per browser) | Free |
| Hosting | Vercel Hobby plan (free tier) or local Node.js | Free |

There is **no server database, no authentication, no email service, no payments and no AI API** in this version. You do not need to create any account to run it locally.

---

## Requirements

- Node.js **20.9 or newer** (Node 24 was used to build and test this project).
- npm.
- For voice: **Chrome or Edge** on desktop or Android. The page must be on `https://` or `localhost`, and you must allow microphone access. Text chat works in every modern browser.
- No environment variables are needed. `.env.example` contains only commented-out names for a future paid phone version.

---

## Run locally

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

Production check:

```bash
npm run build
npm start
```

Other scripts:

```bash
npm run typecheck   # TypeScript check
npm test            # Dialog, availability and seed-data tests
```

---

## Five-minute demo script

1. **Open the sales page** at [http://localhost:3000](http://localhost:3000). Scroll through the benefits, pricing and FAQ. Submit the contact form at the bottom.
2. **Open the clinic portal** at [http://localhost:3000/clinics](http://localhost:3000/clinics). You will see two sample clinics and, at the bottom, the lead you just submitted under **Sales leads**.
3. **Add a clinic** with **Add clinic**. Enter a name, address and greeting, change a service or hours if you like, then press **Create clinic and try a call**. You land on that clinic's call simulator.
4. **Make a booking by voice** (Chrome or Edge):
   - Press **Start voice call** and allow microphone access.
   - The receptionist speaks the greeting, then the status says "Listening… speak now".
   - Try: "I'd like to book a general consultation."
   - Answer the questions: reason for visit, day (for example "tomorrow at 10 am"), name, phone number.
   - Say "yes" when asked to confirm. The booking is saved immediately.
   - Press **End call**, then open the dashboard to see the booking and transcript.
   - If voice does not work on your machine, type your replies in the box under the transcript. The call continues. You can also press **Speak instead** in a voice call after typing.
5. **Make a booking by text**: press **Start text chat** (or click one of the "Try saying" chips). Type:
   `I'd like to book an appointment` → choose a service → give a reason → `tomorrow at 2 pm` → your name → your phone → `yes`.
6. **Check the dashboard**: open the clinic's **Dashboard** tab. See the stats, the new appointment under **Appointments**, the call in **Call history**, and the full transcript when you select that call.
7. **Try reschedule or cancel**:
   - Start a new call as the same caller (use the phone number you gave, for example `555 010 1101` from the sample data), say "I need to reschedule my appointment", give the phone number, then pick a new day and time.
   - Or say "I want to cancel my appointment" and give the phone number.
   - Sample bookings in the seeded Harbor Family Clinic: phone `(555) 010-1101` (Maria Lopez, confirmed) and `(555) 010-2202` (James Carter, rescheduled). Bright Smile Dental has `(555) 010-4404` (Priya Shah, confirmed).
8. **Try questions**: "What are your hours?", "Where are you located?", "How much is a cleaning?", "What services do you offer?"
9. **Edit the clinic**: open **Settings**, change the greeting or hours, save, and try another call. Changes apply to new calls right away.

---

## Deploy free on Vercel

The app needs no server database, no secrets and no environment variables. The Vercel Hobby (free) plan is enough. No credit card or paid add-on is needed.

### 1. Put the project on GitHub

1. Sign in at [github.com](https://github.com) and choose **New repository**.
2. Enter a name, for example `clinicline`. Do not add a README, `.gitignore` or license, because this project already has them. Choose **Create repository**.
3. In the project folder, add the empty GitHub repository as `origin`. Replace `YOUR-USERNAME` with your GitHub user name:
   ```bash
   git remote add origin https://github.com/YOUR-USERNAME/clinicline.git
   ```
   If Git says `origin already exists`, update it instead:
   ```bash
   git remote set-url origin https://github.com/YOUR-USERNAME/clinicline.git
   ```
4. Make sure your branch is called `main`, then push:
   ```bash
   git branch -M main
   git push -u origin main
   ```
   If you prefer the name `master`, use `git branch -M master` and `git push -u origin master` instead. GitHub and Vercel accept either name, as long as they match.
5. Refresh GitHub and check that the project files are there. If the repository default branch is `master` but you pushed `main`, open the repository's **Settings → Branches** and change the default branch to `main` (or keep `master` and set it in Vercel below).

### 2. Deploy on Vercel

1. Go to [vercel.com](https://vercel.com) and sign in or sign up with the free **Hobby** plan.
2. Choose **Add New → Project**.
3. Find your GitHub repository and choose **Import**. If Vercel asks for access, allow it to read the repository.
4. Keep the default settings: Framework Preset **Next.js**, Root Directory `./`, and the default Build, Output and Install commands. Do not change them.
5. Check the Node.js version. Open **Settings → General → Node.js Version** and choose **22.x**, or keep the default if it is 22.x or newer. The app needs Node.js 20.9 or newer.
6. Add **no environment variables**. The app needs none.
7. Press **Deploy**. Vercel gives you an `https://…vercel.app` address with a free HTTPS certificate, which browser voice needs.

If your GitHub default branch is `master` and Vercel does not pick the branch you pushed, open **Settings → Git → Production Branch** in Vercel, choose the branch you pushed, and deploy again.

That is it. Vercel serves the pages and the browser does the rest.

**Important for a live demo:** each visitor's data is saved in **that visitor's own browser**. A clinic that adds itself and books calls sees those changes only on its own device. **Clinic leads submitted on a visitor's phone do not reach the founder yet.** That is the trade-off of staying at zero cost with browser storage. Before using the site to collect real leads, connect the contact form to a free form service or a small backend. Before selling to real clinics, move the data layer to a shared database with login. See "Not built yet" below.

You can also run it for free on any machine with Node.js using `npm run build && npm start`, or on another free Node host. Vercel is the least work.

---

## Data, reset, and limits of browser storage

- Everything is stored under one `localStorage` key: `clinicline.db.v1`.
- Data is per browser and per device. It is not shared between the founder, the clinic and the caller.
- Tabs in the same browser stay in sync.
- To reset the demo, open the browser console on the site and run:

  ```js
  localStorage.removeItem('clinicline.db.v1');
  location.reload();
  ```

  The two sample clinics and their demo calls come back.
- If storage is blocked, the app keeps working in memory for that tab, but changes disappear on refresh.
- A booking made by the receptionist is stored in the same browser as the clinic dashboard in this demo. On the deployed site, that means the caller and the clinic must use the same browser profile to see the same data. This is fine for a founder demo, not for real patients.

---

## About voice (free browser version)

- **Speak**: Chrome and Edge expose `SpeechRecognition` / `webkitSpeechRecognition`. The app asks for microphone access, shows what it hears, then sends the final sentence to the receptionist.
- **Listen**: replies are spoken with `speechSynthesis`, using an English voice when the browser has one.
- **No key and no bill**: there is no Twilio account, no paid voice minutes and no AI API. In Chrome, the browser's speech recognition may use an online speech service as part of the browser; it needs a network connection, but it requires no key from you and costs nothing.
- **Not supported**: Firefox and some in-app browsers do not offer speech recognition. The page detects this, disables the voice button, explains why, and keeps text chat working. Safari support varies by version.
- **Fallback**: text input is always present during a call. If recognition fails or hears nothing, the page shows a plain message and you can type.
- **Privacy**: the simulator sends call transcripts to the browser store only. Do not use real patient health information in this demo.

---

## Real phone numbers are not included

This version does **not** answer real phone calls and does not have a phone number. Real phone numbers and real phone minutes need a provider such as **Twilio** (or a similar service), and those services cost money. `.env.example` has commented placeholder names for that future step; **no code reads them and nothing here requires them.**

The receptionist logic is separate from the browser voice layer. When the founder is ready to pay for a real line, the same dialog engine and booking actions can sit behind a phone webhook instead of the browser microphone.

---

## How the code is organized

```text
app/
  page.tsx                     Sales page
  layout.tsx                   Root layout and metadata
  globals.css                  All styles (responsive, no CSS framework)
  clinics/page.tsx             Clinic list, sale leads
  clinics/new/page.tsx         Add clinic
  clinics/[id]/page.tsx        Clinic dashboard
  clinics/[id]/settings/page.tsx  Edit clinic
  clinics/[id]/call/page.tsx   Call simulator
components/
  SiteHeader.tsx, AppHeader.tsx, Brand.tsx, Icons.tsx
  ContactForm.tsx              Saves sales leads in the browser
  ClinicForm.tsx               Add / edit a clinic with validation
  ClinicTabs.tsx               Dashboard / Call simulator / Settings tabs
  Dashboard.tsx                Stats, appointments, call history, transcript
  CallExperience.tsx           Browser voice, text chat, call saving
  Badges.tsx, PortalStates.tsx
hooks/
  useDB.ts                     Loads and subscribes to browser data
lib/
  types.ts                     Clinic, Service, Appointment, Call, Lead
  time.ts                      Local date/time parsing and formatting
  availability.ts              Slot generation and validation
  dialog.ts                    Pure receptionist brain (rules only)
  seed.ts                      Two sample clinics with demo calls
  store.ts                     localStorage layer and booking actions
  id.ts
tests/
  dialog.test.ts               Booking, reschedule, cancel, questions, seed checks
```

### The receptionist brain

`respond(clinic, appointments, state, rawInput, now)` in `lib/dialog.ts` is a pure function. It returns:

- the next dialog state,
- the reply text,
- an optional action (`book`, `reschedule` or `cancel`).

`lib/dialog.ts` never writes data. `CallExperience.tsx` passes the action to `applyDialogAction` in `lib/store.ts`, which checks the slot one more time and writes the appointment, cancels it or moves it. This keeps the rules testable, and it is the seam where a free AI model could be added later: call the model from a server route, map its structured result onto the same state and actions, and keep the rule engine as the fallback. No AI key is needed today.

### Adding or changing a clinic

Use the portal, or add a fixture in `lib/seed.ts` for demo data. A clinic needs a name, address, greeting, slot length, at least one open day and at least one service. Each service has a name, a duration in minutes and an optional display price.

---

## Testing

```bash
npm test
```

The tests use Node's test runner through `tsx`. They cover date/time parsing, slot generation, overlap and lead-time rules, a full typed booking, a closed day, taken and off-grid times, changing a booking at confirmation, reschedule, cancel, choosing between two appointments, questions, fallbacks, spoken phone digits, and seed-data validity.

Type check and production build:

```bash
npm run typecheck
npm run build
```

---

## Not built yet (honest limits)

- No shared server database. Data lives in each browser.
- No login, staff accounts, roles or password reset. Anyone in the browser can open the portal.
- No real phone number, inbound calls, SMS or email notifications.
- No real payment or subscription billing. Pricing tiers are on the sales page only.
- No AI model. Understanding is rule and keyword based, in English only.
- The contact form does not send email. Leads are stored in the browser.
- Browser voice depends on Chrome or Edge and a network connection for speech recognition.
- No medical-record integration, insurance checks, reminders or waitlist.
- No accessibility audit or load test has been run. The UI has labels, keyboard focus styles and reduced-motion support.

These are deliberate cuts to keep the first version free and fast to try.

---

## What the founder needs to decide next

1. **First customer niche.** Dental, family medicine, physiotherapy or a mix? The sample data covers a family clinic and a dental clinic, but the first sales page and demo should speak to one niche.
2. **Price and offer.** The page suggests $49 / $99 / $199 per month. Validate that with five real clinic owners before building billing. Decide whether the first pilot is free, paid, or a deposit.
3. **Shared data and login.** Browser storage is enough for a demo, not for a clinic and its patients on different devices. The next technical step is a free-tier shared database plus simple accounts, or keeping the demo as a sales tool until someone pays.
4. **Real phone line.** If clinics need a real phone number, choose a provider (Twilio is the common one), confirm the monthly number cost and per-minute price, and decide who pays for it: the clinic or ClinicLine inside the plan. This is the first real cost.
5. **AI model later.** The rule engine handles the main flows. Decide later whether to add a free or paid language model for unusual phrasing, after real calls show where rules fail.
6. **Lead delivery.** Before promoting the sales page, connect the contact form to something the founder can check from any device (for example a free form service or email API).
