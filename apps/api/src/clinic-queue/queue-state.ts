export const QUEUE_STATES = [
  'RESERVED',
  'WAITING',
  'CALLED',
  'IN_SERVICE',
  'COMPLETED',
  'HELD',
  'SKIPPED',
  'NO_SHOW',
  'INVALIDATED',
] as const;

export type QueueState = (typeof QUEUE_STATES)[number];

const TRANSITIONS: Record<QueueState, QueueState[]> = {
  RESERVED: ['WAITING', 'NO_SHOW', 'INVALIDATED'],
  WAITING: ['CALLED', 'HELD', 'SKIPPED', 'INVALIDATED'],
  CALLED: ['IN_SERVICE', 'CALLED', 'HELD', 'SKIPPED', 'INVALIDATED'],
  IN_SERVICE: ['COMPLETED', 'INVALIDATED'],
  COMPLETED: [],
  HELD: ['WAITING', 'INVALIDATED'],
  SKIPPED: ['WAITING', 'INVALIDATED'],
  NO_SHOW: [],
  INVALIDATED: [],
};

export function assertQueueTransition(from: QueueState, to: QueueState): void {
  if (from === to && from === 'CALLED') return; // recall
  if (!TRANSITIONS[from].includes(to)) {
    const err = new Error(`Invalid queue transition ${from} → ${to}`);
    (err as Error & { code: string }).code = 'INVALID_QUEUE_TRANSITION';
    throw err;
  }
}

export function isCallableSessionStatus(status: string): boolean {
  return status === 'OPEN';
}

export type WaitEstimate = {
  available: boolean;
  minutesLow: number | null;
  minutesHigh: number | null;
  estimatedAtLow: string | null;
  estimatedAtHigh: string | null;
  timeLabel: string | null;
  label: string;
  reason: string | null;
};

function formatClockTime(date: Date, timeZone: string): string {
  try {
    return new Intl.DateTimeFormat('en-US', {
      timeZone,
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    }).format(date);
  } catch {
    return new Intl.DateTimeFormat('en-US', {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    }).format(date);
  }
}

export function estimateWaitMinutes(input: {
  sessionStatus: string;
  doctorArrived?: boolean;
  doctorArrivedAt?: Date | null;
  now?: Date;
  timezone?: string;
  peopleAhead: number;
  avgMinutes: number;
  hasActiveTurn: boolean;
  yourState?: string | null;
}): WaitEstimate {
  if (['PAUSED', 'DELAYED', 'CANCELLED', 'CLOSED'].includes(input.sessionStatus)) {
    return {
      available: false,
      minutesLow: null,
      minutesHigh: null,
      estimatedAtLow: null,
      estimatedAtHigh: null,
      timeLabel: null,
      label: 'Estimated time currently unavailable',
      reason: `session_${input.sessionStatus.toLowerCase()}`,
    };
  }
  const doctorArrived = input.doctorArrived ?? input.sessionStatus === 'OPEN';
  if (!doctorArrived) {
    return {
      available: false,
      minutesLow: null,
      minutesHigh: null,
      estimatedAtLow: null,
      estimatedAtHigh: null,
      timeLabel: null,
      label: 'Waiting for doctor to arrive',
      reason: 'doctor_not_arrived',
    };
  }
  if (input.yourState === 'IN_SERVICE') {
    return {
      available: true,
      minutesLow: 0,
      minutesHigh: 0,
      estimatedAtLow: null,
      estimatedAtHigh: null,
      timeLabel: 'Now',
      label: 'Currently with the doctor',
      reason: null,
    };
  }
  if (input.yourState === 'CALLED') {
    return {
      available: true,
      minutesLow: 0,
      minutesHigh: 0,
      estimatedAtLow: null,
      estimatedAtHigh: null,
      timeLabel: 'Now',
      label: 'Your turn now — please proceed',
      reason: null,
    };
  }
  if (input.avgMinutes <= 0) {
    return {
      available: false,
      minutesLow: null,
      minutesHigh: null,
      estimatedAtLow: null,
      estimatedAtHigh: null,
      timeLabel: null,
      label: 'Estimated time currently unavailable',
      reason: 'missing_duration',
    };
  }
  const units = input.peopleAhead + (input.hasActiveTurn ? 1 : 0);
  const mid = units * input.avgMinutes;
  const low = units === 0 ? 0 : Math.max(0, Math.round(mid * 0.8));
  const high =
    units === 0
      ? Math.max(5, Math.round(input.avgMinutes * 0.5))
      : Math.max(low + 5, Math.round(mid * 1.25));

  const now = input.now ?? new Date();
  const anchorMs = input.doctorArrivedAt
    ? Math.max(now.getTime(), input.doctorArrivedAt.getTime())
    : now.getTime();
  const estimatedAtLowDate = new Date(anchorMs + low * 60_000);
  const estimatedAtHighDate = new Date(anchorMs + high * 60_000);
  const tz = input.timezone ?? 'Asia/Colombo';
  const lowText = formatClockTime(estimatedAtLowDate, tz);
  const highText = formatClockTime(estimatedAtHighDate, tz);
  const timeLabel = lowText === highText ? lowText : `${lowText} – ${highText}`;

  return {
    available: true,
    minutesLow: low,
    minutesHigh: high,
    estimatedAtLow: estimatedAtLowDate.toISOString(),
    estimatedAtHigh: estimatedAtHighDate.toISOString(),
    timeLabel,
    label: `Approximately ${low}–${high} minutes`,
    reason: null,
  };
}
