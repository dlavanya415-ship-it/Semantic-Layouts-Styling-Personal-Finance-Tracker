/// <reference types="vite/client" />

/**
 * Validated, non-secret runtime configuration externalized via
 * `.env.development` and `.env.production`.
 */
export interface AppConfig {
  readonly appName: string;
  readonly currencyCode: string;
  readonly locale: string;
  readonly datasetSize: number;
  readonly pageSize: number;
  readonly maxQueryLength: number;
  readonly seedBudgetMs: number;
  readonly queryBudgetMs: number;
  readonly mode: string;
}

export const CONFIG_DEFAULTS = {
  appName: 'Clearline Ledger',
  currencyCode: 'USD',
  locale: 'en-US',
  datasetSize: 65_000,
  pageSize: 50,
  maxQueryLength: 120,
  seedBudgetMs: 1_500,
  queryBudgetMs: 150,
} as const;

export const CONFIG_LIMITS = {
  minDatasetSize: 100,
  maxDatasetSize: 250_000,
  minPageSize: 10,
  maxPageSize: 200,
  minQueryLength: 16,
  maxQueryLength: 500,
  minBudgetMs: 10,
  maxBudgetMs: 30_000,
} as const;

function parseBoundedInt(
  raw: string | undefined,
  fallback: number,
  min: number,
  max: number
): number {
  if (raw === undefined || raw.trim() === '') {
    return fallback;
  }
  const parsed = Number.parseInt(raw.trim(), 10);
  if (!Number.isFinite(parsed)) {
    return fallback;
  }
  return Math.min(max, Math.max(min, parsed));
}

function parseSafeText(raw: string | undefined, fallback: string, maxLen: number): string {
  if (!raw) {
    return fallback;
  }
  const cleaned = raw.replace(/[\u0000-\u001F\u007F-\u009F]/g, '').trim();
  if (!cleaned) {
    return fallback;
  }
  return cleaned.slice(0, maxLen);
}

function parseCurrencyCode(raw: string | undefined, fallback: string): string {
  const cleaned = parseSafeText(raw, fallback, 3).toUpperCase();
  return /^[A-Z]{3}$/.test(cleaned) ? cleaned : fallback;
}

function parseLocale(raw: string | undefined, fallback: string): string {
  const cleaned = parseSafeText(raw, fallback, 16);
  try {
    Intl.NumberFormat.supportedLocalesOf([cleaned]);
    return cleaned;
  } catch {
    return fallback;
  }
}

export function resolveConfig(rawEnv: Record<string, string | undefined>): AppConfig {
  return {
    appName: parseSafeText(rawEnv.VITE_APP_NAME, CONFIG_DEFAULTS.appName, 60),
    currencyCode: parseCurrencyCode(rawEnv.VITE_CURRENCY_CODE, CONFIG_DEFAULTS.currencyCode),
    locale: parseLocale(rawEnv.VITE_LOCALE, CONFIG_DEFAULTS.locale),
    datasetSize: parseBoundedInt(
      rawEnv.VITE_DATASET_SIZE,
      CONFIG_DEFAULTS.datasetSize,
      CONFIG_LIMITS.minDatasetSize,
      CONFIG_LIMITS.maxDatasetSize
    ),
    pageSize: parseBoundedInt(
      rawEnv.VITE_PAGE_SIZE,
      CONFIG_DEFAULTS.pageSize,
      CONFIG_LIMITS.minPageSize,
      CONFIG_LIMITS.maxPageSize
    ),
    maxQueryLength: parseBoundedInt(
      rawEnv.VITE_MAX_QUERY_LENGTH,
      CONFIG_DEFAULTS.maxQueryLength,
      CONFIG_LIMITS.minQueryLength,
      CONFIG_LIMITS.maxQueryLength
    ),
    seedBudgetMs: parseBoundedInt(
      rawEnv.VITE_SEED_BUDGET_MS,
      CONFIG_DEFAULTS.seedBudgetMs,
      CONFIG_LIMITS.minBudgetMs,
      CONFIG_LIMITS.maxBudgetMs
    ),
    queryBudgetMs: parseBoundedInt(
      rawEnv.VITE_QUERY_BUDGET_MS,
      CONFIG_DEFAULTS.queryBudgetMs,
      CONFIG_LIMITS.minBudgetMs,
      CONFIG_LIMITS.maxBudgetMs
    ),
    mode: parseSafeText(rawEnv.MODE, 'development', 24),
  };
}

const metaEnv =
  typeof import.meta !== 'undefined' && import.meta.env
    ? (import.meta.env as Record<string, string | undefined>)
    : {};

export const APP_CONFIG: AppConfig = resolveConfig(metaEnv);
