import { computed, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';

import { BudgetPageComponent } from './budget-page';
import { ExpenseStateService } from '../../services/expense-state.service';
import { AdjustmentService } from '../../services/adjustment-service';
import { AuthService } from '../../services/auth.service';
import { TransactionService } from '../../services/transaction-service';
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
});
