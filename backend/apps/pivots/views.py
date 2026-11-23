from rest_framework import viewsets, status
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated
from apps.core.models import AuditLog
from apps.core.audit import AuditedModelViewSetMixin, registrar_log
from apps.core.permissions import IsAdminOrManager, IsFieldOperatorOrAbove
from .models import Empresa, Fazenda, Talhao, Pivo, PivoTalhao
from .serializers import EmpresaSerializer, FazendaSerializer, TalhaoSerializer, PivoSerializer, PivoTalhaoSerializer

class EmpresaViewSet(AuditedModelViewSetMixin, viewsets.ModelViewSet):
    """Gestão de Empresas e Organizações Agrícolas."""
    queryset = Empresa.objects.all()
    serializer_class = EmpresaSerializer
    audit_tabela_nome = "Empresa"

    def get_permissions(self):
        if self.action in ["list", "retrieve"]:
            return [IsAuthenticated()]
        return [IsAdminOrManager()]

class FazendaViewSet(AuditedModelViewSetMixin, viewsets.ModelViewSet):
    """Gestão de Fazendas e Unidades Agrícolas."""
    queryset = Fazenda.objects.all()
    serializer_class = FazendaSerializer
    audit_tabela_nome = "Fazenda"

    def get_permissions(self):
        if self.action in ["list", "retrieve"]:
            return [IsAuthenticated()]
        return [IsAdminOrManager()]

    def get_queryset(self):
        qs = super().get_queryset()
        user = self.request.user
        if user.is_authenticated and not (user.is_superuser or user.is_staff):
            profile = getattr(user, "profile", None)
            if profile and profile.role != "ADMIN" and profile.fazendas.exists():
                qs = qs.filter(id__in=profile.fazendas.values_list("id", flat=True))
        return qs

    def destroy(self, request, *args, **kwargs):
        from django.db.models import ProtectedError
        instance = self.get_object()

        # Validação 1: Bloquear exclusão se existirem talhões vinculados
        talhoes_count = instance.talhoes.count()
        if talhoes_count > 0:
            talhoes_codigos = list(instance.talhoes.values_list("codigo", flat=True)[:3])
            exemplo = f" ({', '.join(talhoes_codigos)}{'...' if talhoes_count > 3 else ''})"
            return Response(
                {
                    "detail": f"Não é possível excluir a fazenda '{instance.nome}' pois existem {talhoes_count} talhão(ões) vinculado(s) a ela{exemplo}. Exclua ou desvincule os talhões antes de excluir a fazenda."
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        # Validação 2: Bloquear exclusão se existirem pivôs vinculados
        pivos_count = instance.pivos.count()
        if pivos_count > 0:
            pivos_codigos = list(instance.pivos.values_list("codigo", flat=True)[:3])
            exemplo = f" ({', '.join(pivos_codigos)}{'...' if pivos_count > 3 else ''})"
            return Response(
                {
                    "detail": f"Não é possível excluir a fazenda '{instance.nome}' pois existem {pivos_count} pivô(s) vinculado(s) a ela{exemplo}. Desvincule ou remova os pivôs antes de excluir a fazenda."
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        try:
            self.perform_destroy(instance)
            return Response(status=status.HTTP_204_NO_CONTENT)
        except ProtectedError as pe:
            pivos_nomes = [getattr(obj, "nome", str(obj)) for obj in pe.protected_objects if hasattr(obj, "codigo") or hasattr(obj, "nome")]
            lista_objs = f" ({', '.join(pivos_nomes[:3])})" if pivos_nomes else ""
            return Response(
                {
                    "detail": f"Não é possível excluir a fazenda '{instance.nome}' porque existem registros vinculados a ela{lista_objs}. Desvincule os registros associados antes de excluir."
                },
                status=status.HTTP_400_BAD_REQUEST,
            )
        except Exception:
            return Response(
                {
                    "detail": f"Não é possível excluir a fazenda '{instance.nome}' pois existem registros vinculados a ela. Remova os pivôs e talhões associados primeiro."
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

class TalhaoViewSet(AuditedModelViewSetMixin, viewsets.ModelViewSet):
    """Gestão de Talhões vinculados às Fazendas."""
    queryset = Talhao.objects.select_related("fazenda").all()
    serializer_class = TalhaoSerializer
    filterset_fields = ["fazenda"]
    search_fields = ["codigo", "nome", "descricao", "fazenda__nome", "fazenda__filial"]
    audit_tabela_nome = "Talhao"

    def get_permissions(self):
        if self.action in ["list", "retrieve"]:
            return [IsAuthenticated()]
        return [IsAdminOrManager()]

    def get_queryset(self):
        qs = super().get_queryset()
        user = self.request.user
        fazenda_id = self.request.query_params.get("fazenda")
        if fazenda_id:
            qs = qs.filter(fazenda_id=fazenda_id)
        if user.is_authenticated and not (user.is_superuser or user.is_staff):
            profile = getattr(user, "profile", None)
            if profile and profile.role != "ADMIN" and profile.fazendas.exists():
                qs = qs.filter(fazenda__in=profile.fazendas.all())
        return qs

    def destroy(self, request, *args, **kwargs):
        from django.db.models import ProtectedError
        instance = self.get_object()
        try:
            self.perform_destroy(instance)
            return Response(status=status.HTTP_204_NO_CONTENT)
        except ProtectedError as pe:
            pivos_nomes = [getattr(obj, "nome", str(obj)) for obj in pe.protected_objects if hasattr(obj, "codigo") or hasattr(obj, "nome")]
            lista_objs = f" ({', '.join(pivos_nomes[:3])})" if pivos_nomes else ""
            return Response(
                {
                    "detail": f"Não é possível excluir o talhão '{instance.codigo}' porque existem registros vinculados a ele{lista_objs}. Desvincule ou remova os pivôs associados antes de excluir."
                },
                status=status.HTTP_400_BAD_REQUEST,
            )
        except Exception:
            return Response(
                {
                    "detail": f"Não é possível excluir o talhão '{instance.codigo}' pois existem registros vinculados a ele."
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

class PivoTalhaoViewSet(AuditedModelViewSetMixin, viewsets.ModelViewSet):
    """Gestão de Pivôs Talhões (subdivisões agronômicas) vinculados às Fazendas e Ciclos."""
    queryset = PivoTalhao.objects.select_related("fazenda", "pivo_fisico", "ciclo").all()
    serializer_class = PivoTalhaoSerializer
    filterset_fields = ["fazenda", "pivo_fisico", "ciclo"]
    search_fields = ["codigo", "nome", "descricao", "fazenda__nome", "fazenda__filial", "id_externo", "id_externo_fisico"]
    audit_tabela_nome = "PivoTalhao"

    def get_permissions(self):
        if self.action in ["list", "retrieve"]:
            return [IsAuthenticated()]
        return [IsAdminOrManager()]

    def get_queryset(self):
        qs = super().get_queryset()
        user = self.request.user
        fazenda_id = self.request.query_params.get("fazenda")
        if fazenda_id:
            qs = qs.filter(fazenda_id=fazenda_id)
        ciclo_id = self.request.query_params.get("ciclo")
        if ciclo_id:
            qs = qs.filter(ciclo_id=ciclo_id)
        pivo_fisico_id = self.request.query_params.get("pivo_fisico")
        if pivo_fisico_id:
            qs = qs.filter(pivo_fisico_id=pivo_fisico_id)
        if user.is_authenticated and not (user.is_superuser or user.is_staff):
            profile = getattr(user, "profile", None)
            if profile and profile.role != "ADMIN" and profile.fazendas.exists():
                qs = qs.filter(fazenda__in=profile.fazendas.all())
        return qs

    def destroy(self, request, *args, **kwargs):
        from django.db.models import ProtectedError
        instance = self.get_object()
        try:
            self.perform_destroy(instance)
            return Response(status=status.HTTP_204_NO_CONTENT)
        except ProtectedError:
            return Response(
                {
                    "detail": f"Não é possível excluir o pivô talhão '{instance.codigo}' porque existem registros vinculados a ele."
                },
                status=status.HTTP_400_BAD_REQUEST,
            )
        except Exception:
            return Response(
                {
                    "detail": f"Não é possível excluir o pivô talhão '{instance.codigo}' pois existem registros vinculados a ele."
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

class PivoViewSet(AuditedModelViewSetMixin, viewsets.ModelViewSet):
    """Cadastro, consulta e operação de Pivôs Centrais."""
    queryset = Pivo.objects.select_related("fazenda").filter(ativo=True)
    serializer_class = PivoSerializer
    audit_tabela_nome = "pivos_pivo"

    def get_permissions(self):
        """
        Permissões granulares:
        - Leitura (list/retrieve): Exige autenticação (IsAuthenticated).
        - Comando rápido: Exige papel de Operador ou superior (IsFieldOperatorOrAbove).
        - Mutações estruturais (create/update/destroy): Exige Administrador ou Gestor (IsAdminOrManager).
        """
        if self.action in ["list", "retrieve"]:
            return [IsAuthenticated()]
        if self.action == "comando_rapido":
            return [IsFieldOperatorOrAbove()]
        return [IsAdminOrManager()]

    def get_queryset(self):
        qs = super().get_queryset()
        user = self.request.user
        if user.is_authenticated and not (user.is_superuser or user.is_staff):
            profile = getattr(user, "profile", None)
            if profile and profile.role != "ADMIN" and profile.fazendas.exists():
                qs = qs.filter(fazenda__in=profile.fazendas.all())
        fazenda_id = self.request.query_params.get("fazenda")
        status_op = self.request.query_params.get("status")
        if fazenda_id:
            qs = qs.filter(fazenda_id=fazenda_id)
        if status_op:
            qs = qs.filter(status_operacional=status_op)
        return qs

    @action(detail=True, methods=["post"], url_path="comando-rapido")
    def comando_rapido(self, request, pk=None):
        """
        Atualização de estado operacional do pivô no banco de dados.
        """
        pivo = self.get_object()
        novo_status = request.data.get("status_operacional")
        percentimetro = request.data.get("percentimetro_atual")
        sentido = request.data.get("sentido_rotacao")
        lamina = request.data.get("lamina_atual_mm")

        estado_anterior = pivo.status_operacional
        percentimetro_ant = pivo.percentimetro_atual
        sentido_ant = pivo.sentido_rotacao
        lamina_ant = float(pivo.lamina_atual_mm)

        alteracoes = []
        if novo_status and novo_status != estado_anterior:
            pivo.status_operacional = novo_status
            alteracoes.append({"campo": "status_operacional", "rotulo": "Status Operacional", "de": estado_anterior, "para": novo_status})
        if percentimetro is not None and int(percentimetro) != percentimetro_ant:
            pivo.percentimetro_atual = int(percentimetro)
            alteracoes.append({"campo": "percentimetro_atual", "rotulo": "Percentímetro (%)", "de": percentimetro_ant, "para": int(percentimetro)})
        if sentido and sentido != sentido_ant:
            pivo.sentido_rotacao = sentido
            alteracoes.append({"campo": "sentido_rotacao", "rotulo": "Sentido de Rotação", "de": sentido_ant, "para": sentido})
        if lamina is not None and float(lamina) != lamina_ant:
            pivo.lamina_atual_mm = float(lamina)
            alteracoes.append({"campo": "lamina_atual_mm", "rotulo": "Lâmina Atual (mm)", "de": lamina_ant, "para": float(lamina)})

        pivo.save()
        
        registrar_log(
            tabela="pivos_pivo",
            entidade_id=str(pivo.id),
            acao="COMANDO_RAPIDO_SIMULADO",
            request=request,
            entidade_nome=str(pivo),
            alteracoes=alteracoes,
            detalhes_extras={
                "modo": "SIMULACAO_INTERNA",
                "estado_anterior": estado_anterior,
                "estado_solicitado": novo_status,
                "percentimetro": percentimetro,
                "sentido": sentido,
            },
        )

        response_data = PivoSerializer(pivo).data
        response_data["_telemetria_info"] = {
            "integracao_fisica": False,
            "aviso": "Comando registrado no sistema. Não enviado a controlador físico em campo.",
            "estado_solicitado": novo_status,
            "estado_registrado": pivo.status_operacional,
            "confirmacao_hardware": None
        }

        return Response(response_data)
