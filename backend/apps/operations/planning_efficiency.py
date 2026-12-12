"""
Cálculo de Eficiência de Planejamento Agrícola (Previsto × Realizado).

Avalia a coerência entre as datas planejadas e realizadas de Plantio, Colheita
e Duração do Ciclo para os planejamentos ativos filtrados, com margem de
tolerância configurável em dias.
"""
from __future__ import annotations

from datetime import date
from statistics import median
from typing import Any, Dict, Iterable, List, Optional, Tuple


DEFAULT_TOLERANCIA_DIAS = 7
MIN_TOLERANCIA_DIAS = 0
MAX_TOLERANCIA_DIAS = 90
MAX_DETALHES_DESVIOS = 150


def parse_tolerancia_dias(raw_value: Any, default: int = DEFAULT_TOLERANCIA_DIAS) -> int:
    """Converte e limita o parâmetro tolerancia_dias ao intervalo seguro [0, 90]."""
    if raw_value is None or raw_value == "":
        return default
    try:
        val = int(str(raw_value).strip())
    except (ValueError, TypeError):
        return default
    return max(MIN_TOLERANCIA_DIAS, min(MAX_TOLERANCIA_DIAS, val))


def _classificar_eficiencia(pct: Optional[float]) -> str:
    if pct is None:
        return "SEM_DADOS"
    if pct >= 80.0:
        return "ALTA"
    if pct >= 60.0:
        return "MODERADA"
    return "BAIXA"


def _classificar_desvio(
    diff_dias: int,
    tolerancia: int,
    critico_limite: int,
    considerar_adiantado_no_prazo: bool = False,
) -> Tuple[str, str]:
    """Retorna (categoria, chave_faixa) para um desvio em dias (real - previsto)."""
    if diff_dias < -critico_limite:
        faixa = "muito_adiantado"
    elif diff_dias < -tolerancia:
        faixa = "adiantado"
    elif diff_dias <= tolerancia:
        faixa = "no_prazo"
    elif diff_dias <= critico_limite:
        faixa = "atraso_moderado"
    else:
        faixa = "atraso_critico"

    if diff_dias > tolerancia:
        categoria = "ATRASADO"
    elif diff_dias < -tolerancia:
        categoria = "NO_PRAZO" if considerar_adiantado_no_prazo else "ADIANTADO"
    else:
        categoria = "NO_PRAZO"

    return categoria, faixa


def _build_faixas_template(tolerancia: int, critico_limite: int) -> List[Dict[str, Any]]:
    tol_plus = tolerancia + 1
    no_prazo_range = "Exato (0d)" if tolerancia == 0 else f"-{tolerancia}d a +{tolerancia}d"
    return [
        {
            "chave": "muito_adiantado",
            "label": "Muito Adiantado",
            "faixa_dias": f"< -{critico_limite}d",
            "quantidade": 0,
            "pct": 0.0,
            "area_ha": 0.0,
            "area_pct": 0.0,
        },
        {
            "chave": "adiantado",
            "label": "Adiantado",
            "faixa_dias": f"-{critico_limite}d a -{tol_plus}d",
            "quantidade": 0,
            "pct": 0.0,
            "area_ha": 0.0,
            "area_pct": 0.0,
        },
        {
            "chave": "no_prazo",
            "label": "No Prazo",
            "faixa_dias": no_prazo_range,
            "quantidade": 0,
            "pct": 0.0,
            "area_ha": 0.0,
            "area_pct": 0.0,
        },
        {
            "chave": "atraso_moderado",
            "label": "Atraso Moderado",
            "faixa_dias": f"+{tol_plus}d a +{critico_limite}d",
            "quantidade": 0,
            "pct": 0.0,
            "area_ha": 0.0,
            "area_pct": 0.0,
        },
        {
            "chave": "atraso_critico",
            "label": "Atraso Crítico",
            "faixa_dias": f"> +{critico_limite}d",
            "quantidade": 0,
            "pct": 0.0,
            "area_ha": 0.0,
            "area_pct": 0.0,
        },
    ]


def _empty_marco_acc(tolerancia: int, critico_limite: int) -> Dict[str, Any]:
    faixas_list = _build_faixas_template(tolerancia, critico_limite)
    return {
        "diffs": [],
        "avaliados": 0,
        "com_previsto_sem_real": 0,
        "no_prazo": 0,
        "adiantados": 0,
        "atrasados": 0,
        "area_avaliada_ha": 0.0,
        "area_no_prazo_ha": 0.0,
        "area_adiantada_ha": 0.0,
        "area_atrasada_ha": 0.0,
        "faixas": {f["chave"]: f for f in faixas_list},
        "faixas_order": [f["chave"] for f in faixas_list],
    }


