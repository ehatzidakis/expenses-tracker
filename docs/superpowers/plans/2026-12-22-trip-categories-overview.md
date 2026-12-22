# Trip Categories in Overview Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Each trip keeps running per-category totals, and Overview › All time can switch its categories list between monthly and trip categories (by category or by year), with trips counted in the year and month they start.

**Architecture:** Every save that already increments a linked adjustment's `amount` also increments `categoryTotals.<category>` in the same batch, through one pure helper. Overview sums trips' `categoryTotals` on the device from the adjustments query it already loads. A new `TripCategoriesComponent` sits beside `CategoryBreakdownComponent` and `AllTimeViewComponent` swaps between them with a shared heading switch. A one-off data-fix script backfills existing adjustments.

**Tech Stack:** Angular (signals, standalone components), TanStack Angular Query, Firebase Firestore (web SDK; `firebase/firestore/lite` in scripts), Vitest via `ng test`, `node:test` for scripts.

**Spec:** `docs/superpowers/specs/2026-12-22-trip-categories-overview-design.md`

## Global Constraints

- Branch: `trip-categories` (already created from `main`; the spec is committed there).
- Never delete commented-out code, even when touching nearby lines.
- No new Firestore collection and no rules change. The new field is `categoryTotals` on `adjustments` docs.
- Trips (`isTrip`) are placed by **`startDate`** everywhere (year and month). Non-trip adjustments stay on **`endDate`**.
- Only `isTrip` adjustments feed trip categories. Grouped one-offs get `categoryTotals` written but are never shown.
- The monthly side of Overview is unchanged apart from the start-date rule.
- Trip categories have no budget, pace, or What if.
- Trip sort options: `default`, `spent-desc`, `spent-asc` only. Remembered under localStorage key `tripCategorySort`; the monthly key `categorySort` is never touched by the trips side.
- Copy: headings "Monthly categories" / "Months" / "Trip categories" / "Years"; toggles "Category | Month" (monthly) and "Category | Year" (trips); trip category status "N% of trips"; meta "N trip" / "N trips".
- Running tests: from PowerShell, `Set-Location 'C:\Users\ehatzidakis\Test\expenses-tracker'` first (uppercase `C:`), else Vitest can't find its runner. `npm test` rewrites `src/environments/version.ts`: `git checkout -- src/environments/version.ts` afterwards. Single files: `npx ng test --watch=false --include=<path>`.
- Commit messages end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. **Category-only edit of a trip transaction** (same amount, new category): today's code skips the adjustment update when the amount delta is 0. Expected: the old category goes down, the new one goes up. Pinned in Task 1 (`linkedTotalsDelta` test and the `updateTransaction` wiring test).
2. **A trip spanning New Year** (28 Dec → 3 Jan): expected to count in the start year in "Review by year", in the trips Year view, and under December in the Month grouping. Pinned in Tasks 2 and 3.
3. **Trips without `categoryTotals`** (before the backfill, or on a grouped one-off): expected to count as zero per category without throwing; the Year view still uses `amount`. Pinned in Task 3.
4. **A remembered budget sort** (`over-desc` in `categorySort`) when switching to trips: expected Default on the trips side, and `categorySort` unchanged. Pinned in Task 5.
5. **Float drift from increments** (e.g. 0.1 + 0.2): expected totals shown to the cent and categories whose total rounds to 0 treated as quiet. Pinned in Task 3.

---

### Task 1: Category totals on every linked save

**Files:**
- Create: `src/app/services/linked-totals.ts`
- Create: `src/app/services/linked-totals.spec.ts`
- Create: `src/app/services/transaction-service.linked.spec.ts`
- Modify: `src/app/services/transaction-service.ts` (`createTransaction`, `updateTransaction`, `deleteTransaction`)
- Modify: `src/app/models/adjustments.model.ts`, `src/app/services/adjustment-service.ts` (`mapAdjustment`)

**Interfaces:**
- Produces: `interface LinkedEntry { category: string; amount: number }`
- Produces: `linkedTotalsDelta(removed: LinkedEntry | null, added: LinkedEntry | null): Record<string, number>`. Keys are `'amount'` and `'categoryTotals.<category>'`; values are net deltas; entries whose net is within 0.005 of zero are dropped.
- Produces: `Adjustment.categoryTotals?: Record<string, number>` (mapped to `{}` when missing or not an object; non-numeric values become 0).

- [ ] **Step 1: Write the failing helper tests** in `linked-totals.spec.ts`

