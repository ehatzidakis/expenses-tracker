import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { QueryClient, provideTanStackQuery } from '@tanstack/angular-query-experimental';
import { beforeEach, describe, expect, it } from 'vitest';
import { CategorySpend, ExpenseStateService } from '../../services/expense-state.service';
import { TransactionService } from '../../services/transaction-service';
import { CategoryBreakdownDetailsComponent } from './category-breakdown-details';

const gaming: CategorySpend = {
  name: 'Gaming',
  amount: 150,
  monthlyAverage: 75,
  previousMonthlyAverage: 50,
  isAllTime: true,
  percentage: 100,
  budget: 75,
  overallBudget: null,
  isOverBudget: false,
};

describe('CategoryBreakdownDetailsComponent', () => {
  let fixture: ComponentFixture<CategoryBreakdownDetailsComponent>;
  const root = () => fixture.nativeElement as HTMLElement;
  const whatIf = () =>
    [...root().querySelectorAll('button')].find((el) => el.textContent?.trim() === 'What if');

  async function render(category: CategorySpend, monthName = ''): Promise<void> {
    fixture = TestBed.createComponent(CategoryBreakdownDetailsComponent);
    fixture.componentRef.setInput('category', category);
    fixture.componentRef.setInput('monthName', monthName);
    for (let i = 0; i < 3; i++) {
      await new Promise((resolve) => setTimeout(resolve));
      await fixture.whenStable();
    }
  }

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [CategoryBreakdownDetailsComponent],
      providers: [
        provideTanStackQuery(new QueryClient()),
        { provide: TransactionService, useValue: { fetchMonthTransactions: async () => [] } },
        {
          provide: ExpenseStateService,
          useValue: { expensesQuery: { data: signal([]) } },
        },
      ],
    });
  });

  it('opens What if from an all-time category and closes it again', async () => {
    await render(gaming);
    whatIf()!.click();
    await fixture.whenStable();
    expect(root().querySelector('app-category-what-if')?.textContent).toContain('What if · Gaming');

    root().querySelector<HTMLButtonElement>('[aria-label="Close"]')!.click();
    await fixture.whenStable();
    expect(root().querySelector('app-category-what-if')).toBeNull();
  });

  it('has no What if for a month, or before there is an average', async () => {
    await render({ ...gaming, isAllTime: false }, 'December 2026');
    expect(whatIf()).toBeUndefined();
    await render({ ...gaming, monthlyAverage: null });
    expect(whatIf()).toBeUndefined();
  });
});
