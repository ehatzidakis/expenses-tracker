import { DecimalPipe } from '@angular/common';
import { Component, OnInit, computed, inject, input, output, signal } from '@angular/core';
import { ElectricityBill, NewElectricityBill } from '../../models/electricity.model';
import { ElectricityService } from '../../services/electricity.service';
import { PrivacyService } from '../../services/privacy.service';
import { TransactionService } from '../../services/transaction-service';
import { shortDate } from '../../utils/confirm-text';
import { shiftDateInputValue } from '../../utils/date-step';
import { normalizeDecimalInput } from '../../utils/decimal-input';
import { dateRange, daysBetween, overlapping, programName } from '../../utils/electricity';
import {
  BUTTON_PRIMARY,
  FIELD,
  FIELD_ERROR,
  FIELD_LABEL,
  IDLE_PILL,
  PILL_BASE,
} from '../../utils/pill-styles';
import { SensitiveDirective } from '../../utils/sensitive.directive';
import { DateStepperComponent } from '../date-stepper/date-stepper.component';
import { todayDateInputValue } from '../create-transaction.component/create-transaction.models';
import { EditFormShellComponent } from '../edit-form/edit-form-shell.component';

/** The form as typed: numbers stay text until they are saved. */
interface Draft {
  from: string;
  to: string;
  kwh: string;
  power: string;
  total: string;
  provider: string;
  program: string;
}

/** Longer than any real bill (some cover four months), so the year is probably wrong. */
const MAX_DAYS = 200;

/**
 * '' is null (unknown); anything that isn't a plain number of 0 or more is NaN. So is a number
 * with thousands separators ("1.250", "1.234,56"), which would otherwise be read as 1.25.
 */
function parseNumber(text: string): number | null {
  if (!text.trim()) return null;
  if (/[.,]\d{3}$|[.,].*[.,]/.test(text.trim())) return NaN;
  const value = Number(normalizeDecimalInput(text));
  return value >= 0 ? value : NaN;
}

