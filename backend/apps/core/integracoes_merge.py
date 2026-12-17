"""
Motor Unificado de Inclusão, Correspondência e Merge (Alteração) para todas as Integrações API.

Suporta todas as 8 entidades configuráveis em `ConfiguracaoIntegracaoAPI`:
- fazendas (Fazenda)
- talhoes_fisicos (Talhao)
- talhoes (PivoTalhao)
- safras (Safra)
- culturas (Cultura)
- variedades (Variedade)
- parceiros (Parceiro)
- planejamento (PlanoOperacional)

Funcionalidades:
1. Configuração por API em `ParametroSistema` (zero migrações):
   - `modo_sem_equivalencia`: "INCLUIR_DIRETO" | "FLUXO_CONFIRMACAO"
   - `campos_correspondencia`: campos usados para localizar registros equivalentes/similares
   - `campos_alteracao_permitidos`: campos que podem ser atualizados no Merge
2. Análise inteligente de correspondência (EXATO / SUGERIDO / SEM_MATCH), permitindo
   vincular cadastros manuais (sem `id_externo`) a registros vindos da API.
3. Aplicação transacional (INCLUIR / MERGE / DESCARTAR) com:
   - Bloqueio rígido de campos não permitidos na API;
   - Respeito às permissões granulares do Planejamento para usuários não-admin;
   - Validação de Justificativa Obrigatória (HTTP 428) EXCLUSIVAMENTE para campos
     alterados no fluxo de Merge/Atualização que estejam configurados no Log de Alterações.
"""

import datetime
import json
import re
import unicodedata
from typing import Any, Dict, List, Optional, Set, Tuple

from django.db import transaction
from django.utils import timezone

from .audit import (
    calcular_alteracoes,
    capturar_estado_instancia,
    obter_identificador_entidade,
    registrar_log,
    validar_justificativa_alteracao,
)
from .integracoes import (
    ESQUEMAS_ENTIDADES_INTEGRACAO,
    _normalizar_condicao_irrigacao,
    _normalizar_data_integracao,
    _normalizar_float_integracao,
    _normalizar_int_positivo_integracao,
    _normalizar_tipo_irrigacao,
    _normalizar_tipo_operacao,
    aplicar_troca_id_externo_segura,
    executar_importacao_itens,
    obter_itens_mapeados_integracao,
)
from .models import ParametroSistema
from .permissions import is_user_admin

MERGE_CONFIG_PARAM_KEY = "integracoes_api_merge_config"

MODO_INCLUIR_DIRETO = "INCLUIR_DIRETO"
MODO_FLUXO_CONFIRMACAO = "FLUXO_CONFIRMACAO"
MODOS_VALIDOS = {MODO_INCLUIR_DIRETO, MODO_FLUXO_CONFIRMACAO}

STATUS_PLANO_LABELS: Dict[str, str] = {
    "RASCUNHO": "Rascunho",
    "PLANEJADO": "Planejado",
    "FINALIZADO": "Plantado",
    "COLHIDO": "Colhido",
    "CANCELADO": "Cancelado",
}

STATUS_PLANO_OPCOES: List[Dict[str, str]] = [
    {"valor": k, "rotulo": v} for k, v in STATUS_PLANO_LABELS.items()
]

REGRA_APLICAR_EM_VALIDOS = {"MERGE", "INCLUSAO", "AMBOS"}
REGRA_OPERADORES_VALIDOS = {
    "PREENCHIDO",
    "VAZIO",
    "IGUAL",
    "DIFERENTE",
    "MENOR",
    "MENOR_IGUAL",
    "MAIOR",
    "MAIOR_IGUAL",
    "CONTEM",
}
REGRA_VALOR_TIPOS_VALIDOS = {"FIXO", "HOJE", "CAMPO"}

REGRA_OPERADOR_ROTULOS: Dict[str, str] = {
    "PREENCHIDO": "está preenchido",
    "VAZIO": "está vazio",
    "IGUAL": "=",
    "DIFERENTE": "≠",
    "MENOR": "<",
    "MENOR_IGUAL": "≤",
    "MAIOR": ">",
    "MAIOR_IGUAL": "≥",
    "CONTEM": "contém",
}

CAMPO_MERGE_PARA_DADOS_API: Dict[str, Dict[str, str]] = {
    "fazendas": {"filial": "filial", "nome": "nome"},
    "talhoes_fisicos": {
        "codigo": "codigo",
        "descricao": "descricao",
        "area_ha": "area_ha",
        "fazenda": "fazenda_id_externo",
        "condicao_irrigacao": "condicao_irrigacao",
        "tipo_irrigacao": "tipo_irrigacao",
    },
    "talhoes": {
        "codigo": "codigo",
        "descricao": "descricao",
        "area_ha": "area_ha",
        "pivo_fisico": "id_externo_fisico",
        "fazenda": "fazenda_id_externo",
        "condicao_irrigacao": "condicao_irrigacao",
        "tipo_irrigacao": "tipo_irrigacao",
    },
    "safras": {
        "nome": "nome",
        "descricao": "descricao",
        "data_inicio": "data_inicio",
        "data_fim": "data_fim",
    },
    "culturas": {
        "descricao": "descricao",
        "descricao_abreviada": "descricao_abreviada",
        "dias_ciclo": "dias_ciclo",
    },
    "variedades": {
        "descricao": "descricao",
        "cultura": "cultura_id_externo",
        "dias_ciclo": "dias_ciclo",
    },
    "parceiros": {
        "nome": "nome",
        "cpf_cnpj": "cpf_cnpj",
        "descricao": "descricao",
    },
    "grupos_produto": {
        "codigo": "codigo",
        "descricao": "descricao",
    },
    "produtos": {
        "codigo": "codigo",
        "descricao": "descricao",
        "grupo_produto": "grupo_produto_id_externo",
    },
    "operacoes": {
        "codigo": "codigo",
        "descricao": "descricao",
        "tipo": "tipo",
    },
    "planejamento": {
        "safra": "safra_id_externo",
        "ciclo": "ciclo_numero",
        "cultura": "cultura_id_externo",
        "variedade": "variedade_id_externo",
        "parceiro": "parceiro_id_externo",
        "pivo_talhao": "pivo_talhao_codigo",
        "data_plantio": "data_plantio",
        "data_colheita_prevista": "data_colheita_prevista",
        "data_plantio_real": "data_plantio_real",
        "data_colheita_real": "data_colheita_real",
        "area_planejada_ha": "area_planejada_ha",
        "status": "status",
        "observacoes": "observacoes",
    },
}

MERGE_ENTIDADES_CATALOGO: Dict[str, Dict[str, Any]] = {
    "fazendas": {
        "tabela_auditoria": "Fazenda",
        "campos_correspondencia": [
            {"campo": "filial", "rotulo": "Código da Fazenda (6 dígitos)", "padrao": True},
            {"campo": "nome", "rotulo": "Nome da Fazenda", "padrao": True},
        ],
        "campos_alteracao": [
            {"campo": "filial", "rotulo": "Código da Fazenda (6 dígitos)", "padrao": True, "tipo": "text"},
            {"campo": "nome", "rotulo": "Nome da Fazenda", "padrao": True, "tipo": "text"},
        ],
    },
    "talhoes_fisicos": {
        "tabela_auditoria": "Talhao",
        "campos_correspondencia": [
            {"campo": "fazenda", "rotulo": "Fazenda", "padrao": True},
            {"campo": "codigo", "rotulo": "Código do Talhão Físico", "padrao": True},
            {"campo": "descricao", "rotulo": "Descrição / Nome", "padrao": False},
        ],
        "campos_alteracao": [
            {"campo": "codigo", "rotulo": "Código do Talhão Físico", "padrao": False, "tipo": "text"},
            {"campo": "descricao", "rotulo": "Descrição / Nome", "padrao": True, "tipo": "text"},
            {"campo": "area_ha", "rotulo": "Área Produtiva (ha)", "padrao": True, "tipo": "number"},
            {"campo": "fazenda", "rotulo": "Fazenda", "padrao": False, "tipo": "text"},
            {
                "campo": "condicao_irrigacao",
                "rotulo": "Condição de Irrigação",
                "padrao": True,
                "tipo": "text",
                "opcoes": [
                    {"valor": "SEQUEIRO", "rotulo": "Sequeiro"},
                    {"valor": "IRRIGADO", "rotulo": "Irrigado"},
                ],
            },
            {
                "campo": "tipo_irrigacao",
                "rotulo": "Tipo de Irrigação",
                "padrao": True,
                "tipo": "text",
                "opcoes": [
                    {"valor": "PIVO", "rotulo": "Pivô"},
                    {"valor": "GOTEJAMENTO", "rotulo": "Gotejamento"},
                ],
            },
        ],
    },
    "talhoes": {
        "tabela_auditoria": "PivoTalhao",
        "campos_correspondencia": [
            {"campo": "fazenda", "rotulo": "Fazenda", "padrao": True},
            {"campo": "pivo_fisico", "rotulo": "Talhão Físico Pai", "padrao": True},
            {"campo": "codigo", "rotulo": "Código do Talhão", "padrao": True},
            {"campo": "descricao", "rotulo": "Descrição", "padrao": False},
        ],
        "campos_alteracao": [
            {"campo": "codigo", "rotulo": "Código do Talhão", "padrao": False, "tipo": "text"},
            {"campo": "descricao", "rotulo": "Descrição", "padrao": True, "tipo": "text"},
            {"campo": "area_ha", "rotulo": "Área (ha)", "padrao": True, "tipo": "number"},
            {"campo": "pivo_fisico", "rotulo": "Talhão Físico Pai", "padrao": False, "tipo": "text"},
            {"campo": "fazenda", "rotulo": "Fazenda", "padrao": False, "tipo": "text"},
            {
                "campo": "condicao_irrigacao",
                "rotulo": "Condição de Irrigação",
                "padrao": True,
                "tipo": "text",
                "opcoes": [
                    {"valor": "SEQUEIRO", "rotulo": "Sequeiro"},
                    {"valor": "IRRIGADO", "rotulo": "Irrigado"},
                ],
            },
            {
                "campo": "tipo_irrigacao",
                "rotulo": "Tipo de Irrigação",
                "padrao": True,
                "tipo": "text",
                "opcoes": [
                    {"valor": "PIVO", "rotulo": "Pivô"},
                    {"valor": "GOTEJAMENTO", "rotulo": "Gotejamento"},
                ],
            },
        ],
    },
    "safras": {
        "tabela_auditoria": "Safra",
        "campos_correspondencia": [
            {"campo": "nome", "rotulo": "Safra (AA/AA)", "padrao": True},
            {"campo": "descricao", "rotulo": "Descrição da Safra", "padrao": False},
            {"campo": "data_inicio", "rotulo": "Data de Início", "padrao": False},
        ],
        "campos_alteracao": [
            {"campo": "nome", "rotulo": "Safra (AA/AA)", "padrao": False, "tipo": "text"},
            {"campo": "descricao", "rotulo": "Descrição da Safra", "padrao": True, "tipo": "text"},
            {"campo": "data_inicio", "rotulo": "Data de Início", "padrao": True, "tipo": "date"},
            {"campo": "data_fim", "rotulo": "Data de Término", "padrao": True, "tipo": "date"},
        ],
    },
    "culturas": {
        "tabela_auditoria": "Cultura",
        "campos_correspondencia": [
            {"campo": "descricao", "rotulo": "Descrição Completa", "padrao": True},
            {"campo": "descricao_abreviada", "rotulo": "Descrição Abreviada", "padrao": True},
        ],
        "campos_alteracao": [
            {"campo": "descricao", "rotulo": "Descrição Completa", "padrao": True, "tipo": "text"},
            {"campo": "descricao_abreviada", "rotulo": "Descrição Abreviada", "padrao": True, "tipo": "text"},
            {"campo": "dias_ciclo", "rotulo": "Dias de Ciclo", "padrao": True, "tipo": "number"},
        ],
    },
    "variedades": {
        "tabela_auditoria": "Variedade",
        "campos_correspondencia": [
            {"campo": "descricao", "rotulo": "Descrição da Variedade", "padrao": True},
            {"campo": "cultura", "rotulo": "Cultura", "padrao": True},
        ],
        "campos_alteracao": [
            {"campo": "descricao", "rotulo": "Descrição da Variedade", "padrao": True, "tipo": "text"},
            {"campo": "cultura", "rotulo": "Cultura", "padrao": False, "tipo": "text"},
            {"campo": "dias_ciclo", "rotulo": "Dias de Ciclo", "padrao": True, "tipo": "number"},
        ],
    },
    "parceiros": {
        "tabela_auditoria": "Parceiro",
        "campos_correspondencia": [
            {"campo": "cpf_cnpj", "rotulo": "CPF / CNPJ", "padrao": True},
            {"campo": "nome", "rotulo": "Nome / Razão Social", "padrao": True},
        ],
        "campos_alteracao": [
            {"campo": "nome", "rotulo": "Nome / Razão Social", "padrao": True, "tipo": "text"},
            {"campo": "cpf_cnpj", "rotulo": "CPF / CNPJ", "padrao": True, "tipo": "text"},
            {"campo": "descricao", "rotulo": "Descrição / Observações", "padrao": True, "tipo": "text"},
        ],
    },
    "grupos_produto": {
        "tabela_auditoria": "GrupoProduto",
        "campos_correspondencia": [
            {"campo": "codigo", "rotulo": "Código", "padrao": True},
            {"campo": "descricao", "rotulo": "Descrição", "padrao": True},
        ],
        "campos_alteracao": [
            {"campo": "codigo", "rotulo": "Código", "padrao": False, "tipo": "text"},
            {"campo": "descricao", "rotulo": "Descrição", "padrao": True, "tipo": "text"},
        ],
    },
    "produtos": {
        "tabela_auditoria": "Produto",
        "campos_correspondencia": [
            {"campo": "codigo", "rotulo": "Código", "padrao": True},
            {"campo": "descricao", "rotulo": "Descrição", "padrao": True},
            {"campo": "grupo_produto", "rotulo": "Grupo de Produto", "padrao": False},
        ],
        "campos_alteracao": [
            {"campo": "codigo", "rotulo": "Código", "padrao": False, "tipo": "text"},
            {"campo": "descricao", "rotulo": "Descrição", "padrao": True, "tipo": "text"},
            {"campo": "grupo_produto", "rotulo": "Grupo de Produto", "padrao": True, "tipo": "text"},
        ],
    },
    "operacoes": {
        "tabela_auditoria": "Operacao",
        "campos_correspondencia": [
            {"campo": "codigo", "rotulo": "Código", "padrao": True},
            {"campo": "descricao", "rotulo": "Descrição", "padrao": True},
        ],
        "campos_alteracao": [
            {"campo": "codigo", "rotulo": "Código", "padrao": False, "tipo": "text"},
            {"campo": "descricao", "rotulo": "Descrição", "padrao": True, "tipo": "text"},
            {
                "campo": "tipo",
                "rotulo": "Tipo de Operação",
                "padrao": True,
                "tipo": "text",
                "opcoes": [
                    {"valor": "MANUAL", "rotulo": "Manual"},
                    {"valor": "MECANIZADO", "rotulo": "Mecanizado"},
                    {"valor": "SEMI_MECANIZADA", "rotulo": "Semi-mecanizada"},
                ],
            },
        ],
    },
    "planejamento": {
        "tabela_auditoria": "PlanoOperacional",
        "campos_correspondencia": [
            {"campo": "fazenda", "rotulo": "Fazenda", "padrao": True},
            {"campo": "talhao", "rotulo": "Talhão Físico (Pivô)", "padrao": True},
            {"campo": "pivo_talhao", "rotulo": "Subdivisão / Talhão", "padrao": True},
            {"campo": "safra", "rotulo": "Safra", "padrao": True},
            {"campo": "cultura", "rotulo": "Cultura", "padrao": True},
            {"campo": "variedade", "rotulo": "Variedade", "padrao": False},
            {"campo": "data_plantio", "rotulo": "Data de Plantio Prevista", "padrao": True},
        ],
        "campos_alteracao": [
            {"campo": "safra", "rotulo": "Safra", "padrao": False, "tipo": "text"},
            {"campo": "ciclo", "rotulo": "Ciclo de Produção", "padrao": True, "tipo": "text"},
            {"campo": "cultura", "rotulo": "Cultura", "padrao": False, "tipo": "text"},
            {"campo": "variedade", "rotulo": "Variedade", "padrao": True, "tipo": "text"},
            {"campo": "parceiro", "rotulo": "Parceiro", "padrao": True, "tipo": "text"},
            {"campo": "pivo_talhao", "rotulo": "Subdivisão / Talhão", "padrao": False, "tipo": "text"},
            {"campo": "data_plantio", "rotulo": "Data de Plantio Prevista", "padrao": True, "tipo": "date"},
            {"campo": "data_colheita_prevista", "rotulo": "Previsão de Colheita", "padrao": True, "tipo": "date"},
            {"campo": "data_plantio_real", "rotulo": "Data de Plantio Real", "padrao": True, "tipo": "date"},
            {"campo": "data_colheita_real", "rotulo": "Data de Colheita Real", "padrao": True, "tipo": "date"},
            {"campo": "area_planejada_ha", "rotulo": "Área Planejada (ha)", "padrao": False, "tipo": "number"},
            {
                "campo": "status",
                "rotulo": "Status do Plano",
                "padrao": True,
                "tipo": "status",
                "opcoes": STATUS_PLANO_OPCOES,
            },
            {"campo": "observacoes", "rotulo": "Observações", "padrao": True, "tipo": "text"},
        ],
    },
}


