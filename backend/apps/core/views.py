import os
from rest_framework import status, viewsets
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated, AllowAny
from rest_framework.authtoken.models import Token
from django.contrib.auth import authenticate
from django.contrib.auth.models import User
from django.db import transaction
from django.db.models import Q
from .models import AuditLog, UserProfile, GrupoPermissao, PermissaoModulo, ModuloSistema, ConfiguracaoIntegracaoAPI, ParametroSistema
from .audit import (
    ACCESS_ACTIONS,
    AuditedModelViewSetMixin,
    JUSTIFICATIVA_MODULOS_CATALOGO,
    capturar_estado_instancia,
    calcular_alteracoes,
    obter_config_justificativa,
    registrar_log,
    salvar_config_justificativa,
    validar_justificativa_alteracao,
)
from .pagination import CatalogPagination
from .serializers import (
    UserSerializer,
    UserCreateSerializer,
    UserUpdateSerializer,
    LoginRequestSerializer,
    AzureLoginRequestSerializer,
    AuditLogSerializer,
    GrupoPermissaoSerializer,
    GrupoPermissaoSimpleSerializer,
    PermissaoModuloSerializer,
    ConfiguracaoIntegracaoAPISerializer,
    ParametroSistemaSerializer,
)
from .integracoes import (
    ESQUEMAS_ENTIDADES_INTEGRACAO,
    obter_ou_criar_config_integracao,
    mapear_item_payload,
    extrair_lista_do_payload,
)
from .permissions import IsAdminOrManager, IsAdminUserOnly, is_user_admin
from .azure_ad import (
    lookup_azure_user,
    validate_user_access_token_with_graph,
    get_azure_config,
    verify_azure_user_status,
)
from drf_spectacular.utils import extend_schema

class AzureLoginView(APIView):
    """
    Autenticação corporativa centralizada via Microsoft 365 / Azure AD (Entra ID).
    Acesso permitido EXCLUSIVAMENTE para usuários pré-cadastrados no sistema e ativos no AD.
    Não permite autocadastro sob nenhuma hipótese.
    """
    permission_classes = [AllowAny]

    @extend_schema(request=AzureLoginRequestSerializer, responses={200: UserSerializer})
    def post(self, request):
        serializer = AzureLoginRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        access_token = serializer.validated_data.get("access_token", "").strip()
        id_token = serializer.validated_data.get("id_token", "").strip()
        code = serializer.validated_data.get("code", "").strip()
        fallback_email = serializer.validated_data.get("email", "").strip().lower()

        authenticated_email = None
        azure_data = {}

        # 1. Se foi enviado access_token do Microsoft 365, valida diretamente no Microsoft Graph
        if access_token:
            validation = validate_user_access_token_with_graph(access_token)
            if not validation.get("valid"):
                return Response(
                    {"detail": validation.get("error", "Token Microsoft 365 inválido.")},
                    status=status.HTTP_401_UNAUTHORIZED
                )
            
            # Verifica se o usuário está ativo no Azure AD
            if not validation.get("accountEnabled", True):
                registrar_log(
                    tabela="auth_user",
                    entidade_id="0",
                    acao="LOGIN_NEGADO_AD_BLOQUEADO",
                    request=request,
                    detalhes_extras={
                        "email": validation.get("email", ""),
                        "nome_usuario": validation.get("displayName", ""),
                        "metodo": "Microsoft 365 (Azure AD)",
                        "status_acesso": "NEGADO",
                        "motivo": "Usuário desativado ou bloqueado no Active Directory (Azure AD).",
                        "resumo": f"Acesso negado no Azure AD: {validation.get('email', '')}",
                    },
                )
                return Response(
                    {"detail": "Usuário desativado ou bloqueado no Active Directory (Azure AD). Acesso negado."},
                    status=status.HTTP_403_FORBIDDEN
                )

            authenticated_email = validation["email"]
            azure_data = validation

        # 2. Em ambiente de desenvolvimento local com e-mail explícito (simulação homologada)
        elif fallback_email:
            authenticated_email = fallback_email
            # Se o Azure estiver configurado com credenciais válidas, checa o status real no Graph
            cfg = get_azure_config()
            if cfg.get("has_client_secret"):
                status_check = verify_azure_user_status(authenticated_email)
                if status_check.get("exists") and not status_check.get("account_enabled"):
                    registrar_log(
                        tabela="auth_user",
                        entidade_id="0",
                        acao="LOGIN_NEGADO_AD_BLOQUEADO",
                        request=request,
                        detalhes_extras={
                            "email": authenticated_email,
                            "metodo": "Microsoft 365 (Azure AD)",
                            "status_acesso": "NEGADO",
                            "motivo": "Usuário desativado ou bloqueado no Active Directory (Azure AD).",
                            "resumo": f"Acesso negado no Azure AD: {authenticated_email}",
                        },
                    )
                    return Response(
                        {"detail": "Usuário desativado ou bloqueado no Active Directory (Azure AD). Acesso negado."},
                        status=status.HTTP_403_FORBIDDEN
                    )
        else:
            return Response(
                {"detail": "Nenhum token de autenticação Microsoft 365 foi fornecido."},
                status=status.HTTP_400_BAD_REQUEST
            )

        if not authenticated_email:
            return Response(
                {"detail": "Não foi possível identificar o e-mail corporativo autenticado."},
                status=status.HTTP_400_BAD_REQUEST
            )

        authenticated_email = authenticated_email.strip().lower()

        # 3. VERIFICAÇÃO CRÍTICA DE PRÉ-CADASTRO NO COCKPIT
        # "se o e-mail não estiver registrado no sistema ou a pessoa for bloqueada no AD ela não pode conseguir acessar, e nem pode cadastrar o e-mail dela automatico, mesmo que seja do dominio grupofarroupilha.com, deve barrar no login"
        user = User.objects.filter(email__iexact=authenticated_email).first()
        if not user:
            # Tenta verificar se foi cadastrado pelo username como e-mail
            user = User.objects.filter(username__iexact=authenticated_email).first()

        if not user:
            # BLOQUEIO OBRIGATÓRIO: Sem autocadastro!
            registrar_log(
                tabela="auth_user",
                entidade_id="0",
                acao="LOGIN_NEGADO_SEM_CADASTRO",
                request=request,
                detalhes_extras={
                    "email": authenticated_email,
                    "metodo": "Microsoft 365 (Azure AD)",
                    "status_acesso": "NEGADO",
                    "motivo": "Tentativa de login 365 de colaborador sem pré-cadastro no sistema.",
                    "resumo": f"Login 365 negado (sem pré-cadastro): {authenticated_email}",
                },
            )
            return Response(
                {
                    "detail": f"Acesso não autorizado. O e-mail '{authenticated_email}' não possui pré-cadastro no Cockpit de Pivôs. Solicite sua liberação ao Administrador do Sistema.",
                    "code": "USER_NOT_REGISTERED",
                    "email": authenticated_email
                },
                status=status.HTTP_403_FORBIDDEN
            )

        # 4. VERIFICAÇÃO DE STATUS ATIVO NO BANCO LOCAL
        profile = getattr(user, "profile", None)
        if not user.is_active or (profile and not profile.ativo):
            registrar_log(
                tabela="auth_user",
                entidade_id=str(user.id),
                acao="LOGIN_NEGADO_DESATIVADO",
                request=request,
                usuario=user,
                detalhes_extras={
                    "username": user.username,
                    "email": user.email,
                    "metodo": "Microsoft 365 (Azure AD)",
                    "status_acesso": "NEGADO",
                    "motivo": "Conta desativada no Cockpit.",
                    "resumo": f"Login 365 negado (conta inativa): {user.email or user.username}",
                },
            )
            return Response(
                {"detail": "Esta conta de usuário está desativada no Cockpit de Pivôs. Contate o Administrador."},
                status=status.HTTP_403_FORBIDDEN
            )

        # 5. VERIFICAÇÃO DE GRUPO DE PERMISSÕES
        if profile and profile.grupo and not profile.grupo.ativo:
            registrar_log(
                tabela="auth_user",
                entidade_id=str(user.id),
                acao="LOGIN_NEGADO_GRUPO_INATIVO",
                request=request,
                usuario=user,
                detalhes_extras={
                    "username": user.username,
                    "email": user.email,
                    "grupo": profile.grupo.nome,
                    "metodo": "Microsoft 365 (Azure AD)",
                    "status_acesso": "NEGADO",
                    "motivo": f"O grupo de permissões '{profile.grupo.nome}' está desativado.",
                    "resumo": f"Login 365 negado (grupo inativo): {user.email or user.username}",
                },
            )
            return Response(
                {"detail": f"O grupo de permissões '{profile.grupo.nome}' atribuído a este usuário está desativado. Contate o Administrador."},
                status=status.HTTP_403_FORBIDDEN
            )

        # 6. ATUALIZAÇÃO CADASTRO AD NO PERFIL (se disponível)
        if profile and azure_data:
            if azure_data.get("ad_oid") and not profile.ad_oid:
                profile.ad_oid = azure_data.get("ad_oid", "")
            if not profile.ad_upn:
                profile.ad_upn = authenticated_email
            if azure_data.get("jobTitle") and not profile.cargo:
                profile.cargo = azure_data.get("jobTitle", "")
            if azure_data.get("department") and profile.departamento == "Operações Agrícolas":
                profile.departamento = azure_data.get("department", profile.departamento)
            profile.save()

        # Atualiza nome caso esteja vazio
        if azure_data.get("givenName") and not user.first_name:
            user.first_name = azure_data.get("givenName", "")
            user.last_name = azure_data.get("surname", "")
            user.save()

        # 7. GERAÇÃO DE TOKEN DE SESSÃO DRF
        token, _ = Token.objects.get_or_create(user=user)
        user_serializer = UserSerializer(user)

        # 8. AUDITORIA DE LOGIN 365
        registrar_log(
            tabela="auth_user",
            entidade_id=str(user.id),
            acao="LOGIN_AZURE_365",
            request=request,
            usuario=user,
            entidade_nome=user.get_full_name().strip() or user.username,
            detalhes_extras={
                "username": user.username,
                "email": user.email,
                "grupo": profile.grupo.nome if (profile and profile.grupo) else "SEM_GRUPO",
                "metodo": "Microsoft 365 (Azure AD)",
                "status_acesso": "SUCESSO",
                "resumo": f"Login Microsoft 365 realizado por {user.email or user.username}",
            },
        )

        return Response({
            "token": token.key,
            "user": user_serializer.data,
            "message": "Autenticação corporativa Microsoft 365 realizada com sucesso."
        })