def _finalize_marco(acc: Dict[str, Any], total_planos_ativos: int) -> Dict[str, Any]:
    avaliados = acc["avaliados"]
    diffs: List[int] = acc["diffs"]
    area_avaliada = round(acc["area_avaliada_ha"], 2)
    area_no_prazo = round(acc["area_no_prazo_ha"], 2)
    area_adiantada = round(acc["area_adiantada_ha"], 2)
    area_atrasada = round(acc["area_atrasada_ha"], 2)

    eficiencia_pct = round((acc["no_prazo"] / avaliados) * 100.0, 1) if avaliados > 0 else None
    eficiencia_area_pct = (
        round((area_no_prazo / area_avaliada) * 100.0, 1) if area_avaliada > 0 else None
    )
    cobertura_pct = (
        round((avaliados / total_planos_ativos) * 100.0, 1) if total_planos_ativos > 0 else 0.0
    )

    faixas_final = []
    for chave in acc["faixas_order"]:
        item = acc["faixas"][chave]
        qtd = item["quantidade"]
        area = round(item["area_ha"], 2)
        faixas_final.append({
            "chave": item["chave"],
            "label": item["label"],
            "faixa_dias": item["faixa_dias"],
            "quantidade": qtd,
            "pct": round((qtd / avaliados) * 100.0, 1) if avaliados > 0 else 0.0,
            "area_ha": area,
            "area_pct": round((area / area_avaliada) * 100.0, 1) if area_avaliada > 0 else 0.0,
        })

    return {
        "avaliados": avaliados,
        "sem_realizado": max(0, total_planos_ativos - avaliados),
        "com_previsto_sem_real": acc["com_previsto_sem_real"],
        "cobertura_pct": cobertura_pct,
        "no_prazo": acc["no_prazo"],
        "adiantados": acc["adiantados"],
        "atrasados": acc["atrasados"],
        "eficiencia_pct": eficiencia_pct,
        "eficiencia_area_pct": eficiencia_area_pct,
        "classificacao": _classificar_eficiencia(eficiencia_pct),
        "area_avaliada_ha": area_avaliada,
        "area_no_prazo_ha": area_no_prazo,
        "area_adiantada_ha": area_adiantada,
        "area_atrasada_ha": area_atrasada,
        "desvio_medio_dias": round(sum(diffs) / avaliados, 1) if avaliados > 0 else None,
        "desvio_absoluto_medio_dias": (
            round(sum(abs(d) for d in diffs) / avaliados, 1) if avaliados > 0 else None
        ),
        "mediana_desvio_dias": round(float(median(diffs)), 1) if avaliados > 0 else None,
        "maior_atraso_dias": max((d for d in diffs if d > 0), default=0) if avaliados > 0 else None,
        "maior_adiantamento_dias": (
            min((d for d in diffs if d < 0), default=0) if avaliados > 0 else None
        ),
        "faixas": faixas_final,
    }


def _record_marco(
    acc: Dict[str, Any],
    diff_dias: int,
    area_ha: float,
    tolerancia: int,
    critico_limite: int,
    considerar_adiantado_no_prazo: bool,
) -> str:
    categoria, faixa = _classificar_desvio(
        diff_dias, tolerancia, critico_limite, considerar_adiantado_no_prazo
    )
    acc["diffs"].append(diff_dias)
    acc["avaliados"] += 1
    acc["area_avaliada_ha"] += area_ha

    if categoria == "NO_PRAZO":
        acc["no_prazo"] += 1
        acc["area_no_prazo_ha"] += area_ha
    elif categoria == "ADIANTADO":
        acc["adiantados"] += 1
        acc["area_adiantada_ha"] += area_ha
    else:
        acc["atrasados"] += 1
        acc["area_atrasada_ha"] += area_ha

    acc["faixas"][faixa]["quantidade"] += 1
    acc["faixas"][faixa]["area_ha"] += area_ha
    return categoria


def _resolve_talhao_label(plano: Any) -> str:
    pt = getattr(plano, "pivo_talhao", None)
    if pt and getattr(pt, "codigo", None):
        return str(pt.codigo)
    tl = getattr(plano, "talhao", None)
    if tl and getattr(tl, "codigo", None):
        return str(tl.codigo)
    pv = getattr(plano, "pivo", None)
    if pv and getattr(pv, "codigo", None):
        return str(pv.codigo)
    ext = getattr(plano, "talhao_externo", None)
    if ext:
        return str(ext)
    return "—"


