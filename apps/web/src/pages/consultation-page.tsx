import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Activity, CheckCircle2, ChevronDown, FileText, FlaskConical, History, Pill, Plus, Search, ShieldAlert, Trash2, X } from 'lucide-react';
import { ConfirmActionDialog } from '@/components/confirm-action-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { GLASS_ICON_CIRCLE, LIQUID_GLASS_CARD, LIQUID_GLASS_SUBCARD } from '@/features/dashboard/glass';
import { SearchableSelect } from '@/features/inventory/components/searchable-select';
import type { StockItem } from '@/features/inventory/types';
import type { LabService } from '@/features/lab/types';
import { api, ApiError, openProtectedDocument } from '@/lib/api';
import { notify } from '@/lib/notify';

type Prescription = {
  id: string;
  status: string;
  version: number;
  clinical_instructions?: string | null;
  items?: Array<{
    stock_item_id?: string | null;
    medicine_name: string;
    dose: string;
    frequency: string;
    duration?: string | null;
    quantity?: string | null;
    instructions?: string | null;
  }>;
};

type MedicineRow = {
  key: string;
  stockItemId: string | null;
  medicineName: string;
  dose: string;
  frequency: string;
  duration: string;
  quantity: string;
  instructions: string;
  isOutside: boolean;
};

const DOSE_PRESETS = ['1/2', '1', '2', '5 ml', '10 ml', '1 puff'] as const;
const FREQUENCY_PRESETS = [
  { code: 'OD', label: 'OD (1x/day)', perDay: 1 },
  { code: 'BD', label: 'BD (2x/day)', perDay: 2 },
  { code: 'TDS', label: 'TDS (3x/day)', perDay: 3 },
  { code: 'QDS', label: 'QDS (4x/day)', perDay: 4 },
  { code: 'HS', label: 'HS (Night)', perDay: 1 },
  { code: 'PRN', label: 'PRN', perDay: 0 },
  { code: 'STAT', label: 'STAT', perDay: 0 },
] as const;
const DURATION_PRESETS = [
  { label: '3d', value: '3 days', days: 3 },
  { label: '5d', value: '5 days', days: 5 },
  { label: '7d', value: '7 days', days: 7 },
  { label: '10d', value: '10 days', days: 10 },
  { label: '14d', value: '14 days', days: 14 },
  { label: '1m', value: '1 month', days: 30 },
] as const;
const INSTRUCTION_PRESETS = [
  'After meals',
  'Before meals',
  'With meals',
  'At bedtime',
  'External use',
] as const;

const COMMON_ALLERGENS = [
  'Penicillin',
  'Amoxicillin',
  'NSAIDs / Aspirin',
  'Sulfa',
  'Paracetamol',
  'Cephalosporins',
  'Latex',
  'Seafood',
] as const;

const COMMON_REACTIONS = [
  'Rash / Hives',
  'Itching',
  'Swelling',
  'Breathing difficulty',
  'GI upset',
] as const;

const ALLERGY_SEVERITIES = [
  { value: 'MILD', label: 'Mild' },
  { value: 'MODERATE', label: 'Moderate' },
  { value: 'SEVERE', label: 'Severe' },
] as const;

const CHIEF_COMPLAINT_CHIPS = [
  'Fever',
  'Cough & Cold',
  'Sore Throat',
  'Headache',
  'Body Ache',
  'Gastritis',
  'Diarrhea / Vomiting',
  'UTI Symptoms',
  'Skin Rash',
  'BP / DM Follow-up',
] as const;

const EXAM_FINDINGS_CHIPS = [
  'Alert & oriented',
  'Afebrile',
  'Febrile',
  'Chest clear',
  'CVS S1S2 normal',
  'Abdomen soft & non-tender',
  'Throat congested',
] as const;

const FOLLOW_UP_CHIPS = [
  '3 days',
  '5 days',
  '1 week',
  '2 weeks',
  '1 month',
  'SOS (If needed)',
] as const;

type HybridCondition = {
  id: string;
  name: string;
  icd10Code: string | null;
  category: string | null;
  source: 'catalog' | 'nlm';
};

function appendNoteChip(current: string | null | undefined, chip: string, separator = ', '): string {
  const trimmed = (current ?? '').trim();
  if (!trimmed) return chip;
  if (trimmed.toLowerCase().includes(chip.toLowerCase())) return current ?? trimmed;
  if (trimmed.endsWith(',') || trimmed.endsWith('\n')) return `${trimmed} ${chip}`;
  return `${trimmed}${separator}${chip}`;
}

function calculateMedicineQty(dose: string, frequency: string, duration: string): string {
  const doseMatch = dose.trim().match(/^(\d+(?:\.\d+)?|1\/2)/);
  if (!doseMatch) return '';
  const doseNum = doseMatch[1] === '1/2' ? 0.5 : Number(doseMatch[1]);
  if (!(doseNum > 0)) return '';

  const freqUpper = frequency.trim().toUpperCase();
  const freqPreset = FREQUENCY_PRESETS.find((f) => f.code === freqUpper);
  const perDay =
    freqPreset?.perDay ??
    (freqUpper.includes('TWICE') ? 2 : freqUpper.includes('THRICE') ? 3 : freqUpper.includes('ONCE') ? 1 : 0);
  if (!(perDay > 0)) return freqUpper === 'STAT' ? String(Math.ceil(doseNum)) : '';

  const durLower = duration.trim().toLowerCase();
  const dayMatch = durLower.match(/(\d+)\s*(?:d|day|days)\b/);
  const weekMatch = durLower.match(/(\d+)\s*(?:w|wk|week|weeks)\b/);
  const monthMatch = durLower.match(/(\d+)\s*(?:m|mo|month|months)\b/);
  const days = dayMatch
    ? Number(dayMatch[1])
    : weekMatch
      ? Number(weekMatch[1]) * 7
      : monthMatch
        ? Number(monthMatch[1]) * 30
        : 0;
  if (!(days > 0)) return '';

  return String(Math.max(1, Math.ceil(doseNum * perDay * days)));
}

function blankMedicine(): MedicineRow {
  return {
    key: crypto.randomUUID(),
    stockItemId: null,
    medicineName: '',
    dose: '1',
    frequency: 'BD',
    duration: '5 days',
    quantity: '10',
    instructions: 'After meals',
    isOutside: false,
  };
}

/** Returns a clear message for the first incomplete medicine, or null when all rows are valid. */
function validateMedicines(rows: MedicineRow[]): string | null {
  for (const [index, row] of rows.entries()) {
    const label = rows.length > 1 ? `Medicine ${index + 1}` : 'Medicine';
    if (row.medicineName.trim().length < 2) return `${label}: enter a medicine name (at least 2 characters)`;
    if (!row.dose.trim()) return `${label}: enter the dose`;
    if (!row.frequency.trim()) return `${label}: enter the frequency`;
  }
  return null;
}

type Encounter = {
  id: string;
  status: string;
  version: number;
  patient_id: string;
  chief_complaint: string | null;
  history_present_illness: string | null;
  examination_findings: string | null;
  assessment: string | null;
  treatment_plan: string | null;
  follow_up_instructions: string | null;
  allergies: {
    status: string;
    items: Array<{ id: string; substance: string; reaction: string | null; severity: string | null }>;
  };
  prescription?: Prescription | null;
  vitals?: Array<{
    id: string;
    systolic_mmhg: number | null;
    diastolic_mmhg: number | null;
    pulse_bpm: number | null;
    temperature_c: string | number | null;
  }>;
};

const noteClass =
  'min-h-14 w-full rounded-2xl border border-white/75 bg-white/60 px-3 py-2 text-sm text-foreground backdrop-blur-sm outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-60 dark:border-white/12 dark:bg-white/[0.05]';

function allergyLabel(status: string) {
  if (status === 'NO_KNOWN_ALLERGIES') return 'No known allergies';
  if (status === 'UNKNOWN') return 'Not assessed';
  return status.replaceAll('_', ' ');
}

