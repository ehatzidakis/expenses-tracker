import { ElectricityBill } from '../models/electricity.model';
import { shortDate } from './confirm-text';

const DAY_MS = 86_400_000;
const YEAR_DAYS = 365;
/** About a month: how many days one column of the chart stands for. */
const COLUMN_DAYS = 30;

/** A bill with everything the page works out from it. */
export interface BillView extends ElectricityBill {
  days: number;
  perDay: number;
  /** € per kWh for the energy alone. */
  powerPrice: number | null;
  /** € per kWh for the whole bill. */
  allInPrice: number | null;
  /** The whole bill minus the energy. */
  otherCost: number | null;
  /** The month (0–11) and year of the bill's middle day: what the bill is called on the chart. */
  month: number;
  year: number;
}

/** Totals over a stretch of days. A price is null when no bill in it has that price. */
export interface PeriodFigures {
  /** Days that have a bill, not the length of the stretch. */
  days: number;
  kwh: number;
  perDay: number;
  /** € per kWh, over only the kWh whose price is known. */
  powerPrice: number | null;
  allInPrice: number | null;
  totalCost: number | null;
  /** How many of the days have a bill whose power price, or whole cost, is known. */
  powerDays: number;
  totalDays: number;
}

export interface YearFigures extends PeriodFigures {
  year: number;
  from: string;
  to: string;
  /** Every day of the year has a bill. */
  complete: boolean;
}

export interface ProgramFigures extends PeriodFigures {
  provider: string;
  program: string;
  from: string;
  to: string;
  count: number;
}

/** The mean of some calendar months, counting only the ones with bills for every day. */
export interface MonthlyAverage {
  /** How many months it averages. */
  count: number;
  kwh: number;
  /** € for the whole bill, over only the months where it is known; null when none are. */
  cost: number | null;
  /** € per kWh for the whole bill, over those same months. */
  allInPrice: number | null;
}

export interface MonthlyAverages {
  /** Every full month together. */
  overall: MonthlyAverage;
  /** One per calendar month (0–11) that has a full month in any year, January first. */
  months: (MonthlyAverage & { month: number })[];
}

/** Bills are monthly from here on. Earlier ones cover months at a time and would flatten the averages. */
const MONTHLY_FROM = { year: 2024, month: 5 };

/** 'YYYY-MM-DD' as a day number. Date-only strings parse as UTC, so clock changes can't shift it. */
function dayNumber(date: string): number {
  return Date.parse(date) / DAY_MS;
}

function dateOf(day: number): string {
  return new Date(day * DAY_MS).toISOString().slice(0, 10);
}

/** The bill's last day that is its own: some providers print the next bill's first day as its end. */
function lastDay(bill: BillView): number {
  return dayNumber(bill.from) + bill.days - 1;
}

/** The bills with their worked-out figures, oldest first. */
export function billViews(bills: ElectricityBill[]): BillView[] {
  const starts = new Set(bills.map((bill) => bill.from));
  return [...bills]
    .sort((a, b) => a.from.localeCompare(b.from))
    .map((bill) => {
      const first = dayNumber(bill.from);
      const last = dayNumber(bill.to);
      const shared = bill.to !== bill.from && starts.has(bill.to);
      const days = last - first + (shared ? 0 : 1);
      const middle = new Date(Math.floor((first + last) / 2) * DAY_MS);
      return {
        ...bill,
        days,
        perDay: bill.kwh / days,
        powerPrice: bill.powerCost === null ? null : bill.powerCost / bill.kwh,
        allInPrice: bill.totalCost === null ? null : bill.totalCost / bill.kwh,
        otherCost:
          bill.powerCost === null || bill.totalCost === null
            ? null
            : bill.totalCost - bill.powerCost,
        month: middle.getUTCMonth(),
        year: middle.getUTCFullYear(),
      };
    });
}

/** A column of the chart: a bill, or one month's even share of a bill that covers several. */
export interface BillColumn extends BillView {
  /** Unique per column; `id` is the bill's and repeats across its parts. */
  key: string;
  /** How many columns the bill is drawn as. */
  parts: number;
  /** At least a column's worth of days before this one has no bill. */
  gap: boolean;
}

/**
 * The chart's columns, oldest first. A bill of several months would tower over the monthly ones,
 * so it becomes one equal column per month. Only the chart uses these: the bill itself is untouched.
 */
