# One-offs that hold purchases Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let a one-off hold linked transactions (like a trip does) while living in Budget › One-offs, where it expands to show them.

**Architecture:** A new `isGroup` flag on the existing `adjustments` document. Transactions link through the existing `adjustmentId`, so `TransactionService` already keeps the one-off's `amount` in step and splits already reach Splitz. The work is UI: the Add forms, the transaction's link picker, the One-offs list and the edit sheet. One helper, `holdsPurchases()`, answers "is this a trip or a grouped one-off" everywhere the code currently asks `isTrip` for that reason.

**Tech Stack:** Angular 22 standalone + signals (zoneless), signal forms, TanStack Query, Tailwind 4, Vitest via `ng test`.

**Spec:** `docs/superpowers/specs/2026-12-10-grouped-one-offs-design.md`

## Global Constraints

- Do not change `src/app/services/transaction-service.ts`. Linking by `adjustmentId` already skips the month counter and increments the adjustment's `amount`.
- A grouped one-off is always `isTrip: false, isGroup: true, adjType: false`; open/closed is `isSelectable`. New ones start open with `amount: 0`.
- Existing Firestore docs have no `isGroup`; read it as `false`. No migration.
- Copy: the create switch is labelled **"Holds several purchases"**; the link picker reads **"Add to a trip or one-off"**; the edit button in the expanded row reads **"Edit one-off"**.
- Linked transactions use the trip category list (`TRIP_CATEGORY_NAMES`, which includes `Gifts`). Unchanged from trips.
- Kiosk flows are untouched.
- Never write to production Firestore while testing manually (PRODUCT.md, PLAT-1).
- Setup once: `npm ci`; `src/environments/` is gitignored, so create `environment.ts` and `environment.development.ts` there, each `export const environment = { production: false, apiKey: 'test-placeholder' };`, then `node scripts/write-version.js`. Run one spec with `npx ng test --watch=false --include <path>`; run all with `npx ng test --watch=false`.

## Review Focus

1. **Stale total on edit.** Saving a grouped one-off's title or dates must not write `amount` back (it would undo purchases logged since the sheet opened). Test in Task 5.
2. **Closed one-offs in the picker.** A closed grouped one-off, and any plain one-off, must not appear as a link target. Test in Task 3.
3. **Filters and totals.** A grouped one-off is an expense: it counts under Out/Spent, hides under the Income filter, and its year is its end date's year. Test in Task 4.
4. **Plain one-offs keep their behaviour.** Tapping a plain one-off still opens the edit sheet directly; only grouped ones expand. Test in Task 4.
5. **Add form reset.** After adding a grouped one-off, the form returns to a plain one-off (switch off, amount field back), as after any add. Test in Task 2.

---

### Task 1: Data: `isGroup` flag and `holdsPurchases()`

**Files:**
- Modify: `src/app/models/adjustments.model.ts`
- Create: `src/app/models/adjustments.model.spec.ts`
- Modify: `src/app/services/adjustment-service.ts` (`NewAdjustmentInput`, `mapAdjustment`, `createAdjustment`, `updateAdjustment`)
- Modify: `src/app/models/export.model.ts:32-33`, `src/app/components/settings-modal.component/data-export-setting.component.ts:120-140`

**Interfaces:**
- Produces: `Adjustment.isGroup?: boolean`; `NewAdjustmentInput.isGroup?: boolean`; `export function holdsPurchases(a: { isTrip?: boolean; isGroup?: boolean }): boolean` in `adjustments.model.ts`; export row field `isGroup: boolean`.

- [ ] **Step 1: Write the failing test** in `adjustments.model.spec.ts`

```ts
describe('holdsPurchases', () => {
  it('is true for a trip and for a grouped one-off', () => {
    expect(holdsPurchases({ isTrip: true })).toBe(true);
    expect(holdsPurchases({ isGroup: true })).toBe(true);
  });
  it('is false for a plain one-off, including one with no flags stored', () => {
    expect(holdsPurchases({ isTrip: false, isGroup: false })).toBe(false);
    expect(holdsPurchases({})).toBe(false);
  });
});
```

- [ ] **Step 2: Run it, expect FAIL** (`holdsPurchases` not exported): `npx ng test --watch=false --include src/app/models/adjustments.model.spec.ts`
- [ ] **Step 3: Implement.** Add `isGroup?: boolean` to `Adjustment` and `holdsPurchases` to the model file. In `AdjustmentService`: `mapAdjustment` reads `isGroup: Boolean(data['isGroup'])`; `createAdjustment` writes `isGroup: input.isGroup ?? false`; `updateAdjustment` does **not** write `isGroup` (an edit never changes it, and `updateDoc` keeps unmentioned fields). Export: add `isGroup: boolean` to the export model next to `isTrip`, filled with `adjustment.isGroup ?? false`.
- [ ] **Step 4: Run it, expect PASS.** Then `npx ng build` compiles.
- [ ] **Step 5: Commit** `Store whether a one-off holds purchases`

