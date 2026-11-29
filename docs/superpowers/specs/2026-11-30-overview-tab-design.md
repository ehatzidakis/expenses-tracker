# Overview tab

Date: 2026-11-30 · Status: awaiting approval

## Why

Budget should answer "how is this period going?": a month, a trip, the one-offs. Older months and
one-offs stay there, but each is one period seen up close. Aggregations across periods move to one
place, the Charts tab, renamed **Overview**: "how do things look across periods?".

## Goals

- **Budget** keeps Month / Trips / One-offs. Its All time mode moves out.
- The bottom tab **Charts** is renamed **Overview** (same slot, same icon).
- Overview has three inner tabs at the very top, in this order:
  1. **All time** (the default): today's Budget › All time view, unchanged in content.
  2. **Typical costs**: unchanged in content.
  3. **Trends**: today's "Month by month" and "Typical month" combined on one page.
- The All / 6M / 12M range switch belongs to Trends only and sits inside it.
- Trends' category list becomes a two-column grid, two categories per row, with figures that
  shrink to fit.
- DESIGN.md, the design sidecar, PRODUCT.md, the backlog Context and every related test are
  updated.

## Non-goals

- No change to any number: All time, Typical costs, the charts, the average month and the category
  averages compute exactly as today.
- No new Firebase reads. All time already reads data the app has cached; it only stops going
  through Budget's selected month.
- All time and Trends on the "All" range showing similar category averages is accepted.

## Anti-goals

- Opening Overview changing which month Budget or the Add tab shows.
- Figures shrunk so far they are hard to read. If the grid only fits by shrinking a lot, stop and
  rethink the layout with the user instead of shipping it.

## Approaches considered

- **A. All time reads the "ALL" record directly — chosen.** The state service exposes the "ALL"
  record and its totals (spent, wage) as their own computed values. The All time view reads those
  instead of "whatever month is selected". Budget's `alltime` mode and the code that pointed the
  selected month at "ALL" are removed.
- B. Overview points the selected month at "ALL" while open and restores it on leave. Least code,
  but couples Budget's state to Overview; a missed restore (error, tab change mid-load) shows the
  wrong period on Budget or Add. Rejected: numbers must be trustworthy.

## Design

### Navigation

- `AppTab` id `charts` becomes `overview`; the tab bar label becomes "Overview". Neither the tab nor
  Budget's mode is saved on the device, so no migration or fallback is needed.
- `BudgetMode` loses `alltime`. Budget's switch becomes three segments (`grid-cols-3`).
- `setBudgetMode` no longer selects or deselects "ALL".

### Overview page

The Charts page component becomes the Overview page (`charts-page/` → `overview-page/`; the chart
pieces it uses — month chart, swings — move with it).

```
[ All time | Typical costs | Trends ]     ← inner tabs, top of the page
```

- Inner tabs keep today's inner-tab style (text tabs over a hairline, ember rule on the active one,
  `role="tab"`). Default: **All time**. The page is rebuilt each time the bottom tab is opened (as
  today), so Overview always opens on All time.
- **All time** panel: the existing All time view (summary card, per-year breakdown, category list
  with the "€277 (−€2) / €280" status, By year details).
- **Typical costs** panel: as today, minus the "All time. The range doesn't apply here." note (there
  is no range switch outside Trends any more).
- **Trends** panel, top to bottom:

```
[ All | 6M | 12M ]                          ← range, default All (as today)
€1,249.65                       €215.35
spent in an average month          saved
Average of 20 finished months
[ Spending | Saving | Swings ]
  chart + readout (as today)
TYPICAL MONTH                               ← section heading
Each category's monthly average against its budget
🛒 Supermarket      │ 👤 Personal
€277 / €280         │ €189 / €200
▬▬▬▬▬▬▬▬▬▬▬▬|      │ ▬▬▬▬▬▬▬▬▬|▬▬
💗 Medical          │ 🍽 Eating out
€158 / €180         │ €124 / €130
...
🎮 Gaming
€77 / €75
▬▬▬▬▬▬▬▬|▬
€2 over
Nothing spent · Cats
```

  Loading, error and "no months yet" states stay as the Charts page has them.

### Typical-month grid

- Two equal columns, rows read left to right, largest average first (today's order).
- A cell: muted emoji and the 15px medium label (truncates with an ellipsis if ever too long); under
  it the 13px figures "€avg / €budget" (budget part cream 3, as today); under that the 4px bar with
  the budget tick, on the shared € scale as today; for an over-budget category a 12px semibold
  cherry "€X over" (shortened from "€X over budget on average", still in words).
- Amounts in **whole euros**, matching All time. *Builder's call, see below.*
- **Shrink to fit:** the figures line of every cell scales down together to the size the tightest
  cell needs, so the grid stays even; never below 50%. Reuse the existing shrink-to-fit directive
  (`FitRowDirective`, used by the month summary), extended to size a group of cells together.
- **Rethink threshold:** if, at a 375px-wide screen with real data and stealth mode off, the shared
  scale lands below about 80%, stop and bring it back to the user.
- Bars and ticks keep their 500ms ease when the range changes. "Nothing spent · …" stays one line
  under the grid.

### State service

- New computed values: the "ALL" record, its monthly spend total and its wage total. The All time
  view and its summary card read these. `totalMonthlySpend` and `selectedTotalWage` stay for the
  selected month (Budget).
- The existing `allTimeCategoryBreakdown` already reads the "ALL" record directly; no change.

### Docs

- **DESIGN.md:** the Charts paragraph becomes Overview (tab order, default, range inside Trends,
  Trends layout); Navigation › Inner tabs (now at the top of Overview, no range switch above them);
  Navigation › Tab bar (labels; it says "Four equal tabs" but there are five — fix while there);
  Average month ("Overview › Trends' headline"); Typical-month row rewritten as the grid cell;
  Typography mentions of Charts/All time; Typical costs no longer "Budget page's" language.
- **.impeccable/design.json:** the same wording changes where it mentions Charts.
- **PRODUCT.md** and the **docs/backlog.md** Context: navigation is Budget (Month | Trips |
  One-offs), Overview (All time | Typical costs | Trends), Add, Splitz, Settings. Both are stale
  today (they still list All time as its own bottom tab).

### Tests

- State: the All time totals are right whatever month is selected, and nothing in Overview changes
  `selectedExpenseId`.
- Budget page: three modes, no All time.
- Tab bar: "Overview" label and id.
- Overview page: inner tabs in order, All time selected by default, range switch only in Trends,
  Typical costs without the range note.
- Trends grid: two columns, row order, whole-euro figures, "€X over" for an over-budget category,
  "Nothing spent" line.
- Shrink-to-fit group: cells share one scale; never below 50%.
- Existing chart-data, month chart and category breakdown specs keep passing.

## Left to the builder

- **Whole euros in the grid** (proposed above): matches All time and leaves more room before any
  shrinking. Keep it unless the user objects.
- **"€X over" wording** in cells (proposed above).
- **Section heading "Typical month"** over the grid, keeping the old tab's name and its one-line
  note.
- How the fit directive is extended for a group (a group input, or a small wrapper) as long as it
  stays one shared scale with the 50% floor.
- File and component names beyond `overview` / Overview page / Trends.
- One commit per logical step on the `overview-tab` branch.
