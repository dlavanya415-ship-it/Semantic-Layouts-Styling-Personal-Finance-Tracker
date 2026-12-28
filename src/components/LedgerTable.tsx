import { useState, type FormEvent } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
} from 'lucide-react';
import type {
  LedgerQueryResult,
  LedgerTransaction,
  SortDirection,
  SortField,
} from '../data/ledgerStore';
import { formatCurrencyCents, formatInteger, formatTimingMs } from '../utils/format';

interface LedgerTableProps {
  readonly result: LedgerQueryResult;
  readonly sortBy: SortField;
  readonly sortDir: SortDirection;
  readonly selectedId: string | null;
  readonly currencyCode: string;
  readonly locale: string;
  readonly onSort: (field: SortField) => void;
  readonly onPageChange: (page: number) => void;
  readonly onPageSizeChange: (pageSize: number) => void;
  readonly onSelectTransaction: (transaction: LedgerTransaction) => void;
  readonly onResetFilters: () => void;
}

const PAGE_SIZE_OPTIONS = [25, 50, 100] as const;

function SortIcon({
  field,
  activeField,
  direction,
}: {
  field: SortField;
  activeField: SortField;
  direction: SortDirection;
}) {
  if (field !== activeField) {
    return <ArrowUpDown size={13} aria-hidden="true" />;
  }
  return direction === 'asc' ? (
    <ArrowUp size={13} aria-hidden="true" />
  ) : (
    <ArrowDown size={13} aria-hidden="true" />
  );
}

