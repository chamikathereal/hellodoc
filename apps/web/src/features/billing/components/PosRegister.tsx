import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Banknote,
  CheckCircle2,
  CreditCard,
  Building2,
  FileText,
  FlaskConical,
  Package,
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
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { TablePagination } from '@/components/ui/table-pagination';
import { PrintDocumentDialog } from '@/components/print-document-button';
import { SearchableSelect } from '@/features/inventory/components/searchable-select';
import { useClientPagination } from '@/features/inventory/hooks/use-pagination';
import type { LabService } from '@/features/lab/types';
import { formatSessionDate, formatSessionTime } from '@/features/sessions/utils/session-formatters';
import { api, ApiError } from '@/lib/api';
import { notify } from '@/lib/notify';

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

type StockItem = {
  id: string;
  brandId: string;
  brandName: string;
  name: string;
  measurementType: string;
  buyingPrice: string;
  sellingPrice: string;
  currentStock: number;
  sellableStock?: number;
  expiredStock?: number;
  nearestExpiryDate?: string | null;
  active: boolean;
};

type PrescriptionItem = {
  stock_item_id?: string | null;
  medicine_name: string;
  strength?: string | null;
  dose?: string | null;
  frequency?: string | null;
  duration?: string | null;
  quantity?: string | null;
  instructions?: string | null;
};

type Prescription = {
  id: string;
  status: string;
  items: PrescriptionItem[];
};

/** An appointment whose prescription is signed and that has not been billed yet. */
type BillableAppointment = {
  appointmentId: string;
  bookingReference: string;
  queueDisplay: string;
  patientId: string;
  patientName: string;
  patientNumber: string;
  sessionId: string;
  doctorId: string;
  doctorName: string;
  localDate: string;
  startAt: string;
  endAt: string;
  signedAt: string | null;
  medicines: Array<{ medicine_name: string; dose: string | null; frequency: string | null }>;
};

function sessionOptionLabel(a: BillableAppointment): string {
  return `${formatSessionDate(a.localDate)} · ${formatSessionTime(a.startAt, a.endAt)}`;
}

function appointmentOptionLabel(a: BillableAppointment): string {
  return `${a.patientName} (${a.patientNumber}) · ${a.bookingReference}`;
}

/** First item for each key, in the original order. */
function uniqueBy<T>(items: T[], key: (item: T) => string): T[] {
  const seen = new Map<string, T>();
  for (const item of items) if (!seen.has(key(item))) seen.set(key(item), item);
  return [...seen.values()];
}

