import { Component, computed, inject, input, model, signal } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { SensitiveDirective } from '../../utils/sensitive.directive';
import { injectQuery } from '@tanstack/angular-query-experimental';
import { Adjustment } from '../../models/adjustments.model';
import { Expense } from '../../models/expenses.model';
import { CategorySpend } from '../../services/expense-state.service';
import { TransactionService, monthTransactionsKey } from '../../services/transaction-service';
import { CategoryBreakdownItemComponent } from './category-breakdown-item';
import { MonthBreakdownComponent } from '../month-breakdown/month-breakdown.component';
import { EditTransactionComponent } from '../edit-transaction.component/edit-transaction.component';
import { SheetComponent } from '../sheet/sheet';
import { Transaction } from '../../models/transaction.model';
import { STATUS_RANK, budgetStatus, categoryLabel } from '../../utils/period-pace';
import { SEGMENT_BASE, SEGMENT_FRAME, SEGMENT_OFF, SEGMENT_ON } from '../../utils/pill-styles';
import {
  CATEGORY_SORTS,
  CategorySort,
  isCategorySort,
  sortCategories,
} from '../../utils/category-sort';
import { CategorySortMenuComponent } from './category-sort-menu';
import {
  CategoryScope,
  CategoryScopeSwitchComponent,
} from '../category-scope-switch/category-scope-switch';

const SORT_STORAGE_KEY = 'categorySort';

function readStoredSort(): CategorySort {
  try {
    const stored = localStorage.getItem(SORT_STORAGE_KEY);
    return isCategorySort(stored) ? stored : 'default';
  } catch {
    return 'default';
  }
}

@Component({
  selector: 'app-category-breakdown',
  standalone: true,
  imports: [
    DecimalPipe,
    SensitiveDirective,
    CategoryBreakdownItemComponent,
    CategorySortMenuComponent,
    CategoryScopeSwitchComponent,
    EditTransactionComponent,
    MonthBreakdownComponent,
    SheetComponent,
  ],
  host: { class: 'block' },
  template: `
    <section aria-labelledby="categories-heading">
      <div class="flex min-h-11 items-center justify-between gap-3">
        <div class="flex min-w-0 items-center gap-1">
          @if (scope(); as current) {
            <app-category-scope-switch
              [scope]="current"
              (scopeChange)="scope.set($event)"
              [label]="viewMode() === 'month' && showMonthView() ? 'Months' : 'Monthly categories'"
            />
          } @else {
            <h2
              id="categories-heading"
              class="type-wide text-[13px] font-semibold uppercase text-ink-2"
            >
              {{ viewMode() === 'month' && showMonthView() ? 'Months' : 'Categories' }}
            </h2>
          }
          @if (!(viewMode() === 'month' && showMonthView())) {
            <app-category-sort-menu [value]="sort()" (changed)="setSort($event)" />
          }
        </div>

        @if (showMonthView()) {
          <div role="group" aria-label="Group by" [class]="segmentFrame + ' grid-cols-2'">
            @for (mode of modes; track mode.id) {
              <button
                type="button"
                [class]="segment(viewMode() === mode.id) + ' px-3.5'"
                [attr.aria-pressed]="viewMode() === mode.id"
                (click)="viewMode.set(mode.id)"
              >
                {{ mode.label }}
              </button>
            }
          </div>
        } @else if (budgetLeft(); as left) {
          <p
            class="budget-left text-[13px]"
            [class]="left.amount < 0 ? 'text-cherry' : 'text-ink-3'"
            appSensitive="xs"
          >
            €{{ abs(left.amount) | number: '1.2-2' }} {{ left.label }}
          </p>
        }
      </div>

      @if (viewMode() === 'month' && showMonthView()) {
        <app-month-breakdown class="mt-2 block" [months]="months()" [adjustments]="adjustments()" />
      } @else {
        <div class="mt-2 divide-y divide-ink/10 border-t border-ink/10">
          @for (category of activeCategories(); track category.name) {
            <app-category-breakdown-item
              [category]="category"
              [monthName]="monthName()"
              [pace]="pace()"
              [transactionCount]="transactionCounts()[category.name] ?? 0"
              [showPercent]="percentSort()"
              [expanded]="expandedCategory() === category.name"
              [dimmed]="expandedCategory() !== null && expandedCategory() !== category.name"
              (toggle)="toggleCategory(category.name)"
              (selectTransaction)="selectedTransaction.set($event)"
            />
          }

          @if (quietCategories().length) {
            @if (showQuiet()) {
              @for (category of quietCategories(); track category.name) {
                <app-category-breakdown-item
                  [category]="category"
                  [monthName]="monthName()"
                  [pace]="pace()"
                  [transactionCount]="0"
                  [expanded]="expandedCategory() === category.name"
                  [dimmed]="expandedCategory() !== null && expandedCategory() !== category.name"
                  (toggle)="toggleCategory(category.name)"
                  (selectTransaction)="selectedTransaction.set($event)"
                />
              }
            }
            <button
              type="button"
              class="flex min-h-12 w-full items-center justify-between gap-3 text-left text-[13px] text-ink-3 hover:text-ink cursor-pointer"
              [attr.aria-expanded]="showQuiet()"
              (click)="showQuiet.update((v) => !v)"
            >
              <span>
                {{ showQuiet() ? 'Hide' : quietCategories().length + ' quiet' }} ·
                <span class="text-ink-4">{{ quietNames() }}</span>
              </span>
              <svg
                class="size-3.5 shrink-0 transition-transform duration-200"
                [class.rotate-180]="showQuiet()"
                viewBox="0 0 20 20"
                fill="currentColor"
                aria-hidden="true"
              >
                <path
                  fill-rule="evenodd"
                  d="M5.23 7.21a.75.75 0 011.06.02L10 11.17l3.71-3.94a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z"
                  clip-rule="evenodd"
                />
              </svg>
            </button>
          }
        </div>
      }
    </section>

    @if (selectedTransaction(); as transaction) {
      <app-sheet label="Edit transaction" (closed)="selectedTransaction.set(null)">
        <app-edit-transaction
          [transaction]="transaction"
          (back)="selectedTransaction.set(null)"
          (updated)="selectedTransaction.set(null)"
          (deleted)="selectedTransaction.set(null)"
        />
      </app-sheet>
    }
  `,
})
export class CategoryBreakdownComponent {
  protected readonly segmentFrame = SEGMENT_FRAME;

