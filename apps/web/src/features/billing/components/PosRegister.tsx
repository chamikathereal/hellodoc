import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  FileText,
  Pill,
  Plus,
  Printer,
  Receipt,
  RefreshCw,
  RotateCcw,
  Search,
  Sparkles,
  Stethoscope,
  Syringe,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import { PatientAvatar } from '@/components/patient-avatar';
import { PaymentConfirmDialog } from '@/features/finance/payment-confirm-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { TablePagination } from '@/components/ui/table-pagination';
import { GLASS_ICON_CIRCLE, LIQUID_GLASS_CARD } from '@/features/dashboard/glass';
import {
  CheckoutPaymentPanel,
  formatCheckoutMethods,
  getSplitTotals,
  type CardType,
  type SplitPaymentLine,
} from './CheckoutPaymentPanel';
import { PrintDocumentDialog } from '@/components/print-document-button';
import { useClientPagination } from '@/features/inventory/hooks/use-pagination';
import { formatSessionDate, formatSessionTime } from '@/features/sessions/utils/session-formatters';
import { api, ApiError } from '@/lib/api';
import { notify } from '@/lib/notify';
import { cn } from '@/lib/utils';

type Patient = {
  id: string;
  fullName: string;
  patientNumber: string;
  phone?: string;
};

type Service = {
  id: string;
  code: string;
  name: string;
  description: string | null;
  price: string;
  active: boolean;
};

/** An appointment in the selected doctor's session awaiting reception billing. */
type BillableAppointment = {
  appointmentId: string;
  bookingReference: string;
  queueDisplay: string;
  queueState?: string;
  patientId: string;
  patientName: string;
  patientNumber: string;
  sessionId: string;
  doctorId: string;
  doctorName: string;
  localDate: string;
  startAt: string;
  endAt: string;
};

function sessionOptionLabel(a: BillableAppointment): string {
  return `${formatSessionDate(a.localDate)} · ${formatSessionTime(a.startAt, a.endAt)}`;
}

/** First item for each key, in the original order. */
function uniqueBy<T>(items: T[], key: (item: T) => string): T[] {
  const seen = new Map<string, T>();
  for (const item of items) if (!seen.has(key(item))) seen.set(key(item), item);
  return [...seen.values()];
}

const CONTEXT_SELECT_CLASS =
  'h-9 w-full min-w-0 rounded-full border border-white/80 bg-white/75 px-3.5 text-xs shadow-2xs backdrop-blur-sm focus:ring-1 focus:ring-primary disabled:cursor-not-allowed disabled:opacity-50 dark:border-white/15 dark:bg-white/[0.06]';

export type CartItem = {
  clientId: string;
  itemType: 'SERVICE' | 'STOCK' | 'LAB';
  serviceId?: string;
  stockItemId?: string;
  labServiceId?: string;
  name: string;
  code: string;
  measurementType?: string;
  availableStock?: number;
  quantity: number;
  unitPrice: string;
  discount: string;
};

type PaymentMethod = 'CASH' | 'CARD_EXTERNAL' | 'BANK_TRANSFER';

type CompletedSale = {
  invoiceId: string;
  invoiceNumber: string;
  receiptId?: string;
  receiptNumber?: string;
  patientName: string;
  grandTotal: string;
  paidAmount: string;
  tenderedAmount: string;
  changeAmount: string;
  method: string;
};

type CategoryKey = 'ALL' | 'CONSULT' | 'MEDS' | 'PROCEDURES' | 'LAB' | 'OTHER';

function getCategory(svc: Service): CategoryKey {
  const code = svc.code.toUpperCase();
  const name = svc.name.toLowerCase();
  if (code.includes('DOC') || code.includes('CONSULT') || code.includes('CLINIC') || name.includes('consult')) {
    return 'CONSULT';
  }
  if (code.includes('MED') || name.includes('medicine') || name.includes('pharmacy') || name.includes('drug')) {
    return 'MEDS';
  }
  if (code.includes('NURSING') || code.includes('PROCEDURE') || name.includes('dressing') || name.includes('procedure')) {
    return 'PROCEDURES';
  }
  if (code.includes('LAB') || code.includes('TEST') || name.includes('lab') || name.includes('investigation') || name.includes('blood')) {
    return 'LAB';
  }
  return 'OTHER';
}

/** Lines every visit starts with: the doctor consultation fee and the clinic / facility fee. */
function standardVisitServices(services: Service[]): Array<{ svc: Service; fallbackPrice: string }> {
  const find = (code: string, word: string) =>
    services.find((s) => s.code === code) ?? services.find((s) => s.name.toLowerCase().includes(word));
  const doc = find('DOC_CONSULT', 'doctor');
  const clinic = find('CLINIC_FEE', 'clinic');
  const lines: Array<{ svc: Service; fallbackPrice: string }> = [];
  if (doc) lines.push({ svc: doc, fallbackPrice: '1500.00' });
  if (clinic && clinic.id !== doc?.id) lines.push({ svc: clinic, fallbackPrice: '500.00' });
  return lines;
}

function standardVisitCart(services: Service[]): CartItem[] {
  return standardVisitServices(services).map(({ svc, fallbackPrice }) => ({
    clientId: crypto.randomUUID(),
    itemType: 'SERVICE',
    serviceId: svc.id,
    name: svc.name,
    code: svc.code,
    quantity: 1,
    unitPrice: svc.price ?? fallbackPrice,
    discount: '0.00',
  }));
}

const SERVICE_ROW_ACCENTS = [
  'bg-sky-50/85 hover:bg-sky-100/75 dark:bg-sky-500/[0.09] dark:hover:bg-sky-500/[0.15]',
  'bg-emerald-50/85 hover:bg-emerald-100/75 dark:bg-emerald-500/[0.09] dark:hover:bg-emerald-500/[0.15]',
  'bg-amber-50/85 hover:bg-amber-100/75 dark:bg-amber-500/[0.09] dark:hover:bg-amber-500/[0.15]',
  'bg-violet-50/85 hover:bg-violet-100/75 dark:bg-violet-500/[0.09] dark:hover:bg-violet-500/[0.15]',
  'bg-rose-50/85 hover:bg-rose-100/75 dark:bg-rose-500/[0.09] dark:hover:bg-rose-500/[0.15]',
  'bg-indigo-50/85 hover:bg-indigo-100/75 dark:bg-indigo-500/[0.09] dark:hover:bg-indigo-500/[0.15]',
  'bg-orange-50/85 hover:bg-orange-100/75 dark:bg-orange-500/[0.09] dark:hover:bg-orange-500/[0.15]',
  'bg-teal-50/85 hover:bg-teal-100/75 dark:bg-teal-500/[0.09] dark:hover:bg-teal-500/[0.15]',
  'bg-fuchsia-50/85 hover:bg-fuchsia-100/75 dark:bg-fuchsia-500/[0.09] dark:hover:bg-fuchsia-500/[0.15]',
  'bg-lime-50/85 hover:bg-lime-100/75 dark:bg-lime-500/[0.09] dark:hover:bg-lime-500/[0.15]',
] as const;

