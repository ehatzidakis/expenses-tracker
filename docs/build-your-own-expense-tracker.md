# Build a personal expenses tracker: instructions for Claude

You are helping someone build a private expenses tracker for their own household, from an empty folder to a deployed app on their phone. This file describes **what the app does and the rules it follows**. It does not prescribe a visual design. Work through it in order, one phase at a time, and check in with the user at the end of each phase.

The app is modelled on a working app that one person has used daily for over a year. The rules below come from that app. The "Pitfalls" notes record mistakes that app made and later had to fix. Build the fixed version from the start.

---

## 0. Before writing any code

### 0.1 Interview the user

Ask these questions first, a few at a time, and record the answers in a `PRODUCT.md` at the root of the new project. Don't assume an answer: these change the data model.

1. **Currency and number format.** Which currency? Which locale for formatting (for example `€1,234.56` or `1.234,56 €`)?
2. **Starting categories.** Which monthly spending categories to start with? Offer this list as a starting point: Supermarket, Medical, Personal, Eating out, Utilities, Takeaway, Tickets, Gaming, Pets, Travel, Subscriptions, Gym. Do any of them need subcategories? (Examples: Utilities → electricity, water, internet, mobile, maintenance, taxes, other. Tickets → theatre, cinema, concert, stand-up, escape room, other.) Tell the user this is only the first set: they can add, rename and retire categories in the app at any time (1.6).
3. **Monthly budget** for each category, and the **monthly income** (wage) to compare against.
4. **Trips.** Do they want trips tracked separately from normal months? Which trip categories? (Starting point: flights, accommodation, food, transport, gifts, activities, attractions, splurge, miscellaneous.)
5. **Optional modules** (section 3). Do they want:
   - **Splitz**: splitting costs with friends or a partner and tracking who owes whom?
   - **Second person**: a partner or flatmate with their own login who submits shared expenses for review?
   - **Push notifications** to the phone? (Needs the second-person module.)
6. **Stack and hosting.** If they have no preference, recommend the stack in 0.2.
7. **Devices.** Mainly phone? Which phone? (iPhone matters for push notifications and installing the app.)

### 0.2 Recommended stack (if the user has no preference)

The original app uses this, and it works well for one household at zero cost:

- **Frontend:** Angular (standalone components, signals) or any modern framework the user prefers. TanStack Query for data fetching and cache invalidation. Tailwind for styling.
- **Backend:** Firebase: Firestore for data, Firebase Auth (email and password) for sign-in. The free plan is enough.
- **Hosting:** Vercel or Firebase Hosting, free tier.
- **Install:** a PWA (web app manifest and service worker), added to the phone's home screen.
- **Tests:** Vitest for unit tests. Optionally Playwright for end-to-end tests.

Any equivalent stack is fine. What matters is the rules in sections 1 to 3.

### 0.3 Project setup rules (do these first)

- **Separate test data from real data from day one.** Use the Firebase Emulator Suite (or a second Firebase project) for development and tests. A local dev server must never write to the real data. The original app skipped this and spent months unable to test safely.
- Commit an `environment.example` file listing every config key, and git-ignore the real ones.
- Write a **seed script** that fills the emulator with realistic fake data: at least 12 months, a few trips and one-offs, a few custom categories (one archived), and (if enabled) splits and pending items.
- Put the **security rules** for the database in the repository and deploy them from there, not only from a web console.
- Show a DEV or PROD label somewhere in Settings so nobody confuses the two.
- Write a README that lets someone clone, run, test and deploy without asking questions.

---

## 1. Core concepts and rules

### 1.1 The month is the unit

The app's main job is to answer, at any moment: **"How am I doing this month?"** That means what has been spent, what is left in each category's budget, and how much is being saved. Every other feature serves that picture.

Three principles outrank new features:

1. **Numbers must be trustworthy.** Correct totals and the correct current month come first.
2. **Logging stays quick.** Adding an expense on a phone should take seconds. A missed expense breaks the monthly picture.
3. **Private by default.** This is personal financial data. Never put real figures in docs, screenshots or test fixtures.

### 1.2 Money

- **Store money as integer cents**, not floating-point numbers. Convert only for display. (The original app used floats with rounding everywhere and had cent-drift bugs.)
- Show money in one currency with two decimals, through **one shared money-display component**. That component also handles privacy mode (1.10).

### 1.3 Transactions

A transaction is one expense:

