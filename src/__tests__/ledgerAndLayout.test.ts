import fs from 'node:fs';
import path from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { CONFIG_DEFAULTS, CONFIG_LIMITS, resolveConfig } from '../config/env';
import {
  createLedgerStore,
  sanitizeQuery,
  type LedgerTransaction,
} from '../data/ledgerStore';
import { formatCurrencyCents, sanitizeCsvCell } from '../utils/format';
import { KpiSummary } from '../components/KpiSummary';
import { LedgerTable } from '../components/LedgerTable';
import { buildCsvContent } from '../components/exportCsv';

const PROJECT_ROOT = path.resolve(process.cwd());

function readEnvFile(filename: string): Record<string, string> {
  const raw = fs.readFileSync(path.join(PROJECT_ROOT, filename), 'utf8');
  const vars: Record<string, string> = {};
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx === -1) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    const val = trimmed.slice(eqIdx + 1).trim().replace(/^"|"$/g, '');
    vars[key] = val;
  }
  return vars;
}

describe('Environment configuration binding', () => {
  it('binds .env.development and .env.production with 65,000 rows and no secrets', () => {
    const devVars = readEnvFile('.env.development');
    const prodVars = readEnvFile('.env.production');

    const devConfig = resolveConfig({ ...devVars, MODE: 'development' });
    const prodConfig = resolveConfig({ ...prodVars, MODE: 'production' });

    expect(devConfig.datasetSize).toBe(65_000);
    expect(prodConfig.datasetSize).toBe(65_000);
    expect(prodConfig.pageSize).toBeGreaterThanOrEqual(CONFIG_LIMITS.minPageSize);
    expect(prodConfig.maxQueryLength).toBeGreaterThanOrEqual(CONFIG_LIMITS.minQueryLength);
    expect(prodConfig.seedBudgetMs).toBeLessThanOrEqual(devConfig.seedBudgetMs);
    expect(prodConfig.queryBudgetMs).toBeLessThanOrEqual(devConfig.queryBudgetMs);

    const secretKeyPattern = /(SECRET|TOKEN|PASSWORD|API_KEY|PRIVATE_KEY)/i;
    for (const key of [...Object.keys(devVars), ...Object.keys(prodVars)]) {
      expect(key).not.toMatch(secretKeyPattern);
    }
  });

  it('safely clamps out-of-range and malformed env values to defaults/bounds', () => {
    const fallback = resolveConfig({});
    expect(fallback.datasetSize).toBe(CONFIG_DEFAULTS.datasetSize);
    expect(fallback.currencyCode).toBe('USD');

    const clamped = resolveConfig({
      VITE_DATASET_SIZE: '9999999',
      VITE_PAGE_SIZE: '-5',
      VITE_MAX_QUERY_LENGTH: 'not-a-number',
      VITE_CURRENCY_CODE: '123',
      VITE_LOCALE: 'invalid_locale_tag!!!',
      VITE_SEED_BUDGET_MS: '0',
      VITE_QUERY_BUDGET_MS: '999999',
    });

    expect(clamped.datasetSize).toBe(CONFIG_LIMITS.maxDatasetSize);
    expect(clamped.pageSize).toBe(CONFIG_LIMITS.minPageSize);
    expect(clamped.maxQueryLength).toBe(CONFIG_DEFAULTS.maxQueryLength);
    expect(clamped.currencyCode).toBe(CONFIG_DEFAULTS.currencyCode);
    expect(clamped.locale).toBe(CONFIG_DEFAULTS.locale);
    expect(clamped.seedBudgetMs).toBe(CONFIG_LIMITS.minBudgetMs);
    expect(clamped.queryBudgetMs).toBe(CONFIG_LIMITS.maxBudgetMs);
  });
});

