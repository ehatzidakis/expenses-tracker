import { CommonModule } from '@angular/common';
import { Component, input } from '@angular/core';
import {
  getPendingTransactionTotalAmount,
  TransactionService,
} from '../../services/transaction-service';
import { categoryLabel } from '../../utils/period-pace';
import { BUTTON_SECONDARY } from '../../utils/pill-styles';

/** Kiosk: what they sent that the owner hasn't accepted or rejected yet. View only. */
@Component({
  selector: 'app-kiosk-pending-list',
  standalone: true,
  imports: [CommonModule],
  host: { class: 'block' },
  template: `
    @if (query().data(); as items) {
      @if (items.length === 0) {
        <p class="border-y border-ink/10 py-6 text-[13px] text-ink-3">Nothing waiting.</p>
      } @else {
        <p class="mb-3 text-[13px] text-ink-3">Waiting for Eftihis to accept.</p>
        <!-- Not blurred: only the kiosk login sees this, and these are their own expenses -->
        <ul class="divide-y divide-ink/10 border-y border-ink/10">
          @for (item of items; track item.id) {
            <li class="flex min-h-14 items-center justify-between gap-3 py-2.5">
              <div class="min-w-0">
                <p class="truncate text-[14px] text-ink">{{ item.description }}</p>
                <p class="mt-0.5 text-[12px] text-ink-3">
                  {{ item.date | date: 'd MMM' }} · {{ category(item.category) }}
                  @if (item.comment) {
                    · <span class="italic text-ink-2">"{{ item.comment }}"</span>
                  }
                </p>
              </div>
              <span class="shrink-0 text-[14px] font-medium text-ink tabular-nums">
                €{{ amount(item) | number: '1.2-2' }}
              </span>
            </li>
          }
        </ul>
      }
    } @else if (query().isError()) {
      <div class="flex flex-col items-start gap-3 py-4">
        <p role="alert" class="text-[13px] text-cherry">
          Couldn't load what's pending. Check your connection and try again.
        </p>
        <button type="button" [class]="secondary" (click)="query().refetch()">Try again</button>
      </div>
    } @else {
      <ul class="animate-pulse divide-y divide-ink/10" aria-label="Loading pending items">
        @for (item of [1, 2, 3]; track item) {
          <li class="py-3"><span class="block h-4 w-44 rounded bg-raised"></span></li>
        }
      </ul>
    }
  `,
})
export class KioskPendingListComponent {
  protected readonly secondary = BUTTON_SECONDARY;
  protected readonly category = categoryLabel;
  protected readonly amount = getPendingTransactionTotalAmount;

  readonly query = input.required<ReturnType<TransactionService['getKioskSubmissionsQuery']>>();
}
