import uuid
from django.db import models
from django.contrib.auth.models import User

class ModuloSistema(models.TextChoices):
    # Abas oficiais do sistema (controladas nas permissões)
    COCKPIT = "cockpit", "Cockpit"
    PLANEJAMENTO = "planejamento", "Planejamento"
    CICLOS = "ciclos", "Ciclos"
    SAFRAS = "safras", "Safras"
    FAZENDAS = "fazendas", "Fazendas"
    TALHOES = "talhoes", "Talhão Físico"
    PIVOS_TALHAO = "pivos_talhao", "Talhão"
    CULTURAS = "culturas", "Culturas"
    VARIEDADES = "variedades", "Variedades"
    PARCEIROS = "parceiros", "Parceiros"
    GRUPOS_PRODUTO = "grupos_produto", "Grupos de Produto"
    PRODUTOS = "produtos", "Produtos"
    OPERACOES = "operacoes", "Operações"
    USUARIOS_GRUPOS = "usuarios_grupos", "Usuários, Permissões & Integrações"

    # Módulos legados mantidos apenas para compatibilidade de chave
    PERIODOS_PRODUCAO = "periodos_producao", "Períodos de Produção (Legado)"
    IRRIGACAO = "irrigacao", "Operação de Irrigação / Pivôs"
    JANELAS = "janelas", "Janelas de Oportunidade"
    CALENDARIO = "calendario", "Calendário Agrícola"
    MAPA = "mapa", "Mapa de Pivôs"
    ALERTAS = "alertas", "Central de Alertas"
    INDICADORES = "indicadores", "Indicadores & KPIs"
    SISTEMA = "sistema", "Status do Sistema"

    @classmethod
    def get_modulos_com_sincronizacao(cls):
        """Módulos que possuem fluxo de sincronização / importação via API externa."""
        return {
            cls.PLANEJAMENTO.value,
            cls.SAFRAS.value,
            cls.FAZENDAS.value,
            cls.TALHOES.value,
            cls.PIVOS_TALHAO.value,
            cls.CULTURAS.value,
            cls.VARIEDADES.value,
            cls.PARCEIROS.value,
            cls.GRUPOS_PRODUTO.value,
            cls.PRODUTOS.value,
            cls.OPERACOES.value,
        }

    @classmethod
    def get_abas_sistema(cls):
        """Retorna apenas as abas ativas e navegáveis do sistema para a matriz de permissões."""
        sync_mods = cls.get_modulos_com_sincronizacao()
        return [
            {"codigo": cls.COCKPIT.value, "nome": cls.COCKPIT.label, "is_cadastro": False, "suporta_sincronizacao": cls.COCKPIT.value in sync_mods},
            {"codigo": cls.PLANEJAMENTO.value, "nome": cls.PLANEJAMENTO.label, "is_cadastro": True, "suporta_sincronizacao": cls.PLANEJAMENTO.value in sync_mods},
            {"codigo": cls.CICLOS.value, "nome": cls.CICLOS.label, "is_cadastro": True, "suporta_sincronizacao": cls.CICLOS.value in sync_mods},
            {"codigo": cls.SAFRAS.value, "nome": cls.SAFRAS.label, "is_cadastro": True, "suporta_sincronizacao": cls.SAFRAS.value in sync_mods},
            {"codigo": cls.FAZENDAS.value, "nome": cls.FAZENDAS.label, "is_cadastro": True, "suporta_sincronizacao": cls.FAZENDAS.value in sync_mods},
            {"codigo": cls.TALHOES.value, "nome": cls.TALHOES.label, "is_cadastro": True, "suporta_sincronizacao": cls.TALHOES.value in sync_mods},
            {"codigo": cls.PIVOS_TALHAO.value, "nome": cls.PIVOS_TALHAO.label, "is_cadastro": True, "suporta_sincronizacao": cls.PIVOS_TALHAO.value in sync_mods},
            {"codigo": cls.CULTURAS.value, "nome": cls.CULTURAS.label, "is_cadastro": True, "suporta_sincronizacao": cls.CULTURAS.value in sync_mods},
            {"codigo": cls.VARIEDADES.value, "nome": cls.VARIEDADES.label, "is_cadastro": True, "suporta_sincronizacao": cls.VARIEDADES.value in sync_mods},
            {"codigo": cls.PARCEIROS.value, "nome": cls.PARCEIROS.label, "is_cadastro": True, "suporta_sincronizacao": cls.PARCEIROS.value in sync_mods},
            {"codigo": cls.GRUPOS_PRODUTO.value, "nome": cls.GRUPOS_PRODUTO.label, "is_cadastro": True, "suporta_sincronizacao": cls.GRUPOS_PRODUTO.value in sync_mods},
            {"codigo": cls.PRODUTOS.value, "nome": cls.PRODUTOS.label, "is_cadastro": True, "suporta_sincronizacao": cls.PRODUTOS.value in sync_mods},
            {"codigo": cls.OPERACOES.value, "nome": cls.OPERACOES.label, "is_cadastro": True, "suporta_sincronizacao": cls.OPERACOES.value in sync_mods},
            {"codigo": cls.USUARIOS_GRUPOS.value, "nome": cls.USUARIOS_GRUPOS.label, "is_cadastro": True, "suporta_sincronizacao": cls.USUARIOS_GRUPOS.value in sync_mods},
        ]


