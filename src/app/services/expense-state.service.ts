import { Injectable, inject, signal, computed } from '@angular/core';
import { ExpenseService } from './expense-service';
import { Expense } from '../models/expenses.model';
import { BudgetSettingsService } from './budget-settings.service';

export interface CategorySpend {
  name: string;
  amount: number;
  monthlyAverage: number | null;
  /** All time: the monthly average before the newest finished month counted; null without one. */
  previousMonthlyAverage: number | null;
  isAllTime: boolean;
  percentage: number;
  budget: number | null;
  overallBudget: number | null;
  isOverBudget: boolean;
}

export type AppTab = 'monthly' | 'overview' | 'create' | 'splitz' | 'settings';

/** Which period the Budget tab shows. */
export type BudgetMode = 'month' | 'trips' | 'oneoffs' | 'alltime';

export interface CategorySubcategoryOption {
  id: number;
  name: string;
  label: string;
}

export const TICKET_SUBCATEGORY_OPTIONS: CategorySubcategoryOption[] = [
  { id: 1, name: 'theatre', label: '🎭 Theatre' },
  { id: 2, name: 'movies', label: '🎬 Movies' },
  { id: 6, name: 'concert', label: '🎤 Concert' },
  { id: 3, name: 'standUp', label: '🤣 Stand Up' },
  { id: 4, name: 'escape', label: '🎃 Escape Room' },
  { id: 5, name: 'misc', label: '❓ Misc' },
];

export const GAMING_SUBCATEGORY_OPTIONS: CategorySubcategoryOption[] = [
  { id: 7, name: 'newRelease', label: '🎮 New Release' },
  { id: 8, name: 'olderTitle', label: '🕹️ Older Title' },
  { id: 9, name: 'subscription', label: '🔄 Subscription' },
  { id: 10, name: 'peripheral', label: '👾 Peripheral' },
  { id: 11, name: 'dlc', label: '🧩 DLC' },
];

export const UTILITIES_SUBCATEGORY_OPTIONS: CategorySubcategoryOption[] = [
  { id: 12, name: 'electricity', label: '⚡ Electricity' },
  { id: 13, name: 'maintenance', label: '🧑‍🔧 Maintenance' },
  { id: 14, name: 'internet', label: '🌐 Internet' },
  { id: 15, name: 'mobile', label: '📱 Mobile' },
  { id: 16, name: 'water', label: '🚰 Water' },
  { id: 17, name: 'other', label: '⭐ Other' },
  { id: 18, name: 'taxes', label: '🧾 Taxes' },
];

export const CATEGORY_SUBCATEGORY_OPTIONS: Record<string, CategorySubcategoryOption[]> = {
  Tickets: TICKET_SUBCATEGORY_OPTIONS,
  Gaming: GAMING_SUBCATEGORY_OPTIONS,
  Utilities: UTILITIES_SUBCATEGORY_OPTIONS,
};

export function categoryRequiresSubcategory(category: string): boolean {
  return (CATEGORY_SUBCATEGORY_OPTIONS[category] ?? []).length > 0;
}

export function getSubcategoryOptions(category: string): CategorySubcategoryOption[] {
  return CATEGORY_SUBCATEGORY_OPTIONS[category] ?? [];
}

export function getSubcategoryMetaById(
  category: string,
  subCategoryId?: number | null,
): CategorySubcategoryOption | undefined {
  if (subCategoryId == null) {
    return undefined;
  }

  return getSubcategoryOptions(category).find((option) => option.id === Number(subCategoryId));
}

export function getSubcategoryMetaByName(
  category: string,
  subCategory?: string | null,
): CategorySubcategoryOption | undefined {
  if (!subCategory) {
    return undefined;
  }

  return getSubcategoryOptions(category).find(
    (option) => option.name.toLowerCase() === String(subCategory).toLowerCase(),
  );
}

export const CATEGORY_BUDGETS: Record<string, number | null> = {
  Supermarket: 280,
  Medical: 200,
  Personal: 200,
  EatingOut: 130,
  Utilities: 110,
  Takeaway: 100,
  Tickets: 75,
  Gaming: 75,
  Cats: 50,
  Travel: 30,
  Subscriptions: 15,
  Gym: 65,
};

export const CATEGORY_NAMES = Object.keys(CATEGORY_BUDGETS);

