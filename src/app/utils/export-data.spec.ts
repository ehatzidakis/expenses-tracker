import { describe, expect, it } from 'vitest';
import { ADJUSTMENT_COLUMNS, toCsv, toExportAdjustment } from './export-data';

describe('adjustments CSV export', () => {
  it('keeps whether a one-off holds purchases', () => {
    const csv = toCsv(
      [
        toExportAdjustment({
          id: 'xmas',
          title: 'Christmas',
          isAddition: false,
          amount: 85,
          startDate: '2026-12-01',
          endDate: '2026-12-24',
          isTrip: false,
          isSelectable: true,
          isGroup: true,
        }),
      ],
      ADJUSTMENT_COLUMNS,
    );
    const [header, row] = csv.trim().split(/\r?\n/);
    expect(header.split(',')).toContain('isGroup');
    expect(row.split(',')[header.split(',').indexOf('isGroup')]).toBe('true');
  });
});
