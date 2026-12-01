# Swipeable Pager Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The month and trip pills scroll by hand; swiping only looks, and taps, arrows and calendar picks select.

**Architecture:** Both selectors render every item into one natively scrolling, snapping strip. Index rules stay in `pager-window.ts`. A shared `PagerStripDirective` owns pixels: idle pill width, the leading pill, and sliding to the row `windowStart` gives. Lists of three or fewer keep today's flex row and the directive does nothing.

**Tech Stack:** Angular 22 signals (zoneless), Tailwind 4, Vitest via `ng test` (jsdom, no layout).

**Spec:** `docs/superpowers/specs/2026-12-01-swipeable-pager-design.md`

## Global Constraints

- Branch `swipeable-pager`. Commit only when the user asks.
- Run tests from PowerShell in `C:\Users\...` (uppercase drive): `npx ng test --watch=false [--include <spec>]`.
- Prettier (`printWidth` 100, single quotes), `--end-of-line auto`; don't reformat untouched lines.
- Never delete commented-out code. Page zoom stays locked; the page never drags sideways.
- Selected pill: whole name, max 60% of the strip. Idle width = (strip - selected - 2 gaps) / 2.
- Year label: ink-3, `aria-hidden`, before the first pill of an older year. Not a snap point.
- Slides are smooth, or instant under `prefers-reduced-motion: reduce`. First positioning is instant.

## Review Focus

- **Arrow after swiping away:** `windowStart` is unchanged, so nothing but the selection changes; the strip must still slide back. Task 2.
- **Calendar pick of the month already selected, after swiping:** no signal changes, the strip must still slide. Tasks 2 and 3.
- **Tapping the cut-off fourth or fifth pill:** it becomes the last of the row, not the first. Tasks 1 and 3.
- **Selected pill third in a row holding the year label:** the row moves on a pill so the selection is whole. Task 2.
- **Strip with no size yet** (hidden tab, jsdom): `lead()` falls back to the row's start, and no NaN or negative width is written. Task 2.

---

### Task 1: Index rules

**Files:** Modify `src/app/utils/pager-window.ts`; Test `src/app/utils/pager-window.spec.ts`

**Interfaces (produces):**
- `tapWindow(lead: number, index: number, count: number): number` - row start after tapping `index` while `lead` is the leading pill.
- `yearLabels(years: number[]): (number | null)[]` - the year where it differs from the item before, else null; first is always null.

- [ ] **Step 1: Failing tests**

```ts
expect(tapWindow(4, 4, 12)).toBe(4); // in the row: stays
expect(tapWindow(4, 6, 12)).toBe(4);
expect(tapWindow(4, 7, 12)).toBe(5); // fourth pill: becomes the last of the row
expect(tapWindow(4, 8, 12)).toBe(6);
expect(tapWindow(4, 3, 12)).toBe(3); // cut off on the left: leads
expect(tapWindow(8, 11, 12)).toBe(9);
expect(tapWindow(10, 11, 12)).toBe(9); // a full row at the oldest end
expect(yearLabels([2026, 2026, 2025, 2025, 2023])).toEqual([null, null, 2025, null, 2023]);
expect(yearLabels([])).toEqual([]);
```

- [ ] **Step 2:** Run with `--include src/app/utils/pager-window.spec.ts`; fails on the missing exports.
- [ ] **Step 3:** Implement both. **Step 4:** Run again; passes.

### Task 2: PagerStripDirective

**Files:** Create `src/app/utils/pager-strip.directive.ts`, `src/app/utils/pager-strip.directive.spec.ts`; Modify `src/app/utils/pill-styles.ts`

**Interfaces (produces):**
- `@Directive({ selector: '[appPagerStrip]' }) PagerStripDirective`, inputs `pagerIndex`, `pagerStart`, `pagerCount` (required numbers). Pills are descendants with `data-pager-pill`.
- `lead(): number` - first pill whose left edge is inside the strip.
- `settle(): void` - after the next render, slide to the row.
- pill-styles: `PAGER_STRIP`, `STRIP_PILL` (idle, `flex: 0 0 var(--pager-idle)`), `PAGER_YEAR`.

Rules the signatures don't settle:
- After any render where `pagerIndex`, `pagerStart` or `pagerCount` changed: write `--pager-idle`; set `scrollLeft` at once to the old leading pill (it moved because widths changed); then `scrollTo` the target.
- The old leading pill is remembered from `scroll` events, because by render time the widths have changed.
- Target = the first pill at or after `pagerStart` from which the selected pill fits whole, so it is always a snap point. Only moves on when the selection is at or after `pagerStart`.
- Resize and `document.fonts.ready`: rewrite the width and realign instantly to the leading pill.

- [ ] **Step 1: Failing tests**, with stubbed rects (strip 240 wide, gap 6, selected 120, idle 54) covering: idle width 54; first positioning instant; a changed index slides smoothly; changed index with unchanged start still slides back to it after a scroll; `settle()` slides with no input change; reduced motion gives `auto`; a 30px label before the selected third pill moves the target on one pill; `lead()` after scrolling; zero-size strip returns `pagerStart` and writes no width; three items or fewer never scroll.
- [ ] **Step 2:** Run; fails. **Step 3:** Implement. **Step 4:** Run; passes.

### Task 3: Both selectors use the strip

**Files:** Modify `month-selector.component.ts`, `adjustment-selector.ts` and their specs

**Interfaces (consumes):** everything above. `windowStart` stays public; `visibleMonths` and `visibleTrips` go.

- [ ] **Step 1: Failing tests** in both specs. The pill helpers become the row: every pill's text, sliced from `component.windowStart()` by 3. Add:
  - every month (13) and trip (6) is rendered, selected one with its whole name;
  - year labels: months `['2025']`; trips `['2025', '2023', '2022']`, `aria-hidden="true"`;
  - with `lead()` stubbed to 4, tapping pill 7 emits its id and the row starts at 5;
  - scrolling the strip emits nothing;
  - after `lead()` stubbed elsewhere, an arrow still steps from the selected item;
  - a calendar pick calls `settle()`;
  - three items or fewer use the filling pill (`flex-1`) and no strip class.
- [ ] **Step 2:** Run; fails. **Step 3:** Implement; pill clicks go through `tap(index)`, which sets `windowStart` to `tapWindow(strip.lead(), index, count)` and then selects. **Step 4:** Run; passes.

### Task 4: Docs and checks

- [ ] **Step 1:** Update the pager paragraph in DESIGN.md (line 379) and the Period Pager sample in `.impeccable/design.json`.
- [ ] **Step 2:** Full suite, `npx ng build`, Prettier on touched files. Restore `src/environments/version.ts` if it changed.
- [ ] **Step 3:** Drive the real selectors in a browser with touch at 375 and 430 wide: resting row against main, swipe, snap, tap on a fourth pill, arrow after a swipe, calendar, focus ring, no sideways page drag.
- [ ] **Step 4:** User checks momentum, settling and tap stability on the iPhone.
