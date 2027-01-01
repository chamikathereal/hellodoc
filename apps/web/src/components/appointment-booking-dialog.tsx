import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Calendar, Check, ClipboardCheck, Info, Loader2, Lock, MapPin, Phone, Search, User, X } from 'lucide-react';
import { DoctorAvatar } from '@/components/doctor-avatar';
import { HelloDocPatternOverlay } from '@/components/hellodoc-pattern-overlay';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Calendar as DatePickerCalendar } from '@/components/ui/calendar';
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
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { addDaysIso, clinicTodayIso } from '@/features/sessions/utils/session-formatters';
import { formatRegisteredDate } from '@/features/patients/utils/patient-display';
import { GLASS_ICON_CIRCLE } from '@/features/dashboard/glass';
import { useIsMobile } from '@/hooks/use-mobile';
import { PatientFormDialog } from '@/components/patient-form-dialog';
import { api, ApiError } from '@/lib/api';
import { notify } from '@/lib/notify';
import type {
  Appointment,
  ConsultationSession,
  Doctor,
  Patient,
  SessionAvailability,
} from '@/lib/clinic-types';

function formatSessionLabel(session: ConsultationSession) {
  const start = new Date(session.startAt).toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
  const end = new Date(session.endAt).toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
  return `${session.localDate} · ${start} – ${end}`;
}

export type AppointmentBookingDefaults = {
  patientId?: string;
  doctorId?: string;
  sessionId?: string;
};

