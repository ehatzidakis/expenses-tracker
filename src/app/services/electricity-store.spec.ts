import { beforeEach, describe, expect, it, vi } from 'vitest';
import { addDoc, deleteDoc, getDocs, updateDoc } from 'firebase/firestore/lite';
import { ElectricityBill, NewElectricityBill } from '../models/electricity.model';
import { FirestoreElectricityStore, LocalElectricityStore } from './electricity-store';

vi.mock('firebase/firestore/lite', () => ({
  getFirestore: vi.fn(() => ({})),
  collection: vi.fn((_db: unknown, name: string) => name),
  doc: vi.fn((_db: unknown, name: string, id: string) => `${name}/${id}`),
  getDocs: vi.fn(),
  addDoc: vi.fn(),
  updateDoc: vi.fn(),
  deleteDoc: vi.fn(),
}));

// Made-up bills only.
const january: ElectricityBill = {
  id: 'jan',
  from: '2020-01-01',
  to: '2020-01-31',
  kwh: 310,
  powerCost: 31,
  totalCost: 62,
  provider: 'Alpha',
  program: 'Fixed',
};
const february: NewElectricityBill = {
  from: '2020-02-01',
  to: '2020-02-29',
  kwh: 290,
  powerCost: null,
  totalCost: 58,
  provider: 'Alpha',
  program: 'Fixed',
};

describe('LocalElectricityStore', () => {
  beforeEach(() => localStorage.clear());

  it('starts from the given bills', async () => {
    expect(await new LocalElectricityStore([january]).list()).toEqual([january]);
  });

  it('keeps an add, an edit and a delete across launches, oldest first', async () => {
    const store = new LocalElectricityStore([january]);
    await store.add(february);
    await store.update({ ...january, kwh: 300 });
    const reopened = await new LocalElectricityStore([january]).list();
    expect(reopened.map((bill) => bill.kwh)).toEqual([300, 290]);
    expect(reopened[1].id).toBeTruthy();

    await new LocalElectricityStore([january]).remove('jan');
    expect((await new LocalElectricityStore([january]).list()).map((b) => b.kwh)).toEqual([290]);
  });

  it('starts over when the given bills change', async () => {
    await new LocalElectricityStore([january]).remove('jan');
    const changed = { ...january, kwh: 400 };
    expect(await new LocalElectricityStore([changed]).list()).toEqual([changed]);
  });

  it('starts over when the saved copy cannot be read', async () => {
    await new LocalElectricityStore([january]).add(february);
    for (const key of Object.keys(localStorage)) localStorage.setItem(key, '{broken');
    expect(await new LocalElectricityStore([january]).list()).toEqual([january]);
  });
});

describe('FirestoreElectricityStore', () => {
  const store = new FirestoreElectricityStore();
  beforeEach(() => vi.clearAllMocks());

  it('reads the bills oldest first, with a missing price as null', async () => {
    const { id: _id, ...janData } = january;
    const { powerCost: _missing, ...febData } = february;
    vi.mocked(getDocs).mockResolvedValue({
      docs: [
        { id: 'feb', data: () => febData },
        { id: 'jan', data: () => janData },
      ],
    } as never);
    expect(await store.list()).toEqual([january, { ...february, id: 'feb' }]);
  });

  it('writes only the bill fields, never the id', async () => {
    await store.add(february);
    expect(addDoc).toHaveBeenCalledWith('electricityBills', february);

    const { id: _id, ...data } = january;
    await store.update(january);
    expect(updateDoc).toHaveBeenCalledWith('electricityBills/jan', data);

    await store.remove('jan');
    expect(deleteDoc).toHaveBeenCalledWith('electricityBills/jan');
  });
});
