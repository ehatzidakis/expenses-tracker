import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';

import { Expense } from '../../models/expenses.model';
import { PagerStripDirective } from '../../utils/pager-strip.directive';
import { MonthSelectorComponent } from './month-selector.component';

function month(id: string, MonthName: string): Expense {
  return {
    id,
    MonthName,
    Supermarket: 0,
    Medical: 0,
    Personal: 0,
    EatingOut: 0,
    Utilities: 0,
    Takeaway: 0,
    Tickets: 0,
    Gaming: 0,
    Cats: 0,
    Travel: 0,
    Subscriptions: 0,
    Gym: 0,
    TotalWage: 0,
  };
}

// Newest-first, like ExpenseStateService.processedExpenses (with the ALL record on top).
// Covers Oct 2026 back to Sep 2025, with no data for May 2026.
const MONTHS: Expense[] = [
  month('ALL', 'All Time'),
  month('oct26', 'October 2026'),
  month('sep26', 'September 2026'),
  month('aug26', 'August 2026'),
  month('jul26', 'July 2026'),
  month('jun26', 'June 2026'),
  month('apr26', 'April 2026'),
  month('mar26', 'March 2026'),
  month('feb26', 'February 2026'),
  month('jan26', 'January 2026'),
  month('dec25', 'December 2025'),
  month('nov25', 'November 2025'),
  month('oct25', 'October 2025'),
  month('sep25', 'September 2025'),
];

