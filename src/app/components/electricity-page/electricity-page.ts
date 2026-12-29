import { DecimalPipe } from '@angular/common';
import { Component, computed, inject, output, signal } from '@angular/core';
import { ElectricityBill } from '../../models/electricity.model';
import { ElectricityService } from '../../services/electricity.service';
import {
  billViews,
  byProgram,
  byYear,
  dateRange,
  lastTwelveMonths,
  monthlyAverages,
  programName,
  providerColors,
} from '../../utils/electricity';
import {
  BUTTON_SECONDARY,
  CHEVRON_LEFT_PATH,
  SEGMENT_BASE,
  SEGMENT_FRAME,
  SEGMENT_OFF,
  SEGMENT_ON,
} from '../../utils/pill-styles';
import { PagedEntriesListComponent } from '../paged-entries-list/paged-entries-list';
import { SheetComponent } from '../sheet/sheet';
import { ElectricityBillFormComponent } from './electricity-bill-form';
import { ElectricityChartComponent, ElectricityChartMode } from './electricity-chart';

const MODES: ReadonlyArray<{ id: ElectricityChartMode; label: string }> = [
  { id: 'kwh', label: 'kWh' },
  { id: 'cost', label: 'Cost' },
  { id: 'price', label: '€/kWh' },
];

type Breakdown = 'month' | 'year' | 'program';
const BREAKDOWNS: ReadonlyArray<{ id: Breakdown; label: string }> = [
  { id: 'month', label: 'By month' },
  { id: 'year', label: 'By year' },
  { id: 'program', label: 'By program' },
];

/** Bills listed before "Show all": about a year. */
const FIRST_BILLS = 12;

/** A change against the year before, in whole percent; null when there is nothing to compare. */
function change(now: number | null, before: number | null | undefined): number | null {
  return now === null || !before ? null : Math.round((now / before - 1) * 100);
}

/**
 * The household's electricity: use per day, what it costs per kWh, and every bill. Opened from
 * Overview › Typical costs › Energy. None of it touches the months, budgets or averages.
 */
