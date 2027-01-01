import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { ClinicContext } from '../clinic-context/clinic-context.service.js';
import { FinanceLedgerService } from '../clinic-finance/finance-ledger.service.js';
import { TenantSqlClient } from '../tenant-provisioning/tenant-sql.client.js';
import type {
  CreateBrandDto,
  CreateGrnDto,
  CreateStockItemDto,
  CreateSupplierDto,
  ListInventoryQueryDto,
  ListStockLedgerQueryDto,
  RecordSupplierPaymentDto,
  StockItemCategory,
  SupplierCashbookQueryDto,
  UpdateStockItemDto,
  UpdateSupplierDto,
  WriteOffBatchDto,
} from './dto/inventory.dto.js';

type SupplierRow = {
  id: string;
  name: string;
  mobile_number: string;
  email: string | null;
  physical_address: string | null;
  active: boolean;
  created_at: Date;
  updated_at: Date;
  created_by: string;
  bills_count?: string;
  total_billed?: string;
  total_paid?: string;
};

type BrandRow = {
  id: string;
  name: string;
  active: boolean;
  created_at: Date;
  created_by: string;
  items_count?: string;
};

type StockItemUnitRow = {
  id: string;
  stock_item_id: string;
  unit_name: string;
  conversion_factor: string;
  selling_price: string | null;
  sort_order: number;
};

type StockItemRow = {
  id: string;
  brand_id: string;
  brand_name: string;
  category: StockItemCategory;
  name: string;
  measurement_type: string;
  pack_unit?: string | null;
  units_per_pack?: string;
  buying_price: string;
  selling_price: string;
  current_stock: string;
  reorder_level: string;
  sellable_stock?: string;
  expired_stock?: string;
  nearest_expiry_date?: string | null;
  nearest_batch_number?: string | null;
  nearest_batch_qty?: string | null;
  units?: StockItemUnitRow[];
  active: boolean;
  created_at: Date;
  updated_at: Date;
};

type StockBatchRow = {
  id: string;
  stock_item_id: string;
  grn_item_id: string | null;
  grn_id?: string | null;
  grn_number?: string | null;
  batch_number: string;
  manufacture_date: string | null;
  expiry_date: string | null;
  initial_qty: string;
  remaining_qty: string;
  buying_price: string;
  selling_price: string;
  active?: boolean;
  status?: 'ACTIVE' | 'INACTIVE' | 'DEPLETED' | 'EXPIRED';
  created_at: Date;
};