export function LedgerTable({
  result,
  sortBy,
  sortDir,
  selectedId,
  currencyCode,
  locale,
  onSort,
  onPageChange,
  onPageSizeChange,
  onSelectTransaction,
  onResetFilters,
}: LedgerTableProps) {
  const [jumpValue, setJumpValue] = useState('');

  const handleJumpSubmit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    const parsed = Number.parseInt(jumpValue.trim(), 10);
    if (!Number.isFinite(parsed)) {
      return;
    }
    onPageChange(parsed);
    setJumpValue('');
  };

  const getAriaSort = (field: SortField): 'ascending' | 'descending' | 'none' => {
    if (sortBy !== field) return 'none';
    return sortDir === 'asc' ? 'ascending' : 'descending';
  };

  return (
    <section
      id="transactions"
      className="surface-panel ledger-section"
      aria-labelledby="transactions-heading"
    >
      <div className="table-toolbar">
        <div>
          <h2 id="transactions-heading" className="section-title">
            Transaction Ledger
          </h2>
          <p className="section-meta" aria-live="polite">
            {result.totalItems === 0
              ? 'No matching records'
              : `Showing ${formatInteger(result.startIndex, locale)}–${formatInteger(
                  result.endIndex,
                  locale
                )} of ${formatInteger(result.totalItems, locale)}`}
            <span aria-hidden="true"> · </span>
            <span>Query {formatTimingMs(result.queryMs)}</span>
          </p>
        </div>

        <div className="field-group" style={{ flexDirection: 'row', alignItems: 'center', gap: '0.5rem' }}>
          <label htmlFor="page-size-select" className="cell-muted">
            Rows per page
          </label>
          <select
            id="page-size-select"
            className="select-control num"
            style={{ width: 'auto', minHeight: '2.125rem', paddingBlock: '0.25rem' }}
            value={result.pageSize}
            onChange={(event) => onPageSizeChange(Number(event.target.value))}
          >
            {PAGE_SIZE_OPTIONS.map((size) => (
              <option key={size} value={size}>
                {size}
              </option>
            ))}
          </select>
        </div>
      </div>

      {result.items.length === 0 ? (
        <div className="empty-state">
          <h3 className="empty-state-title">No transactions match these filters</h3>
          <p className="empty-state-body">
            Try clearing your search term, widening the date window, or resetting all active
            filters.
          </p>
          <button type="button" className="btn-primary" onClick={onResetFilters}>
            Reset filters
          </button>
        </div>
      ) : (
        <div className="table-scroll">
          <table className="ledger-table">
            <caption className="sr-only">
              Personal finance transactions ordered by {sortBy} {sortDir}
            </caption>
            <thead>
              <tr>
                <th scope="col" aria-sort={getAriaSort('date')}>
                  <button type="button" className="sort-btn" onClick={() => onSort('date')}>
                    Date
                    <SortIcon field="date" activeField={sortBy} direction={sortDir} />
                  </button>
                </th>
                <th scope="col" aria-sort={getAriaSort('merchant')}>
                  <button type="button" className="sort-btn" onClick={() => onSort('merchant')}>
                    Merchant
                    <SortIcon field="merchant" activeField={sortBy} direction={sortDir} />
                  </button>
                </th>
                <th scope="col" aria-sort={getAriaSort('category')}>
                  <button type="button" className="sort-btn" onClick={() => onSort('category')}>
                    Category
                    <SortIcon field="category" activeField={sortBy} direction={sortDir} />
                  </button>
                </th>
                <th scope="col">Account</th>
                <th scope="col">Status</th>
                <th scope="col" data-numeric="true" aria-sort={getAriaSort('amount')}>
                  <button
                    type="button"
                    className="sort-btn"
                    style={{ marginLeft: 'auto' }}
                    onClick={() => onSort('amount')}
                  >
                    Amount
                    <SortIcon field="amount" activeField={sortBy} direction={sortDir} />
                  </button>
                </th>
              </tr>
            </thead>
            <tbody>
              {result.items.map((txn) => {
                const signedCents = txn.type === 'income' ? txn.amountCents : -txn.amountCents;
                const amountClass = txn.type === 'income' ? 'amount-income' : 'amount-expense';
                const isSelected = txn.id === selectedId;

                return (
                  <tr
                    key={txn.id}
                    data-selected={isSelected}
                    tabIndex={0}
                    onClick={() => onSelectTransaction(txn)}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault();
                        onSelectTransaction(txn);
                      }
                    }}
                  >
                    <td className="num" style={{ whiteSpace: 'nowrap' }}>
                      {txn.date}
                    </td>
                    <td>
                      <div className="cell-primary">{txn.merchant}</div>
                      <div className="cell-muted">
                        <span className="num">{txn.id}</span>
                        <span aria-hidden="true"> · </span>
                        <span>{txn.note}</span>
                      </div>
                    </td>
                    <td>
                      <span>{txn.category}</span>
                      <span className="cell-muted">
                        {' '}
                        · {txn.type === 'income' ? 'Income' : 'Expense'}
                      </span>
                    </td>
                    <td style={{ whiteSpace: 'nowrap' }}>{txn.account}</td>
                    <td
                      className={txn.status === 'Pending' ? 'status-pending' : undefined}
                      style={{ whiteSpace: 'nowrap' }}
                    >
                      {txn.status}
                    </td>
                    <td data-numeric="true" className={amountClass} style={{ whiteSpace: 'nowrap' }}>
                      {formatCurrencyCents(signedCents, { signed: true, currencyCode, locale })}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <nav className="pagination-bar" aria-label="Ledger pagination">
        <p className="num">
          Page {formatInteger(result.page, locale)} of {formatInteger(result.totalPages, locale)}
        </p>

        <div className="pagination-controls">
          <button
            type="button"
            className="btn-secondary"
            aria-label="First page"
            disabled={result.page <= 1}
            onClick={() => onPageChange(1)}
          >
            <ChevronsLeft size={15} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="btn-secondary"
            disabled={result.page <= 1}
            onClick={() => onPageChange(result.page - 1)}
          >
            <ChevronLeft size={15} aria-hidden="true" />
            Previous
          </button>

          <form className="page-jump-form" onSubmit={handleJumpSubmit}>
            <label htmlFor="page-jump-input" className="sr-only">
              Jump to page
            </label>
            <input
              id="page-jump-input"
              type="number"
              min={1}
              max={result.totalPages}
              className="page-jump-input"
              placeholder={String(result.page)}
              value={jumpValue}
              onChange={(event) => setJumpValue(event.target.value)}
            />
            <button type="submit" className="btn-ghost" disabled={jumpValue.trim() === ''}>
              Go
            </button>
          </form>

          <button
            type="button"
            className="btn-secondary"
            disabled={result.page >= result.totalPages}
            onClick={() => onPageChange(result.page + 1)}
          >
            Next
            <ChevronRight size={15} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="btn-secondary"
            aria-label="Last page"
            disabled={result.page >= result.totalPages}
            onClick={() => onPageChange(result.totalPages)}
          >
            <ChevronsRight size={15} aria-hidden="true" />
          </button>
        </div>
      </nav>
    </section>
  );
}
