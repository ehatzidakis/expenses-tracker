import { Component, input, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { AllTimeViewComponent } from './all-time-view';
import { ExpenseStateService } from '../../services/expense-state.service';
import { ExpenseService } from '../../services/expense-service';
import { AdjustmentService } from '../../services/adjustment-service';
import {
  BudgetSettingsService,
  normalizeBudgetSettings,
} from '../../services/budget-settings.service';
import { OverviewCardComponent } from '../overview-card.component/overview-card.component';
import { CategoryBreakdownComponent } from '../category-breakdown.component/category-breakdown.component';
import { Adjustment } from '../../models/adjustments.model';
import { Expense } from '../../models/expenses.model';

@Component({
  selector: 'app-overview-card',
  template: `<p class="spent">{{ monthlyExpenses() }}</p>
    <p class="saved">{{ totalSaved() }}</p>`,
})
class StubOverviewCard {
  readonly totalSpend = input(0);
  readonly totalSaved = input(0);
  readonly monthlyExpenses = input(0);
  readonly oneOffExpenses = input(0);
  readonly monthlySaved = input(0);
  readonly oneOffBonuses = input(0);
  readonly yearlyBreakdown = input<unknown>([]);
  readonly dateRangeInfo = input<unknown>(null);
}

@Component({ selector: 'app-category-breakdown', template: '' })
class StubCategoryBreakdown {
  readonly categories = input<unknown>([]);
  readonly months = input<unknown>([]);
  readonly adjustments = input<unknown>([]);
}

const monthName = (monthsAgo: number) => {
  const date = new Date(new Date().getFullYear(), new Date().getMonth() - monthsAgo, 1);
  return `${date.toLocaleString('en-US', { month: 'long' })} ${date.getFullYear()}`;
};

// Synthetic months only.
const month = (id: string, name: string, supermarket: number): Expense => ({
  id,
  MonthName: name,
  TotalWage: 1600,
  Supermarket: supermarket,
  Medical: 0,
  Personal: 0,
  EatingOut: 0,
  Utilities: 0,
  Takeaway: 0,
  Tickets: 0,
  Gaming: 0,
  Cats: 0,
  Travel: 0,
  Subscriptions: 0,
  Gym: 0,
});

describe('AllTimeViewComponent', () => {
  it('counts a trip in the year it starts and a one-off in the year it ends', async () => {
    const adjustments: Adjustment[] = [
      {
        id: 'trip',
        title: 'Trip',
        adjType: false,
        amount: 400,
        startDate: new Date(2025, 11, 28),
        endDate: new Date(2026, 0, 3),
        isTrip: true,
      },
      {
        id: 'bonus',
        title: 'Bonus',
        adjType: true,
        amount: 150,
        startDate: new Date(2025, 11, 31),
        endDate: new Date(2026, 0, 1),
      },
    ];
    await TestBed.configureTestingModule({
      imports: [AllTimeViewComponent],
      providers: [
        {
          provide: ExpenseService,
          useValue: {
            getExpensesQuery: () => ({
              data: signal([month('1', 'December 2025', 100), month('2', 'January 2026', 200)]),
              isPending: signal(false),
              isError: signal(false),
            }),
          },
        },
        {
          provide: BudgetSettingsService,
          useValue: { settings: signal(normalizeBudgetSettings()), getCategoryBudget: () => 280 },
        },
        {
          provide: AdjustmentService,
          useValue: { getAdjustmentsQuery: () => ({ data: signal(adjustments) }) },
        },
      ],
    })
      .overrideComponent(AllTimeViewComponent, {
        remove: { imports: [OverviewCardComponent, CategoryBreakdownComponent] },
        add: { imports: [StubOverviewCard, StubCategoryBreakdown] },
      })
      .compileComponents();

    const fixture = TestBed.createComponent(AllTimeViewComponent);

    expect(fixture.componentInstance.yearlyBreakdown()).toEqual([
      {
        year: 2025,
        monthlyExpenses: 100,
        oneOffExpenses: 400,
        monthlySaved: 1500,
        oneOffBonuses: 0,
      },
      {
        year: 2026,
        monthlyExpenses: 200,
        oneOffExpenses: 0,
        monthlySaved: 1400,
        oneOffBonuses: 150,
      },
    ]);
  });

  it('shows all-time totals without changing the selected month', async () => {
    await TestBed.configureTestingModule({
      imports: [AllTimeViewComponent],
      providers: [
        {
          provide: ExpenseService,
          useValue: {
            getExpensesQuery: () => ({
              data: signal([month('1', monthName(2), 100), month('2', monthName(1), 200)]),
              isPending: signal(false),
              isError: signal(false),
            }),
          },
        },
        {
          provide: BudgetSettingsService,
          useValue: { settings: signal(normalizeBudgetSettings()), getCategoryBudget: () => 280 },
        },
        {
          provide: AdjustmentService,
          useValue: { getAdjustmentsQuery: () => ({ data: signal([]) }) },
        },
      ],
    })
      .overrideComponent(AllTimeViewComponent, {
        remove: { imports: [OverviewCardComponent, CategoryBreakdownComponent] },
        add: { imports: [StubOverviewCard, StubCategoryBreakdown] },
      })
      .compileComponents();

    const state = TestBed.inject(ExpenseStateService);
    state.selectMonth('1');

    const fixture = TestBed.createComponent(AllTimeViewComponent);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;

    expect(element.querySelector('.spent')?.textContent).toBe('300');
    expect(element.querySelector('.saved')?.textContent).toBe('2900');
    expect(state.selectedExpenseId()).toBe('1');
  });
});
