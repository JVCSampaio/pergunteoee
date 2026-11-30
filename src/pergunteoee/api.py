"""HTTP API for the web interface: the plant overview and the question agent.

uv run uvicorn pergunteoee.api:create_app --factory --port 8010
"""

from __future__ import annotations

import time
from pathlib import Path

from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field

from pergunteoee.agent.charts import chart_spec
from pergunteoee.agent.loop import answer_question
from pergunteoee.config import database_path, llm_provider_name
from pergunteoee.db import Database, ensure_database
from pergunteoee.examples import EXAMPLES, MORE
from pergunteoee.llm import build_provider
from pergunteoee.llm.mock import NO_RULE
from pergunteoee.overview import line_detail, overview, table

OUT_OF_SCOPE = (
    "O modo demonstração só entende perguntas sobre OEE, produção, meta, paradas, refugo, "
    "turnos e linhas. Tente um dos exemplos."
)


class Question(BaseModel):
    question: str = Field(min_length=3, max_length=500)


def create_app(db_path: Path | None = None, provider: str | None = None) -> FastAPI:
    database = Database(ensure_database(db_path or database_path()))
    provider_name = provider or llm_provider_name()
    llm = build_provider(provider_name)
    app = FastAPI(title="PergunteOEE", version="0.2.0")

    @app.get("/api/health")
    def health():
        return {"status": "ok"}

    @app.get("/api/overview")
    def plant():
        return {
            **overview(database),
            "origem": database.metadata().get("origem"),
            "provedor": provider_name,
            "exemplos": list(EXAMPLES),
            "mais_exemplos": list(MORE),
        }

    @app.get("/api/lines/{linha}")
    def line(linha: str):
        detail = line_detail(database, linha)
        if detail is None:
            raise HTTPException(404, "Linha não encontrada")
        return detail

    @app.post("/api/ask")
    def ask(data: Question):
        started = time.perf_counter()
        result = answer_question(data.question, llm, database)
        out_of_scope = (
            result.status == "failed"
            and provider_name == "mock"
            and bool(result.failures)
            and all(f.sql == NO_RULE for f in result.failures)
        )
        return {
            "question": result.question,
            "status": result.status,
            "provider": provider_name,
            "sql": result.sql,
            # Every SQL that reached DuckDB went through the sqlglot validator first.
            "validated": result.sql is not None,
            "attempts": len(result.failures) + (1 if result.sql else 0),
            "failures": [] if out_of_scope else [vars(f) for f in result.failures],
            "table": table(result.frame) if result.frame is not None else None,
            "truncated": result.truncated,
            "explanation": result.explanation,
            "chart": chart_spec(result.frame) if result.frame is not None else None,
            "error": OUT_OF_SCOPE if out_of_scope else result.error,
            "out_of_scope": out_of_scope,
            "latency_ms": round((time.perf_counter() - started) * 1000, 1),
        }

    return app
