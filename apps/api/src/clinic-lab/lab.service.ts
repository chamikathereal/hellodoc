import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { PoolClient } from 'pg';
import type { ClinicContext } from '../clinic-context/clinic-context.service.js';
import { FinanceLedgerService } from '../clinic-finance/finance-ledger.service.js';
import { PrismaPlatformService } from '../platform/prisma-platform.service.js';
import { syncPlatformLabTemplatesToSchema } from '../tenant-provisioning/lab-template-sync.js';
import { TenantSqlClient } from '../tenant-provisioning/tenant-sql.client.js';
import type {
  CreateLabExpenseDto,
  CreateLabServiceDto,
  LabAdditionalCostType,
  LabExpensePaymentMethod,
  LabExpensePaymentStatus,
  LabExpenseType,
  LabOrderStatus,
  LabPnlQueryDto,
  LabServiceAdditionalCostInputDto,
  LabServiceItemInputDto,
  ListLabExpensesQueryDto,
  ListLabOrdersQueryDto,
  ListLabServicesQueryDto,
  MarkLabExpensePaidDto,
  SaveLabOrderResultDto,
  SetEncounterLabRequestsDto,
  UpdateLabExpenseDto,
  UpdateLabServiceDto,
} from './dto/lab.dto.js';

type LabServiceRow = {
  id: string;
  service_code: string;
  name: string;
  selling_price: string;
  active: boolean;
  source_template_id?: string | null;
  is_customized?: boolean;
  created_at: Date;
  updated_at: Date;
};

type LabServiceItemRow = {
  id: string;
  lab_service_id: string;
  stock_item_id: string | null;
  template_item_name: string | null;
  item_name: string;
  brand_name: string | null;
  measurement_type: string;
  quantity: string;
  unit_cost_snapshot: string;
  current_buying_price: string | null;
  stock_active?: boolean | null;
  sellable_stock?: string | null;
};

type LabServiceAdditionalCostRow = {
  id: string;
  lab_service_id: string;
  cost_type: LabAdditionalCostType;
  label: string | null;
  amount: string;
};

type LabOrderRow = {
  id: string;
  order_number: string;
  patient_id: string;
  patient_name: string;
  patient_number: string;
  invoice_id: string | null;
  invoice_number: string | null;
  lab_service_id: string;
  service_code: string;
  service_name_snapshot: string;
  selling_price: string;
  items_cost_total: string;
  additional_cost_total: string;
  total_cost: string;
  status: LabOrderStatus;
  result_summary: string | null;
  result_notes: string | null;
  ordered_at: Date;
  completed_at: Date | null;
};

type LabExpenseRow = {
  id: string;
  expense_date: Date | string;
  expense_type: LabExpenseType;
  title: string;
  vendor_name: string | null;
  invoice_ref_no: string | null;
  amount: string;
  payment_method: LabExpensePaymentMethod;
  payment_status: LabExpensePaymentStatus;
  account_id?: string | null;
  notes: string | null;
  created_at: Date;
  updated_at: Date;
};

