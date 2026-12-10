import { ComponentFixture, TestBed } from '@angular/core/testing';
import { QueryClient } from '@tanstack/angular-query-experimental';

import { EditAdjustmentComponent } from './edit-adjustment.component';
import { AdjustmentService } from '../../services/adjustment-service';
import type { Adjustment } from '../../models/adjustments.model';

describe('EditAdjustmentComponent', () => {
  let component: EditAdjustmentComponent;
  let fixture: ComponentFixture<EditAdjustmentComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [EditAdjustmentComponent],
      providers: [{ provide: QueryClient, useValue: new QueryClient() }],
    }).compileComponents();

    fixture = TestBed.createComponent(EditAdjustmentComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('adjustment', {
      id: '1',
      title: 'Test',
      adjType: true,
      amount: 10,
      startDate: new Date(),
      endDate: new Date(),
    });
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('names the one-off and its amount when asking to delete it', () => {
    expect(component.deleteText()).toEqual({
      title: 'Delete “Test”?',
      message: "This income of €10.00 will be removed. This can't be undone.",
    });
  });

  it('refuses a last day before the first day and says why', async () => {
    component.adjustmentModel.update((m) => ({ ...m, startDate: '2026-09-10', endDate: '2026-09-08' }));
    await fixture.whenStable();
    expect(component.adjustmentForm().invalid()).toBe(true);
    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      "The end date can't be before the start date.",
    );
  });

  it('edits a trip by name, dates and Accepting expenses only', async () => {
    fixture.componentRef.setInput('adjustment', {
      id: '2',
      title: 'Weekend',
      adjType: false,
      amount: 0,
      startDate: new Date('2026-09-01'),
      endDate: new Date('2026-09-04'),
      isTrip: true,
      isSelectable: true,
    });
    await fixture.whenStable();
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Trip name');
    expect(text).toContain('Accepting expenses');
    expect(text).not.toContain('Income');
    expect((fixture.nativeElement as HTMLElement).querySelector('#adj-edit-amount')).toBeNull();
  });
});

describe('EditAdjustmentComponent, one-off that holds purchases', () => {
  let component: EditAdjustmentComponent;
  let fixture: ComponentFixture<EditAdjustmentComponent>;
  const updateAdjustment = vi.fn().mockResolvedValue(undefined);
  const christmas: Adjustment = {
    id: 'x',
    title: 'Christmas',
    adjType: false,
    amount: 85,
    startDate: new Date('2026-12-01'),
    endDate: new Date('2026-12-24'),
    isGroup: true,
    isSelectable: true,
  };

  beforeEach(async () => {
    updateAdjustment.mockClear();
    await TestBed.configureTestingModule({
      imports: [EditAdjustmentComponent],
      providers: [
        { provide: QueryClient, useValue: new QueryClient() },
        { provide: AdjustmentService, useValue: { updateAdjustment } },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(EditAdjustmentComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('adjustment', christmas);
    await fixture.whenStable();
  });

  it('edits a grouped one-off by name, dates and Accepting expenses only', () => {
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('#adj-edit-amount')).toBeNull();
    expect(el.textContent).toContain('Accepting expenses');
    expect(el.textContent).not.toContain('Income');
    expect(el.textContent).not.toContain('Trip');
  });

  it('saves without writing the total back', async () => {
    await component.onSubmit(new Event('submit'));
    expect(updateAdjustment).toHaveBeenCalledWith(
      'x',
      expect.objectContaining({ amount: undefined, isTrip: false, isSelectable: true }),
    );
  });

  it('names its total when asking to delete it', () => {
    expect(component.deleteText().message).toBe(
      "The one-off and its €85.00 total will be removed. This can't be undone.",
    );
  });
});