function cleanOptional(value?: string | null): string | null {
  if (value == null) return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function parseIsoDateOnly(value: string, label = 'Date'): string {
  const trimmed = value.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    throw new BadRequestException(`${label} must be in YYYY-MM-DD format`);
  }
  const parsed = new Date(`${trimmed}T00:00:00.000Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== trimmed) {
    throw new BadRequestException(`${label} is not a valid calendar date`);
  }
  return trimmed;
}

function serializeSupplier(row: SupplierRow) {
  return {
    id: row.id,
    name: row.name,
    mobileNumber: row.mobile_number,
    email: row.email,
    physicalAddress: row.physical_address,
    active: row.active ?? true,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
    createdBy: row.created_by,
    ...(row.bills_count !== undefined
      ? {
        billsCount: Number(row.bills_count ?? 0),
        totalBilled: Number(row.total_billed ?? 0).toFixed(2),
        totalPaid: Number(row.total_paid ?? 0).toFixed(2),
      }
      : {}),
  };
}

function serializeBrand(row: BrandRow) {
  return {
    id: row.id,
    name: row.name,
    active: row.active ?? true,
    createdAt: row.created_at.toISOString(),
    createdBy: row.created_by,
    ...(row.items_count !== undefined ? { itemsCount: Number(row.items_count) } : {}),
  };
}

function serializeStockItem(row: StockItemRow) {
  const sellableStock =
    row.sellable_stock !== undefined ? Number(row.sellable_stock) : Number(row.current_stock);
  const reorderLevel = Number(row.reorder_level ?? 0);
  return {
    id: row.id,
    brandId: row.brand_id,
    brandName: row.brand_name,
    category: row.category ?? 'MEDICINE',
    name: row.name,
    measurementType: row.measurement_type,
    packUnit: row.pack_unit ?? null,
    unitsPerPack: Number(row.units_per_pack ?? 1),
    units: (row.units ?? []).map((u) => ({
      id: u.id,
      unitName: u.unit_name,
      conversionFactor: Number(u.conversion_factor),
      sellingPrice: u.selling_price !== null && u.selling_price !== undefined ? Number(u.selling_price).toFixed(2) : null,
    })),
    buyingPrice: Number(row.buying_price).toFixed(2),
    sellingPrice: Number(row.selling_price).toFixed(2),
    currentStock: Number(row.current_stock),
    reorderLevel,
    isLowStock: row.active && reorderLevel > 0 && sellableStock <= reorderLevel,
    sellableStock,
    expiredStock: row.expired_stock !== undefined ? Number(row.expired_stock) : 0,
    nearestExpiryDate: row.nearest_expiry_date ?? null,
    nearestBatchNumber: row.nearest_batch_number ?? null,
    nearestBatchQty: row.nearest_batch_qty !== undefined && row.nearest_batch_qty !== null ? Number(row.nearest_batch_qty) : null,
    active: row.active,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
  };
}

@Injectable()
export class InventoryService {
  constructor(
    private readonly sql: TenantSqlClient,
    private readonly financeLedger: FinanceLedgerService,
  ) { }

  async listSuppliers(ctx: ClinicContext, query: ListInventoryQueryDto) {
    return this.sql.withClient(async (client) => {
      const conditions: string[] = [];
      const params: unknown[] = [];
      if (query.activeOnly) {
        conditions.push('s.active = TRUE');
      }
      const search = cleanOptional(query.search);
      if (search) {
        params.push(`%${search}%`);
        conditions.push(
          `(s.name ILIKE $${params.length} OR s.mobile_number ILIKE $${params.length} OR COALESCE(s.email, '') ILIKE $${params.length})`,
        );
      }
      const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

      const result = await client.query<SupplierRow>(
        `SELECT s.*,
                COALESCE(g.bills_count, 0)::text AS bills_count,
                COALESCE(g.total_billed, 0)::text AS total_billed,
                COALESCE(p.total_paid, 0)::text AS total_paid
         FROM ${ctx.quotedSchema}.suppliers s
         LEFT JOIN (
           SELECT supplier_id, COUNT(*) AS bills_count, COALESCE(SUM(total_amount), 0) AS total_billed
           FROM ${ctx.quotedSchema}.grns
           GROUP BY supplier_id
         ) g ON g.supplier_id = s.id
         LEFT JOIN (
           SELECT supplier_id, COALESCE(SUM(amount), 0) AS total_paid
           FROM ${ctx.quotedSchema}.supplier_payments
           WHERE status <> 'BOUNCED'
           GROUP BY supplier_id
         ) p ON p.supplier_id = s.id
         ${where}
         ORDER BY s.created_at DESC`,
        params,
      );

      return { items: result.rows.map(serializeSupplier) };
    });
  }

  async createSupplier(ctx: ClinicContext, dto: CreateSupplierDto) {
    const id = randomUUID();
    const name = dto.name.trim();
    const mobileNumber = dto.mobileNumber.trim();
    const email = cleanOptional(dto.email);
    const physicalAddress = cleanOptional(dto.physicalAddress);

    return this.sql.withClient(async (client) => {
      const result = await client.query<SupplierRow>(
        `INSERT INTO ${ctx.quotedSchema}.suppliers
           (id, name, mobile_number, email, physical_address, created_by)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING *`,
        [id, name, mobileNumber, email, physicalAddress, ctx.userId],
      );
      return serializeSupplier(result.rows[0]);
    });
  }

  async updateSupplier(ctx: ClinicContext, supplierId: string, dto: UpdateSupplierDto) {
    return this.sql.withClient(async (client) => {
      const currentRes = await client.query<SupplierRow>(
        `SELECT * FROM ${ctx.quotedSchema}.suppliers WHERE id = $1`,
        [supplierId],
      );
      const current = currentRes.rows[0];
      if (!current) {
        throw new NotFoundException('Supplier not found');
      }

      const nextEmail = dto.email !== undefined ? cleanOptional(dto.email) : current.email;
      if (nextEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(nextEmail)) {
        throw new BadRequestException('Enter a valid email address');
      }

      const result = await client.query<SupplierRow>(
        `UPDATE ${ctx.quotedSchema}.suppliers
         SET name = $2,
             mobile_number = $3,
             email = $4,
             physical_address = $5,
             active = $6,
             updated_at = NOW()
         WHERE id = $1
         RETURNING *`,
        [
          supplierId,
          dto.name !== undefined ? dto.name.trim() : current.name,
          dto.mobileNumber !== undefined ? dto.mobileNumber.trim() : current.mobile_number,
          nextEmail,
          dto.physicalAddress !== undefined
            ? cleanOptional(dto.physicalAddress)
            : current.physical_address,
          dto.active !== undefined ? dto.active : current.active,
        ],
      );
      return serializeSupplier(result.rows[0]);
    });
  }

  async setSupplierActive(ctx: ClinicContext, supplierId: string, active: boolean) {
    return this.sql.withClient(async (client) => {
      const result = await client.query<SupplierRow>(
        `UPDATE ${ctx.quotedSchema}.suppliers
         SET active = $2, updated_at = NOW()
         WHERE id = $1
         RETURNING *`,
        [supplierId, active],
      );
      if (result.rowCount === 0) {
        throw new NotFoundException('Supplier not found');
      }
      return serializeSupplier(result.rows[0]);
    });
  }

  async getSupplierProfile(ctx: ClinicContext, supplierId: string) {
    return this.sql.withClient(async (client) => {
      const supplierRes = await client.query<SupplierRow>(
        `SELECT * FROM ${ctx.quotedSchema}.suppliers WHERE id = $1`,
        [supplierId],
      );
      const supplierRow = supplierRes.rows[0];
      if (!supplierRow) {
        throw new NotFoundException('Supplier not found');
      }

      const paymentsRes = await client.query<{
        id: string;
        supplier_id: string;
        grn_id: string | null;
        grn_number: string | null;
        amount: string;
        payment_method: string;
        status: string;
        reference_no: string | null;
        paid_at: Date;
        created_by: string;
      }>(
        `SELECT sp.*, g.grn_number
         FROM ${ctx.quotedSchema}.supplier_payments sp
         LEFT JOIN ${ctx.quotedSchema}.grns g ON g.id = sp.grn_id
         WHERE sp.supplier_id = $1
         ORDER BY sp.paid_at DESC`,
        [supplierId],
      );

      const purchasedRes = await client.query<{
        id: string;
        grn_id: string;
        grn_number: string;
        stock_item_id: string;
        item_name: string;
        brand_name: string;
        measurement_type: string;
        quantity: string;
        buying_price: string;
        selling_price: string;
        line_total: string;
        purchased_at: Date;
      }>(
        `SELECT gi.id,
                gi.grn_id,
                g.grn_number,
                gi.stock_item_id,
                si.name AS item_name,
                sb.name AS brand_name,
                si.measurement_type,
                gi.quantity,
                gi.buying_price,
                gi.selling_price,
                gi.line_total,
                g.created_at AS purchased_at
         FROM ${ctx.quotedSchema}.grn_items gi
         JOIN ${ctx.quotedSchema}.grns g ON g.id = gi.grn_id
         JOIN ${ctx.quotedSchema}.stock_items si ON si.id = gi.stock_item_id
         JOIN ${ctx.quotedSchema}.stock_brands sb ON sb.id = si.brand_id
         WHERE g.supplier_id = $1
         ORDER BY g.created_at DESC, gi.id ASC`,
        [supplierId],
      );

      const billsRes = await client.query<{
        id: string;
        grn_number: string;
        total_amount: string;
        notes: string | null;
        created_at: Date;
        items_count: string;
      }>(
        `SELECT g.id,
                g.grn_number,
                g.total_amount,
                g.notes,
                g.created_at,
                COUNT(gi.id)::text AS items_count
         FROM ${ctx.quotedSchema}.grns g
         LEFT JOIN ${ctx.quotedSchema}.grn_items gi ON gi.grn_id = g.id
         WHERE g.supplier_id = $1
         GROUP BY g.id
         ORDER BY g.created_at DESC`,
        [supplierId],
      );

      return {
        supplier: serializeSupplier(supplierRow),
        payments: paymentsRes.rows.map((row) => ({
          id: row.id,
          supplierId: row.supplier_id,
          grnId: row.grn_id,
          grnNumber: row.grn_number,
          amount: Number(row.amount).toFixed(2),
          paymentMethod: row.payment_method,
          status: row.status ?? 'ACTIVE',
          referenceNo: row.reference_no,
          paidAt: row.paid_at.toISOString(),
          createdBy: row.created_by,
        })),
        purchasedItems: purchasedRes.rows.map((row) => ({
          id: row.id,
          grnId: row.grn_id,
          grnNumber: row.grn_number,
          stockItemId: row.stock_item_id,
          itemName: row.item_name,
          brandName: row.brand_name,
          measurementType: row.measurement_type,
          quantity: Number(row.quantity),
          buyingPrice: Number(row.buying_price).toFixed(2),
          sellingPrice: Number(row.selling_price).toFixed(2),
          lineTotal: Number(row.line_total).toFixed(2),
          purchasedAt: row.purchased_at.toISOString(),
        })),
        bills: billsRes.rows.map((row) => ({
          id: row.id,
          grnNumber: row.grn_number,
          totalAmount: Number(row.total_amount).toFixed(2),
          notes: row.notes,
          createdAt: row.created_at.toISOString(),
          itemsCount: Number(row.items_count),
        })),
      };
    });
  }

  async recordSupplierPayment(
    ctx: ClinicContext,
    supplierId: string,
    dto: RecordSupplierPaymentDto,
  ) {
    const rawLines =
      dto.lines && dto.lines.length > 0
        ? dto.lines
        : dto.amount !== undefined && dto.paymentMethod
          ? [
            {
              amount: dto.amount,
              paymentMethod: dto.paymentMethod,
              accountId: dto.accountId,
              referenceNo: dto.referenceNo,
              bankName: dto.bankName,
              payableDate: dto.payableDate,
            },
          ]
          : [];

    if (rawLines.length === 0) {
      throw new BadRequestException('Provide at least one payment line');
    }

    const totalSettling = rawLines.reduce((sum, l) => sum + Number(l.amount || 0), 0);
    if (totalSettling <= 0) {
      throw new BadRequestException('Total payment amount must be greater than 0');
    }

    return this.sql.withClient(async (client) => {
      await client.query('BEGIN');
      try {
        const sup = await client.query<{ id: string; name: string }>(
          `SELECT id, name FROM ${ctx.quotedSchema}.suppliers WHERE id = $1`,
          [supplierId],
        );
        if (sup.rowCount === 0) {
          throw new NotFoundException('Supplier not found');
        }
        const supplierName = sup.rows[0].name;

        const targetGrnIds =
          dto.grnIds && dto.grnIds.length > 0
            ? dto.grnIds
            : dto.grnId
              ? [dto.grnId]
              : [];

        const totalCreditRequested = rawLines
          .filter((l) => l.paymentMethod.trim() === 'CREDIT_POOL')
          .reduce((sum, l) => sum + Number(l.amount || 0), 0);

        if (totalCreditRequested > 0 && targetGrnIds.length === 0) {
          throw new BadRequestException(
            'Available Credit can only be applied to settle specific GRNs',
          );
        }

        const creditRows: Array<{
          id: string;
          amount: number;
          payment_method: string;
          reference_no: string | null;
          notes: string | null;
          payment_batch_id: string | null;
          paid_at: Date;
          created_by: string;
        }> = [];

        if (totalCreditRequested > 0) {
          const creditRes = await client.query<{
            id: string;
            amount: string;
            payment_method: string;
            reference_no: string | null;
            notes: string | null;
            payment_batch_id: string | null;
            paid_at: Date;
            created_by: string;
          }>(
            `SELECT id, amount, payment_method, reference_no, notes, payment_batch_id, paid_at, created_by
             FROM ${ctx.quotedSchema}.supplier_payments
             WHERE supplier_id = $1 AND grn_id IS NULL AND status <> 'BOUNCED'
             ORDER BY paid_at ASC
             FOR UPDATE`,
            [supplierId],
          );
          let availableCredit = 0;
          for (const cr of creditRes.rows) {
            const amt = Number(cr.amount || 0);
            availableCredit += amt;
            creditRows.push({
              ...cr,
              amount: amt,
            });
          }
          if (totalCreditRequested > availableCredit + 0.01) {
            throw new BadRequestException(
              `Requested credit (LKR ${totalCreditRequested.toFixed(2)}) exceeds available supplier credit (LKR ${availableCredit.toFixed(2)})`,
            );
          }
        }

        const grnAllocations: Array<{ grnId: string | null; amount: number }> = [];

        if (targetGrnIds.length === 1) {
          const singleGrnId = targetGrnIds[0];
          const lockRes = await client.query<{ id: string; total_amount: string }>(
            `SELECT id, total_amount
             FROM ${ctx.quotedSchema}.grns
             WHERE id = $1 AND supplier_id = $2
             FOR UPDATE`,
            [singleGrnId, supplierId],
          );
          if (lockRes.rowCount === 0) {
            throw new BadRequestException('Selected GRN does not belong to this supplier');
          }
          const paidRes = await client.query<{ paid_amount: string }>(
            `SELECT COALESCE(SUM(amount), 0)::text AS paid_amount
             FROM ${ctx.quotedSchema}.supplier_payments
             WHERE grn_id = $1 AND status <> 'BOUNCED'`,
            [singleGrnId],
          );
          const remaining = Math.max(
            0,
            Number(lockRes.rows[0].total_amount) - Number(paidRes.rows[0]?.paid_amount ?? 0),
          );
          if (totalSettling > remaining + 0.01) {
            throw new BadRequestException(
              `Payment total (LKR ${totalSettling.toFixed(2)}) exceeds remaining GRN balance (LKR ${remaining.toFixed(2)})`,
            );
          }
          grnAllocations.push({ grnId: singleGrnId, amount: totalSettling });
        } else if (targetGrnIds.length > 1) {
          const lockedGrnsRes = await client.query<{ id: string; total_amount: string }>(
            `SELECT id, total_amount
             FROM ${ctx.quotedSchema}.grns
             WHERE id = ANY($1::uuid[]) AND supplier_id = $2
             ORDER BY created_at ASC
             FOR UPDATE`,
            [targetGrnIds, supplierId],
          );
          if (lockedGrnsRes.rowCount !== targetGrnIds.length) {
            throw new BadRequestException('One or more selected GRNs do not belong to this supplier');
          }
          const paidMapRes = await client.query<{ grn_id: string; paid_amount: string }>(
            `SELECT grn_id, COALESCE(SUM(amount), 0)::text AS paid_amount
             FROM ${ctx.quotedSchema}.supplier_payments
             WHERE grn_id = ANY($1::uuid[]) AND status <> 'BOUNCED'
             GROUP BY grn_id`,
            [targetGrnIds],
          );
          const paidByGrn = new Map<string, number>();
          for (const p of paidMapRes.rows) {
            paidByGrn.set(p.grn_id, Number(p.paid_amount || 0));
          }

          let leftToAllocate = totalSettling;
          for (const g of lockedGrnsRes.rows) {
            if (leftToAllocate <= 0.009) break;
            const paidSoFar = paidByGrn.get(g.id) ?? 0;
            const rem = Math.max(0, Number(g.total_amount) - paidSoFar);
            if (rem <= 0) continue;
            const alloc = Math.min(leftToAllocate, rem);
            grnAllocations.push({ grnId: g.id, amount: Number(alloc.toFixed(2)) });
            leftToAllocate = Number((leftToAllocate - alloc).toFixed(2));
          }
          if (leftToAllocate > 0.01) {
            if (totalCreditRequested > 0) {
              throw new BadRequestException(
                'Total payment including Available Credit cannot exceed the remaining balance of selected GRNs',
              );
            }
            grnAllocations.push({ grnId: null, amount: leftToAllocate });
          }
        } else {
          grnAllocations.push({ grnId: null, amount: totalSettling });
        }

        const batchId = randomUUID();
        const paidAt = dto.paidAt ? new Date(dto.paidAt) : new Date();
        const notes = cleanOptional(dto.notes);

        // Split payment lines across the GRN allocations cleanly.
        const insertedRows: Array<{
          id: string;
          supplierId: string;
          grnId: string | null;
          amount: string;
          paymentMethod: string;
          referenceNo: string | null;
          notes: string | null;
          paymentBatchId: string | null;
          paidAt: string;
          createdBy: string;
        }> = [];

        let lineIdx = 0;
        let lineRem = Number(rawLines[0].amount);
        let creditIdx = 0;

        for (const alloc of grnAllocations) {
          let allocRem = alloc.amount;
          while (allocRem > 0.009 && lineIdx < rawLines.length) {
            const line = rawLines[lineIdx];
            const take = Math.min(allocRem, lineRem);

            if (line.paymentMethod.trim() === 'CREDIT_POOL') {
              let creditToApply = take;
              while (creditToApply > 0.009 && creditIdx < creditRows.length) {
                const cr = creditRows[creditIdx];
                if (cr.amount <= 0.009) {
                  creditIdx += 1;
                  continue;
                }
                const useAmt = Math.min(creditToApply, cr.amount);
                if (useAmt >= cr.amount - 0.009 && alloc.grnId) {
                  const upd = await client.query<{
                    id: string;
                    supplier_id: string;
                    grn_id: string | null;
                    amount: string;
                    payment_method: string;
                    reference_no: string | null;
                    notes: string | null;
                    payment_batch_id: string | null;
                    paid_at: Date;
                    created_by: string;
                  }>(
                    `UPDATE ${ctx.quotedSchema}.supplier_payments
                     SET grn_id = $1
                     WHERE id = $2
                     RETURNING *`,
                    [alloc.grnId, cr.id],
                  );
                  const row = upd.rows[0];
                  insertedRows.push({
                    id: row.id,
                    supplierId: row.supplier_id,
                    grnId: row.grn_id,
                    amount: Number(row.amount).toFixed(2),
                    paymentMethod: row.payment_method,
                    referenceNo: row.reference_no,
                    notes: row.notes,
                    paymentBatchId: row.payment_batch_id,
                    paidAt: row.paid_at.toISOString(),
                    createdBy: row.created_by,
                  });
                  cr.amount = 0;
                  creditIdx += 1;
                } else {
                  const newRem = Number((cr.amount - useAmt).toFixed(2));
                  await client.query(
                    `UPDATE ${ctx.quotedSchema}.supplier_payments
                     SET amount = $1
                     WHERE id = $2`,
                    [newRem.toFixed(2), cr.id],
                  );
                  cr.amount = newRem;

                  const splitId = randomUUID();
                  const ins = await client.query<{
                    id: string;
                    supplier_id: string;
                    grn_id: string | null;
                    amount: string;
                    payment_method: string;
                    reference_no: string | null;
                    notes: string | null;
                    payment_batch_id: string | null;
                    paid_at: Date;
                    created_by: string;
                  }>(
                    `INSERT INTO ${ctx.quotedSchema}.supplier_payments
                       (id, supplier_id, grn_id, amount, payment_method, reference_no, notes, payment_batch_id, paid_at, created_by)
                     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
                     RETURNING *`,
                    [
                      splitId,
                      supplierId,
                      alloc.grnId,
                      useAmt.toFixed(2),
                      cr.payment_method,
                      cr.reference_no,
                      cr.notes ?? notes,
                      cr.payment_batch_id ?? batchId,
                      cr.paid_at,
                      cr.created_by,
                    ],
                  );
                  const row = ins.rows[0];
                  insertedRows.push({
                    id: row.id,
                    supplierId: row.supplier_id,
                    grnId: row.grn_id,
                    amount: Number(row.amount).toFixed(2),
                    paymentMethod: row.payment_method,
                    referenceNo: row.reference_no,
                    notes: row.notes,
                    paymentBatchId: row.payment_batch_id,
                    paidAt: row.paid_at.toISOString(),
                    createdBy: row.created_by,
                  });
                }
                creditToApply = Number((creditToApply - useAmt).toFixed(2));
              }
            } else {
              const id = randomUUID();
              const methodUpper = line.paymentMethod.trim().toUpperCase();
              const isCheque = methodUpper === 'CHEQUE';
              const resolvedAccountId = isCheque
                ? (line.accountId ?? null)
                : await this.financeLedger.resolveAccountIdForMethod(
                    client,
                    ctx.quotedSchema,
                    methodUpper,
                    line.accountId,
                  );

              const result = await client.query<{
                id: string;
                supplier_id: string;
                grn_id: string | null;
                amount: string;
                payment_method: string;
                reference_no: string | null;
                notes: string | null;
                payment_batch_id: string | null;
                paid_at: Date;
                created_by: string;
              }>(
                `INSERT INTO ${ctx.quotedSchema}.supplier_payments
                   (id, supplier_id, grn_id, amount, payment_method, account_id, reference_no, notes, payment_batch_id, paid_at, created_by)
                 VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
                 RETURNING *`,
                [
                  id,
                  supplierId,
                  alloc.grnId,
                  take.toFixed(2),
                  line.paymentMethod.trim(),
                  resolvedAccountId,
                  cleanOptional(line.referenceNo),
                  notes,
                  batchId,
                  paidAt,
                  ctx.userId,
                ],
              );
              const row = result.rows[0];

              if (isCheque) {
                const payableDate = (line.payableDate ?? paidAt.toISOString()).slice(0, 10);
                await client.query(
                  `INSERT INTO ${ctx.quotedSchema}.cheques (
                    id, cheque_number, direction, party_type, party_id, party_name,
                    bank_name, payable_date, cheque_type, amount, status, account_id,
                    source_table, source_id, notes, created_by
                  ) VALUES (
                    $1, $2, 'OUTGOING', 'SUPPLIER', $3, $4,
                    $5, $6::date, $7, $8::numeric(14,2), 'IN_HAND', $9,
                    'supplier_payments', $10, $11, $12
                  )`,
                  [
                    randomUUID(),
                    cleanOptional(line.referenceNo) ?? `CHQ-${row.id.slice(0, 8).toUpperCase()}`,
                    supplierId,
                    supplierName,
                    cleanOptional(line.bankName) ?? 'Clinic Bank',
                    payableDate,
                    line.chequeType === 'OPEN' ? 'OPEN' : 'CROSSED',
                    take.toFixed(2),
                    resolvedAccountId,
                    row.id,
                    notes ?? `Supplier payment to ${supplierName}`,
                    ctx.userId,
                  ],
                );
              } else if (resolvedAccountId) {
                await this.financeLedger.postTransaction(client, ctx.quotedSchema, {
                  accountId: resolvedAccountId,
                  txDate: paidAt,
                  txCategory: 'SUPPLIER_PAYMENT',
                  direction: 'DEBIT',
                  amount: take,
                  partyType: 'SUPPLIER',
                  partyId: supplierId,
                  partyName: supplierName,
                  description: `Supplier payment to ${supplierName}${notes ? ` — ${notes}` : ''}`,
                  externalReference: cleanOptional(line.referenceNo),
                  sourceTable: 'supplier_payments',
                  sourceId: row.id,
                  createdBy: ctx.userId,
                });
              }

              insertedRows.push({
                id: row.id,
                supplierId: row.supplier_id,
                grnId: row.grn_id,
                amount: Number(row.amount).toFixed(2),
                paymentMethod: row.payment_method,
                referenceNo: row.reference_no,
                notes: row.notes,
                paymentBatchId: row.payment_batch_id,
                paidAt: row.paid_at.toISOString(),
                createdBy: row.created_by,
              });
            }

            allocRem = Number((allocRem - take).toFixed(2));
            lineRem = Number((lineRem - take).toFixed(2));
            if (lineRem <= 0.009) {
              lineIdx += 1;
              if (lineIdx < rawLines.length) {
                lineRem = Number(rawLines[lineIdx].amount);
              }
            }
          }
        }

        await client.query('COMMIT');
        return {
          ...insertedRows[0],
          batchId,
          items: insertedRows,
        };
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      }
    });
  }

  async getSupplierCashbookOutstanding(ctx: ClinicContext, query: SupplierCashbookQueryDto) {
    return this.sql.withClient(async (client) => {
      const search = query.search?.trim();
      const params: unknown[] = [];
      const conditions: string[] = [];

      if (query.supplierId) {
        params.push(query.supplierId);
        conditions.push(`g.supplier_id = $${params.length}`);
      }
      if (search) {
        params.push(`%${search}%`);
        conditions.push(
          `(g.grn_number ILIKE $${params.length} OR s.name ILIKE $${params.length} OR COALESCE(g.notes, '') ILIKE $${params.length})`,
        );
      }

      const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

      const grnsRes = await client.query<{
        id: string;
        grn_number: string;
        supplier_id: string;
        supplier_name: string;
        total_amount: string;
        paid_amount: string;
        notes: string | null;
        created_at: Date;
      }>(
        `SELECT g.id,
                g.grn_number,
                g.supplier_id,
                s.name AS supplier_name,
                g.total_amount,
                COALESCE(SUM(sp.amount), 0)::text AS paid_amount,
                g.notes,
                g.created_at
         FROM ${ctx.quotedSchema}.grns g
         JOIN ${ctx.quotedSchema}.suppliers s ON s.id = g.supplier_id
         LEFT JOIN ${ctx.quotedSchema}.supplier_payments sp
           ON sp.grn_id = g.id AND sp.status <> 'BOUNCED'
         ${where}
         GROUP BY g.id, s.name
         ORDER BY g.created_at DESC`,
        params,
      );

      const creditRes = await client.query<{
        supplier_id: string;
        supplier_name: string;
        mobile_number: string;
        credit_amount: string;
      }>(
        `SELECT s.id AS supplier_id,
                s.name AS supplier_name,
                s.mobile_number,
                COALESCE(SUM(sp.amount), 0)::text AS credit_amount
         FROM ${ctx.quotedSchema}.suppliers s
         LEFT JOIN ${ctx.quotedSchema}.supplier_payments sp
           ON sp.supplier_id = s.id AND sp.grn_id IS NULL AND sp.status <> 'BOUNCED'
         GROUP BY s.id`,
      );

      const creditBySupplier = new Map<
        string,
        { supplierName: string; mobileNumber: string; credit: number }
      >();
      let availableCreditPool = 0;
      for (const row of creditRes.rows) {
        const credit = Number(row.credit_amount || 0);
        creditBySupplier.set(row.supplier_id, {
          supplierName: row.supplier_name,
          mobileNumber: row.mobile_number,
          credit,
        });
        availableCreditPool += credit;
      }

      const supplierMap = new Map<
        string,
        {
          supplierId: string;
          supplierName: string;
          mobileNumber: string;
          totalBilled: number;
          totalPaid: number;
          outstanding: number;
          availableCredit: number;
          unpaidGrnsCount: number;
        }
      >();

      const unpaidGrns: Array<{
        id: string;
        grnNumber: string;
        supplierId: string;
        supplierName: string;
        totalAmount: string;
        paidAmount: string;
        outstandingAmount: string;
        status: 'UNPAID' | 'PARTIAL';
        notes: string | null;
        createdAt: string;
      }> = [];

      let totalOutstanding = 0;

      for (const row of grnsRes.rows) {
        const total = Number(row.total_amount || 0);
        const paid = Number(row.paid_amount || 0);
        const remaining = Math.max(0, Number((total - paid).toFixed(2)));
        const isPaid = remaining <= 0.009;

        const supMeta = creditBySupplier.get(row.supplier_id);
        let supEntry = supplierMap.get(row.supplier_id);
        if (!supEntry) {
          supEntry = {
            supplierId: row.supplier_id,
            supplierName: row.supplier_name,
            mobileNumber: supMeta?.mobileNumber ?? '',
            totalBilled: 0,
            totalPaid: 0,
            outstanding: 0,
            availableCredit: supMeta?.credit ?? 0,
            unpaidGrnsCount: 0,
          };
          supplierMap.set(row.supplier_id, supEntry);
        }

        supEntry.totalBilled += total;
        supEntry.totalPaid += paid;
        supEntry.outstanding += remaining;

        if (!isPaid) {
          totalOutstanding += remaining;
          supEntry.unpaidGrnsCount += 1;
          unpaidGrns.push({
            id: row.id,
            grnNumber: row.grn_number,
            supplierId: row.supplier_id,
            supplierName: row.supplier_name,
            totalAmount: total.toFixed(2),
            paidAmount: paid.toFixed(2),
            outstandingAmount: remaining.toFixed(2),
            status: paid > 0.009 ? 'PARTIAL' : 'UNPAID',
            notes: row.notes,
            createdAt: row.created_at.toISOString(),
          });
        }
      }

      const bySupplier = Array.from(supplierMap.values())
        .filter((s) => s.outstanding > 0.009 || s.availableCredit > 0.009)
        .map((s) => ({
          supplierId: s.supplierId,
          supplierName: s.supplierName,
          mobileNumber: s.mobileNumber,
          totalBilled: s.totalBilled.toFixed(2),
          totalPaid: s.totalPaid.toFixed(2),
          outstanding: s.outstanding.toFixed(2),
          availableCredit: s.availableCredit.toFixed(2),
          unpaidGrnsCount: s.unpaidGrnsCount,
        }))
        .sort((a, b) => Number(b.outstanding) - Number(a.outstanding));

      const suppliersWithOutstanding = bySupplier.filter(
        (s) => Number(s.outstanding) > 0.009,
      ).length;

      return {
        summary: {
          totalOutstanding: totalOutstanding.toFixed(2),
          suppliersWithOutstanding,
          unpaidOrdersCount: unpaidGrns.length,
          availableCreditPool: availableCreditPool.toFixed(2),
        },
        bySupplier,
        unpaidGrns,
      };
    });
  }

  async listSupplierCashbookPayments(ctx: ClinicContext, query: SupplierCashbookQueryDto) {
    return this.sql.withClient(async (client) => {
      const params: unknown[] = [];
      const conditions: string[] = [];

      if (query.supplierId) {
        params.push(query.supplierId);
        conditions.push(`sp.supplier_id = $${params.length}`);
      }
      if (query.paymentMethod && query.paymentMethod !== 'ALL') {
        params.push(query.paymentMethod);
        conditions.push(`sp.payment_method = $${params.length}`);
      }
      if (query.from) {
        params.push(query.from);
        conditions.push(`(sp.paid_at AT TIME ZONE 'Asia/Colombo')::date >= $${params.length}::date`);
      }
      if (query.to) {
        params.push(query.to);
        conditions.push(`(sp.paid_at AT TIME ZONE 'Asia/Colombo')::date <= $${params.length}::date`);
      }
      if (query.search?.trim()) {
        params.push(`%${query.search.trim()}%`);
        conditions.push(
          `(s.name ILIKE $${params.length} OR COALESCE(g.grn_number, '') ILIKE $${params.length} OR COALESCE(sp.reference_no, '') ILIKE $${params.length} OR COALESCE(sp.notes, '') ILIKE $${params.length})`,
        );
      }

      const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

      const res = await client.query<{
        id: string;
        supplier_id: string;
        supplier_name: string;
        grn_id: string | null;
        grn_number: string | null;
        amount: string;
        payment_method: string;
        status: string;
        reference_no: string | null;
        notes: string | null;
        payment_batch_id: string | null;
        paid_at: Date;
        created_by: string;
      }>(
        `SELECT sp.id,
                sp.supplier_id,
                s.name AS supplier_name,
                sp.grn_id,
                g.grn_number,
                sp.amount,
                sp.payment_method,
                sp.status,
                sp.reference_no,
                sp.notes,
                sp.payment_batch_id,
                sp.paid_at,
                sp.created_by
         FROM ${ctx.quotedSchema}.supplier_payments sp
         JOIN ${ctx.quotedSchema}.suppliers s ON s.id = sp.supplier_id
         LEFT JOIN ${ctx.quotedSchema}.grns g ON g.id = sp.grn_id
         ${where}
         ORDER BY sp.paid_at DESC`,
        params,
      );

      let totalPaid = 0;
      const items = res.rows.map((row) => {
        const amt = Number(row.amount || 0);
        const status = row.status ?? 'ACTIVE';
        if (status !== 'BOUNCED') {
          totalPaid += amt;
        }
        return {
          id: row.id,
          supplierId: row.supplier_id,
          supplierName: row.supplier_name,
          grnId: row.grn_id,
          grnNumber: row.grn_number,
          amount: amt.toFixed(2),
          paymentMethod: row.payment_method,
          status,
          referenceNo: row.reference_no,
          notes: row.notes,
          paymentBatchId: row.payment_batch_id,
          paidAt: row.paid_at.toISOString(),
          createdBy: row.created_by,
        };
      });

      return {
        items,
        totalPaid: totalPaid.toFixed(2),
      };
    });
  }

  async listBrands(ctx: ClinicContext, query?: ListInventoryQueryDto) {
    return this.sql.withClient(async (client) => {
      const where = query?.activeOnly ? 'WHERE sb.active = TRUE' : '';
      const result = await client.query<BrandRow>(
        `SELECT sb.*, COUNT(si.id)::text AS items_count
         FROM ${ctx.quotedSchema}.stock_brands sb
         LEFT JOIN ${ctx.quotedSchema}.stock_items si ON si.brand_id = sb.id
         ${where}
         GROUP BY sb.id
         ORDER BY sb.name ASC`,
      );
      return { items: result.rows.map(serializeBrand) };
    });
  }

  async setBrandActive(ctx: ClinicContext, brandId: string, active: boolean) {
    return this.sql.withClient(async (client) => {
      const result = await client.query<BrandRow>(
        `UPDATE ${ctx.quotedSchema}.stock_brands
         SET active = $2
         WHERE id = $1
         RETURNING *`,
        [brandId, active],
      );
      if (result.rowCount === 0) {
        throw new NotFoundException('Brand not found');
      }
      return serializeBrand(result.rows[0]);
    });
  }

  async deleteBrand(ctx: ClinicContext, brandId: string) {
    return this.sql.withClient(async (client) => {
      const existing = await client.query<{ id: string }>(
        `SELECT id FROM ${ctx.quotedSchema}.stock_brands WHERE id = $1`,
        [brandId],
      );
      if (existing.rowCount === 0) {
        throw new NotFoundException('Brand not found');
      }

      const used = await client.query<{ id: string }>(
        `SELECT id FROM ${ctx.quotedSchema}.stock_items WHERE brand_id = $1 LIMIT 1`,
        [brandId],
      );
      if ((used.rowCount ?? 0) > 0) {
        throw new ConflictException(
          'Cannot delete this brand because it is used by existing stock items',
        );
      }

      await client.query(`DELETE FROM ${ctx.quotedSchema}.stock_brands WHERE id = $1`, [
        brandId,
      ]);
      return { deleted: true };
    });
  }

  async createBrand(ctx: ClinicContext, dto: CreateBrandDto) {
    const name = dto.name.trim();
    return this.sql.withClient(async (client) => {
      const existing = await client.query<{ id: string }>(
        `SELECT id FROM ${ctx.quotedSchema}.stock_brands WHERE LOWER(name) = LOWER($1)`,
        [name],
      );
      if ((existing.rowCount ?? 0) > 0) {
        throw new ConflictException('A brand with this name already exists');
      }

      const id = randomUUID();
      const result = await client.query<BrandRow>(
        `INSERT INTO ${ctx.quotedSchema}.stock_brands (id, name, created_by)
         VALUES ($1, $2, $3)
         RETURNING *`,
        [id, name, ctx.userId],
      );
      return serializeBrand(result.rows[0]);
    });
  }

  async listStockItems(ctx: ClinicContext, query: ListInventoryQueryDto) {
    return this.sql.withClient(async (client) => {
      const conditions: string[] = [];
      const params: unknown[] = [];

      if (query.activeOnly) {
        conditions.push('si.active = TRUE');
        conditions.push('sb.active = TRUE');
      }
      const search = cleanOptional(query.search);
      if (search) {
        params.push(`%${search}%`);
        conditions.push(
          `(si.name ILIKE $${params.length} OR sb.name ILIKE $${params.length} OR si.measurement_type ILIKE $${params.length})`,
        );
      }
      if (query.category) {
        params.push(query.category);
        conditions.push(`si.category = $${params.length}`);
      }

      const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
      const result = await client.query<StockItemRow>(
        `SELECT si.*,
                sb.name AS brand_name,
                COALESCE(batch_agg.sellable_stock, 0)::text AS sellable_stock,
                COALESCE(batch_agg.expired_stock, 0)::text AS expired_stock,
                COALESCE(fefo.expiry_date, batch_agg.nearest_expiry_date) AS nearest_expiry_date,
                fefo.batch_number AS nearest_batch_number,
                fefo.remaining_qty::text AS nearest_batch_qty
         FROM ${ctx.quotedSchema}.stock_items si
         JOIN ${ctx.quotedSchema}.stock_brands sb ON sb.id = si.brand_id
         LEFT JOIN (
           SELECT stock_item_id,
                  COALESCE(SUM(remaining_qty) FILTER (WHERE active = TRUE AND (expiry_date IS NULL OR expiry_date >= CURRENT_DATE)), 0) AS sellable_stock,
                  COALESCE(SUM(remaining_qty) FILTER (WHERE expiry_date IS NOT NULL AND expiry_date < CURRENT_DATE), 0) AS expired_stock,
                  MIN(expiry_date) FILTER (WHERE active = TRUE AND remaining_qty > 0 AND expiry_date IS NOT NULL)::text AS nearest_expiry_date
           FROM ${ctx.quotedSchema}.stock_batches
           WHERE remaining_qty > 0
           GROUP BY stock_item_id
         ) batch_agg ON batch_agg.stock_item_id = si.id
         LEFT JOIN (
           SELECT DISTINCT ON (stock_item_id)
                  stock_item_id,
                  batch_number,
                  expiry_date::text AS expiry_date,
                  remaining_qty
           FROM ${ctx.quotedSchema}.stock_batches
           WHERE active = TRUE
             AND remaining_qty > 0
             AND (expiry_date IS NULL OR expiry_date >= CURRENT_DATE)
           ORDER BY stock_item_id, expiry_date ASC NULLS LAST, created_at ASC
         ) fefo ON fefo.stock_item_id = si.id
         ${where}
         ORDER BY si.created_at DESC`,
        params,
      );

      const unitsMap = await this.fetchStockItemUnitsMap(
        client,
        ctx.quotedSchema,
        result.rows.map((r) => r.id),
      );
      return {
        items: result.rows.map((row) =>
          serializeStockItem({ ...row, units: unitsMap.get(row.id) ?? [] }),
        ),
      };
    });
  }

  private async fetchStockItemUnitsMap(
    client: { query: <T>(sql: string, params?: unknown[]) => Promise<{ rows: T[] }> },
    quotedSchema: string,
    stockItemIds: string[],
  ): Promise<Map<string, StockItemUnitRow[]>> {
    const map = new Map<string, StockItemUnitRow[]>();
    if (stockItemIds.length === 0) return map;
    const res = await client.query<StockItemUnitRow>(
      `SELECT id, stock_item_id, unit_name, conversion_factor::text, selling_price::text, sort_order
       FROM ${quotedSchema}.stock_item_units
       WHERE stock_item_id = ANY($1::uuid[])
       ORDER BY sort_order ASC, conversion_factor ASC`,
      [stockItemIds],
    );
    for (const row of res.rows) {
      const list = map.get(row.stock_item_id) ?? [];
      list.push(row);
      map.set(row.stock_item_id, list);
    }
    return map;
  }

  private normalizeUnitsInput(
    measurementType: string,
    units?: Array<{ unitName: string; conversionFactor: number; sellingPrice?: number | null }>,
    packUnit?: string | null,
    unitsPerPack?: number,
  ): Array<{ unitName: string; conversionFactor: number; sellingPrice: number | null }> {
    const baseLower = measurementType.trim().toLowerCase();
    if (units !== undefined) {
      const seen = new Set<string>();
      const cleaned: Array<{ unitName: string; conversionFactor: number; sellingPrice: number | null }> = [];
      for (const u of units) {
        const name = u.unitName.trim();
        const key = name.toLowerCase();
        if (!name || key === baseLower || seen.has(key)) continue;
        seen.add(key);
        cleaned.push({
          unitName: name,
          conversionFactor: Math.round(u.conversionFactor * 100) / 100,
          sellingPrice:
            u.sellingPrice !== undefined && u.sellingPrice !== null
              ? Math.round(u.sellingPrice * 100) / 100
              : null,
        });
      }
      return cleaned;
    }
    const cleanPack = cleanOptional(packUnit);
    if (cleanPack && cleanPack.toLowerCase() !== baseLower && (unitsPerPack ?? 1) > 1) {
      return [
        {
          unitName: cleanPack,
          conversionFactor: Math.round((unitsPerPack ?? 1) * 100) / 100,
          sellingPrice: null,
        },
      ];
    }
    return [];
  }

  private async syncStockItemUnits(
    client: { query: <T>(sql: string, params?: unknown[]) => Promise<{ rows: T[] }> },
    quotedSchema: string,
    stockItemId: string,
    units: Array<{ unitName: string; conversionFactor: number; sellingPrice: number | null }>,
  ): Promise<StockItemUnitRow[]> {
    await client.query(`DELETE FROM ${quotedSchema}.stock_item_units WHERE stock_item_id = $1`, [
      stockItemId,
    ]);
    const saved: StockItemUnitRow[] = [];
    for (let i = 0; i < units.length; i += 1) {
      const u = units[i]!;
      const res = await client.query<StockItemUnitRow>(
        `INSERT INTO ${quotedSchema}.stock_item_units
           (id, stock_item_id, unit_name, conversion_factor, selling_price, sort_order)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING id, stock_item_id, unit_name, conversion_factor::text, selling_price::text, sort_order`,
        [
          randomUUID(),
          stockItemId,
          u.unitName,
          u.conversionFactor.toFixed(2),
          u.sellingPrice !== null ? u.sellingPrice.toFixed(2) : null,
          i,
        ],
      );
      if (res.rows[0]) saved.push(res.rows[0]);
    }
    return saved;
  }

  async createStockItem(ctx: ClinicContext, dto: CreateStockItemDto) {
    return this.sql.withClient(async (client) => {
      const brandRes = await client.query<{ id: string; name: string; active: boolean }>(
        `SELECT id, name, active FROM ${ctx.quotedSchema}.stock_brands WHERE id = $1`,
        [dto.brandId],
      );
      const brand = brandRes.rows[0];
      if (!brand) {
        throw new BadRequestException('Selected brand does not exist');
      }
      if (!brand.active) {
        throw new BadRequestException('Selected brand is inactive');
      }

      const id = randomUUID();
      const category = dto.category ?? 'MEDICINE';
      const reorderLevel = dto.reorderLevel ?? 0;
      const normalizedUnits = this.normalizeUnitsInput(
        dto.measurementType,
        dto.units,
        dto.packUnit,
        dto.unitsPerPack,
      );
      const primaryPack = normalizedUnits[0];
      const packUnit = primaryPack?.unitName ?? cleanOptional(dto.packUnit);
      const unitsPerPack = primaryPack?.conversionFactor ?? (packUnit ? (dto.unitsPerPack ?? 1) : 1);
      const result = await client.query<Omit<StockItemRow, 'brand_name'>>(
        `INSERT INTO ${ctx.quotedSchema}.stock_items
           (id, brand_id, category, name, measurement_type, pack_unit, units_per_pack, buying_price, selling_price, current_stock, reorder_level, active, created_by)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 0, $10, TRUE, $11)
         RETURNING *`,
        [
          id,
          dto.brandId,
          category,
          dto.name.trim(),
          dto.measurementType.trim(),
          packUnit,
          unitsPerPack.toFixed(2),
          dto.buyingPrice.toFixed(2),
          dto.sellingPrice.toFixed(2),
          reorderLevel.toFixed(2),
          ctx.userId,
        ],
      );

      const savedUnits = await this.syncStockItemUnits(client, ctx.quotedSchema, id, normalizedUnits);
      return serializeStockItem({ ...result.rows[0], brand_name: brand.name, units: savedUnits });
    });
  }

  async updateStockItem(ctx: ClinicContext, id: string, dto: UpdateStockItemDto) {
    return this.sql.withClient(async (client) => {
      const currentRes = await client.query<Omit<StockItemRow, 'brand_name'>>(
        `SELECT * FROM ${ctx.quotedSchema}.stock_items WHERE id = $1`,
        [id],
      );
      const current = currentRes.rows[0];
      if (!current) {
        throw new NotFoundException('Stock item not found');
      }

      const brandId = dto.brandId ?? current.brand_id;
      const brandRes = await client.query<{ id: string; name: string; active: boolean }>(
        `SELECT id, name, active FROM ${ctx.quotedSchema}.stock_brands WHERE id = $1`,
        [brandId],
      );
      const brand = brandRes.rows[0];
      if (!brand) {
        throw new BadRequestException('Selected brand does not exist');
      }
      if (brandId !== current.brand_id && !brand.active) {
        throw new BadRequestException('Selected brand is inactive');
      }

      const nextMeasurementType =
        dto.measurementType !== undefined ? dto.measurementType.trim() : current.measurement_type;
      const shouldSyncUnits =
        dto.units !== undefined || dto.packUnit !== undefined || dto.unitsPerPack !== undefined;
      const normalizedUnits = shouldSyncUnits
        ? this.normalizeUnitsInput(
          nextMeasurementType,
          dto.units,
          dto.packUnit !== undefined ? dto.packUnit : current.pack_unit,
          dto.unitsPerPack !== undefined ? dto.unitsPerPack : Number(current.units_per_pack ?? 1),
        )
        : undefined;

      const nextPackUnit =
        normalizedUnits !== undefined
          ? (normalizedUnits[0]?.unitName ?? null)
          : (current.pack_unit ?? null);
      const nextUnitsPerPack =
        normalizedUnits !== undefined
          ? (normalizedUnits[0]?.conversionFactor.toFixed(2) ?? '1.00')
          : (current.units_per_pack ?? '1.00');

      const result = await client.query<Omit<StockItemRow, 'brand_name'>>(
        `UPDATE ${ctx.quotedSchema}.stock_items
         SET brand_id = $2,
             category = $3,
             name = $4,
             measurement_type = $5,
             pack_unit = $6,
             units_per_pack = $7,
             buying_price = $8,
             selling_price = $9,
             reorder_level = $10,
             active = $11,
             updated_at = NOW()
         WHERE id = $1
         RETURNING *`,
        [
          id,
          brandId,
          dto.category ?? current.category ?? 'MEDICINE',
          dto.name !== undefined ? dto.name.trim() : current.name,
          nextMeasurementType,
          nextPackUnit,
          nextUnitsPerPack,
          dto.buyingPrice !== undefined ? dto.buyingPrice.toFixed(2) : current.buying_price,
          dto.sellingPrice !== undefined ? dto.sellingPrice.toFixed(2) : current.selling_price,
          dto.reorderLevel !== undefined ? dto.reorderLevel.toFixed(2) : current.reorder_level ?? '0',
          dto.active !== undefined ? dto.active : current.active,
        ],
      );

      const units =
        normalizedUnits !== undefined
          ? await this.syncStockItemUnits(client, ctx.quotedSchema, id, normalizedUnits)
          : ((await this.fetchStockItemUnitsMap(client, ctx.quotedSchema, [id])).get(id) ?? []);

      return serializeStockItem({ ...result.rows[0], brand_name: brand.name, units });
    });
  }

  async listGrns(ctx: ClinicContext) {
    return this.sql.withClient(async (client) => {
      const result = await client.query<{
        id: string;
        grn_number: string;
        supplier_id: string;
        supplier_name: string;
        total_amount: string;
        notes: string | null;
        created_at: Date;
        created_by: string;
        items_count: string;
      }>(
        `SELECT g.*,
                s.name AS supplier_name,
                COUNT(gi.id)::text AS items_count
         FROM ${ctx.quotedSchema}.grns g
         JOIN ${ctx.quotedSchema}.suppliers s ON s.id = g.supplier_id
         LEFT JOIN ${ctx.quotedSchema}.grn_items gi ON gi.grn_id = g.id
         GROUP BY g.id, s.name
         ORDER BY g.created_at DESC`,
      );

      return {
        items: result.rows.map((row) => ({
          id: row.id,
          grnNumber: row.grn_number,
          supplierId: row.supplier_id,
          supplierName: row.supplier_name,
          totalAmount: Number(row.total_amount).toFixed(2),
          notes: row.notes,
          itemsCount: Number(row.items_count),
          createdAt: row.created_at.toISOString(),
          createdBy: row.created_by,
        })),
      };
    });
  }

  async getGrnDetail(ctx: ClinicContext, grnId: string) {
    return this.sql.withClient(async (client) => {
      const grnRes = await client.query<{
        id: string;
        grn_number: string;
        supplier_id: string;
        supplier_name: string;
        total_amount: string;
        notes: string | null;
        created_at: Date;
        created_by: string;
      }>(
        `SELECT g.*, s.name AS supplier_name
         FROM ${ctx.quotedSchema}.grns g
         JOIN ${ctx.quotedSchema}.suppliers s ON s.id = g.supplier_id
         WHERE g.id = $1`,
        [grnId],
      );
      const grn = grnRes.rows[0];
      if (!grn) {
        throw new NotFoundException('GRN not found');
      }

      const itemsRes = await client.query<{
        id: string;
        stock_item_id: string;
        item_name: string;
        brand_name: string;
        measurement_type: string;
        quantity: string;
        buying_price: string;
        selling_price: string;
        line_total: string;
        batch_number: string | null;
        manufacture_date: string | null;
        expiry_date: string | null;
        entered_unit: string | null;
        entered_quantity: string | null;
        conversion_factor: string;
      }>(
        `SELECT gi.id,
                gi.stock_item_id,
                si.name AS item_name,
                sb.name AS brand_name,
                si.measurement_type,
                gi.quantity,
                gi.buying_price,
                gi.selling_price,
                gi.line_total,
                gi.batch_number,
                gi.manufacture_date::text AS manufacture_date,
                gi.expiry_date::text AS expiry_date,
                gi.entered_unit,
                gi.entered_quantity,
                gi.conversion_factor
         FROM ${ctx.quotedSchema}.grn_items gi
         JOIN ${ctx.quotedSchema}.stock_items si ON si.id = gi.stock_item_id
         JOIN ${ctx.quotedSchema}.stock_brands sb ON sb.id = si.brand_id
         WHERE gi.grn_id = $1
         ORDER BY gi.id ASC`,
        [grnId],
      );

      return {
        grn: {
          id: grn.id,
          grnNumber: grn.grn_number,
          supplierId: grn.supplier_id,
          supplierName: grn.supplier_name,
          totalAmount: Number(grn.total_amount).toFixed(2),
          notes: grn.notes,
          createdAt: grn.created_at.toISOString(),
          createdBy: grn.created_by,
        },
        items: itemsRes.rows.map((row) => ({
          id: row.id,
          stockItemId: row.stock_item_id,
          itemName: row.item_name,
          brandName: row.brand_name,
          measurementType: row.measurement_type,
          quantity: Number(row.quantity),
          buyingPrice: Number(row.buying_price).toFixed(2),
          sellingPrice: Number(row.selling_price).toFixed(2),
          lineTotal: Number(row.line_total).toFixed(2),
          batchNumber: row.batch_number,
          manufactureDate: row.manufacture_date,
          expiryDate: row.expiry_date,
          enteredUnit: row.entered_unit ?? row.measurement_type,
          enteredQuantity: row.entered_quantity !== null ? Number(row.entered_quantity) : Number(row.quantity),
          conversionFactor: Number(row.conversion_factor ?? 1),
        })),
      };
    });
  }

  async createGrn(ctx: ClinicContext, dto: CreateGrnDto) {
    return this.sql.withClient(async (client) => {
      await client.query('BEGIN');
      try {
        const supRes = await client.query<{ id: string; name: string }>(
          `SELECT id, name FROM ${ctx.quotedSchema}.suppliers WHERE id = $1`,
          [dto.supplierId],
        );
        const supplier = supRes.rows[0];
        if (!supplier) {
          throw new BadRequestException('Selected supplier does not exist');
        }

        const seqRes = await client.query<{ grn_seq: string }>(
          `UPDATE ${ctx.quotedSchema}.inventory_sequences
           SET grn_seq = grn_seq + 1
           WHERE id = TRUE
           RETURNING grn_seq`,
        );
        const seqNum = Number(seqRes.rows[0]?.grn_seq ?? 1);
        const grnNumber = `GRN-${String(seqNum).padStart(5, '0')}`;
        const grnId = randomUUID();

        let totalAmount = 0;
        const preparedLines = dto.items.map((item) => {
          const lineTotal = Math.round(item.quantity * item.buyingPrice * 100) / 100;
          totalAmount += lineTotal;
          return { ...item, lineTotal };
        });

        const grnDate = dto.grnDate ? new Date(dto.grnDate) : new Date();

        const grnRes = await client.query<{
          id: string;
          grn_number: string;
          supplier_id: string;
          total_amount: string;
          notes: string | null;
          created_at: Date;
          created_by: string;
        }>(
          `INSERT INTO ${ctx.quotedSchema}.grns
             (id, grn_number, supplier_id, total_amount, notes, created_at, created_by)
           VALUES ($1, $2, $3, $4, $5, $6, $7)
           RETURNING *`,
          [
            grnId,
            grnNumber,
            dto.supplierId,
            totalAmount.toFixed(2),
            cleanOptional(dto.notes),
            grnDate,
            ctx.userId,
          ],
        );

        for (const line of preparedLines) {
          const stockRes = await client.query<{
            id: string;
            name: string;
            category: StockItemCategory;
            measurement_type: string;
            current_stock: string;
          }>(
            `SELECT id, name, category, measurement_type, current_stock
             FROM ${ctx.quotedSchema}.stock_items
             WHERE id = $1
             FOR UPDATE`,
            [line.stockItemId],
          );
          const stockItem = stockRes.rows[0];
          if (!stockItem) {
            throw new BadRequestException('One of the selected stock items does not exist');
          }

          const rawBatch = cleanOptional(line.batchNumber);
          const rawManufacture = cleanOptional(line.manufactureDate);
          const rawExpiry = cleanOptional(line.expiryDate);
          const manufactureDate = rawManufacture
            ? parseIsoDateOnly(rawManufacture, 'Manufacture date')
            : null;
          const expiryDate = rawExpiry ? parseIsoDateOnly(rawExpiry, 'Expiry date') : null;

          if (!rawBatch) {
            throw new BadRequestException(`Batch number is required for ${stockItem.name}`);
          }
          if (!manufactureDate) {
            throw new BadRequestException(`Manufacture date is required for ${stockItem.name}`);
          }
          if (!expiryDate) {
            throw new BadRequestException(`Expiry date is required for ${stockItem.name}`);
          }

          if (manufactureDate && expiryDate && expiryDate <= manufactureDate) {
            throw new BadRequestException(
              `Expiry date must be after manufacture date for ${stockItem.name}`,
            );
          }

          const conversionFactor = line.conversionFactor ?? 1;
          const enteredQuantity = line.quantity;
          const enteredUnit = cleanOptional(line.enteredUnit) ?? stockItem.measurement_type;
          const baseQuantity = Math.round(enteredQuantity * conversionFactor * 100) / 100;
          const baseBuyingPrice = Math.round((line.buyingPrice / conversionFactor) * 100) / 100;

          const batchNumber = rawBatch ?? grnNumber;
          const newStock = Math.round((Number(stockItem.current_stock) + baseQuantity) * 100) / 100;
          const grnItemId = randomUUID();
          const batchId = randomUUID();

          await client.query(
            `INSERT INTO ${ctx.quotedSchema}.grn_items
               (id, grn_id, stock_item_id, quantity, buying_price, selling_price, line_total, batch_number, manufacture_date, expiry_date, entered_unit, entered_quantity, conversion_factor)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::date, $10::date, $11, $12, $13)`,
            [
              grnItemId,
              grnId,
              line.stockItemId,
              baseQuantity,
              baseBuyingPrice.toFixed(2),
              line.sellingPrice.toFixed(2),
              line.lineTotal.toFixed(2),
              batchNumber,
              manufactureDate,
              expiryDate,
              enteredUnit,
              enteredQuantity,
              conversionFactor,
            ],
          );

          await client.query(
            `INSERT INTO ${ctx.quotedSchema}.stock_batches
               (id, stock_item_id, grn_item_id, batch_number, manufacture_date, expiry_date, initial_qty, remaining_qty, buying_price, selling_price)
             VALUES ($1, $2, $3, $4, $5::date, $6::date, $7, $8, $9, $10)`,
            [
              batchId,
              line.stockItemId,
              grnItemId,
              batchNumber,
              manufactureDate,
              expiryDate,
              baseQuantity,
              baseQuantity,
              baseBuyingPrice.toFixed(2),
              line.sellingPrice.toFixed(2),
            ],
          );

          await client.query(
            `UPDATE ${ctx.quotedSchema}.stock_items
             SET current_stock = $2,
                 buying_price = $3,
                 selling_price = $4,
                 updated_at = NOW()
             WHERE id = $1`,
            [
              line.stockItemId,
              newStock,
              baseBuyingPrice.toFixed(2),
              line.sellingPrice.toFixed(2),
            ],
          );

          await client.query(
            `INSERT INTO ${ctx.quotedSchema}.stock_ledger
               (id, stock_item_id, batch_id, transaction_date, in_out_type, credit_qty, debit_qty, balance_after, reference_id, reference_number)
             VALUES ($1, $2, $3, $4, 'GRN', $5, 0, $6, $7, $8)`,
            [randomUUID(), line.stockItemId, batchId, grnDate, baseQuantity, newStock, grnId, grnNumber],
          );
        }

        if (dto.payment && dto.payment.amount > 0) {
          if (dto.payment.paymentMethod.trim().toUpperCase() === 'CHEQUE') {
            throw new BadRequestException(
              'Cheque payments must be recorded via Supplier Cash Book so cheque clearance is tracked properly',
            );
          }
          const spId = randomUUID();
          const resolvedAccountId = await this.financeLedger.resolveAccountIdForMethod(
            client,
            ctx.quotedSchema,
            dto.payment.paymentMethod,
            dto.payment.accountId,
          );
          await client.query(
            `INSERT INTO ${ctx.quotedSchema}.supplier_payments
               (id, supplier_id, grn_id, amount, payment_method, account_id, reference_no, paid_at, created_by)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
            [
              spId,
              dto.supplierId,
              grnId,
              dto.payment.amount.toFixed(2),
              dto.payment.paymentMethod,
              resolvedAccountId,
              cleanOptional(dto.payment.referenceNo),
              grnDate,
              ctx.userId,
            ],
          );
          if (resolvedAccountId) {
            await this.financeLedger.postTransaction(client, ctx.quotedSchema, {
              accountId: resolvedAccountId,
              txDate: grnDate,
              txCategory: 'SUPPLIER_PAYMENT',
              direction: 'DEBIT',
              amount: Number(dto.payment.amount),
              partyType: 'SUPPLIER',
              partyId: dto.supplierId,
              partyName: supplier.name,
              description: `GRN payment (${grnNumber}) to ${supplier.name}`,
              externalReference: cleanOptional(dto.payment.referenceNo) ?? grnNumber,
              sourceTable: 'supplier_payments',
              sourceId: spId,
              createdBy: ctx.userId,
            });
          }
        }

        await client.query('COMMIT');
        const created = grnRes.rows[0];
        return {
          id: created.id,
          grnNumber: created.grn_number,
          supplierId: created.supplier_id,
          supplierName: supplier.name,
          totalAmount: Number(created.total_amount).toFixed(2),
          notes: created.notes,
          itemsCount: preparedLines.length,
          createdAt: created.created_at.toISOString(),
          createdBy: created.created_by,
        };
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      }
    });
  }

  async listStockLedger(ctx: ClinicContext, query: ListStockLedgerQueryDto) {
    return this.sql.withClient(async (client) => {
      const baseConditions: string[] = [];
      const baseParams: unknown[] = [];

      if (query.stockItemId) {
        baseParams.push(query.stockItemId);
        baseConditions.push(`sl.stock_item_id = $${baseParams.length}`);
      }
      if (query.from) {
        baseParams.push(query.from);
        baseConditions.push(`sl.transaction_date >= $${baseParams.length}::timestamptz`);
      }
      if (query.to) {
        baseParams.push(query.to);
        baseConditions.push(`sl.transaction_date < ($${baseParams.length}::date + INTERVAL '1 day')`);
      }

      const conditions = [...baseConditions];
      const params = [...baseParams];

      if (query.inOutType) {
        params.push(query.inOutType);
        conditions.push(`sl.in_out_type = $${params.length}`);
      }

      const isRangeMode = Boolean(query.stockItemId && query.from && query.to);
      const baseWhere = baseConditions.length > 0 ? `WHERE ${baseConditions.join(' AND ')}` : '';
      const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
      const orderBy = isRangeMode
        ? 'ORDER BY sl.transaction_date ASC, sl.created_at ASC, sl.id ASC'
        : 'ORDER BY sl.created_at DESC, sl.reference_number DESC, sl.id DESC';

      const countsRes = await client.query<{
        in_out_type: 'GRN' | 'SELL' | 'EXPIRED_WRITEOFF' | 'ADJUSTMENT';
        cnt: string;
        net_qty: string;
      }>(
        `SELECT sl.in_out_type,
                COUNT(*)::text AS cnt,
                COALESCE(SUM(sl.credit_qty - sl.debit_qty), 0)::text AS net_qty
         FROM ${ctx.quotedSchema}.stock_ledger sl
         ${baseWhere}
         GROUP BY sl.in_out_type`,
        baseParams,
      );

      const counts = {
        ALL: 0,
        GRN: 0,
        SELL: 0,
        EXPIRED_WRITEOFF: 0,
        ADJUSTMENT: 0,
      };
      let netQtyInRange = 0;
      for (const row of countsRes.rows) {
        const cnt = Number(row.cnt);
        counts.ALL += cnt;
        if (row.in_out_type in counts) {
          counts[row.in_out_type] = cnt;
        }
        netQtyInRange += Number(row.net_qty);
      }

      let openingBalance: number | undefined;
      let closingBalance: number | undefined;
      if (isRangeMode) {
        const openRes = await client.query<{ balance_after: string }>(
          `SELECT sl.balance_after
           FROM ${ctx.quotedSchema}.stock_ledger sl
           WHERE sl.stock_item_id = $1
             AND sl.transaction_date < $2::timestamptz
           ORDER BY sl.transaction_date DESC, sl.created_at DESC, sl.id DESC
           LIMIT 1`,
          [query.stockItemId, query.from],
        );
        openingBalance = openRes.rows[0] ? Number(openRes.rows[0].balance_after) : 0;
        closingBalance = openingBalance + netQtyInRange;
      }

      const result = await client.query<{
        id: string;
        stock_item_id: string;
        batch_id: string | null;
        batch_number: string | null;
        expiry_date: string | null;
        item_name: string;
        brand_name: string;
        measurement_type: string;
        transaction_date: Date;
        in_out_type: 'GRN' | 'SELL' | 'EXPIRED_WRITEOFF' | 'ADJUSTMENT';
        credit_qty: string;
        debit_qty: string;
        balance_after: string;
        reference_id: string;
        reference_number: string;
      }>(
        `SELECT sl.*,
                si.name AS item_name,
                sb.name AS brand_name,
                si.measurement_type,
                sbatch.batch_number,
                sbatch.expiry_date::text AS expiry_date
         FROM ${ctx.quotedSchema}.stock_ledger sl
         JOIN ${ctx.quotedSchema}.stock_items si ON si.id = sl.stock_item_id
         JOIN ${ctx.quotedSchema}.stock_brands sb ON sb.id = si.brand_id
         LEFT JOIN ${ctx.quotedSchema}.stock_batches sbatch ON sbatch.id = sl.batch_id
         ${where}
         ${orderBy}
         LIMIT 500`,
        params,
      );

      return {
        ...(isRangeMode ? { openingBalance, closingBalance } : {}),
        counts,
        items: result.rows.map((row) => ({
          id: row.id,
          stockItemId: row.stock_item_id,
          batchId: row.batch_id,
          batchNumber: row.batch_number,
          expiryDate: row.expiry_date,
          itemName: row.item_name,
          brandName: row.brand_name,
          measurementType: row.measurement_type,
          transactionDate: row.transaction_date.toISOString(),
          inOutType: row.in_out_type,
          creditQty: Number(row.credit_qty),
          debitQty: Number(row.debit_qty),
          balanceAfter: Number(row.balance_after),
          referenceId: row.reference_id,
          referenceNumber: row.reference_number,
        })),
      };
    });
  }

  async listStockItemBatches(ctx: ClinicContext, stockItemId: string) {
    return this.sql.withClient(async (client) => {
      const itemRes = await client.query<{
        id: string;
        name: string;
        measurement_type: string;
        category: StockItemCategory;
        current_stock: string;
        brand_name: string;
      }>(
        `SELECT si.id, si.name, si.measurement_type, si.category, si.current_stock, sb.name AS brand_name
         FROM ${ctx.quotedSchema}.stock_items si
         JOIN ${ctx.quotedSchema}.stock_brands sb ON sb.id = si.brand_id
         WHERE si.id = $1`,
        [stockItemId],
      );
      const stockItem = itemRes.rows[0];
      if (!stockItem) {
        throw new NotFoundException('Stock item not found');
      }

      const batchesRes = await client.query<StockBatchRow>(
        `SELECT sb.id,
                sb.stock_item_id,
                sb.grn_item_id,
                gi.grn_id,
                g.grn_number,
                sb.batch_number,
                sb.manufacture_date::text AS manufacture_date,
                sb.expiry_date::text AS expiry_date,
                sb.initial_qty,
                sb.remaining_qty,
                sb.buying_price,
                sb.selling_price,
                sb.active,
                sb.created_at,
                CASE
                  WHEN sb.remaining_qty <= 0 THEN 'DEPLETED'
                  WHEN sb.expiry_date IS NOT NULL AND sb.expiry_date < CURRENT_DATE THEN 'EXPIRED'
                  WHEN sb.active = FALSE THEN 'INACTIVE'
                  ELSE 'ACTIVE'
                END AS status
         FROM ${ctx.quotedSchema}.stock_batches sb
         LEFT JOIN ${ctx.quotedSchema}.grn_items gi ON gi.id = sb.grn_item_id
         LEFT JOIN ${ctx.quotedSchema}.grns g ON g.id = gi.grn_id
         WHERE sb.stock_item_id = $1
         ORDER BY sb.expiry_date ASC NULLS LAST, sb.created_at ASC`,
        [stockItemId],
      );

      return {
        stockItem: {
          id: stockItem.id,
          name: stockItem.name,
          brandName: stockItem.brand_name,
          measurementType: stockItem.measurement_type,
          category: stockItem.category ?? 'MEDICINE',
          currentStock: Number(stockItem.current_stock),
        },
        items: batchesRes.rows.map((row) => ({
          id: row.id,
          stockItemId: row.stock_item_id,
          grnItemId: row.grn_item_id,
          grnId: row.grn_id ?? null,
          grnNumber: row.grn_number ?? null,
          batchNumber: row.batch_number,
          manufactureDate: row.manufacture_date,
          expiryDate: row.expiry_date,
          initialQty: Number(row.initial_qty),
          remainingQty: Number(row.remaining_qty),
          buyingPrice: Number(row.buying_price).toFixed(2),
          sellingPrice: Number(row.selling_price).toFixed(2),
          active: row.active ?? true,
          status: row.status ?? 'ACTIVE',
          createdAt: row.created_at.toISOString(),
        })),
      };
    });
  }

  async setBatchActive(ctx: ClinicContext, batchId: string, active: boolean) {
    return this.sql.withClient(async (client) => {
      const res = await client.query<{ id: string; batch_number: string; active: boolean }>(
        `UPDATE ${ctx.quotedSchema}.stock_batches
         SET active = $2
         WHERE id = $1
         RETURNING id, batch_number, active`,
        [batchId, active],
      );
      if ((res.rowCount ?? 0) === 0) {
        throw new NotFoundException('Stock batch not found');
      }
      return {
        id: res.rows[0]!.id,
        batchNumber: res.rows[0]!.batch_number,
        active: res.rows[0]!.active,
      };
    });
  }

  async getLowStockAlerts(ctx: ClinicContext) {
    return this.sql.withClient(async (client) => {
      const result = await client.query<StockItemRow>(
        `SELECT si.*,
                sb.name AS brand_name,
                COALESCE(batch_agg.sellable_stock, 0)::text AS sellable_stock,
                COALESCE(batch_agg.expired_stock, 0)::text AS expired_stock,
                batch_agg.nearest_expiry_date
         FROM ${ctx.quotedSchema}.stock_items si
         JOIN ${ctx.quotedSchema}.stock_brands sb ON sb.id = si.brand_id
         LEFT JOIN (
           SELECT stock_item_id,
                  COALESCE(SUM(remaining_qty) FILTER (WHERE active = TRUE AND (expiry_date IS NULL OR expiry_date >= CURRENT_DATE)), 0) AS sellable_stock,
                  COALESCE(SUM(remaining_qty) FILTER (WHERE expiry_date IS NOT NULL AND expiry_date < CURRENT_DATE), 0) AS expired_stock,
                  MIN(expiry_date) FILTER (WHERE active = TRUE AND remaining_qty > 0 AND expiry_date IS NOT NULL)::text AS nearest_expiry_date
           FROM ${ctx.quotedSchema}.stock_batches
           WHERE remaining_qty > 0
           GROUP BY stock_item_id
         ) batch_agg ON batch_agg.stock_item_id = si.id
         WHERE si.active = TRUE
           AND sb.active = TRUE
           AND si.reorder_level > 0
           AND COALESCE(batch_agg.sellable_stock, 0) <= si.reorder_level
         ORDER BY COALESCE(batch_agg.sellable_stock, 0) ASC, si.name ASC`,
      );
      return {
        items: result.rows.map(serializeStockItem),
      };
    });
  }

  async getExpiryAlerts(ctx: ClinicContext, days = 90) {
    return this.sql.withClient(async (client) => {
      const result = await client.query<{
        id: string;
        stock_item_id: string;
        item_name: string;
        brand_name: string;
        category: StockItemCategory;
        measurement_type: string;
        batch_number: string;
        expiry_date: string;
        remaining_qty: string;
        buying_price: string;
        selling_price: string;
        days_until_expiry: number;
      }>(
        `SELECT sb.id,
                sb.stock_item_id,
                si.name AS item_name,
                sbrand.name AS brand_name,
                si.category,
                si.measurement_type,
                sb.batch_number,
                sb.manufacture_date::text AS manufacture_date,
                sb.expiry_date::text AS expiry_date,
                sb.remaining_qty,
                sb.buying_price,
                sb.selling_price,
                (sb.expiry_date - CURRENT_DATE)::int AS days_until_expiry
         FROM ${ctx.quotedSchema}.stock_batches sb
         JOIN ${ctx.quotedSchema}.stock_items si ON si.id = sb.stock_item_id
         JOIN ${ctx.quotedSchema}.stock_brands sbrand ON sbrand.id = si.brand_id
         WHERE sb.remaining_qty > 0
           AND sb.expiry_date IS NOT NULL
           AND sb.expiry_date <= (CURRENT_DATE + ($1 * INTERVAL '1 day'))
         ORDER BY sb.expiry_date ASC, si.name ASC`,
        [days],
      );

      const serializeAlert = (row: (typeof result.rows)[number]) => ({
        id: row.id,
        stockItemId: row.stock_item_id,
        itemName: row.item_name,
        brandName: row.brand_name,
        category: row.category ?? 'MEDICINE',
        measurementType: row.measurement_type,
        batchNumber: row.batch_number,
        expiryDate: row.expiry_date,
        remainingQty: Number(row.remaining_qty),
        buyingPrice: Number(row.buying_price).toFixed(2),
        sellingPrice: Number(row.selling_price).toFixed(2),
        daysUntilExpiry: row.days_until_expiry,
      });

      const expired: ReturnType<typeof serializeAlert>[] = [];
      const expiringSoon: ReturnType<typeof serializeAlert>[] = [];
      const within30Days: ReturnType<typeof serializeAlert>[] = [];
      const within60Days: ReturnType<typeof serializeAlert>[] = [];
      const within90Days: ReturnType<typeof serializeAlert>[] = [];

      for (const row of result.rows) {
        const alert = serializeAlert(row);
        if (alert.daysUntilExpiry < 0) {
          expired.push(alert);
        } else {
          expiringSoon.push(alert);
          if (alert.daysUntilExpiry <= 30) {
            within30Days.push(alert);
          } else if (alert.daysUntilExpiry <= 60) {
            within60Days.push(alert);
          } else {
            within90Days.push(alert);
          }
        }
      }

      return {
        days,
        expired,
        expiringSoon,
        buckets: {
          within30Days,
          within60Days,
          within90Days,
        },
        summary: {
          expiredCount: expired.length,
          within30DaysCount: within30Days.length,
          within60DaysCount: within60Days.length,
          within90DaysCount: within90Days.length,
          totalAlertCount: expired.length + expiringSoon.length,
        },
      };
    });
  }

  async writeOffBatch(ctx: ClinicContext, batchId: string, dto: WriteOffBatchDto) {
    return this.sql.withClient(async (client) => {
      await client.query('BEGIN');
      try {
        const batchRes = await client.query<{
          id: string;
          stock_item_id: string;
          batch_number: string;
          expiry_date: string | null;
          remaining_qty: string;
        }>(
          `SELECT id, stock_item_id, batch_number, expiry_date::text AS expiry_date, remaining_qty
           FROM ${ctx.quotedSchema}.stock_batches
           WHERE id = $1
           FOR UPDATE`,
          [batchId],
        );
        const batch = batchRes.rows[0];
        if (!batch) {
          throw new NotFoundException('Stock batch not found');
        }

        const writeOffQty = Number(batch.remaining_qty);
        if (writeOffQty <= 0) {
          throw new BadRequestException('This batch has no remaining stock to write off');
        }

        const stockRes = await client.query<{ id: string; current_stock: string }>(
          `SELECT id, current_stock
           FROM ${ctx.quotedSchema}.stock_items
           WHERE id = $1
           FOR UPDATE`,
          [batch.stock_item_id],
        );
        const stockItem = stockRes.rows[0];
        if (!stockItem) {
          throw new NotFoundException('Stock item not found');
        }

        const newStock = Math.max(
          0,
          Math.round((Number(stockItem.current_stock) - writeOffQty) * 100) / 100,
        );

        await client.query(
          `UPDATE ${ctx.quotedSchema}.stock_batches
           SET remaining_qty = 0
           WHERE id = $1`,
          [batch.id],
        );

        await client.query(
          `UPDATE ${ctx.quotedSchema}.stock_items
           SET current_stock = $2,
               updated_at = NOW()
           WHERE id = $1`,
          [batch.stock_item_id, newStock],
        );

        const reason = cleanOptional(dto.reason) ?? cleanOptional(dto.notes);
        const referenceNumber = reason
          ? `WO-${batch.batch_number} (${reason})`.slice(0, 120)
          : `WO-${batch.batch_number}`;

        await client.query(
          `INSERT INTO ${ctx.quotedSchema}.stock_ledger
             (id, stock_item_id, batch_id, transaction_date, in_out_type, credit_qty, debit_qty, balance_after, reference_id, reference_number)
           VALUES ($1, $2, $3, NOW(), 'EXPIRED_WRITEOFF', 0, $4, $5, $6, $7)`,
          [
            randomUUID(),
            batch.stock_item_id,
            batch.id,
            writeOffQty,
            newStock,
            batch.id,
            referenceNumber,
          ],
        );

        await client.query('COMMIT');
        return {
          batchId: batch.id,
          stockItemId: batch.stock_item_id,
          batchNumber: batch.batch_number,
          expiryDate: batch.expiry_date,
          writtenOffQty: writeOffQty,
          currentStock: newStock,
        };
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      }
    });
  }
}
