# Clearline Ledger — Personal Finance Tracker

A high-scale, semantic HTML5 & responsive CSS personal finance tracker built with React 19, TypeScript, and Vite. It deterministically seeds, indexes, sanitizes, filters, aggregates, and paginates **65,000 ledger transactions** directly in the browser with measured `performance.now()` budgets.

## Quick Start

Run typechecking, Vitest (unit, edge-case, and timing-budget tests), production build, and preview in one command:

```bash
./run.sh
```

To verify without launching the interactive preview server:

```bash
./run.sh --skip-preview
```

Individual commands:

```bash
npm run dev      # Start Vite dev server
npm run lint     # TypeScript check (tsc --noEmit)
npm test         # Run Vitest test suite and timing budgets
npm run build    # Production Vite build
npm run preview  # Preview production build
```

## Externalized Configuration

Dataset size, pagination size, query length limits, and timing budgets are externalized in `.env.development` and `.env.production`, then parsed, validated, and clamped in `src/config/env.ts` (`resolveConfig` / `APP_CONFIG`):

| Variable | `.env.development` | `.env.production` | Purpose |
| --- | --- | --- | --- |
| `VITE_APP_NAME` | `Clearline Ledger` | `Clearline Ledger` | Brand wordmark |
| `VITE_CURRENCY_CODE` | `USD` | `USD` | ISO-4217 currency formatting code |
| `VITE_LOCALE` | `en-US` | `en-US` | `Intl.NumberFormat` locale |
| `VITE_DATASET_SIZE` | `65000` | `65000` | Seeded ledger row count |
| `VITE_PAGE_SIZE` | `50` | `50` | Default rows per page |
| `VITE_MAX_QUERY_LENGTH` | `120` | `120` | Sanitized search query cap |
| `VITE_SEED_BUDGET_MS` | `2000` | `1500` | Max allowed `seedMs` budget |
| `VITE_QUERY_BUDGET_MS` | `200` | `150` | Max allowed `queryMs` budget |

Malformed or out-of-range values fall back to safe defaults or clamped bounds defined in `CONFIG_LIMITS`.

## Measured Performance Timings (65,000 Rows)

Measured with `performance.now()` via `npm test` (Vitest 5.1.2, Node.js):

| Operation | Measured Time | Production Budget | Headroom |
| --- | --- | --- | --- |
| Seed & index 65,000 rows (`seedMs`) | **256.22 ms** | 1,500 ms | ~5.9× faster |
| Default unfiltered query + aggregate | **16.05 ms** | 150 ms | ~9.3× faster |
| Multi-criteria filtered query (363 matches) | **5.99 ms** | 150 ms | ~25.0× faster |
| Sort all 65,000 rows by amount (asc) | **55.08 ms** | 150 ms | ~2.7× faster |
| Sort all 65,000 rows by merchant (desc) | **52.55 ms** | 150 ms | ~2.9× faster |

## Architecture & Design Notes

- **Semantic HTML5 landmarks**: Accessible `.skip-link`, single-row three-zone `<header>` (`brand` / `nav` / primary CTA), `<main>`, `<section>` landmarks (`aria-labelledby`), `<article>` KPI cards, semantic `<table>` with `<caption>`, `<th scope="col" aria-sort="...">`, pagination `<nav aria-label="Ledger pagination">`, slide-over `<aside role="dialog" aria-modal="true">`, and `<footer>`.
- **Design tokens (`src/styles/tokens.css`)**: Cool-slate 60-30-10 color palette with WCAG AA contrast (`>= 4.5:1`), fluid typography using `clamp()`, spacing scale, single-elevation surfaces, and compositor-only transition durations (`<= 180ms`).
- **Responsive layout (`src/styles/layout.css`)**: CSS Grid for KPI cards, category breakdowns, and multi-column filters; Flexbox for header, toolbars, intro, and pagination; strict `font-variant-numeric: tabular-nums lining-nums` on monetary values, IDs, dates, and counters; mobile breakpoints at `1024px`, `768px`, and `480px` with `>= 44px` mobile touch targets and `prefers-reduced-motion: reduce`.
- **Integer-cent ledger math (`src/data/ledgerStore.ts`)**: Stores amounts as positive integer cents in an `Int32Array` paired with `Uint8Array` category/account/status/type columns, eliminating IEEE-754 floating-point drift so `totalIncomeCents - totalExpenseCents === netCents` holds exactly across all 65,000 records.
- **Pre-sorted default index**: `defaultOrder` (`Int32Array`) is pre-sorted by date descending during seed so default unfiltered views skip sorting altogether. Category breakdowns render with compositor-only `transform: scaleX(...)` bars and act as interactive cross-filters.
- **No static pill clutter or color-only state**: Metadata uses unboxed typography with `·` separators, and income/expense values pair semantic color with explicit `+`/`−` signs and text labels.

