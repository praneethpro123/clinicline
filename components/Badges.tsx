import type { AppointmentStatus, CallChannel, CallOutcome } from '@/lib/types';
import { Icon } from './Icons';

const APPOINTMENT_LABELS: Record<AppointmentStatus, string> = {
  confirmed: 'Confirmed',
  rescheduled: 'Rescheduled',
  cancelled: 'Cancelled',
};

export function AppointmentBadge({ status }: { status: AppointmentStatus }) {
  return <span className={`badge badge-${status}`}>{APPOINTMENT_LABELS[status]}</span>;
}

const OUTCOME_LABELS: Record<CallOutcome, string> = {
  in_progress: 'In progress',
  booked: 'Booked',
  rescheduled: 'Rescheduled',
  cancelled: 'Cancelled',
  answered: 'Answered',
};

export function CallOutcomeBadge({ outcome }: { outcome: CallOutcome }) {
  return <span className={`badge badge-call-${outcome}`}>{OUTCOME_LABELS[outcome]}</span>;
}

export function ChannelBadge({ channel, muted = false }: { channel: CallChannel; muted?: boolean }) {
  return (
    <span className={`channel-badge${muted ? ' is-muted' : ''}`}>
      <Icon name={channel === 'voice' ? 'mic' : 'message'} size={13} />
      {channel === 'voice' ? 'Voice' : 'Text'}
    </span>
  );
}
