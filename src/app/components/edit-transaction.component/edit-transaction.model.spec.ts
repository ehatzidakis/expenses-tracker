import { describe, expect, it } from 'vitest';
import { Transaction } from '../../models/transaction.model';
import { buildTransactionFormModel, isSplitLocked, movesToPending } from './edit-transaction.model';

describe('buildTransactionFormModel', () => {
  it('preserves trip categories that are not in the standard budget list', () => {
    const tx: Transaction = {
      id: 'tx-trip-1',
      monthName: 'August 2026',
      date: '2026-08-18',
      description: 'Trip dinner',
      amount: 42,
      category: 'Food',
      createdAt: '2026-08-18T00:00:00.000Z',
    };

    expect(buildTransactionFormModel(tx).category).toBe('Food');
  });
});

describe('split editing helpers', () => {
  const split: Transaction = {
    id: 'tx-split-1',
    monthName: 'October 2026',
    date: '2026-10-01',
    description: 'Dinner',
    amount: 3.34,
    category: 'Supermarket',
    createdAt: '2026-10-01T00:00:00.000Z',
    isSplit: true,
    paidBy: 'me',
    splitBy: [1, 2],
    splitType: 'split',
    totalAmount: 10,
    splitPaidPersonIds: [],
  };

  it('edits the full bill for a split, not my share', () => {
    expect(buildTransactionFormModel(split).amount).toBe(10);
  });

  it('locks the money only once someone has settled', () => {
    expect(isSplitLocked(split)).toBe(false);
    expect(isSplitLocked({ ...split, splitPaidPersonIds: [1] })).toBe(true);
    expect(isSplitLocked({ ...split, isSplit: false, splitPaidPersonIds: [1] })).toBe(false);
  });
});

describe('movesToPending', () => {
  const now = new Date(2026, 11, 21);
  const december = { date: '2026-12-20' };

  it('is true for a later month, across the year end too', () => {
    expect(movesToPending(december, '2027-01-01', now)).toBe(true);
    expect(movesToPending({ date: '2026-10-03' }, '2027-01-15', now)).toBe(true);
  });

  it('is false for the current month, an earlier month and an empty date', () => {
    expect(movesToPending(december, '2026-12-31', now)).toBe(false);
    expect(movesToPending(december, '2026-11-30', now)).toBe(false);
    expect(movesToPending(december, '', now)).toBe(false);
  });

  it('is false when it already is in that later month', () => {
    expect(movesToPending({ date: '2027-01-15' }, '2027-01-20', now)).toBe(false);
    expect(movesToPending({ date: '2027-01-15' }, '2027-02-01', now)).toBe(true);
  });

  it('is false for a transaction linked to a trip or a grouped one-off', () => {
    expect(movesToPending({ ...december, adjustmentId: 'trip-1' }, '2027-01-15', now)).toBe(false);
  });
});
