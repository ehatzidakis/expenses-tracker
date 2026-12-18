import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Transaction } from '../../models/transaction.model';
import { SplitzService } from '../../services/splitz.service';
import { SyncMarkerService } from '../../services/sync-marker.service';
import { PendingTransaction, TransactionService } from '../../services/transaction-service';
import { KioskSplitsComponent } from './kiosk-splits.component';

function split(id: string, date: string, overrides: Partial<Transaction> = {}): Transaction {
  return {
    id,
    monthName: '',
    date,
    description: id,
    amount: 10,
    category: 'EatingOut',
    createdAt: `${date}T09:00:00.000Z`,
    isSplit: true,
    paidBy: 1,
    splitBy: [1],
    splitType: 'split',
    totalAmount: 20,
    splitPaidPersonIds: [],
    ...overrides,
  };
}

function pending(id: string, overrides: Partial<PendingTransaction> = {}): PendingTransaction {
  return {
    id,
    date: '2026-12-12',
    description: id,
    category: 'EatingOut',
    amount: 64.2,
    createdAt: '2026-12-12T09:00:00.000Z',
    sourceRole: 'kiosk',
    status: 'pending',
    ...overrides,
  };
}

function stubQuery<T>(data: T[]) {
  return {
    data: signal<T[] | undefined>(data),
    isPending: signal(false),
    isError: signal(false),
    dataUpdatedAt: signal(0),
    refetch: vi.fn(),
  };
}

