import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PendingTransaction, TransactionService } from '../../services/transaction-service';
import { SplitzIncomingComponent } from './splitz-incoming.component';

const item: PendingTransaction = {
  id: 'p1',
  date: '2026-12-18',
  description: 'Dinner',
  category: 'Supermarket',
  amount: 12,
  createdAt: '2026-12-18T10:00:00.000Z',
  sourceRole: 'kiosk',
  status: 'pending',
};

describe('SplitzIncomingComponent', () => {
  let fixture: ComponentFixture<SplitzIncomingComponent>;
  let getPendingTransactionsQuery: ReturnType<typeof vi.fn>;
  const data = signal<PendingTransaction[] | undefined>([item]);
  const isError = signal(false);
  const refetch = vi.fn();
  const text = () => fixture.nativeElement.textContent as string;

  beforeEach(() => {
    data.set([item]);
    isError.set(false);
    getPendingTransactionsQuery = vi.fn(() => ({ data, isError, isPending: () => false, refetch }));
    TestBed.configureTestingModule({
      imports: [SplitzIncomingComponent],
      providers: [{ provide: TransactionService, useValue: { getPendingTransactionsQuery } }],
    });
    fixture = TestBed.createComponent(SplitzIncomingComponent);
    fixture.detectChanges();
  });

  it('keeps checking for new items while it is open', () => {
    expect(getPendingTransactionsQuery).toHaveBeenCalledWith({ refetchInterval: 30_000 });
  });

  it('shows my share of a split with the full bill under it, and only the amount otherwise', () => {
    data.set([
      {
        ...item,
        id: 'split',
        date: '2027-01-09',
        sourceRole: 'admin',
        amount: 20.63,
        isSplit: true,
        paidBy: 'me',
        splitBy: [1],
        totalAmount: 41.26,
      },
      { ...item, id: 'mine', date: '2027-01-14', sourceRole: 'admin', amount: 24 },
      { ...item, id: 'kiosk', date: '2027-01-24', amount: 15 },
    ]);
    fixture.detectChanges();

    const amounts = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll('.pending-amount'),
    ).map((el) => el.textContent?.replace(/\s+/g, ' ').trim());
    expect(amounts).toEqual(['€20.63 of €41.26', '€24.00', '€7.50 of €15.00']);
  });

  it('keeps the list when a background reload fails', () => {
    isError.set(true);
    fixture.detectChanges();
    expect(text()).toContain('Dinner');
    expect(text()).not.toContain("Couldn't load");
  });

  it('shows the error when Refresh was pressed and failed', async () => {
    refetch.mockImplementation(async () => {
      isError.set(true);
      return { isError: true };
    });
    await fixture.componentInstance.refresh();
    fixture.detectChanges();
    expect(text()).toContain("Couldn't load");
  });

  it('shows the error when nothing could be loaded at all', () => {
    data.set(undefined);
    isError.set(true);
    fixture.detectChanges();
    expect(text()).toContain("Couldn't load");
  });
});
