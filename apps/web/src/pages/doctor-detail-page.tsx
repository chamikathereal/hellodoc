import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import {
  Banknote,
  CalendarDays,
  CalendarPlus,
  Check,
  CheckCircle2,
  Clock,
  GraduationCap,
  Hash,
  Layers,
  Loader2,
  Mail,
  PauseCircle,
  Pencil,
  Phone,
  Plus,
  Power,
  ShieldCheck,
  SlidersHorizontal,
  Stethoscope,
  UserRound,
  Wallet,
  XCircle,
} from 'lucide-react';
import { TableActionButton } from '@/components/action-buttons';
import { ConfirmActionDialog } from '@/components/confirm-action-dialog';
import { DoctorAvatar } from '@/components/doctor-avatar';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { DoctorFormDialog } from '@/components/doctor-form-dialog';
import { DoctorUpcomingSessionsCard } from '@/components/doctor-upcoming-sessions-card';
import { HelloDocPatternOverlay } from '@/components/hellodoc-pattern-overlay';
import { ScheduleTemplateBulkUpdateDialog } from '@/components/schedule-template-bulk-update-dialog';
import { ScheduleTemplateDeactivateDialog } from '@/components/schedule-template-deactivate-dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { TablePagination } from '@/components/ui/table-pagination';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { GLASS_ICON_CIRCLE, LIQUID_GLASS_CARD } from '@/features/dashboard/glass';
import { DoctorPayoutDialog } from '@/features/finance/doctor-payout-dialog';
import { formatLkr, useInvalidateAllFinance } from '@/features/finance/finance-api';
import { api, ApiError } from '@/lib/api';
import { useClinicAuth } from '@/lib/auth';
import type { Doctor, ScheduleTemplate } from '@/lib/clinic-types';
import { WEEKDAYS } from '@/lib/clinic-types';
import { notify } from '@/lib/notify';

type DoctorPayoutHistoryItem = {
  id: string;
  periodFrom: string;
  periodTo: string;
  amount: number;
  paymentMethod: string;
  status?: 'ACTIVE' | 'BOUNCED';
  accountId: string | null;
  accountName: string | null;
  referenceNo: string | null;
  notes: string | null;
  paidAt: string;
};

type DoctorDailyEarning = {
  date: string;
  sessionsCount: number;
  consultationsCount: number;
  earned: number;
  paid: number;
  balance: number;
  status: 'PAID' | 'PARTIAL' | 'UNPAID';
};

type DoctorPayoutSummary = {
  doctorId: string;
  doctorName: string;
  totalEarned: number;
  totalPaid: number;
  outstanding: number;
  dailyEarnings: DoctorDailyEarning[];
  history: DoctorPayoutHistoryItem[];
};

function timeToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
}

/** Mirrors the API rule: every booked patient must fit within the session time. */
function validateSchedule(
  startTime: string,
  endTime: string,
  capacity: number,
  duration: number,
): string | null {
  if (!startTime || !endTime) return 'Enter both a start time and an end time';
  const sessionMinutes = timeToMinutes(endTime) - timeToMinutes(startTime);
  if (sessionMinutes <= 0) return 'End time must be after start time';
  if (!Number.isInteger(capacity) || capacity < 1) {
    return 'Capacity must be a whole number of at least 1';
  }
  if (capacity > 500) return 'Capacity cannot be more than 500';
  if (!Number.isInteger(duration) || duration < 1) {
    return 'Duration must be a whole number of at least 1 minute';
  }
  if (duration > 240) return 'Duration cannot be more than 240 minutes';
  if (duration > sessionMinutes) {
    return `Duration (${duration} min) cannot be longer than the session (${sessionMinutes} min)`;
  }
  if (capacity * duration > sessionMinutes) {
    const maxCapacity = Math.floor(sessionMinutes / duration);
    return (
      `${capacity} patients × ${duration} min = ${capacity * duration} min, but the session is only ` +
      `${sessionMinutes} min. Reduce capacity to ${maxCapacity} or less, shorten the duration, or extend the session time.`
    );
  }
  return null;
}

