import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { takeOpenTab } from './notification-tab';

describe('takeOpenTab', () => {
  // Minimal stand-in for the Cache API, which jsdom doesn't have.
  let store: Map<string, string>;

  beforeEach(() => {
    store = new Map();
    const cache = {
      match: async (key: string) => (store.has(key) ? new Response(store.get(key)) : undefined),
      delete: async (key: string) => store.delete(key),
    };
    vi.stubGlobal('caches', { open: async () => cache });
  });

  afterEach(() => vi.unstubAllGlobals());

  it('opens Requests after a request notification was tapped, only once', async () => {
    store.set('/__open-tab', JSON.stringify({ tab: 'requests', at: 1_000 }));

    expect(await takeOpenTab('requests', 2_000)).toBe(true);
    expect(await takeOpenTab('requests', 2_000)).toBe(false);
  });

  it('opens Splitz after a pending notification was tapped, only once', async () => {
    store.set('/__open-tab', JSON.stringify({ tab: 'splitz', at: 1_000 }));

    expect(await takeOpenTab('splitz', 2_000)).toBe(true);
    expect(await takeOpenTab('splitz', 2_000)).toBe(false);
  });

  it('leaves a note for the other tab in place', async () => {
    store.set('/__open-tab', JSON.stringify({ tab: 'requests', at: 1_000 }));

    expect(await takeOpenTab('splitz', 2_000)).toBe(false);
    expect(await takeOpenTab('requests', 2_000)).toBe(true);
  });

  it('ignores and clears a tap from long ago', async () => {
    store.set('/__open-tab', JSON.stringify({ tab: 'splitz', at: 0 }));

    expect(await takeOpenTab('requests', 10 * 60 * 1000)).toBe(false);
    expect(store.has('/__open-tab')).toBe(false);
  });

  it('does nothing when no notification was tapped', async () => {
    expect(await takeOpenTab('splitz')).toBe(false);
  });
});