# -----------------------------------------------------------------------------
# CONFIGURAÇÃO POR ENTIDADE (ParametroSistema JSON)
# -----------------------------------------------------------------------------
def _default_merge_config_entidade(entidade: str) -> Dict[str, Any]:
    meta = MERGE_ENTIDADES_CATALOGO.get(entidade) or {}
    corr_default = [c["campo"] for c in meta.get("campos_correspondencia", []) if c.get("padrao")]
    alt_default = [c["campo"] for c in meta.get("campos_alteracao", []) if c.get("padrao")]
    return {
        "modo_sem_equivalencia": MODO_INCLUIR_DIRETO,
        "campos_correspondencia": corr_default,
        "campos_alteracao_permitidos": alt_default,
        "regras_automaticas": [],
        "parametros_query": [],
        "de_para_valores": {},
    }


def _carregar_todas_configs_merge() -> Dict[str, Any]:
    try:
        param = ParametroSistema.objects.filter(chave=MERGE_CONFIG_PARAM_KEY).first()
        if not param or not param.valor:
            return {}
        parsed = json.loads(param.valor)
        return parsed if isinstance(parsed, dict) else {}
    except Exception:
        return {}


def _sanitizar_regras_automaticas(entidade: str, raw_regras: Any) -> List[Dict[str, Any]]:
    meta = MERGE_ENTIDADES_CATALOGO.get(entidade) or {}
    valid_alt = {c["campo"] for c in meta.get("campos_alteracao", [])}
    valid_cond_fields = valid_alt | {c["campo"] for c in meta.get("campos_correspondencia", [])}
    if not isinstance(raw_regras, list):
        return []

    regras_clean: List[Dict[str, Any]] = []
    seen_ids: Set[str] = set()

    for idx, r in enumerate(raw_regras[:50]):
        if not isinstance(r, dict):
            continue
        campo_destino = str(r.get("campo_destino") or "").strip()
        if campo_destino not in valid_alt:
            continue

        raw_conds = r.get("condicoes")
        if not isinstance(raw_conds, list) or len(raw_conds) == 0:
            continue

        conds_clean: List[Dict[str, str]] = []
        for cond in raw_conds[:10]:
            if not isinstance(cond, dict):
                continue
            c_campo = str(cond.get("campo") or "").strip()
            c_op = str(cond.get("operador") or "").strip().upper()
            c_tipo = str(cond.get("valor_tipo") or "FIXO").strip().upper()
            c_val = str(cond.get("valor") if cond.get("valor") is not None else "").strip()

            if c_campo not in valid_cond_fields or c_op not in REGRA_OPERADORES_VALIDOS:
                continue
            if c_tipo not in REGRA_VALOR_TIPOS_VALIDOS:
                c_tipo = "FIXO"
            if c_op in ("PREENCHIDO", "VAZIO"):
                c_tipo = "FIXO"
                c_val = ""
            elif c_tipo == "HOJE":
                c_val = ""
            elif c_tipo == "CAMPO" and c_val not in valid_cond_fields:
                continue

            conds_clean.append({
                "campo": c_campo,
                "operador": c_op,
                "valor_tipo": c_tipo,
                "valor": c_val[:200],
            })

        if not conds_clean:
            continue

        aplicar_em = str(r.get("aplicar_em") or "AMBOS").strip().upper()
        if aplicar_em not in REGRA_APLICAR_EM_VALIDOS:
            aplicar_em = "AMBOS"

        regra_id = str(r.get("id") or f"regra-{idx + 1}").strip()[:64] or f"regra-{idx + 1}"
        while regra_id in seen_ids:
            regra_id = f"{regra_id}-{idx + 1}"[:64]
        seen_ids.add(regra_id)

        valor_destino = str(r.get("valor_destino") if r.get("valor_destino") is not None else "").strip()[:255]
        if campo_destino == "status" and entidade == "planejamento":
            valor_destino = valor_destino.upper()

        regras_clean.append({
            "id": regra_id,
            "nome": str(r.get("nome") or "").strip()[:120],
            "ativa": bool(r.get("ativa", True)),
            "aplicar_em": aplicar_em,
            "condicoes": conds_clean,
            "campo_destino": campo_destino,
            "valor_destino": valor_destino,
        })

    return regras_clean


QUERY_PARAM_TIPO_VALOR_VALIDOS = {"FIXO", "SOLICITAR"}
QUERY_PARAM_TIPO_DADO_VALIDOS = {"text", "date", "number"}


def _sanitizar_parametros_query(raw_params: Any) -> List[Dict[str, Any]]:
    if not isinstance(raw_params, list):
        return []

    clean: List[Dict[str, Any]] = []
    seen_keys: Set[str] = set()

    for p in raw_params[:30]:
        if not isinstance(p, dict):
            continue
        chave = str(p.get("chave") or p.get("key") or "").strip()[:100]
        if not chave:
            continue
        chave_lower = chave.lower()
        if chave_lower in seen_keys:
            continue
        seen_keys.add(chave_lower)

        tipo_valor = str(p.get("tipo_valor") or "FIXO").strip().upper()
        if tipo_valor not in QUERY_PARAM_TIPO_VALOR_VALIDOS:
            tipo_valor = "FIXO"

        tipo_dado = str(p.get("tipo_dado") or "text").strip().lower()
        if tipo_dado not in QUERY_PARAM_TIPO_DADO_VALIDOS:
            tipo_dado = "text"

        valor = str(p.get("valor") if p.get("valor") is not None else (p.get("value") or "")).strip()[:255]
        rotulo = str(p.get("rotulo") or "").strip()[:120]
        obrigatorio = bool(p.get("obrigatorio", False)) if tipo_valor == "SOLICITAR" else False

        clean.append({
            "chave": chave,
            "rotulo": rotulo,
            "tipo_valor": tipo_valor,
            "tipo_dado": tipo_dado,
            "valor": valor,
            "obrigatorio": obrigatorio,
        })

    return clean


def _norm_chave_de_para(valor: Any) -> str:
    txt = str(valor if valor is not None else "").strip()
    if not txt:
        return ""
    return "".join(
        ch for ch in unicodedata.normalize("NFD", txt.upper())
        if unicodedata.category(ch) != "Mn"
    )


def _sanitizar_de_para_valores(entidade: str, raw_de_para: Any) -> Dict[str, List[Dict[str, str]]]:
    if not isinstance(raw_de_para, dict):
        return {}

    esquema = ESQUEMAS_ENTIDADES_INTEGRACAO.get(entidade) or {}
    meta = MERGE_ENTIDADES_CATALOGO.get(entidade) or {}
    valid_fields: Set[str] = {
        c["campo"] for c in esquema.get("campos_sistema", []) if isinstance(c, dict) and c.get("campo")
    } | {
        c["campo"] for c in meta.get("campos_alteracao", []) if isinstance(c, dict) and c.get("campo")
    }
    opcoes_por_campo: Dict[str, Set[str]] = {}
    for c in meta.get("campos_alteracao", []):
        if isinstance(c, dict) and c.get("campo") and isinstance(c.get("opcoes"), list):
            opcoes_por_campo[c["campo"]] = {
                str(o.get("valor") or "").strip().upper()
                for o in c["opcoes"]
                if isinstance(o, dict) and o.get("valor")
            }

    clean: Dict[str, List[Dict[str, str]]] = {}
    for raw_campo, raw_list in raw_de_para.items():
        campo = str(raw_campo or "").strip()
        if not campo or (valid_fields and campo not in valid_fields):
            continue
        if not isinstance(raw_list, list):
            continue

        campo_opcoes = opcoes_por_campo.get(campo)
        entries: List[Dict[str, str]] = []
        seen_de: Set[str] = set()

        for item in raw_list[:100]:
            if not isinstance(item, dict):
                continue
            de_val = str(item.get("de") if item.get("de") is not None else "").strip()[:120]
            para_val = str(item.get("para") if item.get("para") is not None else "").strip()[:255]
            if not de_val or not para_val:
                continue
            de_norm = _norm_chave_de_para(de_val)
            if not de_norm or de_norm in seen_de:
                continue
            seen_de.add(de_norm)
            if campo_opcoes:
                para_val = para_val.upper()
            entries.append({"de": de_val, "para": para_val})

        if entries:
            clean[campo] = entries

    return clean


def _sanitizar_merge_config_entidade(entidade: str, raw: Any) -> Dict[str, Any]:
    default_cfg = _default_merge_config_entidade(entidade)
    meta = MERGE_ENTIDADES_CATALOGO.get(entidade)
    if not meta or not isinstance(raw, dict):
        return default_cfg

    valid_corr = {c["campo"] for c in meta.get("campos_correspondencia", [])}
    valid_alt = {c["campo"] for c in meta.get("campos_alteracao", [])}

    modo = str(raw.get("modo_sem_equivalencia") or MODO_INCLUIR_DIRETO).strip().upper()
    if modo not in MODOS_VALIDOS:
        modo = MODO_INCLUIR_DIRETO

    raw_corr = raw.get("campos_correspondencia")
    if isinstance(raw_corr, list):
        corr_clean = list(dict.fromkeys(str(c).strip() for c in raw_corr if str(c).strip() in valid_corr))
    else:
        corr_clean = default_cfg["campos_correspondencia"]

    raw_alt = raw.get("campos_alteracao_permitidos")
    if isinstance(raw_alt, list):
        alt_clean = list(dict.fromkeys(str(c).strip() for c in raw_alt if str(c).strip() in valid_alt))
    else:
        alt_clean = default_cfg["campos_alteracao_permitidos"]

    regras_clean = _sanitizar_regras_automaticas(entidade, raw.get("regras_automaticas"))
    query_clean = _sanitizar_parametros_query(raw.get("parametros_query"))
    de_para_clean = _sanitizar_de_para_valores(entidade, raw.get("de_para_valores"))

    return {
        "modo_sem_equivalencia": modo,
        "campos_correspondencia": corr_clean,
        "campos_alteracao_permitidos": alt_clean,
        "regras_automaticas": regras_clean,
        "parametros_query": query_clean,
        "de_para_valores": de_para_clean,
    }


def get_merge_config_entidade(entidade: str) -> Dict[str, Any]:
    all_cfgs = _carregar_todas_configs_merge()
    return _sanitizar_merge_config_entidade(entidade, all_cfgs.get(entidade))


def get_query_params_entidade(entidade: str) -> List[Dict[str, Any]]:
    return list(get_merge_config_entidade(entidade).get("parametros_query") or [])


def get_de_para_valores_entidade(entidade: str) -> Dict[str, List[Dict[str, str]]]:
    return dict(get_merge_config_entidade(entidade).get("de_para_valores") or {})


def resolver_query_params_entidade(
    entidade: str,
    query_params_runtime: Optional[Dict[str, Any]] = None,
    parametros_config: Optional[List[Dict[str, Any]]] = None,
    validar_obrigatorios: bool = True,
) -> Dict[str, str]:
    """
    Resolve os parâmetros Query (GET) configurados para a entidade:
    - FIXO: usa o valor fixo cadastrado (quando preenchido);
    - SOLICITAR: usa o valor informado no momento da sincronização (com fallback para valor padrão se houver).
      Se `obrigatorio=True` e `validar_obrigatorios=True` e o valor estiver vazio, levanta ValueError.
    """
    params_cfg = (
        _sanitizar_parametros_query(parametros_config)
        if parametros_config is not None
        else get_query_params_entidade(entidade)
    )
    runtime = query_params_runtime if isinstance(query_params_runtime, dict) else {}
    resolved: Dict[str, str] = {}

    for p in params_cfg:
        chave = p["chave"]
        tipo_valor = p["tipo_valor"]
        default_val = p.get("valor") or ""

        if tipo_valor == "FIXO":
            if default_val != "":
                resolved[chave] = default_val
        else:
            raw_rt = runtime.get(chave)
            val_final = str(raw_rt).strip() if raw_rt is not None and str(raw_rt).strip() != "" else default_val
            if not val_final:
                if validar_obrigatorios and p.get("obrigatorio"):
                    nome_exib = p.get("rotulo") or chave
                    raise ValueError(
                        f"Informe o parâmetro obrigatório '{nome_exib}' ({chave}) antes de consultar a API."
                    )
                continue
            resolved[chave] = val_final

    return resolved


def get_catalogo_merge_entidade(entidade: str) -> Dict[str, List[Dict[str, Any]]]:
    meta = MERGE_ENTIDADES_CATALOGO.get(entidade) or {}
    campos_alt_out: List[Dict[str, Any]] = []
    for c in meta.get("campos_alteracao", []):
        entry: Dict[str, Any] = {
            "campo": c["campo"],
            "rotulo": c["rotulo"],
            "tipo": c.get("tipo", "text"),
        }
        if c.get("opcoes"):
            entry["opcoes"] = c["opcoes"]
        campos_alt_out.append(entry)

    return {
        "catalogo_campos_correspondencia": [
            {"campo": c["campo"], "rotulo": c["rotulo"]}
            for c in meta.get("campos_correspondencia", [])
        ],
        "catalogo_campos_alteracao": campos_alt_out,
    }


def save_merge_config_entidade(entidade: str, payload: Dict[str, Any], user: Any = None) -> Dict[str, Any]:
    clean = _sanitizar_merge_config_entidade(entidade, payload)
    all_cfgs = _carregar_todas_configs_merge()
    all_cfgs[entidade] = clean

    ParametroSistema.objects.update_or_create(
        chave=MERGE_CONFIG_PARAM_KEY,
        defaults={
            "nome": "Configuração de Conciliação e Merge das Integrações API",
            "descricao": (
                "Define por entidade integrada o comportamento sem equivalência de id_externo, "
                "os campos usados para buscar correspondência e os campos permitidos para alteração no Merge."
            ),
            "tipo": "JSON",
            "categoria": "INTEGRACOES",
            "valor": json.dumps(all_cfgs, ensure_ascii=False),
            "atualizado_por": user if (user and getattr(user, "is_authenticated", False)) else None,
        },
    )
    return clean


def restaurar_merge_config_entidade(entidade: str, user: Any = None) -> Dict[str, Any]:
    return save_merge_config_entidade(entidade, _default_merge_config_entidade(entidade), user=user)


# -----------------------------------------------------------------------------
# HELPERS DE NORMALIZAÇÃO E COMPARAÇÃO
# -----------------------------------------------------------------------------
def _norm_text(val: Any) -> str:
    if val is None:
        return ""
    s = str(val).strip()
    if not s:
        return ""
    s = unicodedata.normalize("NFKD", s)
    s = "".join(ch for ch in s if not unicodedata.combining(ch))
    return re.sub(r"\s+", " ", s).upper().strip()


