import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { describe, expect, it } from 'vitest';
import { Expense } from '../models/expenses.model';
import {
  BudgetSettingsService,
  normalizeBudgetSettings,
} from '../services/budget-settings.service';
import { ExpenseService } from '../services/expense-service';
import { ExpenseStateService } from '../services/expense-state.service';
import {
  amountsForAim,
  monthKeyAfter,
  monthsToReach,
  planAverages,
  whatIfBase,
  WhatIfBase,
} from './what-if';

const record = (id: string, MonthName: string, Gaming: number) =>
  ({ id, MonthName, Gaming }) as Expense;

/** 21 finished months averaging €77. */
const base: WhatIfBase = { total: 1617, count: 21, recorded: new Map() };

describe('whatIfBase', () => {
  const now = new Date(2026, 11, 18);

  it('counts finished months, and keeps this month and later ones apart', () => {
    const result = whatIfBase(
      [
        record('1', 'October 2026', 50),
        record('2', 'November 2026', 100),
        record('3', 'December 2026', 20.35),
        record('4', 'January 2027', 15),
      ],
      'Gaming',
      now,
    );
    expect(result.total).toBe(150);
    expect(result.count).toBe(2);
    expect([...result.recorded]).toEqual([
      ['2026-12', 20.35],
      ['2027-01', 15],
    ]);
  });

  it('starts from the same average the category row shows', () => {
    const name = (monthsAgo: number) => {
      const today = new Date();
      const date = new Date(today.getFullYear(), today.getMonth() - monthsAgo, 1);
      return `${date.toLocaleString('en-US', { month: 'long' })} ${date.getFullYear()}`;
    };
    const expenses = [
      record('1', name(3), 80.4),
      record('2', name(2), 31),
      record('3', name(1), 115.9),
      record('4', name(0), 500),
    ];
    TestBed.configureTestingModule({
      providers: [
        {
          provide: ExpenseService,
          useValue: { getExpensesQuery: () => ({ data: signal(expenses) }) },
        },
        {
          provide: BudgetSettingsService,
          useValue: {
            settings: signal(normalizeBudgetSettings()),
            getCategoryBudget: () => 75,
          },
        },
      ],
    });
    const row = TestBed.inject(ExpenseStateService)
      .allTimeCategoryBreakdown()
      .find((item) => item.name === 'Gaming');
    const result = whatIfBase(expenses, 'Gaming');
    expect(Math.round(result.total / result.count)).toBe(row!.monthlyAverage);
  });
});

describe('planAverages', () => {
  it('gives the average after each month and what that month did', () => {
    expect(planAverages(base, [50, 100, 0])).toEqual([
      { average: 76, change: -1 },
      { average: 77, change: 1 },
      { average: 74, change: -3 },
    ]);
  });
});

describe('amountsForAim', () => {
  it('spreads what is left equally, in whole euros', () => {
    expect(amountsForAim(base, [0, 0, 0], 70)).toEqual([21, 21, 21]);
    expect(amountsForAim(base, [0], 75)).toEqual([33]);
  });

  it('keeps a month that is already above the equal share', () => {
    expect(amountsForAim(base, [40.5, 0, 0], 70)).toEqual([40.5, 11, 11]);
  });

  it('can aim higher than now', () => {
    expect(amountsForAim(base, [0], 80)).toEqual([143]);
  });

  it('is null when even the minimum is too much', () => {
    expect(amountsForAim(base, [0], 70)).toBeNull();
    expect(amountsForAim(base, [100], 75)).toBeNull();
  });

  it('accepts the minimum when it already reads as the aim in whole euros', () => {
    // 1617 over 23 months is €70.30, which shows as €70.
    expect(amountsForAim(base, [0, 0], 70)).toEqual([0, 0]);
  });

  it('never ends above the aim', () => {
    const amounts = amountsForAim(base, [12.34, 0, 30.99, 0], 69.5)!;
    const total = base.total + amounts.reduce((sum, amount) => sum + amount, 0);
    expect(total / (base.count + 4)).toBeLessThanOrEqual(69.5);
  });
});

describe('monthsToReach', () => {
  it('counts the fewest months at their minimum', () => {
    expect(monthsToReach(base, () => 0, 70)).toBe(2);
    expect(monthsToReach(base, () => 0, 69)).toBe(3);
    expect(monthsToReach(base, (i) => (i === 0 ? 100 : 0), 70)).toBe(4);
  });

  it('gives up after a year', () => {
    expect(monthsToReach(base, () => 0, 10)).toBeNull();
    expect(monthsToReach(base, () => 0, 0)).toBeNull();
  });
});

describe('monthKeyAfter', () => {
  it('crosses into the next year', () => {
    expect(monthKeyAfter('2026-12', 0)).toBe('2026-12');
    expect(monthKeyAfter('2026-12', 1)).toBe('2027-01');
    expect(monthKeyAfter('2026-12', 12)).toBe('2027-12');
  });
});
