"""
Controle granular de permissões por Status e por Campo para a tela de Planejamento (PlanoOperacional).

Opera sempre como interseção/refinamento da matriz padrão do módulo `planejamento`
(Administração > Grupos -> PermissaoModulo):
- Administradores (`is_superuser`, `is_staff`, `grupo.is_admin_padrao`) sempre possuem acesso irrestrito.
- Usuários/Grupos sem `pode_incluir`, `pode_alterar` ou `pode_excluir` no grupo padrão
  NUNCA podem receber essa ação via permissão granular (nem na seleção da UI nem na execução).
- Quando `ativo=False` (padrão inicial), o sistema mantém 100% do comportamento da matriz padrão.
"""

import json
import uuid
from decimal import Decimal
from typing import Any, Dict, List, Optional, Set, Tuple

from django.contrib.auth.models import User
from rest_framework.exceptions import PermissionDenied

from apps.core.models import GrupoPermissao, ParametroSistema, PermissaoModulo
from apps.core.permissions import check_user_module_permission, is_user_admin

PLANEJAMENTO_PERMISSOES_PARAM_KEY = "planejamento_permissoes_status_config"

PLANEJAMENTO_STATUS_CATALOGO: List[Dict[str, str]] = [
    {"codigo": "RASCUNHO", "rotulo": "Rascunho"},
    {"codigo": "PLANEJADO", "rotulo": "Planejado"},
    {"codigo": "FINALIZADO", "rotulo": "Plantado"},
    {"codigo": "COLHIDO", "rotulo": "Colhido"},
    {"codigo": "CANCELADO", "rotulo": "Cancelado"},
]

PLANEJAMENTO_STATUS_CODES: List[str] = [s["codigo"] for s in PLANEJAMENTO_STATUS_CATALOGO]
PLANEJAMENTO_STATUS_LABELS: Dict[str, str] = {s["codigo"]: s["rotulo"] for s in PLANEJAMENTO_STATUS_CATALOGO}

PLANEJAMENTO_CAMPOS_CATALOGO: List[Dict[str, str]] = [
    {"campo": "ciclo", "rotulo": "Ciclo"},
    {"campo": "safra", "rotulo": "Safra"},
    {"campo": "pivo_talhao", "rotulo": "Talhão / Subdivisão"},
    {"campo": "cultura", "rotulo": "Cultura"},
    {"campo": "variedade", "rotulo": "Variedade"},
    {"campo": "parceiro", "rotulo": "Parceiro"},
    {"campo": "data_plantio", "rotulo": "Data de Plantio Prevista"},
    {"campo": "data_colheita_prevista", "rotulo": "Previsão de Colheita"},
    {"campo": "data_plantio_real", "rotulo": "Data de Plantio Real"},
    {"campo": "data_colheita_real", "rotulo": "Data de Colheita Real"},
    {"campo": "area_planejada_ha", "rotulo": "Área Planejada (ha)"},
    {"campo": "status", "rotulo": "Status"},
    {"campo": "observacoes", "rotulo": "Observações"},
    {"campo": "geojson_snapshot", "rotulo": "Shape / Mapa da Cultura"},
]

PLANEJAMENTO_CAMPOS_CODES: List[str] = [c["campo"] for c in PLANEJAMENTO_CAMPOS_CATALOGO]
PLANEJAMENTO_CAMPOS_LABELS: Dict[str, str] = {c["campo"]: c["rotulo"] for c in PLANEJAMENTO_CAMPOS_CATALOGO}

_FK_FIELDS = {"ciclo", "safra", "pivo_talhao", "cultura", "variedade", "parceiro"}
_DATE_FIELDS = {"data_plantio", "data_colheita_prevista", "data_plantio_real", "data_colheita_real"}
_DECIMAL_FIELDS = {"area_planejada_ha"}


def _default_status_bindings() -> Dict[str, Dict[str, List[str]]]:
    return {st: {"grupos": [], "usuarios": []} for st in PLANEJAMENTO_STATUS_CODES}


def _default_config() -> Dict[str, Any]:
    return {
        "ativo": False,
        "inclusao_por_status": _default_status_bindings(),
        "regras_alteracao": [],
        "exclusao_por_status": _default_status_bindings(),
    }


