import { Injectable, signal } from '@angular/core';

const STORAGE_KEY = 'monthCardRings';

/** Rings unless this device has chosen the bar. */
function readStored(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY) !== 'false';
  } catch {
    return true;
  }
}

/** Which look the month card has on this device: two rings, or the bar. */
@Injectable({ providedIn: 'root' })
export class MonthCardService {
  private readonly ringsOn = signal(readStored());
  readonly rings = this.ringsOn.asReadonly();

  setRings(on: boolean): void {
    this.ringsOn.set(on);
    try {
      localStorage.setItem(STORAGE_KEY, String(on));
    } catch {
      // Private browsing can refuse storage; the choice still applies for this visit.
    }
  }
}
