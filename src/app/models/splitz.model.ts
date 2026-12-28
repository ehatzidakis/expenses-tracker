export interface Person {
  id: number;
  name: string;
}

export const PEOPLE: Person[] = [
  { id: 1, name: 'Stavi' },
  { id: 3, name: 'Harry' },
  { id: 2, name: 'Alex' },
];

/** The kiosk login is always Stavi's. */
export const KIOSK_PERSON_ID = (PEOPLE.find((person) => person.name === 'Stavi') ?? PEOPLE[0]).id;

/** A single debt derived from an enriched split transaction. */
export interface DebtEntry {
  transactionId: string;
  description: string;
  date: string;
  /** Who owes — 'me' or a person ID. */
  debtorId: 'me' | number;
  /** Who is owed — 'me' or a person ID. */
  creditorId: 'me' | number;
  /** Amount owed (always positive). */
  amount: number;
  /** Original full amount of the split transaction. */
  transactionTotalAmount: number;
  /** Whether the debtor has marked this debt as settled. */
  paid: boolean;
}

/** Net balance between two non-me parties, with debts both ways cancelled out. */
export interface PeerBalance {
  debtor: Person;
  creditor: Person;
  /** Net amount the debtor owes the creditor. 0: their open debts cancel out exactly. */
  netOwed: number;
}

/** Aggregated summary for one person, shown in the Splitzes modal. */
export interface PersonSummary {
  person: Person;
  /**
   * Net balance between me and this person.
   *  positive → they owe me
   *  negative → I owe them
   */
  netWithMe: number;
  /** This person's outstanding debts to other people (not me). */
  peerDebts: PeerBalance[];
  /** True when this person has at least one unpaid debt (to me or peers). */
  hasUnsettledDebts: boolean;
  /** True when I have at least one unpaid debt to this person. */
  iOweThisPerson: boolean;
  /**
   * True when an unpaid debt is open between me and this person, either way. Can be true at a
   * netWithMe of 0, when what we owe each other cancels out, so it can still be settled.
   */
  openWithMe: boolean;
}

export type SplitzParticipant = 'me' | number;

export interface SplitzSettlementRecord {
  id: string;
  recordType: 'settlement';
  transactionId?: string;
  description?: string;
  date?: string;
  debtorId: SplitzParticipant;
  creditorId: SplitzParticipant;
  amount: number;
  note?: string;
  settledAt?: string;
  createdAt: string;
  createdByUid: string;
}
