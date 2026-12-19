import { Component, inject } from '@angular/core';
import { MonthCardService } from '../../services/month-card.service';
import { SwitchComponent } from '../switch/switch';

@Component({
  selector: 'app-month-card-setting',
  standalone: true,
  imports: [SwitchComponent],
  host: { class: 'block' },
  template: `
    <app-switch
      label="Rings on the month card"
      caption="Turn off to show the bar instead"
      [checked]="monthCard.rings()"
      (toggled)="monthCard.setRings($event)"
    />
  `,
})
export class MonthCardSettingComponent {
  protected readonly monthCard = inject(MonthCardService);
}