def _new_group_acc(group_id: str, nome: str, cor: Optional[str] = None) -> Dict[str, Any]:
    return {
        "id": group_id,
        "nome": nome,
        "cor": cor,
        "planos_ativos": 0,
        "plantio_avaliados": 0,
        "plantio_no_prazo": 0,
        "plantio_area_avaliada": 0.0,
        "plantio_area_no_prazo": 0.0,
        "plantio_diffs": [],
        "colheita_avaliados": 0,
        "colheita_no_prazo": 0,
        "colheita_area_avaliada": 0.0,
        "colheita_area_no_prazo": 0.0,
        "colheita_diffs": [],
        "area_unica_avaliada": 0.0,
    }


def _finalize_group_list(groups: Dict[str, Dict[str, Any]], id_key: str, name_key: str) -> List[Dict[str, Any]]:
    rows: List[Dict[str, Any]] = []
    for g in groups.values():
        marcos_av = g["plantio_avaliados"] + g["colheita_avaliados"]
        if marcos_av == 0:
            continue
        marcos_ok = g["plantio_no_prazo"] + g["colheita_no_prazo"]
        marcos_area_av = g["plantio_area_avaliada"] + g["colheita_area_avaliada"]
        marcos_area_ok = g["plantio_area_no_prazo"] + g["colheita_area_no_prazo"]

        ef_geral = round((marcos_ok / marcos_av) * 100.0, 1)
        ef_area = round((marcos_area_ok / marcos_area_av) * 100.0, 1) if marcos_area_av > 0 else None

        pl_av = g["plantio_avaliados"]
        co_av = g["colheita_avaliados"]
        pl_diffs = g["plantio_diffs"]
        co_diffs = g["colheita_diffs"]
        all_diffs = pl_diffs + co_diffs

        row: Dict[str, Any] = {
            id_key: g["id"],
            name_key: g["nome"],
            "planos_ativos": g["planos_ativos"],
            "marcos_avaliados": marcos_av,
            "marcos_no_prazo": marcos_ok,
            "eficiencia_geral_pct": ef_geral,
            "eficiencia_area_pct": ef_area,
            "classificacao": _classificar_eficiencia(ef_geral),
            "area_avaliada_ha": round(g["area_unica_avaliada"], 2),
            "desvio_absoluto_medio_dias": round(sum(abs(d) for d in all_diffs) / len(all_diffs), 1),
            "plantio_avaliados": pl_av,
            "plantio_eficiencia_pct": round((g["plantio_no_prazo"] / pl_av) * 100.0, 1) if pl_av > 0 else None,
            "plantio_desvio_medio_dias": round(sum(pl_diffs) / pl_av, 1) if pl_av > 0 else None,
            "plantio_desvio_abs_medio_dias": round(sum(abs(d) for d in pl_diffs) / pl_av, 1) if pl_av > 0 else None,
            "colheita_avaliados": co_av,
            "colheita_eficiencia_pct": round((g["colheita_no_prazo"] / co_av) * 100.0, 1) if co_av > 0 else None,
            "colheita_desvio_medio_dias": round(sum(co_diffs) / co_av, 1) if co_av > 0 else None,
            "colheita_desvio_abs_medio_dias": round(sum(abs(d) for d in co_diffs) / co_av, 1) if co_av > 0 else None,
        }
        if g["cor"] is not None:
            row["cor"] = g["cor"]
        rows.append(row)

    rows.sort(key=lambda r: (r["area_avaliada_ha"], r["marcos_avaliados"]), reverse=True)
    return rows