describe('Query and CSV sanitization edge cases', () => {
  it('strips ASCII and C1 control characters, collapses whitespace, and trims', () => {
    const dirty = '\u0000\t  Trader\u0007\nJoes\u001F\u007F\u0085   Market \r\n';
    const result = sanitizeQuery(dirty, 120);
    expect(result.value).toBe('Trader Joes Market');
    expect(result.strippedControlChars).toBe(true);
    expect(result.clampedLength).toBe(false);
  });

  it('clamps queries exceeding maxQueryLength without losing safety', () => {
    const longInput = 'a'.repeat(180);
    const result = sanitizeQuery(longInput, 120);
    expect(result.value.length).toBe(120);
    expect(result.clampedLength).toBe(true);
  });

  it('neutralizes spreadsheet formula injection in CSV export cells', () => {
    expect(sanitizeCsvCell('=CMD|\' /C calc\'!A0')).toBe('"\'=CMD|\' /C calc\'!A0"');
    expect(sanitizeCsvCell('+SUM(A1:A2)')).toBe('"\'+SUM(A1:A2)"');
    expect(sanitizeCsvCell('-100')).toBe('"\'-100"');
    expect(sanitizeCsvCell('@alert')).toBe('"\'@alert"');
    expect(sanitizeCsvCell('He said "hi"')).toBe('"He said ""hi"""');
  });
});

