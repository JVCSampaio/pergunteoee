import { Component, computed, effect, inject } from "@angular/core";
import { Icon } from "./art";
import { Chart, SERIES, Spark } from "./charts";
import { compact, day, int, pct } from "./fmt";
import { Store } from "./state";
import type { ChartSpec, Factors, Table } from "./types";

/** Disponibilidade, performance, qualidade: always the same color, in every view. */
export const FACTORS: {
  key: keyof Factors;
  name: string;
  color: string;
  hint: string;
}[] = [
  {
    key: "disponibilidade",
    name: "Disponibilidade",
    color: SERIES[0],
    hint: "tempo operando sobre o planejado",
  },
  {
    key: "performance",
    name: "Performance",
    color: SERIES[1],
    hint: "ritmo real sobre a capacidade",
  },
  {
    key: "qualidade",
    name: "Qualidade",
    color: SERIES[2],
    hint: "unidades boas sobre o total",
  },
];

@Component({
  selector: "oee-plant",
  standalone: true,
  imports: [Icon, Spark],
  template: `
    @if (store.overview(); as o) {
      <h2 class="section-title">
        A planta no trimestre
        <small
          >{{ day(o.planta.inicio) }} a {{ day(o.planta.fim) }} de 2026 ·
          {{ int(o.planta.turnos) }} turnos</small
        >
      </h2>
      <dl
        class="equation"
        aria-label="OEE da planta: disponibilidade vezes performance vezes qualidade"
      >
        @for (f of factors; track f.key; let last = $last) {
          <div class="factor">
            <dt><i [style.background]="f.color"></i>{{ f.name }}</dt>
            <dd class="num">{{ pct(o.planta[f.key]) }}</dd>
            <p>{{ f.hint }}</p>
          </div>
          <div class="op" aria-hidden="true">{{ last ? "=" : "×" }}</div>
        }
        <div class="factor result">
          <dt>OEE da planta</dt>
          <dd class="num">{{ pct(o.planta.oee) }}</dd>
          <p>
            {{ compact(o.planta.produzido) }} produzidos,
            {{ pct(o.planta.produzido / o.planta.meta) }} da meta
          </p>
        </div>
      </dl>

      <div class="lines">
        @for (l of o.linhas; track l.linha) {
          <button
            type="button"
            class="line-card"
            (click)="store.openLine(l.linha, l.nome)"
            [attr.aria-label]="'Abrir o detalhe da ' + l.linha + ', ' + l.nome"
          >
            <span class="line-head"
              ><span class="tag">{{ l.linha }}</span
              ><span class="line-name">{{ l.nome }}</span></span
            >
            <span class="line-oee">
              <span
                ><span>OEE</span
                ><strong class="num">{{ pct(l.oee) }}</strong></span
              >
              <oee-spark
                [values]="weeks(l.semanas)"
                [lo]="sparkLo()"
                [hi]="sparkHi()"
                [label]="
                  'OEE semanal da ' +
                  l.linha +
                  ', de ' +
                  pct(minOf(l.semanas)) +
                  ' a ' +
                  pct(maxOf(l.semanas))
                "
              />
            </span>
            <span class="bars">
              @for (f of factors; track f.key) {
                <span class="bar-row">
                  <span>{{ f.name }}</span>
                  <span class="track"
                    ><span
                      [style.width.%]="l[f.key] * 100"
                      [style.background]="f.color"
                    ></span
                  ></span>
                  <b>{{ pct(l[f.key]) }}</b>
                </span>
              }
            </span>
            <span class="line-foot">
              <span
                >Meta: <b>{{ pct(l.produzido / l.meta) }}</b></span
              >
              <span class="open">Detalhe <oee-icon name="chevron" /></span>
            </span>
          </button>
        }
      </div>

      <h2 class="section-title">
        Onde a planta perde tempo
        <small>paradas não planejadas, minutos no trimestre</small>
      </h2>
      <div class="stops">
        <div>
          @for (s of o.paradas; track s.motivo) {
            <div class="stop-row">
              <span>{{ s.motivo }}</span>
              <b>{{ int(s.minutos) }}</b>
              <span class="track"
                ><span
                  [style.width.%]="(s.minutos / o.paradas[0].minutos) * 100"
                ></span
              ></span>
            </div>
          }
        </div>
        <div class="formula">
          <h3 class="panel-title">Como o OEE é calculado</h3>
          <ul>
            <li>
              <b>Disponibilidade</b>: tempo operando sobre o tempo planejado.
              Parada planejada não conta contra.
            </li>
            <li>
              <b>Performance</b>: unidades feitas sobre a capacidade nominal no
              tempo operando.
            </li>
            <li><b>Qualidade</b>: unidades boas sobre o total feito.</li>
            <li>
              <b>OEE</b>: as três multiplicadas, turno a turno; a planta é a
              média dos turnos.
            </li>
          </ul>
        </div>
      </div>
    }
  `,
})
export class Plant {
  store = inject(Store);
  factors = FACTORS;
  pct = pct;
  int = int;
  day = day;
  compact = compact;
  weeks = (s: { oee: number }[]) => s.map((w) => w.oee);
  private all = computed(() =>
    (this.store.overview()?.linhas ?? []).flatMap((l) => this.weeks(l.semanas)),
  );
  // The shared band gets a little air so no line touches the edge.
  readonly sparkLo = computed(() => Math.min(...this.all()) - 0.02);
  readonly sparkHi = computed(() => Math.max(...this.all()) + 0.02);
  minOf = (s: { oee: number }[]) => Math.min(...s.map((w) => w.oee));
  maxOf = (s: { oee: number }[]) => Math.max(...s.map((w) => w.oee));
}

