import { chartSpec, explain, NO_RULE, sqlFor } from "./rules";
import type {
  Answer,
  Backend,
  Cell,
  LineDetail,
  Overview,
  Table,
} from "./types";

const OUT_OF_SCOPE =
  "O modo demonstração só entende perguntas sobre OEE, produção, meta, paradas, refugo, " +
  "turnos e linhas. Tente um dos exemplos.";

async function json<T>(response: Response): Promise<T> {
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new Error(body.detail ?? `Erro ${response.status}`);
  }
  return response.json() as Promise<T>;
}

/** The FastAPI service: real sqlglot validation and, if configured, a language model. */
export class HttpBackend implements Backend {
  readonly demo = false;
  overview() {
    return fetch("api/overview").then((r) => json<Overview>(r));
  }
  line(linha: string) {
    return fetch(`api/lines/${encodeURIComponent(linha)}`).then((r) =>
      json<LineDetail>(r),
    );
  }
  ask(question: string) {
    return fetch("api/ask", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ question }),
    }).then((r) => json<Answer>(r));
  }
}

interface DemoData {
  tables: string[];
  view_sql: string;
  sql: Record<string, string>;
  examples: string[];
  more_examples: string[];
}

interface Duck {
  query(sql: string): Promise<Table>;
}

/** DuckDB compiled to WebAssembly, loaded on demand from jsDelivr, over the demo Parquet. */
async function openDuck(
  base: string,
  tables: string[],
  viewSql: string,
): Promise<Duck> {
  const duckdb = await import("@duckdb/duckdb-wasm");
  const bundle = await duckdb.selectBundle(duckdb.getJsDelivrBundles());
  const workerUrl = URL.createObjectURL(
    new Blob([`importScripts("${bundle.mainWorker!}");`], {
      type: "text/javascript",
    }),
  );
  const db = new duckdb.AsyncDuckDB(
    new duckdb.VoidLogger(),
    new Worker(workerUrl),
  );
  await db.instantiate(bundle.mainModule, bundle.pthreadWorker);
  URL.revokeObjectURL(workerUrl);
  await db.open({
    query: {
      castBigIntToDouble: true,
      castDecimalToDouble: true,
      castTimestampToDate: true,
    },
  });
  const conn = await db.connect();
  for (const name of tables) {
    const response = await fetch(`${base}${name}.parquet`);
    const bytes = new Uint8Array(await response.arrayBuffer());
    await db.registerFileBuffer(`${name}.parquet`, bytes);
    await conn.query(`CREATE TABLE ${name} AS SELECT * FROM '${name}.parquet'`);
  }
  await conn.query(viewSql);
  return {
    async query(sql: string): Promise<Table> {
      const result = await conn.query(sql);
      const fields = result.schema.fields;
      const columns = fields.map((f) => f.name);
      const rows = result
        .toArray()
        .map((row: Record<string, unknown>) =>
          fields.map((f) => cell(row[f.name], String(f.type))),
        );
      return { columns, rows };
    },
  };
}

/** Arrow values to the JSON the API sends: ISO days, plain numbers, null. */
function cell(value: unknown, type: string): Cell {
  if (value === null || value === undefined) return null;
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  if (typeof value === "bigint") return Number(value);
  if (typeof value === "number") {
    if (/^Date/.test(type)) return new Date(value).toISOString().slice(0, 10);
    if (/^Timestamp/.test(type))
      return new Date(value).toISOString().slice(0, 19);
    return Number.isFinite(value) ? value : null;
  }
  return String(value);
}

const records = (t: Table) =>
  t.rows.map((r) => Object.fromEntries(t.columns.map((c, i) => [c, r[i]])));

/**
 * The static demo: the same overview SQL as the API, run by DuckDB in this browser, and
 * questions turned into SQL by the mock's rules. There is no sqlglot here: the SQL comes
 * from fixed rules, never from free text, and the tables are read-only copies in memory.
 */
export class DemoBackend implements Backend {
  readonly demo = true;
  private ready: Promise<{ duck: Duck; data: DemoData }>;

  constructor(private readonly base: string) {
    this.ready = (async () => {
      const data = await fetch(`${base}demo.json`).then((r) =>
        json<DemoData>(r),
      );
      const duck = await openDuck(base, data.tables, data.view_sql);
      (window as unknown as Record<string, unknown>)["pergunteoeeDemo"] = {
        duck,
        sqlFor,
        chartSpec,
      };
      return { duck, data };
    })();
  }

  async overview(): Promise<Overview> {
    const { duck, data } = await this.ready;
    const [plant, lines, weekly, stops, meta] = await Promise.all([
      duck.query(data.sql["plant"]),
      duck.query(data.sql["lines"]),
      duck.query(data.sql["weekly"]),
      duck.query(data.sql["stops"]),
      duck.query("SELECT valor FROM metadados WHERE chave = 'origem'"),
    ]);
    const week = records(weekly);
    return {
      planta: records(plant)[0] as unknown as Overview["planta"],
      linhas: records(lines).map((l) => ({
        ...(l as unknown as Overview["linhas"][number]),
        semanas: week
          .filter((w) => w["linha"] === l["linha"])
          .map((w) => ({
            semana: w["semana"] as string,
            oee: w["oee"] as number,
          })),
      })),
      paradas: records(stops) as unknown as Overview["paradas"],
      origem: String(meta.rows[0]?.[0] ?? ""),
      provedor: "mock",
      exemplos: data.examples,
      mais_exemplos: data.more_examples,
    };
  }

  async line(linha: string): Promise<LineDetail> {
    const { duck, data } = await this.ready;
    if (!/^L[0-9]{1,2}$/.test(linha)) throw new Error("Linha não encontrada");
    const run = (key: string) =>
      duck.query(data.sql[key].replace("{linha}", linha));
    const [turnos, paradas, produtos] = await Promise.all([
      run("line_shifts"),
      run("line_stops"),
      run("line_products"),
    ]);
    return {
      linha,
      turnos: records(turnos) as unknown as LineDetail["turnos"],
      paradas: records(paradas) as unknown as LineDetail["paradas"],
      produtos: records(produtos) as unknown as LineDetail["produtos"],
    };
  }

  async ask(question: string): Promise<Answer> {
    const { duck } = await this.ready;
    const started = performance.now();
    const sql = sqlFor(question);
    const base = {
      question,
      provider: "mock",
      attempts: 1,
      failures: [],
      truncated: false,
      latency_ms: 0,
    };
    if (sql === NO_RULE) {
      return {
        ...base,
        status: "failed",
        sql: null,
        validated: false,
        table: null,
        explanation: null,
        chart: null,
        error: OUT_OF_SCOPE,
        out_of_scope: true,
      };
    }
    const table = await duck.query(sql);
    return {
      ...base,
      status: "answered",
      sql,
      validated: false,
      table,
      explanation: explain(table),
      chart: chartSpec(table),
      error: null,
      out_of_scope: false,
      latency_ms: Math.round((performance.now() - started) * 10) / 10,
    };
  }
}
