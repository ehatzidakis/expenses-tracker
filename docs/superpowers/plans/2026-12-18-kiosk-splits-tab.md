# Kiosk Splits Tab Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A third kiosk tab where Stavi sees what they sent that is still waiting, and every split that includes them, by month.

**Architecture:** A pure model file turns the split list the kiosk already loads into month groups seen from Stavi's side. Two small list components (pending, months) sit under a wrapper with a segmented switch, shown by the kiosk shell for a new `splits` tab. Pending uses one new Firestore query.

**Tech Stack:** Angular 22 signals (zoneless), TanStack Query, Firebase Firestore lite, Tailwind 4, Vitest via `ng test`.

**Spec:** `docs/superpowers/specs/2026-12-18-kiosk-splits-tab-design.md`

## Global Constraints

- Branch `kiosk-splits-tab`, from `origin/main` at 408a33d. Commit only when the user asks.
- Run tests from PowerShell in `C:\Users\...` (uppercase drive): `npx ng test --watch=false [--include <spec>]`.
- Prettier (`printWidth` 100, single quotes), `--end-of-line auto`; don't reformat untouched lines. Never delete commented-out code.
- View only: no edit, cancel or settle actions on this tab.
- Owner is "Eftihis", Stavi is "You". Amounts are `€` with `number: '1.2-2'`, tabular, and not blurred.
- Ledger rows on the ground between `divide-ink/10` hairlines; tappable things at least 44px; chevrons turn in 200ms.
- Dates are `YYYY-MM-DD` strings. Take the month with `slice(0, 7)`, never through `Date` or UTC.

## Review Focus

- **Opening a month below a long open one:** the list above collapses, and the tapped header must stay under the finger. Task 3.
- **Debts both ways that cancel out:** the month is "Evens out, not settled yet", not "All settled". Task 1.
- **A custom split where Stavi's share is €0:** nothing is owed, so it must not hold the month open. Task 1.
- **Firestore refuses the pending query** (console rules not updated): Pending shows its error, All splits still works. Task 3.
- **The owner accepts an item while the kiosk app is open:** opening the tab shows it gone from Pending and present in All splits, not missing from both. Task 3.

---

### Task 1: Month groups from Stavi's side

**Files:**
- Create: `src/app/components/kiosk-shell/kiosk-splits.model.ts`, `kiosk-splits.model.spec.ts` (same folder)
- Modify: `src/app/models/splitz.model.ts`, `src/app/components/create-transaction.component/kiosk-balance.component.ts`

**Interfaces (produces):**

```ts
// splitz.model.ts; kiosk-balance.component.ts uses it in place of its own name lookup
export const KIOSK_PERSON_ID: number; // Stavi's id in PEOPLE, falling back to PEOPLE[0]

// kiosk-splits.model.ts
export interface KioskSplitRow {
  id: string; date: string; description: string; category: string;
  payer: string;        // 'You', 'Eftihis' or the person's name
  total: number;        // full bill
  openDebts: string[];  // [] means settled
}
export type KioskMonthStatus = 'settled' | 'settled-with-owner' | 'owed' | 'owes' | 'even';
export interface KioskSplitMonth {
  key: string;          // '2026-12'
  total: number; share: number;
  balance: number;      // positive: Eftihis owes Stavi
  status: KioskMonthStatus;
  rows: KioskSplitRow[];  // newest first, via compareNewestFirst
}
export function includesPerson(tx: Transaction, personId: number): boolean;
export function personShare(tx: Transaction, personId: number): number;
export function kioskSplitMonths(
  transactions: readonly Transaction[], currentMonth: string, personId?: number, // KIOSK_PERSON_ID
): KioskSplitMonth[];   // newest month first
export function currentMonthKey(now?: Date): string; // local time
```

**Rules:**
- `includesPerson`: `paidBy === personId` or in `splitBy`.
- `personShare`: custom split uses `customSplitAmounts[personId] ?? 0`; otherwise, when in `splitBy`, `floor(total / (splitBy.length + 1) * 100) / 100`, the base share `computeSplitDebtEntries` gives; otherwise 0.
- Debts come from `computeSplitDebtEntries`. Open means unpaid with amount above 0. Copy, owner's debt first: `Owed to you €32.10`, `You owe €32.10`, `Harry owes you €5.00`, `You owe Harry €5.00`.
- Balance and status use owner debts only. No open owner debts: `settled`, or `settled-with-owner` if a debt with someone else is open. Otherwise by sign of balance: `owed`, `owes`, `even`.
- Sums are rounded to cents. `currentMonth` is always in the result, with zeros and `settled` when empty.

