import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { CategoryScope, CategoryScopeSwitchComponent } from './category-scope-switch';

@Component({
  standalone: true,
  imports: [CategoryScopeSwitchComponent],
  template: `<app-category-scope-switch [(scope)]="scope" label="Monthly categories" />`,
})
class HostComponent {
  readonly scope = signal<CategoryScope>('monthly');
}

describe('CategoryScopeSwitchComponent', () => {
  it('shows its label in the heading and flips between monthly and trips', async () => {
    const fixture = TestBed.createComponent(HostComponent);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const button = el.querySelector('h2 button') as HTMLButtonElement;

    expect(button.textContent).toContain('Monthly categories');
    expect(button.getAttribute('aria-label')).toBe('Switch to trip categories');

    button.click();
    await fixture.whenStable();
    expect(fixture.componentInstance.scope()).toBe('trips');
    expect(button.getAttribute('aria-label')).toBe('Switch to monthly categories');

    button.click();
    await fixture.whenStable();
    expect(fixture.componentInstance.scope()).toBe('monthly');
  });
});