/** Adds an electricity bill, or edits and deletes one. */
@Component({
  selector: 'app-electricity-bill-form',
  standalone: true,
  imports: [DecimalPipe, DateStepperComponent, EditFormShellComponent, SensitiveDirective],
  host: { class: 'block' },
  template: `
    <app-edit-form-shell
      [title]="bill() ? 'Edit bill' : 'Add bill'"
      [formInvalid]="false"
      [submitting]="submitting()"
      [deleting]="deleting()"
      [privacyDisabled]="privacy.isPrivacyMode()"
      [errorMessage]="errorMessage()"
      [showActions]="!!bill()"
      deleteLabel="Delete bill"
      deleteTitle="Delete this bill?"
      [deleteMessage]="deleteMessage()"
      [showDeleteConfirm]="confirming()"
      (submitted)="save($event)"
      (deleteRequested)="confirming.set(true)"
      (deleteConfirmed)="remove()"
      (deleteCancelled)="confirming.set(false)"
    >
      @for (day of dayFields; track day.key) {
        <div class="space-y-1.5">
          <label [for]="day.id" [class]="fieldLabel">{{ day.label }}</label>
          <app-date-stepper>
            <div class="relative min-w-0 flex-1">
              <input
                #dateInput
                [id]="day.id"
                type="date"
                [value]="draft()[day.key]"
                (input)="set(day.key, $event)"
                [class]="field + ' scheme-dark text-transparent [-webkit-text-fill-color:transparent]'"
              />
              <span
                class="pointer-events-none absolute inset-0 flex items-center px-3.5 text-[15px] text-ink"
                aria-hidden="true"
                >{{ date(draft()[day.key]) || 'Pick a date' }}</span
              >
            </div>
          </app-date-stepper>
          @if (shown()[day.key]; as message) {
            <span [class]="fieldError">{{ message }}</span>
          }
        </div>
      }

      <div class="space-y-1.5">
        <label for="bill-kwh" [class]="fieldLabel">kWh</label>
        <input
          id="bill-kwh"
          type="text"
          inputmode="decimal"
          autocomplete="off"
          placeholder="0"
          [value]="draft().kwh"
          (input)="set('kwh', $event)"
          [class]="field + ' tabular-nums'"
        />
        @if (shown().kwh; as message) {
          <span [class]="fieldError">{{ message }}</span>
        }
      </div>

      <div class="grid grid-cols-2 gap-3">
        @for (price of priceFields; track price.key) {
          <div class="space-y-1.5">
            <label [for]="price.id" [class]="fieldLabel">{{ price.label }}</label>
            <div
              class="flex min-h-12 items-center gap-1 rounded-xl border border-edge bg-panel px-3.5 transition-colors focus-within:border-ember"
            >
              <span class="text-ink-3" aria-hidden="true">€</span>
              <input
                [id]="price.id"
                type="text"
                inputmode="decimal"
                autocomplete="off"
                placeholder="Unknown"
                [value]="draft()[price.key]"
                (input)="set(price.key, $event)"
                class="w-full min-w-0 bg-transparent text-ink tabular-nums placeholder:text-ink-4 focus-visible:outline-none"
                appSensitive
              />
            </div>
            @if (shown()[price.key]; as message) {
              <span [class]="fieldError">{{ message }}</span>
            }
          </div>
        }
      </div>
      @if (lastExpense(); as amount) {
        <button
          type="button"
          class="-my-2 min-h-11 text-left text-[13px] text-ember-ink cursor-pointer"
          (click)="patch({ total: '' + amount })"
        >
          Last electricity expense
          <span appSensitive="xs">€{{ amount | number: '1.2-2' }}</span> · tap to use as the whole bill
        </button>
      }

      @if (programs().length) {
        <div role="group" aria-label="Earlier programs" class="flex flex-wrap gap-2">
          @for (item of programs(); track name(item)) {
            <button
              type="button"
              [class]="pill"
              (click)="patch({ provider: item.provider, program: item.program })"
            >
              {{ name(item) }}
            </button>
          }
        </div>
      }
      <div class="grid grid-cols-2 gap-3">
        <div class="space-y-1.5">
          <label for="bill-provider" [class]="fieldLabel">Provider</label>
          <input
            id="bill-provider"
            type="text"
            autocomplete="off"
            maxlength="40"
            [value]="draft().provider"
            (input)="set('provider', $event)"
            [class]="field"
          />
          @if (shown().provider; as message) {
            <span [class]="fieldError">{{ message }}</span>
          }
        </div>
        <div class="space-y-1.5">
          <label for="bill-program" [class]="fieldLabel">Program</label>
          <input
            id="bill-program"
            type="text"
            autocomplete="off"
            maxlength="40"
            [value]="draft().program"
            (input)="set('program', $event)"
            [class]="field"
          />
        </div>
      </div>

      @if (!bill()) {
        <button
          type="submit"
          [class]="primary + ' w-full'"
          [disabled]="submitting() || privacy.isPrivacyMode()"
        >
          {{ submitting() ? 'Saving…' : 'Add bill' }}
        </button>
      }
    </app-edit-form-shell>
  `,
})
export class ElectricityBillFormComponent implements OnInit {
  protected readonly field = FIELD;
  protected readonly fieldLabel = FIELD_LABEL;
  protected readonly fieldError = FIELD_ERROR;
  protected readonly primary = BUTTON_PRIMARY;
  protected readonly pill = `${PILL_BASE} ${IDLE_PILL}`;
  protected readonly date = shortDate;
  protected readonly name = programName;
  protected readonly dayFields = [
    { key: 'from', id: 'bill-from', label: 'First day' },
    { key: 'to', id: 'bill-to', label: 'Last day' },
  ] as const;
  protected readonly priceFields = [
    { key: 'power', id: 'bill-power', label: 'Power only' },
    { key: 'total', id: 'bill-total', label: 'Whole bill' },
  ] as const;

  private readonly electricity = inject(ElectricityService);
  private readonly transactions = inject(TransactionService);
  protected readonly privacy = inject(PrivacyService);

  /** The bill to edit, or null to add one. */
  readonly bill = input.required<ElectricityBill | null>();
  /** Every bill, oldest first: for the starting values and the overlap check. */
  readonly bills = input.required<ElectricityBill[]>();
  /** Saved or deleted: the form can close. */
  readonly done = output<void>();

  readonly draft = signal<Draft>({
    from: '',
    to: '',
    kwh: '',
    power: '',
    total: '',
    provider: '',
    program: '',
  });
  readonly submitting = signal(false);
  readonly deleting = signal(false);
  readonly confirming = signal(false);
  readonly errorMessage = signal<string | null>(null);
  /** The whole amount of the newest electricity expense, offered for a new bill. */
  readonly lastExpense = signal<number | null>(null);

  /** Nothing is marked wrong until the first try to save. */
  private readonly tried = signal(false);
  protected readonly shown = computed(() => (this.tried() ? this.errors() : {}));

  protected readonly deleteMessage = computed(() => {
    const bill = this.bill();
    return bill ? `The bill for ${dateRange(bill.from, bill.to)} will be removed. This can't be undone.` : '';
  });