## Security Check

- **No secrets in `VITE_*` env**: Verified automatically by Vitest (`src/__tests__/ledgerAndLayout.test.ts`). `.env.development` and `.env.production` contain only public display and performance-budget configuration — no API keys, tokens, passwords, or private keys.
- **XSS-safe rendering**: React JSX text escaping is used throughout. Automated tests assert that zero source files contain `dangerouslySetInnerHTML`, `innerHTML`, or `eval(`, and SSR rendering tests confirm hostile payloads (`<img src=x onerror=alert(1)>`, `<script>alert("xss")</script>`) render escaped as literal text.
- **Input sanitization**: `sanitizeQuery` strips ASCII and C1 control characters (`U+0000–U+001F`, `U+007F–U+009F`), normalizes/trims whitespace, and clamps length to `VITE_MAX_QUERY_LENGTH`, displaying an inline status notice when input is altered.
- **CSV formula injection protection**: `sanitizeCsvCell` prefixes dangerous leading characters (`=`, `+`, `-`, `@`, `\t`, `\r`) with an apostrophe and escapes quotes on all text columns, while the numeric `Amount` column is strictly formatted from finite integer cents as `0.00`/`-0.00` without formula interpretation risk. Export caps at 5,000 rows and revokes generated Blob URLs promptly.
- **Safe error handling**: Store initialization and query execution are wrapped in `try/catch` with user-friendly fallback states, and a React `ErrorBoundary` isolates unexpected rendering failures without exposing raw stack traces.

## Trade-Offs Report

1. **Client-side typed arrays vs. virtualized remote API**: Holding 65,000 rows in parallel typed arrays keeps memory compact (~15–20 MB) and delivers single-digit-millisecond filtered queries without backend latency. Trade-off: initial seed takes ~256 ms on cold load and data resets on reload (deterministic seed, no persistence server).
2. **Pre-allocated lowercase `searchIndex` vs. inverted trigram index**: Linear substring scans over 65,000 cached lowercase strings complete in ~6–16 ms with minimal code complexity and zero index rebuild bugs. An inverted index would accelerate very large datasets (500k+) at the cost of significantly higher memory and seed time.
3. **Pagination vs. infinite scroll / row virtualization**: Explicit pagination keeps DOM node count tiny (25–100 rows), guarantees predictable keyboard/screen-reader navigation, and supports direct page jumping without scroll-position glitches.
4. **CSV export cap (5,000 rows)**: Prevents tab memory spikes and browser download stalls when exporting unfiltered views; users can narrow filters to export any targeted slice cleanly.
5. **CSS stylesheets alongside Tailwind v4**: Semantic layout and token sheets (`src/styles/tokens.css`, `src/styles/layout.css`) enforce explicit landmark styling and fluid tokens cleanly while wrapping base resets inside `@layer base` to prevent cascade conflicts with Tailwind utilities.

## Continuous Integration

`.github/workflows/ci.yml` runs on every `push` and `pull_request` using Node.js 22 with npm caching (`cache: 'npm'`), executing `npm ci`, `npm run lint`, `npm test`, and `npm run build`.
