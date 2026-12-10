import type { Adjustment } from '../../models/adjustments.model';

export type EntryType = 'transaction' | 'adjustment';
/** What the Add tab's top switch picks: a one-off and a trip are both adjustments underneath. */
export type EntryKind = 'transaction' | 'oneoff' | 'trip';

export interface TransactionFormModel {
  date: string;
  description: string;
  category: string;
  subCategoryId: number | null;
  subCategory: string;
  comment: string;
  amount: number;
}

export interface AdjustmentFormModel {
  description: string;
  amount: number;
  startDate: string;
  endDate: string;
  isTrip?: boolean;
  isSelectable?: boolean;
  /** A one-off that holds purchases: no amount of its own, its linked transactions add up. */
  isGroup?: boolean;
}

export function todayDateInputValue(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function isDateInCurrentMonth(date: string, now = new Date()): boolean {
  const [year, month] = date.split('-').map(Number);
  return (
    Number.isInteger(year) &&
    Number.isInteger(month) &&
    year === now.getFullYear() &&
    month === now.getMonth() + 1
  );
}

export function shouldSaveTransactionForApproval(
  date: string,
  adjustmentId?: string,
  now = new Date(),
): boolean {
  return !adjustmentId && !isDateInCurrentMonth(date, now);
}

export function defaultTransactionModel(): TransactionFormModel {
  return {
    date: todayDateInputValue(),
    description: '',
    category: '',
    subCategoryId: null,
    subCategory: '',
    comment: '',
    amount: 0,
  };
}

export function defaultAdjustmentModel(): AdjustmentFormModel {
  return {
    description: '',
    amount: 0.0,
    startDate: todayDateInputValue(),
    endDate: todayDateInputValue(),
    isTrip: false,
    isSelectable: false,
    isGroup: false,
  };
}

/** What a transaction can be linked to: open trips and open one-offs that hold purchases. */
export function linkTargets(adjustments: Adjustment[]): Adjustment[] {
  return adjustments.filter((a) => (a.isTrip || a.isGroup) && a.isSelectable);
}

/** A grouped one-off is marked so it reads apart from the trips in the same list. */
export function linkTargetLabel(a: Adjustment): string {
  return a.isGroup && !a.isTrip ? `${a.title} (one-off)` : a.title;
}
