import { Component, computed, input, signal } from "@angular/core";
import { day, int, pct, show } from "./fmt";
import type { ChartSpec, Table } from "./types";

export const SERIES = ["var(--s1)", "var(--s2)", "var(--s3)", "var(--s4)"];

/** A clean ceiling for a value axis: 1 for ratios that fit, else 1-2-5 steps. */
function niceMax(max: number, ratio: boolean): number {
  if (ratio) return max <= 1 ? 1 : Math.ceil(max * 10) / 10;
  if (max <= 0) return 1;
  const p = 10 ** Math.floor(Math.log10(max));
  for (const m of [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10])
    if (max <= m * p) return m * p;
  return 10 * p;
}

/**
 * The chart the API's rule picked, drawn in SVG. Bars: one band per category, up to four
 * measures side by side, 2px surface gap, 4px rounded tips. Lines: 2px, a crosshair on
 * hover. Ratio axes start at zero: an OEE chart that starts at 70% lies about the gap.
 */
@Component({
  selector: "oee-chart",
  standalone: true,
  template: `
    @if (spec().measures.length > 1) {
      <div class="legend" aria-hidden="true">
        @for (m of spec().measures; track m; let i = $index) {
          <span
            ><i [style.background]="color(i)"></i
            >{{ spec().labels[m] ?? m }}</span
          >
        }
      </div>
    }
    <div class="chart" (mouseleave)="hover.set(-1)">
      <svg
        [attr.viewBox]="'0 0 ' + W + ' ' + H"
        role="img"
        [attr.aria-label]="summary()"
      >
        @for (t of ticks(); track t) {
          <line
            class="grid"
            [attr.x1]="L"
            [attr.x2]="W"
            [attr.y1]="y(t)"
            [attr.y2]="y(t)"
          />
          <text [attr.x]="L - 8" [attr.y]="y(t) + 4" text-anchor="end">
            {{ tick(t) }}
          </text>
        }
        <line
          class="base"
          [attr.x1]="L"
          [attr.x2]="W"
          [attr.y1]="y(0)"
          [attr.y2]="y(0)"
        />
        @if (spec().kind === "bar") {
          @for (cat of xs(); track $index; let i = $index) {
            <g>
              <rect
                [attr.x]="band(i)"
                [attr.y]="T"
                [attr.width]="bandW()"
                [attr.height]="y(0) - T"
                fill="transparent"
                (mouseenter)="hover.set(i)"
                (click)="hover.set(i)"
              />
              @for (m of spec().measures; track m; let k = $index) {
                <path [attr.d]="bar(i, k)" [attr.fill]="color(k)" />
              }
              <text [attr.x]="cx(i)" [attr.y]="H - 8" text-anchor="middle">
                {{ xLabel(cat) }}
              </text>
              @if (spec().measures.length === 1 && (i === hi() || i === lo())) {
                <text
                  [attr.x]="cx(i)"
                  [attr.y]="y(val(i, 0)) - 8"
                  text-anchor="middle"
                  class="direct"
                >
                  {{ fmtVal(0, val(i, 0)) }}
                </text>
              }
            </g>
          }
        } @else {
          @for (m of spec().measures; track m; let k = $index) {
            <path
              [attr.d]="path(k)"
              fill="none"
              [attr.stroke]="color(k)"
              stroke-width="2"
              stroke-linejoin="round"
              stroke-linecap="round"
            />
          }
          @for (t of xTicks(); track t) {
            <text [attr.x]="px(t)" [attr.y]="H - 8" text-anchor="middle">
              {{ xLabel(xs()[t]) }}
            </text>
          }
          <rect
            [attr.x]="L"
            [attr.y]="T"
            [attr.width]="W - L"
            [attr.height]="y(0) - T"
            fill="transparent"
            (mousemove)="track($event)"
            (click)="track($event)"
          />
          @if (hover() >= 0) {
            <line
              class="base"
              [attr.x1]="px(hover())"
              [attr.x2]="px(hover())"
              [attr.y1]="T"
              [attr.y2]="y(0)"
            />
            @for (m of spec().measures; track m; let k = $index) {
              <circle
                [attr.cx]="px(hover())"
                [attr.cy]="y(val(hover(), k))"
                r="5"
                [attr.fill]="color(k)"
                stroke="var(--surface)"
                stroke-width="2"
              />
            }
          }
        }
      </svg>
      @if (hover() >= 0 && hover() < xs().length) {
        <div
          class="tooltip"
          [style.left.%]="(at(hover()) / W) * 100"
          [style.top.%]="(tipY() / H) * 100"
        >
          <b>{{ xLabel(xs()[hover()]) }}</b>
          @for (m of spec().measures; track m; let k = $index) {
            <span
              ><span>{{ spec().labels[m] ?? m }}</span
              ><strong>{{ fmtVal(k, val(hover(), k)) }}</strong></span
            >
          }
        </div>
      }
    </div>
  `,
  styles: [".direct { fill: var(--ink); font-weight: 600; font-size: 13px; }"],
})
export class Chart {
  spec = input.required<ChartSpec>();
  table = input.required<Table>();
  readonly W = 720;
  readonly H = 300;
  readonly L = 52;
  readonly T = 18;
  readonly B = 30;
  readonly hover = signal(-1);

