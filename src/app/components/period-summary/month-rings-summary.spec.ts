import { TestBed } from '@angular/core/testing';

import { MonthRingsSummaryComponent } from './month-rings-summary';
import { CategorySpend } from '../../services/expense-state.service';
import { MonthTiming, monthTiming } from '../../utils/period-pace';

const NOW = new Date(2026, 11, 19);

async function render(inputs: {
  spent?: number;
  budget?: number | null;
  wage?: number;
  monthName?: string;
  timing?: MonthTiming;
}) {
  const { spent = 750, budget = 1000, wage = 1600, monthName = 'December 2026' } = inputs;
  const fixture = TestBed.createComponent(MonthRingsSummaryComponent);
  const categories = [{ name: 'Groceries', amount: spent, budget }] as unknown as CategorySpend[];
  fixture.componentRef.setInput('categories', categories);
  fixture.componentRef.setInput('totalWage', wage);
  fixture.componentRef.setInput('monthName', monthName);
  fixture.componentRef.setInput('timing', inputs.timing ?? monthTiming(monthName, NOW));
  await fixture.whenStable();
  const el = fixture.nativeElement as HTMLElement;
  return {
    el,
    ring: (name: string) => el.querySelector<SVGCircleElement>(`[data-ring="${name}"]`),
    /** Share of the circle that is filled, read from the drawn dash. */
    share: (name: string) => {
      const ring = el.querySelector<SVGCircleElement>(`[data-ring="${name}"]`);
      if (!ring) return 0;
      const [filled] = ring.style.strokeDasharray.split(/[ ,]+/).map(parseFloat);
      return filled / (2 * Math.PI * Number(ring.getAttribute('r')));
    },
    centre: () =>
      Array.from(el.querySelectorAll('[data-ring-text]'), (line) => line.textContent?.trim()),
    label: () => el.querySelector('[role="img"]')?.getAttribute('aria-label'),
  };
}

describe('MonthRingsSummaryComponent', () => {
  it('fills one ring with the budget spent and the other with the month gone', async () => {
    const card = await render({});
    expect(card.share('budget')).toBeCloseTo(0.75, 3);
    expect(card.share('month')).toBeCloseTo(19 / 31, 3);
    expect(card.label()).toBe('75% of the budget spent, 61% of the month gone, 13 days left');
  });

  it('shows the days left under the date', async () => {
    const card = await render({});
    const [date, left] = card.centre();
    // The date is the real today, so only its shape is fixed.
    expect(date).toMatch(/^[A-Z][a-z]{2} \d{1,2}(st|nd|rd|th)$/);
    expect(left).toBe('13 days left');
  });

  it('says "1 day left" on the last day, with the month ring full', async () => {
    const timing = monthTiming('December 2026', new Date(2026, 11, 31));
    const card = await render({ timing });
    expect(card.centre()[1]).toBe('1 day left');
    expect(card.share('month')).toBeCloseTo(1, 3);
  });

  it('turns the budget ring cherry and stops at a full circle when over budget', async () => {
    const card = await render({ spent: 1200 });
    expect(card.share('budget')).toBeCloseTo(1, 3);
    expect(card.ring('budget')?.getAttribute('class')).toContain('stroke-cherry-fill');
    expect(card.label()).toContain('120% of the budget spent');
  });

  it('closes a past month and leaves a future one empty', async () => {
    const past = await render({ monthName: 'November 2026' });
    expect(past.centre()).toEqual(['Closed']);
    expect(past.share('month')).toBeCloseTo(1, 3);
    expect(past.el.textContent).toContain('spent in November');

    const future = await render({ monthName: 'January 2027', spent: 0 });
    expect(future.centre()).toEqual(['Not started', '31 days']);
    // Nothing drawn at zero: a round cap would leave a dot at the top.
    expect(future.ring('month')).toBeNull();
    expect(future.ring('budget')).toBeNull();
  });

  it('draws no budget ring when the month has no budget', async () => {
    const card = await render({ budget: null });
    expect(card.ring('budget')).toBeNull();
  });

  it('gives spent and saved the same size, and marks a shortfall', async () => {
    const card = await render({ spent: 1700, wage: 1600 });
    const figures = Array.from(card.el.querySelectorAll('[data-fit-cell]'));
    const size = (figure: Element) =>
      Array.from(figure.classList).filter((name) => name.startsWith('text-['));
    expect(figures.map((figure) => figure.textContent?.trim())).toEqual(['€1,700.00', '−€100.00']);
    expect(size(figures[0]).length).toBe(1);
    expect(size(figures[0])).toEqual(size(figures[1]));
    expect(card.el.textContent).toContain('more than the wage this month');
  });
});
