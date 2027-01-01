import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { useParams } from 'react-router-dom';
import {
  Calendar,
  CheckCircle2,
  ChevronRight,
  Info,
  Pause,
  PauseCircle,
  PhoneCall,
  Play,
  Radio,
  RotateCcw,
  SkipForward,
  Stethoscope,
  Users,
} from 'lucide-react';
import {
  AppointmentBookingDialog,
  type AppointmentBookingDefaults,
} from '@/components/appointment-booking-dialog';
import { DoctorAvatar } from '@/components/doctor-avatar';
import { SessionDetailDialog } from '@/features/sessions/components/SessionDetailDialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { GLASS_ICON_CIRCLE, LIQUID_GLASS_CARD } from '@/features/dashboard/glass';
import { api, ApiError } from '@/lib/api';
import { cn } from '@/lib/utils';

type QueueEntry = {
  id: string;
  appointmentId: string;
  queueNumber: number;
  queueDisplay: string;
  state: string;
  patientFullName: string | null;
  patientNumber: string | null;
  patientAgeYears?: number | null;
  patientSex?: string | null;
  checkedInAt: string | null;
  heldAt: string | null;
  holdReason: string | null;
  skippedAt: string | null;
  skipReason: string | null;
};

type QueueActivityEvent = {
  id: string;
  eventType: string;
  queueEntryId: string | null;
  queueDisplay: string | null;
  patientFullName: string | null;
  patientNumber: string | null;
  reason: string | null;
  createdAt: string;
};

type QueueBoard = {
  revision: number;
  session: {
    id: string;
    doctorId: string | null;
    doctorDisplayName: string | null;
    localDate: string;
    startAt: string;
    endAt: string;
    status: string;
    capacity: number;
  };
  currentCalled: QueueEntry | null;
  currentInService: QueueEntry | null;
  waiting: QueueEntry[];
  called: QueueEntry[];
  inService: QueueEntry[];
  completed: QueueEntry[];
  held: QueueEntry[];
  skipped: QueueEntry[];
  reserved: QueueEntry[];
  events?: QueueActivityEvent[];
};

const DEFAULT_PAUSE_REASONS = [
  'Doctor stepped out / emergency',
  'Short break / refreshment',
  'Equipment or system issue',
  'Waiting for lab / diagnostic results',
];

const HOLD_REASONS = [
  'Waiting for lab / diagnostic report',
  'Patient stepped outside',
  'Document / payment verification',
  'Patient requested later turn',
] as const;

const SKIP_REASONS = [
  'Patient did not respond when called',
  'Patient stepped out temporarily',
  'Not ready for consultation',
  'Patient requested to be skipped',
] as const;

const API_BASE = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:4000/api';

function formatPatientSex(sex: string | null | undefined): string | null {
  if (!sex || sex === 'UNKNOWN') return null;
  return sex.charAt(0).toUpperCase() + sex.slice(1).toLowerCase();
}

function formatPatientDetails(entry: QueueEntry): string[] {
  const parts: string[] = [];
  if (entry.patientNumber) parts.push(entry.patientNumber);
  if (typeof entry.patientAgeYears === 'number') parts.push(`${entry.patientAgeYears} years`);
  const sex = formatPatientSex(entry.patientSex);
  if (sex) parts.push(sex);
  return parts;
}

