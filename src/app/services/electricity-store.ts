import { InjectionToken, inject } from '@angular/core';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  updateDoc,
} from 'firebase/firestore/lite';
import { db } from '../firebase.config';
import { ElectricityBill, NewElectricityBill } from '../models/electricity.model';
import { LOCAL_BILLS } from './electricity-local-bills';

const COLLECTION = 'electricityBills';
const LOCAL_KEY = 'electricity-test-copy';

/** Where the bills are kept. */
export interface ElectricityStore {
  /** Every bill, oldest first. */
  list(): Promise<ElectricityBill[]>;
  add(bill: NewElectricityBill): Promise<void>;
  update(bill: ElectricityBill): Promise<void>;
  remove(id: string): Promise<void>;
}

export class FirestoreElectricityStore implements ElectricityStore {
  async list(): Promise<ElectricityBill[]> {
    const snapshot = await getDocs(collection(db, COLLECTION));
    return snapshot.docs.map((item) => ({ id: item.id, ...fields(item.data()) })).sort(byStart);
  }

  async add(bill: NewElectricityBill): Promise<void> {
    await addDoc(collection(db, COLLECTION), fields(bill));
  }

  async update(bill: ElectricityBill): Promise<void> {
    await updateDoc(doc(db, COLLECTION, bill.id), fields(bill));
  }

  async remove(id: string): Promise<void> {
    await deleteDoc(doc(db, COLLECTION, id));
  }
}

/** The dev server's test copy: starts from the given bills and keeps changes in this browser. */
export class LocalElectricityStore implements ElectricityStore {
  /** Which starting bills the saved changes belong to; when those change, the copy starts over. */
  private readonly seed: string;

  constructor(private readonly initial: ElectricityBill[]) {
    this.seed = JSON.stringify(initial);
  }

  async list(): Promise<ElectricityBill[]> {
    return this.read().sort(byStart);
  }

  async add(bill: NewElectricityBill): Promise<void> {
    // Not crypto.randomUUID: a phone on http://192.168… is not a secure context.
    const id = `local-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    this.write([...this.read(), { id, ...fields(bill) }]);
  }

  async update(bill: ElectricityBill): Promise<void> {
    this.write(this.read().map((item) => (item.id === bill.id ? bill : item)));
  }

  async remove(id: string): Promise<void> {
    this.write(this.read().filter((item) => item.id !== id));
  }

  private read(): ElectricityBill[] {
    try {
      const saved = JSON.parse(localStorage.getItem(LOCAL_KEY) ?? 'null');
      if (saved?.seed === this.seed && Array.isArray(saved.bills)) return saved.bills;
    } catch {
      // An unreadable copy starts over from the given bills.
    }
    return [...this.initial];
  }

  private write(bills: ElectricityBill[]): void {
    localStorage.setItem(LOCAL_KEY, JSON.stringify({ seed: this.seed, bills }));
  }
}

/** The private test copy on the dev server; null everywhere else. */
export const ELECTRICITY_LOCAL_BILLS = new InjectionToken<ElectricityBill[] | null>(
  'ELECTRICITY_LOCAL_BILLS',
  { providedIn: 'root', factory: () => LOCAL_BILLS },
);

export const ELECTRICITY_STORE = new InjectionToken<ElectricityStore>('ELECTRICITY_STORE', {
  providedIn: 'root',
  factory: () => {
    const local = inject(ELECTRICITY_LOCAL_BILLS);
    return local ? new LocalElectricityStore(local) : new FirestoreElectricityStore();
  },
});

/** Only the bill's own fields, without the id. A missing price is null: Firestore refuses undefined. */
function fields(data: Partial<Record<keyof NewElectricityBill, unknown>>): NewElectricityBill {
  return {
    from: String(data.from ?? ''),
    to: String(data.to ?? ''),
    kwh: Number(data.kwh) || 0,
    powerCost: price(data.powerCost),
    totalCost: price(data.totalCost),
    provider: String(data.provider ?? ''),
    program: String(data.program ?? ''),
  };
}

function price(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function byStart(a: ElectricityBill, b: ElectricityBill): number {
  return a.from.localeCompare(b.from) || a.to.localeCompare(b.to);
}
