import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { PrivacyService } from '../../services/privacy.service';

import { TypicalMonthGridComponent, TypicalRow } from './typical-month-grid';

// Synthetic rows only.
const row = (name: string, average: number, budget: number | null): TypicalRow => ({
  name,
  label: name,
  emoji: '•',
  average,
  budget,
});

async function render(
  rows: TypicalRow[],
  unused = '',
): Promise<ComponentFixture<TypicalMonthGridComponent>> {
  const fixture = TestBed.createComponent(TypicalMonthGridComponent);
  fixture.componentRef.setInput('rows', rows);
  fixture.componentRef.setInput('unused', unused);
  await fixture.whenStable();
  return fixture;
}

const element = (fixture: ComponentFixture<unknown>) => fixture.nativeElement as HTMLElement;
const squash = (text: string | null | undefined) => (text ?? '').replace(/\s+/g, ' ').trim();

describe('TypicalMonthGridComponent', () => {
  it('lays rows out two to a row, largest first, left to right', async () => {
    const fixture = await render([
      row('Supermarket', 276.85, 280),
      row('Personal', 189.36, 200),
      row('Gaming', 76.89, 75),
    ]);
    const grid = element(fixture).querySelector('ul');
    const cells = Array.from(grid?.querySelectorAll(':scope > li') ?? []);

    expect(grid?.classList).toContain('grid-cols-2');
    expect(cells.map((cell) => cell.querySelector('[data-label]')?.textContent?.trim())).toEqual([
      'Supermarket',
      'Personal',
      'Gaming',
    ]);
    // An odd last cell stays one column wide.
    expect(cells[2].className).not.toContain('col-span');
  });

  it('shows each average to the cent against the budget', async () => {
    const fixture = await render([
      row('Supermarket', 276.85, 280),
      row('Gym', 40, 62.5),
      row('Cats', 0.17, 50),
    ]);
    const figures = Array.from(element(fixture).querySelectorAll('[data-fit-cell]'));

    expect(figures.map((figure) => squash(figure.textContent))).toEqual([
      '€276.85 / €280',
      '€40.00 / €62.50',
      '€0.17 / €50',
    ]);
  });

  it('shows figures only, with no bars and no over line', async () => {
    const fixture = await render([row('Gaming', 76.89, 75)]);

    expect(element(fixture).querySelector('.bg-ember, .bg-cherry-fill, [data-over]')).toBeNull();
    expect(squash(element(fixture).textContent)).not.toContain('over');
  });

  it('folds unused categories into one line', async () => {
    const fixture = await render([row('Supermarket', 276.85, 280)], 'Cats, Gym');

    expect(squash(element(fixture).textContent)).toContain('Nothing spent · Cats, Gym');
  });

  it('blurs every figure while stealth mode is on', async () => {
    TestBed.configureTestingModule({
      providers: [{ provide: PrivacyService, useValue: { isPrivacyMode: signal(true) } }],
    });
    const fixture = await render([row('Supermarket', 276.85, 280), row('Gaming', 76.89, 75)]);
    const figures = Array.from(element(fixture).querySelectorAll('[data-fit-cell]'));

    expect(figures).toHaveLength(2);
    for (const figure of figures) expect(figure.classList).toContain('blur-xs');
  });

  it('keeps figures masked in stealth mode and shrinking together', async () => {
    const fixture = await render([row('Supermarket', 276.85, 280), row('Gaming', 76.89, 75)]);
    const figures = Array.from(element(fixture).querySelectorAll('[data-fit-cell]'));

    expect(figures).toHaveLength(2);
    for (const figure of figures) expect(figure.hasAttribute('appsensitive')).toBe(true);
    expect(element(fixture).querySelector('ul')?.getAttribute('fitcells')).toBe('[data-fit-cell]');
  });
});
