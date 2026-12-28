# Electricity Usage Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A read-only Electricity page behind Overview › Typical costs › Energy, showing kWh, cost and price per kWh by bill, year and program.

**Architecture:** A script writes the private bills into a git-ignored TypeScript file. Pure functions in one util turn bills into view figures. The page and its chart only render those; `OverviewPageComponent` swaps the page in for its tabs.

**Tech Stack:** Angular 22 signals, Tailwind 4, d3-scale 4.0.2, Vitest.

**Spec:** docs/superpowers/specs/2026-12-28-electricity-usage-design.md

## Global Constraints

- No real bill figures, dates or periods in any committed file, tests included.
- No existing service, query or total may read the bills.
- Provider colours: `#6a94dc` first, `#b5688f` second, assigned by order of first appearance in the full list.
- Euro figures carry `appSensitive`; touch targets are at least 44px; no yellow; DESIGN.md applies.
- Never delete commented-out code.
- Run tests from PowerShell in `C:\Users\ehatzidakis\Test\expenses-tracker` (uppercase `C:`).

## Review Focus

- No bills in the build: the page explains itself; nothing shows NaN or Infinity. (Tasks 2, 4)
- A bill with a null price: left out of €/kWh, no column on that chart, "–" in the list. (Tasks 2, 3)
- Two bills sharing a boundary day: the day is counted once. (Task 2)
- Less than two years of data: no "change from the year before" is shown. (Task 2)
- Daylight-saving changes inside a bill: day counts stay whole numbers. (Task 2)

---

### Task 1: Private bills in the build

**Files:**
- Create: `src/app/models/electricity.model.ts`, `scripts/write-electricity-bills.js`
- Modify: `package.json` (prestart, prebuild, watch, test), `.gitignore`

**Interfaces:**
- Produces: `interface ElectricityBill { from: string; to: string; kwh: number; powerCost: number | null; totalCost: number | null; provider: string; program: string }`
- Produces: `src/environments/electricity-bills.ts` (generated, git-ignored) exporting `ELECTRICITY_BILLS: ElectricityBill[]`

- [ ] **Step 1:** Write the script. Source order: the `ELECTRICITY_BILLS` env var, then `scripts/data-fix/electricity-bills.json`, then `[]`. Exit 1 with a message naming the bad row when the JSON is invalid, `from`/`to` is not `YYYY-MM-DD`, `to` is before `from`, or `kwh` is not a positive number. Output is sorted by `from`.
- [ ] **Step 2:** Run it beside `write-version.js` in all four npm scripts, and add the generated file to `.gitignore`.
- [ ] **Step 3:** Verify: with the local JSON, 30 bills are written; with `ELECTRICITY_BILLS='[]'`, none; with `ELECTRICITY_BILLS='[{"from":"x"}]'`, exit 1. `git status` must not list the generated file.
- [ ] **Step 4:** Commit.

### Task 2: Figures

**Files:**
- Create: `src/app/utils/electricity.ts`; Test: `src/app/utils/electricity.spec.ts`

