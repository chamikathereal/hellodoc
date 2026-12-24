export type Supplier = {
  id: string;
  name: string;
  mobileNumber: string;
  email: string | null;
  physicalAddress: string | null;
  active: boolean;
  createdAt: string;
  updatedAt: string;
  createdBy: string;
  billsCount?: number;
  totalBilled?: string;
  totalPaid?: string;
};

export type SupplierPayment = {
  id: string;
  supplierId: string;
  grnId: string | null;
  grnNumber: string | null;
  amount: string;
  paymentMethod: string;
  referenceNo: string | null;
  paidAt: string;
  createdBy: string;
};

export type SupplierPurchasedItem = {
  id: string;
  grnId: string;
  grnNumber: string;
  stockItemId: string;
  itemName: string;
  brandName: string;
  measurementType: string;
  quantity: number;
  buyingPrice: string;
  sellingPrice: string;
  lineTotal: string;
  purchasedAt: string;
};

export type SupplierBill = {
  id: string;
  grnNumber: string;
  totalAmount: string;
  notes: string | null;
  createdAt: string;
  itemsCount: number;
};

export type SupplierProfileResponse = {
  supplier: Supplier;
  payments: SupplierPayment[];
  purchasedItems: SupplierPurchasedItem[];
  bills: SupplierBill[];
};

export type StockBrand = {
  id: string;
  name: string;
  active: boolean;
  createdAt: string;
  createdBy: string;
  itemsCount?: number;
};

export type StockItemCategory = 'MEDICINE' | 'LAB_CONSUMABLE';

export const STOCK_ITEM_CATEGORIES: { value: StockItemCategory; label: string }[] = [
  { value: 'MEDICINE', label: 'Medicine' },
  { value: 'LAB_CONSUMABLE', label: 'Lab Consumable' },
];

export type StockItemUnit = {
  id?: string;
  unitName: string;
  conversionFactor: number;
  sellingPrice?: string | null;
};

export type StockItem = {
  id: string;
  brandId: string;
  brandName: string;
  category: StockItemCategory;
  name: string;
  measurementType: string;
  packUnit?: string | null;
  unitsPerPack?: number;
  units?: StockItemUnit[];
  buyingPrice: string;
  sellingPrice: string;
  currentStock: number;
  reorderLevel?: number;
  isLowStock?: boolean;
  sellableStock?: number;
  expiredStock?: number;
  nearestExpiryDate?: string | null;
  active: boolean;
  createdAt: string;
  updatedAt: string;
};

export type StockBatch = {
  id: string;
  stockItemId: string;
  grnItemId: string | null;
  grnId: string | null;
  grnNumber: string | null;
  batchNumber: string;
  manufactureDate: string | null;
  expiryDate: string | null;
  initialQty: number;
  remainingQty: number;
  buyingPrice: string;
  sellingPrice: string;
  active?: boolean;
  status: 'ACTIVE' | 'INACTIVE' | 'DEPLETED' | 'EXPIRED';
  createdAt: string;
};

export type StockItemBatchesResponse = {
  stockItem: {
    id: string;
    name: string;
    brandName: string;
    measurementType: string;
    category: StockItemCategory;
    currentStock: number;
  };
  items: StockBatch[];
};

export type ExpiryAlertItem = {
  id: string;
  stockItemId: string;
  itemName: string;
  brandName: string;
  category: StockItemCategory;
  measurementType: string;
  batchNumber: string;
  expiryDate: string;
  remainingQty: number;
  buyingPrice: string;
  sellingPrice: string;
  daysUntilExpiry: number;
};

export type ExpiryAlertsResponse = {
  days: number;
  expired: ExpiryAlertItem[];
  expiringSoon: ExpiryAlertItem[];
  buckets: {
    within30Days: ExpiryAlertItem[];
    within60Days: ExpiryAlertItem[];
    within90Days: ExpiryAlertItem[];
  };
  summary: {
    expiredCount: number;
    within30DaysCount: number;
    within60DaysCount: number;
    within90DaysCount: number;
    totalAlertCount: number;
  };
};

export const MEDICINE_MEASUREMENT_TYPES = [
  'Tablets',
  'Capsules',
  'Bottles',
  'Tubes',
  'Vials',
  'Ampoules',
  'Sachets',
  'Syringes',
  'Drops',
  'Inhalers',
  'Sprays',
  'Patches',
  'Suppositories',
  'Pessaries',
  'ml',
  'mg',
  'g',
  'Strips',
  'Packs',
  'Boxes',
  'Pieces',
  'Units',
] as const;

export const LAB_CONSUMABLE_MEASUREMENT_TYPES = [
  'Pieces',
  'Kits',
  'Tests',
  'Pairs',
  'Tubes',
  'Vials',
  'Syringes',
  'Swabs',
  'Slides',
  'ml',
  'Bottles',
  'Boxes',
  'Packs',
  'Strips',
  'Units',
] as const;

export const MEASUREMENT_TYPES = MEDICINE_MEASUREMENT_TYPES;

export const PACK_UNIT_TYPES = [
  'Card',
  'Strip',
  'Blister',
  'Box',
  'Pack',
  'Carton',
  'Case',
  'Bottle',
  'Tube',
  'Jar',
  'Tray',
  'Sachet',
] as const;

export const SUPPLIER_PAYMENT_METHODS = [
  { value: 'CASH', label: 'Cash' },
  { value: 'BANK_TRANSFER', label: 'Bank Transfer' },
  { value: 'CARD_EXTERNAL', label: 'Card' },
  { value: 'CHEQUE', label: 'Cheque' },
] as const;

export type GrnSummary = {
  id: string;
  grnNumber: string;
  supplierId: string;
  supplierName: string;
  totalAmount: string;
  notes: string | null;
  itemsCount: number;
  createdAt: string;
  createdBy: string;
};

export type GrnItemDetail = {
  id: string;
  stockItemId: string;
  itemName: string;
  brandName: string;
  measurementType: string;
  quantity: number;
  buyingPrice: string;
  sellingPrice: string;
  lineTotal: string;
  batchNumber?: string | null;
  manufactureDate?: string | null;
  expiryDate?: string | null;
  enteredUnit?: string;
  enteredQuantity?: number;
  conversionFactor?: number;
};

export type GrnDetailResponse = {
  grn: Omit<GrnSummary, 'itemsCount'>;
  items: GrnItemDetail[];
};

export type StockLedgerEntry = {
  id: string;
  stockItemId: string;
  batchId?: string | null;
  batchNumber?: string | null;
  manufactureDate?: string | null;
  expiryDate?: string | null;
  itemName: string;
  brandName: string;
  measurementType: string;
  transactionDate: string;
  inOutType: 'GRN' | 'SELL' | 'EXPIRED_WRITEOFF' | 'ADJUSTMENT';
  creditQty: number;
  debitQty: number;
  balanceAfter: number;
  referenceId: string;
  referenceNumber: string;
};
