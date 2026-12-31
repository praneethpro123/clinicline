'use client';

import Link from 'next/link';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { applyDialogAction, loadDB, upsertCall } from '@/lib/store';
import { initialDialogState, respond, type DialogResult, type DialogState } from '@/lib/dialog';
import type { Call, CallChannel, CallTurn, Clinic, Weekday } from '@/lib/types';
import { WEEKDAYS } from '@/lib/types';
import { defaultGreeting, describeDayHours, formatDateLong, formatPhone, formatPrice, formatTime } from '@/lib/time';
import { makeId } from '@/lib/id';
import { CallOutcomeBadge, ChannelBadge } from './Badges';
import { Icon } from './Icons';

type Phase = 'idle' | 'speaking' | 'listening' | 'thinking' | 'text' | 'ended';

/* Minimal shapes for the browser Speech Recognition API (not in the default DOM types). */
interface SpeechAlternativeLike {
  transcript: string;
  confidence: number;
}
interface SpeechResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechAlternativeLike;
}
interface SpeechEventLike {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: SpeechResultLike;
  };
}
interface SpeechErrorLike {
  error: string;
  message?: string;
}
interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  onstart: (() => void) | null;
  onresult: ((event: SpeechEventLike) => void) | null;
  onerror: ((event: SpeechErrorLike) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}
type SpeechRecognitionConstructor = new () => SpeechRecognitionLike;

function getRecognitionConstructor(): SpeechRecognitionConstructor | null {
  if (typeof window === 'undefined') return null;
  const candidate = window as unknown as {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  };
  return candidate.SpeechRecognition ?? candidate.webkitSpeechRecognition ?? null;
}

function recognitionErrorText(code: string): string {
  switch (code) {
    case 'no-speech':
      return "I didn't hear anything. Tap Speak instead to try again, or type your reply below.";
    case 'audio-capture':
      return 'No microphone was found. Check your microphone, or type your reply below.';
    case 'not-allowed':
    case 'service-not-allowed':
      return 'Microphone access is blocked. Allow the microphone in your browser, or type your reply below.';
    case 'network':
      return 'Voice recognition could not reach its speech service. Check your connection, or type your reply below.';
    case 'language-not-supported':
      return 'Voice recognition does not support English in this browser. Type your reply below.';
    default:
      return 'Voice input stopped. Tap Speak instead to try again, or type your reply below.';
  }
}

const ORDERED_DAYS: Weekday[] = [1, 2, 3, 4, 5, 6, 0];
const QUICK_PHRASES = ["I'd like to book an appointment.", 'What are your hours?', 'I need to reschedule.'];

