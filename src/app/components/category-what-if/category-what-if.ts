import { DecimalPipe } from '@angular/common';
import { Component, computed, inject, input, signal } from '@angular/core';
import { CategorySpend, ExpenseStateService } from '../../services/expense-state.service';
import { formatMonthKey, monthKeyOf } from '../../utils/budget-history';
import { normalizeDecimalInput, parseDecimalInput } from '../../utils/decimal-input';
import { categoryLabel } from '../../utils/period-pace';
import { ACTIVE_PILL, BUTTON_SECONDARY, IDLE_PILL, PILL_BASE } from '../../utils/pill-styles';
import { SensitiveDirective } from '../../utils/sensitive.directive';
import {
  amountsForAim,
  MAX_WHAT_IF_MONTHS,
  monthKeyAfter,
  monthsToReach,
  planAverages,
  whatIfBase,
} from '../../utils/what-if';

const STEP = 10;

interface PlanRow {
  label: string;
  /** Already recorded for the month; the plan can't go below it. */
  spent: number;
  amount: number;
  /** What the field shows: the amount, or the text being typed. */
  text: string;
  average: number;
  change: number;
}

interface AimOption {
  value: number;
  note: string;
}

/**
 * Overview › All time › a category › What if: imagine the coming months' spending and see what
 * each does to the category's average, or pick an average and see what it takes. Nothing is saved.
 */
@Component({
  selector: 'app-category-what-if',
  standalone: true,
  imports: [SensitiveDirective],
  host: { class: 'block' },
  template: `
    <h2 class="type-wide text-[18px] font-semibold text-ink">What if · {{ label() }}</h2>
    <p class="mt-1 text-[13px] text-ink-2">
      Now <span appSensitive="xs">{{ euros(now()) }}</span> a month. Nothing here is saved.
    </p>

    <ul class="mt-4 divide-y divide-ink/10 border-y border-ink/10">
      @for (row of rows(); track row.label) {
        <li class="py-2.5">
          <div class="flex items-center justify-between gap-1">
            <span class="w-[72px] shrink-0 whitespace-nowrap text-[14px] text-ink">{{
              row.label
            }}</span>

            <span
              class="flex shrink-0 items-center rounded-xl border border-edge bg-raised/40 transition-colors focus-within:border-ember"
            >
              <button
                type="button"
                [class]="stepButton"
                [attr.aria-label]="'Lower ' + row.label"
                [disabled]="row.amount <= row.spent"
                (click)="step($index, -1)"
              >
                <svg
                  viewBox="0 0 20 20"
                  class="size-4"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="1.75"
                  stroke-linecap="round"
                  aria-hidden="true"
                >
                  <path d="M4.5 10h11" />
                </svg>
              </button>
              <span class="text-[14px] text-ink-3" aria-hidden="true">€</span>
              <input
                type="text"
                inputmode="decimal"
                autocomplete="off"
                maxlength="7"
                class="plan-amount min-h-11 w-14 bg-transparent text-center text-ink tabular-nums focus-visible:outline-none"
                [attr.aria-label]="'Spending in ' + row.label"
                [value]="row.text"
                appSensitive="xs"
                (input)="type($index, $any($event.target).value)"
                (blur)="typing.set(null)"
              />
              <button
                type="button"
                [class]="stepButton"
                [attr.aria-label]="'Raise ' + row.label"
                (click)="step($index, 1)"
              >
                <svg
                  viewBox="0 0 20 20"
                  class="size-4"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="1.75"
                  stroke-linecap="round"
                  aria-hidden="true"
                >
                  <path d="M4.5 10h11M10 4.5v11" />
                </svg>
              </button>
            </span>

            <span class="plan-result min-w-0 flex-1 text-right tabular-nums" appSensitive="xs">
              <span class="block text-[14px] font-medium text-ink">{{ euros(row.average) }}</span
              >{{ ' ' }}
              <span class="block text-[12px]" [class]="changeTone(row.change)"
                >({{ signed(row.change) }})</span
              >
            </span>
          </div>
          @if (row.spent > 0) {
            <p class="mt-1 text-[12px] text-ink-3">
              <span appSensitive="xs">{{ euros(row.spent) }}</span> spent so far
            </p>
          }
        </li>
      }
    </ul>

    <div class="mt-3 grid grid-cols-2 gap-2">
      <button
        type="button"
        [class]="buttonSecondary"
        [disabled]="rows().length >= maxMonths"
        (click)="addMonth()"
      >
        Add a month
      </button>
      <button
        type="button"
        [class]="buttonSecondary"
        [disabled]="rows().length <= 1"
        (click)="removeMonth()"
      >
        Remove a month
      </button>
    </div>

    <div class="plan-ending mt-5 flex items-end justify-between gap-4">
      <p class="text-[13px] text-ink-2">By the end of {{ lastLabel() }}</p>
      <p class="text-right" appSensitive="sm">
        <span class="type-wide block text-[26px] font-bold leading-none" [class]="endingTone()">
          {{ euros(ending()) }}
        </span>
        <span class="mt-1.5 block text-[12px] text-ink-3">{{ comparedWithNow() }}</span>
      </p>
    </div>

    <section class="mt-5 border-t border-ink/10 pt-4" aria-labelledby="what-if-aim">
      <h3 id="what-if-aim" class="text-[13px] font-medium text-ink-2">Aim for an average of</h3>
      <div class="mt-2 flex flex-wrap items-center gap-2">
        @for (option of aimOptions(); track option.note) {
          <button
            type="button"
            [class]="pill(aim() === option.value)"
            [attr.aria-pressed]="aim() === option.value"
            (click)="pickAim(option.value)"
          >
            <span appSensitive="xs">{{ euros(option.value) }}</span> {{ option.note }}
          </button>
        }
        <span
          class="flex min-h-11 items-center gap-1 rounded-xl border border-edge px-3 transition-colors focus-within:border-ember"
        >
          <span class="text-[14px] text-ink-3" aria-hidden="true">€</span>
          <input
            type="text"
            inputmode="decimal"
            autocomplete="off"
            maxlength="7"
            placeholder="Other"
            aria-label="Another average to aim for, in euros"
            class="plan-aim w-16 bg-transparent text-ink tabular-nums placeholder:text-ink-4 focus-visible:outline-none"
            [value]="aimText()"
            appSensitive="xs"
            (input)="typeAim($any($event.target).value)"
          />
        </span>
      </div>
      <p role="status" class="mt-3 text-[13px] text-ink-2 empty:hidden" appSensitive="xs">
        {{ outOfReach() }}
      </p>
    </section>
  `,
})
export class CategoryWhatIfComponent {
  protected readonly maxMonths = MAX_WHAT_IF_MONTHS;
  protected readonly stepButton =
    'flex size-11 shrink-0 items-center justify-center text-ink-2 transition-colors hover:text-ink disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer';
  protected readonly buttonSecondary = BUTTON_SECONDARY;