@Component({
  selector: 'app-electricity-page',
  standalone: true,
  imports: [
    DecimalPipe,
    ElectricityBillFormComponent,
    ElectricityChartComponent,
    PagedEntriesListComponent,
    SheetComponent,
  ],
  host: { class: 'flex flex-col gap-6' },
  template: `
    <header class="flex flex-col gap-1">
      <div class="flex items-center justify-between gap-3">
        <button
          type="button"
          class="-ml-2 flex min-h-11 items-center gap-1 px-2 text-[14px] font-medium text-ink-2 transition-colors hover:text-ink cursor-pointer"
          (click)="back.emit()"
        >
          <svg class="size-4" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
            <path fill-rule="evenodd" clip-rule="evenodd" [attr.d]="chevronLeft" />
          </svg>
          Typical costs
        </button>
        @if (query.data()) {
          <button type="button" [class]="secondary" (click)="editing.set({ bill: null })">Add bill</button>
        }
      </div>
      <h2 class="type-wide text-[20px] font-semibold text-ink">Electricity</h2>
      <p class="text-[12px] text-ink-3">
        The whole household's bills. They don't count towards any month or budget.
        @if (testCopy) {
          <span class="mt-1 block font-semibold text-ember-ink">
            Test copy: changes stay in this browser.
          </span>
        }
      </p>
    </header>

    @if (!query.data() && query.isError()) {
      <div role="alert" class="flex items-center justify-between gap-3 border-y border-ink/10 py-3">
        <p class="text-[13px] text-cherry">Couldn't load your electricity bills.</p>
        <button type="button" [class]="secondary + ' shrink-0'" (click)="query.refetch()">Try again</button>
      </div>
    } @else if (!query.data()) {
      <div class="flex animate-pulse flex-col gap-5" aria-label="Loading your electricity bills">
        <div class="h-16 rounded-xl bg-panel/60"></div>
        <div class="h-64 rounded-xl bg-panel"></div>
        <div class="h-40 rounded-xl bg-panel/60"></div>
      </div>
    } @else if (!bills().length) {
      <p class="border-y border-ink/10 py-6 text-[14px] text-ink-3">
        No bills yet. Add one to see your use and what each kWh costs.
      </p>
    } @else {
      @if (year(); as y) {
        <section aria-label="Last 12 months" class="grid grid-cols-2 gap-4 max-[380px]:grid-cols-[2fr_3fr]">
          <div>
            <p class="type-wide text-[30px] font-bold leading-none tracking-[-0.02em] text-ink">
              {{ y.now.perDay | number: '1.1-1' }}
            </p>
            <p class="mt-2 text-[14px] text-ink-2">kWh a day</p>
            @if (useChange(); as c) {
              <p class="mt-0.5 text-[12px]" [class]="c > 0 ? 'text-cherry' : 'text-avocado'">
                {{ percent(c) }} than the year before
              </p>
            }
          </div>
          <div class="year-price">
            @if (price(); as p) {
              <div class="flex items-center">
                <p class="type-wide text-[30px] font-bold leading-none tracking-[-0.02em] text-ink">
                  €{{ p.value | number: '1.3-3' }}
                </p>
                @if (p.canSwap) {
                  <!-- The negative margins keep the 44px target from pushing the figures apart. -->
                  <button
                    type="button"
                    class="price-swap -my-2 -mr-3.5 -ml-0.5 flex size-11 shrink-0 items-center justify-center text-ink-2 transition-colors hover:text-ink cursor-pointer"
                    [attr.aria-label]="p.whole ? 'Show power only per kWh' : 'Show the whole bill per kWh'"
                    (click)="wholeBill.set(!p.whole)"
                  >
                    <!-- Half a turn lands the icon on itself, so it only moves when pressed. -->
                    <svg
                      class="h-6 w-4 transition-transform duration-200 motion-reduce:transition-none"
                      [class.rotate-180]="p.whole"
                      viewBox="0 0 16 24"
                      aria-hidden="true"
                    >
                      @for (turn of [0, 180]; track turn) {
                        <g [attr.transform]="'rotate(' + turn + ' 8 12)'">
                          <path
                            d="M11.8 5A5 5 0 0 1 13 8v8a5 5 0 0 1-4 4.9"
                            fill="none"
                            stroke="currentColor"
                            stroke-width="2"
                          />
                          <path d="M9.6 18v6l-4-3z" fill="currentColor" />
                        </g>
                      }
                    </svg>
                  </button>
                }
              </div>
              <p class="mt-2 text-[14px] text-ink-2">per kWh, {{ p.whole ? 'whole bill' : 'power only' }}</p>
              @if (p.change; as c) {
                <p class="mt-0.5 text-[12px]" [class]="c > 0 ? 'text-cherry' : 'text-avocado'">
                  {{ percent(c) }} than the year before
                </p>
              }
            }
          </div>
          <p class="col-span-2 -mt-2 text-[12px] text-ink-3">
            @if (y.now.days >= 365) {
              Last 12 months
            } @else {
              From {{ y.now.days }} days of bills in the last 12 months
            }
          </p>
        </section>
      }

      <section aria-label="Bill by bill" class="flex flex-col gap-3">
        <div role="group" aria-label="Chart" [class]="frame + ' grid-cols-3'">
          @for (option of modes; track option.id) {
            <button
              type="button"
              [class]="segment(mode() === option.id)"
              [attr.aria-pressed]="mode() === option.id"
              (click)="mode.set(option.id)"
            >
              {{ option.label }}
            </button>
          }
        </div>

        @if (selected(); as bill) {
          <div class="bill-readout" aria-live="polite">
            <div class="flex items-baseline justify-between gap-3">
              <p class="text-[15px] font-medium text-ink">{{ range(bill.from, bill.to) }}</p>
              <p class="shrink-0 text-[13px] text-ink-2">{{ bill.kwh | number: '1.0-0' }} kWh</p>
            </div>
            <p class="mt-0.5 text-[13px] text-ink-3">
              {{ name(bill) }} · {{ bill.days }} days · {{ bill.perDay | number: '1.1-1' }} kWh a day
            </p>
            <p class="mt-0.5 text-[13px] text-ink-3">
              {{ bill.totalCost === null ? 'Whole bill unknown' : '€' + (bill.totalCost | number: '1.2-2') + ' bill' }}
              ·
              {{ bill.powerCost === null ? 'power unknown' : '€' + (bill.powerCost | number: '1.2-2') + ' power' }}
              @if (price()?.whole) {
                @if (bill.allInPrice !== null) {
                  · €{{ bill.allInPrice | number: '1.3-3' }} per kWh, whole bill
                }
              } @else if (bill.powerPrice !== null) {
                · €{{ bill.powerPrice | number: '1.3-3' }} per kWh
              }
            </p>
          </div>
        }

        <app-electricity-chart
          [bills]="bills()"
          [mode]="mode()"
          [wholeBill]="price()?.whole ?? false"
          [selectedId]="selected()?.id ?? null"
          (select)="selectedId.set($event)"
        />
      </section>

      <section aria-label="Averages and totals" class="flex flex-col gap-3">
        <div
          role="group"
          aria-label="Break down"
          [class]="frame + (breakdowns().length === 3 ? ' grid-cols-3' : ' grid-cols-2')"
        >
          @for (option of breakdowns(); track option.id) {
            <button
              type="button"
              [class]="segment(shownBreakdown() === option.id)"
              [attr.aria-pressed]="shownBreakdown() === option.id"
              (click)="breakdown.set(option.id)"
            >
              {{ option.label }}
            </button>
          }
        </div>

        @switch (shownBreakdown()) {
          @case ('month') {
            @if (averages(); as avg) {
              <div class="border-t border-ink/10">
                <div
                  class="average-month flex min-h-14 items-center justify-between gap-3 border-b border-ink/10 py-2.5"
                >
                  <div class="min-w-0">
                    <p class="text-[15px] font-medium text-ink">Average month</p>
                    <p class="text-[12px] text-ink-3">
                      {{ avg.overall.count }} full {{ avg.overall.count === 1 ? 'month' : 'months' }} since June 2024
                    </p>
                  </div>
                  <div class="shrink-0 text-right">
                    <p class="text-[13px] text-ink">
                      {{ avg.overall.kwh | number: '1.0-0' }} kWh
                      @if (avg.overall.cost !== null) {
                        · €{{ avg.overall.cost | number: '1.2-2' }}
                      }
                    </p>
                    @if (avg.overall.allInPrice !== null) {
                      <p class="text-[12px] text-ink-3">€{{ avg.overall.allInPrice | number: '1.3-3' }} per kWh</p>
                    }
                  </div>
                </div>
                <ul class="grid grid-cols-2 gap-x-4">
                  @for (m of avg.months; track m.month) {
                    <li class="month-average min-w-0 border-b border-ink/10 py-2.5">
                      <p class="flex items-baseline justify-between gap-2">
                        <span class="text-[15px] font-medium text-ink">{{ monthName(m.month) }}</span>
                        <span class="shrink-0 text-[12px] text-ink-3">
                          {{ m.count }} {{ m.count === 1 ? 'year' : 'years' }}
                        </span>
                      </p>
                      <p class="mt-0.5 text-[13px] text-ink">
                        {{ m.kwh | number: '1.0-0' }} kWh
                        @if (m.cost !== null) {
                          <span class="text-ink-2">· €{{ m.cost | number: '1.2-2' }}</span>
                        }
                      </p>
                    </li>
                  }
                </ul>
              </div>
              <p class="text-[12px] text-ink-3">Costs are for the whole bill.</p>
            }
          }
          @case ('year') {
            <ul class="divide-y divide-ink/10 border-y border-ink/10">
              @for (y of years(); track y.year) {
                <li class="year-row flex min-h-14 items-center justify-between gap-3 py-2.5">
                  <div class="min-w-0">
                    <p class="text-[15px] font-medium text-ink">{{ y.year }}</p>
                    <p class="text-[12px] text-ink-3">
                      @if (y.complete) {
                        Whole year
                      } @else {
                        {{ y.days }} days, {{ shortRange(y.from, y.to) }}
                      }
                    </p>
                  </div>
                  <div class="shrink-0 text-right">
                    <p class="text-[13px] text-ink">{{ y.kwh | number: '1.0-0' }} kWh</p>
                    <p class="text-[12px] text-ink-3">
                      {{ y.perDay | number: '1.1-1' }} a day
                      @if (y.totalCost !== null) {
                        · €{{ y.totalCost | number: '1.0-0' }}
                        @if (y.totalDays < y.days) {
                          for {{ y.totalDays }} of {{ y.days }} days
                        }
                      }
                    </p>
                  </div>
                </li>
              }
            </ul>
          }
          @case ('program') {
            <ul class="divide-y divide-ink/10 border-y border-ink/10">
              @for (p of programs(); track name(p)) {
                <li class="program-row flex flex-col gap-2 py-3">
                  <div>
                    <p class="flex items-center gap-2 text-[15px] font-medium text-ink">
                      <span
                        class="size-2.5 shrink-0 rounded-[2px]"
                        [style.background]="colors().get(p.provider)"
                        aria-hidden="true"
                      ></span>
                      {{ name(p) }}
                    </p>
                    <p class="ml-[18px] text-[12px] text-ink-3">
                      {{ range(p.from, p.to) }} · {{ p.count }} {{ p.count === 1 ? 'bill' : 'bills' }}
                    </p>
                  </div>
                  <dl class="ml-[18px] grid grid-cols-3 gap-3">
                    <div class="flex flex-col-reverse">
                      <dt class="text-[12px] text-ink-3">power / kWh</dt>
                      <dd class="text-[13px] text-ink">
                        {{ p.powerPrice === null ? '–' : '€' + (p.powerPrice | number: '1.3-3') }}
                      </dd>
                    </div>
                    <div class="flex flex-col-reverse">
                      <dt class="text-[12px] text-ink-3">whole bill / kWh</dt>
                      <dd class="text-[13px] text-ink">
                        {{ p.allInPrice === null ? '–' : '€' + (p.allInPrice | number: '1.3-3') }}
                      </dd>
                    </div>
                    <div class="flex flex-col-reverse">
                      <dt class="text-[12px] text-ink-3">kWh a day</dt>
                      <dd class="text-[13px] text-ink">{{ p.perDay | number: '1.1-1' }}</dd>
                    </div>
                  </dl>
                  @if (p.powerPrice !== null && p.powerDays < p.days) {
                    <p class="ml-[18px] text-[12px] text-ink-3">
                      Power price from {{ p.powerDays | number }} of {{ p.days | number }} days
                    </p>
                  }
                  @if (p.allInPrice !== null && p.totalDays < p.days) {
                    <p class="ml-[18px] text-[12px] text-ink-3">
                      Whole-bill price from {{ p.totalDays | number }} of {{ p.days | number }} days
                    </p>
                  }
                </li>
              }
            </ul>
          }
        }
      </section>
    }

    <div class="divide-y divide-ink/10 border-y border-ink/10">
      @if (bills().length) {
        <section>
          <button
            type="button"
            class="flex min-h-12 w-full items-center justify-between gap-3 text-left cursor-pointer"
            [attr.aria-expanded]="billsOpen()"
            (click)="billsOpen.set(!billsOpen())"
          >
            <span class="text-[14px] font-medium text-ink-2">Bills</span>
            <span class="flex items-center gap-2 text-[12px] text-ink-3">
              {{ bills().length }} {{ bills().length === 1 ? 'bill' : 'bills' }}
              <svg
                class="size-4 -rotate-90 transition-transform duration-200"
                [class.rotate-90]="billsOpen()"
                viewBox="0 0 20 20"
                fill="currentColor"
                aria-hidden="true"
              >
                <path fill-rule="evenodd" clip-rule="evenodd" [attr.d]="chevronLeft" />
              </svg>
            </span>
          </button>
          @if (billsOpen()) {
            <div class="flex flex-col gap-2 pb-3">
              <ul class="divide-y divide-ink/10 border-t border-ink/10">
                @for (bill of listed(); track bill.id) {
                  <li>
                    <button
                      type="button"
                      class="bill-row flex min-h-14 w-full items-center justify-between gap-3 py-2.5 text-left cursor-pointer"
                      (click)="editing.set({ bill })"
                    >
                      <span class="min-w-0">
                        <span class="block text-[14px] text-ink">{{ range(bill.from, bill.to) }}</span>
                        <span class="block truncate text-[12px] text-ink-3">
                          {{ bill.days }} days · {{ name(bill) }}
                        </span>
                      </span>
                      <span class="shrink-0 text-right">
                        <span class="block text-[13px] text-ink">{{ bill.kwh | number: '1.0-0' }} kWh</span>
                        <span class="block text-[12px] text-ink-3">
                          {{ bill.powerCost === null ? '–' : '€' + (bill.powerCost | number: '1.2-2') }}
                          /
                          {{ bill.totalCost === null ? '–' : '€' + (bill.totalCost | number: '1.2-2') }}
                        </span>
                      </span>
                    </button>
                  </li>
                }
              </ul>
              <p class="text-[12px] text-ink-3">Power only / whole bill</p>
              @if (bills().length > listed().length) {
                <button type="button" [class]="secondary" (click)="showAll.set(true)">
                  Show all {{ bills().length }} bills
                </button>
              }
            </div>
          }
        </section>
      }
      <section>
        <button
          type="button"
          class="flex min-h-12 w-full items-center justify-between gap-3 text-left cursor-pointer"
          [attr.aria-expanded]="loggedOpen()"
          (click)="loggedOpen.set(!loggedOpen())"
        >
          <span class="text-[14px] font-medium text-ink-2">Logged expenses</span>
          <span class="flex items-center gap-2 text-[12px] text-ink-3">
            My share only
            <svg
              class="size-4 -rotate-90 transition-transform duration-200"
              [class.rotate-90]="loggedOpen()"
              viewBox="0 0 20 20"
              fill="currentColor"
              aria-hidden="true"
            >
              <path fill-rule="evenodd" clip-rule="evenodd" [attr.d]="chevronLeft" />
            </svg>
          </span>
        </button>
        @if (loggedOpen()) {
          <div class="pb-3">
            <app-paged-entries-list title="Energy" mode="category" filterValue="Utilities" [subCategoryId]="12" />
          </div>
        }
      </section>
    </div>

    @if (editing(); as edit) {
      <app-sheet [label]="edit.bill ? 'Edit bill' : 'Add bill'" (closed)="editing.set(null)">
        <app-electricity-bill-form [bill]="edit.bill" [bills]="bills()" (done)="editing.set(null)" />
      </app-sheet>
    }
  `,
})
export class ElectricityPageComponent {
  private readonly electricity = inject(ElectricityService);

