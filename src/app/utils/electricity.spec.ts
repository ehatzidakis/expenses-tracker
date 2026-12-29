import { describe, expect, it } from 'vitest';
import { NewElectricityBill } from '../models/electricity.model';
import {
  billColumns,
  billViews,
  byProgram,
  byYear,
  figuresBetween,
  lastTwelveMonths,
  monthlyAverages,
  overlapping,
  programName,
  providerColors,
} from './electricity';

// Made-up bills only.
const bill = (from: string, to: string, kwh: number, extra: Partial<NewElectricityBill> = {}) => ({
  id: from,
  from,
  to,
  kwh,
  powerCost: null,
  totalCost: null,
  provider: 'Alpha',
  program: 'Fixed',
  ...extra,
});

describe('billViews', () => {
  it('counts the last day, unless another bill starts on it', () => {
    const alone = bill('2020-01-01', '2020-01-31', 310);
    expect(billViews([alone])[0].days).toBe(31);
    const next = bill('2020-01-31', '2020-02-29', 300);
    expect(billViews([next, alone]).map((view) => view.days)).toEqual([30, 30]);
  });

  it('keeps whole days across a clock change', () => {
    expect(billViews([bill('2020-03-01', '2020-03-31', 310)])[0].days).toBe(31);
  });

  it('works out kWh per day, the power price and the other charges', () => {
    const [view] = billViews([
      bill('2020-01-01', '2020-01-31', 310, { powerCost: 31, totalCost: 50 }),
    ]);
    expect(view.perDay).toBeCloseTo(10);
    expect(view.powerPrice).toBeCloseTo(0.1);
    expect(view.otherCost).toBeCloseTo(19);
    expect(view.allInPrice).toBeCloseTo(50 / 310);
  });

  it('leaves unknown prices unknown', () => {
    const [view] = billViews([bill('2020-01-01', '2020-01-31', 310, { totalCost: 50 })]);
    expect(view.powerPrice).toBeNull();
    expect(view.otherCost).toBeNull();
    expect(billViews([bill('2020-01-01', '2020-01-31', 310)])[0].allInPrice).toBeNull();
  });

  it('names a bill after the month of its middle day', () => {
    const [view] = billViews([bill('2019-12-20', '2020-01-22', 340)]);
    expect([view.month, view.year]).toEqual([0, 2020]);
  });
});

describe('billColumns', () => {
  it('keeps a monthly bill as one column', () => {
    const views = billViews([bill('2020-01-10', '2020-02-16', 380, { powerCost: 38, totalCost: 50 })]);
    expect(billColumns(views)).toEqual([{ ...views[0], key: '2020-01-10', parts: 1, gap: false }]);
  });

  it('spreads a longer bill evenly over its months', () => {
    const views = billViews([
      bill('2019-11-21', '2020-03-19', 1200, { powerCost: 120, totalCost: 200 }),
      bill('2020-03-20', '2020-04-18', 300),
    ]);
    const columns = billColumns(views);
    expect(columns.map((c) => [c.month, c.year])).toEqual([
      [11, 2019],
      [0, 2020],
      [1, 2020],
      [2, 2020],
      [3, 2020],
    ]);
    expect(columns.map((c) => c.id)).toEqual([...Array(4).fill('2019-11-21'), '2020-03-20']);
    expect(new Set(columns.map((c) => c.key)).size).toBe(5);
    expect(columns[0]).toMatchObject({ parts: 4, kwh: 300, powerCost: 30, totalCost: 50, otherCost: 20 });
    // Averages belong to the whole bill, so they stay as they are.
    expect(columns[0].perDay).toBeCloseTo(10);
    expect(columns[0].powerPrice).toBeCloseTo(0.1);
  });

  it('leaves unknown prices unknown', () => {
    const [column] = billColumns(billViews([bill('2020-01-01', '2020-02-29', 600)]));
    expect(column).toMatchObject({ parts: 2, powerCost: null, totalCost: null, otherCost: null });
  });

  it('marks the first column after missing months', () => {
    const views = billViews([
      bill('2020-01-01', '2020-02-29', 600),
      // Two days missing: no column's worth, so no gap.
      bill('2020-03-03', '2020-03-31', 300),
      bill('2021-01-01', '2021-02-28', 600),
    ]);
    expect(billColumns(views).map((c) => c.gap)).toEqual([false, false, false, true, false]);
  });
});