export const CATEGORY_META: Record<string, { emoji: string; classes: string }> = {
  Supermarket: {
    emoji: '🛒',
    classes: 'bg-raised text-ink-2 border border-edge',
  },
  Medical: {
    emoji: '❤️‍🩹',
    classes: 'bg-raised text-ink-2 border border-edge',
  },
  Personal: {
    emoji: '👤',
    classes: 'bg-raised text-ink-2 border border-edge',
  },
  EatingOut: {
    emoji: '🍽️',
    classes: 'bg-raised text-ink-2 border border-edge',
  },
  Utilities: {
    emoji: '💡',
    classes: 'bg-raised text-ink-2 border border-edge',
  },
  Takeaway: {
    emoji: '🥡',
    classes: 'bg-raised text-ink-2 border border-edge',
  },
  Tickets: {
    emoji: '🎟️',
    classes: 'bg-raised text-ink-2 border border-edge',
  },
  Gaming: {
    emoji: '🎮',
    classes: 'bg-raised text-ink-2 border border-edge',
  },
  Cats: {
    emoji: '🐱',
    classes: 'bg-raised text-ink-2 border border-edge',
  },
  Travel: {
    emoji: '🚅',
    classes: 'bg-raised text-ink-2 border border-edge',
  },
  Subscriptions: {
    emoji: '📺',
    classes: 'bg-raised text-ink-2 border border-edge',
  },
  Gym: {
    emoji: '🏋️',
    classes: 'bg-raised text-ink-2 border border-edge',
  },
  'Plane Tickets': {
    emoji: '🎫',
    classes: 'bg-raised text-ink-2 border border-edge',
  },
  Accommodation: {
    emoji: '🏨',
    classes: 'bg-raised text-ink-2 border border-edge',
  },
  Food: {
    emoji: '🍽️',
    classes: 'bg-raised text-ink-2 border border-edge',
  },
  Transportation: {
    emoji: '🚅',
    classes: 'bg-raised text-ink-2 border border-edge',
  },
  Gifts: {
    emoji: '🎁',
    classes: 'bg-raised text-ink-2 border border-edge',
  },
  Activities: {
    emoji: '🎉',
    classes: 'bg-raised text-ink-2 border border-edge',
  },
  Attractions: {
    emoji: '🏛️',
    classes: 'bg-raised text-ink-2 border border-edge',
  },
  Splurge: {
    emoji: '🤑',
    classes: 'bg-raised text-ink-2 border border-edge',
  },
  Miscellaneous: {
    emoji: '✨',
    classes: 'bg-raised text-ink-2 border border-edge',
  },
};

export function getCategoryMeta(name: string): { emoji: string; classes: string } {
  return (
    CATEGORY_META[name] ?? {
      emoji: '•',
      classes: 'bg-raised text-ink-2 border border-edge',
    }
  );
}

export const TRIP_CATEGORY_NAMES = [
  'Plane Tickets',
  'Accommodation',
  'Food',
  'Transportation',
  'Gifts',
  'Activities',
  'Attractions',
  'Splurge',
  'Miscellaneous',
];

export const DEFAULT_TOTAL_WAGE = 1600;

@Injectable({
  providedIn: 'root',
})
export class ExpenseStateService {
  private expenseService = inject(ExpenseService);
  private readonly budgetSettingsService = inject(BudgetSettingsService);

  private getTimestamp(monthName: string): number {
    if (!monthName) return 0;

    const months: Record<string, number> = {
      January: 0,
      February: 1,
      March: 2,
      April: 3,
      May: 4,
      June: 5,
      July: 6,
      August: 7,
      September: 8,
      October: 9,
      November: 10,
      December: 11,
    };

    const [month, year] = monthName.split(' ');
    const monthIndex = months[month] ?? 0;
    const yearNum = parseInt(year, 10) || 1970;

    // Explicit constructor: new Date(year, monthIndex, day) works on every browser
    return new Date(yearNum, monthIndex, 1).getTime();
  }

  readonly expensesQuery = this.expenseService.getExpensesQuery();

  // Internal state
  readonly selectedExpenseId = signal<string | null>(null);
  readonly activeTab = signal<AppTab>('monthly');
  readonly budgetMode = signal<BudgetMode>('month');
  private readonly lastSelectedMonthId = signal<string | null>(null);