  private readonly decimal = new DecimalPipe('en-US');
  private readonly state = inject(ExpenseStateService);

  /** A category from the All time breakdown. */
  readonly category = input.required<CategorySpend>();

  private readonly today = new Date();
  private readonly currentMonth = monthKeyOf(this.today);

  /** The amounts set by hand, one per planned month. An aim covers them while it is on. */
  private readonly amounts = signal<readonly number[]>([0]);
  readonly aim = signal<number | null>(null);
  readonly aimText = signal('');
  /** The field being typed in keeps its own text, so "5" isn't corrected on the way to "50". */
  readonly typing = signal<{ index: number; text: string } | null>(null);

  readonly label = computed(() => categoryLabel(this.category().name));

  private readonly base = computed(() =>
    whatIfBase(this.state.expensesQuery.data() ?? [], this.category().name, this.today),
  );
  readonly now = computed(() => {
    const { total, count } = this.base();
    return count > 0 ? Math.round(total / count) : 0;
  });

  private readonly minimums = computed(() => this.amounts().map((_, i) => this.minimumAt(i)));

  private readonly byHand = computed(() =>
    this.amounts().map((amount, i) => Math.max(amount, this.minimums()[i])),
  );

  private readonly aimed = computed(() => {
    const aim = this.aim();
    return aim === null ? null : amountsForAim(this.base(), this.minimums(), aim);
  });

  private readonly plan = computed<readonly number[]>(() => {
    if (this.aim() !== null) return this.aimed() ?? this.minimums();
    return this.byHand();
  });

  readonly rows = computed<PlanRow[]>(() => {
    const plan = this.plan();
    const steps = planAverages(this.base(), plan);
    const typing = this.typing();
    return plan.map((amount, i) => ({
      label: this.monthLabel(i),
      spent: this.minimums()[i],
      amount,
      text: typing?.index === i ? typing.text : String(amount),
      ...steps[i],
    }));
  });