def listar_alvos_elegiveis_planejamento() -> Dict[str, Any]:
    """
    Lista grupos e usuários ativos não-administradores juntamente com as permissões base
    que cada um possui no módulo `planejamento` na matriz padrão (Administração > Grupos).
    """
    perms_by_grupo: Dict[str, PermissaoModulo] = {}
    for pm in PermissaoModulo.objects.filter(modulo="planejamento").select_related("grupo"):
        perms_by_grupo[str(pm.grupo_id)] = pm

    grupos_out: List[Dict[str, Any]] = []
    elegibilidade_grupos: Dict[str, Set[str]] = {
        "incluir": set(),
        "alterar": set(),
        "excluir": set(),
    }

    for g in GrupoPermissao.objects.filter(ativo=True, is_admin_padrao=False).order_by("nome"):
        gid = str(g.id)
        pm = perms_by_grupo.get(gid)
        pode_incluir = bool(pm.pode_incluir) if pm else False
        pode_alterar = bool(pm.pode_alterar) if pm else False
        pode_excluir = bool(pm.pode_excluir) if pm else False

        if pode_incluir:
            elegibilidade_grupos["incluir"].add(gid)
        if pode_alterar:
            elegibilidade_grupos["alterar"].add(gid)
        if pode_excluir:
            elegibilidade_grupos["excluir"].add(gid)

        grupos_out.append({
            "id": gid,
            "nome": g.nome,
            "cor": g.cor or "#3B82F6",
            "pode_incluir": pode_incluir,
            "pode_alterar": pode_alterar,
            "pode_excluir": pode_excluir,
        })

    usuarios_out: List[Dict[str, Any]] = []
    elegibilidade_usuarios: Dict[str, Set[str]] = {
        "incluir": set(),
        "alterar": set(),
        "excluir": set(),
    }

    qs_users = (
        User.objects.filter(is_active=True, is_superuser=False, is_staff=False)
        .select_related("profile", "profile__grupo")
        .order_by("first_name", "last_name", "username")
    )
    for u in qs_users:
        profile = getattr(u, "profile", None)
        if not profile or not getattr(profile, "ativo", True):
            continue
        grupo = getattr(profile, "grupo", None)
        if not grupo or not grupo.ativo:
            continue
        # Administradores padrão sempre possuem acesso irrestrito e não entram em restrições granulares
        if grupo.is_admin_padrao:
            continue

        gid = str(grupo.id)
        uid = str(u.id)
        pm = perms_by_grupo.get(gid)
        pode_incluir = bool(pm.pode_incluir) if pm else False
        pode_alterar = bool(pm.pode_alterar) if pm else False
        pode_excluir = bool(pm.pode_excluir) if pm else False

        if pode_incluir:
            elegibilidade_usuarios["incluir"].add(uid)
        if pode_alterar:
            elegibilidade_usuarios["alterar"].add(uid)
        if pode_excluir:
            elegibilidade_usuarios["excluir"].add(uid)

        nome_completo = (u.get_full_name() or "").strip() or u.username
        usuarios_out.append({
            "id": uid,
            "nome": nome_completo,
            "email": u.email or "",
            "username": u.username,
            "grupo_id": gid,
            "grupo_nome": grupo.nome,
            "pode_incluir": pode_incluir,
            "pode_alterar": pode_alterar,
            "pode_excluir": pode_excluir,
        })

    return {
        "grupos": grupos_out,
        "usuarios": usuarios_out,
        "elegibilidade_grupos": elegibilidade_grupos,
        "elegibilidade_usuarios": elegibilidade_usuarios,
    }