def _norm_digits(val: Any) -> str:
    if val is None:
        return ""
    return re.sub(r"\D", "", str(val))


def _norm_pivo_code(cod: Any) -> Tuple[str, str]:
    """
    Normaliza códigos de talhão/pivô para facilitar correspondência entre API externa e cadastros manuais.
    Retorna (codigo_subdivisao_norm, codigo_talhao_fisico_norm).
    - Mantém compatibilidade com prefixos explícitos de pivô ('P1A' / 'PIVO 1-A' / 'PV1A' -> ('PIVO 1-A', 'PIVO 1')).
    - Preserva o prefixo real para outros talhões (ex.: 'TALHAO 1' -> ('TALHAO 1', 'TALHAO 1'),
      'T01-A' -> ('T01-A', 'T01')), evitando colisão entre talhões de sequeiro e pivôs.
    """
    raw = _norm_text(cod)
    if not raw:
        return ("", "")

    # Prefixos explícitos de pivô com subdivisão: P1A, P01A, PV1-A, PIVO 1-A, PIVO 01A
    m_pivo_sub = re.match(r"^(?:PIVO\s*|PV\s*|P\s*)0*([1-9]\d*)\s*[-_]?\s*([A-Z]+)$", raw)
    if m_pivo_sub:
        num, suf = m_pivo_sub.group(1), m_pivo_sub.group(2)
        return (f"PIVO {num}-{suf}", f"PIVO {num}")

    # Prefixos explícitos de pivô físico: P1, P01, PV1, PIVO 1, PIVO 01
    m_pivo_fis = re.match(r"^(?:PIVO\s*|PV\s*|P\s*)0*([1-9]\d*)$", raw)
    if m_pivo_fis:
        num = m_pivo_fis.group(1)
        return (f"PIVO {num}", f"PIVO {num}")

    # Divisão genérica com hífen para qualquer talhão (ex.: TALHAO 1-A -> TALHAO 1, T01-B -> T01)
    m_gen_sub = re.match(r"^(.+?)\s*-\s*([A-Z]+)$", raw)
    if m_gen_sub:
        base = m_gen_sub.group(1).strip()
        suf = m_gen_sub.group(2).strip()
        if base:
            return (f"{base}-{suf}", base)

    return (raw, raw)


def _norm_safra(val: Any) -> str:
    s = _norm_text(val).replace("SAFRA ", "").strip()
    if s.isdigit() and len(s) == 4:
        return f"{s[:2]}/{s[2:]}"
    m = re.match(r"^20(\d{2})/20(\d{2})$", s)
    if m:
        return f"{m.group(1)}/{m.group(2)}"
    return s


def _date_diff_days(iso1: str, iso2: str) -> Optional[int]:
    if not iso1 or not iso2:
        return None
    try:
        d1 = datetime.date.fromisoformat(iso1[:10])
        d2 = datetime.date.fromisoformat(iso2[:10])
        return abs((d1 - d2).days)
    except Exception:
        return None


def _fmt_num_str(val: Any) -> str:
    if val in (None, ""):
        return ""
    try:
        f = float(str(val).replace(",", "."))
        return f"{f:.2f}"
    except Exception:
        return str(val).strip()


def _fmt_int_str(val: Any) -> str:
    iv = _normalizar_int_positivo_integracao(val)
    return str(iv) if iv is not None else ""


def _resolver_fazenda_por_texto(fazenda_raw: str, fazendas_list: List[Any]) -> Optional[Any]:
    if not fazenda_raw:
        return None
    raw_clean = fazenda_raw.strip()
    nome_clean = raw_clean.split(" - ", 1)[1].strip() if " - " in raw_clean else raw_clean
    norm_raw = _norm_text(raw_clean)
    norm_nome = _norm_text(nome_clean)
    digits = _norm_digits(raw_clean)

    for f in fazendas_list:
        if f.id_externo and _norm_text(f.id_externo) == norm_raw:
            return f
        if f.filial and (_norm_text(f.filial) == norm_raw or (digits and _norm_digits(f.filial) == digits)):
            return f
        if digits and len(digits) == 3 and f.filial == f"010{digits}":
            return f
        if f.codigo and _norm_text(f.codigo) == norm_raw:
            return f
        if _norm_text(f.nome) in (norm_raw, norm_nome):
            return f
    return None


def _resolver_cultura_por_texto(cultura_raw: str, culturas_list: List[Any]) -> Optional[Any]:
    if not cultura_raw:
        return None
    norm = _norm_text(cultura_raw)
    for c in culturas_list:
        if c.id_externo and _norm_text(c.id_externo) == norm:
            return c
        if c.descricao_abreviada and _norm_text(c.descricao_abreviada) == norm:
            return c
        if _norm_text(c.descricao) == norm:
            return c
    return None


def _resolver_variedade_por_texto(var_raw: str, cultura_obj: Any, variedades_list: List[Any]) -> Optional[Any]:
    if not var_raw:
        return None
    norm = _norm_text(var_raw)
    for v in variedades_list:
        if v.id_externo and _norm_text(v.id_externo) == norm:
            return v
    if cultura_obj:
        for v in variedades_list:
            if v.cultura_id == cultura_obj.id and _norm_text(v.descricao) == norm:
                return v
    for v in variedades_list:
        if _norm_text(v.descricao) == norm:
            return v
    return None


def _resolver_safra_por_texto(safra_raw: str, safras_list: List[Any]) -> Optional[Any]:
    if not safra_raw:
        return None
    norm = _norm_safra(safra_raw)
    norm_raw = _norm_text(safra_raw)
    for s in safras_list:
        if s.id_externo and _norm_text(s.id_externo) == norm_raw:
            return s
        if _norm_safra(s.nome) == norm:
            return s
    return None


def _resolver_ciclo_por_texto(ciclo_raw: str, ciclos_list: List[Any]) -> Optional[Any]:
    if not ciclo_raw:
        return None
    norm = _norm_text(ciclo_raw)
    for c in ciclos_list:
        if _norm_text(c.descricao) == norm:
            return c
    for c in ciclos_list:
        c_norm = _norm_text(c.descricao)
        if norm in c_norm or c_norm in norm:
            return c
    return None


def _resolver_parceiro_por_texto(parceiro_raw: str, parceiros_list: List[Any]) -> Optional[Any]:
    if not parceiro_raw:
        return None
    norm = _norm_text(parceiro_raw)
    digits = _norm_digits(parceiro_raw)
    for p in parceiros_list:
        if p.id_externo and _norm_text(p.id_externo) == norm:
            return p
        if digits and p.cpf_cnpj and _norm_digits(p.cpf_cnpj) == digits:
            return p
        if _norm_text(p.nome) == norm:
            return p
    for p in parceiros_list:
        if norm in _norm_text(p.nome):
            return p
    return None


def _resolver_talhoes_planejamento(
    fazenda_obj: Any,
    pivo_talhao_cod: str,
    talhao_fisico_cod: str,
    id_ext: str,
    talhoes_list: List[Any],
    pts_list: List[Any],
) -> Tuple[Optional[Any], Optional[Any]]:
    """Resolve (talhao_fisico, pivo_talhao) em modo somente-leitura para análise de merge."""
    sub_norm, fis_norm = _norm_pivo_code(pivo_talhao_cod or talhao_fisico_cod)
    if talhao_fisico_cod and talhao_fisico_cod != pivo_talhao_cod:
        _, alt_fis = _norm_pivo_code(talhao_fisico_cod)
        if alt_fis:
            fis_norm = alt_fis

    faz_id = fazenda_obj.id if fazenda_obj else None

    pivo_talhao = None
    for pt in pts_list:
        if faz_id and pt.fazenda_id != faz_id:
            continue
        pt_sub, _ = _norm_pivo_code(pt.codigo)
        if sub_norm and (pt_sub == sub_norm or _norm_text(pt.codigo) == _norm_text(pivo_talhao_cod)):
            pivo_talhao = pt
            break
    if not pivo_talhao and id_ext:
        for pt in pts_list:
            if pt.id_externo and _norm_text(pt.id_externo) == _norm_text(id_ext):
                pivo_talhao = pt
                break

    talhao_fisico = None
    if pivo_talhao and pivo_talhao.pivo_fisico_id:
        for t in talhoes_list:
            if t.id == pivo_talhao.pivo_fisico_id:
                talhao_fisico = t
                break
    if not talhao_fisico and fis_norm:
        for t in talhoes_list:
            if faz_id and t.fazenda_id != faz_id:
                continue
            _, t_fis = _norm_pivo_code(t.codigo)
            if t_fis == fis_norm or _norm_text(t.codigo) == _norm_text(talhao_fisico_cod):
                talhao_fisico = t
                break

    return (talhao_fisico, pivo_talhao)


# -----------------------------------------------------------------------------
# MOTOR DE COMPARAÇÃO E SCORING POR CAMPO
# -----------------------------------------------------------------------------
def _comparar_campo_correspondencia(
    entidade: str,
    campo: str,
    api_tok: str,
    local_tok: str,
    rotulo: str,
) -> Tuple[float, Optional[str], Optional[str]]:
    """
    Compara um campo de correspondência entre item da API e registro local.
    Retorna (score_0_a_1, motivo_match, motivo_divergencia).
    """
    if not api_tok or not local_tok:
        return (0.0, None, None)

    if campo in ("data_plantio", "data_inicio"):
        diff = _date_diff_days(api_tok, local_tok)
        if diff is None:
            return (0.0, None, None)
        if diff == 0:
            return (1.0, f"{rotulo} idêntica", None)
        if diff <= 15:
            return (0.75, f"{rotulo} próxima ({diff}d de diferença)", f"{rotulo} diverge em {diff} dia(s)")
        if diff <= 45:
            return (0.45, f"{rotulo} na mesma janela ({diff}d)", f"{rotulo} diverge em {diff} dia(s)")
        return (0.0, None, f"{rotulo} distante ({diff} dias)")

    if campo in ("cpf_cnpj", "filial"):
        d1, d2 = _norm_digits(api_tok), _norm_digits(local_tok)
        if d1 and d2 and d1 == d2:
            return (1.0, f"{rotulo} idêntico", None)
        return (0.0, None, f"{rotulo} diferente")

    if campo in ("talhao", "pivo_talhao", "pivo_fisico", "codigo"):
        sub1, fis1 = _norm_pivo_code(api_tok)
        sub2, fis2 = _norm_pivo_code(local_tok)
        if sub1 and sub2 and sub1 == sub2:
            return (1.0, f"{rotulo} idêntico", None)
        if fis1 and fis2 and fis1 == fis2:
            return (0.7, f"Mesmo pivô físico ({fis1})", f"{rotulo} diverge ({api_tok} vs {local_tok})")
        return (0.0, None, f"{rotulo} diferente")

    n1, n2 = _norm_text(api_tok), _norm_text(local_tok)
    if n1 == n2:
        return (1.0, f"{rotulo} idêntico", None)
    if len(n1) >= 4 and len(n2) >= 4 and (n1 in n2 or n2 in n1):
        return (0.7, f"{rotulo} semelhante", f"{rotulo} parcialmente diferente")
    return (0.0, None, f"{rotulo} diferente")


def _classificar_correspondencia_item(
    entidade: str,
    api_id_ext: str,
    api_tokens: Dict[str, str],
    locais: List[Dict[str, Any]],
    campos_corr: List[str],
    rotulos_corr: Dict[str, str],
    api_id_ext_anterior: str = "",
) -> Dict[str, Any]:
    """
    Cruza um item da API contra os registros locais e retorna:
    { tipo_match, score_match, motivos_match, registro_sugerido_id, candidatos_sugeridos, match_por_id_anterior }
    """
    # 1. Match EXATO por ID Externo (atual / novo)
    if api_id_ext:
        id_norm = _norm_text(api_id_ext)
        for loc in locais:
            if loc["id_externo"] and _norm_text(loc["id_externo"]) == id_norm:
                return {
                    "tipo_match": "EXATO",
                    "score_match": 100,
                    "motivos_match": ["Equivalência exata por ID Externo"],
                    "registro_sugerido_id": loc["id"],
                    "candidatos_sugeridos": [loc["id"]],
                    "match_por_id_anterior": False,
                }

    # 2. Match EXATO por ID Externo Anterior (migração segura de chave)
    if api_id_ext_anterior:
        id_ant_norm = _norm_text(api_id_ext_anterior)
        id_novo_norm = _norm_text(api_id_ext)
        for loc in locais:
            if loc["id_externo"] and _norm_text(loc["id_externo"]) == id_ant_norm:
                msg_motivo = (
                    f"Equivalência exata pelo ID Externo Anterior ({api_id_ext_anterior}) → atualizar para {api_id_ext}"
                    if api_id_ext and id_novo_norm != id_ant_norm
                    else f"Equivalência exata pelo ID Externo Anterior ({api_id_ext_anterior})"
                )
                return {
                    "tipo_match": "EXATO",
                    "score_match": 100,
                    "motivos_match": [msg_motivo],
                    "registro_sugerido_id": loc["id"],
                    "candidatos_sugeridos": [loc["id"]],
                    "match_por_id_anterior": True,
                }

    # 3. Match pelos campos de correspondência configurados
    if not campos_corr:
        return {
            "tipo_match": "SEM_MATCH",
            "score_match": 0,
            "motivos_match": [],
            "registro_sugerido_id": None,
            "candidatos_sugeridos": [],
            "match_por_id_anterior": False,
        }

    scored: List[Tuple[int, bool, List[str], Dict[str, Any]]] = []
    for loc in locais:
        loc_tokens = loc["_match_tokens"]
        soma = 0.0
        avaliados = 0
        exatos = 0
        motivos_ok: List[str] = []
        motivos_div: List[str] = []

        # Se fazenda estiver nos campos de correspondência e ambos preenchidos e divergirem, descarta rápido
        if "fazenda" in campos_corr:
            f_api = _norm_text(api_tokens.get("fazenda"))
            f_loc = _norm_text(loc_tokens.get("fazenda"))
            if f_api and f_loc and f_api != f_loc:
                continue

        for campo in campos_corr:
            a_tok = api_tokens.get(campo, "")
            l_tok = loc_tokens.get(campo, "")
            if not a_tok or not l_tok:
                continue
            avaliados += 1
            sc, ok_msg, div_msg = _comparar_campo_correspondencia(
                entidade, campo, a_tok, l_tok, rotulos_corr.get(campo, campo)
            )
            soma += sc
            if sc >= 0.99:
                exatos += 1
            if ok_msg:
                motivos_ok.append(ok_msg)
            if div_msg:
                motivos_div.append(div_msg)

        if avaliados == 0:
            continue

        pct = int(round((soma / avaliados) * 100))
        is_all_exact = exatos == avaliados and avaliados >= 1

        # Para planejamento exige correspondência mais forte (evita falsos positivos entre pivôs diferentes)
        if entidade == "planejamento":
            # Se talhao físico está avaliado e não bateu, penaliza
            if "talhao" in campos_corr and api_tokens.get("talhao") and loc_tokens.get("talhao"):
                _, f1 = _norm_pivo_code(api_tokens["talhao"])
                _, f2 = _norm_pivo_code(loc_tokens["talhao"])
                if f1 and f2 and f1 != f2:
                    continue

        if pct >= 50:
            motivos_final = list(motivos_ok)
            if loc["origem_manual"]:
                motivos_final.append("Cadastro manual (sem ID Externo)")
            motivos_final.extend(motivos_div[:2])
            scored.append((pct, is_all_exact, motivos_final, loc))

    if not scored:
        return {
            "tipo_match": "SEM_MATCH",
            "score_match": 0,
            "motivos_match": [],
            "registro_sugerido_id": None,
            "candidatos_sugeridos": [],
            "match_por_id_anterior": False,
        }

    scored.sort(key=lambda x: (1 if x[1] else 0, x[0], 1 if x[3]["origem_manual"] else 0), reverse=True)
    best_pct, best_exact, best_motivos, best_loc = scored[0]
    top_ids = [s[3]["id"] for s in scored[:6]]

    if best_exact and best_pct == 100:
        return {
            "tipo_match": "EXATO",
            "score_match": 95,
            "motivos_match": best_motivos,
            "registro_sugerido_id": best_loc["id"],
            "candidatos_sugeridos": top_ids,
            "match_por_id_anterior": False,
        }

    return {
        "tipo_match": "SUGERIDO",
        "score_match": min(best_pct, 90),
        "motivos_match": best_motivos,
        "registro_sugerido_id": best_loc["id"],
        "candidatos_sugeridos": top_ids,
        "match_por_id_anterior": False,
    }


