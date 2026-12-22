# Trip categories in Overview › All time

## Intent

Months and one-offs each have an all-time picture; trips don't. The user wants to see what travel
costs by category (Food, Accommodation, Plane Tickets…) per year and across all years, next to the
monthly categories in **Overview › All time**. The Budget › Trips page stays per-trip only, the same
way Budget › Month has no cross-month view.

It has to stay cheap to read. Months already work that way: each month record holds running
category totals, so all-time never re-reads transactions. Trips should do the same.

## Goals

- In Overview › All time, the categories list can switch between **monthly** categories (today's
  list, unchanged) and **trip** categories.
- Trip categories: spending per trip category across all trips, with a by-year split per category.
- A **Year** grouping for trips (in place of Month) showing each year's trip spending.
- No reads of transactions to draw any of it.

## Non-goals

- No aggregation on Budget › Trips.
- Grouped one-offs (one-offs with their own purchases inside, like Christmas gifts) are not part of
  trip categories. Only adjustments with `isTrip` count.
- No budgets, pace, or What if for trip categories.

## Anti-goals

- The monthly side must not change, apart from the start-date rule below. In particular the Month
  grouping keeps showing each month's full picture, including its trips and one-offs
  (`MonthBreakdownComponent`).
- Trip category totals must never drift from the trip's transactions. A trip whose categories don't
  add up to its total is a bug.

## Constraints

- Firestore rules live only in the Firebase console. This design adds no collection, so no rule
  change: the admin already writes `adjustments`; the kiosk never writes them (its trip expenses go
  through admin acceptance, which uses `createTransaction`).
- Checked against the 23 Nov 2026 backup: all 5 trips' stored totals equal their transactions to the
  cent, and every trip transaction uses a trip category. No hand-typed gaps exist, so no
  "not itemised" row is needed.
- Linked transactions never move to pending (`movesToPending` returns false when `adjustmentId` is
  set), and an edit never changes a transaction's `adjustmentId`.

## Approaches considered

1. **Category totals on each trip (picked).** Each adjustment doc gets a `categoryTotals` map,
   incremented in the same batch that already increments `amount`. Years and all-time are summed on
   the device from the adjustments query that is already loaded: zero extra reads. A trip's year
   comes from the trip, so editing its dates needs no data move. No new collection or rule. Needs a
   one-time backfill.
2. **One stored record per year.** Mirrors months literally, but every edit must keep year records
   right, including awkward cases (a trip's dates crossing a year, which means moving its totals
   between records) and it needs a new Firestore rule. More ways to drift.
3. **Firestore aggregate queries on view.** No write changes, about one read per category per year,
   but a network wait on every visit and nothing stored.

The user picked 1 because it matches how months work and has the fewest moving parts.

## Data

- New optional field on `adjustments` docs: `categoryTotals: { [category: string]: number }`.
- Written for **every** adjustment that has linked transactions (trips and grouped one-offs alike),
  because the write paths only know `adjustmentId`, not the adjustment's type, and reading it first
  would cost a read per save. Only trips are read by the UI. *(Builder-facing call.)*
- Update with a `FieldPath('categoryTotals', category)` so names with spaces ("Plane Tickets") are
  safe.
- `Adjustment` model gains `categoryTotals?: Record<string, number>`; `AdjustmentService` maps it
  (missing → `{}`).

### Write paths in `TransactionService` (each already increments `amount` in the batch)

| Path | Today | Add |
|---|---|---|
| `createTransaction` with `adjustmentId` | `amount += x` | `categoryTotals[cat] += x` |
| `updateTransaction` on a linked tx | `amount += delta` (skipped when delta is 0) | `categoryTotals[old] -= old amount`, `categoryTotals[new] += new amount`; must also run when only the category changed (delta 0) |
| `deleteTransaction` on a linked tx | `amount -= x` | `categoryTotals[cat] -= x` |

Accepting a pending/kiosk item goes through `createTransaction`, so it is covered. Deleting a trip
deletes its doc and its totals with it; nothing else to do.

## Backfill

A one-off script in `scripts/data-fix/`, following the existing pattern (sign in, read, report,
type APPLY to write, one batch, verify):