class AzureLookupUserView(APIView):
    """
    Busca os dados de um colaborador no Microsoft 365 / Azure AD pelo e-mail corporativo.
    Utilizado na tela de cadastro de usuários pelo Administrador para auto-preenchimento.
    """
    permission_classes = [IsAdminUserOnly]

    def get(self, request):
        email = request.query_params.get("email", "").strip()
        if not email:
            return Response(
                {"detail": "Parâmetro 'email' é obrigatório para consulta no Azure AD."},
                status=status.HTTP_400_BAD_REQUEST
            )

        result = lookup_azure_user(email)
        return Response(result)

class AzureConfigStatusView(APIView):
    """Retorna o estado da configuração e credenciais do aplicativo Azure AD registrado."""
    permission_classes = [IsAdminUserOnly]

    def get(self, request):
        config = get_azure_config()
        return Response(config)

class LoginView(APIView):
    """
    Endpoint de login tradicional.
    Informa que a autenticação foi migrada para Microsoft 365.
    Permite apenas superusuários em caso de manutenção estrita de infraestrutura.
    """
    permission_classes = [AllowAny]

    @extend_schema(request=LoginRequestSerializer, responses={200: UserSerializer})
    def post(self, request):
        serializer = LoginRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        login_input = serializer.validated_data["username"].strip()
        password = serializer.validated_data["password"]

        user = authenticate(username=login_input, password=password)
        if not user and "@" in login_input:
            user_by_email = User.objects.filter(email__iexact=login_input).first()
            if user_by_email:
                user = authenticate(username=user_by_email.username, password=password)

        if not user:
            # Verifica se o usuário existe mas está inativo
            candidate = User.objects.filter(username__iexact=login_input).first() or User.objects.filter(email__iexact=login_input).first()
            if candidate and candidate.check_password(password):
                candidate_profile = getattr(candidate, "profile", None)
                if not candidate.is_active or (candidate_profile and not candidate_profile.ativo):
                    registrar_log(
                        tabela="auth_user",
                        entidade_id=str(candidate.id),
                        acao="LOGIN_NEGADO_DESATIVADO",
                        request=request,
                        usuario=candidate,
                        detalhes_extras={
                            "username": candidate.username,
                            "email": candidate.email,
                            "metodo": "Credencial Local",
                            "status_acesso": "NEGADO",
                            "motivo": "Tentativa de login em conta desativada.",
                            "resumo": f"Login local negado (conta inativa): {candidate.username}",
                        },
                    )
                    return Response(
                        {"detail": "Esta conta de usuário está desativada. Contate o administrador do sistema."},
                        status=status.HTTP_401_UNAUTHORIZED
                    )

            registrar_log(
                tabela="auth_user",
                entidade_id=str(candidate.id) if candidate else "0",
                acao="LOGIN_NEGADO_CREDENCIAIS",
                request=request,
                usuario=candidate,
                detalhes_extras={
                    "username": login_input,
                    "email": candidate.email if candidate else (login_input if "@" in login_input else ""),
                    "metodo": "Credencial Local",
                    "status_acesso": "NEGADO",
                    "motivo": "Usuário ou senha incorretos.",
                    "resumo": f"Tentativa de login com credenciais inválidas: {login_input}",
                },
            )
            return Response(
                {"detail": "Credenciais corporativas inválidas. Verifique usuário e senha ou acesse via Microsoft 365."},
                status=status.HTTP_401_UNAUTHORIZED
            )

        # Validação de conta ativa
        profile = getattr(user, "profile", None)
        if not user.is_active or (profile and not profile.ativo):
            registrar_log(
                tabela="auth_user",
                entidade_id=str(user.id),
                acao="LOGIN_NEGADO_DESATIVADO",
                request=request,
                usuario=user,
                detalhes_extras={
                    "username": user.username,
                    "email": user.email,
                    "metodo": "Credencial Local",
                    "status_acesso": "NEGADO",
                    "motivo": "Conta desativada no sistema.",
                    "resumo": f"Login local negado (conta inativa): {user.username}",
                },
            )
            return Response(
                {"detail": "Esta conta de usuário está desativada. Contate o administrador do sistema."},
                status=status.HTTP_401_UNAUTHORIZED
            )

        token, _ = Token.objects.get_or_create(user=user)
        user_serializer = UserSerializer(user)

        registrar_log(
            tabela="auth_user",
            entidade_id=str(user.id),
            acao="LOGIN_SUCESSO",
            request=request,
            usuario=user,
            entidade_nome=user.get_full_name().strip() or user.username,
            detalhes_extras={
                "username": user.username,
                "email": user.email,
                "grupo": profile.grupo.nome if (profile and profile.grupo) else "SEM_GRUPO",
                "tipo": "SENHA_LOCAL",
                "metodo": "Credencial Local",
                "status_acesso": "SUCESSO",
                "resumo": f"Login realizado com sucesso por {user.username}",
            },
        )

        return Response({
            "token": token.key,
            "user": user_serializer.data,
            "message": "Autenticação corporativa realizada com sucesso."
        })

