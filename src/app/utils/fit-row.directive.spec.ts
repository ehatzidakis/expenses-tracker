import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { FitRowDirective, fitScale } from './fit-row.directive';

describe('fitScale', () => {
  it('keeps full size when everything fits', () => {
    expect(fitScale(() => true)).toBe(1);
  });

  it('finds the largest scale that fits', () => {
    expect(fitScale((scale) => scale <= 0.7)).toBeCloseTo(0.7, 2);
  });

  it('never goes below half size', () => {
    expect(fitScale(() => false)).toBe(0.5);
  });
});

@Component({
  imports: [FitRowDirective],
  template: `
    <div appFitRow fitCells="[data-fit-cell]">
      <span data-fit-cell class="narrow"></span>
      <span data-fit-cell class="wide"></span>
    </div>
  `,
})
class GroupHost {}

describe('FitRowDirective with fitCells', () => {
  let resize: () => void = () => undefined;

  beforeEach(() => {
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
  });

  afterEach(() => vi.unstubAllGlobals());

  /** A cell 100px wide whose content is `natural` px at full size, scaled by the host's --fit. */
  function stubCell(cell: HTMLElement, host: HTMLElement, natural: number): void {
    const fit = () => Number(host.style.getPropertyValue('--fit') || 1);
    Object.defineProperty(cell, 'clientWidth', { get: () => 100 });
    Object.defineProperty(cell, 'scrollWidth', { get: () => Math.ceil(natural * fit()) });
  }

  it('shrinks every cell by the scale the tightest one needs', async () => {
    const fixture = TestBed.createComponent(GroupHost);
    await fixture.whenStable();
    const root = fixture.nativeElement as HTMLElement;
    const host = root.querySelector('[appFitRow]') as HTMLElement;
    // The row itself always fits; only the cells overflow.
    Object.defineProperty(host, 'clientWidth', { get: () => 300 });
    Object.defineProperty(host, 'scrollWidth', { get: () => 300 });
    stubCell(root.querySelector('.narrow') as HTMLElement, host, 60);
    stubCell(root.querySelector('.wide') as HTMLElement, host, 170);

    resize();

    // The wide cell fits at 100 / 170 ≈ 0.588; one --fit on the host serves both cells.
    expect(Number(host.style.getPropertyValue('--fit'))).toBeCloseTo(0.588, 2);
  });

  it('pauses transitions only on the cells, so the rest of the group keeps animating', async () => {
    const fixture = TestBed.createComponent(GroupHost);
    await fixture.whenStable();
    const root = fixture.nativeElement as HTMLElement;
    const host = root.querySelector('[appFitRow]') as HTMLElement;
    const cell = root.querySelector('.wide') as HTMLElement;
    stubCell(cell, host, 170);
    const hostMarks = vi.spyOn(host, 'setAttribute');
    const cellMarks = vi.spyOn(cell, 'setAttribute');

    resize();

    expect(hostMarks).not.toHaveBeenCalledWith('data-fit-measuring', '');
    expect(cellMarks).toHaveBeenCalledWith('data-fit-measuring', '');
    expect(cell.hasAttribute('data-fit-measuring')).toBe(false);
  });
});
