import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { Transaction } from '../models/transaction.model';
import { AuthService } from './auth.service';
import { BudgetSettingsService } from './budget-settings.service';
import { SyncMarkerService } from './sync-marker.service';
import { TransactionService, type NewTransactionInput } from './transaction-service';

type Data = Record<string, unknown>;
type Ref = { path: string; id: string };

/** A small in-memory Firestore, so these tests check what ends up stored. */
const fake = vi.hoisted(() => ({
  docs: new Map<string, Record<string, unknown>>(),
  nextId: 1,
  failCommit: false,
}));

vi.mock('firebase/firestore/lite', () => {
  const refOf = (path: string): Ref => ({ path, id: path.split('/')[1] });
  const snap = (path: string) => ({
    id: refOf(path).id,
    ref: refOf(path),
    exists: () => fake.docs.has(path),
    data: () => fake.docs.get(path),
  });
  const merge = (path: string, changes: Data) => {
    const stored = { ...fake.docs.get(path) };
    for (const [key, value] of Object.entries(changes)) {
      const by = (value as { by?: number } | null)?.by;
      stored[key] = by === undefined ? value : (Number(stored[key]) || 0) + by;
    }
    fake.docs.set(path, stored);
  };
  const store = (path: string, data: Data) => {
    // Firestore refuses undefined values.
    for (const [key, value] of Object.entries(data)) {
      if (value === undefined) throw new Error(`undefined field: ${key}`);
    }
    fake.docs.set(path, data);
  };

  return {
    getFirestore: vi.fn(() => ({})),
    collection: (_db: unknown, name: string) => ({ name }),
    doc: (parent: { name?: string }, collectionName?: string, id?: string) =>
      refOf(collectionName ? `${collectionName}/${id}` : `${parent.name}/new-${fake.nextId++}`),
    where: (field: string, _op: string, value: unknown) => ({ field, value }),
    query: (source: { name: string }, ...filters: { field: string; value: unknown }[]) => ({
      name: source.name,
      filters,
    }),
    getDocs: async (source: { name: string; filters?: { field: string; value: unknown }[] }) => ({
      docs: [...fake.docs.keys()]
        .filter((path) => path.startsWith(`${source.name}/`))
        .filter((path) =>
          (source.filters ?? []).every((f) => fake.docs.get(path)?.[f.field] === f.value),
        )
        .map(snap),
    }),
    getDoc: async (ref: Ref) => snap(ref.path),
    deleteDoc: async (ref: Ref) => void fake.docs.delete(ref.path),
    increment: (by: number) => ({ by }),
    writeBatch: () => {
      const writes: (() => void)[] = [];
      return {
        set: (ref: Ref, data: Data) => writes.push(() => store(ref.path, data)),
        update: (ref: Ref, data: Data) => writes.push(() => merge(ref.path, data)),
        delete: (ref: Ref) => writes.push(() => void fake.docs.delete(ref.path)),
        commit: async () => {
          if (fake.failCommit) throw new Error('offline');
          writes.forEach((write) => write());
        },
      };
    },
  };
});

// Synthetic data only.
const ticket: Transaction = {
  id: 'tx-1',
  monthName: 'December 2026',
  date: '2026-12-20',
  description: 'Play',
  amount: 20,
  category: 'Tickets',
  subCategoryId: 1,
  subCategory: 'theatre',
  comment: 'Row 5',
  createdAt: '2026-12-01T10:00:00.000Z',
  isSplit: true,
  paidBy: 'me',
  splitBy: [1],
  splitType: 'split',
  totalAmount: 40,
  splitPaidPersonIds: [],
};

/** What the edit form sends while the split can still change. */
const movedInput: NewTransactionInput = {
  date: '2027-01-15',
  description: 'Play',
  category: 'Tickets',
  subCategoryId: 1,
  subCategory: 'theatre',
  comment: 'Row 5',
  amount: 20,
  adjustmentId: undefined,
  isSplit: true,
  paidBy: 'me',
  splitBy: [1],
  splitType: 'split',
  totalAmount: 40,
};

/** What it sends once someone has settled: no split fields. */
const lockedInput: NewTransactionInput = {
  date: '2027-01-15',
  description: 'Play',
  category: 'Tickets',
  subCategoryId: 1,
  subCategory: 'theatre',
  comment: 'Row 5',
  amount: 20,
};

