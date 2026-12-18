import { Component, computed, inject, signal } from '@angular/core';
import {
  comparePendingTransactionsByDate,
  PendingTransaction,
  TransactionService,
} from '../../services/transaction-service';
import { PendingReviewComponent } from './pending-review.component';
import { PendingTransactionListComponent } from './pending-transaction-list.component';

/** How often Incoming looks for new items while it is open. */
const INCOMING_REFRESH_MS = 30_000;

@Component({
  selector: 'app-splitz-incoming',
  standalone: true,
  imports: [PendingReviewComponent, PendingTransactionListComponent],
  host: { class: 'block' },
  template: `
    @if (selected(); as pending) {
      <app-pending-review
        [pending]="pending"
        (back)="selected.set(null)"
        (accepted)="selected.set(null)"
        (declined)="selected.set(null)"
      />
    } @else {
      <app-pending-transaction-list
        [items]="items()"
        [loading]="pendingQuery.isPending()"
        [error]="showError()"
        [refreshing]="refreshing()"
        (select)="selected.set($event)"
        (refresh)="refresh()"
      />
    }
  `,
})
export class SplitzIncomingComponent {
  private readonly transactionService = inject(TransactionService);
  readonly pendingQuery = this.transactionService.getPendingTransactionsQuery({
    refetchInterval: INCOMING_REFRESH_MS,
  });

  /** A snapshot, so a background refetch can't overwrite edits in progress. */
  readonly selected = signal<PendingTransaction | null>(null);
  readonly refreshing = signal(false);
  private readonly refreshFailed = signal(false);

  /** A failed background check keeps the list; only a failed Refresh, or no list at all, says so. */
  readonly showError = computed(
    () => this.pendingQuery.isError() && (this.refreshFailed() || !this.pendingQuery.data()),
  );

  readonly items = computed(() =>
    [...(this.pendingQuery.data() ?? [])].sort(comparePendingTransactionsByDate),
  );

  async refresh(): Promise<void> {
    if (this.refreshing()) return;
    this.refreshing.set(true);
    this.refreshFailed.set(false);
    try {
      this.refreshFailed.set((await this.pendingQuery.refetch()).isError);
    } finally {
      this.refreshing.set(false);
    }
  }
}
