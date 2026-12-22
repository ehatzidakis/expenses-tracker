export interface Adjustment {
  id: string;
  title: string;
  adjType: boolean;
  amount: number;
  startDate: Date;
  endDate: Date;
  isTrip?: boolean;
  isSelectable?: boolean;
  /** A one-off that holds linked transactions: its amount is their total, like a trip's. */
  isGroup?: boolean;
  /** Linked transactions' running totals per category (trips and grouped one-offs). */
  categoryTotals?: Record<string, number>;
}

/** A trip or a grouped one-off: its total comes from its linked transactions, not a typed amount. */
export function holdsPurchases(a: { isTrip?: boolean; isGroup?: boolean }): boolean {
  return Boolean(a.isTrip || a.isGroup);
}