describe('figuresBetween', () => {
  const views = billViews([bill('2020-01-01', '2020-01-10', 100, { powerCost: 10, totalCost: 20 })]);

  it('takes only the days inside the dates', () => {
    expect(figuresBetween(views, '2020-01-06', '2020-12-31')).toMatchObject({
      days: 5,
      kwh: 50,
      perDay: 10,
      totalCost: 10,
    });
  });

  it('is null when no bill covers the dates', () => {
    expect(figuresBetween(views, '2021-01-01', '2021-12-31')).toBeNull();
  });

  it('prices only the kWh whose price is known', () => {
    const mixed = billViews([
      bill('2020-01-01', '2020-01-10', 100, { powerCost: 10 }),
      bill('2020-01-11', '2020-01-20', 900),
    ]);
    const figures = figuresBetween(mixed, '2020-01-01', '2020-01-20');
    expect(figures?.powerPrice).toBeCloseTo(0.1);
    expect(figures?.allInPrice).toBeNull();
    expect(figures?.totalCost).toBeNull();
  });
});

describe('how much of a period has a known price', () => {
  it('counts the days behind the cost and the power price', () => {
    const views = billViews([
      bill('2020-01-01', '2020-01-10', 100, { powerCost: 10 }),
      bill('2020-01-11', '2020-01-30', 200, { totalCost: 40 }),
    ]);
    expect(figuresBetween(views, '2020-01-01', '2020-01-30')).toMatchObject({
      days: 30,
      powerDays: 10,
      totalDays: 20,
    });
  });
});

describe('byYear', () => {
  it('keeps a year that one long bill covers from end to end', () => {
    const years = byYear(billViews([bill('2019-12-01', '2021-01-31', 1000)]));
    expect(years.map((y) => y.year)).toEqual([2021, 2020, 2019]);
  });

  it('leaves out years with no bills between others', () => {
    const years = byYear(
      billViews([bill('2018-01-01', '2018-01-31', 1), bill('2020-01-01', '2020-01-31', 1)]),
    );
    expect(years.map((y) => y.year)).toEqual([2020, 2018]);
  });

  it('splits a bill that crosses New Year by its days, newest year first', () => {
    const years = byYear(billViews([bill('2020-12-22', '2021-01-10', 200)]));
    expect(years.map((y) => [y.year, Math.round(y.kwh)])).toEqual([
      [2021, 100],
      [2020, 100],
    ]);
    expect(years[1]).toMatchObject({ from: '2020-12-22', to: '2020-12-31', complete: false });
  });

  it('calls a year complete only when every day has a bill', () => {
    const full = [bill('2020-01-01', '2020-06-30', 1), bill('2020-07-01', '2020-12-31', 1)];
    expect(byYear(billViews(full))[0].complete).toBe(true);
    const gap = [bill('2020-01-01', '2020-06-29', 1), bill('2020-07-01', '2020-12-31', 1)];
    expect(byYear(billViews(gap))[0].complete).toBe(false);
  });
});

describe('lastTwelveMonths', () => {
  const year2020 = bill('2020-01-01', '2020-12-31', 3660);
  const year2021 = bill('2021-01-01', '2021-12-31', 7300);

  it('covers the 365 days up to the newest bill, and the 365 before', () => {
    const result = lastTwelveMonths(billViews([year2020, year2021]));
    expect(result?.now.days).toBe(365);
    expect(result?.now.perDay).toBeCloseTo(20);
    expect(result?.before?.perDay).toBeCloseTo(10);
  });

  it('has nothing to compare with until those earlier days are all covered', () => {
    const late = bill('2020-01-03', '2020-12-31', 3660);
    expect(lastTwelveMonths(billViews([late, year2021]))?.before).toBeNull();
    expect(lastTwelveMonths(billViews([year2021]))?.before).toBeNull();
  });
});

describe('byProgram', () => {
  it('keeps two programs of one provider apart, newest first', () => {
    const rows = byProgram(
      billViews([
        bill('2020-01-01', '2020-01-31', 310, { powerCost: 31 }),
        bill('2020-02-01', '2020-02-29', 290, { program: 'Online', powerCost: 58 }),
        bill('2020-03-01', '2020-03-31', 310, { program: 'Online' }),
      ]),
    );
    expect(rows.map((row) => [row.provider, row.program, row.count])).toEqual([
      ['Alpha', 'Online', 2],
      ['Alpha', 'Fixed', 1],
    ]);
    expect(rows[0].powerPrice).toBeCloseTo(0.2);
    expect(rows[0]).toMatchObject({ from: '2020-02-01', to: '2020-03-31' });
  });
});

