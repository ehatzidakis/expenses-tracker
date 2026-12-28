import { Component, output, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { vi } from 'vitest';

import { OverviewPageComponent } from './overview-page';
import { ExpenseStateService } from '../../services/expense-state.service';
import { BudgetSettingsService } from '../../services/budget-settings.service';
import { AllTimeViewComponent } from '../all-time-view/all-time-view';
import { ElectricityPageComponent } from '../electricity-page/electricity-page';
import { UtilitySumComponent } from '../utility-sum-component/utility-sum-component';
import { CategoryAverageComponent } from '../category-average/category-average';
import { Expense } from '../../models/expenses.model';

@Component({ selector: 'app-all-time-view', template: '<p>all-time-stub</p>' })
class StubAllTime {}

@Component({
  selector: 'app-utility-sum',
  template: '<button (click)="openElectricity.emit()">energy-stub</button>',
})
class StubUtilitySum {
  openElectricity = output<void>();
}

@Component({
  selector: 'app-electricity-page',
  template: 'electricity-stub <button (click)="back.emit()">back-stub</button>',
})
class StubElectricity {
  back = output<void>();
}

@Component({ selector: 'app-category-average', template: '' })
class StubCategoryAverage {}

const monthName = (monthsAgo: number) => {
  const date = new Date(new Date().getFullYear(), new Date().getMonth() - monthsAgo, 1);
  return `${date.toLocaleString('en-US', { month: 'long' })} ${date.getFullYear()}`;
};

// Synthetic months only.
const month = (id: string, monthsAgo: number, v: Partial<Expense> = {}): Expense => ({
  id,
  MonthName: monthName(monthsAgo),
  TotalWage: 1600,
  Supermarket: 0,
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
  ...v,
});

const THREE_MONTHS = [
  month('a', 2, { Supermarket: 200 }),
  month('b', 1, { Supermarket: 260 }),
  month('c', 0, { Supermarket: 40 }),
];

async function render(
  records: Expense[],
  budget = 100,
): Promise<ComponentFixture<OverviewPageComponent>> {
  await TestBed.configureTestingModule({
    imports: [OverviewPageComponent],
    providers: [
      {
        provide: ExpenseStateService,
        useValue: {
          expensesQuery: {
            data: signal(records),
            isPending: signal(false),
            isError: signal(false),
            refetch: vi.fn(),
          },
        },
      },
      { provide: BudgetSettingsService, useValue: { getCategoryBudget: () => budget } },
    ],
  })
    .overrideComponent(OverviewPageComponent, {
      remove: {
        imports: [
          AllTimeViewComponent,
          UtilitySumComponent,
          CategoryAverageComponent,
          ElectricityPageComponent,
        ],
      },
      add: { imports: [StubAllTime, StubUtilitySum, StubCategoryAverage, StubElectricity] },
    })
    .compileComponents();

  const fixture = TestBed.createComponent(OverviewPageComponent);
  await fixture.whenStable();
  return fixture;
}

const text = (fixture: ComponentFixture<unknown>) =>
  (fixture.nativeElement as HTMLElement).textContent ?? '';

const buttons = (fixture: ComponentFixture<unknown>) =>
  Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('button'));

const button = (fixture: ComponentFixture<unknown>, label: string) =>
  buttons(fixture).find((b) => b.textContent?.trim() === label);

async function open(fixture: ComponentFixture<unknown>, label: string): Promise<void> {
  button(fixture, label)?.click();
  await fixture.whenStable();
}

describe('OverviewPageComponent', () => {
  it('opens on All time with the tabs in order', async () => {
    const fixture = await render(THREE_MONTHS);
    const tabs = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll('[role="tab"]'),
    );

    expect(tabs.map((tab) => tab.textContent?.trim())).toEqual([
      'All time',
      'Typical costs',
      'Trends',
    ]);
    expect(tabs[0].getAttribute('aria-selected')).toBe('true');
    expect(text(fixture)).toContain('all-time-stub');
  });

  it('shows the range switch only on Trends', async () => {
    const fixture = await render(THREE_MONTHS);
    expect(button(fixture, '6M')).toBeUndefined();

    await open(fixture, 'Typical costs');
    expect(button(fixture, '6M')).toBeUndefined();

    await open(fixture, 'Trends');
    expect(button(fixture, 'All')).toBeDefined();
    expect(button(fixture, '6M')).toBeDefined();
    expect(button(fixture, '12M')).toBeDefined();
  });

  it('drops the range note from Typical costs', async () => {
    const fixture = await render(THREE_MONTHS);
    await open(fixture, 'Typical costs');

    expect(text(fixture)).not.toContain("The range doesn't apply here");
  });

  it('keeps the Trends range across tab switches', async () => {
    const fixture = await render(THREE_MONTHS);
    await open(fixture, 'Trends');
    await open(fixture, '6M');
    await open(fixture, 'All time');
    await open(fixture, 'Trends');

    expect(button(fixture, '6M')?.getAttribute('aria-pressed')).toBe('true');
  });

  it('shows each category average to the cent', async () => {
    const fixture = await render(
      [month('a', 2, { Supermarket: 75.3 }), month('b', 1, { Supermarket: 75.3 }), month('c', 0)],
      75,
    );
    await open(fixture, 'Trends');
    const grid = (fixture.nativeElement as HTMLElement).querySelector('app-typical-month-grid');

    expect(grid?.textContent?.replace(/\s+/g, ' ')).toContain('€75.30 / €75');
  });

  it('explains when no month in range has finished', async () => {
    const fixture = await render([month('c', 0, { Supermarket: 40 })]);
    await open(fixture, 'Trends');

    expect(text(fixture)).toContain('Averages appear once a month in this range has finished.');
  });
});

describe('Electricity page', () => {
  it('replaces the Overview tabs, and Back returns to Typical costs', async () => {
    window.scrollTo = vi.fn() as never;
    const fixture = await render(THREE_MONTHS);
    fixture.componentInstance.section.set('costs');
    await fixture.whenStable();
    buttons(fixture).find((b) => b.textContent?.includes('energy-stub'))!.click();
    await fixture.whenStable();
    expect(text(fixture)).toContain('electricity-stub');
    expect(text(fixture)).not.toContain('All time');

    buttons(fixture).find((b) => b.textContent?.includes('back-stub'))!.click();
    await fixture.whenStable();
    expect(text(fixture)).toContain('energy-stub');
  });
});
