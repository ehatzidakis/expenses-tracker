import { ComponentFixture, TestBed } from '@angular/core/testing';

import { TypicalMonthGridComponent, TypicalRow } from './typical-month-grid';

// Synthetic rows only.
const row = (name: string, average: number, budget: number | null): TypicalRow => ({
  name,
  label: name,
  emoji: '•',
  average,
  budget,
  over: budget !== null && average > budget + 0.005,
  barPct: 50,
  budgetPct: budget === null ? null : 60,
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
      row('Supermarket', 277, 280),
      row('Personal', 189, 200),
      row('Gaming', 77, 75),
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

  it('shows whole euros against the budget', async () => {
    const fixture = await render([row('Supermarket', 277, 280), row('Gym', 40, 62.5)]);
    const figures = Array.from(element(fixture).querySelectorAll('[data-fit-cell]'));

    expect(squash(figures[0].textContent)).toBe('€277 / €280');
    expect(squash(figures[1].textContent)).toBe('€40 / €62.50');
  });

  it('shows a category spent on but averaging under half a euro as "<€1", not "€0"', async () => {
    // e.g. €2 once in twelve months averages €0.17, which rounds to 0.
    const fixture = await render([row('Cats', 0, 50)]);
    const figures = element(fixture).querySelector('[data-fit-cell]');

    expect(squash(figures?.textContent)).toBe('<€1 / €50');
  });

  it('says how far over in words', async () => {
    const fixture = await render([row('Gaming', 77, 75)]);
    const over = element(fixture).querySelector('[data-over]');

    expect(squash(over?.textContent)).toBe('€2 over');
    expect(over?.className).toContain('text-cherry');
  });

  it('folds unused categories into one line', async () => {
    const fixture = await render([row('Supermarket', 277, 280)], 'Cats, Gym');

    expect(squash(element(fixture).textContent)).toContain('Nothing spent · Cats, Gym');
  });

  it('keeps figures masked in stealth mode and shrinking together', async () => {
    const fixture = await render([row('Supermarket', 277, 280), row('Gaming', 77, 75)]);
    const figures = Array.from(element(fixture).querySelectorAll('[data-fit-cell]'));

    expect(figures).toHaveLength(2);
    for (const figure of figures) expect(figure.hasAttribute('appsensitive')).toBe(true);
    expect(element(fixture).querySelector('[data-over]')?.hasAttribute('appsensitive')).toBe(true);
    expect(element(fixture).querySelector('ul')?.getAttribute('fitcells')).toBe('[data-fit-cell]');
  });
});
