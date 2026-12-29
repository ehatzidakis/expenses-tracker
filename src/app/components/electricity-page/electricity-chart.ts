import { DecimalPipe } from '@angular/common';
import {
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { scaleBand, scaleLinear } from 'd3-scale';
import { shortDate } from '../../utils/confirm-text';
import { column, rect } from '../../utils/chart-shapes';
import { BillView, billColumns, providerColors } from '../../utils/electricity';
import { SensitiveDirective } from '../../utils/sensitive.directive';

const HEIGHT = 206;
const PAD = { top: 22, right: 4, bottom: 36, left: 0 };
/** Narrowest slot a bill may get before the chart scrolls sideways. */
const MIN_SLOT = 24;
/** The tick labels sit in their own column so they stay put while the bills scroll. */
const AXIS_W = 44;
/** Gap between the power part of a bill and the other charges above it. */
const GAP = 2;
/** Columns that aren't selected, and other charges next to power, step back to this strength. */
const DIM = 0.5;

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** The empty slot before a column that follows missing months. */
const gapKey = (key: string) => `gap/${key}`;

/** What the columns measure: kWh a day, the bill in euros, or the price per kWh. */
export type ElectricityChartMode = 'kwh' | 'cost' | 'price';

const TITLES: Record<ElectricityChartMode, string> = {
  kwh: 'kWh a day, per bill',
  cost: 'Cost per bill',
  price: 'Power price per kWh, per bill',
};

/**
 * One column per bill, coloured by provider. Cost stacks the energy (solid) under the other
 * charges (half strength). A bill of several months is spread over equal monthly columns, which are
 * selected together. Months with no bills leave one empty slot with a dashed line. Tapping a column
 * selects its bill. Built like the month chart.
 */
@Component({
  selector: 'app-electricity-chart',
  standalone: true,
  imports: [DecimalPipe, SensitiveDirective],
  host: { class: 'block' },
  template: `
    <div class="relative flex">
      <div class="relative shrink-0" [style.width.px]="axisW" [style.height.px]="height" aria-hidden="true">
        @for (tick of ticks(); track tick.value) {
          @if (mode() === 'kwh') {
            <span
              class="absolute right-2 -translate-y-1/2 text-[11px] leading-none text-ink-3 tabular-nums"
              [style.top.px]="tick.y"
              >{{ tick.label }}</span
            >
          } @else {
            <span
              class="absolute right-2 -translate-y-1/2 text-[11px] leading-none text-ink-3 tabular-nums"
              [style.top.px]="tick.y"
              appSensitive="xs"
              >{{ tick.label }}</span
            >
          }
        }
      </div>
      <div
        #scroller
        class="min-w-0 flex-1 overflow-x-auto overscroll-x-contain [scrollbar-width:none]"
        (scroll)="onScroll($event)"
      >
        <svg
          [attr.width]="width()"
          [attr.height]="height"
          [attr.viewBox]="'0 0 ' + width() + ' ' + height"
          class="block overflow-visible"
          role="group"
          [attr.aria-label]="title()"
        >
          @for (tick of ticks(); track tick.value) {
            <line
              x1="0"
              [attr.x2]="width() - pad.right"
              [attr.y1]="tick.y"
              [attr.y2]="tick.y"
              class="stroke-ink/10"
              stroke-width="1"
              shape-rendering="crispEdges"
            />
          }

          @for (gap of gaps(); track gap.key) {
            <line
              [attr.x1]="gap.cx"
              [attr.x2]="gap.cx"
              [attr.y1]="pad.top"
              [attr.y2]="height - pad.bottom"
              class="chart-gap stroke-ink/40"
              stroke-width="1"
              stroke-dasharray="3 4"
            />
          }

          @for (bar of bars(); track bar.key) {
            @for (segment of bar.segments; track $index) {
              <path
                [attr.d]="segment.path"
                [style.fill]="bar.color"
                [attr.opacity]="segment.opacity"
                class="transition-opacity duration-150"
              />
            }
            @if (bar.selected && bar.valueLabel) {
              @if (mode() === 'kwh') {
                <text
                  [attr.x]="bar.labelX"
                  [attr.y]="bar.labelY"
                  text-anchor="middle"
                  class="fill-ink-2 stroke-ground text-[11px] font-medium tabular-nums [paint-order:stroke]"
                  stroke-width="3"
                >
                  {{ bar.valueLabel }}
                </text>
              } @else {
                <text
                  [attr.x]="bar.labelX"
                  [attr.y]="bar.labelY"
                  text-anchor="middle"
                  class="fill-ink-2 stroke-ground text-[11px] font-medium tabular-nums [paint-order:stroke]"
                  stroke-width="3"
                  appSensitive="xs"
                >
                  {{ bar.valueLabel }}
                </text>
              }
            }
            <text
              [attr.x]="bar.cx"
              [attr.y]="height - 21"
              text-anchor="middle"
              class="text-[11px]"
              [class]="bar.selected ? 'fill-ink font-semibold' : 'fill-ink-3'"
            >
              {{ bar.month }}
            </text>
            @if (bar.year) {
              <text [attr.x]="bar.cx" [attr.y]="height - 7" text-anchor="middle" class="fill-ink-3 text-[11px]">
                {{ bar.year }}
              </text>
            }
          }

          <!-- One pointer surface over the plot: a tap picks the nearest bill. Keyboard: one stop. -->
          <rect
            x="0"
            y="0"
            [attr.width]="width()"
            [attr.height]="height"
            fill="transparent"
            class="cursor-pointer outline-none focus-visible:stroke-ember [touch-action:pan-x_pan-y]"
            stroke-width="2"
            tabindex="0"
            role="slider"
            aria-label="Bill"
            aria-valuemin="0"
            [attr.aria-valuemax]="bills().length - 1"
            [attr.aria-valuenow]="selectedIndex()"
            [attr.aria-valuetext]="valueText()"
            (click)="pickAt($event)"
            (keydown)="onKey($event)"
          />
        </svg>
      </div>
      @if (olderHidden()) {
        <div
          class="pointer-events-none absolute top-0 w-7 bg-linear-to-r from-ground to-transparent"
          [style.left.px]="axisW"
          [style.height.px]="height - pad.bottom"
          aria-hidden="true"
        ></div>
      }
    </div>

    <p class="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-ink-3">
      @for (provider of providers(); track provider.name) {
        <span class="flex items-center gap-1.5">
          <span class="size-2.5 rounded-[2px]" [style.background]="provider.color" aria-hidden="true"></span>
          <span class="chart-key-provider">{{ provider.name }}</span>
        </span>
      }
      @if (mode() === 'cost') {
        <span>Solid is power, faded is other charges</span>
      }
      @if (spread()) {
        <span>Longer bills are spread evenly over their months</span>
      }
      @if (gaps().length) {
        <span>Dashed line: months with no bills</span>
      }
    </p>

    <!-- The box clips it: a table ignores the 1px width of sr-only and would widen the page. -->
    <div class="sr-only">
      <table>
        <caption>{{ title() }}</caption>
        <thead>
          <tr>
            <th scope="col">Bill</th>
            <th scope="col">Provider</th>
            <th scope="col">kWh</th>
            <th scope="col">kWh a day</th>
            <th scope="col">Power</th>
            <th scope="col">Total</th>
            <th scope="col">Power per kWh</th>
            <th scope="col">Whole bill per kWh</th>
          </tr>
        </thead>
        <tbody>
          @for (bill of bills(); track bill.id) {
            <tr>
              <th scope="row">{{ date(bill.from) }} to {{ date(bill.to) }}</th>
              <td>{{ bill.provider }}, {{ bill.program }}</td>
              <td>{{ bill.kwh | number: '1.0-0' }}</td>
              <td>{{ bill.perDay | number: '1.1-1' }}</td>
              <td appSensitive="xs">{{ bill.powerCost === null ? 'Unknown' : '€' + (bill.powerCost | number: '1.2-2') }}</td>
              <td appSensitive="xs">{{ bill.totalCost === null ? 'Unknown' : '€' + (bill.totalCost | number: '1.2-2') }}</td>
              <td appSensitive="xs">{{ bill.powerPrice === null ? 'Unknown' : '€' + (bill.powerPrice | number: '1.3-3') }}</td>
              <td appSensitive="xs">{{ bill.allInPrice === null ? 'Unknown' : '€' + (bill.allInPrice | number: '1.3-3') }}</td>
            </tr>
          }
        </tbody>
      </table>
    </div>
  `,
})
export class ElectricityChartComponent {
  protected readonly height = HEIGHT;
  protected readonly pad = PAD;
  protected readonly axisW = AXIS_W;
  protected readonly date = shortDate;

  /** Every bill, oldest first. */
  readonly bills = input.required<BillView[]>();
  readonly mode = input<ElectricityChartMode>('kwh');
  /** Whether €/kWh counts the whole bill rather than power only. */
  readonly wholeBill = input(false);
  readonly selectedId = input<string | null>(null);
  readonly select = output<string>();

  protected readonly title = computed(() =>
    this.mode() === 'price' && this.wholeBill() ? 'Whole bill per kWh, per bill' : TITLES[this.mode()],
  );

  private readonly scroller = viewChild.required<ElementRef<HTMLElement>>('scroller');
  private readonly destroyRef = inject(DestroyRef);
  private readonly containerWidth = signal(314);

  private readonly columns = computed(() => billColumns(this.bills()));
  protected readonly spread = computed(() => this.columns().some((column) => column.parts > 1));
  /** One slot per column, plus an empty one wherever months are missing. */
  private readonly slots = computed(() =>
    this.columns().flatMap(({ key, gap }) => (gap ? [gapKey(key), key] : [key])),
  );

  readonly width = computed(() =>
    Math.max(this.containerWidth(), this.slots().length * MIN_SLOT + PAD.right),
  );

  readonly selectedIndex = computed(() => {
    const i = this.bills().findIndex((bill) => bill.id === this.selectedId());
    return i === -1 ? this.bills().length - 1 : i;
  });

  protected readonly valueText = computed(() => {
    const bill = this.bills()[this.selectedIndex()];
    return bill ? `${shortDate(bill.from)} to ${shortDate(bill.to)}` : null;
  });

  private readonly colors = computed(() => providerColors(this.bills()));
  protected readonly providers = computed(() =>
    [...this.colors()].map(([name, color]) => ({ name, color })),
  );

  /** True once older bills have scrolled off to the left. */
  readonly olderHidden = signal(false);

  private value(bill: BillView): number | null {
    const mode = this.mode();
    if (mode === 'kwh') return bill.perDay;
    if (mode === 'cost') return bill.totalCost;
    return this.wholeBill() ? bill.allInPrice : bill.powerPrice;
  }

  private label(value: number): string {
    const mode = this.mode();
    if (mode === 'kwh') return value.toFixed(1);
    return mode === 'cost' ? `€${Math.round(value).toLocaleString('en-US')}` : `€${value.toFixed(3)}`;
  }

  private readonly x = computed(() =>
    scaleBand<string>()
      .domain(this.slots())
      .range([PAD.left, this.width() - PAD.right])
      .paddingOuter(0.05),
  );

  protected readonly gaps = computed(() => {
    const x = this.x();
    return this.columns()
      .filter((column) => column.gap)
      .map(({ key }) => ({ key, cx: (x(gapKey(key)) ?? 0) + x.bandwidth() / 2 }));
  });

  private readonly y = computed(() => {
    const top = Math.max(...this.columns().map((column) => this.value(column) ?? 0)) || 1;
    return scaleLinear()
      .domain([0, top])
      .range([HEIGHT - PAD.bottom, PAD.top])
      .nice(3);
  });

  readonly ticks = computed(() => {
    const y = this.y();
    const price = this.mode() === 'price';
    const euro = this.mode() === 'kwh' ? '' : '€';
    return y.ticks(3).map((value) => ({
      value,
      y: Math.round(y(value)) + 0.5,
      label: `${euro}${price && value > 0 ? value.toFixed(2) : value.toLocaleString('en-US')}`,
    }));
  });

  readonly bars = computed(() => {
    const x = this.x();
    const y = this.y();
    const zero = y(0);
    const slotW = x.bandwidth();
    const barW = Math.min(24, Math.max(6, slotW * 0.62));
    const columns = this.columns();
    const selectedId = this.bills()[this.selectedIndex()]?.id;

    return columns.map((bill, i) => {
      const cx = (x(bill.key) ?? 0) + slotW / 2;
      const left = cx - barW / 2;
      const selected = bill.id === selectedId;
      const strength = selected ? 1 : DIM;
      const value = this.value(bill);
      const top = value === null ? zero : y(value);

      const segments: { path: string; opacity: number }[] = [];
      if (value !== null && this.mode() === 'cost' && bill.powerCost !== null && bill.otherCost! > 0) {
        const line = y(bill.powerCost);
        segments.push(
          { path: rect(left, line, barW, zero - line), opacity: strength },
          { path: column(left, top, barW, line - GAP - top, 'up'), opacity: strength * DIM },
        );
      } else if (value !== null) {
        segments.push({ path: column(left, top, barW, zero - top, 'up'), opacity: strength });
      }

      // One label per bill, centred over its columns.
      const labelled = selected && value !== null && columns[i - 1]?.id !== bill.id;
      const each = bill.parts > 1 && this.mode() === 'cost' ? ' each' : '';
      const valueLabel = labelled ? this.label(value) + each : '';
      const labelCx = cx + ((bill.parts - 1) * x.step()) / 2;
      // Keep the label inside the plot: the newest bill sits against the right edge.
      const half = valueLabel.length * 3.3 + 2;
      return {
        id: bill.id,
        key: bill.key,
        color: this.colors().get(bill.provider),
        selected,
        segments: segments.filter((segment) => segment.path),
        cx,
        labelX: Math.min(Math.max(labelCx, half), this.width() - PAD.right - half),
        labelY: top - 6,
        valueLabel,
        month: MONTHS[bill.month],
        // The year only where it changes.
        year: i === 0 || bill.year !== columns[i - 1].year ? `'${String(bill.year).slice(-2)}` : '',
      };
    });
  });

  onScroll(event: Event): void {
    this.olderHidden.set((event.target as HTMLElement).scrollLeft > 4);
  }

  pickAt(event: MouseEvent): void {
    const svg = (event.target as SVGElement).ownerSVGElement;
    const bars = this.bars();
    if (!svg || !bars.length) return;
    const x = event.clientX - svg.getBoundingClientRect().left;
    const nearest = bars.reduce((best, bar) =>
      Math.abs(bar.cx - x) < Math.abs(best.cx - x) ? bar : best,
    );
    this.select.emit(nearest.id);
  }

  onKey(event: KeyboardEvent): void {
    const bills = this.bills();
    let next = this.selectedIndex();
    if (event.key === 'ArrowLeft') next--;
    else if (event.key === 'ArrowRight') next++;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = bills.length - 1;
    if (next === this.selectedIndex() || next < 0 || next >= bills.length) return;
    event.preventDefault();
    this.select.emit(bills[next].id);
  }

  constructor() {
    afterNextRender(() => {
      if (typeof ResizeObserver === 'undefined') return;
      const observer = new ResizeObserver(([entry]) => {
        this.containerWidth.set(Math.max(240, Math.floor(entry.contentRect.width)));
      });
      observer.observe(this.scroller().nativeElement);
      this.destroyRef.onDestroy(() => observer.disconnect());
    });

    // The newest bill sits at the right: jump there whenever the width changes.
    effect(() => {
      this.width();
      const el = this.scroller().nativeElement;
      requestAnimationFrame(() => (el.scrollLeft = el.scrollWidth));
    });
  }
}
