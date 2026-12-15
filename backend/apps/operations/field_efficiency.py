"""
Motor de Cálculo de Eficiência dos Talhões — Indicador "Ciclo dos Talhões".

Calcula quantos ciclos produtivos cada talhão realizou dentro da janela temporal
de cada safra (ou período personalizado), com suporte a:
  - Critério Proporcional na Janela (pró-rata pelos dias dentro da janela)
  - Critério por Data de Colheita (1,00 integral na janela em que ocorre a colheita)
  - Ponderação pelo Fator de Área (área apontada ÷ área vigente cadastrada do talhão)
  - Agregação hierárquica exata nos níveis Talhão → Fazenda → Empresa (Consolidado e por Empresa)
  - Evolução histórica entre safras nos 3 níveis
  - Memória de cálculo 100% auditável (fórmulas, parcelas, registros usados e excluídos)
"""
from __future__ import annotations

import datetime
import re
from typing import Any, Dict, Iterable, List, Optional, Sequence, Tuple

from apps.pivots.vigencia import resolver_versao_na_data, talhao_vigente_no_periodo


FAIXAS_ORDEM = [
    ("0", "Sem cultivo (0)"),
    ("0_1", "< 1 ciclo"),
    ("1_2", "1,0 a 1,9 ciclos"),
    ("2_3", "2,0 a 2,9 ciclos"),
    ("3_plus", "3,0+ ciclos"),
]


def _fmt_date_iso(d: Optional[datetime.date]) -> Optional[str]:
    return d.isoformat() if isinstance(d, datetime.date) else None


def _fmt_date_br(d: Optional[datetime.date]) -> str:
    if not isinstance(d, datetime.date):
        return "—"
    return d.strftime("%d/%m/%Y")


def _parse_date_safe(val: Any) -> Optional[datetime.date]:
    if val is None or val == "":
        return None
    if isinstance(val, datetime.datetime):
        return val.date()
    if isinstance(val, datetime.date):
        return val
    try:
        return datetime.date.fromisoformat(str(val).strip()[:10])
    except (ValueError, TypeError):
        return None


def inferir_datas_safra(safra: Any) -> Tuple[Optional[datetime.date], Optional[datetime.date], bool]:
    """
    Retorna (data_inicio, data_fim, foi_inferido) para uma Safra.
    Usa `data_inicio` e `data_fim` cadastradas; se ausentes, tenta inferir
    pelo padrão AA/AA (ex.: 26/27 → 01/10/2026 a 30/09/2027).
    """
    ini = _parse_date_safe(getattr(safra, "data_inicio", None))
    fim = _parse_date_safe(getattr(safra, "data_fim", None))
    if ini and fim and ini <= fim:
        return ini, fim, False

    nome = str(getattr(safra, "nome", "") or "").strip()
    m = re.search(r"(\d{2,4})\s*/\s*(\d{2,4})", nome)
    if m:
        y1 = int(m.group(1))
        y2 = int(m.group(2))
        if y1 < 100:
            y1 += 2000
        if y2 < 100:
            y2 += 2000
        if y2 < y1:
            y2 = y1 + 1
        return datetime.date(y1, 10, 1), datetime.date(y2, 9, 30), True

    m_single = re.search(r"(20\d{2})", nome)
    if m_single:
        y = int(m_single.group(1))
        return datetime.date(y, 1, 1), datetime.date(y, 12, 31), True

    return None, None, True


def resolver_janelas_safras(
    todas_safras: Sequence[Any],
    selected_safra_ids: Sequence[str],
    data_inicio_custom: Optional[datetime.date] = None,
    data_fim_custom: Optional[datetime.date] = None,
) -> Tuple[List[Dict[str, Any]], List[Dict[str, Any]]]:
    """
    Retorna (janelas_ativas, janelas_todas_safras) ordenadas cronologicamente.
    Cada janela possui: id, nome, data_inicio, data_fim, dias_janela,
    selecionada_no_filtro, origem_datas.
    """
    selected_set = {str(s) for s in selected_safra_ids if s}
    safras_janelas: List[Dict[str, Any]] = []

    for s in todas_safras:
        ini, fim, inferido = inferir_datas_safra(s)
        if not ini or not fim or ini > fim:
            continue
        s_id = str(getattr(s, "id", ""))
        safras_janelas.append({
            "id": s_id,
            "safra_id": s_id,
            "nome": str(getattr(s, "nome", "") or s_id),
            "data_inicio": ini,
            "data_fim": fim,
            "dias_janela": (fim - ini).days + 1,
            "selecionada_no_filtro": (s_id in selected_set) if selected_set else True,
            "origem_datas": "INFERIDA_NOME" if inferido else "CADASTRO_SAFRA",
        })

    safras_janelas.sort(key=lambda w: (w["data_inicio"], w["nome"]))

    if data_inicio_custom and data_fim_custom and data_inicio_custom <= data_fim_custom:
        custom_window = {
            "id": "PERIODO",
            "safra_id": None,
            "nome": f"Período ({_fmt_date_br(data_inicio_custom)} a {_fmt_date_br(data_fim_custom)})",
            "data_inicio": data_inicio_custom,
            "data_fim": data_fim_custom,
            "dias_janela": (data_fim_custom - data_inicio_custom).days + 1,
            "selecionada_no_filtro": True,
            "origem_datas": "PERIODO_CUSTOMIZADO",
        }
        return [custom_window], safras_janelas

    if selected_set:
        ativas = [w for w in safras_janelas if w["id"] in selected_set]
        if ativas:
            return ativas, safras_janelas

    return list(safras_janelas), safras_janelas


def _resolver_area_talhao(
    pivo_talhao: Any,
    talhao_fisico: Any,
    pivo: Any,
    data_ref: Optional[datetime.date],
) -> Tuple[float, str]:
    """
    Resolve a área cadastrada vigente do talhão na data de referência e retorna
    (area_ha, origem_area_descritiva) para exibição na Memória de Cálculo.
    """
    if pivo_talhao is not None:
        versao = resolver_versao_na_data(pivo_talhao, data_ref)
        if versao is not None and float(getattr(versao, "area_ha", 0) or 0) > 0:
            v_ini = _fmt_date_br(_parse_date_safe(getattr(versao, "data_inicio", None)))
            v_fim_dt = _parse_date_safe(getattr(versao, "data_fim", None))
            v_fim = _fmt_date_br(v_fim_dt) if v_fim_dt else "Atual"
            return round(float(versao.area_ha), 2), f"Vigência do Talhão ({v_ini} → {v_fim})"
        area_pt = float(getattr(pivo_talhao, "area_ha", 0) or 0)
        if area_pt > 0:
            return round(area_pt, 2), "Cadastro atual do Talhão"

    if talhao_fisico is not None:
        versao_t = resolver_versao_na_data(talhao_fisico, data_ref)
        if versao_t is not None and float(getattr(versao_t, "area_ha", 0) or 0) > 0:
            v_ini = _fmt_date_br(_parse_date_safe(getattr(versao_t, "data_inicio", None)))
            v_fim_dt = _parse_date_safe(getattr(versao_t, "data_fim", None))
            v_fim = _fmt_date_br(v_fim_dt) if v_fim_dt else "Atual"
            return round(float(versao_t.area_ha), 2), f"Vigência do Talhão Físico ({v_ini} → {v_fim})"
        area_t = float(getattr(talhao_fisico, "area_ha", 0) or 0)
        if area_t > 0:
            return round(area_t, 2), "Cadastro atual do Talhão Físico"

    if pivo is not None:
        area_p = float(getattr(pivo, "area_irrigada_ha", 0) or 0)
        if area_p > 0:
            return round(area_p, 2), "Área irrigada do Pivô"

    return 0.0, "Sem área cadastrada"


def _resolver_irrigacao_talhao(pt: Any, tl: Any) -> Tuple[str, str]:
    pt_cond = (getattr(pt, "condicao_irrigacao", "") or "").strip().upper() if pt is not None else ""
    pt_tipo = (getattr(pt, "tipo_irrigacao", "") or "").strip().upper() if pt is not None else ""
    tl_cond = (getattr(tl, "condicao_irrigacao", "") or "").strip().upper() if tl is not None else ""
    tl_tipo = (getattr(tl, "tipo_irrigacao", "") or "").strip().upper() if tl is not None else ""
    cond = pt_cond or tl_cond
    tipo = pt_tipo if pt_cond else tl_tipo
    if cond == "SEQUEIRO":
        return "SEQUEIRO", ""
    return cond, tipo


def _calcular_dias_unicos(intervalos: List[Tuple[datetime.date, datetime.date]]) -> int:
    """Calcula a união inclusiva de dias ocupados sem duplicar sobreposições."""
    if not intervalos:
        return 0
    ordenados = sorted(intervalos, key=lambda x: (x[0], x[1]))
    total = 0
    cur_ini, cur_fim = ordenados[0]
    for ini, fim in ordenados[1:]:
        if ini <= cur_fim + datetime.timedelta(days=1):
            if fim > cur_fim:
                cur_fim = fim
        else:
            total += (cur_fim - cur_ini).days + 1
            cur_ini, cur_fim = ini, fim
    total += (cur_fim - cur_ini).days + 1
    return total


