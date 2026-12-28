/**
 * High-scale in-memory personal finance ledger engine.
 * Seeds, indexes, sanitizes, filters, aggregates (exact integer cents),
 * and paginates 65,000+ transactions with measured performance.now() timings.
 */

export type TransactionType = 'income' | 'expense';
export type TransactionStatus = 'Posted' | 'Pending' | 'Reconciled';
export type SortField = 'date' | 'amount' | 'merchant' | 'category';
export type SortDirection = 'asc' | 'desc';

export const CATEGORIES = [
  'Salary',
  'Consulting',
  'Dividends',
  'Interest',
  'Housing',
  'Groceries',
  'Utilities',
  'Transport',
  'Dining',
  'Healthcare',
  'Subscriptions',
  'Travel',
  'Education',
] as const;

export type LedgerCategory = (typeof CATEGORIES)[number];

export const ACCOUNTS = [
  'Checking',
  'High-Yield Savings',
  'Credit Card',
  'Brokerage',
] as const;

export type LedgerAccount = (typeof ACCOUNTS)[number];

export const STATUSES: readonly TransactionStatus[] = ['Posted', 'Pending', 'Reconciled'];

export interface LedgerTransaction {
  readonly id: string;
  readonly date: string; // YYYY-MM-DD
  readonly merchant: string;
  readonly category: LedgerCategory;
  readonly account: LedgerAccount;
  readonly type: TransactionType;
  readonly status: TransactionStatus;
  readonly amountCents: number; // positive integer magnitude
  readonly note: string;
}

export interface LedgerFilter {
  query?: string;
  type?: 'all' | TransactionType;
  category?: 'all' | LedgerCategory;
  account?: 'all' | LedgerAccount;
  status?: 'all' | TransactionStatus;
  dateFrom?: string;
  dateTo?: string;
  minAmountDollars?: string;
  maxAmountDollars?: string;
  sortBy?: SortField;
  sortDir?: SortDirection;
  page?: number;
  pageSize?: number;
}

export interface SanitizedQueryResult {
  readonly value: string;
  readonly strippedControlChars: boolean;
  readonly clampedLength: boolean;
}

export interface CategorySummary {
  readonly category: LedgerCategory;
  readonly type: TransactionType;
  readonly totalCents: number;
  readonly count: number;
  readonly shareOfType: number;
}

export interface LedgerAggregation {
  readonly count: number;
  readonly totalIncomeCents: number;
  readonly totalExpenseCents: number;
  readonly netCents: number;
  readonly averageTransactionCents: number;
  readonly savingsRate: number;
  readonly incomeCount: number;
  readonly expenseCount: number;
  readonly categories: readonly CategorySummary[];
}

export interface LedgerQueryResult {
  readonly items: readonly LedgerTransaction[];
  readonly totalItems: number;
  readonly totalPages: number;
  readonly page: number;
  readonly pageSize: number;
  readonly startIndex: number;
  readonly endIndex: number;
  readonly aggregation: LedgerAggregation;
  readonly queryMs: number;
  readonly seedMs: number;
  readonly sanitizedQuery: SanitizedQueryResult;
  readonly appliedFiltersCount: number;
}

export interface LedgerStore {
  readonly size: number;
  readonly seedMs: number;
  readonly dateRange: { readonly min: string; readonly max: string };
  readonly maxQueryLength: number;
  readonly defaultPageSize: number;
  query: (filter?: LedgerFilter) => LedgerQueryResult;
  getById: (id: string) => LedgerTransaction | undefined;
  exportRows: (filter?: LedgerFilter, limit?: number) => readonly LedgerTransaction[];
}

const CONTROL_CHAR_REGEX = /[\u0000-\u001F\u007F-\u009F]/g;
const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Strip ASCII/C1 control characters, normalize whitespace, trim, and clamp query length.
 */
