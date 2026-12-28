import type { LedgerTransaction } from '../data/ledgerStore';
import { sanitizeCsvCell } from '../utils/format';

export function buildCsvContent(rows: readonly LedgerTransaction[]): string {
  const header = ['ID', 'Date', 'Merchant', 'Category', 'Account', 'Type', 'Status', 'Amount', 'Note'];
  const lines = [header.map(sanitizeCsvCell).join(',')];

  for (const row of rows) {
    const signedCents = row.type === 'income' ? row.amountCents : -row.amountCents;
    const numericAmount = Number.isFinite(signedCents) ? (signedCents / 100).toFixed(2) : '0.00';
    lines.push(
      [
        sanitizeCsvCell(row.id),
        sanitizeCsvCell(row.date),
        sanitizeCsvCell(row.merchant),
        sanitizeCsvCell(row.category),
        sanitizeCsvCell(row.account),
        sanitizeCsvCell(row.type),
        sanitizeCsvCell(row.status),
        numericAmount,
        sanitizeCsvCell(row.note),
      ].join(',')
    );
  }

  return lines.join('\r\n');
}

export function downloadTransactionsCsv(rows: readonly LedgerTransaction[], filename: string): void {
  const csv = buildCsvContent(rows);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', filename);
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
