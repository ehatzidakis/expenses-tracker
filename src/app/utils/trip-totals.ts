import type { Adjustment } from '../models/adjustments.model';
import { TRIP_CATEGORY_NAMES } from '../services/expense-state.service';
import { periodDate } from './adjustment-period';
import { daysInRange } from './period-pace';

export type TripCategorySort = 'default' | 'spent-desc' | 'spent-asc';

export interface TripCategoryTotal {
  name: string;
  amount: number;
  share: number;
  tripCount: number;
  byYear: { year: number; amount: number }[];
}

export interface TripYearTotal {
  year: number;
  amount: number;
  tripCount: number;
  days: number;
  perDay: number;
  trips: Adjustment[];
}

const cents = (value: number) => Math.round((Number(value) || 0) * 100);

/** Trips only (not grouped one-offs), newest start first. */
function tripsOf(adjustments: Adjustment[]): Adjustment[] {
  return adjustments
    .filter((a) => a.isTrip)
    .sort((x, y) => y.startDate.getTime() - x.startDate.getTime());
}

/** List position: the trip category order, then any other category in the order it was found. */
function position(name: string, rows: readonly TripCategoryTotal[]): number {
  const i = TRIP_CATEGORY_NAMES.indexOf(name);
  return i === -1 ? TRIP_CATEGORY_NAMES.length + rows.findIndex((r) => r.name === name) : i;
}

/** Each category summed over every trip, from the trips' stored category totals. */
export function tripCategoryTotals(adjustments: Adjustment[]): TripCategoryTotal[] {
  const rows = new Map<string, { cents: number; trips: number; byYear: Map<number, number> }>();
  for (const name of TRIP_CATEGORY_NAMES) rows.set(name, { cents: 0, trips: 0, byYear: new Map() });

  for (const trip of tripsOf(adjustments)) {
    const year = periodDate(trip).getFullYear();
    for (const [name, value] of Object.entries(trip.categoryTotals ?? {})) {
      const amount = cents(value);
      if (amount === 0) continue;
      const row = rows.get(name) ?? { cents: 0, trips: 0, byYear: new Map<number, number>() };
      row.cents += amount;
      row.trips += 1;
      row.byYear.set(year, (row.byYear.get(year) ?? 0) + amount);
      rows.set(name, row);
    }
  }

  const total = [...rows.values()].reduce((sum, row) => sum + row.cents, 0);
  return [...rows.entries()].map(([name, row]) => ({
    name,
    amount: row.cents / 100,
    share: total > 0 ? row.cents / total : 0,
    tripCount: row.trips,
    byYear: [...row.byYear.entries()]
      .filter(([, amount]) => amount !== 0)
      .sort(([x], [y]) => y - x)
      .map(([year, amount]) => ({ year, amount: amount / 100 })),
  }));
}

/** Trips grouped by the year they start, newest year first. */
export function tripYearTotals(adjustments: Adjustment[]): TripYearTotal[] {
  const years = new Map<number, Adjustment[]>();
  for (const trip of tripsOf(adjustments)) {
    const year = periodDate(trip).getFullYear();
    years.set(year, [...(years.get(year) ?? []), trip]);
  }

  return [...years.entries()]
    .sort(([x], [y]) => y - x)
    .map(([year, trips]) => {
      const amount = trips.reduce((sum, trip) => sum + cents(trip.amount), 0) / 100;
      const days = trips.reduce((sum, trip) => sum + daysInRange(trip.startDate, trip.endDate), 0);
      return { year, amount, tripCount: trips.length, days, perDay: amount / days, trips };
    });
}

/** Rows in the chosen order; ties keep the list order. */
export function sortTripCategories(
  rows: TripCategoryTotal[],
  sort: TripCategorySort,
): TripCategoryTotal[] {
  const direction = sort === 'spent-asc' ? 1 : sort === 'spent-desc' ? -1 : 0;
  return [...rows].sort(
    (a, b) =>
      (a.amount - b.amount) * direction || position(a.name, rows) - position(b.name, rows),
  );
}