export function sanitizeQuery(raw: string | undefined, maxLength: number): SanitizedQueryResult {
  const safeMax = Math.max(1, Math.floor(maxLength));
  if (!raw) {
    return { value: '', strippedControlChars: false, clampedLength: false };
  }

  const withoutControls = raw.replace(CONTROL_CHAR_REGEX, ' ');
  const strippedControlChars = withoutControls !== raw;
  const normalized = withoutControls.replace(/\s+/g, ' ').trim();
  const clampedLength = normalized.length > safeMax;
  const value = clampedLength ? normalized.slice(0, safeMax).trimEnd() : normalized;

  return { value, strippedControlChars, clampedLength };
}

function parseDateFilterToEpochDay(raw: string | undefined): number | null {
  if (!raw || !ISO_DATE_REGEX.test(raw.trim())) {
    return null;
  }
  const [year, month, day] = raw.trim().split('-').map(Number);
  const utc = Date.UTC(year, month - 1, day);
  if (!Number.isFinite(utc)) {
    return null;
  }
  return Math.floor(utc / 86_400_000);
}

function parseDollarsToCents(raw: string | undefined): number | null {
  if (!raw || raw.trim() === '') {
    return null;
  }
  const cleaned = raw.replace(/[$,\s]/g, '');
  const numeric = Number(cleaned);
  if (!Number.isFinite(numeric) || numeric < 0) {
    return null;
  }
  return Math.round(numeric * 100);
}

