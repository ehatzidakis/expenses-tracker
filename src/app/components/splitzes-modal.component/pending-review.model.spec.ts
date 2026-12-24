import { describe, expect, it } from 'vitest';
import { PendingTransaction } from '../../services/transaction-service';
import { CreateSplitState } from '../create-transaction.component/split-fields.component';
import {
  buildPendingAcceptPayload,
  groupPendingByCategory,
  isAwaitingKiosk,
  needsAdminAttention,
  pendingStatusLabel,
  pendingToFormModel,
  pendingToSplitState,
} from './pending-review.model';

function pending(overrides: Partial<PendingTransaction> = {}): PendingTransaction {
  return {
    id: 'p1',
    date: '2026-09-18',
    description: 'Dinner',
    category: 'Supermarket',
    amount: 12,
    createdAt: '2026-09-18T10:00:00.000Z',
    sourceRole: 'admin',
    status: 'pending',
    ...overrides,
  };
}

const noSplit: CreateSplitState = {
  goesSplitzes: false,
  splitWith: [],
  paidById: 'me',
  customSplitMode: false,
  customSplitAmounts: {},
};

describe('pending review model', () => {
  it('uses the total amount of a split pending transaction in the form', () => {
    const model = pendingToFormModel(
      pending({ isSplit: true, amount: 6, totalAmount: 12, comment: 'note' }),
    );
    expect(model.amount).toBe(12);
    expect(model.comment).toBe('note');
    expect(model.subCategoryId).toBeNull();
  });

  it('applies the default kiosk split when reviewing kiosk entries', () => {
    const split = pendingToSplitState(pending({ sourceRole: 'kiosk', isSplit: false }));
    expect(split).toEqual({
      goesSplitzes: true,
      splitWith: [1],
      paidById: 1,
      customSplitMode: false,
      customSplitAmounts: {},
    });
  });

  it('maps a stored custom split into split state', () => {
    const split = pendingToSplitState(
      pending({
        isSplit: true,
        splitType: 'custom',
        splitBy: [2],
        paidBy: 'me',
        customSplitAmounts: { me: 5, 2: 7 },
      }),
    );
    expect(split.customSplitMode).toBe(true);
    expect(split.splitWith).toEqual([2]);
    expect(split.customSplitAmounts).toEqual({ me: 5, 2: 7 });
  });

  it('records my share for an even split', () => {
    const p = pending();
    const result = buildPendingAcceptPayload(
      { ...pendingToFormModel(p), amount: 30 },
      { ...noSplit, goesSplitzes: true, splitWith: [1] },
      p,
    );
    expect(result).toEqual({
      ok: true,
      payload: expect.objectContaining({
        amount: 15,
        totalAmount: 30,
        isSplit: true,
        splitBy: [1],
        splitType: 'split',
      }),
    });
  });

  it('records my custom share and keeps the total', () => {
    const p = pending();
    const result = buildPendingAcceptPayload(
      pendingToFormModel(p),
      {
        ...noSplit,
        goesSplitzes: true,
        splitWith: [1],
        customSplitMode: true,
        customSplitAmounts: { me: 8, 1: 4 },
      },
      p,
    );
    expect(result).toEqual({
      ok: true,
      payload: expect.objectContaining({
        amount: 8,
        totalAmount: 12,
        splitType: 'custom',
        customSplitAmounts: { me: 8, 1: 4 },
      }),
    });
  });

  it('rejects a custom split whose shares do not add up', () => {
    const p = pending();
    const result = buildPendingAcceptPayload(
      pendingToFormModel(p),
      {
        ...noSplit,
        goesSplitzes: true,
        splitWith: [1],
        customSplitMode: true,
        customSplitAmounts: { me: 5, 1: 3 },
      },
      p,
    );
    expect(result).toEqual({
      ok: false,
      error: 'Custom split total must equal €12.00. €4.00 remaining to be split',
    });
  });

  it('sends isSplit false when the split is turned off', () => {
    const p = pending({ isSplit: true, splitBy: [1], paidBy: 'me', totalAmount: 12 });
    const result = buildPendingAcceptPayload(pendingToFormModel(p), noSplit, p);
    expect(result).toEqual({
      ok: true,
      payload: expect.objectContaining({
        amount: 12,
        isSplit: false,
        splitBy: [],
        totalAmount: 12,
      }),
    });
  });

  it('keeps the trip link', () => {
    const p = pending({ adjustmentId: 'trip-1', category: 'Food' });
    const result = buildPendingAcceptPayload(pendingToFormModel(p), noSplit, p);
    expect(result.ok && result.payload.adjustmentId).toBe('trip-1');
  });
});