| Field | Notes |
|---|---|
| `id` | |
| `date` | Calendar date, `YYYY-MM-DD`. Decides which month it counts in. |
| `description` | Short text, for example a shop name. |
| `amount` | **The user's own share**, in cents. Equals the full bill unless it is split (section 3.1). |
| `categoryId` | The stable id of a category (1.6), never its name. |
| `subCategoryId` | **Required** when the category has active subcategories, otherwise absent. |
| `comment` | Optional, up to about 250 characters. |
| `tripId` | Optional. Links the transaction to a trip (1.7). |
| `createdAt`, `updatedAt` | Instants (timestamps). |

Rules:

- A transaction counts in the calendar month of its `date`.
- A transaction linked to a trip counts **only in the trip**, never in that month's category totals.
- Editing or deleting a transaction updates every total it touched: the old month or trip and the new one, if the date or trip changed.

### 1.4 Month records and totals

Each calendar month has a record, keyed by a **stable id `YYYY-MM`** (not an auto-generated id and not a free-text name like "October 2026").

A month record holds:

- the month's **wage** (income for that month), and
- optionally, cached per-category totals, stored as a map `{ [categoryId]: cents }`. Never use one fixed field per category: the original app did, and adding a category meant changing code and every month record.

**Source of truth:** the transactions. Choose one approach and tell the user which:

- **A. Compute totals from transactions** each time a month is opened. This is simplest and can never drift. Fine for a few thousand transactions.
- **B. Cache totals on the month record** and update them in the **same atomic write** as the transaction. Faster reads, but you must also build a **Reconcile** tool (1.12) that recomputes totals from transactions and repairs any drift.

The original app used B without Reconcile, and its totals drifted. It later had to rebuild every month from transactions.

### 1.5 Which month is "this month"

- "This month" is **today's calendar month**, from the device clock. It is never "the newest month record". The original app opened on a future month because a future-dated expense had created that month's record.
- Put the clock behind an injectable service so tests can fix the date.
- The app opens on the current month. Future months are marked "Upcoming".
- Averages over past months exclude the current, unfinished month.

### 1.6 Categories, budgets and wage

Categories and budgets are both data the user manages in Settings, and both follow the same rule: **a change applies from the current month onward, and past months keep what they had.**

#### Categories

- A category is a record: `id` (stable, generated once, never reused), `name`, `emoji`, optional `colour`, `kind` (`'monthly'` or `'trip'`), `archived`, a sort order, and an optional list of subcategories (each with its own stable `id`, `name`, `emoji` and `archived`).
- **Everything refers to categories by id**: transactions, month totals, budget periods, recurring templates. Names are only for display.
- In **Settings › Categories** the user can:
  - **Add** a category. It gets a budget (asked straight away) and appears in Add, the month view, All time and Charts from the current month onward. No code change and no deploy.
  - **Rename** it, or change its emoji or colour. History follows automatically, because the id doesn't change.
  - **Add, rename or archive subcategories.** Making subcategories required on a category that already has transactions must not break those old transactions: they stay valid without one.
  - **Archive** (retire) it. It disappears from the Add form and from budget periods from this month on, but past months still show it with their real spending and their budget at the time. Archived categories can be restored.
  - **Merge** one category into another (optional, later): moves its transactions in one atomic batch and updates any cached totals.
  - **Delete** only a category that has never been used. A used one can only be archived.
  - **Reorder** categories for the Add form's picker.
- **Trip categories** (1.7) are managed the same way, with `kind: 'trip'` and no budget.
- **Seed** the starting categories from the interview (0.1) on first sign-in.

#### Budgets

- Each active monthly category has a monthly budget. Their sum is the **total budget**.
- **Left to save** in a budget period = wage − total budget.
- **Budgets have history.** Store a list of budget periods, each with:
  - `from` (`YYYY-MM`, the first month it applies to),
  - a budget for every category active in that period, keyed by category id (so the period also records **which categories existed then**), and
  - the wage.

  A month is judged by the latest period whose `from` is on or before that month. A month before the first period uses the first period.
- **Category changes write budget periods too.** Adding a category adds it, with its budget, to the period for the current month. Archiving one removes it from that period. Both use the same save rule as the budget editor below, so the two editors never disagree.
- If a past month has spending in a category that its period doesn't list (for example, spending recorded before the category was given a budget), show that spending with "no budget" rather than hiding it.
- **Saving the budget editor** creates a period starting in the **current calendar month**:
  - If the latest period already starts this month, replace it.
  - If nothing changed, write nothing.
  - Otherwise, append a new period.

  Past months never change their over-or-under verdict because of a later edit.
- **All-time views use today's budget.** They exist to help decide whether today's budgets need adjusting.
- **Wage per month:** a new month record copies the current default wage. The user can override the wage of a single month (for a raise, unpaid leave or a bonus salary) without touching other months.
- In Settings, each category can show its history: budget changes, when it was added, and when it was archived (for example "€50 since June, €40 January–May, added January").

