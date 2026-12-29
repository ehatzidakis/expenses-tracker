import { Component, input, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ElectricityBill } from '../../models/electricity.model';
import { ElectricityService } from '../../services/electricity.service';
import { PrivacyService } from '../../services/privacy.service';
import { TransactionService } from '../../services/transaction-service';
import { PagedEntriesListComponent } from '../paged-entries-list/paged-entries-list';
import { ElectricityPageComponent } from './electricity-page';

@Component({ selector: 'app-paged-entries-list', template: 'logged-stub' })
class StubEntries {
  title = input('');
  mode = input('');
  filterValue = input('');
  subCategoryId = input<number | null>(null);
}

// Made-up bills only.
const bill = (from: string, to: string, extra: Partial<ElectricityBill> = {}): ElectricityBill => ({
  id: from,
  from,
  to,
  kwh: 310,
  powerCost: 31,
  totalCost: 62,
  provider: 'Alpha',
  program: 'Fixed',
  ...extra,
});
const BILLS = [
  bill('2020-01-01', '2020-01-31'),
  bill('2020-02-01', '2020-02-29', { kwh: 580, provider: 'Beta', program: 'Online', powerCost: null }),
];

describe('ElectricityPageComponent', () => {
  let fixture: ComponentFixture<ElectricityPageComponent>;
  let el: HTMLElement;
  const query = {
    data: signal<ElectricityBill[] | undefined>(undefined),
    isPending: signal(false),
    isError: signal(false),
    refetch: vi.fn(),
  };
  const service = { isTestCopy: false, billsQuery: () => query };

  async function render(bills: ElectricityBill[] | undefined): Promise<void> {
    query.data.set(bills);
    TestBed.configureTestingModule({
      imports: [ElectricityPageComponent],
      providers: [
        { provide: ElectricityService, useValue: service },
        { provide: TransactionService, useValue: {} },
      ],
    }).overrideComponent(ElectricityPageComponent, {
      remove: { imports: [PagedEntriesListComponent] },
      add: { imports: [StubEntries] },
    });
    fixture = TestBed.createComponent(ElectricityPageComponent);
    await fixture.whenStable();
    el = fixture.nativeElement;
  }

  const button = (text: string) =>
    [...el.querySelectorAll('button')].find((b) => b.textContent?.includes(text))!;

  beforeEach(() => {
    localStorage.clear();
    query.isPending.set(false);
    query.isError.set(false);
    query.refetch.mockReset();
    service.isTestCopy = false;
  });

  it('shows the figures, chart, years, programs, bills and logged expenses in order', async () => {
    await render(BILLS);
    const text = el.textContent!;
    const order = ['kWh a day', 'By year', 'By program', 'Bills', 'Logged expenses'].map((t) =>
      text.indexOf(t),
    );
    expect(order).not.toContain(-1);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect(el.querySelector('app-electricity-chart')).not.toBeNull();
    expect(text).not.toMatch(/NaN|Infinity|null|undefined/);
  });

  it('lists the newest bill first, with a dash for an unknown price', async () => {
    await render(BILLS);
    const rows = [...el.querySelectorAll('.bill-row')].map((row) => row.textContent!);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toContain('29 Feb');
    expect(rows[0]).toContain('–');
    expect(rows[1]).toContain('€31.00');
  });

  it('shows the picked bill above the chart', async () => {
    await render(BILLS);
    expect(el.querySelector('.bill-readout')?.textContent).toContain('Beta');
    fixture.componentInstance.selectedId.set('2020-01-01');
    await fixture.whenStable();
    expect(el.querySelector('.bill-readout')?.textContent).toContain('Alpha');
  });

  it('says which dates an incomplete year covers', async () => {
    await render(BILLS);
    expect(el.querySelector('.year-row')?.textContent).toMatch(/1 Jan.*29 Feb/);
  });

  it("says how many days a year's cost covers when a bill's total is unknown", async () => {
    await render([BILLS[0], { ...BILLS[1], totalCost: null }]);
    expect(el.querySelector('.year-row')?.textContent).toMatch(/€62\s+for 31 of 60 days/);
  });

  it("says when a program's price comes from only some of its bills", async () => {
    await render([BILLS[0], bill('2020-02-01', '2020-02-29', { totalCost: null })]);
    const note = () => el.querySelector('.program-row')?.textContent;
    expect(note()).toContain('Whole-bill price from 31 of 60 days');
    expect(note()).not.toContain('Power price from');
    query.data.set([BILLS[0]]);
    await fixture.whenStable();
    expect(note()).not.toContain('price from');
  });

  it('compares prices with the year before only when every bill in both has one', async () => {
    const years = (first: number | null) => [
      bill('2020-01-02', '2020-06-30', { powerCost: first }),
      bill('2020-07-01', '2020-12-31'),
      bill('2021-01-01', '2021-12-31', { powerCost: 62 }),
    ];
    await render(years(31));
    expect(el.textContent!.match(/than the year before/g)).toHaveLength(2);
    query.data.set(years(null));
    await fixture.whenStable();
    expect(el.textContent!.match(/than the year before/g)).toHaveLength(1);
  });

  describe('the price per kWh', () => {
    const swap = () => el.querySelector<HTMLButtonElement>('.price-swap');
    const price = () => el.querySelector('.year-price')!.textContent!.replace(/\s+/g, ' ');

    it('swaps between power only and the whole bill', async () => {
      await render([BILLS[0]]);
      expect(price()).toContain('€0.100');
      expect(price()).toContain('per kWh, power only');
      expect(swap()!.getAttribute('aria-label')).toBe('Show the whole bill per kWh');

      swap()!.click();
      await fixture.whenStable();
      expect(price()).toContain('€0.200');
      expect(price()).toContain('per kWh, whole bill');
      expect(swap()!.getAttribute('aria-label')).toBe('Show power only per kWh');

      swap()!.click();
      await fixture.whenStable();
      expect(price()).toContain('power only');
    });

    it('swaps the €/kWh chart and the picked bill with it', async () => {
      await render([BILLS[0]]);
      fixture.componentInstance.mode.set('price');
      await fixture.whenStable();
      const chart = () => el.querySelector('app-electricity-chart svg')!;
      const readout = () => el.querySelector('.bill-readout')!.textContent!.replace(/\s+/g, ' ');
      expect(chart().textContent).toContain('€0.100');
      expect(readout()).toContain('€0.100 per kWh');
      swap()!.click();
      await fixture.whenStable();
      expect(chart().textContent).toContain('€0.200');
      expect(readout()).toContain('€0.200 per kWh, whole bill');
    });

    it('compares the price it shows with the same price the year before', async () => {
      await render([
        bill('2020-01-02', '2020-12-31'),
        bill('2021-01-01', '2021-12-31', { powerCost: 62, totalCost: 31 }),
      ]);
      expect(price()).toContain('100% more than the year before');
      swap()!.click();
      await fixture.whenStable();
      expect(price()).toContain('50% less than the year before');
    });

    it('compares whole bills only when every bill in both years has a total', async () => {
      await render([
        bill('2020-01-02', '2020-06-30', { totalCost: null }),
        bill('2020-07-01', '2020-12-31'),
        bill('2021-01-01', '2021-12-31', { powerCost: 62 }),
      ]);
      expect(price()).toContain('than the year before');
      swap()!.click();
      await fixture.whenStable();
      expect(price()).not.toContain('than the year before');
    });

    it('shows the one price it knows, with nothing to swap', async () => {
      await render([bill('2020-01-01', '2020-01-31', { totalCost: null })]);
      expect(price()).toContain('power only');
      expect(swap()).toBeNull();
      query.data.set([bill('2020-01-01', '2020-01-31', { powerCost: null })]);
      await fixture.whenStable();
      expect(price()).toContain('whole bill');
      expect(swap()).toBeNull();
    });
  });

  it('explains itself with no bills, and still offers to add one', async () => {
    await render([]);
    expect(el.textContent).toContain('No bills yet');
    expect(el.textContent).not.toMatch(/NaN|Infinity/);
    expect(button('Add bill')).toBeTruthy();
  });

  it('has a loading state', async () => {
    query.isPending.set(true);
    await render(undefined);
    expect(el.querySelector('[aria-label="Loading your electricity bills"]')).not.toBeNull();
  });

  it('says a load failed and offers Try again', async () => {
    query.isError.set(true);
    await render(undefined);
    expect(el.querySelector('[role=alert]')?.textContent).toContain("Couldn't load");
    button('Try again').click();
    expect(query.refetch).toHaveBeenCalled();
  });

  it('keeps showing the bills when only a refresh failed', async () => {
    query.isError.set(true);
    await render(BILLS);
    expect(el.querySelectorAll('.bill-row')).toHaveLength(2);
  });

  it('blurs every euro figure in stealth mode', async () => {
    await render(BILLS);
    TestBed.inject(PrivacyService).enablePrivacyMode();
    await fixture.whenStable();
    const bare = [...el.querySelectorAll('*')].filter(
      (node) =>
        [...node.childNodes].some((n) => n.nodeType === 3 && /€\d/.test(n.textContent!)) &&
        !node.closest('[class*="blur-"]'),
    );
    expect(bare.map((node) => node.textContent?.trim())).toEqual([]);
  });

  it('says when it is showing the test copy', async () => {
    service.isTestCopy = true;
    await render(BILLS);
    expect(el.textContent).toContain('Test copy');
  });

  it('goes back', async () => {
    await render(BILLS);
    const back = vi.fn();
    fixture.componentInstance.back.subscribe(back);
    button('Typical costs').click();
    expect(back).toHaveBeenCalled();
  });
});
