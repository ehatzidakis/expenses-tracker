import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { QueryClient, provideTanStackQuery } from '@tanstack/angular-query-experimental';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ElectricityBill } from '../models/electricity.model';
import { AuthService } from './auth.service';
import { ELECTRICITY_LOCAL_BILLS, ELECTRICITY_STORE } from './electricity-store';
import { ElectricityService } from './electricity.service';
import { SyncMarkerService } from './sync-marker.service';

const bill: ElectricityBill = {
  id: 'jan',
  from: '2020-01-01',
  to: '2020-01-31',
  kwh: 310,
  powerCost: 31,
  totalCost: 62,
  provider: 'Alpha',
  program: 'Fixed',
};

describe('ElectricityService', () => {
  const store = { list: vi.fn(), add: vi.fn(), update: vi.fn(), remove: vi.fn() };
  const bump = vi.fn();
  let client: QueryClient;

  function setup(localBills: ElectricityBill[] | null): ElectricityService {
    TestBed.configureTestingModule({
      providers: [
        provideTanStackQuery(client),
        { provide: AuthService, useValue: { user: signal({ uid: 'u1' }) } },
        { provide: SyncMarkerService, useValue: { bump } },
        { provide: ELECTRICITY_STORE, useValue: store },
        { provide: ELECTRICITY_LOCAL_BILLS, useValue: localBills },
      ],
    });
    return TestBed.inject(ElectricityService);
  }

  beforeEach(() => {
    vi.resetAllMocks();
    client = new QueryClient();
  });

  it('refreshes the bills and tells other devices after every save', async () => {
    const service = setup(null);
    const invalidate = vi.spyOn(client, 'invalidateQueries');
    const { id: _id, ...data } = bill;
    await service.add(data);
    await service.update(bill);
    await service.remove('jan');
    expect(store.add).toHaveBeenCalledWith(data);
    expect(store.update).toHaveBeenCalledWith(bill);
    expect(store.remove).toHaveBeenCalledWith('jan');
    expect(bump).toHaveBeenCalledTimes(3);
    expect(invalidate).toHaveBeenCalledTimes(3);
    expect(service.isTestCopy).toBe(false);
  });

  it('never touches the database marker while on the test copy', async () => {
    const service = setup([bill]);
    await service.remove('jan');
    expect(bump).not.toHaveBeenCalled();
    expect(service.isTestCopy).toBe(true);
  });

  it('passes a failed save on, without telling other devices', async () => {
    const service = setup(null);
    store.update.mockRejectedValue(new Error('denied'));
    await expect(service.update(bill)).rejects.toThrow('denied');
    expect(bump).not.toHaveBeenCalled();
  });
});