### 1.7 Trips

A trip is a container for travel spending:

- **Fields:** title, start date, end date, and an "open for new transactions" switch. A closed trip stops appearing in the Add form.
- Trip transactions use the trip categories (`kind: 'trip'`, managed in Settings like the monthly ones), not the monthly categories.
- **Trip total** = sum of its linked transactions. Show a per-category breakdown.
- Trip spending does **not** count toward any month's category budgets. It does count in all-time spending.
- Nice to have: when adding an expense dated inside an open trip's date range, suggest that trip.

### 1.8 One-offs

A one-off is a large or rare item that sits outside the monthly budget. It is either **income** (a bonus, a tax refund, a gift) or an **expense** (a laptop, a deposit).

- **Fields:** title, amount, type (income or expense), start date, end date.
- The end date must be on or after the start date. Validate this in the form.
- **Pick one rule for which month a one-off belongs to, and use it everywhere.** We recommend the end date. The original app used the end date in one view and the start date's year in another, so the two views disagreed.
- Default the type to **expense**. Defaulting to income caused wrong entries.
- Nice to have: an "expected / received" status for income, so a bonus that hasn't arrived yet isn't counted as saved.

### 1.9 Saved

- **Saved in a month** = that month's wage − that month's spending (trip spending excluded).
- **Saved all time** = (all wages + one-off income) − (all monthly spending + all one-off expenses + all trip spending).
- For the current month, label the figure "Saved so far", because on day 1 the whole wage looks saved.
- Over-budget states must use **words**, not only colour, for example "€12.40 over".

### 1.10 Privacy mode

A switch that blurs **every** money amount on every screen, for use in public. All amounts go through the shared money component (1.2), so none can be missed. Add a test that fails if a screen renders a raw amount outside that component. If a PIN is added, say clearly whether it is only a screen-privacy toggle or a real lock.

### 1.11 Recurring bills (quick-add templates)

Most months repeat the same bills. Templates make them one tap:

- **A template has:** label, emoji, description, category id, subcategory id, optional **fixed amount**, optional **day of month**, and a **monthly** flag. The user manages templates in Settings.
- Show templates as chips above the Add form. Tapping one prefills the form.
- A monthly template shows an **"added this month"** badge when a matching transaction already exists that month. Match on category and subcategory, or on text in the description.
- An **"Add all monthly"** button adds every monthly template not yet added:
  - Templates with a fixed amount post directly.
  - Templates without one (variable bills, such as electricity) go to a "needs amount" list, so the user can confirm the amount when the bill arrives.
- **Prefill the amount** of a variable bill with its last amount.
- A template whose category is archived stops showing, and is offered for re-pointing to another category.
- Later, consider real recurring rules (cadence, next due date, skip, pause), each generated with an idempotency key `ruleId_dueDate` so a bill can never post twice.

### 1.12 Data safety tools

- **Atomic writes.** Any action that changes several records must be one batch or transaction. Examples: saving a transaction together with its month or trip total, accepting a pending item, settling debts, merging categories.
- **Undo** for delete, decline and settle: a short undo bar before the write is final.
- **Export** to CSV and JSON. **Full backup and restore** to JSON (transactions, months, categories, one-offs, trips, budget periods, settlement history).
- **Reconcile** (if you chose approach B in 1.4): recompute every month and trip total from transactions, show the differences, and offer "Repair".
- A **Data health** list in Settings for problems such as a one-off whose end date is before its start date, or a transaction pointing at a category id that doesn't exist.
- **Fixing old data:** do it with a script that backs up first, prints its plan and asks for confirmation. Don't fix it by editing in the app, because app edits also move totals.

### 1.13 Screens (behaviour only; the visual design is up to the user)

Mobile-first, one column, usable with one thumb. Bottom tab bar:

1. **Budget.** A switch for Month | Trips | One-offs | All time.
   - **Month:** pick a month (previous and next arrows, plus a month and year picker). Show spent versus total budget, saved, days left (current month only), and each category with spent, budget and left or over, sorted by spend. Tap a category to see its transactions. Tap a transaction to edit it in a sheet.
   - **Trips:** a list of trips and each trip's breakdown.
   - **One-offs:** a list with filters for income or expense, with totals.
   - **All time:** total saved, total spent, a per-year breakdown, monthly averages per category versus today's budget (excluding the current month), and a month-by-month list.
