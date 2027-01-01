import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import {
  Bookmark,
  Calendar,
  CalendarClock,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  Hash,
  Link2,
  PhoneCall,
  Stethoscope,
  User,
  UserCheck,
  XCircle,
} from 'lucide-react';
import { AppointmentTimingsCard } from '@/components/appointment-timings-card';
import {
  APPOINTMENT_CANCELLATION_REASONS,
  CancellationReasonField,
} from '@/components/cancellation-reason-field';
import { DoctorAvatar } from '@/components/doctor-avatar';
import { PatientAvatar } from '@/components/patient-avatar';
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
import { GLASS_ICON_CIRCLE, LIQUID_GLASS_CARD } from '@/features/dashboard/glass';
import { addDaysIso, clinicTodayIso } from '@/features/sessions/utils/session-formatters';
import { api, ApiError } from '@/lib/api';
import type { Appointment, ConsultationSession } from '@/lib/clinic-types';
import { appointmentDisplayStatus, appointmentDisplayStatusTone } from '@/lib/clinic-types';

export function AppointmentDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [appointment, setAppointment] = useState<Appointment | null>(null);
  /** For a RESCHEDULED appointment: the current booking that replaced it. */
  const [currentBooking, setCurrentBooking] = useState<Appointment | null>(null);
  /** For a replacement appointment: the previous booking it was rescheduled from. */
  const [previousBooking, setPreviousBooking] = useState<Appointment | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [showCancel, setShowCancel] = useState(false);
  const [showReschedule, setShowReschedule] = useState(false);
  const [sessions, setSessions] = useState<ConsultationSession[]>([]);
  const [newSessionId, setNewSessionId] = useState('');
  const [rescheduleReason, setRescheduleReason] = useState('');
  const [trackingUrl, setTrackingUrl] = useState<string | null>(null);

  const load = async () => {
    if (!id) return;
    setError(null);
    try {
      const data = await api<Appointment>(`/clinic/appointments/${id}`);
      setAppointment(data);
      const [nextBooking, prevBooking] = await Promise.all([
        data.status === 'RESCHEDULED' && data.rescheduledToId
          ? api<Appointment>(`/clinic/appointments/${data.rescheduledToId}`)
          : Promise.resolve(null),
        data.rescheduledFromId
          ? api<Appointment>(`/clinic/appointments/${data.rescheduledFromId}`, { toast: false }).catch(
              () => null,
            )
          : Promise.resolve(null),
      ]);
      setCurrentBooking(nextBooking);
      setPreviousBooking(prevBooking);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load appointment');
    }
  };

  useEffect(() => {
    void load();
  }, [id]);

  // Reschedule/cancel act on this appointment, or on the booking that replaced it when it was rescheduled.
  const actionTarget = appointment?.status === 'RESCHEDULED' ? currentBooking : appointment;
  const canChangeBooking = actionTarget?.status === 'CONFIRMED' && !actionTarget.checkedInAt;

  useEffect(() => {
    if (!showReschedule || !actionTarget?.doctorId) return;
    const from = clinicTodayIso();
    const to = addDaysIso(from, 21);
    const qs = new URLSearchParams({
      doctorId: actionTarget.doctorId,
      status: 'SCHEDULED',
      from,
      to,
      limit: '50',
    });
    api<{ items: ConsultationSession[] }>(`/clinic/sessions?${qs}`, { toast: false })
      .then((data) =>
        setSessions(
          data.items.filter(
            (s) => s.id !== actionTarget.sessionId && new Date(s.endAt).getTime() > Date.now(),
          ),
        ),
      )
      .catch(() => setSessions([]));
  }, [showReschedule, actionTarget?.doctorId, actionTarget?.sessionId]);

  if (error) return <p className="text-sm text-destructive">{error}</p>;
  if (!appointment) return <p className="text-sm text-muted-foreground">Loading…</p>;

  const statusTone = appointmentDisplayStatusTone(appointment);

  const displayStatus = appointmentDisplayStatus(appointment);

  const sessionTimeRange = `${
    appointment.startAt
      ? new Date(appointment.startAt).toLocaleTimeString('en-US', {
          hour: '2-digit',
          minute: '2-digit',
          hour12: true,
        })
      : '—'
  } – ${
    appointment.endAt
      ? new Date(appointment.endAt).toLocaleTimeString('en-US', {
          hour: '2-digit',
          minute: '2-digit',
          hour12: true,
        })
      : '—'
  }`;

  const onCancel = async () => {
    if (cancelReason.trim().length < 3 || !actionTarget) return;
    setBusy(true);
    try {
      const updated = await api<Appointment>(`/clinic/appointments/${actionTarget.id}/cancel`, {
        method: 'POST',
        json: { reason: cancelReason.trim() },
      });
      if (actionTarget.id === appointment.id) setAppointment(updated);
      else setCurrentBooking(updated);
      setShowCancel(false);
      setCancelReason('');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Cancel failed');
    } finally {
      setBusy(false);
    }
  };

  const onReschedule = async () => {
    if (!newSessionId || !actionTarget) return;
    setBusy(true);
    try {
      const created = await api<Appointment>(`/clinic/appointments/${actionTarget.id}/reschedule`, {
        method: 'POST',
        json: {
          newSessionId,
          reason: rescheduleReason.trim() || undefined,
          idempotencyKey: crypto.randomUUID(),
        },
      });
      setShowReschedule(false);
      setNewSessionId('');
      setRescheduleReason('');
      navigate(`/appointments/${created.id}`);
    } catch {
      // api() already displays the error toast
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
              Queue #{appointment.queueDisplay}
            </h1>
            <Badge tone={statusTone} className="gap-1.5 rounded-full px-3 py-1">
              {appointment.status === 'CONFIRMED' ? (
                <CheckCircle2 className="size-3.5" />
              ) : null}
              {displayStatus}
            </Badge>
          </div>
          <p className="text-xs text-muted-foreground">
            Booking Reference:{' '}
            <span className="font-mono font-medium text-foreground/80">
              {appointment.bookingReference}
            </span>
          </p>
        </div>

        {/* Action controls & inline tracking link box */}
        <div className="flex flex-wrap items-center gap-2.5">
          {trackingUrl ? (
            <div className="flex max-w-full items-center gap-2 rounded-full border border-white/80 bg-white/70 px-4 py-1.5 backdrop-blur-sm dark:border-white/15 dark:bg-slate-900/55">
              <div className="min-w-0">
                <p className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
                  Tracking Link
                </p>
                <p className="max-w-[240px] truncate font-mono text-xs text-foreground sm:max-w-[300px]">
                  {trackingUrl}
                </p>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                className="rounded-full"
                title="Copy tracking link"
                onClick={async () => {
                  await navigator.clipboard.writeText(trackingUrl);
                  toast.success('Tracking link copied');
                }}
              >
                <Copy className="size-3.5" />
              </Button>
            </div>
          ) : null}

          {appointment.status === 'CONFIRMED' ? (
            <>
              {!appointment.checkedInAt ? (
                <Button
                  type="button"
                  disabled={busy}
                  className="h-9 cursor-pointer rounded-full bg-[var(--doctor-accent,#2563EB)] px-4 text-xs font-semibold text-[var(--doctor-accent-fg,#FFFFFF)] shadow-sm hover:bg-[var(--doctor-accent-hover,#1D4ED8)]"
                  onClick={async () => {
                    setBusy(true);
                    try {
                      await api(`/clinic/appointments/${appointment.id}/check-in`, {
                        method: 'POST',
                        json: {},
                      });
                      // Reload so the status badge reflects the check-in immediately.
                      const refreshed = await api<Appointment>(`/clinic/appointments/${appointment.id}`);
                      setAppointment(refreshed);
                      toast.success('Patient checked in');
                    } catch (err) {
                      setError(err instanceof ApiError ? err.message : 'Check-in failed');
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  <UserCheck className="size-4" />
                  Check in
                </Button>
              ) : null}
              <Button
                type="button"
                variant="outline"
                disabled={busy}
                className="h-9 cursor-pointer rounded-full border-white/80 bg-white/70 px-4 text-xs font-semibold backdrop-blur-sm hover:bg-white dark:border-white/15 dark:bg-white/[0.06]"
                onClick={async () => {
                  setBusy(true);
                  try {
                    const link = await api<{ url: string }>(
                      `/clinic/appointments/${appointment.id}/tracking-link`,
                      { method: 'POST', json: {} },
                    );
                    setTrackingUrl(link.url);
                    await navigator.clipboard.writeText(link.url);
                    toast.success('Tracking link copied');
                  } catch (err) {
                    setError(err instanceof ApiError ? err.message : 'Tracking link failed');
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                <Link2 className="size-4" />
                Copy Tracking Link
              </Button>
            </>
          ) : null}

          {/* Confirmed (or the booking that replaced a rescheduled one): reschedule and cancel are allowed.
              Checked in or cancelled: no further reschedule or cancel. */}
          {canChangeBooking ? (
            <>
              <Button
                type="button"
                variant="outline"
                className="h-9 cursor-pointer rounded-full border-white/80 bg-white/70 px-4 text-xs font-semibold backdrop-blur-sm hover:bg-white dark:border-white/15 dark:bg-white/[0.06]"
                onClick={() => setShowReschedule(true)}
              >
                <CalendarClock className="size-4" />
                Reschedule
              </Button>
              <Button
                type="button"
                variant="outline"
                className="h-9 cursor-pointer rounded-full border-destructive/30 bg-white/70 px-4 text-xs font-semibold text-destructive backdrop-blur-sm hover:bg-destructive/10 dark:bg-white/[0.06]"
                onClick={() => setShowCancel(true)}
              >
                <XCircle className="size-4" />
                Cancel
              </Button>
            </>
          ) : null}
        </div>
      </div>

      {/* Patient & Session 2-column grid */}
      <div className="grid gap-4 md:grid-cols-2">
        <Card className={`${LIQUID_GLASS_CARD} overflow-hidden`}>
          <CardHeader className="flex-row items-center gap-3 px-6 pt-5 pb-2">
            <div className={GLASS_ICON_CIRCLE}>
              <User className="size-4 text-[var(--doctor-accent-text,#2563EB)]" />
            </div>
            <h2 className="text-sm font-semibold">Patient</h2>
          </CardHeader>
          <CardContent className="flex flex-1 flex-col justify-between gap-4 px-6 pt-2 pb-5">
            <div className="flex items-center gap-4 rounded-2xl bg-[var(--doctor-accent,#2563EB)]/[0.045] p-3.5 dark:bg-white/[0.04]">
              <PatientAvatar
                patientId={appointment.patientId}
                displayName={appointment.patientFullName ?? 'Patient'}
                size="lg"
                className="shrink-0"
              />
              <div className="min-w-0 space-y-1">
                <p className="truncate text-base font-semibold text-foreground">
                  {appointment.patientFullName}
                </p>
                <span className="inline-flex items-center rounded-full border border-white/70 bg-white/70 px-2.5 py-0.5 font-mono text-xs text-muted-foreground dark:border-white/12 dark:bg-white/[0.06]">
                  {appointment.patientNumber}
                </span>
              </div>
            </div>
            <Link to={`/patients/${appointment.patientId}`} className="block">
              <Button
                className="h-9 w-full cursor-pointer rounded-full bg-[var(--doctor-accent,#2563EB)] text-xs font-semibold text-[var(--doctor-accent-fg,#FFFFFF)] shadow-sm hover:bg-[var(--doctor-accent-hover,#1D4ED8)]"
                variant="default"
                type="button"
              >
                <ExternalLink className="size-4" />
                Open patient
              </Button>
            </Link>
          </CardContent>
        </Card>

        <Card className={`${LIQUID_GLASS_CARD} overflow-hidden`}>
          <CardHeader className="flex-row items-center gap-3 px-6 pt-5 pb-2">
            <div className={GLASS_ICON_CIRCLE}>
              <Stethoscope className="size-4 text-[var(--doctor-accent-text,#2563EB)]" />
            </div>
            <h2 className="text-sm font-semibold">Session</h2>
          </CardHeader>
          <CardContent className="flex flex-1 flex-col justify-between gap-4 px-6 pt-2 pb-5">
            <div className="grid gap-4 rounded-2xl bg-[var(--doctor-accent,#2563EB)]/[0.045] p-3.5 sm:grid-cols-2 sm:items-center dark:bg-white/[0.04]">
              <div className="flex items-center gap-3.5">
                {appointment.doctorId ? (
                  <DoctorAvatar
                    doctorId={appointment.doctorId}
                    displayName={appointment.doctorDisplayName ?? 'Doctor'}
                    size="lg"
                    className="shrink-0"
                  />
                ) : null}
                <div className="min-w-0">
                  <p className="truncate text-base font-semibold text-foreground">
                    {appointment.doctorDisplayName}
                  </p>
                  <p className="text-xs text-muted-foreground">Doctor</p>
                </div>
              </div>

              <div className="space-y-2 text-sm sm:border-l sm:border-slate-200/60 sm:pl-4 dark:sm:border-white/10">
                <div className="flex items-center gap-2 text-foreground">
                  <Calendar className="size-4 shrink-0 text-muted-foreground" />
                  <span className="font-medium">{appointment.localDate}</span>
                </div>
                <div className="flex items-center gap-2 text-foreground">
                  <Clock className="size-4 shrink-0 text-muted-foreground" />
                  <span className="font-medium">{sessionTimeRange}</span>
                </div>
              </div>
            </div>

            <Link to={`/sessions/${appointment.sessionId}`} className="block">
              <Button
                className="h-9 w-full cursor-pointer rounded-full border-white/80 bg-white/70 text-xs font-semibold backdrop-blur-sm hover:bg-white dark:border-white/15 dark:bg-white/[0.06]"
                variant="outline"
                type="button"
              >
                <ExternalLink className="size-4" />
                Open session
              </Button>
            </Link>
          </CardContent>
        </Card>
      </div>

      {/* Booking Details */}
      <Card className={`${LIQUID_GLASS_CARD} overflow-hidden`}>
        <CardHeader className="flex-row items-center gap-3 px-6 pt-5 pb-2">
          <div className={GLASS_ICON_CIRCLE}>
            <Calendar className="size-4 text-[var(--doctor-accent-text,#2563EB)]" />
          </div>
          <h2 className="text-sm font-semibold">Booking Details</h2>
        </CardHeader>
        <CardContent className="px-6 pt-2 pb-5">
          <div className="grid gap-4 rounded-2xl bg-[var(--doctor-accent,#2563EB)]/[0.045] p-4 sm:grid-cols-2 lg:grid-cols-5 dark:bg-white/[0.04]">
            <div className="space-y-1">
              <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <Bookmark className="size-3.5" />
                Booking Reference
              </p>
              <p className="font-mono text-sm font-semibold text-foreground">
                {appointment.bookingReference}
              </p>
            </div>

            <div className="space-y-1">
              <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <Hash className="size-3.5" />
                Queue Number
              </p>
              <p className="text-sm font-semibold text-foreground">#{appointment.queueDisplay}</p>
            </div>

            <div className="space-y-1">
              <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <CheckCircle2 className="size-3.5" />
                Status
              </p>
              <div>
                <Badge tone={statusTone} className="rounded-full px-2.5 py-0.5">{displayStatus}</Badge>
              </div>
            </div>

            <div className="space-y-1">
              <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <PhoneCall className="size-3.5" />
                Source
              </p>
              <p className="text-sm font-semibold text-foreground">{appointment.bookingSource}</p>
            </div>

            <div className="space-y-1">
              <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <Clock className="size-3.5" />
                Created
              </p>
              <p className="text-sm font-medium text-foreground">
                {new Date(appointment.createdAt).toLocaleString()}
              </p>
            </div>
          </div>

          {appointment.internalNotes || appointment.cancellationReason ? (
            <div className="mt-4 space-y-2 border-t border-border/60 pt-4 text-sm">
              {appointment.internalNotes ? (
                <p>
                  <span className="text-muted-foreground">Notes:</span> {appointment.internalNotes}
                </p>
              ) : null}
              {appointment.cancellationReason ? (
                <p>
                  <span className="text-muted-foreground">Cancellation:</span>{' '}
                  {appointment.cancellationReason}
                </p>
              ) : null}
            </div>
          ) : null}

          {(appointment.status === 'RESCHEDULED' && currentBooking) ||
          appointment.rescheduledFromId ||
          appointment.rescheduleReason ? (
            <div className="mt-4 space-y-2 rounded-2xl border border-white/60 bg-white/45 p-4 text-sm backdrop-blur-sm dark:border-white/10 dark:bg-white/[0.04]">
              <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                <CalendarClock className="size-3.5" />
                Rescheduling Details
              </p>
              {appointment.status === 'RESCHEDULED' && currentBooking ? (
                <p>
                  <span className="text-muted-foreground">Rescheduled to:</span>{' '}
                  <Link className="text-primary underline" to={`/appointments/${currentBooking.id}`}>
                    {currentBooking.bookingReference}
                  </Link>{' '}
                  ({appointmentDisplayStatus(currentBooking)}
                  {currentBooking.localDate ? ` · ${currentBooking.localDate}` : ''})
                </p>
              ) : null}
              {appointment.rescheduledFromId ? (
                <p>
                  <span className="text-muted-foreground">Rescheduled from:</span>{' '}
                  <Link
                    className="text-primary underline"
                    to={`/appointments/${appointment.rescheduledFromId}`}
                  >
                    {previousBooking ? previousBooking.bookingReference : 'previous appointment'}
                  </Link>
                  {previousBooking?.localDate
                    ? ` (${previousBooking.localDate}${
                        previousBooking.startAt
                          ? ` · ${new Date(previousBooking.startAt).toLocaleTimeString('en-US', {
                              hour: '2-digit',
                              minute: '2-digit',
                              hour12: true,
                            })}`
                          : ''
                      })`
                    : ''}
                </p>
              ) : null}
              {appointment.rescheduleReason ? (
                <p>
                  <span className="text-muted-foreground">Reason:</span>{' '}
                  {appointment.rescheduleReason}
                </p>
              ) : null}
            </div>
          ) : null}
        </CardContent>
      </Card>

      {/* Queue Timeline / Visit Timings */}
      <AppointmentTimingsCard appointment={appointment} />

      {/* Cancel Dialog */}
      <Dialog
        open={showCancel}
        onOpenChange={(next) => {
          if (busy) return;
          setShowCancel(next);
          if (!next) setCancelReason('');
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <XCircle className="size-4 text-destructive" />
              Cancel appointment
            </DialogTitle>
            <DialogDescription>
              {actionTarget && actionTarget.id !== appointment.id
                ? `Cancels ${actionTarget.bookingReference}. `
                : ''}
              Queue #{actionTarget?.queueDisplay ?? appointment.queueDisplay} remains reserved.
            </DialogDescription>
          </DialogHeader>
          <CancellationReasonField
            id="appointment-cancel-reason"
            reasons={APPOINTMENT_CANCELLATION_REASONS}
            onChange={setCancelReason}
          />
          {error ? <p className="text-sm text-destructive">{error}</p> : null}
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              className="h-9 cursor-pointer rounded-full border-white/80 bg-white/70 px-4 text-xs font-semibold backdrop-blur-sm dark:border-white/15 dark:bg-white/[0.06]"
              disabled={busy}
              onClick={() => {
                setShowCancel(false);
                setCancelReason('');
              }}
            >
              Keep
            </Button>
            <Button
              type="button"
              variant="destructive"
              className="h-9 cursor-pointer rounded-full px-4 text-xs font-semibold"
              disabled={busy || cancelReason.trim().length < 3}
              onClick={() => void onCancel()}
            >
              {busy ? 'Cancelling…' : 'Confirm cancel'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Reschedule Dialog */}
      <Dialog
        open={showReschedule}
        onOpenChange={(open) => {
          setShowReschedule(open);
          if (!open) {
            setNewSessionId('');
            setRescheduleReason('');
          }
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <CalendarClock className="size-4 text-[var(--doctor-accent-text,#2563EB)]" />
              Reschedule appointment
            </DialogTitle>
            <DialogDescription>
              {actionTarget && actionTarget.id !== appointment.id
                ? `This reschedules the current booking ${actionTarget.bookingReference}.`
                : 'Select a new scheduled session for this appointment.'}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-1">
            <div className="space-y-1.5">
              <Label>New session</Label>
              <Select value={newSessionId || undefined} onValueChange={setNewSessionId}>
                <SelectTrigger className="h-9 w-full rounded-full border-white/80 bg-white/70 shadow-2xs backdrop-blur-sm dark:border-white/15 dark:bg-slate-900/55">
                  <SelectValue placeholder="Select destination session" />
                </SelectTrigger>
                <SelectContent className="rounded-2xl border-white/80 bg-white/90 shadow-xl backdrop-blur-xl dark:border-white/15 dark:bg-slate-900/90">
                  {sessions.map((s) => (
                    <SelectItem key={s.id} value={s.id} className="rounded-xl">
                      {s.localDate} ·{' '}
                      {new Date(s.startAt).toLocaleTimeString('en-US', {
                        hour: '2-digit',
                        minute: '2-digit',
                        hour12: true,
                      })}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Reason (optional)</Label>
              <Input
                placeholder="Optional reason for rescheduling"
                className="h-9 rounded-full border-white/80 bg-white/70 px-3.5 shadow-2xs backdrop-blur-sm dark:border-white/15 dark:bg-slate-900/55"
                value={rescheduleReason}
                onChange={(e) => setRescheduleReason(e.target.value)}
              />
            </div>
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              className="h-9 cursor-pointer rounded-full border-white/80 bg-white/70 px-4 text-xs font-semibold backdrop-blur-sm dark:border-white/15 dark:bg-white/[0.06]"
              onClick={() => setShowReschedule(false)}
            >
              Close
            </Button>
            <Button
              type="button"
              className="h-9 cursor-pointer rounded-full bg-[var(--doctor-accent,#2563EB)] px-4 text-xs font-semibold text-[var(--doctor-accent-fg,#FFFFFF)] shadow-sm hover:bg-[var(--doctor-accent-hover,#1D4ED8)]"
              disabled={busy || !newSessionId}
              onClick={() => void onReschedule()}
            >
              Confirm reschedule
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
