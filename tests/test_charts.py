from __future__ import annotations

import pandas as pd

from pergunteoee.agent.charts import build_chart, chart_spec


def test_barras_para_oee_por_linha():
    frame = pd.DataFrame({"linha": ["L1", "L2", "L3", "L4"], "oee_medio": [0.71, 0.74, 0.69, 0.8]})
    figure = build_chart(frame)
    assert figure is not None
    assert figure.data[0].type == "bar"
    assert figure.layout.yaxis.tickformat == ".0%"


def test_linha_para_serie_diaria():
    frame = pd.DataFrame(
        {
            "data": ["2026-03-01", "2026-03-02", "2026-03-03"],
            "produzido": [1000, 1100, 900],
            "meta": [1200, 1200, 1200],
        }
    )
    figure = build_chart(frame)
    assert figure is not None
    assert figure.data[0].type == "scatter"
    assert len(figure.data) == 2


def test_sem_grafico_quando_falta_serie():
    assert build_chart(pd.DataFrame({"registros": [10]})) is None
    assert build_chart(pd.DataFrame({"linha": [], "oee_medio": []})) is None


def test_spec_descreve_o_grafico_para_a_interface_web():
    frame = pd.DataFrame({"linha": ["L1", "L2"], "oee_medio": [0.71, 0.74]})
    spec = chart_spec(frame)
    assert spec["kind"] == "bar" and spec["x"] == "linha" and spec["measures"] == ["oee_medio"]
    assert spec["ratio"] is True
    assert spec["labels"]["oee_medio"] == "OEE médio"


def test_serie_de_noventa_dias_vira_linha_e_quarenta_e_uma_barras_nao():
    days = pd.date_range("2026-01-01", periods=90).strftime("%Y-%m-%d")
    assert chart_spec(pd.DataFrame({"data": days, "produzido": range(90)}))["kind"] == "line"
    many = pd.DataFrame({"produto": [f"P{i}" for i in range(41)], "refugo": range(41)})
    assert chart_spec(many) is None