def normalizar_config_permissoes(
    raw: Any,
    elegibilidade: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    """
    Sanitiza e padroniza o payload de configuração de permissões granulares do Planejamento.
    Quando `elegibilidade` é fornecida (ao salvar), remove qualquer vínculo de grupo/usuário
    que não possua a ação correspondente liberada no grupo padrão.
    """
    if not isinstance(raw, dict):
        return _default_config()

    valid_statuses = set(PLANEJAMENTO_STATUS_CODES)
    valid_fields = set(PLANEJAMENTO_CAMPOS_CODES)

    eg_g = elegibilidade.get("elegibilidade_grupos") if elegibilidade else None
    eg_u = elegibilidade.get("elegibilidade_usuarios") if elegibilidade else None

    def _clean_bindings(section_raw: Any, acao: str) -> Dict[str, Dict[str, List[str]]]:
        out = _default_status_bindings()
        if not isinstance(section_raw, dict):
            return out
        for st in PLANEJAMENTO_STATUS_CODES:
            entry = section_raw.get(st)
            if not isinstance(entry, dict):
                continue
            raw_g = entry.get("grupos") or []
            raw_u = entry.get("usuarios") or []
            grupos_clean = list(dict.fromkeys(str(x).strip() for x in raw_g if str(x).strip()))
            usuarios_clean = list(dict.fromkeys(str(x).strip() for x in raw_u if str(x).strip()))
            if eg_g is not None:
                grupos_clean = [g for g in grupos_clean if g in eg_g[acao]]
            if eg_u is not None:
                usuarios_clean = [u for u in usuarios_clean if u in eg_u[acao]]
            out[st] = {"grupos": grupos_clean, "usuarios": usuarios_clean}
        return out

    regras_out: List[Dict[str, Any]] = []
    raw_regras = raw.get("regras_alteracao") or []
    if isinstance(raw_regras, list):
        for r in raw_regras:
            if not isinstance(r, dict):
                continue
            st = str(r.get("status") or "").strip().upper()
            if st not in valid_statuses:
                continue

            # Suporta tanto o formato novo multi-alvo (grupos/usuarios) quanto o formato legado (alvo_tipo/alvo_id)
            raw_grupos = list(r.get("grupos") or [])
            raw_usuarios = list(r.get("usuarios") or [])
            legacy_tipo = str(r.get("alvo_tipo") or "").strip().lower()
            legacy_id = str(r.get("alvo_id") or "").strip()
            if legacy_id:
                if legacy_tipo == "grupo" and legacy_id not in raw_grupos:
                    raw_grupos.append(legacy_id)
                elif legacy_tipo == "usuario" and legacy_id not in raw_usuarios:
                    raw_usuarios.append(legacy_id)

            grupos_clean = list(dict.fromkeys(str(x).strip() for x in raw_grupos if str(x).strip()))
            usuarios_clean = list(dict.fromkeys(str(x).strip() for x in raw_usuarios if str(x).strip()))

            # Garante elegibilidade conforme grupo padrão (pode_alterar)
            if eg_g is not None:
                grupos_clean = [g for g in grupos_clean if g in eg_g["alterar"]]
            if eg_u is not None:
                usuarios_clean = [u for u in usuarios_clean if u in eg_u["alterar"]]

            if not grupos_clean and not usuarios_clean:
                continue

            todos_campos = bool(r.get("todos_campos", False))
            raw_campos = r.get("campos") or []
            campos_clean = list(
                dict.fromkeys(
                    str(c).strip()
                    for c in raw_campos
                    if str(c).strip() in valid_fields
                )
            )
            if todos_campos:
                campos_clean = list(PLANEJAMENTO_CAMPOS_CODES)

            raw_dest = r.get("status_destino") or []
            dest_clean = list(
                dict.fromkeys(
                    str(d).strip().upper()
                    for d in raw_dest
                    if str(d).strip().upper() in valid_statuses
                )
            )
            # Status destino só faz sentido se o campo status for editável
            if not todos_campos and "status" not in campos_clean:
                dest_clean = []

            rule_id = str(r.get("id") or "").strip() or str(uuid.uuid4())
            regras_out.append({
                "id": rule_id,
                "status": st,
                "grupos": grupos_clean,
                "usuarios": usuarios_clean,
                "todos_campos": todos_campos,
                "campos": campos_clean,
                "status_destino": dest_clean,
            })

    return {
        "ativo": bool(raw.get("ativo", False)),
        "inclusao_por_status": _clean_bindings(raw.get("inclusao_por_status"), "incluir"),
        "regras_alteracao": regras_out,
        "exclusao_por_status": _clean_bindings(raw.get("exclusao_por_status"), "excluir"),
    }


def get_planejamento_permissoes_config() -> Dict[str, Any]:
    """Lê a configuração persistida em ParametroSistema."""
    try:
        param = ParametroSistema.objects.filter(chave=PLANEJAMENTO_PERMISSOES_PARAM_KEY).first()
        if not param or not param.valor:
            return _default_config()
        parsed = json.loads(param.valor)
        return normalizar_config_permissoes(parsed)
    except Exception:
        return _default_config()


def save_planejamento_permissoes_config(payload: Dict[str, Any], user: Any = None) -> Dict[str, Any]:
    """Valida, sanitiza contra elegibilidade do grupo padrão e persiste em ParametroSistema."""
    elegibilidade = listar_alvos_elegiveis_planejamento()
    clean = normalizar_config_permissoes(payload, elegibilidade=elegibilidade)

    ParametroSistema.objects.update_or_create(
        chave=PLANEJAMENTO_PERMISSOES_PARAM_KEY,
        defaults={
            "nome": "Permissões Granulares por Status do Planejamento",
            "descricao": (
                "Regras específicas da tela de Planejamento definindo inclusão, alteração "
                "(por campo) e exclusão por status, sempre respeitando as permissões base do grupo padrão."
            ),
            "tipo": "JSON",
            "categoria": "PLANEJAMENTO",
            "valor": json.dumps(clean, ensure_ascii=False),
            "atualizado_por": user if (user and getattr(user, "is_authenticated", False)) else None,
        },
    )
    return clean


def resolver_permissoes_planejamento_usuario(
    user: Any,
    config: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    """
    Calcula as permissões efetivas do usuário na tela de Planejamento, combinando:
    1) Perfil Administrador (sempre acesso irrestrito);
    2) Permissões base do grupo padrão em `PermissaoModulo` (módulo `planejamento`);
    3) Regras granulares por status e por campo (quando `config["ativo"]` estiver habilitado).
    """
    cfg = config if config is not None else get_planejamento_permissoes_config()
    ativo = bool(cfg.get("ativo", False))

    if is_user_admin(user):
        return {
            "ativo": ativo,
            "is_admin": True,
            "base_incluir": True,
            "base_alterar": True,
            "base_excluir": True,
            "pode_incluir_status": list(PLANEJAMENTO_STATUS_CODES),
            "pode_excluir_status": list(PLANEJAMENTO_STATUS_CODES),
            "alteracao_por_status": {
                st: {
                    "pode_alterar": True,
                    "todos_campos": True,
                    "campos": list(PLANEJAMENTO_CAMPOS_CODES),
                    "status_destino": [],
                }
                for st in PLANEJAMENTO_STATUS_CODES
            },
        }

    base_incluir = check_user_module_permission(user, "planejamento", "incluir")
    base_alterar = check_user_module_permission(user, "planejamento", "alterar")
    base_excluir = check_user_module_permission(user, "planejamento", "excluir")

    if not ativo:
        return {
            "ativo": False,
            "is_admin": False,
            "base_incluir": base_incluir,
            "base_alterar": base_alterar,
            "base_excluir": base_excluir,
            "pode_incluir_status": list(PLANEJAMENTO_STATUS_CODES) if base_incluir else [],
            "pode_excluir_status": list(PLANEJAMENTO_STATUS_CODES) if base_excluir else [],
            "alteracao_por_status": {
                st: {
                    "pode_alterar": base_alterar,
                    "todos_campos": base_alterar,
                    "campos": list(PLANEJAMENTO_CAMPOS_CODES) if base_alterar else [],
                    "status_destino": [],
                }
                for st in PLANEJAMENTO_STATUS_CODES
            },
        }

    user_id_str = str(getattr(user, "id", "") or "")
    profile = getattr(user, "profile", None)
    grupo_id_str = str(profile.grupo_id) if (profile and getattr(profile, "grupo_id", None)) else ""

    # 1. Inclusão por status (base_incluir AND regra granular)
    pode_incluir_status: List[str] = []
    if base_incluir:
        inc_map = cfg.get("inclusao_por_status") or {}
        for st in PLANEJAMENTO_STATUS_CODES:
            entry = inc_map.get(st) or {}
            grupos = set(entry.get("grupos") or [])
            usuarios = set(entry.get("usuarios") or [])
            if (grupo_id_str and grupo_id_str in grupos) or (user_id_str and user_id_str in usuarios):
                pode_incluir_status.append(st)

    # 2. Exclusão por status (base_excluir AND regra granular)
    pode_excluir_status: List[str] = []
    if base_excluir:
        exc_map = cfg.get("exclusao_por_status") or {}
        for st in PLANEJAMENTO_STATUS_CODES:
            entry = exc_map.get(st) or {}
            grupos = set(entry.get("grupos") or [])
            usuarios = set(entry.get("usuarios") or [])
            if (grupo_id_str and grupo_id_str in grupos) or (user_id_str and user_id_str in usuarios):
                pode_excluir_status.append(st)

    # 3. Alteração e campos por status (base_alterar AND união das regras do grupo + usuário)
    alteracao_por_status: Dict[str, Dict[str, Any]] = {}
    regras_alt = cfg.get("regras_alteracao") or []

    for st in PLANEJAMENTO_STATUS_CODES:
        if not base_alterar:
            alteracao_por_status[st] = {
                "pode_alterar": False,
                "todos_campos": False,
                "campos": [],
                "status_destino": [],
            }
            continue

        def _rule_matches_user(r: Dict[str, Any]) -> bool:
            if r.get("status") != st:
                return False
            r_grupos = set(str(x) for x in (r.get("grupos") or []))
            r_usuarios = set(str(x) for x in (r.get("usuarios") or []))
            if r.get("alvo_tipo") == "grupo" and r.get("alvo_id"):
                r_grupos.add(str(r.get("alvo_id")))
            elif r.get("alvo_tipo") == "usuario" and r.get("alvo_id"):
                r_usuarios.add(str(r.get("alvo_id")))
            return bool(
                (grupo_id_str and grupo_id_str in r_grupos)
                or (user_id_str and user_id_str in r_usuarios)
            )

        matched_rules = [r for r in regras_alt if _rule_matches_user(r)]

        if not matched_rules:
            alteracao_por_status[st] = {
                "pode_alterar": False,
                "todos_campos": False,
                "campos": [],
                "status_destino": [],
            }
            continue

        todos_campos = any(bool(r.get("todos_campos")) for r in matched_rules)
        if todos_campos:
            campos_unidos = list(PLANEJAMENTO_CAMPOS_CODES)
        else:
            campos_set: Set[str] = set()
            for r in matched_rules:
                campos_set.update(r.get("campos") or [])
            campos_unidos = [c for c in PLANEJAMENTO_CAMPOS_CODES if c in campos_set]

        # Status de destino: se alguma regra que libera "status" não restringe destino (lista vazia), fica livre ([])
        status_destino_final: List[str] = []
        if "status" in campos_unidos:
            regras_com_status = [
                r for r in matched_rules if r.get("todos_campos") or "status" in (r.get("campos") or [])
            ]
            has_unrestricted = any(len(r.get("status_destino") or []) == 0 for r in regras_com_status)
            if not has_unrestricted:
                dest_set: Set[str] = set()
                for r in regras_com_status:
                    dest_set.update(r.get("status_destino") or [])
                status_destino_final = [s for s in PLANEJAMENTO_STATUS_CODES if s in dest_set]

        pode_alterar_st = todos_campos or len(campos_unidos) > 0
        alteracao_por_status[st] = {
            "pode_alterar": pode_alterar_st,
            "todos_campos": todos_campos,
            "campos": campos_unidos,
            "status_destino": status_destino_final,
        }

    return {
        "ativo": True,
        "is_admin": False,
        "base_incluir": base_incluir,
        "base_alterar": base_alterar,
        "base_excluir": base_excluir,
        "pode_incluir_status": pode_incluir_status,
        "pode_excluir_status": pode_excluir_status,
        "alteracao_por_status": alteracao_por_status,
    }


def _normalizar_valor_comparacao(campo: str, valor: Any) -> Any:
    if valor is None:
        return None
    if campo in _FK_FIELDS:
        if hasattr(valor, "pk"):
            return str(valor.pk)
        s = str(valor).strip()
        return s if s else None
    if campo in _DATE_FIELDS:
        s = str(valor).strip()[:10]
        return s if s else None
    if campo in _DECIMAL_FIELDS:
        try:
            if isinstance(valor, Decimal):
                return round(float(valor), 4)
            return round(float(valor), 4)
        except (TypeError, ValueError):
            return str(valor).strip()
    if campo == "geojson_snapshot":
        if not valor:
            return None
        try:
            return json.dumps(valor, sort_keys=True, ensure_ascii=False)
        except Exception:
            return str(valor)
    s = str(valor).strip()
    return s if s else None


def _obter_valor_instancia(instance: Any, campo: str) -> Any:
    if campo in _FK_FIELDS:
        fk_id = getattr(instance, f"{campo}_id", None)
        if fk_id is not None:
            return str(fk_id)
        rel = getattr(instance, campo, None)
        return str(rel.pk) if (rel is not None and hasattr(rel, "pk")) else None
    return _normalizar_valor_comparacao(campo, getattr(instance, campo, None))


def validar_permissao_criacao_plano(
    user: Any,
    status_inicial: Optional[str],
    config: Optional[Dict[str, Any]] = None,
) -> None:
    """Valida se o usuário pode incluir um planejamento no status informado."""
    perms = resolver_permissoes_planejamento_usuario(user, config=config)
    if perms["is_admin"] or not perms["ativo"]:
        return

    st = str(status_inicial or "PLANEJADO").strip().upper()
    if st not in perms["pode_incluir_status"]:
        rotulo = PLANEJAMENTO_STATUS_LABELS.get(st, st)
        raise PermissionDenied(
            detail=f"Seu perfil não tem permissão para incluir planejamentos com status '{rotulo}'."
        )


def validar_permissao_alteracao_plano(
    user: Any,
    instance_before: Any,
    validated_data: Dict[str, Any],
    config: Optional[Dict[str, Any]] = None,
) -> None:
    """
    Valida se o usuário pode alterar o planejamento no status atual e se todos os campos
    efetivamente modificados estão autorizados para o seu grupo/usuário.
    """
    perms = resolver_permissoes_planejamento_usuario(user, config=config)
    if perms["is_admin"] or not perms["ativo"]:
        return

    status_atual = str(getattr(instance_before, "status", "") or "").strip().upper()
    rotulo_atual = PLANEJAMENTO_STATUS_LABELS.get(status_atual, status_atual)
    regra_st = (perms.get("alteracao_por_status") or {}).get(status_atual)

    if not regra_st or not regra_st.get("pode_alterar"):
        raise PermissionDenied(
            detail=f"Seu perfil não tem permissão para alterar planejamentos com status '{rotulo_atual}'."
        )

    campos_permitidos = set(regra_st.get("campos") or [])
    todos_campos = bool(regra_st.get("todos_campos"))
    campos_bloqueados: List[str] = []

    for campo in PLANEJAMENTO_CAMPOS_CODES:
        if campo not in validated_data:
            continue
        valor_antes = _obter_valor_instancia(instance_before, campo)
        valor_depois = _normalizar_valor_comparacao(campo, validated_data.get(campo))
        if valor_antes == valor_depois:
            continue
        if not todos_campos and campo not in campos_permitidos:
            campos_bloqueados.append(PLANEJAMENTO_CAMPOS_LABELS.get(campo, campo))

    if campos_bloqueados:
        lista_str = ", ".join(campos_bloqueados)
        raise PermissionDenied(
            detail=(
                f"Seu perfil não tem permissão para alterar os campos ({lista_str}) "
                f"em planejamentos com status '{rotulo_atual}'."
            )
        )

    # Valida restrição de status de destino, se configurada
    if "status" in validated_data:
        novo_status = str(validated_data.get("status") or "").strip().upper()
        if novo_status and novo_status != status_atual:
            status_destino = regra_st.get("status_destino") or []
            if status_destino and novo_status not in status_destino:
                rotulo_novo = PLANEJAMENTO_STATUS_LABELS.get(novo_status, novo_status)
                raise PermissionDenied(
                    detail=(
                        f"Seu perfil não tem permissão para mover planejamentos de '{rotulo_atual}' "
                        f"para '{rotulo_novo}'."
                    )
                )


def validar_permissao_exclusao_plano(
    user: Any,
    instance: Any,
    config: Optional[Dict[str, Any]] = None,
) -> None:
    """Valida se o usuário pode excluir/cancelar um planejamento no status atual."""
    perms = resolver_permissoes_planejamento_usuario(user, config=config)
    if perms["is_admin"] or not perms["ativo"]:
        return

    status_atual = str(getattr(instance, "status", "") or "").strip().upper()
    if status_atual not in perms["pode_excluir_status"]:
        rotulo = PLANEJAMENTO_STATUS_LABELS.get(status_atual, status_atual)
        raise PermissionDenied(
            detail=f"Seu perfil não tem permissão para excluir planejamentos com status '{rotulo}'."
        )
