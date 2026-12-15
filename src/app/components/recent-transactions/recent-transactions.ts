import { Component, computed, inject, input, linkedSignal, signal } from '@angular/core';
import { Transaction } from '../../models/transaction.model';
import { injectQuery } from '@tanstack/angular-query-experimental';
import {
  TransactionOrder,
  TransactionService,
  compareNewestAddedFirst,
  compareNewestFirst,
  monthTransactionsKey,
  tripTransactionsKey,
} from '../../services/transaction-service';
import { TRIP_CATEGORY_NAMES } from '../../services/expense-state.service';
import { TransactionListComponent } from '../transaction-list/transaction-list';
import { EditTransactionComponent } from '../edit-transaction.component/edit-transaction.component';
import { SheetComponent } from '../sheet/sheet';
import { SEGMENT_BASE, SEGMENT_FRAME, SEGMENT_OFF, SEGMENT_ON } from '../../utils/pill-styles';

@Component({
  selector: 'app-recent-transactions',
  standalone: true,
  imports: [TransactionListComponent, EditTransactionComponent, SheetComponent],
  host: { class: 'block' },
  template: `
    <section aria-labelledby="recent-heading" class="border-t border-ink/10">
      <div class="relative flex min-h-12 items-center gap-3">
        <h2 id="recent-heading" class="type-wide text-[13px] font-semibold uppercase text-ink-2">
          <!-- The toggle stretches over the whole row; the sort switch sits above it. -->
          <button
            type="button"
            class="text-left uppercase cursor-pointer after:absolute after:inset-0 after:content-['']"
            [attr.aria-expanded]="expanded()"
            aria-controls="recent-transactions-list"
            (click)="expanded.update((value) => !value)"
          >
            {{ heading() }}
            @if (transactions().length) {
              <span class="ml-1 font-normal normal-case text-ink-3">{{
                transactions().length
              }}</span>
            }
          </button>
        </h2>
        @if (expanded() && transactions().length > 1) {
          <div
            role="group"
            aria-label="Sort by"
            [class]="segmentFrame + ' relative z-10 grid-cols-2'"
          >
            @for (option of orderOptions; track option.value) {
              <button
                type="button"
                [class]="
                  segmentBase + ' px-3 ' + (order() === option.value ? segmentOn : segmentOff)
                "
                [attr.aria-pressed]="order() === option.value"
                (click)="order.set(option.value)"
              >
                {{ option.label }}
              </button>
            }
          </div>
        }
        <span class="ml-auto text-[13px] text-ink-3" aria-hidden="true">{{
          expanded() ? 'Hide' : 'Show'
        }}</span>
      </div>

      @if (expanded()) {
        <div id="recent-transactions-list">
          @if (!loading() && !error() && !transactions().length) {
            <p class="pb-3 text-[13px] text-ink-3">No transactions yet.</p>
          } @else {
            <app-transaction-list
              [transactions]="transactions()"
              [loading]="loading()"
              [error]="error()"
              [showCategory]="!adjustmentId()"
              [order]="order()"
              (selectTransaction)="selected.set($event)"
              (retry)="retry()"
            />
          }
        </div>
      }
    </section>

    @if (selected(); as transaction) {
      <app-sheet label="Edit transaction" (closed)="selected.set(null)">
        <app-edit-transaction
          [transaction]="transaction"
          [categoryOverride]="adjustmentId() ? tripCategories : null"
          (back)="selected.set(null)"
          (updated)="selected.set(null)"
          (deleted)="selected.set(null)"
        />
      </app-sheet>
    }
  `,
})
export class RecentTransactionsComponent {
  private readonly transactionService = inject(TransactionService);

  readonly monthName = input<string | null>(null);
  readonly adjustmentId = input<string | null>(null);
  /** Open from the start, e.g. inside a one-off that was just expanded. */
  readonly startExpanded = input(false);
  readonly heading = input('Recent');
  readonly expanded = linkedSignal(() => this.startExpanded());
  readonly selected = signal<Transaction | null>(null);
  /**
   * Most recently added first by default. Not remembered: it goes back to "Added" whenever the
   * month or trip changes, and the list is rebuilt (so reset) when the tab changes.
   */
  readonly order = linkedSignal<TransactionOrder>(() => {
    this.monthName();
    this.adjustmentId();
    return 'added';
  });
  readonly orderOptions: { value: TransactionOrder; label: string }[] = [
    { value: 'added', label: 'Added' },
    { value: 'date', label: 'Date' },
  ];
  protected readonly segmentFrame = SEGMENT_FRAME;
  protected readonly segmentBase = SEGMENT_BASE;
  protected readonly segmentOn = SEGMENT_ON;
  protected readonly segmentOff = SEGMENT_OFF;
  readonly tripCategories = TRIP_CATEGORY_NAMES;

  // Month mode shares the cached month query with the category counts and the Add tab; trip
  // mode shares the trip query with the trip breakdown. Saves refresh both through ['expenses'].
  private readonly listQuery = injectQuery(() => {
    const adjustmentId = this.adjustmentId();
    const monthName = this.monthName() ?? '';
    return adjustmentId
      ? {
          queryKey: tripTransactionsKey(adjustmentId),
          enabled: this.expanded(),
          queryFn: () => this.transactionService.fetchTripTransactions(adjustmentId),
        }
      : {
          queryKey: monthTransactionsKey(monthName),
          enabled: this.expanded() && !!monthName,
          queryFn: () => this.transactionService.fetchMonthTransactions(monthName),
        };
  });

  readonly transactions = computed<Transaction[]>(() => {
    const tripMode = !!this.adjustmentId();
    return (this.listQuery.data() ?? [])
      .filter((transaction) => tripMode || !transaction.adjustmentId)
      .sort(this.order() === 'added' ? compareNewestAddedFirst : compareNewestFirst);
  });
  readonly loading = computed(() => this.listQuery.isPending());
  readonly error = computed(() => this.listQuery.isError());

  retry(): void {
    void this.listQuery.refetch();
  }
}