  private col = (name: string) => this.table().columns.indexOf(name);
  readonly xs = computed(() =>
    this.table().rows.map((r) => r[this.col(this.spec().x)]),
  );
  private series = computed(() =>
    this.spec().measures.map((m) =>
      this.table().rows.map((r) => Number(r[this.col(m)] ?? 0)),
    ),
  );
  readonly max = computed(() =>
    niceMax(Math.max(0, ...this.series().flat()), this.spec().ratio),
  );
  readonly ticks = computed(() => [0, this.max() / 2, this.max()]);
  readonly bandW = computed(
    () => (this.W - this.L) / Math.max(1, this.xs().length),
  );
  readonly hi = computed(() =>
    this.series()[0].indexOf(Math.max(...this.series()[0])),
  );
  readonly lo = computed(() =>
    this.series()[0].indexOf(Math.min(...this.series()[0])),
  );
  readonly xTicks = computed(() => {
    const n = this.xs().length;
    const step = Math.max(1, Math.ceil(n / 7));
    return Array.from({ length: n }, (_, i) => i).filter(
      (i) => i % step === 0 || i === n - 1,
    );
  });
  readonly summary = computed(() => {
    const s = this.spec();
    return `${s.title}. ${this.xs().length} pontos. A tabela ao lado traz todos os valores.`;
  });

  color = (k: number) => SERIES[k % SERIES.length];
  val = (i: number, k: number) => this.series()[k][i];
  y = (v: number) => this.T + (1 - v / this.max()) * (this.H - this.T - this.B);
  band = (i: number) => this.L + i * this.bandW();
  cx = (i: number) => this.band(i) + this.bandW() / 2;
  px = (i: number) =>
    this.L + (i / Math.max(1, this.xs().length - 1)) * (this.W - this.L);
  at = (i: number) => (this.spec().kind === "bar" ? this.cx(i) : this.px(i));
  tipY = () =>
    Math.min(
      ...this.spec().measures.map((_, k) => this.y(this.val(this.hover(), k))),
    );
  tick = (t: number) => (this.spec().ratio ? pct(t, 0) : int(t));
  fmtVal = (k: number, v: number) => show(this.spec().measures[k], v);
  xLabel = (v: unknown) => {
    const text =
      typeof v === "string" && /^\d{4}-\d{2}-\d{2}/.test(v)
        ? day(v)
        : String(v ?? "");
    return text.length > 14 ? `${text.slice(0, 13)}…` : text;
  };

  /** One bar of a group; square at the baseline, 4px round tip, 2px gap to its neighbor. */
  bar(i: number, k: number): string {
    const m = this.spec().measures.length;
    const w = Math.min(24, (this.bandW() * 0.72 - (m - 1) * 2) / m);
    const group = m * w + (m - 1) * 2;
    const x = this.cx(i) - group / 2 + k * (w + 2);
    const y0 = this.y(0);
    const y1 = this.y(Math.max(0, this.val(i, k)));
    const r = Math.min(4, (y0 - y1) / 2, w / 2);
    return `M${x},${y0}V${y1 + r}Q${x},${y1} ${x + r},${y1}H${x + w - r}Q${x + w},${y1} ${x + w},${y1 + r}V${y0}Z`;
  }

  path(k: number): string {
    return this.series()
      [k].map(
        (v, i) =>
          `${i ? "L" : "M"}${this.px(i).toFixed(1)},${this.y(v).toFixed(1)}`,
      )
      .join("");
  }

  track(event: MouseEvent) {
    const svg = (event.target as SVGElement).ownerSVGElement!;
    const box = svg.getBoundingClientRect();
    const x = ((event.clientX - box.left) / box.width) * this.W;
    const n = this.xs().length;
    const i = Math.round(((x - this.L) / (this.W - this.L)) * (n - 1));
    this.hover.set(Math.max(0, Math.min(n - 1, i)));
  }
}

/** Twelve-odd weeks of a line's OEE: shape only, the last point marked. */
@Component({
  selector: "oee-spark",
  standalone: true,
  template: `<svg
    width="120"
    height="40"
    viewBox="0 0 120 40"
    role="img"
    [attr.aria-label]="label()"
  >
    <path
      [attr.d]="d()"
      fill="none"
      stroke="var(--s1)"
      stroke-width="2"
      stroke-linejoin="round"
      stroke-linecap="round"
    />
    <circle
      [attr.cx]="last()[0]"
      [attr.cy]="last()[1]"
      r="4"
      fill="var(--s1)"
      stroke="var(--surface)"
      stroke-width="2"
    />
  </svg>`,
})
export class Spark {
  values = input.required<number[]>();
  label = input("");
  /** One scale for every line on screen, so a 2-point wobble is not drawn as a cliff. */
  lo = input.required<number>();
  hi = input.required<number>();
  private points = computed(() => {
    const v = this.values();
    const lo = this.lo();
    const hi = this.hi();
    const span = hi - lo || 1;
    return v.map((x, i) => [
      4 + (i / Math.max(1, v.length - 1)) * 110,
      34 - ((x - lo) / span) * 28,
    ]);
  });
  d = computed(() =>
    this.points()
      .map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`)
      .join(""),
  );
  last = computed(() => this.points().at(-1) ?? [0, 0]);
}
