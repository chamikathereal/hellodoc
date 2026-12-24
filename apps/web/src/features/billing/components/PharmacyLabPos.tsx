import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Banknote,
  Building2,
  CheckCircle2,
  CreditCard,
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
import { useClientPagination } from '@/features/inventory/hooks/use-pagination';
import type { LabService } from '@/features/lab/types';
import { api, ApiError } from '@/lib/api';
import { notify } from '@/lib/notify';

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
};

type BillingSettings = {
  allowedMethods?: string[];
  cashierMayDiscount?: boolean;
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
    return unit.packSellingPrice / unit.conversionFactor;
  }
  return item.baseUnitPrice;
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
  const [tenderedCash, setTenderedCash] = useState('');
  const [processing, setProcessing] = useState(false);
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

  const applyPendingToCart = useCallback(
    (pending: PendingPrescription) => {
      setSelectedPending(pending);
      setMultiPendingChoices([]);
      setError(null);

      const nextCart: PosCartItem[] = [];

      for (const med of pending.medicines) {
        if (!med.stockItemId) continue;
        const stock = stockById.get(med.stockItemId);
        if (!stock) continue;
        const sellable = stock.sellableStock ?? stock.currentStock;
        const qty = parsePositiveInt(med.quantity, 1);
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

      setCart(nextCart);
    },
    [stockById],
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
      prev.map((c) => (c.clientId === clientId ? { ...c, quantity: safeQty } : c)),
    );
  };

  const selectUnitIndex = (clientId: string, nextIndex: number) => {
    setCart((prev) =>
      prev.map((c) => {
        if (c.clientId !== clientId || nextIndex < 0 || nextIndex >= c.unitOptions.length) {
          return c;
        }
        return { ...c, selectedUnitIndex: nextIndex };
      }),
    );
  };

  const updateDiscount = (clientId: string, val: number) => {
    setCart((prev) =>
      prev.map((c) => (c.clientId === clientId ? { ...c, discount: Math.max(0, val) } : c)),
    );
  };

  const removeCartItem = (clientId: string) => {
    setCart((prev) => prev.filter((c) => c.clientId !== clientId));
  };

  const outsideMedicines = useMemo(() => {
    if (!selectedPending) return [];
    return selectedPending.medicines.filter((m) => !m.stockItemId);
  }, [selectedPending]);

  const subtotal = useMemo(() => {
    return cart.reduce((sum, c) => {
      const multiplier = getActiveUnit(c).conversionFactor;
      return sum + c.quantity * multiplier * getEffectiveBasePrice(c);
    }, 0);
  }, [cart]);

  const totalDiscount = useMemo(() => {
    return cart.reduce((sum, c) => sum + c.discount, 0);
  }, [cart]);

  const grandTotal = Math.max(0, subtotal - totalDiscount);
  const tenderedNumber = Number.parseFloat(tenderedCash) || 0;
  const changeDue =
    paymentMethod === 'CASH' && tenderedNumber > grandTotal ? tenderedNumber - grandTotal : 0;
  const isShortCash =
    paymentMethod === 'CASH' && tenderedCash.trim() !== '' && tenderedNumber < grandTotal;

  const validateCartStock = (): string | null => {
    const requestedByStockId = new Map<string, { name: string; unit: string; avail: number; req: number }>();
    for (const item of cart) {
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
    return cart.map((c) => {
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
  const hasLabItems = useMemo(() => cart.some((item) => item.itemType === 'LAB'), [cart]);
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

  const handleCheckout = async () => {
    setError(null);
    const customerErr = validateCustomerSelection();
    if (customerErr) {
      setError(customerErr);
      notify.validation(customerErr);
      return;
    }
    if (cart.length === 0) {
      const msg = 'Cart is empty. Add at least one medicine or lab test.';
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
    if (isShortCash) {
      const msg = 'Tendered cash is less than the Grand Total.';
      setError(msg);
      notify.validation(msg);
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

      const issued = await api<{ id: string; invoiceNumber: string }>(
        `/clinic/invoices/${created.id}/issue`,
        { method: 'POST', json: {} },
      );

      const paid = await api<{
        payments: Array<{ id: string; receipt_number: string }>;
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
        patientName: effectiveCustomerName,
        grandTotal: grandTotal.toFixed(2),
        paidAmount: grandTotal.toFixed(2),
        changeAmount: changeDue.toFixed(2),
        method: paymentMethod,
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
    if (cart.length === 0) {
      notify.validation('Cart is empty.');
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
      <Card>
        <CardHeader className="py-3 px-4 flex flex-row items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Pill className="size-4 text-primary" />
            <CardTitle className="text-sm font-semibold">
              Pending Prescriptions & Lab Orders
            </CardTitle>
            <Badge tone="info" className="text-xs">
              {pendingList.length} waiting
            </Badge>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-7 gap-1.5 text-xs"
            onClick={() => void loadPending()}
          >
            <RefreshCw className="size-3.5" />
            Refresh
          </Button>
        </CardHeader>
        <CardContent className="px-4 pb-3 pt-0">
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
                    className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-left text-xs transition-colors ${
                      isSelected
                        ? 'border-primary bg-primary/10 text-primary font-semibold'
                        : 'border-border bg-card hover:bg-muted/60 text-foreground'
                    }`}
                  >
                    <span className="font-medium">{p.patientName}</span>
                    <span className="text-muted-foreground">· {formatTimeShort(p.signedAt)}</span>
                    <Badge tone={isSelected ? 'default' : 'suspended'} className="text-[10px] px-1.5 py-0">
                      {parts.join(', ') || 'Order'}
                    </Badge>
                  </button>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Main Split Layout: Left (Patient + Catalog) | Right (Order Slip + Payment) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* LEFT PANEL */}
        <div className="lg:col-span-7 space-y-4">
          {/* Patient Picker */}
          <Card>
            <CardContent className="p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <Label className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Customer / Patient
                </Label>
                {selectedPatient || isOtcWalkIn ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-6 px-2 text-xs text-muted-foreground hover:text-foreground"
                    onClick={handleClearPatient}
                  >
                    <X className="size-3.5 mr-1" />
                    Change
                  </Button>
                ) : (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-7 px-2.5 text-xs gap-1.5"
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
                <div className="flex items-center justify-between rounded-lg border bg-muted/30 px-3 py-2">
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
                  <Badge tone={selectedPending ? 'default' : 'suspended'} className="text-xs">
                    {selectedPending ? 'PRESCRIPTION' : 'WALK-IN'}
                  </Badge>
                </div>
              ) : isOtcWalkIn ? (
                <div className="space-y-2 rounded-lg border bg-muted/30 px-3 py-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="text-sm font-semibold">Walk-in / OTC Customer</div>
                      <div className="text-xs text-muted-foreground">
                        Unregistered pharmacy counter sale
                      </div>
                    </div>
                    <Badge tone="suspended" className="text-xs">
                      OTC WALK-IN
                    </Badge>
                  </div>
                  <Input
                    value={walkInCustomerName}
                    onChange={(e) => setWalkInCustomerName(e.target.value)}
                    placeholder="Customer name (optional, defaults to Walk-in Customer)"
                    maxLength={120}
                    className="h-8 text-xs bg-background"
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
                  <Search className="size-4 text-muted-foreground absolute left-3 top-2.5" />
                  <Input
                    value={patientSearch}
                    onChange={(e) => {
                      setPatientSearch(e.target.value);
                      setPatientDropdownOpen(true);
                    }}
                    onFocus={() => setPatientDropdownOpen(true)}
                    placeholder="Search patient by name, patient ID, or phone..."
                    className="pl-9 h-9 text-sm"
                  />
                  {patientDropdownOpen ? (
                    <div className="absolute z-20 mt-1 w-full rounded-md border bg-popover shadow-md max-h-60 overflow-auto">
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
          <Card>
            <CardHeader className="py-3 px-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <CardTitle className="text-sm font-semibold">POS Catalog</CardTitle>
                <div className="flex items-center gap-1 rounded-lg bg-muted p-1">
                  {(['ALL', 'STOCK', 'LAB'] as const).map((tab) => (
                    <button
                      key={tab}
                      type="button"
                      onClick={() => setCatalogTab(tab)}
                      className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
                        catalogTab === tab
                          ? 'bg-background text-foreground shadow-xs'
                          : 'text-muted-foreground hover:text-foreground'
                      }`}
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
                <Search className="size-4 text-muted-foreground absolute left-3 top-2.5" />
                <Input
                  value={catalogSearch}
                  onChange={(e) => setCatalogSearch(e.target.value)}
                  placeholder="Search medicines, brands, or lab tests..."
                  className="pl-9 h-9 text-sm"
                />
              </div>
            </CardHeader>
            <CardContent className="p-0">
              {loading ? (
                <div className="p-6 text-center text-xs text-muted-foreground">
                  Loading pharmacy & lab catalog...
                </div>
              ) : catalogPagination.pagedItems.length === 0 ? (
                <div className="p-6 text-center text-xs text-muted-foreground">
                  No matching medicines or lab tests found.
                </div>
              ) : (
                <>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="text-xs">Item</TableHead>
                        <TableHead className="text-xs">Type / Stock</TableHead>
                        <TableHead className="text-xs text-right">Price (LKR)</TableHead>
                        <TableHead className="text-xs text-right w-20">Add</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {catalogPagination.pagedItems.map((entry) => {
                        if (entry.kind === 'STOCK') {
                          const s = entry.stock;
                          const sellable = s.sellableStock ?? s.currentStock;
                          const outOfStock = sellable <= 0;
                          return (
                            <TableRow key={entry.id}>
                              <TableCell className="py-2">
                                <div className="font-medium text-xs">{s.name}</div>
                                <div className="text-[11px] text-muted-foreground">
                                  {s.brandName} · {s.measurementType}
                                  {s.packUnit && (s.unitsPerPack ?? 1) > 1
                                    ? ` (${s.packUnit} = ${s.unitsPerPack})`
                                    : ''}
                                </div>
                              </TableCell>
                              <TableCell className="py-2">
                                <Badge
                                  tone={outOfStock ? 'failed' : 'active'}
                                  className="text-[10px]"
                                >
                                  {outOfStock
                                    ? 'Out of stock'
                                    : `${sellable} ${s.measurementType}`}
                                </Badge>
                              </TableCell>
                              <TableCell className="py-2 text-right font-mono text-xs">
                                {Number(s.sellingPrice).toFixed(2)}
                              </TableCell>
                              <TableCell className="py-2 text-right">
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  className="h-7 px-2 text-xs gap-1"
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
                        return (
                          <TableRow key={entry.id}>
                            <TableCell className="py-2">
                              <div className="font-medium text-xs">{l.name}</div>
                              <div className="text-[11px] text-muted-foreground">
                                {l.serviceCode}
                              </div>
                            </TableCell>
                            <TableCell className="py-2">
                              <Badge tone="violet" className="text-[10px] gap-1">
                                <FlaskConical className="size-2.5" />
                                Lab Test
                              </Badge>
                            </TableCell>
                            <TableCell className="py-2 text-right font-mono text-xs">
                              {Number(l.sellingPrice).toFixed(2)}
                            </TableCell>
                            <TableCell className="py-2 text-right">
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                className="h-7 px-2 text-xs gap-1"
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
                  <div className="p-3 border-t">
                    <TablePagination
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
        <div className="lg:col-span-5 space-y-4">
          <Card>
            <CardHeader className="py-3 px-4 flex flex-row items-center justify-between border-b">
              <div className="flex items-center gap-2">
                <ShoppingCart className="size-4 text-primary" />
                <CardTitle className="text-sm font-semibold">POS Order Slip</CardTitle>
              </div>
              {cart.length > 0 ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-7 px-2 text-xs text-muted-foreground"
                  onClick={() => setCart([])}
                >
                  <RotateCcw className="size-3 mr-1" />
                  Clear Cart
                </Button>
              ) : null}
            </CardHeader>
            <CardContent className="p-4 space-y-4">
              {error ? (
                <div className="flex items-start gap-2 rounded-md border border-destructive/40 bg-destructive/10 p-2.5 text-xs text-destructive">
                  <AlertCircle className="size-4 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              ) : null}

              {/* Cart Items */}
              {cart.length === 0 ? (
                <div className="rounded-lg border border-dashed py-8 text-center text-xs text-muted-foreground">
                  Cart is empty. Select a pending prescription above or add items from the catalog.
                </div>
              ) : (
                <div className="space-y-2.5 max-h-[380px] overflow-y-auto pr-1">
                  {cart.map((item) => {
                    const activeUnit = getActiveUnit(item);
                    const multiplier = activeUnit.conversionFactor;
                    const displayUnitPrice = getEffectiveBasePrice(item) * multiplier;
                    const lineTotal = Math.max(0, item.quantity * displayUnitPrice - item.discount);
                    const hasMultipleUnits = item.itemType === 'STOCK' && item.unitOptions.length > 1;
                    const activeUnitLabel = activeUnit.unitName;

                    return (
                      <div
                        key={item.clientId}
                        className="rounded-lg border bg-card p-2.5 space-y-2 text-xs"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 font-semibold truncate">
                              {item.itemType === 'LAB' ? (
                                <FlaskConical className="size-3.5 text-indigo-500 shrink-0" />
                              ) : (
                                <Package className="size-3.5 text-emerald-600 shrink-0" />
                              )}
                              <span className="truncate">{item.name}</span>
                            </div>
                            {item.subtitle ? (
                              <div className="text-[11px] text-muted-foreground truncate">
                                {item.subtitle}
                              </div>
                            ) : null}
                            {(() => {
                              if (item.itemType !== 'STOCK' || !item.stockItemId) return null;
                              const stockInfo = stockById.get(item.stockItemId);
                              if (!stockInfo?.nearestBatchNumber) return null;
                              const neededBase = item.quantity * multiplier;
                              const batchQty = stockInfo.nearestBatchQty ?? 0;
                              const splitsBatch = batchQty > 0 && neededBase > batchQty;
                              return (
                                <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[10px]">
                                  <span className="inline-flex items-center rounded bg-emerald-500/10 px-1.5 py-0.5 font-mono font-medium text-emerald-700 dark:text-emerald-300">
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
                              className="h-6 w-6 p-0"
                              onClick={() => updateQty(item.clientId, item.quantity - 1)}
                            >
                              -
                            </Button>
                            <Input
                              type="number"
                              min={1}
                              max={10000}
                              value={item.quantity}
                              onChange={(e) =>
                                updateQty(item.clientId, Number.parseInt(e.target.value, 10) || 1)
                              }
                              className="h-6 w-14 text-center text-xs px-1"
                            />
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              className="h-6 w-6 p-0"
                              onClick={() => updateQty(item.clientId, item.quantity + 1)}
                            >
                              +
                            </Button>

                            {hasMultipleUnits ? (
                              <select
                                aria-label={`Select unit for ${item.name}`}
                                value={item.selectedUnitIndex}
                                onChange={(e) =>
                                  selectUnitIndex(item.clientId, Number.parseInt(e.target.value, 10) || 0)
                                }
                                className="h-6 rounded-md border border-input bg-background px-1.5 text-[11px] font-medium focus:ring-1 focus:ring-primary cursor-pointer"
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

                          <div className="text-right font-mono font-semibold">
                            LKR {lineTotal.toFixed(2)}
                          </div>
                        </div>

                        {settings?.cashierMayDiscount ? (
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
              <div className="border-t pt-3 space-y-1.5 text-xs">
                <div className="flex justify-between text-muted-foreground">
                  <span>Subtotal</span>
                  <span className="font-mono">LKR {subtotal.toFixed(2)}</span>
                </div>
                {totalDiscount > 0 ? (
                  <div className="flex justify-between text-amber-600">
                    <span>Discount</span>
                    <span className="font-mono">- LKR {totalDiscount.toFixed(2)}</span>
                  </div>
                ) : null}
                <div className="flex justify-between text-base font-bold pt-1 border-t">
                  <span>Grand Total</span>
                  <span className="font-mono">LKR {grandTotal.toFixed(2)}</span>
                </div>
              </div>

              {/* Payment Method */}
              <div className="space-y-2 pt-1">
                <Label className="text-xs font-semibold">Payment Method</Label>
                <div className="grid grid-cols-3 gap-2">
                  {allowedMethods.map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setPaymentMethod(m)}
                      className={`flex items-center justify-center gap-1.5 rounded-md border py-2 px-2 text-xs font-medium transition-colors ${
                        paymentMethod === m
                          ? 'border-primary bg-primary/10 text-primary'
                          : 'border-border hover:bg-muted/50'
                      }`}
                    >
                      {m === 'CASH' ? (
                        <Banknote className="size-3.5" />
                      ) : m === 'CARD_EXTERNAL' ? (
                        <CreditCard className="size-3.5" />
                      ) : (
                        <Building2 className="size-3.5" />
                      )}
                      {m === 'CASH' ? 'Cash' : m === 'CARD_EXTERNAL' ? 'Card' : 'Bank'}
                    </button>
                  ))}
                </div>

                {paymentMethod === 'CASH' ? (
                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <div>
                      <Label className="text-[11px] text-muted-foreground">Cash Tendered</Label>
                      <Input
                        type="number"
                        min={0}
                        step="0.01"
                        value={tenderedCash}
                        onChange={(e) => setTenderedCash(e.target.value)}
                        placeholder={grandTotal.toFixed(2)}
                        className="h-8 text-xs font-mono"
                      />
                    </div>
                    <div className="flex flex-col justify-end rounded-md border bg-muted/30 px-2.5 py-1.5">
                      <span className="text-[10px] text-muted-foreground">Change Due</span>
                      <span
                        className={`text-xs font-mono font-semibold ${
                          isShortCash ? 'text-destructive' : 'text-emerald-600'
                        }`}
                      >
                        {isShortCash ? 'Short cash' : `LKR ${changeDue.toFixed(2)}`}
                      </span>
                    </div>
                  </div>
                ) : null}
              </div>

              {/* Action Buttons */}
              <div className="flex gap-2 pt-1">
                <Button
                  type="button"
                  variant="outline"
                  className="flex-1 text-xs"
                  disabled={processing || cart.length === 0 || !hasCustomerTarget}
                  onClick={handleSaveDraft}
                >
                  Save Draft
                </Button>
                <Button
                  type="button"
                  className="flex-[2] text-xs font-semibold"
                  disabled={processing || cart.length === 0 || !hasCustomerTarget || isShortCash}
                  onClick={handleCheckout}
                >
                  {processing ? 'Processing...' : `Pay & Issue (${invoiceType})`}
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Completed Sale Modal */}
      {completedSale ? (
        <Dialog open onOpenChange={(open) => !open && handleNextPatient()}>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2 text-emerald-600">
                <CheckCircle2 className="size-5" />
                Payment Recorded
              </DialogTitle>
              <DialogDescription>
                Invoice {completedSale.invoiceNumber} issued for {completedSale.patientName}.
              </DialogDescription>
            </DialogHeader>
            <div className="rounded-lg border bg-muted/30 p-3 space-y-1.5 text-xs">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Invoice:</span>
                <span className="font-mono font-semibold">{completedSale.invoiceNumber}</span>
              </div>
              {completedSale.receiptNumber ? (
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Receipt:</span>
                  <span className="font-mono font-semibold">{completedSale.receiptNumber}</span>
                </div>
              ) : null}
              <div className="flex justify-between">
                <span className="text-muted-foreground">Paid ({completedSale.method}):</span>
                <span className="font-mono font-semibold">LKR {completedSale.paidAmount}</span>
              </div>
              {Number(completedSale.changeAmount) > 0 ? (
                <div className="flex justify-between text-emerald-600 font-semibold">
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
                  className="gap-1.5"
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
                className="gap-1.5"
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
              <Button type="button" size="sm" onClick={handleNextPatient}>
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
