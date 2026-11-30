from decimal import Decimal
from datetime import date, datetime
import uuid
from typing import Any, Dict, List, Optional
from django.db import models
from .models import AuditLog

ACCESS_ACTIONS = {
    "LOGIN_AZURE_365",
    "LOGIN_SUCESSO",
    "LOGOUT",
    "LOGIN_NEGADO_SEM_CADASTRO",
    "LOGIN_NEGADO_DESATIVADO",
    "LOGIN_NEGADO_CREDENCIAIS",
    "LOGIN_NEGADO_GRUPO_INATIVO",
    "LOGIN_NEGADO_AD_BLOQUEADO",
}

TABELA_LABELS: Dict[str, str] = {
    "Fazenda": "Fazendas",
    "fazendas": "Fazendas",
    "sincronizacao_fazendas": "Sincronização de Fazendas",
    "Talhao": "Talhão Físico",
    "talhoes_fisicos": "Talhão Físico",
    "sincronizacao_talhoes_fisicos": "Sincronização de Talhão Físico",
    "PivoTalhao": "Talhão",
    "talhoes": "Talhão",
    "sincronizacao_talhoes": "Sincronização de Talhão",
    "Pivo": "Pivôs Centrais",
    "pivos_pivo": "Pivôs Centrais",
    "PlanoOperacional": "Planejamento Agrícola",
    "Cultura": "Culturas",
    "culturas": "Culturas",
    "sincronizacao_culturas": "Sincronização de Culturas",
    "Variedade": "Variedades",
    "variedades": "Variedades",
    "sincronizacao_variedades": "Sincronização de Variedades",
    "Safra": "Safras",
    "safras": "Safras",
    "sincronizacao_safras": "Sincronização de Safras",
    "Ciclo": "Ciclos",
    "Parceiro": "Parceiros",
    "parceiros": "Parceiros",
    "sincronizacao_parceiros": "Sincronização de Parceiros",
    "JanelaOportunidade": "Janelas de Oportunidade",
    "RegistroIrrigacao": "Registros de Irrigação",
    "Alerta": "Alertas Operacionais",
    "Empresa": "Empresas",
    "auth_user": "Usuários & Acessos",
    "User": "Usuários & Acessos",
    "GrupoPermissao": "Grupos de Permissões",
    "core_grupopermissao": "Grupos de Permissões",
    "ConfiguracaoIntegracaoAPI": "Integrações & API",
}

ACAO_LABELS: Dict[str, str] = {
    "CREATE": "Inclusão",
    "UPDATE": "Alteração",
    "DELETE": "Exclusão",
    "CANCEL": "Cancelamento",
    "STATUS_CHANGE": "Mudança de Status",
    "SYNC_UPDATE": "Sincronização Mobile",
    "SINCRONIZACAO_SELETIVA_API": "Sincronização via API",
    "IMPORTAR_ORACLE": "Importação Oracle",
    "CLONE_GRUPO_PERMISSAO": "Clonagem de Grupo",
    "CREATE_USER_365": "Cadastro de Usuário",
    "UPDATE_USER_365": "Alteração de Usuário",
    "TOGGLE_USER_ATIVO": "Ativação / Bloqueio de Usuário",
    "COMANDO_RAPIDO_SIMULADO": "Comando Operacional Pivô",
    "LOGIN_AZURE_365": "Login Microsoft 365",
    "LOGIN_SUCESSO": "Login Local",
    "LOGOUT": "Logout (Encerramento)",
    "LOGIN_NEGADO_SEM_CADASTRO": "Acesso Negado (Sem Cadastro)",
    "LOGIN_NEGADO_DESATIVADO": "Acesso Negado (Conta Inativa)",
    "LOGIN_NEGADO_CREDENCIAIS": "Acesso Negado (Credenciais Inválidas)",
    "LOGIN_NEGADO_GRUPO_INATIVO": "Acesso Negado (Grupo Inativo)",
    "LOGIN_NEGADO_AD_BLOQUEADO": "Acesso Negado (Bloqueado no AD)",
}

