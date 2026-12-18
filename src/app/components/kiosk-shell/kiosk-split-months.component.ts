import { CommonModule } from '@angular/common';
import { afterNextRender, Component, computed, inject, Injector, signal } from '@angular/core';
import { SplitzService } from '../../services/splitz.service';
import { categoryLabel } from '../../utils/period-pace';
import { BUTTON_SECONDARY } from '../../utils/pill-styles';
import { currentMonthKey, KioskSplitMonth, kioskSplitMonths } from './kiosk-splits.model';

/** Kiosk: every split that includes them, by month, with one month open at a time. */
@Component({
  selector: 'app-kiosk-split-months',
  standalone: true,
  imports: [CommonModule],
  host: { class: 'block' },
  template: `
    @if (splitsQuery.data()) {
      <!-- Not blurred: only the kiosk login sees this, and these are their own splits -->
      <ul class="divide-y divide-ink/10 border-y border-ink/10">
        @for (month of months(); track month.key) {
          <li>
            @if (month.rows.length === 0) {
              <div class="py-3">
                <p class="text-[15px] font-semibold text-ink">
                  {{ month.key + '-01' | date: 'MMMM yyyy' }}
                </p>
                <p class="mt-0.5 text-[12px] text-ink-3">No splits yet</p>
              </div>
            } @else {
              <button
                type="button"
                class="flex w-full items-start gap-3 py-3 text-left cursor-pointer"
                [attr.aria-expanded]="openMonth() === month.key"
                [attr.aria-controls]="'kiosk-splits-' + month.key"
                (click)="toggle(month.key, $event)"
              >
                <span class="min-w-0 flex-1">
                  <span class="flex items-baseline justify-between gap-3">
                    <span class="text-[15px] font-semibold text-ink">
                      {{ month.key + '-01' | date: 'MMMM yyyy' }}
                    </span>
                    <span class="shrink-0 text-[15px] font-semibold text-ink tabular-nums">
                      €{{ month.total | number: '1.2-2' }}
                    </span>
                  </span>
                  <span class="mt-0.5 block text-[12px] text-ink-3 tabular-nums">
                    {{ month.rows.length }} {{ month.rows.length === 1 ? 'split' : 'splits' }} ·
                    your share €{{ month.share | number: '1.2-2' }}
                  </span>
                  <span
                    class="mt-0.5 block text-[13px] font-medium tabular-nums"
                    [class]="statusTone(month)"
                  >
                    @switch (month.status) {
                      @case ('owed') {
                        You are owed €{{ month.balance | number: '1.2-2' }}
                      }
                      @case ('owes') {
                        You owe €{{ -month.balance | number: '1.2-2' }}
                      }
                      @case ('even') {
                        Evens out, not settled yet
                      }
                      @case ('settled-with-owner') {
                        Settled with Eftihis
                      }
                      @default {
                        All settled
                      }
                    }
                  </span>
                </span>

                <svg
                  class="mt-1 size-3.5 shrink-0 text-ink-3 transition-transform duration-200"
                  [class.rotate-180]="openMonth() === month.key"
                  viewBox="0 0 20 20"
                  fill="currentColor"
                  aria-hidden="true"
                >
                  <path
                    fill-rule="evenodd"
                    clip-rule="evenodd"
                    d="M5.23 7.21a.75.75 0 011.06.02L10 11.17l3.71-3.94a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z"
                  />
                </svg>
              </button>

              @if (openMonth() === month.key) {
                <ul
                  [id]="'kiosk-splits-' + month.key"
                  class="mb-3 ml-3 divide-y divide-ink/10 border-t border-ink/10"
                >
                  @for (row of month.rows; track row.id) {
                    <li class="flex items-start justify-between gap-3 py-2.5">
                      <div class="min-w-0">
                        <p class="truncate text-[14px] text-ink">{{ row.description }}</p>
                        <p class="mt-0.5 text-[12px] text-ink-3">
                          {{ row.date | date: 'd MMM' }} · {{ category(row.category) }} ·
                          {{ row.payer }} paid
                        </p>
                      </div>
                      <div class="shrink-0 text-right tabular-nums">
                        <p class="text-[13px] font-medium text-ink">
                          €{{ row.total | number: '1.2-2' }}
                        </p>
                        @for (debt of row.openDebts; track debt) {
                          <p class="mt-0.5 text-[12px] text-ink-2">{{ debt }}</p>
                        } @empty {
                          <p class="mt-0.5 text-[12px] text-avocado-ink">Settled</p>
                        }
                      </div>
                    </li>
                  }
                </ul>
              }
            }
          </li>
        }
      </ul>
    } @else if (splitsQuery.isError()) {
      <div class="flex flex-col items-start gap-3 py-4">
        <p role="alert" class="text-[13px] text-cherry">
          Couldn't load the splits. Check your connection and try again.
        </p>
        <button type="button" [class]="secondary" (click)="splitsQuery.refetch()">Try again</button>
      </div>
    } @else {
      <ul class="animate-pulse divide-y divide-ink/10" aria-label="Loading splits">
        @for (item of [1, 2, 3]; track item) {
          <li class="py-3"><span class="block h-4 w-44 rounded bg-raised"></span></li>
        }
      </ul>
    }
  `,
})
export class KioskSplitMonthsComponent {
  protected readonly secondary = BUTTON_SECONDARY;
  protected readonly category = categoryLabel;

  private readonly injector = inject(Injector);
  readonly splitsQuery = inject(SplitzService).getSplitTransactionsQuery();

  private readonly currentMonth = currentMonthKey();
  readonly openMonth = signal<string | null>(this.currentMonth);
  readonly months = computed(() =>
    kioskSplitMonths(this.splitsQuery.data() ?? [], this.currentMonth),
  );

  toggle(key: string, event: Event): void {
    const header = event.currentTarget as HTMLElement;
    const before = header.getBoundingClientRect().top;
    this.openMonth.update((open) => (open === key ? null : key));

    // A month closing above the tapped one pulls it up the page. Scroll it back under the finger.
    afterNextRender(
      () => {
        const moved = header.getBoundingClientRect().top - before;
        if (moved !== 0) window.scrollBy(0, moved);
      },
      { injector: this.injector },
    );
  }

  statusTone(month: KioskSplitMonth): string {
    switch (month.status) {
      case 'owed':
        return 'text-avocado-ink';
      case 'owes':
        return 'text-ink';
      case 'even':
        return 'text-ink-2';
      default:
        return 'text-ink-3';
    }
  }
}