# -----------------------------------------------------------------------------
# MOTOR DE REGRAS AUTOMÁTICAS (SE ... ENTÃO ...)
# -----------------------------------------------------------------------------
def _obter_tipo_campo_entidade(entidade: str, campo: str) -> str:
    meta = MERGE_ENTIDADES_CATALOGO.get(entidade) or {}
    for c in meta.get("campos_alteracao", []):
        if c["campo"] == campo:
            return str(c.get("tipo") or "text")
    if campo in ("data_plantio", "data_inicio", "data_fim", "data_colheita_prevista", "data_plantio_real", "data_colheita_real"):
        return "date"
    if campo in ("area_ha", "area_planejada_ha", "dias_ciclo"):
        return "number"
    if campo == "status" and entidade == "planejamento":
        return "status"
    return "text"


def _obter_rotulo_campo_entidade(entidade: str, campo: str) -> str:
    meta = MERGE_ENTIDADES_CATALOGO.get(entidade) or {}
    for c in meta.get("campos_alteracao", []):
        if c["campo"] == campo:
            return str(c.get("rotulo") or campo)
    for c in meta.get("campos_correspondencia", []):
        if c["campo"] == campo:
            return str(c.get("rotulo") or campo)
    return campo


def _to_float_opt(val: Any) -> Optional[float]:
    if val in (None, ""):
        return None
    try:
        return float(str(val).strip().replace(",", "."))
    except (TypeError, ValueError):
        return None


def _avaliar_condicao_regra(
    entidade: str,
    cond: Dict[str, str],
    valores: Dict[str, Any],
    hoje_iso: str,
) -> bool:
    campo = cond.get("campo") or ""
    operador = str(cond.get("operador") or "").upper()
    valor_tipo = str(cond.get("valor_tipo") or "FIXO").upper()
    valor_ref = cond.get("valor") or ""

    left_raw = valores.get(campo)
    left_str = "" if left_raw is None else str(left_raw).strip()

    if operador == "PREENCHIDO":
        return bool(left_str)
    if operador == "VAZIO":
        return not bool(left_str)

    if valor_tipo == "HOJE":
        right_str = hoje_iso
    elif valor_tipo == "CAMPO":
        rv = valores.get(valor_ref)
        right_str = "" if rv is None else str(rv).strip()
    else:
        right_str = str(valor_ref).strip()

    tipo = _obter_tipo_campo_entidade(entidade, campo)

    if operador in ("MENOR", "MENOR_IGUAL", "MAIOR", "MAIOR_IGUAL"):
        if not left_str or not right_str:
            return False
        if tipo == "date":
            l_dt = _normalizar_data_integracao(left_str)
            r_dt = _normalizar_data_integracao(right_str)
            if not l_dt or not r_dt:
                return False
            if operador == "MENOR":
                return l_dt < r_dt
            if operador == "MENOR_IGUAL":
                return l_dt <= r_dt
            if operador == "MAIOR":
                return l_dt > r_dt
            return l_dt >= r_dt
        if tipo == "number":
            l_num = _to_float_opt(left_str)
            r_num = _to_float_opt(right_str)
            if l_num is None or r_num is None:
                return False
            if operador == "MENOR":
                return l_num < r_num
            if operador == "MENOR_IGUAL":
                return l_num <= r_num
            if operador == "MAIOR":
                return l_num > r_num
            return l_num >= r_num
        l_txt, r_txt = _norm_text(left_str), _norm_text(right_str)
        if operador == "MENOR":
            return l_txt < r_txt
        if operador == "MENOR_IGUAL":
            return l_txt <= r_txt
        if operador == "MAIOR":
            return l_txt > r_txt
        return l_txt >= r_txt

    if operador == "CONTEM":
        l_txt, r_txt = _norm_text(left_str), _norm_text(right_str)
        return bool(r_txt) and (r_txt in l_txt)

    if operador in ("IGUAL", "DIFERENTE"):
        if tipo == "date":
            l_cmp = _normalizar_data_integracao(left_str) or ""
            r_cmp = _normalizar_data_integracao(right_str) or ""
            iguais = l_cmp == r_cmp
        elif tipo == "number":
            l_num = _to_float_opt(left_str)
            r_num = _to_float_opt(right_str)
            iguais = (l_num == r_num) if (l_num is not None or r_num is not None) else True
        else:
            iguais = _norm_text(left_str) == _norm_text(right_str)
        return iguais if operador == "IGUAL" else (not iguais)

    return False


def _formatar_resumo_regra(entidade: str, regra: Dict[str, Any]) -> str:
    partes: List[str] = []
    for cond in regra.get("condicoes") or []:
        c_rot = _obter_rotulo_campo_entidade(entidade, cond.get("campo") or "")
        op = str(cond.get("operador") or "").upper()
        op_rot = REGRA_OPERADOR_ROTULOS.get(op, op)
        if op in ("PREENCHIDO", "VAZIO"):
            partes.append(f"{c_rot} {op_rot}")
        else:
            v_tipo = str(cond.get("valor_tipo") or "FIXO").upper()
            if v_tipo == "HOJE":
                v_label = "HOJE"
            elif v_tipo == "CAMPO":
                v_label = _obter_rotulo_campo_entidade(entidade, cond.get("valor") or "")
            else:
                v_raw = str(cond.get("valor") or "")
                v_label = STATUS_PLANO_LABELS.get(v_raw.upper(), v_raw) if cond.get("campo") == "status" else v_raw
            partes.append(f"{c_rot} {op_rot} {v_label}")

    dest_rot = _obter_rotulo_campo_entidade(entidade, regra.get("campo_destino") or "")
    dest_val = str(regra.get("valor_destino") or "")
    if regra.get("campo_destino") == "status":
        dest_val = STATUS_PLANO_LABELS.get(dest_val.upper(), dest_val)
    return f"SE {' E '.join(partes)} → {dest_rot} = {dest_val}"


def avaliar_regras_automaticas(
    entidade: str,
    valores_contexto: Dict[str, Any],
    contexto_execucao: str = "MERGE",
    regras: Optional[List[Dict[str, Any]]] = None,
    hoje_iso: Optional[str] = None,
) -> Dict[str, Any]:
    """
    Avalia as regras automáticas configuradas para `entidade` em ordem de prioridade (topo -> base).
    Para o mesmo `campo_destino`, a primeira regra satisfeita vence (evitando que regras mais genéricas
    sobrescrevam regras mais específicas, ex.: Colhido antes de Plantado).
    Regras subsequentes que miram OUTROS campos enxergam os valores já ajustados pelas regras anteriores.
    """
    if not regras:
        return {"overrides": {}, "aplicadas": {}}

    ctx = str(contexto_execucao or "MERGE").strip().upper()
    hoje = hoje_iso or timezone.localdate().isoformat()
    valores_trabalho: Dict[str, Any] = dict(valores_contexto or {})

    overrides: Dict[str, str] = {}
    aplicadas: Dict[str, Dict[str, Any]] = {}
    campos_resolvidos: Set[str] = set()

    for regra in regras:
        if not isinstance(regra, dict) or not regra.get("ativa", True):
            continue
        aplicar_em = str(regra.get("aplicar_em") or "AMBOS").strip().upper()
        if aplicar_em != "AMBOS" and aplicar_em != ctx:
            continue

        campo_dest = str(regra.get("campo_destino") or "").strip()
        if not campo_dest or campo_dest in campos_resolvidos:
            continue

        condicoes = regra.get("condicoes") or []
        if not condicoes:
            continue

        if all(_avaliar_condicao_regra(entidade, c, valores_trabalho, hoje) for c in condicoes):
            val_dest = str(regra.get("valor_destino") if regra.get("valor_destino") is not None else "").strip()
            if campo_dest == "status" and entidade == "planejamento":
                val_dest = val_dest.upper()
            overrides[campo_dest] = val_dest
            valores_trabalho[campo_dest] = val_dest
            campos_resolvidos.add(campo_dest)
            aplicadas[campo_dest] = {
                "regra_id": regra.get("id") or "",
                "regra_nome": regra.get("nome") or "",
                "valor": val_dest,
                "resumo": _formatar_resumo_regra(entidade, regra),
            }

    return {"overrides": overrides, "aplicadas": aplicadas}


def _extrair_valores_merge_instancia(entidade: str, obj: Any) -> Dict[str, str]:
    """Extrai o dicionário normalizado de campos (mesmas chaves de `campos_alteracao`) de uma instância do banco."""
    if entidade == "fazendas":
        return {"filial": obj.filial or "", "nome": obj.nome or ""}
    if entidade == "talhoes_fisicos":
        return {
            "codigo": obj.codigo or "",
            "descricao": obj.descricao or obj.nome or "",
            "area_ha": _fmt_num_str(obj.area_ha),
            "fazenda": obj.fazenda.nome if getattr(obj, "fazenda", None) else "",
            "condicao_irrigacao": obj.condicao_irrigacao or "",
            "tipo_irrigacao": obj.tipo_irrigacao or "",
        }
    if entidade == "talhoes":
        return {
            "codigo": obj.codigo or "",
            "descricao": obj.descricao or obj.nome or "",
            "area_ha": _fmt_num_str(obj.area_ha),
            "pivo_fisico": obj.pivo_fisico.codigo if getattr(obj, "pivo_fisico", None) else "",
            "fazenda": obj.fazenda.nome if getattr(obj, "fazenda", None) else "",
            "condicao_irrigacao": obj.condicao_irrigacao or "",
            "tipo_irrigacao": obj.tipo_irrigacao or "",
        }
    if entidade == "safras":
        return {
            "nome": obj.nome or "",
            "descricao": obj.descricao or "",
            "data_inicio": str(obj.data_inicio)[:10] if obj.data_inicio else "",
            "data_fim": str(obj.data_fim)[:10] if obj.data_fim else "",
        }
    if entidade == "culturas":
        return {
            "descricao": obj.descricao or "",
            "descricao_abreviada": obj.descricao_abreviada or "",
            "dias_ciclo": _fmt_int_str(obj.dias_ciclo),
        }
    if entidade == "variedades":
        return {
            "descricao": obj.descricao or "",
            "cultura": obj.cultura.descricao if getattr(obj, "cultura", None) else "",
            "dias_ciclo": _fmt_int_str(obj.dias_ciclo),
        }
    if entidade == "parceiros":
        return {
            "nome": obj.nome or "",
            "cpf_cnpj": obj.cpf_cnpj or "",
            "descricao": obj.descricao or "",
        }
    if entidade == "grupos_produto":
        return {
            "codigo": obj.codigo or "",
            "descricao": obj.descricao or "",
        }
    if entidade == "produtos":
        grp = getattr(obj, "grupo_produto", None)
        return {
            "codigo": obj.codigo or "",
            "descricao": obj.descricao or "",
            "grupo_produto": f"{grp.codigo} - {grp.descricao}" if grp else "",
        }
    if entidade == "operacoes":
        return {
            "codigo": obj.codigo or "",
            "descricao": obj.descricao or "",
            "tipo": obj.tipo or "",
        }
    if entidade == "planejamento":
        pt_cod = obj.pivo_talhao.codigo if getattr(obj, "pivo_talhao", None) else (obj.codigo_talhao_externo or "")
        return {
            "fazenda": obj.fazenda.nome if getattr(obj, "fazenda", None) else "",
            "talhao": obj.talhao.codigo if getattr(obj, "talhao", None) else "",
            "safra": obj.safra.nome if getattr(obj, "safra", None) else "",
            "ciclo": obj.ciclo.descricao if getattr(obj, "ciclo", None) else "",
            "cultura": obj.cultura.descricao if getattr(obj, "cultura", None) else "",
            "variedade": obj.variedade.descricao if getattr(obj, "variedade", None) else "",
            "parceiro": obj.parceiro.nome if getattr(obj, "parceiro", None) else "",
            "pivo_talhao": pt_cod,
            "data_plantio": str(obj.data_plantio)[:10] if obj.data_plantio else "",
            "data_colheita_prevista": str(obj.data_colheita_prevista)[:10] if obj.data_colheita_prevista else "",
            "data_plantio_real": str(obj.data_plantio_real)[:10] if obj.data_plantio_real else "",
            "data_colheita_real": str(obj.data_colheita_real)[:10] if obj.data_colheita_real else "",
            "area_planejada_ha": _fmt_num_str(obj.area_planejada_ha),
            "status": obj.status or "",
            "observacoes": obj.observacoes or "",
        }
    return {}


def _extrair_valores_merge_dados_api(entidade: str, dados_api: Dict[str, Any]) -> Dict[str, str]:
    """Extrai valores normalizados a partir de `dados_api` nas mesmas chaves de `campos_alteracao`."""
    mapa = CAMPO_MERGE_PARA_DADOS_API.get(entidade) or {}
    out: Dict[str, str] = {}
    for campo_merge, api_key in mapa.items():
        raw = dados_api.get(api_key)
        if raw in (None, ""):
            out[campo_merge] = ""
            continue
        tipo = _obter_tipo_campo_entidade(entidade, campo_merge)
        if tipo == "date":
            out[campo_merge] = _normalizar_data_integracao(raw) or ""
        elif campo_merge == "dias_ciclo":
            out[campo_merge] = _fmt_int_str(raw)
        elif tipo == "number":
            out[campo_merge] = _fmt_num_str(raw)
        elif campo_merge == "status":
            out[campo_merge] = str(raw).strip().upper()
        else:
            out[campo_merge] = str(raw).strip()
    return out