FIELD_LABELS: Dict[str, str] = {
    "nome": "Nome",
    "descricao": "Descrição",
    "descricao_abreviada": "Descrição Abreviada",
    "codigo": "Código",
    "filial": "Filial",
    "id_externo": "ID Externo",
    "id_externo_fisico": "ID Externo Físico",
    "cpf_cnpj": "CPF / CNPJ",
    "cnpj": "CNPJ",
    "cor": "Cor",
    "dias_ciclo": "Dias para Colheita",
    "imagem": "Imagem",
    "logo": "Logo",
    "municipio": "Município",
    "uf": "UF",
    "latitude": "Latitude",
    "longitude": "Longitude",
    "area_ha": "Área (ha)",
    "area_total_ha": "Área Total (ha)",
    "area_planejada_ha": "Área Planejada (ha)",
    "area_irrigada_ha": "Área Irrigada (ha)",
    "area_kml_ha": "Área KML (ha)",
    "kml_nome": "Arquivo KML",
    "kml_conteudo": "Conteúdo KML",
    "geojson_geometria": "Geometria do Polígono",
    "centroide_lat": "Latitude Centroide",
    "centroide_lon": "Longitude Centroide",
    "data_inicio": "Data de Início",
    "data_fim": "Data de Término",
    "data_plantio": "Data de Plantio Prevista",
    "data_colheita_prevista": "Data de Colheita Prevista",
    "data_plantio_real": "Data de Plantio Real",
    "data_colheita_real": "Data de Colheita Real",
    "status": "Status",
    "status_operacional": "Status Operacional",
    "ativa": "Ativa",
    "ativo": "Ativo",
    "is_active": "Ativo",
    "is_admin_padrao": "Administrador Padrão",
    "empresa": "Empresa",
    "fazenda": "Fazenda",
    "talhao": "Talhão Físico",
    "pivo_fisico": "Talhão Físico",
    "pivo_talhao": "Talhão",
    "pivo": "Pivô Central",
    "cultura": "Cultura",
    "variedade": "Variedade",
    "safra": "Safra",
    "ciclo": "Ciclo",
    "parceiro": "Parceiro",
    "grupo": "Grupo de Permissões",
    "role": "Perfil de Acesso",
    "cargo": "Cargo",
    "departamento": "Departamento",
    "empresa_nome": "Empresa",
    "telefone": "Telefone",
    "email": "E-mail",
    "username": "Usuário",
    "first_name": "Primeiro Nome",
    "last_name": "Sobrenome",
    "observacoes": "Observações",
    "permite_sobreposicao": "Permite Sobreposição",
    "justificativa_sobreposicao": "Justificativa de Sobreposição",
    "autorizado_por": "Autorizado Por",
    "lamina_total_planejada_mm": "Lâmina Planejada (mm)",
    "lamina_acumulada_realizada_mm": "Lâmina Realizada (mm)",
    "lamina_atual_mm": "Lâmina Atual (mm)",
    "lamina_aplicada_mm": "Lâmina Aplicada (mm)",
    "percentimetro_atual": "Percentímetro (%)",
    "percentimetro": "Percentímetro (%)",
    "sentido_rotacao": "Sentido de Rotação",
    "sentido": "Sentido",
    "titulo": "Título",
    "tipo": "Tipo",
    "prioridade": "Prioridade",
    "severidade": "Severidade",
    "inicio_previsto": "Início Previsto",
    "fim_previsto": "Fim Previsto",
    "justificativa": "Justificativa",
    "motivo_descarte": "Motivo do Descarte",
    "aproveitada": "Aproveitada",
    "entidade": "Entidade",
    "nome_integracao": "Nome da Integração",
    "url_endpoint": "URL do Endpoint",
    "metodo_http": "Método HTTP",
    "tipo_autenticacao": "Tipo de Autenticação",
    "header_autenticacao": "Header de Autenticação",
    "caminho_lista_json": "Caminho Lista JSON",
    "mapeamento_payload": "Mapeamento de Payload (De/Para)",
    "headers_requisicao": "Headers da Requisição",
}

IGNORED_FIELDS = {
    "id",
    "password",
    "last_login",
    "date_joined",
    "criado_em",
    "atualizado_em",
    "ultima_comunicacao",
    "ultima_sincronizacao",
    "token_autenticacao",
}


