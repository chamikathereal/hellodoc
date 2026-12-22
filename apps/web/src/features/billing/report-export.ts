/**
 * Client-side exports for billing reports (CSV, Excel .xlsx and PDF).
 * The Excel and PDF libraries are loaded on demand so normal page loads stay light.
 */

export type ExportColumn = { key: string; label: string; align?: 'left' | 'right' };
export type ExportRow = Record<string, string | number | null | undefined>;

export type ExportableReport = {
  title: string;
  clinicName?: string | null;
  from: string;
  to: string;
  columns: ExportColumn[];
  rows: ExportRow[];
  summary: Array<{ label: string; value: string }>;
};

export type ExportFormat = 'csv' | 'xlsx' | 'pdf';

function fileBaseName(report: ExportableReport) {
  const slug = report.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
  return `hellodoc-${slug}-${report.from}-to-${report.to}`;
}

function cellText(value: ExportRow[string]): string {
  return value === null || value === undefined ? '' : String(value);
}

function pdfCellText(value: ExportRow[string], align?: 'left' | 'right'): string {
  const text = cellText(value);
  if (align === 'right' && /^-?\d+\.\d{2}$/.test(text.trim())) {
    const num = Number(text.trim());
    if (Number.isFinite(num)) {
      return num.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    }
  }
  return text;
}

function downloadBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function csvCell(value: string): string {
  // Neutralise spreadsheet formula injection, then quote.
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return `"${safe.replace(/"/g, '""')}"`;
}

function exportCsv(report: ExportableReport) {
  const lines = [
    report.columns.map((c) => csvCell(c.label)).join(','),
    ...report.rows.map((row) => report.columns.map((c) => csvCell(cellText(row[c.key]))).join(',')),
  ];
  const blob = new Blob([`﻿${lines.join('\n')}\n`], { type: 'text/csv;charset=utf-8' });
  downloadBlob(blob, `${fileBaseName(report)}.csv`);
}

async function exportXlsx(report: ExportableReport) {
  const { default: writeXlsxFile } = await import('write-excel-file/browser');
  const isNumeric = (column: ExportColumn, value: ExportRow[string]) =>
    column.align === 'right' && value !== '' && value !== null && value !== undefined && !Number.isNaN(Number(value));

  const header = report.columns.map((c) => ({ value: c.label, fontWeight: 'bold' as const }));
  const body = report.rows.map((row) =>
    report.columns.map((c) => {
      const value = row[c.key];
      return isNumeric(c, value)
        ? { value: Number(value), type: Number, format: String(value).includes('.') ? '#,##0.00' : '0' }
        : { value: cellText(value), type: String };
    }),
  );
  const summary = [
    [],
    [{ value: 'Summary', fontWeight: 'bold' as const }],
    ...report.summary.map((s) => [{ value: s.label }, { value: s.value }]),
  ];
  const blob = await writeXlsxFile([header, ...body, ...summary], {
    sheet: report.title.slice(0, 31),
    columns: report.columns.map((c) => ({ width: Math.max(12, Math.min(40, c.label.length + 6)) })),
  }).toBlob();
  downloadBlob(blob, `${fileBaseName(report)}.xlsx`);
}

