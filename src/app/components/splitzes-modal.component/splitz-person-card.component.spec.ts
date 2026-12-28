import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { PersonSummary } from '../../models/splitz.model';
import { SplitzPersonCardComponent } from './splitz-person-card.component';

const stavi = { id: 1, name: 'Stavi' };
const harry = { id: 3, name: 'Harry' };
const alex = { id: 2, name: 'Alex' };

function summary(overrides: Partial<PersonSummary>): PersonSummary {
  return {
    person: stavi,
    netWithMe: 0,
    peerDebts: [],
    hasUnsettledDebts: true,
    iOweThisPerson: false,
    openWithMe: false,
    ...overrides,
  };
}

describe('SplitzPersonCardComponent', () => {
  let fixture: ComponentFixture<SplitzPersonCardComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [SplitzPersonCardComponent] }).compileComponents();
    fixture = TestBed.createComponent(SplitzPersonCardComponent);
  });

  function render(value: PersonSummary): HTMLElement[] {
    fixture.componentRef.setInput('summary', value);
    fixture.detectChanges();
    return Array.from(fixture.nativeElement.querySelectorAll('.peer-debt'));
  }

  it('lists what they owe other people, each with its own Settle button', () => {
    const settled: number[] = [];
    fixture.componentInstance.settlePeer.subscribe((id) => settled.push(id));

    const rows = render(
      summary({
        peerDebts: [
          { debtor: stavi, creditor: harry, netOwed: 6 },
          { debtor: stavi, creditor: alex, netOwed: 0 },
        ],
      }),
    );

    expect(rows[0].textContent).toContain('Owes Harry');
    expect(rows[0].textContent).toContain('€6.00');
    expect(rows[1].textContent).toContain('Even with Alex');
    expect(rows[1].textContent).not.toContain('€');

    rows[0].querySelector('button')?.click();
    rows[1].querySelector('button')?.click();
    expect(settled).toEqual([3, 2]);
  });

  function settleUp(): HTMLButtonElement | undefined {
    return Array.from<HTMLButtonElement>(fixture.nativeElement.querySelectorAll('button')).find(
      (button) => button.textContent?.includes('Settle up'),
    );
  }

  it('offers Settle up at €0 while splits with me are still open, and calls it Even', () => {
    render(summary({ netWithMe: 0, openWithMe: true }));

    expect(fixture.nativeElement.textContent).toContain('Even');
    expect(fixture.nativeElement.textContent).not.toContain('Settled');
    expect(settleUp()).toBeDefined();
  });

  it('shows Settled with no Settle up when nothing is open with me', () => {
    render(summary({ netWithMe: 0, openWithMe: false }));

    expect(fixture.nativeElement.textContent).toContain('Settled');
    expect(settleUp()).toBeUndefined();
  });

  it('shows Settling… only on the pair being saved, and disables the buttons', () => {
    fixture.componentRef.setInput('busyPeerId', 3);
    fixture.componentRef.setInput('disabled', true);
    const rows = render(
      summary({
        peerDebts: [
          { debtor: stavi, creditor: harry, netOwed: 6 },
          { debtor: stavi, creditor: alex, netOwed: 2 },
        ],
      }),
    );

    expect(rows[0].querySelector('button')?.textContent).toContain('Settling…');
    expect(rows[1].querySelector('button')?.textContent).toContain('Settle');
    expect(rows[1].querySelector('button')?.textContent).not.toContain('Settling');
    expect(rows.every((row) => row.querySelector('button')?.disabled)).toBe(true);
  });
});