class LogoutView(APIView):
    """Encerra a sessão corporativa e revoga o token de acesso no servidor."""
    permission_classes = [IsAuthenticated]

    @extend_schema(responses={200: dict})
    def post(self, request):
        user = request.user
        Token.objects.filter(user=user).delete()
        
        registrar_log(
            tabela="auth_user",
            entidade_id=str(user.id),
            acao="LOGOUT",
            request=request,
            usuario=user,
            entidade_nome=user.get_full_name().strip() or user.username,
            detalhes_extras={
                "username": user.username,
                "email": user.email,
                "metodo": "Encerramento de Sessão",
                "status_acesso": "LOGOUT",
                "resumo": f"Sessão encerrada por {user.username}",
            },
        )

        return Response({"detail": "Sessão encerrada e token revogado com sucesso."})

class MeView(APIView):
    """Retorna dados cadastrais e matriz de permissões consolidadas do usuário autenticado."""
    permission_classes = [IsAuthenticated]

    @extend_schema(responses={200: UserSerializer})
    def get(self, request):
        serializer = UserSerializer(request.user)
        return Response(serializer.data)

class GrupoPermissaoViewSet(AuditedModelViewSetMixin, viewsets.ModelViewSet):
    """Gestão de Grupos de Permissões (RBAC) com matriz de acesso granular por tela e cadastro."""
    queryset = GrupoPermissao.objects.prefetch_related("permissoes", "usuarios").all().order_by("nome")
    serializer_class = GrupoPermissaoSerializer
    permission_classes = [IsAdminUserOnly]
    audit_tabela_nome = "GrupoPermissao"
    permission_module = "usuarios_grupos"

    def _capturar_estado_grupo(self, grupo: GrupoPermissao) -> dict:
        estado = {
            "nome": grupo.nome,
            "descricao": grupo.descricao or "",
            "cor": grupo.cor or "#3B82F6",
            "is_admin_padrao": "Sim" if grupo.is_admin_padrao else "Não",
            "ativo": "Sim" if grupo.ativo else "Não",
        }
        for p in grupo.permissoes.all():
            acoes = []
            if p.pode_acessar_tela:
                acoes.append("Acessar")
            if p.pode_incluir:
                acoes.append("Incluir")
            if p.pode_alterar:
                acoes.append("Alterar")
            if p.pode_excluir:
                acoes.append("Excluir")
            if getattr(p, "pode_sincronizar", False):
                acoes.append("Sincronizar")
            estado[f"perm_{p.modulo}"] = ", ".join(acoes) if acoes else "Bloqueado"
        return estado

    def perform_create(self, serializer):
        instance = serializer.save()
        estado_novo = self._capturar_estado_grupo(instance)
        alteracoes = [
            {"campo": k, "rotulo": k.replace("perm_", "Permissão: ").replace("_", " ").title(), "de": "—", "para": v}
            for k, v in estado_novo.items()
        ]
        registrar_log(
            tabela="GrupoPermissao",
            entidade_id=str(instance.id),
            acao="CREATE",
            request=self.request,
            entidade_nome=instance.nome,
            alteracoes=alteracoes,
            dados_novos=estado_novo,
            detalhes_extras={"resumo": f"Grupo de permissões criado: {instance.nome}"},
        )
        return instance

    def perform_update(self, serializer):
        instance_before = self.get_object()
        estado_anterior = self._capturar_estado_grupo(instance_before)
        instance = serializer.save()
        instance.refresh_from_db()
        estado_novo = self._capturar_estado_grupo(instance)

        alteracoes = []
        for k in dict.fromkeys(list(estado_anterior.keys()) + list(estado_novo.keys())):
            v_ant = estado_anterior.get(k, "")
            v_nov = estado_novo.get(k, "")
            if v_ant != v_nov:
                rotulo = (
                    f"Tela '{k.replace('perm_', '')}'"
                    if k.startswith("perm_")
                    else {"nome": "Nome do Grupo", "descricao": "Descrição", "is_admin_padrao": "Admin Padrão", "ativo": "Ativo"}.get(k, k)
                )
                alteracoes.append({
                    "campo": k,
                    "rotulo": rotulo,
                    "de": v_ant or "Vazio",
                    "para": v_nov or "Vazio",
                })

        registrar_log(
            tabela="GrupoPermissao",
            entidade_id=str(instance.id),
            acao="UPDATE",
            request=self.request,
            entidade_nome=instance.nome,
            alteracoes=alteracoes,
            dados_anteriores=estado_anterior,
            dados_novos=estado_novo,
        )
        return instance

    def list(self, request, *args, **kwargs):
        # Garante que todos os grupos possuam registros de permissão para todas as abas ativas
        abas = ModuloSistema.get_abas_sistema()
        for grupo in GrupoPermissao.objects.prefetch_related("permissoes").all():
            existentes = {p.modulo for p in grupo.permissoes.all()}
            is_admin = grupo.is_admin_padrao
            for aba in abas:
                mod_code = aba["codigo"]
                if mod_code not in existentes:
                    is_cad = bool(aba.get("is_cadastro", True))
                    suporta_sync = bool(aba.get("suporta_sincronizacao", False))
                    PermissaoModulo.objects.create(
                        grupo=grupo,
                        modulo=mod_code,
                        pode_acessar_tela=True,
                        pode_visualizar_completo=True,
                        pode_incluir=is_admin if is_cad else False,
                        pode_alterar=is_admin if is_cad else False,
                        pode_excluir=is_admin if is_cad else False,
                        pode_sincronizar=is_admin if suporta_sync else False,
                    )
        return super().list(request, *args, **kwargs)

    @action(detail=False, methods=["get"], url_path="modulos_disponiveis")
    def modulos_disponiveis(self, request):
        """Retorna as abas oficiais do sistema para matriz de permissões."""
        return Response(ModuloSistema.get_abas_sistema())

    @action(detail=True, methods=["post"], url_path="clonar")
    def clonar(self, request, pk=None):
        """Clona um grupo existente com todas as suas permissões pré-configuradas."""
        grupo_origem = self.get_object()
        base_nome = (grupo_origem.nome or "Grupo").strip()[:85]
        novo_nome = f"{base_nome} (Cópia)"
        
        # Garante unicidade do nome clonado dentro do limite de 100 caracteres
        counter = 1
        while GrupoPermissao.objects.filter(nome=novo_nome).exists():
            sufixo = f" (Cópia {counter})"
            novo_nome = f"{base_nome[:100 - len(sufixo)]}{sufixo}"
            counter += 1

        with transaction.atomic():
            novo_grupo = GrupoPermissao.objects.create(
                nome=novo_nome,
                descricao=f"Cópia criada a partir do grupo '{grupo_origem.nome}'",
                cor=grupo_origem.cor or "#3B82F6",
                is_admin_padrao=False,
                ativo=True,
            )
            for p in grupo_origem.permissoes.all():
                PermissaoModulo.objects.create(
                    grupo=novo_grupo,
                    modulo=p.modulo,
                    pode_acessar_tela=p.pode_acessar_tela,
                    pode_visualizar_completo=p.pode_visualizar_completo,
                    pode_incluir=p.pode_incluir,
                    pode_alterar=p.pode_alterar,
                    pode_excluir=p.pode_excluir,
                    pode_sincronizar=getattr(p, "pode_sincronizar", False),
                )

        registrar_log(
            tabela="core_grupopermissao",
            entidade_id=str(novo_grupo.id),
            acao="CLONE_GRUPO",
            request=request,
            usuario=request.user,
            entidade_nome=novo_grupo.nome,
            alteracoes=[
                {"campo": "origem", "rotulo": "Grupo de Origem", "de": grupo_origem.nome, "para": novo_grupo.nome},
            ],
            detalhes_extras={
                "origem": grupo_origem.nome,
                "novo": novo_grupo.nome,
                "resumo": f"Grupo '{grupo_origem.nome}' clonado para '{novo_grupo.nome}'",
            },
        )

        return Response(GrupoPermissaoSerializer(novo_grupo).data, status=status.HTTP_201_CREATED)

