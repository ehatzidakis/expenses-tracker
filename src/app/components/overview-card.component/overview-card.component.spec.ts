import { ComponentFixture, TestBed } from '@angular/core/testing';

import { OverviewCardComponent } from './overview-card.component';

describe('OverviewCardComponent', () => {
  let component: OverviewCardComponent;
  let fixture: ComponentFixture<OverviewCardComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [OverviewCardComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(OverviewCardComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('totalSpend', 0);
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('shows income, spent and saved per year for monthly, one-offs and in total', async () => {
    fixture.componentRef.setInput('yearlyBreakdown', [
      {
        year: 2025,
        monthlyExpenses: 1000,
        oneOffExpenses: 300,
        monthlySaved: 500,
        oneOffBonuses: 450,
      },
      {
        year: 2026,
        monthlyExpenses: 2000,
        oneOffExpenses: 200,
        monthlySaved: -600,
        oneOffBonuses: 75.5,
      },
    ]);
    component.expanded.set(true);
    await fixture.whenStable();

    const years = [...(fixture.nativeElement as HTMLElement).querySelectorAll('tbody')].map(
      (year) =>
        [...year.querySelectorAll('tr')].map((row) =>
          [...row.children].map((cell) => cell.textContent?.trim() ?? ''),
        ),
    );

    // Income − spent = saved on every row.
    expect(years).toEqual([
      [
        ['2025'],
        ['Monthly', '€1,500.00', '€1,000.00', '€500.00'],
        ['One-offs', '€450.00', '€300.00', '€150.00'],
        ['Total', '€1,950.00', '€1,300.00', '€650.00'],
      ],
      [
        ['2026'],
        ['Monthly', '€1,400.00', '€2,000.00', '−€600.00'],
        ['One-offs', '€75.50', '€200.00', '−€124.50'],
        ['Total', '€1,475.50', '€2,200.00', '−€724.50'],
      ],
    ]);
  });
});