export function DoctorDetailPage() {
  const { id } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user } = useClinicAuth();
  const isManager = user?.role === 'clinic_manager';
  const invalidateAllFinance = useInvalidateAllFinance();
  const requestedTab = searchParams.get('tab');
  const activeTab = isManager && requestedTab === 'payouts' ? 'payouts' : 'schedule';

  const [doctor, setDoctor] = useState<Doctor | null>(null);
  const [templates, setTemplates] = useState<ScheduleTemplate[]>([]);
  const [payoutSummary, setPayoutSummary] = useState<DoctorPayoutSummary | null>(null);
  const [payoutLoading, setPayoutLoading] = useState(false);
  const [payoutError, setPayoutError] = useState<string | null>(null);
  const [payoutDialogOpen, setPayoutDialogOpen] = useState(false);
  const [payoutTargetDate, setPayoutTargetDate] = useState<{ date: string; amount: string } | null>(null);
  const [payoutView, setPayoutView] = useState<'earnings' | 'history'>('earnings');
  const [earningsStatusFilter, setEarningsStatusFilter] = useState<'ALL' | 'OUTSTANDING' | 'PAID'>('ALL');
  const [historyMethodFilter, setHistoryMethodFilter] = useState<'ALL' | 'CASH' | 'BANK_TRANSFER' | 'CHEQUE'>('ALL');
  const [earningsOffset, setEarningsOffset] = useState(0);
  const [earningsLimit, setEarningsLimit] = useState(10);
  const [historyOffset, setHistoryOffset] = useState(0);
  const [historyLimit, setHistoryLimit] = useState(10);
  const [sessionsRefreshKey, setSessionsRefreshKey] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [scheduleError, setScheduleError] = useState<string | null>(null);
  const [selectedDays, setSelectedDays] = useState<number[]>([1, 3, 5]);
  const [startTime, setStartTime] = useState('17:00');
  const [endTime, setEndTime] = useState('21:00');
  const [capacity, setCapacity] = useState(25);
  const [duration, setDuration] = useState(10);
  const [horizonOption, setHorizonOption] = useState<'30' | '60' | '90' | 'custom'>('90');
  const [customHorizonDays, setCustomHorizonDays] = useState(90);
  const [saving, setSaving] = useState(false);
  const [deactivatingTemplate, setDeactivatingTemplate] = useState<ScheduleTemplate | null>(null);
  const [bulkUpdatingTemplate, setBulkUpdatingTemplate] = useState<ScheduleTemplate | null>(null);
  const [activatingTemplate, setActivatingTemplate] = useState<ScheduleTemplate | null>(null);
  const [activatingBusy, setActivatingBusy] = useState(false);
  const [extendingTemplate, setExtendingTemplate] = useState<ScheduleTemplate | null>(null);
  const [extendingBusy, setExtendingBusy] = useState(false);
  const [confirmSigningAction, setConfirmSigningAction] = useState<'VERIFIED' | 'SUSPENDED' | null>(null);
  const [reviewing, setReviewing] = useState(false);
  const [reviewError, setReviewError] = useState<string | null>(null);
  const [editOpen, setEditOpen] = useState(false);

  const load = async () => {
    if (!id) return;
    setError(null);
    try {
      const [d, t] = await Promise.all([
        api<Doctor>(`/clinic/doctors/${id}`),
        api<ScheduleTemplate[]>(`/clinic/doctors/${id}/schedule-templates`),
      ]);
      setDoctor(d);
      setTemplates(t);
      setSessionsRefreshKey((k) => k + 1);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load doctor');
    }
  };

  const loadPayouts = async () => {
    if (!id || !isManager) return;
    setPayoutLoading(true);
    setPayoutError(null);
    try {
      const res = await api<DoctorPayoutSummary>(
        `/clinic/billing/reports/doctors/${id}/payouts`,
        { toast: false },
      );
      setPayoutSummary(res);
    } catch (err) {
      setPayoutError(err instanceof ApiError ? err.message : 'Failed to load payout summary');
    } finally {
      setPayoutLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, [id]);

  useEffect(() => {
    if (isManager && id) {
      void loadPayouts();
    } else {
      setPayoutSummary(null);
    }
  }, [id, isManager]);

  const reviewCredentials = async (status: 'VERIFIED' | 'SUSPENDED') => {
    if (!doctor) return;
    setReviewing(true);
    setReviewError(null);
    try {
      await api(`/clinic/doctors/${doctor.id}/credential-review`, {
        method: 'POST',
        json: { status },
      });
      await load();
    } catch (err) {
      setReviewError(err instanceof ApiError ? err.message : 'Could not update signing status');
    } finally {
      setReviewing(false);
    }
  };

  const horizonDays = horizonOption === 'custom' ? customHorizonDays : Number(horizonOption);
  const horizonValid = Number.isInteger(horizonDays) && horizonDays >= 1 && horizonDays <= 365;

  if (error) return <p className="text-sm text-destructive">{error}</p>;
  if (!doctor) return <p className="text-sm text-muted-foreground">Loading…</p>;

  return (
    <div className="space-y-4">
      {/* Doctor Profile Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3.5 sm:items-center">
          <DoctorAvatar
            doctorId={doctor.id}
            displayName={doctor.displayName}
            status={doctor.status}
            size="xl"
          />
          <div className="min-w-0">
            <h1 className="text-xl font-bold tracking-tight text-foreground sm:text-2xl">
              {doctor.displayName}
            </h1>
            <p className="mt-0.5 text-sm text-muted-foreground">
              {[doctor.specialization, doctor.qualifications].filter(Boolean).join(' · ') || doctor.fullName}
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <Badge
                tone={doctor.status === 'ACTIVE' ? 'active' : 'suspended'}
                className="gap-1 rounded-full px-2.5 py-0.5 font-medium"
              >
                {doctor.status === 'ACTIVE' ? (
                  <CheckCircle2 className="size-3" />
                ) : (
                  <XCircle className="size-3" />
                )}
                {doctor.status === 'ACTIVE' ? 'Active' : 'Inactive'}
              </Badge>
              <Badge
                tone={
                  doctor.credentialReviewStatus === 'VERIFIED'
                    ? 'active'
                    : doctor.credentialReviewStatus === 'SUSPENDED'
                      ? 'suspended'
                      : 'pending'
                }
                className="gap-1 rounded-full px-2.5 py-0.5 font-medium"
              >
                <ShieldCheck className="size-3" />
                {doctor.credentialReviewStatus === 'VERIFIED'
                  ? 'Verified to sign'
                  : doctor.credentialReviewStatus === 'SUSPENDED'
                    ? 'Signing suspended'
                    : 'Pending verification'}
              </Badge>
              {doctor.credentialReviewStatus === 'VERIFIED' ? (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={reviewing}
                  onClick={() => setConfirmSigningAction('SUSPENDED')}
                  className="h-7 cursor-pointer gap-1.5 rounded-full border-white/80 bg-white/70 px-3 text-xs backdrop-blur-sm dark:border-white/15 dark:bg-white/[0.06]"
                >
                  <PauseCircle className="size-3.5" />
                  Suspend signing
                </Button>
              ) : (
                <Button
                  type="button"
                  size="sm"
                  disabled={reviewing}
                  onClick={() => setConfirmSigningAction('VERIFIED')}
                  className="h-7 cursor-pointer gap-1.5 rounded-full bg-[var(--doctor-accent,#2563EB)] px-3 text-xs text-[var(--doctor-accent-fg,#FFFFFF)] hover:bg-[var(--doctor-accent-hover,#1D4ED8)]"
                >
                  <Check className="size-3.5" />
                  Verify for signing
                </Button>
              )}
            </div>
            {reviewError ? <p className="mt-2 text-sm text-destructive">{reviewError}</p> : null}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-9 cursor-pointer gap-1.5 rounded-full border-white/80 bg-white/70 px-4 text-xs font-semibold backdrop-blur-sm hover:bg-white dark:border-white/15 dark:bg-white/[0.06]"
            onClick={() => setEditOpen(true)}
          >
            <Pencil className="size-3.5" />
            Edit Profile
          </Button>
          <Link to={`/sessions?create=1&doctorId=${doctor.id}`}>
            <Button
              type="button"
              size="sm"
              className="h-9 cursor-pointer gap-1.5 rounded-full bg-[var(--doctor-accent,#2563EB)] px-4 text-xs font-semibold text-[var(--doctor-accent-fg,#FFFFFF)] shadow-sm transition-colors hover:bg-[var(--doctor-accent-hover,#1D4ED8)]"
            >
              <Plus className="size-4" />
              Create Session
            </Button>
          </Link>
        </div>
      </div>

      <Tabs
        value={activeTab}
        onValueChange={(next) => {
          const sp = new URLSearchParams(searchParams);
          if (next === 'payouts') {
            sp.set('tab', 'payouts');
          } else {
            sp.delete('tab');
          }
          setSearchParams(sp, { replace: true });
        }}
        className="space-y-4"
      >
        {isManager ? (
          <TabsList className="h-auto gap-2 bg-transparent p-0">
            <TabsTrigger
              value="schedule"
              className="h-9 cursor-pointer gap-1.5 rounded-full border border-white/80 bg-white/65 px-4 text-xs font-semibold text-slate-700 shadow-2xs backdrop-blur-md transition-all hover:border-[var(--doctor-accent,#2563EB)]/25 hover:bg-accent hover:text-foreground data-[state=active]:border-[var(--doctor-accent,#2563EB)]/35! data-[state=active]:bg-[var(--doctor-accent-soft,rgba(37,99,235,0.12))]! data-[state=active]:text-[var(--doctor-accent-text,#2563EB)]! data-[state=active]:shadow-2xs! dark:border-white/15 dark:bg-white/[0.06] dark:text-slate-200"
            >
              <CalendarDays className="size-3.5" />
              Schedule
            </TabsTrigger>
            <TabsTrigger
              value="payouts"
              className="h-9 cursor-pointer gap-1.5 rounded-full border border-white/80 bg-white/65 px-4 text-xs font-semibold text-slate-700 shadow-2xs backdrop-blur-md transition-all hover:border-[var(--doctor-accent,#2563EB)]/25 hover:bg-accent hover:text-foreground data-[state=active]:border-[var(--doctor-accent,#2563EB)]/35! data-[state=active]:bg-[var(--doctor-accent-soft,rgba(37,99,235,0.12))]! data-[state=active]:text-[var(--doctor-accent-text,#2563EB)]! data-[state=active]:shadow-2xs! dark:border-white/15 dark:bg-white/[0.06] dark:text-slate-200"
            >
              <Wallet className="size-3.5" />
              Payouts
              {payoutSummary && payoutSummary.outstanding > 0 ? (
                <span className="ml-1 inline-flex items-center rounded-full bg-amber-500/20 px-2 py-0.5 text-[10px] font-semibold text-amber-700 tabular-nums dark:text-amber-300">
                  {formatLkr(payoutSummary.outstanding)}
                </span>
              ) : null}
            </TabsTrigger>
          </TabsList>
        ) : null}

        <TabsContent value="schedule" className="mt-0 space-y-4">
      {/* Profile Summary + Upcoming Sessions */}
      <div className="grid items-stretch gap-4 lg:grid-cols-12">
        <Card className={cn(LIQUID_GLASS_CARD, 'relative h-full overflow-hidden lg:col-span-5')}>
          <HelloDocPatternOverlay />
          <CardHeader className="relative z-10 pb-3">
            <div className="flex items-center gap-3">
              <div className={GLASS_ICON_CIRCLE}>
                <UserRound className="size-4 text-[var(--doctor-accent-text,#2563EB)]" />
              </div>
              <h2 className="text-base font-semibold text-foreground">Profile</h2>
            </div>
          </CardHeader>
          <CardContent className="relative z-10 space-y-3 text-sm">
            {[
              { icon: Hash, label: 'Registration', value: doctor.registrationNumber ?? '—', mono: true },
              { icon: Stethoscope, label: 'Specialization', value: doctor.specialization ?? '—' },
              { icon: GraduationCap, label: 'Qualifications', value: doctor.qualifications ?? '—' },
              { icon: Phone, label: 'Phone', value: doctor.contactNumber ?? '—', mono: true },
              { icon: Mail, label: 'Email', value: doctor.email ?? '—' },
            ].map(({ icon: Icon, label, value, mono }) => (
              <div key={label} className="grid grid-cols-[110px_1fr] items-center gap-2">
                <span className="flex items-center gap-2 text-xs text-muted-foreground">
                  <Icon className="size-3.5 shrink-0" />
                  {label}
                </span>
                <span
                  className={cn(
                    'truncate font-medium text-foreground',
                    mono && 'text-xs tabular-nums',
                  )}
                  title={value}
                >
                  {value}
                </span>
              </div>
            ))}
          </CardContent>
        </Card>

        <div className="h-full lg:col-span-7">
          <DoctorUpcomingSessionsCard doctorId={doctor.id} refreshKey={sessionsRefreshKey} />
        </div>
      </div>

      {/* Manage Weekly Schedule */}
      <Card className={LIQUID_GLASS_CARD}>
        <CardHeader className="pb-4">
          <div className="flex items-center gap-3">
            <div className={GLASS_ICON_CIRCLE}>
              <CalendarDays className="size-4 text-[var(--doctor-accent-text,#2563EB)]" />
            </div>
            <h2 className="text-base font-semibold text-foreground">Manage weekly schedule</h2>
          </div>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="flex flex-wrap gap-2">
            {WEEKDAYS.map((day) => {
              const checked = selectedDays.includes(day.value);
              return (
                <label
                  key={day.value}
                  className={cn(
                    'flex cursor-pointer items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs transition-all select-none',
                    checked
                      ? 'border-[var(--doctor-accent,#2563EB)]/40 bg-[var(--doctor-accent-soft,rgba(37,99,235,0.12))] font-semibold text-[var(--doctor-accent-text,#2563EB)]'
                      : 'border-white/80 bg-white/60 text-muted-foreground hover:bg-white hover:text-foreground dark:border-white/12 dark:bg-white/[0.05]',
                  )}
                >
                  <input
                    type="checkbox"
                    className="accent-[var(--doctor-accent,#2563EB)] size-3.5 cursor-pointer"
                    checked={checked}
                    onChange={(e) => {
                      setSelectedDays((prev) =>
                        e.target.checked
                          ? [...prev, day.value]
                          : prev.filter((v) => v !== day.value),
                      );
                    }}
                  />
                  {day.label}
                </label>
              );
            })}
          </div>

          <div className="grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-6">
            <div className="space-y-1.5">
              <Label>Start</Label>
              <Input
                type="time"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className="h-9 rounded-full border-white/80 bg-white/70 shadow-2xs backdrop-blur-sm dark:border-white/15 dark:bg-slate-900/55"
              />
            </div>
            <div className="space-y-1.5">
              <Label>End</Label>
              <Input
                type="time"
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                className="h-9 rounded-full border-white/80 bg-white/70 shadow-2xs backdrop-blur-sm dark:border-white/15 dark:bg-slate-900/55"
              />
            </div>
            <div className="space-y-1.5">
              <Label>Capacity</Label>
              <Input
                type="number"
                min={1}
                max={500}
                step={1}
                value={capacity}
                onChange={(e) => setCapacity(e.target.value === '' ? Number.NaN : Number(e.target.value))}
                className="h-9 rounded-full border-white/80 bg-white/70 shadow-2xs backdrop-blur-sm dark:border-white/15 dark:bg-slate-900/55"
              />
            </div>
            <div className="space-y-1.5">
              <Label>Duration (min)</Label>
              <Input
                type="number"
                min={1}
                max={240}
                step={1}
                value={duration}
                onChange={(e) => setDuration(e.target.value === '' ? Number.NaN : Number(e.target.value))}
                className="h-9 rounded-full border-white/80 bg-white/70 shadow-2xs backdrop-blur-sm dark:border-white/15 dark:bg-slate-900/55"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="schedule-horizon">Generate sessions for</Label>
              <Select
                value={horizonOption}
                onValueChange={(val) => setHorizonOption(val as typeof horizonOption)}
              >
                <SelectTrigger
                  id="schedule-horizon"
                  className="h-9 w-full rounded-full border-white/80 bg-white/70 shadow-2xs backdrop-blur-sm dark:border-white/15 dark:bg-slate-900/55"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="rounded-2xl border-white/80 bg-white/90 shadow-xl backdrop-blur-xl dark:border-white/15 dark:bg-slate-900/90">
                  <SelectItem value="30" className="rounded-xl">30 days</SelectItem>
                  <SelectItem value="60" className="rounded-xl">60 days</SelectItem>
                  <SelectItem value="90" className="rounded-xl">90 days</SelectItem>
                  <SelectItem value="custom" className="rounded-xl">Custom</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {horizonOption === 'custom' ? (
              <div className="space-y-1.5">
                <Label htmlFor="schedule-horizon-days">Number of days (1–365)</Label>
                <Input
                  id="schedule-horizon-days"
                  type="number"
                  min={1}
                  max={365}
                  step={1}
                  value={Number.isNaN(customHorizonDays) ? '' : customHorizonDays}
                  onChange={(e) =>
                    setCustomHorizonDays(e.target.value === '' ? Number.NaN : Number(e.target.value))
                  }
                  className="h-9 rounded-full border-white/80 bg-white/70 shadow-2xs backdrop-blur-sm dark:border-white/15 dark:bg-slate-900/55"
                />
              </div>
            ) : null}
            <div className={horizonOption === 'custom' ? 'sm:col-span-2 lg:col-span-6' : 'sm:col-span-2 lg:col-span-1'}>
              <Button
                type="button"
                className="h-9 w-full cursor-pointer gap-1.5 rounded-full bg-[var(--doctor-accent,#2563EB)] px-4 text-xs font-semibold text-[var(--doctor-accent-fg,#FFFFFF)] shadow-sm transition-colors hover:bg-[var(--doctor-accent-hover,#1D4ED8)]"
                disabled={saving || selectedDays.length === 0 || doctor.status !== 'ACTIVE'}
                onClick={async () => {
                  const validationError = horizonValid
                    ? validateSchedule(startTime, endTime, capacity, duration)
                    : 'Generation period must be a whole number of days between 1 and 365';
                  setScheduleError(validationError);
                  if (validationError) return;
                  setSaving(true);
                  try {
                    const today = new Date().toISOString().slice(0, 10);
                    const result = await api<{
                      templates: ScheduleTemplate[];
                      materialize: { created: number; skippedExisting: number; skippedConflicts: number };
                    }>(`/clinic/doctors/${doctor.id}/schedule-templates`, {
                      method: 'POST',
                      json: {
                        slots: selectedDays.map((weekday) => ({
                          weekday,
                          localStartTime: startTime,
                          localEndTime: endTime,
                        })),
                        effectiveFrom: today,
                        defaultCapacity: capacity,
                        expectedDurationMinutes: duration,
                        timezone: 'Asia/Colombo',
                        materialize: true,
                        horizonDays,
                      },
                    });
                    notify.success(
                      `Saved ${result.templates.length} template(s). Generated ${result.materialize?.created ?? 0} sessions` +
                      ` (${result.materialize?.skippedExisting ?? 0} existing, ${result.materialize?.skippedConflicts ?? 0} conflicts).`,
                    );
                    await load();
                  } catch (err) {
                    setScheduleError(err instanceof ApiError ? err.message : 'Failed to save schedule');
                  } finally {
                    setSaving(false);
                  }
                }}
              >
                <CalendarPlus className="size-4 shrink-0" />
                <span className="truncate">
                  {saving
                    ? 'Saving…'
                    : `Save & generate ${horizonValid ? horizonDays : '…'}d`}
                </span>
              </Button>
            </div>
          </div>

          {scheduleError ? <p className="text-sm text-destructive">{scheduleError}</p> : null}

          {templates.length > 0 ? (
            <div className="space-y-3 border-t border-white/50 pt-4 dark:border-white/10">
              <div className="flex items-center gap-2">
                <Layers className="size-4 text-[var(--doctor-accent-text,#2563EB)]" />
                <h3 className="text-sm font-semibold text-foreground">Current templates</h3>
              </div>
              <div className="overflow-hidden rounded-2xl border border-white/65 bg-white/40 backdrop-blur-sm dark:border-white/10 dark:bg-white/[0.03]">
              <Table>
                <TableHeader>
                  <TableRow className="border-white/50 bg-white/40 hover:bg-white/40 dark:border-white/10 dark:bg-white/[0.03] dark:hover:bg-white/[0.03]">
                    <TableHead className="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                      Weekday
                    </TableHead>
                    <TableHead className="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                      Time
                    </TableHead>
                    <TableHead className="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                      Capacity
                    </TableHead>
                    <TableHead className="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                      Per Patient
                    </TableHead>
                    <TableHead className="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                      Status
                    </TableHead>
                    <TableHead className="text-right text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                      Actions
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {templates.map((t) => (
                    <TableRow
                      key={t.id}
                      className="border-white/50 transition-colors hover:bg-white/55 dark:border-white/10 dark:hover:bg-white/[0.05]"
                    >
                      <TableCell className="font-medium">
                        {WEEKDAYS.find((d) => d.value === t.weekday)?.label}
                      </TableCell>
                      <TableCell>
                        {t.localStartTime}–{t.localEndTime}
                      </TableCell>
                      <TableCell>{t.defaultCapacity}</TableCell>
                      <TableCell>{t.expectedDurationMinutes} min</TableCell>
                      <TableCell>
                        <Badge
                          tone={t.isActive ? 'active' : 'suspended'}
                          className="gap-1 rounded-full px-2.5 py-0.5 font-medium"
                        >
                          {t.isActive ? (
                            <CheckCircle2 className="size-3" />
                          ) : (
                            <XCircle className="size-3" />
                          )}
                          {t.isActive ? 'Active' : 'Inactive'}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        {t.isActive ? (
                          <div className="flex items-center justify-end gap-1.5">
                            <TableActionButton
                              label="Extend upcoming sessions"
                              className="rounded-full"
                              onClick={() => {
                                setScheduleError(null);
                                setExtendingTemplate(t);
                              }}
                            >
                              <CalendarPlus className="size-3.5" />
                            </TableActionButton>
                            <TableActionButton
                              label="Bulk update sessions"
                              className="rounded-full"
                              onClick={() => {
                                setScheduleError(null);
                                setBulkUpdatingTemplate(t);
                              }}
                            >
                              <SlidersHorizontal className="size-3.5" />
                            </TableActionButton>
                            <TableActionButton
                              label="Deactivate schedule"
                              tone="destructive"
                              className="rounded-full"
                              onClick={() => {
                                setScheduleError(null);
                                setDeactivatingTemplate(t);
                              }}
                            >
                              <Power className="size-3.5" />
                            </TableActionButton>
                          </div>
                        ) : (
                          <div className="flex items-center justify-end gap-1.5">
                            <TableActionButton
                              label="Activate schedule"
                              tone="success"
                              className="rounded-full"
                              disabled={doctor.status !== 'ACTIVE'}
                              onClick={() => {
                                setScheduleError(null);
                                setActivatingTemplate(t);
                              }}
                            >
                              <Power className="size-3.5" />
                            </TableActionButton>
                          </div>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              </div>
            </div>
          ) : null}
        </CardContent>
      </Card>
        </TabsContent>

        {isManager ? (
          <TabsContent value="payouts" className="mt-0 space-y-4">
            {/* Top-level KPI Summary Cards */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div
                className="rounded-3xl border p-5 ring-1 ring-white/35 backdrop-blur-xl transition-all duration-200"
                style={{
                  background: 'var(--doctor-hero-soft-bg)',
                  borderColor: 'var(--doctor-hero-soft-border)',
                  boxShadow: 'var(--doctor-hero-soft-shadow)',
                  color: 'var(--doctor-hero-fg, #FFFFFF)',
                }}
              >
                <div className="flex items-center gap-3.5">
                  <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-white/20 backdrop-blur-sm">
                    <Banknote className="size-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[11px] font-semibold tracking-wider uppercase opacity-85">
                      Total Earned
                    </p>
                    <p className="mt-0.5 text-2xl font-bold tracking-tight tabular-nums">
                      {payoutLoading && !payoutSummary ? '…' : formatLkr(payoutSummary?.totalEarned ?? 0)}
                    </p>
                  </div>
                </div>
              </div>

              <Card
                className={cn(
                  LIQUID_GLASS_CARD,
                  'border-emerald-200/75 bg-emerald-50/65 p-5 hover:bg-emerald-50/80 dark:border-emerald-500/20 dark:bg-emerald-950/25 dark:hover:bg-emerald-950/35',
                )}
              >
                <div className="flex items-center gap-3.5">
                  <div
                    className={cn(
                      GLASS_ICON_CIRCLE,
                      'size-10 border-emerald-200/80 bg-emerald-500/15 text-emerald-700 dark:border-emerald-400/25 dark:bg-emerald-500/20 dark:text-emerald-300',
                    )}
                  >
                    <CheckCircle2 className="size-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[11px] font-semibold tracking-wider text-emerald-700/80 uppercase dark:text-emerald-300/80">
                      Total Paid
                    </p>
                    <p className="mt-0.5 text-2xl font-bold tracking-tight text-emerald-700 tabular-nums dark:text-emerald-300">
                      {payoutLoading && !payoutSummary ? '…' : formatLkr(payoutSummary?.totalPaid ?? 0)}
                    </p>
                  </div>
                </div>
              </Card>

              <Card
                className={cn(
                  LIQUID_GLASS_CARD,
                  'p-5',
                  (payoutSummary?.outstanding ?? 0) > 0
                    ? 'border-amber-200/80 bg-amber-50/70 hover:bg-amber-50/85 dark:border-amber-500/25 dark:bg-amber-950/25 dark:hover:bg-amber-950/35'
                    : '',
                )}
              >
                <div className="flex items-center gap-3.5">
                  <div
                    className={cn(
                      GLASS_ICON_CIRCLE,
                      'size-10',
                      (payoutSummary?.outstanding ?? 0) > 0
                        ? 'border-amber-200/80 bg-amber-500/15 text-amber-700 dark:border-amber-400/25 dark:bg-amber-500/20 dark:text-amber-300'
                        : 'text-slate-600 dark:text-slate-300',
                    )}
                  >
                    <Clock className="size-5" />
                  </div>
                  <div className="min-w-0">
                    <p
                      className={cn(
                        'text-[11px] font-semibold tracking-wider uppercase',
                        (payoutSummary?.outstanding ?? 0) > 0
                          ? 'text-amber-700/80 dark:text-amber-300/80'
                          : 'text-muted-foreground',
                      )}
                    >
                      Outstanding
                    </p>
                    <p
                      className={cn(
                        'mt-0.5 text-2xl font-bold tracking-tight tabular-nums',
                        (payoutSummary?.outstanding ?? 0) > 0
                          ? 'text-amber-700 dark:text-amber-300'
                          : 'text-foreground',
                      )}
                    >
                      {payoutLoading && !payoutSummary ? '…' : formatLkr(payoutSummary?.outstanding ?? 0)}
                    </p>
                  </div>
                </div>
              </Card>
            </div>

            <Card className={cn(LIQUID_GLASS_CARD, 'overflow-hidden')}>
              <CardHeader className="flex flex-col gap-3 border-b border-white/60 pb-4 sm:flex-row sm:items-center sm:justify-between dark:border-white/10">
                <div className="flex items-center gap-3">
                  <div className={GLASS_ICON_CIRCLE}>
                    <Wallet className="size-4 text-[var(--doctor-accent-text,#2563EB)]" />
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-base font-semibold text-foreground">Payouts &amp; Outstanding</h2>
                      {payoutSummary ? (
                        <Badge
                          tone={payoutSummary.outstanding > 0 ? 'pending' : 'active'}
                          className="gap-1.5 rounded-full px-2.5 py-0.5 text-[10px] font-semibold"
                        >
                          <span
                            className={cn(
                              'size-1.5 rounded-full',
                              payoutSummary.outstanding > 0 ? 'bg-amber-500' : 'bg-emerald-500',
                            )}
                          />
                          {payoutSummary.outstanding > 0 ? 'Outstanding' : 'Settled'}
                        </Badge>
                      ) : null}
                    </div>
                    <p className="text-xs text-muted-foreground">
                      All-time earned consultation fees, recorded payouts, and any remaining balance.
                    </p>
                  </div>
                </div>
                <Button
                  type="button"
                  size="sm"
                  className="h-9 cursor-pointer gap-1.5 rounded-full bg-[var(--doctor-accent,#2563EB)] px-4 text-xs font-semibold text-[var(--doctor-accent-fg,#FFFFFF)] shadow-sm transition-colors hover:bg-[var(--doctor-accent-hover,#1D4ED8)]"
                  onClick={() => {
                    setPayoutTargetDate(null);
                    setPayoutDialogOpen(true);
                  }}
                >
                  <Wallet className="size-3.5" />
                  Record Payout
                </Button>
              </CardHeader>

              {(() => {
                const allDays = payoutSummary?.dailyEarnings ?? [];
                const outstandingDaysCount = allDays.filter((d) => d.status !== 'PAID').length;
                const paidDaysCount = allDays.filter((d) => d.status === 'PAID').length;
                const filteredDays = allDays.filter((d) => {
                  if (earningsStatusFilter === 'OUTSTANDING') return d.status !== 'PAID';
                  if (earningsStatusFilter === 'PAID') return d.status === 'PAID';
                  return true;
                });
                const pagedDays = filteredDays.slice(earningsOffset, earningsOffset + earningsLimit);

                const allHistory = payoutSummary?.history ?? [];
                const filteredHistory = allHistory.filter((h) => {
                  if (historyMethodFilter === 'ALL') return true;
                  return h.paymentMethod === historyMethodFilter;
                });
                const pagedHistory = filteredHistory.slice(historyOffset, historyOffset + historyLimit);

                return (
                  <CardContent className="p-0">
                    {payoutError ? (
                      <div className="border-b border-white/50 bg-destructive/5 px-6 py-3 dark:border-white/10">
                        <p className="text-sm text-destructive">{payoutError}</p>
                      </div>
                    ) : null}

                    <div className="flex flex-col gap-3 border-b border-white/50 bg-white/25 px-6 py-3.5 sm:flex-row sm:items-center sm:justify-between dark:border-white/10 dark:bg-white/[0.02]">
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setPayoutView('earnings')}
                          className={cn(
                            'h-8 cursor-pointer rounded-full border px-3.5 text-xs font-semibold transition-all',
                            payoutView === 'earnings'
                              ? 'border-[var(--doctor-accent,#2563EB)]/35 bg-[var(--doctor-accent-soft,rgba(37,99,235,0.12))] text-[var(--doctor-accent-text,#2563EB)] shadow-2xs'
                              : 'border-white/75 bg-white/65 text-slate-700 hover:border-[var(--doctor-accent,#2563EB)]/25 hover:bg-accent dark:border-white/12 dark:bg-white/[0.05] dark:text-slate-200',
                          )}
                        >
                          Daily Earnings ({allDays.length})
                        </button>
                        <button
                          type="button"
                          onClick={() => setPayoutView('history')}
                          className={cn(
                            'h-8 cursor-pointer rounded-full border px-3.5 text-xs font-semibold transition-all',
                            payoutView === 'history'
                              ? 'border-[var(--doctor-accent,#2563EB)]/35 bg-[var(--doctor-accent-soft,rgba(37,99,235,0.12))] text-[var(--doctor-accent-text,#2563EB)] shadow-2xs'
                              : 'border-white/75 bg-white/65 text-slate-700 hover:border-[var(--doctor-accent,#2563EB)]/25 hover:bg-accent dark:border-white/12 dark:bg-white/[0.05] dark:text-slate-200',
                          )}
                        >
                          Payout History ({allHistory.length})
                        </button>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        {payoutView === 'earnings' ? (
                          <>
                            {(
                              [
                                { id: 'ALL', label: `All (${allDays.length})` },
                                { id: 'OUTSTANDING', label: `Outstanding (${outstandingDaysCount})` },
                                { id: 'PAID', label: `Paid (${paidDaysCount})` },
                              ] as const
                            ).map((f) => (
                              <button
                                key={f.id}
                                type="button"
                                onClick={() => {
                                  setEarningsStatusFilter(f.id);
                                  setEarningsOffset(0);
                                }}
                                className={cn(
                                  'cursor-pointer rounded-full border px-3 py-1 text-[11px] font-semibold transition-colors',
                                  earningsStatusFilter === f.id
                                    ? f.id === 'OUTSTANDING'
                                      ? 'border-amber-500/40 bg-amber-500/15 text-amber-800 dark:text-amber-300'
                                      : 'border-[var(--doctor-accent,#2563EB)]/40 bg-[var(--doctor-accent-soft,rgba(37,99,235,0.12))] text-[var(--doctor-accent-text,#2563EB)]'
                                    : 'border-white/75 bg-white/60 text-muted-foreground hover:bg-white hover:text-foreground dark:border-white/12 dark:bg-white/[0.04]',
                                )}
                              >
                                {f.label}
                              </button>
                            ))}
                          </>
                        ) : (
                          <>
                            {(
                              [
                                { id: 'ALL', label: 'All' },
                                { id: 'CASH', label: 'Cash' },
                                { id: 'BANK_TRANSFER', label: 'Bank Transfer' },
                                { id: 'CHEQUE', label: 'Cheque' },
                              ] as const
                            ).map((f) => (
                              <button
                                key={f.id}
                                type="button"
                                onClick={() => {
                                  setHistoryMethodFilter(f.id);
                                  setHistoryOffset(0);
                                }}
                                className={cn(
                                  'cursor-pointer rounded-full border px-3 py-1 text-[11px] font-semibold transition-colors',
                                  historyMethodFilter === f.id
                                    ? 'border-[var(--doctor-accent,#2563EB)]/40 bg-[var(--doctor-accent-soft,rgba(37,99,235,0.12))] text-[var(--doctor-accent-text,#2563EB)]'
                                    : 'border-white/75 bg-white/60 text-muted-foreground hover:bg-white hover:text-foreground dark:border-white/12 dark:bg-white/[0.04]',
                                )}
                              >
                                {f.label}
                              </button>
                            ))}
                          </>
                        )}
                        {payoutLoading ? (
                          <Loader2 className="ml-1 size-3.5 animate-spin text-muted-foreground" />
                        ) : null}
                      </div>
                    </div>

                    {payoutView === 'earnings' ? (
                      <>
                        <div className="overflow-x-auto">
                          <Table>
                            <TableHeader>
                              <TableRow className="border-white/50 bg-white/40 hover:bg-white/40 dark:border-white/10 dark:bg-white/[0.03] dark:hover:bg-white/[0.03]">
                                <TableHead className="h-10 py-2 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase first:pl-6 last:pr-6">
                                  Date
                                </TableHead>
                                <TableHead className="h-10 py-2 text-right text-[11px] font-semibold tracking-wider text-muted-foreground uppercase first:pl-6 last:pr-6">
                                  Sessions
                                </TableHead>
                                <TableHead className="h-10 py-2 text-right text-[11px] font-semibold tracking-wider text-muted-foreground uppercase first:pl-6 last:pr-6">
                                  Consults
                                </TableHead>
                                <TableHead className="h-10 py-2 text-right text-[11px] font-semibold tracking-wider text-muted-foreground uppercase first:pl-6 last:pr-6">
                                  Earned
                                </TableHead>
                                <TableHead className="h-10 py-2 text-right text-[11px] font-semibold tracking-wider text-muted-foreground uppercase first:pl-6 last:pr-6">
                                  Paid
                                </TableHead>
                                <TableHead className="h-10 py-2 text-right text-[11px] font-semibold tracking-wider text-muted-foreground uppercase first:pl-6 last:pr-6">
                                  Balance
                                </TableHead>
                                <TableHead className="h-10 py-2 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase first:pl-6 last:pr-6">
                                  Status
                                </TableHead>
                                <TableHead className="h-10 py-2 text-right text-[11px] font-semibold tracking-wider text-muted-foreground uppercase first:pl-6 last:pr-6">
                                  Action
                                </TableHead>
                              </TableRow>
                            </TableHeader>
                            <TableBody>
                              {pagedDays.length === 0 ? (
                                <TableRow className="border-white/50 dark:border-white/10">
                                  <TableCell colSpan={8} className="py-12 text-center text-sm text-muted-foreground">
                                    {payoutLoading
                                      ? 'Loading earnings…'
                                      : earningsStatusFilter === 'OUTSTANDING'
                                        ? 'No outstanding days — all settled.'
                                        : 'No consultation earnings found.'}
                                  </TableCell>
                                </TableRow>
                              ) : (
                                pagedDays.map((day) => (
                                  <TableRow
                                    key={day.date}
                                    className="border-white/50 transition-colors hover:bg-white/55 dark:border-white/10 dark:hover:bg-white/[0.05]"
                                  >
                                    <TableCell className="py-3 whitespace-nowrap text-xs font-medium tabular-nums first:pl-6 last:pr-6">
                                      {day.date}
                                    </TableCell>
                                    <TableCell className="py-3 text-right text-xs tabular-nums first:pl-6 last:pr-6">
                                      {day.sessionsCount}
                                    </TableCell>
                                    <TableCell className="py-3 text-right text-xs tabular-nums first:pl-6 last:pr-6">
                                      {day.consultationsCount}
                                    </TableCell>
                                    <TableCell className="py-3 whitespace-nowrap text-right text-xs font-medium tabular-nums first:pl-6 last:pr-6">
                                      {formatLkr(day.earned)}
                                    </TableCell>
                                    <TableCell className="py-3 whitespace-nowrap text-right text-xs font-medium text-emerald-700 tabular-nums first:pl-6 last:pr-6 dark:text-emerald-300">
                                      {formatLkr(day.paid)}
                                    </TableCell>
                                    <TableCell
                                      className={cn(
                                        'py-3 whitespace-nowrap text-right text-xs font-semibold tabular-nums first:pl-6 last:pr-6',
                                        day.balance > 0
                                          ? 'text-amber-700 dark:text-amber-300'
                                          : 'text-muted-foreground',
                                      )}
                                    >
                                      {formatLkr(day.balance)}
                                    </TableCell>
                                    <TableCell className="py-3 first:pl-6 last:pr-6">
                                      <Badge
                                        tone={
                                          day.status === 'PAID'
                                            ? 'active'
                                            : day.status === 'PARTIAL'
                                              ? 'info'
                                              : 'pending'
                                        }
                                        className="gap-1.5 rounded-full px-2.5 py-0.5 text-[10px] font-semibold"
                                      >
                                        <span
                                          className={cn(
                                            'size-1.5 rounded-full',
                                            day.status === 'PAID'
                                              ? 'bg-emerald-500'
                                              : day.status === 'PARTIAL'
                                                ? 'bg-sky-500'
                                                : 'bg-amber-500',
                                          )}
                                        />
                                        {day.status === 'PAID'
                                          ? 'Paid'
                                          : day.status === 'PARTIAL'
                                            ? 'Partial'
                                            : 'Unpaid'}
                                      </Badge>
                                    </TableCell>
                                    <TableCell className="py-3 text-right first:pl-6 last:pr-6">
                                      {day.balance > 0 ? (
                                        <Button
                                          type="button"
                                          size="xs"
                                          variant="outline"
                                          className="cursor-pointer gap-1 rounded-full border-white/75 bg-white/70 px-3 text-[11px] font-semibold hover:bg-white dark:border-white/15 dark:bg-white/[0.06]"
                                          onClick={() => {
                                            setPayoutTargetDate({
                                              date: day.date,
                                              amount: day.balance.toFixed(2),
                                            });
                                            setPayoutDialogOpen(true);
                                          }}
                                        >
                                          <Wallet className="size-3" />
                                          Pay
                                        </Button>
                                      ) : (
                                        <span className="text-xs text-muted-foreground">—</span>
                                      )}
                                    </TableCell>
                                  </TableRow>
                                ))
                              )}
                            </TableBody>
                          </Table>
                        </div>
                        {filteredDays.length > 0 ? (
                          <div className="border-t border-white/50 bg-white/30 px-6 py-3 dark:border-white/10 dark:bg-white/[0.02]">
                            <TablePagination
                              variant="compact"
                              total={filteredDays.length}
                              limit={earningsLimit}
                              offset={earningsOffset}
                              pageSizeOptions={[10, 20, 30, 50]}
                              onPageChange={setEarningsOffset}
                              onLimitChange={(newLimit) => {
                                setEarningsLimit(newLimit);
                                setEarningsOffset(0);
                              }}
                              disabled={payoutLoading}
                            />
                          </div>
                        ) : null}
                      </>
                    ) : (
                      <>
                        <div className="overflow-x-auto">
                          <Table>
                            <TableHeader>
                              <TableRow className="border-white/50 bg-white/40 hover:bg-white/40 dark:border-white/10 dark:bg-white/[0.03] dark:hover:bg-white/[0.03]">
                                <TableHead className="h-10 py-2 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase first:pl-6 last:pr-6">
                                  Paid Date
                                </TableHead>
                                <TableHead className="h-10 py-2 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase first:pl-6 last:pr-6">
                                  Period
                                </TableHead>
                                <TableHead className="h-10 py-2 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase first:pl-6 last:pr-6">
                                  Method
                                </TableHead>
                                <TableHead className="h-10 py-2 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase first:pl-6 last:pr-6">
                                  Account / Ref
                                </TableHead>
                                <TableHead className="h-10 py-2 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase first:pl-6 last:pr-6">
                                  Notes
                                </TableHead>
                                <TableHead className="h-10 py-2 text-right text-[11px] font-semibold tracking-wider text-muted-foreground uppercase first:pl-6 last:pr-6">
                                  Amount
                                </TableHead>
                              </TableRow>
                            </TableHeader>
                            <TableBody>
                              {pagedHistory.length === 0 ? (
                                <TableRow className="border-white/50 dark:border-white/10">
                                  <TableCell colSpan={6} className="py-12 text-center text-sm text-muted-foreground">
                                    {payoutLoading ? 'Loading payout history…' : 'No payouts recorded yet.'}
                                  </TableCell>
                                </TableRow>
                              ) : (
                                pagedHistory.map((item) => (
                                  <TableRow
                                    key={item.id}
                                    className="border-white/50 transition-colors hover:bg-white/55 dark:border-white/10 dark:hover:bg-white/[0.05]"
                                  >
                                    <TableCell className="py-3 whitespace-nowrap text-xs font-medium tabular-nums first:pl-6 last:pr-6">
                                      {item.paidAt.slice(0, 10)}
                                    </TableCell>
                                    <TableCell className="py-3 whitespace-nowrap text-xs text-muted-foreground tabular-nums first:pl-6 last:pr-6">
                                      {item.periodFrom === item.periodTo
                                        ? item.periodFrom
                                        : `${item.periodFrom} → ${item.periodTo}`}
                                    </TableCell>
                                    <TableCell className="py-3 first:pl-6 last:pr-6">
                                      <div className="flex items-center gap-1.5">
                                        <Badge
                                          variant="outline"
                                          className="rounded-full border-white/75 bg-white/60 px-2.5 py-0.5 text-[10px] font-semibold dark:border-white/15 dark:bg-white/[0.06]"
                                        >
                                          {item.paymentMethod}
                                        </Badge>
                                        {item.status === 'BOUNCED' ? (
                                          <Badge variant="destructive" className="rounded-full px-2.5 py-0.5 text-[10px] font-semibold">
                                            BOUNCED
                                          </Badge>
                                        ) : null}
                                      </div>
                                    </TableCell>
                                    <TableCell className="py-3 text-xs first:pl-6 last:pr-6">
                                      <div className="font-medium text-foreground">
                                        {item.accountName || '—'}
                                      </div>
                                      {item.referenceNo ? (
                                        <div className="text-[11px] text-muted-foreground tabular-nums">
                                          {item.referenceNo}
                                        </div>
                                      ) : null}
                                    </TableCell>
                                    <TableCell className="max-w-[220px] truncate py-3 text-xs text-muted-foreground first:pl-6 last:pr-6">
                                      {item.notes || '—'}
                                    </TableCell>
                                    <TableCell
                                      className={cn(
                                        'py-3 whitespace-nowrap text-right text-xs font-semibold tabular-nums first:pl-6 last:pr-6',
                                        item.status === 'BOUNCED'
                                          ? 'text-muted-foreground line-through'
                                          : 'text-foreground',
                                      )}
                                    >
                                      {formatLkr(item.amount)}
                                    </TableCell>
                                  </TableRow>
                                ))
                              )}
                            </TableBody>
                          </Table>
                        </div>
                        {filteredHistory.length > 0 ? (
                          <div className="border-t border-white/50 bg-white/30 px-6 py-3 dark:border-white/10 dark:bg-white/[0.02]">
                            <TablePagination
                              variant="compact"
                              total={filteredHistory.length}
                              limit={historyLimit}
                              offset={historyOffset}
                              pageSizeOptions={[10, 20, 30, 50]}
                              onPageChange={setHistoryOffset}
                              onLimitChange={(newLimit) => {
                                setHistoryLimit(newLimit);
                                setHistoryOffset(0);
                              }}
                              disabled={payoutLoading}
                            />
                          </div>
                        ) : null}
                      </>
                    )}
                  </CardContent>
                );
              })()}
            </Card>
          </TabsContent>
        ) : null}
      </Tabs>

      <ScheduleTemplateBulkUpdateDialog
        template={bulkUpdatingTemplate}
        onOpenChange={(open) => {
          if (!open) setBulkUpdatingTemplate(null);
        }}
        templateLabel={
          bulkUpdatingTemplate
            ? `${WEEKDAYS.find((d) => d.value === bulkUpdatingTemplate.weekday)?.label ?? ''} ${bulkUpdatingTemplate.localStartTime}–${bulkUpdatingTemplate.localEndTime}`
            : ''
        }
        onConfirm={async (newCapacity, newDuration) => {
          if (!bulkUpdatingTemplate) return;
          const result = await api<{
            updatedSessions: number;
            skipped: Array<{ date: string; reason: string }>;
          }>(`/clinic/schedule-templates/${bulkUpdatingTemplate.id}/bulk-update`, {
            method: 'POST',
            json: { capacity: newCapacity, expectedDurationMinutes: newDuration },
          });
          const skipped = result.skipped ?? [];
          notify.success(
            `Updated ${result.updatedSessions} upcoming session(s) to capacity ${newCapacity} and ${newDuration} min.` +
            (skipped.length
              ? ` ${skipped.length} session(s) were left unchanged: ${skipped.map((x) => `${x.date} (${x.reason})`).join('; ')}.`
              : ''),
          );
          await load();
        }}
      />

      <ScheduleTemplateDeactivateDialog
        open={deactivatingTemplate !== null}
        onOpenChange={(open) => {
          if (!open) setDeactivatingTemplate(null);
        }}
        templateLabel={
          deactivatingTemplate
            ? `${WEEKDAYS.find((d) => d.value === deactivatingTemplate.weekday)?.label ?? ''} ${deactivatingTemplate.localStartTime}–${deactivatingTemplate.localEndTime}`
            : ''
        }
        onConfirm={async (reason) => {
          if (!deactivatingTemplate) return;
          const result = await api<{
            cancelledSessions: number;
            keptSessionsWithBookings: string[];
          }>(`/clinic/schedule-templates/${deactivatingTemplate.id}/deactivate`, {
            method: 'POST',
            json: { reason },
          });
          const kept = result.keptSessionsWithBookings ?? [];
          notify.success(
            `Template deactivated. Cancelled ${result.cancelledSessions ?? 0} upcoming session(s).` +
            (kept.length
              ? ` ${kept.length} session(s) with existing bookings were kept (${kept.join(', ')}). Review them in Sessions.`
              : ''),
          );
          await load();
        }}
      />
      <ConfirmActionDialog
        open={confirmSigningAction !== null}
        onOpenChange={(open) => {
          if (!open) setConfirmSigningAction(null);
        }}
        title={
          confirmSigningAction === 'SUSPENDED'
            ? `Suspend signing for ${doctor.displayName}?`
            : `Verify ${doctor.displayName} for signing?`
        }
        description={
          confirmSigningAction === 'SUSPENDED'
            ? 'This doctor will no longer be able to sign clinical notes or prescriptions until re-verified.'
            : 'This doctor will be authorized to sign clinical notes and prescriptions.'
        }
        confirmLabel={confirmSigningAction === 'SUSPENDED' ? 'Suspend signing' : 'Verify for signing'}
        tone={confirmSigningAction === 'SUSPENDED' ? 'destructive' : 'default'}
        busy={reviewing}
        onConfirm={async () => {
          if (!confirmSigningAction) return;
          await reviewCredentials(confirmSigningAction);
          setConfirmSigningAction(null);
        }}
      />

      <ConfirmActionDialog
        open={activatingTemplate !== null}
        onOpenChange={(open) => {
          if (!open) setActivatingTemplate(null);
        }}
        title="Activate weekly schedule?"
        description={
          activatingTemplate
            ? `Activate the ${WEEKDAYS.find((d) => d.value === activatingTemplate.weekday)?.label ?? ''} (${activatingTemplate.localStartTime}–${activatingTemplate.localEndTime}) schedule and generate upcoming sessions?`
            : ''
        }
        confirmLabel="Activate"
        busy={activatingBusy}
        onConfirm={async () => {
          if (!activatingTemplate) return;
          setActivatingBusy(true);
          try {
            const result = await api<{
              materialize: { created: number; skippedConflicts: number };
            }>(`/clinic/schedule-templates/${activatingTemplate.id}/activate`, {
              method: 'POST',
              json: {},
            });
            notify.success(
              `Template activated. Generated ${result.materialize?.created ?? 0} session(s)` +
              (result.materialize?.skippedConflicts
                ? ` (${result.materialize.skippedConflicts} skipped because they overlap existing sessions).`
                : '.'),
            );
            setActivatingTemplate(null);
            await load();
          } catch (err) {
            setScheduleError(err instanceof ApiError ? err.message : 'Failed to activate template');
          } finally {
            setActivatingBusy(false);
          }
        }}
      />
      <ConfirmActionDialog
        open={extendingTemplate !== null}
        onOpenChange={(open) => {
          if (!open && !extendingBusy) setExtendingTemplate(null);
        }}
        title="Extend upcoming sessions?"
        description={
          extendingTemplate
            ? `Generate upcoming sessions for ${WEEKDAYS.find((d) => d.value === extendingTemplate.weekday)?.label ?? ''} (${extendingTemplate.localStartTime}–${extendingTemplate.localEndTime}) for the next 90 days.`
            : 'Generate upcoming sessions for this schedule.'
        }
        confirmLabel="Extend sessions"
        busy={extendingBusy}
        onConfirm={async () => {
          if (!extendingTemplate) return;
          setExtendingBusy(true);
          setScheduleError(null);
          try {
            const result = await api<{
              created: number;
              skippedConflicts: number;
              generatedThrough: string | null;
            }>(`/clinic/schedule-templates/${extendingTemplate.id}/materialize`, {
              method: 'POST',
              json: { horizonDays: 90 },
            });
            const through = result.generatedThrough
              ? ` Sessions now run until ${result.generatedThrough}.`
              : '';
            const conflicts = result.skippedConflicts
              ? ` ${result.skippedConflicts} date(s) skipped due to overlap.`
              : '';
            notify.success(
              result.created > 0
                ? `Extended sessions: created ${result.created} new session(s).${through}${conflicts}`
                : `No new sessions created (already generated up to 365 days).${through}${conflicts}`,
            );
            setExtendingTemplate(null);
            await load();
          } catch (err) {
            setScheduleError(err instanceof ApiError ? err.message : 'Failed to extend sessions');
          } finally {
            setExtendingBusy(false);
          }
        }}
      />
      <DoctorFormDialog
        open={editOpen}
        onOpenChange={setEditOpen}
        doctorId={doctor.id}
        onSaved={() => void load()}
      />
      {isManager ? (
        <DoctorPayoutDialog
          open={payoutDialogOpen}
          onOpenChange={(open) => {
            setPayoutDialogOpen(open);
            if (!open) setPayoutTargetDate(null);
          }}
          doctorId={doctor.id}
          doctorName={doctor.displayName}
          periodFrom={payoutTargetDate?.date ?? ''}
          periodTo={payoutTargetDate?.date ?? ''}
          defaultAmount={
            payoutTargetDate?.amount ??
            (payoutSummary && payoutSummary.outstanding > 0
              ? payoutSummary.outstanding.toFixed(2)
              : '0.00')
          }
          onPaid={() => {
            void loadPayouts();
            void invalidateAllFinance();
            setPayoutDialogOpen(false);
            setPayoutTargetDate(null);
          }}
        />
      ) : null}
    </div>
  );
}