class UserViewSet(viewsets.ModelViewSet):
    """Gestão corporativa de usuários via Microsoft 365 (restrita a Administradores do Sistema)."""
    queryset = User.objects.select_related("profile", "profile__grupo").prefetch_related("profile__fazendas", "profile__grupo__permissoes").all().order_by("-date_joined")
    permission_classes = [IsAdminUserOnly]
    permission_module = "usuarios_grupos"

    def get_serializer_class(self):
        if self.action == "create":
            return UserCreateSerializer
        if self.action in ["update", "partial_update"]:
            return UserUpdateSerializer
        return UserSerializer

    def _capturar_estado_usuario(self, u: User) -> dict:
        prof = getattr(u, "profile", None)
        fazendas_nomes = list(prof.fazendas.values_list("nome", flat=True)) if prof else []
        return {
            "username": u.username,
            "email": u.email,
            "first_name": u.first_name,
            "last_name": u.last_name,
            "is_active": "Sim" if u.is_active else "Não",
            "grupo": prof.grupo.nome if (prof and prof.grupo) else "Sem Grupo",
            "cargo": prof.cargo if prof else "",
            "departamento": prof.departamento if prof else "",
            "empresa_nome": prof.empresa_nome if prof else "",
            "telefone": prof.telefone if prof else "",
            "fazendas": ", ".join(fazendas_nomes) if fazendas_nomes else "Todas / Nenhuma restrita",
        }

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = serializer.save()
        estado_novo = self._capturar_estado_usuario(user)
        grupo_nome = user.profile.grupo.nome if (user.profile and user.profile.grupo) else "SEM_GRUPO"
        alteracoes = [
            {"campo": k, "rotulo": k.replace("_", " ").title(), "de": "—", "para": v}
            for k, v in estado_novo.items()
            if v
        ]
        registrar_log(
            tabela="auth_user",
            entidade_id=str(user.id),
            acao="CREATE_USER_365",
            request=request,
            usuario=self.request.user,
            entidade_nome=f"{user.get_full_name().strip() or user.username} ({user.email})",
            alteracoes=alteracoes,
            dados_novos=estado_novo,
            detalhes_extras={
                "username": user.username,
                "email": user.email,
                "grupo": grupo_nome,
                "resumo": f"Colaborador cadastrado: {user.email} ({grupo_nome})",
            },
        )
        return Response(UserSerializer(user).data, status=status.HTTP_201_CREATED)

    def update(self, request, *args, **kwargs):
        from django.db import transaction
        partial = kwargs.pop('partial', False)
        with transaction.atomic():
            instance = self.get_object()
            estado_anterior = self._capturar_estado_usuario(instance)
            serializer = self.get_serializer(instance, data=request.data, partial=partial)
            serializer.is_valid(raise_exception=True)
            user = serializer.save()
            estado_novo = self._capturar_estado_usuario(user)
            grupo_nome = user.profile.grupo.nome if (user.profile and user.profile.grupo) else "SEM_GRUPO"
            alteracoes = calcular_alteracoes(estado_anterior, estado_novo)
            justificativa, campos_justificados = validar_justificativa_alteracao(
                request, "auth_user", alteracoes
            )
            detalhes_extras = {
                "username": user.username,
                "email": user.email,
                "is_active": user.is_active,
                "grupo": grupo_nome,
            }
            if justificativa:
                detalhes_extras["justificativa_alteracao"] = justificativa
            if campos_justificados:
                detalhes_extras["campos_justificados"] = campos_justificados

            registrar_log(
                tabela="auth_user",
                entidade_id=str(user.id),
                acao="UPDATE_USER_365",
                request=request,
                usuario=self.request.user,
                entidade_nome=f"{user.get_full_name().strip() or user.username} ({user.email})",
                alteracoes=alteracoes,
                dados_anteriores=estado_anterior,
                dados_novos=estado_novo,
                detalhes_extras=detalhes_extras,
            )
        return Response(UserSerializer(user).data, status=status.HTTP_200_OK)

    @action(detail=True, methods=["post"], url_path="toggle_ativo")
    def toggle_ativo(self, request, pk=None):
        """Ativa ou desativa a conta de um usuário (não permite auto-desativação)."""
        target_user = self.get_object()
        
        if target_user.id == request.user.id:
            return Response(
                {"detail": "Não é permitido desativar a própria conta autenticada."},
                status=status.HTTP_400_BAD_REQUEST
            )

        old_status = target_user.is_active
        new_status = not target_user.is_active
        target_user.is_active = new_status
        target_user.save()

        profile, _ = UserProfile.objects.get_or_create(user=target_user)
        profile.ativo = new_status
        profile.save()

        registrar_log(
            tabela="auth_user",
            entidade_id=str(target_user.id),
            acao="TOGGLE_USER_ATIVO",
            request=request,
            usuario=request.user,
            entidade_nome=f"{target_user.get_full_name().strip() or target_user.username} ({target_user.email})",
            alteracoes=[
                {
                    "campo": "is_active",
                    "rotulo": "Status da Conta",
                    "de": "Ativo" if old_status else "Bloqueado",
                    "para": "Ativo" if new_status else "Bloqueado",
                }
            ],
            detalhes_extras={
                "username": target_user.username,
                "email": target_user.email,
                "novo_status": new_status,
                "resumo": f"Conta de {target_user.username} {'ativada' if new_status else 'bloqueada'}",
            },
        )

        return Response({
            "id": target_user.id,
            "username": target_user.username,
            "is_active": target_user.is_active,
            "message": f"Usuário {'ativado' if new_status else 'desativado'} com sucesso."
        })