def calcular_eficiencia_planejamento(
    planos: Iterable[Any],
    tolerancia_dias: int = DEFAULT_TOLERANCIA_DIAS,
    considerar_adiantado_no_prazo: bool = False,
) -> Dict[str, Any]:
    """
    Calcula métricas de aderência/eficiência entre datas planejadas e realizadas.
    """
    tol = parse_tolerancia_dias(tolerancia_dias)
    critico_limite = max(15, tol * 2)

    planos_list = list(planos)
    total_planos_ativos = len(planos_list)

    plantio_acc = _empty_marco_acc(tol, critico_limite)
    colheita_acc = _empty_marco_acc(tol, critico_limite)

    ciclo_prev_list: List[int] = []
    ciclo_real_list: List[int] = []
    ciclo_diffs: List[int] = []
    ciclo_no_prazo = 0
    ciclo_mais_curto = 0
    ciclo_mais_longo = 0

    fazendas_acc: Dict[str, Dict[str, Any]] = {}
    culturas_acc: Dict[str, Dict[str, Any]] = {}
    detalhes: List[Dict[str, Any]] = []
    planos_com_algum_realizado = 0

    for p in planos_list:
        area_ha = float(getattr(p, "area_planejada_ha", 0) or 0)
        dt_pl_prev: Optional[date] = getattr(p, "data_plantio", None)
        dt_pl_real: Optional[date] = getattr(p, "data_plantio_real", None)
        dt_co_prev: Optional[date] = getattr(p, "data_colheita_prevista", None)
        dt_co_real: Optional[date] = getattr(p, "data_colheita_real", None)

        fazenda_obj = getattr(p, "fazenda", None)
        f_id = str(getattr(p, "fazenda_id", None) or (getattr(fazenda_obj, "id", None) or "sem-fazenda"))
        f_nome = getattr(fazenda_obj, "nome", None) or "Geral / Não atribuída"
        if f_id not in fazendas_acc:
            fazendas_acc[f_id] = _new_group_acc(f_id, f_nome)
        fazendas_acc[f_id]["planos_ativos"] += 1

        cultura_obj = getattr(p, "cultura", None)
        c_id = str(getattr(p, "cultura_id", None) or (getattr(cultura_obj, "id", None) or "sem-cultura"))
        c_nome = getattr(cultura_obj, "nome", None) or getattr(cultura_obj, "descricao", None) or "Sem cultura"
        c_cor = getattr(cultura_obj, "cor", None) or "#10B981"
        if c_id not in culturas_acc:
            culturas_acc[c_id] = _new_group_acc(c_id, c_nome, cor=c_cor)
        culturas_acc[c_id]["planos_ativos"] += 1

        desvio_pl: Optional[int] = None
        cat_pl: Optional[str] = None
        if dt_pl_prev and dt_pl_real:
            desvio_pl = (dt_pl_real - dt_pl_prev).days
            cat_pl = _record_marco(
                plantio_acc, desvio_pl, area_ha, tol, critico_limite, considerar_adiantado_no_prazo
            )
            for g in (fazendas_acc[f_id], culturas_acc[c_id]):
                g["plantio_avaliados"] += 1
                g["plantio_area_avaliada"] += area_ha
                g["plantio_diffs"].append(desvio_pl)
                if cat_pl == "NO_PRAZO":
                    g["plantio_no_prazo"] += 1
                    g["plantio_area_no_prazo"] += area_ha
        elif dt_pl_prev and not dt_pl_real:
            plantio_acc["com_previsto_sem_real"] += 1

        desvio_co: Optional[int] = None
        cat_co: Optional[str] = None
        if dt_co_prev and dt_co_real:
            desvio_co = (dt_co_real - dt_co_prev).days
            cat_co = _record_marco(
                colheita_acc, desvio_co, area_ha, tol, critico_limite, considerar_adiantado_no_prazo
            )
            for g in (fazendas_acc[f_id], culturas_acc[c_id]):
                g["colheita_avaliados"] += 1
                g["colheita_area_avaliada"] += area_ha
                g["colheita_diffs"].append(desvio_co)
                if cat_co == "NO_PRAZO":
                    g["colheita_no_prazo"] += 1
                    g["colheita_area_no_prazo"] += area_ha
        elif dt_co_prev and not dt_co_real:
            colheita_acc["com_previsto_sem_real"] += 1

        dur_prev: Optional[int] = None
        dur_real: Optional[int] = None
        desvio_ciclo: Optional[int] = None
        if dt_pl_prev and dt_co_prev and dt_pl_real and dt_co_real:
            dp = (dt_co_prev - dt_pl_prev).days
            dr = (dt_co_real - dt_pl_real).days
            if dp >= 0 and dr >= 0:
                dur_prev = dp
                dur_real = dr
                desvio_ciclo = dr - dp
                ciclo_prev_list.append(dp)
                ciclo_real_list.append(dr)
                ciclo_diffs.append(desvio_ciclo)
                if abs(desvio_ciclo) <= tol:
                    ciclo_no_prazo += 1
                elif desvio_ciclo < -tol:
                    ciclo_mais_curto += 1
                else:
                    ciclo_mais_longo += 1

        if desvio_pl is not None or desvio_co is not None:
            planos_com_algum_realizado += 1
            fazendas_acc[f_id]["area_unica_avaliada"] += area_ha
            culturas_acc[c_id]["area_unica_avaliada"] += area_ha

            max_abs = max(
                abs(desvio_pl) if desvio_pl is not None else -1,
                abs(desvio_co) if desvio_co is not None else -1,
            )
            safra_obj = getattr(p, "safra", None)
            ciclo_obj = getattr(p, "ciclo", None)

            detalhes.append({
                "id": str(getattr(p, "id", "")),
                "fazenda_nome": f_nome,
                "talhao_codigo": _resolve_talhao_label(p),
                "cultura_nome": c_nome,
                "cultura_cor": c_cor,
                "safra_nome": getattr(safra_obj, "nome", None) or "",
                "ciclo_nome": getattr(ciclo_obj, "descricao", None) or "",
                "status": getattr(p, "status", "") or "",
                "area_planejada_ha": round(area_ha, 2),
                "data_plantio": str(dt_pl_prev) if dt_pl_prev else None,
                "data_plantio_real": str(dt_pl_real) if dt_pl_real else None,
                "desvio_plantio_dias": desvio_pl,
                "classificacao_plantio": cat_pl,
                "data_colheita_prevista": str(dt_co_prev) if dt_co_prev else None,
                "data_colheita_real": str(dt_co_real) if dt_co_real else None,
                "desvio_colheita_dias": desvio_co,
                "classificacao_colheita": cat_co,
                "duracao_prevista_dias": dur_prev,
                "duracao_real_dias": dur_real,
                "desvio_ciclo_dias": desvio_ciclo,
                "max_desvio_absoluto_dias": max_abs,
                "fora_do_prazo": (cat_pl in ("ADIANTADO", "ATRASADO")) or (cat_co in ("ADIANTADO", "ATRASADO")),
            })

    plantio_res = _finalize_marco(plantio_acc, total_planos_ativos)
    colheita_res = _finalize_marco(colheita_acc, total_planos_ativos)

    marcos_avaliados = plantio_res["avaliados"] + colheita_res["avaliados"]
    marcos_no_prazo = plantio_res["no_prazo"] + colheita_res["no_prazo"]
    marcos_area_avaliada = plantio_acc["area_avaliada_ha"] + colheita_acc["area_avaliada_ha"]
    marcos_area_no_prazo = plantio_acc["area_no_prazo_ha"] + colheita_acc["area_no_prazo_ha"]

    ef_geral_pct = round((marcos_no_prazo / marcos_avaliados) * 100.0, 1) if marcos_avaliados > 0 else None
    ef_geral_area_pct = (
        round((marcos_area_no_prazo / marcos_area_avaliada) * 100.0, 1)
        if marcos_area_avaliada > 0
        else None
    )

    ciclo_av = len(ciclo_diffs)
    ciclo_res = {
        "avaliados": ciclo_av,
        "duracao_prevista_media_dias": round(sum(ciclo_prev_list) / ciclo_av, 1) if ciclo_av > 0 else None,
        "duracao_real_media_dias": round(sum(ciclo_real_list) / ciclo_av, 1) if ciclo_av > 0 else None,
        "desvio_medio_dias": round(sum(ciclo_diffs) / ciclo_av, 1) if ciclo_av > 0 else None,
        "desvio_absoluto_medio_dias": (
            round(sum(abs(d) for d in ciclo_diffs) / ciclo_av, 1) if ciclo_av > 0 else None
        ),
        "no_prazo": ciclo_no_prazo,
        "mais_curto": ciclo_mais_curto,
        "mais_longo": ciclo_mais_longo,
        "eficiencia_pct": round((ciclo_no_prazo / ciclo_av) * 100.0, 1) if ciclo_av > 0 else None,
    }

    detalhes.sort(
        key=lambda item: (item["max_desvio_absoluto_dias"], item["area_planejada_ha"]),
        reverse=True,
    )
    total_detalhes = len(detalhes)
    detalhes_limitados = detalhes[:MAX_DETALHES_DESVIOS]

    return {
        "resumo": {
            "tolerancia_dias": tol,
            "critico_limite_dias": critico_limite,
            "total_planos_ativos": total_planos_ativos,
            "planos_com_algum_realizado": planos_com_algum_realizado,
            "marcos_avaliados": marcos_avaliados,
            "marcos_no_prazo": marcos_no_prazo,
            "eficiencia_geral_pct": ef_geral_pct,
            "eficiencia_geral_area_pct": ef_geral_area_pct,
            "classificacao": _classificar_eficiencia(ef_geral_pct),
            "classificacao_area": _classificar_eficiencia(ef_geral_area_pct),
        },
        "plantio": plantio_res,
        "colheita": colheita_res,
        "ciclo": ciclo_res,
        "por_fazenda": _finalize_group_list(fazendas_acc, "fazenda_id", "fazenda_nome"),
        "por_cultura": _finalize_group_list(culturas_acc, "cultura_id", "cultura_nome"),
        "total_detalhes_avaliados": total_detalhes,
        "detalhes_desvios": detalhes_limitados,
    }
