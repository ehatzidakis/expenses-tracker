import { describe, expect, it } from 'vitest';
import { holdsPurchases } from './adjustments.model';

describe('holdsPurchases', () => {
  it('is true for a trip and for a grouped one-off', () => {
    expect(holdsPurchases({ isTrip: true })).toBe(true);
    expect(holdsPurchases({ isGroup: true })).toBe(true);
  });

  it('is false for a plain one-off, including one with no flags stored', () => {
    expect(holdsPurchases({ isTrip: false, isGroup: false })).toBe(false);
    expect(holdsPurchases({})).toBe(false);
  });
});