describe('65,000-row ledger store behavior and timing budgets', () => {
  const prodConfig = resolveConfig({ ...readEnvFile('.env.production'), MODE: 'production' });
  const store = createLedgerStore({
    datasetSize: prodConfig.datasetSize,
    defaultPageSize: prodConfig.pageSize,
    maxQueryLength: prodConfig.maxQueryLength,
  });

  it('seeds exactly 65,000 deterministic transactions within the seed timing budget', () => {
    expect(store.size).toBe(65_000);
    expect(store.seedMs).toBeGreaterThanOrEqual(0);
    expect(store.seedMs).toBeLessThanOrEqual(prodConfig.seedBudgetMs);

    const first = store.getById('TXN-000001');
    expect(first).toBeDefined();
    expect(first?.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(first?.amountCents).toBeGreaterThan(0);

    // Emit measured seed timing for CI/report visibility.
    console.info(
      `[benchmark] seedMs=${store.seedMs.toFixed(2)}ms (budget=${prodConfig.seedBudgetMs}ms, rows=${store.size})`
    );
  });

  it('maintains exact integer-cent aggregation invariant (income - expense === net)', () => {
    const all = store.query();
    expect(all.totalItems).toBe(65_000);
    expect(all.aggregation.incomeCount + all.aggregation.expenseCount).toBe(65_000);
    expect(all.aggregation.totalIncomeCents - all.aggregation.totalExpenseCents).toBe(
      all.aggregation.netCents
    );
    expect(Number.isInteger(all.aggregation.totalIncomeCents)).toBe(true);
    expect(Number.isInteger(all.aggregation.totalExpenseCents)).toBe(true);
    expect(Number.isInteger(all.aggregation.netCents)).toBe(true);
    expect(all.queryMs).toBeLessThanOrEqual(prodConfig.queryBudgetMs);

    console.info(
      `[benchmark] defaultQueryMs=${all.queryMs.toFixed(2)}ms (budget=${prodConfig.queryBudgetMs}ms)`
    );
  });

  it('filters accurately by search, type, category, account, status, date, and amount', () => {
    const filtered = store.query({
      query: '  Trader   Joes\u0000 ',
      type: 'expense',
      category: 'Groceries',
      account: 'Credit Card',
      status: 'Posted',
      dateFrom: '2025-06-01',
      dateTo: '2026-06-01',
      minAmountDollars: '40',
      maxAmountDollars: '180',
    });

    expect(filtered.sanitizedQuery.value).toBe('Trader Joes');
    expect(filtered.sanitizedQuery.strippedControlChars).toBe(true);
    expect(filtered.appliedFiltersCount).toBe(9);
    expect(filtered.totalItems).toBeGreaterThan(0);
    expect(filtered.aggregation.totalIncomeCents).toBe(0);
    expect(filtered.queryMs).toBeLessThanOrEqual(prodConfig.queryBudgetMs);

    for (const row of filtered.items) {
      expect(row.merchant).toContain('Trader Joes');
      expect(row.type).toBe('expense');
      expect(row.category).toBe('Groceries');
      expect(row.account).toBe('Credit Card');
      expect(row.status).toBe('Posted');
      expect(row.date >= '2025-06-01' && row.date <= '2026-06-01').toBe(true);
      expect(row.amountCents >= 4_000 && row.amountCents <= 18_000).toBe(true);
    }

    console.info(
      `[benchmark] filteredQueryMs=${filtered.queryMs.toFixed(2)}ms (matches=${filtered.totalItems})`
    );
  });

  it('sorts numerically and alphabetically within the query timing budget', () => {
    const byAmountAsc = store.query({ sortBy: 'amount', sortDir: 'asc', pageSize: 25 });
    for (let i = 1; i < byAmountAsc.items.length; i += 1) {
      expect(byAmountAsc.items[i].amountCents).toBeGreaterThanOrEqual(
        byAmountAsc.items[i - 1].amountCents
      );
    }
    expect(byAmountAsc.queryMs).toBeLessThanOrEqual(prodConfig.queryBudgetMs);

    const byMerchantDesc = store.query({ sortBy: 'merchant', sortDir: 'desc', pageSize: 25 });
    for (let i = 1; i < byMerchantDesc.items.length; i += 1) {
      expect(
        byMerchantDesc.items[i].merchant.toLowerCase() <=
          byMerchantDesc.items[i - 1].merchant.toLowerCase()
      ).toBe(true);
    }
    expect(byMerchantDesc.queryMs).toBeLessThanOrEqual(prodConfig.queryBudgetMs);

    console.info(
      `[benchmark] sortAmountAscMs=${byAmountAsc.queryMs.toFixed(2)}ms, sortMerchantDescMs=${byMerchantDesc.queryMs.toFixed(2)}ms`
    );
  });

  it('clamps pagination boundaries and handles zero-match queries safely', () => {
    const pageZero = store.query({ page: 0, pageSize: 50 });
    expect(pageZero.page).toBe(1);
    expect(pageZero.startIndex).toBe(1);
    expect(pageZero.endIndex).toBe(50);

    const pastEnd = store.query({ page: 999_999, pageSize: 50 });
    expect(pastEnd.page).toBe(pastEnd.totalPages);
    expect(pastEnd.endIndex).toBe(65_000);

    const noMatch = store.query({ query: '<script>alert(1)</script>' });
    expect(noMatch.totalItems).toBe(0);
    expect(noMatch.items).toHaveLength(0);
    expect(noMatch.page).toBe(1);
    expect(noMatch.totalPages).toBe(1);
    expect(noMatch.startIndex).toBe(0);
    expect(noMatch.endIndex).toBe(0);
  });

  it('builds safe CSV output from exported rows', () => {
    const sampleRows: LedgerTransaction[] = [
      {
        id: 'TXN-000999',
        date: '2026-01-10',
        merchant: '=HYPERLINK("https://evil.example")',
        category: 'Dining',
        account: 'Checking',
        type: 'expense',
        status: 'Posted',
        amountCents: 1250,
        note: 'Test "quoted" memo',
      },
    ];
    const csv = buildCsvContent(sampleRows);
    expect(csv).toContain('"\'=HYPERLINK(""https://evil.example"")"');
    expect(csv).toContain(',-12.50,');
    expect(csv).toContain('"Test ""quoted"" memo"');
  });
});

describe('Semantic layout, styling tokens, and XSS-safe SSR rendering', () => {
  it('enforces fluid typography, tabular-nums, and responsive breakpoints in CSS files', () => {
    const tokensCss = fs.readFileSync(path.join(PROJECT_ROOT, 'src/styles/tokens.css'), 'utf8');
    const layoutCss = fs.readFileSync(path.join(PROJECT_ROOT, 'src/styles/layout.css'), 'utf8');
    const indexHtml = fs.readFileSync(path.join(PROJECT_ROOT, 'index.html'), 'utf8');

    expect(tokensCss).toContain(':root');
    expect(tokensCss).toContain('clamp(');
    expect(tokensCss).toContain('--font-mono');

    expect(layoutCss).toContain('tabular-nums');
    expect(layoutCss).toContain('display: grid');
    expect(layoutCss).toContain('display: flex');
    expect(layoutCss).toContain('@media (max-width: 768px)');
    expect(layoutCss).toContain('@media (max-width: 480px)');
    expect(layoutCss).toContain('prefers-reduced-motion');
    expect(layoutCss).toContain('focus-visible');

    expect(indexHtml).toContain('Clearline Ledger');
  });

  it('contains no unsafe DOM injection sinks in application source files', () => {
    const srcFiles = [
      'src/App.tsx',
      'src/components/KpiSummary.tsx',
      'src/components/CategoryBreakdown.tsx',
      'src/components/FilterBar.tsx',
      'src/components/LedgerTable.tsx',
      'src/components/TransactionDrawer.tsx',
      'src/components/ErrorBoundary.tsx',
      'src/data/ledgerStore.ts',
    ];
    for (const relPath of srcFiles) {
      const content = fs.readFileSync(path.join(PROJECT_ROOT, relPath), 'utf8');
      expect(content).not.toContain('dangerouslySetInnerHTML');
      expect(content).not.toContain('innerHTML');
      expect(content).not.toMatch(/\beval\s*\(/);
    }
  });

  it('renders semantic HTML5 landmarks and escapes hostile text via React SSR', () => {
    const xssRow: LedgerTransaction = {
      id: 'TXN-000001',
      date: '2026-12-01',
      merchant: '<img src=x onerror=alert(1)>',
      category: 'Dining',
      account: 'Checking',
      type: 'expense',
      status: 'Posted',
      amountCents: 4200,
      note: '<script>alert("xss")</script>',
    };

    const kpiHtml = renderToStaticMarkup(
      createElement(KpiSummary, {
        aggregation: {
          count: 1,
          totalIncomeCents: 10000,
          totalExpenseCents: 4200,
          netCents: 5800,
          averageTransactionCents: 7100,
          savingsRate: 0.58,
          incomeCount: 1,
          expenseCount: 1,
          categories: [],
        },
        totalDatasetSize: 65000,
        currencyCode: 'USD',
        locale: 'en-US',
      })
    );
    expect(kpiHtml).toContain('<section');
    expect(kpiHtml).toContain('<article');
    expect(kpiHtml).toContain(formatCurrencyCents(5800, { signed: true }));

    const tableHtml = renderToStaticMarkup(
      createElement(LedgerTable, {
        result: {
          items: [xssRow],
          totalItems: 1,
          totalPages: 1,
          page: 1,
          pageSize: 50,
          startIndex: 1,
          endIndex: 1,
          aggregation: {
            count: 1,
            totalIncomeCents: 0,
            totalExpenseCents: 4200,
            netCents: -4200,
            averageTransactionCents: 4200,
            savingsRate: 0,
            incomeCount: 0,
            expenseCount: 1,
            categories: [],
          },
          queryMs: 1.2,
          seedMs: 85.4,
          sanitizedQuery: { value: '', strippedControlChars: false, clampedLength: false },
          appliedFiltersCount: 0,
        },
        sortBy: 'date',
        sortDir: 'desc',
        selectedId: null,
        currencyCode: 'USD',
        locale: 'en-US',
        onSort: () => {},
        onPageChange: () => {},
        onPageSizeChange: () => {},
        onSelectTransaction: () => {},
        onResetFilters: () => {},
      })
    );

    expect(tableHtml).toContain('<table');
    expect(tableHtml).toContain('aria-sort="descending"');
    expect(tableHtml).toContain('&lt;img src=x onerror=alert(1)&gt;');
    expect(tableHtml).toContain('&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;');
    expect(tableHtml).not.toContain('<script>alert');
  });
});
