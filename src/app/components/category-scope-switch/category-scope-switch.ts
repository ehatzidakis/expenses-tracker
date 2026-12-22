import { Component, computed, input, model } from '@angular/core';

/** Which spending the All time categories list shows: everyday months, or trips. */
export type CategoryScope = 'monthly' | 'trips';

/**
 * The categories heading on Overview › All time, as a button: tapping it switches the list
 * between monthly and trip categories.
 */
@Component({
  selector: 'app-category-scope-switch',
  standalone: true,
  host: { class: 'block min-w-0' },
  template: `
    <h2 [id]="headingId()" class="type-wide text-[13px] font-semibold uppercase text-ink-2">
      <button
        type="button"
        class="flex min-h-11 items-center gap-1 uppercase hover:text-ink cursor-pointer"
        (click)="flip()"
      >
        {{ label() }}<span class="sr-only">, {{ switchHint() }}</span>
        <svg class="size-3.5 shrink-0" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
          <path
            fill-rule="evenodd"
            d="M5.23 7.21a.75.75 0 011.06.02L10 11.17l3.71-3.94a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z"
            clip-rule="evenodd"
          />
        </svg>
      </button>
    </h2>
  `,
})
export class CategoryScopeSwitchComponent {
  readonly scope = model.required<CategoryScope>();
  readonly label = input.required<string>();
  readonly headingId = input('categories-heading');

  /** Read after the visible label, so the button's name still starts with what is on screen. */
  protected readonly switchHint = computed(() =>
    this.scope() === 'monthly' ? 'switch to trip categories' : 'switch to monthly categories',
  );

  flip(): void {
    this.scope.update((scope) => (scope === 'monthly' ? 'trips' : 'monthly'));
  }
}
