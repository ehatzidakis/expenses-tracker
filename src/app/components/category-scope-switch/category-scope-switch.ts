import { Component, computed, input, model } from '@angular/core';

/** Which spending the All time categories list shows: everyday months, or trips. */
export type CategoryScope = 'monthly' | 'trips';

/**
 * The categories heading on Overview › All time, as a bordered button reading Monthly or Trips:
 * tapping it switches the list between the two. The label stays the same whatever the grouping.
 */
@Component({
  selector: 'app-category-scope-switch',
  standalone: true,
  host: { class: 'block min-w-0' },
  template: `
    <h2 [id]="headingId()" class="type-wide text-[13px] font-semibold uppercase text-ink-2">
      <button
        type="button"
        class="flex min-h-11 items-center gap-1.5 whitespace-nowrap rounded-xl border border-edge px-3 uppercase text-ink hover:border-ink-4 cursor-pointer"
        (click)="flip()"
      >
        {{ label() }}<span class="sr-only">, {{ switchHint() }}</span>
        <svg class="size-3.5 shrink-0 text-ink-3" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
          <path
            fill-rule="evenodd"
            clip-rule="evenodd"
            d="M13.2 2.24a.75.75 0 00.04 1.06l2.1 1.95H6.75a.75.75 0 000 1.5h8.59l-2.1 1.95a.75.75 0 101.02 1.1l3.5-3.25a.75.75 0 000-1.1l-3.5-3.25a.75.75 0 00-1.06.04zm-6.4 8a.75.75 0 00-1.06-.04l-3.5 3.25a.75.75 0 000 1.1l3.5 3.25a.75.75 0 101.02-1.1l-2.1-1.95h8.59a.75.75 0 000-1.5H4.66l2.1-1.95a.75.75 0 00.04-1.06z"
          />
        </svg>
      </button>
    </h2>
  `,
})
export class CategoryScopeSwitchComponent {
  readonly scope = model.required<CategoryScope>();
  readonly headingId = input('categories-heading');

  protected readonly label = computed(() => (this.scope() === 'monthly' ? 'Monthly' : 'Trips'));

  /** Read after the visible label, so the button's name still starts with what is on screen. */
  protected readonly switchHint = computed(() =>
    this.scope() === 'monthly' ? 'switch to trips' : 'switch to monthly',
  );

  flip(): void {
    this.scope.update((scope) => (scope === 'monthly' ? 'trips' : 'monthly'));
  }
}
