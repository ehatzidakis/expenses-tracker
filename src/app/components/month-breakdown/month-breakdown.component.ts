import { CommonModule } from '@angular/common';
import { Component, computed, input } from '@angular/core';
import { Adjustment } from '../../models/adjustments.model';
import { periodDate } from '../../utils/adjustment-period';
import { Expense } from '../../models/expenses.model';
import { SensitiveDirective } from '../../utils/sensitive.directive';

interface MonthSummary {
  name: string;
  spend: number;
  /** Wage minus monthly spend. */
  saved: number;
  /** Saved, plus income one-offs, minus trips starting and expense one-offs ending that month. */
  net: number;
  adjustments: Adjustment[];
  /** The month in progress ("so far"), a later one ("upcoming"), or a finished one. */
  timing: 'finished' | 'current' | 'upcoming';
}

@Component({
  selector: 'app-month-breakdown',
  standalone: true,
  imports: [CommonModule, SensitiveDirective],
  template: `
    <ul class="divide-y divide-ink/10 border-y border-ink/10">
      @for (month of monthSummaries(); track month.name) {
        <li class="py-3">
          <div class="flex items-baseline justify-between gap-3">
            <h3 class="text-[15px] font-medium text-ink">
              {{ month.name }}
              @if (month.timing === 'current') {
                <span class="text-[13px] font-normal text-ink-3">so far</span>
              } @else if (month.timing === 'upcoming') {
                <span class="text-[13px] font-normal text-ink-3">upcoming</span>
              }
            </h3>
            <!-- What the month left in the end: saved, plus income one-offs, minus trips and expenses. -->
            <span
              class="month-net shrink-0 text-[14px] font-medium tabular-nums"
              [class.text-avocado-ink]="month.net >= 0"
              [class.text-cherry]="month.net < 0"
              appSensitive="xs"
            >
              {{ month.net < 0 ? '−' : '' }}€{{ abs(month.net) | number: '1.2-2' }} net
            </span>
          </div>
          <p class="mt-0.5 text-[12px] text-ink-3 tabular-nums" appSensitive="xs">
            Spent €{{ month.spend | number: '1.2-2' }} · Saved
            {{ month.saved < 0 ? '−' : '' }}€{{ abs(month.saved) | number: '1.2-2' }}
          </p>
          @if (month.adjustments.length) {
            <ul class="mt-1.5 space-y-0.5">
              @for (adjustment of month.adjustments; track adjustment.id) {
                <li class="flex items-baseline justify-between gap-2 text-[12px]">
                  <span class="min-w-0 truncate text-ink-2">
                    {{ adjustment.title }}
                    <span class="text-ink-3">· {{ periodDate(adjustment) | date: 'd MMM' }}</span>
                  </span>
                  <!-- Plain cream: only the net above carries colour. -->
                  <span class="shrink-0 tabular-nums text-ink-2" appSensitive="xs">
                    {{ adjustment.adjType ? '+' : '−' }}€{{ adjustment.amount | number: '1.2-2' }}
                  </span>
                </li>
              }
            </ul>
          }
        </li>
      } @empty {
        <li class="py-6 text-[13px] text-ink-3">No months yet.</li>
      }
    </ul>
  `,
})
export class MonthBreakdownComponent {
  abs(value: number): number {
    return Math.abs(value);
  }

  private static readonly monthIndexes: Record<string, number> = {
    January: 0,
    February: 1,
    March: 2,
    April: 3,
    May: 4,
    June: 5,
    July: 6,
    August: 7,
    September: 8,
    October: 9,
    November: 10,
    December: 11,
  };

  readonly months = input<Expense[]>([]);
  readonly adjustments = input<Adjustment[]>([]);

  protected readonly periodDate = periodDate;

  readonly monthSummaries = computed<MonthSummary[]>(() => {
    // Every month is listed, like the totals above it; the month in progress and any later one
    // (recorded early by a future-dated expense) are marked, since their figures aren't final.
    const now = new Date();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
    const currentMonthKey = this.monthKeyFromDate(now);

    return [...this.months()]
      .sort((a, b) => this.monthTimestamp(b.MonthName) - this.monthTimestamp(a.MonthName))
      .map((expense) => {
        const spend = Object.entries(expense).reduce((sum, [key, value]) => {
          return key === 'id' || key === 'MonthName' || key === 'TotalWage'
            ? sum
            : sum + (Number(value) || 0);
        }, 0);
        const adjustments = this.adjustments().filter(
          (adjustment) =>
            this.monthKeyFromDate(periodDate(adjustment)) === this.monthKey(expense.MonthName),
        );
        const saved = (Number(expense.TotalWage) || 0) - spend;
        const net = adjustments.reduce(
          (sum, adjustment) => sum + (adjustment.adjType ? adjustment.amount : -adjustment.amount),
          saved,
        );

        const timing: MonthSummary['timing'] =
          this.monthKey(expense.MonthName) === currentMonthKey
            ? 'current'
            : this.monthTimestamp(expense.MonthName) > startOfMonth
              ? 'upcoming'
              : 'finished';

        return {
          name: expense.MonthName,
          spend,
          saved,
          net,
          adjustments,
          timing,
        };
      });
  });

  private monthTimestamp(monthName: string): number {
    const [month, year] = monthName.split(' ');
    return new Date(Number(year), MonthBreakdownComponent.monthIndexes[month] ?? 0, 1).getTime();
  }

  private monthKey(monthName: string): string {
    return this.monthKeyFromDate(new Date(this.monthTimestamp(monthName)));
  }

  private monthKeyFromDate(date: Date): string {
    return `${date.getFullYear()}-${date.getMonth()}`;
  }
}