```ts
expect(linkedTotalsDelta(null, { category: 'Food', amount: 12.5 }))
  .toEqual({ amount: 12.5, 'categoryTotals.Food': 12.5 });
expect(linkedTotalsDelta({ category: 'Food', amount: 10 }, null))
  .toEqual({ amount: -10, 'categoryTotals.Food': -10 });
// amount change, same category: one net entry per key
expect(linkedTotalsDelta({ category: 'Food', amount: 10 }, { category: 'Food', amount: 12 }))
  .toEqual({ amount: 2, 'categoryTotals.Food': 2 });
// category-only change: amount drops out, both categories move
expect(linkedTotalsDelta({ category: 'Food', amount: 10 }, { category: 'Plane Tickets', amount: 10 }))
  .toEqual({ 'categoryTotals.Food': -10, 'categoryTotals.Plane Tickets': 10 });
// nothing changed
expect(linkedTotalsDelta({ category: 'Food', amount: 10 }, { category: 'Food', amount: 10 })).toEqual({});
```

- [ ] **Step 2: Run, expect FAIL** (module not found): `npx ng test --watch=false --include=src/app/services/linked-totals.spec.ts`

- [ ] **Step 3: Implement `linkedTotalsDelta`** in `linked-totals.ts`. Dotted string keys are safe for names with spaces (Firestore only rejects `~*/[]` in dotted paths).

- [ ] **Step 4: Run, expect PASS.**

- [ ] **Step 5: Write the failing wiring tests** in `transaction-service.linked.spec.ts`. `vi.mock('firebase/firestore', async (orig) => ({ ...(await orig()), writeBatch: vi.fn(() => batch) }))` with a recording `batch = { update: vi.fn(), set: vi.fn(), delete: vi.fn(), commit: vi.fn() }`, and providers as in `transaction-service.spec.ts` (`AuthService {}`, `BudgetSettingsService {}`, `SyncMarkerService { bump: vi.fn() }`). Find the adjustment update with `batch.update.mock.calls.find(([ref]) => ref.path === 'adjustments/trip1')`. Its second argument maps each key to `increment(n)`, so assert with `toEqual` against `increment(...)` values:
  - `createTransaction` with `adjustmentId: 'trip1', category: 'Food', amount: 20` → `{ amount: increment(20), 'categoryTotals.Food': increment(20) }`
  - `updateTransaction(oldTx Food 10 on trip1, input Transportation 10)` → `{ 'categoryTotals.Food': increment(-10), 'categoryTotals.Transportation': increment(10) }`
  - `updateTransaction` with nothing changed but the description → no `adjustments/trip1` update call
  - `deleteTransaction(tx Food 7.5 on trip1)` → `{ amount: increment(-7.5), 'categoryTotals.Food': increment(-7.5) }`

- [ ] **Step 6: Run, expect FAIL.**

- [ ] **Step 7: Wire the helper into the three linked branches** of `TransactionService`, replacing each `batch.update(adjustmentRef, { amount: increment(...) })`: build the delta, skip when empty, else `batch.update(adjustmentRef, Object.fromEntries(Object.entries(delta).map(([k, v]) => [k, increment(v)])))`. In `updateTransaction`, `removed` is `{ oldTx.category, oldTx.amount }` and `added` is `{ input.category, input.amount }`. Leave the non-linked (month) branches alone.

- [ ] **Step 8: Add `categoryTotals` to `Adjustment`** and map it in `mapAdjustment`.

- [ ] **Step 9: Run both new specs plus `transaction-service.spec.ts`, expect PASS.**

- [ ] **Step 10: Commit** `Keep per-category totals on trips and grouped one-offs`.

---

### Task 2: Trips count in the month and year they start

**Files:**
- Create: `src/app/utils/adjustment-period.ts`
- Create: `src/app/utils/adjustment-period.spec.ts`
- Modify: `src/app/components/all-time-view/all-time-view.ts` (`yearlyBreakdown`, line ~111)
- Modify: `src/app/components/month-breakdown/month-breakdown.component.ts` (match at line ~113, date label at line ~56)
- Test: `src/app/components/all-time-view/all-time-view.spec.ts`, `src/app/components/month-breakdown/month-breakdown.component.spec.ts`

**Interfaces:**
- Produces: `periodDate(a: Pick<Adjustment, 'isTrip' | 'startDate' | 'endDate'>): Date`. Returns `startDate` for trips, `endDate` otherwise.

