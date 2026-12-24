import { useCallback, useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { CheckCircle2, Clock } from 'lucide-react';
import { notify } from '@/lib/notify';

type TrackSnapshot = {
  revision: number;
  clinicName: string;
  doctorDisplayName: string | null;
  localDate: string;
  startAt: string;
  endAt: string;
  timezone?: string;
  sessionStatus: string;
  doctorArrived?: boolean;
  doctorArrivedAt?: string | null;
  yourQueueNumber: number;
  yourQueueDisplay: string;
  yourState: string | null;
  appointmentStatus: string;
  nowServingNumber: number | null;
  nowServingDisplay: string | null;
  nowServingState: string | null;
  peopleAhead: number | null;
  estimate: {
    available: boolean;
    minutesLow?: number | null;
    minutesHigh?: number | null;
    estimatedAtLow?: string | null;
    estimatedAtHigh?: string | null;
    timeLabel?: string | null;
    label: string;
    reason?: string | null;
  };
  updatedAt: string;
};

function formatClock(iso: string, timeZone?: string): string {
  try {
    return new Intl.DateTimeFormat('en-US', {
      timeZone: timeZone ?? 'Asia/Colombo',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    }).format(new Date(iso));
  } catch {
    return new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  }
}

const API_BASE = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:4000/api';

export function PublicTrackPage() {
  const { token: rawToken } = useParams();
  const token = rawToken ? rawToken.trim().replace(/[.,;:!?)]+$/, '') : undefined;
  const [data, setData] = useState<TrackSnapshot | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [connection, setConnection] = useState<'live' | 'polling' | 'offline'>('polling');
  const lastToastRef = useRef<string | null>(null);

  const load = useCallback(async () => {
    if (!token) return;
    try {
      const res = await fetch(`${API_BASE}/public/track/${encodeURIComponent(token)}`, {
        headers: { Accept: 'application/json' },
      });
      if (!res.ok) {
        const message = 'This tracking link is invalid or expired.';
        setError(message);
        setData(null);
        if (lastToastRef.current !== message) {
          lastToastRef.current = message;
          notify.validation(message);
        }
        return;
      }
      const json = (await res.json()) as TrackSnapshot;
      setData(json);
      setError(null);
      lastToastRef.current = null;
    } catch {
      const message = 'Unable to refresh tracking status.';
      setError(message);
      setConnection('offline');
      if (lastToastRef.current !== message) {
        lastToastRef.current = message;
        notify.error(message);
      }
    }
  }, [token]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!token) return;
    let es: EventSource | null = null;
    let pollTimer: number | undefined;

    const startPolling = () => {
      setConnection('polling');
      window.clearInterval(pollTimer);
      pollTimer = window.setInterval(() => {
        if (document.visibilityState === 'visible') void load();
      }, 12_000);
    };

    try {
      es = new EventSource(`${API_BASE}/public/track/${encodeURIComponent(token)}/events`);
      es.onopen = () => setConnection('live');
      es.addEventListener('queue', () => void load());
      es.onmessage = () => void load();
      es.onerror = () => {
        es?.close();
        startPolling();
      };
    } catch {
      startPolling();
    }

    return () => {
      es?.close();
      window.clearInterval(pollTimer);
    };
  }, [token, load]);

  if (error && !data) {
    return (
      <div className="mx-auto flex min-h-screen max-w-md items-center px-4">
        <div className="w-full rounded-2xl border border-border bg-card text-card-foreground p-6 text-center shadow-sm">
          <p className="text-lg font-semibold text-foreground">Link unavailable</p>
          <p className="mt-2 text-sm text-muted-foreground">{error}</p>
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="flex min-h-screen items-center justify-center text-sm text-muted-foreground">
        Loading your appointment…
      </div>
    );
  }

  const doctorArrived = data.doctorArrived ?? data.sessionStatus === 'OPEN';

  return (
    <div className="min-h-screen bg-background px-4 py-8">
      <div className="mx-auto max-w-md space-y-4">
        <header className="text-center">
          <p className="text-xs font-semibold tracking-[0.2em] text-primary uppercase">HelloDoc</p>
          <h1 className="mt-1 text-xl font-semibold text-foreground">{data.clinicName}</h1>
          <p className="text-sm text-muted-foreground">{data.doctorDisplayName}</p>
        </header>

        {doctorArrived ? (
          <section className="flex items-center gap-3 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-emerald-800 dark:text-emerald-200">
            <CheckCircle2 className="size-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
            <div className="text-sm">
              <p className="font-semibold">Doctor has arrived</p>
              <p className="text-xs opacity-90">
                {data.doctorArrivedAt
                  ? `Arrived at ${formatClock(data.doctorArrivedAt, data.timezone)}`
                  : 'Consultation session is active'}
              </p>
            </div>
          </section>
        ) : (
          <section className="flex items-center gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-amber-800 dark:text-amber-200">
            <Clock className="size-5 shrink-0 text-amber-600 dark:text-amber-400" />
            <div className="text-sm">
              <p className="font-semibold">Doctor has not arrived yet</p>
              <p className="text-xs opacity-90">
                Scheduled start: {formatClock(data.startAt, data.timezone)}. Your estimated time
                will update as soon as the doctor arrives.
              </p>
            </div>
          </section>
        )}

        <section className="rounded-2xl border border-teal-500/20 bg-card text-card-foreground p-6 text-center shadow-sm">
          <p className="text-xs uppercase tracking-wide text-muted-foreground">Your appointment number</p>
          <p className="mt-2 text-5xl font-semibold tracking-wider text-primary">
            #{data.yourQueueDisplay}
          </p>
          <p className="mt-2 text-sm text-muted-foreground">
            {data.localDate} · status {data.yourState ?? data.appointmentStatus}
          </p>
        </section>

        <section className="rounded-2xl border border-border bg-card text-card-foreground p-6 shadow-sm">
          <div className="grid grid-cols-2 gap-4 text-center">
            <div>
              <p className="text-xs uppercase tracking-wide text-muted-foreground">Now serving</p>
              <p className="mt-1 text-3xl font-semibold text-foreground">
                {data.nowServingDisplay ? `#${data.nowServingDisplay}` : '—'}
              </p>
            </div>
            <div>
              <p className="text-xs uppercase tracking-wide text-muted-foreground">Estimated time</p>
              {data.estimate.available ? (
                <div className="mt-1">
                  {data.estimate.timeLabel ? (
                    <p className="text-lg font-semibold text-foreground">
                      {data.estimate.timeLabel}
                    </p>
                  ) : null}
                  <p className="text-xs text-muted-foreground">{data.estimate.label}</p>
                </div>
              ) : (
                <p className="mt-2 text-sm font-medium text-muted-foreground">
                  {data.estimate.label || 'Estimated time currently unavailable'}
                </p>
              )}
            </div>
          </div>
          {data.peopleAhead != null ? (
            <p className="mt-4 text-center text-sm text-muted-foreground">
              About {data.peopleAhead} patient{data.peopleAhead === 1 ? '' : 's'} ahead
            </p>
          ) : null}
          {data.sessionStatus === 'PAUSED' || data.sessionStatus === 'DELAYED' ? (
            <p className="mt-3 rounded-md bg-amber-500/10 px-3 py-2 text-center text-sm text-amber-700 dark:text-amber-300">
              Session is currently {data.sessionStatus.toLowerCase()}. Times may change.
            </p>
          ) : null}
        </section>

        <footer className="text-center text-xs text-muted-foreground">
          <p>Updates automatically · {connection}</p>
          <p className="mt-1">Last updated {new Date(data.updatedAt).toLocaleTimeString()}</p>
          <p className="mt-2">
            Waiting times are estimates. Emergencies and consultation length can affect timing.
          </p>
        </footer>
      </div>
    </div>
  );
}