function cleanOptional(value?: string | null): string | null {
  if (value == null) return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function buildLabCodeTag(name: string): string {
  const rawWords = name
    .toUpperCase()
    .replace(/[^A-Z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);

  const filler = new Set(['TEST', 'TESTS', 'ASSAY', 'CHECK']);
  const words =
    rawWords.length > 1 && filler.has(rawWords[rawWords.length - 1])
      ? rawWords.slice(0, -1)
      : rawWords;

  if (words.length === 0) return 'GEN';
  if (words.length === 1) return words[0].slice(0, 4);
  if (words.length === 2) return `${words[0].slice(0, 2)}${words[1].slice(0, 2)}`;
  return words
    .slice(0, 4)
    .map((w) => w[0])
    .join('');
}

@Injectable()
export class LabService {
  constructor(
    private readonly sql: TenantSqlClient,
    private readonly prisma: PrismaPlatformService,
    private readonly financeLedger: FinanceLedgerService,
  ) { }

  async listLabServices(ctx: ClinicContext, query: ListLabServicesQueryDto) {
    return this.sql.withClient(async (client) => {
      await syncPlatformLabTemplatesToSchema(this.prisma, client, ctx.quotedSchema, ctx.userId);

      const conditions: string[] = [];
      const params: unknown[] = [];

      if (query.activeOnly) {
        conditions.push('ls.active = TRUE');
      }
      const search = query.search?.trim();
      if (search) {
        params.push(`%${search}%`);
        conditions.push(
          `(ls.name ILIKE $${params.length} OR ls.service_code ILIKE $${params.length})`,
        );
      }

      const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
      const servicesRes = await client.query<LabServiceRow>(
        `SELECT ls.id, ls.service_code, ls.name, ls.selling_price, ls.active,
                ls.source_template_id, ls.is_customized, ls.created_at, ls.updated_at
         FROM ${ctx.quotedSchema}.lab_services ls
         ${where}
         ORDER BY ls.created_at DESC`,
        params,
      );

      if (servicesRes.rows.length === 0) {
        return { items: [] };
      }

      const serviceIds = servicesRes.rows.map((r) => r.id);
      const itemsRes = await client.query<LabServiceItemRow>(
        `SELECT lsi.id,
                lsi.lab_service_id,
                lsi.stock_item_id,
                lsi.template_item_name,
                COALESCE(si.name, lsi.template_item_name, 'Unnamed item') AS item_name,
                sb.name AS brand_name,
                COALESCE(si.measurement_type, lsi.measurement_type, 'PCS') AS measurement_type,
                lsi.quantity,
                lsi.unit_cost_snapshot,
                si.buying_price AS current_buying_price,
                si.active AS stock_active,
                COALESCE((
                  SELECT SUM(sb.remaining_qty)
                  FROM ${ctx.quotedSchema}.stock_batches sb
                  WHERE sb.stock_item_id = lsi.stock_item_id
                    AND sb.active = TRUE
                    AND sb.remaining_qty > 0
                    AND (sb.expiry_date IS NULL OR sb.expiry_date >= CURRENT_DATE)
                ), 0)::text AS sellable_stock
         FROM ${ctx.quotedSchema}.lab_service_items lsi
         LEFT JOIN ${ctx.quotedSchema}.stock_items si ON si.id = lsi.stock_item_id
         LEFT JOIN ${ctx.quotedSchema}.stock_brands sb ON sb.id = si.brand_id
         WHERE lsi.lab_service_id = ANY($1::uuid[])
         ORDER BY COALESCE(si.name, lsi.template_item_name) ASC`,
        [serviceIds],
      );
      const costsRes = await client.query<LabServiceAdditionalCostRow>(
        `SELECT id, lab_service_id, cost_type, label, amount
         FROM ${ctx.quotedSchema}.lab_service_additional_costs
         WHERE lab_service_id = ANY($1::uuid[])
         ORDER BY id ASC`,
        [serviceIds],
      );

      const itemsByService = new Map<string, LabServiceItemRow[]>();
      for (const row of itemsRes.rows) {
        const list = itemsByService.get(row.lab_service_id) ?? [];
        list.push(row);
        itemsByService.set(row.lab_service_id, list);
      }

      const costsByService = new Map<string, LabServiceAdditionalCostRow[]>();
      for (const row of costsRes.rows) {
        const list = costsByService.get(row.lab_service_id) ?? [];
        list.push(row);
        costsByService.set(row.lab_service_id, list);
      }

      return {
        items: servicesRes.rows.map((svc) =>
          this.serializeLabService(
            svc,
            itemsByService.get(svc.id) ?? [],
            costsByService.get(svc.id) ?? [],
          ),
        ),
      };
    });
  }

  async createLabService(ctx: ClinicContext, dto: CreateLabServiceDto) {
    return this.sql.withClient(async (client) => {
      await client.query('BEGIN');
      try {
        const id = randomUUID();
        let serviceCode = cleanOptional(dto.serviceCode)?.toUpperCase();
        if (!serviceCode) {
          const seqRes = await client.query<{ service_seq: string }>(
            `UPDATE ${ctx.quotedSchema}.lab_sequences
             SET service_seq = service_seq + 1
             WHERE id = TRUE
             RETURNING service_seq::text`,
          );
          const seq = Number(seqRes.rows[0]?.service_seq ?? 1);
          const tag = buildLabCodeTag(dto.name);
          serviceCode = `LAB-${tag}-${String(seq).padStart(3, '0')}`;
        }

        const dupCheck = await client.query<{ id: string }>(
          `SELECT id FROM ${ctx.quotedSchema}.lab_services WHERE LOWER(service_code) = LOWER($1)`,
          [serviceCode],
        );
        if (dupCheck.rowCount && dupCheck.rowCount > 0) {
          throw new ConflictException(`Service code "${serviceCode}" already exists`);
        }

        const inserted = await client.query<LabServiceRow>(
          `INSERT INTO ${ctx.quotedSchema}.lab_services
             (id, service_code, name, selling_price, active, created_by)
           VALUES ($1, $2, $3, $4, TRUE, $5)
           RETURNING *`,
          [
            id,
            serviceCode,
            dto.name.trim(),
            dto.sellingPrice.toFixed(2),
            ctx.userId,
          ],
        );

        await this.replaceServiceItems(client, ctx, id, dto.items ?? []);
        await this.replaceAdditionalCosts(client, ctx, id, dto.additionalCosts ?? []);

        const result = await this.loadSingleService(client, ctx, inserted.rows[0]);
        await client.query('COMMIT');
        return result;
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      }
    });
  }

  async updateLabService(ctx: ClinicContext, id: string, dto: UpdateLabServiceDto) {
    return this.sql.withClient(async (client) => {
      await client.query('BEGIN');
      try {
        const existingRes = await client.query<LabServiceRow>(
          `SELECT * FROM ${ctx.quotedSchema}.lab_services WHERE id = $1`,
          [id],
        );
        const current = existingRes.rows[0];
        if (!current) {
          throw new NotFoundException('Lab service not found');
        }

        const serviceCode =
          dto.serviceCode !== undefined
            ? (cleanOptional(dto.serviceCode)?.toUpperCase() ?? current.service_code)
            : current.service_code;

        if (serviceCode.toLowerCase() !== current.service_code.toLowerCase()) {
          const dupCheck = await client.query<{ id: string }>(
            `SELECT id FROM ${ctx.quotedSchema}.lab_services
             WHERE LOWER(service_code) = LOWER($1) AND id <> $2`,
            [serviceCode, id],
          );
          if (dupCheck.rowCount && dupCheck.rowCount > 0) {
            throw new ConflictException(`Service code "${serviceCode}" already exists`);
          }
        }

        const updated = await client.query<LabServiceRow>(
          `UPDATE ${ctx.quotedSchema}.lab_services
           SET service_code = $2,
               name = $3,
               selling_price = $4,
               active = $5,
               is_customized = TRUE,
               updated_at = NOW()
           WHERE id = $1
           RETURNING *`,
          [
            id,
            serviceCode,
            dto.name !== undefined ? dto.name.trim() : current.name,
            dto.sellingPrice !== undefined ? dto.sellingPrice.toFixed(2) : current.selling_price,
            dto.active !== undefined ? dto.active : current.active,
          ],
        );

        if (dto.items !== undefined) {
          await this.replaceServiceItems(client, ctx, id, dto.items);
        }
        if (dto.additionalCosts !== undefined) {
          await this.replaceAdditionalCosts(client, ctx, id, dto.additionalCosts);
        }

        const result = await this.loadSingleService(client, ctx, updated.rows[0]);
        await client.query('COMMIT');
        return result;
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      }
    });
  }

  async listEncounterLabRequests(ctx: ClinicContext, encounterId: string) {
    return this.sql.withClient(async (client) => {
      if (ctx.role === 'CLINIC_DOCTOR') {
        const encRes = await client.query<{ doctor_id: string }>(
          `SELECT doctor_id FROM ${ctx.quotedSchema}.clinical_encounters WHERE id = $1`,
          [encounterId],
        );
        const enc = encRes.rows[0];
        if (!enc) {
          throw new NotFoundException('Encounter not found');
        }
        if (enc.doctor_id !== ctx.doctorId) {
          throw new BadRequestException('You can only view lab requests for your own encounters');
        }
      }

      const res = await client.query<{
        id: string;
        lab_service_id: string;
        service_code: string;
        name: string;
        selling_price: string;
        notes: string | null;
        created_at: Date;
      }>(
        `SELECT r.id, r.lab_service_id, ls.service_code, ls.name, ls.selling_price::text, r.notes, r.created_at
         FROM ${ctx.quotedSchema}.encounter_lab_requests r
         JOIN ${ctx.quotedSchema}.lab_services ls ON ls.id = r.lab_service_id
         WHERE r.encounter_id = $1
         ORDER BY r.created_at ASC`,
        [encounterId],
      );
      return {
        items: res.rows.map((r) => ({
          id: r.id,
          labServiceId: r.lab_service_id,
          serviceCode: r.service_code,
          name: r.name,
          sellingPrice: Number(r.selling_price).toFixed(2),
          notes: r.notes,
          createdAt: r.created_at.toISOString(),
        })),
      };
    });
  }

  async setEncounterLabRequests(
    ctx: ClinicContext,
    encounterId: string,
    dto: SetEncounterLabRequestsDto,
  ) {
    return this.sql.withClient(async (client) => {
      await client.query('BEGIN');
      try {
        const encRes = await client.query<{
          id: string;
          appointment_id: string;
          patient_id: string;
          doctor_id: string;
          status: string;
        }>(
          `SELECT id, appointment_id, patient_id, doctor_id, status
           FROM ${ctx.quotedSchema}.clinical_encounters
           WHERE id = $1
           FOR UPDATE`,
          [encounterId],
        );
        const enc = encRes.rows[0];
        if (!enc) {
          throw new NotFoundException('Encounter not found');
        }
        if (ctx.role === 'CLINIC_DOCTOR' && enc.doctor_id !== ctx.doctorId) {
          throw new BadRequestException('You can only update lab requests for your own encounters');
        }
        if (enc.status !== 'DRAFT' && enc.status !== 'SIGNED') {
          throw new ConflictException('Cannot modify lab requests on this encounter');
        }

        // Preserve existing rows (IDs, timestamps, created_by) via diff/upsert.
        const existingRes = await client.query<{
          id: string;
          lab_service_id: string;
          notes: string | null;
        }>(
          `SELECT id, lab_service_id, notes
           FROM ${ctx.quotedSchema}.encounter_lab_requests
           WHERE encounter_id = $1`,
          [encounterId],
        );
        const existingByService = new Map(existingRes.rows.map((row) => [row.lab_service_id, row]));

        const desiredByService = new Map<string, string | null>();
        for (const req of dto.requests) {
          if (desiredByService.has(req.labServiceId)) continue;
          desiredByService.set(req.labServiceId, cleanOptional(req.notes));
        }

        const removedIds = existingRes.rows
          .filter((row) => !desiredByService.has(row.lab_service_id))
          .map((row) => row.id);
        if (removedIds.length > 0) {
          await client.query(
            `DELETE FROM ${ctx.quotedSchema}.encounter_lab_requests
             WHERE encounter_id = $1 AND id = ANY($2::uuid[])`,
            [encounterId, removedIds],
          );
        }

        for (const [labServiceId, notes] of desiredByService.entries()) {
          const existing = existingByService.get(labServiceId);
          if (existing) {
            if ((existing.notes ?? null) !== (notes ?? null)) {
              await client.query(
                `UPDATE ${ctx.quotedSchema}.encounter_lab_requests
                 SET notes = $2
                 WHERE id = $1`,
                [existing.id, notes],
              );
            }
            continue;
          }

          const svcRes = await client.query<{ id: string; active: boolean }>(
            `SELECT id, active FROM ${ctx.quotedSchema}.lab_services WHERE id = $1`,
            [labServiceId],
          );
          if (!svcRes.rows[0] || !svcRes.rows[0].active) {
            throw new BadRequestException('One or more selected lab services are unavailable');
          }

          await client.query(
            `INSERT INTO ${ctx.quotedSchema}.encounter_lab_requests
               (id, encounter_id, appointment_id, patient_id, lab_service_id, notes, created_by)
             VALUES ($1, $2, $3, $4, $5, $6, $7)`,
            [
              randomUUID(),
              encounterId,
              enc.appointment_id,
              enc.patient_id,
              labServiceId,
              notes,
              ctx.userId,
            ],
          );
        }

        await client.query('COMMIT');
        return this.listEncounterLabRequests(ctx, encounterId);
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      }
    });
  }

  async listAppointmentLabRequests(ctx: ClinicContext, appointmentId: string) {
    return this.sql.withClient(async (client) => {
      const res = await client.query<{
        id: string;
        lab_service_id: string;
        service_code: string;
        name: string;
        selling_price: string;
        notes: string | null;
      }>(
        `SELECT r.id, r.lab_service_id, ls.service_code, ls.name, ls.selling_price::text, r.notes
         FROM ${ctx.quotedSchema}.encounter_lab_requests r
         JOIN ${ctx.quotedSchema}.lab_services ls ON ls.id = r.lab_service_id
         WHERE r.appointment_id = $1 AND ls.active = TRUE
         ORDER BY r.created_at ASC`,
        [appointmentId],
      );
      return {
        items: res.rows.map((r) => ({
          id: r.id,
          labServiceId: r.lab_service_id,
          serviceCode: r.service_code,
          name: r.name,
          sellingPrice: Number(r.selling_price).toFixed(2),
          notes: r.notes,
        })),
      };
    });
  }

  async listLabOrders(ctx: ClinicContext, query: ListLabOrdersQueryDto) {
    return this.sql.withClient(async (client) => {
      const conditions: string[] = [];
      const params: unknown[] = [];

      if (query.patientId) {
        params.push(query.patientId);
        conditions.push(`lo.patient_id = $${params.length}`);
      }
      if (query.status) {
        params.push(query.status);
        conditions.push(`lo.status = $${params.length}`);
      }
      if (query.from) {
        params.push(query.from.slice(0, 10));
        conditions.push(`lo.ordered_at::date >= $${params.length}::date`);
      }
      if (query.to) {
        params.push(query.to.slice(0, 10));
        conditions.push(`lo.ordered_at::date <= $${params.length}::date`);
      }
      const search = query.search?.trim();
      if (search) {
        params.push(`%${search}%`);
        conditions.push(
          `(lo.order_number ILIKE $${params.length}
            OR lo.service_name_snapshot ILIKE $${params.length}
            OR p.full_name ILIKE $${params.length}
            OR p.patient_number ILIKE $${params.length}
            OR COALESCE(inv.invoice_number, '') ILIKE $${params.length})`,
        );
      }

      const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
      const ordersRes = await client.query<LabOrderRow>(
        `SELECT lo.id,
                lo.order_number,
                lo.patient_id,
                p.full_name AS patient_name,
                p.patient_number,
                lo.invoice_id,
                inv.invoice_number,
                lo.lab_service_id,
                ls.service_code,
                lo.service_name_snapshot,
                lo.selling_price::text,
                lo.items_cost_total::text,
                lo.additional_cost_total::text,
                lo.total_cost::text,
                lo.status,
                lo.result_summary,
                lo.result_notes,
                lo.ordered_at,
                lo.completed_at
         FROM ${ctx.quotedSchema}.lab_orders lo
         JOIN ${ctx.quotedSchema}.patients p ON p.id = lo.patient_id
         JOIN ${ctx.quotedSchema}.lab_services ls ON ls.id = lo.lab_service_id
         LEFT JOIN ${ctx.quotedSchema}.invoices inv ON inv.id = lo.invoice_id
         ${where}
         ORDER BY lo.ordered_at DESC`,
        params,
      );
      const clinicRes = await client.query<{ display_name: string; address: string; contact: string }>(
        `SELECT display_name, address, contact
         FROM ${ctx.quotedSchema}.billing_settings
         WHERE id = TRUE`,
      );

      const settings = clinicRes.rows[0];
      return {
        clinic: {
          displayName: settings?.display_name || ctx.clinicName,
          address: settings?.address || '',
          contact: settings?.contact || '',
        },
        items: ordersRes.rows.map((r) => this.serializeLabOrder(r)),
      };
    });
  }

  async saveLabOrderResult(ctx: ClinicContext, id: string, dto: SaveLabOrderResultDto) {
    return this.sql.withClient(async (client) => {
      const existing = await client.query<{ id: string }>(
        `SELECT id FROM ${ctx.quotedSchema}.lab_orders WHERE id = $1`,
        [id],
      );
      if (!existing.rows[0]) {
        throw new NotFoundException('Lab order not found');
      }

      await client.query(
        `UPDATE ${ctx.quotedSchema}.lab_orders
         SET result_summary = $2,
             result_notes = $3,
             status = 'COMPLETED',
             completed_by = $4,
             completed_at = COALESCE(completed_at, NOW())
         WHERE id = $1`,
        [id, dto.resultSummary.trim(), cleanOptional(dto.resultNotes), ctx.userId],
      );

      const res = await client.query<LabOrderRow>(
        `SELECT lo.id,
                lo.order_number,
                lo.patient_id,
                p.full_name AS patient_name,
                p.patient_number,
                lo.invoice_id,
                inv.invoice_number,
                lo.lab_service_id,
                ls.service_code,
                lo.service_name_snapshot,
                lo.selling_price::text,
                lo.items_cost_total::text,
                lo.additional_cost_total::text,
                lo.total_cost::text,
                lo.status,
                lo.result_summary,
                lo.result_notes,
                lo.ordered_at,
                lo.completed_at
         FROM ${ctx.quotedSchema}.lab_orders lo
         JOIN ${ctx.quotedSchema}.patients p ON p.id = lo.patient_id
         JOIN ${ctx.quotedSchema}.lab_services ls ON ls.id = lo.lab_service_id
         LEFT JOIN ${ctx.quotedSchema}.invoices inv ON inv.id = lo.invoice_id
         WHERE lo.id = $1`,
        [id],
      );

      return this.serializeLabOrder(res.rows[0]);
    });
  }

  private serializeLabOrder(row: LabOrderRow) {
    return {
      id: row.id,
      orderNumber: row.order_number,
      patientId: row.patient_id,
      patientName: row.patient_name,
      patientNumber: row.patient_number,
      invoiceId: row.invoice_id,
      invoiceNumber: row.invoice_number,
      labServiceId: row.lab_service_id,
      serviceCode: row.service_code,
      serviceName: row.service_name_snapshot,
      sellingPrice: Number(row.selling_price).toFixed(2),
      itemsCostTotal: Number(row.items_cost_total).toFixed(2),
      additionalCostTotal: Number(row.additional_cost_total).toFixed(2),
      totalCost: Number(row.total_cost).toFixed(2),
      status: row.status,
      resultSummary: row.result_summary,
      resultNotes: row.result_notes,
      orderedAt: row.ordered_at.toISOString(),
      completedAt: row.completed_at ? row.completed_at.toISOString() : null,
    };
  }

  async listLabExpenses(ctx: ClinicContext, query: ListLabExpensesQueryDto) {
    return this.sql.withClient(async (client) => {
      const conditions: string[] = [];
      const params: unknown[] = [];

      if (query.expenseType) {
        params.push(query.expenseType);
        conditions.push(`expense_type = $${params.length}`);
      }
      if (query.paymentStatus) {
        params.push(query.paymentStatus);
        conditions.push(`payment_status = $${params.length}`);
      }
      if (query.from) {
        params.push(query.from.slice(0, 10));
        conditions.push(`expense_date >= $${params.length}::date`);
      }
      if (query.to) {
        params.push(query.to.slice(0, 10));
        conditions.push(`expense_date <= $${params.length}::date`);
      }
      const search = query.search?.trim();
      if (search) {
        params.push(`%${search}%`);
        conditions.push(
          `(title ILIKE $${params.length}
            OR COALESCE(vendor_name, '') ILIKE $${params.length}
            OR COALESCE(invoice_ref_no, '') ILIKE $${params.length})`,
        );
      }

      const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
      const res = await client.query<LabExpenseRow>(
        `SELECT *
         FROM ${ctx.quotedSchema}.lab_expenses
         ${where}
         ORDER BY expense_date DESC, created_at DESC`,
        params,
      );

      return { items: res.rows.map((r) => this.serializeLabExpense(r)) };
    });
  }

  async createLabExpense(ctx: ClinicContext, dto: CreateLabExpenseDto) {
    return this.sql.withClient(async (client) => {
      await client.query('BEGIN');
      try {
        const id = randomUUID();
        const paymentStatus = dto.paymentStatus ?? 'PAID';
        const resolvedAccountId =
          paymentStatus === 'PAID' && dto.amount > 0
            ? await this.financeLedger.resolveAccountIdForMethod(
                client,
                ctx.quotedSchema,
                dto.paymentMethod,
                dto.accountId,
              )
            : (dto.accountId ?? null);

        const res = await client.query<LabExpenseRow>(
          `INSERT INTO ${ctx.quotedSchema}.lab_expenses
             (id, expense_date, expense_type, title, vendor_name, invoice_ref_no, amount, payment_method, payment_status, account_id, notes, created_by)
           VALUES ($1, $2::date, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
           RETURNING *`,
          [
            id,
            dto.expenseDate.slice(0, 10),
            dto.expenseType,
            dto.title.trim(),
            cleanOptional(dto.vendorName),
            cleanOptional(dto.invoiceRefNo),
            dto.amount.toFixed(2),
            dto.paymentMethod,
            paymentStatus,
            resolvedAccountId,
            cleanOptional(dto.notes),
            ctx.userId,
          ],
        );

        if (paymentStatus === 'PAID' && dto.amount > 0 && resolvedAccountId) {
          await this.financeLedger.postTransaction(client, ctx.quotedSchema, {
            accountId: resolvedAccountId,
            txDate: dto.expenseDate.slice(0, 10),
            txCategory: 'LAB_EXPENSE',
            direction: 'DEBIT',
            amount: dto.amount,
            partyType: 'OTHER',
            partyName: cleanOptional(dto.vendorName),
            description: `Lab expense: ${dto.title.trim()}`,
            externalReference: cleanOptional(dto.invoiceRefNo),
            sourceTable: 'lab_expenses',
            sourceId: id,
            createdBy: ctx.userId,
          });
        }

        await client.query('COMMIT');
        return this.serializeLabExpense(res.rows[0]);
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      }
    });
  }

  async updateLabExpense(ctx: ClinicContext, id: string, dto: UpdateLabExpenseDto) {
    return this.sql.withClient(async (client) => {
      await client.query('BEGIN');
      try {
        const existingRes = await client.query<LabExpenseRow>(
          `SELECT * FROM ${ctx.quotedSchema}.lab_expenses WHERE id = $1 FOR UPDATE`,
          [id],
        );
        const current = existingRes.rows[0];
        if (!current) {
          throw new NotFoundException('Lab expense not found');
        }

        const currentDate =
          current.expense_date instanceof Date
            ? current.expense_date.toISOString().slice(0, 10)
            : String(current.expense_date).slice(0, 10);

        const nextStatus = dto.paymentStatus ?? current.payment_status;
        const nextMethod = dto.paymentMethod ?? current.payment_method;
        const nextAmount = dto.amount !== undefined ? dto.amount : Number(current.amount);
        const nextDate = dto.expenseDate ? dto.expenseDate.slice(0, 10) : currentDate;
        const nextTitle = dto.title !== undefined ? dto.title.trim() : current.title;
        const nextVendor = dto.vendorName !== undefined ? cleanOptional(dto.vendorName) : current.vendor_name;
        const nextRef = dto.invoiceRefNo !== undefined ? cleanOptional(dto.invoiceRefNo) : current.invoice_ref_no;

        if (current.payment_status === 'PAID') {
          if (nextStatus !== 'PAID') {
            throw new ConflictException(
              'Cannot revert a paid lab expense to pending. Record a compensating adjustment in Finance Ledger instead.',
            );
          }
          if (Math.abs(nextAmount - Number(current.amount)) > 0.005) {
            throw new ConflictException(
              'Cannot change the amount of an already-paid lab expense. Record a compensating adjustment in Finance Ledger instead.',
            );
          }
          if (dto.accountId !== undefined && dto.accountId !== current.account_id) {
            throw new ConflictException(
              'Cannot change the finance account of an already-paid lab expense.',
            );
          }
        }

        const resolvedAccountId =
          nextStatus === 'PAID' && nextAmount > 0
            ? await this.financeLedger.resolveAccountIdForMethod(
                client,
                ctx.quotedSchema,
                nextMethod,
                dto.accountId ?? current.account_id,
              )
            : (dto.accountId ?? current.account_id ?? null);

        const res = await client.query<LabExpenseRow>(
          `UPDATE ${ctx.quotedSchema}.lab_expenses
           SET expense_date = $2::date,
               expense_type = $3,
               title = $4,
               vendor_name = $5,
               invoice_ref_no = $6,
               amount = $7,
               payment_method = $8,
               payment_status = $9,
               account_id = $10,
               notes = $11,
               updated_at = NOW()
           WHERE id = $1
           RETURNING *`,
          [
            id,
            nextDate,
            dto.expenseType ?? current.expense_type,
            nextTitle,
            nextVendor,
            nextRef,
            nextAmount.toFixed(2),
            nextMethod,
            nextStatus,
            resolvedAccountId,
            dto.notes !== undefined ? cleanOptional(dto.notes) : current.notes,
          ],
        );

        if (nextStatus === 'PAID' && nextAmount > 0 && resolvedAccountId) {
          await this.financeLedger.postTransaction(client, ctx.quotedSchema, {
            accountId: resolvedAccountId,
            txDate: nextDate,
            txCategory: 'LAB_EXPENSE',
            direction: 'DEBIT',
            amount: nextAmount,
            partyType: 'OTHER',
            partyName: nextVendor,
            description: `Lab expense: ${nextTitle}`,
            externalReference: nextRef,
            sourceTable: 'lab_expenses',
            sourceId: id,
            createdBy: ctx.userId,
          });
        }

        await client.query('COMMIT');
        return this.serializeLabExpense(res.rows[0]);
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      }
    });
  }

  async markLabExpensePaid(ctx: ClinicContext, id: string, dto?: MarkLabExpensePaidDto) {
    return this.sql.withClient(async (client) => {
      await client.query('BEGIN');
      try {
        const existingRes = await client.query<LabExpenseRow>(
          `SELECT * FROM ${ctx.quotedSchema}.lab_expenses WHERE id = $1 FOR UPDATE`,
          [id],
        );
        const current = existingRes.rows[0];
        if (!current) {
          throw new NotFoundException('Lab expense not found');
        }
        if (current.payment_status === 'PAID') {
          await client.query('COMMIT');
          return this.serializeLabExpense(current);
        }
        const method = dto?.paymentMethod ?? current.payment_method;
        const amount = Number(current.amount);
        const resolvedAccountId =
          amount > 0
            ? await this.financeLedger.resolveAccountIdForMethod(
                client,
                ctx.quotedSchema,
                method,
                dto?.accountId ?? current.account_id,
              )
            : (dto?.accountId ?? current.account_id ?? null);

        const res = await client.query<LabExpenseRow>(
          `UPDATE ${ctx.quotedSchema}.lab_expenses
           SET payment_status = 'PAID',
               payment_method = $2,
               account_id = $3,
               updated_at = NOW()
           WHERE id = $1
           RETURNING *`,
          [id, method, resolvedAccountId],
        );

        if (amount > 0 && resolvedAccountId) {
          await this.financeLedger.postTransaction(client, ctx.quotedSchema, {
            accountId: resolvedAccountId,
            txCategory: 'LAB_EXPENSE',
            direction: 'DEBIT',
            amount,
            partyType: 'OTHER',
            partyName: current.vendor_name,
            description: `Lab expense paid: ${current.title}`,
            externalReference: current.invoice_ref_no,
            sourceTable: 'lab_expenses',
            sourceId: id,
            createdBy: ctx.userId,
          });
        }

        await client.query('COMMIT');
        return this.serializeLabExpense(res.rows[0]);
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      }
    });
  }

  async getLabPnlReport(ctx: ClinicContext, query: LabPnlQueryDto) {
    return this.sql.withClient(async (client) => {
      const now = new Date();
      const defaultFrom = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`;
      const defaultTo = now.toISOString().slice(0, 10);
      const from = (query.from ?? defaultFrom).slice(0, 10);
      const to = (query.to ?? defaultTo).slice(0, 10);
      const includeStaffSalary = query.includeStaffSalary ?? true;

      const incomeRes = await client.query<{ collected_income: string }>(
        `WITH inv_lab AS (
           SELECT i.id AS invoice_id,
                  i.invoice_total,
                  SUM(ii.line_total) AS lab_subtotal,
                  COALESCE((SELECT SUM(p.amount) FROM ${ctx.quotedSchema}.payments p WHERE p.invoice_id = i.id), 0) AS net_paid
           FROM ${ctx.quotedSchema}.invoices i
           JOIN ${ctx.quotedSchema}.invoice_items ii ON ii.invoice_id = i.id AND ii.item_type = 'LAB'
           WHERE i.status = 'ISSUED'
             AND COALESCE(i.issued_at, i.created_at)::date >= $1::date
             AND COALESCE(i.issued_at, i.created_at)::date <= $2::date
           GROUP BY i.id, i.invoice_total
         )
         SELECT COALESCE(SUM(
           CASE
             WHEN invoice_total > 0 THEN GREATEST(0, net_paid) * (lab_subtotal / invoice_total)
             ELSE 0
           END
         ), 0)::text AS collected_income
         FROM inv_lab`,
        [from, to],
      );
      const ordersAggRes = await client.query<{
        tests_count: string;
        billed_revenue: string;
        items_cost: string;
        additional_cost: string;
        total_cost: string;
      }>(
        `SELECT COUNT(*)::text AS tests_count,
                COALESCE(SUM(selling_price), 0)::text AS billed_revenue,
                COALESCE(SUM(items_cost_total), 0)::text AS items_cost,
                COALESCE(SUM(additional_cost_total), 0)::text AS additional_cost,
                COALESCE(SUM(total_cost), 0)::text AS total_cost
         FROM ${ctx.quotedSchema}.lab_orders
         WHERE status = 'COMPLETED'
           AND ordered_at::date >= $1::date
           AND ordered_at::date <= $2::date`,
        [from, to],
      );
      const testBreakdownRes = await client.query<{
        lab_service_id: string;
        service_code: string;
        service_name: string;
        volume: string;
        revenue: string;
        items_cost: string;
        additional_cost: string;
        total_cost: string;
      }>(
        `SELECT lo.lab_service_id,
                ls.service_code,
                lo.service_name_snapshot AS service_name,
                COUNT(*)::text AS volume,
                COALESCE(SUM(lo.selling_price), 0)::text AS revenue,
                COALESCE(SUM(lo.items_cost_total), 0)::text AS items_cost,
                COALESCE(SUM(lo.additional_cost_total), 0)::text AS additional_cost,
                COALESCE(SUM(lo.total_cost), 0)::text AS total_cost
         FROM ${ctx.quotedSchema}.lab_orders lo
         JOIN ${ctx.quotedSchema}.lab_services ls ON ls.id = lo.lab_service_id
         WHERE lo.status = 'COMPLETED'
           AND lo.ordered_at::date >= $1::date
           AND lo.ordered_at::date <= $2::date
         GROUP BY lo.lab_service_id, ls.service_code, lo.service_name_snapshot
         ORDER BY MAX(lo.ordered_at) DESC`,
        [from, to],
      );
      const expensesRes = await client.query<{
        expense_type: LabExpenseType;
        count: string;
        total_amount: string;
      }>(
        `SELECT expense_type,
                COUNT(*)::text AS count,
                COALESCE(SUM(amount), 0)::text AS total_amount
         FROM ${ctx.quotedSchema}.lab_expenses
         WHERE expense_date >= $1::date
           AND expense_date <= $2::date
         GROUP BY expense_type
         ORDER BY SUM(amount) DESC`,
        [from, to],
      );

      const collectedIncome = Number(incomeRes.rows[0]?.collected_income ?? 0);
      const ordAgg = ordersAggRes.rows[0];
      const testsCount = Number(ordAgg?.tests_count ?? 0);
      const billedRevenue = Number(ordAgg?.billed_revenue ?? 0);
      const autoItemsCost = Number(ordAgg?.items_cost ?? 0);
      const autoAdditionalCost = Number(ordAgg?.additional_cost ?? 0);
      const autoTestOutcome = Number(ordAgg?.total_cost ?? 0);

      let staffSalaryExpenses = 0;
      let otherManualExpenses = 0;
      const expenseBreakdown = expensesRes.rows.map((e) => {
        const amt = Number(e.total_amount);
        if (e.expense_type === 'STAFF_SALARY') {
          staffSalaryExpenses += amt;
        } else {
          otherManualExpenses += amt;
        }
        return {
          expenseType: e.expense_type,
          count: Number(e.count),
          totalAmount: amt.toFixed(2),
        };
      });

      const manualExpensesIncluded =
        otherManualExpenses + (includeStaffSalary ? staffSalaryExpenses : 0);
      const totalOutcome = autoTestOutcome + manualExpensesIncluded;
      const netProfit = collectedIncome - totalOutcome;

      return {
        range: { from, to, includeStaffSalary },
        summary: {
          testsCount,
          collectedIncome: collectedIncome.toFixed(2),
          billedRevenue: billedRevenue.toFixed(2),
          autoItemsCost: autoItemsCost.toFixed(2),
          autoAdditionalCost: autoAdditionalCost.toFixed(2),
          autoTestOutcome: autoTestOutcome.toFixed(2),
          staffSalaryExpenses: staffSalaryExpenses.toFixed(2),
          otherManualExpenses: otherManualExpenses.toFixed(2),
          manualExpensesTotal: manualExpensesIncluded.toFixed(2),
          totalOutcome: totalOutcome.toFixed(2),
          netProfit: netProfit.toFixed(2),
        },
        testBreakdown: testBreakdownRes.rows.map((t) => {
          const rev = Number(t.revenue);
          const cost = Number(t.total_cost);
          return {
            labServiceId: t.lab_service_id,
            serviceCode: t.service_code,
            serviceName: t.service_name,
            volume: Number(t.volume),
            revenue: rev.toFixed(2),
            itemsCost: Number(t.items_cost).toFixed(2),
            additionalCost: Number(t.additional_cost).toFixed(2),
            totalCost: cost.toFixed(2),
            profit: (rev - cost).toFixed(2),
          };
        }),
        expenseBreakdown,
      };
    });
  }

  private serializeLabExpense(row: LabExpenseRow) {
    const expenseDate =
      row.expense_date instanceof Date
        ? row.expense_date.toISOString().slice(0, 10)
        : String(row.expense_date).slice(0, 10);
    return {
      id: row.id,
      expenseDate,
      expenseType: row.expense_type,
      title: row.title,
      vendorName: row.vendor_name,
      invoiceRefNo: row.invoice_ref_no,
      amount: Number(row.amount).toFixed(2),
      paymentMethod: row.payment_method,
      paymentStatus: row.payment_status,
      accountId: row.account_id ?? null,
      notes: row.notes,
      createdAt: row.created_at.toISOString(),
      updatedAt: row.updated_at.toISOString(),
    };
  }

  private async replaceServiceItems(
    client: PoolClient,
    ctx: ClinicContext,
    labServiceId: string,
    items: LabServiceItemInputDto[],
  ) {
    await client.query(
      `DELETE FROM ${ctx.quotedSchema}.lab_service_items WHERE lab_service_id = $1`,
      [labServiceId],
    );

    if (items.length === 0) return;

    const seenStockIds = new Set<string>();
    const stockIds: string[] = [];
    for (const item of items) {
      const stockId = cleanOptional(item.stockItemId);
      if (stockId) {
        if (seenStockIds.has(stockId)) {
          throw new BadRequestException('Duplicate consumable item selected for this lab service');
        }
        seenStockIds.add(stockId);
        stockIds.push(stockId);
      } else if (!cleanOptional(item.templateItemName)) {
        throw new BadRequestException('Select a stock item or provide an item name');
      }
    }

    const stockMap = new Map<
      string,
      { id: string; name: string; category: string; buying_price: string; active: boolean; measurement_type: string }
    >();
    if (stockIds.length > 0) {
      const stockRes = await client.query<{
        id: string;
        name: string;
        category: string;
        buying_price: string;
        active: boolean;
        measurement_type: string;
      }>(
        `SELECT id, name, category, buying_price, active, measurement_type
         FROM ${ctx.quotedSchema}.stock_items
         WHERE id = ANY($1::uuid[])`,
        [stockIds],
      );
      for (const r of stockRes.rows) {
        stockMap.set(r.id, r);
      }
    }

    for (const item of items) {
      const stockId = cleanOptional(item.stockItemId);
      const templateName = cleanOptional(item.templateItemName);

      if (stockId) {
        const stock = stockMap.get(stockId);
        if (!stock) {
          throw new BadRequestException('One or more selected stock items do not exist');
        }
        if (!stock.active) {
          throw new BadRequestException(`Stock item "${stock.name}" is inactive`);
        }
        if (stock.category !== 'LAB_CONSUMABLE') {
          throw new BadRequestException(
            `Stock item "${stock.name}" must be categorized as LAB_CONSUMABLE`,
          );
        }

        await client.query(
          `INSERT INTO ${ctx.quotedSchema}.lab_service_items
             (id, lab_service_id, stock_item_id, template_item_name, measurement_type, quantity, unit_cost_snapshot)
           VALUES ($1, $2, $3, $4, $5, $6, $7)`,
          [
            randomUUID(),
            labServiceId,
            stockId,
            templateName,
            stock.measurement_type,
            item.quantity.toFixed(2),
            Number(stock.buying_price).toFixed(2),
          ],
        );
      } else {
        await client.query(
          `INSERT INTO ${ctx.quotedSchema}.lab_service_items
             (id, lab_service_id, stock_item_id, template_item_name, measurement_type, quantity, unit_cost_snapshot)
           VALUES ($1, $2, NULL, $3, $4, $5, '0.00')`,
          [
            randomUUID(),
            labServiceId,
            templateName!,
            cleanOptional(item.measurementType)?.toUpperCase() ?? 'PCS',
            item.quantity.toFixed(2),
          ],
        );
      }
    }
  }

  private async replaceAdditionalCosts(
    client: PoolClient,
    ctx: ClinicContext,
    labServiceId: string,
    costs: LabServiceAdditionalCostInputDto[],
  ) {
    await client.query(
      `DELETE FROM ${ctx.quotedSchema}.lab_service_additional_costs WHERE lab_service_id = $1`,
      [labServiceId],
    );

    for (const cost of costs) {
      await client.query(
        `INSERT INTO ${ctx.quotedSchema}.lab_service_additional_costs
           (id, lab_service_id, cost_type, label, amount)
         VALUES ($1, $2, $3, $4, $5)`,
        [
          randomUUID(),
          labServiceId,
          cost.costType,
          cleanOptional(cost.label),
          cost.amount.toFixed(2),
        ],
      );
    }
  }

  private async loadSingleService(
    client: PoolClient,
    ctx: ClinicContext,
    svc: LabServiceRow,
  ) {
    const itemsRes = await client.query<LabServiceItemRow>(
      `SELECT lsi.id,
              lsi.lab_service_id,
              lsi.stock_item_id,
              lsi.template_item_name,
              COALESCE(si.name, lsi.template_item_name, 'Unnamed item') AS item_name,
              sb.name AS brand_name,
              COALESCE(si.measurement_type, lsi.measurement_type, 'PCS') AS measurement_type,
              lsi.quantity,
              lsi.unit_cost_snapshot,
              si.buying_price AS current_buying_price,
              si.active AS stock_active,
              COALESCE((
                SELECT SUM(sb.remaining_qty)
                FROM ${ctx.quotedSchema}.stock_batches sb
                WHERE sb.stock_item_id = lsi.stock_item_id
                  AND sb.active = TRUE
                  AND sb.remaining_qty > 0
                  AND (sb.expiry_date IS NULL OR sb.expiry_date >= CURRENT_DATE)
              ), 0)::text AS sellable_stock
       FROM ${ctx.quotedSchema}.lab_service_items lsi
       LEFT JOIN ${ctx.quotedSchema}.stock_items si ON si.id = lsi.stock_item_id
       LEFT JOIN ${ctx.quotedSchema}.stock_brands sb ON sb.id = si.brand_id
       WHERE lsi.lab_service_id = $1
       ORDER BY COALESCE(si.name, lsi.template_item_name) ASC`,
      [svc.id],
    );
    const costsRes = await client.query<LabServiceAdditionalCostRow>(
      `SELECT id, lab_service_id, cost_type, label, amount
       FROM ${ctx.quotedSchema}.lab_service_additional_costs
       WHERE lab_service_id = $1
       ORDER BY id ASC`,
      [svc.id],
    );

    return this.serializeLabService(svc, itemsRes.rows, costsRes.rows);
  }

  private serializeLabService(
    row: LabServiceRow,
    items: LabServiceItemRow[],
    additionalCosts: LabServiceAdditionalCostRow[],
  ) {
    const mappedItems = items.map((i) => {
      const qty = Number(i.quantity);
      const isLinked = Boolean(i.stock_item_id);
      const unitBuyingPrice = isLinked
        ? Number(i.current_buying_price ?? i.unit_cost_snapshot)
        : 0;
      const sellableStock = isLinked
        ? i.stock_active === false
          ? 0
          : Math.round(Number(i.sellable_stock ?? 0) * 100) / 100
        : null;
      return {
        id: i.id,
        stockItemId: i.stock_item_id,
        templateItemName: i.template_item_name,
        isLinked,
        itemName: i.item_name,
        brandName: i.brand_name ?? '',
        measurementType: i.measurement_type,
        quantity: qty,
        sellableStock,
        unitBuyingPrice: unitBuyingPrice.toFixed(2),
        lineCost: (qty * unitBuyingPrice).toFixed(2),
      };
    });

    const insufficientConsumables = mappedItems
      .filter(
        (i) =>
          i.isLinked &&
          i.stockItemId &&
          i.quantity > 0 &&
          (i.sellableStock ?? 0) < i.quantity,
      )
      .map((i) => ({
        stockItemId: i.stockItemId as string,
        itemName: i.itemName,
        available: i.sellableStock ?? 0,
        required: i.quantity,
        measurementType: i.measurementType,
      }));

    const mappedCosts = additionalCosts.map((c) => ({
      id: c.id,
      costType: c.cost_type,
      label: c.label,
      amount: Number(c.amount).toFixed(2),
    }));

    const itemsCost = mappedItems.reduce((sum, i) => sum + Number(i.lineCost), 0);
    const additionalCostTotal = mappedCosts.reduce((sum, c) => sum + Number(c.amount), 0);
    const totalServiceCost = itemsCost + additionalCostTotal;
    const sellingPrice = Number(row.selling_price);
    const estimatedProfit = sellingPrice - totalServiceCost;

    return {
      id: row.id,
      serviceCode: row.service_code,
      name: row.name,
      sellingPrice: sellingPrice.toFixed(2),
      active: row.active,
      sourceTemplateId: row.source_template_id ?? null,
      isCustomized: Boolean(row.is_customized),
      unlinkedItemsCount: mappedItems.filter((i) => !i.isLinked).length,
      consumablesInStock: insufficientConsumables.length === 0,
      insufficientConsumables,
      items: mappedItems,
      additionalCosts: mappedCosts,
      itemsCost: itemsCost.toFixed(2),
      additionalCostTotal: additionalCostTotal.toFixed(2),
      totalServiceCost: totalServiceCost.toFixed(2),
      estimatedProfit: estimatedProfit.toFixed(2),
      createdAt: row.created_at.toISOString(),
      updatedAt: row.updated_at.toISOString(),
    };
  }
}
