import { TestBed } from '@angular/core/testing';

import { MonthCardService } from './month-card.service';

describe('MonthCardService', () => {
  beforeEach(() => localStorage.removeItem('monthCardRings'));
  afterEach(() => localStorage.removeItem('monthCardRings'));

  /** What a fresh start of the app would read. */
  const reopened = () => {
    TestBed.resetTestingModule();
    return TestBed.inject(MonthCardService);
  };

  it('shows the rings until this device chooses the bar', () => {
    expect(reopened().rings()).toBe(true);
  });

  it('remembers the choice both ways', () => {
    reopened().setRings(false);
    expect(reopened().rings()).toBe(false);
    reopened().setRings(true);
    expect(reopened().rings()).toBe(true);
  });
});