function epochDayToIsoDate(day: number): string {
  const date = new Date(day * 86_400_000);
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Deterministic PRNG (Mulberry32) so tests and timings are reproducible. */
function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state += 0x6d2b79f5;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

interface CategorySpec {
  readonly name: LedgerCategory;
  readonly type: TransactionType;
  readonly weight: number;
  readonly minCents: number;
  readonly maxCents: number;
  readonly merchants: readonly string[];
  readonly notes: readonly string[];
}

const CATEGORY_SPECS: readonly CategorySpec[] = [
  {
    name: 'Salary',
    type: 'income',
    weight: 4,
    minCents: 240_000,
    maxCents: 520_000,
    merchants: ['Northwind Payroll', 'Meridian Systems Payroll', 'Harbor Health Payroll'],
    notes: ['Bi-weekly direct deposit', 'Scheduled payroll credit', 'Net compensation deposit'],
  },
  {
    name: 'Consulting',
    type: 'income',
    weight: 2,
    minCents: 45_000,
    maxCents: 220_000,
    merchants: ['Redwood Advisory', 'Alder Design Co.', 'Beacon Analytics'],
    notes: ['Advisory retainer invoice', 'UI architecture sprint', 'Accessibility audit fee'],
  },
  {
    name: 'Dividends',
    type: 'income',
    weight: 2,
    minCents: 3_200,
    maxCents: 42_000,
    merchants: ['Vanguard Total Index', 'Fidelity Treasury Fund', 'Schwab Dividend ETF'],
    notes: ['Quarterly distribution', 'Reinvested equity yield', 'Cash dividend payout'],
  },
  {
    name: 'Interest',
    type: 'income',
    weight: 2,
    minCents: 1_100,
    maxCents: 14_500,
    merchants: ['Ally Savings Interest', 'Marcus Yield Credit', 'Treasury Direct Coupon'],
    notes: ['Monthly APY interest', 'Savings account yield', 'Cash reserve interest'],
  },
  {
    name: 'Housing',
    type: 'expense',
    weight: 5,
    minCents: 95_000,
    maxCents: 245_000,
    merchants: ['Parkview Apartments', 'Oakridge Property Mgmt', 'First Home Mortgage'],
    notes: ['Monthly lease payment', 'HOA and maintenance', 'Escrow and principal'],
  },
  {
    name: 'Groceries',
    type: 'expense',
    weight: 18,
    minCents: 1_800,
    maxCents: 22_500,
    merchants: ['Trader Joes', 'Whole Foods Market', 'Costco Wholesale', 'Safeway Fresh', 'Aldi Market'],
    notes: ['Weekly household pantry', 'Produce and staples', 'Bulk essentials restock'],
  },
  {
    name: 'Utilities',
    type: 'expense',
    weight: 8,
    minCents: 3_400,
    maxCents: 24_000,
    merchants: ['Pacific Electric', 'Metro Water Utility', 'FiberNet Broadband', 'ClearGas Energy'],
    notes: ['Monthly service bill', 'Autopay utility statement', 'Fiber internet plan'],
  },
  {
    name: 'Transport',
    type: 'expense',
    weight: 13,
    minCents: 650,
    maxCents: 14_000,
    merchants: ['City Transit Pass', 'Shell Station', 'Lyft Ride', 'Metro Parking', 'Chevron Fuel'],
    notes: ['Commuter rail reload', 'Fuel refill', 'Airport transit ride'],
  },
  {
    name: 'Dining',
    type: 'expense',
    weight: 17,
    minCents: 950,
    maxCents: 16_500,
    merchants: ['Blue Bottle Coffee', 'Noodle House', 'Harbor Bistro', 'Corner Bakery', 'Verde Kitchen'],
    notes: ['Weekday lunch', 'Morning espresso', 'Dinner with friends'],
  },
  {
    name: 'Healthcare',
    type: 'expense',
    weight: 6,
    minCents: 2_200,
    maxCents: 46_000,
    merchants: ['City Dental Group', 'CVS Pharmacy', 'Harbor Clinic', 'ClearVision Optical'],
    notes: ['Prescription copay', 'Preventive checkup', 'Annual vision exam'],
  },
  {
    name: 'Subscriptions',
    type: 'expense',
    weight: 11,
    minCents: 699,
    maxCents: 5_900,
    merchants: ['Cloud Storage Plan', 'Streaming Bundle', 'News Digital', 'Fitness Club', 'Music Plus'],
    notes: ['Recurring monthly charge', 'Annual plan installment', 'Membership renewal'],
  },
  {
    name: 'Travel',
    type: 'expense',
    weight: 5,
    minCents: 12_000,
    maxCents: 115_000,
    merchants: ['Alaska Airlines', 'Marriott Courtyard', 'Amtrak Rail', 'National Car Rental'],
    notes: ['Regional flight booking', 'Weekend lodging', 'Rail fare reservation'],
  },
  {
    name: 'Education',
    type: 'expense',
    weight: 7,
    minCents: 1_900,
    maxCents: 38_000,
    merchants: ['Technical Bookshelf', 'Workshop Academy', 'University Extension', 'Local Library Fee'],
    notes: ['Course tuition deposit', 'Reference handbook', 'Design systems seminar'],
  },
];

const CATEGORY_TO_ID = new Map<LedgerCategory, number>();
CATEGORIES.forEach((category, idx) => CATEGORY_TO_ID.set(category, idx));

const ACCOUNT_TO_ID = new Map<LedgerAccount, number>();
ACCOUNTS.forEach((account, idx) => ACCOUNT_TO_ID.set(account, idx));

const STATUS_TO_ID = new Map<TransactionStatus, number>();
STATUSES.forEach((status, idx) => STATUS_TO_ID.set(status, idx));

const CATEGORY_TYPE_MAP: TransactionType[] = CATEGORY_SPECS.map((spec) => spec.type);

const WEIGHTED_SPEC_LOOKUP: number[] = [];
CATEGORY_SPECS.forEach((spec, idx) => {
  for (let i = 0; i < spec.weight; i += 1) {
    WEIGHTED_SPEC_LOOKUP.push(idx);
  }
});

const EPOCH_DAY_START = Math.floor(Date.UTC(2025, 0, 1) / 86_400_000);
const EPOCH_DAY_SPAN = 727; // 2025-01-01 through 2026-12-28

function nowMs(): number {
  return typeof performance !== 'undefined' && typeof performance.now === 'function'
    ? performance.now()
    : Date.now();
}

export interface CreateLedgerStoreOptions {
  readonly datasetSize: number;
  readonly defaultPageSize: number;
  readonly maxQueryLength: number;
  readonly seed?: number;
}

export function createLedgerStore(options: CreateLedgerStoreOptions): LedgerStore {
  const startSeed = nowMs();
  const count = Math.max(1, Math.floor(options.datasetSize));
  const defaultPageSize = Math.max(1, Math.floor(options.defaultPageSize));
  const maxQueryLength = Math.max(1, Math.floor(options.maxQueryLength));
  const rand = mulberry32(options.seed ?? 0x20261228);

  // Parallel typed arrays keep memory compact and filtering cache-friendly.
  const epochDays = new Int32Array(count);
  const amountCentsArr = new Int32Array(count);
  const categoryIds = new Uint8Array(count);
  const accountIds = new Uint8Array(count);
  const statusIds = new Uint8Array(count);
  const isIncomeArr = new Uint8Array(count); // 1 = income, 0 = expense

  const ids = new Array<string>(count);
  const dateStrings = new Array<string>(count);
  const merchants = new Array<string>(count);
  const merchantSortKeys = new Array<string>(count);
  const notes = new Array<string>(count);
  const searchIndex = new Array<string>(count);
  const idToIndex = new Map<string, number>();

  // Cache formatted ISO date strings for the 727-day window.
  const isoDayCache = new Array<string>(EPOCH_DAY_SPAN);
  for (let offset = 0; offset < EPOCH_DAY_SPAN; offset += 1) {
    isoDayCache[offset] = epochDayToIsoDate(EPOCH_DAY_START + offset);
  }

  let minDay = Number.MAX_SAFE_INTEGER;
  let maxDay = Number.MIN_SAFE_INTEGER;

  for (let i = 0; i < count; i += 1) {
    const specIdx = WEIGHTED_SPEC_LOOKUP[Math.floor(rand() * WEIGHTED_SPEC_LOOKUP.length)];
    const spec = CATEGORY_SPECS[specIdx];
    const dayOffset = Math.floor(rand() * EPOCH_DAY_SPAN);
    const epochDay = EPOCH_DAY_START + dayOffset;
    if (epochDay < minDay) minDay = epochDay;
    if (epochDay > maxDay) maxDay = epochDay;

    const amount = Math.floor(spec.minCents + rand() * (spec.maxCents - spec.minCents + 1));
    const merchant = spec.merchants[Math.floor(rand() * spec.merchants.length)];
    const note = spec.notes[Math.floor(rand() * spec.notes.length)];

    let accountIdx: number;
    if (spec.type === 'income') {
      accountIdx = spec.name === 'Dividends' ? 3 : spec.name === 'Interest' ? 1 : 0;
    } else {
      accountIdx = spec.name === 'Housing' || spec.name === 'Utilities'
        ? 0
        : Math.floor(rand() * 3) === 0
          ? 0
          : 2;
    }

    const statusRoll = rand();
    const statusIdx = statusRoll < 0.72 ? 0 : statusRoll < 0.88 ? 2 : 1; // Posted, Reconciled, Pending
    const id = `TXN-${String(i + 1).padStart(6, '0')}`;
    const dateStr = isoDayCache[dayOffset];

    epochDays[i] = epochDay;
    amountCentsArr[i] = amount;
    categoryIds[i] = specIdx;
    accountIds[i] = accountIdx;
    statusIds[i] = statusIdx;
    isIncomeArr[i] = spec.type === 'income' ? 1 : 0;

    ids[i] = id;
    dateStrings[i] = dateStr;
    merchants[i] = merchant;
    merchantSortKeys[i] = merchant.toLowerCase();
    notes[i] = note;
    searchIndex[i] = `${id} ${merchant} ${spec.name} ${ACCOUNTS[accountIdx]} ${STATUSES[statusIdx]} ${note}`.toLowerCase();
    idToIndex.set(id, i);
  }

  // Pre-sort indices by date descending (default view skips sorting completely).
  const defaultOrder = new Int32Array(count);
  for (let i = 0; i < count; i += 1) {
    defaultOrder[i] = i;
  }
  defaultOrder.sort((a, b) => epochDays[b] - epochDays[a] || b - a);

  const seedMs = nowMs() - startSeed;

  function materialize(index: number): LedgerTransaction {
    return {
      id: ids[index],
      date: dateStrings[index],
      merchant: merchants[index],
      category: CATEGORIES[categoryIds[index]],
      account: ACCOUNTS[accountIds[index]],
      type: isIncomeArr[index] === 1 ? 'income' : 'expense',
      status: STATUSES[statusIds[index]],
      amountCents: amountCentsArr[index],
      note: notes[index],
    };
  }

  function runFilterAndAggregate(filter: LedgerFilter = {}) {
    const startQuery = nowMs();
    const sanitizedQuery = sanitizeQuery(filter.query, maxQueryLength);
    const needle = sanitizedQuery.value.toLowerCase();
    const typeFilter = filter.type ?? 'all';
    const categoryId =
      filter.category && filter.category !== 'all'
        ? (CATEGORY_TO_ID.get(filter.category) ?? -1)
        : -1;
    const accountId =
      filter.account && filter.account !== 'all'
        ? (ACCOUNT_TO_ID.get(filter.account) ?? -1)
        : -1;
    const statusId =
      filter.status && filter.status !== 'all'
        ? (STATUS_TO_ID.get(filter.status) ?? -1)
        : -1;

    const minDayFilter = parseDateFilterToEpochDay(filter.dateFrom);
    const maxDayFilter = parseDateFilterToEpochDay(filter.dateTo);
    const minAmountCents = parseDollarsToCents(filter.minAmountDollars);
    const maxAmountCents = parseDollarsToCents(filter.maxAmountDollars);

    let appliedFiltersCount = 0;
    if (needle !== '') appliedFiltersCount += 1;
    if (typeFilter !== 'all') appliedFiltersCount += 1;
    if (categoryId !== -1) appliedFiltersCount += 1;
    if (accountId !== -1) appliedFiltersCount += 1;
    if (statusId !== -1) appliedFiltersCount += 1;
    if (minDayFilter !== null) appliedFiltersCount += 1;
    if (maxDayFilter !== null) appliedFiltersCount += 1;
    if (minAmountCents !== null) appliedFiltersCount += 1;
    if (maxAmountCents !== null) appliedFiltersCount += 1;

    const matched: number[] = [];
    let totalIncomeCents = 0;
    let totalExpenseCents = 0;
    let incomeCount = 0;
    let expenseCount = 0;
    const categoryTotals = new Float64Array(CATEGORIES.length);
    const categoryCounts = new Int32Array(CATEGORIES.length);

    const hasTypeFilter = typeFilter !== 'all';
    const wantIncome = typeFilter === 'income' ? 1 : 0;

    for (let p = 0; p < count; p += 1) {
      const idx = defaultOrder[p];

      if (hasTypeFilter && isIncomeArr[idx] !== wantIncome) continue;
      if (categoryId !== -1 && categoryIds[idx] !== categoryId) continue;
      if (accountId !== -1 && accountIds[idx] !== accountId) continue;
      if (statusId !== -1 && statusIds[idx] !== statusId) continue;

      const day = epochDays[idx];
      if (minDayFilter !== null && day < minDayFilter) continue;
      if (maxDayFilter !== null && day > maxDayFilter) continue;

      const amt = amountCentsArr[idx];
      if (minAmountCents !== null && amt < minAmountCents) continue;
      if (maxAmountCents !== null && amt > maxAmountCents) continue;

      if (needle !== '' && !searchIndex[idx].includes(needle)) continue;

      matched.push(idx);
      const cat = categoryIds[idx];
      categoryTotals[cat] += amt;
      categoryCounts[cat] += 1;

      if (isIncomeArr[idx] === 1) {
        totalIncomeCents += amt;
        incomeCount += 1;
      } else {
        totalExpenseCents += amt;
        expenseCount += 1;
      }
    }

    const sortBy: SortField = filter.sortBy ?? 'date';
    const sortDir: SortDirection = filter.sortDir ?? 'desc';
    const dirMul = sortDir === 'asc' ? 1 : -1;

    // `matched` is already ordered by date desc because we traversed `defaultOrder`.
    if (sortBy === 'date' && sortDir === 'asc') {
      matched.reverse();
    } else if (sortBy === 'amount') {
      matched.sort((a, b) => (amountCentsArr[a] - amountCentsArr[b]) * dirMul || b - a);
    } else if (sortBy === 'merchant') {
      matched.sort((a, b) => {
        const ma = merchantSortKeys[a];
        const mb = merchantSortKeys[b];
        if (ma < mb) return -1 * dirMul;
        if (ma > mb) return 1 * dirMul;
        return epochDays[b] - epochDays[a];
      });
    } else if (sortBy === 'category') {
      matched.sort((a, b) => {
        const ca = CATEGORIES[categoryIds[a]];
        const cb = CATEGORIES[categoryIds[b]];
        if (ca < cb) return -1 * dirMul;
        if (ca > cb) return 1 * dirMul;
        return epochDays[b] - epochDays[a];
      });
    }

    const totalItems = matched.length;
    const rawPageSize = filter.pageSize ?? defaultPageSize;
    const pageSize = Math.max(1, Math.min(250, Math.floor(rawPageSize)));
    const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
    const requestedPage = Number.isFinite(filter.page) ? Math.floor(filter.page as number) : 1;
    const page = Math.min(totalPages, Math.max(1, requestedPage));

    const startOffset = (page - 1) * pageSize;
    const endOffset = Math.min(totalItems, startOffset + pageSize);
    const items = new Array<LedgerTransaction>(Math.max(0, endOffset - startOffset));
    for (let i = startOffset; i < endOffset; i += 1) {
      items[i - startOffset] = materialize(matched[i]);
    }

    const categories: CategorySummary[] = [];
    for (let c = 0; c < CATEGORIES.length; c += 1) {
      if (categoryCounts[c] === 0) continue;
      const type = CATEGORY_TYPE_MAP[c];
      const denom = type === 'income' ? totalIncomeCents : totalExpenseCents;
      categories.push({
        category: CATEGORIES[c],
        type,
        totalCents: Math.round(categoryTotals[c]),
        count: categoryCounts[c],
        shareOfType: denom > 0 ? categoryTotals[c] / denom : 0,
      });
    }
    categories.sort((a, b) => b.totalCents - a.totalCents);

    const netCents = totalIncomeCents - totalExpenseCents;
    const averageTransactionCents =
      totalItems > 0 ? Math.round((totalIncomeCents + totalExpenseCents) / totalItems) : 0;
    const savingsRate = totalIncomeCents > 0 ? netCents / totalIncomeCents : 0;

    const queryMs = nowMs() - startQuery;

    return {
      matched,
      result: {
        items,
        totalItems,
        totalPages,
        page,
        pageSize,
        startIndex: totalItems === 0 ? 0 : startOffset + 1,
        endIndex: totalItems === 0 ? 0 : endOffset,
        aggregation: {
          count: totalItems,
          totalIncomeCents,
          totalExpenseCents,
          netCents,
          averageTransactionCents,
          savingsRate,
          incomeCount,
          expenseCount,
          categories,
        },
        queryMs,
        seedMs,
        sanitizedQuery,
        appliedFiltersCount,
      } satisfies LedgerQueryResult,
    };
  }

  return {
    size: count,
    seedMs,
    dateRange: {
      min: epochDayToIsoDate(minDay),
      max: epochDayToIsoDate(maxDay),
    },
    maxQueryLength,
    defaultPageSize,
    query: (filter) => runFilterAndAggregate(filter).result,
    getById: (id) => {
      const idx = idToIndex.get(id);
      return idx === undefined ? undefined : materialize(idx);
    },
    exportRows: (filter, limit = 5_000) => {
      const { matched } = runFilterAndAggregate(filter);
      const safeLimit = Math.max(0, Math.min(matched.length, Math.floor(limit)));
      const rows = new Array<LedgerTransaction>(safeLimit);
      for (let i = 0; i < safeLimit; i += 1) {
        rows[i] = materialize(matched[i]);
      }
      return rows;
    },
  };
}