describe('KioskSplitsComponent', () => {
  let submissions: ReturnType<typeof stubQuery<PendingTransaction>>;
  let splits: ReturnType<typeof stubQuery<Transaction>>;
  let checkForRemoteChanges: ReturnType<typeof vi.fn>;
  let fixture: ComponentFixture<KioskSplitsComponent>;
  let root: HTMLElement;

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 18) });
    submissions = stubQuery([pending('Pizza', { comment: 'with Alex' }), pending('Cinema')]);
    splits = stubQuery([
      split('Dinner', '2026-12-05'),
      split('Power', '2026-11-20', { paidBy: 'me', splitPaidPersonIds: [1] }),
      split('Rent', '2026-10-02', { paidBy: 'me' }),
    ]);
    checkForRemoteChanges = vi.fn().mockResolvedValue(undefined);

    TestBed.configureTestingModule({
      imports: [KioskSplitsComponent],
      providers: [
        {
          provide: TransactionService,
          useValue: { getKioskSubmissionsQuery: () => submissions },
        },
        { provide: SplitzService, useValue: { getSplitTransactionsQuery: () => splits } },
        { provide: SyncMarkerService, useValue: { checkForRemoteChanges } },
      ],
    });
    fixture = TestBed.createComponent(KioskSplitsComponent);
    root = fixture.nativeElement;
    fixture.detectChanges();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  const tab = (label: string) =>
    [...root.querySelectorAll<HTMLButtonElement>('[role="tab"]')].find((button) =>
      button.textContent?.includes(label),
    )!;
  const headers = () => [...root.querySelectorAll<HTMLButtonElement>('button[aria-expanded]')];
  const header = (month: string) =>
    headers().find((button) => button.textContent?.includes(month))!;
  const openMonths = () =>
    headers()
      .filter((button) => button.getAttribute('aria-expanded') === 'true')
      .map((button) => button.textContent?.match(/[A-Z][a-z]+ \d{4}/)?.[0]);

  function showPending(): void {
    tab('Pending').click();
    fixture.detectChanges();
  }

  function tap(month: string): void {
    header(month).click();
    fixture.detectChanges();
  }

  it('opens on All splits, the first view, with the pending count beside it', () => {
    const tabs = [...root.querySelectorAll('[role="tab"]')];
    expect(tabs.map((button) => button.textContent?.trim().replace(/\s+/g, ' '))).toEqual([
      'All splits',
      'Pending 2',
    ]);
    expect(tab('All splits').getAttribute('aria-selected')).toBe('true');
    expect(root.textContent).toContain('Dinner');
    expect(root.textContent).not.toContain('Pizza');
  });

  it('lists the waiting items under Pending', () => {
    showPending();
    expect(tab('Pending').getAttribute('aria-selected')).toBe('true');
    expect(root.textContent).toContain('Pizza');
    expect(root.textContent).toContain('"with Alex"');
    expect(root.textContent).toContain('€64.20');
    expect(root.textContent).not.toContain('Dinner');
  });

  it('says so when nothing is waiting, without a count', () => {
    submissions.data.set([]);
    showPending();
    expect(root.textContent).toContain('Nothing waiting.');
    expect(tab('Pending').textContent?.trim()).toBe('Pending');
  });

  it('checks for changes saved on another device when it opens', () => {
    expect(checkForRemoteChanges).toHaveBeenCalledTimes(1);
    expect(checkForRemoteChanges).toHaveBeenCalledWith(true);
  });

  it('checks again whenever Pending reloads, so an accepted item is never in neither list', () => {
    submissions.data.set([]);
    submissions.dataUpdatedAt.set(1);
    fixture.detectChanges();
    expect(checkForRemoteChanges).toHaveBeenCalledTimes(2);
    expect(checkForRemoteChanges).toHaveBeenLastCalledWith(true);
  });

  it('starts with only the current month open', () => {
    expect(headers()).toHaveLength(3);
    expect(openMonths()).toEqual(['December 2026']);
    expect(root.textContent).toContain('Dinner');
    expect(root.textContent).not.toContain('Power');
  });

  it('closes the open month when another opens', () => {
    tap('November 2026');
    expect(openMonths()).toEqual(['November 2026']);
    expect(root.textContent).toContain('Power');
    expect(root.textContent).not.toContain('Dinner');
  });

  it('closes the open month when it is tapped again', () => {
    tap('December 2026');
    expect(openMonths()).toEqual([]);
  });

  it('sums each month up in its header', () => {
    const december = header('December 2026').textContent;
    expect(december).toContain('€20.00');
    expect(december).toContain('1 split');
    expect(december).toContain('your share €10.00');
    expect(december).toContain('You are owed €10.00');
    expect(header('November 2026').textContent).toContain('All settled');
    expect(header('October 2026').textContent).toContain('You owe €10.00');
  });

  it('shows the current month even without splits', () => {
    splits.data.set([]);
    fixture.detectChanges();
    expect(root.textContent).toContain('December 2026');
    expect(root.textContent).toContain('No splits yet');
  });

  it('keeps the tapped header in place when the month above it closes', () => {
    const scrollBy = vi.spyOn(window, 'scrollBy').mockImplementation(() => undefined);
    vi.spyOn(header('October 2026'), 'getBoundingClientRect')
      .mockReturnValueOnce({ top: 500 } as DOMRect)
      .mockReturnValueOnce({ top: 180 } as DOMRect);

    tap('October 2026');

    expect(scrollBy).toHaveBeenCalledWith(0, -320);
  });

  it('shows the pending error and can retry, while All splits still works', () => {
    submissions.data.set(undefined);
    submissions.isError.set(true);
    showPending();

    expect(root.querySelector('[role="alert"]')?.textContent).toContain("Couldn't load");
    [...root.querySelectorAll('button')]
      .find((button) => button.textContent?.includes('Try again'))!
      .click();
    expect(submissions.refetch).toHaveBeenCalled();

    tab('All splits').click();
    fixture.detectChanges();
    expect(root.querySelector('[role="alert"]')).toBeNull();
    expect(headers()).toHaveLength(3);
  });

  it('shows an error for the splits and can retry', () => {
    splits.data.set(undefined);
    splits.isError.set(true);
    fixture.detectChanges();
    expect(root.querySelector('[role="alert"]')?.textContent).toContain("Couldn't load");
    [...root.querySelectorAll('button')]
      .find((button) => button.textContent?.includes('Try again'))!
      .click();
    expect(splits.refetch).toHaveBeenCalled();
  });
});
