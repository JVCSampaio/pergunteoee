"""Export the static demo's data: the synthetic base as Parquet plus every SQL it runs.

The GitHub Pages demo runs DuckDB in the browser. It builds the same tables and the
same vw_oee view from these files, runs the overview SQL from overview.py, and turns
questions into SQL with a TypeScript port of the mock provider. `cases` holds what the
Python side answers for each question; the browser test expects the same SQL and rows.

    uv run python scripts/export_demo.py
"""

from __future__ import annotations

import json
import sys
import tempfile
from pathlib import Path

import duckdb
import yaml

from pergunteoee.agent.charts import chart_spec
from pergunteoee.data.generate import generate_database
from pergunteoee.data.oee import VIEW_SQL
from pergunteoee.db import Database
from pergunteoee.examples import EXAMPLES, MORE
from pergunteoee.llm.mock import NO_RULE, _sql_for
from pergunteoee.overview import SQL, table

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "web" / "public" / "demo"
TABLES = ("linhas", "producao", "paradas", "metadados")


def rounded(value):
    return round(value, 6) if isinstance(value, float) else value


def export(out: Path = OUT) -> dict:
    out.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as folder:
        path = Path(folder) / "demo.duckdb"
        generate_database(path, seed=42)
        con = duckdb.connect(str(path))
        try:
            for name in TABLES:
                target = (out / f"{name}.parquet").as_posix()
                con.execute(f"COPY (SELECT * FROM {name}) TO '{target}' (FORMAT parquet)")
        finally:
            con.close()
        db = Database(path)
        evals = yaml.safe_load((ROOT / "eval" / "perguntas.yaml").read_text(encoding="utf-8"))
        questions = list(
            dict.fromkeys(
                [*EXAMPLES, *MORE, *(q["pergunta"] for q in evals["perguntas"])]
                + ["qual o salário do operador?", "Quem ganhou o jogo de ontem?"]
            )
        )
        cases = []
        for question in questions:
            sql = _sql_for(question)
            case = {"question": question, "sql": sql}
            if sql != NO_RULE:
                frame = db.query(sql).frame
                result = table(frame)
                result["rows"] = [[rounded(v) for v in row] for row in result["rows"]]
                case.update(table=result, chart=chart_spec(frame))
            cases.append(case)
    data = {
        "generated_by": "scripts/export_demo.py",
        "tables": list(TABLES),
        "view_sql": VIEW_SQL,
        "sql": SQL,
        "no_rule": NO_RULE,
        "examples": list(EXAMPLES),
        "more_examples": list(MORE),
        "cases": cases,
    }
    (out / "demo.json").write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")
    return data


if __name__ == "__main__":
    target = Path(sys.argv[1]) if len(sys.argv) > 1 else OUT
    result = export(target)
    size = sum(f.stat().st_size for f in target.iterdir()) // 1024
    print(f"{target}: {len(result['cases'])} casos de paridade, {size} KB")
