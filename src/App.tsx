/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useMemo, useState } from 'react';
import { Download } from 'lucide-react';
import { APP_CONFIG } from './config/env';
import {
  createLedgerStore,
  type LedgerCategory,
  type LedgerFilter,
  type LedgerStore,
  type LedgerTransaction,
  type SortField,
} from './data/ledgerStore';
import { CategoryBreakdown } from './components/CategoryBreakdown';
import { ErrorBoundary } from './components/ErrorBoundary';
import { FilterBar } from './components/FilterBar';
import { KpiSummary } from './components/KpiSummary';
import { LedgerTable } from './components/LedgerTable';
import { TransactionDrawer } from './components/TransactionDrawer';
import { downloadTransactionsCsv } from './components/exportCsv';
import { formatInteger, formatTimingMs } from './utils/format';

function buildInitialFilter(): LedgerFilter {
  return {
    query: '',
    type: 'all',
    category: 'all',
    account: 'all',
    status: 'all',
    dateFrom: '',
    dateTo: '',
    minAmountDollars: '',
    maxAmountDollars: '',
    sortBy: 'date',
    sortDir: 'desc',
    page: 1,
    pageSize: APP_CONFIG.pageSize,
  };
}

function initializeStoreSafely(): { store: LedgerStore | null; errorMessage: string | null } {
  try {
    const store = createLedgerStore({
      datasetSize: APP_CONFIG.datasetSize,
      defaultPageSize: APP_CONFIG.pageSize,
      maxQueryLength: APP_CONFIG.maxQueryLength,
    });
    return { store, errorMessage: null };
  } catch {
    return {
      store: null,
      errorMessage: 'Unable to initialize the local ledger dataset. Please reload the page.',
    };
  }
}

