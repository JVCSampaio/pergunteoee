import { Component, computed, inject } from "@angular/core";
import { Icon } from "./art";
import { Chart } from "./charts";
import { day, pct, show } from "./fmt";
import { label } from "./rules";
import { Store } from "./state";
import type { Answer } from "./types";

interface Fact {
  label: string;
  value: string;
  note?: string;
}

/**
 * Numbers read straight off the result table: the largest and smallest, a total, a peak.
 * Arithmetic, not interpretation; with or without a model, the same table gives the same facts.
 */
export function facts(a: Answer): Fact[] {
  const t = a.table;
  if (!t || !t.rows.length) return [];
  const col = (name: string) => t.columns.indexOf(name);
  if (t.rows.length === 1) {
    return t.columns
      .slice(0, 4)
      .map((c, i) => ({ label: label(c), value: show(c, t.rows[0][i]) }));
  }
  const spec = a.chart;
  if (!spec) {
    if (t.columns.length === 2 && t.rows.length <= 4) {
      return t.rows.map((r) => ({
        label: String(r[0]),
        value: show(t.columns[1], r[1]),
      }));
    }
    return [{ label: "Linhas no resultado", value: String(t.rows.length) }];
  }
  const x = col(spec.x);
  // With several measures, lead with the one that differs most across the categories:
  // in A, P and Q by line that is performance, not the flat availability.
  const spread = (m: string) => {
    const v = t.rows.map((r) => Number(r[col(m)]));
    return (
      (Math.max(...v) - Math.min(...v)) / (Math.max(...v.map(Math.abs)) || 1)
    );
  };
  const m0 =
    spec.kind === "bar" &&
    spec.measures.length > 1 &&
    !spec.measures.includes("meta")
      ? [...spec.measures].sort((a, b) => spread(b) - spread(a))[0]
      : spec.measures[0];
  const values = t.rows.map((r) => Number(r[col(m0)]));
  const name = (i: number) => {
    const v = t.rows[i][x];
    return typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v)
      ? day(v)
      : String(v);
  };
  const hi = values.indexOf(Math.max(...values));
  const lo = values.indexOf(Math.min(...values));
  const out: Fact[] = [];
  if (spec.measures.includes("produzido") && spec.measures.includes("meta")) {
    const sum = (c: string) =>
      t.rows.reduce((s, r) => s + Number(r[col(c)] ?? 0), 0);
    out.push({
      label: "Produção sobre a meta",
      value: pct(sum("produzido") / sum("meta")),
    });
  }
  if (spec.kind === "line") {
    const mean = values.reduce((s, v) => s + v, 0) / values.length;
    // A mean of unit counts reads as a whole unit; ratios keep their decimals.
    const shown = spec.ratio ? mean : Math.round(mean);
    out.push({
      label: `${spec.labels[m0] ?? m0}, média`,
      value: show(m0, shown),
    });
  }
  out.push(
    {
      label: `Maior ${(spec.labels[m0] ?? m0).toLowerCase()}`,
      value: show(m0, values[hi]),
      note: name(hi),
    },
    {
      label: `Menor ${(spec.labels[m0] ?? m0).toLowerCase()}`,
      value: show(m0, values[lo]),
      note: name(lo),
    },
  );
  return out.slice(0, 4);
}