**Interfaces:**
- Consumes: `ElectricityBill`
- Produces:
  - `interface BillView extends ElectricityBill { id: string; days: number; perDay: number; powerPrice: number | null; otherCost: number | null; month: number; year: number }` (`id` is `from`; month and year come from the bill's middle day)
  - `billViews(bills: ElectricityBill[]): BillView[]` (oldest first)
  - `interface PeriodFigures { days: number; kwh: number; perDay: number; powerPrice: number | null; allInPrice: number | null; totalCost: number }`
  - `figuresBetween(bills: BillView[], from: string, to: string): PeriodFigures | null` (inclusive dates; each bill shares its figures out evenly over its days)
  - `lastTwelveMonths(bills: BillView[]): { now: PeriodFigures; before: PeriodFigures | null } | null`
  - `byYear(bills: BillView[]): (PeriodFigures & { year: number; from: string; to: string; complete: boolean })[]` (newest first)
  - `byProgram(bills: BillView[]): (PeriodFigures & { provider: string; program: string; from: string; to: string; count: number })[]` (newest first)

- [ ] **Step 1:** Write failing tests, with made-up bills:
  - `2020-01-01`–`2020-01-31` alone is 31 days; followed by a bill from `2020-01-31`, it is 30.
  - `2020-03-01`–`2020-03-31` is 31 days (clock change inside).
  - 310 kWh over 31 days with `powerCost: 31` gives `perDay` 10 and `powerPrice` 0.1.
  - `powerCost: null` gives `powerPrice` null, and `byProgram` divides only the priced bills' cost by the priced bills' kWh.
  - `2020-12-22`–`2021-01-10` with 200 kWh puts 100 kWh in 2020 and 100 in 2021.
  - `lastTwelveMonths`: `before` is null unless all 365 earlier days are covered.
  - `byYear`: `complete` is false when any day of the year has no bill.
  - The same provider with two programs gives two `byProgram` rows.
  - Every function returns `[]` or null for no bills.
- [ ] **Step 2:** Run `npm test`; expect these to fail.
- [ ] **Step 3:** Implement. Do all date arithmetic in UTC.
- [ ] **Step 4:** Run `npm test`; expect a pass. Commit.

### Task 3: Chart

**Files:**
- Create: `src/app/utils/chart-shapes.ts`, `src/app/components/electricity-page/electricity-chart.ts`; Test: `src/app/components/electricity-page/electricity-chart.spec.ts`
- Modify: `src/app/components/overview-page/month-chart.ts` (move `rect` and `column` to `chart-shapes.ts` unchanged and import them), `src/styles.css` (`--color-provider-1`, `--color-provider-2`)

**Interfaces:**
- Consumes: `BillView`
- Produces: `ElectricityChartComponent`, selector `app-electricity-chart`; inputs `bills: BillView[]`, `mode: 'kwh' | 'cost' | 'price'`, `selectedId: string | null`; output `select: string`. Also `providerColors(bills: BillView[]): Map<string, string>` in `electricity.ts`.

- [ ] **Step 1:** Write failing tests: one column per bill; a null price draws no column in `price` mode; `cost` draws two stacked segments; the key lists each provider once; ArrowLeft selects the previous bill; the screen-reader table has one row per bill.
- [ ] **Step 2:** Run; expect failure.
- [ ] **Step 3:** Implement to match `month-chart.ts`: 206px plot, 24px minimum slot, fixed axis column, opens at the newest bill, tap to pick, one `role="slider"` stop. Unselected columns sit at 50% opacity. In Cost, power is solid and other charges sit above a 2px gap at half strength.
- [ ] **Step 4:** Run `npm test`; expect a pass, with the month-chart specs unchanged. Commit.

### Task 4: Page and navigation

**Files:**
- Create: `src/app/components/electricity-page/electricity-page.ts`; Test: `src/app/components/electricity-page/electricity-page.spec.ts`
- Modify: `utility-sum-component.ts`, `overview-page.ts` and their specs

**Interfaces:**
- Consumes: Tasks 1–3
- Produces: `ElectricityPageComponent`, selector `app-electricity-page`; input `bills` defaulting to `ELECTRICITY_BILLS`; output `back`. `UtilitySumComponent` gains the output `openElectricity`.

- [ ] **Step 1:** Write failing tests: tapping Energy emits `openElectricity` and does not expand; Internet still expands; Overview swaps to the page and Back returns to Typical costs; the page renders the six sections in the spec's order; no bills shows the empty message and no "NaN"; euro figures are blurred in privacy mode.
- [ ] **Step 2:** Run; expect failure.
- [ ] **Step 3:** Implement. The Energy row's chevron points right, since it opens a page. Opening starts at the top; Back restores the scroll position. Logged expenses reuse `app-paged-entries-list` with `mode="category"`, `filterValue="Utilities"`, `subCategoryId=12`.
- [ ] **Step 4:** Run `npm test` and `npm run build`; expect both to pass.
- [ ] **Step 5:** Check the page in a browser at 390px wide with the real bills: no overlapping labels, no sideways page scroll, all three chart modes.
- [ ] **Step 6:** Add the page to DESIGN.md and PRODUCT.md, without real figures. Commit.
