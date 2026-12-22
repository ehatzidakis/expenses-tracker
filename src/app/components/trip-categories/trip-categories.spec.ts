import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Adjustment } from '../../models/adjustments.model';
import { TripCategoriesComponent } from './trip-categories';

const trip = (
  id: string,
  start: Date,
  end: Date,
  amount: number,
  categoryTotals: Record<string, number>,
): Adjustment => ({
  id,
  title: id,
  adjType: false,
  amount,
  startDate: start,
  endDate: end,
  isTrip: true,
  categoryTotals,
});

const trips = [
  trip('Crete', new Date(2025, 11, 28), new Date(2026, 0, 3), 300, {
    Food: 100,
    'Plane Tickets': 200,
  }),
  trip('Rhodes', new Date(2026, 7, 9), new Date(2026, 7, 11), 50, { Food: 50 }),
];

const text = (el: Element | null) => el?.textContent?.replace(/\s+/g, ' ').trim() ?? '';

describe('TripCategoriesComponent', () => {
  let fixture: ComponentFixture<TripCategoriesComponent>;
  let el: HTMLElement;

  async function create(): Promise<void> {
    fixture = TestBed.createComponent(TripCategoriesComponent);
    fixture.componentRef.setInput('adjustments', trips);
    fixture.componentRef.setInput('scope', 'trips');
    await fixture.whenStable();
    el = fixture.nativeElement as HTMLElement;
  }

  const rows = () => Array.from(el.querySelectorAll('app-breakdown-row'));
  const button = (label: string) =>
    Array.from(el.querySelectorAll('button')).find((b) => text(b) === label) as HTMLButtonElement;

  beforeEach(() => localStorage.clear());

  it('lists trip categories with their share of trip spending and how many trips used them', async () => {
    await create();

    expect(text(el.querySelector('h2'))).toMatch(/^Trip categories,/);
    expect(rows().map((row) => text(row.querySelector('.truncate')))).toEqual([
      'Plane Tickets',
      'Food',
    ]);
    expect(text(rows()[1])).toContain('42.9% of trips');
    expect(text(rows()[1])).toContain('2 trips');
  });

  it('remembers its own sort without touching the monthly one', async () => {
    localStorage.setItem('categorySort', 'over-desc');
    await create();

    expect(text(el.querySelector('[aria-haspopup="menu"]'))).toBe('Default');

    (el.querySelector('[aria-haspopup="menu"]') as HTMLButtonElement).click();
    await fixture.whenStable();
    (
      Array.from(el.querySelectorAll('[role="menuitemradio"]')).find(
        (item) => text(item) === 'Least spent',
      ) as HTMLButtonElement
    ).click();
    await fixture.whenStable();

    expect(localStorage.getItem('tripCategorySort')).toBe('spent-asc');
    expect(localStorage.getItem('categorySort')).toBe('over-desc');
    expect(text(rows()[0].querySelector('.truncate'))).toBe('Food');
  });

  it('shows each year’s trips, days away and cost per day under Year', async () => {
    await create();

    button('Year').click();
    await fixture.whenStable();

    expect(text(el.querySelector('h2'))).toMatch(/^Years,/);
    expect(rows().map((row) => text(row.querySelector('.truncate')))).toEqual(['2026', '2025']);
    expect(text(rows()[1])).toContain('1 trip · 7 days · €42.86 a day');
  });

  it('lists a year’s trips when the year is opened', async () => {
    await create();
    button('Year').click();
    await fixture.whenStable();

    (rows()[1].querySelector('button') as HTMLButtonElement).click();
    await fixture.whenStable();

    expect(text(el)).toContain('Crete');
    expect(text(el)).toContain('€300.00');
  });

  it('splits an opened category by year', async () => {
    await create();

    (rows()[1].querySelector('button') as HTMLButtonElement).click();
    await fixture.whenStable();

    expect(text(el)).toContain('Spent in 2026 €50.00');
    expect(text(el)).toContain('Spent in 2025 €100.00');
  });
});