def get_client_ip(request) -> Optional[str]:
    """Extrai o endereço IP real da requisição HTTP."""
    if not request:
        return None
    x_forwarded_for = request.META.get("HTTP_X_FORWARDED_FOR")
    if x_forwarded_for:
        ip = x_forwarded_for.split(",")[0].strip()
        if ip:
            return ip
    x_real_ip = request.META.get("HTTP_X_REAL_IP")
    if x_real_ip:
        return x_real_ip.strip()
    return request.META.get("REMOTE_ADDR")


def parse_user_agent(ua_string: str) -> str:
    """Resume o navegador e sistema operacional a partir do User-Agent."""
    if not ua_string:
        return "Desconhecido"
    ua = ua_string.lower()

    # Sistema operacional
    if "windows" in ua:
        os_name = "Windows"
    elif "android" in ua:
        os_name = "Android"
    elif "iphone" in ua or "ipad" in ua or "ios" in ua:
        os_name = "iOS"
    elif "mac os" in ua or "macintosh" in ua:
        os_name = "macOS"
    elif "linux" in ua:
        os_name = "Linux"
    else:
        os_name = "Outro SO"

    # Navegador / Cliente
    if "edg/" in ua or "edge/" in ua:
        browser = "Microsoft Edge"
    elif "opr/" in ua or "opera" in ua:
        browser = "Opera"
    elif "chrome/" in ua or "crios/" in ua:
        browser = "Google Chrome"
    elif "firefox/" in ua:
        browser = "Mozilla Firefox"
    elif "safari/" in ua and "chrome/" not in ua:
        browser = "Safari"
    elif "expo" in ua or "okhttp" in ua or "reactnative" in ua:
        browser = "App Mobile"
    elif "python" in ua or "pytest" in ua or "test" in ua:
        browser = "API / Teste Automatizado"
    else:
        browser = "Navegador Web"

    return f"{browser} ({os_name})"


def get_request_meta(request) -> Dict[str, Any]:
    """Retorna IP, User-Agent e resumo do dispositivo da requisição."""
    if not request:
        return {"ip_address": None, "user_agent": "", "dispositivo": ""}
    ua = request.META.get("HTTP_USER_AGENT", "") if hasattr(request, "META") else ""
    return {
        "ip_address": get_client_ip(request),
        "user_agent": ua[:300] if ua else "",
        "dispositivo": parse_user_agent(ua) if ua else "Sistema / API",
    }


def get_field_label(field_name: str, model_field=None) -> str:
    """Retorna o rótulo amigável em português para um campo."""
    if field_name in FIELD_LABELS:
        return FIELD_LABELS[field_name]
    if model_field is not None and getattr(model_field, "verbose_name", None):
        vn = str(model_field.verbose_name)
        if vn and vn != field_name:
            return vn[:1].upper() + vn[1:]
    return field_name.replace("_", " ").title()


def format_field_value(field_name: str, value: Any) -> Any:
    """Normaliza valores de campos para comparação e exibição amigável em JSON."""
    if value is None:
        return None

    if field_name in ("kml_conteudo",):
        s = str(value).strip()
        return f"KML carregado ({len(s)} bytes)" if s else ""

    if field_name in ("geojson_geometria",):
        if not value:
            return None
        if isinstance(value, dict):
            coords = value.get("coordinates")
            pts = len(coords[0]) if (isinstance(coords, list) and len(coords) > 0 and isinstance(coords[0], list)) else 0
            return f"Polígono GeoJSON ({pts} vértices)" if pts else "Polígono GeoJSON definido"
        return "Polígono GeoJSON definido"

    if field_name in ("imagem", "logo"):
        s = str(value).strip()
        if not s:
            return ""
        if s.startswith("data:image"):
            return f"Imagem em Base64 ({len(s) // 1024} KB)"
        return s[:120]

    if isinstance(value, bool):
        return "Sim" if value else "Não"

    if isinstance(value, Decimal):
        return float(value)

    if isinstance(value, (datetime, date)):
        return value.isoformat()

    if isinstance(value, uuid.UUID):
        return str(value)

    if isinstance(value, models.Model):
        return str(value)

    if isinstance(value, (dict, list)):
        return value

    return str(value)