  segment(active: boolean): string {
    return `${SEGMENT_BASE} ${active ? SEGMENT_ON : SEGMENT_OFF}`;
  }

  private readonly transactionService = inject(TransactionService);

  readonly categories = input.required<CategorySpend[]>();
  readonly monthName = input<string>('');
  readonly months = input<Expense[]>([]);
  readonly adjustments = input<Adjustment[]>([]);
  /** Share of the month gone by today; drives "ahead of pace" and the stripe notches. */
  readonly pace = input<number | null>(null);

  /** On Overview › All time: which list shows, monthly or trips. Null elsewhere (plain heading). */
  readonly scope = model<CategoryScope | null>(null);

  readonly viewMode = signal<'category' | 'month'>('category');
  readonly modes = [
    { id: 'category' as const, label: 'Category' },
    { id: 'month' as const, label: 'Month' },
  ];

  readonly showMonthView = computed(() => this.months().length > 0);

  /**
   * For a month: the budget left (all budgets minus everything spent), the same maths as the
   * month bar. "left on budget" while the month runs, "under budget" once it's closed.
   */
  readonly budgetLeft = computed<{ amount: number; label: string } | null>(() => {
    const categories = this.categories();
    if (!categories.length || categories.some((c) => c.isAllTime)) return null;
    const budget = categories.reduce((sum, c) => sum + (c.budget ?? 0), 0);
    if (budget <= 0) return null;
    const amount = budget - categories.reduce((sum, c) => sum + c.amount, 0);
    if (amount < 0) return { amount, label: 'over budget' };
    return { amount, label: this.pace() === 1 ? 'under budget' : 'left on budget' };
  });

  abs(value: number): number {
    return Math.abs(value);
  }

  readonly expandedCategory = signal<string | null>(null);
  readonly selectedTransaction = signal<Transaction | null>(null);
  readonly showQuiet = signal(false);

  /** The chosen row order, remembered on this device for both the month and all-time lists. */
  readonly sort = signal<CategorySort>(readStoredSort());
  /** "Most over budget" and "Furthest under budget" rank by share of budget, so rows show it. */
  readonly percentSort = computed(
    () => CATEGORY_SORTS.find((option) => option.id === this.sort())?.percent === true,
  );

  setSort(sort: CategorySort): void {
    this.sort.set(sort);
    try {
      localStorage.setItem(SORT_STORAGE_KEY, sort);
    } catch {
      // Private browsing can refuse storage; the order still applies for this visit.
    }
  }

  /** Rows in the chosen order; categories with nothing spent fold away below whatever the order. */
  readonly sortedCategories = computed(() => {
    const pace = this.pace();
    return sortCategories(this.categories(), this.sort()).map((category) => {
      const status = category.isAllTime
        ? category.amount <= 0
          ? 'quiet'
          : category.isOverBudget
            ? 'over'
            : 'ok'
        : budgetStatus(category.amount, category.budget, pace);
      return { category, rank: STATUS_RANK[status] };
    });
  });

  readonly activeCategories = computed(() =>
    this.sortedCategories()
      .filter((entry) => entry.rank !== STATUS_RANK.quiet)
      .map((entry) => entry.category),
  );

  readonly quietCategories = computed(() =>
    this.sortedCategories()
      .filter((entry) => entry.rank === STATUS_RANK.quiet)
      .map((entry) => entry.category),
  );

  readonly quietNames = computed(() =>
    this.quietCategories()
      .map((category) => categoryLabel(category.name))
      .join(', '),
  );

  // Shares the cached month query with Recent Transactions and the Add tab's quick-picks,
  // so counting costs no extra reads. Saves refresh it through the ['expenses'] invalidation.
  private readonly monthQuery = injectQuery(() => ({
    queryKey: monthTransactionsKey(this.monthName()),
    enabled: !!this.monthName() && this.categories().length > 0,
    queryFn: () => this.transactionService.fetchMonthTransactions(this.monthName()),
  }));

  /** Transactions per category for the month, trip ones included (matches the transaction grid). */
  readonly transactionCounts = computed<Record<string, number>>(() => {
    if (!this.monthName()) return {};
    const counts: Record<string, number> = {};
    for (const transaction of this.monthQuery.data() ?? []) {
      counts[transaction.category] = (counts[transaction.category] ?? 0) + 1;
    }
    return counts;
  });

  toggleCategory(name: string): void {
    this.expandedCategory.update((current) => (current === name ? null : name));
  }
}
