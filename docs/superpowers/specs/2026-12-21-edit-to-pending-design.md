# Editing a transaction into a later month makes it pending

Date: 2026-12-21 · Status: approved in conversation · Size: small change

## Why

A ticket is logged in the month it is used. When the event moves to next month, the transaction's
date has to move too. Adding a transaction for another month already makes it pending, but editing
one saved it straight away and created the next month's record early. In December, January should
not exist.

## Behaviour

- Saving an edit dated in a month **later than the current one** takes the transaction out of its
  month and puts it in Splitz › Incoming, in one batch. No month record is created.
- The form says so before saving, and the button reads "Move to pending".
- Description, category, comment, amount and split are kept. The split is off the balance and the
  kiosk's list until the item is accepted, then comes back once.
- A split somebody has already settled stays settled. Its amounts are locked in review, as they
  are in the edit form, and it keeps its transaction id so the settle-up history still finds it.
- Accepting is manual, like every other item the admin added.

## Unchanged

- Edits to an earlier month, or within the current one, save directly.
- Edits that leave a transaction in the later month it is already in save directly.
- Transactions linked to a trip or a grouped one-off save directly: they never create a month.

## Approaches

- **A. Move it to the pending queue (picked).** Same queue and same accept step as adding.
- **B. Keep the transaction and flag it as waiting.** Every total, balance and list would have to
  skip flagged ones. Dropped.

## Known limit

If one person has already paid the bill, that debt is hidden until the item is accepted, so a
settle-up before then does not include it.
