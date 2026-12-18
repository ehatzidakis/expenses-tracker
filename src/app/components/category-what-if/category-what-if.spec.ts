import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Expense } from '../../models/expenses.model';
import { CategorySpend, ExpenseStateService } from '../../services/expense-state.service';
import { PrivacyService } from '../../services/privacy.service';
import { CategoryWhatIfComponent } from './category-what-if';

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

/** March 2025 to November 2026 at €77 each, then €20 so far in December. */
const expenses = [
  ...Array.from({ length: 21 }, (_, i) => ({
    id: String(i),
    MonthName: `${MONTHS[(2 + i) % 12]} ${2025 + Math.floor((2 + i) / 12)}`,
    Gaming: 77,
  })),
  { id: '21', MonthName: 'December 2026', Gaming: 20 },
] as Expense[];

const gaming: CategorySpend = {
  name: 'Gaming',
  amount: 1637,
  monthlyAverage: 77,
  previousMonthlyAverage: 72,
  isAllTime: true,
  percentage: 10,
  budget: 75,
  overallBudget: null,
  isOverBudget: true,
};

describe('CategoryWhatIfComponent', () => {
  let fixture: ComponentFixture<CategoryWhatIfComponent>;
  let root: HTMLElement;
  const data = signal<Expense[]>([]);

  beforeEach(() => {
    data.set(expenses);
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 18) });
    TestBed.configureTestingModule({
      imports: [CategoryWhatIfComponent],
      providers: [
        {
          provide: ExpenseStateService,
          useValue: { expensesQuery: { data } },
        },
      ],
    });
    fixture = TestBed.createComponent(CategoryWhatIfComponent);
    fixture.componentRef.setInput('category', gaming);
    fixture.detectChanges();
    root = fixture.nativeElement;
  });

  afterEach(() => {
    vi.useRealTimers();
    localStorage.clear();
  });

  const squash = (text: string | null | undefined) => (text ?? '').replace(/\s+/g, ' ').trim();
  const fields = () => [...root.querySelectorAll<HTMLInputElement>('input.plan-amount')];
  const amounts = () => fields().map((field) => field.value);
  const results = () =>
    [...root.querySelectorAll('.plan-result')].map((el) => squash(el.textContent));
  const ending = () => squash(root.querySelector('.plan-ending')?.textContent);
  const button = (name: string) =>
    [...root.querySelectorAll<HTMLButtonElement>('button')].find(
      (el) => squash(el.textContent) === name || el.getAttribute('aria-label') === name,
    )!;

  function tap(name: string): void {
    button(name).click();
    fixture.detectChanges();
  }

  function type(index: number, value: string): void {
    const field = fields()[index];
    field.value = value;
    field.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  }

  function leave(index: number): void {
    fields()[index].dispatchEvent(new Event('blur'));
    fixture.detectChanges();
  }

  function aimFor(value: string): void {
    const field = root.querySelector<HTMLInputElement>('input.plan-aim')!;
    field.value = value;
    field.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  }

  it('starts with this month, at what is already spent', () => {
    expect(squash(root.textContent)).toContain('Now €77 a month');
    expect(squash(root.textContent)).toContain('Dec 2026');
    expect(squash(root.textContent)).toContain('€20 spent so far');
    expect(amounts()).toEqual(['20']);
    expect(results()).toEqual(['€74 (−€3)']);
  });

  it('shows what 50, then 100, then nothing would do', () => {
    type(0, '50');
    tap('Add a month');
    type(1, '100');
    tap('Add a month');
    type(2, '0');
    expect(results()).toEqual(['€76 (−€1)', '€77 (+€1)', '€74 (−€3)']);
    expect(ending()).toContain('By the end of Feb 2027');
    expect(ending()).toContain('€74');
    expect(ending()).toContain('€3 less than now');
  });

  it('copies the amount above into a new month, and removes the last one', () => {
    type(0, '50');
    tap('Add a month');
    expect(amounts()).toEqual(['50', '50']);
    tap('Remove a month');
    expect(amounts()).toEqual(['50']);
    expect(button('Remove a month').disabled).toBe(true);
  });

  it('stops at 12 months', () => {
    for (let i = 0; i < 11; i++) tap('Add a month');
    expect(amounts()).toHaveLength(12);
    expect(button('Add a month').disabled).toBe(true);
  });

  it('steps to the next €10 and never below what is spent', () => {
    type(0, '34.5');
    tap('Raise Dec 2026');
    expect(amounts()).toEqual(['40']);
    tap('Lower Dec 2026');
    tap('Lower Dec 2026');
    expect(amounts()).toEqual(['20']);
    expect(button('Lower Dec 2026').disabled).toBe(true);
  });

  it('reads a comma as a decimal point', () => {
    tap('Add a month');
    type(1, '12,5');
    leave(1);
    expect(amounts()[1]).toBe('12.5');
  });

  it('leaves the field alone while typing and corrects it afterwards', () => {
    type(0, '5');
    expect(amounts()).toEqual(['5']);
    expect(results()).toEqual(['€74 (−€3)']);
    leave(0);
    expect(amounts()).toEqual(['20']);

    tap('Add a month');
    type(1, '');
    expect(amounts()[1]).toBe('');
    leave(1);
    expect(amounts()[1]).toBe('0');
  });

  it('fills in the equal amount an aim needs, and keeps up with added months', () => {
    tap('Add a month');
    tap('Add a month');
    aimFor('71');
    // 71 × 24 − 1617 = 87, so €29 each.
    expect(amounts()).toEqual(['29', '29', '29']);
    tap('Add a month');
    // 71 × 25 − 1617 = 158 over four months.
    expect(amounts()).toEqual(['39', '39', '39', '39']);
    tap('Remove a month');
    expect(amounts()).toEqual(['29', '29', '29']);
  });

  it('aims for the budget, or for the average before the last month raised it', () => {
    tap('€75 budget');
    expect(amounts()).toEqual(['33']);
    expect(button('€75 budget').getAttribute('aria-pressed')).toBe('true');
    expect(button('€72 before Nov 2026')).toBeDefined();
  });

  it('drops the aim once an amount is changed by hand', () => {
    tap('€75 budget');
    tap('Raise Dec 2026');
    expect(button('€75 budget').getAttribute('aria-pressed')).toBe('false');
    tap('Add a month');
    expect(amounts()).toEqual(['40', '40']);
  });

  it('says what is possible when an aim is out of reach', () => {
    tap('€72 before Nov 2026');
    expect(amounts()).toEqual(['20']);
    expect(squash(root.querySelector('[role="status"]')?.textContent)).toBe(
      "€72 isn't possible by the end of Dec 2026. Spending nothing more gets you to €74. It takes at least 2 months.",
    );

    aimFor('5');
    expect(squash(root.querySelector('[role="status"]')?.textContent)).toContain(
      'It takes more than a year.',
    );
  });

  it('never ends above a budget with cents', () => {
    fixture.componentRef.setInput('category', { ...gaming, budget: 72.5 });
    fixture.detectChanges();
    tap('Add a month');
    tap('Add a month');
    tap('€72.50 budget');
    expect(amounts()).toEqual(['40', '40', '40']);
    expect(ending()).toContain('€72');
    expect(squash(root.querySelector('[role="status"]')?.textContent)).toBe('');
  });

  it('brings back the amounts set by hand when an aim is cleared', () => {
    type(0, '50');
    tap('Add a month');
    type(1, '100');
    aimFor('7');
    expect(amounts()).toEqual(['20', '0']);
    aimFor('');
    expect(amounts()).toEqual(['50', '100']);

    tap('€75 budget');
    expect(amounts()).not.toEqual(['50', '100']);
    tap('€75 budget');
    expect(amounts()).toEqual(['50', '100']);
  });

  it('counts the wait from the end of the plan, past a big amount already recorded', () => {
    data.set([...expenses, { id: '22', MonthName: 'January 2027', Gaming: 400 } as Expense]);
    tap('Add a month');
    tap('€75 budget');
    // 1617 + 20 + 400 = 2037, under €75.50 a month from 27 months: six from now.
    expect(squash(root.querySelector('[role="status"]')?.textContent)).toContain(
      'It takes at least 6 months.',
    );
  });

  it('does not bring back text typed in a month that was removed', () => {
    type(0, '50');
    tap('Add a month');
    type(1, '100');
    tap('Remove a month');
    tap('Add a month');
    expect(amounts()).toEqual(['50', '50']);
  });

  it('blurs the typed aim in stealth mode like every other amount', () => {
    TestBed.inject(PrivacyService).isPrivacyMode.set(true);
    fixture.detectChanges();
    expect(root.querySelector('input.plan-aim')!.classList).toContain('blur-xs');
  });

  it('offers one choice when the earlier average is the budget', () => {
    fixture.componentRef.setInput('category', { ...gaming, budget: 72 });
    fixture.detectChanges();
    expect(button('€72 budget')).toBeDefined();
    expect(button('€72 before Nov 2026')).toBeUndefined();
  });

  it('does not offer the earlier average when the last month lowered it', () => {
    fixture.componentRef.setInput('category', { ...gaming, previousMonthlyAverage: 80 });
    fixture.detectChanges();
    expect(root.textContent).not.toContain('before Nov 2026');
  });
});