export default function App() {
  const [{ store, errorMessage: initError }] = useState(() => initializeStoreSafely());
  const [filter, setFilter] = useState<LedgerFilter>(() => buildInitialFilter());
  const [selectedTransaction, setSelectedTransaction] = useState<LedgerTransaction | null>(null);
  const [exportNotice, setExportNotice] = useState<string | null>(null);

  const queryOutcome = useMemo(() => {
    if (!store) {
      return { result: null, error: initError };
    }
    try {
      return { result: store.query(filter), error: null };
    } catch {
      return {
        result: null,
        error: 'Unable to filter transactions with the current criteria. Reset filters to continue.',
      };
    }
  }, [store, filter, initError]);

  const handleUpdateFilter = useCallback((patch: Partial<LedgerFilter>) => {
    setExportNotice(null);
    setFilter((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleResetFilters = useCallback(() => {
    setExportNotice(null);
    setFilter((prev) => ({
      ...buildInitialFilter(),
      pageSize: prev.pageSize ?? APP_CONFIG.pageSize,
    }));
  }, []);

  const handleSelectCategory = useCallback((category: 'all' | LedgerCategory) => {
    setExportNotice(null);
    setFilter((prev) => ({ ...prev, category, page: 1 }));
  }, []);

  const handleSort = useCallback((field: SortField) => {
    setFilter((prev) => {
      const currentField = prev.sortBy ?? 'date';
      const currentDir = prev.sortDir ?? 'desc';
      const nextDir =
        currentField === field
          ? currentDir === 'asc'
            ? 'desc'
            : 'asc'
          : field === 'merchant' || field === 'category'
            ? 'asc'
            : 'desc';
      return { ...prev, sortBy: field, sortDir: nextDir, page: 1 };
    });
  }, []);

  const handleExportCsv = useCallback(() => {
    if (!store || !queryOutcome.result) return;
    try {
      const exportCap = 5_000;
      const rows = store.exportRows(filter, exportCap);
      const stamp = new Date().toISOString().slice(0, 10);
      downloadTransactionsCsv(rows, `clearline-ledger-${stamp}.csv`);
      const note =
        queryOutcome.result.totalItems > exportCap
          ? `Exported first ${formatInteger(rows.length, APP_CONFIG.locale)} matching rows.`
          : `Exported ${formatInteger(rows.length, APP_CONFIG.locale)} matching rows.`;
      setExportNotice(note);
    } catch {
      setExportNotice('CSV export failed. Please try again.');
    }
  }, [store, filter, queryOutcome.result]);

  return (
    <div className="app-shell">
      <a href="#main-content" className="skip-link">
        Skip to ledger content
      </a>

      <header className="site-header">
        <div className="container site-header-inner">
          <a href="#overview" className="brand-mark">
            {APP_CONFIG.appName}
          </a>

          <nav className="primary-nav" aria-label="Primary navigation">
            <a href="#overview" className="nav-link">
              Overview
            </a>
            <a href="#categories" className="nav-link">
              Categories
            </a>
            <a href="#transactions" className="nav-link">
              Transactions
            </a>
          </nav>

          <button
            type="button"
            className="btn-primary"
            disabled={!queryOutcome.result || queryOutcome.result.totalItems === 0}
            onClick={handleExportCsv}
          >
            <Download size={15} aria-hidden="true" />
            Export CSV
          </button>
        </div>
      </header>

      <ErrorBoundary>
        <main id="main-content" className="container main-content" tabIndex={-1}>
          <div className="page-intro">
            <div>
              <h1 className="page-title">Personal Finance Ledger</h1>
              <p className="page-subtitle">
                Review cash flow, inspect category trends, and search across two years of account
                activity.
              </p>
            </div>

            {store ? (
              <p className="meta-line">
                <span>{formatInteger(store.size, APP_CONFIG.locale)} transactions</span>
                <span aria-hidden="true">·</span>
                <span>
                  {store.dateRange.min} to {store.dateRange.max}
                </span>
                <span aria-hidden="true">·</span>
                <span>Seeded in {formatTimingMs(store.seedMs)}</span>
              </p>
            ) : null}
          </div>

          {exportNotice ? (
            <p className="cell-muted" role="status" style={{ marginTop: '-1rem' }}>
              {exportNotice}
            </p>
          ) : null}

          {queryOutcome.error || !queryOutcome.result || !store ? (
            <section className="surface-panel empty-state" role="alert">
              <h2 className="empty-state-title">Ledger unavailable</h2>
              <p className="empty-state-body">{queryOutcome.error}</p>
              <button type="button" className="btn-primary" onClick={handleResetFilters}>
                Reset filters
              </button>
            </section>
          ) : (
            <>
              <KpiSummary
                aggregation={queryOutcome.result.aggregation}
                totalDatasetSize={store.size}
                currencyCode={APP_CONFIG.currencyCode}
                locale={APP_CONFIG.locale}
              />

              <CategoryBreakdown
                categories={queryOutcome.result.aggregation.categories}
                selectedCategory={filter.category ?? 'all'}
                onSelectCategory={handleSelectCategory}
                currencyCode={APP_CONFIG.currencyCode}
                locale={APP_CONFIG.locale}
              />

              <FilterBar
                filter={filter}
                maxQueryLength={store.maxQueryLength}
                dateBounds={store.dateRange}
                sanitizedQuery={queryOutcome.result.sanitizedQuery}
                appliedFiltersCount={queryOutcome.result.appliedFiltersCount}
                onUpdate={handleUpdateFilter}
                onReset={handleResetFilters}
              />

              <LedgerTable
                result={queryOutcome.result}
                sortBy={filter.sortBy ?? 'date'}
                sortDir={filter.sortDir ?? 'desc'}
                selectedId={selectedTransaction?.id ?? null}
                currencyCode={APP_CONFIG.currencyCode}
                locale={APP_CONFIG.locale}
                onSort={handleSort}
                onPageChange={(page) => handleUpdateFilter({ page })}
                onPageSizeChange={(pageSize) => handleUpdateFilter({ pageSize, page: 1 })}
                onSelectTransaction={setSelectedTransaction}
                onResetFilters={handleResetFilters}
              />
            </>
          )}
        </main>
      </ErrorBoundary>

      <footer className="site-footer">
        <div className="container site-footer-inner">
          <p>{APP_CONFIG.appName} · Deterministic client-side ledger dataset</p>
          <p className="num">
            {APP_CONFIG.currencyCode} · {APP_CONFIG.locale} · Max query {APP_CONFIG.maxQueryLength}{' '}
            chars
          </p>
        </div>
      </footer>

      <TransactionDrawer
        transaction={selectedTransaction}
        currencyCode={APP_CONFIG.currencyCode}
        locale={APP_CONFIG.locale}
        onClose={() => setSelectedTransaction(null)}
      />
    </div>
  );
}
