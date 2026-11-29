import { describe, expect, it } from 'vitest';
import { Expense } from '../models/expenses.model';
import {
  averageMonth,
  categoryAverages,
  categorySwings,
  inRange,
  monthTotals,
  parseMonthName,
} from './chart-data';

// Synthetic months only.
const month = (id: string, MonthName: string, v: Partial<Expense>): Expense => ({
  id,
  MonthName,
  TotalWage: 1000,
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

const budgetFor = (name: string) => ({ Supermarket: 200, EatingOut: 100 })[name] ?? null;
const now = new Date(2026, 10, 6);

const EXPENSES = [
  month('c', 'November 2026', { Supermarket: 50 }),
  month('a', 'September 2026', { Supermarket: 180, EatingOut: 120 }),
  month('b', 'October 2026', { Supermarket: 220, EatingOut: 60 }),
  month('ALL', 'All Time', { Supermarket: 999 }),
];

describe('chart data', () => {
  it('reads month names', () => {
    expect(parseMonthName('October 2026')).toEqual({ year: 2026, month: 9 });
    expect(parseMonthName('All Time')).toBeNull();
  });

  it('orders months oldest first, drops the aggregate and flags the month in progress', () => {
    const months = monthTotals(EXPENSES, budgetFor, now);
    expect(months.map((m) => m.id)).toEqual(['a', 'b', 'c']);
    expect(months[0]).toMatchObject({ spent: 300, budget: 300, saved: 700, current: false });
    expect(months[2].current).toBe(true);
  });

  it('keeps every month when the range holds fewer finished months than it asks for', () => {
    const months = monthTotals(EXPENSES, budgetFor, now);
    expect(inRange(months, '6m').map((m) => m.id)).toEqual(['a', 'b', 'c']);
  });

  describe('ranges count finished months', () => {
    // Fourteen finished months (September 2025 to October 2026), November in progress, and a
    // December record made early by a future-dated expense.
    const records = Array.from({ length: 16 }, (_, i) => {
      const first = new Date(2025, 8 + i, 1);
      const name = `${first.toLocaleString('en-US', { month: 'long' })} ${first.getFullYear()}`;
      return month(`m${i}`, name, { Supermarket: 100 });
    });
    const months = monthTotals(records, budgetFor, now);

    it('flags a month after the one in progress as upcoming, not finished', () => {
      expect(months.at(-1)).toMatchObject({ monthName: 'December 2026', upcoming: true });
      expect(months.at(-2)).toMatchObject({ current: true, upcoming: false });
      expect(months.filter((m) => m.upcoming)).toHaveLength(1);
    });

    it('6M is the last six finished months, with the month in progress and upcoming ones after', () => {
      const range = inRange(months, '6m');
      expect(range.map((m) => m.monthName)).toHaveLength(8);
      expect(range[0].monthName).toBe('May 2026');
      expect(range.at(-1)?.monthName).toBe('December 2026');
      expect(averageMonth(range).count).toBe(6);
    });

    it('12M is the last twelve finished months', () => {
      const range = inRange(months, '12m');
      expect(range[0].monthName).toBe('November 2025');
      expect(averageMonth(range).count).toBe(12);
      expect(categorySwings(records, range)[0].mean).toBe(100);
    });
  });

  it('averages finished months only', () => {
    const months = monthTotals(EXPENSES, budgetFor, now);
    expect(averageMonth(months)).toEqual({ spent: 290, saved: 710, count: 2 });
  });

  it('ranks categories by their monthly average', () => {
    const months = monthTotals(EXPENSES, budgetFor, now);
    const rows = categoryAverages(EXPENSES, months, budgetFor);
    expect(rows[0]).toEqual({ name: 'Supermarket', average: 200, budget: 200 });
    expect(rows[1]).toEqual({ name: 'EatingOut', average: 90, budget: 100 });
  });

  describe('categorySwings', () => {
    const SWING_EXPENSES = [
      month('m1', 'August 2026', { Supermarket: 100, Gym: 50 }),
      month('m2', 'September 2026', { Supermarket: 200, Gym: 50 }),
      month('m3', 'October 2026', { Supermarket: 300, Gym: 50, EatingOut: 90 }),
      month('m4', 'November 2026', { Supermarket: 5000 }),
    ];
    const months = monthTotals(SWING_EXPENSES, budgetFor, now);

    it('ranks used categories least steady first, over finished months only', () => {
      const rows = categorySwings(SWING_EXPENSES, months);
      expect(rows.map((r) => r.name)).toEqual(['EatingOut', 'Supermarket', 'Gym']);
      expect(rows[1]).toEqual({ name: 'Supermarket', mean: 200, sd: 100, cv: 0.5, low: 100, high: 300 });
      expect(rows[2]).toMatchObject({ name: 'Gym', mean: 50, sd: 0, cv: 0 });
    });

    it('counts empty months as zero and floors the usual range at zero', () => {
      const eatingOut = categorySwings(SWING_EXPENSES, months)[0];
      expect(eatingOut.mean).toBe(30);
      expect(eatingOut.sd).toBeCloseTo(Math.sqrt(2700));
      expect(eatingOut.cv).toBeCloseTo(Math.sqrt(2700) / 30);
      expect(eatingOut.low).toBe(0);
    });

    it('needs three finished months', () => {
      expect(categorySwings(SWING_EXPENSES, months.slice(1))).toEqual([]);
    });
  });
});

describe('budgets that changed over time', () => {
  const now = new Date(2026, 10, 28);
  const records = [
    month('feb', 'February 2026', { Gym: 70 }),
    month('jul', 'July 2026', { Gym: 70 }),
  ];
  // Gym was 100 in February 2026 and 62.50 from March 2026.
  const budgetFor = (name: string, monthName?: string) =>
    name === 'Gym' ? (monthName === 'February 2026' ? 100 : 62.5) : null;

  it('gives each month its own total budget', () => {
    const months = monthTotals(records, budgetFor, now);
    expect(months.map((m) => m.budget)).toEqual([100, 62.5]);
  });

  it('compares a category average with today’s budget, not the budgets those months had', () => {
    const months = monthTotals(records, budgetFor, now);
    const gym = categoryAverages(records, months, budgetFor).find((row) => row.name === 'Gym');
    expect(gym?.budget).toBe(62.5);
    expect(categoryAverages(records, months, budgetFor).find((r) => r.name === 'Cats')?.budget).toBeNull();
  });
});