class GrupoPermissao(models.Model):
    """Grupo de permissões para controle de acesso granular (RBAC) no Cockpit de Pivôs."""
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    nome = models.CharField(max_length=100, unique=True, verbose_name="Nome do Grupo")
    descricao = models.TextField(blank=True, default="", verbose_name="Descrição")
    cor = models.CharField(max_length=20, blank=True, default="#3B82F6", verbose_name="Cor do Grupo")
    is_admin_padrao = models.BooleanField(
        default=False,
        verbose_name="Administrador Padrão",
        help_text="Possui acesso irrestrito a todos os módulos e ações do sistema."
    )
    ativo = models.BooleanField(default=True, verbose_name="Ativo")
    criado_em = models.DateTimeField(auto_now_add=True)
    atualizado_em = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["nome"]
        verbose_name = "Grupo de Permissões"
        verbose_name_plural = "Grupos de Permissões"

    def __str__(self):
        return self.nome

class PermissaoModulo(models.Model):
    """Regras de permissão granular por tela e cadastro para um grupo."""
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    grupo = models.ForeignKey(
        GrupoPermissao,
        on_delete=models.CASCADE,
        related_name="permissoes",
        verbose_name="Grupo de Permissão"
    )
    modulo = models.CharField(
        max_length=50,
        choices=ModuloSistema.choices,
        verbose_name="Módulo / Tela"
    )
    pode_acessar_tela = models.BooleanField(default=True, verbose_name="Acessar Tela")
    pode_visualizar_completo = models.BooleanField(default=True, verbose_name="Visualizar Completo")
    pode_incluir = models.BooleanField(default=False, verbose_name="Pode Incluir")
    pode_alterar = models.BooleanField(default=False, verbose_name="Pode Alterar")
    pode_excluir = models.BooleanField(default=False, verbose_name="Pode Excluir")
    pode_sincronizar = models.BooleanField(default=False, verbose_name="Pode Sincronizar")

    class Meta:
        unique_together = ("grupo", "modulo")
        verbose_name = "Permissão de Módulo"
        verbose_name_plural = "Permissões de Módulos"

    def __str__(self):
        return f"{self.grupo.nome} -> {self.get_modulo_display()}"

class UserProfile(models.Model):
    """Extensão do perfil de usuário corporativo integrado ao Microsoft 365 / Azure AD."""
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.OneToOneField(User, on_delete=models.CASCADE, related_name="profile")
    grupo = models.ForeignKey(
        GrupoPermissao,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="usuarios",
        verbose_name="Grupo de Permissões"
    )
    ad_oid = models.CharField(max_length=64, blank=True, default="", verbose_name="Azure AD OID")
    ad_upn = models.CharField(max_length=255, blank=True, default="", verbose_name="Azure UserPrincipalName")
    cargo = models.CharField(max_length=150, blank=True, default="", verbose_name="Cargo")
    empresa_nome = models.CharField(max_length=150, blank=True, default="Grupo Farroupilha", verbose_name="Empresa")
    telefone = models.CharField(max_length=30, blank=True, default="")
    departamento = models.CharField(max_length=100, blank=True, default="Operações Agrícolas")
    fazendas = models.ManyToManyField("pivots.Fazenda", blank=True, related_name="usuarios_autorizados")
    ativo = models.BooleanField(default=True)
    criado_em = models.DateTimeField(auto_now_add=True)
    atualizado_em = models.DateTimeField(auto_now=True)

    def __str__(self):
        grupo_nome = self.grupo.nome if self.grupo else "Sem Grupo"
        return f"{self.user.username} ({grupo_nome})"

class AuditLog(models.Model):
    """Trilha de auditoria para operações críticas em fazendas e pivôs centrais."""
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    tabela = models.CharField(max_length=100, db_index=True)
    entidade_id = models.CharField(max_length=64, db_index=True)
    acao = models.CharField(max_length=20)  # CREATE, UPDATE, DELETE, SYNC
    detalhes = models.JSONField(default=dict, blank=True)
    usuario = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True, related_name="audit_logs")
    ip_address = models.GenericIPAddressField(null=True, blank=True)
    criado_em = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        ordering = ["-criado_em"]
        verbose_name = "Registro de Auditoria"
        verbose_name_plural = "Registros de Auditoria"

    def __str__(self):
        return f"[{self.criado_em}] {self.acao} em {self.tabela} ({self.entidade_id})"


