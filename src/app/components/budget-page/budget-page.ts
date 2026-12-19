import { Component, computed, inject, signal } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { BudgetMode, ExpenseStateService } from '../../services/expense-state.service';
import { AdjustmentService } from '../../services/adjustment-service';
import { Adjustment } from '../../models/adjustments.model';
import { MonthSelectorComponent } from '../month-selector.component/month-selector.component';
import { MonthSummaryComponent } from '../period-summary/month-summary';
import { MonthRingsSummaryComponent } from '../period-summary/month-rings-summary';
import { CategoryBreakdownComponent } from '../category-breakdown.component/category-breakdown.component';
import { RecentTransactionsComponent } from '../recent-transactions/recent-transactions';
import { AdjustmentSelectorComponent } from '../adjustment-selector/adjustment-selector';
import { TripBreakdownComponent } from '../trip-breakdown/trip-breakdown';
import { SinglesViewComponent } from '../singles-view/singles-view';
import { EditAdjustmentComponent } from '../edit-adjustment.component/edit-adjustment.component';
import { SheetComponent } from '../sheet/sheet';
import type { SinglesType } from '../singles-view/singles-view.util';
import { monthTiming } from '../../utils/period-pace';
import { SEGMENT_BASE, SEGMENT_FRAME, SEGMENT_OFF, SEGMENT_ON } from '../../utils/pill-styles';
import { SplitzesLauncher } from '../../services/splitzes-launcher.service';
import { MonthCardService } from '../../services/month-card.service';
import { injectPendingAttention } from '../splitzes-modal.component/pending-attention';
import { DecimalPipe } from '@angular/common';
import { SensitiveDirective } from '../../utils/sensitive.directive';

/**
 * The Budget tab: one page for every period with money in it. A month, a trip and the one-offs
 * share the same order: selector, summary, breakdown, transactions.
 */
@Component({
  selector: 'app-budget-page',
  standalone: true,
  imports: [
    NgTemplateOutlet,
    DecimalPipe,
    SensitiveDirective,
    MonthSelectorComponent,
    MonthSummaryComponent,
    MonthRingsSummaryComponent,
    CategoryBreakdownComponent,
    RecentTransactionsComponent,
    AdjustmentSelectorComponent,
    TripBreakdownComponent,
    SinglesViewComponent,
    EditAdjustmentComponent,
    SheetComponent,
  ],
  host: { class: 'flex flex-col gap-5' },
  template: `
    <div role="group" aria-label="Period" [class]="segmentFrame + ' grid-cols-3'">
      @for (option of modes; track option.id) {
        <button
          type="button"
          [class]="segment(mode() === option.id)"
          [attr.aria-pressed]="mode() === option.id"
          (click)="state.setBudgetMode(option.id)"
        >
          {{ option.label }}
        </button>
      }
    </div>

    @switch (mode()) {
      @case ('month') {
        @if (state.expensesQuery.isPending()) {
          <div class="flex flex-col gap-5 animate-pulse" aria-label="Loading the month">
            <div class="h-11 rounded-xl bg-panel"></div>
            <div class="h-52 rounded-2xl bg-panel"></div>
            <div class="h-64 rounded-xl bg-panel/60"></div>
          </div>
        } @else if (state.expensesQuery.isError()) {
          <ng-container *ngTemplateOutlet="loadError; context: { what: 'your months', retry: retryMonths }" />
        } @else if (!hasMonths()) {
          <div class="flex flex-col items-center gap-3 border-y border-ink/10 py-14 text-center">
            <p class="text-[15px] text-ink">No months yet</p>
            <p class="max-w-64 text-[13px] text-ink-3">
              The month appears here as soon as its first expense is added.
            </p>
            <button
              type="button"
              class="min-h-11 rounded-xl bg-ember px-5 text-[14px] font-semibold text-ground hover:bg-ember-ink cursor-pointer"
              (click)="state.setActiveTab('create')"
            >
              Add an expense
            </button>
          </div>
        } @else if (state.selectedExpense(); as month) {
          <app-month-selector
            [months]="state.processedExpenses()"
            [selectedId]="month.id"
            (monthSelected)="state.selectMonth($event)"
          />

          @if (monthCard.rings()) {
            <app-month-rings-summary
              [categories]="state.categoryBreakdown()"
              [totalWage]="state.selectedTotalWage()"
              [timing]="timing()"
              [monthName]="month.MonthName"
            >
              <ng-container [ngTemplateOutlet]="reviewLine" />
            </app-month-rings-summary>
          } @else {
            <app-month-summary
              [categories]="state.categoryBreakdown()"
              [totalWage]="state.selectedTotalWage()"
              [timing]="timing()"
              [monthName]="month.MonthName"
            >
              <ng-container [ngTemplateOutlet]="reviewLine" />
            </app-month-summary>
          }

          <app-category-breakdown
            [categories]="state.categoryBreakdown()"
            [monthName]="month.MonthName"
            [pace]="timing().pace"
          />

          <app-recent-transactions [monthName]="month.MonthName" />
        }
      }

      @case ('trips') {
        @if (adjustmentsQuery.isPending()) {
          <div class="flex flex-col gap-5 animate-pulse" aria-label="Loading trips">
            <div class="h-11 rounded-xl bg-panel"></div>
            <div class="h-44 rounded-2xl bg-panel"></div>
          </div>
        } @else if (adjustmentsQuery.isError()) {
          <ng-container *ngTemplateOutlet="loadError; context: { what: 'your trips', retry: retryAdjustments }" />
        } @else if (!trips().length) {
          <div class="flex flex-col items-center gap-2 border-y border-ink/10 py-14 text-center">
            <p class="text-[15px] text-ink">No trips yet</p>
            <p class="max-w-64 text-[13px] text-ink-3">
              Create a trip from the Add tab, then link expenses to it while you're away.
            </p>
          </div>
        } @else if (selectedTrip(); as trip) {
          <app-adjustment-selector
            [adjustments]="sortedAdjustments()"
            [selectedId]="trip.id"
            (selectionChanged)="selectedTripId.set($event)"
          />
          <app-trip-breakdown [trip]="trip" />
          <app-recent-transactions [adjustmentId]="trip.id" />
        }
      }

      @case ('oneoffs') {
        @if (adjustmentsQuery.isPending()) {
          <div class="flex flex-col gap-5 animate-pulse" aria-label="Loading one-offs">
            <div class="h-32 rounded-2xl bg-panel"></div>
            <div class="h-48 rounded-xl bg-panel/60"></div>
          </div>
        } @else if (adjustmentsQuery.isError()) {
          <ng-container *ngTemplateOutlet="loadError; context: { what: 'your one-offs', retry: retryAdjustments }" />
        } @else {
          <app-singles-view
            [adjustments]="singleAdjustments()"
            [(type)]="singlesType"
            [(year)]="singlesYear"
            (edit)="editingOneOff.set($event)"
          />
        }
      }
    }

    <!-- Sits at the foot of whichever month card is shown. -->
    <ng-template #reviewLine>
      @if (attention().count > 0) {
        <button
          type="button"
          class="review-line mt-2.5 -mb-2.5 flex min-h-11 w-full items-center justify-between gap-3 border-t border-ink/10 text-left text-[13px] cursor-pointer"
          (click)="splitzes.open('incoming')"
        >
          <span class="min-w-0">
            <span class="font-semibold text-ink">{{ attention().count }} waiting for review</span>
            <span class="text-ink-2" appSensitive="xs"> · €{{ attention().total | number: '1.2-2' }}</span>
          </span>
          <svg class="size-4 shrink-0 text-ink-3" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
            <path
              fill-rule="evenodd"
              clip-rule="evenodd"
              d="M7.21 14.77a.75.75 0 01.02-1.06L11.168 10 7.23 6.29a.75.75 0 111.04-1.08l4.5 4.25a.75.75 0 010 1.08l-4.5 4.25a.75.75 0 01-1.06-.02z"
            />
          </svg>
        </button>
      }
    </ng-template>

    <ng-template #loadError let-what="what" let-retry="retry">
      <div role="alert" class="flex flex-col items-start gap-3 border-y border-ink/10 py-6">
        <p class="text-[15px] text-ink">Couldn't load {{ what }}.</p>
        <p class="text-[13px] text-ink-3">Check your connection and try again.</p>
        <button
          type="button"
          class="min-h-11 rounded-xl border border-edge px-4 text-[14px] font-medium text-ink hover:border-ink-4 cursor-pointer"
          (click)="retry()"
        >
          Try again
        </button>
      </div>
    </ng-template>

    @if (editingOneOff(); as adjustment) {
      <app-sheet label="Edit one-off" (closed)="editingOneOff.set(null)">
        <app-edit-adjustment
          [adjustment]="adjustment"
          (back)="editingOneOff.set(null)"
          (updated)="editingOneOff.set(null)"
          (deleted)="editingOneOff.set(null)"
        />
      </app-sheet>
    }
  `,
})
export class BudgetPageComponent {
  protected readonly segmentFrame = SEGMENT_FRAME;
  readonly splitzes = inject(SplitzesLauncher);
  /** Which look the month card has, picked in Settings. */
  readonly monthCard = inject(MonthCardService);
  /** Items waiting under Splitzes › Incoming, shown as a line in the month panel. */
  readonly attention = injectPendingAttention();

