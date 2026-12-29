import { ComponentFixture, TestBed } from '@angular/core/testing';
import { QueryClient, provideTanStackQuery } from '@tanstack/angular-query-experimental';
import { vi } from 'vitest';
import { UtilitySumComponent } from './utility-sum-component';
import { PrivacyService } from '../../services/privacy.service';
import { TransactionService } from '../../services/transaction-service';

/** TanStack Query delivers results on a timer tick; wait for it, then for Angular. */
async function settle(fixture: { whenStable: () => Promise<unknown> }): Promise<void> {
  for (let i = 0; i < 3; i++) {
    await new Promise((resolve) => setTimeout(resolve));
    await fixture.whenStable();
  }
}

describe('UtilitySumComponent', () => {
  let fixture: ComponentFixture<UtilitySumComponent>;
  let component: UtilitySumComponent;
  const fetchCategoryStats = vi.fn();

  beforeEach(async () => {
    fetchCategoryStats.mockReset();
    // Internet: 80 + 60 over 2 bills; Water: 3 bills of 90; Energy: one bill of 50;
    // Mobile: two bills of 20.
    fetchCategoryStats.mockResolvedValue({
      'Utilities:14': { count: 2, sum: 140 },
      'Utilities:15': { count: 2, sum: 40 },
      'Utilities:16': { count: 3, sum: 270 },
      'Utilities:12': { count: 1, sum: 50 },
    });

    await TestBed.configureTestingModule({
      imports: [UtilitySumComponent],
      providers: [
        provideTanStackQuery(new QueryClient({ defaultOptions: { queries: { retry: false } } })),
        { provide: TransactionService, useValue: { fetchCategoryStats } },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(UtilitySumComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await settle(fixture);
  });

  it('keeps the averages readable in stealth mode', async () => {
    TestBed.inject(PrivacyService).isPrivacyMode.set(true);
    await fixture.whenStable();
    const el: HTMLElement = fixture.nativeElement;
    expect(el.textContent).toMatch(/€\d/);
    expect(el.querySelectorAll('[class*="blur-"], .select-none')).toHaveLength(0);
  });

  it('asks Firestore for one total per utility subcategory', () => {
    expect(fetchCategoryStats).toHaveBeenCalledTimes(1);
    const groups = fetchCategoryStats.mock.calls[0][0];
    expect(groups).toContainEqual({ category: 'Utilities', subCategoryId: 14 });
    expect(groups.every((group: { category: string }) => group.category === 'Utilities')).toBe(
      true,
    );
  });

  it('shows monthly equivalents by default and supports per-bill averages', () => {
    const internet = component.utilityAverages().find((item) => item.label === 'Internet');
    const water = component.utilityAverages().find((item) => item.label === 'Water');
    const energy = component.utilityAverages().find((item) => item.label === 'Energy');
    const mobile = component.utilityAverages().find((item) => item.label === 'Mobile');

    expect(internet?.average).toBe(35);
    expect(water?.average).toBe(30);
    expect(energy?.average).toBe(50);
    expect(mobile).toMatchObject({ average: 20, count: 2 });

    component.viewMode.set('bill');

    const monthInternet = component.utilityAverages().find((item) => item.label === 'Internet');
    const monthWater = component.utilityAverages().find((item) => item.label === 'Water');
    const monthEnergy = component.utilityAverages().find((item) => item.label === 'Energy');

    expect(monthInternet?.average).toBe(70);
    expect(monthWater?.average).toBe(90);
    expect(monthEnergy?.average).toBe(50);
  });

  it('shows the household at double mine, except for Mobile', () => {
    const find = (label: string) =>
      component.utilityAverages().find((item) => item.label === label);

    expect(find('Internet')).toMatchObject({ average: 35, householdAverage: 70 });
    expect(find('Water')).toMatchObject({ average: 30, householdAverage: 60 });
    expect(find('Mobile')).toMatchObject({ average: 20, householdAverage: null });

    component.viewMode.set('bill');
    expect(find('Internet')).toMatchObject({ average: 70, householdAverage: 140 });

    fixture.detectChanges();
    const row = (label: string) =>
      [...(fixture.nativeElement as HTMLElement).querySelectorAll('li')].find((li) =>
        li.textContent?.includes(label),
      )!;
    expect(row('Internet').querySelector('.solo-average')?.textContent).toContain('€70.00');
    expect(row('Internet').querySelector('.household-average')?.textContent).toContain('€140.00');
    expect(row('Mobile').querySelector('.solo-average')?.textContent).toContain('€20.00');
    expect(row('Mobile').querySelector('.household-average')).toBeNull();
  });

  it('opens the Electricity page from Energy, and still expands the others in place', async () => {
    const opened = vi.fn();
    component.openElectricity.subscribe(opened);
    const row = (label: string) =>
      [...(fixture.nativeElement as HTMLElement).querySelectorAll('li button')].find((button) =>
        button.textContent?.includes(label),
      ) as HTMLButtonElement;

    row('Energy').click();
    expect(opened).toHaveBeenCalledTimes(1);
    expect(component.expandedUtility()).toBeNull();
    expect(row('Energy').hasAttribute('aria-expanded')).toBe(false);

    row('Internet').click();
    expect(opened).toHaveBeenCalledTimes(1);
    expect(component.expandedUtility()).toBe('Internet');
  });

  it('shows skeleton rows, not "No bills yet", while the totals load', async () => {
    fetchCategoryStats.mockReturnValue(new Promise(() => undefined));
    TestBed.inject(QueryClient).clear();
    const loading = TestBed.createComponent(UtilitySumComponent);
    loading.detectChanges();
    await loading.whenStable();
    const el = loading.nativeElement as HTMLElement;
    expect(el.querySelector('.costs-loading')).not.toBeNull();
    expect(el.textContent).not.toContain('No bills yet');
  });

  it('says the bills failed to load and offers Try again', async () => {
    fetchCategoryStats.mockRejectedValue(new Error('offline'));
    TestBed.inject(QueryClient).clear();
    const failed = TestBed.createComponent(UtilitySumComponent);
    failed.detectChanges();
    await settle(failed);
    const el = failed.nativeElement as HTMLElement;
    expect(el.querySelector('.costs-error')?.textContent).toContain("Couldn't load your bills.");
    expect(el.textContent).not.toContain('No bills yet');

    fetchCategoryStats.mockResolvedValue({ 'Utilities:12': { count: 1, sum: 50 } });
    (el.querySelector('.costs-error button') as HTMLButtonElement).click();
    await settle(failed);
    expect(el.querySelector('.costs-error')).toBeNull();
  });
});