describe('overlapping', () => {
  const january = bill('2020-01-01', '2020-01-31', 310);

  it('allows one shared boundary day and finds anything more', () => {
    expect(overlapping(bill('2020-01-31', '2020-02-29', 1), [january])).toBeNull();
    expect(overlapping(bill('2020-01-30', '2020-02-29', 1), [january])).toBe(january);
    expect(overlapping(bill('2019-12-01', '2020-01-01', 1), [january])).toBeNull();
    expect(overlapping(bill('2020-01-10', '2020-01-12', 1), [january])).toBe(january);
  });

  it('never counts a bill against itself', () => {
    expect(overlapping({ ...january, to: '2020-02-05' }, [january])).toBeNull();
  });
});

describe('monthlyAverages', () => {
  const averages = (...bills: ReturnType<typeof bill>[]) => monthlyAverages(billViews(bills));

  it('averages each calendar month over its years, and every month together', () => {
    const { months, overall } = averages(
      bill('2024-06-01', '2024-06-30', 300, { totalCost: 60 }),
      bill('2025-06-01', '2025-06-30', 360, { totalCost: 120 }),
      bill('2025-07-01', '2025-07-31', 620, { totalCost: 62 }),
    )!;
    expect(months.map((m) => [m.month, m.count, m.kwh, m.cost])).toEqual([
      [5, 2, 330, 90],
      [6, 1, 620, 62],
    ]);
    expect(overall.count).toBe(3);
    expect(overall.kwh).toBeCloseTo(1280 / 3);
    expect(overall.cost).toBeCloseTo(242 / 3);
    expect(overall.allInPrice).toBeCloseTo(242 / 1280);
  });

  it('gives each month its own days of a bill, and skips months only partly billed', () => {
    const { months } = averages(
      bill('2024-05-21', '2024-06-20', 310),
      bill('2024-06-21', '2024-07-20', 600),
    )!;
    expect(months).toHaveLength(1);
    expect(months[0].month).toBe(5);
    expect(months[0].kwh).toBeCloseTo(20 * 10 + 10 * 20);
  });

  it('starts at June 2024, when the bills became monthly', () => {
    expect(averages(bill('2024-01-01', '2024-05-31', 900))).toBeNull();
    const { overall } = averages(
      bill('2024-05-01', '2024-05-31', 900),
      bill('2024-06-01', '2024-06-30', 300),
    )!;
    expect([overall.count, overall.kwh]).toEqual([1, 300]);
  });

  it('takes the cost from only the months whose whole bill is known', () => {
    const { months, overall } = averages(
      bill('2024-06-01', '2024-06-30', 300),
      bill('2025-06-01', '2025-06-30', 500, { totalCost: 100 }),
      bill('2025-07-01', '2025-07-31', 310),
    )!;
    expect(months.map((m) => [m.kwh, m.cost])).toEqual([
      [400, 100],
      [310, null],
    ]);
    expect(overall.allInPrice).toBeCloseTo(0.2);
  });
});

it('gives each provider a fixed colour by first appearance', () => {
  const colors = providerColors(
    billViews([
      bill('2020-02-01', '2020-02-29', 1, { provider: 'Beta' }),
      bill('2020-01-01', '2020-01-31', 1),
      bill('2020-03-01', '2020-03-31', 1),
    ]),
  );
  expect([...colors]).toEqual([
    ['Alpha', 'var(--color-provider-1)'],
    ['Beta', 'var(--color-provider-2)'],
  ]);
});

it("doesn't repeat the provider when the program's name already has it", () => {
  expect(programName({ provider: 'Alpha', program: 'Fixed' })).toBe('Alpha · Fixed');
  expect(programName({ provider: 'Alpha', program: 'alpha Max' })).toBe('alpha Max');
  expect(programName({ provider: 'Alpha', program: 'Alphabet' })).toBe('Alpha · Alphabet');
  expect(programName({ provider: 'Alpha', program: '' })).toBe('Alpha');
});

it('copes with no bills at all', () => {
  expect(billViews([])).toEqual([]);
  expect(byYear([])).toEqual([]);
  expect(byProgram([])).toEqual([]);
  expect(lastTwelveMonths([])).toBeNull();
  expect(monthlyAverages([])).toBeNull();
  expect(figuresBetween([], '2020-01-01', '2020-12-31')).toBeNull();
});
