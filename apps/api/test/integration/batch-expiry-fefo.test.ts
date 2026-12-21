import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { BillingService } from '../../src/clinic-billing/billing.service.js';
import type { ClinicContext } from '../../src/clinic-context/clinic-context.service.js';
import { InventoryService } from '../../src/clinic-inventory/inventory.service.js';
import { TenantSqlClient } from '../../src/tenant-provisioning/tenant-sql.client.js';

const databaseUrl = process.env.DATABASE_URL;
const here = dirname(fileURLToPath(import.meta.url));
const migrationsDir = join(here, '..', '..', 'tenant-migrations');

const TEST_SCHEMA = 'clinic_fefo_test_999999';
const QUOTED_SCHEMA = `"${TEST_SCHEMA}"`;

describe('batch expiry & FEFO integration', () => {
  let pool: pg.Pool | null = null;
  let dbReady = false;
  let sqlClient: TenantSqlClient | null = null;
  let inventory: InventoryService | null = null;
  let billing: BillingService | null = null;

  const actorId = randomUUID();
  const ctx: ClinicContext = {
    tenantId: randomUUID(),
    clinicName: 'FEFO Test Clinic',
    schemaName: TEST_SCHEMA,
    quotedSchema: QUOTED_SCHEMA,
    userId: actorId,
    role: 'clinic_manager',
    email: 'manager@fefo-test.local',
  };

  let supplierId = '';
  let brandId = '';
  let patientId = '';
  let legacyItemId = '';

  before(async () => {
    if (!databaseUrl) return;
    pool = new pg.Pool({ connectionString: databaseUrl, max: 3, connectionTimeoutMillis: 3000 });
    try {
      await pool.query('SELECT 1');
      dbReady = true;
    } catch {
      dbReady = false;
      return;
    }

    await pool.query(`DROP SCHEMA IF EXISTS ${QUOTED_SCHEMA} CASCADE`);
    await pool.query(`CREATE SCHEMA ${QUOTED_SCHEMA}`);
    await pool.query(`
      CREATE TABLE ${QUOTED_SCHEMA}.schema_migration (
        version TEXT PRIMARY KEY,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);

    const files = readdirSync(migrationsDir)
      .filter((f) => /^\d{3}_.+\.sql$/.test(f))
      .sort();

    // Apply 001..019 and 021 first so we can test 020 legacy backfill, then apply 022
    for (const file of files) {
      if (file.startsWith('020_') || file.startsWith('022_')) continue;
      const sql = readFileSync(join(migrationsDir, file), 'utf8').replaceAll(
        '__SCHEMA__',
        QUOTED_SCHEMA,
      );
      await pool.query(sql);
    }

    // Seed supplier, brand, patient, and a legacy stock item with current_stock = 12
    supplierId = randomUUID();
    brandId = randomUUID();
    patientId = randomUUID();
    legacyItemId = randomUUID();

    await pool.query(
      `INSERT INTO ${QUOTED_SCHEMA}.suppliers (id, name, mobile_number, created_by)
       VALUES ($1, 'Test Pharma', '0771234567', $2)`,
      [supplierId, actorId],
    );
    await pool.query(
      `INSERT INTO ${QUOTED_SCHEMA}.stock_brands (id, name, created_by)
       VALUES ($1, 'TestBrand', $2)`,
      [brandId, actorId],
    );
    await pool.query(
      `INSERT INTO ${QUOTED_SCHEMA}.patients
         (id, patient_number, full_name, status, created_by)
       VALUES ($1, 'P-0001', 'Test Patient', 'ACTIVE', $2)`,
      [patientId, actorId],
    );
    await pool.query(
      `INSERT INTO ${QUOTED_SCHEMA}.stock_items
         (id, brand_id, category, name, measurement_type, buying_price, selling_price, current_stock, active, created_by)
       VALUES ($1, $2, 'MEDICINE', 'Legacy Paracetamol', 'Tablets', 5.00, 10.00, 12, TRUE, $3)`,
      [legacyItemId, brandId, actorId],
    );

    // Now apply 020_stock_batches_expiry.sql and 022_stock_batch_manufacture_date.sql
    const m020 = readFileSync(join(migrationsDir, '020_stock_batches_expiry.sql'), 'utf8').replaceAll(
      '__SCHEMA__',
      QUOTED_SCHEMA,
    );
    await pool.query(m020);
    const m022 = readFileSync(
      join(migrationsDir, '022_stock_batch_manufacture_date.sql'),
      'utf8',
    ).replaceAll('__SCHEMA__', QUOTED_SCHEMA);
    await pool.query(m022);

    sqlClient = new TenantSqlClient();
    inventory = new InventoryService(sqlClient);
    billing = new BillingService(
      sqlClient,
      {} as never,
      { log: async () => {} } as never,
      {} as never,
      {} as never,
    );
  });

  after(async () => {
    await sqlClient?.onModuleDestroy();
    if (pool && dbReady) {
      await pool.query(`DROP SCHEMA IF EXISTS ${QUOTED_SCHEMA} CASCADE`);
    }
    await pool?.end();
  });

  it('1. Legacy Backfill: creates OPENING batch for current_stock > 0 and allows POS sale', async (t) => {
    if (!dbReady || !pool || !inventory || !billing) {
      t.skip('database unavailable');
      return;
    }

    const batches = await inventory.listStockItemBatches(ctx, legacyItemId);
    assert.equal(batches.items.length, 1);
    assert.equal(batches.items[0]!.batchNumber, 'OPENING');
    assert.equal(batches.items[0]!.initialQty, 12);
    assert.equal(batches.items[0]!.remainingQty, 12);

    const inv = await billing.createInvoice(ctx, {
      patientId,
      items: [{ itemType: 'STOCK', stockItemId: legacyItemId, quantity: 4 }],
    });
    await billing.issue(ctx, inv.id);

    const afterBatches = await inventory.listStockItemBatches(ctx, legacyItemId);
    assert.equal(afterBatches.items[0]!.remainingQty, 8);
    assert.equal(afterBatches.stockItem.currentStock, 8);

    const ledger = await inventory.listStockLedger(ctx, { stockItemId: legacyItemId });
    assert.equal(ledger.items.length, 1);
    assert.equal(ledger.items[0]!.batchNumber, 'OPENING');
    assert.equal(ledger.items[0]!.debitQty, 4);
    assert.equal(ledger.items[0]!.balanceAfter, 8);
  });

  it('2. FEFO Multi-Batch: deducts earliest expiring batch first across 2 batches and logs 2 ledger rows', async (t) => {
    if (!dbReady || !pool || !inventory || !billing) {
      t.skip('database unavailable');
      return;
    }

    const item = await inventory.createStockItem(ctx, {
      brandId,
      category: 'MEDICINE',
      name: 'Amoxicillin 500mg',
      measurementType: 'Capsules',
      buyingPrice: 12,
      sellingPrice: 20,
    });

    // Add later expiry batch first (2028-01-15, Qty 10)
    await inventory.createGrn(ctx, {
      supplierId,
      items: [
        {
          stockItemId: item.id,
          quantity: 10,
          buyingPrice: 12,
          sellingPrice: 20,
          batchNumber: 'BATCH-LATE',
          manufactureDate: '2026-01-15',
          expiryDate: '2028-01-15',
        },
      ],
    });

    // Add earlier expiry batch second (2027-06-30, Qty 5)
    await inventory.createGrn(ctx, {
      supplierId,
      items: [
        {
          stockItemId: item.id,
          quantity: 5,
          buyingPrice: 12,
          sellingPrice: 20,
          batchNumber: 'BATCH-EARLY',
          manufactureDate: '2025-06-30',
          expiryDate: '2027-06-30',
        },
      ],
    });

    const inv = await billing.createInvoice(ctx, {
      patientId,
      items: [{ itemType: 'STOCK', stockItemId: item.id, quantity: 8 }],
    });
    await billing.issue(ctx, inv.id);

    const batchesRes = await inventory.listStockItemBatches(ctx, item.id);
    const earlyBatch = batchesRes.items.find((b) => b.batchNumber === 'BATCH-EARLY')!;
    const lateBatch = batchesRes.items.find((b) => b.batchNumber === 'BATCH-LATE')!;

    assert.equal(earlyBatch.remainingQty, 0);
    assert.equal(earlyBatch.status, 'DEPLETED');
    assert.equal(earlyBatch.manufactureDate, '2025-06-30');
    assert.equal(lateBatch.remainingQty, 7);
    assert.equal(lateBatch.status, 'ACTIVE');
    assert.equal(lateBatch.manufactureDate, '2026-01-15');
    assert.equal(batchesRes.stockItem.currentStock, 7);

    const ledgerRes = await inventory.listStockLedger(ctx, {
      stockItemId: item.id,
      inOutType: 'SELL',
    });
    assert.equal(ledgerRes.items.length, 2);
    const earlySell = ledgerRes.items.find((l) => l.batchNumber === 'BATCH-EARLY')!;
    const lateSell = ledgerRes.items.find((l) => l.batchNumber === 'BATCH-LATE')!;
    assert.equal(earlySell.debitQty, 5);
    assert.equal(earlySell.balanceAfter, 10);
    assert.equal(lateSell.debitQty, 3);
    assert.equal(lateSell.balanceAfter, 7);
  });

  it('3. Expired Block & Write-Off: blocks expired batch sale and writes off expired stock', async (t) => {
    if (!dbReady || !pool || !inventory || !billing) {
      t.skip('database unavailable');
      return;
    }

    const item = await inventory.createStockItem(ctx, {
      brandId,
      category: 'MEDICINE',
      name: 'Expired Syrup',
      measurementType: 'Bottles',
      buyingPrice: 100,
      sellingPrice: 150,
    });

    await inventory.createGrn(ctx, {
      supplierId,
      items: [
        {
          stockItemId: item.id,
          quantity: 6,
          buyingPrice: 100,
          sellingPrice: 150,
          batchNumber: 'BATCH-EXP',
          manufactureDate: '2018-01-01',
          expiryDate: '2020-01-01',
        },
      ],
    });

    const listRes = await inventory.listStockItems(ctx, { search: 'Expired Syrup' });
    assert.equal(listRes.items[0]!.currentStock, 6);
    assert.equal(listRes.items[0]!.sellableStock, 0);
    assert.equal(listRes.items[0]!.expiredStock, 6);

    await assert.rejects(
      () =>
        billing!.createInvoice(ctx, {
          patientId,
          items: [{ itemType: 'STOCK', stockItemId: item.id, quantity: 1 }],
        }),
      (err: unknown) => {
        const msg = err instanceof Error ? err.message : String(err);
        assert.match(msg, /expired/i);
        return true;
      },
    );

    const alerts = await inventory.getExpiryAlerts(ctx, 90);
    const expAlert = alerts.expired.find((a) => a.stockItemId === item.id);
    assert.ok(expAlert);
    assert.equal(expAlert.remainingQty, 6);

    const wo = await inventory.writeOffBatch(ctx, expAlert.id, { reason: 'Past expiry' });
    assert.equal(wo.writtenOffQty, 6);
    assert.equal(wo.currentStock, 0);

    const ledgerRes = await inventory.listStockLedger(ctx, {
      stockItemId: item.id,
      inOutType: 'EXPIRED_WRITEOFF',
    });
    assert.equal(ledgerRes.items.length, 1);
    assert.equal(ledgerRes.items[0]!.debitQty, 6);
    assert.equal(ledgerRes.items[0]!.balanceAfter, 0);
  });

  it('4. Lab Consumable FEFO: deducts attached LAB_CONSUMABLE across batches via FEFO on lab billing', async (t) => {
    if (!dbReady || !pool || !inventory || !billing) {
      t.skip('database unavailable');
      return;
    }

    const consumable = await inventory.createStockItem(ctx, {
      brandId,
      category: 'LAB_CONSUMABLE',
      name: 'CBC Reagent Kit',
      measurementType: 'Tests',
      buyingPrice: 50,
      sellingPrice: 80,
    });

    await inventory.createGrn(ctx, {
      supplierId,
      items: [
        {
          stockItemId: consumable.id,
          quantity: 2,
          buyingPrice: 50,
          sellingPrice: 80,
          batchNumber: 'LAB-B1',
          expiryDate: '2027-03-01',
        },
      ],
    });
    await inventory.createGrn(ctx, {
      supplierId,
      items: [
        {
          stockItemId: consumable.id,
          quantity: 5,
          buyingPrice: 50,
          sellingPrice: 80,
          batchNumber: 'LAB-B2',
          expiryDate: '2027-09-01',
        },
      ],
    });

    const labServiceId = randomUUID();
    await pool.query(
      `INSERT INTO ${QUOTED_SCHEMA}.lab_services
         (id, service_code, name, selling_price, active, created_by)
       VALUES ($1, 'CBC-01', 'Complete Blood Count', 1200.00, TRUE, $2)`,
      [labServiceId, actorId],
    );
    await pool.query(
      `INSERT INTO ${QUOTED_SCHEMA}.lab_service_items
         (id, lab_service_id, stock_item_id, quantity, unit_cost_snapshot)
       VALUES ($1, $2, $3, 3, 50.00)`,
      [randomUUID(), labServiceId, consumable.id],
    );

    const inv = await billing.createInvoice(ctx, {
      patientId,
      items: [{ itemType: 'LAB', labServiceId, quantity: 1 }],
    });
    await billing.issue(ctx, inv.id);

    const batchesRes = await inventory.listStockItemBatches(ctx, consumable.id);
    const b1 = batchesRes.items.find((b) => b.batchNumber === 'LAB-B1')!;
    const b2 = batchesRes.items.find((b) => b.batchNumber === 'LAB-B2')!;
    assert.equal(b1.remainingQty, 0);
    assert.equal(b2.remainingQty, 4);
    assert.equal(batchesRes.stockItem.currentStock, 4);

    const ledgerRes = await inventory.listStockLedger(ctx, {
      stockItemId: consumable.id,
      inOutType: 'SELL',
    });
    assert.equal(ledgerRes.items.length, 2);
  });
});
