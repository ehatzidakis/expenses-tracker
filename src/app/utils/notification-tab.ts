import { DestroyRef, inject } from '@angular/core';

// Every notification opens the app at '/' (any other address left the kiosk iPhone on a blank
// screen), so public/push-sw.js writes the tab a tapped notification wants into this cache entry.
const OPEN_TAB_CACHE = 'app-badge';
const OPEN_TAB_KEY = '/__open-tab';
const OPEN_TAB_MAX_AGE = 2 * 60 * 1000;

/** 'requests' is the kiosk's Requests tab; 'splitz' is the admin's Splitz tab. */
export type NotificationTab = 'requests' | 'splitz';

/**
 * True, once, if a notification asking for `tab` was just tapped. A note for the other tab is
 * left for the screen that wants it (the app shell starts before sign-in picks the kiosk or admin
 * screen). Old notes are cleared and ignored.
 */
export async function takeOpenTab(tab: NotificationTab, now = Date.now()): Promise<boolean> {
  if (typeof caches === 'undefined') return false;
  try {
    const cache = await caches.open(OPEN_TAB_CACHE);
    const saved = await cache.match(OPEN_TAB_KEY);
    if (!saved) return false;

    const note = (await saved.json()) as { tab?: string; at?: number };
    const fresh = typeof note.at === 'number' && now - note.at < OPEN_TAB_MAX_AGE;
    if (fresh && note.tab !== tab) return false;

    await cache.delete(OPEN_TAB_KEY);
    return fresh;
  } catch {
    return false;
  }
}

/**
 * Calls `open` when a tapped notification asked for `tab`: right away, since the tap may have
 * just launched the app, and whenever the app comes back to the front, since the phone may only
 * have focused the open app. Call from a constructor.
 */
export function openTabFromNotifications(tab: NotificationTab, open: () => void): void {
  const check = () => void takeOpenTab(tab).then((wanted) => wanted && open());
  const onVisible = () => document.visibilityState === 'visible' && check();

  check();
  document.addEventListener('visibilitychange', onVisible);
  inject(DestroyRef).onDestroy(() => document.removeEventListener('visibilitychange', onVisible));
}
