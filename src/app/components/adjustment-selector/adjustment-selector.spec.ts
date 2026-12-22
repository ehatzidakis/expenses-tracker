import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';

import type { Adjustment } from '../../models/adjustments.model';
import { PagerStripDirective } from '../../utils/pager-strip.directive';
import { AdjustmentSelectorComponent } from './adjustment-selector';

function trip(id: string, title: string, start: string): Adjustment {
  return {
    id,
    title,
    adjType: false,
    amount: 100,
    startDate: new Date(start),
    endDate: new Date(start),
    isTrip: true,
  };
}

function single(id: string, start: string): Adjustment {
  return {
    id,
    title: id,
    adjType: false,
    amount: 5,
    startDate: new Date(start),
    endDate: new Date(start),
  };
}

// Newest-first, like the Budget page's sortedAdjustments. Trips in 2026, 2025, 2023 and 2022 (none in 2024).
const ADJUSTMENTS: Adjustment[] = [
  trip('t1', 'Greece', '2026-08-01'),
  single('s1', '2026-07-01'),
  trip('t2', 'Paris', '2026-04-01'),
  trip('t3', 'Rome', '2026-02-01'),
  trip('t4', 'Berlin', '2025-10-01'),
  trip('t5', 'Oslo', '2023-05-01'),
  trip('t6', 'Lisbon', '2022-09-01'),
];

