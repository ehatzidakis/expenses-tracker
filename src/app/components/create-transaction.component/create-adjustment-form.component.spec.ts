import { ComponentFixture, TestBed } from '@angular/core/testing';
import { QueryClient } from '@tanstack/angular-query-experimental';
import { CreateAdjustmentFormComponent } from './create-adjustment-form.component';
import { SplitStateStore } from './split-state.store';
import { AdjustmentService } from '../../services/adjustment-service';

describe('CreateAdjustmentFormComponent', () => {
  let component: CreateAdjustmentFormComponent;
  let fixture: ComponentFixture<CreateAdjustmentFormComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CreateAdjustmentFormComponent],
      providers: [{ provide: QueryClient, useValue: new QueryClient() }, SplitStateStore],
    }).compileComponents();

    fixture = TestBed.createComponent(CreateAdjustmentFormComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('isTrip', true);
    await fixture.whenStable();
  });

  it('starts a new trip accepting expenses', () => {
    expect(component.adjustmentModel().isSelectable).toBe(true);
    const yes = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('button')).find(
      (b) => b.textContent?.trim() === 'Yes',
    );
    expect(yes?.getAttribute('aria-pressed')).toBe('true');
  });

  it('carries the last day along when the first day moves past it', async () => {
    component.adjustmentModel.update((m) => ({ ...m, startDate: '2026-09-01', endDate: '2026-09-03' }));
    await fixture.whenStable();
    component.adjustmentModel.update((m) => ({ ...m, startDate: '2026-09-10' }));
    await fixture.whenStable();
    expect(component.adjustmentModel().endDate).toBe('2026-09-10');
  });

  it('refuses a last day moved before the first day', async () => {
    component.adjustmentModel.update((m) => ({ ...m, startDate: '2026-09-10', endDate: '2026-09-10' }));
    await fixture.whenStable();
    component.adjustmentModel.update((m) => ({ ...m, endDate: '2026-09-08' }));
    await fixture.whenStable();
    expect(component.adjustmentForm().invalid()).toBe(true);
    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      "The last day can't be before the first day.",
    );
  });
});

describe('CreateAdjustmentFormComponent, one-off that holds purchases', () => {
  let component: CreateAdjustmentFormComponent;
  let fixture: ComponentFixture<CreateAdjustmentFormComponent>;
  const createAdjustment = vi.fn().mockResolvedValue('new-id');

  beforeEach(async () => {
    createAdjustment.mockClear();
    await TestBed.configureTestingModule({
      imports: [CreateAdjustmentFormComponent],
      providers: [
        { provide: QueryClient, useValue: new QueryClient() },
        { provide: AdjustmentService, useValue: { createAdjustment } },
        SplitStateStore,
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(CreateAdjustmentFormComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('isTrip', false);
    await fixture.whenStable();
  });

  it('offers the switch on a one-off', () => {
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Holds several purchases');
  });

  it('hides the amount and starts open when it holds several purchases', async () => {
    component.setIsGroup(true);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('#adj-amount')).toBeNull();
    expect(el.textContent).toContain('Accepting expenses');
    expect(el.textContent).not.toContain('Income');
    expect(component.adjustmentModel()).toEqual(
      expect.objectContaining({ isGroup: true, isSelectable: true }),
    );
  });

  it('goes back to a plain one-off after adding a grouped one', async () => {
    component.setIsGroup(true);
    component.adjustmentModel.update((m) => ({ ...m, description: 'Christmas' }));
    await fixture.whenStable();
    await component.onSubmit(new Event('submit'));
    await fixture.whenStable();
    expect(createAdjustment).toHaveBeenCalledWith(
      expect.objectContaining({ description: 'Christmas', isGroup: true, amount: 0 }),
    );
    expect(component.adjustmentModel().isGroup).toBe(false);
    expect((fixture.nativeElement as HTMLElement).querySelector('#adj-amount')).not.toBeNull();
  });

  it('keeps the type and amount typed before when the switch goes back off', async () => {
    component.adjustmentModel.update((m) => ({ ...m, amount: 40 }));
    component.isAddition.set(true);
    component.setIsGroup(true);
    component.setIsGroup(false);
    await fixture.whenStable();
    expect(component.isAddition()).toBe(true);
    expect(component.adjustmentModel().amount).toBe(40);
  });
});
