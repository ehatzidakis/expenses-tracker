import { DecimalPipe } from '@angular/common';
import { Component, input } from '@angular/core';
import { FitRowDirective } from '../../utils/fit-row.directive';
import { SensitiveDirective } from '../../utils/sensitive.directive';

/** One category's typical month: its whole-euro average against today's budget. */
export interface TypicalRow {
  name: string;
  label: string;
  emoji: string;
  average: number;
  budget: number | null;
  over: boolean;
  /** Bar length and budget tick on the shared € scale, 0–100. */
  barPct: number;
  budgetPct: number | null;
}

/**
 * Overview › Trends: each category's typical month, two to a row, largest first. The figures of
 * every cell shrink together to fit the narrowest cell, so the grid stays even.
 */
@Component({
  selector: 'app-typical-month-grid',
  standalone: true,
  imports: [FitRowDirective, SensitiveDirective],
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
            {{ averageText(row.average) }}
            @if (row.budget !== null) {
              <span class="text-ink-3">/ {{ euros(row.budget) }}</span>
            }
          </p>
          <div class="relative ml-7 mt-1.5 h-3" aria-hidden="true">
            <div class="absolute inset-x-0 top-1 h-1 rounded-full bg-ink/[0.07]"></div>
            <div
              class="absolute left-0 top-1 h-1 rounded-full transition-[width] duration-500 ease-[cubic-bezier(0.16,1,0.3,1)]"
              [class]="row.over ? 'bg-cherry-fill' : 'bg-ember'"
              [style.width.%]="row.barPct"
            ></div>
            @if (row.budgetPct !== null) {
              <div
                class="absolute top-0 h-3 w-[2px] -translate-x-1/2 rounded-full bg-ink shadow-[0_0_0_2px_var(--color-ground)] transition-[left] duration-500 ease-[cubic-bezier(0.16,1,0.3,1)]"
                [style.left.%]="row.budgetPct"
              ></div>
            }
          </div>
          @if (row.over) {
            <p data-over class="ml-7 mt-1 text-[12px] font-semibold text-cherry" appSensitive="xs">
              {{ euros(row.average - row.budget!) }} over
            </p>
          }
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

  /** Rows are only categories with spending, so a whole-euro 0 means under half a euro. */
  averageText(average: number): string {
    return average === 0 ? '<€1' : this.euros(average);
  }

  /** Whole euros; a budget keeps its cents only when it has some. */
  euros(value: number): string {
    return `€${this.decimal.transform(value, Number.isInteger(value) ? '1.0-0' : '1.2-2')}`;
  }
}
