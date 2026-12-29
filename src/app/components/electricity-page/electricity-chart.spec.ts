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

  it('draws the whole bill per kWh when asked, and says so', async () => {
    await render('price');
    expect(fixture.componentInstance.bars()[2].valueLabel).toBe('€0.133');
    fixture.componentRef.setInput('wholeBill', true);
    await fixture.whenStable();
    // The bill with no power price has a total, so it now has a column too.
    expect(el.querySelectorAll('svg path')).toHaveLength(3);
    expect(fixture.componentInstance.bars()[2].valueLabel).toBe('€0.200');
    expect(el.querySelector('svg')?.getAttribute('aria-label')).toContain('Whole bill');
  });

  it('leaves kWh and Cost alone when asked for the whole bill', async () => {
    for (const mode of ['kwh', 'cost'] as const) {
      await render(mode);
      const before = JSON.stringify(fixture.componentInstance.bars());
      fixture.componentRef.setInput('wholeBill', true);
      await fixture.whenStable();
      expect(JSON.stringify(fixture.componentInstance.bars())).toBe(before);
    }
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

  describe('with a bill of several months', () => {
    const LONG = billViews([
      { ...bill('2020-01-01', '2020-04-29', 'Alpha', 80), totalCost: 200 },
      bill('2020-04-30', '2020-05-29', 'Alpha', 30),
    ]);

    it('draws it as equal monthly columns and says so', async () => {
      await render('cost', LONG);
      const bars = fixture.componentInstance.bars();
      expect(bars.map((bar) => bar.month)).toEqual(['Jan', 'Feb', 'Mar', 'Apr', 'May']);
      // €50 a month and €60: nothing near the whole €200.
      expect(fixture.componentInstance.ticks().at(-1)!.value).toBeLessThanOrEqual(80);
      expect(el.textContent).toContain('spread evenly');
    });

    it('lights up all of it when picked, with one label', async () => {
      await render('cost', LONG);
      fixture.componentRef.setInput('selectedId', '2020-01-01');
      await fixture.whenStable();
      const bars = fixture.componentInstance.bars();
      expect(bars.map((bar) => bar.selected)).toEqual([true, true, true, true, false]);
      expect(bars.map((bar) => bar.valueLabel).filter(Boolean)).toEqual(['€50 each']);
    });

    it('steps over it as one bill with the arrow keys', async () => {
      await render('kwh', LONG);
      const picked: string[] = [];
      fixture.componentInstance.select.subscribe((id) => picked.push(id));
      const slider = el.querySelector('[role=slider]')!;
      expect(slider.getAttribute('aria-valuemax')).toBe('1');
      slider.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft' }));
      expect(picked).toEqual(['2020-01-01']);
    });

    it('says nothing about spreading when every bill is monthly', async () => {
      await render('cost');
      expect(el.textContent).not.toContain('spread evenly');
    });
  });

  describe('with months that have no bills', () => {
    const SPLIT = billViews([
      bill('2020-01-01', '2020-01-31', 'Alpha', 30),
      bill('2020-02-01', '2020-02-29', 'Alpha', 30),
      bill('2021-06-01', '2021-06-30', 'Alpha', 30),
    ]);

    it('leaves a marked space between the bills and explains it', async () => {
      await render('kwh', SPLIT);
      const [first, second, third] = fixture.componentInstance.bars().map((bar) => bar.cx);
      expect(third - second).toBeCloseTo((second - first) * 2);
      const lines = el.querySelectorAll('.chart-gap');
      expect(lines).toHaveLength(1);
      expect(Number(lines[0].getAttribute('x1'))).toBeCloseTo((second + third) / 2);
      expect(el.textContent).toContain('no bills');
    });

    it('marks nothing when the bills follow on', async () => {
      await render('kwh');
      expect(el.querySelectorAll('.chart-gap')).toHaveLength(0);
      expect(el.textContent).not.toContain('no bills');
    });
  });

  it('survives a single bill', async () => {
    await render('price', billViews([bill('2020-02-01', '2020-02-29', 'Alpha', null)]));
    expect(el.innerHTML).not.toContain('NaN');
  });
});