- [ ] **Step 1: Write failing tests**
  - `adjustment-period.spec.ts`: trip 28 Dec 2025 → 3 Jan 2026 gives 28 Dec 2025; a one-off with the same dates gives 3 Jan 2026.
  - `all-time-view.spec.ts`: rename the existing New Year test to "counts a trip in the year it starts and a one-off in the year it ends". Expect 2025 `oneOffExpenses: 400` (the trip), and 2026 `oneOffExpenses: 0, oneOffBonuses: 150`, other fields as now.
  - `month-breakdown.component.spec.ts`: a trip starting on the 28th of the previous month and ending on the 3rd of the current month is listed under the previous month, and that month's `adjustments[0]` is the trip.

- [ ] **Step 2: Run the three specs, expect FAIL.**

- [ ] **Step 3: Implement `periodDate`, and use it** in `yearlyBreakdown` (`periodDate(adjustment).getFullYear()`) and in the month match (`monthKeyFromDate(periodDate(adjustment))`). Show `periodDate(adjustment) | date: 'd MMM'` beside each listed adjustment (expose `periodDate` on the component as a protected field).

- [ ] **Step 4: Run, expect PASS.**

- [ ] **Step 5: Commit** `Count trips in the month and year they start`.

---

### Task 3: Trip totals maths

**Files:**
- Create: `src/app/utils/trip-totals.ts`
- Create: `src/app/utils/trip-totals.spec.ts`

**Interfaces:**
- Consumes: `Adjustment.categoryTotals` (Task 1), `periodDate` (Task 2), `TRIP_CATEGORY_NAMES` from `services/expense-state.service`, `daysInRange` from `utils/period-pace`.
- Produces:
  - `type TripCategorySort = 'default' | 'spent-desc' | 'spent-asc'`
  - `interface TripCategoryTotal { name: string; amount: number; share: number; tripCount: number; byYear: { year: number; amount: number }[] }`. `share` is 0..1 of all trips' category spending; `byYear` is newest first and leaves out zero years.
  - `interface TripYearTotal { year: number; amount: number; tripCount: number; days: number; perDay: number; trips: Adjustment[] }`. `amount` sums the trips' `amount`. `trips` is ordered by start date, newest first.
  - `tripCategoryTotals(adjustments: Adjustment[]): TripCategoryTotal[]`. Only `isTrip`; rows for every name in `TRIP_CATEGORY_NAMES` plus any other category found; amounts rounded to cents; in `TRIP_CATEGORY_NAMES` order, unknown names after.
  - `tripYearTotals(adjustments: Adjustment[]): TripYearTotal[]`. Only `isTrip`; year = `periodDate(trip).getFullYear()`; newest year first.
  - `sortTripCategories(rows: TripCategoryTotal[], sort: TripCategorySort): TripCategoryTotal[]`. Ties fall back to the default order.

- [ ] **Step 1: Write failing tests** using trips A (2025-12-28 → 2026-01-03, amount 300, `{ Food: 100, 'Plane Tickets': 200 }`), B (2026-08-09 → 2026-08-11, amount 50, `{ Food: 50 }`), a grouped one-off (`isGroup`, `{ Gifts: 80 }`), and trip C with no `categoryTotals` (2024-05-01, amount 40).
  - `tripCategoryTotals`: Food `amount 150, tripCount 2, byYear [{2026,50},{2025,100}]`; Plane Tickets `200, share 200/350`; Gifts `0` (the grouped one-off ignored); C adds nothing and doesn't throw; first row is `Plane Tickets` (list order).
  - Rounding: totals `{ Food: 0.1 }` + `{ Food: 0.2 }` give `0.3` exactly (`toBe(0.3)`).
  - `tripYearTotals`: years `[2026, 2025, 2024]`; 2025 has trip A with `days 7`, `perDay 300/7`; 2024 amount 40 from C.
  - `sortTripCategories(rows, 'spent-desc')[0].name === 'Plane Tickets'`; `'spent-asc'` puts zero rows first, in list order.

- [ ] **Step 2: Run, expect FAIL.**

- [ ] **Step 3: Implement the three functions.** Sum in cents (`Math.round(x * 100)`) and divide at the end.

- [ ] **Step 4: Run, expect PASS.**

- [ ] **Step 5: Commit** `Add trip totals by category and year`.

---

### Task 4: Heading switch and sort options

