import { DecimalPipe } from '@angular/common';
import { Component, computed, input, signal } from '@angular/core';
import { YearlyBreakdownEntry } from './overview-card.models';
import { SensitiveDirective } from '../../utils/sensitive.directive';

export type { YearlyBreakdownEntry } from './overview-card.models';

/**
 * All time at a glance, in the same shape as the month summary: one wide figure, a side figure,
 * then the plain lines that add up to it. Each year can be opened below.
 */
@Component({
  selector: 'app-overview-card',
  standalone: true,
  imports: [DecimalPipe, SensitiveDirective],
  host: { class: 'block' },
  template: `
    <section
      class="rounded-2xl border border-ink/10 bg-panel px-5 pt-4 pb-2 shadow-[inset_0_1px_0_rgb(241_230_210/0.06)]"
      aria-label="All time summary"
    >
      <!-- Saved leads on this page; stacked because all-time totals don't fit side by side. -->
      <p
        class="type-wide text-[clamp(30px,9vw,40px)] font-bold leading-none tracking-[-0.02em]"
        [class]="totalSaved() >= 0 ? 'text-avocado' : 'text-cherry'"
        appSensitive
      >
        {{ sign(totalSaved()) }}€{{ abs(totalSaved()) | number: '1.2-2' }}
      </p>
      <p class="mt-2 text-[14px] text-ink-2">saved overall</p>

      <p class="mt-3 flex items-baseline gap-2">
        <span class="type-wide text-[18px] font-semibold leading-none text-ink" appSensitive="sm">
          €{{ totalSpend() | number: '1.2-2' }}
        </span>
        <span class="text-[13px] text-ink-3">spent in total</span>
      </p>

      @if (rangeLine(); as range) {
        <p class="mt-3 text-[13px] text-ink-3">{{ range }}</p>
      }

      <dl class="mt-4 divide-y divide-ink/10 border-t border-ink/10 text-[13px]">
        <div class="flex items-baseline justify-between gap-3 py-2.5">
          <dt class="text-ink-2">Spent on monthly expenses</dt>
          <dd class="tabular-nums text-ink" appSensitive="xs">
            €{{ monthlyExpenses() | number: '1.2-2' }}
          </dd>
        </div>
        <div class="flex items-baseline justify-between gap-3 py-2.5">
          <dt class="text-ink-2">Spent on one-offs</dt>
          <dd class="tabular-nums text-ink" appSensitive="xs">
            €{{ oneOffExpenses() | number: '1.2-2' }}
          </dd>
        </div>
        <div class="flex items-baseline justify-between gap-3 py-2.5">
          <dt class="text-ink-2">One-off income</dt>
          <dd class="tabular-nums text-avocado-ink" appSensitive="xs">
            €{{ oneOffBonuses() | number: '1.2-2' }}
          </dd>
        </div>
        <div class="flex items-baseline justify-between gap-3 py-2.5">
          <dt class="text-ink-2">Saved from monthly budget</dt>
          <dd
            class="tabular-nums"
            [class]="monthlySaved() >= 0 ? 'text-avocado-ink' : 'text-cherry'"
            appSensitive="xs"
          >
            {{ sign(monthlySaved()) }}€{{ abs(monthlySaved()) | number: '1.2-2' }}
          </dd>
        </div>
      </dl>

      @if (yearlyBreakdown().length) {
        <button
          type="button"
          class="flex min-h-11 w-full items-center justify-between border-t border-ink/10 text-[13px] text-ink-2 cursor-pointer hover:text-ink"
          [attr.aria-expanded]="expanded()"
          (click)="expanded.update((open) => !open)"
        >
          Review by year
          <svg
            class="size-3.5 text-ink-3 transition-transform duration-200"
            [class.rotate-180]="expanded()"
            viewBox="0 0 20 20"
            fill="currentColor"
            aria-hidden="true"
          >
            <path
              fill-rule="evenodd"
              d="M5.23 7.21a.75.75 0 011.06.02L10 11.17l3.71-3.94a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z"
              clip-rule="evenodd"
            />
          </svg>
        </button>

        @if (expanded()) {
          <table class="mb-3 w-full text-[clamp(11px,3.3vw,13px)] tabular-nums">
            <thead>
              <tr class="text-left text-[12px] text-ink-3">
                <th class="py-1.5 font-normal">Year</th>
                <th class="py-1.5 text-right font-normal">Income</th>
                <th class="py-1.5 text-right font-normal">Spent</th>
                <th class="py-1.5 text-right font-normal">Saved</th>
              </tr>
            </thead>
            <!-- On every row, income − spent = saved. Only saved carries colour. -->
            @for (year of years(); track year.year; let first = $first) {
              <tbody class="border-ink/10" [class.border-t]="!first">
                <tr>
                  <th
                    class="type-wide pt-2.5 pb-1 text-left font-semibold text-ink"
                    scope="rowgroup"
                    colspan="4"
                  >
                    {{ year.year }}
                  </th>
                </tr>
                @for (row of year.rows; track row.label; let last = $last) {
                  <tr [class]="last ? 'font-semibold text-ink' : 'text-ink-2'">
                    <th
                      class="pt-1 text-left"
                      [class]="last ? 'pb-2.5 font-semibold' : 'pb-1 font-normal'"
                      scope="row"
                    >
                      {{ row.label }}
                    </th>
                    <td
                      class="pt-1 text-right"
                      [class]="last ? 'pb-2.5' : 'pb-1'"
                      appSensitive="xs"
                    >
                      €{{ row.income | number: '1.2-2' }}
                    </td>
                    <td
                      class="pt-1 text-right"
                      [class]="last ? 'pb-2.5' : 'pb-1'"
                      appSensitive="xs"
                    >
                      €{{ row.spent | number: '1.2-2' }}
                    </td>
                    <td
                      class="pt-1 text-right"
                      [class]="last ? 'pb-2.5' : 'pb-1'"
                      [class.text-avocado-ink]="row.saved >= 0"
                      [class.text-cherry]="row.saved < 0"
                      appSensitive="xs"
                    >
                      {{ sign(row.saved) }}€{{ abs(row.saved) | number: '1.2-2' }}
                    </td>
                  </tr>
                }
              </tbody>
            }
          </table>
        }
      }
    </section>
  `,
})
export class OverviewCardComponent {
  readonly totalSpend = input.required<number>();
  readonly totalSaved = input(0);
  readonly monthlyExpenses = input(0);
  readonly oneOffExpenses = input(0);
  /** Wage minus category spend, summed over the months. */
  readonly monthlySaved = input(0);
  readonly oneOffBonuses = input(0);
  readonly yearlyBreakdown = input<YearlyBreakdownEntry[]>([]);
  readonly dateRangeInfo = input<{ count: number; first: string; last: string } | null>(null);

  readonly expanded = signal(false);

  readonly rangeLine = computed(() => {
    const info = this.dateRangeInfo();
    if (!info) return '';
    const months = `${info.count} month${info.count === 1 ? '' : 's'}`;
    return info.first === info.last
      ? `${months} · ${info.first}`
      : `${months} · ${info.first} – ${info.last}`;
  });

  readonly years = computed(() =>
    this.yearlyBreakdown().map((y) => {
      const wage = y.monthlySaved + y.monthlyExpenses;
      return {
        year: y.year,
        rows: [
          this.row('Monthly', wage, y.monthlyExpenses),
          this.row('One-offs', y.oneOffBonuses, y.oneOffExpenses),
          this.row('Total', wage + y.oneOffBonuses, y.monthlyExpenses + y.oneOffExpenses),
        ],
      };
    }),
  );

  private row(label: string, income: number, spent: number) {
    return { label, income, spent, saved: income - spent };
  }

  sign(value: number): string {
    return value < 0 ? '−' : '';
  }

  abs(value: number): number {
    return Math.abs(value);
  }
}