def aplicar_regras_automaticas_em_instancia(
    entidade: str,
    obj: Any,
    regras_automaticas: Optional[List[Dict[str, Any]]] = None,
    contexto_execucao: str = "MERGE",
) -> Dict[str, Any]:
    """
    Avalia as `regras_automaticas` sobre o estado atual de `obj` e aplica quaisquer overrides
    diretamente na instância, salvando apenas se algum campo realmente mudou.
    Usado na importação direta (`INCLUIR_DIRETO`) tanto na inclusão quanto na atualização.
    """
    if not regras_automaticas:
        return {}

    vals_atual = _extrair_valores_merge_instancia(entidade, obj)
    res = avaliar_regras_automaticas(
        entidade=entidade,
        valores_contexto=vals_atual,
        contexto_execucao=contexto_execucao,
        regras=regras_automaticas,
    )
    overrides = res.get("overrides") or {}
    if not overrides:
        return {}

    mudou = False
    if entidade == "fazendas":
        if "nome" in overrides and overrides["nome"]:
            obj.nome = overrides["nome"][:150]
            mudou = True
        if "filial" in overrides and overrides["filial"]:
            fil = _norm_digits(overrides["filial"])[:6]
            if fil:
                obj.filial = fil
                mudou = True

    elif entidade == "talhoes_fisicos":
        if "codigo" in overrides and overrides["codigo"]:
            obj.codigo = overrides["codigo"][:50]
            mudou = True
        if "descricao" in overrides and overrides["descricao"]:
            obj.descricao = overrides["descricao"][:255]
            obj.nome = overrides["descricao"][:100]
            mudou = True
        if "area_ha" in overrides:
            area = _normalizar_float_integracao(overrides["area_ha"])
            if area > 0:
                obj.area_ha = area
                mudou = True
        if "condicao_irrigacao" in overrides:
            ci = _normalizar_condicao_irrigacao(overrides["condicao_irrigacao"])
            if ci:
                obj.condicao_irrigacao = ci
                if ci == "SEQUEIRO":
                    obj.tipo_irrigacao = ""
                mudou = True
        if "tipo_irrigacao" in overrides:
            ti = _normalizar_tipo_irrigacao(overrides["tipo_irrigacao"])
            if ti and obj.condicao_irrigacao != "SEQUEIRO":
                obj.tipo_irrigacao = ti
                mudou = True

    elif entidade == "talhoes":
        if "codigo" in overrides and overrides["codigo"]:
            obj.codigo = overrides["codigo"][:50]
            mudou = True
        if "descricao" in overrides and overrides["descricao"]:
            obj.descricao = overrides["descricao"][:255]
            obj.nome = overrides["descricao"][:100]
            mudou = True
        if "area_ha" in overrides:
            area = _normalizar_float_integracao(overrides["area_ha"])
            if area > 0:
                obj.area_ha = area
                mudou = True
        if "condicao_irrigacao" in overrides:
            ci = _normalizar_condicao_irrigacao(overrides["condicao_irrigacao"])
            if ci:
                obj.condicao_irrigacao = ci
                if ci == "SEQUEIRO":
                    obj.tipo_irrigacao = ""
                mudou = True
        if "tipo_irrigacao" in overrides:
            ti = _normalizar_tipo_irrigacao(overrides["tipo_irrigacao"])
            if ti and obj.condicao_irrigacao != "SEQUEIRO":
                obj.tipo_irrigacao = ti
                mudou = True

    elif entidade == "safras":
        if "nome" in overrides and overrides["nome"]:
            obj.nome = overrides["nome"][:50]
            mudou = True
        if "descricao" in overrides:
            obj.descricao = overrides["descricao"][:150]
            mudou = True
        if "data_inicio" in overrides:
            d = _normalizar_data_integracao(overrides["data_inicio"])
            if d:
                obj.data_inicio = d
                mudou = True
        if "data_fim" in overrides:
            d = _normalizar_data_integracao(overrides["data_fim"])
            if d:
                obj.data_fim = d
                mudou = True

    elif entidade == "culturas":
        if "descricao" in overrides and overrides["descricao"]:
            obj.descricao = overrides["descricao"][:255]
            mudou = True
        if "descricao_abreviada" in overrides:
            obj.descricao_abreviada = overrides["descricao_abreviada"][:100]
            mudou = True
        if "dias_ciclo" in overrides:
            dc = _normalizar_int_positivo_integracao(overrides["dias_ciclo"])
            if dc is not None:
                obj.dias_ciclo = dc
                mudou = True

    elif entidade == "variedades":
        if "descricao" in overrides and overrides["descricao"]:
            obj.descricao = overrides["descricao"][:255]
            mudou = True
        if "dias_ciclo" in overrides:
            dc = _normalizar_int_positivo_integracao(overrides["dias_ciclo"])
            if dc is not None:
                obj.dias_ciclo = dc
                mudou = True

    elif entidade == "parceiros":
        if "nome" in overrides and overrides["nome"]:
            obj.nome = overrides["nome"][:180]
            mudou = True
        if "cpf_cnpj" in overrides:
            obj.cpf_cnpj = overrides["cpf_cnpj"][:20]
            mudou = True
        if "descricao" in overrides:
            obj.descricao = overrides["descricao"]
            mudou = True

    elif entidade == "grupos_produto":
        if "codigo" in overrides and overrides["codigo"]:
            obj.codigo = overrides["codigo"].strip().upper()[:50]
            mudou = True
        if "descricao" in overrides and overrides["descricao"]:
            obj.descricao = overrides["descricao"].strip().upper()[:255]
            mudou = True

    elif entidade == "produtos":
        if "codigo" in overrides and overrides["codigo"]:
            obj.codigo = overrides["codigo"].strip().upper()[:50]
            mudou = True
        if "descricao" in overrides and overrides["descricao"]:
            obj.descricao = overrides["descricao"].strip().upper()[:255]
            mudou = True

    elif entidade == "operacoes":
        if "codigo" in overrides and overrides["codigo"]:
            obj.codigo = overrides["codigo"].strip().upper()[:50]
            mudou = True
        if "descricao" in overrides and overrides["descricao"]:
            obj.descricao = overrides["descricao"].strip().upper()[:255]
            mudou = True
        if "tipo" in overrides:
            tipo_norm = _normalizar_tipo_operacao(overrides["tipo"])
            if tipo_norm:
                obj.tipo = tipo_norm
                mudou = True

    elif entidade == "planejamento":
        if "status" in overrides:
            st = str(overrides["status"]).strip().upper()
            if st in STATUS_PLANO_LABELS:
                obj.status = st
                mudou = True
        if "observacoes" in overrides:
            obj.observacoes = overrides["observacoes"]
            mudou = True
        if "data_plantio" in overrides:
            d = _normalizar_data_integracao(overrides["data_plantio"])
            if d:
                obj.data_plantio = d
                mudou = True
        if "data_colheita_prevista" in overrides:
            d = _normalizar_data_integracao(overrides["data_colheita_prevista"])
            if d:
                obj.data_colheita_prevista = d
                mudou = True
        if "data_plantio_real" in overrides:
            d = _normalizar_data_integracao(overrides["data_plantio_real"])
            if d:
                obj.data_plantio_real = d
                mudou = True
        if "data_colheita_real" in overrides:
            d = _normalizar_data_integracao(overrides["data_colheita_real"])
            if d:
                obj.data_colheita_real = d
                mudou = True
        if "area_planejada_ha" in overrides:
            area = _normalizar_float_integracao(overrides["area_planejada_ha"])
            if area > 0:
                obj.area_planejada_ha = area
                mudou = True

    if mudou:
        obj.save()
    return res.get("aplicadas") or {}


# -----------------------------------------------------------------------------
# ANÁLISE DE MERGE PARA QUALQUER ENTIDADE
# -----------------------------------------------------------------------------
def _get_allowed_farm_ids_for_user(user: Any) -> Optional[Set[str]]:
    if not user or not getattr(user, "is_authenticated", False) or is_user_admin(user):
        return None
    profile = getattr(user, "profile", None)
    if profile and profile.fazendas.exists():
        return set(str(fid) for fid in profile.fazendas.values_list("id", flat=True))
    return None


