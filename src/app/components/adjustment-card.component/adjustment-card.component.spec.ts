import { ComponentFixture, TestBed } from '@angular/core/testing';

import { AdjustmentCardComponent } from './adjustment-card.component';

describe('AdjustmentCardComponent', () => {
  let component: AdjustmentCardComponent;
  let fixture: ComponentFixture<AdjustmentCardComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AdjustmentCardComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(AdjustmentCardComponent);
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

  it('keeps the arrow between the title and the Open label, so amounts line up', async () => {
    fixture.componentRef.setInput('adjustment', {
      id: '2',
      title: 'Xmas Gifts',
      adjType: false,
      isGroup: true,
      isSelectable: true,
      amount: 283.49,
      startDate: new Date(2026, 11, 10),
      endDate: new Date(2026, 11, 31),
    });
    fixture.componentRef.setInput('expandable', true);
    await fixture.whenStable();

    const row = fixture.nativeElement.querySelector('button') as HTMLElement;
    const title = row.querySelector('.truncate')!;
    const arrow = title.nextElementSibling!;
    expect(arrow.tagName.toLowerCase()).toBe('svg');
    expect(arrow.nextElementSibling!.textContent!.trim()).toBe('Open');
    expect(row.lastElementChild!.textContent).toContain('€283.49');
  });
});
