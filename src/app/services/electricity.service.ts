import { Injectable, inject } from '@angular/core';
import { QueryClient, injectQuery } from '@tanstack/angular-query-experimental';
import { ElectricityBill, NewElectricityBill } from '../models/electricity.model';
import { AuthService } from './auth.service';
import { ELECTRICITY_LOCAL_BILLS, ELECTRICITY_STORE } from './electricity-store';
import { SyncMarkerService } from './sync-marker.service';

/**
 * The household's electricity bills: kWh, dates, provider and program. They stand on their own:
 * no month, budget, average or Splitz total reads them.
 */
@Injectable({ providedIn: 'root' })
export class ElectricityService {
  private readonly authService = inject(AuthService);
  private readonly queryClient = inject(QueryClient);
  private readonly syncMarker = inject(SyncMarkerService);
  private readonly store = inject(ELECTRICITY_STORE);

  /** True on the dev server's private copy, where changes stay in this browser. */
  readonly isTestCopy = inject(ELECTRICITY_LOCAL_BILLS) !== null;

  /** The test copy has its own key, which is not kept on the device between launches. */
  private readonly queryRoot = this.isTestCopy ? 'electricityTestCopy' : 'electricityBills';

  billsQuery() {
    return injectQuery(() => {
      const uid = this.authService.user()?.uid ?? null;
      return {
        queryKey: [this.queryRoot, uid],
        enabled: !!uid,
        queryFn: () => this.fetchAll(),
      };
    });
  }

  fetchAll(): Promise<ElectricityBill[]> {
    return this.store.list();
  }

  async add(bill: NewElectricityBill): Promise<void> {
    await this.store.add(bill);
    await this.saved();
  }

  async update(bill: ElectricityBill): Promise<void> {
    await this.store.update(bill);
    await this.saved();
  }

  async remove(id: string): Promise<void> {
    await this.store.remove(id);
    await this.saved();
  }

  private async saved(): Promise<void> {
    if (!this.isTestCopy) await this.syncMarker.bump();
    await this.queryClient.invalidateQueries({ queryKey: [this.queryRoot] });
  }
}