1. Read `adjustments` and `transactions`.
2. For every adjustment with linked transactions, compute per-category totals in cents.
3. Report: each adjustment's computed totals, and any adjustment whose stored `amount` differs from
   its transactions' sum. If any differ, stop and show them to the user; don't write.
4. On APPLY, `set` each adjustment's `categoryTotals` (overwrite, not increment), one batch.
5. Re-read and confirm.

Take a fresh backup first (`backup.mjs`). Don't save expenses in the app while it runs.

## Rollout and drift

The user chose to rely on the write paths: no drift check or repair in the app. Order matters,
because a phone still on an older cached build would bump `amount` but not `categoryTotals`:

1. Ship the build with the new write paths.
2. Open the app on every device so each one picks up the new version.
3. Only then run the backfill.

The trips side reads `categoryTotals` as-is; missing entries count as 0.

## What the user sees

Overview › All time, under the summary card (the card itself does not change):

```
MONTHLY CATEGORIES ⌄  ⇅ Default          [ Category | Month ]
  Supermarket ……………………………… €6,077.68
```

The heading becomes a button. Tapping it switches between **Monthly** and **Trips**; the label
reads "Monthly categories" / "Trip categories" (or "Months" / "Years" under the second grouping).
The toggle on the right reads **Category | Month** on the monthly side and **Category | Year** on
the trips side. Both choices are remembered for the visit only (as the Category/Month toggle is
today). *(Proposal: the exact heading control, a tap-to-switch with a chevron or a small two-item
menu, is left to the builder within the app's existing heading and menu styles.)*

### Trips · Category

```
TRIP CATEGORIES ⌄  ⇅ Default              [ Category | Year ]
  ✈ Plane Tickets ……………………… €1,240.00
  ▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬
  29% of trips · 5 trips                      By year ⌄
```

- One row per trip category, summed over all trips. Same row component and look as the all-time
  rows, but no budget line: the status text is the share of all trip spending, like a single trip's
  breakdown ("29% of trips"), and the meta is how many trips used it.
- Categories with nothing spent fold into the existing "quiet" line.
- Expanding a row shows its **by-year split** (same look as `YearlyCategorySumsComponent`), computed
  from the trips' `categoryTotals`.
- Sort menu: only the sorts that don't need a budget (Default, Most spent, Least spent). Default is
  the trip category list order (`TRIP_CATEGORY_NAMES`). The trips side remembers its own sort on
  the device under a separate key (e.g. `tripCategorySort`), so picking a sort there never reorders
  the monthly lists, and vice versa. *(Builder-facing call.)*

### Trips · Year

```
YEARS ⌄                                    [ Category | Year ]
  2026 ……………………………………………… €2,231.12
  ▬▬▬▬▬▬▬▬▬▬▬▬▬▬
  3 trips · 21 days · €106 a day                     ⌄
  2025 ……………………………………………… €1,995.31
```

- One row per year that has trips, newest first, with the year's total, a bar against the biggest
  year, and trip count, days away and cost per day.
- Expanding a year lists its trips with their totals (no navigation to the trip in this version).

### Which year a trip belongs to

A trip counts in the year and month it **starts** (`startDate`), everywhere in the app. The user's
rule. Single one-offs keep counting by end date for now; aligning them is left for later.

Two existing places place trips by end date today and change with this work, so the numbers on the
All time page agree:

- **"Review by year"** in the summary card (`AllTimeViewComponent.yearlyBreakdown`): trips go by
  `startDate.getFullYear()`; non-trip adjustments stay on `endDate`.
- **Month grouping** (`MonthBreakdownComponent`): a trip is listed under, and nets against, the
  month it starts; the date shown beside it is its start date. Non-trip adjustments stay on
  `endDate`.

Nothing else in the app places trips by date (Budget › Trips orders and labels years by
`startDate` already; the One-offs page never shows trips).

## Left to the builder

- Component split (extend `CategoryBreakdownComponent` with a trips mode, or a sibling component
  that `AllTimeViewComponent` swaps in) and where the summing helpers live.
- The exact heading-switch control, within existing styles.
- Tests: write-path tests for the three `TransactionService` paths (including a category-only edit),
  summing helpers, and the mode switch.
