import { describe, expect, it } from 'vitest';
import { linkedTotalsDelta } from './linked-totals';

describe('linkedTotalsDelta', () => {
  it('adds a new linked transaction to the total and its category', () => {
    expect(linkedTotalsDelta(null, { category: 'Food', amount: 12.5 })).toEqual({
      amount: 12.5,
      'categoryTotals.Food': 12.5,
    });
  });

  it('takes a deleted transaction out of the total and its category', () => {
    expect(linkedTotalsDelta({ category: 'Food', amount: 10 }, null)).toEqual({
      amount: -10,
      'categoryTotals.Food': -10,
    });
  });

  it('nets an amount change within the same category', () => {
    expect(
      linkedTotalsDelta({ category: 'Food', amount: 10 }, { category: 'Food', amount: 12 }),
    ).toEqual({ amount: 2, 'categoryTotals.Food': 2 });
  });

  it('moves the money between categories when only the category changes', () => {
    expect(
      linkedTotalsDelta(
        { category: 'Food', amount: 10 },
        { category: 'Plane Tickets', amount: 10 },
      ),
    ).toEqual({ 'categoryTotals.Food': -10, 'categoryTotals.Plane Tickets': 10 });
  });

  it('returns nothing when neither the amount nor the category changed', () => {
    expect(
      linkedTotalsDelta({ category: 'Food', amount: 10 }, { category: 'Food', amount: 10 }),
    ).toEqual({});
  });
});
