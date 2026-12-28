import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { DebtEntry } from '../models/splitz.model';
import { Transaction } from '../models/transaction.model';
import { computePeerBalances, selectDebtsBetweenPeople, SplitzService } from './splitz.service';
import { TransactionService } from './transaction-service';

// PEOPLE order: Stavi (1), Harry (3), Alex (2).
const STAVI = 1;
const ALEX = 2;
const HARRY = 3;

function debt(overrides: Partial<DebtEntry>): DebtEntry {
  return {
    transactionId: 'tx',
    description: 'Dinner',
    date: '2026-12-01',
    debtorId: STAVI,
    creditorId: HARRY,
    amount: 10,
    transactionTotalAmount: 30,
    paid: false,
    ...overrides,
  };
}

function split(overrides: Partial<Transaction>): Transaction {
  return {
    id: 'tx',
    monthName: 'December 2026',
    date: '2026-12-01',
    description: 'Dinner',
    amount: 10,
    category: 'Food',
    createdAt: '2026-12-01T00:00:00.000Z',
    isSplit: true,
    paidBy: HARRY,
    splitBy: [STAVI, HARRY],
    splitType: 'split',
    totalAmount: 30,
    splitPaidPersonIds: [],
    ...overrides,
  };
}

describe('computePeerBalances', () => {
  it('nets debts both ways between the same two people', () => {
    const [balance, ...rest] = computePeerBalances([
      debt({ transactionId: 'a', debtorId: STAVI, creditorId: HARRY, amount: 10 }),
      debt({ transactionId: 'b', debtorId: HARRY, creditorId: STAVI, amount: 4 }),
      debt({ transactionId: 'c', debtorId: STAVI, creditorId: HARRY, amount: 2.5 }),
    ]);

    expect(rest).toEqual([]);
    expect(balance.debtor.id).toBe(STAVI);
    expect(balance.creditor.id).toBe(HARRY);
    expect(balance.netOwed).toBe(8.5);
  });

  it('puts the balance on whoever owes once the debts cancel out', () => {
    const [balance] = computePeerBalances([
      debt({ transactionId: 'a', debtorId: STAVI, creditorId: HARRY, amount: 3 }),
      debt({ transactionId: 'b', debtorId: HARRY, creditorId: STAVI, amount: 10 }),
    ]);

    expect(balance.debtor.id).toBe(HARRY);
    expect(balance.creditor.id).toBe(STAVI);
    expect(balance.netOwed).toBe(7);
  });

  it('keeps a pair that evens out exactly, at 0, under the first of them in PEOPLE', () => {
    const [balance] = computePeerBalances([
      debt({ transactionId: 'a', debtorId: ALEX, creditorId: HARRY, amount: 0.1 }),
      debt({ transactionId: 'b', debtorId: HARRY, creditorId: ALEX, amount: 0.1 }),
    ]);

    expect(balance.debtor.id).toBe(HARRY);
    expect(balance.creditor.id).toBe(ALEX);
    expect(balance.netOwed).toBe(0);
  });

  it('leaves out paid debts, zero amounts and debts that involve me', () => {
    expect(
      computePeerBalances([
        debt({ paid: true }),
        debt({ amount: 0 }),
        debt({ debtorId: 'me' }),
        debt({ creditorId: 'me' }),
      ]),
    ).toEqual([]);
  });

  it('keeps each pair apart', () => {
    const balances = computePeerBalances([
      debt({ debtorId: STAVI, creditorId: HARRY, amount: 10 }),
      debt({ debtorId: ALEX, creditorId: HARRY, amount: 6 }),
    ]);

    expect(balances.map((b) => [b.debtor.id, b.creditor.id, b.netOwed])).toEqual([
      [STAVI, HARRY, 10],
      [ALEX, HARRY, 6],
    ]);
  });
});

describe('selectDebtsBetweenPeople', () => {
  it('returns the unpaid debts between the two, either way round', () => {
    const debts = [
      debt({ transactionId: 'a', debtorId: STAVI, creditorId: HARRY }),
      debt({ transactionId: 'b', debtorId: HARRY, creditorId: STAVI }),
      debt({ transactionId: 'c', debtorId: STAVI, creditorId: HARRY, paid: true }),
      debt({ transactionId: 'd', debtorId: ALEX, creditorId: HARRY }),
      debt({ transactionId: 'e', debtorId: 'me', creditorId: HARRY }),
    ];

    expect(selectDebtsBetweenPeople(debts, HARRY, STAVI).map((d) => d.transactionId)).toEqual([
      'a',
      'b',
    ]);
  });
});

describe('SplitzService.computePersonSummaries with someone else paying', () => {
  let service: SplitzService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [{ provide: TransactionService, useValue: {} }],
    });
    service = TestBed.inject(SplitzService);
  });

  it('shows what Stavi owes Harry when Harry pays for the three of us', () => {
    const summaries = service.computePersonSummaries([split({})]);
    const byId = Object.fromEntries(summaries.map((s) => [s.person.id, s]));

    expect(byId[HARRY].netWithMe).toBe(-10);
    expect(byId[STAVI].netWithMe).toBe(0);
    expect(byId[STAVI].peerDebts.map((p) => [p.creditor.id, p.netOwed])).toEqual([[HARRY, 10]]);
    expect(byId[STAVI].hasUnsettledDebts).toBe(true);
    expect(byId[HARRY].peerDebts).toEqual([]);
    expect(byId[HARRY].hasUnsettledDebts).toBe(true);
  });

  it('nets two splits where Stavi and Harry each paid once', () => {
    const summaries = service.computePersonSummaries([
      split({ id: 'harry-paid', paidBy: HARRY, totalAmount: 30 }),
      split({ id: 'stavi-paid', paidBy: STAVI, totalAmount: 12 }),
    ]);
    const byId = Object.fromEntries(summaries.map((s) => [s.person.id, s]));

    expect(byId[STAVI].peerDebts.map((p) => [p.creditor.id, p.netOwed])).toEqual([[HARRY, 6]]);
    expect(byId[HARRY].peerDebts).toEqual([]);
  });

  it('keeps my splits with Harry open to settle when they cancel out to €0', () => {
    const summaries = service.computePersonSummaries([
      split({ id: 'harry-paid', paidBy: HARRY, splitBy: [HARRY], totalAmount: 20 }),
      split({ id: 'i-paid', paidBy: 'me', splitBy: [HARRY], totalAmount: 20 }),
    ]);
    const harry = summaries.find((s) => s.person.id === HARRY);

    expect(harry?.netWithMe).toBe(0);
    expect(harry?.openWithMe).toBe(true);
  });

  it('has nothing open with me once those splits are settled', () => {
    const summaries = service.computePersonSummaries([
      split({ id: 'harry-paid', paidBy: HARRY, splitBy: [HARRY], splitPaidPersonIds: [0] }),
      split({ id: 'i-paid', paidBy: 'me', splitBy: [HARRY], splitPaidPersonIds: [HARRY] }),
    ]);

    expect(summaries.find((s) => s.person.id === HARRY)?.openWithMe).toBe(false);
  });

  it('drops the line once Stavi is marked paid on the split', () => {
    const summaries = service.computePersonSummaries([split({ splitPaidPersonIds: [STAVI] })]);
    const stavi = summaries.find((s) => s.person.id === STAVI);

    expect(stavi?.peerDebts).toEqual([]);
    expect(stavi?.hasUnsettledDebts).toBe(false);
  });
});
