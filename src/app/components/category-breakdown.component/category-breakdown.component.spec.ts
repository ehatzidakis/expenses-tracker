import { ComponentFixture, TestBed } from '@angular/core/testing';
import { QueryClient, provideTanStackQuery } from '@tanstack/angular-query-experimental';
import { vi } from 'vitest';

import { CategoryBreakdownComponent } from './category-breakdown.component';
import { TransactionService } from '../../services/transaction-service';

const categories = [
  {
    name: 'Utilities',
    amount: 25,
    monthlyAverage: null,
    previousMonthlyAverage: null,
    isAllTime: false,
    percentage: 100,
    budget: 110,
    overallBudget: null,
    isOverBudget: false,
  },
];

const tx = (id: string, category: string, adjustmentId?: string) => ({
  id,
  monthName: 'August 2026',
  date: '2026-08-01',
  description: id,
  amount: 10,
  category,
  createdAt: '',
  adjustmentId,
});

/** TanStack Query delivers results on a timer tick; wait for it, then for Angular. */
async function settle(fixture: { whenStable: () => Promise<unknown> }): Promise<void> {
  for (let i = 0; i < 3; i++) {
    await new Promise((resolve) => setTimeout(resolve));
    await fixture.whenStable();
  }
}

describe('CategoryBreakdownComponent', () => {
  let component: CategoryBreakdownComponent;
  let fixture: ComponentFixture<CategoryBreakdownComponent>;
  let queryClient: QueryClient;
  let fetchMonthTransactions: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    // Fresh for a while like the app's cache, so a second observer reuses the data.
    queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false, staleTime: 300_000 } },
    });
    fetchMonthTransactions = vi
      .fn()
      .mockResolvedValueOnce([tx('a', 'Utilities'), tx('b', 'Gym'), tx('c', 'Utilities', 'trip')])
      .mockResolvedValueOnce([tx('a', 'Utilities')]);

    await TestBed.configureTestingModule({
      imports: [CategoryBreakdownComponent],
      providers: [
        provideTanStackQuery(queryClient),
        { provide: TransactionService, useValue: { fetchMonthTransactions } },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(CategoryBreakdownComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('categories', []);
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('keeps the plain "Categories" heading when there is no scope to switch', () => {
    fixture.detectChanges();
    const heading = (fixture.nativeElement as HTMLElement).querySelector('h2');

    expect(heading?.textContent?.trim()).toBe('Categories');
    expect(heading?.querySelector('button')).toBeNull();
  });

  it('turns the heading into the monthly/trips switch when given a scope', async () => {
    const scopes: string[] = [];
    component.scope.subscribe((scope) => scopes.push(scope ?? 'none'));
    fixture.componentRef.setInput('scope', 'monthly');
    await fixture.whenStable();
    const button = (fixture.nativeElement as HTMLElement).querySelector(
      'h2 button',
    ) as HTMLButtonElement;

    expect(button.textContent).toContain('Monthly categories');
    button.click();
    expect(scopes).toEqual(['trips']);
  });

  it('shows the budget left beside the heading, without the budget total', async () => {
    fixture.componentRef.setInput('categories', [
      { ...categories[0], amount: 25, budget: 110 },
      { ...categories[0], name: 'Gym', amount: 20.55, budget: 65 },
    ]);
    fixture.componentRef.setInput('pace', 0.4);
    await fixture.whenStable();
    const left = () =>
      (fixture.nativeElement as HTMLElement).querySelector('.budget-left')?.textContent?.trim();
    expect(left()).toBe('€129.45 left on budget');

    fixture.componentRef.setInput('pace', 1);
    await fixture.whenStable();
    expect(left()).toBe('€129.45 under budget');

    fixture.componentRef.setInput('categories', [{ ...categories[0], amount: 120, budget: 110 }]);
    await fixture.whenStable();
    expect(left()).toBe('€10.00 over budget');
  });

  it('adds the share of budget to over/left only under the % sorts', async () => {
    fixture.componentRef.setInput('categories', [
      { ...categories[0], amount: 25, budget: 110 },
      { ...categories[0], name: 'Gym', amount: 80, budget: 65 },
      { ...categories[0], name: 'Cats', amount: 49.9, budget: 50 },
    ]);
    fixture.componentRef.setInput('pace', 1);
    const text = () => (fixture.nativeElement as HTMLElement).textContent ?? '';

    try {
      await fixture.whenStable();
      expect(text()).toContain('€85.00 under');
      expect(text()).not.toContain('%)');

      component.setSort('over-desc');
      await fixture.whenStable();
      expect(text()).toContain('€15.00 over (23%)');
      expect(text()).toContain('€85.00 under (77%)');
      expect(text()).toContain('€0.10 under (<1%)');

      component.setSort('over-asc');
      await fixture.whenStable();
      expect(text()).toContain('€15.00 over (23%)');

      component.setSort('left-desc');
      await fixture.whenStable();
      expect(text()).not.toContain('%)');
    } finally {
      localStorage.removeItem('categorySort');
    }
  });

  it('shows a row ahead of pace as plain "left", with its % under a % sort', async () => {
    // €200 of €280 at 40% through the month would have read "ahead of pace".
    fixture.componentRef.setInput('categories', [
      { ...categories[0], name: 'Supermarket', amount: 200, budget: 280 },
    ]);
    fixture.componentRef.setInput('pace', 0.4);
    const text = () => (fixture.nativeElement as HTMLElement).textContent ?? '';

    try {
      await fixture.whenStable();
      expect(text()).toContain('€80.00 left');
      expect(text()).not.toContain('ahead of pace');

      component.setSort('over-asc');
      await fixture.whenStable();
      expect(text()).toContain('€80.00 left (29%)');
    } finally {
      localStorage.removeItem('categorySort');
    }
  });

  it('shows all-time averages with last month’s change, adding over/under % under the % sorts', async () => {
    const allTime = { ...categories[0], isAllTime: true, amount: 1000 };
    fixture.componentRef.setInput('categories', [
      {
        ...allTime,
        name: 'Gym',
        monthlyAverage: 80,
        previousMonthlyAverage: 78,
        budget: 65,
        isOverBudget: true,
      },
      {
        ...allTime,
        name: 'Utilities',
        monthlyAverage: 99,
        previousMonthlyAverage: 101,
        budget: 110,
      },
      { ...allTime, name: 'Personal', monthlyAverage: 40, budget: 62.5 },
    ]);
    const text = () => (fixture.nativeElement as HTMLElement).textContent ?? '';

    try {
      await fixture.whenStable();
      expect(text()).toContain('€80 (+€2) / €65');
      expect(text()).toContain('€99 (−€2) / €110');
      expect(text()).toContain('€40 / €62.50');
      expect(text()).not.toContain('Previously');
      expect(text()).not.toContain('%');

      // Average: red over budget, green within. Change: red up, green down. Budget: plain ink.
      const spans = [...(fixture.nativeElement as HTMLElement).querySelectorAll('span')];
      const colour = (content: string) =>
        spans.find((span) => span.textContent === content)?.className ?? '';
      expect(colour('€80')).toContain('text-cherry');
      expect(colour('€99')).toContain('text-avocado');
      expect(colour(' (+€2)')).toContain('text-cherry');
      expect(colour(' (−€2)')).toContain('text-avocado');
      expect(colour('€65')).toMatch(/\btext-ink\b/);

      component.setSort('over-desc');
      await fixture.whenStable();
      expect(text()).toContain('€80 (+€2) / €65 · 23% over');
      expect(text()).toContain('€99 (−€2) / €110 · 10% under');
    } finally {
      localStorage.removeItem('categorySort');
    }
  });

  it('does not load anything without a month', async () => {
    fixture.componentRef.setInput('categories', categories);
    await fixture.whenStable();

    expect(fetchMonthTransactions).not.toHaveBeenCalled();
    expect(component.transactionCounts()).toEqual({});
  });

  it('counts the month transactions per category, trip ones included', async () => {
    fixture.componentRef.setInput('categories', categories);
    fixture.componentRef.setInput('monthName', 'August 2026');
    await settle(fixture);

    expect(fetchMonthTransactions).toHaveBeenCalledWith('August 2026');
    expect(component.transactionCounts()).toEqual({ Utilities: 2, Gym: 1 });
  });

  it('recounts after a save invalidates the expenses queries', async () => {
    fixture.componentRef.setInput('categories', categories);
    fixture.componentRef.setInput('monthName', 'August 2026');
    await settle(fixture);

    await queryClient.invalidateQueries({ queryKey: ['expenses'] });
    await settle(fixture);

    expect(fetchMonthTransactions).toHaveBeenCalledTimes(2);
    expect(component.transactionCounts()).toEqual({ Utilities: 1 });
  });

  it('lists an opened category from the cached month without another fetch', async () => {
    fixture.componentRef.setInput('categories', categories);
    fixture.componentRef.setInput('monthName', 'August 2026');
    await settle(fixture);

    component.toggleCategory('Utilities');
    await settle(fixture);

    const text = fixture.nativeElement.textContent as string;
    expect(fetchMonthTransactions).toHaveBeenCalledTimes(1);
    expect(text).toContain('a');
    expect(text).toContain('c');
    expect(fixture.nativeElement.querySelectorAll('app-transaction-list button').length).toBe(2);
  });
});