describe('MonthSelectorComponent', () => {
  let component: MonthSelectorComponent;
  let fixture: ComponentFixture<MonthSelectorComponent>;
  let el: HTMLElement;

  const query = (testId: string) =>
    el.querySelector<HTMLButtonElement>(`[data-testid="${testId}"]`);
  const cells = () =>
    Array.from(el.querySelectorAll<HTMLButtonElement>('[data-testid="month-cell"]'));
  const cell = (short: string) => cells().find((c) => c.textContent?.trim() === short)!;
  const pills = () =>
    Array.from(el.querySelectorAll<HTMLButtonElement>('[data-testid="month-pill"]'));
  /** The row at rest: jsdom lays nothing out, so take the three pills the strip slides to. */
  const quickPills = () => {
    const start = component.windowStart();
    return pills()
      .slice(start, start + 3)
      .map((b) => b.textContent?.trim());
  };
  const strip = () =>
    fixture.debugElement.query(By.directive(PagerStripDirective)).injector.get(PagerStripDirective);

  async function setup(months: Expense[], selectedId: string | null) {
    fixture.componentRef.setInput('months', months);
    fixture.componentRef.setInput('selectedId', selectedId);
    await fixture.whenStable();
  }

  async function openPicker() {
    query('month-picker-toggle')!.click();
    await fixture.whenStable();
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [MonthSelectorComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(MonthSelectorComponent);
    component = fixture.componentInstance;
    el = fixture.nativeElement;
    fixture.componentRef.setInput('months', []);
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  /** Feed each emitted selection back in, as the Budget page does. */
  function followSelection(): string[] {
    const emitted: string[] = [];
    component.monthSelected.subscribe((id) => {
      emitted.push(id);
      fixture.componentRef.setInput('selectedId', id);
    });
    return emitted;
  }

  async function click(testId: string) {
    query(testId)!.click();
    await fixture.whenStable();
  }

  it('shows the three newest months between the arrows, with the calendar', async () => {
    await setup(MONTHS, 'oct26');

    expect(quickPills()).toEqual(['October 2026', 'Sep', 'Aug']);
    expect(query('month-newer')!.disabled).toBe(true);
    expect(query('month-older')!.disabled).toBe(false);
    expect(query('month-picker-toggle')).not.toBeNull();
  });

  it('draws the step arrows as 44px raised tiles with a bold cream chevron', async () => {
    await setup(MONTHS, 'oct26');

    for (const arrow of [query('month-newer')!, query('month-older')!]) {
      expect(arrow.classList).toContain('size-11');
      expect(arrow.classList).toContain('bg-raised');
      expect(arrow.classList).toContain('text-ink');
      expect(arrow.querySelector('svg')?.getAttribute('stroke-width')).toBe('2');
    }
  });

  it('steps older inside the row, then pages so the selection leads', async () => {
    await setup(MONTHS, 'oct26');
    const emitted = followSelection();

    await click('month-older');
    await click('month-older');
    expect(quickPills()).toEqual(['Oct', 'Sep', 'August 2026']);

    await click('month-older');
    expect(emitted).toEqual(['sep26', 'aug26', 'jul26']);
    expect(quickPills()).toEqual(['July 2026', 'Jun', 'Apr']);
    expect(query('month-newer')!.disabled).toBe(false);
  });

  it('pages back when stepping newer past the first pill', async () => {
    await setup(MONTHS, 'jul26');
    const emitted = followSelection();
    expect(quickPills()).toEqual(['July 2026', 'Jun', 'Apr']);

    await click('month-newer');
    expect(emitted).toEqual(['aug26']);
    expect(quickPills()).toEqual(['Oct', 'Sep', 'August 2026']);
  });

  it('disables the older arrow on the oldest month', async () => {
    await setup(MONTHS, 'sep25');

    expect(quickPills()).toEqual(['Nov', 'Oct', 'September 2025']);
    expect(query('month-older')!.disabled).toBe(true);
  });

  it('hides the picker when there are three months or fewer', async () => {
    await setup(MONTHS.slice(0, 4), 'oct26');

    expect(quickPills()).toEqual(['October 2026', 'Sep', 'Aug']);
    expect(query('month-picker-toggle')).toBeNull();
  });

  it("opens on the selected month's year and disables months without data", async () => {
    await setup(MONTHS, 'mar26');
    await openPicker();

    expect(query('month-picker')).not.toBeNull();
    expect(query('view-year')?.textContent?.trim()).toBe('2026');
    expect(cell('May').disabled).toBe(true);
    expect(cell('Nov').disabled).toBe(true);
    expect(cell('Mar').disabled).toBe(false);
    expect(cell('Mar').getAttribute('aria-pressed')).toBe('true');
  });

  it('switches years and stops at the bounds', async () => {
    await setup(MONTHS, 'oct26');
    await openPicker();

    expect(query('next-year')!.disabled).toBe(true);

    query('prev-year')!.click();
    await fixture.whenStable();

    expect(query('view-year')?.textContent?.trim()).toBe('2025');
    expect(query('prev-year')!.disabled).toBe(true);
    expect(cell('Aug').disabled).toBe(true);
    expect(cell('Sep').disabled).toBe(false);
  });

  it('puts a calendar pick first, followed by the two months before it', async () => {
    await setup(MONTHS, 'oct26');
    const emitted = followSelection();

    await openPicker();
    query('prev-year')!.click();
    await fixture.whenStable();
    cell('Dec').click();
    await fixture.whenStable();

    expect(emitted).toEqual(['dec25']);
    expect(query('month-picker')).toBeNull();
    expect(quickPills()).toEqual(['December 2025', 'Nov', 'Oct']);

    // A pick that is already visible still moves to the front.
    await openPicker();
    cell('Nov').click();
    await fixture.whenStable();
    expect(quickPills()).toEqual(['November 2025', 'Oct', 'Sep']);
  });

  it('closes on Escape and on outside clicks', async () => {
    await setup(MONTHS, 'oct26');

    await openPicker();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await fixture.whenStable();
    expect(query('month-picker')).toBeNull();

    await openPicker();
    document.body.click();
    await fixture.whenStable();
    expect(query('month-picker')).toBeNull();
  });

  it('puts every month in the strip, the selected one with its whole name', async () => {
    await setup(MONTHS, 'sep26');

    expect(pills().map((b) => b.textContent?.trim())).toEqual([
      'Oct',
      'September 2026',
      'Aug',
      'Jul',
      'Jun',
      'Apr',
      'Mar',
      'Feb',
      'Jan',
      'Dec',
      'Nov',
      'Oct',
      'Sep',
    ]);
    expect(pills().every((b) => b.hasAttribute('data-pager-pill'))).toBe(true);
    expect(pills()[12].getAttribute('aria-label')).toBe('September 2025');
  });

  it('labels the year before its first month', async () => {
    await setup(MONTHS, 'oct26');

    const labels = Array.from(el.querySelectorAll('[data-testid="pager-year"]'));
    expect(labels.map((l) => l.textContent?.trim())).toEqual(['2025']);
    expect(labels[0].getAttribute('aria-hidden')).toBe('true');
    expect(labels[0].nextElementSibling?.textContent?.trim()).toBe('Dec');
  });

  it('changes nothing when swiped', async () => {
    await setup(MONTHS, 'oct26');
    const emitted = followSelection();

    el.querySelector('[role="group"]')!.dispatchEvent(new Event('scroll'));
    await fixture.whenStable();

    expect(emitted).toEqual([]);
    expect(query('month-newer')!.disabled).toBe(true);
  });

  it('keeps the swiped row when a pill in it is tapped', async () => {
    await setup(MONTHS, 'oct26');
    const emitted = followSelection();
    vi.spyOn(strip(), 'lead').mockReturnValue(4);

    pills()[5].click();
    await fixture.whenStable();

    expect(emitted).toEqual(['apr26']);
    expect(component.windowStart()).toBe(4);
  });

  it('ends the row on a tapped pill past the third in view', async () => {
    await setup(MONTHS, 'oct26');
    const emitted = followSelection();
    vi.spyOn(strip(), 'lead').mockReturnValue(4);

    pills()[7].click();
    await fixture.whenStable();

    expect(emitted).toEqual(['feb26']);
    expect(quickPills()).toEqual(['Apr', 'Mar', 'February 2026']);
  });

  it('steps from the selected month wherever the strip was swiped to', async () => {
    await setup(MONTHS, 'oct26');
    const emitted = followSelection();
    vi.spyOn(strip(), 'lead').mockReturnValue(8);

    await click('month-older');

    expect(emitted).toEqual(['sep26']);
    expect(component.windowStart()).toBe(0);
  });

  it('slides to a calendar pick even when it is already selected', async () => {
    await setup(MONTHS, 'oct26');
    followSelection();
    const settle = vi.spyOn(strip(), 'settle');

    await openPicker();
    cell('Oct').click();
    await fixture.whenStable();

    expect(settle).toHaveBeenCalledOnce();
  });

  it('fills the row with three months or fewer, and scrolls with more', async () => {
    await setup(MONTHS.slice(0, 4), 'oct26');
    expect(pills()[1].classList).toContain('flex-1');
    expect(el.querySelector('[role="group"]')!.classList).not.toContain('overflow-x-auto');

    await setup(MONTHS, 'oct26');
    expect(pills()[1].classList).not.toContain('flex-1');
    expect(el.querySelector('[role="group"]')!.classList).toContain('overflow-x-auto');
  });
});