  readonly lastLabel = computed(() => this.monthLabel(this.amounts().length - 1));
  readonly ending = computed(() => this.rows()[this.rows().length - 1].average);

  readonly endingTone = computed(() => {
    const budget = this.category().budget;
    if (budget === null) return 'text-ink';
    return this.ending() > budget ? 'text-cherry' : 'text-avocado';
  });

  readonly comparedWithNow = computed(() => {
    const change = this.ending() - this.now();
    if (change === 0) return 'Same as now';
    return `${this.euros(Math.abs(change))} ${change < 0 ? 'less' : 'more'} than now`;
  });

  /** The budget, and the average from before the last finished month when that month raised it. */
  readonly aimOptions = computed<AimOption[]>(() => {
    const { budget, monthlyAverage, previousMonthlyAverage: before } = this.category();
    const options: AimOption[] = [];
    if (budget !== null && budget > 0) options.push({ value: budget, note: 'budget' });
    if (
      before !== null &&
      monthlyAverage !== null &&
      before < monthlyAverage &&
      before !== budget
    ) {
      options.push({ value: before, note: `before ${this.monthLabel(-1)}` });
    }
    return options;
  });

  readonly outOfReach = computed(() => {
    const aim = this.aim();
    if (aim === null || this.aimed() !== null) return '';
    const months = monthsToReach(
      this.base(),
      (i) => this.minimumAt(i),
      aim,
      this.amounts().length + 1,
    );
    const wait =
      months === null ? 'It takes more than a year.' : `It takes at least ${months} months.`;
    return `${this.euros(aim)} isn't possible by the end of ${this.lastLabel()}. Spending nothing more gets you to ${this.euros(this.ending())}. ${wait}`;
  });

  type(index: number, value: string): void {
    const text = normalizeDecimalInput(value);
    this.typing.set({ index, text });
    this.setAmount(index, Math.round(parseDecimalInput(text) * 100) / 100);
  }

  /** To the next round €10, up or down. */
  step(index: number, direction: 1 | -1): void {
    const amount = this.plan()[index];
    const next =
      direction === 1
        ? (Math.floor(amount / STEP) + 1) * STEP
        : (Math.ceil(amount / STEP) - 1) * STEP;
    this.typing.set(null);
    this.setAmount(index, next);
  }

  addMonth(): void {
    const amounts = this.byHand();
    if (amounts.length >= this.maxMonths) return;
    this.typing.set(null);
    this.amounts.set([...amounts, amounts[amounts.length - 1]]);
  }

  removeMonth(): void {
    if (this.amounts().length <= 1) return;
    this.typing.set(null);
    this.amounts.set(this.byHand().slice(0, -1));
  }

  pickAim(value: number): void {
    this.aimText.set('');
    this.setAim(this.aim() === value ? null : value);
  }

  typeAim(value: string): void {
    const text = normalizeDecimalInput(value);
    this.aimText.set(text);
    this.setAim(text === '' ? null : Math.max(0, parseDecimalInput(text)));
  }

  euros(value: number): string {
    return `€${this.decimal.transform(value, Number.isInteger(value) ? '1.0-0' : '1.2-2')}`;
  }

  signed(change: number): string {
    if (change === 0) return '€0';
    return `${change > 0 ? '+' : '−'}${this.euros(Math.abs(change))}`;
  }

  changeTone(change: number): string {
    return change > 0 ? 'text-cherry' : change < 0 ? 'text-avocado' : 'text-ink-3';
  }

  pill(active: boolean): string {
    return `${PILL_BASE} ${active ? ACTIVE_PILL : IDLE_PILL}`;
  }

  /** Leaves the amounts set by hand alone, so clearing the aim brings them back. */
  private setAim(aim: number | null): void {
    this.typing.set(null);
    this.aim.set(aim);
  }

  /** An amount set by hand ends the aim; the other months keep what it had filled in. */
  private setAmount(index: number, amount: number): void {
    this.amounts.set(this.plan().map((current, i) => (i === index ? amount : current)));
    this.aim.set(null);
    this.aimText.set('');
  }

  private minimumAt(index: number): number {
    const recorded = this.base().recorded.get(monthKeyAfter(this.currentMonth, index)) ?? 0;
    return Math.max(0, Math.round(recorded * 100) / 100);
  }

  private monthLabel(index: number): string {
    return formatMonthKey(monthKeyAfter(this.currentMonth, index));
  }
}