def _calcular_periodos_ociosos(
    intervalos: List[Tuple[datetime.date, datetime.date]],
    w_ini: datetime.date,
    w_fim: datetime.date,
) -> List[Dict[str, Any]]:
    """
    Calcula os intervalos exatos de ociosidade [inicio, fim] dentro da janela [w_ini, w_fim].
    Garante matematicamente que a soma dos dias ociosos + dias ocupados únicos == dias_janela.
    """
    dias_janela = (w_fim - w_ini).days + 1
    if not intervalos:
        return [
            {
                "inicio": _fmt_date_iso(w_ini),
                "fim": _fmt_date_iso(w_fim),
                "dias": dias_janela,
                "tipo": "Sem plantio na safra",
            }
        ]

    ordenados = sorted(intervalos, key=lambda x: (x[0], x[1]))
    mesclados: List[Tuple[datetime.date, datetime.date]] = []
    cur_ini, cur_fim = ordenados[0]
    for ini, fim in ordenados[1:]:
        if ini <= cur_fim + datetime.timedelta(days=1):
            if fim > cur_fim:
                cur_fim = fim
        else:
            mesclados.append((cur_ini, cur_fim))
            cur_ini, cur_fim = ini, fim
    mesclados.append((cur_ini, cur_fim))

    gaps: List[Dict[str, Any]] = []
    # 1. Antes do primeiro cultivo
    first_ini = mesclados[0][0]
    if first_ini > w_ini:
        gap_fim = first_ini - datetime.timedelta(days=1)
        gaps.append({
            "inicio": _fmt_date_iso(w_ini),
            "fim": _fmt_date_iso(gap_fim),
            "dias": (gap_fim - w_ini).days + 1,
            "tipo": "Antes do 1º plantio",
        })

    # 2. Entre cultivos
    for idx in range(len(mesclados) - 1):
        prev_fim = mesclados[idx][1]
        next_ini = mesclados[idx + 1][0]
        gap_ini = prev_fim + datetime.timedelta(days=1)
        gap_fim = next_ini - datetime.timedelta(days=1)
        if gap_ini <= gap_fim:
            gaps.append({
                "inicio": _fmt_date_iso(gap_ini),
                "fim": _fmt_date_iso(gap_fim),
                "dias": (gap_fim - gap_ini).days + 1,
                "tipo": "Entre cultivos",
            })

    # 3. Após o último cultivo
    last_fim = mesclados[-1][1]
    if last_fim < w_fim:
        gap_ini = last_fim + datetime.timedelta(days=1)
        gaps.append({
            "inicio": _fmt_date_iso(gap_ini),
            "fim": _fmt_date_iso(w_fim),
            "dias": (w_fim - gap_ini).days + 1,
            "tipo": "Após última colheita",
        })

    return gaps


def _classificar_faixa(valor: float) -> str:
    val = round(valor, 4)
    if val <= 0.0:
        return "0"
    if val < 1.0:
        return "0_1"
    if val < 2.0:
        return "1_2"
    if val < 3.0:
        return "2_3"
    return "3_plus"


def _montar_distribuicao_faixas(
    talhoes_rows: Sequence[Dict[str, Any]],
    campo: str,
) -> List[Dict[str, Any]]:
    counts = {chave: 0 for chave, _ in FAIXAS_ORDEM}
    areas = {chave: 0.0 for chave, _ in FAIXAS_ORDEM}
    total_t = len(talhoes_rows)
    total_area = sum(float(r["area_cadastrada_ha"] or 0) for r in talhoes_rows)

    for r in talhoes_rows:
        chave = _classificar_faixa(float(r[campo] or 0))
        counts[chave] += 1
        areas[chave] += float(r["area_cadastrada_ha"] or 0)

    out = []
    for chave, label in FAIXAS_ORDEM:
        qtd = counts[chave]
        area = round(areas[chave], 2)
        out.append({
            "chave": chave,
            "label": label,
            "quantidade": qtd,
            "pct": round((qtd / total_t) * 100.0, 1) if total_t > 0 else 0.0,
            "area_ha": area,
            "area_pct": round((area / total_area) * 100.0, 1) if total_area > 0 else 0.0,
        })
    return out


