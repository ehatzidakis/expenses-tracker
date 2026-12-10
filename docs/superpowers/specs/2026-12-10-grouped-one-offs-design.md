# One-offs that hold purchases

Date: 2026-12-10 · Status: awaiting approval · Size: small-to-medium change

## Why

Christmas gifts are one one-off in the books, but they're bought one at a time, some split and
some paid solo. Today that means either editing a one-off's amount by hand after every gift, or
logging Christmas as a trip, which puts it in Budget › Trips next to real holidays. The user wants
it in One-offs, with the total building itself and the gifts visible inside it.

## Goals

- A one-off can be marked as **holding purchases**. It has no amount of its own: its total is the
  sum of the transactions linked to it, kept up to date automatically.
- Linked transactions can be solo or split, exactly as trip transactions can, and splits reach the
  Splitz balances as usual.
- It lives in **Budget › One-offs**. Tapping it expands it in place to list its purchases; tapping
  a purchase opens the normal transaction edit.
- It can be open (accepting purchases) or closed, like a trip.

## Non-goals

- Kiosk submissions linking to it. Kiosk items keep landing in Incoming as today.
- Income one-offs that hold entries (it is always an expense).
- Changing what happens to linked transactions when it's deleted (same as deleting a trip today:
  its transactions are left as they are).
- Changing totals logic: the month view and All time already count every adjustment, trip or not,
  by its end date.

## Approaches

- **A. Reuse the trip machinery (picked).** A flag on the existing adjustment; transactions link
  through the existing `adjustmentId`, and `createTransaction` / `updateTransaction` /
  `deleteTransaction` already move the adjustment's `amount` up and down. Splits work for free.
- **B. Purchases stored as a list inside the one-off.** Simpler data, but the items wouldn't be
  real transactions, so split gifts wouldn't reach the Splitz balances. Dropped.

## Design

**Data.** `Adjustment` gains `isGroup?: boolean` (stored as `isGroup` in Firestore, default
false; existing docs need no migration). A grouped one-off is `isTrip: false, isGroup: true,
adjType: false`, uses `isSelectable` for open/closed, and starts at `amount: 0`. No change to the
transaction service: linking by `adjustmentId` already skips the month counter and updates the
adjustment's total.

**Add › One-off.** A "Holds several purchases" switch. On: the amount and income/expense fields
hide, an Open/Closed switch appears (starts Open), and the button reads "Add one-off" as now.

**Add › Transaction › More options.** The trip picker becomes "Add to a trip or one-off" and lists
open trips and open grouped one-offs together (one-offs labelled as such). When linked, the
category list is the trip list, which includes **Gifts**. *(My call: reuses what's there; a
per-one-off category list can come later if needed.)*

**Budget › One-offs.** A grouped one-off shows in the list like any one-off, with its running
total, an Open/Closed badge and a chevron. Tapping it expands it in place to show its purchases
(reusing the trip's transaction list, `app-recent-transactions` with `adjustmentId`), with an
"Edit one-off" button at the bottom for the title, dates and open/closed. *(My call: tap expands
rather than edits, since expanding is the new main use.)* Filters and totals at the top treat it
as an expense one-off.

**Edit one-off.** For a grouped one-off: no amount field (like trips), the Open/Closed switch is
shown, the One-off/Trip switch is hidden so it can't be turned into a trip with purchases inside.
Delete wording mentions its total, like a trip's.

**Edit transaction.** Unchanged: linked transactions keep their link, as trip transactions do.

**Export.** Includes `isGroup` alongside `isTrip`.

## Left to the builder

- Exact icon for a grouped one-off (a stacked/box glyph next to the trip's plane).
- Whether the expanded list animates; follow how the app expands elsewhere.
- Tests: the filter (`budget-page`: one-offs = not trips, groups included), the picker list, the
  form switch, the edit form hiding the amount.
