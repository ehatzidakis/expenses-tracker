import {
  Component,
  ElementRef,
  computed,
  inject,
  input,
  linkedSignal,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { DatePipe } from '@angular/common';
import type { Adjustment } from '../../models/adjustments.model';
import {
  ACTIVE_PILL,
  CALENDAR_ICON_PATH,
  CHEVRON_LEFT_PATH,
  CHEVRON_RIGHT_PATH,
  IDLE_PILL,
  PAGER_ARROW,
  PAGER_CHEVRON_LEFT_PATH,
  PAGER_CHEVRON_RIGHT_PATH,
  PAGER_CALENDAR,
  PAGER_CALENDAR_OPEN,
  PAGER_DIVIDER,
  PAGER_PILLS,
  PAGER_ROW,
  PAGER_STRIP,
  PAGER_YEAR_VERTICAL,
  PICKER_PANEL,
  QUICK_PILL,
  QUICK_PILL_GROW,
  STRIP_PILL,
  STRIP_PILL_GROW,
} from '../../utils/pill-styles';
import { PagerStripDirective } from '../../utils/pager-strip.directive';
import {
  PAGER_SIZE,
  followWindow,
  tapWindow,
  windowStartAt,
  yearLabels,
} from '../../utils/pager-window';

/**
 * Trip pager: newer arrow, a strip of trips that shows three at rest (the selected one keeps its
 * whole name) and scrolls by hand, an older arrow,
 * then past a hairline a calendar of every trip by year.
 */
@Component({
  selector: 'app-adjustment-selector',
  standalone: true,
  imports: [DatePipe, PagerStripDirective],
  host: {
    class: 'block',
    '(document:click)': 'onDocumentClick($event)',
    '(document:keydown.escape)': 'closePicker()',
  },
  template: `
    <section [class]="pagerRow">
      <button
        type="button"
        data-testid="trip-newer"
        aria-label="Newer trip"
        [class]="pagerArrow"
        [disabled]="selectedIndex() <= 0"
        (click)="step(-1)"
      >
        <svg
          class="size-5"
          viewBox="0 0 20 20"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <path [attr.d]="pagerChevronLeft" />
        </svg>
      </button>

      <div
        appPagerStrip
        [pagerIndex]="selectedIndex()"
        [pagerStart]="windowStart()"
        [pagerCount]="tripAdjustments().length"
        role="group"
        aria-label="Trips"
        [class]="showPicker() ? pagerStrip : pagerPills"
      >
        @for (trip of tripAdjustments(); track trip.id) {
          @if (showPicker() && years()[$index]; as year) {
            <span data-testid="pager-year" [class]="pagerYear" aria-hidden="true">
              @for (digit of digits(year); track $index) {<span>{{ digit }}</span>}
            </span>
          }
          <button
            data-pager-pill
            type="button"
            data-testid="trip-pill"
            (click)="tap($index)"
            [class]="
              selectedId() === trip.id
                ? (showPicker() ? stripPillGrow : quickPillGrow) + ' ' + activePill
                : (showPicker() ? stripPill : quickPill) + ' ' + idlePill
            "
            [attr.aria-pressed]="selectedId() === trip.id"
            [attr.title]="trip.title"
          >
            <span data-testid="trip-pill-title">{{ firstWord(trip.title) }}</span>
          </button>
        }
      </div>

      <button
        type="button"
        data-testid="trip-older"
        aria-label="Older trip"
        [class]="pagerArrow"
        [disabled]="selectedIndex() >= tripAdjustments().length - 1"
        (click)="step(1)"
      >
        <svg
          class="size-5"
          viewBox="0 0 20 20"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <path [attr.d]="pagerChevronRight" />
        </svg>
      </button>

      @if (showPicker()) {
        <span [class]="pagerDivider" aria-hidden="true"></span>
        <div class="flex shrink-0">
          <button
            type="button"
            data-testid="trip-picker-toggle"
            aria-label="Pick a trip"
            (click)="togglePicker()"
            [class]="pickerOpen() ? pagerCalendarOpen : pagerCalendar"
            aria-haspopup="dialog"
            [attr.aria-expanded]="pickerOpen()"
          >
            <svg class="size-4" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
              <path fill-rule="evenodd" clip-rule="evenodd" [attr.d]="calendarIcon" />
            </svg>
          </button>

          @if (pickerOpen()) {
            <div
              role="dialog"
              aria-label="Pick a trip"
              data-testid="trip-picker"
              [class]="pickerPanel"
            >
              <div class="flex items-center justify-between mb-3">
                <button
                  type="button"
                  data-testid="prev-year"
                  (click)="prevYear()"
                  [disabled]="!prevYearValue()"
                  aria-label="Previous year"
                  class="flex size-11 items-center justify-center rounded-xl text-ink-2 hover:bg-raised-hi disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent"
                >
                  <svg class="size-4" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
                    <path fill-rule="evenodd" clip-rule="evenodd" [attr.d]="chevronLeft" />
                  </svg>
                </button>
                <span data-testid="view-year" class="text-sm font-medium text-ink">
                  {{ viewYear() }}
                </span>
                <button
                  type="button"
                  data-testid="next-year"
                  (click)="nextYear()"
                  [disabled]="!nextYearValue()"
                  aria-label="Next year"
                  class="flex size-11 items-center justify-center rounded-xl text-ink-2 hover:bg-raised-hi disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent"
                >
                  <svg class="size-4" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
                    <path fill-rule="evenodd" clip-rule="evenodd" [attr.d]="chevronRight" />
                  </svg>
                </button>
              </div>

              <div class="flex flex-col gap-1.5 max-h-64 overflow-y-auto">
                @for (trip of tripsInViewYear(); track trip.id) {
                  <button
                    type="button"
                    data-testid="trip-item"
                    (click)="pick(trip.id)"
                    [attr.aria-pressed]="selectedId() === trip.id"
                    [class]="
                      selectedId() === trip.id
                        ? 'bg-ember text-ground'
                        : 'bg-raised-hi/70 text-ink-2 hover:bg-raised-hi hover:text-ink'
                    "
                    class="w-full min-h-11 text-left px-3 py-2 rounded-xl transition-colors duration-150 cursor-pointer"
                  >
                    <span class="block text-[13px] font-medium truncate">{{ trip.title }}</span>
                    <span
                      class="block text-[12px] mt-0.5"
                      [class]="selectedId() === trip.id ? 'text-ground/75' : 'text-ink-3'"
                    >
                      {{ trip.startDate | date: 'd MMM' }} – {{ trip.endDate | date: 'd MMM y' }}
                    </span>
                  </button>
                }
              </div>
            </div>
          }
        </div>
      }
    </section>
  `,
})
export class AdjustmentSelectorComponent {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  /** Expected newest-first by startDate. */
  adjustments = input.required<Adjustment[]>();
  selectedId = input<string | null>(null);

  selectionChanged = output<string>();

  protected readonly activePill = ACTIVE_PILL;
  protected readonly idlePill = IDLE_PILL;
  protected readonly quickPill = QUICK_PILL;
  protected readonly quickPillGrow = QUICK_PILL_GROW;
  protected readonly stripPill = STRIP_PILL;
  protected readonly stripPillGrow = STRIP_PILL_GROW;
  protected readonly pagerRow = PAGER_ROW;
  protected readonly pagerPills = PAGER_PILLS;
  protected readonly pagerStrip = PAGER_STRIP;
  protected readonly pagerYear = PAGER_YEAR_VERTICAL;
  protected readonly pagerArrow = PAGER_ARROW;
  protected readonly pagerDivider = PAGER_DIVIDER;
  protected readonly pagerCalendar = PAGER_CALENDAR;
  protected readonly pagerCalendarOpen = PAGER_CALENDAR_OPEN;
  protected readonly chevronLeft = CHEVRON_LEFT_PATH;
  protected readonly pagerChevronLeft = PAGER_CHEVRON_LEFT_PATH;
  protected readonly pagerChevronRight = PAGER_CHEVRON_RIGHT_PATH;
  protected readonly chevronRight = CHEVRON_RIGHT_PATH;
  protected readonly calendarIcon = CALENDAR_ICON_PATH;
  protected readonly pickerPanel = PICKER_PANEL;

  private readonly strip = viewChild.required(PagerStripDirective);

  readonly pickerOpen = signal(false);
  readonly viewYear = signal(new Date().getFullYear());

  readonly tripAdjustments = computed(() => this.adjustments().filter((a) => a.isTrip));

  /** Trips are newest-first, so index 0 is the latest trip. */
  readonly selectedIndex = computed(() =>
    this.tripAdjustments().findIndex((t) => t.id === this.selectedId()),
  );

  /**
   * First of the three trips the strip rests on. Follows the selection; a tap or a calendar pick
   * sets it directly. Swiping leaves it alone.
   */
  readonly windowStart = linkedSignal<{ index: number; count: number }, number>({
    source: () => ({ index: this.selectedIndex(), count: this.tripAdjustments().length }),
    computation: ({ index, count }, previous) =>
      previous ? followWindow(previous.value, index, count) : windowStartAt(index, count),
  });

  /** The year to show before each trip, where it changes. */
  protected readonly years = computed(() =>
    yearLabels(this.tripAdjustments().map((t) => t.startDate.getFullYear())),
  );

  /** More than fit the row: the strip scrolls and the calendar shows. */
  readonly showPicker = computed(() => this.tripAdjustments().length > PAGER_SIZE);

  /** Years that have at least one trip, newest first. */
  readonly tripYears = computed(() =>
    [...new Set(this.tripAdjustments().map((t) => t.startDate.getFullYear()))].sort(
      (a, b) => b - a,
    ),
  );

  readonly tripsInViewYear = computed(() =>
    this.tripAdjustments().filter((t) => t.startDate.getFullYear() === this.viewYear()),
  );

  // Step only between years that have trips, so the list is never empty.
  readonly prevYearValue = computed(
    () => this.tripYears().find((y) => y < this.viewYear()) ?? null,
  );
  readonly nextYearValue = computed(
    () => [...this.tripYears()].reverse().find((y) => y > this.viewYear()) ?? null,
  );

  /** A year's digits, stacked one per line in the strip. */
  digits(year: number | string): string[] {
    return String(year).split('');
  }

  /** The strip names a trip by its first word ("Mayhem Tour Antwerp" → "Mayhem"); the calendar keeps it whole. */
  firstWord(title: string): string {
    return title.trim().split(/\s+/)[0] || title;
  }

  onSelect(id: string): void {
    this.closePicker();
    this.selectionChanged.emit(id);
  }

  /** A tap keeps the row it was swiped to, moved on just far enough to show the pill whole. */
  tap(index: number): void {
    this.windowStart.set(tapWindow(this.strip().lead(), index, this.tripAdjustments().length));
    this.onSelect(this.tripAdjustments()[index].id);
  }

  /** Steps the selection one trip newer (-1) or older (+1). */
  step(direction: -1 | 1): void {
    const next = this.tripAdjustments()[this.selectedIndex() + direction];
    if (next) this.onSelect(next.id);
  }

  /** A calendar pick leads the row, followed by the two trips before it. */
  pick(id: string): void {
    const index = this.tripAdjustments().findIndex((t) => t.id === id);
    this.windowStart.set(windowStartAt(index, this.tripAdjustments().length));
    this.onSelect(id);
    // Picking the trip already selected changes nothing, but the strip may have been swiped away.
    this.strip().settle();
  }

  togglePicker(): void {
    if (this.pickerOpen()) {
      this.closePicker();
      return;
    }

    const selected = this.tripAdjustments().find((t) => t.id === this.selectedId());
    this.viewYear.set(selected?.startDate.getFullYear() ?? this.tripYears()[0]);
    this.pickerOpen.set(true);
  }

  closePicker(): void {
    this.pickerOpen.set(false);
  }

  prevYear(): void {
    const year = this.prevYearValue();
    if (year !== null) this.viewYear.set(year);
  }

  nextYear(): void {
    const year = this.nextYearValue();
    if (year !== null) this.viewYear.set(year);
  }

  onDocumentClick(event: MouseEvent): void {
    if (!this.pickerOpen()) return;
    if (!this.host.nativeElement.contains(event.target as Node)) {
      this.closePicker();
    }
  }
}