  protected readonly frame = SEGMENT_FRAME;
  protected readonly secondary = BUTTON_SECONDARY;
  protected readonly chevronLeft = CHEVRON_LEFT_PATH;
  protected readonly modes = MODES;
  protected readonly range = dateRange;
  protected readonly name = programName;
  protected readonly testCopy = this.electricity.isTestCopy;

  readonly back = output<void>();

  protected readonly query = this.electricity.billsQuery();

  readonly mode = signal<ElectricityChartMode>('kwh');
  readonly selectedId = signal<string | null>(null);
  /** Whether prices per kWh, at the top and in the chart, count the whole bill rather than power only. */
  readonly wholeBill = signal(false);
  /** The list picked under the chart. */
  readonly breakdown = signal<Breakdown>('month');
  readonly billsOpen = signal(false);
  readonly showAll = signal(false);
  readonly loggedOpen = signal(false);
  /** The open sheet: a bill to edit, or null inside it to add one. */
  readonly editing = signal<{ bill: ElectricityBill | null } | null>(null);

  /** Oldest first, as the chart draws them. */
  protected readonly bills = computed(() => billViews(this.query.data() ?? []));
  protected readonly colors = computed(() => providerColors(this.bills()));
  protected readonly years = computed(() => byYear(this.bills()));
  protected readonly averages = computed(() => monthlyAverages(this.bills()));
  protected readonly programs = computed(() => byProgram(this.bills()));
  /** Months are left out until there is a full one to average. */
  protected readonly breakdowns = computed(() =>
    this.averages() ? BREAKDOWNS : BREAKDOWNS.filter((option) => option.id !== 'month'),
  );
  protected readonly shownBreakdown = computed(() =>
    this.breakdown() === 'month' && !this.averages() ? 'year' : this.breakdown(),
  );

