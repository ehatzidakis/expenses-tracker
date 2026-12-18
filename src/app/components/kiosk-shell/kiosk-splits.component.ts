import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { SyncMarkerService } from '../../services/sync-marker.service';
import { TransactionService } from '../../services/transaction-service';
import { SEGMENT_BASE, SEGMENT_FRAME, SEGMENT_OFF, SEGMENT_ON } from '../../utils/pill-styles';
import { KioskPendingListComponent } from './kiosk-pending-list.component';
import { KioskSplitMonthsComponent } from './kiosk-split-months.component';

type KioskSplitsView = 'pending' | 'all';

/** Kiosk's Splits tab: what is still waiting for the owner, and every split that includes them. */
@Component({
  selector: 'app-kiosk-splits',
  standalone: true,
  imports: [KioskPendingListComponent, KioskSplitMonthsComponent],
  host: { class: 'block' },
  template: `
    <div role="tablist" aria-label="Splits" [class]="frame + ' mb-5 grid-cols-2'">
      @for (option of views; track option.id) {
        <button
          type="button"
          role="tab"
          [attr.aria-selected]="view() === option.id"
          [class]="segment(view() === option.id)"
          (click)="view.set(option.id)"
        >
          {{ option.label }}
          @if (option.id === 'pending' && pendingCount() > 0) {
            <span class="ml-1 text-ink-3 tabular-nums">{{ pendingCount() }}</span>
          }
        </button>
      }
    </div>

    @if (view() === 'pending') {
      <app-kiosk-pending-list [query]="submissionsQuery" />
    } @else {
      <app-kiosk-split-months />
    }
  `,
})
export class KioskSplitsComponent {
  protected readonly frame = SEGMENT_FRAME;
  protected readonly submissionsQuery = inject(TransactionService).getKioskSubmissionsQuery();

  readonly views: { id: KioskSplitsView; label: string }[] = [
    { id: 'pending', label: 'Pending' },
    { id: 'all', label: 'All splits' },
  ];
  readonly view = signal<KioskSplitsView>('pending');
  readonly pendingCount = computed(() => this.submissionsQuery.data()?.length ?? 0);

  constructor() {
    // An item the owner accepted leaves Pending, so check that All splits has it: on opening and
    // each time Pending reloads, such as when the app comes back to the front. Each check costs
    // one read; the splits only reload when something changed.
    const syncMarker = inject(SyncMarkerService);
    effect(() => {
      this.submissionsQuery.dataUpdatedAt();
      untracked(() => void syncMarker.checkForRemoteChanges(true));
    });
  }

  segment(active: boolean): string {
    return `${SEGMENT_BASE} ${active ? SEGMENT_ON : SEGMENT_OFF}`;
  }
}
