import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { DebtEntry } from '../models/splitz.model';
import { Transaction } from '../models/transaction.model';
import { AuthService } from './auth.service';
import { SyncMarkerService } from './sync-marker.service';
import { SplitzSettlementService, settlementRecords } from './splitz-settlement.service';

const batch = { update: vi.fn(), set: vi.fn(), commit: vi.fn() };

vi.mock('firebase/firestore/lite', () => ({
  getFirestore: vi.fn(() => ({})),
  writeBatch: vi.fn(() => batch),
  doc: vi.fn((_db: unknown, collection: string, id: string) => `${collection}/${id}`),
  collection: vi.fn(),
  getDocs: vi.fn(),
  query: vi.fn(),
  where: vi.fn(),
  setDoc: vi.fn(),
}));

// Synthetic split only.
const tx: Transaction = {
  id: 'tx-1',
  monthName: 'November 2026',
  date: '2026-11-20',
  description: 'Dinner',
  amount: 15,
  category: 'EatingOut',
  createdAt: '2026-11-20T20:00:00.000Z',
  isSplit: true,
  paidBy: 'me',
  splitBy: [1],
  splitType: 'split',
  totalAmount: 30,
  splitPaidPersonIds: [],
};

const debt: DebtEntry = {
  transactionId: 'tx-1',
  description: 'Dinner',
  date: '2026-11-20',
  debtorId: 1,
  creditorId: 'me',
  amount: 15,
  transactionTotalAmount: 30,
  paid: false,
};

describe('settlementRecords', () => {
  it('leaves the note out when none was given, since Firestore refuses undefined', () => {
    for (const note of [undefined, '', '   ']) {
      const [record] = settlementRecords([debt], note, 'u1', '2026-11-29T10:00:00.000Z');
      expect('note' in record).toBe(false);
      expect(Object.values(record)).not.toContain(undefined);
    }
  });

  it('keeps a trimmed note and gives each debt a stable id', () => {
    const [record] = settlementRecords([debt], '  cash  ', 'u1', '2026-11-29T10:00:00.000Z');
    expect(record).toEqual({
      id: 'settlement-tx-1-1-me',
      recordType: 'settlement',
      transactionId: 'tx-1',
      description: 'Dinner',
      date: '2026-11-20',
      debtorId: 1,
      creditorId: 'me',
      amount: 15,
      note: 'cash',
      settledAt: '2026-11-29T10:00:00.000Z',
      createdAt: '2026-11-29T10:00:00.000Z',
      createdByUid: 'u1',
    });
  });
});

describe('SplitzSettlementService.settle', () => {
  let service: SplitzSettlementService;
  const bump = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    TestBed.configureTestingModule({
      providers: [
        { provide: AuthService, useValue: { user: signal({ uid: 'u1' }) } },
        { provide: SyncMarkerService, useValue: { bump } },
      ],
    });
    service = TestBed.inject(SplitzSettlementService);
  });

  it('marks the debt paid and records it in one batch, with no note', async () => {
    await service.settle([debt], [tx]);

    expect(batch.update).toHaveBeenCalledWith('transactions/tx-1', { splitPaidPersonIds: [1] });
    expect(batch.set).toHaveBeenCalledTimes(1);
    const [path, record] = batch.set.mock.calls[0];
    expect(path).toBe('splitzSettlements/settlement-tx-1-1-me');
    expect('note' in record).toBe(false);
    expect(batch.commit).toHaveBeenCalledTimes(1);
    expect(bump).toHaveBeenCalledTimes(1);
  });

  it('writes nothing else when the batch fails', async () => {
    batch.commit.mockRejectedValueOnce(new Error('offline'));

    await expect(service.settle([debt], [tx], 'cash')).rejects.toThrow('offline');
    expect(bump).not.toHaveBeenCalled();
  });
});