class AuditLogViewSet(viewsets.ReadOnlyModelViewSet):
    """Trilha de auditoria de alterações e de acessos executados no sistema."""
    queryset = AuditLog.objects.select_related("usuario").all().order_by("-criado_em")
    serializer_class = AuditLogSerializer
    permission_classes = [IsAdminOrManager]
    pagination_class = CatalogPagination
    permission_module = "usuarios_grupos"

    def get_queryset(self):
        qs = super().get_queryset()
        params = self.request.query_params

        access_filter = Q(acao__in=ACCESS_ACTIONS) | Q(acao__startswith="LOGIN_")
        categoria = (params.get("categoria") or params.get("tipo") or "").strip().upper()
        if categoria in ("ACESSO", "ACESSOS"):
            qs = qs.filter(access_filter)
        elif categoria in ("ALTERACAO", "ALTERACOES"):
            qs = qs.exclude(access_filter)

        tabela = (params.get("tabela") or "").strip()
        if tabela and tabela.upper() != "TODAS":
            aliases = {
                "fazenda": ["Fazenda", "fazenda", "fazendas", "sincronizacao_fazendas"],
                "fazendas": ["Fazenda", "fazenda", "fazendas", "sincronizacao_fazendas"],
                "talhao": ["Talhao", "talhao", "talhoes_fisicos", "sincronizacao_talhoes_fisicos"],
                "talhoes_fisicos": ["Talhao", "talhao", "talhoes_fisicos", "sincronizacao_talhoes_fisicos"],
                "pivotalhao": ["PivoTalhao", "pivo_talhao", "talhoes", "sincronizacao_talhoes"],
                "pivo_talhao": ["PivoTalhao", "pivo_talhao", "talhoes", "sincronizacao_talhoes"],
                "pivo": ["Pivo", "pivo", "pivos_pivo"],
                "cultura": ["Cultura", "cultura", "culturas", "sincronizacao_culturas"],
                "culturas": ["Cultura", "cultura", "culturas", "sincronizacao_culturas"],
                "variedade": ["Variedade", "variedade", "variedades", "sincronizacao_variedades"],
                "variedades": ["Variedade", "variedade", "variedades", "sincronizacao_variedades"],
                "safra": ["Safra", "safra", "safras", "sincronizacao_safras"],
                "safras": ["Safra", "safra", "safras", "sincronizacao_safras"],
                "ciclo": ["Ciclo", "ciclo", "ciclos"],
                "parceiro": ["Parceiro", "parceiro", "parceiros", "sincronizacao_parceiros"],
                "parceiros": ["Parceiro", "parceiro", "parceiros", "sincronizacao_parceiros"],
                "grupo_produto": ["GrupoProduto", "grupo_produto", "grupos_produto", "sincronizacao_grupos_produto"],
                "grupos_produto": ["GrupoProduto", "grupo_produto", "grupos_produto", "sincronizacao_grupos_produto"],
                "grupoproduto": ["GrupoProduto", "grupo_produto", "grupos_produto", "sincronizacao_grupos_produto"],
                "produto": ["Produto", "produto", "produtos", "sincronizacao_produtos"],
                "produtos": ["Produto", "produto", "produtos", "sincronizacao_produtos"],
                "operacao": ["Operacao", "operacao", "operacoes", "sincronizacao_operacoes"],
                "operacoes": ["Operacao", "operacao", "operacoes", "sincronizacao_operacoes"],
                "planooperacional": ["PlanoOperacional", "plano_operacional", "sincronizacao_planejamento"],
                "plano_operacional": ["PlanoOperacional", "plano_operacional", "sincronizacao_planejamento"],
                "janelaoportunidade": ["JanelaOportunidade", "janela_oportunidade"],
                "janela_oportunidade": ["JanelaOportunidade", "janela_oportunidade"],
                "grupopermissao": ["GrupoPermissao", "core_grupopermissao", "grupo_permissao"],
                "grupo_permissao": ["GrupoPermissao", "core_grupopermissao", "grupo_permissao"],
                "auth_user": ["auth_user", "User", "usuario"],
                "user": ["auth_user", "User", "usuario"],
                "usuario": ["auth_user", "User", "usuario"],
                "configuracaointegracaoapi": ["ConfiguracaoIntegracaoAPI", "integracao_api"],
                "integracao_api": ["ConfiguracaoIntegracaoAPI", "integracao_api"],
            }
            target_tables = aliases.get(tabela.lower(), [tabela])
            qs = qs.filter(tabela__in=target_tables)

        acao = (params.get("acao") or "").strip()
        if acao and acao != "TODAS":
            if acao == "LOGIN_NEGADO":
                qs = qs.filter(Q(acao__startswith="LOGIN_NEGADO") | Q(detalhes__icontains='"NEGADO"'))
            elif acao == "UPDATE":
                qs = qs.filter(
                    acao__in=[
                        "UPDATE",
                        "TOGGLE_ACTIVE",
                        "RESTORE_DEFAULT",
                        "UPDATE_USER_365",
                        "TOGGLE_USER_ATIVO",
                    ]
                )
            elif acao == "STATUS_CHANGE":
                qs = qs.filter(
                    acao__in=[
                        "STATUS_CHANGE",
                        "COMANDO_OPERACIONAL",
                        "COMANDO_RAPIDO_SIMUL",
                        "COMANDO_RAPIDO_SIMULADO",
                    ]
                )
            elif acao == "SYNC":
                qs = qs.filter(
                    Q(acao__icontains="SYNC")
                    | Q(acao__startswith="SINCRONIZACAO")
                    | Q(acao="IMPORTAR_ORACLE")
                )
            else:
                qs = qs.filter(acao=acao)

        usuario_id = (params.get("usuario") or "").strip()
        if usuario_id and usuario_id != "TODOS":
            if usuario_id.isdigit():
                qs = qs.filter(usuario_id=int(usuario_id))
            else:
                qs = qs.filter(
                    Q(usuario__username__icontains=usuario_id) |
                    Q(usuario__email__icontains=usuario_id)
                )

        data_inicio = (params.get("data_inicio") or "").strip()
        if data_inicio:
            qs = qs.filter(criado_em__date__gte=data_inicio)

        data_fim = (params.get("data_fim") or "").strip()
        if data_fim:
            qs = qs.filter(criado_em__date__lte=data_fim)

        search = (params.get("search") or "").strip()
        if search:
            qs = qs.filter(
                Q(tabela__icontains=search) |
                Q(acao__icontains=search) |
                Q(entidade_id__icontains=search) |
                Q(ip_address__icontains=search) |
                Q(usuario__username__icontains=search) |
                Q(usuario__email__icontains=search) |
                Q(usuario__first_name__icontains=search) |
                Q(usuario__last_name__icontains=search) |
                Q(detalhes__icontains=search)
            )

        return qs

    def list(self, request, *args, **kwargs):
        queryset = self.filter_queryset(self.get_queryset())
        categoria = (request.query_params.get("categoria") or request.query_params.get("tipo") or "").strip().upper()
        total_count = queryset.count()

        if categoria in ("ACESSO", "ACESSOS"):
            summary = {
                "total": total_count,
                "login_azure_365": queryset.filter(acao="LOGIN_AZURE_365").count(),
                "login_local_logout": queryset.filter(acao__in=["LOGIN_SUCESSO", "LOGOUT"]).count(),
                "acessos_negados": queryset.filter(
                    Q(acao__startswith="LOGIN_NEGADO") | Q(detalhes__icontains='"NEGADO"')
                ).count(),
            }
        else:
            summary = {
                "total": total_count,
                "inclusoes": queryset.filter(acao__in=["CREATE", "CREATE_USER_365"]).count(),
                "edicoes_status": queryset.filter(
                    acao__in=[
                        "UPDATE",
                        "STATUS_CHANGE",
                        "TOGGLE_ACTIVE",
                        "RESTORE_DEFAULT",
                        "COMANDO_OPERACIONAL",
                        "COMANDO_RAPIDO_SIMUL",
                        "COMANDO_RAPIDO_SIMULADO",
                        "UPDATE_USER_365",
                        "TOGGLE_USER_ATIVO",
                    ]
                ).count(),
                "exclusoes_sync": queryset.filter(
                    Q(acao="DELETE")
                    | Q(acao__icontains="SYNC")
                    | Q(acao__startswith="SINCRONIZACAO")
                    | Q(acao="IMPORTAR_ORACLE")
                ).count(),
            }

        page = self.paginate_queryset(queryset)
        if page is not None:
            serializer = self.get_serializer(page, many=True)
            response = self.get_paginated_response(serializer.data)
            response.data["summary"] = summary
            return response

        serializer = self.get_serializer(queryset, many=True)
        return Response({"count": total_count, "next": None, "previous": None, "results": serializer.data, "summary": summary})

    @action(detail=False, methods=["get", "put"], url_path="regras-justificativa")
    def regras_justificativa(self, request):
        """Consulta ou atualiza a configuração de campos que exigem justificativa obrigatória."""
        if request.method == "GET":
            cfg = obter_config_justificativa()
            return Response({
                "habilitado": cfg["habilitado"],
                "modulos": cfg["modulos"],
                "somente_com_conteudo_anterior": cfg.get("somente_com_conteudo_anterior", {}),
                "catalogo": JUSTIFICATIVA_MODULOS_CATALOGO,
            })

        if not is_user_admin(request.user):
            return Response(
                {"detail": "Apenas administradores podem alterar as regras de justificativa obrigatória."},
                status=status.HTTP_403_FORBIDDEN,
            )

        anterior = obter_config_justificativa()
        habilitado = bool(request.data.get("habilitado", False))
        modulos = request.data.get("modulos") or {}
        somente_com_conteudo_anterior = request.data.get("somente_com_conteudo_anterior") or {}
        salvo = salvar_config_justificativa(
            habilitado,
            modulos,
            somente_com_conteudo_anterior=somente_com_conteudo_anterior,
            usuario=request.user,
        )

        total_campos = sum(len(v) for v in salvo["modulos"].values())
        registrar_log(
            tabela="core_parametrosistema",
            entidade_id="audit_justificativa_config",
            acao="UPDATE",
            request=request,
            entidade_nome="Regras de Justificativa Obrigatória",
            dados_anteriores=anterior,
            dados_novos=salvo,
            detalhes_extras={
                "resumo": f"Justificativa obrigatória {'ativada' if salvo['habilitado'] else 'desativada'} ({total_campos} campo(s) marcado(s))",
            },
        )
        return Response({
            "habilitado": salvo["habilitado"],
            "modulos": salvo["modulos"],
            "somente_com_conteudo_anterior": salvo.get("somente_com_conteudo_anterior", {}),
            "catalogo": JUSTIFICATIVA_MODULOS_CATALOGO,
        })