@Component({
  selector: "oee-line-drawer",
  standalone: true,
  imports: [Icon, Chart],
  host: { "(document:keydown.escape)": "close()" },
  template: `
    @if (store.line(); as d) {
      <div class="drawer" (click)="close()">
        <div
          class="drawer-panel"
          role="dialog"
          aria-modal="true"
          [attr.aria-label]="d.linha + ', ' + store.lineName()"
          (click)="$event.stopPropagation()"
        >
          <div class="drawer-head">
            <span class="tag">{{ d.linha }}</span>
            <h2>{{ store.lineName() }}</h2>
            <button type="button" class="btn" (click)="close()">
              <oee-icon name="x" />Fechar
            </button>
          </div>
          <div class="drawer-body">
            <section class="card">
              <h3 class="panel-title">
                Disponibilidade, performance e qualidade por turno
              </h3>
              <oee-chart [spec]="shiftSpec" [table]="shiftTable()" />
            </section>
            <section class="card">
              <h3 class="panel-title">Paradas não planejadas</h3>
              @for (s of d.paradas; track s.motivo) {
                <div class="stop-row">
                  <span
                    >{{ s.motivo }}
                    <small>· {{ s.ocorrencias }} vezes</small></span
                  >
                  <b>{{ int(s.minutos) }} min</b>
                  <span class="track"
                    ><span
                      [style.width.%]="(s.minutos / d.paradas[0].minutos) * 100"
                    ></span
                  ></span>
                </div>
              }
            </section>
            <section class="card">
              <h3 class="panel-title">Produtos</h3>
              <div class="table-wrap">
                <table class="data">
                  <thead>
                    <tr>
                      <th>Produto</th>
                      <th class="n">Produzido</th>
                      <th class="n">Da meta</th>
                      <th class="n">Refugo</th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (p of d.produtos; track p.produto) {
                      <tr>
                        <td>{{ p.produto }}</td>
                        <td class="n">{{ int(p.produzido) }}</td>
                        <td class="n">{{ pct(p.produzido / p.meta) }}</td>
                        <td class="n">
                          {{ pct(p.refugo / (p.produzido + p.refugo)) }}
                        </td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        </div>
      </div>
    }
  `,
})
export class LineDrawer {
  store = inject(Store);
  private opener: HTMLElement | null = null;
  int = int;
  pct = pct;
  readonly shiftSpec: ChartSpec = {
    kind: "bar",
    x: "turno",
    measures: ["disponibilidade", "performance", "qualidade"],
    ratio: true,
    title: "",
    labels: {
      turno: "Turno",
      disponibilidade: "Disponibilidade",
      performance: "Performance",
      qualidade: "Qualidade",
    },
  };
  readonly shiftTable = computed<Table>(() => {
    const d = this.store.line();
    const names = ["", "Manhã", "Tarde", "Noite"];
    return {
      columns: ["turno", "disponibilidade", "performance", "qualidade"],
      rows: (d?.turnos ?? []).map((t) => [
        names[t.turno] ?? String(t.turno),
        t.disponibilidade,
        t.performance,
        t.qualidade,
      ]),
    };
  });

  constructor() {
    // The drawer is modal: focus goes in when it opens and back to the card when it closes.
    effect(() => {
      if (this.store.line()) {
        this.opener ??= document.activeElement as HTMLElement | null;
        setTimeout(() =>
          document.querySelector<HTMLElement>(".drawer-head .btn")?.focus(),
        );
      }
    });
  }

  close() {
    if (!this.store.line()) return;
    this.store.line.set(null);
    this.opener?.focus();
    this.opener = null;
  }
}
