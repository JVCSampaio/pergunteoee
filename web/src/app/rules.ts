// Browser port of src/pergunteoee/llm/mock.py (_sql_for, _explain) and of
// agent/charts.py (chart_spec), for the static demo. The rules live in Python; the e2e
// test checks that both sides give the same SQL, rows and chart for every exported case.
import type { Cell, ChartSpec, Table } from "./types";

export const NO_RULE = "SEM_REGRA";

const RATIO_MARKERS = [
  "oee",
  "disponib",
  "performance",
  "qualidade",
  "atingimento",
  "taxa",
];
const DOMAIN = [
  "oee",
  "linha",
  "produc",
  "produt",
  "turno",
  "meta",
  "parada",
  "refugo",
  "motivo",
  "capacidade",
  "qualidade",
  "disponib",
  "performance",
  "fabrica",
  "semana",
  "categoria",
  "registro",
  "minuto",
  "eficien",
];

export function fold(text: string): string {
  const from = "áàãâäéêëíóôõöúüç";
  const to = "aaaaaeeeioooouuc";
  return [...text.toLowerCase()]
    .map((c) => {
      const i = from.indexOf(c);
      return i >= 0 ? to[i] : c;
    })
    .join("");
}

const has = (folded: string, ...tokens: string[]) =>
  tokens.some((t) => folded.includes(t));

export function sqlFor(question: string): string {
  const folded = fold(question);
  if (has(folded, "sintet", "dados reais", "sao reais", "origem")) {
    return "SELECT chave, valor FROM metadados ORDER BY chave";
  }
  if (folded.includes("capacidade")) {
    return "SELECT linha, nome, capacidade_nominal_un_h FROM linhas ORDER BY linha";
  }
  if (folded.includes("motivo")) {
    const clauses: string[] = [];
    if (folded.includes("nao planejada"))
      clauses.push("categoria = 'nao_planejada'");
    if (has(folded, "linha l3", "linha 3", " l3")) clauses.push("linha = 'L3'");
    const where = clauses.length ? `WHERE ${clauses.join(" AND ")}` : "";
    return (
      "SELECT motivo, " +
      "SUM(CAST(epoch(fim - inicio) / 60 AS INTEGER)) AS minutos " +
      `FROM paradas ${where} ` +
      "GROUP BY motivo ORDER BY minutos DESC, motivo LIMIT 10"
    );
  }
  if (folded.includes("parada")) {
    let where = "";
    if (folded.includes("nao planejada"))
      where = "WHERE categoria = 'nao_planejada'";
    else if (folded.includes("planejada"))
      where = "WHERE categoria = 'planejada'";
    return (
      "SELECT linha, " +
      "SUM(CAST(epoch(fim - inicio) / 60 AS INTEGER)) AS minutos " +
      `FROM paradas ${where} GROUP BY linha ORDER BY linha`
    );
  }
  if (folded.includes("produto") && folded.includes("qualidade")) {
    return (
      "SELECT produto, " +
      "ROUND(SUM(produzido) * 1.0 / SUM(produzido + refugo), 4) AS qualidade " +
      "FROM producao GROUP BY produto ORDER BY produto"
    );
  }
  if (folded.includes("produto") && folded.includes("refugo")) {
    return (
      "SELECT produto, SUM(refugo) AS refugo " +
      "FROM producao GROUP BY produto ORDER BY refugo DESC, produto"
    );
  }
  if (folded.includes("produto")) {
    return (
      "SELECT produto, SUM(produzido) AS produzido " +
      "FROM producao GROUP BY produto ORDER BY produzido DESC, produto"
    );
  }
  if (
    folded.includes("meta") &&
    has(folded, "l1", "linha 1") &&
    folded.includes("data")
  ) {
    return (
      "SELECT data, SUM(produzido) AS produzido, SUM(meta) AS meta " +
      "FROM producao WHERE linha = 'L1' GROUP BY data ORDER BY data"
    );
  }
  if (folded.includes("meta")) {
    return (
      "SELECT linha, SUM(produzido) AS produzido, SUM(meta) AS meta " +
      "FROM producao GROUP BY linha ORDER BY linha"
    );
  }
  if (folded.includes("turno")) {
    return (
      "SELECT turno, ROUND(AVG(oee), 4) AS oee_medio " +
      "FROM vw_oee GROUP BY turno ORDER BY turno"
    );
  }
  if (has(folded, "disponibilidade", "performance", "qualidade")) {
    return (
      "SELECT linha, " +
      "ROUND(AVG(disponibilidade), 4) AS disponibilidade, " +
      "ROUND(AVG(performance), 4) AS performance, " +
      "ROUND(AVG(qualidade), 4) AS qualidade " +
      "FROM vw_oee GROUP BY linha ORDER BY linha"
    );
  }
  if (has(folded, ...DOMAIN)) {
    return (
      "SELECT linha, ROUND(AVG(oee), 4) AS oee_medio " +
      "FROM vw_oee GROUP BY linha ORDER BY linha"
    );
  }
  return NO_RULE;
}

