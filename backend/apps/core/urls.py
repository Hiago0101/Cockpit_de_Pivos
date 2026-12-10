from django.urls import path, include
from rest_framework.routers import DefaultRouter
from .views import (
    LoginView,
    LogoutView,
    MeView,
    UserViewSet,
    AuditLogViewSet,
    GrupoPermissaoViewSet,
    ConfiguracaoIntegracaoAPIViewSet,
    ParametroSistemaViewSet,
    AzureLoginView,
    AzureLookupUserView,
    AzureConfigStatusView,
    ConfigSincronizacaoIntegracaoView,
    BuscarCandidatosIntegracaoView,
    ImportarCandidatosIntegracaoView,
    AnalisarMergeIntegracaoView,
    AplicarMergeIntegracaoView,
)

router = DefaultRouter()
router.register("users", UserViewSet, basename="user")
router.register("grupos-permissao", GrupoPermissaoViewSet, basename="grupo-permissao")
router.register("integracoes-api", ConfiguracaoIntegracaoAPIViewSet, basename="integracao-api")
router.register("parametros", ParametroSistemaViewSet, basename="parametro")
router.register("audit-logs", AuditLogViewSet, basename="audit-log")

urlpatterns = [
    # Autenticação Microsoft 365 e Sessão
    path("auth/azure/", AzureLoginView.as_view(), name="auth-azure"),
    path("auth/login/", LoginView.as_view(), name="auth-login"),
    path("auth/logout/", LogoutView.as_view(), name="auth-logout"),
    path("auth/me/", MeView.as_view(), name="auth-me"),
    
    # Integração Microsoft Graph / Azure AD
    path("azure/lookup-user/", AzureLookupUserView.as_view(), name="azure-lookup-user"),
    path("azure/status/", AzureConfigStatusView.as_view(), name="azure-status"),
    
    # Sincronização Seletiva e Candidatos de Integração Externa
    path("integracoes-api/<str:entidade>/config-sincronizacao/", ConfigSincronizacaoIntegracaoView.as_view(), name="config-sincronizacao-integracao"),
    path("integracoes-api/<str:entidade>/buscar-candidatos/", BuscarCandidatosIntegracaoView.as_view(), name="buscar-candidatos-integracao"),
    path("integracoes-api/<str:entidade>/importar-selecionados/", ImportarCandidatosIntegracaoView.as_view(), name="importar-selecionados-integracao"),
    path("integracoes-api/<str:entidade>/analisar-merge/", AnalisarMergeIntegracaoView.as_view(), name="analisar-merge-integracao"),
    path("integracoes-api/<str:entidade>/aplicar-merge/", AplicarMergeIntegracaoView.as_view(), name="aplicar-merge-integracao"),

    # Recursos REST
    path("", include(router.urls)),
]
