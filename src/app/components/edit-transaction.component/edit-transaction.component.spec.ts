import { ComponentFixture, TestBed } from '@angular/core/testing';
import { QueryClient } from '@tanstack/angular-query-experimental';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { TRIP_CATEGORY_NAMES } from '../../services/expense-state.service';
import { TransactionService } from '../../services/transaction-service';
import { EditTransactionComponent } from './edit-transaction.component';

describe('EditTransactionComponent', () => {
  let component: EditTransactionComponent;
  let fixture: ComponentFixture<EditTransactionComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [EditTransactionComponent],
      providers: [{ provide: QueryClient, useValue: new QueryClient() }],
    }).compileComponents();

    fixture = TestBed.createComponent(EditTransactionComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('transaction', {
      id: '1',
      monthName: 'August 2026',
      date: '2026-08-19',
      description: 'Test transaction',
      amount: 10,
      category: 'Supermarket',
      createdAt: '2026-08-20T00:00:00.000Z',
    });
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('names the transaction and its amount when asking to delete it', () => {
    expect(component.deleteText()).toEqual({
      title: 'Delete “Test transaction”?',
      message: "€10.00 on 19 Aug 2026. This can't be undone.",
    });
  });

  const splitTx = {
    id: '2',
    monthName: 'October 2026',
    date: '2026-10-01',
    description: 'Dinner',
    amount: 3.34,
    category: 'Supermarket',
    createdAt: '2026-10-01T00:00:00.000Z',
    isSplit: true,
    paidBy: 'me' as const,
    splitBy: [1, 2],
    splitType: 'split' as const,
    totalAmount: 10,
    splitPaidPersonIds: [] as number[],
  };

  const amountInput = (): HTMLInputElement =>
    fixture.nativeElement.querySelector('#tx-edit-amount');

  it('edits a split by its total bill with the split picker', async () => {
    fixture.componentRef.setInput('transaction', splitTx);
    await fixture.whenStable();

    expect(amountInput().value).toBe('10');
    expect(amountInput().readOnly).toBe(false);
    expect(fixture.nativeElement.textContent).toContain('Total bill');
    expect(fixture.nativeElement.querySelector('app-split-fields')).toBeTruthy();
  });

  it('locks the money once someone has settled', async () => {
    fixture.componentRef.setInput('transaction', { ...splitTx, splitPaidPersonIds: [1] });
    await fixture.whenStable();

    expect(amountInput().readOnly).toBe(true);
    expect(fixture.nativeElement.querySelector('app-split-fields')).toBeNull();
    expect(fixture.nativeElement.textContent).toContain('amounts locked');
    expect(fixture.nativeElement.querySelector('.debt-settled')?.textContent).toContain('Settled');
  });

  it('keeps a trip-only category when it is picked on a trip transaction', async () => {
    fixture.componentRef.setInput('transaction', {
      id: '3',
      monthName: 'October 2026',
      date: '2026-10-01',
      description: 'Souvlaki',
      amount: 12,
      category: 'Accommodation',
      createdAt: '2026-10-01T00:00:00.000Z',
      adjustmentId: 'trip-1',
    });
    fixture.componentRef.setInput('categoryOverride', TRIP_CATEGORY_NAMES);
    await fixture.whenStable();

    component.setCategory('Food');

    expect(component.model().category).toBe('Food');
  });

  it('still matches regular categories when there is no override', () => {
    component.setCategory('takeaway');

    expect(component.model().category).toBe('Takeaway');
  });

  describe('saving with a date in a later month', () => {
    let update: ReturnType<typeof vi.spyOn>;
    let move: ReturnType<typeof vi.spyOn>;

    beforeEach(async () => {
      vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 9, 10) });
      const service = TestBed.inject(TransactionService);
      update = vi.spyOn(service, 'updateTransaction').mockResolvedValue(undefined);
      move = vi.spyOn(service, 'moveTransactionToPending').mockResolvedValue(undefined);
      fixture.componentRef.setInput('transaction', splitTx);
      await fixture.whenStable();
    });

    afterEach(() => {
      vi.useRealTimers();
      vi.restoreAllMocks();
    });

    const setDate = async (date: string) => {
      component.model.update((value) => ({ ...value, date }));
      await fixture.whenStable();
    };
    const text = (): string => fixture.nativeElement.textContent.replace(/\s+/g, ' ');

    it('says where it goes before saving, then moves it to pending', async () => {
      const updated = vi.fn();
      component.updated.subscribe(updated);
      const invalidate = vi.spyOn(TestBed.inject(QueryClient), 'invalidateQueries');

      await setDate('2026-11-05');
      expect(text()).toContain('Move to pending');
      expect(text()).toContain('November 2026 hasn’t started yet');
      expect(text()).toContain('The split leaves the balance until then');

      await component.onSubmit(new Event('submit'));

      expect(move).toHaveBeenCalledWith(
        splitTx,
        expect.objectContaining({ date: '2026-11-05', isSplit: true, totalAmount: 10 }),
      );
      expect(update).not.toHaveBeenCalled();
      expect(invalidate).toHaveBeenCalledWith({ queryKey: ['pendingTransactions'] });
      expect(updated).toHaveBeenCalledTimes(1);
    });

    it('saves directly within the month or to an earlier one', async () => {
      await setDate('2026-09-30');
      expect(text()).toContain('Save changes');
      expect(text()).not.toContain('hasn’t started yet');

      await component.onSubmit(new Event('submit'));

      expect(update).toHaveBeenCalledTimes(1);
      expect(move).not.toHaveBeenCalled();
    });

    it('does not mention the balance when there is nothing left to settle', async () => {
      await setDate('2026-11-05');
      component.resetSplit();
      await fixture.whenStable();

      expect(text()).toContain('hasn’t started yet');
      expect(text()).not.toContain('leaves the balance');
    });
  });
});
