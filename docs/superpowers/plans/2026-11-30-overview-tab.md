# Overview Tab Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rename Charts to Overview, move All time into it as the default inner tab, combine Month by month and Typical month into a Trends tab with a two-column shrink-to-fit category grid, and drop All time from Budget.

**Architecture:** All time stops going through Budget's selected month and reads the "ALL" record through new computed values on `ExpenseStateService`. The Charts page becomes `OverviewPageComponent` with inner tabs `alltime | costs | trends`; the range switch lives inside Trends. The category grid is its own component, and its figures share one shrink scale through an extended `FitRowDirective`.

**Tech Stack:** Angular 22 standalone components, signals, zoneless; TanStack Query; Tailwind 4; Vitest via `@angular/build:unit-test` (jsdom).

**Spec:** `docs/superpowers/specs/2026-11-30-overview-tab-design.md`

## Global Constraints

- Branch `overview-tab`, one commit per task, commit messages end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Run tests from PowerShell in `C:\Users\...` (uppercase drive): `npx ng test --watch=false [--include <spec>]`.
- Prettier (`printWidth` 100, single quotes); keep each file's line endings; check touched lines with `npx prettier --check --end-of-line auto <files>` (some files were never Prettier-clean; don't reformat untouched lines).
- Never delete commented-out code.
- No change to how any figure is computed, except Trends' grid shows whole euros (below). No new Firebase reads.
- Money is `€` with the app's `DecimalPipe`; every amount stays inside an `appSensitive` element (stealth mode).
- Copy, verbatim: bottom tab "Overview"; inner tabs "All time", "Typical costs", "Trends"; grid heading "Typical month"; note "Each category's monthly average against its budget"; over line "€X over".
- Shrink floor 50% (`MIN_FIT = 0.5`). Rethink threshold: shared scale below about 0.8 at 375px wide → stop and report to the user.
- Specs mock services with TestBed `providers: [{ provide: X, useValue: {...} }]`; `vi.mock` only with bare specifiers.

## Review Focus

- **Budget's month after visiting Overview:** opening All time must leave `selectedExpenseId` as it was. Pinned in Task 1.
- **Stealth mode in the grid:** the figures and "€X over" must stay blurred, and re-fit when masking changes the text. Pinned in Task 4 (`appSensitive` on the figures line).
- **Odd number of categories:** the last cell sits alone in the left column; nothing stretches across both. Pinned in Task 4.
- **A range with no finished months** (e.g. 6M right after the first month): Trends still shows the chart and the "Averages appear once a month in this range has finished." line, not an empty grid. Pinned in Task 3.
- **Switching inner tabs keeps Trends' range** (6M stays 6M after visiting All time and back). Pinned in Task 3.

---

### Task 1: All time reads the "ALL" record directly

**Files:**
- Modify: `src/app/services/expense-state.service.ts` (near `totalMonthlySpend`, ~line 420)
- Modify: `src/app/components/all-time-view/all-time-view.ts`
- Test: `src/app/services/expense-state.service.spec.ts`, Create: `src/app/components/all-time-view/all-time-view.spec.ts`

**Interfaces:**
- Produces on `ExpenseStateService`:
  - `readonly allTimeExpense: Signal<Expense | null>` — the `id === 'ALL'` entry of `processedExpenses()`.
  - `readonly allTimeMonthlySpend: Signal<number>` — sum of `allTimeCategoryBreakdown()` amounts.
  - `readonly allTimeWage: Signal<number>` — `Number(allTimeExpense()?.TotalWage) || 0`.

- [ ] **Step 1: Write the failing tests**

In `expense-state.service.spec.ts` (reuse its `setup`/`month` helpers):

```ts
it('gives all-time totals whatever month is selected', () => {
  const service = setup([month('1', monthName(2), 100), month('2', monthName(1), 200)]);
  service.selectMonth('1');
  expect(service.allTimeMonthlySpend()).toBe(300);
  expect(service.allTimeWage()).toBe(3200);
  expect(service.selectedExpenseId()).toBe('1');
});
```

In `all-time-view.spec.ts`: render `AllTimeViewComponent` with `ExpenseStateService` provided as the real service over a mocked `ExpenseService` (as in the state spec) and `AdjustmentService` mocked (`getAdjustmentsQuery: () => ({ data: signal([]) })`), `QueryClient` provided. Select month `'1'`, render, then assert `selectedExpenseId()` is still `'1'` and the text contains the all-time spend (`€300.00`).

- [ ] **Step 2: Run them to verify they fail**

