import { DecimalPipe } from '@angular/common';
import { Component, input } from '@angular/core';
import { FitRowDirective } from '../../utils/fit-row.directive';
import { SensitiveDirective } from '../../utils/sensitive.directive';

/** One category's typical month: its average against today's budget. */
export interface TypicalRow {
  name: string;
  label: string;
  emoji: string;
  average: number;
  budget: number | null;
}

/**
 * Overview › Trends: each category's typical month, two to a row, largest first. The figures of
 * every cell shrink together to fit the narrowest cell, so the grid stays even.
 */
@Component({
  selector: 'app-typical-month-grid',
  standalone: true,
  imports: [DecimalPipe, FitRowDirective, SensitiveDirective],
  host: { class: 'block' },
  template: `
    <ul
      class="grid grid-cols-2 gap-x-4 border-t border-ink/10"
      appFitRow
      fitCells="[data-fit-cell]"
    >
      @for (row of rows(); track row.name) {
        <li class="min-w-0 border-b border-ink/10 py-2.5">
          <div class="flex min-w-0 items-baseline gap-2">
            <span class="w-5 shrink-0 text-[13px] opacity-60 grayscale-[40%]" aria-hidden="true">{{
              row.emoji
            }}</span>
            <span data-label class="truncate text-[15px] font-medium text-ink">{{
              row.label
            }}</span>
          </div>
          <p
            data-fit-cell
            class="ml-7 mt-0.5 overflow-hidden whitespace-nowrap text-[length:calc(13px*var(--fit,1))] tabular-nums text-ink"
            appSensitive="xs"
          >
            €{{ row.average | number: '1.2-2' }}
            @if (row.budget !== null) {
              <span class="text-ink-3">/ {{ euros(row.budget) }}</span>
            }
          </p>
        </li>
      }
    </ul>
    @if (unused()) {
      <p class="py-3 text-[13px] text-ink-3">Nothing spent · {{ unused() }}</p>
    }
  `,
})
export class TypicalMonthGridComponent {
  private readonly decimal = new DecimalPipe('en-US');

  readonly rows = input.required<TypicalRow[]>();
  /** Categories with nothing spent in range, as one comma-separated line. */
  readonly unused = input('');

  /** A budget keeps its cents only when it has some. */
  euros(value: number): string {
    return `€${this.decimal.transform(value, Number.isInteger(value) ? '1.0-0' : '1.2-2')}`;
  }
}
