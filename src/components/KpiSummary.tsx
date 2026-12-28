import type { LedgerAggregation } from '../data/ledgerStore';
import { formatCurrencyCents, formatInteger, formatPercent } from '../utils/format';

interface KpiSummaryProps {
  readonly aggregation: LedgerAggregation;
  readonly totalDatasetSize: number;
  readonly currencyCode: string;
  readonly locale: string;
}

export function KpiSummary({
  aggregation,
  totalDatasetSize,
  currencyCode,
  locale,
}: KpiSummaryProps) {
  const netToneClass =
    aggregation.netCents > 0
      ? 'kpi-value kpi-value--income'
      : aggregation.netCents < 0
        ? 'kpi-value kpi-value--expense'
        : 'kpi-value';

  const netLabel =
    aggregation.netCents > 0 ? 'Surplus' : aggregation.netCents < 0 ? 'Deficit' : 'Balanced';

  return (
    <section id="overview" aria-labelledby="overview-heading">
      <h2 id="overview-heading" className="sr-only">
        Financial summary
      </h2>
      <div className="kpi-grid">
        <article className="kpi-card">
          <p className="kpi-label">Net Cash Flow</p>
          <p className={netToneClass}>
            {formatCurrencyCents(aggregation.netCents, { signed: true, currencyCode, locale })}
          </p>
          <p className="kpi-note">
            <span>{netLabel}</span>
            <span aria-hidden="true">·</span>
            <span>{formatPercent(aggregation.savingsRate)} savings rate</span>
          </p>
        </article>

        <article className="kpi-card">
          <p className="kpi-label">Total Income</p>
          <p className="kpi-value kpi-value--income">
            {formatCurrencyCents(aggregation.totalIncomeCents, { currencyCode, locale })}
          </p>
          <p className="kpi-note">
            <span>{formatInteger(aggregation.incomeCount, locale)} credits</span>
          </p>
        </article>

        <article className="kpi-card">
          <p className="kpi-label">Total Expenses</p>
          <p className="kpi-value kpi-value--expense">
            {formatCurrencyCents(aggregation.totalExpenseCents, { currencyCode, locale })}
          </p>
          <p className="kpi-note">
            <span>{formatInteger(aggregation.expenseCount, locale)} debits</span>
          </p>
        </article>

        <article className="kpi-card">
          <p className="kpi-label">Matching Transactions</p>
          <p className="kpi-value">{formatInteger(aggregation.count, locale)}</p>
          <p className="kpi-note">
            <span>of {formatInteger(totalDatasetSize, locale)}</span>
            <span aria-hidden="true">·</span>
            <span>
              Avg {formatCurrencyCents(aggregation.averageTransactionCents, { currencyCode, locale })}
            </span>
          </p>
        </article>
      </div>
    </section>
  );
}