  readonly processedExpenses = computed<Expense[]>(() => {
    const rawList = this.expensesQuery.data() ?? [];
    if (!rawList.length) return [];

    // Sort by ID descending (converting to Number ensures '10' sorts correctly against '2')
    // const sortedList = [...rawList].sort((a, b) => Number(b.id) - Number(a.id));
    const sortedList = [...rawList].sort((a, b) => {
      return this.getTimestamp(b.MonthName) - this.getTimestamp(a.MonthName);
    });

    // Create the base aggregated record
    const aggregatedRecord: Expense = {
      id: 'ALL',
      MonthName: 'All Time',
      TotalWage: 0,
      Supermarket: 0,
      Medical: 0,
      Personal: 0,
      Utilities: 0,
      EatingOut: 0,
      Takeaway: 0,
      Tickets: 0,
      Gaming: 0,
      Cats: 0,
      Travel: 0,
      Subscriptions: 0,
      Gym: 0,
    };

    // Accumulate the totals for every month
    for (const expense of rawList) {
      aggregatedRecord.Supermarket += Number(expense.Supermarket) || 0;
      aggregatedRecord.Medical += Number(expense.Medical) || 0;
      aggregatedRecord.Personal += Number(expense.Personal) || 0;
      aggregatedRecord.Utilities += Number(expense.Utilities) || 0;
      aggregatedRecord.EatingOut += Number(expense.EatingOut) || 0;
      aggregatedRecord.Takeaway += Number(expense.Takeaway) || 0;
      aggregatedRecord.Tickets += Number(expense.Tickets) || 0;
      aggregatedRecord.Gaming += Number(expense.Gaming) || 0;
      aggregatedRecord.Cats += Number(expense.Cats) || 0;
      aggregatedRecord.Travel += Number(expense.Travel) || 0;
      aggregatedRecord.Subscriptions += Number(expense.Subscriptions) || 0;
      aggregatedRecord.Gym += Number(expense.Gym) || 0;
      aggregatedRecord.TotalWage += Number(expense.TotalWage) || 0;
    }

    // Prepend the aggregated record to the sorted list
    return [aggregatedRecord, ...sortedList];
  });

  // Dynamically detect the month with the highest ID (the most recent month)
  readonly latestMonthExpense = computed<Expense | null>(() => {
    const months = this.processedExpenses().filter((e) => e.id !== 'ALL');
    if (!months.length) return null;

    return months.reduce((latest, e) => (Number(e.id) > Number(latest.id) ? e : latest), months[0]);
  });

  // Derived state computations
  readonly selectedExpense = computed(() => {
    const list = this.processedExpenses();
    if (!list.length) return null;

    const currentId = this.selectedExpenseId();
    if (currentId) {
      return list.find((e) => e.id === currentId) ?? this.latestMonthExpense() ?? list[0];
    }

    return this.latestMonthExpense() ?? list[0];
  });

  readonly categoryBreakdown = computed<CategorySpend[]>(() => {
    const expense = this.selectedExpense();
    if (!expense) return [];

    const rawList = this.expensesQuery.data() ?? [];
    return this.buildCategoryBreakdown(expense, rawList);
  });

  readonly allTimeCategoryBreakdown = computed<CategorySpend[]>(() => {
    const allTimeExpense = this.processedExpenses().find((expense) => expense.id === 'ALL');
    if (!allTimeExpense) return [];

    return this.buildCategoryBreakdown(allTimeExpense, this.expensesQuery.data() ?? []);
  });

