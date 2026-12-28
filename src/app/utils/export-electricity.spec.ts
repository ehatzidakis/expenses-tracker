import { expect, it } from 'vitest';
import { ELECTRICITY_COLUMNS, exportFilename, toCsv } from './export-data';

it('exports one row per electricity bill, with an unknown price left blank', () => {
  const bill = {
    id: 'jan',
    from: '2020-01-01',
    to: '2020-01-31',
    kwh: 310,
    powerCost: null,
    totalCost: 62,
    provider: 'Alpha',
    program: 'Fixed, 12M',
  };
  expect(toCsv([bill], ELECTRICITY_COLUMNS)).toBe(
    'id,from,to,kwh,powerCost,totalCost,provider,program\r\n' +
      'jan,2020-01-01,2020-01-31,310,,62,Alpha,"Fixed, 12M"',
  );
  expect(exportFilename('electricity', 'csv')).toBe('expenses-electricity.csv');
});
