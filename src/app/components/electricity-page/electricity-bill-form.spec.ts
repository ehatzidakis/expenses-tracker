import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ElectricityBill } from '../../models/electricity.model';
import { ElectricityService } from '../../services/electricity.service';
import { PrivacyService } from '../../services/privacy.service';
import { TransactionService } from '../../services/transaction-service';
import { ElectricityBillFormComponent } from './electricity-bill-form';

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
const february: ElectricityBill = {
  ...january,
  id: 'feb',
  from: '2020-02-01',
  to: '2020-02-29',
  provider: 'Beta',
  program: 'Online',
};

describe('ElectricityBillFormComponent', () => {
  let fixture: ComponentFixture<ElectricityBillFormComponent>;
  let el: HTMLElement;
  const done = vi.fn();
  const service = { add: vi.fn(), update: vi.fn(), remove: vi.fn() };
  const fetchPageByCategory = vi.fn();

  async function render(bill: ElectricityBill | null, bills = [january, february]): Promise<void> {
    TestBed.configureTestingModule({
      providers: [
        { provide: ElectricityService, useValue: service },
        { provide: TransactionService, useValue: { fetchPageByCategory } },
      ],
    });
    fixture = TestBed.createComponent(ElectricityBillFormComponent);
    fixture.componentRef.setInput('bill', bill);
    fixture.componentRef.setInput('bills', bills);
    fixture.componentInstance.done.subscribe(done);
    await fixture.whenStable();
    el = fixture.nativeElement;
  }

  const value = (id: string) => el.querySelector<HTMLInputElement>(`#${id}`)!.value;
  async function type(id: string, text: string): Promise<void> {
    const input = el.querySelector<HTMLInputElement>(`#${id}`)!;
    input.value = text;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    await fixture.whenStable();
  }
  async function submit(): Promise<void> {
    el.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
    await fixture.whenStable();
  }
  const button = (text: string) =>
    [...el.querySelectorAll('button')].find((b) => b.textContent?.trim().includes(text));

  beforeEach(() => {
    vi.resetAllMocks();
    localStorage.clear();
    fetchPageByCategory.mockResolvedValue({ items: [], lastDoc: null, hasMore: false });
  });

  it('stays readable in stealth mode, and still saves and deletes', async () => {
    await render(january);
    TestBed.inject(PrivacyService).enablePrivacyMode();
    await fixture.whenStable();
    expect(el.querySelectorAll('.blur-xs, .blur-sm, .blur-md')).toHaveLength(0);
    expect(button('Save changes')!.disabled).toBe(false);
    expect(button('Delete bill')!.disabled).toBe(false);
    await submit();
    expect(service.update).toHaveBeenCalledTimes(1);
  });

  it('starts a new bill the day after the last one, on the same program', async () => {
    await render(null);
    expect(value('bill-from')).toBe('2020-03-01');
    expect(value('bill-to')).toBe('');
    expect([value('bill-provider'), value('bill-program')]).toEqual(['Beta', 'Online']);
  });

  it('saves a new bill, reading a comma as a decimal point and a blank price as unknown', async () => {
    await render(null);
    await type('bill-to', '2020-03-31');
    await type('bill-kwh', '300');
    await type('bill-total', '12,5');
    await submit();
    expect(service.add).toHaveBeenCalledWith({
      from: '2020-03-01',
      to: '2020-03-31',
      kwh: 300,
      powerCost: null,
      totalCost: 12.5,
      provider: 'Beta',
      program: 'Online',
    });
    expect(done).toHaveBeenCalled();
  });

  it.each([
    ['bill-to', '', 'last day'],
    ['bill-to', '2020-02-10', 'before the first day'],
    ['bill-kwh', '0', 'kWh'],
    ['bill-kwh', 'abc', 'kWh'],
    ['bill-kwh', '1.250', 'plain number'],
    ['bill-total', '1.234,56', 'plain number'],
    ['bill-to', '2021-03-31', '396 days'],
    ['bill-to', '2999-03-31', 'in the future'],
    ['bill-power', 'abc', 'number'],
    ['bill-power', '99', 'more than the whole bill'],
    ['bill-provider', '  ', 'provider'],
    ['bill-from', '2020-02-20', 'overlap'],
  ])('refuses %s = "%s"', async (id, text, message) => {
    await render(null);
    await type('bill-to', '2020-03-31');
    await type('bill-kwh', '300');
    await type('bill-power', '20');
    await type('bill-total', '50');
    await type(id, text);
    await submit();
    expect(service.add).not.toHaveBeenCalled();
    expect(el.textContent).toContain(message);
  });

  it('allows a four-month bill', async () => {
    await render(null);
    await type('bill-to', '2020-07-01');
    await type('bill-kwh', '1250');
    await submit();
    expect(service.add).toHaveBeenCalled();
  });

  it('allows a bill that starts the day the last one ends', async () => {
    await render(null);
    await type('bill-from', '2020-02-29');
    await type('bill-to', '2020-03-31');
    await type('bill-kwh', '300');
    await submit();
    expect(service.add).toHaveBeenCalled();
  });

  it('edits a bill in place without calling it an overlap', async () => {
    await render(january);
    expect(value('bill-power')).toBe('31');
    await type('bill-kwh', '305');
    await submit();
    expect(service.update).toHaveBeenCalledWith({ ...january, kwh: 305 });
  });

  it('asks before deleting', async () => {
    await render(january);
    button('Delete bill')!.click();
    await fixture.whenStable();
    expect(service.remove).not.toHaveBeenCalled();
    const confirm = [...el.querySelectorAll('dialog button')].find(
      (b) => b.textContent?.trim() === 'Delete',
    ) as HTMLButtonElement;
    confirm.click();
    await fixture.whenStable();
    expect(service.remove).toHaveBeenCalledWith('jan');
    expect(done).toHaveBeenCalled();
  });

  it('has nothing to delete on a new bill', async () => {
    await render(null);
    expect(button('Delete bill')).toBeUndefined();
  });

  it('stays open with what was typed when saving fails', async () => {
    service.update.mockRejectedValue(new Error('denied'));
    await render(january);
    await type('bill-kwh', '305');
    await submit();
    expect(done).not.toHaveBeenCalled();
    expect(el.querySelector('[role=alert]')?.textContent).toContain("Couldn't save");
    expect(value('bill-kwh')).toBe('305');
  });

  it("offers the last electricity expense's full total, not my share", async () => {
    fetchPageByCategory.mockResolvedValue({
      items: [{ id: 't', amount: 25, isSplit: true, totalAmount: 50 }],
      lastDoc: null,
      hasMore: false,
    });
    await render(null);
    expect(value('bill-total')).toBe('');
    button('€50.00')!.click();
    await fixture.whenStable();
    expect(value('bill-total')).toBe('50');
  });

  it('works with no bills and no expenses to go by', async () => {
    fetchPageByCategory.mockRejectedValue(new Error('offline'));
    await render(null, []);
    expect(value('bill-provider')).toBe('');
    expect(value('bill-from')).toBe('');
    expect(el.querySelector('[role=alert]')).toBeNull();
  });

  it("doesn't offer earlier programs as buttons", async () => {
    await render(null);
    expect(button('Alpha · Fixed')).toBeUndefined();
    expect(button('Beta · Online')).toBeUndefined();
  });
});
