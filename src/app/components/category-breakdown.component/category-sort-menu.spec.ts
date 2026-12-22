import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { TRIP_CATEGORY_SORTS } from '../../utils/category-sort';
import { CategorySortMenuComponent } from './category-sort-menu';

describe('CategorySortMenuComponent', () => {
  it('lists only the options it is given', async () => {
    const fixture = TestBed.createComponent(CategorySortMenuComponent);
    fixture.componentRef.setInput('value', 'default');
    fixture.componentRef.setInput('options', TRIP_CATEGORY_SORTS);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;

    (el.querySelector('button') as HTMLButtonElement).click();
    await fixture.whenStable();

    const items = Array.from(el.querySelectorAll('[role="menuitemradio"]'), (item) =>
      item.textContent?.trim(),
    );
    expect(items).toEqual(['Default order', 'Most spent', 'Least spent']);
  });
});
