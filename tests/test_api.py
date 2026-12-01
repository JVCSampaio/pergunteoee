from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

from pergunteoee.api import OUT_OF_SCOPE, create_app


@pytest.fixture
def client(synthetic_db):
    return TestClient(create_app(synthetic_db, "mock"))


def test_visao_da_planta(client):
    data = client.get("/api/overview").json()
    assert data["origem"] == "SYNTHETIC"
    assert [line["linha"] for line in data["linhas"]] == ["L1", "L2", "L3", "L4"]
    for line in data["linhas"]:
        assert 0 < line["oee"] <= 1
        assert line["semanas"] and all(0 <= w["oee"] <= 1 for w in line["semanas"])
    assert data["paradas"][0]["minutos"] >= data["paradas"][-1]["minutos"]
    assert data["exemplos"]


def test_detalhe_da_linha_e_linha_invalida(client):
    detail = client.get("/api/lines/L4").json()
    assert {t["turno"] for t in detail["turnos"]} <= {1, 2, 3}
    assert detail["produtos"] and detail["paradas"]
    assert client.get("/api/lines/L9").status_code == 404
    assert client.get("/api/lines/L1';DROP").status_code == 404


def test_pergunta_respondida_traz_sql_validado_tabela_e_grafico(client):
    body = client.post("/api/ask", json={"question": "Qual é o OEE médio de cada linha?"}).json()
    assert body["status"] == "answered" and body["validated"]
    assert body["sql"].upper().startswith("SELECT")
    assert body["table"]["columns"] == ["linha", "oee_medio"]
    assert body["chart"]["kind"] == "bar"
    assert body["explanation"]


def test_pergunta_fora_do_dominio_nao_responde_oee(client):
    body = client.post("/api/ask", json={"question": "qual o salário do operador?"}).json()
    assert body["status"] == "failed" and body["out_of_scope"]
    assert body["error"] == OUT_OF_SCOPE
    assert body["table"] is None
