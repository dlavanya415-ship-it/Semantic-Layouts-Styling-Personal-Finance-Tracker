import { RotateCcw, Search } from 'lucide-react';
import {
  ACCOUNTS,
  CATEGORIES,
  STATUSES,
  type LedgerAccount,
  type LedgerCategory,
  type LedgerFilter,
  type SanitizedQueryResult,
  type TransactionStatus,
  type TransactionType,
} from '../data/ledgerStore';

interface FilterBarProps {
  readonly filter: LedgerFilter;
  readonly maxQueryLength: number;
  readonly dateBounds: { readonly min: string; readonly max: string };
  readonly sanitizedQuery: SanitizedQueryResult;
  readonly appliedFiltersCount: number;
  readonly onUpdate: (patch: Partial<LedgerFilter>) => void;
  readonly onReset: () => void;
}

const TYPE_OPTIONS: ReadonlyArray<{ value: 'all' | TransactionType; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'income', label: 'Income' },
  { value: 'expense', label: 'Expenses' },
];

export function FilterBar({
  filter,
  maxQueryLength,
  dateBounds,
  sanitizedQuery,
  appliedFiltersCount,
  onUpdate,
  onReset,
}: FilterBarProps) {
  const rawQuery = filter.query ?? '';
  const activeType = filter.type ?? 'all';
  const showSanitizationNotice =
    sanitizedQuery.strippedControlChars || sanitizedQuery.clampedLength;

  return (
    <section className="surface-panel filter-panel" aria-labelledby="filters-heading">
      <h2 id="filters-heading" className="sr-only">
        Filter transactions
      </h2>

      <div className="filter-primary-row">
        <div className="field-group field-group--search">
          <label htmlFor="ledger-search" className="field-label">
            <span>Search ledger</span>
            <span className="num cell-muted">
              {rawQuery.length}/{maxQueryLength}
            </span>
          </label>
          <div className="search-input-wrap">
            <Search size={16} className="search-input-icon" aria-hidden="true" />
            <input
              id="ledger-search"
              type="search"
              className="input-control"
              value={rawQuery}
              maxLength={maxQueryLength + 40}
              placeholder="Merchant, category, account, note, or ID…"
              autoComplete="off"
              onChange={(event) => onUpdate({ query: event.target.value, page: 1 })}
            />
          </div>
        </div>

        <div className="field-group">
          <span className="field-label" id="type-filter-label">
            Entry type
          </span>
          <div className="segmented-control" role="group" aria-labelledby="type-filter-label">
            {TYPE_OPTIONS.map((option) => (
              <button
                key={option.value}
                type="button"
                className="segmented-btn"
                aria-pressed={activeType === option.value}
                onClick={() => onUpdate({ type: option.value, page: 1 })}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>

        <button
          type="button"
          className="btn-secondary"
          disabled={appliedFiltersCount === 0}
          onClick={onReset}
        >
          <RotateCcw size={15} aria-hidden="true" />
          Reset filters
        </button>
      </div>

      {showSanitizationNotice ? (
        <p className="sanitization-notice" role="status">
          {sanitizedQuery.strippedControlChars && sanitizedQuery.clampedLength
            ? `Search input removed control characters and clamped to ${maxQueryLength} characters.`
            : sanitizedQuery.strippedControlChars
              ? 'Search input removed unsupported control characters.'
              : `Search input clamped to ${maxQueryLength} characters.`}
        </p>
      ) : null}

      <div className="filter-secondary-row">
        <div className="field-group">
          <label htmlFor="filter-category" className="field-label">
            Category
          </label>
          <select
            id="filter-category"
            className="select-control"
            value={filter.category ?? 'all'}
            onChange={(event) =>
              onUpdate({ category: event.target.value as 'all' | LedgerCategory, page: 1 })
            }
          >
            <option value="all">All categories</option>
            {CATEGORIES.map((category) => (
              <option key={category} value={category}>
                {category}
              </option>
            ))}
          </select>
        </div>

        <div className="field-group">
          <label htmlFor="filter-account" className="field-label">
            Account
          </label>
          <select
            id="filter-account"
            className="select-control"
            value={filter.account ?? 'all'}
            onChange={(event) =>
              onUpdate({ account: event.target.value as 'all' | LedgerAccount, page: 1 })
            }
          >
            <option value="all">All accounts</option>
            {ACCOUNTS.map((account) => (
              <option key={account} value={account}>
                {account}
              </option>
            ))}
          </select>
        </div>

        <div className="field-group">
          <label htmlFor="filter-status" className="field-label">
            Status
          </label>
          <select
            id="filter-status"
            className="select-control"
            value={filter.status ?? 'all'}
            onChange={(event) =>
              onUpdate({ status: event.target.value as 'all' | TransactionStatus, page: 1 })
            }
          >
            <option value="all">All statuses</option>
            {STATUSES.map((status) => (
              <option key={status} value={status}>
                {status}
              </option>
            ))}
          </select>
        </div>

        <div className="field-group">
          <label htmlFor="filter-date-from" className="field-label">
            From date
          </label>
          <input
            id="filter-date-from"
            type="date"
            className="input-control num"
            min={dateBounds.min}
            max={filter.dateTo || dateBounds.max}
            value={filter.dateFrom ?? ''}
            onChange={(event) => onUpdate({ dateFrom: event.target.value, page: 1 })}
          />
        </div>

        <div className="field-group">
          <label htmlFor="filter-date-to" className="field-label">
            To date
          </label>
          <input
            id="filter-date-to"
            type="date"
            className="input-control num"
            min={filter.dateFrom || dateBounds.min}
            max={dateBounds.max}
            value={filter.dateTo ?? ''}
            onChange={(event) => onUpdate({ dateTo: event.target.value, page: 1 })}
          />
        </div>

        <div className="field-group">
          <label htmlFor="filter-min-amount" className="field-label">
            Min amount
          </label>
          <input
            id="filter-min-amount"
            type="number"
            inputMode="decimal"
            min="0"
            step="1"
            className="input-control num"
            placeholder="0"
            value={filter.minAmountDollars ?? ''}
            onChange={(event) => onUpdate({ minAmountDollars: event.target.value, page: 1 })}
          />
        </div>

        <div className="field-group">
          <label htmlFor="filter-max-amount" className="field-label">
            Max amount
          </label>
          <input
            id="filter-max-amount"
            type="number"
            inputMode="decimal"
            min="0"
            step="1"
            className="input-control num"
            placeholder="Any"
            value={filter.maxAmountDollars ?? ''}
            onChange={(event) => onUpdate({ maxAmountDollars: event.target.value, page: 1 })}
          />
        </div>
      </div>
    </section>
  );
}