export function ConsultationPage() {
  const { id } = useParams();
  const [encounter, setEncounter] = useState<Encounter | null>(null);
  const [prescription, setPrescription] = useState<Prescription | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [medicines, setMedicines] = useState<MedicineRow[]>(() => [blankMedicine()]);
  const [rxNotes, setRxNotes] = useState('');
  const [systolic, setSystolic] = useState('');
  const [diastolic, setDiastolic] = useState('');
  const [pulse, setPulse] = useState('');
  const [temperature, setTemperature] = useState('');
  const [vitalsDirty, setVitalsDirty] = useState(false);
  const [allergySubstance, setAllergySubstance] = useState('');
  const [allergyReaction, setAllergyReaction] = useState('');
  const [allergySeverity, setAllergySeverity] = useState('');
  const [showAddAllergy, setShowAddAllergy] = useState(false);
  const [nkdaConfirmOpen, setNkdaConfirmOpen] = useState(false);
  const [labCatalog, setLabCatalog] = useState<LabService[]>([]);
  const [medicineCatalog, setMedicineCatalog] = useState<StockItem[]>([]);
  const [complaintCatalog, setComplaintCatalog] = useState<Array<{ id: string; name: string; category?: string | null }>>([]);
  const [examFindingCatalog, setExamFindingCatalog] = useState<Array<{ id: string; name: string; category?: string | null }>>([]);
  const [labRequests, setLabRequests] = useState<
    Array<{ labServiceId: string; serviceCode: string; name: string; sellingPrice: string; notes: string }>
  >([]);
  const [labQuery, setLabQuery] = useState('');
  const [labDropdownOpen, setLabDropdownOpen] = useState(false);
  const labContainerRef = useRef<HTMLDivElement>(null);
  const [savingLabRequests, setSavingLabRequests] = useState(false);
  const [conditionQuery, setConditionQuery] = useState('');
  const [conditionOptions, setConditionOptions] = useState<HybridCondition[]>([]);
  const [conditionDropdownOpen, setConditionDropdownOpen] = useState(false);
  const [conditionLoading, setConditionLoading] = useState(false);
  const [customNoteFields, setCustomNoteFields] = useState({
    chief: false,
    exam: false,
    assessment: false,
    followUp: false,
  });
  const conditionContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!conditionDropdownOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (conditionContainerRef.current && !conditionContainerRef.current.contains(e.target as Node)) {
        setConditionDropdownOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setConditionDropdownOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [conditionDropdownOpen]);

  useEffect(() => {
    if (!labDropdownOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (labContainerRef.current && !labContainerRef.current.contains(e.target as Node)) {
        setLabDropdownOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLabDropdownOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [labDropdownOpen]);

  const load = async () => {
    if (!id) return;
    const data = await api<Encounter>(`/clinic/encounters/${id}`);
    setEncounter(data);
    if (data.prescription) {
      setPrescription(data.prescription);
      // Reload a saved draft's medicines so they can still be edited before signing.
      if (data.prescription.status === 'DRAFT' && data.prescription.items?.length) {
        setMedicines(
          data.prescription.items.map((item) => ({
            key: crypto.randomUUID(),
            stockItemId: item.stock_item_id ?? null,
            medicineName: item.medicine_name ?? '',
            dose: item.dose ?? '',
            frequency: item.frequency ?? '',
            duration: item.duration ?? '',
            quantity: item.quantity ?? '',
            instructions: item.instructions ?? '',
            isOutside: !item.stock_item_id,
          })),
        );
        setRxNotes(data.prescription.clinical_instructions ?? '');
      }
    }
  };

  useEffect(() => {
    void load().catch((err) => setError(err instanceof ApiError ? err.message : 'Load failed'));
    void api<{ items: LabService[] }>('/clinic/lab/services?activeOnly=true', { toast: false })
      .then((res) => setLabCatalog(res.items ?? []))
      .catch(() => setLabCatalog([]));
    void api<{ items: StockItem[] }>('/clinic/inventory/stock-items?category=MEDICINE&activeOnly=true', {
      toast: false,
    })
      .then((res) => setMedicineCatalog(res.items ?? []))
      .catch(() => setMedicineCatalog([]));
    void api<Array<{ id: string; name: string; category?: string | null }>>('/clinic/catalog/chief-complaints', {
      toast: false,
    })
      .then((res) => setComplaintCatalog(Array.isArray(res) ? res : []))
      .catch(() => setComplaintCatalog([]));
    void api<Array<{ id: string; name: string; category?: string | null }>>('/clinic/catalog/exam-findings', {
      toast: false,
    })
      .then((res) => setExamFindingCatalog(Array.isArray(res) ? res : []))
      .catch(() => setExamFindingCatalog([]));
    if (id) {
      void api<{
        items: Array<{
          labServiceId: string;
          serviceCode: string;
          name: string;
          sellingPrice: string;
          notes: string | null;
        }>;
      }>(`/clinic/lab/encounters/${id}/requests`, { toast: false })
        .then((res) =>
          setLabRequests(
            (res.items ?? []).map((r) => ({
              labServiceId: r.labServiceId,
              serviceCode: r.serviceCode,
              name: r.name,
              sellingPrice: r.sellingPrice,
              notes: r.notes ?? '',
            })),
          ),
        )
        .catch(() => setLabRequests([]));
    }
  }, [id]);

  useEffect(() => {
    let cancelled = false;
    const term = conditionQuery.trim();
    const timer = window.setTimeout(() => {
      setConditionLoading(true);
      const url = term
        ? `/clinic/catalog/conditions?q=${encodeURIComponent(term)}`
        : '/clinic/catalog/conditions';
      void api<HybridCondition[]>(url, { toast: false })
        .then((res) => {
          if (!cancelled) setConditionOptions(Array.isArray(res) ? res : []);
        })
        .catch(() => {
          if (!cancelled) setConditionOptions([]);
        })
        .finally(() => {
          if (!cancelled) setConditionLoading(false);
        });
    }, term ? 250 : 0);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [conditionQuery]);

  if (!encounter) {
    return <p className="text-sm text-muted-foreground">{error ?? 'Loading consultation…'}</p>;
  }

  const locked = encounter.status !== 'DRAFT';
  // A signed prescription is final: shown read-only, never edited or re-created from here.
  const rxLocked = prescription?.status === 'SIGNED';
  const latestVitals = encounter.vitals?.[0];

  const addLabRequestById = (serviceId: string) => {
    if (!serviceId) return;
    if (labRequests.some((r) => r.labServiceId === serviceId)) {
      notify.validation('This lab test is already in the order list.');
      return;
    }
    const svc = labCatalog.find((s) => s.id === serviceId);
    if (!svc) return;
    setLabRequests((prev) => [
      ...prev,
      {
        labServiceId: svc.id,
        serviceCode: svc.serviceCode,
        name: svc.name,
        sellingPrice: svc.sellingPrice,
        notes: '',
      },
    ]);
    setLabQuery('');
    setLabDropdownOpen(false);
  };

  const filteredLabCatalog = labCatalog.filter((s) => {
    const q = labQuery.trim().toLowerCase();
    if (!q) return true;
    return s.name.toLowerCase().includes(q) || s.serviceCode.toLowerCase().includes(q);
  });

  const persistLabRequests = async () => {
    if (!id) return;
    const res = await api<{
      items: Array<{
        labServiceId: string;
        serviceCode: string;
        name: string;
        sellingPrice: string;
        notes: string | null;
      }>;
    }>(`/clinic/lab/encounters/${id}/requests`, {
      method: 'PUT',
      toast: false,
      json: {
        requests: labRequests.map((r) => ({
          labServiceId: r.labServiceId,
          ...(r.notes.trim() ? { notes: r.notes.trim() } : {}),
        })),
      },
    });
    setLabRequests(
      (res.items ?? []).map((r) => ({
        labServiceId: r.labServiceId,
        serviceCode: r.serviceCode,
        name: r.name,
        sellingPrice: r.sellingPrice,
        notes: r.notes ?? '',
      })),
    );
  };

  const saveLabRequests = async () => {
    if (!id) return;
    setSavingLabRequests(true);
    try {
      await persistLabRequests();
      notify.success('Lab test orders saved');
    } catch (err) {
      notify.error(err instanceof ApiError ? err.message : 'Failed to save lab orders');
    } finally {
      setSavingLabRequests(false);
    }
  };

  const setNote = (key: keyof Encounter, value: string) => {
    setEncounter({ ...encounter, [key]: value });
  };

  const hasVitalsInput =
    systolic.trim() !== '' || diastolic.trim() !== '' || pulse.trim() !== '' || temperature.trim() !== '';

  const persistPendingVitals = async () => {
    if (!vitalsDirty || !hasVitalsInput) return;
    await api(`/clinic/encounters/${encounter.id}/vitals`, {
      method: 'POST',
      json: {
        systolicMmhg: systolic === '' ? undefined : Number(systolic),
        diastolicMmhg: diastolic === '' ? undefined : Number(diastolic),
        pulseBpm: pulse === '' ? undefined : Number(pulse),
        temperatureC: temperature === '' ? undefined : Number(temperature),
      },
    });
    setVitalsDirty(false);
  };

  const persistEncounterDraft = async (): Promise<Encounter> => {
    await persistPendingVitals();
    return api<Encounter>(`/clinic/encounters/${encounter.id}/draft`, {
      method: 'POST',
      json: {
        version: encounter.version,
        chiefComplaint: encounter.chief_complaint,
        historyPresentIllness: encounter.history_present_illness,
        examinationFindings: encounter.examination_findings,
        assessment: encounter.assessment,
        treatmentPlan: encounter.treatment_plan,
        followUpInstructions: encounter.follow_up_instructions,
      },
    });
  };

  const persistEncounterSign = async (): Promise<Encounter> => {
    const saved = await persistEncounterDraft();
    // Save any pending lab test orders BEFORE signing so the encounter isn't locked prematurely.
    await persistLabRequests();
    return api<Encounter>(`/clinic/encounters/${encounter.id}/sign`, {
      method: 'POST',
      json: { version: saved.version },
    });
  };

  const saveDraft = async () => {
    setBusy(true);
    setError(null);
    try {
      const saved = await persistEncounterDraft();
      const refreshed = await api<Encounter>(`/clinic/encounters/${encounter.id}`);
      setEncounter({ ...saved, vitals: refreshed.vitals, allergies: refreshed.allergies });
      setMessage('Draft saved');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Save failed');
      await load();
    } finally {
      setBusy(false);
    }
  };

  const signEncounter = async () => {
    const hasPendingMedicines = !rxLocked && medicines.some((row) => row.medicineName.trim() !== '');
    if (hasPendingMedicines) {
      const validationError = validateMedicines(medicines);
      if (validationError) {
        setError(validationError);
        return;
      }
    }
    setBusy(true);
    setError(null);
    try {
      const signed = await persistEncounterSign();
      const refreshed = await api<Encounter>(`/clinic/encounters/${encounter.id}`);
      setEncounter({ ...signed, vitals: refreshed.vitals, allergies: refreshed.allergies });
      if (hasPendingMedicines) {
        const drafted = await persistPrescriptionDraft();
        const signedRx = await api<Prescription>(`/clinic/prescriptions/${drafted.id}/sign`, {
          method: 'POST',
          json: { version: drafted.version },
        });
        setPrescription(signedRx);
        setMessage(
          labRequests.length > 0
            ? 'Consultation, lab orders, and prescription signed. The cashier can now bill this visit from POS.'
            : 'Consultation and prescription signed. The cashier can now bill this visit from POS.',
        );
      } else {
        setMessage(
          labRequests.length > 0
            ? 'Consultation and lab orders signed. The cashier can now bill this visit from POS.'
            : 'Consultation signed',
        );
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Sign failed');
      await load();
    } finally {
      setBusy(false);
    }
  };

  const saveVitals = async () => {
    setBusy(true);
    setError(null);
    try {
      await api(`/clinic/encounters/${encounter.id}/vitals`, {
        method: 'POST',
        json: {
          systolicMmhg: systolic === '' ? undefined : Number(systolic),
          diastolicMmhg: diastolic === '' ? undefined : Number(diastolic),
          pulseBpm: pulse === '' ? undefined : Number(pulse),
          temperatureC: temperature === '' ? undefined : Number(temperature),
        },
      });
      setVitalsDirty(false);
      const refreshed = await api<Encounter>(`/clinic/encounters/${encounter.id}`);
      setEncounter((current) =>
        current
          ? {
              ...current,
              version: refreshed.version,
              vitals: refreshed.vitals,
              allergies: refreshed.allergies,
            }
          : refreshed,
      );
      setMessage('Vitals recorded');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Vitals save failed');
    } finally {
      setBusy(false);
    }
  };

  // Allergy changes only refresh the allergy list. Reloading the whole consultation here would
  // overwrite clinical notes (and prescription rows) the doctor has typed but not saved yet.
  const applyAllergies = (allergies: Encounter['allergies']) => {
    setEncounter((current) => (current ? { ...current, allergies } : current));
  };

  const markNoKnownAllergies = async () => {
    setBusy(true);
    setError(null);
    try {
      const allergies = await api<Encounter['allergies']>(`/clinic/patients/${encounter.patient_id}/allergy-status`, {
        method: 'POST',
        json: { status: 'NO_KNOWN_ALLERGIES' },
      });
      applyAllergies(allergies);
      setMessage('Allergy status updated to no known allergies');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Allergy update failed');
    } finally {
      setBusy(false);
    }
  };

  const addAllergy = async () => {
    const substance = allergySubstance.trim();
    if (substance.length < 2) {
      setError('Enter the allergen (at least 2 characters), e.g. Penicillin');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const allergies = await api<Encounter['allergies']>(`/clinic/allergies`, {
        method: 'POST',
        json: {
          patientId: encounter.patient_id,
          substance,
          reaction: allergyReaction.trim() || undefined,
          severity: allergySeverity || undefined,
        },
      });
      setAllergySubstance('');
      setAllergyReaction('');
      setAllergySeverity('');
      setShowAddAllergy(false);
      applyAllergies(allergies);
      setMessage(`Allergy recorded: ${substance}`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not record allergy');
    } finally {
      setBusy(false);
    }
  };

  const removeAllergy = async (allergyId: string, substance: string) => {
    setBusy(true);
    setError(null);
    try {
      const allergies = await api<Encounter['allergies']>(`/clinic/allergies/${allergyId}/remove`, {
        method: 'POST',
        json: {},
      });
      applyAllergies(allergies);
      setMessage(`Allergy removed: ${substance}`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not remove allergy');
    } finally {
      setBusy(false);
    }
  };

  const updateMedicine = (key: string, patch: Partial<Omit<MedicineRow, 'key'>>) => {
    setMedicines((rows) =>
      rows.map((row) => {
        if (row.key !== key) return row;
        const next = { ...row, ...patch };
        if (
          ('dose' in patch || 'frequency' in patch || 'duration' in patch) &&
          !('quantity' in patch)
        ) {
          const autoQty = calculateMedicineQty(next.dose, next.frequency, next.duration);
          if (autoQty) next.quantity = autoQty;
        }
        return next;
      }),
    );
  };

  const persistPrescriptionDraft = async (): Promise<Prescription> => {
    // Keep editing the same draft; only start a new prescription when there is no draft yet.
    const target =
      prescription && prescription.status === 'DRAFT'
        ? prescription
        : await api<Prescription>(`/clinic/encounters/${encounter.id}/prescriptions`, {
            method: 'POST',
          });
    return api<Prescription>(`/clinic/prescriptions/${target.id}/draft`, {
      method: 'POST',
      json: {
        version: target.version ?? 1,
        clinicalInstructions: rxNotes.trim() || undefined,
        items: medicines.map((row) => ({
          stockItemId: row.stockItemId || undefined,
          medicineName: row.medicineName.trim(),
          dose: row.dose.trim(),
          frequency: row.frequency.trim(),
          duration: row.duration.trim() || undefined,
          quantity: row.quantity.trim() || undefined,
          instructions: row.instructions.trim() || undefined,
        })),
      },
    });
  };

  const savePrescription = async () => {
    const validationError = validateMedicines(medicines);
    if (validationError) {
      setError(validationError);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const drafted = await persistPrescriptionDraft();
      setPrescription(drafted);
      setMessage('Prescription draft saved');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Prescription draft failed');
    } finally {
      setBusy(false);
    }
  };

  const saveAndSignPrescription = async () => {
    const validationError = validateMedicines(medicines);
    if (validationError) {
      setError(validationError);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const wasUnsigned = encounter.status !== 'SIGNED';
      if (wasUnsigned) {
        const signedEncounter = await persistEncounterSign();
        const refreshed = await api<Encounter>(`/clinic/encounters/${encounter.id}`);
        setEncounter({ ...signedEncounter, vitals: refreshed.vitals, allergies: refreshed.allergies });
      }
      const drafted = await persistPrescriptionDraft();
      const signed = await api<Prescription>(`/clinic/prescriptions/${drafted.id}/sign`, {
        method: 'POST',
        json: { version: drafted.version },
      });
      setPrescription(signed);
      setMessage(
        wasUnsigned
          ? labRequests.length > 0
            ? 'Consultation, lab orders, and prescription signed. The cashier can now bill this visit from POS.'
            : 'Consultation and prescription signed. The cashier can now bill this visit from POS.'
          : 'Prescription signed. The cashier can now bill this visit from POS.',
      );
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Prescription sign failed');
      await load();
    } finally {
      setBusy(false);
    }
  };

  const actions = !locked ? (
    <div className="flex flex-wrap items-center gap-2">
      <Button
        type="button"
        variant="outline"
        disabled={busy}
        onClick={() => void saveDraft()}
        className="h-9 cursor-pointer rounded-full border-white/80 bg-white/70 px-4 text-xs font-medium backdrop-blur-md hover:bg-white/90 dark:border-white/15 dark:bg-white/[0.08]"
      >
        Save draft
      </Button>
      <Button
        type="button"
        disabled={busy}
        className="h-9 cursor-pointer rounded-full bg-[var(--doctor-accent,#2563EB)] px-4 text-xs font-semibold text-[var(--doctor-accent-fg,#FFFFFF)]! shadow-sm hover:bg-[var(--doctor-accent-hover,#1D4ED8)]"
        onClick={() => void signEncounter()}
      >
        Review & sign
      </Button>
    </div>
  ) : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">Consultation</h1>
          <Badge tone={locked ? 'active' : 'pending'}>{encounter.status}</Badge>
        </div>
        {actions}
      </div>

      {error ? (
        <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {error}
        </p>
      ) : null}
      {message ? (
        <p className="rounded-lg border border-primary/20 bg-primary/10 px-3 py-2 text-sm text-primary">{message}</p>
      ) : null}

      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
        <Tabs defaultValue="note" className="w-full space-y-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <TabsList className="flex h-auto flex-wrap justify-start gap-2.5 border-0 bg-transparent p-0">
              <TabsTrigger
                value="note"
                className="h-9 cursor-pointer rounded-full border border-white/80 bg-white/65 px-5 text-xs font-semibold text-muted-foreground shadow-2xs backdrop-blur-md transition-all hover:border-[var(--doctor-accent,#2563EB)]/25 hover:bg-accent hover:text-foreground data-[state=active]:border-[var(--doctor-accent,#2563EB)]! data-[state=active]:bg-[var(--doctor-accent,#2563EB)]! data-[state=active]:text-[var(--doctor-accent-fg,#FFFFFF)]! data-[state=active]:shadow-sm dark:border-white/15 dark:bg-white/[0.06]"
              >
                Clinical Note
              </TabsTrigger>
              <TabsTrigger
                value="prescription"
                className="h-9 cursor-pointer rounded-full border border-white/80 bg-white/65 px-5 text-xs font-semibold text-muted-foreground shadow-2xs backdrop-blur-md transition-all hover:border-[var(--doctor-accent,#2563EB)]/25 hover:bg-accent hover:text-foreground data-[state=active]:border-[var(--doctor-accent,#2563EB)]! data-[state=active]:bg-[var(--doctor-accent,#2563EB)]! data-[state=active]:text-[var(--doctor-accent-fg,#FFFFFF)]! data-[state=active]:shadow-sm dark:border-white/15 dark:bg-white/[0.06]"
              >
                Prescription
                {medicines.some((m) => m.medicineName.trim() !== '') ? (
                  <span className="ml-1.5 rounded-full bg-current/15 px-1.5 py-0.5 text-[10px] font-semibold leading-none">
                    {medicines.filter((m) => m.medicineName.trim() !== '').length}
                  </span>
                ) : null}
              </TabsTrigger>
              <TabsTrigger
                value="lab"
                className="h-9 cursor-pointer rounded-full border border-white/80 bg-white/65 px-5 text-xs font-semibold text-muted-foreground shadow-2xs backdrop-blur-md transition-all hover:border-[var(--doctor-accent,#2563EB)]/25 hover:bg-accent hover:text-foreground data-[state=active]:border-[var(--doctor-accent,#2563EB)]! data-[state=active]:bg-[var(--doctor-accent,#2563EB)]! data-[state=active]:text-[var(--doctor-accent-fg,#FFFFFF)]! data-[state=active]:shadow-sm dark:border-white/15 dark:bg-white/[0.06]"
              >
                Lab Tests
                {labRequests.length > 0 ? (
                  <span className="ml-1.5 rounded-full bg-current/15 px-1.5 py-0.5 text-[10px] font-semibold leading-none">
                    {labRequests.length}
                  </span>
                ) : null}
              </TabsTrigger>
            </TabsList>

            <Button
              asChild
              type="button"
              variant="outline"
              className="h-9 cursor-pointer rounded-full border-white/80 bg-white/65 px-4 text-xs font-semibold text-muted-foreground shadow-2xs backdrop-blur-md hover:border-[var(--doctor-accent,#2563EB)]/25 hover:bg-accent hover:text-foreground dark:border-white/15 dark:bg-white/[0.06]"
            >
              <Link to={`/patients/${encounter.patient_id}`}>
                <History className="mr-1.5 size-3.5" />
                Patient History
              </Link>
            </Button>
          </div>

          <TabsContent value="note" className="mt-0">
          <Card className={LIQUID_GLASS_CARD}>
            <CardHeader>
              <div className="flex items-center gap-2.5">
                <div className={GLASS_ICON_CIRCLE}>
                  <FileText className="size-4 text-[var(--doctor-accent-text,#2563EB)]" />
                </div>
                <CardTitle>Clinical note</CardTitle>
              </div>
            </CardHeader>
            <CardContent className="grid gap-3.5 md:grid-cols-2">
              <div>
                <Label htmlFor="chief-complaint">Chief complaint</Label>
                {!locked ? (
                  <div className="mt-1.5 flex items-center gap-1.5">
                    <div className="min-w-0 flex-1">
                      <SearchableSelect
                        value=""
                        onValueChange={(val) => {
                          if (val) setNote('chief_complaint', appendNoteChip(encounter.chief_complaint, val));
                        }}
                        options={(complaintCatalog.length > 0
                          ? complaintCatalog.map((c) => ({
                              value: c.name,
                              label: c.name,
                              ...(c.category ? { sublabel: c.category } : {}),
                            }))
                          : CHIEF_COMPLAINT_CHIPS.map((c) => ({ value: c, label: c })))}
                        placeholder="Select or search complaint..."
                        searchPlaceholder="Search complaint..."
                        displayText={encounter.chief_complaint?.trim() || undefined}
                        onClear={() => setNote('chief_complaint', '')}
                        triggerClassName="h-8 rounded-full border-white/75 bg-white/65 text-xs dark:border-white/12 dark:bg-white/[0.06]"
                      />
                    </div>
                    <Button
                      type="button"
                      variant={customNoteFields.chief ? 'secondary' : 'outline'}
                      size="sm"
                      className="h-8 shrink-0 cursor-pointer rounded-full border-white/80 bg-white/75 px-3 text-xs backdrop-blur-md hover:bg-white/95 dark:border-white/15 dark:bg-white/[0.07]"
                      onClick={() => setCustomNoteFields((prev) => ({ ...prev, chief: !prev.chief }))}
                    >
                      {customNoteFields.chief ? (
                        <>
                          <X className="mr-1 size-3" />
                          Cancel
                        </>
                      ) : (
                        <>
                          <Plus className="mr-1 size-3" />
                          Type
                        </>
                      )}
                    </Button>
                  </div>
                ) : encounter.chief_complaint?.trim() ? (
                  <p className="mt-1.5 text-sm text-foreground">{encounter.chief_complaint}</p>
                ) : null}
                {customNoteFields.chief ? (
                  <textarea
                    id="chief-complaint"
                    placeholder="Type chief complaint..."
                    className={`mt-1.5 ${noteClass}`}
                    disabled={locked}
                    value={encounter.chief_complaint ?? ''}
                    onChange={(event) => setNote('chief_complaint', event.target.value)}
                  />
                ) : null}
              </div>
              <div>
                <Label htmlFor="examination">Examination findings</Label>
                {!locked ? (
                  <div className="mt-1.5 flex items-center gap-1.5">
                    <div className="min-w-0 flex-1">
                      <SearchableSelect
                        value=""
                        onValueChange={(val) => {
                          if (val) setNote('examination_findings', appendNoteChip(encounter.examination_findings, val));
                        }}
                        options={(examFindingCatalog.length > 0
                          ? examFindingCatalog.map((c) => ({
                              value: c.name,
                              label: c.name,
                              ...(c.category ? { sublabel: c.category } : {}),
                            }))
                          : EXAM_FINDINGS_CHIPS.map((c) => ({ value: c, label: c })))}
                        placeholder="Select or search finding..."
                        searchPlaceholder="Search examination finding..."
                        displayText={encounter.examination_findings?.trim() || undefined}
                        onClear={() => setNote('examination_findings', '')}
                        triggerClassName="h-8 rounded-full border-white/75 bg-white/65 text-xs dark:border-white/12 dark:bg-white/[0.06]"
                      />
                    </div>
                    <Button
                      type="button"
                      variant={customNoteFields.exam ? 'secondary' : 'outline'}
                      size="sm"
                      className="h-8 shrink-0 cursor-pointer rounded-full border-white/80 bg-white/75 px-3 text-xs backdrop-blur-md hover:bg-white/95 dark:border-white/15 dark:bg-white/[0.07]"
                      onClick={() => setCustomNoteFields((prev) => ({ ...prev, exam: !prev.exam }))}
                    >
                      {customNoteFields.exam ? (
                        <>
                          <X className="mr-1 size-3" />
                          Cancel
                        </>
                      ) : (
                        <>
                          <Plus className="mr-1 size-3" />
                          Type
                        </>
                      )}
                    </Button>
                  </div>
                ) : encounter.examination_findings?.trim() ? (
                  <p className="mt-1.5 text-sm text-foreground">{encounter.examination_findings}</p>
                ) : null}
                {customNoteFields.exam ? (
                  <textarea
                    id="examination"
                    placeholder="Type examination findings..."
                    className={`mt-1.5 ${noteClass}`}
                    disabled={locked}
                    value={encounter.examination_findings ?? ''}
                    onChange={(event) => setNote('examination_findings', event.target.value)}
                  />
                ) : null}
              </div>
              <div>
                <Label htmlFor="assessment">Assessment</Label>
                {!locked ? (
                  <div className="mt-1.5 flex items-center gap-1.5">
                    <div ref={conditionContainerRef} className="relative min-w-0 flex-1">
                      <button
                        type="button"
                        onClick={() => setConditionDropdownOpen((prev) => !prev)}
                        className="flex h-8 w-full items-center justify-between gap-2 rounded-full border border-white/75 bg-white/65 px-3 text-left text-xs shadow-xs transition-colors hover:bg-white/85 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:border-white/12 dark:bg-white/[0.06]"
                      >
                        <span
                          className={`truncate ${
                            encounter.assessment?.trim() ? 'text-foreground' : 'text-muted-foreground'
                          }`}
                        >
                          {encounter.assessment?.trim()
                            ? encounter.assessment.trim().replace(/\r?\n/g, ', ')
                            : 'Search or select diagnosis...'}
                        </span>
                        <span className="flex shrink-0 items-center gap-1">
                          {encounter.assessment?.trim() ? (
                            <span
                              role="button"
                              tabIndex={-1}
                              aria-label="Clear assessment"
                              onClick={(e) => {
                                e.stopPropagation();
                                setNote('assessment', '');
                              }}
                              className="rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-destructive"
                            >
                              <X className="size-3.5" />
                            </span>
                          ) : null}
                          <ChevronDown className="size-3.5 opacity-60" />
                        </span>
                      </button>
                      {conditionDropdownOpen ? (
                        <div className="absolute z-30 mt-1 w-full rounded-lg border border-border bg-popover p-1.5 shadow-md">
                          <div className="relative mb-1.5">
                            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
                            <Input
                              autoFocus
                              value={conditionQuery}
                              onChange={(e) => setConditionQuery(e.target.value)}
                              placeholder="Search condition name or ICD-10..."
                              className="h-8 pl-8 text-xs"
                            />
                          </div>
                          <div className="max-h-52 overflow-y-auto">
                            {conditionLoading ? (
                              <p className="px-2.5 py-2 text-xs text-muted-foreground">Searching conditions…</p>
                            ) : conditionOptions.length === 0 ? (
                              <p className="px-2.5 py-2 text-xs text-muted-foreground">
                                No catalog matches — click Type to enter diagnosis.
                              </p>
                            ) : (
                              conditionOptions.map((cond) => (
                                <button
                                  key={cond.id}
                                  type="button"
                                  onMouseDown={(e) => {
                                    e.preventDefault();
                                    const label = cond.icd10Code ? `${cond.name} (${cond.icd10Code})` : cond.name;
                                    setNote('assessment', appendNoteChip(encounter.assessment, label, '\n'));
                                    setConditionQuery('');
                                    setConditionDropdownOpen(false);
                                  }}
                                  className="flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-left text-xs hover:bg-accent"
                                >
                                  <span className="truncate font-medium text-foreground">{cond.name}</span>
                                  <span className="flex shrink-0 items-center gap-1">
                                    {cond.icd10Code ? (
                                      <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                                        {cond.icd10Code}
                                      </span>
                                    ) : null}
                                    {cond.source === 'nlm' ? (
                                      <span className="rounded bg-sky-500/15 px-1.5 py-0.5 text-[10px] font-medium text-sky-700 dark:text-sky-300">
                                        NLM
                                      </span>
                                    ) : null}
                                  </span>
                                </button>
                              ))
                            )}
                          </div>
                        </div>
                      ) : null}
                    </div>
                    <Button
                      type="button"
                      variant={customNoteFields.assessment ? 'secondary' : 'outline'}
                      size="sm"
                      className="h-8 shrink-0 cursor-pointer rounded-full border-white/80 bg-white/75 px-3 text-xs backdrop-blur-md hover:bg-white/95 dark:border-white/15 dark:bg-white/[0.07]"
                      onClick={() => setCustomNoteFields((prev) => ({ ...prev, assessment: !prev.assessment }))}
                    >
                      {customNoteFields.assessment ? (
                        <>
                          <X className="mr-1 size-3" />
                          Cancel
                        </>
                      ) : (
                        <>
                          <Plus className="mr-1 size-3" />
                          Type
                        </>
                      )}
                    </Button>
                  </div>
                ) : encounter.assessment?.trim() ? (
                  <p className="mt-1.5 whitespace-pre-line text-sm text-foreground">{encounter.assessment}</p>
                ) : null}
                {customNoteFields.assessment ? (
                  <textarea
                    id="assessment"
                    placeholder="Type diagnosis / assessment..."
                    className={`mt-1.5 ${noteClass}`}
                    disabled={locked}
                    value={encounter.assessment ?? ''}
                    onChange={(event) => setNote('assessment', event.target.value)}
                  />
                ) : null}
              </div>
              <div>
                <Label htmlFor="follow-up">Follow-up</Label>
                {!locked ? (
                  <div className="mt-1.5 flex items-center gap-1.5">
                    <div className="min-w-0 flex-1">
                      <Select
                        value={
                          FOLLOW_UP_CHIPS.includes(
                            (encounter.follow_up_instructions ?? '').trim() as (typeof FOLLOW_UP_CHIPS)[number],
                          )
                            ? (encounter.follow_up_instructions ?? '').trim()
                            : ''
                        }
                        onValueChange={(val) => {
                          if (val) setNote('follow_up_instructions', val);
                        }}
                      >
                        <SelectTrigger className="h-8 w-full rounded-full border-white/75 bg-white/65 px-3 text-xs dark:border-white/12 dark:bg-white/[0.06]">
                          <SelectValue placeholder="Select follow-up interval..." />
                        </SelectTrigger>
                        <SelectContent className="rounded-2xl">
                          {FOLLOW_UP_CHIPS.map((chip) => (
                            <SelectItem key={chip} value={chip}>
                              {chip}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    {encounter.follow_up_instructions?.trim() && !customNoteFields.followUp ? (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 shrink-0 text-muted-foreground hover:text-destructive"
                        title="Clear follow-up"
                        onClick={() => setNote('follow_up_instructions', '')}
                      >
                        <X className="size-3.5" />
                      </Button>
                    ) : null}
                    <Button
                      type="button"
                      variant={customNoteFields.followUp ? 'secondary' : 'outline'}
                      size="sm"
                      className="h-8 shrink-0 cursor-pointer rounded-full border-white/80 bg-white/75 px-3 text-xs backdrop-blur-md hover:bg-white/95 dark:border-white/15 dark:bg-white/[0.07]"
                      onClick={() => setCustomNoteFields((prev) => ({ ...prev, followUp: !prev.followUp }))}
                    >
                      {customNoteFields.followUp ? (
                        <>
                          <X className="mr-1 size-3" />
                          Cancel
                        </>
                      ) : (
                        <>
                          <Plus className="mr-1 size-3" />
                          Type
                        </>
                      )}
                    </Button>
                  </div>
                ) : encounter.follow_up_instructions?.trim() ? (
                  <p className="mt-1.5 text-sm text-foreground">{encounter.follow_up_instructions}</p>
                ) : null}
                {customNoteFields.followUp ? (
                  <textarea
                    id="follow-up"
                    placeholder="Type follow-up instructions..."
                    className={`mt-1.5 ${noteClass}`}
                    disabled={locked}
                    value={encounter.follow_up_instructions ?? ''}
                    onChange={(event) => setNote('follow_up_instructions', event.target.value)}
                  />
                ) : null}
              </div>
              <div>
                <Label htmlFor="history">History of present illness</Label>
                <textarea
                  id="history"
                  placeholder="Duration, onset, severity, associated symptoms..."
                  className={`mt-1.5 ${noteClass}`}
                  disabled={locked}
                  value={encounter.history_present_illness ?? ''}
                  onChange={(event) => setNote('history_present_illness', event.target.value)}
                />
              </div>
              <div>
                <Label htmlFor="plan">Treatment plan</Label>
                <textarea
                  id="plan"
                  placeholder="Treatment advice, lifestyle, diet..."
                  className={`mt-1.5 ${noteClass}`}
                  disabled={locked}
                  value={encounter.treatment_plan ?? ''}
                  onChange={(event) => setNote('treatment_plan', event.target.value)}
                />
              </div>
            </CardContent>
          </Card>
          </TabsContent>

          <TabsContent value="prescription" className="mt-0">
          <Card className={LIQUID_GLASS_CARD}>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className={GLASS_ICON_CIRCLE}>
                    <Pill className="size-4 text-sky-600 dark:text-sky-400" />
                  </div>
                  <div>
                    <CardTitle>Prescription</CardTitle>
                    {rxLocked ? (
                      <CardDescription>
                        Signed — ready for POS billing and printing.
                      </CardDescription>
                    ) : null}
                  </div>
                </div>
                {prescription ? <Badge tone={prescription.status === 'SIGNED' ? 'active' : 'pending'}>{prescription.status}</Badge> : null}
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              {rxLocked ? (
                <div className="space-y-2">
                  {(prescription?.items ?? []).map((item, index) => (
                    <div
                      key={`${item.medicine_name}-${index}`}
                      className="grid gap-1 rounded-lg border border-border bg-muted/40 px-3 py-2 text-sm sm:grid-cols-5"
                    >
                      <p className="font-medium text-foreground">
                        {item.medicine_name}
                        {!item.stock_item_id && (
                          <span className="ml-1.5 text-[10px] font-normal text-muted-foreground">
                            (Outside Rx)
                          </span>
                        )}
                      </p>
                      <p className="text-muted-foreground">{item.dose}</p>
                      <p className="text-muted-foreground">{item.frequency}</p>
                      <p className="text-muted-foreground">
                        {[item.duration, item.quantity ? `Qty: ${item.quantity}` : '']
                          .filter(Boolean)
                          .join(' · ') || '—'}
                      </p>
                      <p className="text-muted-foreground">{item.instructions || '—'}</p>
                    </div>
                  ))}
                  {prescription?.clinical_instructions ? (
                    <div className="rounded-lg border border-border bg-muted/40 px-3 py-2 text-sm">
                      <p className="font-medium text-foreground">Additional notes</p>
                      <p className="whitespace-pre-wrap text-muted-foreground">{prescription.clinical_instructions}</p>
                    </div>
                  ) : null}
                </div>
              ) : (
                <div className="space-y-4">
                  {medicines.map((row, index) => {
                    const selectedStock = row.stockItemId
                      ? medicineCatalog.find((m) => m.id === row.stockItemId)
                      : undefined;
                    const availableStock = selectedStock
                      ? (selectedStock.sellableStock ?? selectedStock.currentStock)
                      : null;

                    return (
                      <div key={row.key} className={`space-y-3 p-3.5 ${LIQUID_GLASS_SUBCARD}`}>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-semibold text-foreground">
                              Medicine {index + 1}
                            </span>
                            {selectedStock ? (
                              <Badge tone={(availableStock ?? 0) > 0 ? 'active' : 'failed'}>
                                {(availableStock ?? 0) > 0
                                  ? `In Stock: ${availableStock} ${selectedStock.measurementType}`
                                  : 'Out of Stock'}
                              </Badge>
                            ) : row.isOutside ? (
                              <Badge tone="pending">Outside Rx</Badge>
                            ) : null}
                          </div>
                          <div className="flex items-center gap-1.5">
                            <Button
                              type="button"
                              variant={row.isOutside ? 'secondary' : 'outline'}
                              size="sm"
                              className="h-7 cursor-pointer rounded-full border-white/80 bg-white/75 px-3 text-xs backdrop-blur-md hover:bg-white/95 dark:border-white/15 dark:bg-white/[0.07]"
                              disabled={busy || rxLocked}
                              onClick={() =>
                                updateMedicine(row.key, {
                                  isOutside: !row.isOutside,
                                  stockItemId: null,
                                  medicineName: '',
                                })
                              }
                            >
                              {row.isOutside ? 'Use Clinic Stock' : 'Outside Medicine'}
                            </Button>
                            <Button
                              type="button"
                              variant="outline"
                              size="icon"
                              className="h-7 w-7 cursor-pointer rounded-full border-white/80 bg-white/75 backdrop-blur-md hover:bg-white/95 dark:border-white/15 dark:bg-white/[0.07]"
                              aria-label={`Remove medicine ${index + 1}`}
                              title="Remove medicine"
                              disabled={busy || medicines.length === 1}
                              onClick={() => setMedicines((rows) => rows.filter((r) => r.key !== row.key))}
                            >
                              <Trash2 className="size-3.5" />
                            </Button>
                          </div>
                        </div>

                        <div className="grid gap-3 md:grid-cols-12">
                          <div className="md:col-span-4 space-y-1.5">
                            <Label htmlFor={`medicine-${row.key}`} className="text-xs">
                              {row.isOutside ? 'Medicine Name (Outside)' : 'Select Clinic Medicine'}
                            </Label>
                            {row.isOutside ? (
                              <Input
                                id={`medicine-${row.key}`}
                                placeholder="Type outside medicine name..."
                                disabled={busy || rxLocked}
                                value={row.medicineName}
                                className="h-9 rounded-full border-white/75 bg-white/65 px-3.5 text-xs dark:border-white/12 dark:bg-white/[0.06]"
                                onChange={(event) =>
                                  updateMedicine(row.key, { medicineName: event.target.value })
                                }
                              />
                            ) : (
                              <SearchableSelect
                                value={row.stockItemId ?? ''}
                                disabled={busy || rxLocked}
                                triggerClassName="h-9 rounded-full border-white/75 bg-white/65 text-xs dark:border-white/12 dark:bg-white/[0.06]"
                                onValueChange={(val) => {
                                  const item = medicineCatalog.find((m) => m.id === val);
                                  if (!item) return;
                                  updateMedicine(row.key, {
                                    stockItemId: item.id,
                                    medicineName: `${item.name} (${item.brandName})`,
                                    isOutside: false,
                                  });
                                }}
                                options={medicineCatalog.map((item) => {
                                  const avail = item.sellableStock ?? item.currentStock;
                                  return {
                                    value: item.id,
                                    label: `${item.name} (${item.brandName} · ${item.measurementType})`,
                                    sublabel: `Stock: ${avail} ${item.measurementType} · LKR ${item.sellingPrice}`,
                                  };
                                })}
                                placeholder={
                                  medicineCatalog.length
                                    ? 'Search clinic medicine...'
                                    : 'No medicines in clinic stock'
                                }
                                searchPlaceholder="Search medicine or brand..."
                              />
                            )}
                          </div>

                          <div className="md:col-span-2 space-y-1.5">
                            <Label className="text-xs">Dose</Label>
                            <Select
                              disabled={busy || rxLocked}
                              value={
                                DOSE_PRESETS.includes(row.dose as (typeof DOSE_PRESETS)[number])
                                  ? row.dose
                                  : '__custom__'
                              }
                              onValueChange={(val) =>
                                updateMedicine(row.key, { dose: val === '__custom__' ? '' : val })
                              }
                            >
                              <SelectTrigger className="h-9 w-full rounded-full border-white/75 bg-white/65 px-3 text-xs dark:border-white/12 dark:bg-white/[0.06]">
                                <SelectValue placeholder="Select dose" />
                              </SelectTrigger>
                              <SelectContent className="rounded-2xl">
                                {DOSE_PRESETS.map((d) => (
                                  <SelectItem key={d} value={d}>
                                    {d}
                                  </SelectItem>
                                ))}
                                <SelectItem value="__custom__">Other (type)...</SelectItem>
                              </SelectContent>
                            </Select>
                            {!DOSE_PRESETS.includes(row.dose as (typeof DOSE_PRESETS)[number]) && (
                              <Input
                                id={`dose-${row.key}`}
                                className="h-8 text-xs"
                                placeholder="Custom dose..."
                                disabled={busy || rxLocked}
                                value={row.dose}
                                onChange={(event) => updateMedicine(row.key, { dose: event.target.value })}
                              />
                            )}
                          </div>

                          <div className="md:col-span-2 space-y-1.5">
                            <Label className="text-xs">Frequency</Label>
                            <Select
                              disabled={busy || rxLocked}
                              value={
                                FREQUENCY_PRESETS.some((f) => f.code === row.frequency.toUpperCase())
                                  ? row.frequency.toUpperCase()
                                  : '__custom__'
                              }
                              onValueChange={(val) =>
                                updateMedicine(row.key, { frequency: val === '__custom__' ? '' : val })
                              }
                            >
                              <SelectTrigger className="h-9 w-full rounded-full border-white/75 bg-white/65 px-3 text-xs dark:border-white/12 dark:bg-white/[0.06]">
                                <SelectValue placeholder="Select frequency" />
                              </SelectTrigger>
                              <SelectContent className="rounded-2xl">
                                {FREQUENCY_PRESETS.map((f) => (
                                  <SelectItem key={f.code} value={f.code}>
                                    {f.label}
                                  </SelectItem>
                                ))}
                                <SelectItem value="__custom__">Other (type)...</SelectItem>
                              </SelectContent>
                            </Select>
                            {!FREQUENCY_PRESETS.some((f) => f.code === row.frequency.toUpperCase()) && (
                              <Input
                                id={`frequency-${row.key}`}
                                className="h-8 text-xs"
                                placeholder="Custom frequency..."
                                disabled={busy || rxLocked}
                                value={row.frequency}
                                onChange={(event) =>
                                  updateMedicine(row.key, { frequency: event.target.value })
                                }
                              />
                            )}
                          </div>

                          <div className="md:col-span-2 space-y-1.5">
                            <Label className="text-xs">Duration</Label>
                            <Select
                              disabled={busy || rxLocked}
                              value={
                                DURATION_PRESETS.some((dur) => dur.value === row.duration)
                                  ? row.duration
                                  : '__custom__'
                              }
                              onValueChange={(val) =>
                                updateMedicine(row.key, { duration: val === '__custom__' ? '' : val })
                              }
                            >
                              <SelectTrigger className="h-9 w-full rounded-full border-white/75 bg-white/65 px-3 text-xs dark:border-white/12 dark:bg-white/[0.06]">
                                <SelectValue placeholder="Select duration" />
                              </SelectTrigger>
                              <SelectContent className="rounded-2xl">
                                {DURATION_PRESETS.map((dur) => (
                                  <SelectItem key={dur.value} value={dur.value}>
                                    {dur.value}
                                  </SelectItem>
                                ))}
                                <SelectItem value="__custom__">Other (type)...</SelectItem>
                              </SelectContent>
                            </Select>
                            {!DURATION_PRESETS.some((dur) => dur.value === row.duration) && (
                              <Input
                                id={`duration-${row.key}`}
                                className="h-8 text-xs"
                                placeholder="Custom duration..."
                                disabled={busy || rxLocked}
                                value={row.duration}
                                onChange={(event) =>
                                  updateMedicine(row.key, { duration: event.target.value })
                                }
                              />
                            )}
                          </div>

                          <div className="md:col-span-2 space-y-1.5">
                            <Label htmlFor={`qty-${row.key}`} className="text-xs">
                              Qty
                            </Label>
                            <Input
                              id={`qty-${row.key}`}
                              inputMode="numeric"
                              placeholder="10"
                              disabled={busy || rxLocked}
                              value={row.quantity}
                              className="h-9 rounded-full border-white/75 bg-white/65 px-3.5 text-xs dark:border-white/12 dark:bg-white/[0.06]"
                              onChange={(event) =>
                                updateMedicine(row.key, { quantity: event.target.value })
                              }
                            />
                          </div>
                        </div>

                        <div className="space-y-1.5">
                          <Label htmlFor={`instructions-${row.key}`} className="text-xs">
                            Instructions
                          </Label>
                          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                            <Input
                              id={`instructions-${row.key}`}
                              className="h-9 rounded-full border-white/75 bg-white/65 px-3.5 text-xs sm:w-64 dark:border-white/12 dark:bg-white/[0.06]"
                              placeholder="After meals"
                              disabled={busy || rxLocked}
                              value={row.instructions}
                              onChange={(event) =>
                                updateMedicine(row.key, { instructions: event.target.value })
                              }
                            />
                            <div className="flex flex-wrap gap-1.5">
                              {INSTRUCTION_PRESETS.map((inst) => (
                                <button
                                  key={inst}
                                  type="button"
                                  disabled={busy || rxLocked}
                                  onClick={() => updateMedicine(row.key, { instructions: inst })}
                                  className={`cursor-pointer rounded-full border px-3 py-1 text-[11px] transition-colors ${
                                    row.instructions === inst
                                      ? 'border-[var(--doctor-accent,#2563EB)] bg-[var(--doctor-accent,#2563EB)] font-semibold text-[var(--doctor-accent-fg,#FFFFFF)]'
                                      : 'border-white/80 bg-white/70 text-muted-foreground hover:bg-white/95 hover:text-foreground dark:border-white/15 dark:bg-white/[0.06]'
                                  }`}
                                >
                                  {inst}
                                </button>
                              ))}
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={busy || rxLocked}
                    className="h-9 cursor-pointer rounded-full border-white/80 bg-white/75 px-4 text-xs font-medium backdrop-blur-md hover:bg-white/95 dark:border-white/15 dark:bg-white/[0.08]"
                    onClick={() => setMedicines((rows) => [...rows, blankMedicine()])}
                  >
                    <Plus className="mr-1.5 size-4" />
                    Add medicine
                  </Button>
                  <div>
                    <Label htmlFor="prescription-notes">Additional notes</Label>
                    <textarea
                      id="prescription-notes"
                      className={`${noteClass} mt-1.5`}
                      placeholder="Any other advice for the patient or pharmacist"
                      value={rxNotes}
                      disabled={rxLocked}
                      onChange={(event) => setRxNotes(event.target.value)}
                    />
                  </div>
                </div>
              )}
              <div className="flex flex-wrap gap-2">
                {!rxLocked ? (
                  <>
                    <Button
                      type="button"
                      className="h-9 cursor-pointer rounded-full bg-[var(--doctor-accent,#2563EB)] px-4 text-xs font-semibold text-[var(--doctor-accent-fg,#FFFFFF)]! shadow-sm hover:bg-[var(--doctor-accent-hover,#1D4ED8)]"
                      disabled={busy || medicines.every((row) => row.medicineName.trim() === '')}
                      onClick={() => void saveAndSignPrescription()}
                    >
                      {encounter.status !== 'SIGNED' ? 'Sign consultation & prescription' : 'Save & sign prescription'}
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      className="h-9 cursor-pointer rounded-full border-white/80 bg-white/70 px-4 text-xs font-medium backdrop-blur-md hover:bg-white/90 dark:border-white/15 dark:bg-white/[0.08]"
                      disabled={busy || medicines.every((row) => row.medicineName.trim() === '')}
                      onClick={() => void savePrescription()}
                    >
                      Save draft
                    </Button>
                  </>
                ) : null}
                <Button
                  type="button"
                  variant="outline"
                  className="h-9 cursor-pointer rounded-full border-white/80 bg-white/70 px-4 text-xs font-medium backdrop-blur-md hover:bg-white/90 dark:border-white/15 dark:bg-white/[0.08]"
                  disabled={!prescription || prescription.status !== 'SIGNED'}
                  onClick={async () => {
                    if (!prescription) return;
                    setError(null);
                    try {
                      await openProtectedDocument(`/clinic/prescriptions/${prescription.id}/print`, {
                        autoPrint: true,
                      });
                      setMessage('Prescription opened. Choose Save as PDF in the print dialog.');
                    } catch (err) {
                      const message =
                        err instanceof ApiError
                          ? err.message
                          : err instanceof Error
                            ? err.message
                            : 'Print failed';
                      setError(message);
                      notify.error(message);
                    }
                  }}
                >
                  Print / Save PDF
                </Button>
              </div>
            </CardContent>
          </Card>
          </TabsContent>

          <TabsContent value="lab" className="mt-0">
          <Card className={LIQUID_GLASS_CARD}>
            <CardHeader>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className={GLASS_ICON_CIRCLE}>
                    <FlaskConical className="size-4 text-violet-600 dark:text-violet-400" />
                  </div>
                  <div>
                    <CardTitle>Lab Test Orders</CardTitle>
                    <CardDescription>
                      Sent to Billing / POS when saved. You can also add lab orders after signing.
                    </CardDescription>
                  </div>
                </div>
                <Badge tone={labRequests.length > 0 ? 'info' : 'pending'}>
                  {labRequests.length} ordered
                </Badge>
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              <div ref={labContainerRef} className="relative">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    value={labQuery}
                    disabled={labCatalog.length === 0}
                    placeholder={
                      labCatalog.length
                        ? 'Search lab test by name or code...'
                        : 'No active lab tests'
                    }
                    className="h-9 rounded-full border-white/75 bg-white/65 pr-8 pl-9 text-xs dark:border-white/12 dark:bg-white/[0.06]"
                    onFocus={() => setLabDropdownOpen(true)}
                    onChange={(e) => {
                      setLabQuery(e.target.value);
                      setLabDropdownOpen(true);
                    }}
                  />
                  {labQuery ? (
                    <button
                      type="button"
                      aria-label="Clear lab test search"
                      onClick={() => {
                        setLabQuery('');
                        setLabDropdownOpen(true);
                      }}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                    >
                      <X className="size-3.5" />
                    </button>
                  ) : null}
                </div>
                {labDropdownOpen && labCatalog.length > 0 ? (
                  <div className="absolute z-30 mt-1.5 max-h-60 w-full overflow-y-auto rounded-2xl border border-white/80 bg-popover/95 p-1.5 shadow-lg backdrop-blur-xl dark:border-white/15">
                    {filteredLabCatalog.length === 0 ? (
                      <p className="px-3 py-2 text-xs text-muted-foreground">
                        No lab tests match &ldquo;{labQuery}&rdquo;
                      </p>
                    ) : (
                      filteredLabCatalog.map((svc) => {
                        const alreadyAdded = labRequests.some((r) => r.labServiceId === svc.id);
                        return (
                          <button
                            key={svc.id}
                            type="button"
                            disabled={alreadyAdded}
                            onClick={() => addLabRequestById(svc.id)}
                            className={`flex w-full items-center justify-between gap-2 rounded-sm px-2.5 py-1.5 text-left text-sm transition-colors ${
                              alreadyAdded
                                ? 'cursor-default text-muted-foreground opacity-60'
                                : 'hover:bg-accent hover:text-accent-foreground'
                            }`}
                          >
                            <span className="truncate font-medium">{svc.name}</span>
                            <span className="shrink-0 font-mono text-xs text-muted-foreground">
                              {alreadyAdded ? '✓ Added' : `${svc.serviceCode} · LKR ${svc.sellingPrice}`}
                            </span>
                          </button>
                        );
                      })
                    )}
                  </div>
                ) : null}
              </div>

              {labRequests.length > 0 ? (
                <div className="space-y-2">
                  {labRequests.map((req) => (
                    <div
                      key={req.labServiceId}
                      className={`flex flex-col gap-2 p-3 sm:flex-row sm:items-center ${LIQUID_GLASS_SUBCARD}`}
                    >
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium">{req.name}</p>
                        <p className="font-mono text-xs text-muted-foreground">
                          {req.serviceCode} · LKR {req.sellingPrice}
                        </p>
                      </div>
                      <Input
                        className="h-8 rounded-full border-white/75 bg-white/65 px-3 text-xs sm:w-52 dark:border-white/12 dark:bg-white/[0.06]"
                        placeholder="Clinical note (optional)"
                        value={req.notes}
                        onChange={(e) =>
                          setLabRequests((prev) =>
                            prev.map((r) =>
                              r.labServiceId === req.labServiceId
                                ? { ...r, notes: e.target.value }
                                : r,
                            ),
                          )
                        }
                      />
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-destructive"
                        onClick={() =>
                          setLabRequests((prev) =>
                            prev.filter((r) => r.labServiceId !== req.labServiceId),
                          )
                        }
                      >
                        <Trash2 className="size-4" />
                      </Button>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-muted-foreground">No lab tests ordered for this visit yet.</p>
              )}

              <div>
                <Button
                  type="button"
                  onClick={() => void saveLabRequests()}
                  disabled={savingLabRequests || busy}
                  className="h-9 cursor-pointer rounded-full bg-[var(--doctor-accent,#2563EB)] px-4 text-xs font-semibold text-[var(--doctor-accent-fg,#FFFFFF)]! shadow-sm hover:bg-[var(--doctor-accent-hover,#1D4ED8)]"
                >
                  {savingLabRequests ? 'Saving...' : 'Save Lab Orders'}
                </Button>
              </div>
            </CardContent>
          </Card>
          </TabsContent>
        </Tabs>

        <div className="space-y-4 xl:sticky xl:top-4">
          <Card
            className={
              encounter.allergies.items.length > 0
                ? 'rounded-3xl border border-red-500/60 bg-red-500/[0.22] backdrop-blur-xl shadow-[0_8px_32px_rgba(220,38,38,0.16)] dark:border-red-500/50 dark:bg-red-500/[0.26]'
                : 'rounded-3xl border border-rose-400/55 bg-rose-500/[0.16] backdrop-blur-xl shadow-[0_8px_32px_rgba(225,29,72,0.10)] dark:border-rose-500/40 dark:bg-rose-500/[0.20]'
            }
          >
            <CardHeader>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className={GLASS_ICON_CIRCLE}>
                    <ShieldAlert
                      className={
                        encounter.allergies.items.length > 0
                          ? 'size-4 text-destructive'
                          : 'size-4 text-amber-600 dark:text-amber-400'
                      }
                    />
                  </div>
                  <CardTitle>Allergies</CardTitle>
                </div>
                <Badge
                  tone={
                    encounter.allergies.items.length > 0
                      ? 'failed'
                      : encounter.allergies.status === 'UNKNOWN'
                        ? 'pending'
                        : 'active'
                  }
                >
                  {allergyLabel(encounter.allergies.status)}
                </Badge>
              </div>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              {encounter.allergies.status === 'UNKNOWN' ? (
                <p className="text-xs text-muted-foreground">
                  Confirm allergy status before signing.
                </p>
              ) : null}

              {!locked &&
              encounter.allergies.status !== 'NO_KNOWN_ALLERGIES' &&
              encounter.allergies.items.length === 0 ? (
                <Button
                  type="button"
                  variant="outline"
                  className="h-9 w-full cursor-pointer justify-center rounded-full border-emerald-500/35 bg-emerald-500/10 text-xs font-semibold text-emerald-700 backdrop-blur-md hover:bg-emerald-500/15 dark:text-emerald-300"
                  disabled={busy}
                  onClick={() => setNkdaConfirmOpen(true)}
                >
                  <CheckCircle2 className="mr-1.5 size-4" />
                  No Known Allergies (NKDA)
                </Button>
              ) : null}

              {encounter.allergies.items.map((item) => (
                <div
                  key={item.id}
                  className="flex items-start justify-between gap-2 rounded-lg border border-destructive/30 bg-background px-3 py-2"
                >
                  <p>
                    <span className="font-medium text-foreground">{item.substance}</span>
                    {item.severity ? (
                      <span className="ml-1.5 rounded bg-destructive/10 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-destructive">
                        {item.severity.toLowerCase()}
                      </span>
                    ) : null}
                    {item.reaction ? (
                      <span className="block text-xs text-muted-foreground">{item.reaction}</span>
                    ) : null}
                  </p>
                  {!locked ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="size-7 shrink-0"
                      aria-label={`Remove allergy ${item.substance}`}
                      title="Remove (recorded in error)"
                      disabled={busy}
                      onClick={() => void removeAllergy(item.id, item.substance)}
                    >
                      <Trash2 className="size-3.5" />
                    </Button>
                  ) : null}
                </div>
              ))}

              {encounter.allergies.items.length === 0 && encounter.allergies.status !== 'UNKNOWN' ? (
                <p className="text-muted-foreground">No active allergies recorded.</p>
              ) : null}

              {!locked ? (
                showAddAllergy ? (
                  <div className="space-y-3 border-t border-border pt-3">
                    <div className="flex items-center justify-between">
                      <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                        Add allergy
                      </p>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-6 px-1.5 text-xs"
                        onClick={() => setShowAddAllergy(false)}
                      >
                        <X className="mr-1 size-3.5" />
                        Close
                      </Button>
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="allergy-substance" className="text-xs">
                        Allergen
                      </Label>
                      <div className="flex flex-wrap gap-1">
                        {COMMON_ALLERGENS.map((item) => (
                          <button
                            key={item}
                            type="button"
                            onClick={() => setAllergySubstance(item)}
                            className={`cursor-pointer rounded-full border px-2.5 py-0.5 text-[11px] transition-colors ${
                              allergySubstance === item
                                ? 'border-[var(--doctor-accent,#2563EB)] bg-[var(--doctor-accent,#2563EB)] font-semibold text-[var(--doctor-accent-fg,#FFFFFF)]'
                                : 'border-white/80 bg-white/70 text-muted-foreground hover:bg-white/95 hover:text-foreground dark:border-white/15 dark:bg-white/[0.06]'
                            }`}
                          >
                            {item}
                          </button>
                        ))}
                      </div>
                      <Input
                        id="allergy-substance"
                        placeholder="Or type allergen (e.g. Penicillin)"
                        value={allergySubstance}
                        onChange={(event) => setAllergySubstance(event.target.value)}
                        className="h-9 rounded-full border-white/75 bg-white/65 px-3.5 text-xs dark:border-white/12 dark:bg-white/[0.06]"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="allergy-reaction" className="text-xs">
                        Reaction (optional)
                      </Label>
                      <div className="flex flex-wrap gap-1">
                        {COMMON_REACTIONS.map((rxn) => (
                          <button
                            key={rxn}
                            type="button"
                            onClick={() => setAllergyReaction(rxn)}
                            className={`cursor-pointer rounded-full border px-2.5 py-0.5 text-[11px] transition-colors ${
                              allergyReaction === rxn
                                ? 'border-[var(--doctor-accent,#2563EB)] bg-[var(--doctor-accent,#2563EB)] font-semibold text-[var(--doctor-accent-fg,#FFFFFF)]'
                                : 'border-white/80 bg-white/70 text-muted-foreground hover:bg-white/95 hover:text-foreground dark:border-white/15 dark:bg-white/[0.06]'
                            }`}
                          >
                            {rxn}
                          </button>
                        ))}
                      </div>
                      <Input
                        id="allergy-reaction"
                        placeholder="e.g. Rash, swelling"
                        value={allergyReaction}
                        onChange={(event) => setAllergyReaction(event.target.value)}
                        className="h-9 rounded-full border-white/75 bg-white/65 px-3.5 text-xs dark:border-white/12 dark:bg-white/[0.06]"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label className="text-xs">Severity (optional)</Label>
                      <div className="grid grid-cols-3 gap-1.5">
                        {ALLERGY_SEVERITIES.map((sev) => (
                          <Button
                            key={sev.value}
                            type="button"
                            size="sm"
                            variant={allergySeverity === sev.value ? 'default' : 'outline'}
                            className={
                              allergySeverity === sev.value
                                ? 'h-8 cursor-pointer rounded-full bg-[var(--doctor-accent,#2563EB)] text-xs font-semibold text-[var(--doctor-accent-fg,#FFFFFF)]! hover:bg-[var(--doctor-accent-hover,#1D4ED8)]'
                                : 'h-8 cursor-pointer rounded-full border-white/80 bg-white/70 text-xs hover:bg-white/95 dark:border-white/15 dark:bg-white/[0.06]'
                            }
                            onClick={() =>
                              setAllergySeverity((prev) => (prev === sev.value ? '' : sev.value))
                            }
                          >
                            {sev.label}
                          </Button>
                        ))}
                      </div>
                    </div>

                    <Button
                      type="button"
                      className="h-9 w-full cursor-pointer rounded-full bg-[var(--doctor-accent,#2563EB)] text-xs font-semibold text-[var(--doctor-accent-fg,#FFFFFF)]! shadow-sm hover:bg-[var(--doctor-accent-hover,#1D4ED8)]"
                      disabled={busy || allergySubstance.trim() === ''}
                      onClick={() => void addAllergy()}
                    >
                      <Plus className="mr-1.5 size-4" />
                      Save Allergy
                    </Button>
                  </div>
                ) : (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-9 w-full cursor-pointer rounded-full border-white/80 bg-white/75 text-xs font-medium backdrop-blur-md hover:bg-white/95 dark:border-white/15 dark:bg-white/[0.08]"
                    disabled={busy}
                    onClick={() => setShowAddAllergy(true)}
                  >
                    <Plus className="mr-1.5 size-3.5" />
                    Add Allergy
                  </Button>
                )
              ) : null}
            </CardContent>
          </Card>

          <ConfirmActionDialog
            open={nkdaConfirmOpen}
            onOpenChange={setNkdaConfirmOpen}
            title="Confirm No Known Allergies"
            description="Confirm that this patient has no known drug or food allergies (NKDA)?"
            confirmLabel="Confirm NKDA"
            busy={busy}
            onConfirm={async () => {
              setNkdaConfirmOpen(false);
              await markNoKnownAllergies();
            }}
          />

          <Card className={LIQUID_GLASS_CARD}>
            <CardHeader>
              <div className="flex items-center gap-2.5">
                <div className={GLASS_ICON_CIRCLE}>
                  <Activity className="size-4 text-[var(--doctor-accent-text,#2563EB)]" />
                </div>
                <CardTitle>Vitals</CardTitle>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              {latestVitals ? (
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-lg bg-muted/50 px-2 py-2">
                    <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">BP</p>
                    <p className="text-sm font-semibold text-foreground">
                      {latestVitals.systolic_mmhg ?? '—'}/{latestVitals.diastolic_mmhg ?? '—'}
                    </p>
                  </div>
                  <div className="rounded-lg bg-muted/50 px-2 py-2">
                    <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">Pulse</p>
                    <p className="text-sm font-semibold text-foreground">{latestVitals.pulse_bpm ?? '—'}</p>
                  </div>
                  <div className="rounded-lg bg-muted/50 px-2 py-2">
                    <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">Temp</p>
                    <p className="text-sm font-semibold text-foreground">{latestVitals.temperature_c ?? '—'}</p>
                  </div>
                </div>
              ) : (
                <p className="text-xs text-muted-foreground">No vitals recorded yet.</p>
              )}
              {!locked ? (
                <>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <Label htmlFor="systolic">Systolic</Label>
                      <Input id="systolic" className="mt-1.5 h-9 rounded-full border-white/75 bg-white/65 px-3.5 text-xs dark:border-white/12 dark:bg-white/[0.06]" inputMode="numeric" placeholder="120" value={systolic} onChange={(event) => { setSystolic(event.target.value); setVitalsDirty(true); }} />
                    </div>
                    <div>
                      <Label htmlFor="diastolic">Diastolic</Label>
                      <Input id="diastolic" className="mt-1.5 h-9 rounded-full border-white/75 bg-white/65 px-3.5 text-xs dark:border-white/12 dark:bg-white/[0.06]" inputMode="numeric" placeholder="80" value={diastolic} onChange={(event) => { setDiastolic(event.target.value); setVitalsDirty(true); }} />
                    </div>
                    <div>
                      <Label htmlFor="pulse">Pulse</Label>
                      <Input id="pulse" className="mt-1.5 h-9 rounded-full border-white/75 bg-white/65 px-3.5 text-xs dark:border-white/12 dark:bg-white/[0.06]" inputMode="numeric" placeholder="72" value={pulse} onChange={(event) => { setPulse(event.target.value); setVitalsDirty(true); }} />
                    </div>
                    <div>
                      <Label htmlFor="temperature">Temp °C</Label>
                      <Input id="temperature" className="mt-1.5 h-9 rounded-full border-white/75 bg-white/65 px-3.5 text-xs dark:border-white/12 dark:bg-white/[0.06]" inputMode="decimal" placeholder="36.8" value={temperature} onChange={(event) => { setTemperature(event.target.value); setVitalsDirty(true); }} />
                    </div>
                  </div>
                  <Button
                    type="button"
                    disabled={busy}
                    onClick={() => void saveVitals()}
                    className="h-9 cursor-pointer rounded-full bg-[var(--doctor-accent,#2563EB)] px-4 text-xs font-semibold text-[var(--doctor-accent-fg,#FFFFFF)]! shadow-sm hover:bg-[var(--doctor-accent-hover,#1D4ED8)]"
                  >
                    Save vitals
                  </Button>
                </>
              ) : null}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