describe('AdjustmentSelectorComponent', () => {
  let component: AdjustmentSelectorComponent;
  let fixture: ComponentFixture<AdjustmentSelectorComponent>;
  let el: HTMLElement;

  const query = (testId: string) =>
    el.querySelector<HTMLButtonElement>(`[data-testid="${testId}"]`);
  const all = (testId: string) =>
    Array.from(el.querySelectorAll<HTMLButtonElement>(`[data-testid="${testId}"]`));
  /** The row at rest: jsdom lays nothing out, so take the three pills the strip slides to. */
  const tripPills = () => {
    const start = component.windowStart();
    return all('trip-pill-title')
      .slice(start, start + 3)
      .map((s) => s.textContent?.trim());
  };
  const strip = () =>
    fixture.debugElement.query(By.directive(PagerStripDirective)).injector.get(PagerStripDirective);
  const selectedPill = () =>
    all('trip-pill')
      .find((b) => b.getAttribute('aria-pressed') === 'true')
      ?.textContent?.trim();
  const tripItems = () => all('trip-item').map((b) => b.querySelector('span')?.textContent?.trim());

  async function setup(adjustments: Adjustment[], selectedId: string | null) {
    fixture.componentRef.setInput('adjustments', adjustments);
    fixture.componentRef.setInput('selectedId', selectedId);
    await fixture.whenStable();
  }

  async function click(button: HTMLElement | null) {
    button!.click();
    await fixture.whenStable();
  }

  /** Feed each emitted selection back in, as the Budget page does. */
  function followSelection(): string[] {
    const emitted: string[] = [];
    component.selectionChanged.subscribe((id) => {
      emitted.push(id);
      fixture.componentRef.setInput('selectedId', id);
    });
    return emitted;
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AdjustmentSelectorComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(AdjustmentSelectorComponent);
    component = fixture.componentInstance;
    el = fixture.nativeElement;
    fixture.componentRef.setInput('adjustments', []);
    await fixture.whenStable();
  });

  it('names each trip in the strip by its first word, and in full in the calendar', async () => {
    const named = [
      trip('t1', 'Mayhem Tour Antwerp ‘25', '2026-08-01'),
      trip('t2', '  Crete Trip ‘25', '2026-04-01'),
      trip('t3', 'Rhodes', '2026-02-01'),
      trip('t4', 'Berlin ‘26', '2025-10-01'),
    ];
    await setup(named, 't1');

    expect(all('trip-pill-title').map((s) => s.textContent?.trim())).toEqual([
      'Mayhem',
      'Crete',
      'Rhodes',
      'Berlin',
    ]);
    expect(all('trip-pill')[0].getAttribute('title')).toBe('Mayhem Tour Antwerp ‘25');

    await click(query('trip-picker-toggle'));
    expect(tripItems()).toContain('Mayhem Tour Antwerp ‘25');
  });

  it('shows the three newest trips between the arrows, with the calendar', async () => {
    await setup(ADJUSTMENTS, 't1');

    expect(tripPills()).toEqual(['Greece', 'Paris', 'Rome']);
    expect(selectedPill()).toBe('Greece');
    expect(query('trip-newer')!.disabled).toBe(true);
    expect(query('trip-older')!.disabled).toBe(false);
    expect(query('trip-picker-toggle')).not.toBeNull();
  });

  it('draws the step arrows as 44px raised tiles with a bold cream chevron', async () => {
    await setup(ADJUSTMENTS, 't1');

    for (const arrow of [query('trip-newer')!, query('trip-older')!]) {
      expect(arrow.classList).toContain('size-11');
      expect(arrow.classList).toContain('bg-raised');
      expect(arrow.classList).toContain('text-ink');
      expect(arrow.querySelector('svg')?.getAttribute('stroke-width')).toBe('2');
    }
  });

  it('hides the calendar when there are three trips or fewer', async () => {
    await setup(ADJUSTMENTS.slice(0, 4), 't1');

    expect(tripPills()).toEqual(['Greece', 'Paris', 'Rome']);
    expect(query('trip-picker-toggle')).toBeNull();
  });

  it('steps older inside the row, then pages so the selection leads', async () => {
    await setup(ADJUSTMENTS, 't1');
    const emitted = followSelection();

    await click(query('trip-older'));
    await click(query('trip-older'));
    expect(tripPills()).toEqual(['Greece', 'Paris', 'Rome']);
    expect(selectedPill()).toBe('Rome');

    await click(query('trip-older'));
    expect(emitted).toEqual(['t2', 't3', 't4']);
    expect(tripPills()).toEqual(['Berlin', 'Oslo', 'Lisbon']);
    expect(selectedPill()).toBe('Berlin');
  });

  it('pages back when stepping newer past the first pill, and stops at the ends', async () => {
    await setup(ADJUSTMENTS, 't1');
    followSelection();
    for (let i = 0; i < 5; i++) await click(query('trip-older'));

    expect(selectedPill()).toBe('Lisbon');
    expect(query('trip-older')!.disabled).toBe(true);

    await click(query('trip-newer'));
    await click(query('trip-newer'));
    expect(tripPills()).toEqual(['Berlin', 'Oslo', 'Lisbon']);

    await click(query('trip-newer'));
    expect(tripPills()).toEqual(['Greece', 'Paris', 'Rome']);
    expect(selectedPill()).toBe('Rome');
  });

  it('opens on the selected trip year and skips years without trips', async () => {
    await setup(ADJUSTMENTS, 't1');
    await click(query('trip-picker-toggle'));

    expect(query('view-year')?.textContent?.trim()).toBe('2026');
    expect(tripItems()).toEqual(['Greece', 'Paris', 'Rome']);
    expect(query('next-year')!.disabled).toBe(true);

    await click(query('prev-year'));
    expect(query('view-year')?.textContent?.trim()).toBe('2025');

    await click(query('prev-year'));
    expect(query('view-year')?.textContent?.trim()).toBe('2023');
    expect(tripItems()).toEqual(['Oslo']);
  });

  it('puts a calendar pick first, followed by the two trips before it', async () => {
    await setup(ADJUSTMENTS, 't1');
    const emitted = followSelection();

    await click(query('trip-picker-toggle'));
    await click(all('trip-item')[1]);

    expect(emitted).toEqual(['t2']);
    expect(query('trip-picker')).toBeNull();
    expect(tripPills()).toEqual(['Paris', 'Rome', 'Berlin']);
    expect(selectedPill()).toBe('Paris');

    await click(query('trip-picker-toggle'));
    expect(query('view-year')?.textContent?.trim()).toBe('2026');
  });

  it('closes on an outside click and on Escape', async () => {
    await setup(ADJUSTMENTS, 't1');

    await click(query('trip-picker-toggle'));
    document.body.click();
    await fixture.whenStable();
    expect(query('trip-picker')).toBeNull();

    await click(query('trip-picker-toggle'));
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await fixture.whenStable();
    expect(query('trip-picker')).toBeNull();
  });

  it('puts every trip in the strip, with each older year before its first trip', async () => {
    await setup(ADJUSTMENTS, 't1');

    expect(all('trip-pill').map((b) => b.textContent?.trim())).toEqual([
      'Greece',
      'Paris',
      'Rome',
      'Berlin',
      'Oslo',
      'Lisbon',
    ]);
    expect(all('trip-pill').every((b) => b.hasAttribute('data-pager-pill'))).toBe(true);
    const labels = all('pager-year');
    expect(labels.map((l) => l.textContent?.trim())).toEqual(['2025', '2023', '2022']);
    expect(labels.every((l) => l.getAttribute('aria-hidden') === 'true')).toBe(true);
    expect(labels[0].nextElementSibling?.textContent?.trim()).toBe('Berlin');
  });

  it('stacks each year’s digits upright, between two vertical lines', async () => {
    await setup(ADJUSTMENTS, 't1');

    const classes = all('pager-year')[0].className;
    expect(classes).toContain('[writing-mode:vertical-rl]');
    expect(classes).toContain('[text-orientation:upright]');
    expect(classes).not.toContain('rotate-180');
    // Physical sides: in vertical text, border-x/px would land on the top and bottom.
    expect(classes).toContain('border-l');
    expect(classes).toContain('border-r');
    expect(classes).not.toContain('border-x');
    expect(classes).not.toMatch(/\bpx-/);
  });

  it('changes nothing when swiped', async () => {
    await setup(ADJUSTMENTS, 't1');
    const emitted = followSelection();

    el.querySelector('[role="group"]')!.dispatchEvent(new Event('scroll'));
    await fixture.whenStable();

    expect(emitted).toEqual([]);
    expect(selectedPill()).toBe('Greece');
  });

  it('keeps the swiped row for a tap in it, and ends the row on a pill past it', async () => {
    await setup(ADJUSTMENTS, 't1');
    const emitted = followSelection();
    const lead = vi.spyOn(strip(), 'lead').mockReturnValue(1);

    await click(all('trip-pill')[2]);
    expect(component.windowStart()).toBe(1);

    lead.mockReturnValue(0);
    await click(all('trip-pill')[4]);
    expect(emitted).toEqual(['t3', 't5']);
    expect(tripPills()).toEqual(['Rome', 'Berlin', 'Oslo']);
  });

  it('steps from the selected trip wherever the strip was swiped to', async () => {
    await setup(ADJUSTMENTS, 't1');
    const emitted = followSelection();
    vi.spyOn(strip(), 'lead').mockReturnValue(3);

    await click(query('trip-older'));

    expect(emitted).toEqual(['t2']);
    expect(component.windowStart()).toBe(0);
  });

  it('slides to a calendar pick even when it is already selected', async () => {
    await setup(ADJUSTMENTS, 't1');
    followSelection();
    const settle = vi.spyOn(strip(), 'settle');

    await click(query('trip-picker-toggle'));
    await click(all('trip-item')[0]);

    expect(settle).toHaveBeenCalledOnce();
  });

  it('fills the row with three trips or fewer, and scrolls with more', async () => {
    await setup(ADJUSTMENTS.slice(0, 4), 't1');
    expect(all('trip-pill')[1].classList).toContain('flex-1');
    expect(el.querySelector('[role="group"]')!.classList).not.toContain('overflow-x-auto');

    await setup(ADJUSTMENTS, 't1');
    expect(all('trip-pill')[1].classList).not.toContain('flex-1');
    expect(el.querySelector('[role="group"]')!.classList).toContain('overflow-x-auto');
  });
});