export function billColumns(bills: BillView[]): BillColumn[] {
  return bills.flatMap((bill, index) => {
    const parts = Math.max(1, Math.round(bill.days / COLUMN_DAYS));
    const missing = index ? dayNumber(bill.from) - lastDay(bills[index - 1]) - 1 : 0;
    const gap = Math.round(missing / COLUMN_DAYS) > 0;
    if (parts === 1) return [{ ...bill, key: bill.id, parts, gap }];
    const share = (value: number | null) => (value === null ? null : value / parts);
    return Array.from({ length: parts }, (_, i) => {
      const middle = Math.floor(dayNumber(bill.from) + ((i + 0.5) * bill.days) / parts);
      const date = new Date(middle * DAY_MS);
      return {
        ...bill,
        key: `${bill.id}/${i}`,
        parts,
        gap: gap && i === 0,
        kwh: bill.kwh / parts,
        powerCost: share(bill.powerCost),
        totalCost: share(bill.totalCost),
        otherCost: share(bill.otherCost),
        month: date.getUTCMonth(),
        year: date.getUTCFullYear(),
      };
    });
  });
}

/** The days from one date to another, both counted. */
export function daysBetween(from: string, to: string): number {
  return dayNumber(to) - dayNumber(from) + 1;
}

/** Sums the given shares (0–1) of the given bills. */
function sum(parts: { bill: BillView; share: number }[]): PeriodFigures {
  let days = 0;
  let kwh = 0;
  const power = { cost: 0, kwh: 0, days: 0 };
  const total = { cost: 0, kwh: 0, days: 0 };
  for (const { bill, share } of parts) {
    days += bill.days * share;
    kwh += bill.kwh * share;
    if (bill.powerCost !== null) {
      power.cost += bill.powerCost * share;
      power.kwh += bill.kwh * share;
      power.days += bill.days * share;
    }
    if (bill.totalCost !== null) {
      total.cost += bill.totalCost * share;
      total.kwh += bill.kwh * share;
      total.days += bill.days * share;
    }
  }
  return {
    days: Math.round(days),
    kwh,
    perDay: kwh / days,
    powerPrice: power.kwh > 0 ? power.cost / power.kwh : null,
    allInPrice: total.kwh > 0 ? total.cost / total.kwh : null,
    totalCost: total.kwh > 0 ? total.cost : null,
    powerDays: Math.round(power.days),
    totalDays: Math.round(total.days),
  };
}

/** Each bill's part inside the two dates (both included), spread evenly over the bill's days. */
function partsBetween(bills: BillView[], from: string, to: string) {
  const start = dayNumber(from);
  const end = dayNumber(to);
  return bills
    .map((bill) => {
      const first = Math.max(start, dayNumber(bill.from));
      const last = Math.min(end, lastDay(bill));
      return { bill, first, last, share: (last - first + 1) / bill.days };
    })
    .filter((part) => part.share > 0);
}

export function figuresBetween(bills: BillView[], from: string, to: string): PeriodFigures | null {
  const parts = partsBetween(bills, from, to);
  return parts.length ? sum(parts) : null;
}

/** The 365 days ending with the newest bill, and the 365 before when bills cover all of them. */
export function lastTwelveMonths(
  bills: BillView[],
): { now: PeriodFigures; before: PeriodFigures | null } | null {
  if (!bills.length) return null;
  const end = Math.max(...bills.map(lastDay));
  const window = (last: number) =>
    figuresBetween(bills, dateOf(last - YEAR_DAYS + 1), dateOf(last));
  const now = window(end);
  const before = window(end - YEAR_DAYS);
  if (!now) return null;
  return { now, before: before?.days === YEAR_DAYS && now.days === YEAR_DAYS ? before : null };
}

function averageOf(months: PeriodFigures[]): MonthlyAverage {
  const mean = (values: number[]) => values.reduce((a, b) => a + b, 0) / values.length;
  const priced = months.filter((m) => m.totalCost !== null && m.totalDays === m.days);
  const cost = priced.length ? mean(priced.map((m) => m.totalCost!)) : null;
  return {
    count: months.length,
    kwh: mean(months.map((m) => m.kwh)),
    cost,
    allInPrice: cost === null ? null : cost / mean(priced.map((m) => m.kwh)),
  };
}