- [ ] **Step 1: Write the failing tests** in `kiosk-splits.model.spec.ts`, with a `split(overrides)` helper defaulting to `{ paidBy: 1, splitBy: [1], totalAmount: 20, date: '2026-12-05' }`:
  - `leaves out splits without Stavi`: `paidBy: 'me', splitBy: [3]` gives one empty December month; `paidBy: 1, splitBy: [3]` is included with share 0.
  - `groups by month, newest first, and always has the current month`: dates `2026-10-31`, `2026-11-01`, current `2026-12` give keys `['2026-12', '2026-11', '2026-10']`; December has no rows, total 0, status `settled`.
  - `adds up the full bills and Stavi's share`: 20 split two ways plus 10 split three ways (`splitBy: [1, 2]`) give total 30, share 13.33.
  - `reads the balance from Stavi's side`: paid by Stavi gives balance 10, `owed`, row `['Owed to you €10.00']`; paid by `'me'` gives -10, `owes`, `['You owe €10.00']`.
  - `is settled once the debtor paid`: paid by Stavi with `splitPaidPersonIds: [0]` gives `settled`, `openDebts` `[]`.
  - `keeps a month open when debts cancel out`: one of each gives balance 0, `even`.
  - `does not let a share with someone else hold the month open`: `paidBy: 1, splitBy: [1, 3], totalAmount: 30, splitPaidPersonIds: [0]` gives `settled-with-owner`, `['Harry owes you €10.00']`.
  - `ignores a zero custom share`: `paidBy: 'me'`, custom `{ me: 20, 1: 0 }` gives `settled`, share 0.
  - `matches the balance line`: over a mixed list, the sum of month balances equals `-netWithMe` for Stavi from `SplitzService.computePersonSummaries` (provide `TransactionService` as `{}`).
  - `currentMonthKey(new Date(2026, 11, 1, 0, 30))` is `'2026-12'`.
- [ ] **Step 2:** Run `npx ng test --watch=false --include src/app/components/kiosk-shell/kiosk-splits.model.spec.ts`. Expected: FAIL, module not found.
- [ ] **Step 3: Implement** the interfaces above, and switch the balance component to `KIOSK_PERSON_ID`.
- [ ] **Step 4:** Run it again. Expected: PASS.

### Task 2: Read back what Stavi submitted

**Files:**
- Modify: `src/app/services/transaction-service.ts`, `src/app/components/create-transaction.component/create-transaction-form.component.ts` (kiosk submit), `src/app/components/kiosk-shell/kiosk-request-editor.component.ts` (`onSend`)
- Test: `src/app/services/transaction-service.spec.ts`, `src/app/components/kiosk-shell/kiosk-request-editor.component.spec.ts`

**Interfaces (produces):**
- `selectKioskSubmissions(items: readonly PendingTransaction[]): PendingTransaction[]` - keeps `sourceRole === 'kiosk'`, newest date first (reverse of `comparePendingTransactionsByDate`), without changing the input.
- `TransactionService.fetchKioskSubmissions(): Promise<PendingTransaction[]>` - `adjustments-temp` where `createdByUid == uid`, mapped by `toPendingTransaction`, through `selectKioskSubmissions`. Signed out: throws the service's existing "You are signed out. Please sign in again." error.
- `TransactionService.getKioskSubmissionsQuery()` - key `['kioskSubmissions']`, `staleTime: 0`, `refetchOnWindowFocus: true`, since the owner accepts and rejects on another device. Not added to the persisted queries.

- [ ] **Step 1: Write the failing tests:** `selectKioskSubmissions` drops an admin item, keeps an `answered` one and returns December before November; after `onSend`, the editor calls `invalidateQueries` with `{ queryKey: ['kioskSubmissions'] }`.
- [ ] **Step 2:** Run both specs. Expected: FAIL.
- [ ] **Step 3: Implement**, and invalidate `['kioskSubmissions']` beside the existing invalidations in the form's kiosk submit and the editor's `onSend`.
- [ ] **Step 4:** Run both specs. Expected: PASS.

### Task 3: The Splits tab

