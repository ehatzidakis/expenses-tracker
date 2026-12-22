import { TestBed } from '@angular/core/testing';
import { increment, writeBatch, type WriteBatch } from 'firebase/firestore/lite';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Transaction } from '../models/transaction.model';
import { AuthService } from './auth.service';
import { BudgetSettingsService } from './budget-settings.service';
import { SyncMarkerService } from './sync-marker.service';
import { TransactionService, type NewTransactionInput } from './transaction-service';

const batch = vi.hoisted(() => ({
  update: vi.fn(),
  set: vi.fn(),
  delete: vi.fn(),
  commit: vi.fn(),
}));

vi.mock('firebase/firestore/lite', { spy: true });

/** What the save wrote to the trip's own document, if anything. */
function tripUpdate(): unknown {
  const call = batch.update.mock.calls.find(([ref]) => ref.path === 'adjustments/trip1');
  return call?.[1];
}

const tripTx = (category: string, amount: number): Transaction => ({
  id: 'tx1',
  monthName: 'August 2026',
  date: '2026-08-10',
  description: 'Lunch',
  amount,
  category,
  createdAt: '2026-08-10T12:00:00.000Z',
  adjustmentId: 'trip1',
});

const input = (category: string, amount: number, description = 'Lunch'): NewTransactionInput => ({
  date: '2026-08-10',
  description,
  category,
  amount,
  adjustmentId: 'trip1',
});

describe('TransactionService keeps a trip’s category totals', () => {
  let service: TransactionService;

  beforeEach(() => {
    Object.values(batch).forEach((fn) => fn.mockReset());
    vi.mocked(writeBatch).mockReturnValue(batch as unknown as WriteBatch);
    TestBed.configureTestingModule({
      providers: [
        TransactionService,
        { provide: AuthService, useValue: {} },
        { provide: BudgetSettingsService, useValue: {} },
        { provide: SyncMarkerService, useValue: { bump: vi.fn() } },
      ],
    });
    service = TestBed.inject(TransactionService);
  });

  it('adds a new trip transaction to the total and its category', async () => {
    await service.createTransaction(input('Food', 20));

    expect(tripUpdate()).toEqual({ amount: increment(20), 'categoryTotals.Food': increment(20) });
  });

  it('moves the money between categories when only the category changes', async () => {
    await service.updateTransaction(tripTx('Food', 10), input('Transportation', 10));

    expect(tripUpdate()).toEqual({
      'categoryTotals.Food': increment(-10),
      'categoryTotals.Transportation': increment(10),
    });
  });

  it('leaves the trip alone when only the description changes', async () => {
    await service.updateTransaction(tripTx('Food', 10), input('Food', 10, 'Dinner'));

    expect(tripUpdate()).toBeUndefined();
  });

  it('takes a deleted trip transaction out of the total and its category', async () => {
    await service.deleteTransaction(tripTx('Food', 7.5));

    expect(tripUpdate()).toEqual({
      amount: increment(-7.5),
      'categoryTotals.Food': increment(-7.5),
    });
  });
});