Run: `npx ng test --watch=false --include src/app/services/expense-state.service.spec.ts --include src/app/components/all-time-view/all-time-view.spec.ts`
Expected: FAIL (`allTimeMonthlySpend` does not exist; the view renders nothing while a month is selected).

- [ ] **Step 3: Add the three computed values; switch `AllTimeViewComponent` to them**

The view's `@else if` guard becomes `state.allTimeExpense()`; `monthlyExpenses`, `monthlySaved`, `totalOutgoing`, `totalIncoming` use `allTimeMonthlySpend()` / `allTimeWage()` instead of `totalMonthlySpend()` / `selectedTotalWage()`. Budget's `totalMonthlySpend` and `selectedTotalWage` stay as they are.

- [ ] **Step 4: Run the tests to verify they pass**, then the full suite: `npx ng test --watch=false` — all pass.

- [ ] **Step 5: Commit** — "All time reads its own totals, not the selected month"

---

### Task 2: Shared shrink scale for a group of cells

**Files:**
- Modify: `src/app/utils/fit-row.directive.ts`
- Test: Create `src/app/utils/fit-row.directive.spec.ts`

**Interfaces:**
- Produces: `export function fitScale(fits: (scale: number) => boolean): number` — the largest scale in `[MIN_FIT, 1]` for which `fits` is true (1 if `fits(1)`), 8-step binary search as today, `MIN_FIT` when nothing fits.
- Produces: `FitRowDirective` input `fitCells = input<string | null>(null)`. When set, the host fits when **every** descendant matching the selector has `scrollWidth <= clientWidth`; when null, behaviour is exactly today's (host's own `scrollWidth`). `--fit` is set on the host either way.

- [ ] **Step 1: Write the failing tests**

```ts
it('keeps full size when everything fits', () => expect(fitScale(() => true)).toBe(1));
it('finds the largest scale that fits', () =>
  expect(fitScale((s) => s <= 0.7)).toBeCloseTo(0.7, 2));
it('never goes below half size', () => expect(fitScale(() => false)).toBe(0.5));
```

