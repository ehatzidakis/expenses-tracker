import { ComponentFixture, TestBed } from '@angular/core/testing';
import { QueryClient, provideTanStackQuery } from '@tanstack/angular-query-experimental';

import { SettingsPageComponent } from './settings-modal.component';
import { MonthCardService } from '../../services/month-card.service';

describe('SettingsPageComponent', () => {
  let component: SettingsPageComponent;
  let fixture: ComponentFixture<SettingsPageComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [SettingsPageComponent],
      providers: [provideTanStackQuery(new QueryClient())],
    }).compileComponents();

    fixture = TestBed.createComponent(SettingsPageComponent);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('switches the month card between rings and bar', async () => {
    const monthCard = TestBed.inject(MonthCardService);
    monthCard.setRings(true);
    await fixture.whenStable();
    const toggle = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>('[role="switch"]'),
    ).find((button) => button.textContent?.includes('Rings on the month card'));

    expect(toggle?.getAttribute('aria-checked')).toBe('true');
    toggle?.click();
    await fixture.whenStable();
    expect(monthCard.rings()).toBe(false);
    expect(toggle?.getAttribute('aria-checked')).toBe('false');
    localStorage.removeItem('monthCardRings');
  });
});
