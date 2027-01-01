import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { after, before, describe, it } from 'node:test';
import argon2 from 'argon2';
import pg from 'pg';

const databaseUrl = process.env.DATABASE_URL;
const apiBase = process.env.API_BASE_URL ?? 'http://127.0.0.1:4000/api';

type Jar = { cookie: string; csrf: string };

async function getCsrf(jar: Jar) {
  const res = await fetch(`${apiBase}/csrf`, {
    headers: jar.cookie ? { cookie: jar.cookie } : undefined,
  });
  for (const cookie of res.headers.getSetCookie?.() ?? []) {
    const part = cookie.split(';')[0];
    if (part) jar.cookie = jar.cookie ? `${jar.cookie}; ${part}` : part;
  }
  jar.csrf = ((await res.json()) as { csrfToken: string }).csrfToken;
}

async function api(path: string, options: { method?: string; json?: unknown; jar: Jar }) {
  const method = options.method ?? 'GET';
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const headers: Record<string, string> = {};
    if (options.jar.cookie) headers.cookie = options.jar.cookie;
    if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) {
      if (!options.jar.csrf) await getCsrf(options.jar);
      headers['x-csrf-token'] = options.jar.csrf;
      headers['content-type'] = 'application/json';
    }
    const res = await fetch(`${apiBase}${path}`, {
      method,
      headers,
      body: options.json === undefined ? undefined : JSON.stringify(options.json),
    });
    for (const cookie of res.headers.getSetCookie?.() ?? []) {
      const part = cookie.split(';')[0];
      if (!part) continue;
      const key = part.split('=')[0]!;
      const parts = (options.jar.cookie || '')
        .split('; ')
        .filter((item) => item && !item.startsWith(`${key}=`));
      parts.push(part);
      options.jar.cookie = parts.join('; ');
    }
    const contentType = res.headers.get('content-type') ?? '';
    const body = contentType.includes('application/json') ? await res.json() : await res.text();
    if (res.status === 429 && attempt < 4) {
      await new Promise((resolve) => setTimeout(resolve, 1000 * (attempt + 1)));
      continue;
    }
    return { status: res.status, body };
  }
  return { status: 429, body: null };
}

