from rest_framework import viewsets, status
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated
from apps.core.models import AuditLog
from apps.core.audit import AuditedModelViewSetMixin, registrar_log
from apps.core.permissions import IsAdminOrManager, IsFieldOperatorOrAbove, is_user_admin
from .models import Empresa, Fazenda, Talhao, Pivo, PivoTalhao, TalhaoVigencia, PivoTalhaoVigencia
from .serializers import (
    EmpresaSerializer,
    FazendaSerializer,
    TalhaoSerializer,
    PivoSerializer,
    PivoTalhaoSerializer,
    TalhaoVigenciaSerializer,
    PivoTalhaoVigenciaSerializer,
)
from .vigencia import (
    criar_nova_vigencia,
    encerrar_vigencia,
    garantir_vigencia_inicial,
    parse_date_opt,
    sincronizar_espelho_pai,
    status_vigencia_obj,
    talhao_vigente_na_data,
    talhao_vigente_no_periodo,
)

class EmpresaViewSet(AuditedModelViewSetMixin, viewsets.ModelViewSet):
    """Gestão de Empresas e Organizações Agrícolas."""
    queryset = Empresa.objects.all()
    serializer_class = EmpresaSerializer
    audit_tabela_nome = "Empresa"
    permission_module = "fazendas"

    def get_permissions(self):
        if self.action in ["list", "retrieve"]:
            return [IsAuthenticated()]
        return [IsAdminOrManager()]

class FazendaViewSet(AuditedModelViewSetMixin, viewsets.ModelViewSet):
    """Gestão de Fazendas e Unidades Agrícolas."""
    queryset = Fazenda.objects.all()
    serializer_class = FazendaSerializer
    audit_tabela_nome = "Fazenda"
    permission_module = "fazendas"

    def get_permissions(self):
        if self.action in ["list", "retrieve"]:
            return [IsAuthenticated()]
        return [IsAdminOrManager()]

    def get_queryset(self):
        qs = super().get_queryset()
        user = self.request.user
        if user.is_authenticated and not is_user_admin(user):
            profile = getattr(user, "profile", None)
            if profile and profile.fazendas.exists():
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

