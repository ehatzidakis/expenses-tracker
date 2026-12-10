import { ComponentFixture, TestBed } from '@angular/core/testing';

import type { Adjustment } from '../../models/adjustments.model';
import { QueryClient } from '@tanstack/angular-query-experimental';
import { TransactionService } from '../../services/transaction-service';
import { SinglesViewComponent } from './singles-view';

function adj(id: string, adjType: boolean, amount: number, start: string): Adjustment {
  return { id, title: id, adjType, amount, startDate: new Date(start), endDate: new Date(start) };
}

const LIST: Adjustment[] = [
  adj('Bonus', true, 800, '2026-06-10'),
  adj('Car', false, 320, '2026-03-02'),
  adj('TV', false, 600, '2025-01-15'),
];

describe('SinglesViewComponent', () => {
  let component: SinglesViewComponent;
  let fixture: ComponentFixture<SinglesViewComponent>;
  let el: HTMLElement;

  const query = (testId: string) =>
    el.querySelector<HTMLButtonElement>(`[data-testid="${testId}"]`);
  const yearOptions = () =>
    Array.from(el.querySelectorAll<HTMLButtonElement>('[data-testid="year-option"]'));
  const cardTitles = () =>
    Array.from(el.querySelectorAll('app-adjustment-card .truncate')).map((s) =>
      s.textContent?.trim(),
    );
  const totalsText = () => query('singles-totals')?.textContent?.replace(/\s+/g, ' ').trim();

  async function click(button: HTMLElement | null) {
    button!.click();
    await fixture.whenStable();
  }

  beforeEach(async () => {
    localStorage.removeItem('stealth_mode_enabled');
    await TestBed.configureTestingModule({
      imports: [SinglesViewComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(SinglesViewComponent);
    component = fixture.componentInstance;
    el = fixture.nativeElement;
    fixture.componentRef.setInput('adjustments', LIST);
    await fixture.whenStable();
  });

  it('shows every single and the all-in totals with no filter', () => {
    expect(cardTitles()).toEqual(['Bonus', 'Car', 'TV']);
    expect(totalsText()).toBe('3 one-offs · all years In €800.00 Out €920.00 Net −€120.00');
    expect(query('year-toggle')?.textContent?.trim()).toBe('All years');
  });

  it('switches the type filter and back to all', async () => {
    await click(query('filter-subtraction'));
    expect(component.type()).toBe('subtraction');
    expect(cardTitles()).toEqual(['Car', 'TV']);
    expect(totalsText()).toBe('2 one-offs · all years €920.00 Spent');

    await click(query('filter-all'));
    expect(component.type()).toBeNull();
    expect(cardTitles()).toEqual(['Bonus', 'Car', 'TV']);
  });

  it('picks and clears a year from the dropdown, combined with type', async () => {
    await click(query('filter-subtraction'));
    await click(query('year-toggle'));

    expect(yearOptions().map((b) => b.textContent?.trim())).toEqual(['All years', '2026', '2025']);

    await click(yearOptions()[1]);
    expect(component.year()).toBe(2026);
    expect(query('year-menu')).toBeNull();
    expect(query('year-toggle')?.textContent?.trim()).toBe('2026');
    expect(cardTitles()).toEqual(['Car']);
    expect(totalsText()).toBe('1 one-off · 2026 €320.00 Spent');

    await click(query('year-toggle'));
    await click(yearOptions()[0]);
    expect(component.year()).toBeNull();
    expect(cardTitles()).toEqual(['Car', 'TV']);
  });

  it('shows a clear-filters state when nothing matches', async () => {
    await click(query('filter-addition'));
    await click(query('year-toggle'));
    await click(yearOptions()[2]); // 2025 has no additions

    expect(query('singles-no-match')).not.toBeNull();
    expect(query('singles-totals')).toBeNull();

    await click(query('clear-filters'));
    expect(component.type()).toBeNull();
    expect(component.year()).toBeNull();
    expect(cardTitles()).toEqual(['Bonus', 'Car', 'TV']);
  });

  it('emits edit when a card is clicked', async () => {
    const edited: Adjustment[] = [];
    component.edit.subscribe((a) => edited.push(a));

    (el.querySelector('app-adjustment-card > button') as HTMLElement).click();

    expect(edited.map((a) => a.id)).toEqual(['Bonus']);
  });

  it('shows the empty state when there are no singles', async () => {
    fixture.componentRef.setInput('adjustments', []);
    await fixture.whenStable();

    expect(el.textContent).toContain('No one-offs yet');
    expect(query('filter-addition')).toBeNull();
  });
});

describe('SinglesViewComponent with a one-off that holds purchases', () => {
  let component: SinglesViewComponent;
  let fixture: ComponentFixture<SinglesViewComponent>;
  let el: HTMLElement;
  const fetchTripTransactions = vi.fn().mockResolvedValue([]);
  const christmas: Adjustment = {
    id: 'xmas',
    title: 'Christmas',
    adjType: false,
    amount: 85,
    startDate: new Date('2026-12-01'),
    endDate: new Date('2026-12-24'),
    isGroup: true,
    isSelectable: true,
  };

  const cardButton = (title: string) =>
    Array.from(el.querySelectorAll<HTMLButtonElement>('app-adjustment-card > button')).find((b) =>
      b.textContent?.includes(title),
    )!;
  const panel = () => el.querySelector('[data-testid="group-panel"]');

  async function click(button: HTMLElement | null) {
    button!.click();
    await fixture.whenStable();
  }

  beforeEach(async () => {
    localStorage.removeItem('stealth_mode_enabled');
    fetchTripTransactions.mockClear();
    await TestBed.configureTestingModule({
      imports: [SinglesViewComponent],
      providers: [
        { provide: QueryClient, useValue: new QueryClient() },
        { provide: TransactionService, useValue: { fetchTripTransactions } },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(SinglesViewComponent);
    component = fixture.componentInstance;
    el = fixture.nativeElement;
    fixture.componentRef.setInput('adjustments', [christmas, ...LIST]);
    await fixture.whenStable();
  });

  it('tapping a grouped one-off expands it instead of editing', async () => {
    const edited: Adjustment[] = [];
    component.edit.subscribe((a) => edited.push(a));

    await click(cardButton('Christmas'));

    expect(edited).toEqual([]);
    expect(panel()).not.toBeNull();
    expect(fetchTripTransactions).toHaveBeenCalledWith('xmas');
    expect(cardButton('Christmas').getAttribute('aria-expanded')).toBe('true');
  });

  it('tapping it again collapses it', async () => {
    await click(cardButton('Christmas'));
    await click(cardButton('Christmas'));

    expect(panel()).toBeNull();
    expect(cardButton('Christmas').getAttribute('aria-expanded')).toBe('false');
  });

  it('Edit one-off in the panel opens the edit sheet', async () => {
    const edited: Adjustment[] = [];
    component.edit.subscribe((a) => edited.push(a));

    await click(cardButton('Christmas'));
    await click(el.querySelector<HTMLButtonElement>('[data-testid="edit-group"]'));

    expect(edited).toEqual([christmas]);
  });

  it('a plain one-off still opens edit directly', async () => {
    const edited: Adjustment[] = [];
    component.edit.subscribe((a) => edited.push(a));

    await click(cardButton('Car'));

    expect(edited.map((a) => a.id)).toEqual(['Car']);
    expect(panel()).toBeNull();
    expect(cardButton('Car').hasAttribute('aria-expanded')).toBe(false);
  });
});
