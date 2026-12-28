import { useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import type { LedgerTransaction } from '../data/ledgerStore';
import { formatCurrencyCents } from '../utils/format';

interface TransactionDrawerProps {
  readonly transaction: LedgerTransaction | null;
  readonly currencyCode: string;
  readonly locale: string;
  readonly onClose: () => void;
}

export function TransactionDrawer({
  transaction,
  currencyCode,
  locale,
  onClose,
}: TransactionDrawerProps) {
  const closeBtnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!transaction) return;
    closeBtnRef.current?.focus();

    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [transaction, onClose]);

  if (!transaction) {
    return null;
  }

  const signedCents =
    transaction.type === 'income' ? transaction.amountCents : -transaction.amountCents;
  const amountClass = transaction.type === 'income' ? 'kpi-value kpi-value--income' : 'kpi-value kpi-value--expense';

  return (
    <div
      className="drawer-backdrop"
      role="presentation"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <aside
        className="drawer-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="drawer-title"
      >
        <div className="drawer-header">
          <h2 id="drawer-title" className="section-title">
            Transaction Details
          </h2>
          <button
            ref={closeBtnRef}
            type="button"
            className="btn-ghost"
            aria-label="Close transaction details"
            onClick={onClose}
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <div className="drawer-body">
          <div>
            <p className="cell-muted">{transaction.merchant}</p>
            <p className={amountClass} style={{ marginTop: '0.25rem' }}>
              {formatCurrencyCents(signedCents, { signed: true, currencyCode, locale })}
            </p>
            <p className="cell-muted" style={{ marginTop: '0.35rem' }}>
              {transaction.type === 'income' ? 'Income credit' : 'Expense debit'} ·{' '}
              {transaction.status}
            </p>
          </div>

          <dl className="detail-list">
            <dt>Reference ID</dt>
            <dd className="num">{transaction.id}</dd>
            <dt>Date</dt>
            <dd className="num">{transaction.date}</dd>
            <dt>Category</dt>
            <dd>{transaction.category}</dd>
            <dt>Account</dt>
            <dd>{transaction.account}</dd>
            <dt>Status</dt>
            <dd>{transaction.status}</dd>
            <dt>Memo</dt>
            <dd>{transaction.note}</dd>
          </dl>

          <button type="button" className="btn-secondary" onClick={onClose}>
            Close details
          </button>
        </div>
      </aside>
    </div>
  );
}