  /** Earlier provider and program pairs, the most recent first. */
  protected readonly programs = computed(() => [
    ...new Map([...this.bills()].reverse().map((bill) => [programName(bill), bill])).values(),
  ]);

  private readonly errors = computed<Partial<Record<keyof Draft, string>>>(() => {
    const draft = this.draft();
    const errors: Partial<Record<keyof Draft, string>> = {};
    if (!draft.from) errors.from = 'Pick the first day';
    if (!draft.to) errors.to = 'Pick the last day';
    else if (draft.from && draft.to < draft.from) {
      errors.to = "The last day can't be before the first day";
    } else if (draft.to > todayDateInputValue()) {
      errors.to = "The last day can't be in the future";
    } else if (draft.from && daysBetween(draft.from, draft.to) > MAX_DAYS) {
      errors.to = `That's ${daysBetween(draft.from, draft.to)} days. Check the year`;
    } else if (draft.from) {
      const other = overlapping({ id: this.bill()?.id, from: draft.from, to: draft.to }, this.bills());
      if (other) errors.to = `These dates overlap the bill for ${dateRange(other.from, other.to)}`;
    }

    if (!((parseNumber(draft.kwh) ?? 0) > 0)) errors.kwh = 'Enter the kWh as a plain number above 0, like 1250';
    const power = parseNumber(draft.power);
    const total = parseNumber(draft.total);
    if (Number.isNaN(power)) errors.power = 'Enter a plain number like 1250.50, or leave it blank';
    if (Number.isNaN(total)) errors.total = 'Enter a plain number like 1250.50, or leave it blank';
    if (power !== null && total !== null && power > total) {
      errors.power = "Power can't cost more than the whole bill";
    }
    if (!draft.provider.trim()) errors.provider = 'Enter the provider';
    return errors;
  });

  ngOnInit(): void {
    const bill = this.bill();
    if (bill) {
      this.draft.set({
        from: bill.from,
        to: bill.to,
        kwh: String(bill.kwh),
        power: bill.powerCost === null ? '' : String(bill.powerCost),
        total: bill.totalCost === null ? '' : String(bill.totalCost),
        provider: bill.provider,
        program: bill.program,
      });
      return;
    }
    const last = this.bills().at(-1);
    if (last) {
      this.patch({
        from: shiftDateInputValue(last.to, 1),
        provider: last.provider,
        program: last.program,
      });
    }
    void this.loadLastExpense();
  }

  protected set(key: keyof Draft, event: Event): void {
    this.patch({ [key]: (event.target as HTMLInputElement).value });
  }

  protected patch(change: Partial<Draft>): void {
    this.draft.update((draft) => ({ ...draft, ...change }));
  }

  async save(event: Event): Promise<void> {
    event.preventDefault();
    this.tried.set(true);
    if (this.submitting() || this.privacy.isPrivacyMode() || Object.keys(this.errors()).length) return;

    const draft = this.draft();
    const values: NewElectricityBill = {
      from: draft.from,
      to: draft.to,
      kwh: parseNumber(draft.kwh)!,
      powerCost: parseNumber(draft.power),
      totalCost: parseNumber(draft.total),
      provider: draft.provider.trim(),
      program: draft.program.trim(),
    };
    const bill = this.bill();
    this.submitting.set(true);
    this.errorMessage.set(null);
    try {
      await (bill
        ? this.electricity.update({ id: bill.id, ...values })
        : this.electricity.add(values));
      this.done.emit();
    } catch (error) {
      console.error('Saving the electricity bill failed:', error);
      this.errorMessage.set("Couldn't save the bill. Check your connection and try again.");
    } finally {
      this.submitting.set(false);
    }
  }

  async remove(): Promise<void> {
    const bill = this.bill();
    this.confirming.set(false);
    if (!bill || this.deleting()) return;
    this.deleting.set(true);
    this.errorMessage.set(null);
    try {
      await this.electricity.remove(bill.id);
      this.done.emit();
    } catch (error) {
      console.error('Deleting the electricity bill failed:', error);
      this.errorMessage.set("Couldn't delete the bill. Check your connection and try again.");
    } finally {
      this.deleting.set(false);
    }
  }

  /** Only a shortcut, so a failed load just doesn't offer it. */
  private async loadLastExpense(): Promise<void> {
    try {
      const page = await this.transactions.fetchPageByCategory('Utilities', null, false, 12);
      const last = page.items[0];
      if (last) this.lastExpense.set(last.isSplit ? (last.totalAmount ?? null) : last.amount);
    } catch (error) {
      console.warn('Could not load the last electricity expense:', error);
    }
  }
}
