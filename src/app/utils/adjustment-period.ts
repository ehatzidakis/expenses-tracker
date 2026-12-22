import type { Adjustment } from '../models/adjustments.model';

/**
 * The day an adjustment counts on, for placing it in a month or a year: a trip counts when it
 * starts, any other adjustment when it ends.
 */
export function periodDate(a: Pick<Adjustment, 'isTrip' | 'startDate' | 'endDate'>): Date {
  return a.isTrip ? a.startDate : a.endDate;
}