/** What a month usually takes, or null before there is one full month of monthly bills. */
export function monthlyAverages(bills: BillView[]): MonthlyAverages | null {
  const end = Math.max(...bills.map(lastDay));
  const full: (PeriodFigures & { month: number })[] = [];
  for (let i = MONTHLY_FROM.month; ; i++) {
    const first = Date.UTC(MONTHLY_FROM.year, i, 1) / DAY_MS;
    const last = Date.UTC(MONTHLY_FROM.year, i + 1, 0) / DAY_MS;
    if (last > end) break;
    const figures = figuresBetween(bills, dateOf(first), dateOf(last));
    if (figures?.days === last - first + 1) full.push({ ...figures, month: i % 12 });
  }
  if (!full.length) return null;
  const months = [...new Set(full.map((m) => m.month))].sort((a, b) => a - b);
  return {
    overall: averageOf(full),
    months: months.map((month) => ({ ...averageOf(full.filter((m) => m.month === month)), month })),
  };
}

/** One row per calendar year, newest first. */
export function byYear(bills: BillView[]): YearFigures[] {
  const years = new Set(
    bills.flatMap((bill) => {
      const first = Number(bill.from.slice(0, 4));
      const last = Number(dateOf(lastDay(bill)).slice(0, 4));
      return Array.from({ length: last - first + 1 }, (_, i) => first + i);
    }),
  );
  return [...years]
    .sort((a, b) => b - a)
    .map((year) => {
      const parts = partsBetween(bills, `${year}-01-01`, `${year}-12-31`);
      const figures = sum(parts);
      const length = dayNumber(`${year}-12-31`) - dayNumber(`${year}-01-01`) + 1;
      return {
        ...figures,
        year,
        from: dateOf(Math.min(...parts.map((part) => part.first))),
        to: dateOf(Math.max(...parts.map((part) => part.last))),
        complete: figures.days === length,
      };
    });
}

/** One row per provider and program, the most recent first. */
export function byProgram(bills: BillView[]): ProgramFigures[] {
  const groups = new Map<string, BillView[]>();
  for (const bill of bills) {
    const key = JSON.stringify([bill.provider, bill.program]);
    groups.set(key, [...(groups.get(key) ?? []), bill]);
  }
  return [...groups.values()]
    .map((group) => ({
      ...sum(group.map((bill) => ({ bill, share: 1 }))),
      provider: group[0].provider,
      program: group[0].program,
      from: group[0].from,
      to: group[group.length - 1].to,
      count: group.length,
    }))
    .sort((a, b) => b.to.localeCompare(a.to));
}

/** The first other bill these dates overlap. Sharing one boundary day is fine: some providers do. */
export function overlapping<T extends ElectricityBill>(
  bill: { id?: string; from: string; to: string },
  bills: T[],
): T | null {
  return (
    bills.find((other) => {
      if (other.id === bill.id) return false;
      const sameDates = bill.from === other.from && bill.to === other.to;
      return sameDates || (bill.from < other.to && other.from < bill.to);
    }) ?? null
  );
}

const PROVIDER_COLORS = ['var(--color-provider-1)', 'var(--color-provider-2)'];
/** Later providers share one neutral: a made-up hue could be mistaken for another provider's. */
const OTHER_PROVIDER = 'var(--color-ink-4)';

/** Each provider's chart colour, fixed by the order they first appear in the full list of bills. */
export function providerColors(bills: BillView[]): Map<string, string> {
  const names = [...new Set(bills.map((bill) => bill.provider))];
  return new Map(names.map((name, i) => [name, PROVIDER_COLORS[i] ?? OTHER_PROVIDER]));
}

/** "20 Nov – 21 Dec 2026", with both years when they differ. */
export function dateRange(from: string, to: string): string {
  const end = shortDate(to);
  const start = shortDate(from);
  const sameYear = from.slice(0, 4) === to.slice(0, 4);
  return `${sameYear ? start.replace(/ \d{4}$/, '') : start} – ${end}`;
}

/** "Alpha · Fixed"; one name alone when the other is missing or already in it ("Alpha Max"). */
export function programName(item: { provider: string; program: string }): string {
  if (!item.program) return item.provider;
  const named = `${item.program} `.toLowerCase().startsWith(`${item.provider} `.toLowerCase());
  return named ? item.program : `${item.provider} · ${item.program}`;
}
