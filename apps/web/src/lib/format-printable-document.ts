function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function formatAmount(raw: string): string {
  const num = Number(raw.replace(/[^0-9.-]/g, ''));
  if (!Number.isFinite(num)) return raw;
  return num.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function formatMoney(raw: string): string {
  const trimmed = raw.trim();
  const isNegative = trimmed.startsWith('-');
  const formatted = formatAmount(trimmed.replace(/^-/, ''));
  return `${isNegative ? '- ' : ''}LKR ${formatted}`;
}

export type ExtraPrintPaymentInfo = {
  cashTendered?: string;
  changeDue?: string;
};

export function formatPrintableBillingHtml(
  rawHtml: string,
  path: string | null,
  extraPaymentInfo?: ExtraPrintPaymentInfo,
): string {
  if (!path || (!path.includes('/invoices/') && !path.includes('/payments/'))) {
    return rawHtml;
  }

  try {
    const doc = new DOMParser().parseFromString(rawHtml, 'text/html');
    const sheet = doc.querySelector('.sheet');
    if (!sheet) return rawHtml;

    const isReceipt = path.includes('/receipt');
    const watermark = doc.querySelector('.watermark')?.textContent?.trim() ?? '';
    const clinicName = doc.querySelector('.clinic-title')?.textContent?.trim() || 'HelloDoc Clinic';
    const clinicDetailsRaw = doc.querySelector('.clinic-details')?.textContent?.trim() ?? '';
    const clinicDetailLines = clinicDetailsRaw
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);

    // Ref bar: Invoice No., Date/Status, Receipt No.
    const refBlocks = Array.from(doc.querySelectorAll('.ref-bar > div')).map((div) => ({
      label: div.querySelector('.ref-label')?.textContent?.trim() ?? '',
      value: div.querySelector('.ref-value')?.textContent?.trim() ?? '—',
    }));
    const invoiceNo = refBlocks[0]?.value || '—';
    const dateLabel = refBlocks[1]?.label || 'Date';
    const dateValue = refBlocks[1]?.value || '—';
    const receiptNo = refBlocks[2]?.value || '—';

    // Patient & Status cards
    const kvPairs = new Map<string, string>();
    doc.querySelectorAll('.info-grid .kv-row').forEach((row) => {
      const k = row.querySelector('.kv-label')?.textContent?.trim() ?? '';
      const v = row.querySelector('.kv-val')?.textContent?.trim() ?? '';
      if (k) kvPairs.set(k, v);
    });
    const patientName = kvPairs.get('Patient Name') || 'Patient';
    const patientId = kvPairs.get('Patient ID') || '—';
    const settlement = kvPairs.get('Settlement') || kvPairs.get('Status') || '—';

    // Line items
    const items = Array.from(doc.querySelectorAll('.table-card tbody tr')).map((tr) => {
      const descRaw = tr.querySelector('td.desc')?.textContent?.trim() ?? '';
      const lineTotalRaw = tr.querySelector('td.num')?.textContent?.trim() ?? '0.00';
      const qtyMatch = descRaw.match(/^(.*)\s+×\s+(\d+)$/);
      const name = qtyMatch ? qtyMatch[1]!.trim() : descRaw;
      const qty = qtyMatch ? Math.max(1, Number(qtyMatch[2])) : 1;
      const lineTotalNum = Number(lineTotalRaw.replace(/[^0-9.-]/g, ''));
      const unitPrice =
        Number.isFinite(lineTotalNum) && qty > 0
          ? formatAmount((lineTotalNum / qty).toFixed(2))
          : formatAmount(lineTotalRaw);
      return {
        name,
        qty,
        unitPrice,
        lineTotal: formatAmount(lineTotalRaw),
      };
    });

    // Totals: separate bill charges (above Grand Total) from payment settlement (below Grand Total)
    const totals = Array.from(doc.querySelectorAll('.totals-card .tot-row')).map((row) => {
      const spans = row.querySelectorAll('span');
      const label = spans[0]?.textContent?.trim() ?? '';
      const val = spans[1]?.textContent?.trim() ?? '';
      const isGrand = row.classList.contains('grand');
      return { label, val: formatMoney(val), isGrand };
    });

    const grandRow = totals.find(
      (t) =>
        t.isGrand ||
        t.label.toLowerCase() === 'grand total' ||
        t.label.toLowerCase() === 'total',
    );
    const chargeLabels = ['subtotal', 'discount', 'tax', 'vat'];
    const chargeRows = totals.filter(
      (t) =>
        t !== grandRow &&
        chargeLabels.some((k) => t.label.toLowerCase().includes(k)),
    );
    const parsedPaymentRows = totals.filter((t) => {
      if (t === grandRow || chargeRows.includes(t)) return false;
      const lower = t.label.toLowerCase();
      // Skip duplicate "Amount Received" when "Paid Amount" is also present
      if (lower.includes('amount received') && totals.some((x) => x.label.toLowerCase().includes('paid'))) {
        return false;
      }
      // Hide "Balance: LKR 0.00" when paid in full
      if (lower.includes('balance')) {
        const num = Number(t.val.replace(/[^0-9.-]/g, ''));
        if (Number.isFinite(num) && num <= 0) return false;
      }
      return true;
    });

    const settlementRows: typeof totals = [];
    if (extraPaymentInfo?.cashTendered) {
      settlementRows.push({
        label: 'Cash Tendered',
        val: `LKR ${formatAmount(extraPaymentInfo.cashTendered)}`,
        isGrand: false,
      });
    }
    settlementRows.push(...parsedPaymentRows);
    if (extraPaymentInfo?.changeDue !== undefined) {
      settlementRows.push({
        label: 'Change Due',
        val: `LKR ${formatAmount(extraPaymentInfo.changeDue)}`,
        isGrand: false,
      });
    }

    // Payment bar
    const paymentMetaSpans = Array.from(doc.querySelectorAll('.payment-meta > span'));
    const paymentMethod =
      paymentMetaSpans[0]?.querySelector('strong')?.textContent?.trim() || '—';
    const statusBadge =
      doc.querySelector('.payment-meta .status-badge')?.textContent?.trim() || settlement;

    // Footer notes
    const footerCustom = doc.querySelector('.footer-custom')?.textContent?.trim() ?? '';
    const footerLines = Array.from(doc.querySelectorAll('.footer > div'))
      .map((el) => el.textContent?.trim() ?? '')
      .filter((txt) => txt && txt !== footerCustom);
    const legalNote = footerLines[0] ?? '';

    const heading = watermark === 'DRAFT' ? 'DRAFT INVOICE' : isReceipt ? 'RECEIPT' : 'INVOICE';

    const rowsHtml =
      items.length > 0
        ? items
            .map(
              (item) => `
              <tr>
                <td class="col-service">
                  <div class="service-name">${escapeHtml(item.name)}</div>
                </td>
                <td class="col-qty">${item.qty}</td>
                <td class="col-num">LKR ${escapeHtml(item.unitPrice)}</td>
                <td class="col-num col-total">LKR ${escapeHtml(item.lineTotal)}</td>
              </tr>`,
            )
            .join('')
        : `<tr><td colspan="4" class="empty-row">No line items recorded</td></tr>`;

    const chargeHtml = chargeRows
      .map(
        (r) => `
        <div class="sum-row">
          <span class="sum-label">${escapeHtml(r.label)}</span>
          <span class="sum-val">${escapeHtml(r.val)}</span>
        </div>`,
      )
      .join('');

    const settlementHtml = settlementRows
      .map(
        (r) => `
        <div class="sum-row">
          <span class="sum-label">${escapeHtml(r.label)}</span>
          <span class="sum-val">${escapeHtml(r.val)}</span>
        </div>`,
      )
      .join('');

    return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(heading)} — ${escapeHtml(isReceipt ? receiptNo : invoiceNo)}</title>
  <style>
    @page { size: A4; margin: 0; background: #f8f5ef; }
    * { box-sizing: border-box; }
    html, body {
      width: 100%;
      margin: 0;
      padding: 0;
      background: #f8f5ef;
      color: #322c24;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif;
      font-size: 13px;
      line-height: 1.5;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    body {
      padding: 20px;
    }
    .sheet {
      position: relative;
      max-width: 740px;
      margin: 0 auto;
      background: #f8f5ef;
      padding: 40px 44px 36px;
    }
    .watermark {
      position: fixed;
      top: 44%;
      left: 50%;
      transform: translate(-50%, -50%) rotate(-24deg);
      font-size: 82px;
      font-weight: 800;
      letter-spacing: 0.16em;
      color: rgba(185, 28, 28, 0.1);
      pointer-events: none;
      z-index: 10;
    }
    .doc-heading {
      margin: 0 0 28px;
      font-size: 40px;
      font-weight: 800;
      letter-spacing: 0.06em;
      color: #332c22;
      line-height: 1;
    }
    .meta-grid {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 24px;
      margin-bottom: 34px;
    }
    .meta-kicker {
      font-size: 11px;
      font-weight: 700;
      color: #332c22;
      margin-bottom: 4px;
    }
    .meta-name {
      font-size: 14px;
      font-weight: 600;
      color: #332c22;
      margin-bottom: 2px;
    }
    .meta-muted {
      font-size: 12px;
      color: #6b6357;
    }
    .meta-right {
      text-align: right;
      min-width: 200px;
    }
    .meta-right-block {
      margin-bottom: 10px;
    }
    .meta-right-label {
      font-size: 11px;
      color: #6b6357;
    }
    .meta-right-val {
      font-size: 13px;
      font-weight: 700;
      color: #332c22;
      font-variant-numeric: tabular-nums;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 18px;
    }
    thead th {
      padding: 10px 6px;
      border-bottom: 1.5px solid #d9d0c1;
      font-size: 11.5px;
      font-weight: 700;
      color: #332c22;
      text-align: left;
    }
    thead th.col-qty { text-align: center; width: 64px; }
    thead th.col-num { text-align: right; width: 130px; }
    tbody td {
      padding: 14px 6px;
      border-bottom: 1px solid #e6dfd3;
      vertical-align: top;
      color: #332c22;
    }
    .service-name {
      font-size: 13px;
      font-weight: 600;
      color: #332c22;
    }
    tbody td.col-qty {
      text-align: center;
      font-variant-numeric: tabular-nums;
      color: #5b5348;
    }
    tbody td.col-num {
      text-align: right;
      font-variant-numeric: tabular-nums;
      font-size: 12.5px;
      white-space: nowrap;
      color: #5b5348;
    }
    tbody td.col-total {
      font-weight: 600;
      color: #332c22;
    }
    .empty-row {
      text-align: center;
      padding: 24px;
      color: #6b6357;
    }
    .totals-wrap {
      display: flex;
      justify-content: flex-end;
      margin-top: 6px;
      margin-bottom: 34px;
    }
    .totals-box {
      width: 280px;
    }
    .sum-row {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 4px 0;
      font-size: 12.5px;
      color: #6b6357;
    }
    .sum-val {
      font-variant-numeric: tabular-nums;
      font-weight: 600;
      color: #332c22;
    }
    .settlement-box {
      margin-top: 10px;
      padding-top: 8px;
      border-top: 1px dashed #d9d0c1;
    }
    .grand-row {
      display: flex;
      justify-content: space-between;
      align-items: baseline;
      border-top: 1.5px solid #332c22;
      margin-top: 8px;
      padding-top: 10px;
    }
    .grand-label {
      font-size: 12px;
      font-weight: 700;
      letter-spacing: 0.06em;
      text-transform: uppercase;
      color: #332c22;
    }
    .grand-val {
      font-variant-numeric: tabular-nums;
      font-size: 20px;
      font-weight: 800;
      color: #332c22;
    }
    .payment-section {
      margin-bottom: 24px;
    }
    .payment-kicker {
      font-size: 10.5px;
      font-weight: 700;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      color: #332c22;
      margin-bottom: 6px;
    }
    .payment-text {
      font-size: 12px;
      color: #5b5348;
      line-height: 1.55;
    }
    .thank-you {
      margin: 18px 0 28px;
      font-family: Georgia, "Times New Roman", Times, serif;
      font-size: 38px;
      font-weight: 400;
      letter-spacing: -0.02em;
      color: #332c22;
      line-height: 1.05;
    }
    .footer-custom {
      margin-top: 14px;
      padding-top: 10px;
      border-top: 1px dashed #e4ddd0;
      text-align: center;
      font-size: 11.5px;
      font-weight: 500;
      color: #574e42;
      line-height: 1.5;
    }
    .footer-grid {
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      gap: 24px;
      padding-top: 16px;
      border-top: 1px solid #e4ddd0;
      font-size: 11.5px;
      color: #6b6357;
    }
    .footer-brand {
      font-size: 14px;
      font-weight: 700;
      color: #332c22;
      margin-bottom: 4px;
    }
    .footer-right {
      text-align: right;
      max-width: 280px;
    }
    @media print {
      html, body { background: #f8f5ef; margin: 0; padding: 0; min-height: 100%; }
      .sheet { border: none; box-shadow: none; border-radius: 0; max-width: 100%; margin: 0; padding: 18mm 18mm 16mm; }
    }
  </style>
</head>
<body>
  ${watermark ? `<div class="watermark">${escapeHtml(watermark)}</div>` : ''}
  <div class="sheet">
    <h1 class="doc-heading">${escapeHtml(heading)}</h1>

    <div class="meta-grid">
      <div>
        <div class="meta-kicker">Issued to:</div>
        <div class="meta-name">${escapeHtml(patientName)}</div>
        <div class="meta-muted">Patient ID: ${escapeHtml(patientId)}</div>
        <div class="meta-muted">Status: ${escapeHtml(statusBadge)}</div>
      </div>

      <div class="meta-right">
        <div class="meta-right-block">
          <div class="meta-right-label">Invoice No. ${escapeHtml(invoiceNo)}</div>
          <div class="meta-right-val">${escapeHtml(dateValue)}</div>
        </div>
        ${
          receiptNo && receiptNo !== '—'
            ? `<div class="meta-right-block">
                 <div class="meta-right-label">Receipt No.</div>
                 <div class="meta-right-val">${escapeHtml(receiptNo)}</div>
               </div>`
            : `<div class="meta-right-block">
                 <div class="meta-right-label">${escapeHtml(dateLabel)}</div>
                 <div class="meta-right-val">${escapeHtml(dateValue)}</div>
               </div>`
        }
      </div>
    </div>

    <table>
      <thead>
        <tr>
          <th>Service</th>
          <th class="col-qty">Qty</th>
          <th class="col-num">Unit Price</th>
          <th class="col-num">Total</th>
        </tr>
      </thead>
      <tbody>
        ${rowsHtml}
      </tbody>
    </table>

    <div class="totals-wrap">
      <div class="totals-box">
        ${chargeHtml}
        ${
          grandRow
            ? `<div class="grand-row">
                 <span class="grand-label">${escapeHtml(grandRow.label)}:</span>
                 <span class="grand-val">${escapeHtml(grandRow.val)}</span>
               </div>`
            : ''
        }
        ${settlementHtml ? `<div class="settlement-box">${settlementHtml}</div>` : ''}
      </div>
    </div>

    <div class="payment-section">
      <div class="payment-kicker">Payment Information</div>
      <div class="payment-text">
        <div>${escapeHtml(clinicName)} — Method: <strong>${escapeHtml(paymentMethod)}</strong></div>
        <div>Settlement: <strong>${escapeHtml(settlement)}</strong>${receiptNo && receiptNo !== '—' ? ` · Receipt: <strong>${escapeHtml(receiptNo)}</strong>` : ''}</div>
      </div>
    </div>

    <div class="thank-you">thank you</div>

    <div class="footer-grid">
      <div>
        <div class="footer-brand">${escapeHtml(clinicName)}</div>
        ${clinicDetailLines.map((line) => `<div>${escapeHtml(line)}</div>`).join('')}
      </div>
      <div class="footer-right">
        <div>HelloDoc Clinic Platform</div>
        ${legalNote ? `<div>${escapeHtml(legalNote)}</div>` : ''}
      </div>
    </div>
    ${footerCustom ? `<div class="footer-custom">${escapeHtml(footerCustom)}</div>` : ''}
  </div>
</body>
</html>`;
  } catch {
    return rawHtml;
  }
}

export function formatPrintablePrescriptionHtml(rawHtml: string): string {
  try {
    const doc = new DOMParser().parseFromString(rawHtml, 'text/html');
    const sheet = doc.querySelector('.sheet');
    if (!sheet) return rawHtml;

    const clinicName = sheet.querySelector('h1')?.textContent?.trim() || 'HelloDoc Clinic';
    const isDraft = Boolean(sheet.querySelector('.draft'));

    const metaParagraphs = Array.from(sheet.querySelectorAll('p.meta')).map(
      (p) => p.textContent?.trim() ?? '',
    );
    const patientRaw =
      metaParagraphs.find((t) => t.startsWith('Patient:'))?.replace(/^Patient:\s*/i, '') ?? '—';
    const prescriberRaw =
      metaParagraphs.find((t) => t.startsWith('Prescriber:'))?.replace(/^Prescriber:\s*/i, '') ??
      '—';
    const statusRaw =
      metaParagraphs.find((t) => t.startsWith('Status:'))?.replace(/^Status:\s*/i, '') ?? '—';

    const statusParts = statusRaw.split('·').map((s) => s.trim());
    const statusLabel = statusParts[0] || 'SIGNED';
    const rawDateStr = statusParts.slice(1).join(' · ');
    const parsedDate = rawDateStr ? new Date(rawDateStr) : null;
    const formattedDate =
      parsedDate && !Number.isNaN(parsedDate.getTime())
        ? parsedDate.toLocaleString('en-GB', {
            day: '2-digit',
            month: 'short',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
          })
        : rawDateStr || '—';

    const rows = Array.from(sheet.querySelectorAll('tbody tr')).map((tr, idx) => {
      const cells = Array.from(tr.querySelectorAll('td')).map((td) => td.textContent?.trim() ?? '');
      return {
        num: cells[0] || String(idx + 1),
        medicine: cells[1] || '—',
        strength: cells[2] || '—',
        dose: cells[3] || '—',
        frequency: cells[4] || '—',
        duration: cells[5] || '—',
        instructions: cells[6] || '—',
      };
    });

    const notesParagraph = Array.from(sheet.querySelectorAll('p')).find((p) =>
      p.textContent?.trim().startsWith('Additional notes:'),
    );
    const additionalNotes = notesParagraph
      ? notesParagraph.textContent?.trim().replace(/^Additional notes:\s*/i, '') ?? ''
      : '';

    const footerNote =
      sheet.querySelector('p.footer')?.textContent?.trim() ||
      'This document is an authenticated clinic record, not a qualified digital signature.';

    const rowsHtml =
      rows.length > 0
        ? rows
            .map(
              (r) => `
              <tr>
                <td class="col-num-idx">${escapeHtml(r.num)}</td>
                <td class="col-med">
                  <div class="med-name">${escapeHtml(r.medicine)}</div>
                  ${r.strength && r.strength !== '—' ? `<div class="med-strength">${escapeHtml(r.strength)}</div>` : ''}
                </td>
                <td>${escapeHtml(r.dose)}</td>
                <td>${escapeHtml(r.frequency)}</td>
                <td>${escapeHtml(r.duration)}</td>
                <td>${escapeHtml(r.instructions)}</td>
              </tr>`,
            )
            .join('')
        : `<tr><td colspan="6" class="empty-row">No medicines prescribed</td></tr>`;

    return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>PRESCRIPTION — ${escapeHtml(clinicName)}</title>
  <style>
    @page { size: A4; margin: 0; background: #f8f5ef; }
    * { box-sizing: border-box; }
    html, body {
      width: 100%;
      margin: 0;
      padding: 0;
      background: #f8f5ef;
      color: #322c24;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif;
      font-size: 13px;
      line-height: 1.5;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    body { padding: 20px; }
    .sheet {
      position: relative;
      max-width: 740px;
      margin: 0 auto;
      background: #f8f5ef;
      padding: 40px 44px 36px;
    }
    .watermark {
      position: fixed;
      top: 44%;
      left: 50%;
      transform: translate(-50%, -50%) rotate(-24deg);
      font-size: 82px;
      font-weight: 800;
      letter-spacing: 0.16em;
      color: rgba(185, 28, 28, 0.1);
      pointer-events: none;
      z-index: 10;
    }
    .doc-heading {
      margin: 0 0 28px;
      font-size: 38px;
      font-weight: 800;
      letter-spacing: 0.06em;
      color: #332c22;
      line-height: 1;
    }
    .meta-grid {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 24px;
      margin-bottom: 34px;
    }
    .meta-kicker {
      font-size: 11px;
      font-weight: 700;
      color: #332c22;
      margin-bottom: 4px;
      text-transform: uppercase;
      letter-spacing: 0.04em;
    }
    .meta-name {
      font-size: 14px;
      font-weight: 600;
      color: #332c22;
      margin-bottom: 2px;
    }
    .meta-muted {
      font-size: 12px;
      color: #6b6357;
    }
    .meta-right {
      text-align: right;
      min-width: 200px;
    }
    .meta-right-block { margin-bottom: 10px; }
    .meta-right-label { font-size: 11px; color: #6b6357; }
    .meta-right-val {
      font-size: 13px;
      font-weight: 700;
      color: #332c22;
      font-variant-numeric: tabular-nums;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 22px;
    }
    thead th {
      padding: 10px 6px;
      border-bottom: 1.5px solid #d9d0c1;
      font-size: 11.5px;
      font-weight: 700;
      color: #332c22;
      text-align: left;
    }
    thead th.col-num-idx { width: 32px; text-align: center; }
    tbody td {
      padding: 13px 6px;
      border-bottom: 1px solid #e6dfd3;
      vertical-align: top;
      color: #4f473d;
      font-size: 12.5px;
    }
    tbody td.col-num-idx {
      text-align: center;
      font-variant-numeric: tabular-nums;
      color: #6b6357;
    }
    .med-name {
      font-size: 13px;
      font-weight: 600;
      color: #332c22;
    }
    .med-strength {
      font-size: 11.5px;
      color: #6b6357;
      margin-top: 2px;
    }
    .empty-row {
      text-align: center;
      color: #6b6357;
      padding: 20px 6px;
    }
    .notes-box {
      margin-top: 8px;
      margin-bottom: 28px;
      padding-top: 12px;
      border-top: 1px solid #e6dfd3;
    }
    .notes-kicker {
      font-size: 11px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      color: #332c22;
      margin-bottom: 4px;
    }
    .notes-text {
      font-size: 12.5px;
      color: #4f473d;
    }
    .thank-you {
      margin: 18px 0 28px;
      font-family: Georgia, "Times New Roman", Times, serif;
      font-size: 38px;
      font-weight: 400;
      letter-spacing: -0.02em;
      color: #332c22;
      line-height: 1.05;
      text-transform: lowercase;
    }
    .footer-grid {
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      gap: 20px;
      padding-top: 18px;
      border-top: 1px solid #dfd7c9;
      font-size: 11.5px;
      color: #6b6357;
    }
    .footer-brand {
      font-weight: 700;
      color: #332c22;
      margin-bottom: 2px;
    }
    .footer-right {
      text-align: right;
      max-width: 340px;
    }
    @media print {
      body { padding: 0; background: #f8f5ef; }
      .sheet { max-width: none; width: 100%; padding: 18mm 18mm 14mm; background: #f8f5ef; }
    }
  </style>
</head>
<body>
  ${isDraft ? '<div class="watermark">DRAFT</div>' : ''}
  <div class="sheet">
    <h1 class="doc-heading">PRESCRIPTION</h1>

    <div class="meta-grid">
      <div>
        <div class="meta-kicker">Patient</div>
        <div class="meta-name">${escapeHtml(patientRaw)}</div>
        <div class="meta-kicker" style="margin-top: 12px;">Prescriber</div>
        <div class="meta-muted">${escapeHtml(prescriberRaw)}</div>
      </div>

      <div class="meta-right">
        <div class="meta-right-block">
          <div class="meta-right-label">Status</div>
          <div class="meta-right-val">${escapeHtml(statusLabel)}</div>
        </div>
        <div class="meta-right-block">
          <div class="meta-right-label">Issued</div>
          <div class="meta-right-val">${escapeHtml(formattedDate)}</div>
        </div>
      </div>
    </div>

    <table>
      <thead>
        <tr>
          <th class="col-num-idx">#</th>
          <th>Medicine</th>
          <th>Dose</th>
          <th>Frequency</th>
          <th>Duration</th>
          <th>Instructions</th>
        </tr>
      </thead>
      <tbody>
        ${rowsHtml}
      </tbody>
    </table>

    ${
      additionalNotes
        ? `<div class="notes-box">
             <div class="notes-kicker">Additional Notes</div>
             <div class="notes-text">${escapeHtml(additionalNotes)}</div>
           </div>`
        : ''
    }

    <div class="thank-you">get well soon</div>

    <div class="footer-grid">
      <div>
        <div class="footer-brand">${escapeHtml(clinicName)}</div>
        <div>HelloDoc Clinic Platform</div>
      </div>
      <div class="footer-right">
        <div>${escapeHtml(footerNote)}</div>
      </div>
    </div>
  </div>
</body>
</html>`;
  } catch {
    return rawHtml;
  }
}