def capturar_estado_instancia(instance: models.Model) -> Dict[str, Any]:
    """
    Captura um dicionário legível com o estado atual de todos os campos relevantes da instância.
    Resolve ForeignKeys para sua representação textual amigável.
    """
    if instance is None:
        return {}

    estado: Dict[str, Any] = {}
    for field in instance._meta.concrete_fields:
        name = field.name
        if name in IGNORED_FIELDS:
            continue

        try:
            if isinstance(field, models.ForeignKey):
                rel_obj = getattr(instance, name, None)
                estado[name] = str(rel_obj) if rel_obj is not None else None
            else:
                raw_val = getattr(instance, name, None)
                estado[name] = format_field_value(name, raw_val)
        except Exception:
            estado[name] = None

    return estado


def calcular_alteracoes(
    estado_anterior: Dict[str, Any],
    estado_novo: Dict[str, Any],
    instance: Optional[models.Model] = None,
) -> List[Dict[str, Any]]:
    """
    Compara dois estados de uma entidade e retorna a lista detalhada de campos alterados
    com valor antigo ('de') e valor novo ('para').
    """
    alteracoes: List[Dict[str, Any]] = []
    all_keys = list(dict.fromkeys(list(estado_anterior.keys()) + list(estado_novo.keys())))

    for key in all_keys:
        if key in IGNORED_FIELDS:
            continue
        val_antigo = estado_anterior.get(key)
        val_novo = estado_novo.get(key)

        # Normaliza vazio e None para evitar falsos positivos entre "" e None
        norm_antigo = "" if val_antigo is None else val_antigo
        norm_novo = "" if val_novo is None else val_novo

        if norm_antigo != norm_novo:
            model_field = None
            if instance is not None:
                try:
                    model_field = instance._meta.get_field(key)
                except Exception:
                    model_field = None

            alteracoes.append({
                "campo": key,
                "rotulo": get_field_label(key, model_field),
                "de": val_antigo if val_antigo not in (None, "") else "Vazio",
                "para": val_novo if val_novo not in (None, "") else "Vazio",
            })

    return alteracoes


def obter_identificador_entidade(instance: models.Model) -> str:
    """Retorna um nome amigável que identifica o registro alterado."""
    if instance is None:
        return ""
    try:
        texto = str(instance).strip()
        if texto:
            return texto
    except Exception:
        pass
    for attr in ("nome", "descricao", "codigo", "titulo", "username", "email"):
        val = getattr(instance, attr, None)
        if val:
            return str(val)
    return str(getattr(instance, "pk", ""))


def registrar_log(
    *,
    tabela: str,
    entidade_id: str,
    acao: str,
    request=None,
    usuario=None,
    entidade_nome: str = "",
    alteracoes: Optional[List[Dict[str, Any]]] = None,
    dados_anteriores: Optional[Dict[str, Any]] = None,
    dados_novos: Optional[Dict[str, Any]] = None,
    detalhes_extras: Optional[Dict[str, Any]] = None,
) -> AuditLog:
    """Cria um registro padronizado e enriquecido na tabela AuditLog."""
    meta = get_request_meta(request)
    user_final = usuario
    if user_final is None and request is not None and hasattr(request, "user"):
        if request.user and request.user.is_authenticated:
            user_final = request.user

    detalhes: Dict[str, Any] = {}
    if entidade_nome:
        detalhes["entidade_nome"] = entidade_nome
        detalhes["registro_nome"] = entidade_nome
    if meta.get("ip_address"):
        detalhes["ip"] = meta["ip_address"]
    if meta.get("dispositivo"):
        detalhes["dispositivo"] = meta["dispositivo"]
    if meta.get("user_agent"):
        detalhes["user_agent"] = meta["user_agent"]

    if alteracoes is not None:
        detalhes["alteracoes"] = alteracoes
        if alteracoes:
            campos_str = ", ".join(a["rotulo"] for a in alteracoes[:6])
            if len(alteracoes) > 6:
                campos_str += f" (+{len(alteracoes) - 6})"
            detalhes["resumo"] = f"{len(alteracoes)} campo(s) alterado(s): {campos_str}"
        elif acao == "UPDATE":
            detalhes["resumo"] = "Registro salvo sem mudança de valores"

    if dados_anteriores is not None:
        detalhes["dados_anteriores"] = dados_anteriores
    if dados_novos is not None:
        detalhes["dados_novos"] = dados_novos

    if detalhes_extras:
        detalhes.update(detalhes_extras)

    if "resumo" not in detalhes:
        acao_label = ACAO_LABELS.get(acao, acao)
        tabela_label = TABELA_LABELS.get(tabela, tabela)
        if entidade_nome:
            detalhes["resumo"] = f"{acao_label} em {tabela_label}: {entidade_nome}"
        else:
            detalhes["resumo"] = f"{acao_label} em {tabela_label}"

    return AuditLog.objects.create(
        tabela=tabela,
        entidade_id=str(entidade_id),
        acao=acao,
        detalhes=detalhes,
        usuario=user_final,
        ip_address=meta.get("ip_address"),
    )


