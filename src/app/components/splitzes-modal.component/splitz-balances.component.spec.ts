import { ComponentFixture, TestBed } from '@angular/core/testing';
import { QueryClient } from '@tanstack/angular-query-experimental';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DebtEntry } from '../../models/splitz.model';
import { SplitzService } from '../../services/splitz.service';
import { SplitzSettlementService } from '../../services/splitz-settlement.service';
import { SplitzBalancesComponent } from './splitz-balances.component';

describe('SplitzBalancesComponent', () => {
  let fixture: ComponentFixture<SplitzBalancesComponent>;
  let component: SplitzBalancesComponent;
  let getDebtsBetweenMeAndPerson: ReturnType<typeof vi.fn>;
  let getDebtsBetweenPeople: ReturnType<typeof vi.fn>;
  let settle: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    getDebtsBetweenMeAndPerson = vi.fn((): DebtEntry[] => []);
    getDebtsBetweenPeople = vi.fn((): DebtEntry[] => []);
    settle = vi.fn(async () => undefined);

    await TestBed.configureTestingModule({
      imports: [SplitzBalancesComponent],
      providers: [
        { provide: QueryClient, useValue: new QueryClient() },
        {
          provide: SplitzService,
          useValue: {
            getDebtsBetweenMeAndPerson,
            getDebtsBetweenPeople,
            getSplitTransactionsQuery: () => ({
              isPending: () => false,
              isError: () => false,
              data: () => [],
            }),
            computePersonSummaries: () => [],
          },
        },
        { provide: SplitzSettlementService, useValue: { settle } },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(SplitzBalancesComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('sorts debts newest-first without mutating the source list', () => {
    const debts: DebtEntry[] = [
      {
        transactionId: 'older',
        description: 'Older transaction',
        date: '2026-09-10',
        debtorId: 1,
        creditorId: 'me',
        amount: 5,
        transactionTotalAmount: 15,
        paid: false,
      },
      {
        transactionId: 'newer',
        description: 'Newer transaction',
        date: '2026-09-20',
        debtorId: 1,
        creditorId: 'me',
        amount: 7,
        transactionTotalAmount: 21,
        paid: false,
      },
    ];
    getDebtsBetweenMeAndPerson.mockReturnValue(debts);

    component.requestNetSettlement({ person: { id: 1, name: 'Stavi' }, netWithMe: 12 });

    expect(component.confirmation()?.debts.map((debt) => debt.transactionId)).toEqual([
      'newer',
      'older',
    ]);
    expect(debts.map((debt) => debt.transactionId)).toEqual(['older', 'newer']);
  });

  it('shows owed and full amounts and marks who paid on each row', () => {
    getDebtsBetweenMeAndPerson.mockReturnValue([
      {
        transactionId: 'paid-by-me',
        description: 'Paid by me',
        date: '2026-09-20',
        debtorId: 1,
        creditorId: 'me',
        amount: 7,
        transactionTotalAmount: 21,
        paid: false,
      },
      {
        transactionId: 'paid-by-person',
        description: 'Paid by Alex',
        date: '2026-09-10',
        debtorId: 'me',
        creditorId: 2,
        amount: 5,
        transactionTotalAmount: 15,
        paid: false,
      },
    ] satisfies DebtEntry[]);

    component.requestNetSettlement({ person: { id: 2, name: 'Alex' }, netWithMe: 2 });
    fixture.detectChanges();

    const toggle = Array.from<HTMLButtonElement>(
      fixture.nativeElement.querySelectorAll('button'),
    ).find((button) => button.textContent?.includes('Transactions included'));
    toggle?.click();
    fixture.detectChanges();

    const cards = Array.from<HTMLElement>(
      fixture.nativeElement.querySelectorAll('.settlement-debt-row'),
    );
    expect(cards).toHaveLength(2);
    expect(cards[0].textContent).toContain('I paid');
    expect(cards[0].textContent).toContain('Owes you €7.00');
    expect(cards[0].textContent).toContain('Full amount: €21.00');
    expect(cards[0].dataset['payer']).toBe('me');
    expect(cards[0].querySelector('.settlement-owed')?.classList.contains('text-avocado-ink')).toBe(true);
    expect(cards[1].textContent).toContain('Alex paid');
    expect(cards[1].textContent).toContain('You owe €5.00');
    expect(cards[1].dataset['payer']).toBe('them');
    expect(cards[1].querySelector('.settlement-owed')?.classList.contains('text-avocado-ink')).toBe(false);
  });

  it('says no money changes hands when my splits with them cancel out', () => {
    getDebtsBetweenMeAndPerson.mockReturnValue([
      {
        transactionId: 'i-paid',
        description: 'Dinner',
        date: '2026-12-01',
        debtorId: 3,
        creditorId: 'me',
        amount: 10,
        transactionTotalAmount: 20,
        paid: false,
      },
      {
        transactionId: 'harry-paid',
        description: 'Lunch',
        date: '2026-12-02',
        debtorId: 'me',
        creditorId: 3,
        amount: 10,
        transactionTotalAmount: 20,
        paid: false,
      },
    ] satisfies DebtEntry[]);

    component.requestNetSettlement({ person: { id: 3, name: 'Harry' }, netWithMe: 0 });
    fixture.detectChanges();

    const dialog: HTMLElement = fixture.nativeElement.querySelector('dialog');
    expect(dialog.textContent).toContain('Settle up with Harry');
    expect(dialog.textContent).toContain('€0.00');
    expect(dialog.textContent).toContain('no money changes hands');
    expect(dialog.textContent).not.toContain('You owe Harry');
  });

  describe('settling up two other people', () => {
    const stavi = { id: 1, name: 'Stavi' };
    const harry = { id: 3, name: 'Harry' };
    const peerDebts: DebtEntry[] = [
      {
        transactionId: 'harry-paid',
        description: 'Groceries',
        date: '2026-12-01',
        debtorId: 1,
        creditorId: 3,
        amount: 10,
        transactionTotalAmount: 30,
        paid: false,
      },
      {
        transactionId: 'stavi-paid',
        description: 'Taxi',
        date: '2026-12-05',
        debtorId: 3,
        creditorId: 1,
        amount: 4,
        transactionTotalAmount: 12,
        paid: false,
      },
    ];

    it('opens the confirmation with the net and the debts both ways, newest first', () => {
      getDebtsBetweenPeople.mockReturnValue(peerDebts);

      component.requestPeerSettlement(
        { person: stavi, peerDebts: [{ debtor: stavi, creditor: harry, netOwed: 6 }] },
        3,
      );
      fixture.detectChanges();

      expect(getDebtsBetweenPeople).toHaveBeenCalledWith(1, 3, []);
      expect(component.confirmation()).toMatchObject({
        personId: 1,
        peer: { creditorId: 3, netOwed: 6 },
      });
      expect(component.confirmation()?.debts.map((d) => d.transactionId)).toEqual([
        'stavi-paid',
        'harry-paid',
      ]);

      const dialog: HTMLElement = fixture.nativeElement.querySelector('dialog');
      expect(dialog.textContent).toContain('Settle up Stavi and Harry');
      expect(dialog.textContent).toContain('Stavi owes Harry');
      expect(dialog.textContent).toContain('€6.00');

      Array.from<HTMLButtonElement>(dialog.querySelectorAll('button'))
        .find((button) => button.textContent?.includes('Transactions included'))
        ?.click();
      fixture.detectChanges();
      const rows = Array.from<HTMLElement>(dialog.querySelectorAll('.settlement-debt-row'));
      expect(rows[0].textContent).toContain('Stavi paid');
      expect(rows[0].textContent).toContain('Harry owes Stavi €4.00');
      expect(rows[1].textContent).toContain('Stavi owes Harry €10.00');
    });

    it('says no money changes hands when their debts cancel out', () => {
      getDebtsBetweenPeople.mockReturnValue(peerDebts);

      component.requestPeerSettlement(
        { person: stavi, peerDebts: [{ debtor: stavi, creditor: harry, netOwed: 0 }] },
        3,
      );
      fixture.detectChanges();

      expect(fixture.nativeElement.querySelector('dialog').textContent).toContain(
        'no money changes hands',
      );
    });

    it('settles every debt between them when confirmed', async () => {
      getDebtsBetweenPeople.mockReturnValue(peerDebts);
      component.requestPeerSettlement(
        { person: stavi, peerDebts: [{ debtor: stavi, creditor: harry, netOwed: 6 }] },
        3,
      );

      await component.confirmSettlement('Cash');

      expect(settle).toHaveBeenCalledWith(
        [peerDebts[1], peerDebts[0]],
        [],
        'Cash',
      );
      expect(component.confirmation()).toBeNull();
      expect(component.markingPersonId()).toBeNull();
      expect(component.markingPeerId()).toBeNull();
    });

    it('does nothing when nothing is open between them', () => {
      component.requestPeerSettlement(
        { person: stavi, peerDebts: [{ debtor: stavi, creditor: harry, netOwed: 6 }] },
        3,
      );

      expect(component.confirmation()).toBeNull();
    });
  });
});