function serviceRowAccent(key: string): string {
  let hash = 0;
  for (let i = 0; i < key.length; i += 1) {
    hash = (hash * 31 + key.charCodeAt(i)) >>> 0;
  }
  return SERVICE_ROW_ACCENTS[hash % SERVICE_ROW_ACCENTS.length]!;
}

function getServiceIcon(category: CategoryKey) {
  switch (category) {
    case 'CONSULT':
      return <Stethoscope className="size-4 text-emerald-600 dark:text-emerald-400" />;
    case 'MEDS':
      return <Pill className="size-4 text-sky-600 dark:text-sky-400" />;
    case 'PROCEDURES':
      return <Syringe className="size-4 text-amber-600 dark:text-amber-400" />;
    case 'LAB':
      return <Sparkles className="size-4 text-purple-600 dark:text-purple-400" />;
    default:
      return <Receipt className="size-4 text-muted-foreground" />;
  }
}

function isQuantityBasedItem(item: CartItem): boolean {
  if (item.itemType === 'STOCK') return true;
  if (item.itemType !== 'SERVICE') return false;
  const upper = item.code.toUpperCase();
  const lower = item.name.toLowerCase();
  return (
    upper.includes('MED') ||
    upper.includes('PROCEDURE') ||
    upper.includes('NURSING') ||
    lower.includes('medicine') ||
    lower.includes('dressing') ||
    lower.includes('procedure')
  );
}

/** One order slip line, kept on a clean, compact row with service name, price, and delete icon. */
function CartLine({
  item,
  accentClass,
  onUpdate,
  onRemove,
}: {
  item: CartItem;
  accentClass: string;
  onUpdate: (clientId: string, patch: Partial<CartItem>) => void;
  onRemove: (clientId: string) => void;
}) {
  const isStock = item.itemType === 'STOCK';
  const showQuantity = isQuantityBasedItem(item);
  const available = item.availableStock ?? 0;
  const exceedsStock = isStock && item.quantity > available;
  const [qtyText, setQtyText] = useState(String(item.quantity));

  useEffect(() => {
    setQtyText((prev) => (Number(prev) === item.quantity ? prev : String(item.quantity)));
  }, [item.quantity]);

  return (
    <div
      className={`grid items-center gap-2.5 px-3 py-2 text-xs transition-colors ${accentClass} ${showQuantity
        ? 'grid-cols-[minmax(0,1fr)_auto_auto_auto]'
        : 'grid-cols-[minmax(0,1fr)_auto_auto]'
        }`}
    >
      <div className="min-w-0">
        <p className="truncate font-medium text-foreground" title={item.name}>
          {item.name}
        </p>
        {isStock ? (
          <p
            className={`mt-0.5 text-[10px] ${exceedsStock ? 'font-medium text-destructive' : 'text-muted-foreground'
              }`}
          >
            {item.code} · Avail: {available} {item.measurementType ?? ''}
            {exceedsStock ? ' (Exceeds stock!)' : ''}
          </p>
        ) : (
          <span className="inline-block rounded bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground tabular-nums sm:hidden">
            {item.code}
          </span>
        )}
      </div>
      {showQuantity ? (
        <div className="flex shrink-0 items-center gap-1">
          <span className="text-[11px] text-muted-foreground">Qty</span>
          <Input
            type="text"
            inputMode="numeric"
            value={qtyText}
            onChange={(e) => {
              const raw = e.target.value.replace(/\D/g, '');
              setQtyText(raw);
              if (raw === '') return;
              const parsed = parseInt(raw, 10);
              if (Number.isFinite(parsed) && parsed >= 1) {
                onUpdate(item.clientId, { quantity: parsed });
              }
            }}
            onBlur={() => {
              const parsed = parseInt(qtyText, 10);
              const validQty = Number.isFinite(parsed) && parsed >= 1 ? parsed : 1;
              setQtyText(String(validQty));
              if (validQty !== item.quantity) {
                onUpdate(item.clientId, { quantity: validQty });
              }
            }}
            aria-label={`Quantity of ${item.name}`}
            className={`h-8 w-16 shrink-0 rounded-full border-white/80 bg-white/85 px-2 text-center text-xs tabular-nums shadow-2xs dark:border-white/15 dark:bg-white/[0.08] ${exceedsStock ? 'border-destructive text-destructive' : ''
              }`}
          />
        </div>
      ) : null}
      <div className="flex shrink-0 items-center gap-1.5">
        <span className="text-[11px] text-muted-foreground">LKR</span>
        <Input
          type="text"
          value={item.unitPrice}
          onChange={(e) => onUpdate(item.clientId, { unitPrice: e.target.value })}
          placeholder="Price"
          aria-label={`Price of ${item.name}`}
          className="h-8 w-24 shrink-0 rounded-full border-white/80 bg-white/85 px-3 text-right text-xs tabular-nums shadow-2xs dark:border-white/15 dark:bg-white/[0.08]"
        />
      </div>
      <button
        type="button"
        onClick={() => onRemove(item.clientId)}
        aria-label={`Remove ${item.name}`}
        className="shrink-0 cursor-pointer rounded-full p-1.5 text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive"
      >
        <Trash2 className="size-3.5" />
      </button>
    </div>
  );
}

