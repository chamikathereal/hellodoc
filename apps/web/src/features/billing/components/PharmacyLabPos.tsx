import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  CheckCircle2,
  FileText,
  FlaskConical,
  Package,
  Pill,
  Plus,
  Printer,
  RefreshCw,
  RotateCcw,
  Search,
  ShoppingCart,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import { PatientAvatar } from '@/components/patient-avatar';
import { PrintDocumentDialog } from '@/components/print-document-button';
import { PaymentConfirmDialog } from '@/features/finance/payment-confirm-dialog';
import {
  CheckoutPaymentPanel,
  formatCheckoutMethods,
  getSplitTotals,
  type CardType,
  type SplitPaymentLine,
} from './CheckoutPaymentPanel';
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
import { GLASS_ICON_CIRCLE, LIQUID_GLASS_CARD } from '@/features/dashboard/glass';
import { useClientPagination } from '@/features/inventory/hooks/use-pagination';
import type { LabService } from '@/features/lab/types';
import { api, ApiError } from '@/lib/api';
import { notify } from '@/lib/notify';
import { cn } from '@/lib/utils';

type Patient = {
  id: string;
  fullName: string;
  patientNumber: string;
  phone?: string | null;
};

type StockItemUnit = {
  id?: string;
  unitName: string;
  conversionFactor: number;
  sellingPrice?: string | null;
};

type StockItem = {
  id: string;
  brandId: string;
  brandName: string;
  name: string;
  measurementType: string;
  packUnit?: string | null;
  unitsPerPack?: number;
  units?: StockItemUnit[];
  sellingPrice: string;
  currentStock: number;
  sellableStock?: number;
  expiredStock?: number;
  nearestExpiryDate?: string | null;
  nearestBatchNumber?: string | null;
  nearestBatchQty?: number | null;
  active: boolean;
};

type PendingMedicine = {
  id: string;
  medicineName: string;
  strength: string | null;
  dosageForm: string | null;
  dose: string;
  route: string | null;
  frequency: string;
  duration: string | null;
  quantity: string | null;
  instructions: string | null;
  stockItemId: string | null;
};

type PendingLabRequest = {
  id: string;
  labServiceId: string;
  serviceCode: string;
  serviceName: string;
  sellingPrice: string;
  notes: string | null;
};

type PendingPrescription = {
  appointmentId: string;
  bookingReference: string;
  queueDisplay: string;
  patientId: string;
  patientName: string;
  patientNumber: string;
  patientPhone: string | null;
  doctorId: string;
  doctorName: string;
  localDate: string;
  signedAt: string;
  prescriptionId: string | null;
  clinicalInstructions: string | null;
  medicines: PendingMedicine[];
  labRequests: PendingLabRequest[];
  stockMedicineCount: number;
  outsideMedicineCount: number;
  labCount: number;
  receptionPaymentPending?: boolean;
};

type BillingSettings = {
  allowedMethods?: string[];
  cashierMayDiscount?: boolean;
  requireReceptionPaymentBeforePos?: boolean;
};

type CartUnitOption = {
  unitName: string;
  conversionFactor: number;
  packSellingPrice?: number | null;
};

type PosCartItem = {
  clientId: string;
  itemType: 'STOCK' | 'LAB';
  stockItemId?: string;
  labServiceId?: string;
  name: string;
  subtitle?: string;
  /** Quantity in the currently selected unit. */
  quantity: number;
  /** Base-unit selling price (LKR). */
  baseUnitPrice: number;
  baseUnitLabel: string;
  unitOptions: CartUnitOption[];
  selectedUnitIndex: number;
  discount: number;
  availableStock?: number;
  fromPrescription?: boolean;
  /** True when item is loaded from a prescription for visibility but cannot be billed due to insufficient stock. */
  unavailable?: boolean;
  unavailableReason?: string;
};

function buildCartUnitOptions(stock: StockItem): CartUnitOption[] {
  const baseLabel = stock.measurementType || 'Unit';
  const opts: CartUnitOption[] = [{ unitName: baseLabel, conversionFactor: 1, packSellingPrice: null }];
  if (stock.units && stock.units.length > 0) {
    for (const u of stock.units) {
      if (u.conversionFactor > 1 || u.unitName.toLowerCase() !== baseLabel.toLowerCase()) {
        opts.push({
          unitName: u.unitName,
          conversionFactor: Math.max(1, Number(u.conversionFactor) || 1),
          packSellingPrice: u.sellingPrice !== null && u.sellingPrice !== undefined ? Number(u.sellingPrice) : null,
        });
      }
    }
  } else if (stock.packUnit && (stock.unitsPerPack ?? 1) > 1) {
    opts.push({
      unitName: stock.packUnit,
      conversionFactor: Math.max(1, Number(stock.unitsPerPack ?? 1)),
      packSellingPrice: null,
    });
  }
  return opts;
}

function getActiveUnit(item: PosCartItem): CartUnitOption {
  return (
    item.unitOptions[item.selectedUnitIndex] ?? {
      unitName: item.baseUnitLabel,
      conversionFactor: 1,
      packSellingPrice: null,
    }
  );
}

function getEffectiveBasePrice(item: PosCartItem): number {
  const unit = getActiveUnit(item);
  if (unit.packSellingPrice !== null && unit.packSellingPrice !== undefined && unit.conversionFactor > 0) {
    return Math.round((unit.packSellingPrice / unit.conversionFactor) * 100) / 100;
  }
  return Math.round(item.baseUnitPrice * 100) / 100;
}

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

function parsePositiveInt(raw: string | null | undefined, fallback = 1): number {
  if (!raw) return fallback;
  const match = raw.match(/\d+/);
  if (!match) return fallback;
  const n = Number.parseInt(match[0], 10);
  return Number.isFinite(n) && n > 0 ? Math.min(n, 10000) : fallback;
}

