import { Injectable, inject } from '@angular/core';
import { injectQuery } from '@tanstack/angular-query-experimental';
import {
  collection,
  getDocs,
  setDoc,
  Timestamp,
  doc,
  updateDoc,
  deleteDoc,
} from 'firebase/firestore/lite';
import { Adjustment } from '../models/adjustments.model';
import { db } from '../firebase.config';
import { AuthService } from './auth.service';
import { SyncMarkerService } from './sync-marker.service';

export interface NewAdjustmentInput {
  description: string;
  amount: number;
  startDate: string; // 'YYYY-MM-DD'
  endDate: string; // 'YYYY-MM-DD'
  isAddition: boolean; // true for addition, false for deduction
  isTrip?: boolean; // Optional: true if it's a trip-related adjustment
  isSelectable?: boolean; // Optional: true if the adjustment can be selected
  isGroup?: boolean; // Optional: a one-off that holds linked transactions
}

/** The stored per-category totals; missing or malformed means none. */
function mapCategoryTotals(raw: unknown): Record<string, number> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  return Object.fromEntries(
    Object.entries(raw as Record<string, unknown>).map(([name, value]) => [
      name,
      Number(value) || 0,
    ]),
  );
}

@Injectable({
  providedIn: 'root',
})
export class AdjustmentService {
  private readonly authService = inject(AuthService);
  private readonly syncMarker = inject(SyncMarkerService);

  getAdjustmentsQuery() {
    return injectQuery(() => {
      const uid = this.authService.user()?.uid ?? null;

      return {
        queryKey: ['adjustments', uid],
        enabled: !!uid,
        queryFn: async (): Promise<Adjustment[]> => this.fetchAllAdjustments(),
      };
    });
  }

  async fetchAllAdjustmentsForExport(): Promise<Adjustment[]> {
    return this.fetchAllAdjustments();
  }

  private async fetchAllAdjustments(): Promise<Adjustment[]> {
    try {
      const adjustmentsRef = collection(db, 'adjustments');
      const snapshot = await getDocs(adjustmentsRef);

      return snapshot.docs.map((adjustmentDoc) =>
        this.mapAdjustment(adjustmentDoc.id, adjustmentDoc.data()),
      );
    } catch (err) {
      console.error('Firestore Fetch Error:', err);
      throw err;
    }
  }

  private mapAdjustment(id: string, data: Record<string, unknown>): Adjustment {
    const rawStartDate = data['startDate'];
    const rawEndDate = data['endDate'];

    return {
      id,
      title: data['title'],
      adjType: Boolean(data['adjType']),
      amount: Number(data['amount']) || 0,
      startDate:
        rawStartDate instanceof Timestamp
          ? rawStartDate.toDate()
          : new Date(rawStartDate as string),
      endDate:
        rawEndDate instanceof Timestamp ? rawEndDate.toDate() : new Date(rawEndDate as string),
      isTrip: Boolean(data['isTrip']),
      isSelectable: Boolean(data['isSelectable']),
      isGroup: Boolean(data['isGroup']),
      categoryTotals: mapCategoryTotals(data['categoryTotals']),
    } as Adjustment;
  }

  async createAdjustment(input: NewAdjustmentInput): Promise<string> {
    const adjustmentRef = doc(collection(db, 'adjustments'));

    await setDoc(adjustmentRef, {
      title: input.description,
      adjType: input.isAddition,
      amount: input.amount,
      startDate: input.startDate,
      endDate: input.endDate,
      isTrip: input.isTrip ?? false,
      isSelectable: input.isSelectable ?? false,
      isGroup: input.isGroup ?? false,
    });
    await this.syncMarker.bump();
    return adjustmentRef.id;
  }

  /** Leave `amount` out to keep the stored total, as a trip edit does. */
  async updateAdjustment(
    id: string,
    input: Omit<NewAdjustmentInput, 'amount'> & { amount?: number },
  ): Promise<void> {
    const adjRef = doc(db, 'adjustments', id);

    await updateDoc(adjRef, {
      title: input.description,
      adjType: input.isAddition,
      ...(input.amount === undefined ? {} : { amount: input.amount }),
      startDate: input.startDate,
      endDate: input.endDate,
      isTrip: input.isTrip ?? false,
      isSelectable: input.isSelectable ?? false,
    });
    await this.syncMarker.bump();
  }

  async deleteAdjustment(target: string | Adjustment): Promise<void> {
    const adjId = typeof target === 'string' ? target : target.id;
    const adjRef = doc(db, 'adjustments', adjId);
    await deleteDoc(adjRef);
    await this.syncMarker.bump();
  }
}
