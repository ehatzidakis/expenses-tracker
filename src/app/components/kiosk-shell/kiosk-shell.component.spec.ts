import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';
import { KioskTabBarComponent } from './kiosk-tab-bar.component';

describe('KioskTabBarComponent', () => {
  function render(requestCount: number) {
    const fixture = TestBed.createComponent(KioskTabBarComponent);
    fixture.componentRef.setInput('activeTab', 'new');
    fixture.componentRef.setInput('requestCount', requestCount);
    fixture.detectChanges();
    return fixture;
  }

  it('marks the active tab and switches tabs on tap', () => {
    const fixture = render(0);
    const emitted = vi.fn();
    fixture.componentInstance.tabChange.subscribe(emitted);

    const tabs = fixture.nativeElement.querySelectorAll('[role="tab"]');
    expect(tabs[0].getAttribute('aria-selected')).toBe('true');
    expect(tabs[1].getAttribute('aria-selected')).toBe('false');

    tabs[1].click();
    expect(emitted).toHaveBeenCalledWith('requests');
  });

  it('offers New, Requests and Splitz, in that order', () => {
    const fixture = render(0);
    const emitted = vi.fn();
    fixture.componentInstance.tabChange.subscribe(emitted);

    const tabs = [...fixture.nativeElement.querySelectorAll('[role="tab"]')] as HTMLElement[];
    expect(tabs.map((tab) => tab.textContent?.trim())).toEqual(['New', 'Requests', 'Splitz']);

    tabs[2].click();
    expect(emitted).toHaveBeenCalledWith('splits');
  });

  it('shows a count bubble only when requests are waiting', () => {
    expect(render(0).nativeElement.textContent).not.toContain('2');
    expect(
      render(2).nativeElement.querySelector('[aria-label="2 requests waiting"]'),
    ).not.toBeNull();
  });
});