class AuditedModelViewSetMixin:
    """
    Mixin para ViewSets do DRF que registra automaticamente CREATE, UPDATE e DELETE
    com diff completo ('de' -> 'para') de todos os campos alterados e metadados de acesso.
    """
    audit_tabela_nome: Optional[str] = None

    def _get_audit_tabela(self, instance: models.Model) -> str:
        if self.audit_tabela_nome:
            return self.audit_tabela_nome
        return instance.__class__.__name__

    def perform_create(self, serializer):
        instance = serializer.save()
        estado_novo = capturar_estado_instancia(instance)
        entidade_nome = obter_identificador_entidade(instance)
        tabela = self._get_audit_tabela(instance)

        # Lista os campos preenchidos na criação
        alteracoes_criacao = [
            {
                "campo": k,
                "rotulo": get_field_label(k),
                "de": "—",
                "para": v,
            }
            for k, v in estado_novo.items()
            if v not in (None, "", [], {})
        ]

        registrar_log(
            tabela=tabela,
            entidade_id=str(instance.pk),
            acao="CREATE",
            request=getattr(self, "request", None),
            entidade_nome=entidade_nome,
            alteracoes=alteracoes_criacao,
            dados_novos=estado_novo,
            detalhes_extras={
                "resumo": f"Novo registro criado: {entidade_nome}",
            },
        )
        return instance

    def perform_update(self, serializer):
        instance_before = self.get_object()
        estado_anterior = capturar_estado_instancia(instance_before)
        instance = serializer.save()
        instance.refresh_from_db()
        estado_novo = capturar_estado_instancia(instance)
        entidade_nome = obter_identificador_entidade(instance)
        tabela = self._get_audit_tabela(instance)

        alteracoes = calcular_alteracoes(estado_anterior, estado_novo, instance=instance)

        registrar_log(
            tabela=tabela,
            entidade_id=str(instance.pk),
            acao="UPDATE",
            request=getattr(self, "request", None),
            entidade_nome=entidade_nome,
            alteracoes=alteracoes,
            dados_anteriores=estado_anterior,
            dados_novos=estado_novo,
        )
        return instance

    def perform_destroy(self, instance):
        estado_anterior = capturar_estado_instancia(instance)
        entidade_nome = obter_identificador_entidade(instance)
        entidade_id = str(instance.pk)
        tabela = self._get_audit_tabela(instance)

        alteracoes_exclusao = [
            {
                "campo": k,
                "rotulo": get_field_label(k),
                "de": v,
                "para": "Excluído",
            }
            for k, v in estado_anterior.items()
            if v not in (None, "", [], {})
        ]

        instance.delete()

        registrar_log(
            tabela=tabela,
            entidade_id=entidade_id,
            acao="DELETE",
            request=getattr(self, "request", None),
            entidade_nome=entidade_nome,
            alteracoes=alteracoes_exclusao,
            dados_anteriores=estado_anterior,
            detalhes_extras={
                "resumo": f"Registro excluído: {entidade_nome}",
            },
        )
