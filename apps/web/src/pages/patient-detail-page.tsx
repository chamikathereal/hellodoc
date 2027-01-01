import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  Ban,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Clock,
  Eye,
  FileText,
  FlaskConical,
  Heart,
  HeartPulse,
  IdCard,
  Link2,
  MapPin,
  MessageSquare,
  Pencil,
  Phone,
  Pill,
  Plus,
  Printer,
  Receipt,
  Search,
  Shield,
  ShieldAlert,
  Stethoscope,
  Thermometer,
  User,
  Users,
} from 'lucide-react';
import { AppointmentBookingDialog } from '@/components/appointment-booking-dialog';
import { ConfirmActionDialog } from '@/components/confirm-action-dialog';
import { HelloDocPatternOverlay } from '@/components/hellodoc-pattern-overlay';
import { PatientAvatar } from '@/components/patient-avatar';
import { PatientFormDialog } from '@/components/patient-form-dialog';
import type { LabOrder, LabOrdersResponse } from '@/features/lab/types';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { GLASS_ICON_CIRCLE, LIQUID_GLASS_CARD, LIQUID_GLASS_SUBCARD } from '@/features/dashboard/glass';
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
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  displayPatientAge,
  formatRegisteredDate,
} from '@/features/patients/utils/patient-display';
import { PrintDocumentButton } from '@/components/print-document-button';
import { api, ApiError, openProtectedDocument } from '@/lib/api';
import { notify } from '@/lib/notify';
import { useClinicAuth } from '@/lib/auth';
import type { Appointment, Patient } from '@/lib/clinic-types';
import { appointmentDisplayStatus, appointmentDisplayStatusTone } from '@/lib/clinic-types';

type AuditItem = {
  id: string;
  action: string;
  actorId: string | null;
  createdAt: string;
  metadata: Record<string, unknown>;
};

type SmsRow = {
  id: string;
  eventType: string;
  recipientMasked: string;
  status: string;
  errorCategory: string | null;
  createdAt: string;
};

type InvoiceRow = {
  id: string;
  invoiceNumber: string | null;
  status: string;
  invoiceTotal: string;
  paid: string;
  balance: string;
  settlement: string;
};

type EncounterRow = {
  id: string;
  appointment_id: string;
  session_id: string;
  doctor_id: string;
  status: string;
  chief_complaint: string | null;
  history_present_illness: string | null;
  examination_findings: string | null;
  assessment: string | null;
  treatment_plan: string | null;
  follow_up_instructions: string | null;
  signed_at: string | null;
  created_at: string;
  doctor_name: string;
  doctor_specialization: string | null;
  session_date: string;
  session_start_at: string;
  session_end_at: string;
  booking_reference: string;
  queue_number: number;
  appointment_status: string;
  queue_display: string;
  latest_vitals: {
    systolic_mmhg: number | null;
    diastolic_mmhg: number | null;
    pulse_bpm: number | null;
    temperature_c: string | number | null;
    recorded_at: string;
  } | null;
  prescription: {
    id: string;
    status: string;
    version: number;
    /** Present only for a signed prescription. */
    clinical_instructions?: string | null;
    items?: Array<{ medicine_name: string; dose: string; frequency: string; instructions: string | null }>;
  } | null;
  addenda?: Array<{
    id: string;
    body: string;
    reason: string;
    created_at: string;
  }>;
};

type ClinicalHistory = {
  encounters: EncounterRow[];
  history: Array<{ id: string; category: string; summary: string; created_at: string }>;
  allergies: {
    status: string;
    items: Array<{ substance: string; reaction: string | null; severity?: string | null }>;
  };
};

type RelatedPatient = {
  id: string;
  patientNumber: string;
  fullName: string;
  preferredName: string | null;
  status: string;
  dateOfBirth: string | null;
  approximateAgeYears: number | null;
  sharedContact: {
    displayValue: string;
    normalizedValue: string;
    contactType: string;
    masked: string;
  };
  relationshipLabel: string;
  contactPersonName: string | null;
};

function DetailRow({ label, value, icon }: { label: string; value: ReactNode; icon?: ReactNode }) {
  return (
    <div className="grid gap-1 py-1.5 sm:grid-cols-[150px_1fr] sm:items-center sm:gap-4">
      <dt className="flex items-center gap-2.5 text-sm font-normal text-muted-foreground">
        {icon ? <span className="shrink-0 text-muted-foreground/80">{icon}</span> : null}
        <span>{label}</span>
      </dt>
      <dd className="text-sm font-medium text-foreground">{value || '—'}</dd>
    </div>
  );
}