class ConfiguracaoIntegracaoAPI(models.Model):
    """Configuração de endpoint e mapeamento De/Para de payload para integração via API externa."""
    ENTIDADE_CHOICES = [
        ("fazendas", "Fazendas"),
        ("talhoes_fisicos", "Talhão Físico"),
        ("talhoes", "Talhão"),
        ("safras", "Safras"),
        ("culturas", "Culturas"),
        ("variedades", "Variedades"),
        ("parceiros", "Parceiros"),
        ("grupos_produto", "Grupos de Produto"),
        ("produtos", "Produtos"),
        ("operacoes", "Operações"),
        ("planejamento", "Planejamento Agrícola"),
    ]

    METODO_CHOICES = [
        ("GET", "GET"),
        ("POST", "POST"),
    ]

    AUTH_CHOICES = [
        ("NONE", "Sem Autenticação"),
        ("CLIENT_ID", "Client ID no Header (client_id)"),
        ("BEARER", "Bearer Token (Authorization)"),
        ("CUSTOM", "Header Customizado"),
        ("API_KEY", "API Key"),
        ("BASIC", "Basic Auth"),
    ]

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    entidade = models.CharField(max_length=50, unique=True, choices=ENTIDADE_CHOICES, verbose_name="Entidade / Cadastro")
    nome_integracao = models.CharField(max_length=150, default="API Corporativa Externa", verbose_name="Nome da Integração")
    url_endpoint = models.CharField(max_length=500, blank=True, default="", verbose_name="URL do Endpoint da API")
    metodo_http = models.CharField(max_length=10, choices=METODO_CHOICES, default="GET", verbose_name="Método HTTP")
    tipo_autenticacao = models.CharField(max_length=20, choices=AUTH_CHOICES, default="CLIENT_ID", verbose_name="Tipo de Autenticação")
    header_autenticacao = models.CharField(max_length=100, blank=True, default="client_id", verbose_name="Nome do Header de Auth")
    token_autenticacao = models.CharField(max_length=500, blank=True, default="", verbose_name="Token / Chave de Acesso")
    headers_requisicao = models.JSONField(default=list, blank=True, verbose_name="Headers HTTP da Requisição")
    caminho_lista_json = models.CharField(
        max_length=150,
        blank=True,
        default="",
        help_text="Caminho no JSON onde fica a lista de itens (ex: 'items', 'data.results' ou vazio se a raiz já for lista)"
    )
    mapeamento_payload = models.JSONField(
        default=dict,
        blank=True,
        help_text="Amarra De/Para: chave = campo de gravação do sistema, valor = campo(s) no payload de recebimento da API externa"
    )
    ativo = models.BooleanField(default=True)
    ultima_sincronizacao = models.DateTimeField(null=True, blank=True)
    criado_em = models.DateTimeField(auto_now_add=True)
    atualizado_em = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["entidade"]
        verbose_name = "Configuração de Integração API"
        verbose_name_plural = "Configurações de Integração API"

    def __str__(self):
        return f"{self.get_entidade_display()} ({self.nome_integracao})"



class ParametroSistema(models.Model):
    """
    Parâmetros e diretrizes de configuração operacional do sistema.
    Permite parametrizações globais de planejamento agrícola e tolerâncias operacionais.
    """
    TIPO_CHOICES = [
        ("INTEGER", "Número Inteiro"),
        ("BOOLEAN", "Booleano (Verdadeiro / Falso)"),
        ("STRING", "Texto"),
        ("FLOAT", "Número Decimal"),
        ("JSON", "JSON / Estruturado"),
    ]

    CATEGORIA_CHOICES = [
        ("PLANEJAMENTO", "Planejamento Agrícola"),
        ("SISTEMA", "Sistema & Segurança"),
        ("INTEGRACOES", "Integrações Externas"),
    ]

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    chave = models.CharField(max_length=80, unique=True, db_index=True, verbose_name="Chave de Identificação")
    nome = models.CharField(max_length=150, verbose_name="Nome do Parâmetro")
    descricao = models.TextField(blank=True, default="", verbose_name="Descrição e Regra")
    tipo = models.CharField(max_length=20, choices=TIPO_CHOICES, default="INTEGER", verbose_name="Tipo de Dado")
    valor = models.TextField(default="0", verbose_name="Valor Atual")
    categoria = models.CharField(max_length=50, choices=CATEGORIA_CHOICES, default="PLANEJAMENTO", verbose_name="Categoria")
    atualizado_por = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True, related_name="parametros_atualizados")
    criado_em = models.DateTimeField(auto_now_add=True)
    atualizado_em = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["categoria", "nome"]
        verbose_name = "Parâmetro do Sistema"
        verbose_name_plural = "Parâmetros do Sistema"

    def __str__(self):
        return f"{self.nome} ({self.chave}) = {self.valor}"

    @classmethod
    def get_valor(cls, chave: str, default=None):
        try:
            param = cls.objects.filter(chave=chave).first()
            if not param:
                return default
            val = param.valor
            if param.tipo == "INTEGER":
                return int(val)
            elif param.tipo == "BOOLEAN":
                return str(val).lower() in ("true", "1", "t", "sim", "yes")
            elif param.tipo == "FLOAT":
                return float(val)
            return val
        except Exception:
            return default