export function CallExperience({ clinic }: { clinic: Clinic }) {
  const [call, setCall] = useState<Call | null>(null);
  const [phase, setPhase] = useState<Phase>('idle');
  const [voiceMode, setVoiceMode] = useState(false);
  const [voiceSupported, setVoiceSupported] = useState<boolean | null>(null);
  const [liveText, setLiveText] = useState('');
  const [input, setInput] = useState('');
  const [voiceError, setVoiceError] = useState('');

  const callRef = useRef<Call | null>(null);
  const dialogRef = useRef<DialogState>(initialDialogState);
  const activeRef = useRef(false);
  const voiceModeRef = useRef(false);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const finalTranscriptRef = useRef('');
  const speechSeqRef = useRef(0);
  const mountedRef = useRef(true);
  const transcriptRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const initial = clinic.name.trim().charAt(0).toUpperCase() || 'C';

  // Feature detection must run after mount so server and client HTML match.
  useEffect(() => {
    setVoiceSupported(Boolean(getRecognitionConstructor()));
  }, []);

  // Stop audio and close an open call when the caller leaves the page.
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      activeRef.current = false;
      voiceModeRef.current = false;
      speechSeqRef.current += 1;
      const recognition = recognitionRef.current;
      recognitionRef.current = null;
      if (recognition) {
        try {
          recognition.abort();
        } catch {
          // Already stopped.
        }
      }
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) window.speechSynthesis.cancel();
      const current = callRef.current;
      if (current && !current.endedAt) {
        const ended: Call = {
          ...current,
          endedAt: new Date().toISOString(),
          outcome: current.outcome === 'in_progress' ? 'answered' : current.outcome,
        };
        callRef.current = ended;
        upsertCall(ended);
      }
    };
  }, []);

  useEffect(() => {
    const element = transcriptRef.current;
    if (element) element.scrollTop = element.scrollHeight;
  }, [call?.turns.length, call?.id, phase]);

  function stopSpeaking() {
    speechSeqRef.current += 1;
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) window.speechSynthesis.cancel();
  }

  function speak(text: string, onDone: () => void) {
    stopSpeaking();
    const sequence = speechSeqRef.current;
    if (typeof window === 'undefined' || !('speechSynthesis' in window) || typeof SpeechSynthesisUtterance === 'undefined') {
      onDone();
      return;
    }
    const synthesizer = window.speechSynthesis;
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'en-US';
    utterance.rate = 1;
    utterance.pitch = 1;

    const voices = synthesizer.getVoices();
    const preferred =
      voices.find((voice) => /^en[-_]US$/i.test(voice.lang) && /(samantha|aria|jenny|zira|female|google us english)/i.test(voice.name)) ??
      voices.find((voice) => /^en/i.test(voice.lang) && voice.localService) ??
      voices.find((voice) => /^en/i.test(voice.lang));
    if (preferred) utterance.voice = preferred;

    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      if (sequence !== speechSeqRef.current) return;
      if (mountedRef.current) onDone();
    };
    utterance.onend = finish;
    utterance.onerror = finish;
    try {
      synthesizer.speak(utterance);
    } catch {
      finish();
    }
  }

  function stopListening() {
    const recognition = recognitionRef.current;
    recognitionRef.current = null;
    if (recognition) {
      try {
        recognition.abort();
      } catch {
        // Already stopped.
      }
    }
    finalTranscriptRef.current = '';
    if (mountedRef.current) setLiveText('');
  }

  function startListening() {
    if (!activeRef.current || !voiceModeRef.current) return;
    const Recognition = getRecognitionConstructor();
    if (!Recognition) {
      voiceModeRef.current = false;
      if (mountedRef.current) {
        setVoiceMode(false);
        setPhase('text');
        setVoiceError('Voice input is not available in this browser. Type your reply below.');
      }
      return;
    }
    if (recognitionRef.current) return;

    finalTranscriptRef.current = '';
    if (mountedRef.current) {
      setLiveText('');
      setVoiceError('');
    }

    const recognition = new Recognition();
    recognition.lang = 'en-US';
    recognition.interimResults = true;
    recognition.continuous = false;
    recognition.maxAlternatives = 1;

    recognition.onstart = () => {
      if (recognitionRef.current !== recognition) return;
      if (mountedRef.current) setPhase('listening');
    };

    recognition.onresult = (event) => {
      if (recognitionRef.current !== recognition) return;
      let interim = '';
      let final = '';
      for (let index = event.resultIndex; index < event.results.length; index += 1) {
        const result = event.results[index];
        const transcript = result[0]?.transcript ?? '';
        if (result.isFinal) final += transcript;
        else interim += transcript;
      }
      if (final.trim()) finalTranscriptRef.current = `${finalTranscriptRef.current} ${final}`.trim();
      if (mountedRef.current) setLiveText(`${finalTranscriptRef.current} ${interim}`.trim());
    };

    recognition.onerror = (event) => {
      if (recognitionRef.current !== recognition) return;
      if (event.error === 'aborted') return;
      voiceModeRef.current = false;
      if (mountedRef.current) {
        setVoiceMode(false);
        setPhase('text');
        setLiveText('');
        setVoiceError(recognitionErrorText(event.error));
      }
    };

    recognition.onend = () => {
      if (recognitionRef.current !== recognition) return;
      recognitionRef.current = null;
      const transcript = finalTranscriptRef.current.trim();
      finalTranscriptRef.current = '';
      if (mountedRef.current) setLiveText('');

      if (transcript) {
        handleUserText(transcript, true);
      } else if (activeRef.current && voiceModeRef.current) {
        // The browser stopped without a result and without an error event.
        voiceModeRef.current = false;
        if (mountedRef.current) {
          setVoiceMode(false);
          setPhase('text');
          setVoiceError("I didn't hear anything. Tap Speak instead to try again, or type your reply below.");
        }
      }
    };

    try {
      recognitionRef.current = recognition;
      recognition.start();
    } catch {
      recognitionRef.current = null;
      voiceModeRef.current = false;
      if (mountedRef.current) {
        setVoiceMode(false);
        setPhase('text');
        setVoiceError("Voice input couldn't start. Type your reply below.");
      }
    }
  }

  function handleUserText(rawText: string, viaVoice: boolean) {
    const text = rawText.trim();
    if (!text || !activeRef.current) return;
    const current = callRef.current;
    if (!current || current.endedAt) return;

    if (!viaVoice) {
      // Typing pauses hands-free voice. Stop listening and speaking first.
      voiceModeRef.current = false;
      if (mountedRef.current) setVoiceMode(false);
      stopListening();
      stopSpeaking();
    }

    if (mountedRef.current) {
      setPhase('thinking');
      setLiveText('');
      setVoiceError('');
      setInput('');
    }

    const at = new Date();
    const callerTurn: CallTurn = { id: makeId('turn'), role: 'caller', text, at: at.toISOString() };
    let nextCall: Call = { ...current, turns: [...current.turns, callerTurn] };

    const freshDb = loadDB();
    const freshClinic = freshDb.clinics.find((item) => item.id === clinic.id) ?? clinic;
    const freshAppointments = freshDb.appointments.filter((appointment) => appointment.clinicId === clinic.id);
    const stateBefore = dialogRef.current;
    let result: DialogResult = respond(freshClinic, freshAppointments, stateBefore, text, at);

    if (result.action) {
      const applied = applyDialogAction(clinic.id, result.action, current.id, current.channel);
      if (applied.ok) {
        nextCall = { ...nextCall, outcome: result.outcome ?? nextCall.outcome, appointmentId: applied.appointment.id };
      } else if (result.action.type === 'book') {
        // Very rare: another tab booked the slot between the check and the save.
        result = {
          state: { ...stateBefore, step: 'time' },
          reply: `Sorry, that time was just taken. What other time would you like on ${formatDateLong(stateBefore.date ?? '', false)}?`,
        };
      } else if (result.action.type === 'reschedule') {
        let reply = 'Sorry, that time was just taken. What other time would you like?';
        try {
          reply = `Sorry, that time was just taken. What other time would you like on ${formatDateLong(stateBefore.pendingDate ?? '', false)}?`;
        } catch {
          // Keep the simpler reply if there is no date to show.
        }
        result = { state: { ...stateBefore, step: 'reschedule_time' }, reply };
      } else {
        result = {
          ...result,
          reply: "Sorry, I couldn't cancel that appointment right now. Please try again or call the clinic.",
        };
      }
    }

    const reply = result.reply;
    const botTurn: CallTurn = { id: makeId('turn'), role: 'bot', text: reply, at: new Date().toISOString() };
    nextCall = {
      ...nextCall,
      turns: [...nextCall.turns, botTurn],
      callerName: result.state.name ?? nextCall.callerName,
      callerPhone: result.state.phone ?? nextCall.callerPhone,
    };
    dialogRef.current = result.state;

    if (result.ended) {
      const endedAt = new Date().toISOString();
      nextCall = {
        ...nextCall,
        endedAt,
        outcome: nextCall.outcome === 'in_progress' ? 'answered' : nextCall.outcome,
      };
      activeRef.current = false;
      voiceModeRef.current = false;
      if (mountedRef.current) setVoiceMode(false);
      callRef.current = nextCall;
      upsertCall(nextCall);
      if (mountedRef.current) setCall(nextCall);

      if (viaVoice && typeof window !== 'undefined' && 'speechSynthesis' in window) {
        if (mountedRef.current) setPhase('speaking');
        speak(reply, () => {
          if (mountedRef.current) setPhase('ended');
        });
      } else if (mountedRef.current) {
        setPhase('ended');
      }
      return;
    }

    callRef.current = nextCall;
    upsertCall(nextCall);
    if (mountedRef.current) setCall(nextCall);

    if (voiceModeRef.current) {
      if (mountedRef.current) setPhase('speaking');
      speak(reply, () => {
        if (mountedRef.current && activeRef.current && voiceModeRef.current) startListening();
      });
    } else if (mountedRef.current) {
      setPhase('text');
    }
  }

  function startCall(channel: CallChannel, initialPhrase?: string) {
    if (channel === 'voice' && !getRecognitionConstructor()) {
      setVoiceError('Voice calls are not supported in this browser. Use text chat instead.');
      return;
    }
    if (channel === 'voice' && typeof window !== 'undefined' && !('speechSynthesis' in window)) {
      setVoiceError('This browser can listen but cannot speak replies. Use Chrome or Edge for voice, or use text chat.');
      return;
    }

    stopListening();
    stopSpeaking();

    const startedAt = new Date();
    const greeting = clinic.greeting.trim() || defaultGreeting(clinic.name);
    const newCall: Call = {
      id: makeId('call'),
      clinicId: clinic.id,
      channel,
      startedAt: startedAt.toISOString(),
      outcome: 'in_progress',
      turns: [{ id: makeId('turn'), role: 'bot', text: greeting, at: startedAt.toISOString() }],
    };

    dialogRef.current = initialDialogState;
    callRef.current = newCall;
    activeRef.current = true;
    setCall(newCall);
    setVoiceError('');
    setLiveText('');
    setInput('');
    upsertCall(newCall);

    if (channel === 'voice') {
      voiceModeRef.current = true;
      setVoiceMode(true);
      setPhase('speaking');
      speak(greeting, () => {
        if (mountedRef.current && activeRef.current && voiceModeRef.current) startListening();
      });
    } else {
      voiceModeRef.current = false;
      setVoiceMode(false);
      setPhase('text');
      if (initialPhrase) {
        handleUserText(initialPhrase, false);
      } else {
        window.setTimeout(() => inputRef.current?.focus(), 80);
      }
    }
  }

  function resumeVoice() {
    if (!activeRef.current || !callRef.current || callRef.current.endedAt) return;
    if (!getRecognitionConstructor()) {
      setVoiceError('Voice input is not available in this browser. Type your reply below.');
      return;
    }
    stopListening();
    stopSpeaking();
    voiceModeRef.current = true;
    setVoiceMode(true);
    setVoiceError('');
    const lastBotTurn = [...callRef.current.turns].reverse().find((turn) => turn.role === 'bot');
    if (lastBotTurn) {
      setPhase('speaking');
      speak(lastBotTurn.text, () => {
        if (mountedRef.current && activeRef.current && voiceModeRef.current) startListening();
      });
    } else {
      startListening();
    }
  }

  function endCall() {
    voiceModeRef.current = false;
    activeRef.current = false;
    if (mountedRef.current) setVoiceMode(false);
    stopListening();
    stopSpeaking();
    const current = callRef.current;
    if (!current) {
      setPhase('idle');
      return;
    }
    if (current.endedAt) {
      setPhase('ended');
      return;
    }
    const ended: Call = {
      ...current,
      endedAt: new Date().toISOString(),
      outcome: current.outcome === 'in_progress' ? 'answered' : current.outcome,
    };
    callRef.current = ended;
    upsertCall(ended);
    if (mountedRef.current) {
      setCall(ended);
      setPhase('ended');
      setLiveText('');
    }
  }

  function resetCall() {
    voiceModeRef.current = false;
    activeRef.current = false;
    stopListening();
    stopSpeaking();
    callRef.current = null;
    dialogRef.current = initialDialogState;
    setCall(null);
    setVoiceMode(false);
    setPhase('idle');
    setLiveText('');
    setVoiceError('');
    setInput('');
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = input.trim();
    if (!text) return;
    handleUserText(text, false);
  }

  const callEnded = Boolean(call?.endedAt);
  const orbState = !call || callEnded ? 'idle' : phase === 'listening' ? 'listening' : phase === 'speaking' ? 'speaking' : phase === 'thinking' ? 'thinking' : 'idle';

  let statusText = 'Ready when you are';
  if (call) {
    if (callEnded) statusText = 'Call ended';
    else if (phase === 'thinking') statusText = 'Checking your schedule…';
    else if (phase === 'speaking') statusText = 'Receptionist is speaking…';
    else if (phase === 'listening') statusText = 'Listening… speak now';
    else if (phase === 'text') statusText = call.channel === 'text' ? 'Text chat is open' : 'Voice paused — type your reply';
    else statusText = 'Starting…';
  }

  return (
    <div className="call-layout">
      <section className={`panel call-console phase-${phase}`}>
        <div className="call-console-head">
          <div className="call-clinic">
            <span className="clinic-avatar">{initial}</span>
            <div>
              <strong>{clinic.name}</strong>
              <span>AI receptionist</span>
            </div>
          </div>
          <div className="call-head-badges">
            {call ? <ChannelBadge channel={call.channel} muted /> : null}
            {call && callEnded ? <CallOutcomeBadge outcome={call.outcome} /> : null}
            {call && !callEnded ? (
              <span className="badge badge-live">
                <span className="live-dot" />
                Live
              </span>
            ) : null}
          </div>
        </div>

        {!call ? (
          <div className="call-idle">
            <div className="call-orb idle" aria-hidden="true">
              <Icon name="phone" size={34} />
            </div>
            <h2>Call {clinic.name}</h2>
            <p className="call-idle-text">
              Talk to the receptionist with your microphone, or type your message. Try to book, reschedule, cancel, or ask
              about hours and location.
            </p>
            <div className="call-start-actions">
              <button
                type="button"
                className="btn btn-primary btn-lg"
                onClick={() => startCall('voice')}
                disabled={voiceSupported !== true}
              >
                <Icon name="mic" size={19} />
                Start voice call
              </button>
              <button type="button" className="btn btn-secondary btn-lg" onClick={() => startCall('text')}>
                <Icon name="message" size={19} />
                Start text chat
              </button>
            </div>
            {voiceSupported === false ? (
              <p className="inline-note inline-note-warn">
                Voice calls need a browser with speech recognition, such as Chrome or Edge, and microphone access. Text
                chat works here in every browser.
              </p>
            ) : (
              <p className="inline-note">
                Voice calls use your browser&apos;s microphone and speakers. Allow microphone access when your browser
                asks. Nothing is sent to a paid service.
              </p>
            )}
            {voiceError ? (
              <p className="inline-note inline-note-warn" role="alert">
                {voiceError}
              </p>
            ) : null}
            <div className="try-say">
              <span>Try saying</span>
              <div className="chip-row">
                {QUICK_PHRASES.map((phrase) => (
                  <button key={phrase} type="button" className="chip" onClick={() => startCall('text', phrase)}>
                    “{phrase}”
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <>
            <div className="call-stage">
              <div className={`call-orb ${orbState}`} aria-hidden="true">
                <Icon name="phone" size={30} />
              </div>
              <div className="call-status-wrap">
                <span className="call-status" aria-live="polite">
                  {statusText}
                </span>
                {liveText ? <p className="live-heard">“{liveText}”</p> : null}
              </div>
            </div>

            {voiceError && !callEnded ? (
              <p className="inline-note inline-note-warn call-alert" role="alert">
                {voiceError}
              </p>
            ) : null}

            <div className="call-transcript" ref={transcriptRef} tabIndex={0} aria-label="Call transcript">
              {call.turns.map((turn) => (
                <div className={`turn turn-${turn.role}`} key={turn.id}>
                  <span className="turn-who">{turn.role === 'bot' ? 'Receptionist' : 'Caller'}</span>
                  <p>{turn.text}</p>
                </div>
              ))}
              {phase === 'thinking' && !callEnded ? (
                <div className="turn turn-bot is-typing" aria-label="Receptionist is typing">
                  <span className="turn-who">Receptionist</span>
                  <div className="typing-dots">
                    <span />
                    <span />
                    <span />
                  </div>
                </div>
              ) : null}
            </div>

            {callEnded ? (
              <div className="call-ended">
                <p>
                  <strong>Call ended.</strong> The call and its transcript are saved in the dashboard.
                </p>
                <div className="call-controls">
                  <button type="button" className="btn btn-primary" onClick={resetCall}>
                    <Icon name="refresh" size={17} />
                    Start a new call
                  </button>
                  <Link href={`/clinics/${clinic.id}`} className="btn btn-secondary">
                    View in dashboard
                    <Icon name="arrowRight" size={16} />
                  </Link>
                </div>
              </div>
            ) : (
              <div className="call-live-controls">
                <form className="call-input-row" onSubmit={handleSubmit}>
                  <label htmlFor="call-reply" className="sr-only">
                    Type your reply
                  </label>
                  <input
                    id="call-reply"
                    ref={inputRef}
                    value={input}
                    onChange={(event) => setInput(event.target.value)}
                    placeholder={call.channel === 'voice' ? 'Or type your reply…' : 'Type your reply…'}
                    autoComplete="off"
                    disabled={phase === 'thinking'}
                  />
                  <button
                    type="submit"
                    className="btn btn-primary call-send"
                    disabled={!input.trim() || phase === 'thinking'}
                    aria-label="Send reply"
                  >
                    <Icon name="send" size={18} />
                    <span className="hide-mobile">Send</span>
                  </button>
                </form>
                <div className="call-controls">
                  {call.channel === 'voice' && !voiceMode && voiceSupported && phase !== 'thinking' ? (
                    <button type="button" className="btn btn-secondary" onClick={resumeVoice}>
                      <Icon name="mic" size={17} />
                      Speak instead
                    </button>
                  ) : null}
                  <button type="button" className="btn btn-ghost danger-text" onClick={endCall}>
                    <Icon name="close" size={17} />
                    End call
                  </button>
                </div>
                <p className="call-hint">
                  {call.channel === 'voice'
                    ? 'Speak in short sentences. You can type your reply at any time.'
                    : 'Type your reply and press Send. Start a new call to try the voice option.'}
                </p>
              </div>
            )}
          </>
        )}
      </section>

      <aside className="call-side">
        <section className="side-card">
          <h3>Try this flow</h3>
          <ol className="side-steps">
            <li>
              <span>1</span>
              <p>Ask to book an appointment, or say “I&apos;d like to book a general consultation.”</p>
            </li>
            <li>
              <span>2</span>
              <p>Answer the questions: reason for visit, day, time, name and phone.</p>
            </li>
            <li>
              <span>3</span>
              <p>Say “yes” to confirm. Then end the call and find the booking in the dashboard.</p>
            </li>
          </ol>
          <p className="side-footnote">You can also try rescheduling or cancelling with a phone number from the sample data.</p>
        </section>

        <section className="side-card">
          <h3>Clinic details</h3>
          <p className="side-line">
            <Icon name="mapPin" size={16} />
            <span>{clinic.address}</span>
          </p>
          {clinic.phone ? (
            <p className="side-line">
              <Icon name="phone" size={16} />
              <span>{formatPhone(clinic.phone)}</span>
            </p>
          ) : null}
          <div className="side-hours">
            {ORDERED_DAYS.map((day) => {
              const dayHours = clinic.hours[day];
              if (!dayHours) return null;
              return (
                <div key={day} className={dayHours.open ? '' : 'is-closed'}>
                  <span>{WEEKDAYS[day].label}</span>
                  <em>{describeDayHours(dayHours)}</em>
                </div>
              );
            })}
          </div>
          <div className="side-services">
            <strong>Services</strong>
            <ul>
              {clinic.services.map((service) => (
                <li key={service.id}>
                  <span>{service.name}</span>
                  <em>
                    {service.durationMin} min{service.price ? ` · ${formatPrice(service.price)}` : ''}
                  </em>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {(!call || call.channel === 'voice') ? (
          <section className="side-card side-tip">
            <h3>
              <Icon name="shield" size={18} />
              Voice tips
            </h3>
            <p>
              Use Chrome or Edge for browser voice. Allow microphone access when asked. Speak in short sentences, like
              “Book a general consultation for tomorrow at 10 am.” If voice does not work, type in the box and the call
              continues.
            </p>
          </section>
        ) : null}
      </aside>
    </div>
  );
}