  private buildCategoryBreakdown(expense: Expense, rawList: Expense[]): CategorySpend[] {
    const totalMonthsCount = rawList.length;
    const isAllTime = expense.id === 'ALL';

    // The monthly average leaves out the calendar month in progress, since it is incomplete.
    // If that month has no record yet, every month counts.
    const now = new Date();
    const currentMonthName = `${now.toLocaleString('en-US', { month: 'long' })} ${now.getFullYear()}`;
    const currentMonthExpense = rawList.find((e) => e.MonthName === currentMonthName) ?? null;

    // The newest finished month. "Previously" is the average from before it counted, so the start
    // of a month shows what the month just gone did to each category.
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
    const lastFinished = isAllTime
      ? rawList
          .filter((e) => this.getTimestamp(e.MonthName) < startOfMonth)
          .reduce<Expense | null>(
            (latest, e) =>
              !latest || this.getTimestamp(e.MonthName) > this.getTimestamp(latest.MonthName)
                ? e
                : latest,
            null,
          )
      : null;

    const excludedKeys = ['id', 'MonthName', 'TotalWage'];
    const entries = Object.entries(expense).filter(([key]) => !excludedKeys.includes(key));
    const total = entries.reduce((sum, [_, val]) => sum + (Number(val) || 0), 0);

    return entries.map(([name, val]) => {
      const amount = Number(val) || 0;
      const currentMonthValue = Number(currentMonthExpense?.[name as keyof Expense] ?? 0);
      const amountExcludingCurrent = isAllTime ? Math.max(0, amount - currentMonthValue) : amount;
      const monthsExcludingCurrent = Math.max(0, totalMonthsCount - (currentMonthExpense ? 1 : 0));
      // Whole euros, so a month that moves an average by a euro or two still shows.
      const monthlyAverage =
        isAllTime && monthsExcludingCurrent > 0
          ? Math.round(amountExcludingCurrent / monthsExcludingCurrent)
          : null;
      const lastFinishedValue = Number(lastFinished?.[name as keyof Expense] ?? 0);
      const previousMonthlyAverage =
        lastFinished && monthsExcludingCurrent > 1
          ? Math.round(
              Math.max(0, amountExcludingCurrent - lastFinishedValue) /
                (monthsExcludingCurrent - 1),
            )
          : null;
      // A month is judged by the budget it had; All Time by today's, to show what needs changing.
      const budget = isAllTime
        ? this.budgetSettingsService.getCategoryBudget(name)
        : this.budgetSettingsService.getCategoryBudget(name, expense.MonthName);
      // For All Time, compare the normalized monthly average against the budget
      // instead of scaling the budget up, so it stays intuitive as a target.
      const comparisonAmount = monthlyAverage ?? amount;
      const isOverBudget = budget !== null && comparisonAmount > budget;
      const overallBudget = isAllTime && budget !== null ? budget * totalMonthsCount : null;

      return {
        name,
        amount,
        monthlyAverage,
        previousMonthlyAverage,
        isAllTime,
        percentage: total > 0 ? (amount / total) * 100 : 0,
        budget,
        overallBudget,
        isOverBudget,
      };
    });
  }

  readonly totalMonthlySpend = computed(() => {
    return this.categoryBreakdown().reduce((sum, item) => sum + item.amount, 0);
  });

  readonly selectedTotalWage = computed(() => {
    return Number(this.selectedExpense()?.TotalWage) || 0;
  });

  /** The 'ALL' record: every month added up. Read directly, so All time never moves Budget's month. */
  readonly allTimeExpense = computed(
    () => this.processedExpenses().find((expense) => expense.id === 'ALL') ?? null,
  );

  readonly allTimeMonthlySpend = computed(() =>
    this.allTimeCategoryBreakdown().reduce((sum, item) => sum + item.amount, 0),
  );

  readonly allTimeWage = computed(() => Number(this.allTimeExpense()?.TotalWage) || 0);

  readonly dateRangeInfo = computed(() => {
    const rawList = this.expensesQuery.data() ?? [];
    if (!rawList.length) return null;

    const sorted = [...rawList].sort(
      (a, b) => this.getTimestamp(a.MonthName) - this.getTimestamp(b.MonthName),
    );

    return {
      count: sorted.length,
      first: sorted[0].MonthName,
      last: sorted[sorted.length - 1].MonthName,
    };
  });

  selectMonth(id: string): void {
    this.selectedExpenseId.set(id);
    if (id !== 'ALL') {
      this.lastSelectedMonthId.set(id);
    }
  }

  setActiveTab(tab: AppTab): void {
    // A different tab starts at the top, not where the last one was scrolled to.
    if (tab !== this.activeTab() && typeof window !== 'undefined') window.scrollTo({ top: 0 });
    this.activeTab.set(tab);
  }

  /** Budget's switch. All time selects the 'ALL' entry; leaving it returns to the last month. */
  setBudgetMode(mode: BudgetMode): void {
    this.budgetMode.set(mode);

    if (mode === 'alltime') {
      this.selectedExpenseId.set('ALL');
    } else if (this.selectedExpenseId() === 'ALL') {
      this.selectedExpenseId.set(
        this.lastSelectedMonthId() ?? this.latestMonthExpense()?.id ?? null,
      );
    }
  }
}