@Component({
  selector: "oee-ask",
  standalone: true,
  imports: [Icon, Chart],
  template: `
    <section class="ask-band" aria-labelledby="ask-title">
      <h1 class="ask-title" id="ask-title">Pergunte à base de produção</h1>
      <p class="ask-sub">
        OEE, produção contra meta, paradas e refugo das quatro linhas, em
        português.
      </p>
      <form
        class="ask"
        role="search"
        (submit)="$event.preventDefault(); store.ask()"
      >
        <div class="ask-field">
          <oee-icon name="search" />
          <label class="sr-only" for="question">Pergunta</label>
          <input
            id="question"
            type="text"
            autocomplete="off"
            enterkeyhint="search"
            placeholder="Ex.: qual turno tem o melhor OEE médio?"
            [value]="store.question()"
            (input)="store.question.set($any($event.target).value)"
          />
        </div>
        <button class="btn btn-primary" type="submit" [disabled]="store.busy()">
          {{ store.busy() ? "Consultando" : "Perguntar" }}
        </button>
      </form>
      <div class="examples" aria-label="Perguntas de exemplo">
        @for (q of examples(); track q) {
          <button type="button" class="chip" (click)="store.ask(q)">
            <oee-icon name="arrow-up-right" />{{ q }}
          </button>
        }
      </div>
    </section>

    @if (store.answer(); as a) {
      <article
        class="answer"
        aria-live="polite"
        [attr.aria-label]="'Resposta: ' + a.question"
      >
        @if (a.status === "answered" && a.table) {
          <header class="answer-head">
            <h2 class="answer-q">{{ a.question }}</h2>
            <div class="answer-badges">
              @if (a.validated) {
                <span class="badge badge-ok"
                  ><oee-icon name="shield" />1 SELECT validado, somente
                  leitura</span
                >
              } @else {
                <span class="badge"
                  ><oee-icon name="database" />DuckDB no seu navegador</span
                >
              }
              <span class="badge">{{
                a.provider === "mock"
                  ? "Sem modelo de IA"
                  : "Modelo: " + a.provider
              }}</span>
            </div>
          </header>
          @if (facts().length) {
            <dl class="highlight">
              @for (f of facts(); track f.label) {
                <div class="fact">
                  <dt>{{ f.label }}</dt>
                  <dd class="num">
                    {{ f.value }}
                    @if (f.note) {
                      <small>{{ f.note }}</small>
                    }
                  </dd>
                </div>
              }
            </dl>
          }
          <div class="answer-body" [class.single]="!a.chart">
            @if (a.chart; as spec) {
              <section>
                <h3 class="panel-title">{{ spec.title }}</h3>
                <oee-chart [spec]="spec" [table]="a.table" />
              </section>
            }
            <section>
              <h3 class="panel-title">
                Tabela · {{ a.table.rows.length }}
                {{ a.table.rows.length === 1 ? "linha" : "linhas" }}
              </h3>
              <div class="table-wrap">
                <table class="data">
                  <thead>
                    <tr>
                      @for (c of a.table.columns; track c; let i = $index) {
                        <th [class.n]="numeric()[i]">{{ c }}</th>
                      }
                    </tr>
                  </thead>
                  <tbody>
                    @for (r of a.table.rows; track $index) {
                      <tr>
                        @for (v of r; track $index; let i = $index) {
                          <td [class.n]="numeric()[i]">
                            {{ cell(a.table.columns[i], v) }}
                          </td>
                        }
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
              @if (a.truncated) {
                <p class="explanation muted">
                  Resultado cortado nas primeiras 5.000 linhas.
                </p>
              }
            </section>
          </div>
          @if (a.explanation) {
            @if (a.provider === "mock") {
              <details class="explanation muted">
                <summary>Texto sem modelo de IA</summary>
                <p>{{ a.explanation }}</p>
              </details>
            } @else {
              <p class="explanation">{{ a.explanation }}</p>
            }
          }
          <details class="sql">
            <summary>
              <oee-icon name="code" />SQL executado
              @if (a.attempts > 1) {
                <span class="badge">corrigido na 2ª tentativa</span>
              }
            </summary>
            <pre>{{ a.sql }}</pre>
          </details>
        } @else {
          <div class="refusal">
            <span class="refusal-mark" aria-hidden="true"
              ><oee-icon name="hand"
            /></span>
            <div>
              <h2>
                {{
                  a.out_of_scope
                    ? "Isso a base de produção não responde"
                    : "Não consegui consultar a base"
                }}
              </h2>
              <p>{{ a.error }}</p>
              @for (f of a.failures; track $index) {
                <p class="explanation muted">
                  Tentativa {{ $index + 1 }}: {{ f.error }}
                </p>
              }
            </div>
          </div>
        }
      </article>
    }
  `,
})
export class Ask {
  store = inject(Store);
  readonly examples = computed(() => {
    const o = this.store.overview();
    return o ? [...o.exemplos, ...o.mais_exemplos] : [];
  });
  readonly facts = computed(() => {
    const a = this.store.answer();
    return a ? facts(a) : [];
  });
  readonly numeric = computed(() => {
    const t = this.store.answer()?.table;
    return t
      ? t.columns.map((_, i) =>
          t.rows.every((r) => r[i] === null || typeof r[i] === "number"),
        )
      : [];
  });
  cell = show;
}
