import { DestroyRef, Directive, ElementRef, afterNextRender, inject, input } from '@angular/core';

/** Never shrink figures below half their size; past that, the row is allowed to overflow. */
const MIN_FIT = 0.5;

/**
 * The largest scale between MIN_FIT and 1 at which `fits` holds: 1 when full size fits, MIN_FIT
 * when nothing does. A binary search; 8 steps is under 0.5% off.
 */
export function fitScale(fits: (scale: number) => boolean): number {
  if (fits(1)) return 1;
  let fitting = MIN_FIT;
  let tooBig = 1;
  for (let step = 0; step < 8; step++) {
    const scale = (fitting + tooBig) / 2;
    if (fits(scale)) fitting = scale;
    else tooBig = scale;
  }
  return fitting;
}

/**
 * Keeps a row of figures on one line. When the row's content is wider than the row, it lowers
 * the CSS variable --fit (1 = full size) until everything fits. Text that should shrink sizes
 * itself with calc(<size> * var(--fit, 1)); everything else keeps its size.
 *
 * With `fitCells` (a selector), it fits a group instead: every matching descendant must fit its
 * own width, and they all share the one --fit, so the group stays even.
 *
 * The row (or each cell) must not wrap and its children must not shrink, so overflow shows up
 * in scrollWidth.
 */
@Directive({ selector: '[appFitRow]', standalone: true })
export class FitRowDirective {
  private readonly host: HTMLElement = inject(ElementRef).nativeElement;

  /** Selector for the cells that must each fit; null fits the host row itself. */
  readonly fitCells = input<string | null>(null);

  constructor() {
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      const fit = () => this.fit();
      const resize = new ResizeObserver(fit);
      resize.observe(this.host);
      // Amounts change when another month is picked or privacy mode is toggled.
      const mutation = new MutationObserver(fit);
      mutation.observe(this.host, { subtree: true, childList: true, characterData: true });
      fit();
      // Measure again once the display font has loaded; fallback metrics differ.
      void document.fonts?.ready.then(fit);
      destroyRef.onDestroy(() => {
        resize.disconnect();
        mutation.disconnect();
      });
    });
  }

  private fit(): void {
    const row = this.host;
    const selector = this.fitCells();
    const boxes = selector ? Array.from(row.querySelectorAll<HTMLElement>(selector)) : [row];
    // Transitions would report the previous size; see [data-fit-measuring] in styles.css. Only
    // the measured boxes pause, so the rest of a group (bars, ticks) keeps animating.
    for (const box of boxes) box.setAttribute('data-fit-measuring', '');
    try {
      const fits = (scale: number) => {
        row.style.setProperty('--fit', String(scale));
        return boxes.every((box) => !box.clientWidth || box.scrollWidth <= box.clientWidth);
      };
      row.style.setProperty('--fit', String(fitScale(fits)));
      for (const box of boxes) void box.scrollWidth; // apply the final size before transitions return
    } finally {
      for (const box of boxes) box.removeAttribute('data-fit-measuring');
    }
  }
}