  protected readonly year = computed(() => lastTwelveMonths(this.bills()));
  protected readonly useChange = computed(() => {
    const year = this.year();
    return year && change(year.now.perDay, year.before?.perDay);
  });
  /** The year's price per kWh: power only, or the whole bill once swapped (or when only that is known). */
  protected readonly price = computed(() => {
    const year = this.year();
    if (!year) return null;
    const { powerPrice, allInPrice } = year.now;
    const canSwap = powerPrice !== null && allInPrice !== null;
    const whole = canSwap ? this.wholeBill() : powerPrice === null;
    const field = whole ? 'allInPrice' : 'powerPrice';
    const value = year.now[field];
    if (value === null) return null;
    // A few priced bills can't stand for a whole year, so both years need every price.
    const priced = whole ? 'totalDays' : 'powerDays';
    const known = [year.now, year.before].every((y) => y && y[priced] === y.days);
    return { value, whole, canSwap, change: known ? change(value, year.before?.[field]) : null };
  });

  /** The tapped bill, or the newest one. */
  protected readonly selected = computed(() => {
    const bills = this.bills();
    return bills.find((bill) => bill.id === this.selectedId()) ?? bills.at(-1) ?? null;
  });

  protected readonly listed = computed(() => {
    const newestFirst = [...this.bills()].reverse();
    return this.showAll() ? newestFirst : newestFirst.slice(0, FIRST_BILLS);
  });

  protected segment(active: boolean): string {
    return `${SEGMENT_BASE} ${active ? SEGMENT_ON : SEGMENT_OFF}`;
  }

  /** "12% less" or "5% more". */
  protected percent(value: number): string {
    return `${Math.abs(value)}% ${value > 0 ? 'more' : 'less'}`;
  }

  protected monthName(month: number): string {
    return new Date(2024, month, 1).toLocaleDateString('en-GB', { month: 'long' });
  }

  /** A year row already names its year. */
  protected shortRange(from: string, to: string): string {
    return dateRange(from, to).replace(/ \d{4}$/, '');
  }
}