### Task 2: Add › One-off: "Holds several purchases"

**Files:**
- Modify: `src/app/components/create-transaction.component/create-transaction.models.ts` (`AdjustmentFormModel`, `defaultAdjustmentModel`)
- Modify: `src/app/components/create-transaction.component/transaction-payload.ts:160-183` (`buildAdjustmentPayload`)
- Modify: `src/app/components/create-transaction.component/adjustment-fields.component.ts`
- Modify: `src/app/components/create-transaction.component/create-adjustment-form.component.ts`
- Test: `transaction-payload.spec.ts`, `create-adjustment-form.component.spec.ts`

**Interfaces:**
- Consumes: `holdsPurchases`, `NewAdjustmentInput.isGroup` (Task 1).
- Produces: `AdjustmentFormModel.isGroup?: boolean` (default `false`); `AdjustmentFieldsComponent.groupChange = output<boolean>()`; `CreateAdjustmentFormComponent.setIsGroup(value: boolean): void`.

- [ ] **Step 1: Write the failing tests.**

In `transaction-payload.spec.ts`:
```ts
it('builds a grouped one-off as an open expense with no amount and no split', () => {
  const result = buildAdjustmentPayload(
    { description: ' Christmas 2026 ', amount: 50, startDate: '2026-12-01', endDate: '2026-12-24', isTrip: false, isGroup: true, isSelectable: true },
    { goesSplitzes: true, splitWith: [2], paidById: 'me', customSplitMode: false, customSplitAmounts: {} },
    true,
  );
  expect(result).toEqual({ ok: true, payload: expect.objectContaining({
    description: 'Christmas 2026', amount: 0, isAddition: false, isTrip: false, isGroup: true, isSelectable: true,
  }) });
});
```

In `create-adjustment-form.component.spec.ts`, a second `describe` that sets `isTrip` to `false`:
```ts
it('hides the amount and starts open when it holds several purchases', async () => {
  component.setIsGroup(true);
  await fixture.whenStable();
  const el = fixture.nativeElement as HTMLElement;
  expect(el.querySelector('#adj-amount')).toBeNull();
  expect(el.textContent).toContain('Accepting expenses');
  expect(el.textContent).not.toContain('Income');
  expect(component.adjustmentModel()).toEqual(expect.objectContaining({ isGroup: true, isSelectable: true, amount: 0 }));
});

it('goes back to a plain one-off after adding a grouped one', async () => {
  // AdjustmentService stubbed: { createAdjustment: vi.fn().mockResolvedValue('id') }
  component.setIsGroup(true);
  component.adjustmentModel.update((m) => ({ ...m, description: 'Christmas' }));
  await component.onSubmit(new Event('submit'));
  await fixture.whenStable();
  expect(component.adjustmentModel().isGroup).toBe(false);
  expect((fixture.nativeElement as HTMLElement).querySelector('#adj-amount')).not.toBeNull();
});
```

- [ ] **Step 2: Run both specs, expect FAIL.**
- [ ] **Step 3: Implement.**
  - `buildAdjustmentPayload`: with `holds = holdsPurchases(model)`, amount is `0` and the split is ignored when `holds`; `isAddition` is `false` when `holds`; pass `isGroup: model.isGroup ?? false`.
  - `AdjustmentFieldsComponent`: when `!model().isTrip`, after Title, a Yes/No segment labelled "Holds several purchases" (same markup as the "Accepting expenses" segment) emitting `groupChange`. Hide the amount block and the Income/Expense segment when `holdsPurchases(model())`; show "Accepting expenses" when `holdsPurchases(model())` (today: `isTrip`). Add `isGroup?: boolean` to its local model interface.
  - `CreateAdjustmentFormComponent`: `setIsGroup(value)` sets `isGroup`, `isSelectable: value`, `amount: value ? 0 : m.amount`, and `isAddition` to `false` when `value`. Wire `(groupChange)`. Hide `<app-split-fields>` when `holdsPurchases(adjustmentModel())`. Success message for a grouped one-off: `One-off added: <title>` (unchanged). Reset after submit uses `defaultAdjustmentModel()` (so `isGroup: false`).
- [ ] **Step 4: Run both specs, expect PASS.**
- [ ] **Step 5: Commit** `Add a one-off that holds several purchases`

### Task 3: Link a transaction to a grouped one-off

