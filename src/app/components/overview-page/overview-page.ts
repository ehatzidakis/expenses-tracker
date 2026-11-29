import { DecimalPipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { ExpenseStateService, getCategoryMeta } from '../../services/expense-state.service';
import { BudgetSettingsService } from '../../services/budget-settings.service';
import {
  ChartRange,
  averageMonth,
  categoryAverages,
  categorySwings,
  finished,
  inRange,
  monthTotals,
} from '../../utils/chart-data';
import { categoryLabel } from '../../utils/period-pace';
import { SEGMENT_BASE, SEGMENT_FRAME, SEGMENT_OFF, SEGMENT_ON } from '../../utils/pill-styles';
import { SensitiveDirective } from '../../utils/sensitive.directive';
import { MonthChartComponent } from './month-chart';
import { CategorySwingsComponent } from './category-swings';
import { UtilitySumComponent } from '../utility-sum-component/utility-sum-component';
import { CategoryAverageComponent } from '../category-average/category-average';
import { AllTimeViewComponent } from '../all-time-view/all-time-view';

const RANGES: ReadonlyArray<{ id: ChartRange; label: string }> = [
  { id: 'all', label: 'All' },
  { id: '6m', label: '6M' },
  { id: '12m', label: '12M' },
];

type ChartView = 'spent' | 'saved' | 'swings';

/** One chart at a time: what was spent, what was kept, and how steady each category is. */
const VIEWS: ReadonlyArray<{ id: ChartView; label: string }> = [
  { id: 'spent', label: 'Spending' },
  { id: 'saved', label: 'Saving' },
  { id: 'swings', label: 'Swings' },
];

export type OverviewSection = 'alltime' | 'costs' | 'trends';

/** The three ways of looking across periods, one at a time. */
const SECTIONS: ReadonlyArray<{ id: OverviewSection; label: string }> = [
  { id: 'alltime', label: 'All time' },
  { id: 'costs', label: 'Typical costs' },
  { id: 'trends', label: 'Trends' },
];

/** Inner tabs: plain labels over a hairline, the active one ember ink with a 2px ember rule. */
const TAB_BASE =
  'relative min-h-11 px-1 text-[13px] font-medium transition-colors duration-150 cursor-pointer';
const TAB_ON =
  'text-ember-ink after:absolute after:inset-x-2 after:-bottom-px after:h-0.5 after:rounded-full after:bg-ember';
const TAB_OFF = 'text-ink-3 hover:text-ink';

/**
 * The Overview tab: everything that looks across periods. All time (the default) and Typical
 * costs cover every month on record; Trends has its own range switch for the average month, the
 * month-by-month charts and each category's typical month.
 */
@Component({
  selector: 'app-overview-page',
  standalone: true,
  imports: [
    DecimalPipe,
    SensitiveDirective,
    MonthChartComponent,
    CategorySwingsComponent,
    UtilitySumComponent,
    CategoryAverageComponent,
    AllTimeViewComponent,
  ],
  host: { class: 'flex flex-col gap-6' },
  template: `
    <div role="tablist" aria-label="Overview" class="grid grid-cols-3 border-b border-ink/10">
      @for (option of sections; track option.id) {
        <button
          type="button"
          role="tab"
          [id]="'overview-tab-' + option.id"
          [attr.aria-selected]="section() === option.id"
          [attr.aria-controls]="'overview-panel-' + option.id"
          [class]="tab(section() === option.id)"
          (click)="section.set(option.id)"
        >
          {{ option.label }}
        </button>
      }
    </div>

    @if (section() === 'alltime') {
      <div
        role="tabpanel"
        id="overview-panel-alltime"
        aria-labelledby="overview-tab-alltime"
        class="flex flex-col gap-6"
      >
        <app-all-time-view />
      </div>
    } @else if (section() === 'costs') {
      <div
        role="tabpanel"
        id="overview-panel-costs"
        aria-labelledby="overview-tab-costs"
        class="flex flex-col gap-6"
      >
        <app-utility-sum />
        <app-category-average />
      </div>
    } @else {
      <div
        role="tabpanel"
        id="overview-panel-trends"
        aria-labelledby="overview-tab-trends"
        class="flex flex-col gap-6"
      >
        <div role="group" aria-label="Range" [class]="frame + ' grid-cols-3'">
          @for (option of ranges; track option.id) {
            <button
              type="button"
              [class]="segment(range() === option.id)"
              [attr.aria-pressed]="range() === option.id"
              (click)="range.set(option.id)"
            >
              {{ option.label }}
            </button>
          }
        </div>

        @if (average().count > 0) {
          <div class="flex flex-col gap-3">
            <div class="flex flex-wrap items-start justify-between gap-x-4 gap-y-3 pt-1">
              <div class="min-w-0">
                <p
                  class="type-wide text-[clamp(30px,9vw,40px)] font-bold leading-none tracking-[-0.02em] text-ink"
                  appSensitive
                >
                  €{{ average().spent | number: '1.2-2' }}
                </p>
                <p class="mt-2 text-[14px] text-ink-2">spent in an average month</p>
              </div>
              <div class="ml-auto shrink-0 pt-1 text-right">
                <p
                  class="type-wide text-[18px] font-semibold leading-none"
                  [class]="average().saved >= 0 ? 'text-avocado' : 'text-cherry'"
                  appSensitive="sm"
                >
                  {{ average().saved < 0 ? '−' : '' }}€{{ abs(average().saved) | number: '1.2-2' }}
                </p>
                <p class="mt-1.5 text-[12px] text-ink-3">saved</p>
              </div>
            </div>
            <p class="text-[12px] text-ink-3">
              Average of {{ average().count }} finished
              {{ average().count === 1 ? 'month' : 'months' }}
            </p>
          </div>
        }

        @if (state.expensesQuery.isPending()) {
          <div class="flex animate-pulse flex-col gap-5" aria-label="Loading trends">
            <div class="h-64 rounded-xl bg-panel"></div>
            <div class="h-80 rounded-xl bg-panel/60"></div>
          </div>
        } @else if (state.expensesQuery.isError()) {
          <div role="alert" class="flex flex-col items-start gap-3 border-y border-ink/10 py-6">
            <p class="text-[15px] text-ink">Couldn't load your months.</p>
            <p class="text-[13px] text-ink-3">Check your connection and try again.</p>
            <button
              type="button"
              class="min-h-11 rounded-xl border border-edge px-4 text-[13px] font-medium text-ink-2 hover:border-ink-4 hover:text-ink cursor-pointer"
              (click)="state.expensesQuery.refetch()"
            >
              Try again
            </button>
          </div>
        } @else if (months().length === 0) {
          <p class="border-y border-ink/10 py-6 text-[14px] text-ink-3">
            No months yet. Charts appear once you have logged a month.
          </p>
        } @else {
          <div class="flex flex-col gap-3">
            <div role="group" aria-label="Chart" [class]="frame + ' grid-cols-3'">
              @for (option of views; track option.id) {
                <button
                  type="button"
                  [class]="segment(view() === option.id)"
                  [attr.aria-pressed]="view() === option.id"
                  (click)="view.set(option.id)"
                >
                  {{ option.label }}
                </button>
              }
            </div>

            @if (view() === 'swings') {
              <p class="text-[13px] text-ink-3">
                How much each category moves from month to month: its typical swing as a share of
                its average. Lower is steadier.
              </p>
              <app-category-swings [swings]="swings()" />
            } @else if (view() === 'saved') {
              @if (selected(); as m) {
                <div class="flex items-baseline justify-between gap-3" aria-live="polite">
                  <p class="text-[15px] font-medium text-ink">
                    {{ m.monthName }}
                    @if (m.current) {
                      <span class="text-[13px] font-normal text-ink-3">so far</span>
                    }
                  </p>
                  <p
                    class="text-right text-[13px]"
                    [class]="m.saved >= 0 ? 'text-avocado' : 'font-semibold text-cherry'"
                    appSensitive="xs"
                  >
                    €{{ abs(m.saved) | number: '1.2-2' }}
                    {{ m.saved >= 0 ? 'kept' : 'over the wage' }}
                  </p>
                </div>
                <p class="-mt-2 text-[13px] text-ink-3" appSensitive="xs">
                  Wage €{{ m.wage | number: '1.2-2' }} · spent €{{ m.spent | number: '1.2-2' }}
                </p>
              }

              <app-month-chart
                mode="saved"
                [months]="months()"
                [selectedId]="selected()?.id ?? null"
                (select)="selectedId.set($event)"
              />

              @if (keptTotal(); as total) {
                <p class="text-[13px] text-ink-3" appSensitive="xs">
                  <span [class]="total.saved >= 0 ? 'text-avocado' : 'font-semibold text-cherry'"
                    >{{ total.saved < 0 ? '−' : '' }}€{{ abs(total.saved) | number: '1.2-2' }}</span
                  >
                  kept over {{ total.count }} finished {{ total.count === 1 ? 'month' : 'months' }}
                </p>
              }
            } @else {
              @if (selected(); as m) {
                <div class="flex items-baseline justify-between gap-3" aria-live="polite">
                  <p class="text-[15px] font-medium text-ink">
                    {{ m.monthName }}
                    @if (m.current) {
                      <span class="text-[13px] font-normal text-ink-3">so far</span>
                    }
                  </p>
                  <p class="text-right text-[13px] text-ink-2" appSensitive="xs">
                    €{{ m.spent | number: '1.2-2' }}
                    <span class="text-ink-3">of €{{ m.budget | number: '1.0-0' }}</span>
                  </p>
                </div>
                <p class="-mt-2 text-[13px]" appSensitive="xs">
                  @if (m.current && m.budget > 0 && m.spent <= m.budget + 0.005) {
                    <span class="text-ink-3"
                      >€{{ m.budget - m.spent | number: '1.2-2' }} left to spend</span
                    >
                  } @else if (m.budget > 0 && m.spent > m.budget + 0.005) {
                    <span class="font-semibold text-cherry"
                      >€{{ m.spent - m.budget | number: '1.2-2' }} over budget</span
                    >
                  } @else if (m.budget > 0) {
                    <span class="text-ink-3"
                      >€{{ m.budget - m.spent | number: '1.2-2' }} under budget</span
                    >
                  }
                  <span class="text-ink-3"> · </span>
                  <span [class]="m.saved >= 0 ? 'text-avocado' : 'text-cherry'"
                    >{{ m.saved < 0 ? '−' : '' }}€{{ abs(m.saved) | number: '1.2-2' }} saved</span
                  >
                </p>
              }

              <app-month-chart
                mode="spent"
                [months]="months()"
                [selectedId]="selected()?.id ?? null"
                (select)="selectedId.set($event)"
              />
            }
          </div>

          <div class="flex flex-col gap-2">
            <p class="text-[12px] text-ink-3">Each category's monthly average against its budget</p>

            @if (typical().length === 0) {
              <p class="border-t border-ink/10 py-4 text-[13px] text-ink-3">
                Averages appear once a month in this range has finished.
              </p>
            } @else {
              <ul class="divide-y divide-ink/10 border-t border-ink/10">
                @for (row of typical(); track row.name) {
                  <li class="py-2.5">
                    <div class="flex items-baseline justify-between gap-3">
                      <span class="flex min-w-0 items-baseline gap-2">
                        <span
                          class="w-5 shrink-0 text-[13px] opacity-60 grayscale-[40%]"
                          aria-hidden="true"
                          >{{ row.emoji }}</span
                        >
                        <span class="truncate text-[15px] font-medium text-ink">{{
                          row.label
                        }}</span>
                      </span>
                      <span class="shrink-0 text-[13px] tabular-nums text-ink" appSensitive="xs">
                        €{{ row.average | number: '1.2-2' }}
                        @if (row.budget !== null) {
                          <span class="text-ink-3">/ €{{ row.budget | number: '1.0-0' }}</span>
                        }
                      </span>
                    </div>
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
                      <p class="ml-7 mt-1 text-[12px] font-semibold text-cherry" appSensitive="xs">
                        €{{ row.average - row.budget! | number: '1.2-2' }} over budget on average
                      </p>
                    }
                  </li>
                }
              </ul>
              @if (unused().length) {
                <p class="border-t border-ink/10 py-3 text-[13px] text-ink-3">
                  Nothing spent · {{ unused() }}
                </p>
              }
            }
          </div>
        }
      </div>
    }
  `,
})
export class OverviewPageComponent {
  readonly state = inject(ExpenseStateService);
  private readonly budgets = inject(BudgetSettingsService);

  protected readonly ranges = RANGES;
  protected readonly frame = SEGMENT_FRAME;

  protected readonly views = VIEWS;
  protected readonly sections = SECTIONS;

  readonly section = signal<OverviewSection>('alltime');
  readonly range = signal<ChartRange>('all');
  readonly view = signal<ChartView>('spent');
  readonly selectedId = signal<string | null>(null);

  private readonly budgetFor = (name: string, monthName?: string) =>
    this.budgets.getCategoryBudget(name, monthName);

  private readonly allMonths = computed(() =>
    monthTotals(this.state.expensesQuery.data() ?? [], this.budgetFor),
  );

  readonly months = computed(() => inRange(this.allMonths(), this.range()));
  readonly average = computed(() => averageMonth(this.months()));

  /** The tapped month, or the newest one in range. */
  readonly selected = computed(() => {
    const months = this.months();
    return months.find((m) => m.id === this.selectedId()) ?? months[months.length - 1] ?? null;
  });

  private readonly averages = computed(() =>
    categoryAverages(this.state.expensesQuery.data() ?? [], this.months(), this.budgetFor),
  );

  /** Ranked rows on one shared € scale, so bar lengths compare across categories. */
  readonly typical = computed(() => {
    const rows = this.averages().filter((row) => row.average > 0.005);
    const peak = Math.max(1, ...rows.flatMap((row) => [row.average, row.budget ?? 0]));
    return rows.map((row) => ({
      name: row.name,
      label: categoryLabel(row.name),
      emoji: getCategoryMeta(row.name).emoji,
      average: row.average,
      budget: row.budget,
      over: row.budget !== null && row.average > row.budget + 0.005,
      barPct: (row.average / peak) * 100,
      budgetPct: row.budget !== null ? (row.budget / peak) * 100 : null,
    }));
  });

  readonly swings = computed(() =>
    categorySwings(this.state.expensesQuery.data() ?? [], this.months()),
  );

  /** Wage minus spending summed over the finished months in range. */
  readonly keptTotal = computed(() => {
    const done = finished(this.months());
    if (!done.length) return null;
    return { saved: done.reduce((sum, m) => sum + m.saved, 0), count: done.length };
  });

  readonly unused = computed(() =>
    this.averages()
      .filter((row) => row.average <= 0.005)
      .map((row) => categoryLabel(row.name))
      .join(', '),
  );

  segment(active: boolean): string {
    return `${SEGMENT_BASE} ${active ? SEGMENT_ON : SEGMENT_OFF}`;
  }

  tab(active: boolean): string {
    return `${TAB_BASE} ${active ? TAB_ON : TAB_OFF}`;
  }

  abs(value: number): number {
    return Math.abs(value);
  }
}
