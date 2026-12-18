import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { KIOSK_PERSON_ID } from '../../models/splitz.model';
import { Transaction } from '../../models/transaction.model';
import { SplitzService } from '../../services/splitz.service';
import { TransactionService } from '../../services/transaction-service';
import { currentMonthKey, kioskSplitMonths, personShare } from './kiosk-splits.model';

let nextId = 0;

/** A €20 bill Stavi paid and split with the owner, unless told otherwise. */
function split(overrides: Partial<Transaction> = {}): Transaction {
  return {
    id: `t${++nextId}`,
    monthName: 'December 2026',
    date: '2026-12-05',
    description: 'Groceries',
    amount: 10,
    category: 'Supermarket',
    createdAt: '2026-12-05T09:00:00.000Z',
    isSplit: true,
    paidBy: 1,
    splitBy: [1],
    splitType: 'split',
    totalAmount: 20,
    splitPaidPersonIds: [],
    ...overrides,
  };
}

const months = (...transactions: Transaction[]) => kioskSplitMonths(transactions, '2026-12');

describe('kioskSplitMonths', () => {
  it('leaves out splits without Stavi', () => {
    const [december, ...rest] = months(split({ paidBy: 'me', splitBy: [3] }));
    expect(rest).toEqual([]);
    expect(december.rows).toEqual([]);
  });

  it('includes a bill Stavi only paid for others', () => {
    const bill = split({ paidBy: 1, splitBy: [3] });
    expect(months(bill)[0].rows).toHaveLength(1);
    expect(personShare(bill, KIOSK_PERSON_ID)).toBe(0);
  });

  it('groups by month, newest first, and always has the current month', () => {
    const result = months(split({ date: '2026-10-31' }), split({ date: '2026-11-01' }));
    expect(result.map((month) => month.key)).toEqual(['2026-12', '2026-11', '2026-10']);
    expect(result[0]).toEqual({
      key: '2026-12',
      total: 0,
      share: 0,
      balance: 0,
      status: 'settled',
      rows: [],
    });
  });

  it('lists the newest split of a month first', () => {
    const [december] = months(
      split({ id: 'early', date: '2026-12-01' }),
      split({ id: 'late', date: '2026-12-09' }),
    );
    expect(december.rows.map((row) => row.id)).toEqual(['late', 'early']);
  });

  it("adds up the full bills and Stavi's share", () => {
    const [december] = months(split(), split({ splitBy: [1, 2], totalAmount: 10 }));
    expect(december.total).toBe(30);
    expect(december.share).toBe(13.33);
  });

  it("reads the balance from Stavi's side", () => {
    const [owed] = months(split());
    expect(owed).toMatchObject({ balance: 10, status: 'owed' });
    expect(owed.rows[0]).toMatchObject({ payer: 'You', openDebts: ['Owed to you €10.00'] });

    const [owes] = months(split({ paidBy: 'me' }));
    expect(owes).toMatchObject({ balance: -10, status: 'owes' });
    expect(owes.rows[0]).toMatchObject({ payer: 'Eftihis', openDebts: ['You owe €10.00'] });
  });

  it('is settled once the debtor has paid', () => {
    const [december] = months(split({ splitPaidPersonIds: [0] }));
    expect(december).toMatchObject({ balance: 0, status: 'settled' });
    expect(december.rows[0].openDebts).toEqual([]);
  });

  it('stays open when the debts both ways cancel out', () => {
    expect(months(split(), split({ paidBy: 'me' }))[0]).toMatchObject({
      balance: 0,
      status: 'even',
    });
  });

  it('does not let a share with someone else hold the month open', () => {
    const [december] = months(split({ splitBy: [1, 3], totalAmount: 30, splitPaidPersonIds: [0] }));
    expect(december.status).toBe('settled-with-owner');
    expect(december.rows[0].openDebts).toEqual(['Harry owes you €10.00']);
  });

  it('names who Stavi owes when someone else paid', () => {
    const [december] = months(split({ paidBy: 3, splitBy: [1, 3], totalAmount: 30 }));
    expect(december.rows[0]).toMatchObject({
      payer: 'Harry',
      openDebts: ['You owe Harry €10.00'],
    });
  });

  it('ignores a zero custom share', () => {
    const [december] = months(
      split({ paidBy: 'me', splitType: 'custom', customSplitAmounts: { me: 20, 1: 0 } }),
    );
    expect(december).toMatchObject({ share: 0, status: 'settled' });
    expect(december.rows[0].openDebts).toEqual([]);
  });

  it('adds up to the balance line', () => {
    TestBed.configureTestingModule({
      providers: [{ provide: TransactionService, useValue: {} }],
    });
    const all = [
      split({ totalAmount: 33.33 }),
      split({ paidBy: 'me', splitBy: [1, 2], totalAmount: 10, date: '2026-11-03' }),
      split({ splitBy: [1, 3], totalAmount: 25, date: '2026-10-03' }),
      split({ paidBy: 'me', totalAmount: 80, splitPaidPersonIds: [1] }),
    ];
    const summary = TestBed.inject(SplitzService)
      .computePersonSummaries(all)
      .find((entry) => entry.person.id === KIOSK_PERSON_ID);

    const sum = months(...all).reduce((total, month) => total + month.balance, 0);
    expect(sum).toBeCloseTo(-summary!.netWithMe, 2);
  });
});

describe('currentMonthKey', () => {
  it('uses the local month just after midnight on the 1st', () => {
    expect(currentMonthKey(new Date(2026, 11, 1, 0, 30))).toBe('2026-12');
  });
});
