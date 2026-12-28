import { APP_CONFIG } from '../config/env';

const formatterCache = new Map<string, Intl.NumberFormat>();

function getCurrencyFormatter(currencyCode: string, locale: string): Intl.NumberFormat {
  const key = `${locale}|${currencyCode}`;
  let formatter = formatterCache.get(key);
  if (!formatter) {
    formatter = new Intl.NumberFormat(locale, {
      style: 'currency',
      currency: currencyCode,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
    formatterCache.set(key, formatter);
  }
  return formatter;
}

export function formatCurrencyCents(
  cents: number,
  options?: { signed?: boolean; currencyCode?: string; locale?: string }
): string {
  const currencyCode = options?.currencyCode ?? APP_CONFIG.currencyCode;
  const locale = options?.locale ?? APP_CONFIG.locale;
  const formatter = getCurrencyFormatter(currencyCode, locale);
  const absFormatted = formatter.format(Math.abs(cents) / 100);

  if (cents < 0) {
    return `−${absFormatted}`;
  }
  if (options?.signed && cents > 0) {
    return `+${absFormatted}`;
  }
  return absFormatted;
}

export function formatInteger(value: number, locale = APP_CONFIG.locale): string {
  return new Intl.NumberFormat(locale).format(value);
}

export function formatPercent(ratio: number): string {
  return `${(ratio * 100).toFixed(1)}%`;
}

export function formatTimingMs(ms: number): string {
  return `${ms.toFixed(1)} ms`;
}

/**
 * Neutralize CSV formula injection (=, +, -, @, tab, CR) before quoting.
 */
export function sanitizeCsvCell(value: string | number): string {
  const str = String(value);
  const neutralized = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  const escaped = neutralized.replaceAll('"', '""');
  return `"${escaped}"`;
}
