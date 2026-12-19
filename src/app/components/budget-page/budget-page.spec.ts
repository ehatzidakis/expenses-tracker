import { CUSTOM_ELEMENTS_SCHEMA, computed, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';

import { BudgetPageComponent } from './budget-page';
import { ExpenseStateService } from '../../services/expense-state.service';
import { AdjustmentService } from '../../services/adjustment-service';
import { AuthService } from '../../services/auth.service';
import { TransactionService } from '../../services/transaction-service';
import { MonthCardService } from '../../services/month-card.service';
import { CategoryBreakdownComponent } from '../category-breakdown.component/category-breakdown.component';
import { MonthSelectorComponent } from '../month-selector.component/month-selector.component';
import { RecentTransactionsComponent } from '../recent-transactions/recent-transactions';
import { SplitzesLauncher } from '../../services/splitzes-launcher.service';

describe('BudgetPageComponent', () => {
  it('offers Month, Trips and One-offs, with All time living in Overview', async () => {
    const setBudgetMode = vi.fn();
    await TestBed.configureTestingModule({
      imports: [BudgetPageComponent],
      providers: [
        {
          // No months yet, so the page renders only the switch and its empty state.
          provide: ExpenseStateService,
          useValue: {
            budgetMode: signal('month'),
            expensesQuery: { isPending: signal(false), isError: signal(false), data: signal([]) },
            processedExpenses: signal([]),
            selectedExpense: signal(null),
            setBudgetMode,
          },
        },
        {
          provide: AdjustmentService,
          useValue: { getAdjustmentsQuery: () => ({ data: signal([]) }) },
        },
        { provide: AuthService, useValue: { isAdmin: computed(() => false) } },
        {
          provide: TransactionService,
          useValue: { getPendingTransactionsQuery: () => ({ data: signal([]) }) },
        },
        { provide: SplitzesLauncher, useValue: { open: vi.fn() } },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(BudgetPageComponent);
    await fixture.whenStable();
    const group = (fixture.nativeElement as HTMLElement).querySelector('[aria-label="Period"]');
    const labels = Array.from(group?.querySelectorAll('button') ?? [], (button) =>
      button.textContent?.trim(),
    );

    expect(labels).toEqual(['Month', 'Trips', 'One-offs']);
    expect(group?.className).toContain('grid-cols-3');
  });

  it('shows the month card picked in Settings, with the review line in either', async () => {
    const month = { id: '1', MonthName: 'December 2026' };
    const open = vi.fn();
    const rings = signal(true);
    await TestBed.configureTestingModule({
      imports: [BudgetPageComponent],
      providers: [
        {
          provide: ExpenseStateService,
          useValue: {
            budgetMode: signal('month'),
            expensesQuery: { isPending: signal(false), isError: signal(false), data: signal([]) },
            processedExpenses: signal([month]),
            selectedExpense: signal(month),
            selectedTotalWage: signal(1600),
            categoryBreakdown: signal([{ name: 'Groceries', amount: 750, budget: 1000 }]),
          },
        },
        {
          provide: AdjustmentService,
          useValue: { getAdjustmentsQuery: () => ({ data: signal([]) }) },
        },
        { provide: AuthService, useValue: { isAdmin: computed(() => true) } },
        {
          provide: TransactionService,
          useValue: {
            getPendingTransactionsQuery: () => ({
              data: signal([{ id: 'p1', amount: 12, sourceRole: 'kiosk' }]),
            }),
          },
        },
        { provide: SplitzesLauncher, useValue: { open } },
        { provide: MonthCardService, useValue: { rings } },
      ],
    })
      // Only the card is under test; its neighbours need the whole data layer.
      .overrideComponent(BudgetPageComponent, {
        remove: {
          imports: [MonthSelectorComponent, CategoryBreakdownComponent, RecentTransactionsComponent],
        },
        add: { schemas: [CUSTOM_ELEMENTS_SCHEMA] },
      })
      .compileComponents();

    const fixture = TestBed.createComponent(BudgetPageComponent);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const shown = () =>
      Array.from(el.querySelectorAll('app-month-rings-summary, app-month-summary'), (card) =>
        card.tagName.toLowerCase(),
      );
    const review = () => el.querySelector<HTMLButtonElement>('.review-line');

    expect(shown()).toEqual(['app-month-rings-summary']);
    expect(review()?.textContent).toContain('1 waiting for review');
    expect(review()?.closest('app-month-rings-summary')).not.toBeNull();

    rings.set(false);
    await fixture.whenStable();
    expect(shown()).toEqual(['app-month-summary']);
    expect(review()?.closest('app-month-summary')).not.toBeNull();
    review()?.click();
    expect(open).toHaveBeenCalledWith('incoming');
  });
});
