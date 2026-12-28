import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { billViews } from '../../utils/electricity';
import { ElectricityChartComponent, ElectricityChartMode } from './electricity-chart';

// Made-up bills only.
const bill = (from: string, to: string, provider: string, powerCost: number | null) => ({
  id: from,
  from,
  to,
  kwh: 300,
  powerCost,
  totalCost: 60,
  provider,
  program: 'Fixed',
});
const BILLS = billViews([
  bill('2020-01-01', '2020-01-31', 'Alpha', 30),
  bill('2020-02-01', '2020-02-29', 'Alpha', null),
  bill('2020-03-01', '2020-03-31', 'Beta', 40),
]);

describe('ElectricityChartComponent', () => {
  let fixture: ComponentFixture<ElectricityChartComponent>;
  let el: HTMLElement;

  async function render(mode: ElectricityChartMode, bills = BILLS): Promise<void> {
    fixture = TestBed.createComponent(ElectricityChartComponent);
    fixture.componentRef.setInput('bills', bills);
    fixture.componentRef.setInput('mode', mode);
    await fixture.whenStable();
    el = fixture.nativeElement;
  }

  beforeEach(() => localStorage.clear());

  it('draws one column per bill for kWh', async () => {
    await render('kwh');
    expect(el.querySelectorAll('svg path')).toHaveLength(3);
  });

  it('draws nothing for a bill whose power price is unknown', async () => {
    await render('price');
    expect(el.querySelectorAll('svg path')).toHaveLength(2);
  });

  it('stacks power and other charges, or the whole bill when the split is unknown', async () => {
    await render('cost');
    expect(el.querySelectorAll('svg path')).toHaveLength(5);
  });

  it('names each provider once in the key', async () => {
    await render('kwh');
    const names = [...el.querySelectorAll('.chart-key-provider')].map((n) => n.textContent?.trim());
    expect(names).toEqual(['Alpha', 'Beta']);
  });

  it('moves to the bill before with the left arrow, and starts at the newest', async () => {
    await render('kwh');
    const picked: string[] = [];
    fixture.componentInstance.select.subscribe((id) => picked.push(id));
    const slider = el.querySelector('[role=slider]')!;
    expect(slider.getAttribute('aria-valuenow')).toBe('2');
    slider.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft' }));
    slider.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }));
    slider.dispatchEvent(new KeyboardEvent('keydown', { key: 'Home' }));
    expect(picked).toEqual(['2020-02-01', '2020-01-01']);
  });

  it('lists every bill for screen readers', async () => {
    await render('cost');
    expect(el.querySelectorAll('table tbody tr')).toHaveLength(3);
    expect(el.querySelector('table')?.textContent).not.toMatch(/NaN|null/);
  });

  it('keeps the screen-reader table from widening the page', async () => {
    // A table ignores the 1px width of sr-only, so the box around it has to do the clipping.
    await render('kwh');
    expect(el.querySelector('table')?.closest('div.sr-only')).not.toBeNull();
  });

  it('does not stretch the scale far past the tallest column', async () => {
    const tall = { ...bill('2020-01-01', '2020-01-31', 'Alpha', 57.9) };
    await render('price', billViews([tall]));
    expect(fixture.componentInstance.ticks().at(-1)?.label).toBe('€0.20');
  });

  it('survives a single bill', async () => {
    await render('price', billViews([bill('2020-02-01', '2020-02-29', 'Alpha', null)]));
    expect(el.innerHTML).not.toContain('NaN');
  });
});
