import { describe, expect, it } from 'vitest';
import type { Adjustment } from '../../models/adjustments.model';
import {
  isDateInCurrentMonth,
  linkTargetLabel,
  linkTargets,
  shouldSaveTransactionForApproval,
} from './create-transaction.models';

const currentDate = new Date(2026, 8, 30);

describe('transaction date routing', () => {
  it('recognizes dates in the current local month', () => {
    expect(isDateInCurrentMonth('2026-09-01', currentDate)).toBe(true);
    expect(isDateInCurrentMonth('2026-09-30', currentDate)).toBe(true);
  });

  it('recognizes dates outside the current month across year boundaries', () => {
    expect(isDateInCurrentMonth('2026-08-31', currentDate)).toBe(false);
    expect(isDateInCurrentMonth('2026-10-01', currentDate)).toBe(false);
    expect(isDateInCurrentMonth('2027-09-30', currentDate)).toBe(false);
  });

  it('routes only unlinked out-of-month transactions to approval', () => {
    expect(shouldSaveTransactionForApproval('2026-08-31', undefined, currentDate)).toBe(true);
    expect(shouldSaveTransactionForApproval('2026-10-01', '', currentDate)).toBe(true);
    expect(shouldSaveTransactionForApproval('2026-08-31', 'trip-123', currentDate)).toBe(false);
    expect(shouldSaveTransactionForApproval('2026-09-30', undefined, currentDate)).toBe(false);
  });

  it('rejects malformed dates instead of treating them as current-month dates', () => {
    expect(isDateInCurrentMonth('not-a-date', currentDate)).toBe(false);
    expect(isDateInCurrentMonth('', currentDate)).toBe(false);
  });
});

describe('linkTargets', () => {
  const a = (id: string, extra: Partial<Adjustment>): Adjustment => ({
    id,
    title: id,
    adjType: false,
    amount: 0,
    startDate: new Date(),
    endDate: new Date(),
    ...extra,
  });

  it('lists open trips and open grouped one-offs only', () => {
    const list = [
      a('Rome', { isTrip: true, isSelectable: true }),
      a('Paris', { isTrip: true, isSelectable: false }),
      a('Christmas', { isGroup: true, isSelectable: true }),
      a('Birthdays', { isGroup: true, isSelectable: false }),
      a('Laptop', {}),
      a('Old flag', { isSelectable: true }),
    ];
    expect(linkTargets(list).map((t) => t.id)).toEqual(['Rome', 'Christmas']);
  });
});

describe('linkTargetLabel', () => {
  it('marks grouped one-offs so they read apart from trips', () => {
    expect(linkTargetLabel({ title: 'Christmas', isGroup: true } as Adjustment)).toBe(
      'Christmas (one-off)',
    );
    expect(linkTargetLabel({ title: 'Rome', isTrip: true } as Adjustment)).toBe('Rome');
  });
});