async function exportPdf(report: ExportableReport) {
  const [{ jsPDF }, { autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')]);
  const isLandscape = report.columns.length > 6;
  const doc = new jsPDF({ orientation: isLandscape ? 'landscape' : 'portrait', unit: 'pt' });
  const margin = 42;
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const contentWidth = pageWidth - margin * 2;

  const paintCreamBackground = () => {
    doc.setFillColor(248, 245, 239); // #f8f5ef warm cream
    doc.rect(0, 0, pageWidth, pageHeight, 'F');
  };

  paintCreamBackground();

  // Editorial uppercase heading
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(22);
  doc.setTextColor(51, 44, 34); // #332c22
  doc.text(report.title.toUpperCase(), margin, margin + 18);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(107, 99, 87); // #6b6357
  const subtitle = [
    report.clinicName,
    `Period: ${report.from} to ${report.to} (Asia/Colombo)`,
    `Generated: ${new Date().toLocaleString('en-GB')}`,
  ]
    .filter(Boolean)
    .join('  ·  ');
  doc.text(subtitle, margin, margin + 35);

  // Subtle warm divider below header
  doc.setDrawColor(217, 208, 193); // #d9d0c1
  doc.setLineWidth(1);
  doc.line(margin, margin + 47, margin + contentWidth, margin + 47);

  let nextY = margin + 62;

  // Editorial summary cards grid
  if (report.summary.length > 0) {
    const maxCols = isLandscape ? 4 : 3;
    const cols = Math.min(maxCols, report.summary.length);
    const gap = 12;
    const cardW = (contentWidth - gap * (cols - 1)) / cols;
    const cardH = 54;

    report.summary.forEach((item, index) => {
      const col = index % cols;
      const row = Math.floor(index / cols);
      const x = margin + col * (cardW + gap);
      const y = nextY + row * (cardH + gap);

      // Warm card surface
      doc.setFillColor(242, 237, 227); // #f2ede3
      doc.setDrawColor(228, 221, 208); // #e4ddd0
      doc.setLineWidth(0.75);
      doc.roundedRect(x, y, cardW, cardH, 4, 4, 'FD');

      // Metric title
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.setTextColor(107, 99, 87);
      const labelLines = doc.splitTextToSize(item.label.toUpperCase(), cardW - 22).slice(0, 2);
      doc.text(labelLines, x + 12, y + 17);

      // Metric value
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(13.5);
      doc.setTextColor(51, 44, 34);
      const valueLines = doc.splitTextToSize(item.value, cardW - 22).slice(0, 1);
      doc.text(valueLines, x + 12, y + cardH - 12);
    });

    const totalRows = Math.ceil(report.summary.length / cols);
    nextY += totalRows * cardH + (totalRows - 1) * gap + 20;
  }

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(51, 44, 34);

  autoTable(doc, {
    startY: nextY,
    margin: { left: margin, right: margin, bottom: 42 },
    head: [report.columns.map((c) => c.label)],
    body: report.rows.length
      ? report.rows.map((row) => report.columns.map((c) => pdfCellText(row[c.key], c.align)))
      : [[{ content: 'No records for this period', colSpan: report.columns.length }]],
    theme: 'plain',
    styles: {
      fontSize: 9.5,
      cellPadding: { top: 9, right: 6, bottom: 9, left: 6 },
      overflow: 'linebreak',
      textColor: [51, 44, 34],
      fillColor: [248, 245, 239],
    },
    headStyles: {
      fillColor: [248, 245, 239],
      textColor: [51, 44, 34],
      fontStyle: 'bold',
      fontSize: 9,
      cellPadding: { top: 6, right: 6, bottom: 8, left: 6 },
    },
    columnStyles: Object.fromEntries(
      report.columns.map((c, i) => [i, { halign: c.align === 'right' ? 'right' : 'left' }]),
    ),
    willDrawPage: (data) => {
      if (data.pageNumber > 1) {
        paintCreamBackground();
      }
    },
    didParseCell: (data) => {
      if (data.section === 'head') {
        data.cell.styles.lineWidth = { bottom: 1.25 };
        data.cell.styles.lineColor = [217, 208, 193];
        return;
      }
      if (data.section !== 'body') return;
      data.cell.styles.lineWidth = { bottom: 0.5 };
      data.cell.styles.lineColor = [230, 223, 211];
      const firstCell = Array.isArray(data.row.raw) ? String(data.row.raw[0] ?? '').toLowerCase() : '';
      if (firstCell === 'total collections' || firstCell.startsWith('total ')) {
        data.cell.styles.fontStyle = 'bold';
        data.cell.styles.fillColor = [242, 237, 227];
        data.cell.styles.textColor = [51, 44, 34];
      } else if (firstCell === 'outstanding balances') {
        data.cell.styles.fontStyle = 'bold';
        data.cell.styles.fillColor = [252, 244, 228];
        data.cell.styles.textColor = [161, 78, 15];
      }
    },
    didDrawPage: () => {
      const page = doc.getCurrentPageInfo().pageNumber;
      doc.setDrawColor(228, 221, 208);
      doc.setLineWidth(0.5);
      doc.line(margin, pageHeight - 30, margin + contentWidth, pageHeight - 30);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(107, 99, 87);
      doc.text('HelloDoc Clinic Platform', margin, pageHeight - 17);
      doc.text(`Page ${page}`, pageWidth - margin, pageHeight - 17, { align: 'right' });
      doc.setTextColor(51, 44, 34);
    },
  });

  doc.save(`${fileBaseName(report)}.pdf`);
}

export async function exportReport(report: ExportableReport, format: ExportFormat) {
  if (format === 'csv') return exportCsv(report);
  if (format === 'xlsx') return exportXlsx(report);
  return exportPdf(report);
}
