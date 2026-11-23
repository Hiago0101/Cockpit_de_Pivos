from django.urls import path, include
from rest_framework.routers import DefaultRouter
from .views import EmpresaViewSet, FazendaViewSet, TalhaoViewSet, PivoViewSet, PivoTalhaoViewSet

router = DefaultRouter()
router.register("empresas", EmpresaViewSet, basename="empresa")
router.register("fazendas", FazendaViewSet, basename="fazenda")
router.register("talhoes", TalhaoViewSet, basename="talhao")
router.register("pivos", PivoViewSet, basename="pivo")
router.register("pivos-talhao", PivoTalhaoViewSet, basename="pivo-talhao")

urlpatterns = [
    path("", include(router.urls)),
]