Plus one directive test: a host with `appFitRow fitCells="[data-fit-cell]"` and two cells; stub `clientWidth`/`scrollWidth` with `Object.defineProperty` so cell B overflows unless `--fit` ≤ 0.6 (read the host's `--fit` inside the stubbed getter); call the directive's fit (trigger by `TestBed` render + `fixture.whenStable()`), assert the host's `--fit` is ≈0.6 for both cells (one variable on the host).

- [ ] **Step 2: Run to verify they fail** — `npx ng test --watch=false --include src/app/utils/fit-row.directive.spec.ts`. Expected: FAIL (`fitScale` not exported).

- [ ] **Step 3: Extract `fitScale`, add `fitCells`** — `fit()` builds its `fits` predicate from either the host or the matched cells and calls `fitScale`. Keep the `data-fit-measuring` attribute and the observers unchanged.

- [ ] **Step 4: Run the spec, then the full suite** — all pass (month summary unchanged).

- [ ] **Step 5: Commit** — "Let the fit directive size a group of cells together"

---

### Task 3: Overview page with All time, Typical costs and Trends

**Files:**
- Move: `src/app/components/charts-page/` → `src/app/components/overview-page/` (`git mv`; `charts-page.ts` → `overview-page.ts`; `month-chart.ts`, `month-chart.spec.ts`, `category-swings.ts` move unchanged)
- Modify: `src/app/services/expense-state.service.ts` (`AppTab`), `src/app/app.ts`, `src/app/app.html` (~line 96), `src/app/components/tab-bar.component/tab-bar.component.ts` (~lines 54, 105)
- Test: Create `src/app/components/overview-page/overview-page.spec.ts`; modify `tab-bar.component.spec.ts`

**Interfaces:**
- Consumes: `AllTimeViewComponent` (Task 1).
- Produces: `AppTab = 'monthly' | 'overview' | 'create' | 'splitz' | 'settings'`; `OverviewPageComponent` (`selector: 'app-overview-page'`) with `readonly section = signal<OverviewSection>('alltime')`, `type OverviewSection = 'alltime' | 'costs' | 'trends'`, `readonly range = signal<ChartRange>('all')`, and the existing `typical`, `unused`, `average`, `months` computeds (Task 4 consumes `typical()` and `unused()`).

- [ ] **Step 1: Write the failing tests**

`overview-page.spec.ts`: override the component's imports to replace `AllTimeViewComponent`, `UtilitySumComponent`, `CategoryAverageComponent` with empty stubs (`TestBed.overrideComponent(OverviewPageComponent, { remove: { imports: [...] }, add: { imports: [...] } })`). Provide `ExpenseStateService` as `{ expensesQuery: { data: signal(records), isPending: signal(false), isError: signal(false), refetch: vi.fn() } }` and `BudgetSettingsService` as `{ getCategoryBudget: () => 100 }`; synthetic month records only.

```ts
it('opens on All time with the tabs in order', ...)
  // tab labels === ['All time', 'Typical costs', 'Trends']; aria-selected on 'All time'; stub all-time rendered
it('shows the range switch only on Trends', ...)
  // no 'All'/'6M'/'12M' buttons on All time or Typical costs; present after clicking Trends
it('drops the range note from Typical costs', ...)
  // text does not contain "The range doesn't apply here"
it('keeps the Trends range across tab switches', ...)
  // Trends → 6M → All time → Trends: 6M still aria-pressed
it('explains when no month in range has finished', ...)
  // records = only the current month: Trends shows "Averages appear once a month in this range has finished."
```

`tab-bar.component.spec.ts`: the tab labels include "Overview" and not "Charts".

- [ ] **Step 2: Run to verify they fail** — `npx ng test --watch=false --include src/app/components/overview-page/overview-page.spec.ts --include src/app/components/tab-bar.component/tab-bar.component.spec.ts`. Expected: FAIL (module not found / label "Charts").

- [ ] **Step 3: Move and restructure the page**

- Inner tabs move to the top of the template; `SECTIONS` = `alltime` "All time", `costs` "Typical costs", `trends` "Trends"; ids `overview-tab-*` / `overview-panel-*`.
- All time panel: `<app-all-time-view />`.
- Typical costs panel: as today without the range note paragraph.
- Trends panel: range switch (today's markup, no `disabled` binding), then today's average month, states, Spending/Saving/Swings switch and charts, then the typical-month block (kept as today's list for now; Task 4 swaps it for the grid).
- Rename `AppTab` `'charts'` → `'overview'` everywhere (`app.html` case and `<app-overview-page />`, `app.ts` import, tab bar `@case` icon and `{ id: 'overview', label: 'Overview' }`); the icon stays the chart icon. Update the page's doc comment.

- [ ] **Step 4: Run the two specs, then the full suite** — all pass.

- [ ] **Step 5: Commit** — "Rename Charts to Overview with All time, Typical costs and Trends"

---

### Task 4: Two-column typical-month grid

**Files:**
- Create: `src/app/components/overview-page/typical-month-grid.ts`
- Modify: `src/app/components/overview-page/overview-page.ts` (the `typical` computed and the Trends template)
- Test: Create `src/app/components/overview-page/typical-month-grid.spec.ts`

**Interfaces:**
- Consumes: `FitRowDirective` with `fitCells` (Task 2); `typical()` / `unused()` from Task 3.
- Produces: `export interface TypicalRow { name: string; label: string; emoji: string; average: number; budget: number | null; over: boolean; barPct: number; budgetPct: number | null }`; `TypicalMonthGridComponent` (`selector: 'app-typical-month-grid'`) with `rows = input.required<TypicalRow[]>()` and `unused = input('')`.
- Page change: `typical()` rounds each average with `Math.round` **before** computing `over` (`average > budget + 0.005`), `barPct` and the shared peak, so the grid's figures, colours and "over" agree in whole euros (the All time rule).

- [ ] **Step 1: Write the failing tests**

Synthetic rows only.

```ts
it('lays rows out two to a row, largest first, left to right', ...)
  // 3 rows → container has grid-cols-2; cells in DOM order Supermarket, Personal, Gaming;
  // third cell is a single grid item (no col-span)
it('shows whole euros against the budget', ...)
  // { average: 277, budget: 280 } → '€277 / €280'; budget 62.5 → '/ €62.50'
it('says how far over in words', ...)
  // { average: 77, budget: 75, over: true } → '€2 over' with class text-cherry
it('folds unused categories into one line', ...)
  // unused 'Cats, Gym' → 'Nothing spent · Cats, Gym'
it('keeps figures masked in stealth mode', ...)
  // each figures line carries the appSensitive attribute and data-fit-cell
```

And in `overview-page.spec.ts`: a category averaging 75.3 against a 75 budget reads '€75 / €75' with no "over" line.

- [ ] **Step 2: Run to verify they fail** — `npx ng test --watch=false --include src/app/components/overview-page/typical-month-grid.spec.ts`. Expected: FAIL (module not found).

- [ ] **Step 3: Build the grid; use it in Trends**

- Section heading "Typical month" (DESIGN.md Section Heading style) and the 12px cream-3 note above `<app-typical-month-grid>`; the existing empty-range line stays in the page.
- Grid: `grid grid-cols-2 gap-x-4` with hairlines between rows, host carries `appFitRow fitCells="[data-fit-cell]"`. Cell: emoji + 15px medium label (`truncate min-w-0`); figures line `whitespace-nowrap` with `data-fit-cell` and `appSensitive="xs"`, font size `calc(13px * var(--fit, 1))`; today's 4px bar and budget tick (same classes and 500ms ease); over line 12px semibold cherry "€X over" where X = `average - budget` in the same euro format.
- Euro format: integers `'1.0-0'`, otherwise `'1.2-2'` (as All time's `euros`).

- [ ] **Step 4: Run the grid and overview specs, then the full suite** — all pass.

- [ ] **Step 5: Check the rethink threshold**

Run `npm start`, open the app at 375px wide (devtools device mode), Overview › Trends, range All, stealth off; read `--fit` on the grid host in the inspector. Browse only: no saves (production data). If `--fit` < 0.8, stop and report to the user with a screenshot instead of committing.

- [ ] **Step 6: Commit** — "Show Trends' categories in a two-column grid that shrinks to fit"

---

### Task 5: Budget drops All time

**Files:**
- Modify: `src/app/services/expense-state.service.ts` (`BudgetMode`, `setBudgetMode` ~line 457)
- Modify: `src/app/components/budget-page/budget-page.ts`
- Test: `src/app/services/expense-state.service.spec.ts`

**Interfaces:**
- Produces: `BudgetMode = 'month' | 'trips' | 'oneoffs'`; `setBudgetMode(mode: BudgetMode): void` only sets `budgetMode`.

- [ ] **Step 1: Write the failing test**

```ts
it('keeps the selected month when switching Budget modes', () => {
  const service = setup([month('1', monthName(2), 100), month('2', monthName(1), 200)]);
  service.selectMonth('1');
  service.setBudgetMode('trips');
  service.setBudgetMode('month');
  expect(service.selectedExpenseId()).toBe('1');
});
```

This is a regression guard: it passes before and after the change. There is no Budget page spec; the build's type check covers the removed mode.

- [ ] **Step 2: Run it** — `npx ng test --watch=false --include src/app/services/expense-state.service.spec.ts`. Expected: PASS.

- [ ] **Step 3: Remove the mode** — drop `alltime` from `BudgetMode` and `modes`, the `@case ('alltime')`, the `AllTimeViewComponent` import, and the "ALL" branches in `setBudgetMode` (its doc comment becomes "Budget's switch: Month, Trips or One-offs."); the switch frame becomes `grid-cols-3`. Leave `selectMonth`'s `'ALL'` guard and `lastSelectedMonthId` if still read; remove `lastSelectedMonthId` only if nothing reads it any more.

- [ ] **Step 4: Run the full suite and `npx ng build`** — all pass, build succeeds.

- [ ] **Step 5: Commit** — "Budget keeps Month, Trips and One-offs; All time lives in Overview"

---

### Task 6: Docs

**Files:**
- Modify: `DESIGN.md`, `.impeccable/design.json`, `PRODUCT.md` (~line 31), `docs/backlog.md` (Context › Navigation, ~line 34)

- [ ] **Step 1: Update DESIGN.md** per the spec's Docs section: the Charts paragraph (~line 335) becomes Overview (inner tabs at the top, All time default, range inside Trends, Trends' order); Navigation › Inner tabs; Navigation › Tab bar ("Five equal tabs", Overview label); Average month ("Overview › Trends' headline"); Typical-month row rewritten as the grid cell (two columns, whole euros, "€X over", shared shrink with the 50% floor); Typography mentions of Charts (~lines 307, 312); Typical-cost row no longer "The Budget page's"; Segmented list (~line 383: "Month / Trips / One-offs (on Budget)", "All / 6M / 12M"); Do/Don't line ~495 ("average on Trends").
- [ ] **Step 2: Update `.impeccable/design.json`** — the "Charts" mentions (~lines 315, 339) read "Overview"; regenerate nothing else.
- [ ] **Step 3: Update PRODUCT.md and the backlog Context** — navigation: Budget (Month | Trips | One-offs), Overview (All time | Typical costs | Trends), Add, Splitz, Settings; tab ids `monthly | overview | create | splitz | settings`.
- [ ] **Step 4: Verify** — `grep -n -i "charts tab\|Charts'" DESIGN.md PRODUCT.md docs/backlog.md .impeccable/design.json` returns only intentional mentions (e.g. "charts are plain SVG"); full suite and `npx ng build` pass.
- [ ] **Step 5: Commit** — "Document the Overview tab"