export function SessionQueuePage() {
  const { id } = useParams();
  const [board, setBoard] = useState<QueueBoard | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmComplete, setConfirmComplete] = useState(false);
  const [skipTarget, setSkipTarget] = useState<QueueEntry | null>(null);
  const [skipReasonChoice, setSkipReasonChoice] = useState<string>(SKIP_REASONS[0]);
  const [skipCustomReason, setSkipCustomReason] = useState('');
  const [detailOpen, setDetailOpen] = useState(false);
  const [bookingOpen, setBookingOpen] = useState(false);
  const [bookingDefaults, setBookingDefaults] = useState<AppointmentBookingDefaults | undefined>(
    undefined,
  );
  const [pauseDialogOpen, setPauseDialogOpen] = useState(false);
  const [pauseReasons, setPauseReasons] = useState<string[]>(DEFAULT_PAUSE_REASONS);
  const [pauseReasonChoice, setPauseReasonChoice] = useState<string>(DEFAULT_PAUSE_REASONS[0]);
  const [pauseCustomReason, setPauseCustomReason] = useState('');
  const [holdTarget, setHoldTarget] = useState<QueueEntry | null>(null);
  const [holdReasonChoice, setHoldReasonChoice] = useState<string>(HOLD_REASONS[0]);
  const [holdCustomReason, setHoldCustomReason] = useState('');
  const [connection, setConnection] = useState<'live' | 'polling' | 'offline'>('polling');
  const [secondaryTab, setSecondaryTab] = useState<'booked' | 'held' | 'skipped'>('booked');
  const revisionRef = useRef(0);

  const load = useCallback(async () => {
    if (!id) return;
    try {
      const data = await api<QueueBoard>(`/clinic/sessions/${id}/queue`);
      setBoard(data);
      revisionRef.current = data.revision;
      setError(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load queue');
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    api<Array<{ id: string; name: string }>>('/clinic/catalog/pause-reasons', { toast: false })
      .then((items) => {
        if (items && items.length > 0) {
          const names = items.map((i) => i.name);
          setPauseReasons(names);
          setPauseReasonChoice(names[0]!);
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!id) return;
    let es: EventSource | null = null;
    let pollTimer: number | undefined;
    let stopped = false;

    const startPolling = () => {
      setConnection('polling');
      window.clearInterval(pollTimer);
      pollTimer = window.setInterval(() => {
        if (document.visibilityState === 'visible') void load();
      }, 12_000);
    };

    try {
      es = new EventSource(`${API_BASE}/clinic/sessions/${id}/queue/events`, {
        withCredentials: true,
      });
      es.onopen = () => setConnection('live');
      es.onmessage = () => {
        void load();
      };
      es.addEventListener('queue', () => void load());
      es.onerror = () => {
        es?.close();
        setConnection('polling');
        startPolling();
      };
    } catch {
      startPolling();
    }

    return () => {
      stopped = true;
      es?.close();
      window.clearInterval(pollTimer);
      void stopped;
    };
  }, [id, load]);

  const run = async (fn: () => Promise<QueueBoard>) => {
    setBusy(true);
    setError(null);
    try {
      const data = await fn();
      setBoard(data);
      revisionRef.current = data.revision;
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Action failed');
      await load();
    } finally {
      setBusy(false);
    }
  };

  if (!board && !error) {
    return (
      <div className="space-y-2">
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-40 w-full" />
      </div>
    );
  }
  if (error && !board) return <p className="text-sm text-red-700">{error}</p>;
  if (!board) return null;

  // An open session can be completed manually; it also closes automatically after its end time.
  const canComplete = ['OPEN', 'PAUSED', 'DELAYED'].includes(board.session.status);
  const patientWithDoctor = board.called.length > 0 || board.inService.length > 0;
  const unseenCount = board.waiting.length + board.reserved.length + board.held.length + board.skipped.length;

  const EntryRow = ({
    entry,
    index,
    actions,
  }: {
    entry: QueueEntry;
    index?: number;
    actions?: ReactNode;
  }) => (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[var(--doctor-accent,#2563EB)]/[0.045] px-4 py-3 transition-colors hover:bg-[var(--doctor-accent,#2563EB)]/[0.075] dark:bg-white/[0.05] dark:hover:bg-white/[0.08]">
      <div className="flex min-w-0 items-center gap-3">
        {typeof index === 'number' ? (
          <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-[var(--doctor-accent-soft,rgba(37,99,235,0.12))] text-xs font-semibold text-[var(--doctor-accent-text,#2563EB)] tabular-nums">
            {index + 1}
          </span>
        ) : null}
        <p className="font-mono text-base font-bold tracking-wide text-foreground tabular-nums">
          #{entry.queueDisplay}
        </p>
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-foreground">
            {entry.patientFullName ?? 'Patient'}
          </p>
          <p className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
            {formatPatientDetails(entry).map((part, idx) => (
              <span key={part} className={idx === 0 && entry.patientNumber ? 'font-mono' : undefined}>
                {idx > 0 ? <span className="mr-1.5 text-border">|</span> : null}
                {part}
              </span>
            ))}
          </p>
          {entry.state === 'HELD' && (entry.holdReason || entry.heldAt) ? (
            <p className="mt-0.5 text-xs text-amber-700 dark:text-amber-300">
              Hold: {entry.holdReason || 'No reason recorded'}
              {entry.heldAt ? ` · ${new Date(entry.heldAt).toLocaleString()}` : ''}
            </p>
          ) : null}
          {entry.state === 'SKIPPED' && (entry.skipReason || entry.skippedAt) ? (
            <p className="mt-0.5 text-xs text-muted-foreground">
              Skipped: {entry.skipReason || 'No reason recorded'}
              {entry.skippedAt ? ` · ${new Date(entry.skippedAt).toLocaleString()}` : ''}
            </p>
          ) : null}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">{actions}</div>
    </div>
  );

  const nowPrimary = board.currentInService ?? board.currentCalled;
  const nowPrimaryLabel = board.currentInService ? 'IN SERVICE' : board.currentCalled ? 'CALLED' : null;
  const currentStage = board.inService.length > 0
    ? 'In Service'
    : board.called.length > 0
      ? 'Called'
      : board.waiting.length > 0
        ? 'Waiting'
        : null;
  const otherActiveEntries = [...board.called, ...board.inService].filter(
    (entry) => entry.id !== nowPrimary?.id,
  );
  const secondaryList =
    secondaryTab === 'booked'
      ? board.reserved
      : secondaryTab === 'held'
        ? board.held
        : board.skipped;

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-center gap-3.5">
          {board.session.doctorId ? (
            <DoctorAvatar
              doctorId={board.session.doctorId}
              displayName={board.session.doctorDisplayName ?? 'Doctor'}
              status={board.session.status === 'OPEN' ? 'ACTIVE' : undefined}
              size="xl"
            />
          ) : null}
          <div className="min-w-0">
            <h1 className="text-xl font-bold tracking-tight text-foreground sm:text-2xl">
              {board.session.doctorDisplayName}
            </h1>
            <p className="mt-0.5 text-sm text-muted-foreground">
              Session: {board.session.localDate} · status {board.session.status}
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <Badge
                tone={board.session.status === 'OPEN' ? 'active' : 'pending'}
                className="gap-1.5 rounded-full px-2.5 py-0.5 font-semibold"
              >
                <span
                  className={
                    board.session.status === 'OPEN'
                      ? 'size-1.5 rounded-full bg-emerald-500'
                      : 'size-1.5 rounded-full bg-amber-500'
                  }
                />
                {board.session.status}
              </Badge>
              <Badge tone="default" className="gap-1.5 rounded-full px-2.5 py-0.5 font-semibold">
                <Radio className="size-3" />
                {connection.toUpperCase()}
              </Badge>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            className="h-9 cursor-pointer gap-1.5 rounded-full border-white/80 bg-white/70 px-4 text-xs font-semibold backdrop-blur-sm hover:bg-white dark:border-white/15 dark:bg-white/[0.06]"
            onClick={() => setDetailOpen(true)}
          >
            <Info className="size-4 text-muted-foreground" />
            Session detail
          </Button>
          {board.session.status === 'SCHEDULED' || board.session.status === 'DELAYED' ? (
            <Button
              type="button"
              disabled={busy}
              className="h-9 cursor-pointer gap-1.5 rounded-full bg-[var(--doctor-accent,#2563EB)] px-4 text-xs font-semibold text-[var(--doctor-accent-fg,#FFFFFF)] shadow-sm hover:bg-[var(--doctor-accent-hover,#1D4ED8)]"
              onClick={() => void run(() => api(`/clinic/sessions/${id}/open`, { method: 'POST', json: {} }))}
            >
              <Play className="size-4" />
              Open session
            </Button>
          ) : null}
          {board.session.status === 'OPEN' ? (
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              className="h-9 cursor-pointer gap-1.5 rounded-full border-white/80 bg-white/70 px-4 text-xs font-semibold backdrop-blur-sm hover:bg-white dark:border-white/15 dark:bg-white/[0.06]"
              onClick={() => {
                setPauseReasonChoice(pauseReasons[0] ?? 'OTHER');
                setPauseCustomReason('');
                setPauseDialogOpen(true);
              }}
            >
              <Pause className="size-4 text-muted-foreground" />
              Pause
            </Button>
          ) : null}
          {board.session.status === 'PAUSED' || board.session.status === 'DELAYED' ? (
            <Button
              type="button"
              disabled={busy}
              className="h-9 cursor-pointer gap-1.5 rounded-full bg-[var(--doctor-accent,#2563EB)] px-4 text-xs font-semibold text-[var(--doctor-accent-fg,#FFFFFF)] shadow-sm hover:bg-[var(--doctor-accent-hover,#1D4ED8)]"
              onClick={() => void run(() => api(`/clinic/sessions/${id}/resume`, { method: 'POST', json: {} }))}
            >
              <Play className="size-4" />
              Resume
            </Button>
          ) : null}
          <Button
            type="button"
            disabled={busy || board.session.status !== 'OPEN'}
            className="h-9 cursor-pointer gap-1.5 rounded-full bg-[var(--doctor-accent,#2563EB)] px-4 text-xs font-semibold text-[var(--doctor-accent-fg,#FFFFFF)] shadow-sm hover:bg-[var(--doctor-accent-hover,#1D4ED8)]"
            onClick={() =>
              void run(() => api(`/clinic/sessions/${id}/queue/call-next`, { method: 'POST', json: {} }))
            }
          >
            <Play className="size-4" />
            Call Next
          </Button>
          {canComplete ? (
            <Button
              type="button"
              variant="outline"
              disabled={busy || patientWithDoctor}
              title={patientWithDoctor ? 'Finish the current consultation first' : undefined}
              className="h-9 cursor-pointer gap-1.5 rounded-full border-white/80 bg-white/70 px-4 text-xs font-semibold backdrop-blur-sm hover:bg-white dark:border-white/15 dark:bg-white/[0.06]"
              onClick={() => setConfirmComplete(true)}
            >
              <CheckCircle2 className="size-4 text-[var(--doctor-accent-text,#2563EB)]" />
              Complete session
            </Button>
          ) : null}
        </div>
      </div>

      {/* Session Pipeline Status Card */}
      <div className="flex flex-col gap-2 border-b border-white/50 pb-4 sm:flex-row sm:items-center dark:border-white/10">
        {(
          [
            {
              label: 'Booked',
              count: board.reserved.length,
              icon: Calendar,
              activeClass: 'border-indigo-500/25 bg-indigo-500/6 text-indigo-700 dark:text-indigo-300',
              currentClass:
                'border-indigo-500/60 bg-indigo-500/12 text-indigo-800 ring-2 ring-indigo-500/25 shadow-xs dark:text-indigo-200',
              dotClass: 'bg-indigo-500',
              iconClass: 'text-indigo-600 dark:text-indigo-400',
            },
            {
              label: 'Waiting',
              count: board.waiting.length,
              icon: Users,
              activeClass: 'border-sky-500/25 bg-sky-500/6 text-sky-700 dark:text-sky-300',
              currentClass:
                'border-sky-500/60 bg-sky-500/12 text-sky-800 ring-2 ring-sky-500/25 shadow-xs dark:text-sky-200',
              dotClass: 'bg-sky-500',
              iconClass: 'text-sky-600 dark:text-sky-400',
            },
            {
              label: 'Called',
              count: board.called.length,
              icon: PhoneCall,
              activeClass: 'border-amber-500/30 bg-amber-500/8 text-amber-700 dark:text-amber-300',
              currentClass:
                'border-amber-500/70 bg-amber-500/14 text-amber-900 ring-2 ring-amber-500/30 shadow-xs dark:text-amber-200',
              dotClass: 'bg-amber-500',
              iconClass: 'text-amber-600 dark:text-amber-400',
            },
            {
              label: 'In Service',
              count: board.inService.length,
              icon: Stethoscope,
              activeClass: 'border-emerald-500/30 bg-emerald-500/8 text-emerald-700 dark:text-emerald-300',
              currentClass:
                'border-emerald-500/70 bg-emerald-500/14 text-emerald-900 ring-2 ring-emerald-500/30 shadow-xs dark:text-emerald-200',
              dotClass: 'bg-emerald-500',
              iconClass: 'text-emerald-600 dark:text-emerald-400',
            },
            {
              label: 'Completed',
              count: board.completed.length,
              icon: CheckCircle2,
              activeClass: 'border-teal-500/25 bg-teal-500/6 text-teal-700 dark:text-teal-300',
              currentClass:
                'border-teal-500/60 bg-teal-500/12 text-teal-800 ring-2 ring-teal-500/25 shadow-xs dark:text-teal-200',
              dotClass: 'bg-teal-500',
              iconClass: 'text-teal-600 dark:text-teal-400',
            },
          ] as const
        ).map(({ label, count, icon: StageIcon, activeClass, currentClass, dotClass, iconClass }, idx) => {
          const isCurrent = currentStage === label;
          return (
            <div key={label} className="flex flex-1 items-center gap-2">
              {idx > 0 ? (
                <ChevronRight className="hidden size-4 shrink-0 text-muted-foreground/50 sm:block" />
              ) : null}
              <div
                className={`flex flex-1 items-center justify-between rounded-2xl border px-3.5 py-2.5 backdrop-blur-md transition-all ${
                  isCurrent
                    ? currentClass
                    : count > 0
                      ? activeClass
                      : 'border-white/75 bg-white/50 text-muted-foreground dark:border-white/12 dark:bg-white/[0.04]'
                }`}
              >
                <div className="flex items-center gap-2">
                  <StageIcon
                    className={`size-4 shrink-0 ${
                      isCurrent || count > 0 ? iconClass : 'text-muted-foreground/70'
                    }`}
                  />
                  <div className="flex items-center gap-1.5">
                    <span className={`text-xs ${isCurrent ? 'font-bold' : 'font-medium'}`}>
                      {label}
                    </span>
                    {isCurrent ? (
                      <span className="relative flex size-2" title="Current stage">
                        <span
                          className={`absolute inline-flex h-full w-full animate-ping rounded-full opacity-75 ${dotClass}`}
                        />
                        <span className={`relative inline-flex size-2 rounded-full ${dotClass}`} />
                      </span>
                    ) : null}
                  </div>
                </div>
                <span className="font-mono text-lg font-bold tabular-nums">{count}</span>
              </div>
            </div>
          );
        })}
      </div>

      <Dialog open={confirmComplete && canComplete} onOpenChange={setConfirmComplete}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Complete session</DialogTitle>
            <DialogDescription>
              Close this session?
              {unseenCount > 0
                ? ` ${unseenCount} unseen patient(s) will be marked no-show.`
                : ' All patients seen.'}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              className="h-9 cursor-pointer rounded-full border-white/80 bg-white/70 px-4 text-xs font-semibold backdrop-blur-sm dark:border-white/15 dark:bg-white/[0.06]"
              disabled={busy}
              onClick={() => setConfirmComplete(false)}
            >
              Keep open
            </Button>
            <Button
              type="button"
              className="h-9 cursor-pointer rounded-full bg-[var(--doctor-accent,#2563EB)] px-4 text-xs font-semibold text-[var(--doctor-accent-fg,#FFFFFF)] shadow-sm hover:bg-[var(--doctor-accent-hover,#1D4ED8)]"
              disabled={busy}
              onClick={() => {
                setConfirmComplete(false);
                void run(() =>
                  api(`/clinic/sessions/${id}/close`, {
                    method: 'POST',
                    json: { unresolvedPolicy: 'MARK_NO_SHOW', note: 'Completed by staff' },
                  }),
                );
              }}
            >
              Complete session
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {error ? <p className="text-sm text-red-700">{error}</p> : null}

      <div className="grid grid-cols-1 gap-4 pt-1 lg:grid-cols-12">
        {/* LEFT COLUMN: Waiting Queue + Booked / Held / Skipped */}
        <div className="min-w-0 space-y-5 lg:col-span-7">
          <Card className={cn(LIQUID_GLASS_CARD, 'flex flex-col border-sky-500/25')}>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 px-6 pt-5 pb-2">
              <div className="flex items-center gap-3">
                <div className={GLASS_ICON_CIRCLE}>
                  <Users className="size-4 text-sky-600 dark:text-sky-400" />
                </div>
                <div className="flex items-center gap-2.5">
                  <h2 className="text-base font-semibold">
                    Waiting ({board.waiting.length})
                  </h2>
                  <span className="rounded-full bg-sky-500/12 px-2.5 py-0.5 text-[11px] font-medium text-sky-700 dark:text-sky-300">
                    Checked in
                  </span>
                </div>
              </div>
              {board.waiting[0] ? (
                <Badge tone="default" className="rounded-full px-2.5 py-0.5 font-mono">
                  Next: #{board.waiting[0].queueDisplay}
                </Badge>
              ) : null}
            </CardHeader>
            <CardContent className="max-h-[300px] space-y-2 overflow-y-auto px-6 pt-3 pb-5">
              {board.waiting.length === 0 ? (
                <p className="py-6 text-center text-sm text-muted-foreground">
                  No checked-in patients waiting.
                </p>
              ) : (
                board.waiting.map((entry, index) => (
                  <EntryRow
                    key={entry.id}
                    entry={entry}
                    index={index}
                    actions={
                      <>
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={busy}
                          className="h-8 cursor-pointer gap-1.5 rounded-full border-white/80 bg-white/70 px-3 text-xs backdrop-blur-sm dark:border-white/15 dark:bg-white/[0.06]"
                          onClick={() => {
                            setHoldReasonChoice(HOLD_REASONS[0]);
                            setHoldCustomReason('');
                            setHoldTarget(entry);
                          }}
                        >
                          <Pause className="size-3.5 text-muted-foreground" />
                          Hold
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={busy}
                          className="h-8 cursor-pointer gap-1.5 rounded-full border-white/80 bg-white/70 px-3 text-xs backdrop-blur-sm dark:border-white/15 dark:bg-white/[0.06]"
                          onClick={() => {
                            setSkipReasonChoice(SKIP_REASONS[0]);
                            setSkipCustomReason('');
                            setSkipTarget(entry);
                          }}
                        >
                          <SkipForward className="size-3.5 text-muted-foreground" />
                          Skip
                        </Button>
                      </>
                    }
                  />
                ))
              )}
            </CardContent>
          </Card>

          <div className="flex items-center gap-3 px-1">
            <div className="h-px flex-1 bg-white/60 dark:bg-white/10" />
            <span className="text-[10px] font-semibold tracking-[0.14em] text-muted-foreground uppercase">
              Off-Queue · Arrivals &amp; Hold
            </span>
            <div className="h-px flex-1 bg-white/60 dark:bg-white/10" />
          </div>

          <Card className={cn(LIQUID_GLASS_CARD, 'flex flex-col bg-white/40 dark:bg-slate-900/35')}>
            <CardHeader className="space-y-3 px-6 pt-5 pb-2">
              <div className="flex items-center gap-3">
                <div className={GLASS_ICON_CIRCLE}>
                  <Calendar className="size-4 text-indigo-600 dark:text-indigo-400" />
                </div>
                <div className="flex items-center gap-2.5">
                  <h2 className="text-base font-semibold text-foreground/90">
                    Booked / Held / Skipped
                  </h2>
                  <span className="rounded-full bg-white/70 px-2.5 py-0.5 text-[11px] font-medium text-muted-foreground dark:bg-white/[0.08]">
                    Not in queue
                  </span>
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="inline-flex items-center gap-1 rounded-full border border-white/75 bg-white/55 p-1 backdrop-blur-sm dark:border-white/12 dark:bg-white/[0.06]">
                  <button
                    type="button"
                    onClick={() => setSecondaryTab('booked')}
                    className={
                      secondaryTab === 'booked'
                        ? 'cursor-pointer rounded-full bg-[var(--doctor-accent,#2563EB)] px-3 py-1 text-xs font-semibold text-[var(--doctor-accent-fg,#FFFFFF)] shadow-xs'
                        : 'cursor-pointer rounded-full px-3 py-1 text-xs font-medium text-muted-foreground hover:text-foreground'
                    }
                  >
                    Booked ({board.reserved.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setSecondaryTab('held')}
                    className={
                      secondaryTab === 'held'
                        ? 'cursor-pointer rounded-full bg-[var(--doctor-accent,#2563EB)] px-3 py-1 text-xs font-semibold text-[var(--doctor-accent-fg,#FFFFFF)] shadow-xs'
                        : 'cursor-pointer rounded-full px-3 py-1 text-xs font-medium text-muted-foreground hover:text-foreground'
                    }
                  >
                    Hold ({board.held.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setSecondaryTab('skipped')}
                    className={
                      secondaryTab === 'skipped'
                        ? 'cursor-pointer rounded-full bg-[var(--doctor-accent,#2563EB)] px-3 py-1 text-xs font-semibold text-[var(--doctor-accent-fg,#FFFFFF)] shadow-xs'
                        : 'cursor-pointer rounded-full px-3 py-1 text-xs font-medium text-muted-foreground hover:text-foreground'
                    }
                  >
                    Skipped ({board.skipped.length})
                  </button>
                </div>
                <Badge
                  tone="active"
                  className="gap-1 rounded-full px-2.5 py-0.5 font-medium"
                  title={
                    board.completed.length
                      ? `Completed: ${board.completed.map((c) => `#${c.queueDisplay}`).join(', ')}`
                      : undefined
                  }
                >
                  <CheckCircle2 className="size-3" />
                  Completed ({board.completed.length})
                </Badge>
              </div>
            </CardHeader>
            <CardContent className="max-h-[300px] space-y-2 overflow-y-auto px-6 pt-3 pb-5">
              {secondaryList.length === 0 ? (
                <p className="py-6 text-center text-sm text-muted-foreground">
                  {secondaryTab === 'booked'
                    ? 'No booked patients waiting to check in.'
                    : secondaryTab === 'held'
                      ? 'No patients currently on hold.'
                      : 'No skipped patients.'}
                </p>
              ) : (
                secondaryList.map((entry) => (
                  <EntryRow
                    key={entry.id}
                    entry={entry}
                    actions={
                      <>
                        {entry.state === 'RESERVED' ? (
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={busy}
                            className="h-8 cursor-pointer gap-1.5 rounded-full border-white/80 bg-white/70 px-3 text-xs backdrop-blur-sm dark:border-white/15 dark:bg-white/[0.06]"
                            onClick={() =>
                              void run(() =>
                                api(`/clinic/appointments/${entry.appointmentId}/check-in`, {
                                  method: 'POST',
                                  json: {},
                                }),
                              )
                            }
                          >
                            <CheckCircle2 className="size-3.5 text-[var(--doctor-accent-text,#2563EB)]" />
                            Check in
                          </Button>
                        ) : null}
                        {entry.state === 'HELD' || entry.state === 'SKIPPED' ? (
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={busy}
                            className="h-8 cursor-pointer gap-1.5 rounded-full border-white/80 bg-white/70 px-3 text-xs backdrop-blur-sm dark:border-white/15 dark:bg-white/[0.06]"
                            onClick={() =>
                              void run(() =>
                                api(`/clinic/queue/${entry.id}/restore`, { method: 'POST', json: {} }),
                              )
                            }
                          >
                            <RotateCcw className="size-3.5 text-muted-foreground" />
                            Restore
                          </Button>
                        ) : null}
                      </>
                    }
                  />
                ))
              )}
              {board.completed.length ? (
                <p className="pt-2 text-xs text-muted-foreground">
                  Completed: {board.completed.map((c) => `#${c.queueDisplay}`).join(', ')}
                </p>
              ) : null}
            </CardContent>
          </Card>
        </div>

        {/* RIGHT COLUMN: Unified Now Spotlight Card */}
        <div className="min-w-0 lg:sticky lg:top-[4.5rem] lg:col-span-5 lg:self-start">
          <Card
            className={cn(
              LIQUID_GLASS_CARD,
              board.currentInService
                ? 'border-emerald-500/40 bg-emerald-50/75 hover:bg-emerald-50/85 dark:bg-slate-900/70 dark:hover:bg-slate-900/80'
                : board.currentCalled
                  ? 'border-amber-500/40 bg-amber-50/75 hover:bg-amber-50/85 dark:bg-slate-900/70 dark:hover:bg-slate-900/80'
                  : 'bg-white/75 hover:bg-white/85 dark:bg-slate-900/65 dark:hover:bg-slate-900/75',
            )}
          >
            <CardHeader className="flex flex-row items-center justify-between space-y-0 px-6 pt-5 pb-2">
              <div className="flex items-center gap-3">
                <div className={GLASS_ICON_CIRCLE}>
                  <Stethoscope className="size-4 text-[var(--doctor-accent-text,#2563EB)]" />
                </div>
                <h2 className="text-base font-semibold">Now</h2>
              </div>
              {board.currentInService ? (
                <Badge tone="active" className="gap-1.5 rounded-full px-2.5 py-0.5 font-medium">
                  <span className="size-1.5 rounded-full bg-emerald-500" />
                  In Service
                </Badge>
              ) : board.currentCalled ? (
                <Badge tone="pending" className="gap-1.5 rounded-full px-2.5 py-0.5 font-medium">
                  <span className="size-1.5 rounded-full bg-amber-500" />
                  Called
                </Badge>
              ) : (
                <Badge tone="default" className="rounded-full px-2.5 py-0.5">Idle</Badge>
              )}
            </CardHeader>
            <CardContent className="space-y-4 px-6 pt-2 pb-6">
              <div>
                {nowPrimary ? (
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <p
                          className={`text-[11px] font-semibold tracking-wider uppercase ${
                            board.currentInService
                              ? 'text-emerald-700 dark:text-emerald-300'
                              : 'text-amber-700 dark:text-amber-300'
                          }`}
                        >
                          {nowPrimaryLabel}
                        </p>
                        <p
                          className={`mt-0.5 font-mono text-3xl font-bold tracking-tight tabular-nums ${
                            board.currentInService
                              ? 'text-emerald-700 dark:text-emerald-300'
                              : 'text-amber-700 dark:text-amber-300'
                          }`}
                        >
                          #{nowPrimary.queueDisplay}
                        </p>
                      </div>
                      <div className="min-w-0 text-left sm:text-right">
                        <p className="truncate text-base font-semibold text-foreground">
                          {nowPrimary.patientFullName ?? 'Patient'}
                        </p>
                        <p className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground sm:justify-end">
                          {formatPatientDetails(nowPrimary).map((part, idx) => (
                            <span
                              key={part}
                              className={idx === 0 && nowPrimary.patientNumber ? 'font-mono' : undefined}
                            >
                              {idx > 0 ? <span className="mr-1.5 text-border">|</span> : null}
                              {part}
                            </span>
                          ))}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-2">
                      {nowPrimary.state === 'CALLED' ? (
                        <>
                          <Button
                            size="sm"
                            disabled={busy}
                            className="h-9 flex-1 cursor-pointer gap-1.5 rounded-full bg-[var(--doctor-accent,#2563EB)] px-4 text-xs font-semibold text-[var(--doctor-accent-fg,#FFFFFF)] shadow-sm hover:bg-[var(--doctor-accent-hover,#1D4ED8)]"
                            onClick={() =>
                              void run(() =>
                                api(`/clinic/queue/${nowPrimary.id}/start-turn`, {
                                  method: 'POST',
                                  json: {},
                                }),
                              )
                            }
                          >
                            <Play className="size-3.5" />
                            Start consultation
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={busy}
                            className="h-9 cursor-pointer gap-1.5 rounded-full border-white/80 bg-white/70 px-4 text-xs font-semibold backdrop-blur-sm dark:border-white/15 dark:bg-white/[0.06]"
                            onClick={() => {
                              setSkipReasonChoice(SKIP_REASONS[0]);
                              setSkipCustomReason('');
                              setSkipTarget(nowPrimary);
                            }}
                          >
                            <SkipForward className="size-3.5 text-muted-foreground" />
                            Skip
                          </Button>
                        </>
                      ) : (
                        <Button
                          size="sm"
                          disabled={busy}
                          className="h-9 w-full cursor-pointer gap-1.5 rounded-full bg-[var(--doctor-accent,#2563EB)] px-4 text-xs font-semibold text-[var(--doctor-accent-fg,#FFFFFF)] shadow-sm hover:bg-[var(--doctor-accent-hover,#1D4ED8)]"
                          onClick={() =>
                            void run(() =>
                              api(`/clinic/queue/${nowPrimary.id}/finish-turn`, {
                                method: 'POST',
                                json: {},
                              }),
                            )
                          }
                        >
                          <CheckCircle2 className="size-3.5" />
                          Complete consultation
                        </Button>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="py-5 text-center">
                    <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                      No active patient
                    </p>
                    <p className="mt-1 font-mono text-2xl font-semibold text-muted-foreground">—</p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Click Call Next when ready for the next patient.
                    </p>
                  </div>
                )}
              </div>

              {otherActiveEntries.length > 0 ? (
                <div className="space-y-2 pt-1">
                  <p className="text-xs font-medium text-muted-foreground">
                    Also active ({otherActiveEntries.length})
                  </p>
                  {otherActiveEntries.map((entry) => (
                    <EntryRow
                      key={entry.id}
                      entry={entry}
                      actions={
                        entry.state === 'CALLED' ? (
                          <>
                            <Button
                              size="sm"
                              disabled={busy}
                              className="h-8 cursor-pointer gap-1.5 rounded-full bg-[var(--doctor-accent,#2563EB)] px-3 text-xs font-semibold text-[var(--doctor-accent-fg,#FFFFFF)] hover:bg-[var(--doctor-accent-hover,#1D4ED8)]"
                              onClick={() =>
                                void run(() =>
                                  api(`/clinic/queue/${entry.id}/start-turn`, {
                                    method: 'POST',
                                    json: {},
                                  }),
                                )
                              }
                            >
                              <Play className="size-3.5" />
                              Start
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={busy}
                              className="h-8 cursor-pointer gap-1.5 rounded-full border-white/80 bg-white/70 px-3 text-xs backdrop-blur-sm dark:border-white/15 dark:bg-white/[0.06]"
                              onClick={() => {
                                setSkipReasonChoice(SKIP_REASONS[0]);
                                setSkipCustomReason('');
                                setSkipTarget(entry);
                              }}
                            >
                              <SkipForward className="size-3.5 text-muted-foreground" />
                              Skip
                            </Button>
                          </>
                        ) : (
                          <Button
                            size="sm"
                            disabled={busy}
                            className="h-8 cursor-pointer gap-1.5 rounded-full bg-[var(--doctor-accent,#2563EB)] px-3 text-xs font-semibold text-[var(--doctor-accent-fg,#FFFFFF)] hover:bg-[var(--doctor-accent-hover,#1D4ED8)]"
                            onClick={() =>
                              void run(() =>
                                api(`/clinic/queue/${entry.id}/finish-turn`, {
                                  method: 'POST',
                                  json: {},
                                }),
                              )
                            }
                          >
                            <CheckCircle2 className="size-3.5" />
                            Complete
                          </Button>
                        )
                      }
                    />
                  ))}
                </div>
              ) : null}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Skip Patient Reason Dialog */}
      <Dialog
        open={Boolean(skipTarget)}
        onOpenChange={(open) => {
          if (!open) {
            setSkipTarget(null);
            setSkipCustomReason('');
          }
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <SkipForward className="size-5 text-muted-foreground" />
              Skip Patient
            </DialogTitle>
            <DialogDescription>
              {skipTarget ? (
                <>
                  Skip{' '}
                  <span className="font-mono font-semibold text-foreground">
                    #{skipTarget.queueDisplay}
                  </span>
                  {skipTarget.patientFullName ? ` (${skipTarget.patientFullName})` : ''}? Can be restored
                  later.
                </>
              ) : null}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="skip-patient-reason-select">Reason *</Label>
              <Select value={skipReasonChoice} onValueChange={setSkipReasonChoice}>
                <SelectTrigger
                  id="skip-patient-reason-select"
                  className="h-9 w-full rounded-full border-white/80 bg-white/70 shadow-2xs backdrop-blur-sm dark:border-white/15 dark:bg-slate-900/55"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="rounded-2xl border-white/80 bg-white/90 shadow-xl backdrop-blur-xl dark:border-white/15 dark:bg-slate-900/90">
                  {SKIP_REASONS.map((r) => (
                    <SelectItem key={r} value={r} className="rounded-xl">
                      {r}
                    </SelectItem>
                  ))}
                  <SelectItem value="OTHER" className="rounded-xl">Other (specify)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {skipReasonChoice === 'OTHER' ? (
              <div className="space-y-1.5">
                <Label htmlFor="skip-patient-custom-reason">Custom Reason *</Label>
                <Input
                  id="skip-patient-custom-reason"
                  placeholder="Enter reason (min 3 characters)"
                  className="h-9 rounded-full border-white/80 bg-white/70 px-3.5 shadow-2xs backdrop-blur-sm dark:border-white/15 dark:bg-slate-900/55"
                  value={skipCustomReason}
                  onChange={(e) => setSkipCustomReason(e.target.value)}
                  autoFocus
                />
                {skipCustomReason.trim().length > 0 && skipCustomReason.trim().length < 3 ? (
                  <p className="text-xs text-destructive">Reason must be at least 3 characters.</p>
                ) : null}
              </div>
            ) : null}
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              className="h-9 cursor-pointer rounded-full border-white/80 bg-white/70 px-4 text-xs font-semibold backdrop-blur-sm dark:border-white/15 dark:bg-white/[0.06]"
              onClick={() => {
                setSkipTarget(null);
                setSkipCustomReason('');
              }}
            >
              Cancel
            </Button>
            <Button
              type="button"
              className="h-9 cursor-pointer rounded-full bg-[var(--doctor-accent,#2563EB)] px-4 text-xs font-semibold text-[var(--doctor-accent-fg,#FFFFFF)] shadow-sm hover:bg-[var(--doctor-accent-hover,#1D4ED8)]"
              disabled={
                busy ||
                (skipReasonChoice === 'OTHER' && skipCustomReason.trim().length < 3)
              }
              onClick={() => {
                if (!skipTarget) return;
                const targetId = skipTarget.id;
                const reason =
                  skipReasonChoice === 'OTHER' ? skipCustomReason.trim() : skipReasonChoice;
                void run(() =>
                  api(`/clinic/queue/${targetId}/skip`, {
                    method: 'POST',
                    json: { reason },
                  }),
                ).then(() => {
                  setSkipTarget(null);
                  setSkipCustomReason('');
                });
              }}
            >
              Confirm Skip
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <SessionDetailDialog
        open={detailOpen}
        onOpenChange={setDetailOpen}
        sessionId={id ?? null}
        onUpdated={() => void load()}
        onBookAppointment={(session) => {
          setBookingDefaults({ sessionId: session.id, doctorId: session.doctorId });
          setBookingOpen(true);
        }}
      />

      <AppointmentBookingDialog
        open={bookingOpen}
        onOpenChange={setBookingOpen}
        defaults={bookingDefaults}
        onBooked={() => void load()}
      />

      {/* Pause Session Reason Dialog */}
      <Dialog open={pauseDialogOpen} onOpenChange={setPauseDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <PauseCircle className="size-5 text-amber-600" />
              Pause Session
            </DialogTitle>
            <DialogDescription>
              Select a reason for pausing this session.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="pause-session-reason-select">Reason *</Label>
              <Select value={pauseReasonChoice} onValueChange={setPauseReasonChoice}>
                <SelectTrigger
                  id="pause-session-reason-select"
                  className="h-9 w-full rounded-full border-white/80 bg-white/70 shadow-2xs backdrop-blur-sm dark:border-white/15 dark:bg-slate-900/55"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="rounded-2xl border-white/80 bg-white/90 shadow-xl backdrop-blur-xl dark:border-white/15 dark:bg-slate-900/90">
                  {pauseReasons.map((r) => (
                    <SelectItem key={r} value={r} className="rounded-xl">
                      {r}
                    </SelectItem>
                  ))}
                  <SelectItem value="OTHER" className="rounded-xl">Other (specify)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {pauseReasonChoice === 'OTHER' ? (
              <div className="space-y-1.5">
                <Label htmlFor="pause-session-custom-reason">Custom Reason *</Label>
                <Input
                  id="pause-session-custom-reason"
                  placeholder="Enter reason (min 3 characters)"
                  className="h-9 rounded-full border-white/80 bg-white/70 px-3.5 shadow-2xs backdrop-blur-sm dark:border-white/15 dark:bg-slate-900/55"
                  value={pauseCustomReason}
                  onChange={(e) => setPauseCustomReason(e.target.value)}
                  autoFocus
                />
                {pauseCustomReason.trim().length > 0 && pauseCustomReason.trim().length < 3 ? (
                  <p className="text-xs text-destructive">Reason must be at least 3 characters.</p>
                ) : null}
              </div>
            ) : null}
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              className="h-9 cursor-pointer rounded-full border-white/80 bg-white/70 px-4 text-xs font-semibold backdrop-blur-sm dark:border-white/15 dark:bg-white/[0.06]"
              onClick={() => setPauseDialogOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              className="h-9 cursor-pointer rounded-full bg-[var(--doctor-accent,#2563EB)] px-4 text-xs font-semibold text-[var(--doctor-accent-fg,#FFFFFF)] shadow-sm hover:bg-[var(--doctor-accent-hover,#1D4ED8)]"
              disabled={
                busy ||
                (pauseReasonChoice === 'OTHER' && pauseCustomReason.trim().length < 3)
              }
              onClick={() => {
                const reason =
                  pauseReasonChoice === 'OTHER' ? pauseCustomReason.trim() : pauseReasonChoice;
                void run(() =>
                  api(`/clinic/sessions/${id}/pause`, {
                    method: 'POST',
                    json: { reason },
                  }),
                ).then(() => {
                  setPauseDialogOpen(false);
                  setPauseCustomReason('');
                });
              }}
            >
              Confirm Pause
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Hold Patient Reason Dialog */}
      <Dialog
        open={Boolean(holdTarget)}
        onOpenChange={(open) => {
          if (!open) setHoldTarget(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Place Patient on Hold</DialogTitle>
            <DialogDescription>
              Place{' '}
              <strong className="text-foreground">
                #{holdTarget?.queueDisplay} {holdTarget?.patientFullName}
              </strong>{' '}
              on hold.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="hold-patient-reason-select">Reason *</Label>
              <Select value={holdReasonChoice} onValueChange={setHoldReasonChoice}>
                <SelectTrigger
                  id="hold-patient-reason-select"
                  className="h-9 w-full rounded-full border-white/80 bg-white/70 shadow-2xs backdrop-blur-sm dark:border-white/15 dark:bg-slate-900/55"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="rounded-2xl border-white/80 bg-white/90 shadow-xl backdrop-blur-xl dark:border-white/15 dark:bg-slate-900/90">
                  {HOLD_REASONS.map((r) => (
                    <SelectItem key={r} value={r} className="rounded-xl">
                      {r}
                    </SelectItem>
                  ))}
                  <SelectItem value="OTHER" className="rounded-xl">Other (specify)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {holdReasonChoice === 'OTHER' ? (
              <div className="space-y-1.5">
                <Label htmlFor="hold-patient-custom-reason">Custom Reason *</Label>
                <Input
                  id="hold-patient-custom-reason"
                  placeholder="Enter reason (min 3 characters)"
                  className="h-9 rounded-full border-white/80 bg-white/70 px-3.5 shadow-2xs backdrop-blur-sm dark:border-white/15 dark:bg-slate-900/55"
                  value={holdCustomReason}
                  onChange={(e) => setHoldCustomReason(e.target.value)}
                  autoFocus
                />
                {holdCustomReason.trim().length > 0 && holdCustomReason.trim().length < 3 ? (
                  <p className="text-xs text-destructive">Reason must be at least 3 characters.</p>
                ) : null}
              </div>
            ) : null}
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              className="h-9 cursor-pointer rounded-full border-white/80 bg-white/70 px-4 text-xs font-semibold backdrop-blur-sm dark:border-white/15 dark:bg-white/[0.06]"
              onClick={() => setHoldTarget(null)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              className="h-9 cursor-pointer rounded-full bg-[var(--doctor-accent,#2563EB)] px-4 text-xs font-semibold text-[var(--doctor-accent-fg,#FFFFFF)] shadow-sm hover:bg-[var(--doctor-accent-hover,#1D4ED8)]"
              disabled={
                busy ||
                (holdReasonChoice === 'OTHER' && holdCustomReason.trim().length < 3)
              }
              onClick={() => {
                if (!holdTarget) return;
                const targetId = holdTarget.id;
                const reason =
                  holdReasonChoice === 'OTHER' ? holdCustomReason.trim() : holdReasonChoice;
                void run(() =>
                  api(`/clinic/queue/${targetId}/hold`, {
                    method: 'POST',
                    json: { reason },
                  }),
                ).then(() => {
                  setHoldTarget(null);
                  setHoldCustomReason('');
                });
              }}
            >
              Confirm Hold
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