function formatTimeShort(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

export function PharmacyLabPos({ onInvoiceCreated }: { onInvoiceCreated?: () => void }) {
  // Catalog & reference data
  const [patients, setPatients] = useState<Patient[]>([]);
  const [stockItems, setStockItems] = useState<StockItem[]>([]);
  const [labServices, setLabServices] = useState<LabService[]>([]);
  const [pendingList, setPendingList] = useState<PendingPrescription[]>([]);
  const [settings, setSettings] = useState<BillingSettings | null>(null);
  const [loading, setLoading] = useState(true);

  // Selected patient & prescription state
  const [patientSearch, setPatientSearch] = useState('');
  const [patientDropdownOpen, setPatientDropdownOpen] = useState(false);
  const [searchedPatients, setSearchedPatients] = useState<Patient[] | null>(null);
  const patientPickerRef = useRef<HTMLDivElement>(null);
  const [selectedPatient, setSelectedPatient] = useState<Patient | null>(null);
  const [isOtcWalkIn, setIsOtcWalkIn] = useState(false);
  const [walkInCustomerName, setWalkInCustomerName] = useState('');
  const [selectedPending, setSelectedPending] = useState<PendingPrescription | null>(null);
  const [multiPendingChoices, setMultiPendingChoices] = useState<PendingPrescription[]>([]);

  // Catalog filter
  const [catalogTab, setCatalogTab] = useState<'ALL' | 'STOCK' | 'LAB'>('ALL');
  const [catalogSearch, setCatalogSearch] = useState('');

  // Cart & Payment
  const [cart, setCart] = useState<PosCartItem[]>([]);
  const [paymentMethod, setPaymentMethod] = useState<'CASH' | 'CARD_EXTERNAL' | 'BANK_TRANSFER'>('CASH');
  const [cardType, setCardType] = useState<CardType>('VISA');
  const [accountId, setAccountId] = useState('');
  const [tenderedCash, setTenderedCash] = useState('');
  const [splitEnabled, setSplitEnabled] = useState(false);
  const [splitLines, setSplitLines] = useState<SplitPaymentLine[]>([]);
  const [processing, setProcessing] = useState(false);
  const [confirmPayOpen, setConfirmPayOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Completed Sale & Print Preview
  const [completedSale, setCompletedSale] = useState<CompletedSale | null>(null);
  const [printPreview, setPrintPreview] = useState<{ path: string; title: string } | null>(null);

  const loadPending = useCallback(async () => {
    const res = await api<{ items: PendingPrescription[] }>(
      '/clinic/billing/pending-prescriptions',
      { toast: false },
    ).catch(() => ({ items: [] }));
    setPendingList(res.items ?? []);
  }, []);

  const loadStockItems = useCallback(async () => {
    const res = await api<{ items: StockItem[] }>(
      '/clinic/inventory/stock-items?activeOnly=true',
      { toast: false },
    ).catch(() => ({ items: [] }));
    setStockItems(res.items ?? []);
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    Promise.all([
      api<{ items: Patient[] }>('/clinic/patients?limit=100&status=ACTIVE', { toast: false }).catch(
        () => ({ items: [] }),
      ),
      api<{ items: StockItem[] }>('/clinic/inventory/stock-items?activeOnly=true', { toast: false }).catch(
        () => ({ items: [] }),
      ),
      api<{ items: LabService[] }>('/clinic/lab/services?activeOnly=true', { toast: false }).catch(
        () => ({ items: [] }),
      ),
      api<{ items: PendingPrescription[] }>('/clinic/billing/pending-prescriptions', { toast: false }).catch(
        () => ({ items: [] }),
      ),
      api<BillingSettings>('/clinic/billing/settings', { toast: false }).catch(() => null),
    ])
      .then(([pts, stks, labs, pendings, sett]) => {
        if (!active) return;
        setPatients(pts.items ?? []);
        setStockItems(stks.items ?? []);
        setLabServices((labs.items ?? []).filter((l) => l.active));
        setPendingList(pendings.items ?? []);
        setSettings(sett);
        if (sett?.allowedMethods?.length) {
          setPaymentMethod(sett.allowedMethods[0] as 'CASH' | 'CARD_EXTERNAL' | 'BANK_TRANSFER');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!patientDropdownOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (patientPickerRef.current && !patientPickerRef.current.contains(e.target as Node)) {
        setPatientDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    return () => document.removeEventListener('mousedown', onPointerDown);
  }, [patientDropdownOpen]);

  useEffect(() => {
    const term = patientSearch.trim();
    if (!term) {
      setSearchedPatients(null);
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(() => {
      void api<{ items: Patient[] }>(
        `/clinic/patients?q=${encodeURIComponent(term)}&limit=20&status=ACTIVE`,
        { toast: false },
      )
        .then((res) => {
          if (!cancelled) setSearchedPatients(res.items ?? []);
        })
        .catch(() => {
          if (!cancelled) setSearchedPatients(null);
        });
    }, 200);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [patientSearch]);

  const stockById = useMemo(() => {
    const map = new Map<string, StockItem>();
    for (const s of stockItems) map.set(s.id, s);
    return map;
  }, [stockItems]);

  const labById = useMemo(() => {
    const map = new Map<string, LabService>();
    for (const l of labServices) map.set(l.id, l);
    return map;
  }, [labServices]);

  const getLabShortages = useCallback((lab: LabService | undefined, requestedTests = 1) => {
    if (!lab) return [];
    const shortages: Array<{
      itemName: string;
      available: number;
      required: number;
    }> = [];
    for (const item of lab.items ?? []) {
      if (!item.isLinked || !item.stockItemId || item.quantity <= 0) continue;
      if (item.sellableStock === undefined || item.sellableStock === null) continue;
      const required = Math.round(item.quantity * requestedTests * 100) / 100;
      const available = item.sellableStock;
      if (available < required) {
        shortages.push({ itemName: item.itemName, available, required });
      }
    }
    return shortages;
  }, []);

  const getMaxLabTests = useCallback((lab: LabService | undefined) => {
    if (!lab) return Infinity;
    let maxTests = Infinity;
    for (const item of lab.items ?? []) {
      if (!item.isLinked || !item.stockItemId || item.quantity <= 0) continue;
      if (item.sellableStock === undefined || item.sellableStock === null) continue;
      maxTests = Math.min(maxTests, Math.floor(item.sellableStock / item.quantity));
    }
    return maxTests;
  }, []);

  const applyPendingToCart = useCallback(
    (pending: PendingPrescription) => {
      setSelectedPending(pending);
      setMultiPendingChoices([]);
      setError(null);

      const nextCart: PosCartItem[] = [];
      const stockWarnings: string[] = [];

      for (const med of pending.medicines) {
        if (!med.stockItemId) continue;
        const stock = stockById.get(med.stockItemId);
        if (!stock) continue;
        const sellable = stock.sellableStock ?? stock.currentStock;
        const prescribedQty = parsePositiveInt(med.quantity, 1);
        if (sellable <= 0) {
          stockWarnings.push(`${stock.name} (out of stock)`);
          nextCart.push({
            clientId: crypto.randomUUID(),
            itemType: 'STOCK',
            stockItemId: stock.id,
            name: stock.name,
            subtitle: `${stock.brandName} · Rx: ${med.dose} ${med.frequency}`,
            quantity: prescribedQty,
            baseUnitPrice: Number(stock.sellingPrice) || 0,
            baseUnitLabel: stock.measurementType || 'Unit',
            unitOptions: buildCartUnitOptions(stock),
            selectedUnitIndex: 0,
            discount: 0,
            availableStock: 0,
            fromPrescription: true,
            unavailable: true,
            unavailableReason: '0 available',
          });
          continue;
        }
        const qty = prescribedQty > sellable ? Math.max(1, Math.floor(sellable)) : prescribedQty;
        if (prescribedQty > sellable) {
          stockWarnings.push(`${stock.name} (prescribed ${prescribedQty}, only ${sellable} available)`);
        }
        nextCart.push({
          clientId: crypto.randomUUID(),
          itemType: 'STOCK',
          stockItemId: stock.id,
          name: stock.name,
          subtitle: `${stock.brandName} · Rx: ${med.dose} ${med.frequency}`,
          quantity: qty,
          baseUnitPrice: Number(stock.sellingPrice) || 0,
          baseUnitLabel: stock.measurementType || 'Unit',
          unitOptions: buildCartUnitOptions(stock),
          selectedUnitIndex: 0,
          discount: 0,
          availableStock: sellable,
          fromPrescription: true,
        });
      }

      for (const lab of pending.labRequests) {
        const labSvc = labById.get(lab.labServiceId);
        const shortages = getLabShortages(labSvc, 1);
        if (shortages.length > 0) {
          const detail = shortages
            .map((s) => `${s.itemName}: ${s.available}/${s.required}`)
            .join(', ');
          stockWarnings.push(lab.serviceName);
          nextCart.push({
            clientId: crypto.randomUUID(),
            itemType: 'LAB',
            labServiceId: lab.labServiceId,
            name: lab.serviceName,
            subtitle: `${lab.serviceCode} · Doctor ordered`,
            quantity: 1,
            baseUnitPrice: Number(lab.sellingPrice) || 0,
            baseUnitLabel: 'Test',
            unitOptions: [{ unitName: 'Test', conversionFactor: 1, packSellingPrice: null }],
            selectedUnitIndex: 0,
            discount: 0,
            fromPrescription: true,
            unavailable: true,
            unavailableReason: detail,
          });
          continue;
        }
        nextCart.push({
          clientId: crypto.randomUUID(),
          itemType: 'LAB',
          labServiceId: lab.labServiceId,
          name: lab.serviceName,
          subtitle: `${lab.serviceCode} · Doctor ordered`,
          quantity: 1,
          baseUnitPrice: Number(lab.sellingPrice) || 0,
          baseUnitLabel: 'Test',
          unitOptions: [{ unitName: 'Test', conversionFactor: 1, packSellingPrice: null }],
          selectedUnitIndex: 0,
          discount: 0,
          fromPrescription: true,
        });
      }

      if (stockWarnings.length > 0) {
        notify.validation(
          stockWarnings.length === 1
            ? `Out of stock: ${stockWarnings[0]}`
            : `Stock alert: ${stockWarnings.length} items need review`,
        );
      }

      setCart(nextCart);
    },
    [stockById, labById, getLabShortages],
  );

  const handleSelectPendingChip = (pending: PendingPrescription) => {
    setIsOtcWalkIn(false);
    setWalkInCustomerName('');
    setSelectedPatient({
      id: pending.patientId,
      fullName: pending.patientName,
      patientNumber: pending.patientNumber,
      phone: pending.patientPhone,
    });
    setPatientSearch('');
    setPatientDropdownOpen(false);
    applyPendingToCart(pending);
  };

  const handleSelectPatient = (patient: Patient) => {
    setIsOtcWalkIn(false);
    setWalkInCustomerName('');
    setSelectedPatient(patient);
    setPatientSearch('');
    setPatientDropdownOpen(false);
    setError(null);

    const matches = pendingList.filter((p) => p.patientId === patient.id);
    if (matches.length === 1) {
      applyPendingToCart(matches[0]);
    } else if (matches.length > 1) {
      setSelectedPending(null);
      setMultiPendingChoices(matches);
      setCart([]);
    } else {
      setSelectedPending(null);
      setMultiPendingChoices([]);
      setCart([]);
    }
  };

  const handleClearPatient = () => {
    setSelectedPatient(null);
    setIsOtcWalkIn(false);
    setWalkInCustomerName('');
    setSelectedPending(null);
    setMultiPendingChoices([]);
    setCart([]);
    setTenderedCash('');
    setAccountId('');
    setSplitEnabled(false);
    setSplitLines([]);
    setError(null);
  };

  const filteredPatients = useMemo(() => {
    const q = patientSearch.trim().toLowerCase();
    if (!q) return patients.slice(0, 15);
    const source = searchedPatients ?? patients;
    const localMatches = patients.filter(
      (p) =>
        p.fullName.toLowerCase().includes(q) ||
        p.patientNumber.toLowerCase().includes(q) ||
        (p.phone ?? '').toLowerCase().includes(q),
    );
    const merged = new Map<string, Patient>();
    for (const p of localMatches) merged.set(p.id, p);
    for (const p of source) merged.set(p.id, p);
    return [...merged.values()].slice(0, 15);
  }, [patients, searchedPatients, patientSearch]);

  type CatalogEntry =
    | { kind: 'STOCK'; id: string; stock: StockItem }
    | { kind: 'LAB'; id: string; lab: LabService };

  const catalogEntries = useMemo<CatalogEntry[]>(() => {
    const q = catalogSearch.trim().toLowerCase();
    const list: CatalogEntry[] = [];

    if (catalogTab === 'ALL' || catalogTab === 'STOCK') {
      for (const s of stockItems) {
        if (
          q &&
          !s.name.toLowerCase().includes(q) &&
          !s.brandName.toLowerCase().includes(q)
        ) {
          continue;
        }
        list.push({ kind: 'STOCK', id: `stock-${s.id}`, stock: s });
      }
    }

    if (catalogTab === 'ALL' || catalogTab === 'LAB') {
      for (const l of labServices) {
        if (
          q &&
          !l.name.toLowerCase().includes(q) &&
          !l.serviceCode.toLowerCase().includes(q)
        ) {
          continue;
        }
        list.push({ kind: 'LAB', id: `lab-${l.id}`, lab: l });
      }
    }

    return list;
  }, [catalogTab, catalogSearch, stockItems, labServices]);

  const catalogPagination = useClientPagination(catalogEntries, 10);

  const addStockToCart = (stock: StockItem) => {
    const sellable = stock.sellableStock ?? stock.currentStock;
    if (sellable <= 0) {
      notify.validation(`${stock.name} is out of sellable stock.`);
      return;
    }
    setCart((prev) => {
      const existing = prev.find((c) => c.itemType === 'STOCK' && c.stockItemId === stock.id);
      if (existing) {
        const multiplier = getActiveUnit(existing).conversionFactor;
        const nextBaseQty = (existing.quantity + 1) * multiplier;
        if (nextBaseQty > sellable) {
          notify.validation(`Only ${sellable} ${stock.measurementType} available for ${stock.name}.`);
          return prev;
        }
        return prev.map((c) =>
          c.clientId === existing.clientId ? { ...c, quantity: c.quantity + 1 } : c,
        );
      }
      return [
        ...prev,
        {
          clientId: crypto.randomUUID(),
          itemType: 'STOCK',
          stockItemId: stock.id,
          name: stock.name,
          subtitle: stock.brandName,
          quantity: 1,
          baseUnitPrice: Number(stock.sellingPrice) || 0,
          baseUnitLabel: stock.measurementType || 'Unit',
          unitOptions: buildCartUnitOptions(stock),
          selectedUnitIndex: 0,
          discount: 0,
          availableStock: sellable,
        },
      ];
    });
  };

  const addLabToCart = (lab: LabService) => {
    const existingQty =
      cart.find((c) => c.itemType === 'LAB' && c.labServiceId === lab.id)?.quantity ?? 0;
    const shortages = getLabShortages(lab, existingQty + 1);
    if (shortages.length > 0) {
      notify.validation(`Out of stock: ${lab.name}`);
      return;
    }
    setCart((prev) => {
      const existing = prev.find((c) => c.itemType === 'LAB' && c.labServiceId === lab.id);
      if (existing) {
        return prev.map((c) =>
          c.clientId === existing.clientId ? { ...c, quantity: c.quantity + 1 } : c,
        );
      }
      return [
        ...prev,
        {
          clientId: crypto.randomUUID(),
          itemType: 'LAB',
          labServiceId: lab.id,
          name: lab.name,
          subtitle: lab.serviceCode,
          quantity: 1,
          baseUnitPrice: Number(lab.sellingPrice) || 0,
          baseUnitLabel: 'Test',
          unitOptions: [{ unitName: 'Test', conversionFactor: 1, packSellingPrice: null }],
          selectedUnitIndex: 0,
          discount: 0,
        },
      ];
    });
  };

  const updateQty = (clientId: string, nextQty: number) => {
    const safeQty = Math.max(1, Math.min(10000, Math.floor(nextQty) || 1));
    setCart((prev) =>
      prev.map((c) => {
        if (c.clientId !== clientId || c.unavailable) return c;
        if (c.itemType === 'STOCK' && c.stockItemId) {
          const stock = stockById.get(c.stockItemId);
          if (stock) {
            const sellable = stock.sellableStock ?? stock.currentStock;
            const multiplier = getActiveUnit(c).conversionFactor;
            if (safeQty * multiplier > sellable) {
              notify.validation(
                `Only ${sellable} ${stock.measurementType} available for ${stock.name}.`,
              );
              const maxUnits = Math.floor(sellable / multiplier);
              return { ...c, quantity: Math.max(1, maxUnits) };
            }
          }
        }
        if (c.itemType === 'LAB' && c.labServiceId) {
          const labSvc = labById.get(c.labServiceId);
          const shortages = getLabShortages(labSvc, safeQty);
          if (shortages.length > 0) {
            notify.validation(`Out of stock: ${c.name}`);
            const maxTests = getMaxLabTests(labSvc);
            return { ...c, quantity: Math.max(1, Number.isFinite(maxTests) ? maxTests : 1) };
          }
        }
        return { ...c, quantity: safeQty };
      }),
    );
  };

  const selectUnitIndex = (clientId: string, nextIndex: number) => {
    setCart((prev) =>
      prev.map((c) => {
        if (c.clientId !== clientId || c.unavailable || nextIndex < 0 || nextIndex >= c.unitOptions.length) {
          return c;
        }
        if (c.itemType === 'STOCK' && c.stockItemId) {
          const stock = stockById.get(c.stockItemId);
          if (stock) {
            const sellable = stock.sellableStock ?? stock.currentStock;
            const nextUnit = c.unitOptions[nextIndex];
            const maxUnits = Math.floor(sellable / nextUnit.conversionFactor);
            if (maxUnits < 1) {
              notify.validation(
                `Only ${sellable} ${stock.measurementType} available — cannot sell by ${nextUnit.unitName}.`,
              );
              return c;
            }
            if (c.quantity * nextUnit.conversionFactor > sellable) {
              notify.validation(
                `Only ${sellable} ${stock.measurementType} available for ${stock.name}.`,
              );
              return { ...c, selectedUnitIndex: nextIndex, quantity: maxUnits };
            }
          }
        }
        return { ...c, selectedUnitIndex: nextIndex };
      }),
    );
  };

  const updateDiscount = (clientId: string, val: number) => {
    setCart((prev) =>
      prev.map((c) =>
        c.clientId === clientId && !c.unavailable ? { ...c, discount: Math.max(0, val) } : c,
      ),
    );
  };

  const removeCartItem = (clientId: string) => {
    setCart((prev) => prev.filter((c) => c.clientId !== clientId));
  };

  const outsideMedicines = useMemo(() => {
    if (!selectedPending) return [];
    return selectedPending.medicines.filter((m) => !m.stockItemId);
  }, [selectedPending]);

  const billableCart = useMemo(() => cart.filter((c) => !c.unavailable), [cart]);

  const subtotal = useMemo(() => {
    return billableCart.reduce((sum, c) => {
      const multiplier = getActiveUnit(c).conversionFactor;
      return sum + c.quantity * multiplier * getEffectiveBasePrice(c);
    }, 0);
  }, [billableCart]);

  const totalDiscount = useMemo(() => {
    return billableCart.reduce((sum, c) => sum + c.discount, 0);
  }, [billableCart]);

  const grandTotal = Math.max(0, subtotal - totalDiscount);
  const tenderedNumber = Number.parseFloat(tenderedCash) || 0;
  const isShortCash =
    paymentMethod === 'CASH' && tenderedCash.trim() !== '' && tenderedNumber < grandTotal;

  const validateCartStock = (): string | null => {
    const requestedByStockId = new Map<string, { name: string; unit: string; avail: number; req: number }>();
    for (const item of billableCart) {
      if (item.itemType !== 'STOCK' || !item.stockItemId) continue;
      const multiplier = getActiveUnit(item).conversionFactor;
      const baseQty = item.quantity * multiplier;
      const stock = stockById.get(item.stockItemId);
      const avail = stock ? (stock.sellableStock ?? stock.currentStock) : (item.availableStock ?? 0);
      const prev = requestedByStockId.get(item.stockItemId);
      requestedByStockId.set(item.stockItemId, {
        name: item.name,
        unit: item.baseUnitLabel,
        avail,
        req: (prev?.req ?? 0) + baseQty,
      });
    }
    for (const entry of requestedByStockId.values()) {
      if (entry.req > entry.avail) {
        return `Insufficient sellable stock for ${entry.name} (Available: ${entry.avail} ${entry.unit}, Requested: ${entry.req} ${entry.unit}).`;
      }
    }
    return null;
  };

  const buildInvoiceItemsPayload = () => {
    return billableCart.map((c) => {
      if (c.itemType === 'STOCK') {
        const activeUnit = getActiveUnit(c);
        const multiplier = activeUnit.conversionFactor;
        const baseQty = Math.round(c.quantity * multiplier);
        const effectiveBasePrice = getEffectiveBasePrice(c);
        const desc =
          multiplier > 1
            ? `${c.name} (${c.quantity} ${activeUnit.unitName} · ${baseQty} ${c.baseUnitLabel})`
            : `${c.name} (${c.baseUnitLabel})`;
        return {
          itemType: 'STOCK' as const,
          stockItemId: c.stockItemId,
          description: desc,
          quantity: baseQty,
          unitPrice: effectiveBasePrice.toFixed(2),
          discount: c.discount > 0 ? c.discount.toFixed(2) : undefined,
          enteredUnit: activeUnit.unitName,
          enteredQuantity: c.quantity,
          conversionFactor: multiplier,
        };
      }
      return {
        itemType: 'LAB' as const,
        labServiceId: c.labServiceId,
        description: c.name,
        quantity: c.quantity,
        unitPrice: c.baseUnitPrice.toFixed(2),
        discount: c.discount > 0 ? c.discount.toFixed(2) : undefined,
      };
    });
  };

  const invoiceType: 'PRESCRIPTION' | 'WALK_IN' = selectedPending ? 'PRESCRIPTION' : 'WALK_IN';
  const hasLabItems = useMemo(
    () => billableCart.some((item) => item.itemType === 'LAB'),
    [billableCart],
  );
  const hasCustomerTarget = Boolean(selectedPatient) || (isOtcWalkIn && !hasLabItems);
  const effectiveCustomerName = selectedPatient
    ? selectedPatient.fullName
    : walkInCustomerName.trim() || 'Walk-in Customer';

  const validateCustomerSelection = (): string | null => {
    if (!selectedPatient && !isOtcWalkIn) {
      return 'Please select a patient or switch to Walk-In / OTC mode.';
    }
    if (!selectedPatient && isOtcWalkIn && hasLabItems) {
      return 'Lab test orders require a registered patient. Please select a patient or remove lab items.';
    }
    return null;
  };

  const receptionBlocked = Boolean(
    settings?.requireReceptionPaymentBeforePos && selectedPending?.receptionPaymentPending,
  );

  const handleCheckout = async () => {
    setError(null);
    if (receptionBlocked) {
      const msg =
        'Reception payment (clinic & consultant fees) must be settled before POS checkout.';
      setError(msg);
      notify.validation(msg);
      return;
    }
    const customerErr = validateCustomerSelection();
    if (customerErr) {
      setError(customerErr);
      notify.validation(customerErr);
      return;
    }
    if (billableCart.length === 0) {
      const msg = 'No billable items in cart. Add at least one in-stock medicine or lab test.';
      setError(msg);
      notify.validation(msg);
      return;
    }
    const stockErr = validateCartStock();
    if (stockErr) {
      setError(stockErr);
      notify.validation(stockErr);
      return;
    }
    if (!splitEnabled && isShortCash) {
      const msg = 'Tendered cash is less than the Grand Total.';
      setError(msg);
      notify.validation(msg);
      return;
    }

    if (splitEnabled) {
      const splitTotals = getSplitTotals(splitLines, grandTotal);
      if (splitLines.length === 0 || splitTotals.hasInvalidLine) {
        const msg = 'Enter a valid amount greater than zero for every payment line.';
        setError(msg);
        notify.validation(msg);
        return;
      }
      if (splitTotals.isOverpaid) {
        const msg = `Split payments (LKR ${splitTotals.allocated.toFixed(2)}) exceed the Grand Total (LKR ${grandTotal.toFixed(2)}).`;
        setError(msg);
        notify.validation(msg);
        return;
      }
      if (!splitTotals.isBalanced) {
        const msg = `Split payments must equal the Grand Total (LKR ${splitTotals.remaining.toFixed(2)} remaining).`;
        setError(msg);
        notify.validation(msg);
        return;
      }
    }

    setProcessing(true);
    try {
      const payload = splitEnabled
        ? {
            patientId: selectedPatient?.id || undefined,
            customerName:
              !selectedPatient && isOtcWalkIn
                ? walkInCustomerName.trim() || undefined
                : undefined,
            appointmentId: selectedPending?.appointmentId || undefined,
            invoiceType,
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
            patientId: selectedPatient?.id || undefined,
            customerName:
              !selectedPatient && isOtcWalkIn
                ? walkInCustomerName.trim() || undefined
                : undefined,
            appointmentId: selectedPending?.appointmentId || undefined,
            invoiceType,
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
        payments: Array<{ id: string; receipt_number: string }>;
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
        patientName: effectiveCustomerName,
        grandTotal: settledTotal.toFixed(2),
        paidAmount: settledTotal.toFixed(2),
        changeAmount: settledChange.toFixed(2),
        method: displayMethod,
      });

      onInvoiceCreated?.();
      void loadPending();
      void loadStockItems();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to process POS checkout');
    } finally {
      setProcessing(false);
    }
  };

  const handleSaveDraft = async () => {
    setError(null);
    const customerErr = validateCustomerSelection();
    if (customerErr) {
      setError(customerErr);
      notify.validation(customerErr);
      return;
    }
    if (billableCart.length === 0) {
      notify.validation('No billable items in cart.');
      return;
    }
    setProcessing(true);
    try {
      const created = await api<{ id: string }>('/clinic/invoices', {
        method: 'POST',
        json: {
          patientId: selectedPatient?.id || undefined,
          customerName: !selectedPatient && isOtcWalkIn ? walkInCustomerName.trim() || undefined : undefined,
          appointmentId: selectedPending?.appointmentId || undefined,
          invoiceType,
          items: buildInvoiceItemsPayload(),
        },
      });
      notify.success(`Draft invoice saved (${created.id.slice(0, 8)})`);
      handleClearPatient();
      onInvoiceCreated?.();
      void loadPending();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to save draft');
    } finally {
      setProcessing(false);
    }
  };

  const handleNextPatient = () => {
    setCompletedSale(null);
    handleClearPatient();
  };

  const allowedMethods = (settings?.allowedMethods ?? [
    'CASH',
    'CARD_EXTERNAL',
    'BANK_TRANSFER',
  ]) as Array<'CASH' | 'CARD_EXTERNAL' | 'BANK_TRANSFER'>;

  return (
    <div className="space-y-4">
      {/* Top Strip: 1-Click Pending Prescriptions */}
      <Card className={LIQUID_GLASS_CARD}>
        <CardHeader className="flex flex-row items-center justify-between gap-2 px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className={cn(GLASS_ICON_CIRCLE, 'size-8')}>
              <Pill className="size-4 text-[var(--doctor-accent-text,#2563EB)]" />
            </div>
            <CardTitle className="text-sm font-semibold">
              Pending Prescriptions &amp; Lab Orders
            </CardTitle>
            <Badge tone="info" className="rounded-full px-2.5 py-0.5 text-[10px] font-semibold">
              {pendingList.length} waiting
            </Badge>
          </div>
          <Button
            type="button"
            size="sm"
            className="h-8 cursor-pointer gap-1.5 rounded-full bg-[var(--doctor-accent,#2563EB)] px-3.5 text-xs font-semibold text-[var(--doctor-accent-fg,#FFFFFF)] shadow-sm hover:bg-[var(--doctor-accent-hover,#1D4ED8)]"
            onClick={() => void loadPending()}
          >
            <RefreshCw className="size-3.5" />
            Refresh
          </Button>
        </CardHeader>
        <CardContent className="px-5 pt-0 pb-4">
          {pendingList.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              No pending prescriptions or doctor-ordered lab requests right now. Search a patient below for walk-in Pharmacy/Lab billing.
            </p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {pendingList.map((p) => {
                const isSelected = selectedPending?.appointmentId === p.appointmentId;
                const parts: string[] = [];
                if (p.medicines.length > 0) parts.push(`${p.medicines.length} Meds`);
                if (p.labCount > 0) parts.push(`${p.labCount} Lab`);
                return (
                  <button
                    key={p.appointmentId}
                    type="button"
                    onClick={() => handleSelectPendingChip(p)}
                    className={cn(
                      'inline-flex cursor-pointer items-center gap-2 rounded-full border px-3.5 py-1.5 text-left text-xs backdrop-blur-sm transition-all',
                      isSelected
                        ? 'border-[var(--doctor-accent,#2563EB)]/35 bg-[var(--doctor-accent-soft,rgba(37,99,235,0.12))] font-semibold text-[var(--doctor-accent-text,#2563EB)] shadow-2xs'
                        : 'border-white/80 bg-white/65 text-foreground hover:bg-white dark:border-white/15 dark:bg-white/[0.06]',
                    )}
                  >
                    <span className="font-medium">{p.patientName}</span>
                    <span className="text-muted-foreground">· {formatTimeShort(p.signedAt)}</span>
                    <Badge
                      tone={isSelected ? 'default' : 'suspended'}
                      className="rounded-full px-2 py-0 text-[10px]"
                    >
                      {parts.join(', ') || 'Order'}
                    </Badge>
                    {p.receptionPaymentPending ? (
                      <Badge
                        tone={settings?.requireReceptionPaymentBeforePos ? 'pending' : 'default'}
                        className="rounded-full px-2 py-0 text-[10px]"
                      >
                        Reception pending
                      </Badge>
                    ) : null}
                  </button>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Main Split Layout: Left (Patient + Catalog) | Right (Order Slip + Payment) */}
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-12">
        {/* LEFT PANEL */}
        <div className="space-y-4 lg:col-span-7">
          {/* Patient Picker */}
          <Card className={LIQUID_GLASS_CARD}>
            <CardContent className="space-y-3 p-5">
              <div className="flex items-center justify-between gap-2">
                <Label className="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                  Customer / Patient
                </Label>
                {selectedPatient || isOtcWalkIn ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-7 cursor-pointer rounded-full px-2.5 text-xs text-muted-foreground hover:bg-white/70 hover:text-foreground"
                    onClick={handleClearPatient}
                  >
                    <X className="mr-1 size-3.5" />
                    Change
                  </Button>
                ) : (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-8 cursor-pointer gap-1.5 rounded-full border-white/80 bg-white/70 px-3.5 text-xs font-semibold shadow-2xs backdrop-blur-sm hover:bg-white dark:border-white/15 dark:bg-white/[0.06]"
                    onClick={() => {
                      setIsOtcWalkIn(true);
                      setSelectedPatient(null);
                      setSelectedPending(null);
                      setMultiPendingChoices([]);
                      setPatientDropdownOpen(false);
                      setError(null);
                    }}
                  >
                    <UserCheck className="size-3.5" />
                    Walk-In / OTC (No Patient)
                  </Button>
                )}
              </div>

              {selectedPatient ? (
                <div className="flex items-center justify-between rounded-2xl border border-white/75 bg-white/55 px-3.5 py-2.5 backdrop-blur-sm dark:border-white/12 dark:bg-white/[0.05]">
                  <div className="flex items-center gap-2.5">
                    <PatientAvatar
                      patientId={selectedPatient.id}
                      displayName={selectedPatient.fullName}
                      size="sm"
                    />
                    <div>
                      <div className="text-sm font-semibold">{selectedPatient.fullName}</div>
                      <div className="text-xs text-muted-foreground">
                        {selectedPatient.patientNumber}
                        {selectedPatient.phone ? ` · ${selectedPatient.phone}` : ''}
                      </div>
                    </div>
                  </div>
                  <Badge tone={selectedPending ? 'default' : 'suspended'} className="rounded-full text-xs">
                    {selectedPending ? 'PRESCRIPTION' : 'WALK-IN'}
                  </Badge>
                </div>
              ) : isOtcWalkIn ? (
                <div className="space-y-2 rounded-2xl border border-white/75 bg-white/55 px-3.5 py-3 backdrop-blur-sm dark:border-white/12 dark:bg-white/[0.05]">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="text-sm font-semibold">Walk-in / OTC Customer</div>
                      <div className="text-xs text-muted-foreground">
                        Unregistered pharmacy counter sale
                      </div>
                    </div>
                    <Badge tone="suspended" className="rounded-full text-xs">
                      OTC WALK-IN
                    </Badge>
                  </div>
                  <Input
                    value={walkInCustomerName}
                    onChange={(e) => setWalkInCustomerName(e.target.value)}
                    placeholder="Customer name (optional, defaults to Walk-in Customer)"
                    maxLength={120}
                    className="h-9 rounded-full border-white/80 bg-white/80 px-4 text-xs shadow-2xs dark:border-white/15 dark:bg-white/[0.06]"
                  />
                  {hasLabItems ? (
                    <div className="flex items-center gap-1.5 text-xs text-amber-600 dark:text-amber-400">
                      <AlertCircle className="size-3.5 shrink-0" />
                      <span>Lab tests require a registered patient. Select a patient or remove lab items.</span>
                    </div>
                  ) : null}
                </div>
              ) : (
                <div ref={patientPickerRef} className="relative">
                  <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    value={patientSearch}
                    onChange={(e) => {
                      setPatientSearch(e.target.value);
                      setPatientDropdownOpen(true);
                    }}
                    onFocus={() => setPatientDropdownOpen(true)}
                    placeholder="Search patient by name, patient ID, or phone..."
                    className="h-9 rounded-full border-white/80 bg-white/75 pl-9.5 text-sm shadow-2xs backdrop-blur-sm dark:border-white/15 dark:bg-white/[0.06]"
                  />
                  {patientDropdownOpen ? (
                    <div className="absolute z-20 mt-1.5 max-h-60 w-full overflow-auto rounded-2xl border border-white/80 bg-white/95 shadow-lg backdrop-blur-xl dark:border-white/15 dark:bg-slate-900/95">
                      {filteredPatients.length === 0 ? (
                        <div className="px-3 py-2.5 text-xs text-muted-foreground">
                          No matching patients found.
                        </div>
                      ) : (
                        filteredPatients.map((p) => {
                          const pendingCount = pendingList.filter((x) => x.patientId === p.id).length;
                          return (
                            <button
                              key={p.id}
                              type="button"
                              onClick={() => handleSelectPatient(p)}
                              className="w-full flex items-center justify-between px-3 py-2 text-left text-xs hover:bg-muted/70 border-b last:border-b-0"
                            >
                              <div>
                                <div className="font-medium text-sm">{p.fullName}</div>
                                <div className="text-muted-foreground">
                                  {p.patientNumber}
                                  {p.phone ? ` · ${p.phone}` : ''}
                                </div>
                              </div>
                              {pendingCount > 0 ? (
                                <Badge tone="default" className="text-[10px]">
                                  {pendingCount} Pending Rx
                                </Badge>
                              ) : null}
                            </button>
                          );
                        })
                      )}
                    </div>
                  ) : null}
                </div>
              )}

              {/* Multi-Prescription Picker (2+ pending for same patient) */}
              {multiPendingChoices.length > 1 ? (
                <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 space-y-2">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-700 dark:text-amber-300">
                    <UserCheck className="size-4" />
                    Select Prescription ({multiPendingChoices.length} pending for {selectedPatient?.fullName})
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {multiPendingChoices.map((choice) => (
                      <button
                        key={choice.appointmentId}
                        type="button"
                        onClick={() => applyPendingToCart(choice)}
                        className="rounded-md border bg-background p-2.5 text-left text-xs hover:border-primary transition-colors"
                      >
                        <div className="font-semibold">{choice.doctorName}</div>
                        <div className="text-muted-foreground">
                          {choice.localDate} · {formatTimeShort(choice.signedAt)}
                        </div>
                        <div className="mt-1 flex gap-1.5">
                          {choice.medicines.length > 0 ? (
                            <Badge tone="info" className="text-[10px]">
                              {choice.medicines.length} Meds
                            </Badge>
                          ) : null}
                          {choice.labCount > 0 ? (
                            <Badge tone="violet" className="text-[10px]">
                              {choice.labCount} Labs
                            </Badge>
                          ) : null}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}
            </CardContent>
          </Card>

          {/* POS Catalog: Medicines (Stock) + Lab Tests ONLY */}
          <Card className={cn(LIQUID_GLASS_CARD, 'overflow-hidden')}>
            <CardHeader className="space-y-3 border-b border-white/60 px-5 py-4 dark:border-white/10">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className={cn(GLASS_ICON_CIRCLE, 'size-8')}>
                    <Package className="size-4 text-[var(--doctor-accent-text,#2563EB)]" />
                  </div>
                  <CardTitle className="text-sm font-semibold">POS Catalog</CardTitle>
                </div>
                <div className="flex items-center gap-1.5">
                  {(['ALL', 'STOCK', 'LAB'] as const).map((tab) => (
                    <button
                      key={tab}
                      type="button"
                      onClick={() => setCatalogTab(tab)}
                      className={cn(
                        'h-8 cursor-pointer rounded-full border px-3 text-xs font-semibold transition-all',
                        catalogTab === tab
                          ? 'border-[var(--doctor-accent,#2563EB)]/35 bg-[var(--doctor-accent-soft,rgba(37,99,235,0.12))] text-[var(--doctor-accent-text,#2563EB)] shadow-2xs'
                          : 'border-white/80 bg-white/65 text-slate-700 hover:bg-white dark:border-white/15 dark:bg-white/[0.06] dark:text-slate-200',
                      )}
                    >
                      {tab === 'ALL'
                        ? 'All'
                        : tab === 'STOCK'
                          ? 'Medicines (Stock)'
                          : 'Lab Tests'}
                    </button>
                  ))}
                </div>
              </div>
              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={catalogSearch}
                  onChange={(e) => setCatalogSearch(e.target.value)}
                  placeholder="Search medicines, brands, or lab tests..."
                  className="h-9 rounded-full border-white/80 bg-white/75 pl-9.5 text-sm shadow-2xs backdrop-blur-sm dark:border-white/15 dark:bg-white/[0.06]"
                />
              </div>
            </CardHeader>
            <CardContent className="p-0">
              {loading ? (
                <div className="p-8 text-center text-xs text-muted-foreground">
                  Loading pharmacy &amp; lab catalog...
                </div>
              ) : catalogPagination.pagedItems.length === 0 ? (
                <div className="p-8 text-center text-xs text-muted-foreground">
                  No matching medicines or lab tests found.
                </div>
              ) : (
                <>
                  <Table>
                    <TableHeader>
                      <TableRow className="border-white/50 bg-white/40 hover:bg-white/40 dark:border-white/10 dark:bg-white/[0.03] dark:hover:bg-white/[0.03]">
                        <TableHead className="h-10 py-2 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase first:pl-5 last:pr-5">
                          Item
                        </TableHead>
                        <TableHead className="h-10 py-2 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase first:pl-5 last:pr-5">
                          Type / Stock
                        </TableHead>
                        <TableHead className="h-10 py-2 text-right text-[11px] font-semibold tracking-wider text-muted-foreground uppercase first:pl-5 last:pr-5">
                          Price (LKR)
                        </TableHead>
                        <TableHead className="h-10 w-20 py-2 text-right text-[11px] font-semibold tracking-wider text-muted-foreground uppercase first:pl-5 last:pr-5">
                          Add
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {catalogPagination.pagedItems.map((entry) => {
                        if (entry.kind === 'STOCK') {
                          const s = entry.stock;
                          const sellable = s.sellableStock ?? s.currentStock;
                          const outOfStock = sellable <= 0;
                          return (
                            <TableRow
                              key={entry.id}
                              className="border-white/50 transition-colors hover:bg-white/55 dark:border-white/10 dark:hover:bg-white/[0.05]"
                            >
                              <TableCell className="py-2.5 first:pl-5 last:pr-5">
                                <div className="text-xs font-medium">{s.name}</div>
                                <div className="text-[11px] text-muted-foreground">
                                  {s.brandName} · {s.measurementType}
                                  {s.packUnit && (s.unitsPerPack ?? 1) > 1
                                    ? ` (${s.packUnit} = ${s.unitsPerPack})`
                                    : ''}
                                </div>
                              </TableCell>
                              <TableCell className="py-2.5 first:pl-5 last:pr-5">
                                <Badge
                                  tone={outOfStock ? 'failed' : 'active'}
                                  className="rounded-full text-[10px]"
                                >
                                  {outOfStock
                                    ? 'Out of stock'
                                    : `${sellable} ${s.measurementType}`}
                                </Badge>
                              </TableCell>
                              <TableCell className="py-2.5 text-right text-xs tabular-nums first:pl-5 last:pr-5">
                                {Number(s.sellingPrice).toFixed(2)}
                              </TableCell>
                              <TableCell className="py-2.5 text-right first:pl-5 last:pr-5">
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  className="h-7 cursor-pointer gap-1 rounded-full border-white/80 bg-white/75 px-3 text-xs font-semibold shadow-2xs hover:bg-white dark:border-white/15 dark:bg-white/[0.06]"
                                  disabled={outOfStock}
                                  onClick={() => addStockToCart(s)}
                                >
                                  <Plus className="size-3" />
                                  Add
                                </Button>
                              </TableCell>
                            </TableRow>
                          );
                        }
                        const l = entry.lab;
                        const shortages = getLabShortages(l, 1);
                        const labOutOfStock = shortages.length > 0;
                        const shortageText = shortages
                          .map((s) => `${s.itemName}: ${s.available}/${s.required}`)
                          .join(', ');
                        return (
                          <TableRow
                            key={entry.id}
                            className="border-white/50 transition-colors hover:bg-white/55 dark:border-white/10 dark:hover:bg-white/[0.05]"
                          >
                            <TableCell className="py-2.5 first:pl-5 last:pr-5">
                              <div className="text-xs font-medium">{l.name}</div>
                              <div className="text-[11px] text-muted-foreground">
                                {l.serviceCode}
                              </div>
                            </TableCell>
                            <TableCell className="py-2.5 first:pl-5 last:pr-5">
                              {labOutOfStock ? (
                                <div className="space-y-0.5" title={`Missing consumables: ${shortageText}`}>
                                  <Badge tone="failed" className="rounded-full text-[10px]">
                                    Out of stock
                                  </Badge>
                                  <div className="max-w-[170px] truncate text-[10px] leading-tight text-destructive">
                                    {shortageText}
                                  </div>
                                </div>
                              ) : (
                                <Badge tone="violet" className="gap-1 rounded-full text-[10px]">
                                  <FlaskConical className="size-2.5" />
                                  Lab Test
                                </Badge>
                              )}
                            </TableCell>
                            <TableCell className="py-2.5 text-right text-xs tabular-nums first:pl-5 last:pr-5">
                              {Number(l.sellingPrice).toFixed(2)}
                            </TableCell>
                            <TableCell className="py-2.5 text-right first:pl-5 last:pr-5">
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                className="h-7 cursor-pointer gap-1 rounded-full border-white/80 bg-white/75 px-3 text-xs font-semibold shadow-2xs hover:bg-white dark:border-white/15 dark:bg-white/[0.06]"
                                disabled={labOutOfStock}
                                title={labOutOfStock ? `Out of stock: ${shortageText}` : undefined}
                                onClick={() => addLabToCart(l)}
                              >
                                <Plus className="size-3" />
                                Add
                              </Button>
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                  <div className="border-t border-white/50 bg-white/30 px-5 py-3 dark:border-white/10 dark:bg-white/[0.02]">
                    <TablePagination
                      variant="compact"
                      total={catalogPagination.total}
                      limit={catalogPagination.limit}
                      offset={catalogPagination.offset}
                      onPageChange={catalogPagination.setOffset}
                      onLimitChange={catalogPagination.onLimitChange}
                    />
                  </div>
                </>
              )}
            </CardContent>
          </Card>
        </div>

        {/* RIGHT PANEL: Order Slip & Payment */}
        <div className="space-y-4 lg:col-span-5">
          <Card className={cn(LIQUID_GLASS_CARD, 'overflow-hidden')}>
            <CardHeader className="flex flex-row items-center justify-between border-b border-white/60 px-5 py-3.5 dark:border-white/10">
              <div className="flex items-center gap-2.5">
                <div className={cn(GLASS_ICON_CIRCLE, 'size-8')}>
                  <ShoppingCart className="size-4 text-[var(--doctor-accent-text,#2563EB)]" />
                </div>
                <CardTitle className="text-sm font-semibold">POS Order Slip</CardTitle>
              </div>
              {cart.length > 0 ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-7 cursor-pointer rounded-full px-2.5 text-xs text-muted-foreground hover:bg-white/70"
                  onClick={() => setCart([])}
                >
                  <RotateCcw className="mr-1 size-3" />
                  Clear Cart
                </Button>
              ) : null}
            </CardHeader>
            <CardContent className="space-y-4 p-5">
              {error ? (
                <div className="flex items-start gap-2 rounded-md border border-destructive/40 bg-destructive/10 p-2.5 text-xs text-destructive">
                  <AlertCircle className="size-4 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              ) : null}

              {/* Cart Items */}
              {cart.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300/80 bg-white/45 px-4 py-7 text-center backdrop-blur-sm dark:border-white/15 dark:bg-white/[0.03]">
                  <div className={cn(GLASS_ICON_CIRCLE, 'mx-auto mb-2.5 size-10')}>
                    <ShoppingCart className="size-4 text-[var(--doctor-accent-text,#2563EB)]" />
                  </div>
                  <p className="text-xs font-semibold text-foreground">Your cart is empty</p>
                  <p className="mt-1 text-[11px] text-muted-foreground">
                    Select a pending prescription above or add items from the catalog.
                  </p>
                </div>
              ) : (
                <div className="max-h-[380px] space-y-2.5 overflow-y-auto pr-1">
                  {cart.map((item) => {
                    const activeUnit = getActiveUnit(item);
                    const multiplier = activeUnit.conversionFactor;
                    const displayUnitPrice = getEffectiveBasePrice(item) * multiplier;
                    const lineTotal = Math.max(0, item.quantity * displayUnitPrice - item.discount);
                    const hasMultipleUnits = item.itemType === 'STOCK' && item.unitOptions.length > 1;
                    const activeUnitLabel = activeUnit.unitName;

                    const isUnavailable = Boolean(item.unavailable);

                    return (
                      <div
                        key={item.clientId}
                        className={cn(
                          'space-y-2 rounded-2xl border p-3 text-xs backdrop-blur-sm',
                          isUnavailable
                            ? 'border-destructive/30 bg-muted/40 opacity-80'
                            : 'border-white/75 bg-white/60 shadow-2xs dark:border-white/12 dark:bg-white/[0.05]',
                        )}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 font-semibold truncate">
                              {item.itemType === 'LAB' ? (
                                <FlaskConical
                                  className={`size-3.5 shrink-0 ${
                                    isUnavailable ? 'text-muted-foreground' : 'text-indigo-500'
                                  }`}
                                />
                              ) : (
                                <Package
                                  className={`size-3.5 shrink-0 ${
                                    isUnavailable ? 'text-muted-foreground' : 'text-emerald-600'
                                  }`}
                                />
                              )}
                              <span
                                className={`truncate ${
                                  isUnavailable ? 'line-through text-muted-foreground' : ''
                                }`}
                              >
                                {item.name}
                              </span>
                              {isUnavailable ? (
                                <Badge tone="failed" className="text-[10px] shrink-0">
                                  Out of stock
                                </Badge>
                              ) : null}
                            </div>
                            {item.subtitle ? (
                              <div className="text-[11px] text-muted-foreground truncate">
                                {item.subtitle}
                              </div>
                            ) : null}
                            {isUnavailable && item.unavailableReason ? (
                              <div className="mt-1 flex items-start gap-1 text-[11px] font-medium text-destructive">
                                <AlertCircle className="size-3 shrink-0 mt-0.5" />
                                <span>{item.unavailableReason}</span>
                              </div>
                            ) : null}
                            {(() => {
                              if (isUnavailable || item.itemType !== 'STOCK' || !item.stockItemId) return null;
                              const stockInfo = stockById.get(item.stockItemId);
                              if (!stockInfo?.nearestBatchNumber) return null;
                              const neededBase = item.quantity * multiplier;
                              const batchQty = stockInfo.nearestBatchQty ?? 0;
                              const splitsBatch = batchQty > 0 && neededBase > batchQty;
                              return (
                                <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[10px]">
                                  <span className="inline-flex items-center rounded bg-emerald-500/10 px-1.5 py-0.5 font-medium text-emerald-700 tabular-nums dark:text-emerald-300">
                                    Pick: {stockInfo.nearestBatchNumber}
                                    {stockInfo.nearestExpiryDate ? ` · Exp ${stockInfo.nearestExpiryDate}` : ''}
                                  </span>
                                  {splitsBatch ? (
                                    <span className="text-amber-600 dark:text-amber-400">
                                      ({batchQty} in batch, rest from next FEFO)
                                    </span>
                                  ) : null}
                                </div>
                              );
                            })()}
                          </div>
                          <button
                            type="button"
                            onClick={() => removeCartItem(item.clientId)}
                            className="text-muted-foreground hover:text-destructive p-1"
                            title="Remove item"
                          >
                            <Trash2 className="size-3.5" />
                          </button>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5">
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              className="h-6 w-6 cursor-pointer rounded-full border-white/80 bg-white/75 p-0 hover:bg-white dark:border-white/15 dark:bg-white/[0.06]"
                              disabled={isUnavailable}
                              onClick={() => updateQty(item.clientId, item.quantity - 1)}
                            >
                              -
                            </Button>
                            <Input
                              type="number"
                              min={1}
                              max={10000}
                              value={item.quantity}
                              disabled={isUnavailable}
                              onChange={(e) =>
                                updateQty(item.clientId, Number.parseInt(e.target.value, 10) || 1)
                              }
                              className="h-6 w-14 rounded-full border-white/80 bg-white/80 px-1 text-center text-xs dark:border-white/15 dark:bg-white/[0.06]"
                            />
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              className="h-6 w-6 cursor-pointer rounded-full border-white/80 bg-white/75 p-0 hover:bg-white dark:border-white/15 dark:bg-white/[0.06]"
                              disabled={isUnavailable}
                              onClick={() => updateQty(item.clientId, item.quantity + 1)}
                            >
                              +
                            </Button>

                            {hasMultipleUnits ? (
                              <select
                                aria-label={`Select unit for ${item.name}`}
                                value={item.selectedUnitIndex}
                                disabled={isUnavailable}
                                onChange={(e) =>
                                  selectUnitIndex(item.clientId, Number.parseInt(e.target.value, 10) || 0)
                                }
                                className="h-6 cursor-pointer rounded-full border border-white/80 bg-white/80 px-2 text-[11px] font-medium focus:ring-1 focus:ring-primary disabled:cursor-not-allowed disabled:opacity-50 dark:border-white/15 dark:bg-white/[0.06]"
                              >
                                {item.unitOptions.map((opt, idx) => (
                                  <option key={opt.unitName} value={idx}>
                                    {opt.unitName}
                                    {opt.conversionFactor > 1 ? ` (×${opt.conversionFactor})` : ''}
                                  </option>
                                ))}
                              </select>
                            ) : (
                              <span className="text-[11px] text-muted-foreground">
                                {activeUnitLabel}
                              </span>
                            )}
                          </div>

                          <div
                            className={`text-right font-semibold tabular-nums ${
                              isUnavailable ? 'text-[11px] font-normal text-muted-foreground' : ''
                            }`}
                          >
                            {isUnavailable ? 'Not billed' : `LKR ${lineTotal.toFixed(2)}`}
                          </div>
                        </div>

                        {settings?.cashierMayDiscount && !isUnavailable ? (
                          <div className="flex items-center justify-end gap-2 pt-1 border-t border-dashed">
                            <span className="text-[11px] text-muted-foreground">Discount:</span>
                            <Input
                              type="number"
                              min={0}
                              step="0.01"
                              value={item.discount || ''}
                              placeholder="0.00"
                              onChange={(e) =>
                                updateDiscount(
                                  item.clientId,
                                  Number.parseFloat(e.target.value) || 0,
                                )
                              }
                              className="h-6 w-20 text-right text-xs px-1.5"
                            />
                          </div>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Outside Medicines Box (NOT billed) */}
              {outsideMedicines.length > 0 ? (
                <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 space-y-1.5">
                  <div className="text-xs font-semibold text-amber-800 dark:text-amber-300">
                    Outside Rx (Not in clinic stock — not billed)
                  </div>
                  <ul className="space-y-1 text-[11px] text-amber-900/90 dark:text-amber-200/90">
                    {outsideMedicines.map((m) => (
                      <li key={m.id}>
                        • <span className="font-medium">{m.medicineName}</span>
                        {m.strength ? ` ${m.strength}` : ''} — {m.dose}, {m.frequency}
                        {m.duration ? ` (${m.duration})` : ''}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}

              {/* Totals */}
              <div className="space-y-1.5 rounded-2xl border border-white/75 bg-white/50 p-3.5 text-xs backdrop-blur-sm dark:border-white/12 dark:bg-white/[0.04]">
                <div className="flex justify-between text-muted-foreground">
                  <span>Subtotal</span>
                  <span className="tabular-nums">LKR {subtotal.toFixed(2)}</span>
                </div>
                {totalDiscount > 0 ? (
                  <div className="flex justify-between text-amber-600">
                    <span>Discount</span>
                    <span className="tabular-nums">- LKR {totalDiscount.toFixed(2)}</span>
                  </div>
                ) : null}
                <div className="flex justify-between border-t border-white/60 pt-2 text-base font-bold dark:border-white/10">
                  <span>Grand Total</span>
                  <span className="tabular-nums">LKR {grandTotal.toFixed(2)}</span>
                </div>
              </div>

              {/* Payment Method */}
              <CheckoutPaymentPanel
                glass
                grandTotal={grandTotal}
                allowedMethods={allowedMethods}
                paymentMethod={paymentMethod}
                onPaymentMethodChange={setPaymentMethod}
                cardType={cardType}
                onCardTypeChange={setCardType}
                accountId={accountId}
                onAccountIdChange={setAccountId}
                tenderedCash={tenderedCash}
                onTenderedCashChange={setTenderedCash}
                splitEnabled={splitEnabled}
                onSplitEnabledChange={setSplitEnabled}
                splitLines={splitLines}
                onSplitLinesChange={setSplitLines}
                cashInputLabel="Cash Tendered (LKR)"
              />

              {/* Reception payment gate warning */}
              {receptionBlocked ? (
                <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-200 flex items-start gap-2">
                  <AlertCircle className="size-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
                  <div className="space-y-1">
                    <div className="font-semibold">Reception payment pending</div>
                    <p className="text-[11px] leading-relaxed">
                      Clinic &amp; consultant fees must be paid at reception before POS checkout.{' '}
                      <Link to="/billing/invoices" className="underline font-medium">
                        Go to Reception Billing
                      </Link>
                    </p>
                  </div>
                </div>
              ) : null}

              {/* Action Buttons */}
              <div className="flex gap-2.5 pt-1">
                <Button
                  type="button"
                  variant="outline"
                  className="h-10 flex-1 cursor-pointer rounded-full border-white/80 bg-white/75 text-xs font-semibold shadow-2xs hover:bg-white dark:border-white/15 dark:bg-white/[0.06]"
                  disabled={
                    processing || billableCart.length === 0 || !hasCustomerTarget || receptionBlocked
                  }
                  onClick={handleSaveDraft}
                >
                  Save Draft
                </Button>
                <Button
                  type="button"
                  className="h-10 flex-[2] cursor-pointer rounded-full bg-emerald-600 text-xs font-semibold text-white shadow-sm hover:bg-emerald-700"
                  disabled={
                    processing ||
                    billableCart.length === 0 ||
                    !hasCustomerTarget ||
                    (!splitEnabled && isShortCash) ||
                    receptionBlocked
                  }
                  onClick={() => setConfirmPayOpen(true)}
                >
                  {processing ? 'Processing...' : `Pay & Issue (${invoiceType})`}
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>

      <PaymentConfirmDialog
        open={confirmPayOpen}
        onOpenChange={setConfirmPayOpen}
        title={`Confirm ${invoiceType} Payment`}
        description="Please verify the payment details before issuing the invoice."
        amount={grandTotal}
        loading={processing}
        confirmLabel="Confirm & Pay"
        rows={[
          { label: 'Invoice Type', value: invoiceType },
          {
            label: 'Method',
            value: splitEnabled
              ? formatCheckoutMethods(splitLines.map((l) => l.method))
              : formatCheckoutMethods([paymentMethod]),
          },
          { label: 'Items', value: `${billableCart.length}` },
        ]}
        onConfirm={async () => {
          setConfirmPayOpen(false);
          await handleCheckout();
        }}
      />

      {/* Completed Sale Modal */}
      {completedSale ? (
        <Dialog open onOpenChange={(open) => !open && handleNextPatient()}>
          <DialogContent className="rounded-3xl border-white/80 bg-white/90 backdrop-blur-xl sm:max-w-md dark:border-white/15 dark:bg-slate-900/90">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2 text-emerald-600">
                <CheckCircle2 className="size-5" />
                Payment Recorded
              </DialogTitle>
              <DialogDescription>
                Invoice {completedSale.invoiceNumber} issued for {completedSale.patientName}.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-1.5 rounded-2xl border border-white/75 bg-white/60 p-3.5 text-xs dark:border-white/10 dark:bg-white/[0.04]">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Invoice:</span>
                <span className="font-semibold tabular-nums">{completedSale.invoiceNumber}</span>
              </div>
              {completedSale.receiptNumber ? (
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Receipt:</span>
                  <span className="font-semibold tabular-nums">{completedSale.receiptNumber}</span>
                </div>
              ) : null}
              <div className="flex justify-between">
                <span className="text-muted-foreground">Paid ({completedSale.method}):</span>
                <span className="font-semibold tabular-nums">LKR {completedSale.paidAmount}</span>
              </div>
              {Number(completedSale.changeAmount) > 0 ? (
                <div className="flex justify-between font-semibold text-emerald-600">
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
                  className="cursor-pointer gap-1.5 rounded-full"
                  onClick={() =>
                    setPrintPreview({
                      path: `/clinic/payments/${completedSale.receiptId}/receipt`,
                      title: `Receipt ${completedSale.receiptNumber ?? ''}`.trim(),
                    })
                  }
                >
                  <Printer className="size-3.5" />
                  Print Receipt
                </Button>
              ) : null}
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="cursor-pointer gap-1.5 rounded-full"
                onClick={() =>
                  setPrintPreview({
                    path: `/clinic/invoices/${completedSale.invoiceId}/print`,
                    title: `Invoice ${completedSale.invoiceNumber}`,
                  })
                }
              >
                <FileText className="size-3.5" />
                Print Bill
              </Button>
              <Button
                type="button"
                size="sm"
                className="cursor-pointer rounded-full bg-[var(--doctor-accent,#2563EB)] text-[var(--doctor-accent-fg,#FFFFFF)] hover:bg-[var(--doctor-accent-hover,#1D4ED8)]"
                onClick={handleNextPatient}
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
