import { PEOPLE, SplitzParticipant, SplitzSettlementRecord } from '../../models/splitz.model';
import { Transaction } from '../../models/transaction.model';

/** One settled debt, with details from its transaction when that still exists. */
export interface SettlementRow extends SplitzSettlementRecord {
  category?: string;
  transactionTotalAmount?: number;
}

/** Everything one "Settle up" recorded. */
export interface SettlementGroup {
  id: string;
  settledAt: string;
  /**
   * The other person in the settle-up (the side that isn't me). In a settle-up between two
   * other people, the one of them who comes first in PEOPLE.
   */
  counterpartId: SplitzParticipant;
  /** Set when the settle-up was between two other people: the second of them. */
  peerId?: number;
  /** Newest transaction first. */
  rows: SettlementRow[];
  /** What the counterpart owed me across the group. */
  owedToMe: number;
  /** What I owed the counterpart across the group. */
  iOwed: number;
  /** What the counterpart owed the peer, in a settle-up between two other people. */
  counterpartOwedPeer: number;
  /** What the peer owed the counterpart, in a settle-up between two other people. */
  peerOwedCounterpart: number;
  /**
   * owedToMe − iOwed. Positive: they paid me; negative: I paid them. Between two other people,
   * counterpartOwedPeer − peerOwedCounterpart: positive, the counterpart paid the peer.
   */
  net: number;
  total: number;
  note?: string;
  /** Oldest and newest dated transactions in the group. */
  first?: SettlementRow;
  last?: SettlementRow;
}

const round = (value: number) => Math.round(value * 100) / 100;

function counterpartOf(record: SplitzSettlementRecord): SplitzParticipant {
  if (record.debtorId === 'me') return record.creditorId;
  return record.debtorId;
}

const order = (id: number) => PEOPLE.findIndex((person) => person.id === id);

/** The two people of a settle-up between two other people, in PEOPLE order; else null. */
function peerPairOf(record: SplitzSettlementRecord): [number, number] | null {
  const { debtorId, creditorId } = record;
  if (debtorId === 'me' || creditorId === 'me') return null;
  return order(debtorId) <= order(creditorId) ? [debtorId, creditorId] : [creditorId, debtorId];
}

/**
 * Groups settlement records by the settle-up that wrote them. Every record from
 * one settle-up shares the same createdAt, so that plus the counterpart is the key.
 */
export function groupSettlements(
  records: readonly SplitzSettlementRecord[],
  transactions: readonly Transaction[] = [],
): SettlementGroup[] {
  const txById = new Map(transactions.map((tx) => [tx.id, tx]));
  const groups = new Map<string, SettlementGroup>();

  for (const record of records) {
    const pair = peerPairOf(record);
    const counterpartId = pair ? pair[0] : counterpartOf(record);
    const key = pair ? `${record.createdAt}|${pair[0]}-${pair[1]}` : `${record.createdAt}|${counterpartId}`;
    const tx = record.transactionId ? txById.get(record.transactionId) : undefined;
    const row: SettlementRow = {
      ...record,
      category: tx?.category,
      transactionTotalAmount: tx?.totalAmount,
    };

    let group = groups.get(key);
    if (!group) {
      group = {
        id: key,
        settledAt: record.settledAt ?? record.createdAt,
        counterpartId,
        ...(pair ? { peerId: pair[1] } : {}),
        rows: [],
        owedToMe: 0,
        iOwed: 0,
        counterpartOwedPeer: 0,
        peerOwedCounterpart: 0,
        net: 0,
        total: 0,
        note: record.note,
      };
      groups.set(key, group);
    }

    group.rows.push(row);
    group.total += record.amount;
    if (record.creditorId === 'me') group.owedToMe += record.amount;
    if (record.debtorId === 'me') group.iOwed += record.amount;
    if (pair && record.debtorId === pair[0]) group.counterpartOwedPeer += record.amount;
    if (pair && record.debtorId === pair[1]) group.peerOwedCounterpart += record.amount;
    if (!group.note && record.note) group.note = record.note;
  }

  for (const group of groups.values()) {
    group.owedToMe = round(group.owedToMe);
    group.iOwed = round(group.iOwed);
    group.counterpartOwedPeer = round(group.counterpartOwedPeer);
    group.peerOwedCounterpart = round(group.peerOwedCounterpart);
    group.net =
      group.peerId === undefined
        ? round(group.owedToMe - group.iOwed)
        : round(group.counterpartOwedPeer - group.peerOwedCounterpart);
    group.total = round(group.total);
    group.rows.sort((a, b) => (b.date ?? '').localeCompare(a.date ?? ''));
    const dated = group.rows.filter((row) => row.date);
    group.last = dated[0];
    group.first = dated[dated.length - 1];
  }

  return [...groups.values()].sort((a, b) => b.settledAt.localeCompare(a.settledAt));
}
