import { Component, computed, input, model, signal } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import type { Adjustment } from '../../models/adjustments.model';
import { getCategoryMeta } from '../../services/expense-state.service';
import { SensitiveDirective } from '../../utils/sensitive.directive';
import { SEGMENT_BASE, SEGMENT_FRAME, SEGMENT_OFF, SEGMENT_ON } from '../../utils/pill-styles';
import { CategorySort, TRIP_CATEGORY_SORTS } from '../../utils/category-sort';
import {
  TripCategorySort,
  sortTripCategories,
  tripCategoryTotals,
  tripYearTotals,
} from '../../utils/trip-totals';
import { BreakdownRowComponent } from '../breakdown-row/breakdown-row';
import { CategorySortMenuComponent } from '../category-breakdown.component/category-sort-menu';
import {
  CategoryScope,
  CategoryScopeSwitchComponent,
} from '../category-scope-switch/category-scope-switch';

const SORT_STORAGE_KEY = 'tripCategorySort';

function readStoredSort(): TripCategorySort {
  try {
    const stored = localStorage.getItem(SORT_STORAGE_KEY);
    return TRIP_CATEGORY_SORTS.some((option) => option.id === stored)
      ? (stored as TripCategorySort)
      : 'default';
  } catch {
    return 'default';
  }
}

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`;

/**
 * Overview › All time › Trips: what every trip spent per category, or per year. Summed from each
 * trip's stored category totals, so nothing is read from the transactions.
 */
@Component({
  selector: 'app-trip-categories',
  standalone: true,
  imports: [
    DecimalPipe,
    SensitiveDirective,
    BreakdownRowComponent,
    CategorySortMenuComponent,
    CategoryScopeSwitchComponent,
  ],
  host: { class: 'block' },
  template: `
    <section aria-labelledby="categories-heading">
      <div class="flex min-h-11 items-center justify-between gap-3">
        <div class="flex min-w-0 items-center gap-1">
          <app-category-scope-switch
            [(scope)]="scope"
            [label]="viewMode() === 'year' ? 'Years' : 'Trip categories'"
          />
          @if (viewMode() === 'category') {
            <app-category-sort-menu
              [value]="sort()"
              [options]="sortOptions"
              (changed)="setSort($event)"
            />
          }
        </div>

        <div role="group" aria-label="Group by" [class]="segmentFrame + ' grid-cols-2'">
          @for (mode of modes; track mode.id) {
            <button
              type="button"
              [class]="segment(viewMode() === mode.id) + ' px-3.5'"
              [attr.aria-pressed]="viewMode() === mode.id"
              (click)="setViewMode(mode.id)"
            >
              {{ mode.label }}
            </button>
          }
        </div>
      </div>

      @if (!years().length) {
        <p class="mt-2 border-t border-ink/10 py-3 text-[13px] text-ink-3">No trips yet.</p>
      } @else if (viewMode() === 'category') {
        <div class="mt-2 divide-y divide-ink/10 border-t border-ink/10">
          @for (row of activeRows(); track row.name) {
            <app-breakdown-row
              [label]="row.name"
              [emoji]="emoji(row.name)"
              [amount]="row.amount"
              [ratio]="row.share"
              tone="share"
              [statusText]="formatPercent(row.share * 100) + '% of trips'"
              [meta]="plural(row.tripCount, 'trip')"
              [expanded]="expanded() === row.name"
              [dimmed]="expanded() !== null && expanded() !== row.name"
              (toggle)="toggle(row.name)"
            >
              @if (expanded() === row.name) {
                <ul class="mb-3 divide-y divide-ink/10 border-y border-ink/10">
                  @for (entry of row.byYear; track entry.year) {
                    <li class="flex min-h-11 items-center justify-between gap-3 py-2.5">
                      <span class="text-[14px] text-ink">Spent in {{ entry.year }}</span>
                      <span
                        class="shrink-0 text-[13px] font-medium text-ink tabular-nums"
                        appSensitive="xs"
                      >
                        €{{ entry.amount | number: '1.2-2' }}
                      </span>
                    </li>
                  }
                </ul>
              }
            </app-breakdown-row>
          }

          @if (quietRows().length) {
            @if (showQuiet()) {
              @for (row of quietRows(); track row.name) {
                <app-breakdown-row
                  [label]="row.name"
                  [emoji]="emoji(row.name)"
                  [amount]="0"
                  tone="share"
                  statusText="Nothing spent"
                  [expanded]="expanded() === row.name"
                  [dimmed]="expanded() !== null && expanded() !== row.name"
                  (toggle)="toggle(row.name)"
                />
              }
            }
            <button
              type="button"
              class="flex min-h-12 w-full items-center justify-between gap-3 text-left text-[13px] text-ink-3 hover:text-ink cursor-pointer"
              [attr.aria-expanded]="showQuiet()"
              (click)="showQuiet.update((v) => !v)"
            >
              <span>
                {{ showQuiet() ? 'Hide' : quietRows().length + ' quiet' }} ·
                <span class="text-ink-4">{{ quietNames() }}</span>
              </span>
              <svg
                class="size-3.5 shrink-0 transition-transform duration-200"
                [class.rotate-180]="showQuiet()"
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
          }
        </div>
      } @else {
        <div class="mt-2 divide-y divide-ink/10 border-t border-ink/10">
          @for (year of years(); track year.year) {
            <app-breakdown-row
              [label]="'' + year.year"
              [amount]="year.amount"
              [ratio]="biggestYear() > 0 ? year.amount / biggestYear() : 0"
              tone="share"
              [statusText]="
                plural(year.tripCount, 'trip') +
                ' · ' +
                plural(year.days, 'day') +
                ' · €' +
                (year.perDay | number: '1.2-2') +
                ' a day'
              "
              [expanded]="expanded() === '' + year.year"
              [dimmed]="expanded() !== null && expanded() !== '' + year.year"
              (toggle)="toggle('' + year.year)"
            >
              @if (expanded() === '' + year.year) {
                <ul class="mb-3 divide-y divide-ink/10 border-y border-ink/10">
                  @for (trip of year.trips; track trip.id) {
                    <li class="flex min-h-11 items-center justify-between gap-3 py-2.5">
                      <span class="min-w-0 truncate text-[14px] text-ink">{{ trip.title }}</span>
                      <span
                        class="shrink-0 text-[13px] font-medium text-ink tabular-nums"
                        appSensitive="xs"
                      >
                        €{{ trip.amount | number: '1.2-2' }}
                      </span>
                    </li>
                  }
                </ul>
              }
            </app-breakdown-row>
          }
        </div>
      }
    </section>
  `,
})
export class TripCategoriesComponent {
  readonly adjustments = input.required<Adjustment[]>();
  readonly scope = model.required<CategoryScope>();

  protected readonly segmentFrame = SEGMENT_FRAME;
  protected readonly sortOptions = TRIP_CATEGORY_SORTS;
  protected readonly plural = plural;

  readonly modes = [
    { id: 'category' as const, label: 'Category' },
    { id: 'year' as const, label: 'Year' },
  ];

  readonly viewMode = signal<'category' | 'year'>('category');
  readonly sort = signal<TripCategorySort>(readStoredSort());
  /** The open row: a category name, or a year as text. */
  readonly expanded = signal<string | null>(null);
  readonly showQuiet = signal(false);

  private readonly sortedRows = computed(() =>
    sortTripCategories(tripCategoryTotals(this.adjustments()), this.sort()),
  );
  readonly activeRows = computed(() => this.sortedRows().filter((row) => row.amount !== 0));
  readonly quietRows = computed(() => this.sortedRows().filter((row) => row.amount === 0));
  readonly quietNames = computed(() =>
    this.quietRows()
      .map((row) => row.name)
      .join(', '),
  );

  readonly years = computed(() => tripYearTotals(this.adjustments()));
  readonly biggestYear = computed(() => Math.max(0, ...this.years().map((year) => year.amount)));

  segment(active: boolean): string {
    return `${SEGMENT_BASE} ${active ? SEGMENT_ON : SEGMENT_OFF}`;
  }

  setViewMode(mode: 'category' | 'year'): void {
    this.viewMode.set(mode);
    this.expanded.set(null);
  }

  setSort(sort: CategorySort): void {
    this.sort.set(sort as TripCategorySort);
    try {
      localStorage.setItem(SORT_STORAGE_KEY, sort);
    } catch {
      // Private browsing can refuse storage; the order still applies for this visit.
    }
  }

  toggle(key: string): void {
    this.expanded.update((current) => (current === key ? null : key));
  }

  emoji(name: string): string | null {
    const emoji = getCategoryMeta(name).emoji;
    return emoji === '•' ? null : emoji;
  }

  formatPercent(value: number): string {
    const rounded = value.toFixed(1);
    return rounded.endsWith('.0') ? rounded.slice(0, -2) : rounded;
  }
}
