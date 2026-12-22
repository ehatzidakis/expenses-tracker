import { describe, expect, it } from 'vitest';
import { periodDate } from './adjustment-period';

describe('periodDate', () => {
  const start = new Date(2025, 11, 28);
  const end = new Date(2026, 0, 3);

  it('places a trip on the day it starts', () => {
    expect(periodDate({ isTrip: true, startDate: start, endDate: end })).toBe(start);
  });

  it('places a one-off on the day it ends', () => {
    expect(periodDate({ isTrip: false, startDate: start, endDate: end })).toBe(end);
  });
});
