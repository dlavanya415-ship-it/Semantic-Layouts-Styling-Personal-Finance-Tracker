import type { CategorySummary, LedgerCategory } from '../data/ledgerStore';
import { formatCurrencyCents, formatInteger, formatPercent } from '../utils/format';

interface CategoryBreakdownProps {
  readonly categories: readonly CategorySummary[];
  readonly selectedCategory: 'all' | LedgerCategory;
  readonly onSelectCategory: (category: 'all' | LedgerCategory) => void;
  readonly currencyCode: string;
  readonly locale: string;
}

export function CategoryBreakdown({
  categories,
  selectedCategory,
  onSelectCategory,
  currencyCode,
  locale,
}: CategoryBreakdownProps) {
  const topCategories = categories.slice(0, 8);

  return (
    <section
      id="categories"
      className="surface-panel breakdown-panel"
      aria-labelledby="categories-heading"
    >
      <div className="section-heading-row">
        <h2 id="categories-heading" className="section-title">
          Category Breakdown
        </h2>
        <p className="section-meta">
          {selectedCategory === 'all'
            ? 'Select a category to filter the ledger'
            : `Filtered to ${selectedCategory}`}
        </p>
      </div>

      {topCategories.length === 0 ? (
        <p className="cell-muted">No category activity matches the current filters.</p>
      ) : (
        <div className="breakdown-grid">
          {topCategories.map((item) => {
            const isSelected = selectedCategory === item.category;
            const scale = Math.max(0.02, Math.min(1, item.shareOfType));
            const barClass =
              item.type === 'income'
                ? 'breakdown-fill breakdown-fill--income'
                : 'breakdown-fill breakdown-fill--expense';

            return (
              <button
                key={item.category}
                type="button"
                className="breakdown-row"
                aria-pressed={isSelected}
                onClick={() => onSelectCategory(isSelected ? 'all' : item.category)}
              >
                <span className="breakdown-row-header">
                  <span className="breakdown-name">
                    {item.category}
                    <span className="cell-muted"> · {item.type === 'income' ? 'Income' : 'Expense'}</span>
                  </span>
                  <span className="breakdown-values num">
                    <span>{formatCurrencyCents(item.totalCents, { currencyCode, locale })}</span>
                    <span aria-hidden="true">·</span>
                    <span>{formatPercent(item.shareOfType)}</span>
                  </span>
                </span>
                <span className="breakdown-track" aria-hidden="true">
                  <span className={barClass} style={{ transform: `scaleX(${scale})` }} />
                </span>
                <span className="sr-only">
                  {formatInteger(item.count, locale)} transactions in {item.category}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}
