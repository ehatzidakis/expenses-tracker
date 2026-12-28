import { inject, Injectable } from '@angular/core';
import { injectQuery } from '@tanstack/angular-query-experimental';
import { PEOPLE, DebtEntry, PersonSummary, PeerBalance } from '../models/splitz.model';
import { Transaction } from '../models/transaction.model';
import { TransactionService } from './transaction-service';

@Injectable({
  providedIn: 'root',
})
export class SplitzService {
  private transactionService = inject(TransactionService);

  getSplitTransactionsQuery() {
    return injectQuery(() => ({
      queryKey: ['splitTransactions'],
      queryFn: (): Promise<Transaction[]> => this.transactionService.fetchAllSplitTransactions(),
    }));
  }

  /** Derives all individual debt entries from enriched split transactions. */
  computeAllDebts(transactions: Transaction[]): DebtEntry[] {
    return transactions.flatMap((tx) => computeSplitDebtEntries(tx));
  }

  computePersonSummaries(transactions: Transaction[]): PersonSummary[] {
    const debts = this.computeAllDebts(transactions);
    const peers = computePeerBalances(debts);

    return PEOPLE.map((person): PersonSummary => {
      // --- balance with me ---
      let netWithMe = 0;
      let hasUnsettledDebts = false;
      let iOweThisPerson = false;
      let openWithMe = false;

      for (const d of debts) {
        // Person owes me (person is debtor, I am creditor)
        if (d.debtorId === person.id && d.creditorId === 'me') {
          if (!d.paid) {
            netWithMe += d.amount; // positive = they owe me
            hasUnsettledDebts = true;
            if (d.amount > 0) openWithMe = true;
          }
        }
        // I owe person (I am debtor, person is creditor)
        if (d.debtorId === 'me' && d.creditorId === person.id) {
          if (!d.paid) {
            netWithMe -= d.amount; // negative = I owe them
            iOweThisPerson = true;
            if (d.amount > 0) openWithMe = true;
          }
        }
      }

      // --- peer balances (person ↔ other persons, not involving me) ---
      const peerDebts = peers.filter((peer) => peer.debtor.id === person.id);
      if (peers.some((peer) => peer.debtor.id === person.id || peer.creditor.id === person.id)) {
        hasUnsettledDebts = true;
      }

      return {
        person,
        netWithMe: Math.round(netWithMe * 100) / 100,
        peerDebts,
        hasUnsettledDebts,
        iOweThisPerson,
        openWithMe,
      };
    });
  }

  getDebtsToSettle(
    personId: number,
    transactions: Transaction[],
    direction: 'person-pays-me' | 'i-pay-person',
  ): DebtEntry[] {
    return selectDebtsToSettle(this.computeAllDebts(transactions), personId, direction);
  }

  getDebtsBetweenMeAndPerson(personId: number, transactions: Transaction[]): DebtEntry[] {
    const debts = this.computeAllDebts(transactions);
    return debts.filter((debt) => {
      if (debt.paid) return false;

      return (
        (debt.debtorId === personId && debt.creditorId === 'me') ||
        (debt.debtorId === 'me' && debt.creditorId === personId)
      );
    });
  }

  /** The unpaid debts between two people who aren't me, either way round. */
  getDebtsBetweenPeople(firstId: number, secondId: number, transactions: Transaction[]): DebtEntry[] {
    return selectDebtsBetweenPeople(this.computeAllDebts(transactions), firstId, secondId);
  }

  /**
   * Marks the outstanding debt between Person X and me as settled.
   */
  async markPersonSettled(personId: number, transactions: Transaction[]): Promise<void> {
    await this.markDebtsSettled(
      this.getDebtsToSettle(personId, transactions, 'person-pays-me'),
      transactions,
    );
  }

  /**
   * Marks 'me' as having paid back Person X.
   * Used when I owe this person (they paid and I split with them).
   */
  async markMePaid(personId: number, transactions: Transaction[]): Promise<void> {
    await this.markDebtsSettled(
      this.getDebtsToSettle(personId, transactions, 'i-pay-person'),
      transactions,
    );
  }

  async markDebtsSettled(debts: DebtEntry[], transactions: Transaction[]): Promise<void> {
    await Promise.all(
      [...paidPersonUpdates(debts, transactions)].map(([transactionId, paidIds]) =>
        this.transactionService.updateSplitPaidPersons(transactionId, paidIds),
      ),
    );
  }
}

/**
 * The splitPaidPersonIds each transaction has once these debts are settled (0 stands for me),
 * keyed by transaction id. Transactions not in the list are skipped.
 */
export function paidPersonUpdates(
  debts: DebtEntry[],
  transactions: Transaction[],
): Map<string, number[]> {
  const updates = new Map<string, number[]>();
  for (const debt of debts) {
    const transaction = transactions.find((item) => item.id === debt.transactionId);
    if (!transaction) continue;

    const paidIds = updates.get(debt.transactionId) ?? [...(transaction.splitPaidPersonIds ?? [])];
    const paidId = debt.debtorId === 'me' ? 0 : debt.debtorId;
    if (!paidIds.includes(paidId)) paidIds.push(paidId);
    updates.set(debt.transactionId, paidIds);
  }
  return updates;
}

