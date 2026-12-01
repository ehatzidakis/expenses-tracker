import { Component, signal, viewChild } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { PagerStripDirective } from './pager-strip.directive';

const STRIP = 240;
const GAP = 6;
const SELECTED = 120;
const LABEL = 30;

@Component({
  imports: [PagerStripDirective],
  template: `
    <div
      appPagerStrip
      [pagerIndex]="index()"
      [pagerStart]="start()"
      [pagerCount]="pills().length"
      style="column-gap: 6px"
    >
      @for (pill of pills(); track pill) {
        @if (pill === labelBefore()) {
          <span data-label></span>
        }
        <button data-pager-pill [attr.aria-pressed]="pill === index()"></button>
      }
    </div>
  `,
})
class StripHost {
  readonly index = signal(0);
  readonly start = signal(0);
  readonly pills = signal(Array.from({ length: 12 }, (_, i) => i));
  readonly labelBefore = signal<number | null>(null);
  readonly strip = viewChild.required(PagerStripDirective);
}

describe('PagerStripDirective', () => {
  let fixture: ComponentFixture<StripHost>;
  let host: StripHost;
  let strip: HTMLElement;
  let width: number;
  let scrollLeft: number;
  let reduced: boolean;
  /** Every scroll asked for, in order. Assigning scrollLeft is an instant jump. */
  let moves: { left: number; behavior: string }[];
  let resize: () => void;

  const idle = () => parseFloat(strip.style.getPropertyValue('--pager-idle')) || 0;

  const widthOf = (child: Element) =>
    child.hasAttribute('data-label')
      ? LABEL
      : child.getAttribute('aria-pressed') === 'true'
        ? SELECTED
        : idle();

  /** Lays the strip out as the browser would: labels and pills left to right, 6px apart. */
  function leftOf(target: Element): number {
    let x = 0;
    for (const child of Array.from(strip.children)) {
      if (child === target) break;
      x += widthOf(child) + GAP;
    }
    return x;
  }

  const rect = (left: number, w: number) => ({ left, right: left + w, width: w }) as DOMRect;

  async function swipeTo(left: number) {
    scrollLeft = left;
    strip.dispatchEvent(new Event('scroll'));
    moves = [];
    await fixture.whenStable();
  }

  beforeEach(() => {
    width = STRIP;
    scrollLeft = 0;
    reduced = false;
    moves = [];
    resize = () => undefined;
    vi.stubGlobal('matchMedia', () => ({ matches: reduced }));
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(callback: () => void) {
          resize = callback;
        }
        observe() {}
        disconnect() {}
      },
    );

    fixture = TestBed.createComponent(StripHost);
    host = fixture.componentInstance;
    strip = fixture.nativeElement.querySelector('[appPagerStrip]');

    vi.spyOn(Element.prototype, 'clientWidth', 'get').mockImplementation(() => width);
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: Element,
    ) {
      if (this === strip) return rect(0, width);
      return rect(leftOf(this) - scrollLeft, width ? widthOf(this) : 0);
    });
    Object.defineProperty(strip, 'scrollLeft', {
      get: () => scrollLeft,
      set: (left: number) => {
        scrollLeft = left;
        moves.push({ left, behavior: 'instant' });
      },
    });
    strip.scrollTo = ((options: ScrollToOptions) => {
      scrollLeft = options.left!;
      moves.push({ left: options.left!, behavior: options.behavior! });
    }) as typeof strip.scrollTo;
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('gives the two idle pills beside the selected one the rest of the strip', async () => {
    await fixture.whenStable();
    expect(idle()).toBe(54);
  });

  it('opens on its row without a slide', async () => {
    host.index.set(5);
    host.start.set(5);
    await fixture.whenStable();

    expect(scrollLeft).toBe(5 * 60);
    expect(moves.some((m) => m.behavior === 'smooth')).toBe(false);
  });

  it('slides when the row changes', async () => {
    await fixture.whenStable();
    moves = [];
    host.index.set(3);
    host.start.set(3);
    await fixture.whenStable();

    expect(moves.at(-1)).toEqual({ left: 180, behavior: 'smooth' });
  });

  it('slides back to its row when only the selection changes after a swipe', async () => {
    await fixture.whenStable();
    await swipeTo(426);
    host.index.set(1);
    await fixture.whenStable();

    expect(moves.at(-1)).toEqual({ left: 0, behavior: 'smooth' });
  });

  it('holds the leading pill in place when the widths left of it change', async () => {
    await fixture.whenStable();
    // Pill 4 leads: the selected pill, three idle ones and four gaps are to its left.
    await swipeTo(120 + 3 * 54 + 4 * GAP);
    expect(host.strip().lead()).toBe(4);

    host.index.set(5);
    host.start.set(4);
    await fixture.whenStable();

    // All four pills left of it are idle now.
    expect(moves[0]).toEqual({ left: 240, behavior: 'instant' });
    expect(scrollLeft).toBe(240);
  });

  it('settles on request with nothing changed', async () => {
    await fixture.whenStable();
    await swipeTo(426);
    host.strip().settle();
    await fixture.whenStable();

    expect(moves.at(-1)).toEqual({ left: 0, behavior: 'smooth' });
  });

  it('jumps instead of sliding under reduced motion', async () => {
    reduced = true;
    await fixture.whenStable();
    host.index.set(3);
    host.start.set(3);
    await fixture.whenStable();

    expect(moves.at(-1)).toEqual({ left: 180, behavior: 'auto' });
  });

  it('moves the row on a pill when a year label would cut off the selection', async () => {
    host.labelBefore.set(5);
    await fixture.whenStable();
    host.index.set(5);
    host.start.set(3);
    await fixture.whenStable();

    // From pill 3 the row would be 54 + 6 + 54 + 6 + 30 + 6 + 120 = 276.
    expect(scrollLeft).toBe(4 * 60);
  });

  it('keeps the row when a year label only cuts off an idle pill', async () => {
    host.labelBefore.set(4);
    await fixture.whenStable();
    host.index.set(3);
    host.start.set(3);
    await fixture.whenStable();

    expect(scrollLeft).toBe(180);
  });

  it('leads with the row start while it has no size', async () => {
    width = 0;
    host.index.set(5);
    host.start.set(5);
    await fixture.whenStable();

    expect(host.strip().lead()).toBe(5);
    expect(strip.style.getPropertyValue('--pager-idle')).toBe('');
    expect(moves).toEqual([]);
  });

  it('takes its place without a slide once it gets a size', async () => {
    width = 0;
    host.index.set(5);
    host.start.set(5);
    await fixture.whenStable();

    width = STRIP;
    resize();

    expect(moves).toEqual([{ left: 300, behavior: 'instant' }]);
  });

  it('realigns the leading pill without a slide on resize', async () => {
    host.index.set(4);
    host.start.set(4);
    await fixture.whenStable();
    moves = [];

    width = 300;
    resize();

    expect(idle()).toBe(84);
    expect(moves).toEqual([{ left: 360, behavior: 'instant' }]);
  });

  it('leaves three items or fewer alone', async () => {
    host.pills.set([0, 1, 2]);
    await fixture.whenStable();
    host.index.set(2);
    await fixture.whenStable();

    expect(strip.style.getPropertyValue('--pager-idle')).toBe('');
    expect(moves).toEqual([]);
  });
});
