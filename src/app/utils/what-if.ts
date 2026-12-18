import { Expense } from '../models/expenses.model';
import { monthKey, monthKeyOf } from './budget-history';

/** Where a category stands before any imagined month. */
export interface WhatIfBase {
  /** Spent over the finished months, and how many there are. */
  total: number;
  count: number;
  /** Already recorded for the month in progress and any later one, by 'YYYY-MM'. */
  recorded: ReadonlyMap<string, number>;
}

export interface PlanStep {
  /** The category's monthly average once this month ends, in whole euros like its row. */
  average: number;
  /** What this month alone does to it. */
  change: number;
}

export const MAX_WHAT_IF_MONTHS = 12;

/** Splits a category's months the way its All time average does: only finished ones count. */
export function whatIfBase(
  expenses: readonly Expense[],
  category: string,
  now: Date = new Date(),
): WhatIfBase {
  const current = monthKeyOf(now);
  const recorded = new Map<string, number>();
  let total = 0;
  let count = 0;

  for (const expense of expenses) {
    const key = monthKey(expense.MonthName);
    const amount = Number(expense[category as keyof Expense]) || 0;
    if (key !== null && key >= current) {
      recorded.set(key, (recorded.get(key) ?? 0) + amount);
    } else {
      total += amount;
      count += 1;
    }
  }
  return { total, count, recorded };
}

/** The average after each imagined month in turn. */
export function planAverages(base: WhatIfBase, amounts: readonly number[]): PlanStep[] {
  let total = base.total;
  let count = base.count;
  let previous = count > 0 ? Math.round(total / count) : 0;

  return amounts.map((amount) => {
    total += amount;
    count += 1;
    const average = Math.round(total / count);
    const step = { average, change: average - previous };
    previous = average;
    return step;
  });
}

/**
 * The equal amount per month, in whole euros rounded down, that brings the average to `aim` by the
 * last month. A month whose minimum is above that share keeps its minimum. Null when even the
 * minimums leave the average too high.
 */
export function amountsForAim(
  base: WhatIfBase,
  minimums: readonly number[],
  aim: number,
): number[] | null {
  // Stay where the average still rounds to no more than the aim: 72.50 would show as €73.
  const limit = Math.min(aim, Math.floor(aim) + 0.49);
  const room = limit * (base.count + minimums.length) - base.total;
  if (sum(minimums) >= room) return meetsAim(base, minimums, aim) ? [...minimums] : null;

  // Set aside the months already above the share, largest first, until the rest can be equal.
  const rest = [...minimums].sort((a, b) => a - b);
  let left = room;
  while (rest.length > 1 && rest[rest.length - 1] > left / rest.length) left -= rest.pop()!;
  const share = Math.floor(left / rest.length + 1e-9);

  return minimums.map((minimum) => Math.max(minimum, share));
}

/**
 * The fewest months, `from` or more, that bring the average to `aim` with each at its minimum;
 * null past a year.
 */
export function monthsToReach(
  base: WhatIfBase,
  minimumAt: (index: number) => number,
  aim: number,
  from = 1,
): number | null {
  const minimums: number[] = [];
  for (let i = 0; i < MAX_WHAT_IF_MONTHS; i++) {
    minimums.push(minimumAt(i));
    if (minimums.length >= from && meetsAim(base, minimums, aim)) return minimums.length;
  }
  return null;
}

/** '2026-12', 1 → '2027-01' */
export function monthKeyAfter(key: string, months: number): string {
  const [year, month] = key.split('-').map(Number);
  return monthKeyOf(new Date(year, month - 1 + months, 1));
}

/** Judged in whole euros, as the average is shown, so "€70 is out of reach" never sits by "€70". */
function meetsAim(base: WhatIfBase, amounts: readonly number[], aim: number): boolean {
  return Math.round((base.total + sum(amounts)) / (base.count + amounts.length)) <= aim;
}

function sum(values: readonly number[]): number {
  return values.reduce((total, value) => total + value, 0);
}