describe('finance', () => {
  let pool: pg.Pool | null = null;
  let dbReady = false;
  let apiReady = false;

  before(async () => {
    if (!databaseUrl) return;
    pool = new pg.Pool({ connectionString: databaseUrl, max: 3, connectionTimeoutMillis: 2000 });
    try {
      await pool.query('SELECT 1 FROM platform."Tenant" LIMIT 1');
      dbReady = true;
    } catch {
      dbReady = false;
    }
    try {
      apiReady = (await fetch(`${apiBase}/health`)).ok;
    } catch {
      apiReady = false;
    }
  });

  after(async () => {
    await pool?.end();
  });

  it('adds finance tables to clinic schemas', async (t) => {
    if (!dbReady || !pool) {
      t.skip('database unavailable');
      return;
    }
    const schemas = await pool.query<{ nspname: string }>(
      `SELECT nspname FROM pg_namespace WHERE nspname LIKE 'clinic_%' ORDER BY nspname LIMIT 2`,
    );
    assert.ok(schemas.rows.length >= 1);
    for (const row of schemas.rows) {
      const tables = await pool.query(
        `SELECT table_name FROM information_schema.tables
         WHERE table_schema = $1
           AND table_name IN ('finance_accounts','finance_transactions','finance_reconciliations','cheques')`,
        [row.nspname],
      );
      assert.equal(tables.rowCount, 4);
    }
  });

  it('verifies ledger math, transfers, concurrency, cheques, reconciliation, cashier RBAC, and clinic isolation', async (t) => {
    if (!dbReady || !apiReady || !pool) {
      t.skip('Requires migrated PostgreSQL and running API');
      return;
    }

    const suffix = randomBytes(3).toString('hex');
    const today = new Date().toISOString().slice(0, 10);
    const adminEmail = `fin_admin_${suffix}@dartcodes.test`;
    const adminPass = `AdminPass1!${suffix}`;
    const adminId = randomUUID();

    await pool.query(
      `INSERT INTO platform."PlatformUser"
        (id, name, email, "emailNormalized", "passwordHash", active, "createdAt", "updatedAt")
       VALUES ($1,$2,$3,$4,$5,true,NOW(),NOW())`,
      [
        adminId,
        'Finance Admin',
        adminEmail,
        adminEmail,
        await argon2.hash(adminPass, { type: argon2.argon2id }),
      ],
    );
    await pool.query(
      `INSERT INTO platform."PlatformAdmin" (id, "userId", active, "createdAt") VALUES ($1,$2,true,NOW())`,
      [randomUUID(), adminId],
    );

    const clinics = [
      {
        clinicName: `Fin A ${suffix}`,
        ownerName: 'Owner A',
        email: `fin_a_${suffix}@example.com`,
        mobile: '0773000001',
        address: 'Colombo',
        password: `ClinicPass1!${suffix}`,
      },
      {
        clinicName: `Fin B ${suffix}`,
        ownerName: 'Owner B',
        email: `fin_b_${suffix}@example.com`,
        mobile: '0773000002',
        address: 'Kandy',
        password: `ClinicPass1!${suffix}`,
      },
    ];

    const publicJar: Jar = { cookie: '', csrf: '' };
    await getCsrf(publicJar);
    for (const clinic of clinics) {
      const reg = await api('/clinic-registrations', {
        method: 'POST',
        jar: publicJar,
        json: { ...clinic, confirmPassword: clinic.password, acceptTerms: true },
      });
      assert.equal(reg.status, 200, JSON.stringify(reg.body));
    }

    const adminJar: Jar = { cookie: '', csrf: '' };
    await getCsrf(adminJar);
    assert.equal(
      (
        await api('/platform-auth/login', {
          method: 'POST',
          jar: adminJar,
          json: { email: adminEmail, password: adminPass },
        })
      ).status,
      200,
    );

    const regs = await api('/platform/registrations?status=PENDING_APPROVAL&limit=100', {
      jar: adminJar,
    });
    const pending = (
      regs.body as { items: Array<{ id: string; clinicName: string; status: string }> }
    ).items.filter(
      (row) =>
        row.status === 'PENDING_APPROVAL' && clinics.some((c) => c.clinicName === row.clinicName),
    );
    for (const reg of pending) {
      const approved = await api(`/platform/registrations/${reg.id}/approve`, {
        method: 'POST',
        jar: adminJar,
        json: {},
      });
      assert.ok(approved.status === 200 || approved.status === 201);
    }

    const jars: Jar[] = [];
    for (const clinic of clinics) {
      const jar: Jar = { cookie: '', csrf: '' };
      await getCsrf(jar);
      const login = await api('/clinic-auth/login', {
        method: 'POST',
        jar,
        json: { email: clinic.email, password: clinic.password },
      });
      assert.equal(login.status, 200, JSON.stringify(login.body));
      jars.push(jar);
    }

    const managerA = jars[0]!;
    const managerB = jars[1]!;

    // 1. Create Cash & Bank accounts in Clinic A
    const cashRes = await api('/clinic/finance/accounts', {
      method: 'POST',
      jar: managerA,
      json: {
        name: `Main Cash ${suffix}`,
        accountType: 'CASH',
        openingBalance: 10000,
        openingBalanceDate: today,
      },
    });
    assert.equal(cashRes.status, 201, JSON.stringify(cashRes.body));
    const cashId = (cashRes.body as { id: string }).id;

    const bankRes = await api('/clinic/finance/accounts', {
      method: 'POST',
      jar: managerA,
      json: {
        name: `Commercial Bank ${suffix}`,
        accountType: 'BANK',
        bankName: 'Commercial Bank',
        accountNumber: `1000-${suffix}`,
        odLimit: 5000,
        openingBalance: 20000,
        openingBalanceDate: today,
      },
    });
    assert.equal(bankRes.status, 201, JSON.stringify(bankRes.body));
    const bankId = (bankRes.body as { id: string }).id;

    // 2. Adjustments & Ledger math
    const adjCredit = await api('/clinic/finance/adjustments', {
      method: 'POST',
      jar: managerA,
      json: {
        accountId: cashId,
        direction: 'CREDIT',
        amount: 2500,
        description: 'Petty cash top-up',
      },
    });
    assert.equal(adjCredit.status, 201, JSON.stringify(adjCredit.body));

    const adjDebit = await api('/clinic/finance/adjustments', {
      method: 'POST',
      jar: managerA,
      json: {
        accountId: cashId,
        direction: 'DEBIT',
        amount: 500,
        description: 'Rounding adjustment',
      },
    });
    assert.equal(adjDebit.status, 201, JSON.stringify(adjDebit.body));

    let cashLedger = await api(`/clinic/finance/ledger?accountId=${cashId}&from=${today}&to=${today}`, {
      jar: managerA,
    });
    assert.equal(cashLedger.status, 200, JSON.stringify(cashLedger.body));
    assert.equal((cashLedger.body as { closingBalance: number }).closingBalance, 12000);

    // 3. Transfers: block insufficient funds, then verify atomic transfer + concurrent opposite transfers (no deadlock)
    const tooBigTransfer = await api('/clinic/finance/transfers', {
      method: 'POST',
      jar: managerA,
      json: {
        fromAccountId: cashId,
        toAccountId: bankId,
        amount: 50000,
      },
    });
    assert.equal(tooBigTransfer.status, 400, JSON.stringify(tooBigTransfer.body));

    const trf = await api('/clinic/finance/transfers', {
      method: 'POST',
      jar: managerA,
      json: {
        fromAccountId: cashId,
        toAccountId: bankId,
        amount: 2000,
        notes: 'Bank deposit',
      },
    });
    assert.equal(trf.status, 201, JSON.stringify(trf.body));

    const [tAB, tBA] = await Promise.all([
      api('/clinic/finance/transfers', {
        method: 'POST',
        jar: managerA,
        json: { fromAccountId: cashId, toAccountId: bankId, amount: 1000, notes: 'Race AB' },
      }),
      api('/clinic/finance/transfers', {
        method: 'POST',
        jar: managerA,
        json: { fromAccountId: bankId, toAccountId: cashId, amount: 1000, notes: 'Race BA' },
      }),
    ]);
    assert.equal(tAB.status, 201, JSON.stringify(tAB.body));
    assert.equal(tBA.status, 201, JSON.stringify(tBA.body));

    cashLedger = await api(`/clinic/finance/ledger?accountId=${cashId}&from=${today}&to=${today}`, {
      jar: managerA,
    });
    const bankLedger = await api(`/clinic/finance/ledger?accountId=${bankId}&from=${today}&to=${today}`, {
      jar: managerA,
    });
    assert.equal((cashLedger.body as { closingBalance: number }).closingBalance, 10000);
    assert.equal((bankLedger.body as { closingBalance: number }).closingBalance, 22000);

    // 4. Reconciliation
    const recon = await api('/clinic/finance/reconciliations', {
      method: 'POST',
      jar: managerA,
      json: { accountId: cashId, countedAmount: 9800, notes: 'Short by 200' },
    });
    assert.equal(recon.status, 201, JSON.stringify(recon.body));
    assert.equal((recon.body as { variance: number }).variance, -200);

    const latestRecon = await api(`/clinic/finance/reconciliations/latest?accountId=${cashId}`, {
      jar: managerA,
    });
    assert.equal(latestRecon.status, 200, JSON.stringify(latestRecon.body));
    assert.equal(
      (latestRecon.body as { latest: { countedAmount: number } }).latest.countedAmount,
      9800,
    );

    // 5. Cheques lifecycle + concurrent deposit race check
    const chq1 = await api('/clinic/finance/cheques', {
      method: 'POST',
      jar: managerA,
      json: {
        chequeNumber: `CHQ-${suffix}-1`,
        direction: 'INCOMING',
        partyType: 'PATIENT',
        partyName: 'Test Patient',
        bankName: 'HNB',
        payableDate: today,
        amount: 3000,
      },
    });
    assert.equal(chq1.status, 201, JSON.stringify(chq1.body));
    const chq1Id = (chq1.body as { id: string }).id;

    const [dep1, dep2] = await Promise.all([
      api(`/clinic/finance/cheques/${chq1Id}/deposit`, {
        method: 'POST',
        jar: managerA,
        json: { accountId: bankId },
      }),
      api(`/clinic/finance/cheques/${chq1Id}/deposit`, {
        method: 'POST',
        jar: managerA,
        json: { accountId: bankId },
      }),
    ]);
    assert.deepEqual([dep1.status, dep2.status].sort(), [201, 409]);

    const cleared = await api(`/clinic/finance/cheques/${chq1Id}/clear`, {
      method: 'POST',
      jar: managerA,
      json: { accountId: bankId },
    });
    assert.equal(cleared.status, 201, JSON.stringify(cleared.body));
    assert.equal((cleared.body as { status: string }).status, 'CLEARED');

    const bankAfterClear = await api(
      `/clinic/finance/ledger?accountId=${bankId}&from=${today}&to=${today}`,
      { jar: managerA },
    );
    assert.equal((bankAfterClear.body as { closingBalance: number }).closingBalance, 25000);

    // Second cheque for bounce RBAC test
    const chq2 = await api('/clinic/finance/cheques', {
      method: 'POST',
      jar: managerA,
      json: {
        chequeNumber: `CHQ-${suffix}-2`,
        direction: 'INCOMING',
        partyType: 'PATIENT',
        partyName: 'Bounce Patient',
        bankName: 'Sampath Bank',
        payableDate: today,
        amount: 1500,
      },
    });
    assert.equal(chq2.status, 201, JSON.stringify(chq2.body));
    const chq2Id = (chq2.body as { id: string }).id;

    // 6. Cashier RBAC (segregation of duties)
    const invite = await api('/clinic/staff/cashier-invitations', {
      method: 'POST',
      jar: managerA,
      json: { email: `fin_cashier_${suffix}@example.com` },
    });
    assert.equal(invite.status, 201, JSON.stringify(invite.body));
    const token = new URL((invite.body as { acceptUrl: string }).acceptUrl).searchParams.get('token');
    const accept = await api('/staff/invitations/accept', {
      method: 'POST',
      jar: publicJar,
      json: { token, name: 'Finance Cashier', password: `CashierPass1!${suffix}` },
    });
    assert.equal(accept.status, 201, JSON.stringify(accept.body));

    const cashierJar: Jar = { cookie: '', csrf: '' };
    await getCsrf(cashierJar);
    const cashierLogin = await api('/clinic-auth/login', {
      method: 'POST',
      jar: cashierJar,
      json: { email: `fin_cashier_${suffix}@example.com`, password: `CashierPass1!${suffix}` },
    });
    assert.equal(cashierLogin.status, 200);

    // Cashier can read accounts, ledger, cheques
    assert.equal((await api('/clinic/finance/accounts', { jar: cashierJar })).status, 200);
    assert.equal((await api('/clinic/finance/ledger', { jar: cashierJar })).status, 200);
    assert.equal((await api('/clinic/finance/cheques', { jar: cashierJar })).status, 200);

    // Cashier is denied manager-only finance actions
    assert.equal(
      (
        await api('/clinic/finance/accounts', {
          method: 'POST',
          jar: cashierJar,
          json: { name: 'Rogue Bank', accountType: 'BANK' },
        })
      ).status,
      403,
    );
    assert.equal(
      (
        await api(`/clinic/finance/accounts/${bankId}`, {
          method: 'PATCH',
          jar: cashierJar,
          json: { name: 'Renamed' },
        })
      ).status,
      403,
    );
    assert.equal(
      (
        await api('/clinic/finance/transfers', {
          method: 'POST',
          jar: cashierJar,
          json: { fromAccountId: cashId, toAccountId: bankId, amount: 100 },
        })
      ).status,
      403,
    );
    assert.equal(
      (
        await api('/clinic/finance/adjustments', {
          method: 'POST',
          jar: cashierJar,
          json: { accountId: cashId, direction: 'DEBIT', amount: 100, description: 'Rogue' },
        })
      ).status,
      403,
    );
    assert.equal(
      (
        await api('/clinic/finance/reconciliations', {
          method: 'POST',
          jar: cashierJar,
          json: { accountId: cashId, countedAmount: 10000 },
        })
      ).status,
      403,
    );
    assert.equal(
      (
        await api(`/clinic/finance/cheques/${chq2Id}/bounce`, {
          method: 'POST',
          jar: cashierJar,
          json: { reason: 'Cashier bounce attempt' },
        })
      ).status,
      403,
    );

    // Manager can bounce cheque
    const bounced = await api(`/clinic/finance/cheques/${chq2Id}/bounce`, {
      method: 'POST',
      jar: managerA,
      json: { reason: 'Insufficient funds' },
    });
    assert.equal(bounced.status, 201, JSON.stringify(bounced.body));
    assert.equal((bounced.body as { status: string }).status, 'BOUNCED');

    // 7. Tenant isolation: Clinic B cannot see or mutate Clinic A's finance data
    const bAccounts = await api('/clinic/finance/accounts', { jar: managerB });
    assert.equal(bAccounts.status, 200);
    assert.equal(
      (bAccounts.body as { items: Array<{ id: string }> }).items.some((a) => a.id === bankId),
      false,
    );
    const bCheques = await api('/clinic/finance/cheques', { jar: managerB });
    assert.equal(bCheques.status, 200);
    assert.equal(
      (bCheques.body as { items: Array<{ id: string }> }).items.some((c) => c.id === chq1Id),
      false,
    );
    const bBounce = await api(`/clinic/finance/cheques/${chq1Id}/bounce`, {
      method: 'POST',
      jar: managerB,
      json: { reason: 'Cross-tenant' },
    });
    assert.ok(bBounce.status === 404 || bBounce.status === 403);
  });
});