**Files:**
- Modify: `src/app/components/create-transaction.component/create-transaction.models.ts`
- Modify: `src/app/components/create-transaction.component/create-transaction-form.component.ts:145-195, 370-372, 420-425`
- Test: `create-transaction.models.spec.ts`

**Interfaces:**
- Consumes: `Adjustment.isGroup` (Task 1).
- Produces: `export function linkTargets(adjustments: Adjustment[]): Adjustment[]` and `export function linkTargetLabel(a: Adjustment): string` in `create-transaction.models.ts`.

- [ ] **Step 1: Write the failing tests.**

```ts
describe('linkTargets', () => {
  const a = (id: string, extra: Partial<Adjustment>): Adjustment =>
    ({ id, title: id, adjType: false, amount: 0, startDate: new Date(), endDate: new Date(), ...extra });
  it('lists open trips and open grouped one-offs only', () => {
    const list = [
      a('Rome', { isTrip: true, isSelectable: true }),
      a('Paris', { isTrip: true, isSelectable: false }),
      a('Christmas', { isGroup: true, isSelectable: true }),
      a('Birthdays', { isGroup: true, isSelectable: false }),
      a('Laptop', {}),
    ];
    expect(linkTargets(list).map((t) => t.id)).toEqual(['Rome', 'Christmas']);
  });
});
describe('linkTargetLabel', () => {
  it('marks grouped one-offs so they read apart from trips', () => {
    expect(linkTargetLabel({ title: 'Christmas', isGroup: true } as Adjustment)).toBe('Christmas (one-off)');
    expect(linkTargetLabel({ title: 'Rome', isTrip: true } as Adjustment)).toBe('Rome');
  });
});
```

- [ ] **Step 2: Run, expect FAIL.**
- [ ] **Step 3: Implement** the two functions (keep input order), then in the form replace `selectableTrips` with `linkTargets(...)` (rename the computed `linkTargets` → e.g. `targets`), and use `linkTargetLabel` for option text and in `moreSummary` (fallback text `'Trip or one-off'`). Copy changes: group label `Trip` → `Trip or one-off`; segments `No trip` / `Add to a trip` → `None` / `Add to a trip or one-off`; placeholder `Pick a trip or one-off`; sr-only label `Which trip or one-off`; empty message `Nothing is accepting expenses. Add a trip, or a one-off that holds purchases, from the tabs above, or reopen one in Budget.`
- [ ] **Step 4: Run, expect PASS.** `npx ng build` compiles.
- [ ] **Step 5: Commit** `Link a transaction to a trip or a one-off`

### Task 4: Budget › One-offs: expand a grouped one-off

**Files:**
- Modify: `src/app/components/adjustment-card.component/adjustment-card.component.ts`
- Modify: `src/app/components/recent-transactions/recent-transactions.ts`
- Modify: `src/app/components/singles-view/singles-view.ts:175-185, 225-235`
- Test: `src/app/components/singles-view/singles-view.spec.ts`, `singles-view.util.spec.ts`

**Interfaces:**
- Consumes: `holdsPurchases` (Task 1); `TransactionService.fetchTripTransactions(adjustmentId)` (exists).
- Produces: `AdjustmentCardComponent` inputs `expandable = input(false)`, `expanded = input(false)`; `RecentTransactionsComponent` inputs `startExpanded = input(false)`, `heading = input('Recent')`; `SinglesViewComponent.expandedId = signal<string | null>(null)`.

- [ ] **Step 1: Write the failing tests.**

`singles-view.util.spec.ts`:
```ts
it('counts a grouped one-off as spending and hides it under Income', () => {
  const group = { id: 'x', title: 'Christmas', adjType: false, amount: 120, startDate: new Date('2026-12-01'), endDate: new Date('2026-12-24'), isGroup: true };
  expect(singlesTotals([group]).outgoing).toBe(120);
  expect(filterSingles([group], 'addition', null)).toEqual([]);
  expect(filterSingles([group], null, 2026)).toEqual([group]);
});
```

`singles-view.spec.ts`: add `Christmas` (`isGroup: true, isSelectable: true`, id `'xmas'`) to a list used by a new `describe`, providing `{ provide: QueryClient, useValue: new QueryClient() }` and `{ provide: TransactionService, useValue: { fetchTripTransactions: vi.fn().mockResolvedValue([]) } }`. Tests:
- `tapping a grouped one-off expands it instead of editing`: click its card button; `edit` not emitted; `[data-testid="group-panel"]` present; `fetchTripTransactions` called with `'xmas'`; card button has `aria-expanded="true"`.
- `tapping it again collapses it`: second click; panel gone.
- `Edit one-off in the panel opens the edit sheet`: click `[data-testid="edit-group"]`; `edit` emitted with the Christmas adjustment.
- `a plain one-off still opens edit directly`: click `Car`'s card; `edit` emitted with `Car`; no panel.