**Files:**
- Create: `src/app/components/category-scope-switch/category-scope-switch.ts`
- Create: `src/app/components/category-scope-switch/category-scope-switch.spec.ts`
- Modify: `src/app/components/category-breakdown.component/category-sort-menu.ts`
- Modify: `src/app/components/category-breakdown.component/category-breakdown.component.ts`
- Modify: `src/app/utils/category-sort.ts`
- Test: `src/app/components/category-breakdown.component/category-breakdown.component.spec.ts`

**Interfaces:**
- Produces: `type CategoryScope = 'monthly' | 'trips'` (export from `category-scope-switch.ts`).
- Produces: `CategoryScopeSwitchComponent`, selector `app-category-scope-switch`, with `scope = model.required<CategoryScope>()` and `label = input.required<string>()`. It renders the `h2` (same classes as today's heading, `id` passed through as `headingId = input('categories-heading')`) holding a button: label plus a small chevron, `aria-label="Switch to trip categories"` / `"Switch to monthly categories"`. A click flips the scope. Minimum 44px tap height.
- Produces: `CategorySortMenuComponent.options = input<readonly CategorySortOption[]>(CATEGORY_SORTS)`. The menu and `current` use it.
- Produces: `TRIP_CATEGORY_SORTS: readonly CategorySortOption[]` in `category-sort.ts`: the `default`, `spent-desc` and `spent-asc` entries of `CATEGORY_SORTS`.
- Produces: `CategoryBreakdownComponent.scope = model<CategoryScope | null>(null)`. When non-null, the heading is `<app-category-scope-switch [(scope)]="scope" [label]="…">` with label "Monthly categories" (category mode) or "Months" (month mode); when null, today's plain heading ("Categories" / "Months").

- [ ] **Step 1: Write failing tests**
  - Switch spec: shows the label; clicking the button sets `scope` from `'monthly'` to `'trips'` and back.
  - Breakdown spec: with `scope` set to `'monthly'`, the heading reads "Monthly categories" and clicking it emits `scope` `'trips'` (`scopeChange`); with no scope, the heading text is "Categories" as before.
  - Sort menu: with `options` set to `TRIP_CATEGORY_SORTS`, opening the menu lists exactly "Default order", "Most spent", "Least spent".

- [ ] **Step 2: Run, expect FAIL.**

- [ ] **Step 3: Implement.**

- [ ] **Step 4: Run the three specs, expect PASS.**

- [ ] **Step 5: Commit** `Add a monthly/trips switch to the categories heading`.

---

### Task 5: Trip categories list

**Files:**
- Create: `src/app/components/trip-categories/trip-categories.ts`
- Create: `src/app/components/trip-categories/trip-categories.spec.ts`

**Interfaces:**
- Consumes: Task 3 functions and types, `CategoryScopeSwitchComponent`, `CategorySortMenuComponent` with `TRIP_CATEGORY_SORTS`, `BreakdownRowComponent`, `getCategoryMeta` (emoji, `'•'` means none, as in `TripBreakdownComponent.emoji`).
- Produces: `TripCategoriesComponent`, selector `app-trip-categories`, with `adjustments = input.required<Adjustment[]>()` and `scope = model.required<CategoryScope>()`.

Behaviour:
- Header row as in `CategoryBreakdownComponent`: scope switch on the left with label "Trip categories" (category mode) or "Years" (year mode), the sort menu beside it in category mode only, and on the right a two-segment toggle "Category | Year" in the same segment styles.
- `viewMode = signal<'category' | 'year'>('category')`.
- `sort = signal<TripCategorySort>(stored)`, read from localStorage `tripCategorySort`. Anything not in `TRIP_CATEGORY_SORTS` means `'default'`. Writes go to `tripCategorySort` only, and storage errors are swallowed the way `CategoryBreakdownComponent.setSort` does.
- Category mode: `app-breakdown-row` per row with amount > 0, using `tone="share"`, `[ratio]="row.share"`, `statusText` "N% of trips" (format as `TripBreakdownComponent.formatPercent`), `meta` "N trip(s)". Rows rounding to 0 fold into a quiet line with the same markup and copy as `CategoryBreakdownComponent`'s quiet toggle. Expanding a row lists `byYear` as "Spent in YYYY … €x", in the same list markup as `YearlyCategorySumsComponent`. One row open at a time, with the others dimmed.
- Year mode: one `app-breakdown-row` per `TripYearTotal`. Label is the year, `ratio` is amount ÷ biggest year's amount, `statusText` is "N trip(s) · D day(s) · €X a day", and `meta` is empty. Expanding lists that year's trips as title + total rows (`appSensitive="xs"` on amounts), with no navigation.
- With no trips at all: "No trips yet." in `text-[13px] text-ink-3`.

- [ ] **Step 1: Write failing tests** (feed adjustments A and B from Task 3):
  - renders "Trip categories" and rows Plane Tickets then Food; Food shows "42.9% of trips" and "2 trips";
  - with `localStorage.categorySort = 'over-desc'` set before creating, the sort button reads "Default"; after picking "Least spent", `localStorage.tripCategorySort === 'spent-asc'` and `localStorage.categorySort` is still `'over-desc'`;
  - clicking "Year" shows heading "Years" and rows 2026 and 2025; 2025's status reads "1 trip · 7 days · €42.86 a day";
  - expanding Food lists "Spent in 2026" and "Spent in 2025".

- [ ] **Step 2: Run, expect FAIL.**

- [ ] **Step 3: Implement.**

- [ ] **Step 4: Run, expect PASS.**

- [ ] **Step 5: Commit** `Add the trip categories list`.

---

### Task 6: Wire into Overview › All time

**Files:**
- Modify: `src/app/components/all-time-view/all-time-view.ts`
- Test: `src/app/components/all-time-view/all-time-view.spec.ts`

**Interfaces:**
- Consumes: `CategoryBreakdownComponent.scope`, `TripCategoriesComponent`, `CategoryScope`.

- [ ] **Step 1: Write a failing test.** Add a `StubTripCategories` to the overrides. The view shows `app-category-breakdown` by default. After the breakdown stub emits `scopeChange('trips')`, it shows `app-trip-categories`, which receives all the adjustments.

- [ ] **Step 2: Run, expect FAIL.**

- [ ] **Step 3: Implement.** `categoryScope = signal<CategoryScope>('monthly')` (visit only). Use `@if (categoryScope() === 'monthly')` to pick `<app-category-breakdown … [(scope)]="categoryScope" />`, else `<app-trip-categories [adjustments]="adjustments()" [(scope)]="categoryScope" />`.

- [ ] **Step 4: Run the full suite, expect PASS:** `npm test`, then `git checkout -- src/environments/version.ts`.

- [ ] **Step 5: Check it in the running app.** In Overview › All time, switch to Trips, try both groupings and a sort, and confirm the monthly side looks as before. Before the backfill the trip categories are all quiet, which is expected.

- [ ] **Step 6: Commit** `Show trip categories in Overview`.

---

### Task 7: Backfill script

**Files:**
- Create: `scripts/data-fix/trip-category-totals-lib.mjs`
- Create: `scripts/data-fix/trip-category-totals-lib.test.mjs`
- Create: `scripts/data-fix/fill-trip-category-totals.mjs`

**Interfaces:**
- Consumes: `connect`, `readCollection`, `ask` from `scripts/data-fix/common.mjs`.
- Produces: `planCategoryTotals(adjustments: {id, data}[], transactions: {id, data}[]): { updates: { id: string, title: string, categoryTotals: Record<string, number> }[], mismatches: { id: string, title: string, stored: number, fromTransactions: number }[] }`. It covers every adjustment with at least one linked transaction (trips and groups) and sums in cents. A mismatch is a stored `amount` that differs from the transaction sum by 0.005 or more.

- [ ] **Step 1: Write failing `node:test` tests:** two transactions Food 0.1 and 0.2 on `t1` give `categoryTotals { Food: 0.3 }`; an adjustment without transactions gets no update; a stored amount of 10 against transactions summing to 9 is reported as a mismatch.

- [ ] **Step 2: Run `node --test scripts/data-fix/trip-category-totals-lib.test.mjs`, expect FAIL.**

- [ ] **Step 3: Implement the lib.**

- [ ] **Step 4: Run, expect PASS.**

- [ ] **Step 5: Write `fill-trip-category-totals.mjs`.** Use the header comment style of `apply.mjs`. It connects, reads `adjustments` and `transactions`, and prints every planned update. If there are mismatches it prints them and exits 1 without writing. Otherwise it asks the user to type `APPLY`, then writes one `writeBatch` that `update`s each adjustment's `categoryTotals` to the full map (overwrite), commits, re-reads, and checks every map matches. It doesn't run as part of the build. The user runs it after the release (see the spec's Rollout section).

- [ ] **Step 6: Commit** `Add a script to fill trip category totals`.

---

## After the plan

Rollout is manual and the user does it: release, open the app on every device, take a fresh backup (`node scripts/data-fix/backup.mjs`), then run `node scripts/data-fix/fill-trip-category-totals.mjs`.
