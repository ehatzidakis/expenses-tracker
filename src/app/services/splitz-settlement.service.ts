import { Injectable, inject } from '@angular/core';
import { injectQuery } from '@tanstack/angular-query-experimental';
import { collection, doc, getDocs, query, where, writeBatch } from 'firebase/firestore/lite';
import { AuthService } from './auth.service';
import { SyncMarkerService } from './sync-marker.service';
import { paidPersonUpdates } from './splitz.service';
import { db } from '../firebase.config';
import { DebtEntry, SplitzParticipant, SplitzSettlementRecord } from '../models/splitz.model';
import { Transaction } from '../models/transaction.model';

@Injectable({ providedIn: 'root' })
export class SplitzSettlementService {
  private readonly authService = inject(AuthService);
  private readonly syncMarker = inject(SyncMarkerService);

  getHistoryQuery() {
    return injectQuery(() => {
      const uid = this.authService.user()?.uid ?? null;
      return {
        queryKey: ['splitzSettlementHistory', uid],
        enabled: !!uid,
        queryFn: () => this.fetchHistory(),
      };
    });
  }

  async fetchHistory(): Promise<SplitzSettlementRecord[]> {
    const uid = this.requireUid();
    const snapshot = await getDocs(
      query(collection(db, 'splitzSettlements'), where('createdByUid', '==', uid)),
    );

    return snapshot.docs
      .map((item) => item.data() as SplitzSettlementRecord)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  /**
   * Marks the debts settled on their transactions and records them in the history, in one
   * batch: both happen or neither does.
   */
  async settle(debts: DebtEntry[], transactions: Transaction[], note?: string): Promise<void> {
    const uid = this.requireUid();
    const batch = writeBatch(db);
    for (const [transactionId, paidIds] of paidPersonUpdates(debts, transactions)) {
      batch.update(doc(db, 'transactions', transactionId), { splitPaidPersonIds: paidIds });
    }
    for (const record of settlementRecords(debts, note, uid, new Date().toISOString())) {
      batch.set(doc(db, 'splitzSettlements', record.id), record, { merge: true });
    }
    await batch.commit();
    await this.syncMarker.bump();
  }

  private requireUid(): string {
    const uid = this.authService.user()?.uid;
    if (!uid) throw new Error('You must be signed in to manage Splitzes history.');
    return uid;
  }
}

/**
 * One history record per settled debt, all stamped with the same time so the history groups
 * them as one settle-up. A blank note is left out: Firestore refuses a field set to undefined.
 */
export function settlementRecords(
  debts: DebtEntry[],
  note: string | undefined,
  uid: string,
  settledAt: string,
): SplitzSettlementRecord[] {
  const trimmedNote = note?.trim();
  return debts.map((debt) => ({
    id: settlementRecordId(debt),
    recordType: 'settlement',
    transactionId: debt.transactionId,
    description: debt.description,
    date: debt.date,
    debtorId: debt.debtorId,
    creditorId: debt.creditorId,
    amount: debt.amount,
    ...(trimmedNote ? { note: trimmedNote } : {}),
    settledAt,
    createdAt: settledAt,
    createdByUid: uid,
  }));
}

/** Stable per debt, so recording the same settlement twice can't make a duplicate. */
function settlementRecordId(debt: DebtEntry): string {
  return [
    'settlement',
    debt.transactionId,
    participantKey(debt.debtorId),
    participantKey(debt.creditorId),
  ]
    .join('-')
    .replace(/[^a-zA-Z0-9_-]/g, '_');
}

function participantKey(participant: SplitzParticipant): string {
  return participant === 'me' ? 'me' : String(participant);
}