**Files:**
- Create in `src/app/components/kiosk-shell/`: `kiosk-pending-list.component.ts`, `kiosk-split-months.component.ts`, `kiosk-splits.component.ts`, `kiosk-splits.component.spec.ts`
- Modify: `kiosk-tab-bar.component.ts`, `kiosk-shell.component.ts`, `kiosk-shell.component.spec.ts`, `DESIGN.md`, `PRODUCT.md`

**Interfaces:**
- Consumes: Tasks 1 and 2; `SplitzService.getSplitTransactionsQuery()`; `SyncMarkerService.checkForRemoteChanges(true)`.
- Produces: `KioskTab = 'new' | 'requests' | 'splits'`; `<app-kiosk-splits />`; `<app-kiosk-pending-list [query]>`, taking the submissions query from the wrapper so it runs once; `<app-kiosk-split-months />`.

**Look and copy:**
- Tab bar: label "Splits", the scissors icon from `tab-bar.component.ts`, no badge.
- Switch: `SEGMENT_*` styles, two columns, `role="tablist"`, "Pending" (opens first) and "All splits". Pending shows its count in plain `text-ink-3`, not the cherry badge: nothing needs doing.
- Pending row: description; meta `12 Dec · Eating out` plus the comment in quotes, italic, as in Requests; amount from `getPendingTransactionTotalAmount`. Above the list: "Waiting for Eftihis to accept." Empty: "Nothing waiting."
- Month header: a full-width button with `aria-expanded` and `aria-controls`. `December 2026` and the total with a chevron; then `5 splits · your share €206.15` (`1 split`); then the status: "You are owed €X" (avocado ink), "You owe €X" (ink), "Evens out, not settled yet" (ink-2), "All settled" or "Settled with Eftihis" (ink-3). The empty current month shows only "No splits yet", as its second line, and opens to nothing further.
- Split row: description and total; meta `12 Dec · Eating out · You paid`; on the right under the total, each open debt on its own line, or "Settled" in avocado ink.
- Loading, error ("Couldn't load … Check your connection and try again." with a secondary "Try again" calling `refetch()`) and list styles follow `splitz-history.component.ts`. Each view handles its own.

**Behaviour:**
- `openMonth = signal<string | null>(currentMonthKey())`; `toggle(key, event)` opens `key`, or sets null when it is open.
- Keep the tapped header in place: read its `getBoundingClientRect().top` before the change, and in `afterNextRender` call `window.scrollBy(0, after - before)` when they differ.
- The wrapper calls `checkForRemoteChanges(true)` in its constructor: one read, and the splits reload only if something changed.

- [ ] **Step 1: Write the failing tests.** In `kiosk-splits.component.spec.ts`, with stubbed `TransactionService`, `SplitzService` and `SyncMarkerService`:
  - opens on Pending with its items and count, and calls `checkForRemoteChanges(true)` once;
  - All splits: the current month is `aria-expanded="true"` and the rest `"false"`; opening November closes December; tapping November again leaves none open;
  - only the open month's rows are in the DOM;
  - stub the tapped header's `getBoundingClientRect().top` as 500 then 180: `window.scrollBy` is called with `(0, -320)`;
  - with the submissions query in error, Pending shows `role="alert"` and "Try again" calls `refetch`; All splits still lists months.

  In `kiosk-shell.component.spec.ts`: the tab bar shows New, Requests, Splits in that order, and tapping the third emits `'splits'`.
- [ ] **Step 2:** Run both specs. Expected: FAIL.
- [ ] **Step 3: Implement** the three components and the tab. Change the shell's `@else` to a `@switch` so Requests and Splits are separate cases.
- [ ] **Step 4:** Run both specs. Expected: PASS.
- [ ] **Step 5: Docs.** Add a short "Kiosk splits" section after "Kiosk requests" in `DESIGN.md`; add "see what is still pending and their splits by month" to the kiosk user in `PRODUCT.md`.
- [ ] **Step 6: Check everything.** Run `npx ng test --watch=false` and `npx ng build`. Expected: all tests pass, the build succeeds. Then look at the tab at 390px wide with sample data: New, Requests and Splits fit, and opening a lower month keeps its header in place.

### After the build (the owner)

In the Firebase console, check that the Firestore rules let the kiosk read its own documents. If not, add this inside the existing `adjustments-temp` block:

```
allow read: if request.auth != null && resource.data.createdByUid == request.auth.uid;
```

Then sign in as Stavi on the phone and confirm Pending loads.