export function isRatioColumn(column: string): boolean {
  const folded = fold(column);
  return RATIO_MARKERS.some((m) => folded.includes(m));
}

function formatCell(column: string, value: Cell): string {
  if (typeof value !== "number") return String(value ?? "");
  if (isRatioColumn(column) && value >= 0 && value <= 1.5) {
    return `${(value * 100).toFixed(1)}%`.replace(".", ",");
  }
  if (Number.isInteger(value)) return String(value);
  return value.toFixed(2).replace(".", ",");
}

/** Same words as the Python mock: no language model, the text repeats the table. */
export function explain(table: Table): string {
  if (!table.rows.length)
    return "A consulta não retornou linhas para essa pergunta.";
  const described = table.rows
    .slice(0, 6)
    .map(
      (row) =>
        row
          .map(
            (cell, i) =>
              `${table.columns[i] ?? `coluna ${i + 1}`} ${formatCell(table.columns[i], cell)}`,
          )
          .join(", ") + ".",
    );
  let text =
    "Sem modelo de linguagem: o texto só repete a tabela da base sintética. " +
    described.join(" ");
  if (table.rows.length > 6)
    text += ` A tabela tem mais ${table.rows.length - 6} linhas.`;
  return text;
}

const DIMENSIONS = new Set([
  "turno",
  "linha",
  "produto",
  "motivo",
  "categoria",
  "linha_nome",
  "nome",
  "semana",
  "data",
  "chave",
]);
const TEMPORAL = new Set(["data", "semana"]);
const LABELS: Record<string, string> = {
  oee_medio: "OEE médio",
  oee: "OEE",
  disponibilidade: "Disponibilidade",
  performance: "Performance",
  qualidade: "Qualidade",
  produzido: "Produzido",
  meta: "Meta",
  refugo: "Refugo",
  minutos: "Minutos",
  linha: "Linha",
  turno: "Turno",
  produto: "Produto",
  motivo: "Motivo",
  data: "Data",
  categoria: "Categoria",
  atingimento: "Atingimento da meta",
  taxa_refugo: "Taxa de refugo",
  ocorrencias: "Ocorrências",
  paradas: "Paradas",
  semana: "Semana",
  nome: "Nome",
  valor: "Valor",
};

export const label = (name: string) => LABELS[name.toLowerCase()] ?? name;

const isDate = (v: Cell) =>
  typeof v === "string" && /^\d{4}-\d{2}-\d{2}/.test(v);

export function chartSpec(table: Table): ChartSpec | null {
  const { columns, rows } = table;
  if (rows.length < 2) return null;
  const values = (i: number) => rows.map((r) => r[i]);
  const numeric = (i: number) =>
    values(i).every((v) => v === null || typeof v === "number");
  const temporalCol = (i: number) =>
    TEMPORAL.has(columns[i].toLowerCase()) ||
    values(i).every((v) => v === null || isDate(v));
  const dimension = (i: number) =>
    DIMENSIONS.has(columns[i].toLowerCase()) || temporalCol(i) || !numeric(i);
  const measureIdx = columns
    .map((_, i) => i)
    .filter(
      (i) =>
        !DIMENSIONS.has(columns[i].toLowerCase()) &&
        !temporalCol(i) &&
        numeric(i),
    )
    .slice(0, 4);
  if (!measureIdx.length) return null;
  const varying = columns
    .map((_, i) => i)
    .filter((i) => dimension(i) && new Set(values(i).map(String)).size > 1);
  const temporal = varying.filter(temporalCol);
  const discrete = varying.filter((i) => !temporal.includes(i));
  let kind: "bar" | "line";
  let axis: number;
  if (temporal.length === 1 && !discrete.length && rows.length <= 400) {
    kind = "line";
    axis = temporal[0];
  } else if (discrete.length === 1 && !temporal.length && rows.length <= 40) {
    kind = "bar";
    axis = discrete[0];
  } else return null;
  const measures = measureIdx.map((i) => columns[i]);
  const ratio = measureIdx.every((i) => {
    if (!isRatioColumn(columns[i])) return false;
    const nums = values(i).filter((v): v is number => typeof v === "number");
    return nums.length > 0 && nums.every((v) => v >= -0.05 && v <= 1.5);
  });
  const labels = measures.map(label);
  const joined =
    labels.length === 1
      ? labels[0]
      : `${labels.slice(0, -1).join(", ")} e ${labels.at(-1)}`;
  return {
    kind,
    x: columns[axis],
    measures,
    ratio,
    title: `${joined} por ${label(columns[axis]).toLowerCase()}`,
    labels: Object.fromEntries(
      [columns[axis], ...measures].map((c) => [c, label(c)]),
    ),
  };
}