2. **Add.** A switch for Transaction | One-off | Trip. Recurring chips appear on top. Date defaults to today. After saving, offer "Add another".
3. **Charts.**
   - Spending per month against that month's budget (the budget line steps when budgets change).
   - Saved per month.
   - Category averages against budget over a chosen range.
   - Average spend per merchant or subcategory, for example utility bills over time.
4. **Settings** (a sheet). Categories (1.6), budgets and wage with history, recurring templates, privacy mode, export and backup, data health, sign out, app version, and the DEV or PROD label.

Also: a recent transactions list with "Load more", and later a search screen (text, category, date range, amount range). Make text search ignore case and accents.

---

## 2. Build order (core)

Do the phases in order. Each phase ends with passing tests and a short demo to the user. Put money math and date math in **pure functions with unit tests** before building screens on them.

| Phase | Build | Done when |
|---|---|---|
| 1 | Project setup (0.3): emulator, seed script, environment example, README, test runner, security rules file | A fresh clone runs against the emulator with seeded data, and tests run. |
| 2 | Sign-in. Security rules: default deny, and only the owner can read or write. | A signed-in stranger sees "No access" and cannot read anything (rules tests in the emulator). |
| 3 | Data model and pure logic: cents, month keys, clock service, category records and seeding, budget period lookup, saved formulas | Unit tests cover month boundaries (31 Dec → 1 Jan, February, leap years), budget lookups (first month of a period, months before the first period, no history) and rounding. |
| 4 | Add transaction, and Budget › Month view | Adding, editing and deleting a transaction updates the month view correctly, including when the date moves to another month. |
| 5 | Settings › Categories, the budgets and wage editor with history, and per-month wage override | Adding a category needs no code change and shows up everywhere from this month on. Renaming keeps its history. Archiving hides it from Add but keeps past months intact. A budget change from this month leaves past months' verdicts unchanged (tests for all of these). |
| 6 | One-offs and trips | Trip spending is excluded from month budgets. A one-off appears in the right month. Date validation works. |
| 7 | All time and Charts | Totals match the formulas in 1.9. Averages exclude the current month. |
| 8 | Recurring templates (1.11) | "Add all monthly" never adds a template twice in a month. |
| 9 | Privacy mode, export, backup and restore, data health (and Reconcile if you chose 1.4 B) | With privacy on, no readable amount appears anywhere. Backup followed by restore reproduces identical totals. |
| 10 | PWA (manifest, icons, service worker), deploy, install on the phone | The app installs to the home screen and opens on the current month. |

After phase 10, ask the user which optional modules from section 3 they want, if they haven't decided yet.

---

## 3. Optional modules

Build these only if the user asked for them in 0.1. Each one must switch off cleanly: when a module is off, none of its screens, fields or buttons appear. Use a simple feature flag in config.

### 3.1 Splitz: splitting costs with people (optional)

Splitz tracks shared costs and who owes whom, inside the same app. It is not a separate ledger: a split expense is a normal transaction with extra split fields, and **only the user's own share counts toward their budget**.

#### People

- A list of people the user splits with. Each has an `id`, a `name` and an `archived` flag.
- **Store people as data the user manages in Settings** (add, rename, archive), the same way as categories (1.6), not hard-coded. The original app hard-coded them and needed a deploy to add someone.
- "Me" is the app's user. It is not in the people list.

#### Split fields on a transaction (and optionally on a one-off)

| Field | Notes |
|---|---|
| `isSplit` | `true` when split. |
| `paidBy` | `'me'` or a person id: who paid the whole bill. |
| `splitWith` | Person ids sharing the cost, excluding me. Participants = me + `splitWith`. The payer must be a participant. |
| `splitType` | `'even'` or `'custom'`. |
| `totalAmount` | The full bill, in cents. |
| `customShares` | For custom splits: the share per participant (`'me'` or a person id), in cents. |
| `amount` | **My share.** This is what counts in my budget. |
| `settledBy` | Ids of debtors who have paid their share (use a fixed key such as `'me'` for me). |

#### Share math

- **Even split.** With `n` participants, every other participant's share is the total divided by `n`, **rounded down to the cent**. **Me absorbs the remainder**, so the shares always add up to the total exactly.
  - Example: €10.00 split 3 ways gives the others €3.33 each and me €3.34.
- **Custom split.** The user enters each participant's share. The form blocks saving until the shares add up exactly to the total. It shows "€X remaining" or "€X over" while typing. My share becomes `amount`.
- With integer cents, all of this is exact.

#### Debts (derived, never stored)

Debts are computed from the split transactions. Don't store them separately.