function formatSessionDate(value: string) {
  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString(undefined, {
    weekday: 'short',
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

function formatSessionTime(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true });
}

function noteField(label: string, value: string | null | undefined) {
  if (!value?.trim()) return null;
  return (
    <div className="rounded-lg border border-border/70 bg-muted/30 px-3 py-2">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="mt-1 whitespace-pre-wrap text-sm text-foreground">{value}</p>
    </div>
  );
}

function statusTone(status: string) {
  const s = status.toUpperCase();
  if (s === 'ACTIVE' || s === 'PAID' || s === 'SETTLED' || s === 'COMPLETED' || s === 'SIGNED') {
    return 'active' as const;
  }
  if (s === 'CONFIRMED') {
    return 'info' as const;
  }
  if (s === 'IN SERVICE' || s === 'IN_SERVICE') {
    return 'violet' as const;
  }
  if (s === 'SCHEDULED' || s === 'PENDING' || s === 'PARTIAL' || s === 'CALLED') {
    return 'pending' as const;
  }
  if (s === 'CANCELLED' || s === 'CANCELLED SESSION' || s === 'VOID' || s === 'FAILED') {
    return 'failed' as const;
  }
  if (s === 'RESCHEDULED' || s === 'INACTIVE' || s === 'SUSPENDED') {
    return 'suspended' as const;
  }
  return 'default' as const;
}

export function PatientDetailPage() {
  const { id } = useParams();
  const { user } = useClinicAuth();
  const isDoctor = user?.role === 'clinic_doctor';
  const [patient, setPatient] = useState<Patient | null>(null);
  const [audit, setAudit] = useState<AuditItem[]>([]);
  const [sms, setSms] = useState<SmsRow[]>([]);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [visitStatusFilter, setVisitStatusFilter] = useState<
    'ALL' | 'CONFIRMED' | 'COMPLETED' | 'CANCELLED' | 'RESCHEDULED'
  >('ALL');
  const [medSearch, setMedSearch] = useState('');
  const [medTimeFilter, setMedTimeFilter] = useState<'ALL' | '30D' | '6M'>('ALL');
  const [medDoctorFilter, setMedDoctorFilter] = useState('ALL');
  const [medPage, setMedPage] = useState(1);
  const [selectedEncounterId, setSelectedEncounterId] = useState<string | null>(null);
  const [medDetailTab, setMedDetailTab] = useState<'details' | 'addenda' | 'background'>('details');
  const [invoices, setInvoices] = useState<InvoiceRow[]>([]);
  const [clinical, setClinical] = useState<ClinicalHistory | null>(null);
  const [related, setRelated] = useState<RelatedPatient[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [reason, setReason] = useState('');
  const [showDeactivate, setShowDeactivate] = useState(false);
  const [confirmReactivate, setConfirmReactivate] = useState(false);
  const [showBookAppointment, setShowBookAppointment] = useState(false);
  const [showEditPatient, setShowEditPatient] = useState(false);
  const [labOrders, setLabOrders] = useState<LabOrder[]>([]);

  const load = async () => {
    if (!id) return;
    setError(null);
    try {
      // Doctors only see clinical information, so the administrative data is not loaded for them.
      const none = { items: [] };
      const [p, a, messages, appts, relatedPatients] = await Promise.all([
        api<Patient>(`/clinic/patients/${id}`),
        isDoctor
          ? { items: [] as AuditItem[] }
          : api<{ items: AuditItem[] }>(`/clinic/patients/${id}/audit`, { toast: false }).catch(() => none),
        isDoctor
          ? { items: [] as SmsRow[] }
          : api<{ items: SmsRow[] }>(`/clinic/patients/${id}/notifications`, { toast: false }).catch(() => none),
        isDoctor
          ? { items: [] as Appointment[] }
          : api<{ items: Appointment[] }>(`/clinic/appointments?patientId=${id}&limit=50`, { toast: false }).catch(
              () => none,
            ),
        isDoctor
          ? { items: [] as RelatedPatient[] }
          : api<{ items: RelatedPatient[] }>(`/clinic/patients/${id}/related`, { toast: false }).catch(() => none),
      ]);
      setPatient(p);
      setAudit(a.items);
      setSms(messages.items);
      setAppointments(appts.items);
      setRelated(relatedPatients.items);

      if (p.patientNumber && !isDoctor) {
        void api<{ items: InvoiceRow[] }>(`/clinic/invoices?q=${encodeURIComponent(p.patientNumber)}&limit=50`, {
          toast: false,
        })
          .then((inv) => setInvoices(inv.items))
          .catch(() => setInvoices([]));
      }

      void api<ClinicalHistory>(`/clinic/patients/${id}/clinical-history`, { toast: false })
        .then((ch) => setClinical(ch))
        .catch(() => setClinical(null));

      void api<LabOrdersResponse>(`/clinic/lab/orders?patientId=${id}`, { toast: false })
        .then((res) => setLabOrders(res.items ?? []))
        .catch(() => setLabOrders([]));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load patient registry');
    }
  };

  useEffect(() => {
    void load();
  }, [id]);

  const filteredAppointments = useMemo(() => {
    if (visitStatusFilter === 'ALL') return appointments;
    return appointments.filter((appt) => {
      const display = appointmentDisplayStatus(appt);
      if (visitStatusFilter === 'COMPLETED') return display === 'COMPLETED';
      if (visitStatusFilter === 'CONFIRMED') return appt.status === 'CONFIRMED' && display !== 'COMPLETED';
      return appt.status === visitStatusFilter;
    });
  }, [appointments, visitStatusFilter]);

  const medicalStats = useMemo(() => {
    const encounters = clinical?.encounters ?? [];
    const prescriptions = encounters.filter((e) => Boolean(e.prescription)).length;
    const withNotes = encounters.filter(
      (e) =>
        Boolean(
          e.chief_complaint?.trim() ||
            e.history_present_illness?.trim() ||
            e.examination_findings?.trim() ||
            e.assessment?.trim() ||
            e.treatment_plan?.trim() ||
            e.follow_up_instructions?.trim(),
        ),
    ).length;
    const doctors = Array.from(new Set(encounters.map((e) => e.doctor_name).filter(Boolean)));
    return {
      totalVisits: encounters.length,
      prescriptions,
      withNotes,
      doctors,
    };
  }, [clinical?.encounters]);

  const filteredEncounters = useMemo(() => {
    const encounters = clinical?.encounters ?? [];
    const q = medSearch.trim().toLowerCase();
    const now = Date.now();
    const cutoffMs =
      medTimeFilter === '30D'
        ? now - 30 * 24 * 60 * 60 * 1000
        : medTimeFilter === '6M'
          ? now - 183 * 24 * 60 * 60 * 1000
          : 0;

    return encounters.filter((e) => {
      if (medDoctorFilter !== 'ALL' && e.doctor_name !== medDoctorFilter) return false;
      if (cutoffMs > 0) {
        const dt = new Date(e.session_start_at || e.created_at).getTime();
        if (!Number.isNaN(dt) && dt < cutoffMs) return false;
      }
      if (!q) return true;
      const queueLabel = `queue ${e.queue_display || String(e.queue_number).padStart(3, '0')}`;
      return (
        queueLabel.toLowerCase().includes(q) ||
        e.booking_reference.toLowerCase().includes(q) ||
        e.doctor_name.toLowerCase().includes(q) ||
        (e.chief_complaint ?? '').toLowerCase().includes(q) ||
        (e.assessment ?? '').toLowerCase().includes(q) ||
        (e.treatment_plan ?? '').toLowerCase().includes(q)
      );
    });
  }, [clinical?.encounters, medSearch, medTimeFilter, medDoctorFilter]);

  const MED_PAGE_SIZE = 5;
  const medTotalPages = Math.max(1, Math.ceil(filteredEncounters.length / MED_PAGE_SIZE));
  const safeMedPage = Math.min(medPage, medTotalPages);
  const pagedEncounters = useMemo(() => {
    const start = (safeMedPage - 1) * MED_PAGE_SIZE;
    return filteredEncounters.slice(start, start + MED_PAGE_SIZE);
  }, [filteredEncounters, safeMedPage]);

  const pagedEncountersByDate = useMemo(() => {
    const groups = new Map<string, EncounterRow[]>();
    for (const encounter of pagedEncounters) {
      const dateKey = String(encounter.session_date).slice(0, 10);
      const list = groups.get(dateKey) ?? [];
      list.push(encounter);
      groups.set(dateKey, list);
    }
    return [...groups.entries()].map(([date, encounters]) => ({ date, encounters }));
  }, [pagedEncounters]);

  const selectedEncounter = useMemo(() => {
    if (filteredEncounters.length === 0) return null;
    return (
      filteredEncounters.find((e) => e.id === selectedEncounterId) ??
      pagedEncounters[0] ??
      filteredEncounters[0] ??
      null
    );
  }, [filteredEncounters, pagedEncounters, selectedEncounterId]);

  useEffect(() => {
    setMedPage(1);
  }, [medSearch, medTimeFilter, medDoctorFilter]);

  if (error) return <p className="text-sm text-destructive">{error}</p>;
  if (!patient) return <p className="text-sm text-muted-foreground">Loading patient record…</p>;

  const onDeactivate = async () => {
    if (!reason.trim()) return;
    setBusy(true);
    try {
      const updated = await api<Patient>(`/clinic/patients/${patient.id}/deactivate`, {
        method: 'POST',
        json: { reason: reason.trim() },
      });
      setPatient(updated);
      setShowDeactivate(false);
      setReason('');
      notify.success('Patient record deactivated');
      await load();
    } catch (err) {
      const message = err instanceof ApiError ? err.message : 'Deactivate failed';
      setError(message);
      notify.error(message);
    } finally {
      setBusy(false);
    }
  };

  const onReactivate = async () => {
    setBusy(true);
    try {
      const updated = await api<Patient>(`/clinic/patients/${patient.id}/reactivate`, {
        method: 'POST',
        json: {},
      });
      setPatient(updated);
      notify.success('Patient record reactivated');
      await load();
    } catch (err) {
      const message = err instanceof ApiError ? err.message : 'Reactivate failed';
      setError(message);
      notify.error(message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header bar */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Badge tone="suspended" className="rounded-full font-mono text-[11px] font-semibold">
              {patient.patientNumber}
            </Badge>
            <Badge tone={statusTone(patient.status)} className="gap-1.5 rounded-full">
              <span
                className={
                  patient.status === 'ACTIVE'
                    ? 'size-1.5 rounded-full bg-success'
                    : 'size-1.5 rounded-full bg-current opacity-70'
                }
              />
              {patient.status}
            </Badge>
          </div>
          <div className="mt-2.5 flex items-center gap-3.5">
            <PatientAvatar
              patientId={patient.id}
              displayName={patient.preferredName || patient.fullName}
              status={patient.status}
              size="xl"
            />
            <div>
              <h1 className="text-2xl font-semibold tracking-tight text-foreground">
                {patient.preferredName || patient.fullName}
              </h1>
              {patient.preferredName ? (
                <p className="text-sm text-muted-foreground">Official: {patient.fullName}</p>
              ) : null}
            </div>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {/* Doctors review history only; patient management stays with front desk and managers. */}
          {!isDoctor && patient.status === 'ACTIVE' ? (
            <Button
              type="button"
              size="sm"
              className="h-9 cursor-pointer rounded-full bg-[var(--doctor-accent,#2563EB)] px-4 text-xs font-semibold text-[var(--doctor-accent-fg,#FFFFFF)] shadow-sm hover:bg-[var(--doctor-accent-hover,#1D4ED8)]"
              onClick={() => setShowBookAppointment(true)}
            >
              <Plus className="mr-1.5 size-3.5" /> Book Appointment
            </Button>
          ) : null}
          {!isDoctor ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-9 cursor-pointer rounded-full border-white/80 bg-white/70 px-4 text-xs font-semibold backdrop-blur-sm hover:bg-white dark:border-white/15 dark:bg-white/[0.06]"
              onClick={() => setShowEditPatient(true)}
            >
              <Pencil className="mr-1.5 size-3.5" /> Edit Patient
            </Button>
          ) : null}
          {isDoctor ? null : patient.status === 'ACTIVE' ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-9 cursor-pointer rounded-full border-destructive/30 bg-white/70 px-4 text-xs font-semibold text-destructive backdrop-blur-sm hover:bg-destructive/10 hover:text-destructive dark:bg-white/[0.06]"
              disabled={busy}
              onClick={() => setShowDeactivate(true)}
            >
              <Ban className="mr-1.5 size-3.5" /> Deactivate
            </Button>
          ) : (
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-9 cursor-pointer rounded-full border-white/80 bg-white/70 px-4 text-xs font-semibold backdrop-blur-sm hover:bg-white dark:border-white/15 dark:bg-white/[0.06]"
              disabled={busy}
              onClick={() => setConfirmReactivate(true)}
            >
              Reactivate
            </Button>
          )}
        </div>
      </div>

      {/* Registry Tabs */}
      <Tabs defaultValue="overview" className="space-y-4">
        <TabsList className="flex h-auto flex-wrap justify-start gap-2.5 border-0 bg-transparent p-0">
          <TabsTrigger
            value="overview"
            className="h-9 cursor-pointer gap-1.5 rounded-full border border-white/80 bg-white/65 px-4 text-xs font-semibold text-muted-foreground shadow-2xs backdrop-blur-md transition-all hover:border-[var(--doctor-accent,#2563EB)]/25 hover:bg-accent hover:text-foreground data-[state=active]:border-[var(--doctor-accent,#2563EB)]/35! data-[state=active]:bg-[var(--doctor-accent-soft,rgba(37,99,235,0.12))]! data-[state=active]:text-[var(--doctor-accent-text,#2563EB)]! data-[state=active]:shadow-2xs! sm:text-xs dark:border-white/15 dark:bg-white/[0.06]"
          >
            <User className="size-3.5" /> Overview
          </TabsTrigger>
          {/* Doctors see clinical information only; visits, billing, SMS and audit stay with clinic staff. */}
          {!isDoctor ? (
            <TabsTrigger
              value="visits"
              className="h-9 cursor-pointer gap-1.5 rounded-full border border-white/80 bg-white/65 px-4 text-xs font-semibold text-muted-foreground shadow-2xs backdrop-blur-md transition-all hover:border-[var(--doctor-accent,#2563EB)]/25 hover:bg-accent hover:text-foreground data-[state=active]:border-[var(--doctor-accent,#2563EB)]/35! data-[state=active]:bg-[var(--doctor-accent-soft,rgba(37,99,235,0.12))]! data-[state=active]:text-[var(--doctor-accent-text,#2563EB)]! data-[state=active]:shadow-2xs! sm:text-xs dark:border-white/15 dark:bg-white/[0.06]"
            >
              <Calendar className="size-3.5" /> Visits ({appointments.length})
            </TabsTrigger>
          ) : null}
          <TabsTrigger
            value="medical"
            className="h-9 cursor-pointer gap-1.5 rounded-full border border-white/80 bg-white/65 px-4 text-xs font-semibold text-muted-foreground shadow-2xs backdrop-blur-md transition-all hover:border-[var(--doctor-accent,#2563EB)]/25 hover:bg-accent hover:text-foreground data-[state=active]:border-[var(--doctor-accent,#2563EB)]/35! data-[state=active]:bg-[var(--doctor-accent-soft,rgba(37,99,235,0.12))]! data-[state=active]:text-[var(--doctor-accent-text,#2563EB)]! data-[state=active]:shadow-2xs! sm:text-xs dark:border-white/15 dark:bg-white/[0.06]"
          >
            <Stethoscope className="size-3.5" /> Medical History
          </TabsTrigger>
          <TabsTrigger
            value="lab"
            className="h-9 cursor-pointer gap-1.5 rounded-full border border-white/80 bg-white/65 px-4 text-xs font-semibold text-muted-foreground shadow-2xs backdrop-blur-md transition-all hover:border-[var(--doctor-accent,#2563EB)]/25 hover:bg-accent hover:text-foreground data-[state=active]:border-[var(--doctor-accent,#2563EB)]/35! data-[state=active]:bg-[var(--doctor-accent-soft,rgba(37,99,235,0.12))]! data-[state=active]:text-[var(--doctor-accent-text,#2563EB)]! data-[state=active]:shadow-2xs! sm:text-xs dark:border-white/15 dark:bg-white/[0.06]"
          >
            <FlaskConical className="size-3.5" /> Lab History ({labOrders.length})
          </TabsTrigger>
          {!isDoctor ? (
            <>
              <TabsTrigger
                value="billing"
                className="h-9 cursor-pointer gap-1.5 rounded-full border border-white/80 bg-white/65 px-4 text-xs font-semibold text-muted-foreground shadow-2xs backdrop-blur-md transition-all hover:border-[var(--doctor-accent,#2563EB)]/25 hover:bg-accent hover:text-foreground data-[state=active]:border-[var(--doctor-accent,#2563EB)]/35! data-[state=active]:bg-[var(--doctor-accent-soft,rgba(37,99,235,0.12))]! data-[state=active]:text-[var(--doctor-accent-text,#2563EB)]! data-[state=active]:shadow-2xs! sm:text-xs dark:border-white/15 dark:bg-white/[0.06]"
              >
                <Receipt className="size-3.5" /> Invoices ({invoices.length})
              </TabsTrigger>
              <TabsTrigger
                value="sms"
                className="h-9 cursor-pointer gap-1.5 rounded-full border border-white/80 bg-white/65 px-4 text-xs font-semibold text-muted-foreground shadow-2xs backdrop-blur-md transition-all hover:border-[var(--doctor-accent,#2563EB)]/25 hover:bg-accent hover:text-foreground data-[state=active]:border-[var(--doctor-accent,#2563EB)]/35! data-[state=active]:bg-[var(--doctor-accent-soft,rgba(37,99,235,0.12))]! data-[state=active]:text-[var(--doctor-accent-text,#2563EB)]! data-[state=active]:shadow-2xs! sm:text-xs dark:border-white/15 dark:bg-white/[0.06]"
              >
                <MessageSquare className="size-3.5" /> SMS Logs ({sms.length})
              </TabsTrigger>
              <TabsTrigger
                value="audit"
                className="h-9 cursor-pointer gap-1.5 rounded-full border border-white/80 bg-white/65 px-4 text-xs font-semibold text-muted-foreground shadow-2xs backdrop-blur-md transition-all hover:border-[var(--doctor-accent,#2563EB)]/25 hover:bg-accent hover:text-foreground data-[state=active]:border-[var(--doctor-accent,#2563EB)]/35! data-[state=active]:bg-[var(--doctor-accent-soft,rgba(37,99,235,0.12))]! data-[state=active]:text-[var(--doctor-accent-text,#2563EB)]! data-[state=active]:shadow-2xs! sm:text-xs dark:border-white/15 dark:bg-white/[0.06]"
              >
                <Shield className="size-3.5" /> Audit Trail
              </TabsTrigger>
            </>
          ) : null}
        </TabsList>

        {/* TAB 1: OVERVIEW */}
        <TabsContent value="overview" className="space-y-4">
          <div className="grid gap-4 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
            <Card className={`relative flex h-full flex-col overflow-hidden ${LIQUID_GLASS_CARD}`}>
              <HelloDocPatternOverlay />
              <CardHeader className="relative z-10 pb-2">
                <div className="flex items-center gap-3">
                  <div className={GLASS_ICON_CIRCLE}>
                    <User className="size-4 text-[var(--doctor-accent-text,#2563EB)]" />
                  </div>
                  <div>
                    <CardTitle className="text-base">Personal details</CardTitle>
                    <CardDescription>Identity and demographics on file for this patient.</CardDescription>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="relative z-10 flex flex-1 flex-col">
                <dl className="flex flex-1 flex-col justify-between py-1">
                  <DetailRow label="Full name" value={patient.fullName} icon={<User className="size-4" />} />
                  <DetailRow
                    label="Preferred name"
                    value={patient.preferredName ?? '—'}
                    icon={<IdCard className="size-4" />}
                  />
                  <DetailRow
                    label="Age / DOB"
                    value={displayPatientAge(patient, { dobMonthFormat: isDoctor ? 'short' : 'numeric' })}
                    icon={<Calendar className="size-4" />}
                  />
                  <DetailRow label="Sex" value={patient.sex ?? '—'} icon={<Users className="size-4" />} />
                  <DetailRow label="Address" value={patient.address ?? '—'} icon={<MapPin className="size-4" />} />
                </dl>
              </CardContent>
            </Card>

            <div className="space-y-4">
              <Card className={LIQUID_GLASS_CARD}>
                <CardHeader className="pb-2">
                  <div className="flex items-center gap-3">
                    <div className={GLASS_ICON_CIRCLE}>
                      <Phone className="size-4 text-[var(--doctor-accent-text,#2563EB)]" />
                    </div>
                    <div>
                      <CardTitle className="text-base">Contact information</CardTitle>
                      <CardDescription>Phones and guardians used for booking and SMS.</CardDescription>
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="space-y-2.5">
                  {patient.contacts.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-white/60 bg-white/30 px-4 py-3 text-sm text-muted-foreground dark:border-white/15 dark:bg-slate-800/25">
                      No phone on file.
                      {patient.contactExceptionReason
                        ? ` Exception: ${patient.contactExceptionReason}`
                        : ''}
                    </div>
                  ) : (
                    patient.contacts.map((c) => (
                      <div
                        key={c.id}
                        className="rounded-2xl border border-white/60 bg-white/40 px-4 py-3 backdrop-blur-sm dark:border-white/10 dark:bg-slate-800/35"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <Badge
                              tone={c.isPrimary ? 'active' : 'default'}
                              className="gap-1.5 rounded-full px-2.5 py-0.5"
                            >
                              <Phone className="size-3" />
                              {c.contactType}
                            </Badge>
                            {c.isPrimary ? (
                              <Badge
                                tone="default"
                                className="rounded-full border border-[var(--doctor-accent,#2563EB)]/20 bg-[var(--doctor-accent-soft,rgba(37,99,235,0.12))] px-2.5 py-0.5 text-[var(--doctor-accent-text,#2563EB)]"
                              >
                                Primary
                              </Badge>
                            ) : null}
                          </div>
                          <span className="font-mono text-sm font-semibold text-foreground">
                            {c.displayValue}
                          </span>
                        </div>
                        {c.contactPersonName || c.relationship ? (
                          <p className="mt-1.5 text-xs text-muted-foreground">
                            {c.contactPersonName ?? 'Contact person'}
                            {c.relationship ? ` · ${c.relationship}` : ''}
                          </p>
                        ) : null}
                      </div>
                    ))
                  )}
                </CardContent>
              </Card>

              {!isDoctor ? (
                <Card className={LIQUID_GLASS_CARD}>
                  <CardHeader className="pb-2">
                    <div className="flex items-center gap-3">
                      <div className={GLASS_ICON_CIRCLE}>
                        <FileText className="size-4 text-[var(--doctor-accent-text,#2563EB)]" />
                      </div>
                      <div>
                        <CardTitle className="text-base">Administrative details</CardTitle>
                        <CardDescription>System and record management information.</CardDescription>
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent>
                    <dl className="grid gap-y-2 sm:grid-cols-2 sm:divide-x sm:divide-border">
                      <div className="flex items-center gap-2.5 sm:pr-4">
                        <Calendar className="size-4 shrink-0 text-muted-foreground" />
                        <div className="min-w-0">
                          <dt className="text-xs text-muted-foreground">Registered on</dt>
                          <dd className="text-sm font-medium text-foreground">
                            {formatRegisteredDate(patient.createdAt)}
                          </dd>
                        </div>
                      </div>
                      <div className="flex items-center gap-2.5 sm:pl-4">
                        <Clock className="size-4 shrink-0 text-muted-foreground" />
                        <div className="min-w-0">
                          <dt className="text-xs text-muted-foreground">Last updated</dt>
                          <dd className="text-sm font-medium text-foreground">
                            {formatRegisteredDate(patient.updatedAt)}
                          </dd>
                        </div>
                      </div>
                    </dl>
                    {patient.deactivationReason ? (
                      <div className="mt-2.5 border-t border-border pt-2.5">
                        <DetailRow
                          label="Deactivation"
                          icon={<Ban className="size-4 text-destructive" />}
                          value={<span className="text-destructive">{patient.deactivationReason}</span>}
                        />
                      </div>
                    ) : null}
                  </CardContent>
                </Card>
              ) : null}
            </div>
          </div>

          {!isDoctor ? (
            <Card className={LIQUID_GLASS_CARD}>
              <CardHeader className="pb-2">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className={GLASS_ICON_CIRCLE}>
                      <Users className="size-4 text-[var(--doctor-accent-text,#2563EB)]" />
                    </div>
                    <div>
                      <CardTitle className="text-base">Related patients</CardTitle>
                      <CardDescription>
                        Other patient records linked by the same phone number or guardian contact.
                      </CardDescription>
                    </div>
                  </div>
                  <Badge tone={related.length > 0 ? 'pending' : 'default'} className="gap-1.5 rounded-full">
                    <Link2 className="size-3" />
                    {related.length} linked
                  </Badge>
                </div>
              </CardHeader>
              <CardContent>
                {related.length === 0 ? (
                  <div className="flex items-center gap-3 rounded-xl border border-dashed border-border bg-muted/20 px-4 py-3">
                    <Link2 className="size-4 shrink-0 text-muted-foreground" />
                    <div className="text-xs">
                      <span className="font-medium text-foreground">No shared-contact relationships</span>
                      <span className="text-muted-foreground">
                        {' '}— When another patient uses the same mobile or guardian number, they will appear here.
                      </span>
                    </div>
                  </div>
                ) : (
                  <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                    {related.map((item) => (
                      <Link
                        key={`${item.id}-${item.sharedContact.normalizedValue}`}
                        to={`/patients/${item.id}`}
                        className="rounded-xl border border-border bg-card p-3.5 transition-colors hover:border-primary/40 hover:bg-muted/30"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex min-w-0 items-center gap-2.5">
                            <PatientAvatar
                              patientId={item.id}
                              displayName={item.preferredName || item.fullName}
                              size="default"
                            />
                            <div className="min-w-0">
                              <p className="truncate font-semibold text-foreground">
                                {item.preferredName || item.fullName}
                              </p>
                              <p className="font-mono text-[11px] text-muted-foreground">
                                {item.patientNumber}
                              </p>
                            </div>
                          </div>
                          <Badge tone={statusTone(item.status)}>{item.status}</Badge>
                        </div>
                        <div className="mt-2.5 space-y-1 text-xs">
                          <p className="font-medium text-primary">{item.relationshipLabel}</p>
                          <p className="text-muted-foreground">
                            Shared {item.sharedContact.contactType.toLowerCase()}:{' '}
                            <span className="font-mono text-foreground">
                              {item.sharedContact.displayValue}
                            </span>
                          </p>
                          {item.contactPersonName ? (
                            <p className="text-muted-foreground">Contact person: {item.contactPersonName}</p>
                          ) : null}
                          <p className="text-muted-foreground">
                            Age:{' '}
                            {displayPatientAge({
                              dateOfBirth: item.dateOfBirth,
                              approximateAgeYears: item.approximateAgeYears,
                              ageRecordedOn: null,
                            })}
                          </p>
                        </div>
                      </Link>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          ) : null}
        </TabsContent>

        {/* TAB 2: VISITS & APPOINTMENTS */}
        <TabsContent value="visits">
          <Card>
            <CardHeader className="flex flex-col gap-3 pb-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle className="text-base">Appointment & Visit History</CardTitle>
                <CardDescription>All clinical sessions and queue tokens for this patient.</CardDescription>
              </div>
              <div className="flex flex-wrap gap-1 rounded-lg bg-muted/60 p-1">
                {(
                  [
                    { key: 'ALL', label: 'All' },
                    { key: 'CONFIRMED', label: 'Upcoming' },
                    { key: 'COMPLETED', label: 'Completed' },
                    { key: 'CANCELLED', label: 'Cancelled' },
                    { key: 'RESCHEDULED', label: 'Rescheduled' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => setVisitStatusFilter(opt.key)}
                    className={
                      visitStatusFilter === opt.key
                        ? 'rounded-md bg-background px-2.5 py-1 text-xs font-medium text-foreground shadow-xs'
                        : 'rounded-md px-2.5 py-1 text-xs font-medium text-muted-foreground hover:text-foreground'
                    }
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </CardHeader>
            <CardContent className="px-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Queue #</TableHead>
                    <TableHead>Ref</TableHead>
                    <TableHead>Date / Time</TableHead>
                    <TableHead>Attending Doctor</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredAppointments.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={5} className="py-8 text-center text-muted-foreground">
                        {appointments.length === 0
                          ? 'No appointments recorded for this patient yet.'
                          : 'No appointments match the selected filter.'}
                      </TableCell>
                    </TableRow>
                  ) : (
                    filteredAppointments.map((appt) => (
                      <TableRow key={appt.id}>
                        <TableCell className="font-semibold text-foreground">
                          {appt.queueDisplay || String(appt.queueNumber).padStart(3, '0')}
                        </TableCell>
                        <TableCell className="font-mono text-xs">
                          <Link to={`/appointments/${appt.id}`} className="text-primary hover:underline">
                            {appt.bookingReference}
                          </Link>
                        </TableCell>
                        <TableCell>
                          <span className="block font-medium text-foreground">
                            {appt.localDate ? formatSessionDate(appt.localDate) : '—'}
                          </span>
                          {appt.startAt ? (
                            <span className="block text-xs text-muted-foreground">
                              {formatSessionTime(appt.startAt)}
                              {appt.endAt ? ` – ${formatSessionTime(appt.endAt)}` : ''}
                            </span>
                          ) : null}
                        </TableCell>
                        <TableCell>
                          <span className="font-medium text-foreground">{appt.doctorDisplayName || '—'}</span>
                        </TableCell>
                        <TableCell>
                          <Badge tone={appointmentDisplayStatusTone(appt)}>
                            {appointmentDisplayStatus(appt)}
                          </Badge>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 3: MEDICAL HISTORY */}
        <TabsContent value="medical" className="space-y-4">
          {clinical?.allergies.items && clinical.allergies.items.length > 0 ? (
            <Card className="border-amber-200 bg-amber-50/50 dark:border-amber-500/30 dark:bg-amber-500/5">
              <CardContent className="flex flex-col gap-3 py-3.5 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-3">
                  <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-700 dark:text-amber-300">
                    <ShieldAlert className="size-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold text-foreground">Recorded Allergies</h3>
                    <p className="text-xs text-muted-foreground">Known drug or food allergies for this patient.</p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  {clinical.allergies.items.map((item, idx) => (
                    <div
                      key={idx}
                      className="rounded-md border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200"
                    >
                      <strong>{item.substance}</strong>: {item.reaction ?? 'Reaction unspecified'}
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          ) : null}

          {/* 4 Summary Stat Cards */}
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <Card className={LIQUID_GLASS_CARD}>
              <CardContent className="flex items-center gap-3.5 py-4">
                <div className={GLASS_ICON_CIRCLE}>
                  <Calendar className="size-4 text-[var(--doctor-accent-text,#2563EB)]" />
                </div>
                <div>
                  <p className="text-xs font-medium text-muted-foreground">Clinical Consultations</p>
                  <div className="flex items-baseline gap-1.5">
                    <p className="text-xl font-bold text-foreground tabular-nums">{medicalStats.totalVisits}</p>
                    {!isDoctor && appointments.length > medicalStats.totalVisits ? (
                      <span className="text-xs text-muted-foreground">
                        of {appointments.length} visits
                      </span>
                    ) : null}
                  </div>
                </div>
              </CardContent>
            </Card>
            <Card className={LIQUID_GLASS_CARD}>
              <CardContent className="flex items-center gap-3.5 py-4">
                <div className={GLASS_ICON_CIRCLE}>
                  <Pill className="size-4 text-emerald-600 dark:text-emerald-300" />
                </div>
                <div>
                  <p className="text-xs font-medium text-muted-foreground">Prescriptions</p>
                  <p className="text-xl font-bold text-foreground tabular-nums">{medicalStats.prescriptions}</p>
                </div>
              </CardContent>
            </Card>
            <Card className={LIQUID_GLASS_CARD}>
              <CardContent className="flex items-center gap-3.5 py-4">
                <div className={GLASS_ICON_CIRCLE}>
                  <FileText className="size-4 text-violet-600 dark:text-violet-300" />
                </div>
                <div>
                  <p className="text-xs font-medium text-muted-foreground">With Clinical Notes</p>
                  <p className="text-xl font-bold text-foreground tabular-nums">{medicalStats.withNotes}</p>
                </div>
              </CardContent>
            </Card>
            <Card className={LIQUID_GLASS_CARD}>
              <CardContent className="flex items-center gap-3.5 py-4">
                <div className={GLASS_ICON_CIRCLE}>
                  <ShieldAlert className="size-4 text-amber-600 dark:text-amber-300" />
                </div>
                <div>
                  <p className="text-xs font-medium text-muted-foreground">Allergies</p>
                  <p className="text-base font-bold text-amber-700 dark:text-amber-300">
                    {clinical?.allergies.items && clinical.allergies.items.length > 0
                      ? `${clinical.allergies.items.length} Recorded`
                      : clinical?.allergies.status === 'NO_KNOWN_ALLERGIES'
                        ? 'None Known'
                        : 'Unknown'}
                  </p>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Master-Detail Visit History */}
          <div className="grid gap-4 lg:grid-cols-[340px_minmax(0,1fr)] xl:grid-cols-[360px_minmax(0,1fr)]">
            {/* Left Sidebar: Visit History List */}
            <Card className={`flex flex-col ${LIQUID_GLASS_CARD}`}>
              <CardHeader className="pb-3">
                <CardTitle className="text-base">Visit History</CardTitle>
                <CardDescription>All consultation records for this patient.</CardDescription>
                <div className="mt-2 space-y-2">
                  <div className="relative">
                    <Search className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      value={medSearch}
                      onChange={(e) => setMedSearch(e.target.value)}
                      placeholder="Search by queue #, notes, or ref..."
                      className="h-9 rounded-full border-white/75 bg-white/65 pl-9 text-xs backdrop-blur-sm dark:border-white/12 dark:bg-white/[0.06]"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <Select
                      value={medTimeFilter}
                      onValueChange={(v) => setMedTimeFilter(v as 'ALL' | '30D' | '6M')}
                    >
                      <SelectTrigger
                        aria-label="Filter by time"
                        className="h-9 w-full cursor-pointer rounded-full border-white/75 bg-white/65 px-3 text-xs backdrop-blur-sm dark:border-white/12 dark:bg-white/[0.06]"
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent className="rounded-2xl">
                        <SelectItem value="ALL">All Time</SelectItem>
                        <SelectItem value="30D">Last 30 Days</SelectItem>
                        <SelectItem value="6M">Last 6 Months</SelectItem>
                      </SelectContent>
                    </Select>

                    <Select value={medDoctorFilter} onValueChange={setMedDoctorFilter}>
                      <SelectTrigger
                        aria-label="Filter by doctor"
                        className="h-9 w-full cursor-pointer rounded-full border-white/75 bg-white/65 px-3 text-xs backdrop-blur-sm dark:border-white/12 dark:bg-white/[0.06]"
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent className="rounded-2xl">
                        <SelectItem value="ALL">All Doctors</SelectItem>
                        {medicalStats.doctors.map((doc) => (
                          <SelectItem key={doc} value={doc}>
                            {doc}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="flex flex-1 flex-col justify-between space-y-4">
                {pagedEncountersByDate.length === 0 ? (
                  <p className="py-8 text-center text-sm text-muted-foreground">
                    {clinical?.encounters?.length
                      ? 'No consultations match your filters.'
                      : 'No consultations recorded for this patient yet.'}
                  </p>
                ) : (
                  <div className="space-y-4">
                    {pagedEncountersByDate.map((day) => (
                      <div key={day.date} className="space-y-2">
                        <div className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
                          <Calendar className="size-3.5 text-primary" />
                          <span>{formatSessionDate(day.date)}</span>
                        </div>
                        <div className="space-y-2">
                          {day.encounters.map((enc) => {
                            const isSelected = selectedEncounter?.id === enc.id;
                            return (
                              <button
                                key={enc.id}
                                type="button"
                                onClick={() => {
                                  setSelectedEncounterId(enc.id);
                                  setMedDetailTab('details');
                                }}
                                className={
                                  isSelected
                                    ? 'flex w-full cursor-pointer items-center gap-3 rounded-2xl border border-[var(--doctor-accent,#2563EB)]/45 px-3 py-2.5 text-left backdrop-blur-md transition-colors'
                                    : `${LIQUID_GLASS_SUBCARD} flex w-full cursor-pointer items-center gap-3 px-3 py-2.5 text-left`
                                }
                                style={
                                  isSelected
                                    ? { backgroundColor: 'var(--doctor-accent-soft, rgba(59, 130, 246, 0.09))' }
                                    : undefined
                                }
                              >
                                <div className={GLASS_ICON_CIRCLE}>
                                  <Calendar className="size-4 text-[var(--doctor-accent-text,#2563EB)]" />
                                </div>
                                <div className="min-w-0 flex-1">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <span className="text-sm font-semibold text-foreground">
                                      Queue {enc.queue_display || String(enc.queue_number).padStart(3, '0')}
                                    </span>
                                    <Badge tone={statusTone(enc.status)}>{enc.status}</Badge>
                                    {enc.prescription ? (
                                      <Badge tone={enc.prescription.status === 'SIGNED' ? 'active' : 'pending'}>
                                        Rx {enc.prescription.status}
                                      </Badge>
                                    ) : null}
                                  </div>
                                  <p className="mt-0.5 truncate text-xs text-muted-foreground">
                                    {enc.doctor_name}
                                    {enc.doctor_specialization ? ` · ${enc.doctor_specialization}` : ''}
                                    {enc.session_start_at
                                      ? ` · ${formatSessionTime(enc.session_start_at)} – ${formatSessionTime(enc.session_end_at)}`
                                      : ''}
                                  </p>
                                </div>
                                <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {medTotalPages > 1 ? (
                  <div className="flex items-center justify-center gap-1 border-t border-border pt-3">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="size-8 p-0"
                      disabled={safeMedPage <= 1}
                      onClick={() => setMedPage((p) => Math.max(1, p - 1))}
                    >
                      <ChevronLeft className="size-4" />
                    </Button>
                    {Array.from({ length: medTotalPages }, (_, i) => i + 1).map((pageNum) => (
                      <Button
                        key={pageNum}
                        type="button"
                        size="sm"
                        variant={safeMedPage === pageNum ? 'default' : 'outline'}
                        className="size-8 p-0 text-xs"
                        onClick={() => setMedPage(pageNum)}
                      >
                        {pageNum}
                      </Button>
                    ))}
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="size-8 p-0"
                      disabled={safeMedPage >= medTotalPages}
                      onClick={() => setMedPage((p) => Math.min(medTotalPages, p + 1))}
                    >
                      <ChevronRight className="size-4" />
                    </Button>
                  </div>
                ) : null}
              </CardContent>
            </Card>

            {/* Right Panel: Selected Encounter Details */}
            <Card className={LIQUID_GLASS_CARD}>
              {!selectedEncounter ? (
                <CardContent className="flex min-h-[340px] flex-col items-center justify-center py-12 text-center">
                  <Stethoscope className="size-8 text-muted-foreground/60" />
                  <p className="mt-3 text-sm font-medium text-foreground">No consultation selected</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Select a visit from the left panel to review vitals, clinical notes, and prescriptions.
                  </p>
                </CardContent>
              ) : (
                <>
                  <CardHeader className="space-y-3 pb-0">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="flex items-start gap-3">
                        <div className={GLASS_ICON_CIRCLE}>
                          <Calendar className="size-4 text-[var(--doctor-accent-text,#2563EB)]" />
                        </div>
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <CardTitle className="text-base">
                              Queue{' '}
                              {selectedEncounter.queue_display ||
                                String(selectedEncounter.queue_number).padStart(3, '0')}
                            </CardTitle>
                            <Badge tone={statusTone(selectedEncounter.status)}>
                              {selectedEncounter.status}
                            </Badge>
                            {selectedEncounter.prescription ? (
                              <Badge
                                tone={selectedEncounter.prescription.status === 'SIGNED' ? 'active' : 'pending'}
                              >
                                Rx {selectedEncounter.prescription.status}
                              </Badge>
                            ) : null}
                          </div>
                          <CardDescription className="mt-0.5">
                            {selectedEncounter.booking_reference} ·{' '}
                            {selectedEncounter.chief_complaint || 'No chief complaint recorded'}
                          </CardDescription>
                        </div>
                      </div>
                      <span className="text-xs text-muted-foreground">
                        {selectedEncounter.signed_at
                          ? new Date(selectedEncounter.signed_at).toLocaleString()
                          : new Date(selectedEncounter.created_at).toLocaleString()}
                      </span>
                    </div>

                    <div className="flex flex-wrap gap-2 text-xs">
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--doctor-accent,#2563EB)] px-3 py-1 font-medium text-[var(--doctor-accent-fg,#FFFFFF)] shadow-2xs">
                        <User className="size-3.5" /> Doctor: {selectedEncounter.doctor_name}
                      </span>
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--doctor-accent,#2563EB)] px-3 py-1 font-medium text-[var(--doctor-accent-fg,#FFFFFF)] shadow-2xs">
                        <Clock className="size-3.5" /> Session:{' '}
                        {selectedEncounter.doctor_specialization
                          ? `${selectedEncounter.doctor_specialization} `
                          : ''}
                        ({formatSessionTime(selectedEncounter.session_start_at)} –{' '}
                        {formatSessionTime(selectedEncounter.session_end_at)})
                      </span>
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--doctor-accent,#2563EB)] px-3 py-1 font-medium text-[var(--doctor-accent-fg,#FFFFFF)] shadow-2xs">
                        <Calendar className="size-3.5" /> Appointment: {selectedEncounter.appointment_status}
                      </span>
                    </div>

                    {/* Sub-tabs */}
                    <div className="flex flex-wrap gap-2 border-b border-border/60 pb-2.5 pt-1">
                      <button
                        type="button"
                        onClick={() => setMedDetailTab('details')}
                        className={
                          medDetailTab === 'details'
                            ? 'cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-semibold text-[var(--doctor-accent,#1D4ED8)]'
                            : 'cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-medium text-muted-foreground hover:bg-white/60 hover:text-foreground dark:hover:bg-white/[0.06]'
                        }
                        style={
                          medDetailTab === 'details'
                            ? { backgroundColor: 'var(--doctor-accent-soft, rgba(37, 99, 235, 0.12))' }
                            : undefined
                        }
                      >
                        Consultation Details
                      </button>
                      <button
                        type="button"
                        onClick={() => setMedDetailTab('addenda')}
                        className={
                          medDetailTab === 'addenda'
                            ? 'cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-semibold text-[var(--doctor-accent,#1D4ED8)]'
                            : 'cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-medium text-muted-foreground hover:bg-white/60 hover:text-foreground dark:hover:bg-white/[0.06]'
                        }
                        style={
                          medDetailTab === 'addenda'
                            ? { backgroundColor: 'var(--doctor-accent-soft, rgba(37, 99, 235, 0.12))' }
                            : undefined
                        }
                      >
                        Follow-up Notes ({selectedEncounter.addenda?.length ?? 0})
                      </button>
                      <button
                        type="button"
                        onClick={() => setMedDetailTab('background')}
                        className={
                          medDetailTab === 'background'
                            ? 'cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-semibold text-[var(--doctor-accent,#1D4ED8)]'
                            : 'cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-medium text-muted-foreground hover:bg-white/60 hover:text-foreground dark:hover:bg-white/[0.06]'
                        }
                        style={
                          medDetailTab === 'background'
                            ? { backgroundColor: 'var(--doctor-accent-soft, rgba(37, 99, 235, 0.12))' }
                            : undefined
                        }
                      >
                        Background Notes ({clinical?.history?.length ?? 0})
                      </button>
                    </div>
                  </CardHeader>

                  <CardContent className="space-y-4 pt-4">
                    {medDetailTab === 'details' ? (
                      <>
                        {selectedEncounter.latest_vitals ? (
                          <div className="space-y-2">
                            <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                              <HeartPulse className="size-4 text-primary" />
                              <span>Latest Vitals</span>
                            </div>
                            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                              <div className="rounded-xl border border-sky-200/70 bg-sky-50/70 px-3 py-2.5 dark:border-sky-500/20 dark:bg-sky-500/10">
                                <p className="flex items-center gap-1 text-[11px] font-medium text-sky-700 dark:text-sky-300">
                                  <HeartPulse className="size-3.5" /> BP
                                </p>
                                <p className="mt-1 text-base font-bold text-foreground">
                                  {selectedEncounter.latest_vitals.systolic_mmhg ?? '—'}/
                                  {selectedEncounter.latest_vitals.diastolic_mmhg ?? '—'}
                                </p>
                                <p className="text-[10px] text-muted-foreground">mmHg</p>
                              </div>
                              <div className="rounded-xl border border-rose-200/70 bg-rose-50/70 px-3 py-2.5 dark:border-rose-500/20 dark:bg-rose-500/10">
                                <p className="flex items-center gap-1 text-[11px] font-medium text-rose-700 dark:text-rose-300">
                                  <Heart className="size-3.5" /> Pulse
                                </p>
                                <p className="mt-1 text-base font-bold text-foreground">
                                  {selectedEncounter.latest_vitals.pulse_bpm ?? '—'}
                                </p>
                                <p className="text-[10px] text-muted-foreground">bpm</p>
                              </div>
                              <div className="rounded-xl border border-indigo-200/70 bg-indigo-50/70 px-3 py-2.5 dark:border-indigo-500/20 dark:bg-indigo-500/10">
                                <p className="flex items-center gap-1 text-[11px] font-medium text-indigo-700 dark:text-indigo-300">
                                  <Thermometer className="size-3.5" /> Temp
                                </p>
                                <p className="mt-1 text-base font-bold text-foreground">
                                  {selectedEncounter.latest_vitals.temperature_c ?? '—'}
                                </p>
                                <p className="text-[10px] text-muted-foreground">°C</p>
                              </div>
                              <div className="rounded-xl border border-emerald-200/70 bg-emerald-50/70 px-3 py-2.5 dark:border-emerald-500/20 dark:bg-emerald-500/10">
                                <p className="flex items-center gap-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                                  <Clock className="size-3.5" /> Recorded
                                </p>
                                <p className="mt-1 text-xs font-semibold text-foreground">
                                  {new Date(selectedEncounter.latest_vitals.recorded_at).toLocaleString([], {
                                    month: 'short',
                                    day: 'numeric',
                                    hour: '2-digit',
                                    minute: '2-digit',
                                  })}
                                </p>
                              </div>
                            </div>
                          </div>
                        ) : null}

                        {(selectedEncounter.chief_complaint ||
                          selectedEncounter.history_present_illness ||
                          selectedEncounter.examination_findings ||
                          selectedEncounter.assessment ||
                          selectedEncounter.treatment_plan ||
                          selectedEncounter.follow_up_instructions) ? (
                          <div className="space-y-2">
                            <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                              <FileText className="size-4 text-primary" />
                              <span>Clinical Notes &amp; Consultation Narrative</span>
                            </div>
                            <div className="grid gap-2.5 md:grid-cols-2">
                              {noteField('Chief complaint', selectedEncounter.chief_complaint)}
                              {noteField('History of present illness', selectedEncounter.history_present_illness)}
                              {noteField('Examination findings', selectedEncounter.examination_findings)}
                              {noteField('Assessment / diagnosis', selectedEncounter.assessment)}
                              {noteField('Treatment plan', selectedEncounter.treatment_plan)}
                              {noteField('Follow-up', selectedEncounter.follow_up_instructions)}
                            </div>
                          </div>
                        ) : (
                          <div className="rounded-2xl border border-dashed border-border/70 bg-white/40 px-4 py-5 text-center text-sm text-muted-foreground dark:bg-white/[0.03]">
                            No clinical notes were recorded for this visit.
                          </div>
                        )}

                        {selectedEncounter.prescription?.status === 'SIGNED' &&
                        selectedEncounter.prescription.items?.length ? (
                          <div className="rounded-xl border border-border bg-card p-3.5">
                            <div className="flex items-center justify-between gap-2 pb-2">
                              <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                                <Pill className="size-4 text-primary" />
                                <span>Prescription</span>
                              </div>
                              <Badge tone="active">Signed</Badge>
                            </div>
                            <div className="divide-y divide-border">
                              <div className="grid grid-cols-4 gap-2 py-1.5 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                                <span>Medicine</span>
                                <span>Dose</span>
                                <span>Frequency</span>
                                <span>Instructions</span>
                              </div>
                              {selectedEncounter.prescription.items.map((item, itemIndex) => (
                                <div
                                  key={`${item.medicine_name}-${itemIndex}`}
                                  className="grid grid-cols-4 gap-2 py-2 text-xs sm:text-sm"
                                >
                                  <p className="font-medium text-foreground">{item.medicine_name}</p>
                                  <p className="text-muted-foreground">{item.dose}</p>
                                  <p className="text-muted-foreground">{item.frequency}</p>
                                  <p className="text-muted-foreground">{item.instructions || '—'}</p>
                                </div>
                              ))}
                            </div>
                            {selectedEncounter.prescription.clinical_instructions ? (
                              <p className="mt-2 rounded-lg bg-muted/40 px-3 py-2 whitespace-pre-wrap text-xs text-muted-foreground sm:text-sm">
                                <span className="font-medium text-foreground">Additional notes:</span>{' '}
                                {selectedEncounter.prescription.clinical_instructions}
                              </p>
                            ) : null}
                          </div>
                        ) : null}
                      </>
                    ) : null}

                    {medDetailTab === 'addenda' ? (
                      selectedEncounter.addenda && selectedEncounter.addenda.length > 0 ? (
                        <div className="divide-y divide-border rounded-xl border border-border px-3.5 py-2">
                          {selectedEncounter.addenda.map((ad) => (
                            <div key={ad.id} className="py-2.5">
                              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                                <span className="font-semibold text-foreground">{ad.reason}</span>
                                <span>{new Date(ad.created_at).toLocaleString()}</span>
                              </div>
                              <p className="mt-1 whitespace-pre-wrap text-sm text-foreground">{ad.body}</p>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div className="rounded-lg border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
                          No follow-up notes recorded for this visit.
                        </div>
                      )
                    ) : null}

                    {medDetailTab === 'background' ? (
                      clinical?.history && clinical.history.length > 0 ? (
                        <div className="space-y-2.5">
                          {clinical.history.map((item) => (
                            <div key={item.id} className="rounded-xl border border-border px-3.5 py-2.5 text-sm">
                              <div className="flex items-center justify-between gap-2">
                                <Badge tone="default">{item.category}</Badge>
                                <span className="text-xs text-muted-foreground">
                                  {new Date(item.created_at).toLocaleDateString()}
                                </span>
                              </div>
                              <p className="mt-1.5 text-foreground">{item.summary}</p>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div className="rounded-lg border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
                          No background medical notes recorded for this patient.
                        </div>
                      )
                    ) : null}

                    <div className="flex flex-wrap justify-end gap-2 border-t border-border pt-3">
                      {user?.role === 'clinic_doctor' &&
                      (selectedEncounter.status === 'SIGNED' || selectedEncounter.status === 'DRAFT') ? (
                        <Button
                          asChild
                          size="sm"
                          variant="outline"
                          className="h-9 cursor-pointer rounded-full border-white/80 bg-white/75 px-4 text-xs font-medium backdrop-blur-md hover:bg-white/95 dark:border-white/15 dark:bg-white/[0.08]"
                        >
                          <Link to={`/consultations/${selectedEncounter.id}`}>
                            <Eye className="mr-1.5 size-3.5" />
                            Open consultation
                          </Link>
                        </Button>
                      ) : null}
                      {selectedEncounter.prescription?.status === 'SIGNED' ? (
                        <Button
                          type="button"
                          size="sm"
                          className="h-9 cursor-pointer rounded-full bg-[var(--doctor-accent,#2563EB)] px-4 text-xs font-semibold text-[var(--doctor-accent-fg,#FFFFFF)]! shadow-sm hover:bg-[var(--doctor-accent-hover,#1D4ED8)]"
                          onClick={() =>
                            void openProtectedDocument(
                              `/clinic/prescriptions/${selectedEncounter.prescription!.id}/print`,
                              { autoPrint: true },
                            ).catch((err) => {
                              const message =
                                err instanceof ApiError
                                  ? err.message
                                  : err instanceof Error
                                    ? err.message
                                    : 'Unable to open prescription';
                              setError(message);
                              notify.error(message);
                            })
                          }
                        >
                          <Printer className="mr-1.5 size-3.5" />
                          Print prescription PDF
                        </Button>
                      ) : null}
                    </div>
                  </CardContent>
                </>
              )}
            </Card>
          </div>
        </TabsContent>

        {/* TAB: LAB HISTORY */}
        <TabsContent value="lab">
          <Card className={LIQUID_GLASS_CARD}>
            <CardHeader className="pb-3">
              <div className="flex items-center gap-2.5">
                <div className={GLASS_ICON_CIRCLE}>
                  <FlaskConical className="size-4 text-violet-600 dark:text-violet-400" />
                </div>
                <div>
                  <CardTitle className="text-base">Lab Services History</CardTitle>
                  <CardDescription>
                    In-house laboratory tests performed and billed for this patient.
                  </CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent className="px-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Order No.</TableHead>
                    <TableHead>Lab Test</TableHead>
                    <TableHead>Invoice #</TableHead>
                    <TableHead className="text-right">Price (LKR)</TableHead>
                    <TableHead>Date</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {labOrders.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={6} className="py-8 text-center text-muted-foreground">
                        No lab services recorded for this patient yet.
                      </TableCell>
                    </TableRow>
                  ) : (
                    labOrders.map((lo) => (
                      <TableRow key={lo.id} className="border-border/50 transition-colors hover:bg-white/50 dark:hover:bg-white/[0.04]">
                        <TableCell className="font-mono text-xs">{lo.orderNumber}</TableCell>
                        <TableCell>
                          <div className="font-medium text-foreground">{lo.serviceName}</div>
                          <div className="font-mono text-[11px] text-muted-foreground">
                            {lo.serviceCode}
                          </div>
                        </TableCell>
                        <TableCell className="font-mono text-xs">
                          {lo.invoiceId ? (
                            <Link to={`/billing/invoices/${lo.invoiceId}`} className="hover:underline">
                              {lo.invoiceNumber ?? 'Invoice'}
                            </Link>
                          ) : (
                            lo.invoiceNumber || '—'
                          )}
                        </TableCell>
                        <TableCell className="text-right font-mono">{lo.sellingPrice}</TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {new Date(lo.orderedAt).toLocaleString('en-LK', {
                            year: 'numeric',
                            month: 'short',
                            day: '2-digit',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </TableCell>
                        <TableCell>
                          <Badge tone="active">{lo.status}</Badge>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 4: BILLING & INVOICES */}
        <TabsContent value="billing">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Invoices &amp; Settlement Registry</CardTitle>
              <CardDescription>Past invoices, payments received, and outstanding balances.</CardDescription>
            </CardHeader>
            <CardContent className="px-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Invoice #</TableHead>
                    <TableHead>Total (LKR)</TableHead>
                    <TableHead>Paid (LKR)</TableHead>
                    <TableHead>Balance (LKR)</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {invoices.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={6} className="py-8 text-center text-muted-foreground">
                        No billing invoices created for this patient yet.
                      </TableCell>
                    </TableRow>
                  ) : (
                    invoices.map((inv) => (
                      <TableRow key={inv.id}>
                        <TableCell className="font-medium text-foreground">
                          <Link to={`/billing/invoices/${inv.id}`} className="hover:underline">
                            {inv.invoiceNumber ?? 'Draft invoice'}
                          </Link>
                        </TableCell>
                        <TableCell>{inv.invoiceTotal}</TableCell>
                        <TableCell>{inv.paid}</TableCell>
                        <TableCell className={inv.balance !== '0.00' ? 'font-semibold text-amber-700' : ''}>
                          {inv.balance}
                        </TableCell>
                        <TableCell>
                          <Badge tone={statusTone(inv.status === 'ISSUED' ? inv.settlement : inv.status)}>
                            {inv.status === 'ISSUED' ? inv.settlement : inv.status}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <PrintDocumentButton
                            path={`/clinic/invoices/${inv.id}/print`}
                            label="Print bill"
                            title={`Invoice ${inv.invoiceNumber ?? 'draft'}`}
                            description="Preview this bill on this page, then print or save it as a PDF."
                            className="h-8 text-xs"
                          />
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 5: SMS LOGS */}
        <TabsContent value="sms">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Outbound SMS History</CardTitle>
              <CardDescription>All automated SMS notifications dispatched to this patient.</CardDescription>
            </CardHeader>
            <CardContent className="px-0">
              {sms.length === 0 ? (
                <p className="py-8 text-center text-sm text-muted-foreground">No SMS messages dispatched to this patient yet.</p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Notification Event</TableHead>
                      <TableHead>Recipient</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Dispatched At</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {sms.map((row) => (
                      <TableRow key={row.id}>
                        <TableCell className="font-medium">{row.eventType}</TableCell>
                        <TableCell className="font-mono text-xs">{row.recipientMasked}</TableCell>
                        <TableCell>
                          <Badge tone={statusTone(row.status)}>{row.status}</Badge>
                          {row.errorCategory ? (
                            <span className="block text-xs text-muted-foreground mt-0.5">{row.errorCategory}</span>
                          ) : null}
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {new Date(row.createdAt).toLocaleString()}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 6: AUDIT TRAIL */}
        <TabsContent value="audit">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Security & Compliance Audit Log</CardTitle>
            </CardHeader>
            <CardContent>
              {audit.length === 0 ? (
                <p className="py-4 text-center text-sm text-muted-foreground">No audit entries recorded.</p>
              ) : (
                <ul className="space-y-2 text-xs">
                  {audit.map((item) => (
                    <li key={item.id} className="rounded-md border p-2.5 flex items-center justify-between">
                      <span className="font-medium text-foreground">{item.action}</span>
                      <span className="text-muted-foreground">{new Date(item.createdAt).toLocaleString()}</span>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
      <Dialog
        open={showDeactivate}
        onOpenChange={(open) => {
          if (!busy) {
            setShowDeactivate(open);
            if (!open) setReason('');
          }
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-destructive">Deactivate patient?</DialogTitle>
            <DialogDescription>
              Record ({patient.patientNumber}) will be preserved. Enter a reason.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 py-2">
            <Label htmlFor="deactivate-reason">Reason</Label>
            <Input
              id="deactivate-reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g. Duplicate entry / patient moved away"
              disabled={busy}
            />
          </div>
          <DialogFooter className="gap-2 sm:gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={() => {
                setShowDeactivate(false);
                setReason('');
              }}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={busy || reason.trim().length < 3}
              onClick={() => void onDeactivate()}
            >
              {busy ? 'Deactivating…' : 'Confirm deactivate'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmActionDialog
        open={confirmReactivate}
        onOpenChange={setConfirmReactivate}
        title="Reactivate patient?"
        description="This patient record will be marked active again for appointments and billing."
        confirmLabel="Reactivate"
        busy={busy}
        onConfirm={async () => {
          await onReactivate();
          setConfirmReactivate(false);
        }}
      />

      <AppointmentBookingDialog
        open={showBookAppointment}
        onOpenChange={setShowBookAppointment}
        defaults={{ patientId: patient.id }}
        onBooked={() => void load()}
      />

      <PatientFormDialog
        open={showEditPatient}
        onOpenChange={setShowEditPatient}
        patientId={patient.id}
        onSaved={() => void load()}
      />
    </div>
  );
}