export function PosRegister({
  onInvoiceCreated,
  onSwitchToInvoices,
}: {
  onInvoiceCreated?: () => void;
  onSwitchToInvoices?: () => void;
}) {
  const [patients, setPatients] = useState<Patient[]>([]);
  const [services, setServices] = useState<Service[]>([]);
  const [loading, setLoading] = useState(true);

  // Active selections
  const [patientId, setPatientId] = useState('');
  const [patientSearch, setPatientSearch] = useState('');
  const [patientDropdownOpen, setPatientDropdownOpen] = useState(false);
  const patientPickerRef = useRef<HTMLDivElement>(null);
  const [appointmentId, setAppointmentId] = useState('');
  const [billable, setBillable] = useState<BillableAppointment[]>([]);
  // Doctor -> session -> queue number narrow the appointment list step by step.
  const [visitDoctorId, setVisitDoctorId] = useState('');
  const [visitSessionId, setVisitSessionId] = useState('');
  const [visitQueue, setVisitQueue] = useState('');
  const [showPastSessions, setShowPastSessions] = useState(false);

  // Appointments in the doctor's session awaiting reception billing.
  const loadBillable = (includePast = showPastSessions) => {
    const qs = includePast
      ? '/clinic/billing/billable-appointments?stage=RECEPTION&includePast=true'
      : '/clinic/billing/billable-appointments?stage=RECEPTION';
    void api<{ items: BillableAppointment[] }>(qs, {
      toast: false,
    })
      .then((data) => setBillable(data.items ?? []))
      .catch(() => setBillable([]));
  };
  useEffect(() => {
    loadBillable(showPastSessions);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showPastSessions]);

  useEffect(() => {
    const onPointerDown = (e: MouseEvent) => {
      if (patientPickerRef.current && !patientPickerRef.current.contains(e.target as Node)) {
        setPatientDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    return () => document.removeEventListener('mousedown', onPointerDown);
  }, []);

  const selectedAppointment = useMemo(
    () => billable.find((a) => a.appointmentId === appointmentId) ?? null,
    [billable, appointmentId],
  );
  const doctorOptions = useMemo(
    () => uniqueBy(billable, (a) => a.doctorId).sort((a, b) => a.doctorName.localeCompare(b.doctorName)),
    [billable],
  );
  const sessionOptions = useMemo(
    () =>
      uniqueBy(
        billable.filter((a) => a.doctorId === visitDoctorId),
        (a) => a.sessionId,
      ).sort((a, b) => b.startAt.localeCompare(a.startAt)),
    [billable, visitDoctorId],
  );
  const queueOptions = useMemo(
    () =>
      uniqueBy(
        billable.filter((a) => a.sessionId === visitSessionId),
        (a) => a.queueDisplay,
      ).sort((a, b) => Number(a.queueDisplay) - Number(b.queueDisplay)),
    [billable, visitSessionId],
  );

  const handleSelectAppointment = (id: string) => {
    setError(null);
    setAppointmentId(id);
    const appt = billable.find((a) => a.appointmentId === id);
    if (!appt) return;
    // The invoice must be for the appointment's patient, so select them too.
    setPatients((prev) =>
      prev.some((p) => p.id === appt.patientId)
        ? prev
        : [{ id: appt.patientId, fullName: appt.patientName, patientNumber: appt.patientNumber }, ...prev],
    );
    setPatientSearch('');
    setPatientId(appt.patientId);
  };

  /** Unlinks the appointment, and the patient it filled in, when an earlier choice changes. */
  const unlinkAppointment = () => {
    if (selectedAppointment && patientId === selectedAppointment.patientId) setPatientId('');
    setAppointmentId('');
  };

  const handleSelectDoctor = (id: string) => {
    unlinkAppointment();
    setVisitDoctorId(id);
    setVisitSessionId('');
    setVisitQueue('');
  };

  const handleSelectSession = (id: string) => {
    unlinkAppointment();
    setVisitSessionId(id);
    setVisitQueue('');
  };

  const handleSelectQueue = (queue: string) => {
    unlinkAppointment();
    setVisitQueue(queue);
    const matches = billable.filter((a) => a.sessionId === visitSessionId && a.queueDisplay === queue);
    if (matches.length === 1) handleSelectAppointment(matches[0]!.appointmentId);
  };

  const resetVisit = () => {
    setAppointmentId('');
    setVisitDoctorId('');
    setVisitSessionId('');
    setVisitQueue('');
  };

  // Cart
  const [cart, setCart] = useState<CartItem[]>([]);
  const [activeCategory, setActiveCategory] = useState<CategoryKey>('ALL');
  const [serviceSearch, setServiceSearch] = useState('');

  // Payment
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('CASH');
  const [cardType, setCardType] = useState<CardType>('VISA');
  const [accountId, setAccountId] = useState('');
  const [tenderedInput, setTenderedInput] = useState('');
  const [splitEnabled, setSplitEnabled] = useState(false);
  const [splitLines, setSplitLines] = useState<SplitPaymentLine[]>([]);

  // Processing & Feedback
  const [processing, setProcessing] = useState(false);
  const [confirmPayOpen, setConfirmPayOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [completedSale, setCompletedSale] = useState<CompletedSale | null>(null);
  const [printPreview, setPrintPreview] = useState<{ path: string; title: string } | null>(null);

  // Load patients and billing services on mount
  useEffect(() => {
    async function init() {
      setLoading(true);
      try {
        const [patientsData, servicesData] = await Promise.all([
          api<{ items: Patient[] }>('/clinic/patients?limit=100&status=ACTIVE'),
          api<{ items: Service[] }>('/clinic/billing/services'),
        ]);
        setPatients(patientsData.items ?? []);
        const active = (servicesData.items ?? []).filter((s) => s.active);
        setServices(active);

        // Pre-seed cart with the standard visit fees if empty
        const initial = standardVisitCart(active);
        if (initial.length > 0) {
          setCart(initial);
        }
      } catch (err) {
        setError(err instanceof ApiError ? err.message : 'Failed to load reception billing data');
      } finally {
        setLoading(false);
      }
    }
    void init();
  }, []);

  // Selected patient details
  const selectedPatient = useMemo(
    () => patients.find((p) => p.id === patientId),
    [patients, patientId],
  );

  // Filtered patients for dropdown/search
  const filteredPatients = useMemo(() => {
    if (!patientSearch.trim()) return patients.slice(0, 30);
    const q = patientSearch.toLowerCase();
    return patients
      .filter((p) => p.fullName.toLowerCase().includes(q) || p.patientNumber.toLowerCase().includes(q))
      .slice(0, 30);
  }, [patients, patientSearch]);

  // Filtered services for catalog grid
  const filteredServices = useMemo(() => {
    return services.filter((s) => {
      const matchCat = activeCategory === 'ALL' || getCategory(s) === activeCategory;
      const matchSearch =
        !serviceSearch.trim() ||
        s.name.toLowerCase().includes(serviceSearch.toLowerCase()) ||
        s.code.toLowerCase().includes(serviceSearch.toLowerCase());
      return matchCat && matchSearch;
    });
  }, [services, activeCategory, serviceSearch]);

  // Deterministic, non-repeating accent color per service so each service keeps the same color everywhere.
  const serviceAccentMap = useMemo(() => {
    const map = new Map<string, string>();
    services.forEach((svc, i) => {
      map.set(svc.id, SERVICE_ROW_ACCENTS[i % SERVICE_ROW_ACCENTS.length]!);
    });
    return map;
  }, [services]);

  const getItemAccent = (item: CartItem) =>
    (item.serviceId ? serviceAccentMap.get(item.serviceId) : undefined) ??
    serviceRowAccent(item.serviceId ?? item.stockItemId ?? item.labServiceId ?? item.clientId);

  const servicesPager = useClientPagination(filteredServices, 10);

  // Cart operations
  const addToCart = (svc: Service) => {
    setError(null);
    setCart((prev) => {
      const existing = prev.find((item) => item.itemType === 'SERVICE' && item.serviceId === svc.id);
      if (existing) return prev;
      return [
        ...prev,
        {
          clientId: crypto.randomUUID(),
          itemType: 'SERVICE',
          serviceId: svc.id,
          name: svc.name,
          code: svc.code,
          quantity: 1,
          unitPrice: svc.price ?? '0.00',
          discount: '0.00',
        },
      ];
    });
  };

  const updateCartItem = (clientId: string, patch: Partial<CartItem>) => {
    setError(null);
    setCart((prev) =>
      prev.map((item) => (item.clientId === clientId ? { ...item, ...patch } : item)),
    );
  };

  const removeCartItem = (clientId: string) => {
    setCart((prev) => prev.filter((item) => item.clientId !== clientId));
  };

  const clearCart = () => {
    setCart([]);
    setError(null);
  };

  const loadStandardVisit = () => {
    setCart(standardVisitCart(services));
  };

  // The slip keeps the standard fees on top and lists everything else in a scrollable section.
  const standardServiceIds = useMemo(
    () => new Set(standardVisitServices(services).map(({ svc }) => svc.id)),
    [services],
  );
  const standardLines = cart.filter(
    (item) => item.itemType === 'SERVICE' && item.serviceId && standardServiceIds.has(item.serviceId),
  );
  const additionalLines = cart.filter(
    (item) => !(item.itemType === 'SERVICE' && item.serviceId && standardServiceIds.has(item.serviceId)),
  );

  // Financial calculations
  const subtotal = useMemo(() => {
    return cart.reduce((acc, item) => {
      const amt = Number(item.unitPrice) || 0;
      const qty = Math.max(1, item.quantity || 1);
      return acc + amt * qty;
    }, 0);
  }, [cart]);

  const discountTotal = useMemo(() => {
    return cart.reduce((acc, item) => {
      const disc = Number(item.discount) || 0;
      return acc + disc;
    }, 0);
  }, [cart]);

  const grandTotal = useMemo(() => {
    return Math.max(0, subtotal - discountTotal);
  }, [subtotal, discountTotal]);

  // Cash tendered calculation
  const tenderedNumber = Number(tenderedInput) || grandTotal;
  const isShortCash = paymentMethod === 'CASH' && tenderedInput.trim() !== '' && Number(tenderedInput) < grandTotal;

  const validateCartStock = (): string | null => {
    for (const item of cart) {
      if (item.itemType === 'STOCK') {
        const avail = item.availableStock ?? 0;
        if (avail <= 0) {
          return `${item.name} is out of stock (Available: 0).`;
        }
        if (item.quantity < 1) {
          return `Quantity for ${item.name} must be at least 1.`;
        }
        if (item.quantity > avail) {
          return `Requested quantity (${item.quantity}) for ${item.name} exceeds available stock (${avail} ${item.measurementType ?? ''}).`;
        }
        if (item.quantity > 99) {
          return `Maximum quantity per line is 99.`;
        }
      }
    }
    return null;
  };

  const buildInvoiceItemsPayload = () =>
    cart.map((item) => ({
      itemType: item.itemType,
      serviceId: item.itemType === 'SERVICE' ? item.serviceId : undefined,
      stockItemId: item.itemType === 'STOCK' ? item.stockItemId : undefined,
      labServiceId: item.itemType === 'LAB' ? item.labServiceId : undefined,
      description:
        item.itemType === 'STOCK'
          ? `${item.name}${item.measurementType ? ` (${item.measurementType})` : ''}`
          : item.itemType === 'LAB'
            ? `${item.name} (${item.code})`
            : undefined,
      quantity: item.quantity,
      unitPrice: item.unitPrice.trim() || '0.00',
      discount: item.discount.trim() || '0.00',
    }));

  // Checkout Handler: Charge & Issue Receipt
  const handleChargeAndIssue = async () => {
    setError(null);
    if (!patientId) {
      const message = 'Please select a patient before charging the bill.';
      setError(message);
      notify.validation(message);
      return;
    }
    if (cart.length === 0) {
      const message = 'Cart is empty. Please add at least one item from the catalog.';
      setError(message);
      notify.validation(message);
      return;
    }
    const stockValidationError = validateCartStock();
    if (stockValidationError) {
      notify.validation(stockValidationError);
      return;
    }
    if (!splitEnabled && isShortCash) {
      const message = 'Tendered cash is less than the Grand Total.';
      setError(message);
      notify.validation(message);
      return;
    }

    if (splitEnabled) {
      const splitTotals = getSplitTotals(splitLines, grandTotal);
      if (splitLines.length === 0 || splitTotals.hasInvalidLine) {
        const message = 'Enter a valid amount greater than zero for every payment line.';
        setError(message);
        notify.validation(message);
        return;
      }
      if (splitTotals.isOverpaid) {
        const message = `Split payments (LKR ${splitTotals.allocated.toFixed(2)}) exceed the Grand Total (LKR ${grandTotal.toFixed(2)}).`;
        setError(message);
        notify.validation(message);
        return;
      }
      if (!splitTotals.isBalanced) {
        const message = `Split payments must equal the Grand Total (LKR ${splitTotals.remaining.toFixed(2)} remaining).`;
        setError(message);
        notify.validation(message);
        return;
      }
    }

    setProcessing(true);
    try {
      const payload = splitEnabled
        ? {
            patientId,
            appointmentId: appointmentId.trim() || undefined,
            invoiceType: 'RECEPTION',
            items: buildInvoiceItemsPayload(),
            payments: splitLines.map((line) => ({
              method: line.method,
              cardType: line.method === 'CARD_EXTERNAL' ? line.cardType ?? 'VISA' : undefined,
              amount: Number.parseFloat(line.amount).toFixed(2),
              accountId: line.accountId || undefined,
            })),
            idempotencyKey: crypto.randomUUID(),
          }
        : {
            patientId,
            appointmentId: appointmentId.trim() || undefined,
            invoiceType: 'RECEPTION',
            items: buildInvoiceItemsPayload(),
            method: paymentMethod,
            cardType: paymentMethod === 'CARD_EXTERNAL' ? cardType : undefined,
            accountId: accountId || undefined,
            idempotencyKey: crypto.randomUUID(),
          };

      const checkedOut = await api<{
        id: string;
        invoiceNumber: string;
        invoiceTotal: string;
        paymentId?: string;
        receiptNumber?: string;
        payments: Array<{ id: string; receipt_number: string; amount: string; method: string }>;
      }>('/clinic/invoices/checkout', {
        method: 'POST',
        json: payload,
      });

      const receipt = checkedOut.payments?.[0];
      const settledTotal = Number.parseFloat(checkedOut.invoiceTotal) || grandTotal;
      const settledChange =
        !splitEnabled && paymentMethod === 'CASH' && tenderedNumber > settledTotal
          ? tenderedNumber - settledTotal
          : 0;
      const displayMethod = splitEnabled
        ? formatCheckoutMethods(splitLines.map((l) => l.method))
        : paymentMethod;

      setCompletedSale({
        invoiceId: checkedOut.id,
        invoiceNumber: checkedOut.invoiceNumber,
        receiptId: checkedOut.paymentId ?? receipt?.id,
        receiptNumber: checkedOut.receiptNumber ?? receipt?.receipt_number,
        patientName: selectedPatient?.fullName ?? 'Patient',
        grandTotal: settledTotal.toFixed(2),
        paidAmount: settledTotal.toFixed(2),
        tenderedAmount: splitEnabled ? settledTotal.toFixed(2) : tenderedNumber.toFixed(2),
        changeAmount: settledChange.toFixed(2),
        method: displayMethod,
      });

      onInvoiceCreated?.();
      loadBillable();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to process POS checkout');
    } finally {
      setProcessing(false);
    }
  };

  // Save Draft (Pay Later) Handler
  const handleSaveDraft = async () => {
    setError(null);
    if (!patientId) {
      const message = 'Please select a patient before saving draft.';
      setError(message);
      notify.validation(message);
      return;
    }
    if (cart.length === 0) {
      const message = 'Cart is empty. Please add items to invoice.';
      setError(message);
      notify.validation(message);
      return;
    }
    const stockValidationError = validateCartStock();
    if (stockValidationError) {
      notify.validation(stockValidationError);
      return;
    }

    setProcessing(true);
    try {
      await api<{ id: string }>('/clinic/invoices', {
        method: 'POST',
        json: {
          patientId,
          appointmentId: appointmentId.trim() || undefined,
          invoiceType: 'RECEPTION',
          items: buildInvoiceItemsPayload(),
        },
      });

      onInvoiceCreated?.();
      loadBillable();
      onSwitchToInvoices?.();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to save draft invoice');
    } finally {
      setProcessing(false);
    }
  };

  const handleNextPatient = () => {
    setCompletedSale(null);
    setPatientId('');
    resetVisit();
    setTenderedInput('');
    setAccountId('');
    setSplitEnabled(false);
    setSplitLines([]);
    loadStandardVisit();
  };

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-[7fr_5fr] xl:grid-cols-[65fr_35fr]">
      {/* ======================================================== */}
      {/* LEFT PANEL: Patient Selection & Service Catalog          */}
      {/* ======================================================== */}
      <div className="min-w-0 space-y-4">
        {/* Patient & Appointment Context Card */}
        <Card className={LIQUID_GLASS_CARD}>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center justify-between text-sm font-semibold">
              <span className="flex items-center gap-2.5">
                <div className={cn(GLASS_ICON_CIRCLE, 'size-8')}>
                  <UserCheck className="size-4 text-[var(--doctor-accent-text,#2563EB)]" />
                </div>
                Patient &amp; Visit
              </span>
              {patientId || appointmentId || patientSearch ? (
                <button
                  type="button"
                  onClick={() => {
                    resetVisit();
                    setPatientId('');
                    setPatientSearch('');
                  }}
                  className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-full border border-white/80 bg-white/65 px-3 text-xs font-medium text-[var(--doctor-accent-text,#2563EB)] shadow-2xs hover:bg-white dark:border-white/15 dark:bg-white/[0.06]"
                >
                  <RotateCcw className="size-3" />
                  Reset
                </button>
              ) : null}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="space-y-2.5" ref={patientPickerRef}>
              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-3.5 z-10 size-3.5 -translate-y-1/2 text-muted-foreground" />
                <Input
                  placeholder="Search & choose patient by name, phone or ID..."
                  value={patientSearch}
                  onFocus={() => setPatientDropdownOpen(true)}
                  onChange={(e) => {
                    setPatientSearch(e.target.value);
                    setPatientDropdownOpen(true);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') setPatientDropdownOpen(false);
                  }}
                  className="h-9 rounded-full border-white/80 bg-white/75 pr-8 pl-9 text-xs shadow-2xs backdrop-blur-sm dark:border-white/15 dark:bg-white/[0.06]"
                />
                {patientSearch ? (
                  <button
                    type="button"
                    aria-label="Clear patient search"
                    onClick={() => setPatientSearch('')}
                    className="absolute top-1/2 right-3 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                  >
                    <X className="size-3.5" />
                  </button>
                ) : null}

                {patientDropdownOpen ? (
                  <div className="absolute z-20 mt-1.5 max-h-60 w-full overflow-y-auto rounded-2xl border border-white/80 bg-white/95 p-1 shadow-lg backdrop-blur-xl dark:border-white/15 dark:bg-slate-900/95">
                    {filteredPatients.length === 0 ? (
                      <p className="px-3 py-4 text-center text-xs text-muted-foreground">
                        No matching patients found
                      </p>
                    ) : (
                      filteredPatients.map((p) => {
                        const isSelected = p.id === patientId;
                        return (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => {
                              const matchingAppts = billable.filter((a) => a.patientId === p.id);
                              if (matchingAppts.length === 1) {
                                handleSelectAppointment(matchingAppts[0]!.appointmentId);
                              } else {
                                setPatientId(p.id);
                                if (selectedAppointment && selectedAppointment.patientId !== p.id) {
                                  resetVisit();
                                }
                              }
                              setPatientSearch('');
                              setPatientDropdownOpen(false);
                            }}
                            className={`flex w-full items-center justify-between gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs transition-colors cursor-pointer ${isSelected ? 'bg-primary/10 text-primary' : 'hover:bg-muted/60'
                              }`}
                          >
                            <div className="flex min-w-0 items-center gap-2.5">
                              <PatientAvatar
                                patientId={p.id}
                                displayName={p.fullName}
                                size="sm"
                                className="shrink-0"
                              />
                              <div className="min-w-0">
                                <p className="truncate font-medium text-foreground">{p.fullName}</p>
                                <p className="truncate text-[11px] text-muted-foreground tabular-nums">
                                  {p.patientNumber}
                                  {p.phone ? ` · ${p.phone}` : ''}
                                </p>
                              </div>
                            </div>
                            {isSelected ? <CheckCircle2 className="size-3.5 shrink-0 text-primary" /> : null}
                          </button>
                        );
                      })
                    )}
                  </div>
                ) : null}
              </div>

              {selectedPatient ? (
                <div className="flex items-center justify-between gap-3 rounded-2xl border border-white/75 bg-white/55 px-3.5 py-2.5 backdrop-blur-sm dark:border-white/12 dark:bg-white/[0.05]">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <PatientAvatar
                      patientId={selectedPatient.id}
                      displayName={selectedPatient.fullName}
                      size="default"
                      className="shrink-0"
                    />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-foreground">
                        {selectedPatient.fullName}
                      </p>
                      <p className="truncate text-[11px] text-muted-foreground tabular-nums">
                        {selectedPatient.patientNumber}
                        {selectedPatient.phone ? ` · ${selectedPatient.phone}` : ''}
                      </p>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <Badge tone="active">Registered</Badge>
                    <button
                      type="button"
                      aria-label="Clear selected patient"
                      onClick={() => {
                        setPatientId('');
                        resetVisit();
                      }}
                      className="rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
                    >
                      <X className="size-3.5" />
                    </button>
                  </div>
                </div>
              ) : null}
            </div>

            {/* Appointments in the doctor's session awaiting reception billing */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label className="text-xs text-muted-foreground">
                  Appointment (Optional) ·{' '}
                  {billable.length ? `${billable.length} awaiting reception billing` : 'no appointments awaiting billing'}
                </Label>
                <button
                  type="button"
                  onClick={() => loadBillable()}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-white/80 bg-white/65 px-2.5 py-0.5 text-[11px] font-medium text-[var(--doctor-accent-text,#2563EB)] shadow-2xs transition-colors hover:bg-white dark:border-white/15 dark:bg-white/[0.06]"
                >
                  Refresh list
                </button>
              </div>
              <div className="flex items-center justify-end gap-2">
                <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-muted-foreground select-none">
                  <input
                    type="checkbox"
                    className="h-3.5 w-3.5 rounded border-input accent-primary"
                    checked={showPastSessions}
                    onChange={(e) => {
                      const next = e.target.checked;
                      setShowPastSessions(next);
                      setVisitSessionId('');
                      setVisitQueue('');
                      setAppointmentId('');
                    }}
                  />
                  Show past sessions
                </label>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="space-y-1">
                  <Label
                    htmlFor="pos-visit-doctor"
                    className="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase"
                  >
                    Doctor
                  </Label>
                  <Select
                    value={visitDoctorId || '__NONE__'}
                    disabled={doctorOptions.length === 0}
                    onValueChange={(val) => handleSelectDoctor(val === '__NONE__' ? '' : val)}
                  >
                    <SelectTrigger id="pos-visit-doctor" className={CONTEXT_SELECT_CLASS}>
                      <SelectValue placeholder="-- Select Doctor --" />
                    </SelectTrigger>
                    <SelectContent className="rounded-2xl border-white/80 bg-white/95 backdrop-blur-xl dark:border-white/15 dark:bg-slate-900/95">
                      <SelectItem value="__NONE__">-- Select Doctor --</SelectItem>
                      {doctorOptions.map((a) => (
                        <SelectItem key={a.doctorId} value={a.doctorId}>
                          {a.doctorName}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label
                    htmlFor="pos-visit-session"
                    className="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase"
                  >
                    Consultation Session
                  </Label>
                  <Select
                    value={visitSessionId || '__NONE__'}
                    disabled={!visitDoctorId}
                    onValueChange={(val) => handleSelectSession(val === '__NONE__' ? '' : val)}
                  >
                    <SelectTrigger id="pos-visit-session" className={CONTEXT_SELECT_CLASS}>
                      <SelectValue placeholder="-- Select Consultation Session --" />
                    </SelectTrigger>
                    <SelectContent className="rounded-2xl border-white/80 bg-white/95 backdrop-blur-xl dark:border-white/15 dark:bg-slate-900/95">
                      <SelectItem value="__NONE__">-- Select Consultation Session --</SelectItem>
                      {sessionOptions.map((a) => (
                        <SelectItem key={a.sessionId} value={a.sessionId}>
                          {sessionOptionLabel(a)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label
                    htmlFor="pos-visit-queue"
                    className="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase"
                  >
                    Queue / Appointment
                  </Label>
                  <Select
                    value={visitQueue || '__NONE__'}
                    disabled={!visitSessionId}
                    onValueChange={(val) => handleSelectQueue(val === '__NONE__' ? '' : val)}
                  >
                    <SelectTrigger id="pos-visit-queue" className={CONTEXT_SELECT_CLASS}>
                      <SelectValue placeholder="-- Select Queue Number --" />
                    </SelectTrigger>
                    <SelectContent className="rounded-2xl border-white/80 bg-white/95 backdrop-blur-xl dark:border-white/15 dark:bg-slate-900/95">
                      <SelectItem value="__NONE__">-- Select Queue Number --</SelectItem>
                      {queueOptions.map((a) => (
                        <SelectItem key={a.queueDisplay} value={a.queueDisplay}>
                          {a.queueDisplay} · {a.patientName} ({a.queueState ?? 'BOOKED'})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Service Catalog Section */}
        <Card className={cn(LIQUID_GLASS_CARD, 'overflow-hidden')}>
          <CardHeader className="space-y-3 border-b border-white/60 pb-4 dark:border-white/10">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle className="flex items-center gap-2.5 text-sm font-semibold">
                <div className={cn(GLASS_ICON_CIRCLE, 'size-8')}>
                  <Sparkles className="size-4 text-[var(--doctor-accent-text,#2563EB)]" />
                </div>
                Add Services
              </CardTitle>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={loadStandardVisit}
                className="h-8 cursor-pointer gap-1.5 rounded-full border-white/80 bg-white/65 px-3 text-xs font-semibold text-slate-700 shadow-2xs backdrop-blur-sm hover:bg-white dark:border-white/15 dark:bg-white/[0.06] dark:text-slate-200"
              >
                <RotateCcw className="size-3" />
                Reset Standard Visit
              </Button>
            </div>

            {/* Category Filter Pills & Search */}
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    ['ALL', 'All Items'],
                    ['CONSULT', 'Consultation'],
                    ['MEDS', 'Medicines'],
                    ['PROCEDURES', 'Procedures'],
                    ['LAB', 'Lab Tests'],
                  ] as const
                ).map(([cat, label]) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setActiveCategory(cat)}
                    className={cn(
                      'h-8 cursor-pointer rounded-full border px-3.5 text-xs font-semibold transition-all',
                      activeCategory === cat
                        ? 'border-[var(--doctor-accent,#2563EB)]/35 bg-[var(--doctor-accent-soft,rgba(37,99,235,0.12))] text-[var(--doctor-accent-text,#2563EB)] shadow-2xs'
                        : 'border-white/80 bg-white/65 text-slate-700 hover:bg-white dark:border-white/15 dark:bg-white/[0.06] dark:text-slate-200',
                    )}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-3.5 z-10 size-3.5 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={serviceSearch}
                  onChange={(e) => setServiceSearch(e.target.value)}
                  placeholder="Search services..."
                  className="h-9 rounded-full border-white/80 bg-white/75 pl-9 text-xs shadow-2xs backdrop-blur-sm dark:border-white/15 dark:bg-white/[0.06]"
                />
              </div>
            </div>
          </CardHeader>

          <CardContent className="p-0">
            {loading ? (
              <div className="flex h-36 items-center justify-center gap-2 text-xs text-muted-foreground">
                <RefreshCw className="size-4 animate-spin text-primary" />
                <span>Loading catalog...</span>
              </div>
            ) : (
              <>
                {/* Services Catalog table (full-bleed, sticky header) */}
                <Table className="table-fixed" containerClassName="max-h-[420px] overflow-y-auto">
                  <TableHeader className="sticky top-0 z-10 bg-white/85 backdrop-blur-md dark:bg-slate-900/85">
                    <TableRow className="border-white/50 bg-white/40 hover:bg-white/40 dark:border-white/10 dark:bg-white/[0.03] dark:hover:bg-white/[0.03]">
                      <TableHead className="h-10 w-[46%] py-2 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase first:pl-6 last:pr-6">
                        Service / Item
                      </TableHead>
                      <TableHead className="hidden h-10 w-[22%] py-2 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase sm:table-cell">
                        Code
                      </TableHead>
                      <TableHead className="h-10 w-[18%] py-2 text-right text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                        Price (LKR)
                      </TableHead>
                      <TableHead className="h-10 w-[14%] py-2 text-right text-[11px] font-semibold tracking-wider text-muted-foreground uppercase first:pl-6 last:pr-6">
                        <span className="sr-only">Add to bill</span>
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredServices.length === 0 ? (
                      <TableRow className="border-white/50 dark:border-white/10">
                        <TableCell colSpan={4} className="py-10 text-center text-xs text-muted-foreground">
                          No services found
                        </TableCell>
                      </TableRow>
                    ) : (
                      servicesPager.pagedItems.map((svc) => {
                        const isInCart = cart.some((c) => c.itemType === 'SERVICE' && c.serviceId === svc.id);
                        const alreadyAdded = isInCart;
                        const rowAccent = serviceAccentMap.get(svc.id) ?? serviceRowAccent(svc.id);
                        return (
                          <TableRow
                            key={svc.id}
                            className={`border-white/50 transition-colors dark:border-white/10 ${rowAccent}`}
                          >
                            <TableCell className="w-[46%] py-2.5 whitespace-normal first:pl-6 last:pr-6" title={svc.description ?? undefined}>
                              <div className="flex items-center gap-2.5">
                                <span className="shrink-0">{getServiceIcon(getCategory(svc))}</span>
                                <span className="text-xs font-medium text-foreground">{svc.name}</span>
                              </div>
                            </TableCell>
                            <TableCell className="hidden w-[22%] py-2.5 text-[11px] text-muted-foreground tabular-nums sm:table-cell">
                              {svc.code}
                            </TableCell>
                            <TableCell className="w-[18%] py-2.5 text-right text-xs font-semibold tabular-nums">
                              {Number(svc.price).toLocaleString('en-US', { minimumFractionDigits: 2 })}
                            </TableCell>
                            <TableCell className="w-[14%] py-2.5 text-right first:pl-6 last:pr-6">
                              {alreadyAdded ? (
                                <span className="inline-flex items-center rounded-full bg-white/80 px-2.5 py-0.5 text-[11px] font-medium text-muted-foreground shadow-2xs dark:bg-white/10">
                                  Added
                                </span>
                              ) : (
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="xs"
                                  onClick={() => addToCart(svc)}
                                  aria-label={`Add ${svc.name}`}
                                  className="cursor-pointer rounded-full px-2.5 text-primary hover:bg-white/75"
                                >
                                  <Plus className="size-3" /> Add
                                </Button>
                              )}
                            </TableCell>
                          </TableRow>
                        );
                      })
                    )}
                  </TableBody>
                </Table>
                <div className="border-t border-white/50 bg-white/30 px-6 py-3 dark:border-white/10 dark:bg-white/[0.02]">
                  <TablePagination
                    variant="compact"
                    total={servicesPager.total}
                    limit={servicesPager.limit}
                    offset={servicesPager.offset}
                    pageSizeOptions={[5, 10, 20, 30]}
                    onPageChange={servicesPager.setOffset}
                    onLimitChange={servicesPager.onLimitChange}
                  />
                </div>
              </>
            )}
          </CardContent>
        </Card>
      </div>

      {/* ======================================================== */}
      {/* RIGHT PANEL: Live POS Order Slip & Checkout              */}
      {/* ======================================================== */}
      <div className="min-w-0 space-y-4 lg:sticky lg:top-[4.5rem] lg:self-start">
        <Card className={cn(LIQUID_GLASS_CARD, 'flex flex-col overflow-hidden lg:max-h-[calc(100vh-5.5rem)]')}>
          <CardHeader className="flex shrink-0 flex-row items-center justify-between border-b border-white/60 pb-3 dark:border-white/10">
            <div className="flex items-center gap-2.5">
              <div className={cn(GLASS_ICON_CIRCLE, 'size-8')}>
                <Receipt className="size-4 text-[var(--doctor-accent-text,#2563EB)]" />
              </div>
              <CardTitle className="text-sm font-semibold">Invoice</CardTitle>
              <Badge tone="suspended" className="rounded-full text-[10px]">Draft</Badge>
              {selectedPatient ? (
                <span className="hidden text-xs text-muted-foreground sm:inline">
                  · {selectedPatient.fullName}
                </span>
              ) : null}
            </div>
            {cart.length > 0 ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={clearCart}
                className="h-7 cursor-pointer gap-1 rounded-full px-2.5 text-xs text-destructive hover:bg-destructive/10"
              >
                <Trash2 className="size-3.5" />
                Clear All
              </Button>
            ) : null}
          </CardHeader>

          <CardContent className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto pt-3.5">
            {error ? (
              <div className="flex shrink-0 items-center gap-2 rounded-2xl border border-destructive/30 bg-destructive/10 p-2.5 text-xs text-destructive">
                <AlertCircle className="size-4 shrink-0" />
                <span>{error}</span>
              </div>
            ) : null}

            {/* Fixed standard fees + independently scrollable additional services */}
            <div className="flex shrink-0 flex-col">
              {cart.length === 0 ? (
                <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300/80 bg-white/45 py-10 text-center text-muted-foreground backdrop-blur-sm dark:border-white/15 dark:bg-white/[0.03]">
                  <div className={cn(GLASS_ICON_CIRCLE, 'mb-2.5 size-10')}>
                    <Receipt className="size-4 text-[var(--doctor-accent-text,#2563EB)]" />
                  </div>
                  <p className="text-xs font-semibold text-foreground">No items in invoice</p>
                  <p className="mt-0.5 text-[11px]">Click items from the catalog to add them.</p>
                </div>
              ) : (
                <div className="flex min-h-0 flex-1 flex-col gap-2.5">
                  {standardLines.length > 0 ? (
                    <div className="shrink-0 overflow-hidden rounded-2xl border border-white/75 bg-white/55 backdrop-blur-sm dark:border-white/12 dark:bg-white/[0.04]">
                      <div className="flex items-center justify-between border-b border-white/50 bg-white/40 px-3.5 py-1.5 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase dark:border-white/10 dark:bg-white/[0.03]">
                        <span>Standard Visit Fees</span>
                        <span>Price (LKR)</span>
                      </div>
                      <div className="divide-y divide-white/50 dark:divide-white/10">
                        {standardLines.map((item) => (
                          <CartLine
                            key={item.clientId}
                            item={item}
                            accentClass={getItemAccent(item)}
                            onUpdate={updateCartItem}
                            onRemove={removeCartItem}
                          />
                        ))}
                      </div>
                    </div>
                  ) : null}
                  <div className="flex min-h-0 flex-1 flex-col space-y-1.5">
                    <div className="flex shrink-0 items-center justify-between text-xs font-medium text-muted-foreground">
                      <span>
                        Additional services &amp; items
                        {additionalLines.length > 0 ? ` (${additionalLines.length})` : ''}
                      </span>
                    </div>
                    {additionalLines.length === 0 ? (
                      <p className="rounded-2xl border border-dashed border-slate-300/80 bg-white/40 px-3 py-3 text-center text-[11px] text-muted-foreground dark:border-white/15 dark:bg-white/[0.03]">
                        Add services or items from the catalog.
                      </p>
                    ) : (
                      <div className="flex min-h-0 flex-1 flex-col gap-1.5">
                        <div className="flex shrink-0 items-center justify-between rounded-2xl border border-white/75 bg-white/45 px-3.5 py-1.5 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase dark:border-white/12 dark:bg-white/[0.04]">
                          <span>Item</span>
                          <span>Price (LKR)</span>
                        </div>
                        <div className="min-h-0 flex-1 overflow-y-auto pr-2">
                          <div className="divide-y divide-white/50 overflow-hidden rounded-2xl border border-white/75 bg-white/55 backdrop-blur-sm dark:divide-white/10 dark:border-white/12 dark:bg-white/[0.04]">
                            {additionalLines.map((item) => (
                              <CartLine
                                key={item.clientId}
                                item={item}
                                accentClass={getItemAccent(item)}
                                onUpdate={updateCartItem}
                                onRemove={removeCartItem}
                              />
                            ))}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Financial Summary */}
            <div className="shrink-0 space-y-1.5 rounded-2xl border border-white/75 bg-white/55 px-3.5 py-2.5 text-xs backdrop-blur-sm dark:border-white/12 dark:bg-white/[0.04]">
              <div className="flex justify-between text-muted-foreground">
                <span>Subtotal</span>
                <span className="font-medium text-foreground tabular-nums">LKR {subtotal.toFixed(2)}</span>
              </div>
              {discountTotal > 0 ? (
                <div className="flex justify-between text-emerald-600 dark:text-emerald-400">
                  <span>Discounts</span>
                  <span className="tabular-nums">- LKR {discountTotal.toFixed(2)}</span>
                </div>
              ) : null}
              <div className="flex justify-between border-t border-white/60 pt-1.5 text-base font-bold text-foreground dark:border-white/10">
                <span>Grand Total</span>
                <span className="text-emerald-600 tabular-nums dark:text-emerald-400">
                  LKR {grandTotal.toFixed(2)}
                </span>
              </div>
            </div>

            {/* Payment Method Selector */}
            <CheckoutPaymentPanel
              glass
              grandTotal={grandTotal}
              paymentMethod={paymentMethod}
              onPaymentMethodChange={setPaymentMethod}
              cardType={cardType}
              onCardTypeChange={setCardType}
              accountId={accountId}
              onAccountIdChange={setAccountId}
              tenderedCash={tenderedInput}
              onTenderedCashChange={setTenderedInput}
              splitEnabled={splitEnabled}
              onSplitEnabledChange={setSplitEnabled}
              splitLines={splitLines}
              onSplitLinesChange={setSplitLines}
              cashInputLabel="Amount Payable (LKR)"
            />

            {/* Action Buttons: Save as Draft (left) | Charge & Issue (right, emerald) */}
            <div className="flex shrink-0 gap-2.5 pt-0.5">
              <Button
                type="button"
                variant="outline"
                size="default"
                disabled={processing || cart.length === 0 || !patientId}
                onClick={() => void handleSaveDraft()}
                className="h-10 flex-1 cursor-pointer rounded-full border-white/80 bg-white/75 px-4 text-xs font-semibold shadow-2xs hover:bg-white dark:border-white/15 dark:bg-white/[0.06]"
              >
                Save as Draft
              </Button>

              <Button
                type="button"
                size="default"
                disabled={processing || cart.length === 0 || !patientId}
                onClick={() => setConfirmPayOpen(true)}
                className="h-10 flex-[2] min-w-0 cursor-pointer gap-1.5 rounded-full bg-emerald-600 px-4 text-xs font-semibold text-white shadow-sm hover:bg-emerald-700"
              >
                <Printer className="size-3.5 shrink-0" />
                <span className="truncate">
                  {processing ? 'Processing...' : `Charge & Issue (LKR ${grandTotal.toFixed(2)})`}
                </span>
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>

      <PaymentConfirmDialog
        open={confirmPayOpen}
        onOpenChange={setConfirmPayOpen}
        title="Confirm Reception Payment"
        description="Please verify the payment details before charging and issuing the invoice."
        amount={grandTotal}
        loading={processing}
        confirmLabel="Confirm & Pay"
        rows={[
          {
            label: 'Method',
            value: splitEnabled
              ? formatCheckoutMethods(splitLines.map((l) => l.method))
              : formatCheckoutMethods([paymentMethod]),
          },
          { label: 'Items', value: `${cart.length}` },
        ]}
        onConfirm={async () => {
          setConfirmPayOpen(false);
          await handleChargeAndIssue();
        }}
      />

      {/* ======================================================== */}
      {/* MODAL: POS Receipt & Completion Dialog                   */}
      {/* ======================================================== */}
      {completedSale ? (
        <Dialog
          open={!printPreview}
          onOpenChange={(open) => {
            if (!open && !printPreview) handleNextPatient();
          }}
        >
          <DialogContent className="rounded-3xl border-white/80 bg-white/90 backdrop-blur-xl sm:max-w-md dark:border-white/15 dark:bg-slate-900/90">
            <DialogHeader className="text-center">
              <div className="mx-auto mb-2 flex size-12 items-center justify-center rounded-full border border-emerald-200/80 bg-emerald-500/15 text-emerald-600 shadow-2xs dark:border-emerald-400/25 dark:bg-emerald-500/20 dark:text-emerald-400">
                <CheckCircle2 className="size-6" />
              </div>
              <DialogTitle className="text-lg font-bold">Payment Settled Successfully!</DialogTitle>
              <DialogDescription className="text-xs">
                Invoice and payment receipt have been recorded.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-2.5 rounded-2xl border border-white/75 bg-white/60 p-4 text-xs backdrop-blur-sm dark:border-white/12 dark:bg-white/[0.04]">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Patient:</span>
                <span className="font-semibold">{completedSale.patientName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Invoice No:</span>
                <span className="font-medium tabular-nums">{completedSale.invoiceNumber}</span>
              </div>
              {completedSale.receiptNumber ? (
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Receipt No:</span>
                  <span className="font-medium tabular-nums">{completedSale.receiptNumber}</span>
                </div>
              ) : null}
              <div className="flex justify-between">
                <span className="text-muted-foreground">Payment Method:</span>
                <span className="font-medium">{completedSale.method}</span>
              </div>
              <div className="flex justify-between border-t border-white/60 pt-2.5 text-sm font-bold dark:border-white/10">
                <span>Amount Paid:</span>
                <span className="text-emerald-600 tabular-nums dark:text-emerald-400">
                  LKR {completedSale.paidAmount}
                </span>
              </div>
              {Number(completedSale.changeAmount) > 0 ? (
                <div className="flex justify-between text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                  <span>Change Given:</span>
                  <span className="tabular-nums">LKR {completedSale.changeAmount}</span>
                </div>
              ) : null}
            </div>

            <DialogFooter className="flex flex-col gap-2 sm:flex-row">
              {completedSale.receiptId ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    setPrintPreview({
                      path: `/clinic/payments/${completedSale.receiptId}/receipt`,
                      title: `Receipt ${completedSale.receiptNumber ?? ''}`.trim(),
                    })
                  }
                  className="h-9 cursor-pointer gap-1.5 rounded-full border-white/80 bg-white/75 px-3.5 text-xs font-semibold shadow-2xs hover:bg-white dark:border-white/15 dark:bg-white/[0.06]"
                >
                  <Printer className="size-3.5" />
                  Print Receipt
                </Button>
              ) : null}
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() =>
                  setPrintPreview({
                    path: `/clinic/invoices/${completedSale.invoiceId}/print`,
                    title: `Invoice ${completedSale.invoiceNumber}`,
                  })
                }
                className="h-9 cursor-pointer gap-1.5 rounded-full border-white/80 bg-white/75 px-3.5 text-xs font-semibold shadow-2xs hover:bg-white dark:border-white/15 dark:bg-white/[0.06]"
              >
                <FileText className="size-3.5" />
                Print bill
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={handleNextPatient}
                className="h-9 cursor-pointer rounded-full bg-[var(--doctor-accent,#2563EB)] px-4 text-xs font-semibold text-[var(--doctor-accent-fg,#FFFFFF)] shadow-sm hover:bg-[var(--doctor-accent-hover,#1D4ED8)] hover:text-white"
              >
                Next Patient
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      ) : null}

      <PrintDocumentDialog
        open={!!printPreview}
        onOpenChange={(open) => {
          if (!open) setPrintPreview(null);
        }}
        path={printPreview?.path ?? null}
        title={printPreview?.title ?? 'Print preview'}
        description="Preview this bill on this page, then print or save it as a PDF."
        extraPaymentInfo={
          completedSale && completedSale.method === 'CASH'
            ? {
                cashTendered: completedSale.tenderedAmount,
                changeDue: completedSale.changeAmount,
              }
            : undefined
        }
      />
    </div>
  );
}