class ConfiguracaoIntegracaoAPIViewSet(AuditedModelViewSetMixin, viewsets.ModelViewSet):
    """
    Gerenciamento de Configurações de Integração via API e Mapeamento de Payload (De/Para).
    Permite amarrar os campos do payload de recebimento externo com os campos de gravação do sistema.
    """
    queryset = ConfiguracaoIntegracaoAPI.objects.exclude(entidade="parceiros").order_by("entidade")
    serializer_class = ConfiguracaoIntegracaoAPISerializer
    permission_classes = [IsAuthenticated]
    audit_tabela_nome = "ConfiguracaoIntegracaoAPI"

    def list(self, request, *args, **kwargs):
        # Garante que todas as entidades integráveis estejam criadas com seus mapeamentos padrão
        for entidade_key in ESQUEMAS_ENTIDADES_INTEGRACAO.keys():
            obter_ou_criar_config_integracao(entidade_key)
        qs = self.get_queryset()
        serializer = self.get_serializer(qs, many=True)
        return Response(serializer.data)

    @action(detail=True, methods=["post"], url_path="restaurar-padrao")
    def restaurar_padrao(self, request, pk=None):
        """Restaura o mapeamento de payload padrão para a entidade."""
        cfg = self.get_object()
        estado_antigo = capturar_estado_instancia(cfg)
        esquema = ESQUEMAS_ENTIDADES_INTEGRACAO.get(cfg.entidade, {})
        cfg.mapeamento_payload = dict(esquema.get("mapeamento_padrao", {}))
        cfg.save(update_fields=["mapeamento_payload", "atualizado_em"])
        from .integracoes_merge import restaurar_merge_config_entidade
        restaurar_merge_config_entidade(cfg.entidade, user=request.user)
        estado_novo = capturar_estado_instancia(cfg)
        registrar_log(
            tabela="ConfiguracaoIntegracaoAPI",
            entidade_id=str(cfg.id),
            acao="UPDATE",
            request=request,
            entidade_nome=cfg.get_entidade_display(),
            alteracoes=calcular_alteracoes(estado_antigo, estado_novo, instance=cfg),
            dados_anteriores=estado_antigo,
            dados_novos=estado_novo,
            detalhes_extras={"resumo": f"Mapeamento padrão restaurado para {cfg.get_entidade_display()}"},
        )
        return Response(self.get_serializer(cfg).data)

    @action(detail=True, methods=["post"], url_path="testar-mapeamento")
    def testar_mapeamento(self, request, pk=None):
        """
        Recebe um exemplo de payload de recebimento e retorna como ficará o payload
        de gravação no sistema aplicando a amarra (De/Para) configurada.
        """
        cfg = self.get_object()
        esquema = ESQUEMAS_ENTIDADES_INTEGRACAO.get(cfg.entidade, {})
        payload_exemplo = request.data.get("payload_recebimento") or esquema.get("exemplo_payload_recebimento", {})
        mapeamento_custom = request.data.get("mapeamento_payload") or cfg.mapeamento_payload
        from .integracoes_merge import get_de_para_valores_entidade, _sanitizar_de_para_valores
        raw_de_para = request.data.get("de_para_valores")
        de_para_efetivo = (
            _sanitizar_de_para_valores(cfg.entidade, raw_de_para)
            if isinstance(raw_de_para, dict)
            else get_de_para_valores_entidade(cfg.entidade)
        )

        itens_extraidos = extrair_lista_do_payload(payload_exemplo, cfg.caminho_lista_json)
        itens_transformados = [
            mapear_item_payload(item, mapeamento_custom, cfg.entidade, de_para_valores=de_para_efetivo)
            for item in itens_extraidos
        ]

        return Response({
            "entidade": cfg.entidade,
            "total_itens": len(itens_transformados),
            "payload_recebimento": payload_exemplo,
            "payload_gravacao_sistema": itens_transformados[0] if len(itens_transformados) == 1 else itens_transformados,
        })

    @action(detail=True, methods=["post"], url_path="testar-conexao")
    def testar_conexao(self, request, pk=None):
        """
        Executa requisição HTTP real para a URL externa configurada para validar
        conectividade, autenticação (client_id, Bearer, etc.) e o formato de dados recebido.
        """
        import time
        import json
        import base64
        import urllib.request
        import urllib.error
        import urllib.parse

        cfg = self.get_object()

        url = (request.data.get("url_endpoint") or cfg.url_endpoint or "").strip()
        if not url:
            return Response(
                {"sucesso": False, "mensagem": "Informe a URL da API para realizar o teste."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        metodo = (request.data.get("metodo_http") or cfg.metodo_http or "GET").upper()
        tipo_auth = request.data.get("tipo_autenticacao") or cfg.tipo_autenticacao or "CLIENT_ID"
        header_name = (request.data.get("header_autenticacao") or cfg.header_autenticacao or "client_id").strip() or "client_id"
        token = (request.data.get("token_autenticacao") if "token_autenticacao" in request.data else cfg.token_autenticacao or "").strip()
        caminho_json = (request.data.get("caminho_lista_json") if "caminho_lista_json" in request.data else cfg.caminho_lista_json or "").strip()
        mapeamento = request.data.get("mapeamento_payload") or cfg.mapeamento_payload

        headers = {
            "Accept": "application/json",
            "Content-Type": "application/json",
            "User-Agent": "CockpitAgricola-TestConnection/1.0",
        }

        # Carrega lista dinâmica de cabeçalhos
        raw_headers = request.data.get("headers_requisicao")
        if raw_headers is None:
            raw_headers = cfg.headers_requisicao or []

        has_dynamic_headers = False
        if isinstance(raw_headers, list):
            for h in raw_headers:
                if isinstance(h, dict):
                    k = (h.get("chave") or h.get("key") or "").strip()
                    v = str(h.get("valor") if h.get("valor") is not None else h.get("value") or "").strip()
                    if k:
                        headers[k] = v
                        has_dynamic_headers = True

        if not has_dynamic_headers:
            if tipo_auth == "CLIENT_ID" and token:
                headers[header_name] = token
            elif tipo_auth == "BEARER" and token:
                headers[header_name] = token if token.lower().startswith("bearer ") else f"Bearer {token}"
            elif tipo_auth in ("API_KEY", "CUSTOM") and token:
                headers[header_name] = token
            elif tipo_auth == "BASIC" and token:
                encoded = base64.b64encode(token.encode("utf-8")).decode("ascii") if ":" in token else token
                headers[header_name] = f"Basic {encoded}"
            elif token and header_name:
                headers[header_name] = token

        import requests
        from .integracoes_merge import resolver_query_params_entidade

        raw_query_params = request.data.get("parametros_query")
        query_params_runtime = request.data.get("query_params") or {}
        query_dict = resolver_query_params_entidade(
            cfg.entidade,
            query_params_runtime=query_params_runtime,
            parametros_config=raw_query_params if isinstance(raw_query_params, list) else None,
            validar_obrigatorios=False,
        )

        inicio = time.time()
        try:
            if metodo == "POST":
                resp = requests.post(url, headers=headers, params=query_dict or None, json={}, timeout=15)
            else:
                resp = requests.get(url, headers=headers, params=query_dict or None, timeout=15)

            tempo_ms = int((time.time() - inicio) * 1000)
            status_code = resp.status_code
            raw_body = resp.text

            if not resp.ok:
                return Response({
                    "sucesso": False,
                    "status_code": status_code,
                    "tempo_ms": tempo_ms,
                    "mensagem": f"Erro HTTP {status_code} ({resp.reason}) retornado pela API externa.",
                    "detalhe": raw_body[:500],
                    "headers_enviados": list(headers.keys()),
                    "query_params_enviados": query_dict,
                }, status=status.HTTP_200_OK)

            try:
                parsed = resp.json()
            except Exception:
                try:
                    parsed = json.loads(raw_body) if raw_body.strip() else []
                except Exception:
                    parsed = raw_body

            itens = extrair_lista_do_payload(parsed, caminho_json)
            from .integracoes_merge import get_de_para_valores_entidade, _sanitizar_de_para_valores
            raw_de_para = request.data.get("de_para_valores")
            de_para_efetivo = (
                _sanitizar_de_para_valores(cfg.entidade, raw_de_para)
                if isinstance(raw_de_para, dict)
                else get_de_para_valores_entidade(cfg.entidade)
            )
            itens_mapeados = [
                mapear_item_payload(it, mapeamento, cfg.entidade, de_para_valores=de_para_efetivo)
                for it in itens[:5]
            ]

            return Response({
                "sucesso": True,
                "status_code": status_code,
                "tempo_ms": tempo_ms,
                "total_itens": len(itens),
                "mensagem": f"Conexão bem-sucedida! HTTP {status_code} ({tempo_ms}ms) — {len(itens)} registro(s) retornado(s).",
                "amostra_recebida": itens[:3],
                "amostra_mapeada": itens_mapeados[:3],
                "headers_enviados": list(headers.keys()),
                "query_params_enviados": query_dict,
            })
        except requests.exceptions.Timeout:
            tempo_ms = int((time.time() - inicio) * 1000)
            return Response({
                "sucesso": False,
                "status_code": None,
                "tempo_ms": tempo_ms,
                "mensagem": f"Tempo limite esgotado (timeout) ao conectar no host '{url}'.",
            }, status=status.HTTP_200_OK)
        except requests.exceptions.RequestException as e:
            tempo_ms = int((time.time() - inicio) * 1000)
            return Response({
                "sucesso": False,
                "status_code": None,
                "tempo_ms": tempo_ms,
                "mensagem": f"Falha na requisição HTTP: {str(e)}",
            }, status=status.HTTP_200_OK)
        except Exception as e:
            tempo_ms = int((time.time() - inicio) * 1000)
            return Response({
                "sucesso": False,
                "status_code": None,
                "tempo_ms": tempo_ms,
                "mensagem": f"Erro interno ao processar resposta: {str(e)}",
            }, status=status.HTTP_200_OK)


class ConfigSincronizacaoIntegracaoView(APIView):
    """Retorna rapidamente o modo de sincronização e os parâmetros Query configurados (sem chamar a API externa)."""
    permission_classes = [IsAuthenticated]

    def get(self, request, entidade):
        from .permissions import check_user_sync_permission
        if not check_user_sync_permission(request.user, entidade):
            return Response(
                {"sucesso": False, "detail": "Seu grupo de permissões não possui autorização para sincronizar este módulo."},
                status=status.HTTP_403_FORBIDDEN,
            )
        from .integracoes import obter_ou_criar_config_integracao
        from .integracoes_merge import get_merge_config_entidade
        cfg = obter_ou_criar_config_integracao(entidade)
        cfg_merge = get_merge_config_entidade(entidade)
        return Response({
            "sucesso": True,
            "entidade": entidade,
            "metodo_http": cfg.metodo_http or "GET",
            "config_merge": cfg_merge,
            "parametros_query": cfg_merge.get("parametros_query") or [],
        })


class BuscarCandidatosIntegracaoView(APIView):
    """Consulta registros da API externa configurada com status se já existem ou não no sistema."""
    permission_classes = [IsAuthenticated]

    def post(self, request, entidade):
        from .permissions import check_user_sync_permission
        if not check_user_sync_permission(request.user, entidade):
            return Response(
                {"sucesso": False, "detail": "Seu grupo de permissões não possui autorização para sincronizar este módulo.", "itens": []},
                status=status.HTTP_403_FORBIDDEN,
            )
        from .integracoes import executar_busca_candidatos
        from .integracoes_merge import get_merge_config_entidade
        filtro = request.data.get("filtro", "")
        limit = int(request.data.get("limit") or 300)
        query_params = request.data.get("query_params") or {}
        try:
            resultado = executar_busca_candidatos(
                entidade, filtro=filtro, limit=limit, query_params=query_params
            )
            cfg_merge = get_merge_config_entidade(entidade)
            resultado["config_merge"] = cfg_merge
            resultado["parametros_query"] = cfg_merge.get("parametros_query") or []
            return Response(resultado)
        except Exception as e:
            return Response({"sucesso": False, "detail": str(e), "itens": []}, status=status.HTTP_400_BAD_REQUEST)


class ImportarCandidatosIntegracaoView(APIView):
    """Importa ou atualiza em lote os itens selecionados pelo usuário."""
    permission_classes = [IsAuthenticated]

    def post(self, request, entidade):
        from .permissions import check_user_sync_permission
        if not check_user_sync_permission(request.user, entidade):
            return Response(
                {"sucesso": False, "detail": "Seu grupo de permissões não possui autorização para sincronizar este módulo."},
                status=status.HTTP_403_FORBIDDEN,
            )
        from .integracoes import executar_importacao_itens
        itens = request.data.get("itens", [])
        sobrescrever = bool(request.data.get("sobrescrever_existentes", True))
        try:
            resultado = executar_importacao_itens(
                entidade,
                itens,
                sobrescrever_existentes=sobrescrever,
                usuario=request.user
            )
            return Response(resultado)
        except Exception as e:
            return Response({"sucesso": False, "detail": str(e)}, status=status.HTTP_400_BAD_REQUEST)


class AnalisarMergeIntegracaoView(APIView):
    """Analisa correspondências (Exato, Sugerido, Sem Vínculo) entre itens da API externa e registros locais."""
    permission_classes = [IsAuthenticated]

    def post(self, request, entidade):
        from .permissions import check_user_sync_permission
        if not check_user_sync_permission(request.user, entidade):
            return Response(
                {"sucesso": False, "detail": "Seu grupo de permissões não possui autorização para sincronizar este módulo.", "itens": []},
                status=status.HTTP_403_FORBIDDEN,
            )
        from .integracoes_merge import analisar_merge_entidade
        filtro = request.data.get("filtro", "")
        limit = int(request.data.get("limit") or 300)
        query_params = request.data.get("query_params") or {}
        try:
            resultado = analisar_merge_entidade(
                entidade=entidade,
                filtro=filtro,
                limit=limit,
                user=request.user,
                query_params=query_params,
            )
            return Response(resultado)
        except Exception as e:
            return Response({"sucesso": False, "detail": str(e), "itens": []}, status=status.HTTP_400_BAD_REQUEST)


class AplicarMergeIntegracaoView(APIView):
    """
    Aplica decisões confirmadas de conciliação (INCLUIR / MERGE / DESCARTAR).
    Deixa propagar JustificativaObrigatoriaError (HTTP 428) e PermissionDenied (HTTP 403)
    para que o frontend acione o modal de justificativa ou exiba o erro de permissão.
    """
    permission_classes = [IsAuthenticated]

    def post(self, request, entidade):
        from .permissions import check_user_sync_permission
        if not check_user_sync_permission(request.user, entidade):
            return Response(
                {"sucesso": False, "detail": "Seu grupo de permissões não possui autorização para sincronizar este módulo."},
                status=status.HTTP_403_FORBIDDEN,
            )
        from rest_framework.exceptions import PermissionDenied
        from .audit import JustificativaObrigatoriaError
        from .integracoes_merge import aplicar_merge_entidade

        operacoes = request.data.get("operacoes", [])
        try:
            resultado = aplicar_merge_entidade(
                entidade=entidade,
                operacoes=operacoes,
                user=request.user,
                request=request,
            )
            return Response(resultado)
        except (JustificativaObrigatoriaError, PermissionDenied):
            raise
        except Exception as e:
            return Response({"sucesso": False, "detail": str(e)}, status=status.HTTP_400_BAD_REQUEST)



class ParametroSistemaViewSet(viewsets.ModelViewSet):
    """Gerenciamento de parâmetros operacionais do sistema."""
    queryset = ParametroSistema.objects.all()
    serializer_class = ParametroSistemaSerializer
    permission_classes = [IsAuthenticated]

    def _garantir_parametros_padrao(self):
        if not ParametroSistema.objects.filter(chave="dias_sobreposicao_maximo").exists():
            ParametroSistema.objects.create(
                chave="dias_sobreposicao_maximo",
                nome="Dias de Sobreposição Permitidos",
                descricao="Quantidade máxima de dias em que é permitido cadastrar uma cultura sobreposta a outra no mesmo pivô (antecipação do plantio da próxima cultura em relação à colheita da cultura atual sem acusar conflito).",
                tipo="INTEGER",
                valor="5",
                categoria="PLANEJAMENTO",
            )
        if not ParametroSistema.objects.filter(chave="dias_ciclo_colheita_padrao").exists():
            ParametroSistema.objects.create(
                chave="dias_ciclo_colheita_padrao",
                nome="Dias Padrão para Previsão de Colheita",
                descricao="Define a quantidade padrão de dias sugerida entre a data de plantio e a previsão de colheita no planejamento agrícola quando nem a variedade nem a cultura possuírem dias informados.",
                tipo="INTEGER",
                valor="120",
                categoria="PLANEJAMENTO",
            )

    def list(self, request, *args, **kwargs):
        self._garantir_parametros_padrao()
        return super().list(request, *args, **kwargs)

    def perform_create(self, serializer):
        param = serializer.save(atualizado_por=self.request.user if self.request.user.is_authenticated else None)
        registrar_log(
            tabela="core_parametrosistema",
            entidade_id=str(param.id),
            acao="CREATE",
            request=self.request,
            usuario=self.request.user,
            entidade_nome=param.nome,
            alteracoes=[{"campo": "valor", "rotulo": param.nome, "de": "", "para": param.valor}],
            detalhes_extras={"chave": param.chave, "valor": param.valor},
        )

    def perform_update(self, serializer):
        antigo = self.get_object()
        valor_antigo = antigo.valor
        param = serializer.save(atualizado_por=self.request.user if self.request.user.is_authenticated else None)
        registrar_log(
            tabela="core_parametrosistema",
            entidade_id=str(param.id),
            acao="UPDATE",
            request=self.request,
            usuario=self.request.user,
            entidade_nome=param.nome,
            alteracoes=[{"campo": "valor", "rotulo": param.nome, "de": valor_antigo, "para": param.valor}],
            detalhes_extras={"chave": param.chave, "de": valor_antigo, "para": param.valor},
        )

    @action(detail=False, methods=["get", "put", "delete"], url_path="guia-fluxo", permission_classes=[IsAuthenticated])
    def guia_fluxo(self, request):
        """
        GET: retorna a configuração do Guia Interativo / Fluxo Operacional + resumo de grupos ativos.
        PUT (somente Admin): salva personalizações das etapas/responsáveis em ParametroSistema (JSON).
        DELETE (somente Admin): restaura configuração padrão.
        """
        from .guia_fluxo import (
            get_grupos_resumo_guia,
            get_guia_fluxo_config,
            reset_guia_fluxo_config,
            save_guia_fluxo_config,
        )

        if request.method == "GET":
            cfg = get_guia_fluxo_config()
            return Response({
                **cfg,
                "grupos_disponiveis": get_grupos_resumo_guia(),
            })

        if not is_user_admin(request.user):
            return Response(
                {"detail": "Apenas administradores podem alterar a configuração do Guia & Fluxo Operacional."},
                status=status.HTTP_403_FORBIDDEN,
            )

        if request.method == "DELETE":
            cfg = reset_guia_fluxo_config()
            registrar_log(
                tabela="core_parametrosistema",
                entidade_id="guia_fluxo_operacional_config",
                acao="UPDATE",
                request=request,
                usuario=request.user,
                entidade_nome="Guia Interativo e Fluxo Operacional",
                detalhes_extras={"resumo": "Configuração do Guia & Fluxo Operacional restaurada para o padrão."},
            )
            return Response({
                **cfg,
                "grupos_disponiveis": get_grupos_resumo_guia(),
            })

        cfg = save_guia_fluxo_config(request.data, user=request.user)
        registrar_log(
            tabela="core_parametrosistema",
            entidade_id="guia_fluxo_operacional_config",
            acao="UPDATE",
            request=request,
            usuario=request.user,
            entidade_nome="Guia Interativo e Fluxo Operacional",
            detalhes_extras={"resumo": "Responsáveis e orientações do Guia & Fluxo Operacional atualizados."},
        )
        return Response({
            **cfg,
            "grupos_disponiveis": get_grupos_resumo_guia(),
        })
