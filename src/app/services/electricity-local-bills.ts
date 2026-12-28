import { ElectricityBill } from '../models/electricity.model';

/**
 * Null means the bills live in Firestore. The dev server swaps this file for a git-ignored one
 * (see angular.json and scripts/write-electricity-bills.js) that can hold a private test copy, so
 * no real bill is ever in the repository or in a production build.
 */
export const LOCAL_BILLS: ElectricityBill[] | null = null;
