import { TestBed } from '@angular/core/testing';
import { SwPush } from '@angular/service-worker';
import { QueryClient } from '@tanstack/angular-query-experimental';
import { Subject } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { countAdminBadge, PendingBadgeService } from './pending-badge.service';
import { TransactionService, type PendingTransaction } from './transaction-service';

const item = (
  sourceRole: PendingTransaction['sourceRole'],
  requestStatus?: PendingTransaction['requestStatus'],
) => ({ sourceRole, requestStatus }) as PendingTransaction;

describe('countAdminBadge', () => {
  it("counts kiosk items, not the admin's own scheduled ones", () => {
    expect(countAdminBadge([item('kiosk'), item('admin'), item('kiosk')])).toBe(2);
  });

  it('counts replies and declined requests, but not requests still with the kiosk', () => {
    expect(
      countAdminBadge([
        item('admin', 'awaiting-kiosk'),
        item('kiosk', 'answered'),
        item('admin', 'declined'),
      ]),
    ).toBe(2);
  });

  it('is zero when nothing is loaded yet', () => {
    expect(countAdminBadge(undefined)).toBe(0);
  });
});

describe('PendingBadgeService', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    Reflect.deleteProperty(navigator, 'setAppBadge');
    Reflect.deleteProperty(navigator, 'clearAppBadge');
  });

  it('reloads the list when a push arrives, even before the service worker has noted it', async () => {
    // The saved note never says "dirty": Angular's worker tells the app about the push first.
    const cache = { match: async () => undefined, put: async () => undefined };
    vi.stubGlobal('caches', { open: async () => cache });
    Object.assign(navigator, { setAppBadge: async () => {}, clearAppBadge: async () => {} });

    const messages = new Subject<object>();
    const fetchPendingTransactions = vi.fn(async () => [item('kiosk')]);
    TestBed.configureTestingModule({
      providers: [
        { provide: QueryClient, useValue: new QueryClient() },
        { provide: TransactionService, useValue: { fetchPendingTransactions } },
        { provide: SwPush, useValue: { messages } },
      ],
    });
    TestBed.inject(PendingBadgeService).start('admin');
    await vi.waitFor(() => expect(fetchPendingTransactions).toHaveBeenCalledTimes(1));
    await new Promise((resolve) => setTimeout(resolve));

    messages.next({});

    await vi.waitFor(() => expect(fetchPendingTransactions).toHaveBeenCalledTimes(2));
  });
});
