"""
Controle de Acesso Baseado em Grupos de Permissões Granulares (RBAC) para o Cockpit de Pivôs.
Centraliza 100% da autorização em:
1. Acesso Total Irrestrito (Perfil Administrador): is_superuser, is_staff ou grupo.is_admin_padrao.
2. Matriz de Permissões do Grupo (PermissaoModulo): pode_acessar_tela, pode_incluir, pode_alterar, pode_excluir.
"""

from rest_framework import permissions


def is_user_admin(user) -> bool:
    """
    Verifica se o usuário possui perfil de Administrador Irrestrito:
    - superuser ou staff do Django;
    - vinculado a um GrupoPermissao ativo com is_admin_padrao=True.
    """
    if not (user and getattr(user, "is_authenticated", False)):
        return False
    if getattr(user, "is_superuser", False) or getattr(user, "is_staff", False):
        return True
    profile = getattr(user, "profile", None)
    if not profile or not getattr(profile, "ativo", True):
        return False
    grupo = getattr(profile, "grupo", None)
    return bool(grupo is not None and grupo.ativo and grupo.is_admin_padrao)


def check_user_module_permission(user, modulo_slug: str, acao: str = "acessar_tela") -> bool:
    """
    Checa permissão granular do usuário em um módulo específico com base exclusivamente
    no status de Administrador ou na matriz PermissaoModulo do seu Grupo de Permissões.
    """
    if not (user and getattr(user, "is_authenticated", False)):
        return False
    if not getattr(user, "is_active", True):
        return False
    if is_user_admin(user):
        return True

    profile = getattr(user, "profile", None)
    if not profile or not getattr(profile, "ativo", True):
        return False

    grupo = getattr(profile, "grupo", None)
    if not grupo:
        return False
    if not grupo.ativo:
        return False
    if grupo.is_admin_padrao:
        return True

    perm = grupo.permissoes.filter(modulo=modulo_slug).first()
    if not perm:
        return False

    field_map = {
        "acessar_tela": perm.pode_acessar_tela,
        "visualizar_completo": perm.pode_visualizar_completo,
        "incluir": perm.pode_incluir,
        "alterar": perm.pode_alterar,
        "excluir": perm.pode_excluir,
        "sincronizar": getattr(perm, "pode_sincronizar", False),
    }
    return bool(field_map.get(acao, False))


ENTIDADE_INTEGRACAO_MODULO = {
    "fazendas": "fazendas",
    "talhoes_fisicos": "talhoes",
    "talhoes": "pivos_talhao",
    "safras": "safras",
    "culturas": "culturas",
    "variedades": "variedades",
    "parceiros": "parceiros",
    "grupos_produto": "grupos_produto",
    "produtos": "produtos",
    "operacoes": "operacoes",
    "planejamento": "planejamento",
}


def check_user_sync_permission(user, entidade_ou_modulo: str) -> bool:
    """
    Valida se o usuário possui permissão explícita para realizar sincronização
    (via API externa / Oracle) no módulo correspondente.
    Administradores mantêm acesso irrestrito.
    """
    if is_user_admin(user):
        return True
    chave = (entidade_ou_modulo or "").strip().lower()
    modulo = ENTIDADE_INTEGRACAO_MODULO.get(chave, chave)
    return check_user_module_permission(user, modulo, "sincronizar")


def _resolve_required_actions_for_request(request, view) -> list[str]:
    """
    Determina quais ações da matriz de permissões ('acessar_tela', 'incluir', 'alterar', 'excluir')
    satisfazem a requisição atual no ViewSet/APIView.
    """
    method = (request.method or "GET").upper()
    action = getattr(view, "action", None)

    if method in permissions.SAFE_METHODS:
        return ["acessar_tela"]

    if action == "destroy" or method == "DELETE":
        return ["excluir"]

    if action in ("update", "partial_update", "transicionar_status", "toggle_ativo", "restaurar_padrao"):
        return ["alterar"]

    if action in ("buscar_oracle", "importar_oracle", "sync_pims", "sync_pims_oracle"):
        return ["sincronizar"]

    if action == "create":
        return ["incluir"]

    if method in ("PUT", "PATCH"):
        return ["alterar"]

    # Para custom actions POST (ex: sincronização, divisão de talhão, comandos operacionais),
    # aceita tanto permissão de inclusão quanto de alteração no módulo.
    return ["incluir", "alterar"]


def _check_view_module_access(request, view, default_module: str | None = None) -> bool:
    """
    Valida o acesso à view considerando Administrador ou a Matriz do Grupo de Permissões.
    """
    user = getattr(request, "user", None)
    if not (user and user.is_authenticated):
        return False
    if is_user_admin(user):
        return True

    modulo_target = getattr(view, "permission_module", None) or default_module
    required_actions = _resolve_required_actions_for_request(request, view)

    if modulo_target:
        for act in required_actions:
            if check_user_module_permission(user, modulo_target, act):
                return True

        # Permissão cruzada: usuários com permissão de incluir/alterar em 'planejamento'
        # também podem criar/atualizar subdivisões em 'pivos_talhao' ao dividir shapes no planejamento.
        if modulo_target == "pivos_talhao" and any(a in ("incluir", "alterar") for a in required_actions):
            if (
                check_user_module_permission(user, "planejamento", "incluir")
                or check_user_module_permission(user, "planejamento", "alterar")
            ):
                return True

        return False

    # Se a view não especificou módulo, verifica se o grupo possui permissão da ação em algum módulo ativo
    profile = getattr(user, "profile", None)
    grupo = getattr(profile, "grupo", None) if profile else None
    if grupo and grupo.ativo:
        qs = grupo.permissoes.all()
        if "excluir" in required_actions:
            return qs.filter(pode_excluir=True).exists()
        if "alterar" in required_actions and "incluir" not in required_actions:
            return qs.filter(pode_alterar=True).exists()
        if "incluir" in required_actions and "alterar" not in required_actions:
            return qs.filter(pode_incluir=True).exists()
        return qs.filter(pode_incluir=True).exists() or qs.filter(pode_alterar=True).exists()

    return False


class IsAuthenticatedAndStaff(permissions.BasePermission):
    """Exige autenticação obrigatória para leitura e escrita."""
    def has_permission(self, request, view):
        return bool(request.user and request.user.is_authenticated)


class IsAdminUserOnly(permissions.BasePermission):
    """
    Controla o acesso ao módulo administrativo (Usuários, Permissões & Integrações).
    Permite acesso a Administradores (is_admin_padrao / is_superuser) ou a grupos que
    possuam a permissão correspondente habilitada no módulo 'usuarios_grupos'.
    """
    def has_permission(self, request, view):
        return _check_view_module_access(request, view, default_module="usuarios_grupos")


class IsAdminOrManager(permissions.BasePermission):
    """
    Controla mutações e acessos nos módulos operacionais e cadastros do sistema.
    Respeita integralmente o perfil Administrador (is_admin_padrao) ou a matriz
    PermissaoModulo do Grupo de Permissões do usuário para o `permission_module` da View.
    """
    def has_permission(self, request, view):
        return _check_view_module_access(request, view)


class IsFieldOperatorOrAbove(permissions.BasePermission):
    """
    Controla operações de campo, apontamentos, alertas e sincronização mobile.
    Respeita Administrador (is_admin_padrao) ou a matriz de permissões do grupo no módulo da View.
    """
    def has_permission(self, request, view):
        return _check_view_module_access(request, view, default_module="planejamento")