export function AppointmentBookingDialog({
  open,
  onOpenChange,
  defaults,
  onBooked,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  defaults?: AppointmentBookingDefaults;
  onBooked?: () => void;
}) {
  const isMobile = useIsMobile();
  const navigate = useNavigate();
  const idempotencyKeyRef = useRef(crypto.randomUUID());

  const [patientQ, setPatientQ] = useState('');
  const [patientPhone, setPatientPhone] = useState('');
  const [patientResults, setPatientResults] = useState<Patient[]>([]);
  const [selectedPatient, setSelectedPatient] = useState<Patient | null>(null);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const searchDebounceRef = useRef<NodeJS.Timeout | null>(null);
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [doctorId, setDoctorId] = useState('');
  const [sessionDate, setSessionDate] = useState(clinicTodayIso());
  const [datePickerOpen, setDatePickerOpen] = useState(false);
  const [sessions, setSessions] = useState<ConsultationSession[]>([]);
  const [sessionsLoading, setSessionsLoading] = useState(false);
  const [sessionId, setSessionId] = useState('');
  const [availability, setAvailability] = useState<SessionAvailability | null>(null);
  const [activeBookingSessionIds, setActiveBookingSessionIds] = useState<Set<string>>(new Set());
  const [bookingSource, setBookingSource] = useState<'PHONE' | 'WALK_IN'>('PHONE');
  const [notes, setNotes] = useState('');
  const [step, setStep] = useState<'form' | 'confirm' | 'done'>('form');
  const [created, setCreated] = useState<Appointment | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [searching, setSearching] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [registerPatientOpen, setRegisterPatientOpen] = useState(false);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setDropdownOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current);
    };
  }, []);

  const handleSelectPatient = (p: Patient) => {
    setSelectedPatient(p);
    setPatientQ(`${p.fullName} (${p.patientNumber})`);
    const phone = p.primaryContact?.displayValue ?? '';
    setPatientPhone(phone);
    setDropdownOpen(false);
    setPatientResults([]);
    setError(null);
  };

  const handleClearPatient = () => {
    setSelectedPatient(null);
    setPatientQ('');
    setPatientPhone('');
    setPatientResults([]);
    setDropdownOpen(false);
  };

  const handlePatientInputChange = (val: string) => {
    if (selectedPatient) {
      setSelectedPatient(null);
      setPatientPhone('');
    }
    setPatientQ(val);

    if (searchDebounceRef.current) {
      clearTimeout(searchDebounceRef.current);
    }

    if (!val.trim()) {
      setPatientResults([]);
      setDropdownOpen(false);
      setSearching(false);
      return;
    }

    setDropdownOpen(true);
    setSearching(true);
    searchDebounceRef.current = setTimeout(async () => {
      try {
        const data = await api<{ items: Patient[] }>(
          `/clinic/patients?${new URLSearchParams({
            q: val.trim(),
            status: 'ACTIVE',
            limit: '10',
          })}`,
          { toast: false },
        );
        setPatientResults(data.items);
      } catch {
        setPatientResults([]);
      } finally {
        setSearching(false);
      }
    }, 250);
  };

  useEffect(() => {
    if (!open) return;
    setError(null);
    setStep('form');
    setCreated(null);
    setPatientQ('');
    setPatientPhone('');
    setPatientResults([]);
    setSelectedPatient(null);
    setDropdownOpen(false);
    setDoctorId(defaults?.doctorId ?? '');
    setSessionId(defaults?.sessionId ?? '');
    setSessionDate(clinicTodayIso());
    setBookingSource('PHONE');
    setNotes('');
    setAvailability(null);
    setActiveBookingSessionIds(new Set());
    idempotencyKeyRef.current = crypto.randomUUID();

    api<{ items: Doctor[] }>('/clinic/doctors?status=ACTIVE&limit=100', { toast: false })
      .then((data) => setDoctors(data.items))
      .catch(() => setDoctors([]));

    if (defaults?.patientId) {
      api<Patient>(`/clinic/patients/${defaults.patientId}`, { toast: false })
        .then((p) => {
          handleSelectPatient(p);
        })
        .catch(() => undefined);
    }
  }, [open, defaults?.patientId, defaults?.doctorId, defaults?.sessionId]);

  useEffect(() => {
    if (!open || !doctorId) {
      setSessions([]);
      setSessionsLoading(false);
      return;
    }
    let active = true;
    setSessionsLoading(true);
    const to = addDaysIso(sessionDate, 14);
    const qs = new URLSearchParams({
      doctorId,
      // Open (and paused/delayed) sessions stay bookable while they have room and have not ended.
      status: 'SCHEDULED,OPEN,PAUSED,DELAYED',
      from: sessionDate,
      to,
      limit: '50',
    });
    api<{ items: ConsultationSession[] }>(`/clinic/sessions?${qs}`, { toast: false })
      .then((data) => {
        if (!active) return;
        const bookable = data.items.filter((s) => new Date(s.endAt).getTime() > Date.now());
        setSessions(bookable);
        const current = sessionId ? bookable.find((s) => s.id === sessionId) : undefined;
        if (sessionId && !current) setSessionId('');
        // A preselected session on a later date moves "From date" to match it.
        if (current && current.localDate !== sessionDate) setSessionDate(current.localDate);
      })
      .catch(() => {
        if (active) setSessions([]);
      })
      .finally(() => {
        if (active) setSessionsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [open, doctorId, sessionDate]);

  const sessionsOnDate = useMemo(
    () => sessions.filter((s) => s.localDate === sessionDate),
    [sessions, sessionDate],
  );
  const laterSessions = useMemo(
    () => sessions.filter((s) => s.localDate !== sessionDate),
    [sessions, sessionDate],
  );

  const handleSelectSession = (id: string) => {
    setSessionId(id);
    // Keep "From date" in sync with the chosen session's date.
    const chosen = sessions.find((s) => s.id === id);
    if (chosen && chosen.localDate !== sessionDate) setSessionDate(chosen.localDate);
  };

  useEffect(() => {
    if (!open || !sessionId) {
      setAvailability(null);
      return;
    }
    api<SessionAvailability>(`/clinic/sessions/${sessionId}/availability`, { toast: false })
      .then(setAvailability)
      .catch(() => setAvailability(null));
  }, [open, sessionId]);

  useEffect(() => {
    if (!open || !selectedPatient?.id) {
      setActiveBookingSessionIds(new Set());
      return;
    }
    let active = true;
    api<{ items: Appointment[] }>(
      `/clinic/appointments?patientId=${selectedPatient.id}&status=CONFIRMED&limit=100`,
      { toast: false },
    )
      .then((data) => {
        if (!active) return;
        setActiveBookingSessionIds(new Set(data.items.map((a) => a.sessionId)));
      })
      .catch(() => {
        if (active) setActiveBookingSessionIds(new Set());
      });
    return () => {
      active = false;
    };
  }, [open, selectedPatient?.id]);

  const selectedSession = useMemo(
    () => sessions.find((s) => s.id === sessionId) ?? null,
    [sessions, sessionId],
  );
  const selectedSessionHasActiveBooking = Boolean(
    sessionId && activeBookingSessionIds.has(sessionId),
  );

  const goConfirm = () => {
    setError(null);
    if (!selectedPatient) {
      const message = 'Select a patient';
      setError(message);
      notify.validation(message);
      return;
    }
    if (!sessionId || !availability?.bookable) {
      const message = 'Select a bookable session with remaining capacity';
      setError(message);
      notify.validation(message);
      return;
    }
    if (selectedSessionHasActiveBooking) {
      const message = 'Patient already has an active booking in this session';
      setError(message);
      notify.validation(message);
      return;
    }
    setStep('confirm');
  };

  const submit = async () => {
    if (!selectedPatient || !sessionId) return;
    setSubmitting(true);
    setError(null);
    try {
      const appointment = await api<Appointment>('/clinic/appointments', {
        method: 'POST',
        json: {
          patientId: selectedPatient.id,
          sessionId,
          bookingSource,
          internalNotes: notes.trim() || undefined,
          idempotencyKey: idempotencyKeyRef.current,
        },
      });
      idempotencyKeyRef.current = crypto.randomUUID();
      setCreated(appointment);
      setStep('done');
      onBooked?.();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Booking failed');
      if (sessionId) {
        api<SessionAvailability>(`/clinic/sessions/${sessionId}/availability`, { toast: false })
          .then(setAvailability)
          .catch(() => undefined);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const body = (
    <div className="space-y-4">
      {error ? (
        <Alert variant="destructive">
          <AlertTitle>Booking issue</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}

      {step === 'done' && created ? (
        <div className="relative overflow-hidden rounded-2xl border border-white/75 bg-white/55 p-5 text-sm backdrop-blur-sm dark:border-white/12 dark:bg-white/[0.04]">
          <HelloDocPatternOverlay className="opacity-45" />
          <div className="relative z-10 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <p className="font-mono text-4xl font-bold tracking-wider text-[var(--doctor-accent-text,#2563EB)]">
                #{created.queueDisplay}
              </p>
              <Badge tone="active" className="rounded-full px-2.5 py-0.5">
                Confirmed
              </Badge>
            </div>
            <div className="space-y-2 pt-1">
              <p>
                <span className="text-muted-foreground">Booking ref:</span>{' '}
                <span className="font-mono font-medium text-foreground">{created.bookingReference}</span>
              </p>
              <p>
                <span className="text-muted-foreground">Patient:</span>{' '}
                <span className="font-medium text-foreground">
                  {created.patientFullName} ({created.patientNumber})
                </span>
              </p>
              <div className="flex items-center gap-2">
                <span className="text-muted-foreground">Doctor:</span>
                {created.doctorId ? (
                  <DoctorAvatar
                    doctorId={created.doctorId}
                    displayName={created.doctorDisplayName ?? 'Doctor'}
                    size="sm"
                    className="shrink-0"
                  />
                ) : null}
                <span className="font-medium text-foreground">{created.doctorDisplayName}</span>
              </div>
              <p>
                <span className="text-muted-foreground">Date:</span>{' '}
                <span className="font-medium text-foreground">{created.localDate}</span>
              </p>
            </div>
          </div>
        </div>
      ) : null}

      {step === 'form' ? (
        <div className="space-y-5">
          <section className="space-y-3">
            <h3 className="text-sm font-semibold">1. Patient</h3>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5 relative" ref={dropdownRef}>
                <div className="flex items-center justify-between">
                  <Label htmlFor="patient-search-input">Name, mobile or patient ID</Label>
                  {selectedPatient && (
                    <button
                      type="button"
                      onClick={handleClearPatient}
                      className="text-xs text-muted-foreground hover:text-destructive flex items-center gap-1 font-medium transition-colors"
                    >
                      <X className="size-3" />
                      Change
                    </button>
                  )}
                </div>
                <div className="relative">
                  <Search className="absolute left-3 top-2.5 size-4 text-muted-foreground" />
                  <Input
                    id="patient-search-input"
                    value={patientQ}
                    onChange={(e) => handlePatientInputChange(e.target.value)}
                    onFocus={() => {
                      if (!selectedPatient && patientQ.trim().length > 0) {
                        setDropdownOpen(true);
                      }
                    }}
                    placeholder="Type name or 07X mobile…"
                    className={`h-9 rounded-full border-white/80 bg-white/70 pl-9 shadow-2xs backdrop-blur-sm dark:border-white/15 dark:bg-slate-900/55 ${
                      selectedPatient ? 'pr-8 font-medium border-[var(--doctor-accent,#2563EB)]/50 bg-[var(--doctor-accent,#2563EB)]/5 text-foreground' : ''
                    }`}
                    autoComplete="off"
                  />
                  {searching ? (
                    <Loader2 className="absolute right-3 top-2.5 size-4 animate-spin text-muted-foreground" />
                  ) : selectedPatient ? (
                    <button
                      type="button"
                      onClick={handleClearPatient}
                      className="absolute right-2.5 top-2.5 text-muted-foreground hover:text-foreground"
                      title="Clear patient selection"
                    >
                      <X className="size-4" />
                    </button>
                  ) : null}
                </div>

                {/* Floating Search Dropdown */}
                {dropdownOpen && !selectedPatient && (
                  <div className="absolute left-0 right-0 top-full z-50 mt-1.5 max-h-60 overflow-y-auto rounded-2xl border border-white/80 bg-white/95 p-1 text-popover-foreground shadow-xl backdrop-blur-xl dark:border-white/15 dark:bg-slate-900/95">
                    {searching ? (
                      <div className="flex items-center justify-center gap-2 py-4 text-xs text-muted-foreground">
                        <Loader2 className="size-3.5 animate-spin" />
                        Searching patients…
                      </div>
                    ) : patientResults.length === 0 ? (
                      <div className="p-3 text-center text-xs text-muted-foreground space-y-2">
                        <p>No patients found matching "{patientQ}".</p>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="h-7 text-xs"
                          onClick={() => {
                            setDropdownOpen(false);
                            setRegisterPatientOpen(true);
                          }}
                        >
                          + Register as new patient
                        </Button>
                      </div>
                    ) : (
                      <ul className="divide-y divide-border/50 py-1">
                        {patientResults.map((p) => (
                          <li key={p.id}>
                            <button
                              type="button"
                              className="w-full px-3 py-2 text-left text-xs hover:bg-accent hover:text-accent-foreground transition-colors flex items-center justify-between"
                              onClick={() => handleSelectPatient(p)}
                            >
                              <div className="space-y-0.5">
                                <div className="font-semibold text-foreground flex items-center gap-2">
                                  <span>{p.fullName}</span>
                                  <Badge tone="suspended" className="font-mono text-[10px] px-1.5 py-0">
                                    {p.patientNumber}
                                  </Badge>
                                </div>
                                <div className="text-muted-foreground flex items-center gap-1.5">
                                  <Phone className="size-3 text-primary" />
                                  <span className="font-mono">{p.primaryContact?.displayValue ?? 'No phone recorded'}</span>
                                  {p.approximateAgeYears ? <span>· {p.approximateAgeYears} yrs</span> : null}
                                  {p.sex ? <span>· {p.sex}</span> : null}
                                </div>
                              </div>
                              <Check className="size-4 text-primary opacity-0 hover:opacity-100" />
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label htmlFor="patient-phone-input">Phone</Label>
                  {selectedPatient && (
                    <span className="text-[11px] text-emerald-700 dark:text-emerald-400 flex items-center gap-1 font-medium">
                      <Lock className="size-3" />
                      Locked to record
                    </span>
                  )}
                </div>
                <div className="relative">
                  <Phone className="absolute left-3 top-2.5 size-4 text-muted-foreground" />
                  <Input
                    id="patient-phone-input"
                    value={patientPhone}
                    readOnly={Boolean(selectedPatient)}
                    onChange={(e) => !selectedPatient && setPatientPhone(e.target.value)}
                    placeholder="0771234567"
                    className={`h-9 rounded-full border-white/80 pl-9 shadow-2xs backdrop-blur-sm dark:border-white/15 ${
                      selectedPatient
                        ? 'bg-white/50 text-muted-foreground cursor-not-allowed select-none font-medium dark:bg-slate-900/40'
                        : 'bg-white/70 dark:bg-slate-900/55'
                    }`}
                  />
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between pt-1">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-8 text-xs text-primary px-2"
                onClick={() => setRegisterPatientOpen(true)}
              >
                + Register new patient
              </Button>
              {selectedPatient && (
                <span className="text-xs text-emerald-700 dark:text-emerald-400 flex items-center gap-1">
                  <Check className="size-3.5" />
                  Selected: <strong>{selectedPatient.fullName}</strong>
                </span>
              )}
            </div>
          </section>

          <section className="space-y-3">
            <h3 className="text-sm font-semibold">2. Doctor & session</h3>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Doctor</Label>
                <Select
                  value={doctorId || undefined}
                  onValueChange={(value) => {
                    setDoctorId(value);
                    setSessionId('');
                  }}
                >
                  <SelectTrigger className="h-9 w-full rounded-full border-white/80 bg-white/70 shadow-2xs backdrop-blur-sm dark:border-white/15 dark:bg-slate-900/55">
                    <SelectValue placeholder="Select doctor" />
                  </SelectTrigger>
                  <SelectContent className="rounded-2xl border-white/80 bg-white/90 shadow-xl backdrop-blur-xl dark:border-white/15 dark:bg-slate-900/90">
                    {doctors.map((d) => (
                      <SelectItem key={d.id} value={d.id} className="rounded-xl">
                        {d.displayName}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>From date</Label>
                <Popover open={datePickerOpen} onOpenChange={setDatePickerOpen}>
                  <PopoverTrigger asChild>
                    <Button
                      type="button"
                      variant="outline"
                      className="h-9 w-full cursor-pointer justify-between rounded-full border-white/80 bg-white/70 px-3.5 text-sm font-normal text-foreground shadow-2xs backdrop-blur-sm hover:bg-white/90 dark:border-white/15 dark:bg-slate-900/55"
                    >
                      <span className="truncate">
                        {sessionDate ? formatRegisteredDate(`${sessionDate}T12:00:00`) : 'Select date'}
                      </span>
                      <Calendar className="size-4 shrink-0 text-muted-foreground" />
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent
                    className="w-auto rounded-2xl border-white/80 bg-white/95 p-0 shadow-xl backdrop-blur-xl dark:border-white/15 dark:bg-slate-900/95"
                    align="start"
                  >
                    <DatePickerCalendar
                      mode="single"
                      captionLayout="dropdown"
                      selected={sessionDate ? new Date(`${sessionDate}T12:00:00`) : undefined}
                      disabled={{ before: new Date(`${clinicTodayIso()}T00:00:00`) }}
                      onSelect={(date) => {
                        const today = clinicTodayIso();
                        if (!date) {
                          setSessionDate(today);
                        } else {
                          const y = date.getFullYear();
                          const m = String(date.getMonth() + 1).padStart(2, '0');
                          const d = String(date.getDate()).padStart(2, '0');
                          const iso = `${y}-${m}-${d}`;
                          setSessionDate(iso < today ? today : iso);
                        }
                        setDatePickerOpen(false);
                      }}
                    />
                  </PopoverContent>
                </Popover>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Available session</Label>
              <Select
                value={sessionId || undefined}
                onValueChange={handleSelectSession}
                disabled={!sessions.length}
              >
                <SelectTrigger className="h-9 w-full rounded-full border-white/80 bg-white/70 shadow-2xs backdrop-blur-sm dark:border-white/15 dark:bg-slate-900/55">
                  <SelectValue
                    placeholder={
                      !doctorId
                        ? 'Select a doctor first'
                        : sessionsLoading
                          ? 'Loading sessions…'
                          : sessionsOnDate.length
                            ? 'Select session'
                            : laterSessions.length
                              ? 'Select a session on another date'
                              : 'No sessions available'
                    }
                  />
                </SelectTrigger>
                <SelectContent className="rounded-2xl border-white/80 bg-white/90 shadow-xl backdrop-blur-xl dark:border-white/15 dark:bg-slate-900/90">
                  {sessionsOnDate.length ? (
                    <SelectGroup>
                      <SelectLabel>Sessions on {sessionDate}</SelectLabel>
                      {sessionsOnDate.map((s) => {
                        const hasActive = activeBookingSessionIds.has(s.id);
                        return (
                          <SelectItem key={s.id} value={s.id} disabled={hasActive} className="rounded-xl">
                            {formatSessionLabel(s)} · cap {s.capacity}
                            {hasActive ? ' · Active booking exists' : ''}
                          </SelectItem>
                        );
                      })}
                    </SelectGroup>
                  ) : null}
                  {laterSessions.length ? (
                    <SelectGroup>
                      <SelectLabel>Next available sessions</SelectLabel>
                      {laterSessions.map((s) => {
                        const hasActive = activeBookingSessionIds.has(s.id);
                        return (
                          <SelectItem key={s.id} value={s.id} disabled={hasActive} className="rounded-xl">
                            {formatSessionLabel(s)} · cap {s.capacity}
                            {hasActive ? ' · Active booking exists' : ''}
                          </SelectItem>
                        );
                      })}
                    </SelectGroup>
                  ) : null}
                </SelectContent>
              </Select>
              {selectedSessionHasActiveBooking ? (
                <p className="text-sm font-medium text-destructive">
                  This patient already has an active booking in this session.
                </p>
              ) : null}
              {doctorId && !sessionsLoading && sessionsOnDate.length === 0 ? (
                <p className="text-sm text-amber-700 dark:text-amber-300">
                  No consultation sessions available for the selected date.
                  {laterSessions.length
                    ? ' Choose another date, or pick one of the next available sessions.'
                    : ' There are no sessions for this doctor in the next 14 days.'}
                </p>
              ) : null}
            </div>
            {availability ? (
              <p className="text-sm text-muted-foreground">
                Remaining places: <strong>{availability.remaining}</strong> /{' '}
                {availability.capacity}
                {availability.bookable ? '' : ' · not bookable'}
              </p>
            ) : null}
          </section>

          <section className="space-y-3">
            <h3 className="text-sm font-semibold">3. Booking details</h3>
            <div className="space-y-1.5">
              <Label>Booking source</Label>
              <Select
                value={bookingSource}
                onValueChange={(value) => setBookingSource(value as 'PHONE' | 'WALK_IN')}
              >
                <SelectTrigger className="h-9 w-full rounded-full border-white/80 bg-white/70 shadow-2xs backdrop-blur-sm dark:border-white/15 dark:bg-slate-900/55">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="rounded-2xl border-white/80 bg-white/90 shadow-xl backdrop-blur-xl dark:border-white/15 dark:bg-slate-900/90">
                  <SelectItem value="PHONE" className="rounded-xl">Phone</SelectItem>
                  <SelectItem value="WALK_IN" className="rounded-xl">Walk-in</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Internal notes (optional)</Label>
              <Input
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="h-9 rounded-full border-white/80 bg-white/70 px-3.5 shadow-2xs backdrop-blur-sm dark:border-white/15 dark:bg-slate-900/55"
              />
            </div>
          </section>
        </div>
      ) : null}

      {step === 'confirm' && selectedPatient && selectedSession ? (
        <div className="space-y-4">
          {/* Step progress */}
          <div className="flex items-center justify-between gap-2 px-1 text-xs">
            <div className="flex items-center gap-1.5 font-medium text-[var(--doctor-accent-text,#2563EB)]">
              <span className="flex size-5 items-center justify-center rounded-full bg-[var(--doctor-accent,#2563EB)] text-[var(--doctor-accent-fg,#FFFFFF)]">
                <Check className="size-3" />
              </span>
              <span className="hidden sm:inline">Select Patient</span>
            </div>
            <div className="h-px flex-1 bg-[var(--doctor-accent,#2563EB)]/30" />
            <div className="flex items-center gap-1.5 font-medium text-[var(--doctor-accent-text,#2563EB)]">
              <span className="flex size-5 items-center justify-center rounded-full bg-[var(--doctor-accent,#2563EB)] text-[var(--doctor-accent-fg,#FFFFFF)]">
                <Check className="size-3" />
              </span>
              <span className="hidden sm:inline">Select Session</span>
            </div>
            <div className="h-px flex-1 bg-[var(--doctor-accent,#2563EB)]/30" />
            <div className="flex items-center gap-1.5 font-semibold text-[var(--doctor-accent-text,#2563EB)]">
              <span className="flex size-5 items-center justify-center rounded-full bg-[var(--doctor-accent,#2563EB)] text-[11px] text-[var(--doctor-accent-fg,#FFFFFF)]">
                3
              </span>
              <span>Confirm Appointment</span>
            </div>
          </div>

          {/* Highlight banner */}
          <div className="flex items-center gap-3 rounded-2xl border border-[var(--doctor-accent,#2563EB)]/20 bg-[var(--doctor-accent,#2563EB)]/[0.06] px-4 py-3 backdrop-blur-sm">
            <div className={GLASS_ICON_CIRCLE}>
              <ClipboardCheck className="size-4 text-[var(--doctor-accent-text,#2563EB)]" />
            </div>
            <div>
              <p className="text-sm font-semibold text-foreground">Confirm Appointment</p>
              <p className="text-xs text-muted-foreground">
                Please review the appointment details before confirming.
              </p>
            </div>
          </div>

          {/* Details grid */}
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <div className="flex items-start gap-3 rounded-2xl border border-white/75 bg-white/60 p-3.5 backdrop-blur-sm dark:border-white/12 dark:bg-white/[0.04]">
              <div className={GLASS_ICON_CIRCLE}>
                <User className="size-4 text-[var(--doctor-accent-text,#2563EB)]" />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                  Patient
                </p>
                <p className="truncate text-sm font-semibold text-foreground">
                  {selectedPatient.fullName}
                </p>
                <p className="font-mono text-xs text-muted-foreground">
                  {selectedPatient.patientNumber}
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3 rounded-2xl border border-white/75 bg-white/60 p-3.5 backdrop-blur-sm dark:border-white/12 dark:bg-white/[0.04]">
              <DoctorAvatar
                doctorId={selectedSession.doctorId || doctorId}
                displayName={
                  selectedSession.doctorDisplayName ??
                  doctors.find((d) => d.id === doctorId)?.displayName ??
                  'Doctor'
                }
                className="mt-0.5 size-9 shrink-0"
              />
              <div className="min-w-0">
                <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                  Doctor
                </p>
                <p className="truncate text-sm font-semibold text-foreground">
                  {selectedSession.doctorDisplayName ??
                    doctors.find((d) => d.id === doctorId)?.displayName}
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3 rounded-2xl border border-white/75 bg-white/60 p-3.5 backdrop-blur-sm dark:border-white/12 dark:bg-white/[0.04]">
              <div className={GLASS_ICON_CIRCLE}>
                <Calendar className="size-4 text-[var(--doctor-accent-text,#2563EB)]" />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                  Session
                </p>
                <p className="text-sm font-semibold text-foreground">
                  {formatSessionLabel(selectedSession)}
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3 rounded-2xl border border-white/75 bg-white/60 p-3.5 backdrop-blur-sm dark:border-white/12 dark:bg-white/[0.04]">
              <div className={GLASS_ICON_CIRCLE}>
                {bookingSource === 'PHONE' ? (
                  <Phone className="size-4 text-[var(--doctor-accent-text,#2563EB)]" />
                ) : (
                  <MapPin className="size-4 text-[var(--doctor-accent-text,#2563EB)]" />
                )}
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                  Source
                </p>
                <p className="text-sm font-semibold text-foreground">
                  {bookingSource === 'PHONE' ? 'Phone' : 'Walk-in'}
                </p>
              </div>
            </div>
          </div>

          {notes.trim() ? (
            <div className="rounded-2xl border border-white/70 bg-white/50 px-3.5 py-2.5 text-xs backdrop-blur-sm dark:border-white/12 dark:bg-white/[0.04]">
              <span className="font-medium text-muted-foreground">Internal notes: </span>
              <span className="text-foreground">{notes.trim()}</span>
            </div>
          ) : null}

          <div className="flex items-center gap-2 rounded-2xl border border-sky-200/80 bg-sky-50/75 px-3.5 py-2.5 text-xs text-sky-900 backdrop-blur-sm dark:border-sky-800/50 dark:bg-sky-950/30 dark:text-sky-200">
            <Info className="size-4 shrink-0 text-sky-600 dark:text-sky-400" />
            <span>
              Availability snapshot:{' '}
              <strong>{availability?.remaining ?? '—'}</strong> remaining. Revalidated on submit.
            </span>
          </div>
        </div>
      ) : null}
    </div>
  );

  const actions =
    step === 'done' && created ? (
      <>
        <Button
          type="button"
          variant="outline"
          className="h-9 cursor-pointer rounded-full border-white/80 bg-white/70 px-4 text-xs font-semibold backdrop-blur-sm dark:border-white/15 dark:bg-white/[0.06]"
          onClick={() => onOpenChange(false)}
        >
          Close
        </Button>
        <Button
          type="button"
          className="h-9 cursor-pointer rounded-full bg-[var(--doctor-accent,#2563EB)] px-4 text-xs font-semibold text-[var(--doctor-accent-fg,#FFFFFF)] shadow-sm hover:bg-[var(--doctor-accent-hover,#1D4ED8)]"
          onClick={() => {
            onOpenChange(false);
            navigate(`/appointments/${created.id}`);
          }}
        >
          View appointment
        </Button>
      </>
    ) : step === 'confirm' ? (
      <>
        <Button
          type="button"
          variant="outline"
          className="h-9 cursor-pointer rounded-full border-white/80 bg-white/70 px-4 text-xs font-semibold backdrop-blur-sm dark:border-white/15 dark:bg-white/[0.06]"
          onClick={() => setStep('form')}
          disabled={submitting}
        >
          Back
        </Button>
        <Button
          type="button"
          onClick={() => void submit()}
          disabled={submitting}
          className="h-9 cursor-pointer gap-1.5 rounded-full bg-[var(--doctor-accent,#2563EB)] px-4 text-xs font-semibold text-[var(--doctor-accent-fg,#FFFFFF)] shadow-sm hover:bg-[var(--doctor-accent-hover,#1D4ED8)]"
        >
          <Check className="size-4" />
          {submitting ? 'Booking…' : 'Confirm Appointment'}
        </Button>
      </>
    ) : (
      <>
        <Button
          type="button"
          variant="outline"
          className="h-9 cursor-pointer rounded-full border-white/80 bg-white/70 px-4 text-xs font-semibold backdrop-blur-sm dark:border-white/15 dark:bg-white/[0.06]"
          onClick={() => onOpenChange(false)}
        >
          Cancel
        </Button>
        <Button
          type="button"
          onClick={goConfirm}
          disabled={selectedSessionHasActiveBooking}
          className="h-9 cursor-pointer rounded-full bg-[var(--doctor-accent,#2563EB)] px-4 text-xs font-semibold text-[var(--doctor-accent-fg,#FFFFFF)] shadow-sm hover:bg-[var(--doctor-accent-hover,#1D4ED8)]"
        >
          Review booking
        </Button>
      </>
    );

  if (isMobile) {
    return (
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent side="bottom" className="flex max-h-[92vh] flex-col gap-0 p-0">
          <SheetHeader className="px-5 py-4 text-left">
            <SheetTitle>
              {step === 'done' ? 'Appointment confirmed' : 'Book appointment'}
            </SheetTitle>
            <SheetDescription>
              {step === 'done'
                ? 'Your booking is confirmed and added to the session queue.'
                : 'Select patient and consultation session. Queue numbers are assigned by the server.'}
            </SheetDescription>
          </SheetHeader>
          <div className="flex-1 overflow-y-auto px-5 py-4">{body}</div>
          <SheetFooter className="px-5 py-4 sm:flex-row">{actions}</SheetFooter>
        </SheetContent>
      </Sheet>
    );
  }

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="flex max-h-[90vh] w-full max-w-2xl flex-col gap-0 overflow-hidden p-0 sm:max-w-2xl">
          <DialogHeader className="shrink-0 px-6 pt-6 pb-2 text-left">
            <DialogTitle>
              {step === 'done' ? 'Appointment confirmed' : 'Book appointment'}
            </DialogTitle>
            <DialogDescription>
              {step === 'done'
                ? 'Your booking is confirmed and added to the session queue.'
                : 'Select patient and consultation session. Queue numbers are assigned by the server.'}
            </DialogDescription>
          </DialogHeader>
          <div className="min-h-0 flex-1 overflow-y-auto px-6 py-2">{body}</div>
          <DialogFooter className="shrink-0 px-6 pt-3 pb-6">{actions}</DialogFooter>
        </DialogContent>
      </Dialog>

      <PatientFormDialog
        open={registerPatientOpen}
        onOpenChange={setRegisterPatientOpen}
        initialPhone={patientPhone}
        onSaved={(newPatient) => {
          handleSelectPatient(newPatient);
          setRegisterPatientOpen(false);
        }}
      />
    </>
  );
}
