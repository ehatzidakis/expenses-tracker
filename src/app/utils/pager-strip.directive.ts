import {
  DestroyRef,
  Directive,
  ElementRef,
  afterNextRender,
  afterRenderEffect,
  inject,
  input,
  signal,
} from '@angular/core';

import { PAGER_SIZE } from './pager-window';

/** Room for rounding when comparing edges. */
const SLACK = 2;

/**
 * A pager's pills in one strip that scrolls by hand and snaps to a pill's left edge. At rest it
 * shows the selected pill with its whole name and two idle ones sharing what is left; their width
 * is handed to CSS as --pager-idle. Whenever the selection or the row changes, it slides to the
 * row. Three items or fewer all fit, so it leaves them alone.
 *
 * Mark the pills with data-pager-pill, in order. Anything between them (the year labels) only
 * takes up room.
 */
@Directive({ selector: '[appPagerStrip]', standalone: true })
export class PagerStripDirective {
  private readonly strip: HTMLElement = inject(ElementRef).nativeElement;

  /** The selected item. */
  readonly pagerIndex = input.required<number>();
  /** The first item of the row to show. */
  readonly pagerStart = input.required<number>();
  readonly pagerCount = input.required<number>();

  private readonly requests = signal(0);

  /** False until the strip has had a size to be positioned in. */
  private placed = false;
  /**
   * The leading pill as of the last scroll. A new selection changes the pills' widths, so after
   * a render it is too late to tell from the scroll position which pill was leading.
   */
  private leading = 0;

  constructor() {
    const destroyRef = inject(DestroyRef);

    afterRenderEffect(() => {
      this.pagerIndex();
      this.pagerStart();
      this.pagerCount();
      this.requests();
      this.goToRow();
    });

    afterNextRender(() => {
      const onScroll = () => (this.leading = this.lead());
      this.strip.addEventListener('scroll', onScroll, { passive: true });

      const realign = () => this.realign();
      const resize = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(realign);
      resize?.observe(this.strip);
      // The selected pill's width changes once the font has loaded.
      void document.fonts?.ready.then(realign);

      destroyRef.onDestroy(() => {
        this.strip.removeEventListener('scroll', onScroll);
        resize?.disconnect();
      });
    });
  }

  /** The first pill whose left edge is in view. */
  lead(): number {
    if (!this.hasSize()) return this.pagerStart();
    const pills = this.pills();
    const edge = this.strip.scrollLeft - SLACK;
    const index = pills.findIndex((pill) => this.offset(pill) >= edge);
    return index === -1 ? pills.length - 1 : index;
  }

  /** Slides back to the row after the next render, for a pick that changes nothing else. */
  settle(): void {
    this.requests.update((n) => n + 1);
  }

  private goToRow(): void {
    if (!this.scrolls()) return;
    this.sizeIdlePills();
    const pills = this.pills();
    const target = this.rowLead(pills);

    if (this.placed) {
      // Hold the leading pill still while the widths left of it change, then slide from there.
      this.strip.scrollLeft = this.offset(pills[Math.min(this.leading, pills.length - 1)]);
      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      this.strip.scrollTo({
        left: this.offset(pills[target]),
        behavior: reduced ? 'auto' : 'smooth',
      });
    } else {
      this.placed = true;
      this.strip.scrollLeft = this.offset(pills[target]);
      this.leading = target;
    }
  }

  /** After a change of size: same leading pill, no slide. */
  private realign(): void {
    if (!this.placed) {
      this.goToRow();
      return;
    }
    if (!this.scrolls()) return;
    this.sizeIdlePills();
    const pills = this.pills();
    this.strip.scrollLeft = this.offset(pills[Math.min(this.leading, pills.length - 1)]);
  }

  /** The row's first pill, moved on only when the selected pill would not fit whole after it. */
  private rowLead(pills: HTMLElement[]): number {
    const start = Math.max(0, Math.min(this.pagerStart(), pills.length - 1));
    const index = this.pagerIndex();
    const selected = pills[index];
    if (!selected || index < start) return start;

    const right = this.offset(selected) + selected.getBoundingClientRect().width;
    let lead = start;
    while (lead < index && right - this.offset(pills[lead]) > this.innerWidth() + SLACK) lead++;
    return lead;
  }

  private sizeIdlePills(): void {
    const gap = parseFloat(getComputedStyle(this.strip).columnGap) || 0;
    const selected = this.pills()[this.pagerIndex()];
    const others = selected ? PAGER_SIZE - 1 : PAGER_SIZE;
    const taken = (selected?.getBoundingClientRect().width ?? 0) + (PAGER_SIZE - 1) * gap;
    const idle = Math.max(0, (this.innerWidth() - taken) / others);
    this.strip.style.setProperty('--pager-idle', `${idle}px`);
  }

  private scrolls(): boolean {
    return this.hasSize() && this.pagerCount() > PAGER_SIZE && this.pills().length > 0;
  }

  private hasSize(): boolean {
    return this.strip.clientWidth > 0;
  }

  private innerWidth(): number {
    const style = getComputedStyle(this.strip);
    return this.strip.clientWidth - px(style.paddingLeft) - px(style.paddingRight);
  }

  /** The scroll position that puts a pill at the strip's left edge, inside its padding. */
  private offset(pill: HTMLElement): number {
    const inset = px(getComputedStyle(this.strip).paddingLeft);
    const left = pill.getBoundingClientRect().left - this.strip.getBoundingClientRect().left;
    return left - inset + this.strip.scrollLeft;
  }

  private pills(): HTMLElement[] {
    return Array.from(this.strip.querySelectorAll<HTMLElement>('[data-pager-pill]'));
  }
}

function px(value: string): number {
  return parseFloat(value) || 0;
}
