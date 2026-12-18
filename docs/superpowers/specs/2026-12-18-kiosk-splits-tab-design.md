# Kiosk Splits tab: design

Approved 2026-12-18.

## Intent

Stavi, the kiosk user, can send expenses but can't see what happened to them, or what makes up
the balance line. A new bottom tab lets them check both without asking the owner.

## Goals

- A third bottom tab, **Splits**, after New and Requests. Requests stays as it is.
- A **Pending / All splits** switch at the top of the tab. Pending carries a count.
- **Pending:** what Stavi submitted and the owner hasn't accepted or rejected, newest first, with
  date, category, amount and comment. Includes requests they filled in and sent back.
- **All splits:** every split that includes Stavi, grouped by month, newest month first.
  - Each month's header shows the full bills total, the number of splits, Stavi's share, and
    whether the month is settled ("You are owed €X", "You owe €X" or "All settled").
  - Only one month is open at a time. The current month starts open, even with no splits yet.
    Opening another closes it; tapping the open one closes it too.

## Non-goals

- No editing or cancelling of pending items, and no settling up from the kiosk.
- No history of rejected items. Rejecting deletes the item, so it just leaves Pending.
- No support for a second kiosk person. The kiosk stays tied to Stavi, as the balance line is.

## Rules

- A split includes Stavi when they paid it or are one of the people it is split with.
- Stavi's share is their part of the bill, whoever paid.
- Settled counts only what is between Stavi and the owner, so the months add up to the balance
  line. "Settle up" can't settle a share between Stavi and Harry or Alex, so counting those would
  leave a month open forever. Such splits are still listed, with their amounts.
  When one is still open in an otherwise settled month, the header reads "Settled with Eftihis".
- A month with open debts both ways that cancel out is not settled: it reads "Evens out, not
  settled yet".
- Trip splits are included, under the month of their date.
- The owner is called Eftihis and Stavi is "You".
- Amounts are not blurred, matching the kiosk balance line.

## Constraints

- All splits uses the split list the balance line already loads, so it costs no extra reads.
- Pending needs a new Firestore query: documents in `adjustments-temp` whose `createdByUid` is the
  signed-in user. The access rules live only in the Firebase console, so the owner must check that
  the kiosk may read its own documents there. Until then Pending shows its error line with
  "Try again"; the rest of the tab works.
- Follows DESIGN.md: hairline ledger rows on the ground, the shared segmented switch, 44px targets.

## Approaches

1. **Third bottom tab (picked).** Requests need an answer and have a badge; Splits is for looking.
2. Fold Requests into the new tab as a third view. A simpler bar, but requests are easier to miss.

## Left to the builder

File layout, loading and error states (as on the kiosk's Requests), and tests.
