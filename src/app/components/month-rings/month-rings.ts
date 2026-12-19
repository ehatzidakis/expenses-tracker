import { Component, computed, input } from '@angular/core';

const SIZE = 96;
const STROKE = 5;
/** Track showing between the two rings. */
const GAP = 2;
const OUTER = (SIZE - STROKE) / 2;
const INNER = OUTER - STROKE - GAP;

/**
 * Two progress rings sharing a centre, both filling clockwise from the top: the outer one is the
 * budget spent (ember, cherry once over, like every budget bar) and the inner one is the month
 * gone (cream, the colour that marks today on the bars). Up to two short lines sit inside.
 */
@Component({
  selector: 'app-month-rings',
  standalone: true,
  host: {
    class: 'relative block size-24 shrink-0',
    role: 'img',
    '[attr.aria-label]': 'label()',
  },
  styles: `
    .ring {
      transition: stroke-dasharray 500ms ease-out;
      animation: ring-in 700ms var(--ease-out-expo) both;
    }
    @keyframes ring-in {
      from {
        stroke-dasharray: 0 300;
      }
    }
  `,
  template: `
    <svg [attr.viewBox]="viewBox" class="size-full -rotate-90" fill="none" aria-hidden="true">
      @for (ring of rings(); track ring.name) {
        <circle
          [attr.cx]="centre"
          [attr.cy]="centre"
          [attr.r]="ring.radius"
          [attr.stroke-width]="stroke"
          class="stroke-ink/[0.07]"
        />
        <!-- Left out at zero, where the round cap would still show as a dot. -->
        @if (ring.share > 0) {
          <circle
            [attr.data-ring]="ring.name"
            [attr.cx]="centre"
            [attr.cy]="centre"
            [attr.r]="ring.radius"
            [attr.stroke-width]="stroke"
            [attr.class]="'ring ' + ring.color"
            stroke-linecap="round"
            [style.stroke-dasharray]="ring.dash"
          />
        }
      }
    </svg>
    <span
      class="absolute inset-0 flex flex-col items-center justify-center gap-1 leading-none whitespace-nowrap tabular-nums"
      aria-hidden="true"
    >
      <!-- "Not started" is the one title too long for 12px inside the inner ring. -->
      <span
        data-ring-text
        class="font-semibold text-ink"
        [class]="title().length > 9 ? 'text-[11px]' : 'text-[12px]'"
        >{{ title() }}</span>
      @if (caption()) {
        <span data-ring-text class="text-[11px] text-ink-2">{{ caption() }}</span>
      }
    </span>
  `,
})
export class MonthRingsComponent {
  /** Spent ÷ budget. Values above 1 fill the ring and turn it cherry. */
  readonly spent = input(0);
  /** Share of the month gone by the end of today (0–1). */
  readonly elapsed = input(0);
  readonly title = input('');
  readonly caption = input('');
  /** Spoken description of both rings and the text inside. */
  readonly label = input.required<string>();

  protected readonly viewBox = `0 0 ${SIZE} ${SIZE}`;
  protected readonly centre = SIZE / 2;
  protected readonly stroke = STROKE;

  protected readonly rings = computed(() => [
    ring('budget', OUTER, this.spent(), this.spent() > 1.00005 ? 'stroke-cherry-fill' : 'stroke-ember'),
    ring('month', INNER, this.elapsed(), 'stroke-ink-3'),
  ]);
}

function ring(name: string, radius: number, ratio: number, color: string) {
  const share = Math.max(0, Math.min(1, ratio));
  const length = 2 * Math.PI * radius;
  return { name, radius, color, share, dash: `${length * share} ${length}` };
}
