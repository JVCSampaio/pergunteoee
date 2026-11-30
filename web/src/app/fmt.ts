import { isRatioColumn } from "./rules";
import type { Cell } from "./types";

const pt = (digits: number) =>
  new Intl.NumberFormat("pt-BR", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });

export const pct = (v: number | null | undefined, digits = 1) =>
  v === null || v === undefined ? "—" : `${pt(digits).format(v * 100)}%`;

export const int = (v: number | null | undefined) =>
  v === null || v === undefined ? "—" : pt(0).format(v);

/** 10132238 -> "10,13 mi"; for headline numbers only, the table keeps every digit. */
export const compact = (v: number) =>
  v >= 1e6
    ? `${pt(2).format(v / 1e6)} mi`
    : v >= 1e4
      ? `${pt(1).format(v / 1e3)} mil`
      : int(v);

const MONTHS = [
  "jan",
  "fev",
  "mar",
  "abr",
  "mai",
  "jun",
  "jul",
  "ago",
  "set",
  "out",
  "nov",
  "dez",
];

/** "2026-03-31" -> "31/mar" */
export const day = (iso: string) => {
  const [, m, d] = iso.split("-");
  return `${Number(d)}/${MONTHS[Number(m) - 1]}`;
};

/** How a cell of a given column reads on screen. */
export function show(column: string, value: Cell): string {
  if (value === null) return "—";
  if (typeof value === "string")
    return /^\d{4}-\d{2}-\d{2}$/.test(value) ? day(value) : value;
  if (isRatioColumn(column) && value >= -0.05 && value <= 1.5)
    return pct(value);
  return Number.isInteger(value) ? int(value) : pt(2).format(value);
}
