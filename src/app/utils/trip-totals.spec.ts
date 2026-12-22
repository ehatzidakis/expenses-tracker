import { describe, expect, it } from 'vitest';
import type { Adjustment } from '../models/adjustments.model';
import { sortTripCategories, tripCategoryTotals, tripYearTotals } from './trip-totals';

const trip = (
  id: string,
  start: Date,
  end: Date,
  amount: number,
  categoryTotals?: Record<string, number>,
): Adjustment => ({
  id,
  title: id,
  adjType: false,
  amount,
  startDate: start,
  endDate: end,
  isTrip: true,
  categoryTotals,
});

// Crosses New Year: counts in 2025, the year it starts.
const a = trip('A', new Date(2025, 11, 28), new Date(2026, 0, 3), 300, {
  Food: 100,
  'Plane Tickets': 200,
});
const b = trip('B', new Date(2026, 7, 9), new Date(2026, 7, 11), 50, { Food: 50 });
// Saved before the category totals existed.
const c = trip('C', new Date(2024, 4, 1), new Date(2024, 4, 1), 40);
const gifts: Adjustment = {
  id: 'G',
  title: 'Christmas gifts',
  adjType: false,
  amount: 80,
  startDate: new Date(2026, 11, 1),
  endDate: new Date(2026, 11, 20),
  isGroup: true,
  categoryTotals: { Gifts: 80 },
};
const all = [a, b, c, gifts];

describe('tripCategoryTotals', () => {
  it('sums each category over trips only, with a newest-first split by start year', () => {
    const food = tripCategoryTotals(all).find((row) => row.name === 'Food')!;

    expect(food.amount).toBe(150);
    expect(food.tripCount).toBe(2);
    expect(food.byYear).toEqual([
      { year: 2026, amount: 50 },
      { year: 2025, amount: 100 },
    ]);
  });

  it('gives each category its share of all trip spending', () => {
    const tickets = tripCategoryTotals(all).find((row) => row.name === 'Plane Tickets')!;

    expect(tickets.amount).toBe(200);
    expect(tickets.share).toBeCloseTo(200 / 350);
  });

  it('leaves grouped one-offs out', () => {
    expect(tripCategoryTotals(all).find((row) => row.name === 'Gifts')!.amount).toBe(0);
  });

  it('lists every trip category in list order, even ones with nothing spent', () => {
    const names = tripCategoryTotals(all).map((row) => row.name);

    expect(names[0]).toBe('Plane Tickets');
    expect(names).toContain('Splurge');
  });

  it('treats a trip without category totals as nothing per category', () => {
    expect(() => tripCategoryTotals([c])).not.toThrow();
    expect(tripCategoryTotals([c]).every((row) => row.amount === 0 && row.share === 0)).toBe(true);
  });

  it('adds totals to the cent', () => {
    const x = trip('X', new Date(2026, 0, 1), new Date(2026, 0, 1), 0.1, { Food: 0.1 });
    const y = trip('Y', new Date(2026, 1, 1), new Date(2026, 1, 1), 0.2, { Food: 0.2 });

    expect(tripCategoryTotals([x, y]).find((row) => row.name === 'Food')!.amount).toBe(0.3);
  });
});

describe('tripYearTotals', () => {
  it('groups trips by the year they start, newest first', () => {
    expect(tripYearTotals(all).map((year) => year.year)).toEqual([2026, 2025, 2024]);
  });

  it('counts the days away and the cost per day', () => {
    const year2025 = tripYearTotals(all).find((year) => year.year === 2025)!;

    expect(year2025.amount).toBe(300);
    expect(year2025.tripCount).toBe(1);
    expect(year2025.days).toBe(7);
    expect(year2025.perDay).toBeCloseTo(300 / 7);
    expect(year2025.trips.map((t) => t.id)).toEqual(['A']);
  });

  it('uses the trip total for trips without category totals', () => {
    expect(tripYearTotals(all).find((year) => year.year === 2024)!.amount).toBe(40);
  });
});

describe('sortTripCategories', () => {
  it('puts the biggest first under "Most spent"', () => {
    expect(sortTripCategories(tripCategoryTotals(all), 'spent-desc')[0].name).toBe('Plane Tickets');
  });

  it('puts empty categories first under "Least spent", in list order', () => {
    const rows = sortTripCategories(tripCategoryTotals(all), 'spent-asc');

    expect(rows[0].name).toBe('Accommodation');
    expect(rows.at(-1)!.name).toBe('Plane Tickets');
  });

  it('keeps list order by default', () => {
    const rows = tripCategoryTotals(all);

    expect(sortTripCategories(rows, 'default').map((row) => row.name)).toEqual(
      rows.map((row) => row.name),
    );
  });
});
