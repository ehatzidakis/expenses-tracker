import { Component, computed, inject, signal } from '@angular/core';
import { AuthService } from '../../services/auth.service';
import { TransactionService } from '../../services/transaction-service';
import { openTabFromNotifications } from '../../utils/notification-tab';
import { CreateTransactionComponent } from '../create-transaction.component/create-transaction.component';
import { NotificationSettingComponent } from '../settings-modal.component/notification-setting.component';
import { KioskRequestsComponent } from './kiosk-requests.component';
import { KioskSplitsComponent } from './kiosk-splits.component';
import { KioskTab, KioskTabBarComponent } from './kiosk-tab-bar.component';
import { SheetComponent } from '../sheet/sheet';

/** Everything the kiosk user sees: header, the New/Requests/Splits tabs, and notification settings. */
@Component({
  selector: 'app-kiosk-shell',
  standalone: true,
  imports: [SheetComponent, 
    CreateTransactionComponent,
    KioskRequestsComponent,
    KioskSplitsComponent,
    KioskTabBarComponent,
    NotificationSettingComponent,
  ],
  host: { class: 'block' },
  template: `
    <main
      class="mx-auto flex min-h-dvh w-full max-w-lg min-w-0 flex-col gap-5 overflow-x-clip px-4 pt-[max(env(safe-area-inset-top),16px)] pb-[calc(env(safe-area-inset-bottom)+80px)]"
    >
      <header class="flex min-h-14 items-center justify-between gap-3">
        <div class="flex items-center gap-2.5">
          <img src="assets/favicon.svg" alt="" class="size-7" />
          <h1 class="type-wide text-[17px] font-bold uppercase tracking-[0.02em] text-ink">Expenses</h1>
        </div>

        <div class="flex items-center gap-2">
          <button
            type="button"
            (click)="showNotifications.set(true)"
            aria-label="Notification settings"
            title="Notifications"
            class="size-11 flex items-center justify-center rounded-full border border-edge bg-raised text-ink-2 hover:text-ink transition-colors cursor-pointer"
          >
            <svg
              class="w-4 h-4"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="1.75"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
              <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
            </svg>
          </button>
          <button
            type="button"
            (click)="signOut()"
            class="min-h-11 px-3.5 rounded-xl border border-edge text-[13px] font-medium text-ink-2 hover:border-ink-4 hover:text-ink transition-colors cursor-pointer"
          >
            Sign out
          </button>
        </div>
      </header>

      @switch (activeTab()) {
        @case ('new') {
          <app-create-transaction />
        }
        @case ('requests') {
          <app-kiosk-requests />
        }
        @case ('splits') {
          <app-kiosk-splits />
        }
      }
    </main>

    <app-kiosk-tab-bar
      [activeTab]="activeTab()"
      [requestCount]="requestCount()"
      (tabChange)="activeTab.set($event)"
    />

    @if (showNotifications()) {
      <app-sheet label="Notifications" (closed)="showNotifications.set(false)">
        <h2 class="type-wide text-[18px] font-semibold text-ink">Notifications</h2>
        <div class="mt-2 border-y border-ink/10">
          <app-notification-setting label="New request alerts" />
        </div>
      </app-sheet>
    }
  `,
})
export class KioskShellComponent {
  private readonly authService = inject(AuthService);
  private readonly requestsQuery = inject(TransactionService).getKioskRequestsQuery();

  readonly activeTab = signal<KioskTab>('new');
  readonly showNotifications = signal(false);
  readonly requestCount = computed(() => this.requestsQuery.data()?.length ?? 0);

  constructor() {
    // Tapping a request notification opens the Requests tab.
    openTabFromNotifications('requests', () => this.activeTab.set('requests'));
  }

  signOut(): Promise<void> {
    return this.authService.signOut();
  }
}