export function selectDebtsToSettle(
  debts: DebtEntry[],
  personId: number,
  direction: 'person-pays-me' | 'i-pay-person',
): DebtEntry[] {
  return debts.filter((debt) => {
    if (debt.paid) return false;

    return direction === 'person-pays-me'
      ? debt.debtorId === personId && debt.creditorId === 'me'
      : debt.debtorId === 'me' && debt.creditorId === personId;
  });
}

export function selectDebtsBetweenPeople(
  debts: DebtEntry[],
  firstId: number,
  secondId: number,
): DebtEntry[] {
  return debts.filter(
    (debt) =>
      !debt.paid &&
      ((debt.debtorId === firstId && debt.creditorId === secondId) ||
        (debt.debtorId === secondId && debt.creditorId === firstId)),
  );
}

/**
 * The net balance of each pair of people who aren't me and still have unpaid debts between
 * them, with debts both ways cancelled out. A pair whose debts cancel exactly is still listed,
 * at 0, so it can be cleared; it goes under whichever of the two comes first in PEOPLE.
 */
export function computePeerBalances(debts: DebtEntry[]): PeerBalance[] {
  const order = (id: number) => PEOPLE.findIndex((person) => person.id === id);
  // Keyed by the pair in PEOPLE order; positive: the first owes the second.
  const nets = new Map<string, { first: number; second: number; net: number }>();

  for (const debt of debts) {
    if (debt.paid || debt.debtorId === 'me' || debt.creditorId === 'me') continue;
    if (debt.debtorId === debt.creditorId || debt.amount <= 0) continue;

    const debtorFirst = order(debt.debtorId) < order(debt.creditorId);
    const first = debtorFirst ? debt.debtorId : debt.creditorId;
    const second = debtorFirst ? debt.creditorId : debt.debtorId;
    const key = `${first}|${second}`;
    const pair = nets.get(key) ?? { first, second, net: 0 };
    pair.net += debtorFirst ? debt.amount : -debt.amount;
    nets.set(key, pair);
  }

  const balances: PeerBalance[] = [];
  for (const { first, second, net } of nets.values()) {
    const firstPerson = PEOPLE.find((person) => person.id === first);
    const secondPerson = PEOPLE.find((person) => person.id === second);
    if (!firstPerson || !secondPerson) continue;

    const rounded = Math.round(net * 100) / 100;
    balances.push(
      rounded < 0
        ? { debtor: secondPerson, creditor: firstPerson, netOwed: -rounded }
        : { debtor: firstPerson, creditor: secondPerson, netOwed: rounded },
    );
  }
  return balances;
}

/**
 * Computes split amounts given a total and the list of people sharing the bill.
 * Returns myShare (the amount the app user pays, absorbing any remainder cent)
 * and the per-person base share for storage in the enriched transaction.
 */
export function computeSplit(
  totalAmount: number,
  _paidById: 'me' | number,
  splitWith: number[],
): { myShare: number } {
  const totalPeople = splitWith.length + 1;
  const baseShare = Math.floor((totalAmount / totalPeople) * 100) / 100;
  const myShare = Math.round((totalAmount - baseShare * (totalPeople - 1)) * 100) / 100;
  return { myShare };
}

export function computeSplitDebtEntries(tx: Transaction): DebtEntry[] {
  if (
    !tx.isSplit ||
    tx.paidBy === undefined ||
    tx.totalAmount === undefined ||
    tx.totalAmount === null
  ) {
    return [];
  }

  const paidPersonIds = tx.splitPaidPersonIds ?? [];
  const splitType = tx.splitType ?? 'split';

  if (splitType === 'custom') {
    const entries: DebtEntry[] = [];
    const customAmounts = tx.customSplitAmounts ?? {};
    const participants: Array<'me' | number> = ['me', ...(tx.splitBy ?? [])].filter((person) =>
      Object.prototype.hasOwnProperty.call(customAmounts, person),
    ) as Array<'me' | number>;

    for (const participant of participants) {
      if (participant === tx.paidBy) {
        continue;
      }

      const amount = Number(customAmounts[participant] ?? 0);
      const debtorId = participant;
      const creditorId = tx.paidBy;
      const numericId = participant === 'me' ? 0 : participant;

      entries.push({
        transactionId: tx.id,
        description: tx.description,
        date: tx.date,
        debtorId,
        creditorId,
        amount: Math.round(amount * 100) / 100,
        transactionTotalAmount: tx.totalAmount,
        paid: paidPersonIds.includes(numericId),
      });
    }

    return entries;
  }

  const allParticipants: ('me' | number)[] = ['me', ...(tx.splitBy ?? [])];
  const totalPeople = allParticipants.length;
  const baseShare = Math.floor((tx.totalAmount / totalPeople) * 100) / 100;
  const myShare = Math.round((tx.totalAmount - baseShare * (totalPeople - 1)) * 100) / 100;

  const debts: DebtEntry[] = [];
  for (const participant of allParticipants) {
    if (participant === tx.paidBy) {
      continue;
    }

    const numericId = participant === 'me' ? 0 : participant;
    const share = participant === 'me' ? myShare : baseShare;
    debts.push({
      transactionId: tx.id,
      description: tx.description,
      date: tx.date,
      debtorId: participant,
      creditorId: tx.paidBy,
      amount: share,
      transactionTotalAmount: tx.totalAmount,
      paid: paidPersonIds.includes(numericId),
    });
  }

  return debts;
}
