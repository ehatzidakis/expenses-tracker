import { TestBed } from '@angular/core/testing';
import { QueryClient, provideTanStackQuery } from '@tanstack/angular-query-experimental';
import { describe, expect, it, vi } from 'vitest';
import { PrivacyService } from '../../services/privacy.service';
import { TransactionService } from '../../services/transaction-service';
import { CategoryAverageComponent } from './category-average';

describe('CategoryAverageComponent', () => {
  it('keeps the averages readable in stealth mode', async () => {
    const fetchCategoryStats = vi.fn().mockResolvedValue({ Supermarket: { count: 2, sum: 30 } });
    TestBed.configureTestingModule({
      providers: [
        provideTanStackQuery(new QueryClient({ defaultOptions: { queries: { retry: false } } })),
        { provide: TransactionService, useValue: { fetchCategoryStats } },
      ],
    });
    TestBed.inject(PrivacyService).isPrivacyMode.set(true);
    const fixture = TestBed.createComponent(CategoryAverageComponent);
    const el: HTMLElement = fixture.nativeElement;

    await vi.waitFor(async () => {
      await fixture.whenStable();
      expect(el.textContent).toContain('€15.00');
    });
    expect(el.querySelectorAll('[class*="blur-"], .select-none')).toHaveLength(0);
  });
});