class _VigenciaViewSetMixin:
    """Endpoints e filtros temporais compartilhados entre Talhão Físico e Talhão (Subdivisão)."""

    vigencia_serializer_class = None
    vigencia_model = None
    vigencia_fk_name = ""
    vigencia_permite_cascata = False

    def get_serializer_context(self):
        ctx = super().get_serializer_context()
        data_ref = (self.request.query_params.get("data_referencia") or "").strip() if self.request else ""
        if data_ref:
            ctx["data_referencia"] = data_ref
        return ctx

    def _aplicar_filtros_vigencia(self, qs):
        data_ref = parse_date_opt(self.request.query_params.get("data_referencia"))
        periodo_ini = parse_date_opt(self.request.query_params.get("periodo_inicio"))
        periodo_fim = parse_date_opt(self.request.query_params.get("periodo_fim"))
        status_vig = (self.request.query_params.get("status_vigencia") or "").strip().upper()

        if not (data_ref or periodo_ini or periodo_fim or (status_vig and status_vig != "TODOS")):
            return qs

        matched_ids = []
        for obj in qs:
            if data_ref and not talhao_vigente_na_data(obj, data_ref):
                continue
            if (periodo_ini or periodo_fim) and not talhao_vigente_no_periodo(obj, periodo_ini, periodo_fim):
                continue
            if status_vig and status_vig != "TODOS":
                if status_vigencia_obj(obj, hoje=data_ref) != status_vig:
                    continue
            matched_ids.append(obj.pk)
        return qs.filter(pk__in=matched_ids)

    @action(detail=True, methods=["get"], url_path="vigencias")
    def vigencias(self, request, pk=None):
        instance = self.get_object()
        garantir_vigencia_inicial(instance, user=request.user)
        qs = self.vigencia_model.objects.filter(**{self.vigencia_fk_name: instance}).select_related("criado_por").order_by("-data_inicio", "-criado_em")
        return Response(self.vigencia_serializer_class(qs, many=True).data)

    @action(detail=True, methods=["post"], url_path="nova-vigencia")
    def nova_vigencia(self, request, pk=None):
        instance = self.get_object()
        data_inicio = request.data.get("data_inicio")
        data_fim = request.data.get("data_fim")
        motivo = (request.data.get("motivo_alteracao") or request.data.get("motivo") or "").strip()
        payload = {}
        for campo in (
            "area_ha",
            "kml_nome",
            "geojson_geometria",
            "area_kml_ha",
            "centroide_lat",
            "centroide_lon",
            "kml_conteudo",
            "pivo_fisico",
        ):
            if campo in request.data:
                payload[campo] = request.data.get(campo)

        try:
            nova = criar_nova_vigencia(
                instance,
                data_inicio=data_inicio,
                data_fim=data_fim,
                payload=payload,
                motivo=motivo,
                user=request.user,
            )
        except ValueError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_400_BAD_REQUEST)

        registrar_log(
            tabela=self.audit_tabela_nome,
            entidade_id=str(instance.id),
            acao="NOVA_VIGENCIA",
            request=request,
            entidade_nome=str(instance),
            detalhes_extras={
                "vigencia_id": str(nova.id),
                "data_inicio": nova.data_inicio.isoformat() if nova.data_inicio else None,
                "data_fim": nova.data_fim.isoformat() if nova.data_fim else None,
                "area_ha": str(nova.area_ha),
                "kml_nome": nova.kml_nome or "",
                "motivo": nova.motivo_alteracao or "",
            },
        )
        instance.refresh_from_db()
        return Response(
            {
                "vigencia": self.vigencia_serializer_class(nova).data,
                "registro": self.get_serializer(instance).data,
            },
            status=status.HTTP_201_CREATED,
        )

    @action(detail=True, methods=["post"], url_path="encerrar-vigencia")
    def encerrar_vigencia_action(self, request, pk=None):
        instance = self.get_object()
        data_fim = request.data.get("data_fim")
        motivo = (request.data.get("motivo_alteracao") or request.data.get("motivo") or "").strip()
        encerrar_sub = bool(request.data.get("encerrar_subdivisoes", True)) if self.vigencia_permite_cascata else False

        try:
            resumo = encerrar_vigencia(
                instance,
                data_fim=data_fim,
                motivo=motivo,
                encerrar_subdivisoes=encerrar_sub,
                user=request.user,
            )
        except ValueError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_400_BAD_REQUEST)

        registrar_log(
            tabela=self.audit_tabela_nome,
            entidade_id=str(instance.id),
            acao="ENCERRAR_VIGENCIA",
            request=request,
            entidade_nome=str(instance),
            detalhes_extras={
                "data_fim": resumo["data_fim"],
                "motivo": motivo,
                "subdivisoes_encerradas": resumo["subdivisoes_encerradas"],
                "planos_futuros_count": resumo["planos_futuros_count"],
            },
        )
        instance.refresh_from_db()
        return Response({
            "resumo": resumo,
            "registro": self.get_serializer(instance).data,
        })

    @action(detail=True, methods=["post"], url_path="reativar-vigencia")
    def reativar_vigencia_action(self, request, pk=None):
        instance = self.get_object()
        data_inicio = request.data.get("data_inicio")
        motivo = (request.data.get("motivo_alteracao") or request.data.get("motivo") or "Reativação de vigência").strip()
        payload = {}
        for campo in (
            "area_ha",
            "kml_nome",
            "geojson_geometria",
            "area_kml_ha",
            "centroide_lat",
            "centroide_lon",
            "kml_conteudo",
            "pivo_fisico",
        ):
            if campo in request.data:
                payload[campo] = request.data.get(campo)

        try:
            nova = criar_nova_vigencia(
                instance,
                data_inicio=data_inicio,
                payload=payload,
                motivo=motivo,
                user=request.user,
            )
        except ValueError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_400_BAD_REQUEST)

        registrar_log(
            tabela=self.audit_tabela_nome,
            entidade_id=str(instance.id),
            acao="REATIVAR_VIGENCIA",
            request=request,
            entidade_nome=str(instance),
            detalhes_extras={
                "vigencia_id": str(nova.id),
                "data_inicio": nova.data_inicio.isoformat() if nova.data_inicio else None,
                "motivo": motivo,
            },
        )
        instance.refresh_from_db()
        return Response(
            {
                "vigencia": self.vigencia_serializer_class(nova).data,
                "registro": self.get_serializer(instance).data,
            },
            status=status.HTTP_201_CREATED,
        )

    @action(detail=True, methods=["delete"], url_path=r"vigencias/(?P<vigencia_id>[^/.]+)")
    def excluir_vigencia(self, request, pk=None, vigencia_id=None):
        instance = self.get_object()
        qs = self.vigencia_model.objects.filter(**{self.vigencia_fk_name: instance})
        if qs.count() <= 1:
            return Response(
                {"detail": "Não é possível excluir a única vigência do cadastro. Para desativar, utilize a opção 'Encerrar Vigência'."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        vig = qs.filter(id=vigencia_id).first()
        if not vig:
            return Response({"detail": "Vigência não encontrada."}, status=status.HTTP_404_NOT_FOUND)

        info_removida = {
            "vigencia_id": str(vig.id),
            "data_inicio": vig.data_inicio.isoformat() if vig.data_inicio else None,
            "data_fim": vig.data_fim.isoformat() if vig.data_fim else None,
            "area_ha": str(vig.area_ha),
        }
        vig.delete()
        sincronizar_espelho_pai(instance)

        registrar_log(
            tabela=self.audit_tabela_nome,
            entidade_id=str(instance.id),
            acao="EXCLUIR_VIGENCIA",
            request=request,
            entidade_nome=str(instance),
            detalhes_extras=info_removida,
        )
        instance.refresh_from_db()
        return Response({"registro": self.get_serializer(instance).data})


class TalhaoViewSet(_VigenciaViewSetMixin, AuditedModelViewSetMixin, viewsets.ModelViewSet):
    """Gestão de Talhões vinculados às Fazendas."""
    queryset = Talhao.objects.select_related("fazenda").prefetch_related("vigencias").all()
    serializer_class = TalhaoSerializer
    vigencia_serializer_class = TalhaoVigenciaSerializer
    vigencia_model = TalhaoVigencia
    vigencia_fk_name = "talhao"
    vigencia_permite_cascata = True
    filterset_fields = ["fazenda", "condicao_irrigacao", "tipo_irrigacao"]
    search_fields = ["codigo", "nome", "descricao", "fazenda__nome", "fazenda__filial"]
    audit_tabela_nome = "Talhao"
    permission_module = "talhoes"

    def get_permissions(self):
        if self.action in ["list", "retrieve", "vigencias"]:
            return [IsAuthenticated()]
        return [IsAdminOrManager()]

    def get_queryset(self):
        qs = super().get_queryset()
        user = self.request.user
        fazenda_id = self.request.query_params.get("fazenda")
        if fazenda_id:
            qs = qs.filter(fazenda_id=fazenda_id)
        cond_irr = (self.request.query_params.get("condicao_irrigacao") or "").strip().upper()
        if cond_irr:
            qs = qs.filter(condicao_irrigacao=cond_irr)
        tipo_irr = (self.request.query_params.get("tipo_irrigacao") or "").strip().upper()
        if tipo_irr:
            qs = qs.filter(tipo_irrigacao=tipo_irr)
        if user.is_authenticated and not is_user_admin(user):
            profile = getattr(user, "profile", None)
            if profile and profile.fazendas.exists():
                qs = qs.filter(fazenda__in=profile.fazendas.all())
        return self._aplicar_filtros_vigencia(qs)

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

class PivoTalhaoViewSet(_VigenciaViewSetMixin, AuditedModelViewSetMixin, viewsets.ModelViewSet):
    """Gestão de Pivôs Talhões (subdivisões agronômicas) vinculados às Fazendas e Ciclos."""
    queryset = PivoTalhao.objects.select_related("fazenda", "pivo_fisico", "ciclo").prefetch_related("vigencias").all()
    serializer_class = PivoTalhaoSerializer
    vigencia_serializer_class = PivoTalhaoVigenciaSerializer
    vigencia_model = PivoTalhaoVigencia
    vigencia_fk_name = "pivo_talhao"
    vigencia_permite_cascata = False
    filterset_fields = ["fazenda", "pivo_fisico", "ciclo", "condicao_irrigacao", "tipo_irrigacao"]
    search_fields = ["codigo", "nome", "descricao", "fazenda__nome", "fazenda__filial", "id_externo", "id_externo_fisico"]
    audit_tabela_nome = "PivoTalhao"
    permission_module = "pivos_talhao"

    def get_permissions(self):
        if self.action in ["list", "retrieve", "vigencias"]:
            return [IsAuthenticated()]
        return [IsAdminOrManager()]

    def get_queryset(self):
        qs = super().get_queryset()
        user = self.request.user
        fazenda_id = self.request.query_params.get("fazenda")
        if fazenda_id:
            qs = qs.filter(fazenda_id=fazenda_id)
        cond_irr = (self.request.query_params.get("condicao_irrigacao") or "").strip().upper()
        if cond_irr:
            qs = qs.filter(condicao_irrigacao=cond_irr)
        tipo_irr = (self.request.query_params.get("tipo_irrigacao") or "").strip().upper()
        if tipo_irr:
            qs = qs.filter(tipo_irrigacao=tipo_irr)
        ciclo_id = self.request.query_params.get("ciclo")
        if ciclo_id:
            qs = qs.filter(ciclo_id=ciclo_id)
        pivo_fisico_id = self.request.query_params.get("pivo_fisico")
        if pivo_fisico_id:
            qs = qs.filter(pivo_fisico_id=pivo_fisico_id)
        if user.is_authenticated and not is_user_admin(user):
            profile = getattr(user, "profile", None)
            if profile and profile.fazendas.exists():
                qs = qs.filter(fazenda__in=profile.fazendas.all())
        return self._aplicar_filtros_vigencia(qs)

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
    permission_module = "talhoes"

    def get_permissions(self):
        """
        Permissões granulares baseadas na Matriz do Grupo de Permissões:
        - Leitura (list/retrieve): Exige autenticação (IsAuthenticated).
        - Comando rápido e Mutações: Exige Administrador ou permissão correspondente no Grupo.
        """
        if self.action in ["list", "retrieve"]:
            return [IsAuthenticated()]
        if self.action == "comando_rapido":
            return [IsFieldOperatorOrAbove()]
        return [IsAdminOrManager()]

    def get_queryset(self):
        qs = super().get_queryset()
        user = self.request.user
        if user.is_authenticated and not is_user_admin(user):
            profile = getattr(user, "profile", None)
            if profile and profile.fazendas.exists():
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