const CONTEXT_SELECT_CLASS =
  'h-8 w-full min-w-0 rounded-md border border-input bg-background px-3 text-xs focus:ring-1 focus:ring-primary disabled:cursor-not-allowed disabled:opacity-50';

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
  onUpdate,
  onRemove,
}: {
  item: CartItem;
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
      className={`grid items-center gap-2.5 py-2.5 text-xs ${
        showQuantity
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
            className={`mt-0.5 text-[10px] ${
              exceedsStock ? 'font-medium text-destructive' : 'text-muted-foreground'
            }`}
          >
            {item.code} · Avail: {available} {item.measurementType ?? ''}
            {exceedsStock ? ' (Exceeds stock!)' : ''}
          </p>
        ) : (
          <span className="inline-block rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground sm:hidden">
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
            className={`h-8 w-16 shrink-0 px-2 text-center font-mono text-xs ${
              exceedsStock ? 'border-destructive text-destructive' : ''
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
          className="h-8 w-24 shrink-0 px-2.5 text-right font-mono text-xs"
        />
      </div>
      <button
        type="button"
        onClick={() => onRemove(item.clientId)}
        aria-label={`Remove ${item.name}`}
        className="shrink-0 rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive cursor-pointer"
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
  const [stockItems, setStockItems] = useState<StockItem[]>([]);
  const [labServices, setLabServices] = useState<LabService[]>([]);
  const [loading, setLoading] = useState(true);

  // Active selections
  const [patientId, setPatientId] = useState('');
  const [patientSearch, setPatientSearch] = useState('');
  const [patientDropdownOpen, setPatientDropdownOpen] = useState(false);
  const patientPickerRef = useRef<HTMLDivElement>(null);
  const [appointmentId, setAppointmentId] = useState('');
  const [rx, setRx] = useState<Prescription | null>(null);
  const [labRequests, setLabRequests] = useState<
    Array<{ id: string; labServiceId: string; serviceCode: string; name: string; sellingPrice: string; notes: string | null }>
  >([]);
  const [billable, setBillable] = useState<BillableAppointment[]>([]);
  // Doctor -> session -> queue number narrow the appointment list step by step.
  const [visitDoctorId, setVisitDoctorId] = useState('');
  const [visitSessionId, setVisitSessionId] = useState('');
  const [visitQueue, setVisitQueue] = useState('');

  // Signed-prescription appointments waiting for billing (the cashier bills them here).
  const loadBillable = () => {
    void api<{ items: BillableAppointment[] }>('/clinic/billing/billable-appointments', { toast: false })
      .then((data) => setBillable(data.items ?? []))
      .catch(() => setBillable([]));
  };
  useEffect(() => {
    loadBillable();
  }, []);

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
  const appointmentOptions = useMemo(
    () => billable.filter((a) => a.sessionId === visitSessionId && a.queueDisplay === visitQueue),
    [billable, visitSessionId, visitQueue],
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
  const [catalogMode, setCatalogMode] = useState<'SERVICES' | 'STOCK' | 'LAB'>('SERVICES');
  const [activeCategory, setActiveCategory] = useState<CategoryKey>('ALL');
  const [serviceSearch, setServiceSearch] = useState('');
  const [stockSearch, setStockSearch] = useState('');
  const [stockBrandFilter, setStockBrandFilter] = useState('ALL');
  const [labSearch, setLabSearch] = useState('');

  // Payment
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('CASH');
  const [tenderedInput, setTenderedInput] = useState('');

  // Processing & Feedback
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [completedSale, setCompletedSale] = useState<CompletedSale | null>(null);
  const [printPreview, setPrintPreview] = useState<{ path: string; title: string } | null>(null);

  const loadStockItems = () => {
    void api<{ items: StockItem[] }>('/clinic/inventory/stock-items?activeOnly=true', { toast: false })
      .then((data) => setStockItems(data.items ?? []))
      .catch(() => setStockItems([]));
  };

  // Load patients, billing services, and stock items on mount
  useEffect(() => {
    async function init() {
      setLoading(true);
      try {
        const [patientsData, servicesData, stockData, labData] = await Promise.all([
          api<{ items: Patient[] }>('/clinic/patients?limit=100&status=ACTIVE'),
          api<{ items: Service[] }>('/clinic/billing/services'),
          api<{ items: StockItem[] }>('/clinic/inventory/stock-items?activeOnly=true', { toast: false }).catch(
            () => ({ items: [] as StockItem[] }),
          ),
          api<{ items: LabService[] }>('/clinic/lab/services?activeOnly=true', { toast: false }).catch(
            () => ({ items: [] as LabService[] }),
          ),
        ]);
        setPatients(patientsData.items ?? []);
        const active = (servicesData.items ?? []).filter((s) => s.active);
        setServices(active);
        setStockItems(stockData.items ?? []);
        setLabServices(labData.items ?? []);

        // Pre-seed cart with the standard visit fees if empty
        const initial = standardVisitCart(active);
        if (initial.length > 0) {
          setCart(initial);
        }
      } catch (err) {
        setError(err instanceof ApiError ? err.message : 'Failed to load POS data');
      } finally {
        setLoading(false);
      }
    }
    void init();
  }, []);

  const autoFilledApptRef = useRef<string | null>(null);
  const [rxLoadedApptId, setRxLoadedApptId] = useState<string | null>(null);
  const [labLoadedApptId, setLabLoadedApptId] = useState<string | null>(null);

  // Check for prescriptions & doctor-ordered lab requests whenever appointmentId is entered
  useEffect(() => {
    const trimmed = appointmentId.trim();
    if (!trimmed || trimmed.length < 32) {
      autoFilledApptRef.current = null;
      setRxLoadedApptId(null);
      setLabLoadedApptId(null);
      setRx(null);
      setLabRequests([]);
      return;
    }
    let cancelled = false;
    void api<Prescription | null>(`/clinic/appointments/${trimmed}/prescription`, { toast: false })
      .then((data) => {
        if (!cancelled) {
          setRx(data);
          setRxLoadedApptId(trimmed);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setRx(null);
          setRxLoadedApptId(trimmed);
        }
      });
    void api<{
      items: Array<{ id: string; labServiceId: string; serviceCode: string; name: string; sellingPrice: string; notes: string | null }>;
    }>(`/clinic/lab/appointments/${trimmed}/requests`, { toast: false })
      .then((data) => {
        if (!cancelled) {
          setLabRequests(data.items ?? []);
          setLabLoadedApptId(trimmed);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setLabRequests([]);
          setLabLoadedApptId(trimmed);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [appointmentId]);

  // Auto-fill POS cart with prescribed clinic stock medicines and doctor-ordered lab tests for the selected appointment
  useEffect(() => {
    const trimmed = appointmentId.trim();
    if (
      loading ||
      !trimmed ||
      trimmed.length < 32 ||
      rxLoadedApptId !== trimmed ||
      labLoadedApptId !== trimmed ||
      autoFilledApptRef.current === trimmed
    ) {
      return;
    }
    autoFilledApptRef.current = trimmed;

    const addedStockCount = { count: 0 };
    const addedLabCount = { count: 0 };

    setCart((prev) => {
      const next = [...prev];

      for (const req of labRequests) {
        if (next.some((c) => c.itemType === 'LAB' && c.labServiceId === req.labServiceId)) continue;
        const found = labServices.find((ls) => ls.id === req.labServiceId);
        next.push({
          clientId: crypto.randomUUID(),
          itemType: 'LAB',
          labServiceId: req.labServiceId,
          name: `${found?.name ?? req.name} (${found?.serviceCode ?? req.serviceCode})`,
          code: found?.serviceCode ?? req.serviceCode,
          quantity: 1,
          unitPrice: found?.sellingPrice ?? req.sellingPrice,
          discount: '0.00',
        });
        addedLabCount.count += 1;
      }

      if (rx?.items?.length) {
        for (const item of rx.items) {
          if (!item.stock_item_id) continue;
          if (next.some((c) => c.itemType === 'STOCK' && c.stockItemId === item.stock_item_id)) {
            continue;
          }
          const stock = stockItems.find((s) => s.id === item.stock_item_id);
          if (!stock) continue;
          const avail = stock.sellableStock ?? stock.currentStock;
          const parsedQty = parseInt(item.quantity ?? '1', 10);
          const qty = Number.isFinite(parsedQty) && parsedQty >= 1 ? parsedQty : 1;
          next.push({
            clientId: crypto.randomUUID(),
            itemType: 'STOCK',
            stockItemId: stock.id,
            name: `${stock.name} (${stock.measurementType})`,
            code: stock.brandName,
            measurementType: stock.measurementType,
            availableStock: avail,
            quantity: qty,
            unitPrice: stock.sellingPrice,
            discount: '0.00',
          });
          addedStockCount.count += 1;
        }
      }

      return next;
    });

    if (addedStockCount.count > 0 || addedLabCount.count > 0) {
      const parts: string[] = [];
      if (addedStockCount.count > 0) parts.push(`${addedStockCount.count} prescribed medicine(s)`);
      if (addedLabCount.count > 0) parts.push(`${addedLabCount.count} lab test(s)`);
      notify.success(`Auto-filled ${parts.join(' and ')} from doctor's order`);
    }
  }, [appointmentId, rxLoadedApptId, labLoadedApptId, loading, rx, labRequests, labServices, stockItems]);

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

  const stockBrandOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const item of stockItems) {
      if (item.brandId && item.brandName) {
        map.set(item.brandId, item.brandName);
      }
    }
    return [
      { value: 'ALL', label: 'All Brands' },
      ...Array.from(map.entries())
        .sort((a, b) => a[1].localeCompare(b[1]))
        .map(([value, label]) => ({ value, label })),
    ];
  }, [stockItems]);

  // Filtered stock items for catalog grid
  const filteredStockItems = useMemo(() => {
    const q = stockSearch.trim().toLowerCase();
    return stockItems.filter((s) => {
      if (stockBrandFilter !== 'ALL' && s.brandId !== stockBrandFilter) {
        return false;
      }
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        s.measurementType.toLowerCase().includes(q)
      );
    });
  }, [stockItems, stockSearch, stockBrandFilter]);

  const filteredLabServices = useMemo(() => {
    const q = labSearch.trim().toLowerCase();
    if (!q) return labServices;
    return labServices.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.serviceCode.toLowerCase().includes(q),
    );
  }, [labServices, labSearch]);

  const servicesPager = useClientPagination(filteredServices, 10);
  const stockPager = useClientPagination(filteredStockItems, 10);
  const labPager = useClientPagination(filteredLabServices, 10);

  const addLabServiceToCart = (labSvc: LabService) => {
    setError(null);
    setCart((prev) => {
      const existing = prev.find((item) => item.itemType === 'LAB' && item.labServiceId === labSvc.id);
      if (existing) {
        return prev.map((item) =>
          item.clientId === existing.clientId
            ? { ...item, quantity: Math.min(99, item.quantity + 1) }
            : item,
        );
      }
      return [
        ...prev,
        {
          clientId: crypto.randomUUID(),
          itemType: 'LAB',
          labServiceId: labSvc.id,
          name: labSvc.name,
          code: labSvc.serviceCode,
          quantity: 1,
          unitPrice: labSvc.sellingPrice,
          discount: '0.00',
        },
      ];
    });
  };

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

  const addStockToCart = (stock: StockItem) => {
    setError(null);
    const sellable = stock.sellableStock ?? stock.currentStock;
    const expired = stock.expiredStock ?? 0;
    if (sellable <= 0) {
      if (expired > 0) {
        notify.validation(`${stock.name} has no sellable stock (all ${expired} ${stock.measurementType} are expired).`);
      } else {
        notify.validation(`${stock.name} is out of stock (Available: 0).`);
      }
      return;
    }
    const existing = cart.find((item) => item.itemType === 'STOCK' && item.stockItemId === stock.id);
    if (existing) {
      if (existing.quantity + 1 > sellable) {
        notify.validation(`Cannot add more ${stock.name}: only ${sellable} ${stock.measurementType} sellable in stock.`);
        return;
      }
      if (existing.quantity + 1 > 99) {
        notify.validation('Maximum quantity per invoice line is 99.');
        return;
      }
      setCart((prev) =>
        prev.map((item) =>
          item.clientId === existing.clientId ? { ...item, quantity: item.quantity + 1 } : item,
        ),
      );
      return;
    }
    setCart((prev) => [
      ...prev,
      {
        clientId: crypto.randomUUID(),
        itemType: 'STOCK',
        stockItemId: stock.id,
        name: stock.name,
        code: stock.brandName,
        measurementType: stock.measurementType,
        availableStock: sellable,
        quantity: 1,
        unitPrice: stock.sellingPrice,
        discount: '0.00',
      },
    ]);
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
  const changeDue = Math.max(0, tenderedNumber - grandTotal);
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
    if (isShortCash) {
      const message = 'Tendered cash is less than the Grand Total.';
      setError(message);
      notify.validation(message);
      return;
    }

    setProcessing(true);
    try {
      // Step 1: Create Invoice
      const created = await api<{ id: string }>('/clinic/invoices', {
        method: 'POST',
        json: {
          patientId,
          appointmentId: appointmentId.trim() || undefined,
          items: buildInvoiceItemsPayload(),
        },
      });

      // Step 2: Issue Invoice (locks and gives sequential INV-...)
      const issued = await api<{
        id: string;
        invoiceNumber: string;
        invoiceTotal: string;
      }>(`/clinic/invoices/${created.id}/issue`, {
        method: 'POST',
        json: {},
      });

      // Step 3: Record Payment & Settle
      const paid = await api<{
        id: string;
        invoiceNumber: string;
        payments: Array<{ id: string; receipt_number: string; amount: string; method: string }>;
      }>(`/clinic/invoices/${created.id}/payments`, {
        method: 'POST',
        json: {
          amount: grandTotal.toFixed(2),
          method: paymentMethod,
          idempotencyKey: crypto.randomUUID(),
        },
      });

      const receipt = paid.payments?.[0];

      setCompletedSale({
        invoiceId: issued.id,
        invoiceNumber: issued.invoiceNumber,
        receiptId: receipt?.id,
        receiptNumber: receipt?.receipt_number,
        patientName: selectedPatient?.fullName ?? 'Patient',
        grandTotal: grandTotal.toFixed(2),
        paidAmount: grandTotal.toFixed(2),
        changeAmount: changeDue.toFixed(2),
        method: paymentMethod,
      });

      onInvoiceCreated?.();
      loadBillable();
      loadStockItems();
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
    setRx(null);
    setTenderedInput('');
    loadStandardVisit();
    loadStockItems();
  };

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
      {/* ======================================================== */}
      {/* LEFT PANEL: Patient Selection & Service Catalog          */}
      {/* ======================================================== */}
      <div className="min-w-0 space-y-4 lg:col-span-6 xl:col-span-5">
        {/* Patient & Appointment Context Card */}
        <Card className="border-border shadow-none">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center justify-between text-sm font-semibold">
              <span className="flex items-center gap-2">
                <UserCheck className="size-4 text-primary" />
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
                  className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline cursor-pointer"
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
                <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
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
                  className="h-9 pl-8 pr-8 text-xs"
                />
                {patientSearch ? (
                  <button
                    type="button"
                    aria-label="Clear patient search"
                    onClick={() => setPatientSearch('')}
                    className="absolute top-1/2 right-2.5 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                  >
                    <X className="size-3.5" />
                  </button>
                ) : null}

                {patientDropdownOpen ? (
                  <div className="absolute z-20 mt-1.5 max-h-60 w-full overflow-y-auto rounded-xl border border-border bg-popover p-1 shadow-md">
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
                            className={`flex w-full items-center justify-between gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs transition-colors cursor-pointer ${
                              isSelected ? 'bg-primary/10 text-primary' : 'hover:bg-muted/60'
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
                                <p className="truncate font-mono text-[11px] text-muted-foreground">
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
                <div className="flex items-center justify-between gap-3 rounded-xl border border-border bg-muted/25 px-3 py-2.5">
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
                      <p className="truncate font-mono text-[11px] text-muted-foreground">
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

            {/* Appointment with a signed prescription, waiting for billing */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label className="text-xs text-muted-foreground">
                  Appointment (Optional) ·{' '}
                  {billable.length ? `${billable.length} ready for billing` : 'no completed appointments waiting'}
                </Label>
                <button
                  type="button"
                  onClick={loadBillable}
                  className="text-[10px] text-muted-foreground hover:underline"
                >
                  Refresh list
                </button>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label htmlFor="pos-visit-doctor" className="text-xs text-muted-foreground">
                    Doctor
                  </Label>
                  <select
                    id="pos-visit-doctor"
                    className={CONTEXT_SELECT_CLASS}
                    value={visitDoctorId}
                    disabled={doctorOptions.length === 0}
                    onChange={(e) => handleSelectDoctor(e.target.value)}
                  >
                    <option value="">-- Select Doctor --</option>
                    {doctorOptions.map((a) => (
                      <option key={a.doctorId} value={a.doctorId}>
                        {a.doctorName}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <Label htmlFor="pos-visit-session" className="text-xs text-muted-foreground">
                    Consultation Session
                  </Label>
                  <select
                    id="pos-visit-session"
                    className={CONTEXT_SELECT_CLASS}
                    value={visitSessionId}
                    disabled={!visitDoctorId}
                    onChange={(e) => handleSelectSession(e.target.value)}
                  >
                    <option value="">-- Select Consultation Session --</option>
                    {sessionOptions.map((a) => (
                      <option key={a.sessionId} value={a.sessionId}>
                        {sessionOptionLabel(a)}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <Label htmlFor="pos-visit-queue" className="text-xs text-muted-foreground">
                    Queue Number
                  </Label>
                  <select
                    id="pos-visit-queue"
                    className={CONTEXT_SELECT_CLASS}
                    value={visitQueue}
                    disabled={!visitSessionId}
                    onChange={(e) => handleSelectQueue(e.target.value)}
                  >
                    <option value="">-- Select Queue Number --</option>
                    {queueOptions.map((a) => (
                      <option key={a.queueDisplay} value={a.queueDisplay}>
                        {a.queueDisplay}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <Label htmlFor="pos-visit-appointment" className="text-xs text-muted-foreground">
                    Patient Appointment
                  </Label>
                  <select
                    id="pos-visit-appointment"
                    className={CONTEXT_SELECT_CLASS}
                    value={appointmentId}
                    disabled={!visitQueue}
                    onChange={(e) =>
                      e.target.value ? handleSelectAppointment(e.target.value) : unlinkAppointment()
                    }
                  >
                    <option value="">-- Select Patient Appointment --</option>
                    {appointmentOptions.map((a) => (
                      <option key={a.appointmentId} value={a.appointmentId}>
                        {appointmentOptionLabel(a)}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            {/* Doctor-Ordered Lab Requests Notice Pill if Detected */}
            {labRequests.length > 0 ? (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-violet-500/30 bg-violet-500/10 p-2.5 text-xs text-violet-950 dark:text-violet-200">
                <div className="flex items-center gap-2">
                  <FlaskConical className="size-4 text-violet-600 dark:text-violet-400" />
                  <span>
                    <strong className="font-semibold">{labRequests.length} Doctor Ordered Lab Test{labRequests.length === 1 ? '' : 's'}</strong>:{' '}
                    {labRequests.map((r) => r.name).join(', ')}
                  </span>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-7 text-xs bg-background/80"
                  onClick={() => {
                    for (const req of labRequests) {
                      const found = labServices.find((ls) => ls.id === req.labServiceId);
                      if (found) {
                        addLabServiceToCart(found);
                      } else {
                        addLabServiceToCart({
                          id: req.labServiceId,
                          serviceCode: req.serviceCode,
                          name: req.name,
                          sellingPrice: req.sellingPrice,
                          active: true,
                          items: [],
                          additionalCosts: [],
                          itemsCost: '0.00',
                          additionalCostTotal: '0.00',
                          totalServiceCost: '0.00',
                          estimatedProfit: req.sellingPrice,
                          createdAt: '',
                          updatedAt: '',
                        });
                      }
                    }
                  }}
                >
                  Include Lab Tests in Bill
                </Button>
              </div>
            ) : null}

            {/* Prescriptions Notice Pill if Detected */}
            {rx && rx.items.length > 0 ? (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-teal-500/30 bg-teal-500/10 p-2.5 text-xs text-teal-950 dark:text-teal-200">
                <div className="flex items-center gap-2">
                  <Pill className="size-4 text-teal-600 dark:text-teal-400" />
                  <span>
                    <strong className="font-semibold">{rx.items.length} Doctor Prescribed Medicines</strong> detected for this visit:{' '}
                    {rx.items
                      .map((item) => [item.medicine_name, item.dose, item.frequency].filter(Boolean).join(' '))
                      .join(', ')}
                  </span>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-7 text-xs bg-background/80"
                  onClick={() => {
                    const medSvc = services.find((s) => s.code === 'MEDICINES');
                    if (medSvc) addToCart(medSvc);
                  }}
                >
                  Include Medicines in Bill
                </Button>
              </div>
            ) : null}
          </CardContent>
        </Card>

        {/* Service & Stock Catalog Section */}
        <Card className="border-border shadow-none">
          <CardHeader className="space-y-3 pb-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle className="flex items-center gap-2 text-sm font-semibold">
                <Sparkles className="size-4 text-primary" />
                Add Services &amp; Stock
              </CardTitle>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={loadStandardVisit}
                className="h-7 gap-1 text-xs text-muted-foreground hover:text-foreground"
              >
                <RotateCcw className="size-3" />
                Reset Standard Visit
              </Button>
            </div>

            {/* Mode Switcher: Services vs Stock Items vs Lab Services */}
            <div className="grid grid-cols-3 gap-1 rounded-lg bg-muted p-1">
              <button
                type="button"
                onClick={() => setCatalogMode('SERVICES')}
                className={`flex items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                  catalogMode === 'SERVICES'
                    ? 'bg-background text-foreground shadow-xs'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                <Stethoscope className="size-3.5" />
                Services
              </button>
              <button
                type="button"
                onClick={() => setCatalogMode('STOCK')}
                className={`flex items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                  catalogMode === 'STOCK'
                    ? 'bg-background text-foreground shadow-xs'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                <Package className="size-3.5" />
                Stock Items
              </button>
              <button
                type="button"
                onClick={() => setCatalogMode('LAB')}
                className={`flex items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                  catalogMode === 'LAB'
                    ? 'bg-background text-foreground shadow-xs'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                <FlaskConical className="size-3.5" />
                Lab Services
              </button>
            </div>

            {/* Category Filter Pills & Search */}
            {catalogMode === 'SERVICES' ? (
              <div className="space-y-2">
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
                    <Button
                      key={cat}
                      type="button"
                      size="sm"
                      variant={activeCategory === cat ? 'default' : 'outline'}
                      onClick={() => setActiveCategory(cat)}
                      className="h-7 cursor-pointer px-2.5 text-xs"
                    >
                      {label}
                    </Button>
                  ))}
                </div>

                <div className="relative">
                  <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    value={serviceSearch}
                    onChange={(e) => setServiceSearch(e.target.value)}
                    placeholder="Search services..."
                    className="h-8 pl-8 text-xs"
                  />
                </div>
              </div>
            ) : catalogMode === 'STOCK' ? (
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-[200px_1fr]">
                <SearchableSelect
                  value={stockBrandFilter}
                  onValueChange={(value) => {
                    setStockBrandFilter(value || 'ALL');
                    stockPager.setOffset(0);
                  }}
                  options={stockBrandOptions}
                  placeholder="All Brands"
                  searchPlaceholder="Search brand..."
                  triggerClassName="h-8 text-xs"
                />
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    value={stockSearch}
                    onChange={(e) => {
                      setStockSearch(e.target.value);
                      stockPager.setOffset(0);
                    }}
                    placeholder="Search by medicine name..."
                    className="h-8 pl-8 pr-8 text-xs"
                  />
                  {(stockSearch || stockBrandFilter !== 'ALL') && (
                    <button
                      type="button"
                      aria-label="Clear stock filters"
                      onClick={() => {
                        setStockSearch('');
                        setStockBrandFilter('ALL');
                        stockPager.setOffset(0);
                      }}
                      className="absolute top-1/2 right-2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                    >
                      <X className="size-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={labSearch}
                  onChange={(e) => setLabSearch(e.target.value)}
                  placeholder="Search lab tests by name or code..."
                  className="h-8 pl-8 text-xs"
                />
              </div>
            )}
          </CardHeader>

          <CardContent>
            {loading ? (
              <div className="flex h-36 items-center justify-center text-xs text-muted-foreground gap-2">
                <RefreshCw className="size-4 animate-spin text-primary" />
                <span>Loading catalog...</span>
              </div>
            ) : catalogMode === 'SERVICES' ? (
              <>
                {/* Services Catalog table */}
                <Table containerClassName="max-h-[420px] overflow-y-auto rounded-lg border border-border">
                <TableHeader className="sticky top-0 z-10 bg-muted">
                  <TableRow className="hover:bg-transparent">
                    <TableHead className="h-8 px-3">Service / Item</TableHead>
                    <TableHead className="hidden h-8 px-3 sm:table-cell">Code</TableHead>
                    <TableHead className="h-8 px-3 text-right">Price (LKR)</TableHead>
                    <TableHead className="h-8 w-20 px-3 text-right">
                      <span className="sr-only">Add to bill</span>
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredServices.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={4} className="py-8 text-center text-xs text-muted-foreground">
                        No services found
                      </TableCell>
                    </TableRow>
                  ) : (
                    servicesPager.pagedItems.map((svc) => {
                      const isInCart = cart.some((c) => c.itemType === 'SERVICE' && c.serviceId === svc.id);
                      const alreadyAdded = isInCart;
                      return (
                        <TableRow key={svc.id} className={isInCart ? 'bg-primary/5 dark:bg-primary/10' : undefined}>
                          <TableCell className="px-3 py-1.5 whitespace-normal" title={svc.description ?? undefined}>
                            <div className="flex items-center gap-2">
                              <span className="shrink-0">{getServiceIcon(getCategory(svc))}</span>
                              <span className="text-xs font-medium text-foreground">{svc.name}</span>
                            </div>
                          </TableCell>
                          <TableCell className="hidden px-3 py-1.5 font-mono text-[10px] text-muted-foreground sm:table-cell">
                            {svc.code}
                          </TableCell>
                          <TableCell className="px-3 py-1.5 text-right text-xs font-semibold tabular-nums">
                            {Number(svc.price).toLocaleString('en-US', { minimumFractionDigits: 2 })}
                          </TableCell>
                          <TableCell className="px-3 py-1.5 text-right">
                            <Button
                              type="button"
                              variant="ghost"
                              size="xs"
                              disabled={alreadyAdded}
                              onClick={() => addToCart(svc)}
                              aria-label={alreadyAdded ? `${svc.name} added` : `Add ${svc.name}`}
                              className="cursor-pointer text-primary"
                            >
                              {alreadyAdded ? (
                                'Added'
                              ) : (
                                <>
                                  <Plus className="size-3" /> Add
                                </>
                              )}
                            </Button>
                          </TableCell>
                        </TableRow>
                      );
                    })
                  )}
                </TableBody>
              </Table>
                <div className="mt-3">
                  <TablePagination
                    total={servicesPager.total}
                    limit={servicesPager.limit}
                    offset={servicesPager.offset}
                    pageSizeOptions={[5, 10, 20, 30]}
                    onPageChange={servicesPager.setOffset}
                    onLimitChange={servicesPager.onLimitChange}
                  />
                </div>
              </>
            ) : catalogMode === 'STOCK' ? (
              <>
                {/* Stock Items Catalog table */}
                <Table containerClassName="max-h-[420px] overflow-y-auto rounded-lg border border-border">
                <TableHeader className="sticky top-0 z-10 bg-muted">
                  <TableRow className="hover:bg-transparent">
                    <TableHead className="h-8 px-3">Stock Item</TableHead>
                    <TableHead className="h-8 px-3 text-right">Available</TableHead>
                    <TableHead className="h-8 px-3 text-right">Price (LKR)</TableHead>
                    <TableHead className="h-8 w-20 px-3 text-right">
                      <span className="sr-only">Add to bill</span>
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredStockItems.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={4} className="py-8 text-center text-xs text-muted-foreground">
                        No stock items found
                      </TableCell>
                    </TableRow>
                  ) : (
                    stockPager.pagedItems.map((stock) => {
                      const inCart = cart.find((c) => c.itemType === 'STOCK' && c.stockItemId === stock.id);
                      const sellable = stock.sellableStock ?? stock.currentStock;
                      const expiredOnly = sellable <= 0 && (stock.expiredStock ?? 0) > 0;
                      const outOfStock = sellable <= 0;
                      return (
                        <TableRow key={stock.id} className={inCart ? 'bg-primary/5 dark:bg-primary/10' : undefined}>
                          <TableCell className="px-3 py-1.5 whitespace-normal">
                            <div className="flex items-center gap-2">
                              <Pill className="size-4 shrink-0 text-sky-600 dark:text-sky-400" />
                              <div className="min-w-0">
                                <p className="text-xs font-medium text-foreground">{stock.name}</p>
                                <p className="text-[10px] text-muted-foreground">
                                  {stock.brandName} · {stock.measurementType}
                                </p>
                              </div>
                            </div>
                          </TableCell>
                          <TableCell className="px-3 py-1.5 text-right">
                            {expiredOnly ? (
                              <Badge tone="failed" className="text-[10px]">
                                Expired (0 sellable)
                              </Badge>
                            ) : outOfStock ? (
                              <Badge tone="suspended" className="text-[10px]">
                                Out of stock (0)
                              </Badge>
                            ) : (
                              <span className="font-mono text-xs font-medium text-emerald-600 dark:text-emerald-400">
                                {sellable} {stock.measurementType}
                              </span>
                            )}
                          </TableCell>
                          <TableCell className="px-3 py-1.5 text-right text-xs font-semibold tabular-nums">
                            {Number(stock.sellingPrice).toLocaleString('en-US', { minimumFractionDigits: 2 })}
                          </TableCell>
                          <TableCell className="px-3 py-1.5 text-right">
                            <Button
                              type="button"
                              variant="ghost"
                              size="xs"
                              disabled={outOfStock}
                              onClick={() => addStockToCart(stock)}
                              aria-label={`Add ${stock.name}`}
                              className={`cursor-pointer ${
                                outOfStock ? 'text-muted-foreground opacity-60' : 'text-primary'
                              }`}
                            >
                              {inCart ? (
                                `+1 (${inCart.quantity})`
                              ) : (
                                <>
                                  <Plus className="size-3" /> Add
                                </>
                              )}
                            </Button>
                          </TableCell>
                        </TableRow>
                      );
                    })
                  )}
                </TableBody>
              </Table>
                <div className="mt-3">
                  <TablePagination
                    total={stockPager.total}
                    limit={stockPager.limit}
                    offset={stockPager.offset}
                    pageSizeOptions={[5, 10, 20, 30]}
                    onPageChange={stockPager.setOffset}
                    onLimitChange={stockPager.onLimitChange}
                  />
                </div>
              </>
            ) : (
              <>
                {/* Lab Services Catalog table */}
                <Table containerClassName="max-h-[420px] overflow-y-auto rounded-lg border border-border">
                  <TableHeader className="sticky top-0 z-10 bg-muted">
                    <TableRow className="hover:bg-transparent">
                      <TableHead className="h-8 px-3">Lab Test</TableHead>
                      <TableHead className="hidden h-8 px-3 sm:table-cell">Code</TableHead>
                      <TableHead className="h-8 px-3 text-right">Price (LKR)</TableHead>
                      <TableHead className="h-8 w-20 px-3 text-right">
                        <span className="sr-only">Add to bill</span>
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredLabServices.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={4} className="py-8 text-center text-xs text-muted-foreground">
                          No active lab services found
                        </TableCell>
                      </TableRow>
                    ) : (
                      labPager.pagedItems.map((labSvc) => {
                        const inCart = cart.find(
                          (c) => c.itemType === 'LAB' && c.labServiceId === labSvc.id,
                        );
                        return (
                          <TableRow
                            key={labSvc.id}
                            className={inCart ? 'bg-primary/5 dark:bg-primary/10' : undefined}
                          >
                            <TableCell className="px-3 py-1.5 whitespace-normal">
                              <div className="flex items-center gap-2">
                                <FlaskConical className="size-4 shrink-0 text-violet-600 dark:text-violet-400" />
                                <div className="min-w-0">
                                  <p className="text-xs font-medium text-foreground">{labSvc.name}</p>
                                  <p className="text-[10px] text-muted-foreground">
                                    {labSvc.items.length} consumable{labSvc.items.length === 1 ? '' : 's'}
                                  </p>
                                </div>
                              </div>
                            </TableCell>
                            <TableCell className="hidden px-3 py-1.5 font-mono text-xs text-muted-foreground sm:table-cell">
                              {labSvc.serviceCode}
                            </TableCell>
                            <TableCell className="px-3 py-1.5 text-right text-xs font-semibold tabular-nums">
                              {Number(labSvc.sellingPrice).toLocaleString('en-US', {
                                minimumFractionDigits: 2,
                              })}
                            </TableCell>
                            <TableCell className="px-3 py-1.5 text-right">
                              <Button
                                type="button"
                                variant="ghost"
                                size="xs"
                                onClick={() => addLabServiceToCart(labSvc)}
                                aria-label={`Add ${labSvc.name}`}
                                className="cursor-pointer text-primary"
                              >
                                {inCart ? (
                                  `+1 (${inCart.quantity})`
                                ) : (
                                  <>
                                    <Plus className="size-3" /> Add
                                  </>
                                )}
                              </Button>
                            </TableCell>
                          </TableRow>
                        );
                      })
                    )}
                  </TableBody>
                </Table>
                <div className="mt-3">
                  <TablePagination
                    total={labPager.total}
                    limit={labPager.limit}
                    offset={labPager.offset}
                    pageSizeOptions={[5, 10, 20, 30]}
                    onPageChange={labPager.setOffset}
                    onLimitChange={labPager.onLimitChange}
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
      <div className="min-w-0 space-y-4 lg:col-span-6 xl:col-span-7">
        <Card className="flex flex-col overflow-hidden border-border shadow-none lg:sticky lg:top-4 lg:max-h-[calc(100vh-2rem)]">
          <CardHeader className="flex shrink-0 flex-row items-center justify-between border-b pb-3">
            <div className="flex items-center gap-2">
              <CardTitle className="flex items-center gap-1.5 text-sm font-semibold">
                <Receipt className="size-4 text-primary" />
                Invoice
              </CardTitle>
              <Badge tone="suspended">Draft</Badge>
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
                className="h-7 gap-1 text-xs text-destructive hover:bg-destructive/10"
              >
                <Trash2 className="size-3.5" />
                Clear All
              </Button>
            ) : null}
          </CardHeader>

          <CardContent className="flex min-h-0 flex-1 flex-col gap-4 pt-4">
            {error ? (
              <div className="shrink-0 rounded-md border border-destructive/30 bg-destructive/10 p-2.5 text-xs text-destructive flex items-center gap-2">
                <AlertCircle className="size-4 shrink-0" />
                <span>{error}</span>
              </div>
            ) : null}

            {/* Fixed standard fees + independently scrollable additional services */}
            <div className="flex min-h-0 flex-1 flex-col">
              {cart.length === 0 ? (
                <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border bg-muted/15 py-10 text-center text-muted-foreground">
                  <Receipt className="mb-1.5 size-8 opacity-40" />
                  <p className="text-xs font-medium text-foreground">No items in invoice</p>
                  <p className="mt-0.5 text-[11px]">Click items from the catalog to add them.</p>
                </div>
              ) : (
                <div className="flex min-h-0 flex-1 flex-col gap-3">
                  {standardLines.length > 0 ? (
                    <div className="shrink-0 divide-y divide-border/60 rounded-xl border border-border/70 px-3">
                      {standardLines.map((item) => (
                        <CartLine
                          key={item.clientId}
                          item={item}
                          onUpdate={updateCartItem}
                          onRemove={removeCartItem}
                        />
                      ))}
                    </div>
                  ) : null}
                  <div
                    className={`flex min-h-0 flex-1 flex-col space-y-2 ${
                      standardLines.length > 0 ? 'pt-1' : ''
                    }`}
                  >
                    <div className="flex shrink-0 items-center justify-between text-xs font-medium text-muted-foreground">
                      <span>
                        Additional services &amp; items
                        {additionalLines.length > 0 ? ` (${additionalLines.length})` : ''}
                      </span>
                      {additionalLines.length > 0 ? (
                        <span className="text-[11px]">Price (LKR)</span>
                      ) : null}
                    </div>
                    {additionalLines.length === 0 ? (
                      <p className="rounded-lg border border-dashed border-border px-3 py-3 text-center text-[11px] text-muted-foreground">
                        Add services or items from the catalog.
                      </p>
                    ) : (
                      <div className="min-h-0 flex-1 divide-y divide-border/60 overflow-y-auto rounded-xl border border-border/70 px-3 max-h-60 lg:max-h-none">
                        {additionalLines.map((item) => (
                          <CartLine
                            key={item.clientId}
                            item={item}
                            onUpdate={updateCartItem}
                            onRemove={removeCartItem}
                          />
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Financial Summary */}
            <div className="shrink-0 rounded-xl border border-border bg-muted/25 p-3 space-y-1.5 text-xs">
              <div className="flex justify-between text-muted-foreground">
                <span>Subtotal</span>
                <span className="font-mono font-medium text-foreground">LKR {subtotal.toFixed(2)}</span>
              </div>
              {discountTotal > 0 ? (
                <div className="flex justify-between text-emerald-600 dark:text-emerald-400">
                  <span>Discounts</span>
                  <span className="font-mono">- LKR {discountTotal.toFixed(2)}</span>
                </div>
              ) : null}
              <div className="flex justify-between border-t border-border pt-1.5 text-base font-bold text-foreground">
                <span>Grand Total</span>
                <span className="font-mono text-emerald-600 dark:text-emerald-400">
                  LKR {grandTotal.toFixed(2)}
                </span>
              </div>
            </div>

            {/* Payment Method Selector */}
            <div className="shrink-0 space-y-2.5 pt-1">
              <Label className="text-xs font-medium text-muted-foreground">Payment Method</Label>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    ['CASH', 'Cash', Banknote],
                    ['CARD_EXTERNAL', 'Card (POS)', CreditCard],
                    ['BANK_TRANSFER', 'Bank Transfer', Building2],
                  ] as const
                ).map(([m, label, Icon]) => {
                  const active = paymentMethod === m;
                  return (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setPaymentMethod(m)}
                      className={`relative flex flex-col items-center justify-center gap-1 rounded-xl border p-2.5 text-xs transition-all cursor-pointer ${
                        active
                          ? 'border-primary bg-primary/10 font-semibold text-primary'
                          : 'border-border text-muted-foreground hover:bg-muted/50'
                      }`}
                    >
                      {active ? (
                        <CheckCircle2 className="absolute top-1.5 right-1.5 size-3.5 text-primary" />
                      ) : null}
                      <Icon className="size-4" />
                      <span>{label}</span>
                    </button>
                  );
                })}
              </div>

              {/* Cash Tender & Change Due Helper */}
              {paymentMethod === 'CASH' ? (
                <div className="grid gap-2.5 sm:grid-cols-[1.3fr_1fr]">
                  <div className="space-y-2 rounded-xl border border-border bg-muted/25 p-2.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="text-muted-foreground">Cash Tendered (LKR)</span>
                      <Input
                        type="number"
                        value={tenderedInput}
                        onChange={(e) => setTenderedInput(e.target.value)}
                        placeholder={grandTotal.toFixed(2)}
                        className="h-7 w-28 text-right font-mono text-xs"
                      />
                    </div>

                    {/* Quick Tender Pills */}
                    <div className="flex flex-wrap items-center gap-1">
                      <Button
                        type="button"
                        variant={tenderedInput === grandTotal.toFixed(2) ? 'default' : 'outline'}
                        size="sm"
                        onClick={() => setTenderedInput(grandTotal.toFixed(2))}
                        className="h-6 px-2 text-[10px]"
                      >
                        Exact
                      </Button>
                      {[500, 1000, 2000, 5000].map((val) => (
                        <Button
                          key={val}
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => setTenderedInput(String(val))}
                          className="h-6 px-2 font-mono text-[10px]"
                        >
                          +{val}
                        </Button>
                      ))}
                    </div>
                  </div>

                  {/* Change Due Display */}
                  <div
                    className={`flex flex-col justify-center rounded-xl border p-3 ${
                      isShortCash
                        ? 'border-destructive/30 bg-destructive/5'
                        : 'border-emerald-500/25 bg-emerald-500/8'
                    }`}
                  >
                    <span className="text-xs font-medium text-muted-foreground">Change Due</span>
                    <span
                      className={`mt-0.5 font-mono text-lg font-bold ${
                        isShortCash ? 'text-destructive' : 'text-emerald-600 dark:text-emerald-400'
                      }`}
                    >
                      {isShortCash ? 'Insufficient Cash' : `LKR ${changeDue.toFixed(2)}`}
                    </span>
                  </div>
                </div>
              ) : null}
            </div>

            {/* Action Buttons */}
            <div className="flex shrink-0 flex-col gap-2 pt-1 sm:flex-row">
              <Button
                type="button"
                size="lg"
                disabled={processing || cart.length === 0 || !patientId}
                onClick={() => void handleChargeAndIssue()}
                className="flex-1 gap-2 bg-emerald-600 font-semibold text-white hover:bg-emerald-700 cursor-pointer"
              >
                <Printer className="size-4" />
                {processing ? 'Processing Sale...' : `Charge & Issue Invoice (LKR ${grandTotal.toFixed(2)})`}
              </Button>

              <Button
                type="button"
                variant="outline"
                size="lg"
                disabled={processing || cart.length === 0 || !patientId}
                onClick={() => void handleSaveDraft()}
                className="text-xs cursor-pointer sm:px-5"
              >
                Save as Draft
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>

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
          <DialogContent className="sm:max-w-md">
            <DialogHeader className="text-center">
              <div className="mx-auto flex size-12 items-center justify-center rounded-full bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 mb-2">
                <CheckCircle2 className="size-6" />
              </div>
              <DialogTitle className="text-lg font-bold">Payment Settled Successfully!</DialogTitle>
              <DialogDescription className="text-xs">
                Invoice and payment receipt have been recorded.
              </DialogDescription>
            </DialogHeader>

            <div className="rounded-lg border border-border bg-muted/40 p-4 space-y-2.5 text-xs">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Patient:</span>
                <span className="font-semibold">{completedSale.patientName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Invoice No:</span>
                <span className="font-mono font-medium">{completedSale.invoiceNumber}</span>
              </div>
              {completedSale.receiptNumber ? (
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Receipt No:</span>
                  <span className="font-mono font-medium">{completedSale.receiptNumber}</span>
                </div>
              ) : null}
              <div className="flex justify-between">
                <span className="text-muted-foreground">Payment Method:</span>
                <span className="font-medium">{completedSale.method}</span>
              </div>
              <div className="flex justify-between border-t border-border pt-2 text-sm font-bold">
                <span>Amount Paid:</span>
                <span className="font-mono text-emerald-600 dark:text-emerald-400">
                  LKR {completedSale.paidAmount}
                </span>
              </div>
              {Number(completedSale.changeAmount) > 0 ? (
                <div className="flex justify-between text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                  <span>Change Given:</span>
                  <span className="font-mono">LKR {completedSale.changeAmount}</span>
                </div>
              ) : null}
            </div>

            <DialogFooter className="flex flex-col sm:flex-row gap-2">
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
                  className="gap-1.5"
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
                className="gap-1.5"
              >
                <FileText className="size-3.5" />
                Print bill
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={handleNextPatient}
                className="bg-primary text-primary-foreground font-semibold text-white hover:text-white"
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
      />
    </div>
  );
}