- For each split transaction, every participant except the payer owes the payer their share. That gives one debt per debtor with the fields transaction, debtor, creditor, amount, and settled (whether the debtor is in `settledBy`).
- **Net balance with each person:** what they owe me, minus what I owe them, over unsettled debts. Positive means they owe me. Negative means I owe them.
- **Debts between two other people** also happen, for example when someone else paid and split with a third person. Show them as that person's debts to others, separate from their balance with me.

#### Settling up

- From a person's card: "**Settle up**" marks every unsettled debt between me and that person as settled, in both directions. First show a confirmation that lists the transactions involved.
- Settling writes the `settledBy` updates **and** one history record per settled debt in **one atomic batch**. Give each history record a deterministic id, `settlement-{transactionId}-{debtor}-{creditor}`, so a retry can't create duplicates.
- Settlement history records hold: transaction, description, date, debtor, creditor, amount, optional note, `settledAt`, and who recorded it.
- The **history view** groups records by settle-up event (records with the same `settledAt`), newest first.
- Offer **Undo** for a few seconds after settling.

#### Editing split transactions (pitfalls from the original app)

- Don't recompute the total from my share on save. Shares × participants doesn't equal the original total when there was a remainder cent, so totals crept up on every save.
- Touch the split fields only when the amount or the split actually changed. A comment-only edit must leave every balance untouched.
- If any participant has already settled, warn before an edit or delete changes amounts, and show who already paid what.
- Allow editing the payer, the participants and the split mode by reusing the Add form's split section.

#### Later improvements

- A per-person ledger.
- Partial settlement, allocated to the oldest debts first.
- A "Request payment" message shared through the phone's share sheet.
- Settling a whole trip at once.

#### Tests

- Odd-cent totals with 2, 3 and 4 participants.
- Custom splits.
- Paid by someone else.
- Debts between two other people.
- Settling one person leaves the others untouched.
- A settlement that fails partway leaves no change.

### 3.2 Second person and review queue (optional; most useful with Splitz)

A partner or flatmate gets a login with a limited **submitter** role. They can submit shared expenses, and the owner reviews them before they count.

- **Roles.** Owner (full access) and submitter. Store the role per user. An unknown user sees "No access", never the submitter screen. Enforce roles in the **database security rules**, not only in the app. A submitter can only:
  - create a pending item whose fields are validated (amount in a sensible range, an active category id, a short description, and the creator's own uid), and
  - read their own submissions, their own balance, and the active category list.
- **Submitter screen.** A reduced app: the Add form (no budgets), their **balance with the owner**, and a "My submissions" list with status (pending, accepted, declined with a reason).
- **Pending queue (Incoming).** Submissions land in the owner's Incoming list with a count badge. For each item the owner can:
  - **Accept**, optionally editing it first. Accepting creates the real transaction and removes the pending item in **one atomic write**. Store the pending item's id on the transaction so accepting twice can never create a duplicate.
  - **Decline**, with an optional reason and Undo.
- **Default split.** If Splitz is on, a submitted item defaults on accept to "paid by the submitter, split evenly between the submitter and me", unless the owner changes the split while reviewing.
- **Requests (owner → submitter).** The owner can send "please add the receipt for X". The request has a status: awaiting, answered or declined (with a reason). An answered request becomes a normal submission. Waiting requests show in Incoming with a label, but don't count in the badge.
- Link each submitter account to a person in the Splitz people list, so balances and default splits use the right person. Don't hard-code one person.
- Keep the queue for submissions and requests only. Don't use it as a scheduler for the owner's own future bills: that's what recurring rules (1.11) are for.

### 3.3 Push notifications (optional; needs 3.2)

- Notify the owner when a submission arrives, and the submitter when a request arrives or an item is declined. Show the pending count as the badge on the home screen icon.
- Web Push needs a small server to send the notifications. A free Cloudflare Worker works well and keeps Firebase on its free plan.
  - The Worker verifies the caller's Firebase ID token, stores push subscriptions per user, and sends notifications only to known users.
  - The private push key is a secret. It must never be committed.
- On iPhone, Web Push works only after the app is added to the home screen (iOS 16.4 or later).
- Add a notifications switch and a "send test notification" button in Settings.

---

## 4. Working agreements for Claude

- **One phase at a time.** Show the user what changed, and let them try it on their phone, before moving on.
- **Write the test first** for any money, date, split or totals logic.
- **Never test against the user's real data.** Use the emulator or the dev project.
- **Ask before a decision the user owns**, for example how a one-off counts by month, or whether privacy mode is a real lock. Write each decision down in `PRODUCT.md`.
- Keep a `docs/backlog.md` of ideas and known issues, each with the problem, the change and acceptance criteria, so future sessions can pick items up one at a time.
- The visual design is the user's call. Ask what look and feel they want, or build a clean default and refine it with them later.