- [ ] **Step 2: Run both specs, expect FAIL.**
- [ ] **Step 3: Implement.**
  - Card: when `expandable()`, the button gets `aria-expanded`, a chevron at the end (the 20×20 chevron path used in `singles-view`'s year toggle, rotated when `expanded()`), and the Open/Closed badge (today shown for `isTrip`; show it when `holdsPurchases(adjustment())`). Icon for a grouped one-off: a simple gift-box stroke glyph in the same 24×24 stroke style.
  - `RecentTransactions`: `expanded` becomes `linkedSignal(() => this.startExpanded())`; the heading text comes from `heading()`.
  - `SinglesView`: card `(cardClick)` toggles `expandedId` for `adjustment.isGroup`, else emits `edit`. Pass `[expandable]="!!adjustment.isGroup"` and `[expanded]="expandedId() === adjustment.id"`. When expanded, under the card render `<div data-testid="group-panel">` with `<app-recent-transactions [adjustmentId]="adjustment.id" [startExpanded]="true" heading="Purchases" />` and a secondary button `data-testid="edit-group"` "Edit one-off" (style: the `Clear filters` button) emitting `edit`. One open at a time.
  - Budget page needs no change: `singleAdjustments` already includes every non-trip adjustment.
- [ ] **Step 4: Run both specs, expect PASS.** Also re-run `budget-page.spec.ts`.
- [ ] **Step 5: Commit** `Expand a one-off to see its purchases`

### Task 5: Edit a grouped one-off

**Files:**
- Modify: `src/app/components/edit-adjustment.component/edit-adjustment.component.ts` (template inputs, `deleteText`, `onSubmit`)
- Modify: `src/app/components/edit-adjustment.component/adjustment-edit-fields.component.ts`
- Modify: `src/app/components/edit-adjustment.component/adjustment-edit-options.component.ts`
- Test: `edit-adjustment.component.spec.ts`

**Interfaces:**
- Consumes: `holdsPurchases` (Task 1); `AdjustmentService.updateAdjustment(id, input)` with `amount?: number` (exists).
- Produces: `AdjustmentEditFieldsComponent.holdsPurchases = input(false)`; `AdjustmentEditOptionsComponent` input `editingTrip` renamed `holdsPurchases`.

- [ ] **Step 1: Write the failing tests** (stub `AdjustmentService` with `updateAdjustment: vi.fn().mockResolvedValue(undefined)` in this spec's providers):

```ts
const christmas = { id: 'x', title: 'Christmas', adjType: false, amount: 85, startDate: new Date('2026-12-01'), endDate: new Date('2026-12-24'), isGroup: true, isSelectable: true };

it('edits a grouped one-off by name, dates and Accepting expenses only', async () => {
  fixture.componentRef.setInput('adjustment', christmas);
  await fixture.whenStable();
  const el = fixture.nativeElement as HTMLElement;
  expect(el.querySelector('#adj-edit-amount')).toBeNull();
  expect(el.textContent).toContain('Accepting expenses');
  expect(el.textContent).not.toContain('Income');
  expect(el.textContent).not.toContain('Trip');
});

it('saves without writing the total back', async () => {
  fixture.componentRef.setInput('adjustment', christmas);
  await fixture.whenStable();
  await component.onSubmit(new Event('submit'));
  expect(updateAdjustment).toHaveBeenCalledWith('x', expect.objectContaining({ amount: undefined, isTrip: false, isSelectable: true }));
});

it('names its total when asking to delete it', async () => {
  fixture.componentRef.setInput('adjustment', christmas);
  await fixture.whenStable();
  expect(component.deleteText().message).toBe("The one-off and its €85.00 total will be removed. This can't be undone.");
});
```

- [ ] **Step 2: Run, expect FAIL.**
- [ ] **Step 3: Implement.** `holds = computed(() => holdsPurchases(this.adjustment()))`. Pass it to the fields (`[holdsPurchases]`, amount hidden when `isTrip() || holdsPurchases()`; labels stay "Description"/"Start date" for a one-off) and to the options (`[holdsPurchases]`: hides Type and Trip; "Accepting expenses" shows when `isTrip() || holdsPurchases()`). `onSubmit` skips the amount check and sends `amount: undefined` when `holds()`. `deleteText` for a grouped one-off: `The one-off and its ${euros(amount)} total will be removed.` plus the existing suffix. Existing trip tests must still pass.
- [ ] **Step 4: Run, expect PASS.** Then the full suite `npx ng test --watch=false` and `npx ng build`.
- [ ] **Step 5: Commit** `Edit a one-off that holds purchases`