  segment(active: boolean): string {
    return `${SEGMENT_BASE} ${active ? SEGMENT_ON : SEGMENT_OFF}`;
  }

  readonly state = inject(ExpenseStateService);
  private readonly adjustmentService = inject(AdjustmentService);

  readonly adjustmentsQuery = this.adjustmentService.getAdjustmentsQuery();

  readonly modes: { id: BudgetMode; label: string }[] = [
    { id: 'month', label: 'Month' },
    { id: 'trips', label: 'Trips' },
    { id: 'oneoffs', label: 'One-offs' },
  ];

  readonly mode = this.state.budgetMode;

  readonly hasMonths = computed(() => this.state.processedExpenses().some((e) => e.id !== 'ALL'));

  readonly timing = computed(() => monthTiming(this.state.selectedExpense()?.MonthName ?? ''));

  readonly sortedAdjustments = computed(() =>
    [...(this.adjustmentsQuery.data() ?? [])].sort(
      (a, b) => b.startDate.getTime() - a.startDate.getTime(),
    ),
  );

  readonly trips = computed(() => this.sortedAdjustments().filter((a) => a.isTrip));
  readonly singleAdjustments = computed(() => this.sortedAdjustments().filter((a) => !a.isTrip));

  readonly selectedTripId = signal<string | null>(null);
  /** The picked trip, or the newest one. */
  readonly selectedTrip = computed<Adjustment | null>(
    () => this.trips().find((t) => t.id === this.selectedTripId()) ?? this.trips()[0] ?? null,
  );

  readonly singlesType = signal<SinglesType | null>(null);
  readonly singlesYear = signal<number | null>(null);
  readonly editingOneOff = signal<Adjustment | null>(null);

  readonly retryMonths = () => void this.state.expensesQuery.refetch();
  readonly retryAdjustments = () => void this.adjustmentsQuery.refetch();
}