describe('request status helpers', () => {
  it('labels each request state and leaves ordinary pending items alone', () => {
    expect(pendingStatusLabel(pending())).toBeNull();
    expect(pendingStatusLabel(pending({ requestStatus: 'awaiting-kiosk' }))).toBe(
      'Waiting for kiosk',
    );
    expect(pendingStatusLabel(pending({ sourceRole: 'kiosk', requestStatus: 'answered' }))).toBe(
      'Kiosk reply',
    );
    expect(
      pendingStatusLabel(pending({ requestStatus: 'declined', requestNote: 'Not mine' })),
    ).toBe("Kiosk couldn't fill: Not mine");
  });

  it('only flags items the admin has to act on', () => {
    expect(needsAdminAttention(pending())).toBe(false);
    expect(needsAdminAttention(pending({ requestStatus: 'awaiting-kiosk' }))).toBe(false);
    expect(needsAdminAttention(pending({ sourceRole: 'kiosk' }))).toBe(true);
    expect(needsAdminAttention(pending({ requestStatus: 'declined' }))).toBe(true);
  });

  it('knows when a request is still with the kiosk', () => {
    expect(isAwaitingKiosk(pending({ requestStatus: 'awaiting-kiosk' }))).toBe(true);
    expect(isAwaitingKiosk(pending({ requestStatus: 'declined' }))).toBe(false);
  });
});

describe('groupPendingByCategory', () => {
  it('groups by category alphabetically, keeps item order, and puts uncategorised last', () => {
    const groups = groupPendingByCategory([
      pending({ id: 'a', category: 'Supermarket', amount: 10 }),
      pending({ id: 'b', category: '', amount: 3 }),
      pending({ id: 'c', category: 'EatingOut', amount: 20 }),
      pending({ id: 'd', category: 'Supermarket', amount: 6, isSplit: true, totalAmount: 12.4 }),
    ]);

    expect(groups.map((group) => group.category)).toEqual(['EatingOut', 'Supermarket', '']);
    expect(groups[1].items.map((item) => item.id)).toEqual(['a', 'd']);
    expect(groups[1].total).toBe(16);
    expect(groups[2].items.map((item) => item.id)).toEqual(['b']);
  });

  it('adds only my share of a split', () => {
    const [group] = groupPendingByCategory([
      pending({ id: 'a', amount: 20.63, isSplit: true, splitBy: [1], totalAmount: 41.26 }),
      pending({ id: 'b', amount: 24, totalAmount: 24 }),
      pending({ id: 'c', amount: 15, totalAmount: 15 }),
    ]);
    expect(group.total).toBe(59.63);
  });

  it('adds my custom share', () => {
    const [group] = groupPendingByCategory([
      pending({
        amount: 8,
        totalAmount: 12,
        isSplit: true,
        splitType: 'custom',
        splitBy: [1],
        customSplitAmounts: { me: 8, 1: 4 },
      }),
    ]);
    expect(group.total).toBe(8);
  });

  it('adds half of a kiosk item, which stores the full bill as its amount', () => {
    const [group] = groupPendingByCategory([
      pending({ sourceRole: 'kiosk', isSplit: false, amount: 10.01, totalAmount: 10.01 }),
    ]);
    expect(group.total).toBe(5.01);
  });
});
