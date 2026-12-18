import { DebtEntry, KIOSK_PERSON_ID, PEOPLE } from '../../models/splitz.model';
import { Transaction } from '../../models/transaction.model';
import { computeSplitDebtEntries } from '../../services/splitz.service';
import { compareNewestFirst } from '../../services/transaction-service';

/** One split, worded for the kiosk person ("You"). */
export interface KioskSplitRow {
  id: string;
  date: string;
  description: string;
  category: string;
  /** 'You', the owner's name or another person's. */
  payer: string;
  /** The full bill. */
  total: number;
  /** What is still owed to or by the kiosk person, the owner's first. Empty: settled. */
  openDebts: string[];
}

/**
 * Where the kiosk person and the owner stand for one month. 'even': open debts both ways that
 * cancel out. 'settled-with-owner': only something with another person is still open.
 */
export type KioskMonthStatus = 'settled' | 'settled-with-owner' | 'owed' | 'owes' | 'even';

export interface KioskSplitMonth {
  /** 'YYYY-MM' */
  key: string;
  /** The full bills added up. */
  total: number;
  /** The kiosk person's part of those bills, whoever paid. */
  share: number;
  /** Between the kiosk person and the owner only. Positive: the owner owes them. */
  balance: number;
  status: KioskMonthStatus;
  /** Newest first. */
  rows: KioskSplitRow[];
}

const OWNER_NAME = 'Eftihis';

const round = (value: number) => Math.round(value * 100) / 100;

function nameOf(id: 'me' | number | undefined, personId: number): string {
  if (id === personId) return 'You';
  if (id === 'me') return OWNER_NAME;
  return PEOPLE.find((person) => person.id === id)?.name ?? 'Someone else';
}

export function includesPerson(tx: Transaction, personId: number): boolean {
  return tx.paidBy === personId || Boolean(tx.splitBy?.includes(personId));
}

/** The person's part of the bill, including when they paid it. */
export function personShare(tx: Transaction, personId: number): number {
  if (tx.splitType === 'custom') return round(Number(tx.customSplitAmounts?.[personId] ?? 0));
  if (!tx.splitBy?.includes(personId)) return 0;
  // The same base share computeSplitDebtEntries gives everyone but the owner.
  return Math.floor(((tx.totalAmount ?? 0) / (tx.splitBy.length + 1)) * 100) / 100;
}

/** The person's unpaid debts in one split, either way round, the owner's first. */
function openDebtsOf(tx: Transaction, personId: number): DebtEntry[] {
  return computeSplitDebtEntries(tx)
    .filter(
      (debt) =>
        !debt.paid &&
        debt.amount > 0 &&
        (debt.debtorId === personId || debt.creditorId === personId),
    )
    .sort((a, b) => Number(isWithOwner(b)) - Number(isWithOwner(a)));
}

function isWithOwner(debt: DebtEntry): boolean {
  return debt.debtorId === 'me' || debt.creditorId === 'me';
}

function debtText(debt: DebtEntry, personId: number): string {
  const amount = `€${debt.amount.toFixed(2)}`;
  if (debt.creditorId === personId) {
    return isWithOwner(debt)
      ? `Owed to you ${amount}`
      : `${nameOf(debt.debtorId, personId)} owes you ${amount}`;
  }
  return isWithOwner(debt)
    ? `You owe ${amount}`
    : `You owe ${nameOf(debt.creditorId, personId)} ${amount}`;
}

function buildMonth(key: string, transactions: Transaction[], personId: number): KioskSplitMonth {
  let total = 0;
  let share = 0;
  let balance = 0;
  let openWithOwner = false;
  let openWithOthers = false;

  const rows = [...transactions].sort(compareNewestFirst).map((tx): KioskSplitRow => {
    const debts = openDebtsOf(tx, personId);
    for (const debt of debts) {
      if (!isWithOwner(debt)) {
        openWithOthers = true;
        continue;
      }
      openWithOwner = true;
      balance += debt.creditorId === personId ? debt.amount : -debt.amount;
    }
    total += tx.totalAmount ?? 0;
    share += personShare(tx, personId);

    return {
      id: tx.id,
      date: tx.date,
      description: tx.description,
      category: tx.category,
      payer: nameOf(tx.paidBy, personId),
      total: tx.totalAmount ?? 0,
      openDebts: debts.map((debt) => debtText(debt, personId)),
    };
  });

  balance = round(balance);
  let status: KioskMonthStatus = openWithOthers ? 'settled-with-owner' : 'settled';
  if (openWithOwner) status = balance > 0 ? 'owed' : balance < 0 ? 'owes' : 'even';

  return { key, total: round(total), share: round(share), balance, status, rows };
}

/** The kiosk person's splits by month, newest first. The current month is always there. */
export function kioskSplitMonths(
  transactions: readonly Transaction[],
  currentMonth: string,
  personId = KIOSK_PERSON_ID,
): KioskSplitMonth[] {
  const byMonth = new Map<string, Transaction[]>([[currentMonth, []]]);
  for (const tx of transactions) {
    if (!includesPerson(tx, personId)) continue;
    const key = tx.date.slice(0, 7);
    const month = byMonth.get(key);
    if (month) month.push(tx);
    else byMonth.set(key, [tx]);
  }

  return [...byMonth]
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([key, items]) => buildMonth(key, items, personId));
}

/** This month as 'YYYY-MM', in local time. */
export function currentMonthKey(now = new Date()): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}
