/** One electricity bill for the whole household. Kept apart from every expense total. */
export interface ElectricityBill {
  id: string;
  /** First and last day as printed on the bill, 'YYYY-MM-DD'. */
  from: string;
  to: string;
  kwh: number;
  /** The energy charge alone, or null when it isn't known. */
  powerCost: number | null;
  /** The whole bill, other charges included, or null when it isn't known. */
  totalCost: number | null;
  provider: string;
  program: string;
}

export type NewElectricityBill = Omit<ElectricityBill, 'id'>;
