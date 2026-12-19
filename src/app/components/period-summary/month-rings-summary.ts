import { DecimalPipe } from '@angular/common';
import { Component, computed } from '@angular/core';
import { MonthRingsComponent } from '../month-rings/month-rings';
import { SensitiveDirective } from '../../utils/sensitive.directive';
import { FitRowDirective } from '../../utils/fit-row.directive';
import { ordinal } from '../../utils/period-pace';
import { MonthSummaryComponent } from './month-summary';

/**
 * The other look for the month card, picked in Settings: spent over saved on the left, and two
 * rings on the right (budget spent and month gone) around the date and the days left. It extends
 * the bar version for its inputs and maths, so both looks always show the same numbers.
 */
@Component({
  selector: 'app-month-rings-summary',
  standalone: true,
  imports: [DecimalPipe, MonthRingsComponent, SensitiveDirective, FitRowDirective],
  host: { class: 'block' },
  template: `
    <section
      class="rounded-2xl border border-ink/10 bg-panel px-5 py-2.5 shadow-[inset_0_1px_0_rgb(241_230_210/0.06)]"
      aria-label="Month summary"
    >
      <div class="flex items-center justify-between gap-x-4">
        <!-- Spent and saved are equals; appFitRow shrinks both figures together to fit. -->
        <div class="flex min-w-0 flex-1 flex-col gap-2" appFitRow fitCells="[data-fit-cell]">
          <div>
            <p data-fit-cell [class]="figureClass + headlineTone()" appSensitive>
              €{{ headlineAmount() | number: '1.2-2' }}
            </p>
            <p class="mt-0.5 text-[12px] leading-4 text-ink-2">{{ headlineLabel() }}</p>
          </div>
          <div>
            <p
              data-fit-cell
              [class]="figureClass + (saved() >= 0 ? 'text-avocado' : 'text-cherry')"
              appSensitive
            >
              {{ saved() < 0 ? '−' : '' }}€{{ abs(saved()) | number: '1.2-2' }}
            </p>
            <p class="mt-0.5 text-[12px] leading-4 text-ink-2">{{ savedLabel() }}</p>
          </div>
        </div>

        <app-month-rings
          [spent]="ratio()"
          [elapsed]="timing().pace ?? 0"
          [title]="ringTitle()"
          [caption]="barEnd()"
          [label]="stripeLabel()"
        />
      </div>

      <!-- Extra lines for the month, such as items waiting for review. -->
      <ng-content />
    </section>
  `,
})
export class MonthRingsSummaryComponent extends MonthSummaryComponent {
  protected readonly figureClass =
    'type-wide text-[length:calc(28px*var(--fit,1))] font-bold leading-none tracking-[-0.02em] whitespace-nowrap ';

  /** First line inside the rings: today ("Sat 19th"; the selector names the month), or its state. */
  readonly ringTitle = computed(() => {
    const kind = this.timing().kind;
    if (kind === 'future') return 'Not started';
    if (kind !== 'current') return 'Closed';
    const now = new Date();
    return `${now.toLocaleDateString('en-GB', { weekday: 'short' })} ${ordinal(now.getDate())}`;
  });
}
