export type Cell = string | number | null;

export interface Table {
  columns: string[];
  rows: Cell[][];
}

export interface ChartSpec {
  kind: "bar" | "line";
  x: string;
  measures: string[];
  ratio: boolean;
  title: string;
  labels: Partial<Record<string, string>>;
}

export interface Factors {
  oee: number;
  disponibilidade: number;
  performance: number;
  qualidade: number;
}

export interface LineSummary extends Factors {
  linha: string;
  nome: string;
  capacidade: number;
  produzido: number;
  meta: number;
  refugo: number;
  semanas: { semana: string; oee: number }[];
}

export interface Overview {
  planta: Factors & {
    produzido: number;
    meta: number;
    refugo: number;
    inicio: string;
    fim: string;
    turnos: number;
  };
  linhas: LineSummary[];
  paradas: { motivo: string; minutos: number; ocorrencias: number }[];
  origem: string;
  provedor: string;
  exemplos: string[];
  mais_exemplos: string[];
}

export interface LineDetail {
  linha: string;
  turnos: (Factors & { turno: number })[];
  paradas: { motivo: string; minutos: number; ocorrencias: number }[];
  produtos: {
    produto: string;
    produzido: number;
    meta: number;
    refugo: number;
  }[];
}

export interface Answer {
  question: string;
  status: "answered" | "failed";
  provider: string;
  sql: string | null;
  validated: boolean;
  attempts: number;
  failures: { sql: string; error: string }[];
  table: Table | null;
  truncated: boolean;
  explanation: string | null;
  chart: ChartSpec | null;
  error: string | null;
  out_of_scope: boolean;
  latency_ms: number;
}

export interface Backend {
  readonly demo: boolean;
  overview(): Promise<Overview>;
  line(linha: string): Promise<LineDetail>;
  ask(question: string): Promise<Answer>;
}