describe('moving a transaction to a later month', () => {
  let service: TransactionService;
  const bump = vi.fn();

  const stored = (collectionName: string): Data[] =>
    [...fake.docs].filter(([path]) => path.startsWith(`${collectionName}/`)).map(([, d]) => d);
  const months = () => stored('expenses').map((month) => month['MonthName']);

  function storeTicket(overrides: Partial<Transaction> = {}): Transaction {
    const tx = { ...ticket, ...overrides };
    const { id, ...data } = tx;
    fake.docs.set(`transactions/${id}`, data);
    return tx;
  }

  beforeEach(() => {
    vi.clearAllMocks();
    fake.docs.clear();
    fake.failCommit = false;
    fake.docs.set('expenses/dec', { MonthName: 'December 2026', TotalWage: 1000, Tickets: 50 });

    TestBed.configureTestingModule({
      providers: [
        { provide: AuthService, useValue: { user: signal({ uid: 'u1' }) } },
        { provide: BudgetSettingsService, useValue: { getDefaultTotalWage: () => 1000 } },
        { provide: SyncMarkerService, useValue: { bump } },
      ],
    });
    service = TestBed.inject(TransactionService);
  });

  it('takes it out of its month and into pending, without creating the later month', async () => {
    await service.moveTransactionToPending(storeTicket(), movedInput);

    expect(stored('transactions')).toEqual([]);
    expect(fake.docs.get('expenses/dec')?.['Tickets']).toBe(30);
    expect(months()).toEqual(['December 2026']);
    expect(await service.fetchPendingTransactions()).toEqual([
      expect.objectContaining({
        date: '2027-01-15',
        description: 'Play',
        category: 'Tickets',
        subCategoryId: 1,
        comment: 'Row 5',
        amount: 20,
        totalAmount: 40,
        isSplit: true,
        paidBy: 'me',
        splitBy: [1],
        sourceRole: 'admin',
        createdByUid: 'u1',
      }),
    ]);
    expect(bump).toHaveBeenCalledTimes(1);
  });

  it('comes back once, split included, when it is accepted', async () => {
    await service.moveTransactionToPending(storeTicket(), movedInput);
    const [pending] = await service.fetchPendingTransactions();
    await service.acceptPendingTransaction(pending.id);

    expect(stored('adjustments-temp')).toEqual([]);
    expect(await service.fetchAllSplitTransactions()).toEqual([
      expect.objectContaining({
        monthName: 'January 2027',
        amount: 20,
        totalAmount: 40,
        splitBy: [1],
        splitPaidPersonIds: [],
      }),
    ]);
    expect(stored('expenses').find((m) => m['MonthName'] === 'January 2027')?.['Tickets']).toBe(20);
    expect(fake.docs.get('expenses/dec')?.['Tickets']).toBe(30);
  });

  it('keeps a settled split settled, under the same id, through pending and back', async () => {
    await service.moveTransactionToPending(
      storeTicket({ splitPaidPersonIds: [1] }),
      lockedInput,
    );
    const [pending] = await service.fetchPendingTransactions();
    expect(pending).toMatchObject({ isSplit: true, totalAmount: 40, splitPaidPersonIds: [1] });

    await service.acceptPendingTransaction(pending.id, lockedInput);

    expect(await service.fetchAllSplitTransactions()).toEqual([
      expect.objectContaining({
        id: 'tx-1',
        monthName: 'January 2027',
        amount: 20,
        totalAmount: 40,
        paidBy: 'me',
        splitPaidPersonIds: [1],
      }),
    ]);
  });

  it('trusts the stored transaction when it was settled on another phone meanwhile', async () => {
    storeTicket({ splitPaidPersonIds: [1] });

    await service.moveTransactionToPending(ticket, { ...movedInput, amount: 5, totalAmount: 10 });

    expect(await service.fetchPendingTransactions()).toEqual([
      expect.objectContaining({ amount: 20, totalAmount: 40, splitPaidPersonIds: [1] }),
    ]);
    expect(fake.docs.get('expenses/dec')?.['Tickets']).toBe(30);
  });

  it('saves the changes made in the same edit, and drops a split that was turned off', async () => {
    await service.moveTransactionToPending(storeTicket(), {
      ...lockedInput,
      description: 'Play (new date)',
      amount: 40,
      isSplit: false,
      splitBy: [],
      totalAmount: 40,
    });

    const [pending] = await service.fetchPendingTransactions();
    expect(pending).toMatchObject({ description: 'Play (new date)', amount: 40, isSplit: false });
    // The old share is what leaves December, not the new amount.
    expect(fake.docs.get('expenses/dec')?.['Tickets']).toBe(30);
  });

  it('stops when the transaction is already gone, leaving the month alone', async () => {
    await expect(service.moveTransactionToPending(ticket, movedInput)).rejects.toThrow('not found');

    expect(fake.docs.get('expenses/dec')?.['Tickets']).toBe(50);
    expect(stored('adjustments-temp')).toEqual([]);
  });

  it('changes nothing when saving fails', async () => {
    fake.failCommit = true;

    await expect(
      service.moveTransactionToPending(storeTicket(), movedInput),
    ).rejects.toThrow('offline');

    expect(stored('transactions')).toHaveLength(1);
    expect(stored('adjustments-temp')).toEqual([]);
    expect(fake.docs.get('expenses/dec')?.['Tickets']).toBe(50);
    expect(bump).not.toHaveBeenCalled();
  });
});