def _agregar_grupo(
    talhoes_rows: Sequence[Dict[str, Any]],
    chave_id: str,
    nome: str,
    extra: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    """
    Agrega um conjunto de linhas de talhão (em uma ou mais janelas) para Talhão Físico,
    Fazenda ou Empresa usando média direta dos talhões (sem ponderação por área),
    além de consolidar Ocupação Temporal, Taxa de Otimização e Ociosidade em Talhão-Dias.
    """
    total_talhoes = len(talhoes_rows)
    talhoes_com_cultivo = sum(1 for r in talhoes_rows if not r["ocioso"] and (r.get("ciclos_count", 0) > 0 or r["planos_count"] > 0))
    talhoes_sem_cultivo = total_talhoes - talhoes_com_cultivo
    total_ciclos = sum(int(r.get("ciclos_count", 0)) for r in talhoes_rows)
    total_planos = sum(int(r["planos_count"]) for r in talhoes_rows)
    area_cadastrada_ha = round(sum(float(r["area_cadastrada_ha"] or 0) for r in talhoes_rows), 2)
    area_cultivada_ha = round(sum(float(r["area_cultivada_ha"] or 0) for r in talhoes_rows), 2)

    soma_ciclos_prop = sum(float(r["ciclo_proporcional"] or 0) for r in talhoes_rows)
    soma_ciclos_colh = sum(float(r["ciclo_colheita"] or 0) for r in talhoes_rows)

    if total_talhoes > 0:
        ciclo_prop = round(soma_ciclos_prop / total_talhoes, 2)
        ciclo_colh = round(soma_ciclos_colh / total_talhoes, 2)
        criterio_agregacao = "MEDIA_TALHOES"
    else:
        ciclo_prop = 0.0
        ciclo_colh = 0.0
        criterio_agregacao = "SEM_DADOS"

    ciclo_prop_simples = ciclo_prop
    ciclo_colh_simples = ciclo_colh

    media_dias_ocupados = round(
        sum(int(r["dias_ocupados_unicos"] or 0) for r in talhoes_rows) / total_talhoes,
        1,
    ) if total_talhoes > 0 else 0.0
    media_dias_janela = round(
        sum(int(r["dias_janela"] or 0) for r in talhoes_rows) / total_talhoes,
        1,
    ) if total_talhoes > 0 else 0.0

    # Taxa de Otimização e Ociosidade em Talhão-Dias:
    # Dias Disponíveis = Σ(Dias da Safra) [= Dias da Safra × Qtd. de Talhões]
    # Dias Ociosos = Σ(Dias Ociosos) [= Média Dias Ociosos × Qtd. de Talhões]
    # % Ociosidade = Dias Ociosos ÷ Dias Disponíveis × 100
    # % Otimização = (Dias Disponíveis − Dias Ociosos) ÷ Dias Disponíveis × 100
    dias_disponiveis_totais = sum(int(r["dias_janela"] or 0) for r in talhoes_rows)
    dias_ocupados_totais = sum(int(r["dias_ocupados_unicos"] or 0) for r in talhoes_rows)
    dias_ociosos_totais = sum(
        int(r.get("dias_ociosos", max(0, int(r["dias_janela"] or 0) - int(r["dias_ocupados_unicos"] or 0))))
        for r in talhoes_rows
    )
    media_dias_ociosos = round(dias_ociosos_totais / total_talhoes, 1) if total_talhoes > 0 else 0.0

    if dias_disponiveis_totais > 0:
        taxa_ociosidade_pct = round((dias_ociosos_totais / dias_disponiveis_totais) * 100.0, 1)
        taxa_otimizacao_pct = round(((dias_disponiveis_totais - dias_ociosos_totais) / dias_disponiveis_totais) * 100.0, 1)
    else:
        taxa_ociosidade_pct = 0.0
        taxa_otimizacao_pct = 0.0

    # Ocupação temporal média dos talhões (média de % ocupação por talhão)
    taxa_ocupacao_pct = round(
        sum(float(r["taxa_ocupacao_pct"] or 0) for r in talhoes_rows) / total_talhoes,
        1,
    ) if total_talhoes > 0 else 0.0

    # Destaques de ociosidade no grupo (quem tem mais dias ociosos e maior janela livre contínua)
    maior_ocioso_row = max(
        talhoes_rows,
        key=lambda r: (int(r.get("dias_ociosos", 0) or 0), int(r.get("maior_periodo_ocioso_dias", 0) or 0)),
        default=None,
    )
    maior_periodo_ocioso_dias = max(
        (int(r.get("maior_periodo_ocioso_dias", 0) or 0) for r in talhoes_rows),
        default=0,
    )

    talhoes_2_plus_prop = sum(1 for r in talhoes_rows if float(r["ciclo_proporcional"] or 0) >= 2.0)
    talhoes_2_plus_colh = sum(1 for r in talhoes_rows if float(r["ciclo_colheita"] or 0) >= 2.0)

    payload: Dict[str, Any] = {
        "id": chave_id,
        "nome": nome,
        "total_talhoes": total_talhoes,
        "talhoes_com_cultivo": talhoes_com_cultivo,
        "talhoes_sem_cultivo": talhoes_sem_cultivo,
        "total_ciclos": total_ciclos,
        "total_planos": total_planos,
        "area_cadastrada_ha": area_cadastrada_ha,
        "area_cultivada_ha": area_cultivada_ha,
        "soma_ciclos_proporcional": round(soma_ciclos_prop, 2),
        "soma_ciclos_colheita": round(soma_ciclos_colh, 2),
        "hectares_ciclo_proporcional": round(soma_ciclos_prop, 2),
        "hectares_ciclo_colheita": round(soma_ciclos_colh, 2),
        "ciclo_proporcional": ciclo_prop,
        "ciclo_colheita": ciclo_colh,
        "ciclo_proporcional_medio_simples": ciclo_prop_simples,
        "ciclo_colheita_medio_simples": ciclo_colh_simples,
        "criterio_agregacao": criterio_agregacao,
        "taxa_ocupacao_pct": taxa_ocupacao_pct,
        "taxa_otimizacao_pct": taxa_otimizacao_pct,
        "taxa_ociosidade_pct": taxa_ociosidade_pct,
        "dias_disponiveis_totais": dias_disponiveis_totais,
        "dias_ocupados_totais": dias_ocupados_totais,
        "dias_ociosos_totais": dias_ociosos_totais,
        "media_dias_ocupados": media_dias_ocupados,
        "media_dias_ociosos": media_dias_ociosos,
        "media_dias_janela": media_dias_janela,
        "maior_periodo_ocioso_dias": maior_periodo_ocioso_dias,
        "maior_ocioso_talhao": maior_ocioso_row["pivo_talhao_codigo"] if maior_ocioso_row else "",
        "maior_ocioso_dias": int(maior_ocioso_row.get("dias_ociosos", 0) or 0) if maior_ocioso_row else 0,
        "talhoes_2_plus_proporcional": talhoes_2_plus_prop,
        "talhoes_2_plus_proporcional_pct": round((talhoes_2_plus_prop / total_talhoes) * 100.0, 1) if total_talhoes > 0 else 0.0,
        "talhoes_2_plus_colheita": talhoes_2_plus_colh,
        "talhoes_2_plus_colheita_pct": round((talhoes_2_plus_colh / total_talhoes) * 100.0, 1) if total_talhoes > 0 else 0.0,
        "distribuicao_proporcional": _montar_distribuicao_faixas(talhoes_rows, "ciclo_proporcional"),
        "distribuicao_colheita": _montar_distribuicao_faixas(talhoes_rows, "ciclo_colheita"),
    }
    if extra:
        payload.update(extra)
    return payload


_STATUS_PRIORIDADE_CICLO = {
    "COLHIDO": 4,
    "FINALIZADO": 3,
    "PLANEJADO": 2,
    "RASCUNHO": 1,
}


def _consolidar_planos_por_ciclo(
    planos_ativos: Sequence[Any],
) -> Tuple[List[Dict[str, Any]], List[Tuple[Any, str, Optional[datetime.date], Optional[str]]]]:
    """
    Agrupa os planejamentos ativos por Ciclo de cada Talhão Lógico:
    1. Planos com `ciclo` preenchido são agrupados por `(Talhão Lógico, Safra do Plano, Ciclo)`.
    2. Planos sem `ciclo` preenchido (`ciclo=None`):
       - Se sobrepõem temporalmente um ciclo nomeado no mesmo talhão lógico, são absorvidos
         por aquele ciclo (maior sobreposição de dias), evitando dupla contagem;
       - Caso contrário, são consolidados automaticamente por sobreposição temporal no mesmo
         talhão lógico (`prox_plantio < max_colheita_atual` ou mesmo início), garantindo que
         múltiplas culturas/variedades simultâneas sem ciclo cadastrado (ex.: 5 parcelas de
         Algodão no mesmo período) contem como 1 único ciclo (`min(plantio) → max(colheita)`),
         enquanto cultivos sequenciais (ex.: Milho Doce depois Algodão) continuem como ciclos distintos.
    - Preserva todos os planejamentos filhos (culturas/variedades) em `planos_detalhe`
      para visualização em nível extra sem duplicar o cálculo do ciclo.
    """
    grupos_nomeados: Dict[Tuple[str, str, str], Dict[str, Any]] = {}
    avulsos_por_talhao: Dict[str, List[Dict[str, Any]]] = {}
    planos_invalidos: List[Tuple[Any, str, Optional[datetime.date], Optional[str]]] = []

    for p in planos_ativos:
        p_safra_id = str(p.safra_id) if getattr(p, "safra_id", None) else None
        d_plantio_real = _parse_date_safe(getattr(p, "data_plantio_real", None))
        d_plantio_prev = _parse_date_safe(getattr(p, "data_plantio", None))
        d_colheita_real = _parse_date_safe(getattr(p, "data_colheita_real", None))
        d_colheita_prev = _parse_date_safe(getattr(p, "data_colheita_prevista", None))

        plantio_ef = d_plantio_real or d_plantio_prev
        colheita_ef = d_colheita_real or d_colheita_prev
        origem_plantio = "REAL" if d_plantio_real else "PREVISTO"
        origem_colheita = "REAL" if d_colheita_real else "PREVISTO"

        if plantio_ef is None:
            planos_invalidos.append((p, "Sem data de plantio (prevista ou real)", None, p_safra_id))
            continue

        if colheita_ef is None:
            planos_invalidos.append((p, "Sem data de colheita (prevista ou real)", plantio_ef, p_safra_id))
            continue

        if colheita_ef < plantio_ef:
            planos_invalidos.append((p, "Data de colheita anterior à data de plantio", plantio_ef, p_safra_id))
            continue

        pt = getattr(p, "pivo_talhao", None)
        tl = getattr(p, "talhao", None) or (getattr(pt, "pivo_fisico", None) if pt is not None else None)
        pv = getattr(p, "pivo", None)
        fz = getattr(p, "fazenda", None) or (getattr(pt, "fazenda", None) if pt is not None else None)
        cod_ext = (getattr(p, "codigo_talhao_externo", "") or "").strip()

        if pt is not None:
            t_key = f"PT:{pt.id}"
        elif tl is not None:
            t_key = f"TL:{tl.id}"
        else:
            t_key = f"EXT:{getattr(fz, 'id', 'none')}:{cod_ext or p.id}"

        ciclo_obj = getattr(p, "ciclo", None)
        ciclo_id = str(ciclo_obj.id) if (ciclo_obj is not None and getattr(ciclo_obj, "id", None)) else None
        ciclo_desc = str(getattr(ciclo_obj, "descricao", "") or "").strip() if ciclo_obj is not None else ""
        ciclo_cor = str(getattr(ciclo_obj, "cor", "") or "#10B981") if ciclo_obj is not None else "#64748B"

        cultura_nome = str(getattr(getattr(p, "cultura", None), "nome", "") or "Sem cultura")
        variedade_desc = str(getattr(getattr(p, "variedade", None), "descricao", "") or "")
        parceiro_nome = getattr(getattr(p, "parceiro", None), "nome", None)
        st_code = getattr(p, "status", "") or ""
        st_disp = p.get_status_display() if hasattr(p, "get_status_display") else str(st_code)
        area_plan = round(float(getattr(p, "area_planejada_ha", 0) or 0), 2)

        item_dict = {
            "plano_id": str(p.id),
            "id_externo": getattr(p, "id_externo", "") or "",
            "cultura_nome": cultura_nome,
            "variedade_descricao": variedade_desc,
            "parceiro_nome": parceiro_nome,
            "status": st_code,
            "status_display": st_disp,
            "plantio_ef": plantio_ef,
            "colheita_ef": colheita_ef,
            "origem_plantio": origem_plantio,
            "origem_colheita": origem_colheita,
            "dias_plano": (colheita_ef - plantio_ef).days,
            "area_planejada_ha": area_plan,
            # Metadados auxiliares para clusters de planos sem ciclo
            "_pivo_talhao": pt,
            "_talhao_fisico": tl,
            "_pivo": pv,
            "_fazenda": fz,
            "_codigo_fallback": cod_ext,
            "_plano_safra_id": p_safra_id,
            "_plano_safra_nome": getattr(getattr(p, "safra", None), "nome", "") or "",
        }

        if ciclo_id or ciclo_desc:
            ciclo_group_token = f"CICLO:{ciclo_id}" if ciclo_id else f"CICLO_DESC:{ciclo_desc.upper()}"
            g_key = (t_key, p_safra_id or "SEM_SAFRA", ciclo_group_token)
            if g_key not in grupos_nomeados:
                grupos_nomeados[g_key] = {
                    "group_id": f"{t_key}|{p_safra_id or 'SEM_SAFRA'}|{ciclo_group_token}",
                    "t_key": t_key,
                    "pivo_talhao": pt,
                    "talhao_fisico": tl,
                    "pivo": pv,
                    "fazenda": fz,
                    "codigo_fallback": cod_ext,
                    "plano_safra_id": p_safra_id,
                    "plano_safra_nome": item_dict["_plano_safra_nome"],
                    "ciclo_id": ciclo_id,
                    "ciclo_agricola": ciclo_desc,
                    "ciclo_agricola_cor": ciclo_cor,
                    "sem_ciclo": False,
                    "items": [],
                }
            grupos_nomeados[g_key]["items"].append(item_dict)
        else:
            avulsos_por_talhao.setdefault(t_key, []).append(item_dict)

    # Indexa grupos nomeados por talhão lógico para absorver planos sem ciclo que se sobreponham
    nomeados_por_talhao: Dict[str, List[Dict[str, Any]]] = {}
    for g in grupos_nomeados.values():
        nomeados_por_talhao.setdefault(g["t_key"], []).append(g)

    todos_grupos: List[Dict[str, Any]] = list(grupos_nomeados.values())

    # Consolida planos sem ciclo vinculado por sobreposição temporal no mesmo talhão lógico
    for t_key, avulsos in avulsos_por_talhao.items():
        avulsos.sort(key=lambda it: (it["plantio_ef"], it["colheita_ef"], it["cultura_nome"], it["variedade_descricao"]))
        restantes: List[Dict[str, Any]] = []
        candidatos_nomeados = nomeados_por_talhao.get(t_key, [])

        for it in avulsos:
            # 1) Verifica se sobrepõe algum ciclo nomeado do mesmo talhão lógico
            melhor_grupo = None
            melhor_overlap = 0
            for ng in candidatos_nomeados:
                ng_min = min(x["plantio_ef"] for x in ng["items"])
                ng_max = max(x["colheita_ef"] for x in ng["items"])
                ov_ini = max(it["plantio_ef"], ng_min)
                ov_fim = min(it["colheita_ef"], ng_max)
                # Sobreposição real (exclui troca no mesmo dia) ou início idêntico
                if ov_ini < ov_fim or it["plantio_ef"] == ng_min:
                    overlap_days = (ov_fim - ov_ini).days + 1
                    if overlap_days > melhor_overlap:
                        melhor_overlap = overlap_days
                        melhor_grupo = ng
            if melhor_grupo is not None:
                melhor_grupo["items"].append(it)
            else:
                restantes.append(it)

        # 2) Agrupa os restantes sem ciclo por sobreposição temporal contínua
        clusters: List[Dict[str, Any]] = []
        for it in restantes:
            if clusters:
                ult = clusters[-1]
                # Sobrepõe o cluster atual se começa estritamente antes do fim máximo
                # (ou na mesma data de início) -> mesmo ciclo produtivo no talhão lógico
                if it["plantio_ef"] < ult["max_colheita"] or it["plantio_ef"] == ult["min_plantio"]:
                    ult["items"].append(it)
                    if it["plantio_ef"] < ult["min_plantio"]:
                        ult["min_plantio"] = it["plantio_ef"]
                    if it["colheita_ef"] > ult["max_colheita"]:
                        ult["max_colheita"] = it["colheita_ef"]
                    continue
            clusters.append({
                "min_plantio": it["plantio_ef"],
                "max_colheita": it["colheita_ef"],
                "items": [it],
            })

        # Converte cada cluster temporal em um ciclo consolidado do talhão lógico
        for idx_cl, cl in enumerate(clusters, start=1):
            first_it = cl["items"][0]
            label_cl = (
                f"Período {idx_cl} (sem ciclo)"
                if len(clusters) > 1
                else "Sem ciclo (consolidado)"
            )
            todos_grupos.append({
                "group_id": f"{t_key}|SEM_CICLO_PERIODO|{idx_cl}|{cl['min_plantio'].isoformat()}",
                "t_key": t_key,
                "pivo_talhao": first_it["_pivo_talhao"],
                "talhao_fisico": first_it["_talhao_fisico"],
                "pivo": first_it["_pivo"],
                "fazenda": first_it["_fazenda"],
                "codigo_fallback": first_it["_codigo_fallback"],
                "plano_safra_id": first_it["_plano_safra_id"],
                "plano_safra_nome": first_it["_plano_safra_nome"],
                "ciclo_id": None,
                "ciclo_agricola": label_cl,
                "ciclo_agricola_cor": "#64748B",
                "sem_ciclo": True,
                "items": cl["items"],
            })

    ciclos_consolidados: List[Dict[str, Any]] = []
    for g in todos_grupos:
        items = g["items"]
        items.sort(key=lambda it: (it["plantio_ef"], it["colheita_ef"], it["cultura_nome"], it["variedade_descricao"]))

        plantio_ciclo = min(it["plantio_ef"] for it in items)
        colheita_ciclo = max(it["colheita_ef"] for it in items)
        origem_plantio = (
            "REAL"
            if any(it["plantio_ef"] == plantio_ciclo and it["origem_plantio"] == "REAL" for it in items)
            else "PREVISTO"
        )
        origem_colheita = (
            "REAL"
            if any(it["colheita_ef"] == colheita_ciclo and it["origem_colheita"] == "REAL" for it in items)
            else "PREVISTO"
        )

        culturas_resumo: List[str] = []
        variedades_resumo: List[str] = []
        parceiros_resumo: List[str] = []
        statuses_unicos: List[str] = []
        status_rep = items[0]["status"]
        status_rep_disp = items[0]["status_display"]
        best_st_rank = -1
        area_soma = 0.0
        planos_detalhe: List[Dict[str, Any]] = []

        for it in items:
            if it["cultura_nome"] and it["cultura_nome"] not in culturas_resumo:
                culturas_resumo.append(it["cultura_nome"])
            if it["variedade_descricao"] and it["variedade_descricao"] not in variedades_resumo:
                variedades_resumo.append(it["variedade_descricao"])
            if it["parceiro_nome"] and it["parceiro_nome"] not in parceiros_resumo:
                parceiros_resumo.append(it["parceiro_nome"])
            if it["status"] and it["status"] not in statuses_unicos:
                statuses_unicos.append(it["status"])
            rank = _STATUS_PRIORIDADE_CICLO.get(it["status"], 0)
            if rank > best_st_rank:
                best_st_rank = rank
                status_rep = it["status"]
                status_rep_disp = it["status_display"]
            area_soma += it["area_planejada_ha"]

            planos_detalhe.append({
                "plano_id": it["plano_id"],
                "id_externo": it["id_externo"],
                "cultura_nome": it["cultura_nome"],
                "variedade_descricao": it["variedade_descricao"],
                "parceiro_nome": it["parceiro_nome"],
                "status": it["status"],
                "status_display": it["status_display"],
                "data_plantio": _fmt_date_iso(it["plantio_ef"]),
                "data_colheita": _fmt_date_iso(it["colheita_ef"]),
                "origem_plantio": it["origem_plantio"],
                "origem_colheita": it["origem_colheita"],
                "dias_plano": it["dias_plano"],
                "area_planejada_ha": it["area_planejada_ha"],
                "eh_menor_plantio": it["plantio_ef"] == plantio_ciclo,
                "eh_maior_colheita": it["colheita_ef"] == colheita_ciclo,
            })

        ciclos_consolidados.append({
            "group_id": g["group_id"],
            "t_key": g["t_key"],
            "pivo_talhao": g["pivo_talhao"],
            "talhao_fisico": g["talhao_fisico"],
            "pivo": g["pivo"],
            "fazenda": g["fazenda"],
            "codigo_fallback": g["codigo_fallback"],
            "plano_safra_id": g["plano_safra_id"],
            "plano_safra_nome": g["plano_safra_nome"],
            "ciclo_id": g["ciclo_id"],
            "ciclo_agricola": g["ciclo_agricola"],
            "ciclo_agricola_cor": g["ciclo_agricola_cor"],
            "sem_ciclo": g["sem_ciclo"],
            "plantio_ef": plantio_ciclo,
            "colheita_ef": colheita_ciclo,
            "origem_plantio": origem_plantio,
            "origem_colheita": origem_colheita,
            "area_planejada_ha": round(area_soma, 2),
            "culturas_resumo": culturas_resumo,
            "variedades_resumo": variedades_resumo,
            "parceiro_nome": ", ".join(parceiros_resumo) if parceiros_resumo else None,
            "status": status_rep,
            "status_display": status_rep_disp,
            "statuses": statuses_unicos,
            "qtd_planos": len(items),
            "id_externo": items[0]["id_externo"] if len(items) == 1 else "",
            "planos_detalhe": planos_detalhe,
        })

    return ciclos_consolidados, planos_invalidos


def _calcular_janela_unica(
    janela: Dict[str, Any],
    planos_ativos: Sequence[Any],
    planos_cancelados: Sequence[Any],
    talhoes_base: Sequence[Any],
    incluir_sem_planejamento: bool,
    ciclos_preconsolidados: Optional[List[Dict[str, Any]]] = None,
    planos_invalidos_pre: Optional[List[Tuple[Any, str, Optional[datetime.date], Optional[str]]]] = None,
) -> Dict[str, Any]:
    """
    Executa o cálculo exato de Ciclo dos Talhões para uma única janela temporal
    [janela.data_inicio, janela.data_fim], consolidando por Ciclo de cada Talhão Lógico
    (menor data de plantio → maior data de colheita).
    """
    w_ini: datetime.date = janela["data_inicio"]
    w_fim: datetime.date = janela["data_fim"]
    dias_janela: int = janela["dias_janela"]
    w_id: str = janela["id"]
    w_nome: str = janela["nome"]
    w_safra_id: Optional[str] = janela.get("safra_id")

    if ciclos_preconsolidados is None or planos_invalidos_pre is None:
        ciclos_consolidados, planos_invalidos = _consolidar_planos_por_ciclo(planos_ativos)
    else:
        ciclos_consolidados = ciclos_preconsolidados
        planos_invalidos = planos_invalidos_pre

    talhoes_map: Dict[str, Dict[str, Any]] = {}
    registros_excluidos: List[Dict[str, Any]] = []
    planos_considerados_count = 0
    ciclos_considerados_count = 0

    def _get_or_init_talhao_bucket(
        key: str,
        pivo_talhao: Any,
        talhao_fisico: Any,
        pivo: Any,
        fazenda: Any,
        codigo_fallback: str,
        data_ref_area: Optional[datetime.date],
    ) -> Dict[str, Any]:
        if key in talhoes_map:
            return talhoes_map[key]

        area_cad, origem_area = _resolver_area_talhao(pivo_talhao, talhao_fisico, pivo, data_ref_area)
        cond_irr, tipo_irr = _resolver_irrigacao_talhao(pivo_talhao, talhao_fisico)
        emp = getattr(fazenda, "empresa", None) if fazenda is not None else None
        emp_id = str(emp.id) if emp is not None else "sem-empresa"
        emp_nome = str(emp.nome) if emp is not None else "Todas Fazendas"

        pt_codigo = (
            getattr(pivo_talhao, "codigo", None)
            or getattr(talhao_fisico, "codigo", None)
            or getattr(pivo, "codigo", None)
            or codigo_fallback
            or "—"
        )
        tf_obj = (
            getattr(pivo_talhao, "pivo_fisico", None)
            if pivo_talhao is not None
            else None
        ) or talhao_fisico
        tf_id = f"TF:{tf_obj.id}" if tf_obj is not None else f"INDIV:{key}"
        tf_codigo = (
            getattr(tf_obj, "codigo", None)
            or pt_codigo
        )

        bucket = {
            "talhao_key": key,
            "safra_id": w_safra_id or w_id,
            "safra_nome": w_nome,
            "janela_inicio": _fmt_date_iso(w_ini),
            "janela_fim": _fmt_date_iso(w_fim),
            "dias_janela": dias_janela,
            "pivo_talhao_id": str(pivo_talhao.id) if pivo_talhao is not None else None,
            "pivo_talhao_codigo": str(pt_codigo),
            "talhao_fisico_id": tf_id,
            "talhao_fisico_codigo": str(tf_codigo),
            "fazenda_id": str(fazenda.id) if fazenda is not None else "sem-fazenda",
            "fazenda_nome": str(fazenda.nome) if fazenda is not None else "Sem fazenda",
            "empresa_id": emp_id,
            "empresa_nome": emp_nome,
            "condicao_irrigacao": cond_irr,
            "tipo_irrigacao": tipo_irr,
            "area_cadastrada_ha": area_cad,
            "origem_area": origem_area,
            "area_cultivada_ha": 0.0,
            "ciclos_count": 0,
            "planos_count": 0,
            "ocioso": True,
            "dias_na_janela_soma": 0,
            "_intervalos": [],
            "_ciclos_agricolas": {},
            "_culturas": [],
            "hectares_ciclo_proporcional": 0.0,
            "hectares_ciclo_colheita": 0.0,
            "_ciclo_prop_raw": 0.0,
            "_ciclo_colh_raw": 0.0,
            "alerta_sem_area_talhao": area_cad <= 0,
            "alerta_area_excedida": False,
            "registros": [],
        }
        talhoes_map[key] = bucket
        return bucket

    def _build_excluded_item(p: Any, motivo: str) -> Dict[str, Any]:
        pt = getattr(p, "pivo_talhao", None)
        tl = getattr(p, "talhao", None)
        pv = getattr(p, "pivo", None)
        fz = getattr(p, "fazenda", None)
        cod_ext = (getattr(p, "codigo_talhao_externo", "") or "").strip()
        cod = (
            getattr(pt, "codigo", None)
            or getattr(tl, "codigo", None)
            or getattr(pv, "codigo", None)
            or cod_ext
            or "—"
        )
        return {
            "plano_id": str(p.id),
            "id_externo": getattr(p, "id_externo", "") or "",
            "safra_id": w_safra_id or w_id,
            "safra_nome": w_nome,
            "plano_safra_nome": getattr(getattr(p, "safra", None), "nome", "") or "",
            "fazenda_id": str(fz.id) if fz is not None else "sem-fazenda",
            "fazenda_nome": getattr(fz, "nome", "") if fz is not None else "Sem fazenda",
            "pivo_talhao_codigo": str(cod),
            "cultura_nome": getattr(getattr(p, "cultura", None), "nome", "") or "",
            "status": getattr(p, "status", "") or "",
            "status_display": p.get_status_display() if hasattr(p, "get_status_display") else str(getattr(p, "status", "")),
            "data_plantio": _fmt_date_iso(_parse_date_safe(getattr(p, "data_plantio_real", None) or getattr(p, "data_plantio", None))),
            "data_colheita": _fmt_date_iso(_parse_date_safe(getattr(p, "data_colheita_real", None) or getattr(p, "data_colheita_prevista", None))),
            "area_planejada_ha": round(float(getattr(p, "area_planejada_ha", 0) or 0), 2),
            "motivo": motivo,
        }

    # 1. Registra planos inválidos (sem datas ou data colheita < plantio) pertinentes à janela
    for p_inv, motivo_inv, plantio_inv, p_safra_id_inv in planos_invalidos:
        if motivo_inv == "Sem data de plantio (prevista ou real)":
            if w_safra_id and p_safra_id_inv == w_safra_id:
                registros_excluidos.append(_build_excluded_item(p_inv, motivo_inv))
        else:
            if (plantio_inv is not None and w_ini <= plantio_inv <= w_fim) or (w_safra_id and p_safra_id_inv == w_safra_id):
                registros_excluidos.append(_build_excluded_item(p_inv, motivo_inv))

    # 1B. Processa ciclos consolidados por Talhão Lógico que cruzam a janela
    for ciclo_grp in ciclos_consolidados:
        plantio_ef: datetime.date = ciclo_grp["plantio_ef"]
        colheita_ef: datetime.date = ciclo_grp["colheita_ef"]

        # Verifica interseção temporal [plantio_ef, colheita_ef] ∩ [w_ini, w_fim]
        if plantio_ef > w_fim or colheita_ef < w_ini:
            continue

        ciclos_considerados_count += 1
        planos_considerados_count += int(ciclo_grp["qtd_planos"])

        bucket = _get_or_init_talhao_bucket(
            key=ciclo_grp["t_key"],
            pivo_talhao=ciclo_grp["pivo_talhao"],
            talhao_fisico=ciclo_grp["talhao_fisico"],
            pivo=ciclo_grp["pivo"],
            fazenda=ciclo_grp["fazenda"],
            codigo_fallback=ciclo_grp["codigo_fallback"],
            data_ref_area=plantio_ef,
        )

        # Cálculos exatos de dias sobre o ciclo consolidado (menor plantio → maior colheita)
        ciclo_total_dias = (colheita_ef - plantio_ef).days
        ciclo_total_inclusivo = ciclo_total_dias + 1
        ini_na_janela = max(plantio_ef, w_ini)
        fim_na_janela = min(colheita_ef, w_fim)
        dias_na_janela = (fim_na_janela - ini_na_janela).days + 1

        fator_temporal_prop = dias_na_janela / ciclo_total_inclusivo
        colheita_na_janela = (w_ini <= colheita_ef <= w_fim)
        fator_temporal_colh = 1.0 if colheita_na_janela else 0.0

        area_plan = round(float(ciclo_grp["area_planejada_ha"] or 0), 2)
        area_cad = float(bucket["area_cadastrada_ha"] or 0)
        alerta_sem_area = area_cad <= 0
        alerta_area_excedida = (area_cad > 0 and area_plan > area_cad)

        # Cálculo puro em dias por ciclo consolidado do talhão lógico (sem fator de área)
        fator_area = 1.0
        ciclo_prop_reg = fator_temporal_prop
        ciclo_colh_reg = fator_temporal_colh
        ha_ciclo_prop_reg = fator_temporal_prop * area_plan
        ha_ciclo_colh_reg = fator_temporal_colh * area_plan

        ciclo_desc = ciclo_grp["ciclo_agricola"]
        ciclo_cor = ciclo_grp["ciclo_agricola_cor"]
        culturas_resumo = ciclo_grp["culturas_resumo"]
        cultura_resumo_str = ", ".join(culturas_resumo) if culturas_resumo else "Sem cultura"
        variedades_resumo = ciclo_grp["variedades_resumo"]

        bucket["ocioso"] = False
        bucket["ciclos_count"] += 1
        bucket["planos_count"] += int(ciclo_grp["qtd_planos"])
        bucket["area_cultivada_ha"] = round(bucket["area_cultivada_ha"] + area_plan, 2)
        bucket["dias_na_janela_soma"] += dias_na_janela
        bucket["_intervalos"].append((ini_na_janela, fim_na_janela))
        bucket["_ciclo_prop_raw"] += ciclo_prop_reg
        bucket["_ciclo_colh_raw"] += ciclo_colh_reg
        bucket["hectares_ciclo_proporcional"] += ha_ciclo_prop_reg
        bucket["hectares_ciclo_colheita"] += ha_ciclo_colh_reg
        if alerta_area_excedida:
            bucket["alerta_area_excedida"] = True
        for c_nome in culturas_resumo:
            if c_nome and c_nome not in bucket["_culturas"]:
                bucket["_culturas"].append(c_nome)
        if ciclo_desc and not ciclo_grp["sem_ciclo"]:
            bucket["_ciclos_agricolas"][ciclo_desc] = ciclo_cor

        bucket["registros"].append({
            "plano_id": ciclo_grp["group_id"],
            "id_externo": ciclo_grp["id_externo"],
            "safra_id": w_safra_id or w_id,
            "safra_nome": w_nome,
            "plano_safra_nome": ciclo_grp["plano_safra_nome"],
            "janela_inicio": _fmt_date_iso(w_ini),
            "janela_fim": _fmt_date_iso(w_fim),
            "fazenda_id": bucket["fazenda_id"],
            "fazenda_nome": bucket["fazenda_nome"],
            "empresa_id": bucket["empresa_id"],
            "empresa_nome": bucket["empresa_nome"],
            "pivo_talhao_codigo": bucket["pivo_talhao_codigo"],
            "talhao_fisico_id": bucket["talhao_fisico_id"],
            "talhao_fisico_codigo": bucket["talhao_fisico_codigo"],
            "ciclo_id": ciclo_grp["ciclo_id"],
            "ciclo_agricola": ciclo_desc,
            "ciclo_agricola_cor": ciclo_cor,
            "sem_ciclo": ciclo_grp["sem_ciclo"],
            "cultura_nome": cultura_resumo_str,
            "culturas_resumo": culturas_resumo,
            "variedade_descricao": ", ".join(variedades_resumo),
            "parceiro_nome": ciclo_grp["parceiro_nome"],
            "status": ciclo_grp["status"],
            "status_display": ciclo_grp["status_display"],
            "statuses": ciclo_grp["statuses"],
            "qtd_planos": ciclo_grp["qtd_planos"],
            "planos_detalhe": ciclo_grp["planos_detalhe"],
            "data_plantio": _fmt_date_iso(plantio_ef),
            "data_colheita": _fmt_date_iso(colheita_ef),
            "origem_plantio": ciclo_grp["origem_plantio"],
            "origem_colheita": ciclo_grp["origem_colheita"],
            "inicio_na_janela": _fmt_date_iso(ini_na_janela),
            "fim_na_janela": _fmt_date_iso(fim_na_janela),
            "ciclo_total_dias": ciclo_total_dias,
            "ciclo_total_inclusivo": ciclo_total_inclusivo,
            "dias_na_janela": dias_na_janela,
            "colheita_na_janela": colheita_na_janela,
            "area_planejada_ha": area_plan,
            "area_talhao_ha": area_cad,
            "origem_area": bucket["origem_area"],
            "fator_area": round(fator_area, 4),
            "fator_temporal_proporcional": round(fator_temporal_prop, 4),
            "ciclo_proporcional": round(ciclo_prop_reg, 2),
            "ciclo_proporcional_exato": round(ciclo_prop_reg, 6),
            "ciclo_colheita": round(ciclo_colh_reg, 2),
            "ciclo_colheita_exato": round(ciclo_colh_reg, 6),
            "hectares_ciclo_proporcional": round(ha_ciclo_prop_reg, 2),
            "hectares_ciclo_colheita": round(ha_ciclo_colh_reg, 2),
            "alerta_area_excedida": alerta_area_excedida,
            "alerta_sem_area_talhao": alerta_sem_area,
            "cruza_safra": (plantio_ef < w_ini) or (colheita_ef > w_fim),
        })

    # 2. Planos desconsiderados por status (cancelados ou status desmarcados no filtro)
    for pc in planos_cancelados:
        p_safra_id = str(pc.safra_id) if getattr(pc, "safra_id", None) else None
        p_ini = _parse_date_safe(getattr(pc, "data_plantio_real", None) or getattr(pc, "data_plantio", None))
        p_fim = _parse_date_safe(getattr(pc, "data_colheita_real", None) or getattr(pc, "data_colheita_prevista", None)) or p_ini
        overlaps = bool(p_ini and p_fim and p_ini <= w_fim and p_fim >= w_ini)
        if overlaps or (w_safra_id and p_safra_id == w_safra_id):
            st_code = getattr(pc, "status", "") or ""
            st_disp = pc.get_status_display() if hasattr(pc, "get_status_display") else st_code
            motivo_st = (
                "Planejamento cancelado (desconsiderado)"
                if st_code == "CANCELADO"
                else f"Status '{st_disp}' desmarcado no filtro"
            )
            registros_excluidos.append(_build_excluded_item(pc, motivo_st))

    # 3. Inclui talhões vigentes na janela sem planejamento (0,00 ciclos), quando habilitado
    if incluir_sem_planejamento:
        ref_meio = w_ini + datetime.timedelta(days=dias_janela // 2)
        for pt in talhoes_base:
            t_key = f"PT:{pt.id}"
            if t_key in talhoes_map:
                continue
            if not talhao_vigente_no_periodo(pt, w_ini, w_fim):
                continue
            _get_or_init_talhao_bucket(
                key=t_key,
                pivo_talhao=pt,
                talhao_fisico=getattr(pt, "pivo_fisico", None),
                pivo=None,
                fazenda=getattr(pt, "fazenda", None),
                codigo_fallback=getattr(pt, "codigo", ""),
                data_ref_area=ref_meio,
            )

    # 4. Finaliza cada talhão da janela
    por_talhao: List[Dict[str, Any]] = []
    for bucket in talhoes_map.values():
        dias_unicos = min(dias_janela, _calcular_dias_unicos(bucket["_intervalos"]))
        periodos_ociosos = _calcular_periodos_ociosos(bucket["_intervalos"], w_ini, w_fim)
        dias_ociosos = sum(g["dias"] for g in periodos_ociosos)
        maior_gap = max(periodos_ociosos, key=lambda g: g["dias"], default=None)
        taxa_ocup = round(min(100.0, (dias_unicos / dias_janela) * 100.0), 1) if dias_janela > 0 else 0.0
        taxa_ocios = round((dias_ociosos / dias_janela) * 100.0, 1) if dias_janela > 0 else 0.0
        ciclo_prop = round(bucket["_ciclo_prop_raw"], 2)
        ciclo_colh = round(bucket["_ciclo_colh_raw"], 2)

        bucket["registros"].sort(key=lambda r: (r["data_plantio"] or "", r["ciclo_agricola"]))

        por_talhao.append({
            "row_id": f"{bucket['talhao_key']}@{w_id}",
            "talhao_key": bucket["talhao_key"],
            "safra_id": bucket["safra_id"],
            "safra_nome": bucket["safra_nome"],
            "janela_inicio": bucket["janela_inicio"],
            "janela_fim": bucket["janela_fim"],
            "dias_janela": dias_janela,
            "pivo_talhao_id": bucket["pivo_talhao_id"],
            "pivo_talhao_codigo": bucket["pivo_talhao_codigo"],
            "talhao_fisico_id": bucket["talhao_fisico_id"],
            "talhao_fisico_codigo": bucket["talhao_fisico_codigo"],
            "fazenda_id": bucket["fazenda_id"],
            "fazenda_nome": bucket["fazenda_nome"],
            "empresa_id": bucket["empresa_id"],
            "empresa_nome": bucket["empresa_nome"],
            "condicao_irrigacao": bucket["condicao_irrigacao"],
            "tipo_irrigacao": bucket["tipo_irrigacao"],
            "area_cadastrada_ha": bucket["area_cadastrada_ha"],
            "origem_area": bucket["origem_area"],
            "area_cultivada_ha": bucket["area_cultivada_ha"],
            "ciclos_count": bucket["ciclos_count"],
            "planos_count": bucket["planos_count"],
            "ocioso": bucket["ocioso"],
            "dias_na_janela_soma": bucket["dias_na_janela_soma"],
            "dias_ocupados_unicos": dias_unicos,
            "dias_ociosos": dias_ociosos,
            "periodos_ociosos": periodos_ociosos,
            "qtd_periodos_ociosos": len(periodos_ociosos),
            "maior_periodo_ocioso_dias": maior_gap["dias"] if maior_gap else 0,
            "maior_periodo_ocioso_inicio": maior_gap["inicio"] if maior_gap else None,
            "maior_periodo_ocioso_fim": maior_gap["fim"] if maior_gap else None,
            "maior_periodo_ocioso_tipo": maior_gap["tipo"] if maior_gap else "",
            "taxa_ocupacao_pct": taxa_ocup,
            "taxa_otimizacao_pct": taxa_ocup,
            "taxa_ociosidade_pct": taxa_ocios,
            "ciclo_proporcional": ciclo_prop,
            "ciclo_colheita": ciclo_colh,
            "hectares_ciclo_proporcional": round(bucket["hectares_ciclo_proporcional"], 2),
            "hectares_ciclo_colheita": round(bucket["hectares_ciclo_colheita"], 2),
            "faixa_proporcional": _classificar_faixa(ciclo_prop),
            "faixa_colheita": _classificar_faixa(ciclo_colh),
            "culturas": bucket["_culturas"],
            "ciclos_agricolas": [
                {"descricao": desc, "cor": cor}
                for desc, cor in bucket["_ciclos_agricolas"].items()
            ],
            "alerta_sem_area_talhao": bucket["alerta_sem_area_talhao"],
            "alerta_area_excedida": bucket["alerta_area_excedida"],
            "registros": bucket["registros"],
        })

    por_talhao.sort(key=lambda r: (r["fazenda_nome"], r["pivo_talhao_codigo"], r["safra_nome"]))

    # 5. Agrega por Talhão Físico, por Fazenda e por Empresa dentro da janela
    fisicos_groups: Dict[str, List[Dict[str, Any]]] = {}
    fazendas_groups: Dict[str, List[Dict[str, Any]]] = {}
    empresas_groups: Dict[str, List[Dict[str, Any]]] = {}
    for row in por_talhao:
        fisicos_groups.setdefault(row["talhao_fisico_id"], []).append(row)
        fazendas_groups.setdefault(row["fazenda_id"], []).append(row)
        empresas_groups.setdefault(row["empresa_id"], []).append(row)

    por_talhao_fisico: List[Dict[str, Any]] = []
    for tf_id, rows in fisicos_groups.items():
        first = rows[0]
        por_talhao_fisico.append(
            _agregar_grupo(
                rows,
                chave_id=tf_id,
                nome=first["talhao_fisico_codigo"],
                extra={
                    "talhao_fisico_id": tf_id,
                    "talhao_fisico_codigo": first["talhao_fisico_codigo"],
                    "fazenda_id": first["fazenda_id"],
                    "fazenda_nome": first["fazenda_nome"],
                    "empresa_id": first["empresa_id"],
                    "empresa_nome": first["empresa_nome"],
                    "condicao_irrigacao": first["condicao_irrigacao"],
                    "tipo_irrigacao": first["tipo_irrigacao"],
                },
            )
        )
    por_talhao_fisico.sort(key=lambda x: (x["fazenda_nome"], x["talhao_fisico_codigo"]))

    por_fazenda: List[Dict[str, Any]] = []
    for f_id, rows in fazendas_groups.items():
        first = rows[0]
        por_fazenda.append(
            _agregar_grupo(
                rows,
                chave_id=f_id,
                nome=first["fazenda_nome"],
                extra={
                    "fazenda_id": f_id,
                    "fazenda_nome": first["fazenda_nome"],
                    "empresa_id": first["empresa_id"],
                    "empresa_nome": first["empresa_nome"],
                    "talhoes_fisicos_count": len({r["talhao_fisico_id"] for r in rows}),
                },
            )
        )
    por_fazenda.sort(key=lambda x: (-x["ciclo_proporcional"], x["nome"]))

    empresas_list: List[Dict[str, Any]] = []
    for e_id, rows in empresas_groups.items():
        first = rows[0]
        f_count = len({r["fazenda_id"] for r in rows})
        empresas_list.append(
            _agregar_grupo(
                rows,
                chave_id=e_id,
                nome=first["empresa_nome"],
                extra={
                    "empresa_id": e_id,
                    "empresa_nome": first["empresa_nome"],
                    "fazendas_count": f_count,
                    "talhoes_fisicos_count": len({r["talhao_fisico_id"] for r in rows}),
                },
            )
        )
    empresas_list.sort(key=lambda x: (-x["ciclo_proporcional"], x["nome"]))

    consolidado = _agregar_grupo(
        por_talhao,
        chave_id="CONSOLIDADO",
        nome="Consolidado Geral (Empresa)",
        extra={
            "fazendas_count": len(por_fazenda),
            "empresas_count": len(empresas_list),
            "talhoes_fisicos_count": len(por_talhao_fisico),
        },
    )

    return {
        "janela": {
            "id": w_id,
            "safra_id": w_safra_id,
            "nome": w_nome,
            "data_inicio": _fmt_date_iso(w_ini),
            "data_fim": _fmt_date_iso(w_fim),
            "dias_janela": dias_janela,
            "selecionada_no_filtro": bool(janela.get("selecionada_no_filtro", False)),
            "origem_datas": janela.get("origem_datas", "CADASTRO_SAFRA"),
        },
        "ciclos_considerados": ciclos_considerados_count,
        "planos_considerados": planos_considerados_count,
        "consolidado": consolidado,
        "empresas": empresas_list,
        "por_fazenda": por_fazenda,
        "por_talhao_fisico": por_talhao_fisico,
        "por_talhao": por_talhao,
        "registros_excluidos": registros_excluidos,
    }


def calcular_ciclo_talhoes(
    planos_ativos: Sequence[Any],
    planos_cancelados: Sequence[Any],
    talhoes_base: Sequence[Any],
    todas_safras: Sequence[Any],
    selected_safra_ids: Sequence[str] = (),
    data_inicio_custom: Optional[datetime.date] = None,
    data_fim_custom: Optional[datetime.date] = None,
    incluir_sem_planejamento: bool = True,
    filtro_cultura_ou_parceiro_ativo: bool = False,
    contexto_filtros: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    """
    Ponto de entrada principal do indicador "Ciclo dos Talhões":
      - Calcula as janelas ativas (filtro atual) nos níveis Empresa, Fazenda e Talhão;
      - Calcula a evolução histórica entre safras nos 3 níveis com deltas vs. safra anterior
        e detalhes completos por safra para auditoria direta de qualquer ponto da série.
    """
    efetivo_incluir_ociosos = bool(incluir_sem_planejamento) and not bool(filtro_cultura_ou_parceiro_ativo)
    motivo_ociosos = (
        "Desativado automaticamente porque há filtro de Cultura ou Parceiro ativo (talhões sem plantio não possuem cultura/parceiro)."
        if (incluir_sem_planejamento and filtro_cultura_ou_parceiro_ativo)
        else (
            "Talhões ativos e vigentes na janela sem planejamento entram com 0,00 ciclo no denominador."
            if efetivo_incluir_ociosos
            else "Considerando apenas talhões com planejamento ativo dentro da janela."
        )
    )

    janelas_ativas, janelas_todas_safras = resolver_janelas_safras(
        todas_safras=todas_safras,
        selected_safra_ids=selected_safra_ids,
        data_inicio_custom=data_inicio_custom,
        data_fim_custom=data_fim_custom,
    )

    # Pré-consolida todos os planos ativos por (Talhão Lógico, Safra do Plano, Ciclo) uma única vez
    # para garantir que ciclos que cruzam duas safras tenham exatamente o mesmo intervalo [min_plantio, max_colheita]
    ciclos_consolidados, planos_invalidos = _consolidar_planos_por_ciclo(planos_ativos)

    # 1. Calcula cada janela ativa do recorte principal
    resultados_ativos = [
        _calcular_janela_unica(
            janela=w,
            planos_ativos=planos_ativos,
            planos_cancelados=planos_cancelados,
            talhoes_base=talhoes_base,
            incluir_sem_planejamento=efetivo_incluir_ociosos,
            ciclos_preconsolidados=ciclos_consolidados,
            planos_invalidos_pre=planos_invalidos,
        )
        for w in janelas_ativas
    ]

    # 2. Consolida janelas ativas (quando 1 janela, preserva exatamente os resultados;
    #    quando 2+ janelas, mantém cada par Talhão × Safra e consolida Empresa/Fazenda)
    todos_talhoes_ativos: List[Dict[str, Any]] = []
    todos_excluidos_ativos: List[Dict[str, Any]] = []
    seen_excl = set()
    for res in resultados_ativos:
        todos_talhoes_ativos.extend(res["por_talhao"])
        for ex in res["registros_excluidos"]:
            ek = (ex["plano_id"], ex["safra_id"], ex["motivo"])
            if ek not in seen_excl:
                seen_excl.add(ek)
                todos_excluidos_ativos.append(ex)

    # Re-agrega Talhão Físico, Fazenda e Empresa sobre `todos_talhoes_ativos`
    fis_map: Dict[str, List[Dict[str, Any]]] = {}
    faz_map: Dict[str, List[Dict[str, Any]]] = {}
    emp_map: Dict[str, List[Dict[str, Any]]] = {}
    for row in todos_talhoes_ativos:
        fis_map.setdefault(row["talhao_fisico_id"], []).append(row)
        faz_map.setdefault(row["fazenda_id"], []).append(row)
        emp_map.setdefault(row["empresa_id"], []).append(row)

    por_talhao_fisico = []
    for tf_id, rows in fis_map.items():
        first = rows[0]
        por_talhao_fisico.append(
            _agregar_grupo(
                rows,
                chave_id=tf_id,
                nome=first["talhao_fisico_codigo"],
                extra={
                    "talhao_fisico_id": tf_id,
                    "talhao_fisico_codigo": first["talhao_fisico_codigo"],
                    "fazenda_id": first["fazenda_id"],
                    "fazenda_nome": first["fazenda_nome"],
                    "empresa_id": first["empresa_id"],
                    "empresa_nome": first["empresa_nome"],
                    "condicao_irrigacao": first["condicao_irrigacao"],
                    "tipo_irrigacao": first["tipo_irrigacao"],
                },
            )
        )
    por_talhao_fisico.sort(key=lambda x: (x["fazenda_nome"], x["talhao_fisico_codigo"]))

    por_fazenda = []
    for f_id, rows in faz_map.items():
        first = rows[0]
        por_fazenda.append(
            _agregar_grupo(
                rows,
                chave_id=f_id,
                nome=first["fazenda_nome"],
                extra={
                    "fazenda_id": f_id,
                    "fazenda_nome": first["fazenda_nome"],
                    "empresa_id": first["empresa_id"],
                    "empresa_nome": first["empresa_nome"],
                    "talhoes_fisicos_count": len({r["talhao_fisico_id"] for r in rows}),
                },
            )
        )
    por_fazenda.sort(key=lambda x: (-x["ciclo_proporcional"], x["nome"]))

    empresas = []
    for e_id, rows in emp_map.items():
        first = rows[0]
        empresas.append(
            _agregar_grupo(
                rows,
                chave_id=e_id,
                nome=first["empresa_nome"],
                extra={
                    "empresa_id": e_id,
                    "empresa_nome": first["empresa_nome"],
                    "fazendas_count": len({r["fazenda_id"] for r in rows}),
                    "talhoes_fisicos_count": len({r["talhao_fisico_id"] for r in rows}),
                },
            )
        )
    empresas.sort(key=lambda x: (-x["ciclo_proporcional"], x["nome"]))

    consolidado = _agregar_grupo(
        todos_talhoes_ativos,
        chave_id="CONSOLIDADO",
        nome="Consolidado Geral (Empresa)",
        extra={
            "fazendas_count": len(por_fazenda),
            "empresas_count": len(empresas),
            "talhoes_fisicos_count": len(por_talhao_fisico),
        },
    )

    # 3. Evolução entre Safras (série cronológica completa nos 3 níveis)
    selected_set = {str(s) for s in selected_safra_ids if s}
    if len(selected_set) >= 2:
        candidatas_evolucao = [w for w in janelas_todas_safras if w["id"] in selected_set]
    else:
        candidatas_evolucao = list(janelas_todas_safras)

    # Reaproveita resultados já calculados para evitar trabalho duplicado
    cache_janelas: Dict[str, Dict[str, Any]] = {
        res["janela"]["id"]: res for res in resultados_ativos
    }
    resultados_evolucao: List[Dict[str, Any]] = []
    for w in candidatas_evolucao:
        if w["id"] in cache_janelas:
            res_w = cache_janelas[w["id"]]
        else:
            res_w = _calcular_janela_unica(
                janela=w,
                planos_ativos=planos_ativos,
                planos_cancelados=planos_cancelados,
                talhoes_base=talhoes_base,
                incluir_sem_planejamento=efetivo_incluir_ociosos,
                ciclos_preconsolidados=ciclos_consolidados,
                planos_invalidos_pre=planos_invalidos,
            )
        # Mantém na série histórica toda safra selecionada no filtro OU que possua algum plano na janela
        if w["selecionada_no_filtro"] or res_w["planos_considerados"] > 0:
            resultados_evolucao.append(res_w)

    # Limita a no máximo 10 safras mais recentes na série histórica para manter o payload leve
    if len(resultados_evolucao) > 10:
        resultados_evolucao = resultados_evolucao[-10:]

    safras_evolucao_meta = [r["janela"] for r in resultados_evolucao]

    # Série Consolidada da Empresa (com delta vs. safra anterior)
    serie_empresa_consolidado: List[Dict[str, Any]] = []
    prev_prop: Optional[float] = None
    prev_colh: Optional[float] = None
    for res_w in resultados_evolucao:
        c = res_w["consolidado"]
        jw = res_w["janela"]
        delta_prop = round(c["ciclo_proporcional"] - prev_prop, 2) if prev_prop is not None else None
        delta_colh = round(c["ciclo_colheita"] - prev_colh, 2) if prev_colh is not None else None
        delta_prop_pct = (
            round(((c["ciclo_proporcional"] - prev_prop) / prev_prop) * 100.0, 1)
            if (prev_prop is not None and prev_prop > 0)
            else None
        )
        delta_colh_pct = (
            round(((c["ciclo_colheita"] - prev_colh) / prev_colh) * 100.0, 1)
            if (prev_colh is not None and prev_colh > 0)
            else None
        )
        serie_empresa_consolidado.append({
            "safra_id": jw["id"],
            "safra_nome": jw["nome"],
            "data_inicio": jw["data_inicio"],
            "data_fim": jw["data_fim"],
            "dias_janela": jw["dias_janela"],
            "selecionada_no_filtro": jw["selecionada_no_filtro"],
            "ciclo_proporcional": c["ciclo_proporcional"],
            "ciclo_colheita": c["ciclo_colheita"],
            "taxa_ocupacao_pct": c["taxa_ocupacao_pct"],
            "taxa_otimizacao_pct": c["taxa_otimizacao_pct"],
            "taxa_ociosidade_pct": c["taxa_ociosidade_pct"],
            "area_cadastrada_ha": c["area_cadastrada_ha"],
            "area_cultivada_ha": c["area_cultivada_ha"],
            "total_talhoes": c["total_talhoes"],
            "talhoes_com_cultivo": c["talhoes_com_cultivo"],
            "total_planos": c["total_planos"],
            "delta_proporcional": delta_prop,
            "delta_proporcional_pct": delta_prop_pct,
            "delta_colheita": delta_colh,
            "delta_colheita_pct": delta_colh_pct,
        })
        prev_prop = c["ciclo_proporcional"]
        prev_colh = c["ciclo_colheita"]

    # Matriz Empresa × Safras
    emp_evol_map: Dict[str, Dict[str, Any]] = {}
    for res_w in resultados_evolucao:
        s_id = res_w["janela"]["id"]
        for e in res_w["empresas"]:
            entry = emp_evol_map.setdefault(
                e["empresa_id"],
                {
                    "empresa_id": e["empresa_id"],
                    "empresa_nome": e["empresa_nome"],
                    "por_safra": {},
                },
            )
            entry["por_safra"][s_id] = {
                "ciclo_proporcional": e["ciclo_proporcional"],
                "ciclo_colheita": e["ciclo_colheita"],
                "taxa_ocupacao_pct": e["taxa_ocupacao_pct"],
                "taxa_otimizacao_pct": e["taxa_otimizacao_pct"],
                "area_cadastrada_ha": e["area_cadastrada_ha"],
                "total_talhoes": e["total_talhoes"],
                "total_planos": e["total_planos"],
            }

    def _finalize_evolution_matrix(
        raw_map: Dict[str, Dict[str, Any]],
        sort_key_fn,
    ) -> List[Dict[str, Any]]:
        ordered_ids = [s["id"] for s in safras_evolucao_meta]
        out = []
        for item in raw_map.values():
            ps = item["por_safra"]
            props = [ps[sid]["ciclo_proporcional"] for sid in ordered_ids if sid in ps]
            colhs = [ps[sid]["ciclo_colheita"] for sid in ordered_ids if sid in ps]
            # Delta entre as duas últimas safras em que o item aparece
            delta_prop = round(props[-1] - props[-2], 2) if len(props) >= 2 else None
            delta_colh = round(colhs[-1] - colhs[-2], 2) if len(colhs) >= 2 else None
            item["media_proporcional"] = round(sum(props) / len(props), 2) if props else 0.0
            item["media_colheita"] = round(sum(colhs) / len(colhs), 2) if colhs else 0.0
            item["delta_proporcional"] = delta_prop
            item["delta_colheita"] = delta_colh
            out.append(item)
        out.sort(key=sort_key_fn)
        return out

    evol_empresas = _finalize_evolution_matrix(emp_evol_map, lambda x: (-x["media_proporcional"], x["empresa_nome"]))

    # Matriz Fazenda × Safras
    faz_evol_map: Dict[str, Dict[str, Any]] = {}
    for res_w in resultados_evolucao:
        s_id = res_w["janela"]["id"]
        for f in res_w["por_fazenda"]:
            entry = faz_evol_map.setdefault(
                f["fazenda_id"],
                {
                    "fazenda_id": f["fazenda_id"],
                    "fazenda_nome": f["fazenda_nome"],
                    "empresa_id": f["empresa_id"],
                    "empresa_nome": f["empresa_nome"],
                    "por_safra": {},
                },
            )
            entry["por_safra"][s_id] = {
                "ciclo_proporcional": f["ciclo_proporcional"],
                "ciclo_colheita": f["ciclo_colheita"],
                "taxa_ocupacao_pct": f["taxa_ocupacao_pct"],
                "taxa_otimizacao_pct": f["taxa_otimizacao_pct"],
                "area_cadastrada_ha": f["area_cadastrada_ha"],
                "total_talhoes": f["total_talhoes"],
                "total_planos": f["total_planos"],
            }
    evol_fazendas = _finalize_evolution_matrix(faz_evol_map, lambda x: (-x["media_proporcional"], x["fazenda_nome"]))

    # Matriz Talhão Físico × Safras
    fis_evol_map: Dict[str, Dict[str, Any]] = {}
    for res_w in resultados_evolucao:
        s_id = res_w["janela"]["id"]
        for tf in res_w["por_talhao_fisico"]:
            entry = fis_evol_map.setdefault(
                tf["talhao_fisico_id"],
                {
                    "talhao_fisico_id": tf["talhao_fisico_id"],
                    "talhao_fisico_codigo": tf["talhao_fisico_codigo"],
                    "fazenda_id": tf["fazenda_id"],
                    "fazenda_nome": tf["fazenda_nome"],
                    "empresa_id": tf["empresa_id"],
                    "empresa_nome": tf["empresa_nome"],
                    "condicao_irrigacao": tf["condicao_irrigacao"],
                    "tipo_irrigacao": tf["tipo_irrigacao"],
                    "por_safra": {},
                },
            )
            entry["por_safra"][s_id] = {
                "ciclo_proporcional": tf["ciclo_proporcional"],
                "ciclo_colheita": tf["ciclo_colheita"],
                "taxa_ocupacao_pct": tf["taxa_ocupacao_pct"],
                "taxa_otimizacao_pct": tf["taxa_otimizacao_pct"],
                "area_cadastrada_ha": tf["area_cadastrada_ha"],
                "total_talhoes": tf["total_talhoes"],
                "total_planos": tf["total_planos"],
            }
    evol_talhoes_fisicos = _finalize_evolution_matrix(
        fis_evol_map,
        lambda x: (x["fazenda_nome"], x["talhao_fisico_codigo"]),
    )

    # Matriz Talhão Lógico × Safras
    tal_evol_map: Dict[str, Dict[str, Any]] = {}
    for res_w in resultados_evolucao:
        s_id = res_w["janela"]["id"]
        for t in res_w["por_talhao"]:
            entry = tal_evol_map.setdefault(
                t["talhao_key"],
                {
                    "talhao_key": t["talhao_key"],
                    "pivo_talhao_id": t["pivo_talhao_id"],
                    "pivo_talhao_codigo": t["pivo_talhao_codigo"],
                    "talhao_fisico_id": t["talhao_fisico_id"],
                    "talhao_fisico_codigo": t["talhao_fisico_codigo"],
                    "fazenda_id": t["fazenda_id"],
                    "fazenda_nome": t["fazenda_nome"],
                    "empresa_id": t["empresa_id"],
                    "empresa_nome": t["empresa_nome"],
                    "condicao_irrigacao": t["condicao_irrigacao"],
                    "tipo_irrigacao": t["tipo_irrigacao"],
                    "por_safra": {},
                },
            )
            entry["por_safra"][s_id] = {
                "row_id": t["row_id"],
                "ciclo_proporcional": t["ciclo_proporcional"],
                "ciclo_colheita": t["ciclo_colheita"],
                "taxa_ocupacao_pct": t["taxa_ocupacao_pct"],
                "taxa_otimizacao_pct": t["taxa_otimizacao_pct"],
                "dias_ocupados_unicos": t["dias_ocupados_unicos"],
                "dias_ociosos": t["dias_ociosos"],
                "dias_janela": t["dias_janela"],
                "area_cadastrada_ha": t["area_cadastrada_ha"],
                "planos_count": t["planos_count"],
                "ocioso": t["ocioso"],
                "culturas": t["culturas"],
            }
    evol_talhoes = _finalize_evolution_matrix(
        tal_evol_map,
        lambda x: (x["fazenda_nome"], x["pivo_talhao_codigo"]),
    )

    # Detalhes completos por safra para auditoria instantânea ao clicar em qualquer safra da evolução
    detalhes_por_safra: Dict[str, Dict[str, Any]] = {}
    for res_w in resultados_evolucao:
        s_id = res_w["janela"]["id"]
        detalhes_por_safra[s_id] = {
            "janela": res_w["janela"],
            "consolidado": res_w["consolidado"],
            "empresas": res_w["empresas"],
            "por_fazenda": res_w["por_fazenda"],
            "por_talhao_fisico": res_w["por_talhao_fisico"],
            "por_talhao": res_w["por_talhao"],
            "registros_excluidos": res_w["registros_excluidos"],
        }

    return {
        "contexto": {
            "incluir_sem_planejamento_solicitado": bool(incluir_sem_planejamento),
            "incluir_sem_planejamento_efetivo": efetivo_incluir_ociosos,
            "motivo_base_talhoes": motivo_ociosos,
            "janelas_ativas": [r["janela"] for r in resultados_ativos],
            "multiplas_safras_ativas": len(resultados_ativos) > 1,
            "total_ciclos_considerados": sum(r.get("ciclos_considerados", 0) for r in resultados_ativos),
            "total_planos_considerados": sum(r["planos_considerados"] for r in resultados_ativos),
            "total_registros_excluidos": len(todos_excluidos_ativos),
            "filtros": contexto_filtros or {},
        },
        "resumo_empresa": {
            "consolidado": consolidado,
            "empresas": empresas,
        },
        "por_fazenda": por_fazenda,
        "por_talhao_fisico": por_talhao_fisico,
        "por_talhao": todos_talhoes_ativos,
        "registros_excluidos": todos_excluidos_ativos,
        "evolucao_safras": {
            "safras": safras_evolucao_meta,
            "consolidado": serie_empresa_consolidado,
            "empresas": evol_empresas,
            "por_fazenda": evol_fazendas,
            "por_talhao_fisico": evol_talhoes_fisicos,
            "por_talhao": evol_talhoes,
            "detalhes_por_safra": detalhes_por_safra,
        },
    }