def analisar_merge_entidade(
    entidade: str,
    filtro: str = "",
    limit: int = 300,
    user: Any = None,
    query_params: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    """
    Consulta a API externa configurada para `entidade`, cruza com os registros locais
    usando `id_externo` e os `campos_correspondencia` configurados, e retorna toda a estrutura
    para a tela de conciliação/merge no frontend.
    """
    if entidade not in MERGE_ENTIDADES_CATALOGO:
        raise ValueError(f"Entidade '{entidade}' não suportada para conciliação/merge.")

    cfg_merge = get_merge_config_entidade(entidade)
    catalogo = get_catalogo_merge_entidade(entidade)
    campos_corr = cfg_merge["campos_correspondencia"]
    campos_alt_permitidos = set(cfg_merge["campos_alteracao_permitidos"])
    regras_automaticas = cfg_merge.get("regras_automaticas") or []
    has_status_rule = any(
        r.get("ativa", True) and r.get("campo_destino") == "status" for r in regras_automaticas
    )
    rotulos_corr = {c["campo"]: c["rotulo"] for c in catalogo["catalogo_campos_correspondencia"]}

    itens_api_raw = obter_itens_mapeados_integracao(
        entidade, filtro=filtro, limit=limit, query_params=query_params
    )
    q_filtro = (filtro or "").strip().lower()
    allowed_farm_ids = _get_allowed_farm_ids_for_user(user)

    from apps.operations.models import (
        Ciclo,
        Cultura,
        GrupoProduto,
        Operacao,
        Parceiro,
        PlanoOperacional,
        Produto,
        Safra,
        Variedade,
    )
    from apps.pivots.models import Fazenda, PivoTalhao, Talhao

    fazendas_qs = Fazenda.objects.all().order_by("nome")
    if allowed_farm_ids is not None:
        fazendas_qs = fazendas_qs.filter(id__in=allowed_farm_ids)
    fazendas_list = list(fazendas_qs)

    locais: List[Dict[str, Any]] = []
    lookups: Dict[str, Any] = {"fazendas": fazendas_list}

    if entidade == "fazendas":
        for f in fazendas_list:
            id_ext = (f.id_externo or "").strip()
            vals = {"filial": f.filial or "", "nome": f.nome or ""}
            locais.append({
                "id": str(f.id),
                "rotulo": f.nome,
                "subtitulo": f"Cód. {f.filial}" if f.filial else "",
                "id_externo": id_ext,
                "origem_manual": not bool(id_ext),
                "valores": vals,
                "_match_tokens": vals,
            })

    elif entidade == "talhoes_fisicos":
        qs = Talhao.objects.select_related("fazenda").all().order_by("fazenda__nome", "codigo")
        if allowed_farm_ids is not None:
            qs = qs.filter(fazenda_id__in=allowed_farm_ids)
        for t in qs:
            id_ext = (t.id_externo or "").strip()
            faz_nome = t.fazenda.nome if t.fazenda else ""
            vals = {
                "codigo": t.codigo or "",
                "descricao": t.descricao or t.nome or "",
                "area_ha": _fmt_num_str(t.area_ha),
                "fazenda": faz_nome,
            }
            locais.append({
                "id": str(t.id),
                "rotulo": t.codigo,
                "subtitulo": f"{faz_nome} · {_fmt_num_str(t.area_ha)} ha" if faz_nome else f"{_fmt_num_str(t.area_ha)} ha",
                "id_externo": id_ext,
                "origem_manual": not bool(id_ext),
                "valores": vals,
                "_match_tokens": vals,
            })

    elif entidade == "talhoes":
        talhoes_list = list(Talhao.objects.select_related("fazenda").all())
        lookups["talhoes"] = talhoes_list
        qs = PivoTalhao.objects.select_related("fazenda", "pivo_fisico").all().order_by("fazenda__nome", "codigo")
        if allowed_farm_ids is not None:
            qs = qs.filter(fazenda_id__in=allowed_farm_ids)
        for pt in qs:
            id_ext = (pt.id_externo or "").strip()
            faz_nome = pt.fazenda.nome if pt.fazenda else ""
            pf_cod = pt.pivo_fisico.codigo if pt.pivo_fisico else ""
            vals = {
                "codigo": pt.codigo or "",
                "descricao": pt.descricao or pt.nome or "",
                "area_ha": _fmt_num_str(pt.area_ha),
                "pivo_fisico": pf_cod,
                "fazenda": faz_nome,
            }
            locais.append({
                "id": str(pt.id),
                "rotulo": pt.codigo,
                "subtitulo": " · ".join(x for x in [faz_nome, pf_cod, f"{_fmt_num_str(pt.area_ha)} ha"] if x),
                "id_externo": id_ext,
                "origem_manual": not bool(id_ext),
                "valores": vals,
                "_match_tokens": vals,
            })

    elif entidade == "safras":
        for s in Safra.objects.all().order_by("-nome"):
            id_ext = (s.id_externo or "").strip()
            vals = {
                "nome": s.nome or "",
                "descricao": s.descricao or "",
                "data_inicio": str(s.data_inicio)[:10] if s.data_inicio else "",
                "data_fim": str(s.data_fim)[:10] if s.data_fim else "",
            }
            locais.append({
                "id": str(s.id),
                "rotulo": s.nome,
                "subtitulo": s.descricao or "",
                "id_externo": id_ext,
                "origem_manual": not bool(id_ext),
                "valores": vals,
                "_match_tokens": {**vals, "nome": _norm_safra(s.nome)},
            })

    elif entidade == "culturas":
        for c in Cultura.objects.all().order_by("descricao"):
            id_ext = (c.id_externo or "").strip()
            vals = {
                "descricao": c.descricao or "",
                "descricao_abreviada": c.descricao_abreviada or "",
                "dias_ciclo": _fmt_int_str(c.dias_ciclo),
            }
            locais.append({
                "id": str(c.id),
                "rotulo": c.descricao,
                "subtitulo": " · ".join(
                    x for x in [c.descricao_abreviada, f"{c.dias_ciclo} dias" if c.dias_ciclo else ""] if x
                ),
                "id_externo": id_ext,
                "origem_manual": not bool(id_ext),
                "valores": vals,
                "_match_tokens": vals,
            })

    elif entidade == "variedades":
        culturas_list = list(Cultura.objects.all())
        lookups["culturas"] = culturas_list
        for v in Variedade.objects.select_related("cultura").all().order_by("descricao"):
            id_ext = (v.id_externo or "").strip()
            cult_nome = v.cultura.descricao if v.cultura else ""
            vals = {
                "descricao": v.descricao or "",
                "cultura": cult_nome,
                "dias_ciclo": _fmt_int_str(v.dias_ciclo),
            }
            locais.append({
                "id": str(v.id),
                "rotulo": v.descricao,
                "subtitulo": " · ".join(
                    x for x in [cult_nome, f"{v.dias_ciclo} dias" if v.dias_ciclo else ""] if x
                ),
                "id_externo": id_ext,
                "origem_manual": not bool(id_ext),
                "valores": vals,
                "_match_tokens": vals,
            })

    elif entidade == "parceiros":
        for p in Parceiro.objects.all().order_by("nome"):
            id_ext = (p.id_externo or "").strip()
            vals = {
                "nome": p.nome or "",
                "cpf_cnpj": p.cpf_cnpj or "",
                "descricao": p.descricao or "",
            }
            locais.append({
                "id": str(p.id),
                "rotulo": p.nome,
                "subtitulo": p.cpf_cnpj or "",
                "id_externo": id_ext,
                "origem_manual": not bool(id_ext),
                "valores": vals,
                "_match_tokens": vals,
            })

    elif entidade == "grupos_produto":
        for g in GrupoProduto.objects.all().order_by("codigo", "descricao"):
            id_ext = (g.id_externo or "").strip()
            vals = {"codigo": g.codigo or "", "descricao": g.descricao or ""}
            locais.append({
                "id": str(g.id),
                "rotulo": f"{g.codigo} - {g.descricao}",
                "subtitulo": g.codigo or "",
                "id_externo": id_ext,
                "origem_manual": not bool(id_ext),
                "valores": vals,
                "_match_tokens": vals,
            })

    elif entidade == "produtos":
        grupos_list = list(GrupoProduto.objects.all())
        lookups["grupos_produto"] = grupos_list
        for p in Produto.objects.select_related("grupo_produto").all().order_by("codigo", "descricao"):
            id_ext = (p.id_externo or "").strip()
            grp_label = f"{p.grupo_produto.codigo} - {p.grupo_produto.descricao}" if p.grupo_produto else ""
            vals = {
                "codigo": p.codigo or "",
                "descricao": p.descricao or "",
                "grupo_produto": grp_label,
            }
            locais.append({
                "id": str(p.id),
                "rotulo": f"{p.codigo} - {p.descricao}",
                "subtitulo": grp_label,
                "id_externo": id_ext,
                "origem_manual": not bool(id_ext),
                "valores": vals,
                "_match_tokens": vals,
            })

    elif entidade == "operacoes":
        for op in Operacao.objects.all().order_by("codigo", "descricao"):
            id_ext = (op.id_externo or "").strip()
            vals = {
                "codigo": op.codigo or "",
                "descricao": op.descricao or "",
                "tipo": op.tipo or "",
            }
            locais.append({
                "id": str(op.id),
                "rotulo": f"{op.codigo} - {op.descricao}",
                "subtitulo": op.get_tipo_display(),
                "id_externo": id_ext,
                "origem_manual": not bool(id_ext),
                "valores": vals,
                "_match_tokens": vals,
            })

    elif entidade == "planejamento":
        talhoes_list = list(Talhao.objects.select_related("fazenda").all())
        pts_list = list(PivoTalhao.objects.select_related("fazenda", "pivo_fisico").all())
        safras_list = list(Safra.objects.all())
        ciclos_list = list(Ciclo.objects.all())
        culturas_list = list(Cultura.objects.all())
        variedades_list = list(Variedade.objects.select_related("cultura").all())
        parceiros_list = list(Parceiro.objects.all())
        lookups.update({
            "talhoes": talhoes_list,
            "pts": pts_list,
            "safras": safras_list,
            "ciclos": ciclos_list,
            "culturas": culturas_list,
            "variedades": variedades_list,
            "parceiros": parceiros_list,
        })

        qs_planos = (
            PlanoOperacional.objects.exclude(status="CANCELADO")
            .select_related("fazenda", "talhao", "pivo_talhao", "safra", "ciclo", "cultura", "variedade", "parceiro")
            .order_by("-data_plantio", "-criado_em")
        )
        if allowed_farm_ids is not None:
            qs_planos = qs_planos.filter(fazenda_id__in=allowed_farm_ids)

        # Garante que planejamentos cujos IDs externos (novos ou anteriores) constam no lote da API
        # sempre sejam carregados mesmo além do recorte dos 2.500 mais recentes (evita duplicidades em safras antigas).
        incoming_ext_ids: Set[str] = set()
        for it_raw in itens_api_raw:
            id_n = str(it_raw.get("id_externo") or "").strip()[:100]
            id_a = str(it_raw.get("id_externo_anterior") or "").strip()[:100]
            if id_n:
                incoming_ext_ids.add(id_n)
            if id_a:
                incoming_ext_ids.add(id_a)

        planos_lista = list(qs_planos[:2500])
        if incoming_ext_ids:
            loaded_ids = {p.id for p in planos_lista}
            qs_extra = (
                PlanoOperacional.objects.filter(id_externo__in=list(incoming_ext_ids))
                .exclude(status="CANCELADO")
                .select_related("fazenda", "talhao", "pivo_talhao", "safra", "ciclo", "cultura", "variedade", "parceiro")
            )
            if allowed_farm_ids is not None:
                qs_extra = qs_extra.filter(fazenda_id__in=allowed_farm_ids)
            for p_extra in qs_extra:
                if p_extra.id not in loaded_ids:
                    planos_lista.append(p_extra)
                    loaded_ids.add(p_extra.id)

        for p in planos_lista:
            id_ext = (p.id_externo or "").strip()
            faz_nome = p.fazenda.nome if p.fazenda else ""
            talhao_cod = p.talhao.codigo if p.talhao else ""
            pt_cod = p.pivo_talhao.codigo if p.pivo_talhao else (p.codigo_talhao_externo or talhao_cod)
            safra_nome = p.safra.nome if p.safra else ""
            ciclo_nome = p.ciclo.descricao if p.ciclo else ""
            cult_nome = p.cultura.descricao if p.cultura else ""
            var_nome = p.variedade.descricao if p.variedade else ""
            parc_nome = p.parceiro.nome if p.parceiro else ""
            dt_ini = str(p.data_plantio)[:10] if p.data_plantio else ""
            dt_fim = str(p.data_colheita_prevista)[:10] if p.data_colheita_prevista else ""
            dt_ini_r = str(p.data_plantio_real)[:10] if p.data_plantio_real else ""
            dt_fim_r = str(p.data_colheita_real)[:10] if p.data_colheita_real else ""

            vals = {
                "safra": safra_nome,
                "ciclo": ciclo_nome,
                "cultura": cult_nome,
                "variedade": var_nome,
                "parceiro": parc_nome,
                "pivo_talhao": pt_cod,
                "data_plantio": dt_ini,
                "data_colheita_prevista": dt_fim,
                "data_plantio_real": dt_ini_r,
                "data_colheita_real": dt_fim_r,
                "area_planejada_ha": _fmt_num_str(p.area_planejada_ha),
                "status": p.status or "",
                "observacoes": p.observacoes or "",
            }
            locais.append({
                "id": str(p.id),
                "rotulo": f"{pt_cod or talhao_cod or 'Pivô'} · {cult_nome or 'Cultura'} · {safra_nome or 'Safra'}",
                "subtitulo": " · ".join(
                    x
                    for x in [
                        faz_nome,
                        f"Plantio {dt_ini}" if dt_ini else "",
                        f"{_fmt_num_str(p.area_planejada_ha)} ha" if p.area_planejada_ha else "",
                        STATUS_PLANO_LABELS.get(p.status, p.status),
                    ]
                    if x
                ),
                "id_externo": id_ext,
                "origem_manual": not bool(id_ext),
                "status_plano": p.status or "",
                "valores": vals,
                "_match_tokens": {
                    "fazenda": faz_nome,
                    "talhao": talhao_cod or pt_cod,
                    "pivo_talhao": pt_cod,
                    "safra": _norm_safra(safra_nome),
                    "cultura": cult_nome,
                    "variedade": var_nome,
                    "data_plantio": dt_ini,
                },
            })

    # Processa cada item da API e calcula o match
    itens_analisados: List[Dict[str, Any]] = []
    for idx, it in enumerate(itens_api_raw):
        if q_filtro:
            joined = " ".join(str(v).lower() for v in it.values() if v is not None)
            if q_filtro not in joined:
                continue

        id_ext = str(it.get("id_externo") or "").strip()
        id_ext_anterior = str(it.get("id_externo_anterior") or "").strip()
        valores_api: Dict[str, str] = {}
        api_tokens: Dict[str, str] = {}
        rotulo_api = ""
        subtitulo_api = ""

        if entidade == "fazendas":
            fil = _norm_digits(it.get("filial") or "")[:6]
            nome = str(it.get("nome") or "").strip()
            valores_api = {"filial": fil, "nome": nome}
            api_tokens = valores_api
            rotulo_api = nome or fil or f"Fazenda #{idx + 1}"
            subtitulo_api = f"Cód. {fil}" if fil else ""

        elif entidade == "talhoes_fisicos":
            faz_raw = str(it.get("fazenda_id_externo") or "").strip()
            faz_obj = _resolver_fazenda_por_texto(faz_raw, fazendas_list)
            faz_label = faz_obj.nome if faz_obj else faz_raw
            cod = str(it.get("codigo") or "").strip()
            desc = str(it.get("descricao") or cod).strip()
            area = _fmt_num_str(it.get("area_ha")) if it.get("area_ha") not in (None, "") else ""
            valores_api = {"codigo": cod, "descricao": desc, "area_ha": area, "fazenda": faz_label}
            api_tokens = valores_api
            rotulo_api = cod or desc or f"Talhão Físico #{idx + 1}"
            subtitulo_api = " · ".join(x for x in [faz_label, f"{area} ha" if area else ""] if x)

        elif entidade == "talhoes":
            faz_raw = str(it.get("fazenda_id_externo") or "").strip()
            faz_obj = _resolver_fazenda_por_texto(faz_raw, fazendas_list)
            faz_label = faz_obj.nome if faz_obj else faz_raw
            pf_raw = str(it.get("id_externo_fisico") or "").strip()
            pf_obj = next(
                (t for t in lookups.get("talhoes", []) if pf_raw and _norm_text(t.id_externo) == _norm_text(pf_raw)),
                None,
            )
            pf_label = pf_obj.codigo if pf_obj else pf_raw
            cod = str(it.get("codigo") or "").strip()
            desc = str(it.get("descricao") or cod).strip()
            area = _fmt_num_str(it.get("area_ha")) if it.get("area_ha") not in (None, "") else ""
            valores_api = {
                "codigo": cod,
                "descricao": desc,
                "area_ha": area,
                "pivo_fisico": pf_label,
                "fazenda": faz_label,
            }
            api_tokens = valores_api
            rotulo_api = cod or desc or f"Talhão #{idx + 1}"
            subtitulo_api = " · ".join(x for x in [faz_label, pf_label, f"{area} ha" if area else ""] if x)

        elif entidade == "safras":
            nome = str(it.get("nome") or "").strip()
            desc = str(it.get("descricao") or "").strip()
            d_ini = _normalizar_data_integracao(it.get("data_inicio")) or ""
            d_fim = _normalizar_data_integracao(it.get("data_fim")) or ""
            valores_api = {"nome": nome, "descricao": desc, "data_inicio": d_ini, "data_fim": d_fim}
            api_tokens = {**valores_api, "nome": _norm_safra(nome)}
            rotulo_api = nome or desc or f"Safra #{idx + 1}"
            subtitulo_api = desc

        elif entidade == "culturas":
            desc = str(it.get("descricao") or "").strip()
            abrev = str(it.get("descricao_abreviada") or "").strip()
            dias = _fmt_int_str(it.get("dias_ciclo"))
            valores_api = {"descricao": desc, "descricao_abreviada": abrev, "dias_ciclo": dias}
            api_tokens = valores_api
            rotulo_api = desc or abrev or f"Cultura #{idx + 1}"
            subtitulo_api = " · ".join(x for x in [abrev, f"{dias} dias" if dias else ""] if x)

        elif entidade == "variedades":
            desc = str(it.get("descricao") or "").strip()
            cult_raw = str(it.get("cultura_id_externo") or "").strip()
            cult_obj = _resolver_cultura_por_texto(cult_raw, lookups.get("culturas", []))
            cult_label = cult_obj.descricao if cult_obj else cult_raw
            dias = _fmt_int_str(it.get("dias_ciclo"))
            valores_api = {"descricao": desc, "cultura": cult_label, "dias_ciclo": dias}
            api_tokens = valores_api
            rotulo_api = desc or f"Variedade #{idx + 1}"
            subtitulo_api = " · ".join(x for x in [cult_label, f"{dias} dias" if dias else ""] if x)

        elif entidade == "parceiros":
            nome = str(it.get("nome") or "").strip()
            doc = str(it.get("cpf_cnpj") or "").strip()
            desc = str(it.get("descricao") or "").strip()
            valores_api = {"nome": nome, "cpf_cnpj": doc, "descricao": desc}
            api_tokens = valores_api
            rotulo_api = nome or doc or f"Parceiro #{idx + 1}"
            subtitulo_api = doc

        elif entidade == "grupos_produto":
            cod = str(it.get("codigo") or "").strip().upper()
            desc = str(it.get("descricao") or "").strip().upper()
            valores_api = {"codigo": cod, "descricao": desc}
            api_tokens = valores_api
            rotulo_api = f"{cod} - {desc}" if (cod and desc) else (cod or desc or f"Grupo #{idx + 1}")
            subtitulo_api = cod

        elif entidade == "produtos":
            cod = str(it.get("codigo") or "").strip().upper()
            desc = str(it.get("descricao") or "").strip().upper()
            grp_raw = str(it.get("grupo_produto_id_externo") or "").strip()
            grp_obj = None
            grp_norm = grp_raw.upper()
            for g in lookups.get("grupos_produto", []):
                if (
                    (g.id_externo and g.id_externo.strip().upper() == grp_norm)
                    or (g.codigo and g.codigo.strip().upper() == grp_norm)
                    or (g.descricao and g.descricao.strip().upper() == grp_norm)
                ):
                    grp_obj = g
                    break
            grp_label = f"{grp_obj.codigo} - {grp_obj.descricao}" if grp_obj else grp_raw
            valores_api = {"codigo": cod, "descricao": desc, "grupo_produto": grp_label}
            api_tokens = valores_api
            rotulo_api = f"{cod} - {desc}" if (cod and desc) else (cod or desc or f"Produto #{idx + 1}")
            subtitulo_api = grp_label

        elif entidade == "operacoes":
            cod = str(it.get("codigo") or "").strip().upper()
            desc = str(it.get("descricao") or "").strip().upper()
            tipo_norm = _normalizar_tipo_operacao(it.get("tipo"))
            valores_api = {"codigo": cod, "descricao": desc, "tipo": tipo_norm}
            api_tokens = valores_api
            rotulo_api = f"{cod} - {desc}" if (cod and desc) else (cod or desc or f"Operação #{idx + 1}")
            subtitulo_api = tipo_norm

        elif entidade == "planejamento":
            faz_raw = str(it.get("fazenda_id_externo") or "").strip()
            faz_obj = _resolver_fazenda_por_texto(faz_raw, fazendas_list)
            faz_label = faz_obj.nome if faz_obj else faz_raw

            safra_raw = str(it.get("safra_id_externo") or "").strip()
            safra_obj = _resolver_safra_por_texto(safra_raw, lookups.get("safras", []))
            safra_label = safra_obj.nome if safra_obj else _norm_safra(safra_raw)

            ciclo_raw = str(it.get("ciclo_numero") or "").strip()
            ciclo_obj = _resolver_ciclo_por_texto(ciclo_raw, lookups.get("ciclos", []))
            ciclo_label = ciclo_obj.descricao if ciclo_obj else ciclo_raw

            cult_raw = str(it.get("cultura_id_externo") or "").strip()
            cult_obj = _resolver_cultura_por_texto(cult_raw, lookups.get("culturas", []))
            cult_label = cult_obj.descricao if cult_obj else cult_raw.upper()

            var_raw = str(it.get("variedade_id_externo") or "").strip()
            var_obj = _resolver_variedade_por_texto(var_raw, cult_obj, lookups.get("variedades", []))
            var_label = var_obj.descricao if var_obj else var_raw.upper()

            parc_raw = str(it.get("parceiro_id_externo") or "").strip()
            parc_obj = _resolver_parceiro_por_texto(parc_raw, lookups.get("parceiros", []))
            parc_label = parc_obj.nome if parc_obj else parc_raw

            tf_cod = str(it.get("talhao_fisico_codigo") or "").strip()
            pt_cod = str(it.get("pivo_talhao_codigo") or "").strip()
            t_obj, pt_obj = _resolver_talhoes_planejamento(
                faz_obj,
                pt_cod,
                tf_cod,
                id_ext,
                lookups.get("talhoes", []),
                lookups.get("pts", []),
            )
            tf_label = t_obj.codigo if t_obj else tf_cod
            pt_label = pt_obj.codigo if pt_obj else (pt_cod or tf_label)

            d_ini = _normalizar_data_integracao(it.get("data_plantio")) or ""
            d_fim = _normalizar_data_integracao(it.get("data_colheita_prevista")) or ""
            d_ini_r = _normalizar_data_integracao(it.get("data_plantio_real")) or ""
            d_fim_r = _normalizar_data_integracao(it.get("data_colheita_real")) or ""
            area = _fmt_num_str(it.get("area_planejada_ha")) if it.get("area_planejada_ha") not in (None, "") else ""
            st_val = str(it.get("status") or "").strip().upper()
            if not st_val and d_ini and not has_status_rule:
                hoje_iso = timezone.localdate().isoformat()
                ref_ini = d_ini_r or d_ini
                ref_fim = d_fim_r or d_fim
                if ref_fim and ref_fim < hoje_iso:
                    st_val = "COLHIDO"
                elif ref_ini and ref_ini <= hoje_iso:
                    st_val = "FINALIZADO"
                else:
                    st_val = "PLANEJADO"
            obs = str(it.get("observacoes") or "").strip()

            valores_api = {
                "safra": safra_label,
                "ciclo": ciclo_label,
                "cultura": cult_label,
                "variedade": var_label,
                "parceiro": parc_label,
                "pivo_talhao": pt_label,
                "data_plantio": d_ini,
                "data_colheita_prevista": d_fim,
                "data_plantio_real": d_ini_r,
                "data_colheita_real": d_fim_r,
                "area_planejada_ha": area,
                "status": st_val,
                "observacoes": obs,
            }
            api_tokens = {
                "fazenda": faz_label,
                "talhao": tf_label or pt_label,
                "pivo_talhao": pt_label,
                "safra": _norm_safra(safra_label),
                "cultura": cult_label,
                "variedade": var_label,
                "data_plantio": d_ini,
            }
            rotulo_api = f"{pt_label or tf_label or 'Pivô'} · {cult_label or 'Cultura'} · {safra_label or 'Safra'}"
            subtitulo_api = " · ".join(
                x
                for x in [
                    faz_label,
                    f"Plantio {d_ini}" if d_ini else "",
                    f"{area} ha" if area else "",
                    STATUS_PLANO_LABELS.get(st_val, st_val) if st_val else "",
                ]
                if x
            )

        match_info = _classificar_correspondencia_item(
            entidade=entidade,
            api_id_ext=id_ext,
            api_tokens=api_tokens,
            locais=locais,
            campos_corr=campos_corr,
            rotulos_corr=rotulos_corr,
            api_id_ext_anterior=id_ext_anterior,
        )

        # Avalia preview das regras automáticas considerando o registro sugerido (ou inclusão se sem match)
        sug_id = match_info.get("registro_sugerido_id")
        if sug_id:
            loc_sug = next((l for l in locais if l["id"] == sug_id), None)
            ctx_valores: Dict[str, Any] = dict((loc_sug or {}).get("valores") or {})
            for k_api, v_api in valores_api.items():
                if k_api in campos_alt_permitidos and v_api not in (None, ""):
                    ctx_valores[k_api] = v_api
            res_regras = avaliar_regras_automaticas(
                entidade, ctx_valores, contexto_execucao="MERGE", regras=regras_automaticas
            )
        else:
            res_regras = avaliar_regras_automaticas(
                entidade, valores_api, contexto_execucao="INCLUSAO", regras=regras_automaticas
            )

        item_key = f"{entidade}-{idx}-{id_ext or _norm_text(rotulo_api)[:32]}"
        itens_analisados.append({
            "item_key": item_key,
            "id_externo": id_ext,
            "id_externo_anterior": id_ext_anterior,
            "rotulo": rotulo_api,
            "subtitulo": subtitulo_api,
            "dados_api": it,
            "valores_api": valores_api,
            "regras_automaticas_aplicadas": res_regras["aplicadas"],
            **match_info,
        })

    # Remove chave interna _match_tokens antes de devolver ao frontend
    registros_locais_out = [
        {k: v for k, v in loc.items() if k != "_match_tokens"}
        for loc in locais
    ]

    return {
        "sucesso": True,
        "entidade": entidade,
        "config_merge": cfg_merge,
        "parametros_query": cfg_merge.get("parametros_query") or [],
        "catalogo_campos_alteracao": catalogo["catalogo_campos_alteracao"],
        "catalogo_campos_correspondencia": catalogo["catalogo_campos_correspondencia"],
        "total": len(itens_analisados),
        "itens": itens_analisados,
        "registros_locais": registros_locais_out,
    }


# -----------------------------------------------------------------------------
# APLICAÇÃO TRANSACIONAL DO MERGE (INCLUIR / MERGE / DESCARTAR)
# -----------------------------------------------------------------------------
def _preparar_dados_merge_com_regras(
    entidade: str,
    obj: Any,
    dados_api: Dict[str, Any],
    campos_selecionados: Set[str],
    campos_permitidos_api: Set[str],
    regras_automaticas: Optional[List[Dict[str, Any]]] = None,
) -> Tuple[Dict[str, Any], Set[str], Dict[str, Any]]:
    """
    Combina os valores atuais de `obj` com os valores da API para os campos permitidos e selecionados,
    avalia as `regras_automaticas` no contexto MERGE e retorna:
    (dados_api_efetivo, campos_efetivos_set, regras_usadas).
    """
    campos_api_ok = campos_selecionados & campos_permitidos_api
    dados_efetivos = dict(dados_api or {})
    regras_usadas: Dict[str, Any] = {}

    if not regras_automaticas:
        return (dados_efetivos, campos_api_ok, regras_usadas)

    vals_local = _extrair_valores_merge_instancia(entidade, obj)
    vals_api = _extrair_valores_merge_dados_api(entidade, dados_efetivos)
    vals_ctx: Dict[str, Any] = dict(vals_local)
    for k in campos_api_ok:
        if vals_api.get(k) not in (None, ""):
            vals_ctx[k] = vals_api[k]

    res_regras = avaliar_regras_automaticas(
        entidade=entidade,
        valores_contexto=vals_ctx,
        contexto_execucao="MERGE",
        regras=regras_automaticas,
    )

    mapa_api = CAMPO_MERGE_PARA_DADOS_API.get(entidade) or {}
    campos_efetivos = set(campos_api_ok)
    for campo_dest, val_dest in res_regras["overrides"].items():
        if campo_dest in campos_selecionados:
            api_key = mapa_api.get(campo_dest)
            if api_key:
                dados_efetivos[api_key] = val_dest
            campos_efetivos.add(campo_dest)
            regras_usadas[campo_dest] = res_regras["aplicadas"][campo_dest]

    return (dados_efetivos, campos_efetivos, regras_usadas)


def _aplicar_campos_merge_registro(
    entidade: str,
    registro_id: str,
    campos_autorizados: List[str],
    vincular_id_externo: bool,
    id_externo_api: str,
    dados_api: Dict[str, Any],
    user: Any,
    campos_permitidos_api: Optional[Set[str]] = None,
    regras_automaticas: Optional[List[Dict[str, Any]]] = None,
) -> Tuple[Any, Dict[str, Any], Dict[str, Any], List[Dict[str, Any]], bool, Dict[str, Any]]:
    """
    Aplica somente os campos autorizados (permitidos pela config da API + regras automáticas disparadas)
    sobre o registro local informado, retornando (obj, estado_anterior, estado_novo, alteracoes, vinculou_id, regras_usadas).
    """
    from apps.operations.models import (
        Ciclo,
        Cultura,
        GrupoProduto,
        Operacao,
        Parceiro,
        PlanoOperacional,
        Produto,
        Safra,
        Variedade,
    )
    from apps.pivots.models import Fazenda, Pivo, PivoTalhao, Talhao

    campos_sel_set = set(campos_autorizados)
    permitidos_set = set(campos_permitidos_api) if campos_permitidos_api is not None else set(campos_sel_set)
    vinculou_id = False
    regras_usadas: Dict[str, Any] = {}

    if entidade == "fazendas":
        obj = Fazenda.objects.get(id=registro_id)
        estado_ant = capturar_estado_instancia(obj)
        dados_api, campos_set, regras_usadas = _preparar_dados_merge_com_regras(
            entidade, obj, dados_api, campos_sel_set, permitidos_set, regras_automaticas
        )
        if "nome" in campos_set:
            val = str(dados_api.get("nome") or "").strip()
            if val:
                obj.nome = val[:150]
        if "filial" in campos_set:
            fil = _norm_digits(dados_api.get("filial") or "")[:6]
            if fil:
                obj.filial = fil
        if vincular_id_externo and id_externo_api:
            vinculou_id = aplicar_troca_id_externo_segura(
                Fazenda, obj, id_externo_api, max_len=50, nome_entidade="Fazendas"
            )
        obj.save()

    elif entidade == "talhoes_fisicos":
        obj = Talhao.objects.select_related("fazenda").get(id=registro_id)
        estado_ant = capturar_estado_instancia(obj)
        dados_api, campos_set, regras_usadas = _preparar_dados_merge_com_regras(
            entidade, obj, dados_api, campos_sel_set, permitidos_set, regras_automaticas
        )
        if "codigo" in campos_set:
            val = str(dados_api.get("codigo") or "").strip()
            if val:
                obj.codigo = val[:50]
        if "descricao" in campos_set:
            val = str(dados_api.get("descricao") or "").strip()
            if val:
                obj.descricao = val[:255]
                obj.nome = val[:100]
        if "area_ha" in campos_set:
            area = _normalizar_float_integracao(dados_api.get("area_ha"))
            if area > 0:
                obj.area_ha = area
        if "fazenda" in campos_set:
            faz = _resolver_fazenda_por_texto(str(dados_api.get("fazenda_id_externo") or ""), list(Fazenda.objects.all()))
            if faz:
                obj.fazenda = faz
        if "condicao_irrigacao" in campos_set:
            ci = _normalizar_condicao_irrigacao(dados_api.get("condicao_irrigacao"))
            if ci:
                obj.condicao_irrigacao = ci
                if ci == "SEQUEIRO":
                    obj.tipo_irrigacao = ""
        if "tipo_irrigacao" in campos_set:
            ti = _normalizar_tipo_irrigacao(dados_api.get("tipo_irrigacao"))
            if ti and obj.condicao_irrigacao != "SEQUEIRO":
                obj.tipo_irrigacao = ti
        if vincular_id_externo and id_externo_api:
            vinculou_id = aplicar_troca_id_externo_segura(
                Talhao, obj, id_externo_api, max_len=50, nome_entidade="Talhões Físicos"
            )
        obj.save()

    elif entidade == "talhoes":
        obj = PivoTalhao.objects.select_related("fazenda", "pivo_fisico").get(id=registro_id)
        estado_ant = capturar_estado_instancia(obj)
        dados_api, campos_set, regras_usadas = _preparar_dados_merge_com_regras(
            entidade, obj, dados_api, campos_sel_set, permitidos_set, regras_automaticas
        )
        if "codigo" in campos_set:
            val = str(dados_api.get("codigo") or "").strip()
            if val:
                obj.codigo = val[:50]
        if "descricao" in campos_set:
            val = str(dados_api.get("descricao") or "").strip()
            if val:
                obj.descricao = val[:255]
                obj.nome = val[:100]
        if "area_ha" in campos_set:
            area = _normalizar_float_integracao(dados_api.get("area_ha"))
            if area > 0:
                obj.area_ha = area
        if "fazenda" in campos_set:
            faz = _resolver_fazenda_por_texto(str(dados_api.get("fazenda_id_externo") or ""), list(Fazenda.objects.all()))
            if faz:
                obj.fazenda = faz
        if "pivo_fisico" in campos_set:
            pf_raw = str(dados_api.get("id_externo_fisico") or "").strip()
            if pf_raw:
                pf = Talhao.objects.filter(id_externo=pf_raw[:50]).first() or Talhao.objects.filter(codigo__iexact=pf_raw[:50]).first()
                if pf:
                    obj.pivo_fisico = pf
        if "condicao_irrigacao" in campos_set:
            ci = _normalizar_condicao_irrigacao(dados_api.get("condicao_irrigacao"))
            if ci:
                obj.condicao_irrigacao = ci
                if ci == "SEQUEIRO":
                    obj.tipo_irrigacao = ""
        if "tipo_irrigacao" in campos_set:
            ti = _normalizar_tipo_irrigacao(dados_api.get("tipo_irrigacao"))
            if ti and obj.condicao_irrigacao != "SEQUEIRO":
                obj.tipo_irrigacao = ti
        if vincular_id_externo and id_externo_api:
            vinculou_id = aplicar_troca_id_externo_segura(
                PivoTalhao, obj, id_externo_api, max_len=50, nome_entidade="Talhões"
            )
        obj.save()

    elif entidade == "safras":
        obj = Safra.objects.get(id=registro_id)
        estado_ant = capturar_estado_instancia(obj)
        dados_api, campos_set, regras_usadas = _preparar_dados_merge_com_regras(
            entidade, obj, dados_api, campos_sel_set, permitidos_set, regras_automaticas
        )
        if "nome" in campos_set:
            val = str(dados_api.get("nome") or "").strip()
            if val:
                obj.nome = val[:50]
        if "descricao" in campos_set:
            val = str(dados_api.get("descricao") or "").strip()
            if val:
                obj.descricao = val[:255]
        if "data_inicio" in campos_set:
            d = _normalizar_data_integracao(dados_api.get("data_inicio"))
            if d:
                obj.data_inicio = d
        if "data_fim" in campos_set:
            d = _normalizar_data_integracao(dados_api.get("data_fim"))
            if d:
                obj.data_fim = d
        if vincular_id_externo and id_externo_api:
            vinculou_id = aplicar_troca_id_externo_segura(
                Safra, obj, id_externo_api, max_len=50, nome_entidade="Safras"
            )
        obj.save()

    elif entidade == "culturas":
        obj = Cultura.objects.get(id=registro_id)
        estado_ant = capturar_estado_instancia(obj)
        dados_api, campos_set, regras_usadas = _preparar_dados_merge_com_regras(
            entidade, obj, dados_api, campos_sel_set, permitidos_set, regras_automaticas
        )
        if "descricao" in campos_set:
            val = str(dados_api.get("descricao") or "").strip()
            if val:
                obj.descricao = val[:255]
        if "descricao_abreviada" in campos_set:
            val = str(dados_api.get("descricao_abreviada") or "").strip()
            if val:
                obj.descricao_abreviada = val[:100]
        if "dias_ciclo" in campos_set:
            dc = _normalizar_int_positivo_integracao(dados_api.get("dias_ciclo"))
            if dc is not None:
                obj.dias_ciclo = dc
        if vincular_id_externo and id_externo_api:
            vinculou_id = aplicar_troca_id_externo_segura(
                Cultura, obj, id_externo_api, max_len=100, nome_entidade="Culturas"
            )
        obj.save()

    elif entidade == "variedades":
        obj = Variedade.objects.select_related("cultura").get(id=registro_id)
        estado_ant = capturar_estado_instancia(obj)
        dados_api, campos_set, regras_usadas = _preparar_dados_merge_com_regras(
            entidade, obj, dados_api, campos_sel_set, permitidos_set, regras_automaticas
        )
        if "descricao" in campos_set:
            val = str(dados_api.get("descricao") or "").strip()
            if val:
                obj.descricao = val[:255]
        if "cultura" in campos_set:
            c = _resolver_cultura_por_texto(str(dados_api.get("cultura_id_externo") or ""), list(Cultura.objects.all()))
            if c:
                obj.cultura = c
        if "dias_ciclo" in campos_set:
            dc = _normalizar_int_positivo_integracao(dados_api.get("dias_ciclo"))
            if dc is not None:
                obj.dias_ciclo = dc
        if vincular_id_externo and id_externo_api:
            vinculou_id = aplicar_troca_id_externo_segura(
                Variedade, obj, id_externo_api, max_len=100, nome_entidade="Variedades"
            )
        obj.save()

    elif entidade == "parceiros":
        obj = Parceiro.objects.get(id=registro_id)
        estado_ant = capturar_estado_instancia(obj)
        dados_api, campos_set, regras_usadas = _preparar_dados_merge_com_regras(
            entidade, obj, dados_api, campos_sel_set, permitidos_set, regras_automaticas
        )
        if "nome" in campos_set:
            val = str(dados_api.get("nome") or "").strip()
            if val:
                obj.nome = val[:180]
        if "cpf_cnpj" in campos_set:
            val = str(dados_api.get("cpf_cnpj") or "").strip()
            if val:
                obj.cpf_cnpj = val[:20]
        if "descricao" in campos_set:
            val = str(dados_api.get("descricao") or "").strip()
            if val:
                obj.descricao = val
        if vincular_id_externo and id_externo_api:
            vinculou_id = aplicar_troca_id_externo_segura(
                Parceiro, obj, id_externo_api, max_len=100, nome_entidade="Parceiros"
            )
        obj.save()

    elif entidade == "grupos_produto":
        obj = GrupoProduto.objects.get(id=registro_id)
        estado_ant = capturar_estado_instancia(obj)
        dados_api, campos_set, regras_usadas = _preparar_dados_merge_com_regras(
            entidade, obj, dados_api, campos_sel_set, permitidos_set, regras_automaticas
        )
        if "codigo" in campos_set:
            val = str(dados_api.get("codigo") or "").strip().upper()[:50]
            if val and not GrupoProduto.objects.filter(codigo__iexact=val).exclude(id=obj.id).exists():
                obj.codigo = val
        if "descricao" in campos_set:
            val = str(dados_api.get("descricao") or "").strip().upper()[:255]
            if val:
                obj.descricao = val
        if vincular_id_externo and id_externo_api:
            vinculou_id = aplicar_troca_id_externo_segura(
                GrupoProduto, obj, id_externo_api, max_len=100, nome_entidade="Grupos de Produto"
            )
        obj.save()

    elif entidade == "produtos":
        obj = Produto.objects.select_related("grupo_produto").get(id=registro_id)
        estado_ant = capturar_estado_instancia(obj)
        dados_api, campos_set, regras_usadas = _preparar_dados_merge_com_regras(
            entidade, obj, dados_api, campos_sel_set, permitidos_set, regras_automaticas
        )
        if "codigo" in campos_set:
            val = str(dados_api.get("codigo") or "").strip().upper()[:50]
            if val and not Produto.objects.filter(codigo__iexact=val).exclude(id=obj.id).exists():
                obj.codigo = val
        if "descricao" in campos_set:
            val = str(dados_api.get("descricao") or "").strip().upper()[:255]
            if val:
                obj.descricao = val
        if "grupo_produto" in campos_set:
            grp_raw = str(dados_api.get("grupo_produto_id_externo") or "").strip()
            if grp_raw:
                grp = (
                    GrupoProduto.objects.filter(id_externo__iexact=grp_raw[:100]).first()
                    or GrupoProduto.objects.filter(codigo__iexact=grp_raw[:50]).first()
                    or GrupoProduto.objects.filter(descricao__iexact=grp_raw[:255]).first()
                )
                if grp:
                    obj.grupo_produto = grp
        if vincular_id_externo and id_externo_api:
            vinculou_id = aplicar_troca_id_externo_segura(
                Produto, obj, id_externo_api, max_len=100, nome_entidade="Produtos"
            )
        obj.save()

    elif entidade == "operacoes":
        obj = Operacao.objects.get(id=registro_id)
        estado_ant = capturar_estado_instancia(obj)
        dados_api, campos_set, regras_usadas = _preparar_dados_merge_com_regras(
            entidade, obj, dados_api, campos_sel_set, permitidos_set, regras_automaticas
        )
        if "codigo" in campos_set:
            val = str(dados_api.get("codigo") or "").strip().upper()[:50]
            if val and not Operacao.objects.filter(codigo__iexact=val).exclude(id=obj.id).exists():
                obj.codigo = val
        if "descricao" in campos_set:
            val = str(dados_api.get("descricao") or "").strip().upper()[:255]
            if val:
                obj.descricao = val
        if "tipo" in campos_set:
            tipo_norm = _normalizar_tipo_operacao(dados_api.get("tipo"))
            if tipo_norm:
                obj.tipo = tipo_norm
        if vincular_id_externo and id_externo_api:
            vinculou_id = aplicar_troca_id_externo_segura(
                Operacao, obj, id_externo_api, max_len=100, nome_entidade="Operações"
            )
        obj.save()

    elif entidade == "planejamento":
        from apps.operations.planning_permissions import validar_permissao_alteracao_plano

        obj = PlanoOperacional.objects.select_related(
            "fazenda", "talhao", "pivo_talhao", "safra", "ciclo", "cultura", "variedade", "parceiro"
        ).get(id=registro_id)
        estado_ant = capturar_estado_instancia(obj)
        dados_api, campos_set, regras_usadas = _preparar_dados_merge_com_regras(
            entidade, obj, dados_api, campos_sel_set, permitidos_set, regras_automaticas
        )
        validated_for_perm: Dict[str, Any] = {}

        if "safra" in campos_set:
            safra_raw = str(dados_api.get("safra_id_externo") or "").strip()
            if safra_raw:
                safra = _resolver_safra_por_texto(safra_raw, list(Safra.objects.all()))
                if not safra:
                    safra_fmt = _norm_safra(safra_raw)
                    safra, _ = Safra.objects.get_or_create(
                        nome=safra_fmt, defaults={"descricao": f"Safra {safra_fmt}", "ativa": True}
                    )
                validated_for_perm["safra"] = safra

        if "ciclo" in campos_set:
            ciclo_raw = str(dados_api.get("ciclo_numero") or "").strip()
            if ciclo_raw:
                ciclo = _resolver_ciclo_por_texto(ciclo_raw, list(Ciclo.objects.all()))
                if ciclo:
                    validated_for_perm["ciclo"] = ciclo

        cultura_resolved = obj.cultura
        if "cultura" in campos_set:
            cult_raw = str(dados_api.get("cultura_id_externo") or "").strip()
            if cult_raw:
                cult = _resolver_cultura_por_texto(cult_raw, list(Cultura.objects.all()))
                if not cult:
                    cult = Cultura.objects.create(
                        descricao=cult_raw.upper()[:255],
                        descricao_abreviada=cult_raw.upper()[:100],
                        id_externo=cult_raw[:100] if cult_raw.isdigit() else "",
                    )
                cultura_resolved = cult
                validated_for_perm["cultura"] = cult

        if "variedade" in campos_set:
            var_raw = str(dados_api.get("variedade_id_externo") or "").strip()
            if var_raw:
                var = _resolver_variedade_por_texto(var_raw, cultura_resolved, list(Variedade.objects.all()))
                if not var and cultura_resolved:
                    var = Variedade.objects.create(
                        descricao=var_raw.upper()[:255],
                        cultura=cultura_resolved,
                        id_externo=var_raw[:100] if var_raw.isdigit() else "",
                        ativo=True,
                    )
                if var:
                    validated_for_perm["variedade"] = var

        if "parceiro" in campos_set:
            parc_raw = str(dados_api.get("parceiro_id_externo") or "").strip()
            if parc_raw:
                parc = _resolver_parceiro_por_texto(parc_raw, list(Parceiro.objects.all()))
                if parc:
                    validated_for_perm["parceiro"] = parc

        if "pivo_talhao" in campos_set:
            pt_cod = str(dados_api.get("pivo_talhao_codigo") or "").strip()
            tf_cod = str(dados_api.get("talhao_fisico_codigo") or "").strip()
            t_obj, pt_obj = _resolver_talhoes_planejamento(
                obj.fazenda,
                pt_cod,
                tf_cod,
                id_externo_api,
                list(Talhao.objects.filter(fazenda=obj.fazenda)) if obj.fazenda else list(Talhao.objects.all()),
                list(PivoTalhao.objects.filter(fazenda=obj.fazenda)) if obj.fazenda else list(PivoTalhao.objects.all()),
            )
            if pt_obj:
                validated_for_perm["pivo_talhao"] = pt_obj
            if t_obj:
                obj.talhao = t_obj
                pivo = Pivo.objects.filter(fazenda=obj.fazenda, talhao=t_obj).first()
                if pivo:
                    obj.pivo = pivo

        if "data_plantio" in campos_set:
            d = _normalizar_data_integracao(dados_api.get("data_plantio"))
            if d:
                validated_for_perm["data_plantio"] = d

        if "data_colheita_prevista" in campos_set:
            d = _normalizar_data_integracao(dados_api.get("data_colheita_prevista"))
            if d:
                validated_for_perm["data_colheita_prevista"] = d

        if "data_plantio_real" in campos_set:
            d = _normalizar_data_integracao(dados_api.get("data_plantio_real"))
            if d:
                validated_for_perm["data_plantio_real"] = d

        if "data_colheita_real" in campos_set:
            d = _normalizar_data_integracao(dados_api.get("data_colheita_real"))
            if d:
                validated_for_perm["data_colheita_real"] = d

        if "area_planejada_ha" in campos_set:
            area = _normalizar_float_integracao(dados_api.get("area_planejada_ha"))
            if area > 0:
                validated_for_perm["area_planejada_ha"] = area

        if "status" in campos_set:
            st = str(dados_api.get("status") or "").strip().upper()
            if not st:
                d_ini = _normalizar_data_integracao(dados_api.get("data_plantio"))
                d_fim = _normalizar_data_integracao(dados_api.get("data_colheita_prevista"))
                d_ini_r = _normalizar_data_integracao(dados_api.get("data_plantio_real"))
                d_fim_r = _normalizar_data_integracao(dados_api.get("data_colheita_real"))
                hoje_iso = timezone.localdate().isoformat()
                ref_ini = d_ini_r or d_ini
                ref_fim = d_fim_r or d_fim
                if ref_fim and ref_fim < hoje_iso:
                    st = "COLHIDO"
                elif ref_ini and ref_ini <= hoje_iso:
                    st = "FINALIZADO"
                elif d_ini:
                    st = "PLANEJADO"
            if st in STATUS_PLANO_LABELS:
                validated_for_perm["status"] = st

        if "observacoes" in campos_set:
            obs = str(dados_api.get("observacoes") or "").strip()
            if obs:
                validated_for_perm["observacoes"] = obs

        # Respeita também permissões granulares por status/campo da tela de Planejamento
        if user is not None and validated_for_perm:
            validar_permissao_alteracao_plano(user, obj, validated_for_perm)

        for field_name, field_val in validated_for_perm.items():
            setattr(obj, field_name, field_val)

        if vincular_id_externo and id_externo_api:
            vinculou_id = aplicar_troca_id_externo_segura(
                PlanoOperacional, obj, id_externo_api, max_len=100, nome_entidade="Planejamento"
            )

        obj.save()

    else:
        raise ValueError(f"Entidade '{entidade}' não suportada para merge.")

    obj.refresh_from_db()
    estado_novo = capturar_estado_instancia(obj)
    alteracoes = calcular_alteracoes(estado_ant, estado_novo, instance=obj)
    return (obj, estado_ant, estado_novo, alteracoes, vinculou_id, regras_usadas)


def aplicar_merge_entidade(
    entidade: str,
    operacoes: List[Dict[str, Any]],
    user: Any = None,
    request: Any = None,
) -> Dict[str, Any]:
    """
    Executa em transação atômica as decisões confirmadas pelo usuário no Fluxo de Conciliação:
    - INCLUIR: cria novos registros via fluxo padrão (sem exigir justificativa, obs padrão de integração)
    - MERGE: atualiza apenas os campos confirmados ∩ (campos_alteracao_permitidos ∪ regras_automaticas)
             (+ id_externo opcional), exigindo justificativa (HTTP 428) SE algum campo alterado no Merge
             estiver configurado no Log de Alterações para exigir justificativa.
    - DESCARTAR: ignora o item.
    """
    if entidade not in MERGE_ENTIDADES_CATALOGO:
        raise ValueError(f"Entidade '{entidade}' não suportada para conciliação/merge.")
    if not isinstance(operacoes, list) or len(operacoes) == 0:
        return {
            "sucesso": False,
            "detail": "Nenhuma operação enviada para conciliação.",
            "total_incluidos": 0,
            "total_atualizados": 0,
            "total_descartados": 0,
            "total_vinculados_id_externo": 0,
            "erros": [],
        }

    meta = MERGE_ENTIDADES_CATALOGO[entidade]
    tabela_auditoria = meta["tabela_auditoria"]
    cfg_merge = get_merge_config_entidade(entidade)
    campos_permitidos_api = set(cfg_merge["campos_alteracao_permitidos"])
    regras_automaticas = cfg_merge.get("regras_automaticas") or []
    campos_destino_regras_merge = {
        r["campo_destino"]
        for r in regras_automaticas
        if r.get("ativa", True) and r.get("aplicar_em") in ("MERGE", "AMBOS")
    }

    itens_para_incluir: List[Dict[str, Any]] = []
    ops_merge: List[Dict[str, Any]] = []
    total_descartados = 0

    for op in operacoes:
        if not isinstance(op, dict):
            continue
        acao = str(op.get("acao") or "").strip().upper()
        if acao == "DESCARTAR":
            total_descartados += 1
        elif acao == "INCLUIR":
            dados_api = op.get("dados_api")
            if isinstance(dados_api, dict):
                itens_para_incluir.append(dados_api)
        elif acao == "MERGE":
            ops_merge.append(op)

    total_incluidos = 0
    total_atualizados = 0
    total_vinculados_id = 0
    erros: List[Dict[str, Any]] = []

    with transaction.atomic():
        # 1. Executa operações de MERGE (atualização assistida)
        registros_atualizados_log: List[
            Tuple[Any, Dict[str, Any], Dict[str, Any], List[Dict[str, Any]], bool, Dict[str, Any]]
        ] = []
        todas_alteracoes_merge: List[Dict[str, Any]] = []

        for op in ops_merge:
            reg_id = str(op.get("registro_local_id") or "").strip()
            dados_api = op.get("dados_api") or {}
            raw_campos = op.get("campos_selecionados") or []
            vincular_id = bool(op.get("vincular_id_externo", False))
            id_ext = str(op.get("id_externo") or dados_api.get("id_externo") or "").strip()

            if not reg_id:
                erros.append({"item": str(op.get("rotulo") or "Registro"), "erro": "Nenhum registro local vinculado para merge."})
                continue

            # Interseção estrita com os campos permitidos na configuração da API + alvos de regras ativas
            campos_autorizados = [
                str(c).strip()
                for c in raw_campos
                if str(c).strip() in (campos_permitidos_api | campos_destino_regras_merge)
            ]
            if not campos_autorizados and not (vincular_id and id_ext):
                continue

            try:
                obj, est_ant, est_novo, alts, vinculou, regras_usadas = _aplicar_campos_merge_registro(
                    entidade=entidade,
                    registro_id=reg_id,
                    campos_autorizados=campos_autorizados,
                    vincular_id_externo=vincular_id,
                    id_externo_api=id_ext,
                    dados_api=dados_api,
                    user=user,
                    campos_permitidos_api=campos_permitidos_api,
                    regras_automaticas=regras_automaticas,
                )
                if alts or vinculou:
                    registros_atualizados_log.append((obj, est_ant, est_novo, alts, vinculou, regras_usadas))
                    todas_alteracoes_merge.extend(alts)
                    total_atualizados += 1
                    if vinculou:
                        total_vinculados_id += 1
            except Exception as exc:
                # Propaga PermissionDenied imediatamente para manter HTTP 403
                from rest_framework.exceptions import PermissionDenied
                if isinstance(exc, PermissionDenied):
                    raise
                erros.append({"item": str(op.get("rotulo") or reg_id), "erro": str(exc)})

        # 2. Validação de Justificativa Obrigatória EXCLUSIVA do fluxo de Merge/Atualização:
        #    Se algum campo alterado exigir justificativa e não vier header X-Audit-Justification,
        #    levanta JustificativaObrigatoriaError (HTTP 428) e faz rollback automático da transação!
        justificativa_lote: Optional[str] = None
        campos_justificados_lote: List[str] = []
        if todas_alteracoes_merge:
            justificativa_lote, campos_justificados_lote = validar_justificativa_alteracao(
                request,
                tabela_auditoria,
                todas_alteracoes_merge,
            )

        # 3. Grava AuditLog detalhado de cada registro atualizado via Merge
        for obj, est_ant, est_novo, alts, vinculou, regras_usadas in registros_atualizados_log:
            ent_nome = obter_identificador_entidade(obj)
            trocou_id = bool(vinculou and str(est_ant.get("id_externo") or "").strip())
            detalhes_extras: Dict[str, Any] = {
                "origem": "MERGE_INTEGRACAO_API",
                "entidade_integracao": entidade,
                "vinculou_id_externo": vinculou,
                "trocou_id_externo": trocou_id,
                "resumo": (
                    f"Atualizado via Merge de Integração API ({ent_nome})"
                    + (
                        " + atualização de ID Externo"
                        if trocou_id
                        else (" + vínculo de ID Externo" if vinculou else "")
                    )
                ),
            }
            if regras_usadas:
                detalhes_extras["regras_automaticas_aplicadas"] = regras_usadas
            if justificativa_lote:
                detalhes_extras["justificativa_alteracao"] = justificativa_lote
            if campos_justificados_lote:
                detalhes_extras["campos_justificados"] = campos_justificados_lote

            registrar_log(
                tabela=tabela_auditoria,
                entidade_id=str(obj.id),
                acao="UPDATE",
                request=request,
                usuario=user if request is None else None,
                entidade_nome=ent_nome,
                alteracoes=alts,
                dados_anteriores=est_ant,
                dados_novos=est_novo,
                detalhes_extras=detalhes_extras,
            )

        # 4. Executa operações de INCLUIR (fluxo padrão de inclusão, sem exigir justificativa)
        if itens_para_incluir:
            res_inc = executar_importacao_itens(
                entidade=entidade,
                itens=itens_para_incluir,
                sobrescrever_existentes=False,
                usuario=user,
            )
            total_incluidos = int(res_inc.get("total_criados") or 0)
            for err_item in res_inc.get("erros") or []:
                erros.append(err_item if isinstance(err_item, dict) else {"item": entidade, "erro": str(err_item)})

    return {
        "sucesso": True,
        "entidade": entidade,
        "total_incluidos": total_incluidos,
        "total_atualizados": total_atualizados,
        "total_descartados": total_descartados,
        "total_vinculados_id_externo": total_vinculados_id,
        "justificativa_registrada": bool(justificativa_lote),
        "erros": erros,
    }
