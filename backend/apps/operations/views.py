from rest_framework import viewsets, status, serializers
from rest_framework.decorators import action, api_view, permission_classes
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated
from django.utils import timezone
from apps.pivots.models import Pivo, Fazenda, PivoTalhao
from apps.pivots.vigencia import resolver_versao_na_data
from apps.core.permissions import IsAdminOrManager, IsFieldOperatorOrAbove, is_user_admin
from .models import (
    Cultura,
    Variedade,
    Safra,
    Ciclo,
    Parceiro,
    PlanoOperacional,
    RegistroIrrigacao,
    Alerta,
    JanelaOportunidade,
    TipoOportunidade,
    PrioridadeOportunidade,
    SituacaoOportunidade,
    OrigemOportunidade,
    GrupoProduto,
    Produto,
    Operacao,
)
from .serializers import (
    CulturaSerializer,
    VariedadeSerializer,
    SafraSerializer,
    CicloSerializer,
    ParceiroSerializer,
    PlanoOperacionalSerializer,
    RegistroIrrigacaoSerializer,
    AlertaSerializer,
    JanelaOportunidadeSerializer,
    GrupoProdutoSerializer,
    ProdutoSerializer,
    OperacaoSerializer,
)
from .services import (
    executar_transicao_status,
    executar_transicao_oportunidade,
    avaliar_regras_oportunidades,
    calcular_cronograma_disponibilidade,
)
from drf_spectacular.utils import extend_schema

from django.db import transaction
from django.db.models import Q, Sum, Count
from apps.core.models import AuditLog
from apps.core.serializers import AuditLogSerializer
from apps.core.audit import (
    AuditedModelViewSetMixin,
    capturar_estado_instancia,
    calcular_alteracoes,
    get_field_label,
    obter_identificador_entidade,
    registrar_log,
    validar_justificativa_alteracao,
)
from .planning_permissions import (
    PLANEJAMENTO_CAMPOS_CATALOGO,
    PLANEJAMENTO_STATUS_CATALOGO,
    get_planejamento_permissoes_config,
    listar_alvos_elegiveis_planejamento,
    resolver_permissoes_planejamento_usuario,
    save_planejamento_permissoes_config,
    validar_permissao_alteracao_plano,
    validar_permissao_criacao_plano,
    validar_permissao_exclusao_plano,
)

class CulturaViewSet(AuditedModelViewSetMixin, viewsets.ModelViewSet):
    """Cadastro, consulta e manutenção de culturas agrícolas."""
    queryset = Cultura.objects.all()
    serializer_class = CulturaSerializer
    audit_tabela_nome = "Cultura"
    permission_module = "culturas"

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
                qs = qs.filter(Q(fazenda__in=profile.fazendas.all()) | Q(fazenda__isnull=True))
        fazenda = self.request.query_params.get("fazenda")
        if fazenda:
            qs = qs.filter(fazenda_id=fazenda)

        search = self.request.query_params.get("search")
        if search:
            qs = qs.filter(
                Q(descricao__icontains=search) |
                Q(id_externo__icontains=search) |
                Q(fazenda__nome__icontains=search) |
                Q(fazenda__filial__icontains=search)
            )
        return qs

    def destroy(self, request, *args, **kwargs):
        from django.db.models import ProtectedError
        try:
            return super().destroy(request, *args, **kwargs)
        except ProtectedError:
            instance = self.get_object()
            qtd_planos = instance.planos.count()
            qtd_variedades = instance.variedades.count()
            partes = []
            if qtd_planos:
                partes.append(f"{qtd_planos} planejamento(s)")
            if qtd_variedades:
                partes.append(f"{qtd_variedades} variedade(s)")
            vinculos = " e ".join(partes) if partes else "outros registros"
            return Response(
                {
                    "detail": (
                        f"Não é possível excluir a cultura '{instance.descricao}' "
                        f"porque ela possui {vinculos} vinculados."
                    )
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

class VariedadeViewSet(AuditedModelViewSetMixin, viewsets.ModelViewSet):
    """Cadastro, consulta e manutenção de variedades de culturas agrícolas."""
    queryset = Variedade.objects.select_related("cultura").all()
    serializer_class = VariedadeSerializer
    audit_tabela_nome = "Variedade"
    permission_module = "variedades"

    def get_permissions(self):
        if self.action in ["list", "retrieve"]:
            return [IsAuthenticated()]
        return [IsAdminOrManager()]

    def get_queryset(self):
        qs = super().get_queryset()
        cultura = self.request.query_params.get("cultura")
        if cultura:
            qs = qs.filter(cultura_id=cultura)
        search = self.request.query_params.get("search")
        if search:
            qs = qs.filter(
                Q(descricao__icontains=search) |
                Q(id_externo__icontains=search) |
                Q(cultura__descricao__icontains=search)
            )
        ativo = self.request.query_params.get("ativo")
        if ativo is not None:
            if ativo.lower() in ["true", "1"]:
                qs = qs.filter(ativo=True)
            elif ativo.lower() in ["false", "0"]:
                qs = qs.filter(ativo=False)
        return qs

    def destroy(self, request, *args, **kwargs):
        from django.db.models import ProtectedError
        try:
            return super().destroy(request, *args, **kwargs)
        except ProtectedError:
            instance = self.get_object()
            return Response(
                {
                    "detail": (
                        f"Não é possível excluir a variedade '{instance.descricao}' "
                        "porque ela possui planejamentos vinculados."
                    )
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

class SafraViewSet(AuditedModelViewSetMixin, viewsets.ModelViewSet):
    """Gestão de Safras e ciclos anuais de cultivo."""
    queryset = Safra.objects.all()
    serializer_class = SafraSerializer
    audit_tabela_nome = "Safra"
    permission_module = "safras"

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
                qs = qs.filter(Q(fazenda__in=profile.fazendas.all()) | Q(fazenda__isnull=True))

        ativa = self.request.query_params.get("ativa")
        if ativa is not None:
            if ativa.lower() in ["true", "1"]:
                qs = qs.filter(ativa=True)
            elif ativa.lower() in ["false", "0"]:
                qs = qs.filter(ativa=False)

        status_param = self.request.query_params.get("status")
        if status_param:
            qs = qs.filter(status=status_param)

        fazenda_id = self.request.query_params.get("fazenda")
        if fazenda_id:
            qs = qs.filter(Q(fazenda_id=fazenda_id) | Q(fazenda__isnull=True))

        search = self.request.query_params.get("search")
        if search:
            qs = qs.filter(nome__icontains=search)
        return qs

class CicloViewSet(AuditedModelViewSetMixin, viewsets.ModelViewSet):
    """Cadastro e consulta de Ciclos de produção agrícola."""
    queryset = Ciclo.objects.all()
    serializer_class = CicloSerializer
    audit_tabela_nome = "Ciclo"
    permission_module = "ciclos"

    def get_permissions(self):
        if self.action in ["list", "retrieve"]:
            return [IsAuthenticated()]
        return [IsAdminOrManager()]

    def get_queryset(self):
        qs = super().get_queryset()
        ativo = self.request.query_params.get("ativo")
        if ativo is not None:
            if ativo.lower() in ["true", "1"]:
                qs = qs.filter(ativo=True)
            elif ativo.lower() in ["false", "0"]:
                qs = qs.filter(ativo=False)
        return qs

class ParceiroViewSet(AuditedModelViewSetMixin, viewsets.ModelViewSet):
    """Cadastro e gestão de Parceiros (Clientes/Fornecedores)."""
    queryset = Parceiro.objects.all()
    serializer_class = ParceiroSerializer
    audit_tabela_nome = "Parceiro"
    permission_module = "parceiros"

    def get_permissions(self):
        if self.action in ["list", "retrieve"]:
            return [IsAuthenticated()]
        return [IsAdminOrManager()]

    def get_queryset(self):
        qs = super().get_queryset()
        search = self.request.query_params.get("search")
        if search:
            qs = qs.filter(
                Q(nome__icontains=search) |
                Q(cpf_cnpj__icontains=search) |
                Q(id_externo__icontains=search) |
                Q(descricao__icontains=search)
            )
        ativo = self.request.query_params.get("ativo")
        if ativo is not None:
            if ativo.lower() in ["true", "1"]:
                qs = qs.filter(ativo=True)
            elif ativo.lower() in ["false", "0"]:
                qs = qs.filter(ativo=False)
        return qs

    @action(detail=False, methods=["post"], url_path="buscar-oracle")
    def buscar_oracle(self, request):
        """Busca seletiva de candidatos a parceiros no banco Oracle (SA1010/SA2010 Protheus)."""
        import os
        filtro = (request.data.get("filtro") or "").strip().upper()
        limit = int(request.data.get("limit") or 100)

        host = os.environ.get("PIMS_ORACLE_HOST") or os.environ.get("PROTHEUS_ORACLE_HOST")
        user = os.environ.get("PIMS_ORACLE_USER") or os.environ.get("PROTHEUS_ORACLE_USER")
        password = os.environ.get("PIMS_ORACLE_PASSWORD") or os.environ.get("PROTHEUS_ORACLE_PASSWORD")
        port = os.environ.get("PIMS_ORACLE_PORT", "1521")
        sid = os.environ.get("PIMS_ORACLE_SID") or os.environ.get("PIMS_ORACLE_SERVICE_NAME", "SIGA")

        itens = []
        if host and user and password:
            try:
                import oracledb
                dsn = f"{host}:{port}/{sid}"
                with oracledb.connect(user=user, password=password, dsn=dsn) as connection:
                    with connection.cursor() as cursor:
                        query = """
                        WITH ClientesFornecedores AS (
                            SELECT 
                                A1_COD AS CODIGO, 
                                A1_LOJA AS LOJA, 
                                A1_CGC AS CGC, 
                                A1_NOME AS NOME, 
                                R_E_C_N_O_ AS RECNO,
                                'SA1' AS TABELA_ORIGEM
                            FROM SIGAOFC.SA1010
                            WHERE D_E_L_E_T_ != '*' 
                              AND A1_MSBLQL != '1'

                            UNION ALL

                            SELECT 
                                A2_COD AS CODIGO, 
                                A2_LOJA AS LOJA, 
                                A2_CGC AS CGC, 
                                A2_NOME AS NOME, 
                                R_E_C_N_O_ AS RECNO,
                                'SA2' AS TABELA_ORIGEM
                            FROM SIGAOFC.SA2010
                            WHERE D_E_L_E_T_ != '*' 
                              AND A2_MSBLQL != '1'
                        )
                        SELECT 
                            CGC, 
                            NOME, 
                            RECNO,
                            CODIGO,
                            LOJA,
                            TABELA_ORIGEM
                        FROM (
                            SELECT 
                                CF.*,
                                ROW_NUMBER() OVER (PARTITION BY CODIGO, LOJA ORDER BY TABELA_ORIGEM) as nr_linha
                            FROM ClientesFornecedores CF
                        ) TabelaUnica
                        WHERE nr_linha = 1
                        """
                        params = {}
                        if filtro:
                            query += " AND (UPPER(NOME) LIKE :filtro OR CGC LIKE :filtro OR TO_CHAR(RECNO) = :filtro_exato)"
                            params["filtro"] = f"%{filtro}%"
                            params["filtro_exato"] = filtro

                        query += f" AND ROWNUM <= {limit} ORDER BY NOME"
                        cursor.execute(query, params)
                        existing_ids = set(Parceiro.objects.values_list("id_externo", flat=True))
                        existing_cgcs = set(Parceiro.objects.exclude(cpf_cnpj="").values_list("cpf_cnpj", flat=True))

                        for row in cursor.fetchall():
                            cgc = str(row[0] or "").strip()
                            nome = str(row[1] or "").strip()
                            recno = str(row[2] or "").strip()
                            itens.append({
                                "nome": nome,
                                "cpf_cnpj": cgc,
                                "id_externo": recno,
                                "ja_cadastrado": recno in existing_ids or (cgc and cgc in existing_cgcs),
                            })
                        return Response({"sucesso": True, "total": len(itens), "itens": itens})
            except Exception:
                pass

        existing_ids = set(Parceiro.objects.values_list("id_externo", flat=True))
        existing_cgcs = set(Parceiro.objects.exclude(cpf_cnpj="").values_list("cpf_cnpj", flat=True))

        mock_candidates = [
            {"nome": "AGROPECUARIA FARROUPILHA LTDA", "cpf_cnpj": "01234567000188", "id_externo": "1001"},
            {"nome": "SLC AGRICOLA S/A", "cpf_cnpj": "89345678000122", "id_externo": "1002"},
            {"nome": "BOM FUTURO AGRICOLA", "cpf_cnpj": "04567890000133", "id_externo": "1003"},
            {"nome": "AMAGGI EXPORTACAO E IMPORTACAO", "cpf_cnpj": "00456123000144", "id_externo": "1004"},
            {"nome": "COCAMAR COOPERATIVA AGROINDUSTRIAL", "cpf_cnpj": "79123456000155", "id_externo": "1005"},
            {"nome": "COMIGO COOPERATIVA AGROINDUSTRIAL", "cpf_cnpj": "02123456000166", "id_externo": "1006"},
        ]
        itens = []
        for c in mock_candidates:
            if not filtro or filtro in c["nome"].upper() or filtro in c["cpf_cnpj"] or filtro == c["id_externo"]:
                itens.append({
                    **c,
                    "ja_cadastrado": c["id_externo"] in existing_ids or c["cpf_cnpj"] in existing_cgcs,
                })
        return Response({"sucesso": True, "total": len(itens), "itens": itens})

    @action(detail=False, methods=["post"], url_path="importar-oracle")
    def importar_oracle(self, request):
        """Importa lista de parceiros selecionados pelo usuário."""
        itens = request.data.get("itens") or []
        sobrescrever = bool(request.data.get("sobrescrever_existentes", True))

        if not itens:
            return Response({"sucesso": False, "detail": "Nenhum parceiro selecionado para importação."}, status=400)

        total_criados = 0
        total_atualizados = 0
        erros = []

        for item in itens:
            nome = (item.get("nome") or "").strip()
            cpf_cnpj = (item.get("cpf_cnpj") or "").strip()
            id_externo = str(item.get("id_externo") or "").strip()

            if not nome:
                continue

            try:
                parceiro = None
                if id_externo:
                    parceiro = Parceiro.objects.filter(id_externo=id_externo).first()
                if not parceiro and cpf_cnpj:
                    parceiro = Parceiro.objects.filter(cpf_cnpj=cpf_cnpj).first()

                if parceiro:
                    if sobrescrever:
                        parceiro.nome = nome
                        if cpf_cnpj:
                            parceiro.cpf_cnpj = cpf_cnpj
                        if id_externo:
                            parceiro.id_externo = id_externo
                        parceiro.save()
                        total_atualizados += 1
                else:
                    Parceiro.objects.create(
                        nome=nome,
                        cpf_cnpj=cpf_cnpj,
                        id_externo=id_externo,
                    )
                    total_criados += 1
            except Exception as e:
                erros.append({"item": nome, "erro": str(e)})

        registrar_log(
            tabela="sincronizacao_parceiros",
            entidade_id="parceiros",
            acao="IMPORTAR_ORACLE",
            request=request,
            entidade_nome="Importação de Parceiros (Oracle/Protheus)",
            detalhes_extras={
                "total_processados": len(itens),
                "total_criados": total_criados,
                "total_atualizados": total_atualizados,
                "sobrescrever_existentes": sobrescrever,
                "resumo": f"Importação Oracle: {total_criados} criado(s), {total_atualizados} atualizado(s)",
            },
        )

        return Response({
            "sucesso": True,
            "total_processados": len(itens),
            "total_criados": total_criados,
            "total_atualizados": total_atualizados,
            "erros": erros,
        })

class PlanoOperacionalViewSet(viewsets.ModelViewSet):
    """Planejamento agrícola com validações agronômicas, transição de estado e trilha de auditoria."""
    queryset = PlanoOperacional.objects.select_related(
        "safra",
        "ciclo",
        "cultura",
        "variedade",
        "fazenda",
        "talhao",
        "pivo_talhao",
        "pivo",
        "parceiro",
    ).all()
    serializer_class = PlanoOperacionalSerializer
    permission_module = "planejamento"

    def get_permissions(self):
        if self.action in [
            "list",
            "retrieve",
            "calendario",
            "indicadores",
            "eficiencia_talhoes",
            "alertas_datas",
            "historico_auditoria",
            "minhas_permissoes",
            "permissoes_config",
        ]:
            return [IsAuthenticated()]
        return [IsAdminOrManager()]

    def get_queryset(self):
        qs = super().get_queryset()
        user = self.request.user

        # Isolamento por Fazenda autorizado ao perfil
        if user.is_authenticated and not is_user_admin(user):
            profile = getattr(user, "profile", None)
            if profile and profile.fazendas.exists():
                qs = qs.filter(fazenda__in=profile.fazendas.all())

        # Filtros relacionais e dimensionais
        safra_id = self.request.query_params.get("safra")
        if safra_id:
            ids = [i.strip() for i in safra_id.split(",") if i.strip()]
            qs = qs.filter(safra_id__in=ids) if len(ids) > 1 else qs.filter(safra_id=ids[0])

        fazenda_id = self.request.query_params.get("fazenda")
        if fazenda_id:
            ids = [i.strip() for i in fazenda_id.split(",") if i.strip()]
            qs = qs.filter(fazenda_id__in=ids) if len(ids) > 1 else qs.filter(fazenda_id=ids[0])

        cultura_id = self.request.query_params.get("cultura")
        if cultura_id:
            ids = [i.strip() for i in cultura_id.split(",") if i.strip()]
            qs = qs.filter(cultura_id__in=ids) if len(ids) > 1 else qs.filter(cultura_id=ids[0])

        parceiro_id = self.request.query_params.get("parceiro")
        if parceiro_id:
            ids = [i.strip() for i in parceiro_id.split(",") if i.strip()]
            qs = qs.filter(parceiro_id__in=ids) if len(ids) > 1 else qs.filter(parceiro_id=ids[0])

        status_filter = self.request.query_params.get("status")
        if status_filter:
            statuses = [s.strip().upper() for s in status_filter.split(",") if s.strip()]
            qs = qs.filter(status__in=statuses) if len(statuses) > 1 else qs.filter(status=statuses[0])

        pivo_id = self.request.query_params.get("pivo")
        if pivo_id:
            qs = qs.filter(pivo_id=pivo_id)

        talhao_id = self.request.query_params.get("talhao")
        if talhao_id:
            qs = qs.filter(talhao_id=talhao_id)

        data_inicio = self.request.query_params.get("data_inicio")
        if data_inicio:
            qs = qs.filter(data_plantio__gte=data_inicio)

        data_fim = self.request.query_params.get("data_fim")
        if data_fim:
            qs = qs.filter(data_colheita_prevista__lte=data_fim)

        search = self.request.query_params.get("search")
        if search:
            qs = qs.filter(
                Q(cultura__descricao__icontains=search) |
                Q(safra__nome__icontains=search) |
                Q(pivo__codigo__icontains=search) |
                Q(pivo__nome__icontains=search) |
                Q(talhao__codigo__icontains=search) |
                Q(fazenda__nome__icontains=search) |
                Q(observacoes__icontains=search)
            )

        ordering = self.request.query_params.get("ordering")
        if ordering:
            qs = qs.order_by(ordering)

        return qs

    def perform_create(self, serializer):
        validar_permissao_criacao_plano(
            self.request.user,
            serializer.validated_data.get("status", "PLANEJADO"),
        )
        instance = serializer.save()
        estado_novo = capturar_estado_instancia(instance)
        entidade_nome = obter_identificador_entidade(instance)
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
            tabela="PlanoOperacional",
            entidade_id=str(instance.id),
            acao="CREATE",
            request=self.request,
            entidade_nome=entidade_nome,
            alteracoes=alteracoes_criacao,
            dados_novos=estado_novo,
            detalhes_extras={
                "safra": instance.safra.nome if instance.safra else "",
                "cultura": instance.cultura.nome if instance.cultura else "",
                "fazenda": instance.fazenda.nome if instance.fazenda else "",
                "pivo": instance.pivo.codigo if instance.pivo else "",
                "talhao": instance.talhao.codigo if instance.talhao else "",
                "area_planejada_ha": float(instance.area_planejada_ha),
                "data_plantio": str(instance.data_plantio),
                "data_colheita_prevista": str(instance.data_colheita_prevista),
                "data_plantio_real": str(instance.data_plantio_real) if instance.data_plantio_real else None,
                "data_colheita_real": str(instance.data_colheita_real) if instance.data_colheita_real else None,
                "permite_sobreposicao": instance.permite_sobreposicao,
                "justificativa_sobreposicao": instance.justificativa_sobreposicao,
                "status": instance.status,
                "resumo": f"Plano criado: {entidade_nome}",
            },
        )

    def perform_update(self, serializer):
        with transaction.atomic():
            instance_before = self.get_object()
            validar_permissao_alteracao_plano(
                self.request.user,
                instance_before,
                serializer.validated_data,
            )
            old_status = instance_before.status
            estado_anterior = capturar_estado_instancia(instance_before)
            instance = serializer.save()
            instance.refresh_from_db()
            estado_novo = capturar_estado_instancia(instance)
            entidade_nome = obter_identificador_entidade(instance)
            alteracoes = calcular_alteracoes(estado_anterior, estado_novo, instance=instance)
            justificativa, campos_justificados = validar_justificativa_alteracao(
                self.request, "PlanoOperacional", alteracoes
            )

            detalhes_extras = {
                "antigo_status": old_status,
                "novo_status": instance.status,
                "area_planejada_ha": float(instance.area_planejada_ha),
                "data_plantio": str(instance.data_plantio),
                "data_colheita_prevista": str(instance.data_colheita_prevista),
                "data_plantio_real": str(instance.data_plantio_real) if instance.data_plantio_real else None,
                "data_colheita_real": str(instance.data_colheita_real) if instance.data_colheita_real else None,
                "permite_sobreposicao": instance.permite_sobreposicao,
                "justificativa_sobreposicao": instance.justificativa_sobreposicao,
            }
            if justificativa:
                detalhes_extras["justificativa_alteracao"] = justificativa
            if campos_justificados:
                detalhes_extras["campos_justificados"] = campos_justificados

            registrar_log(
                tabela="PlanoOperacional",
                entidade_id=str(instance.id),
                acao="UPDATE",
                request=self.request,
                entidade_nome=entidade_nome,
                alteracoes=alteracoes,
                dados_anteriores=estado_anterior,
                dados_novos=estado_novo,
                detalhes_extras=detalhes_extras,
            )

    def perform_destroy(self, instance):
        validar_permissao_exclusao_plano(self.request.user, instance)
        # Exclusão segura: se houver histórico de irrigação ou estiver em andamento/concluído, cancela em vez de apagar
        tem_historico = instance.irrigações.exists() if hasattr(instance, "irrigações") else False
        estado_anterior = capturar_estado_instancia(instance)
        entidade_nome = obter_identificador_entidade(instance)
        if tem_historico or instance.status in ["EM_ANDAMENTO", "CONCLUIDO", "FINALIZADO", "COLHIDO"]:
            old_status = instance.status
            instance.status = "CANCELADO"
            instance.save()
            registrar_log(
                tabela="PlanoOperacional",
                entidade_id=str(instance.id),
                acao="CANCEL",
                request=self.request,
                entidade_nome=entidade_nome,
                alteracoes=[{"campo": "status", "rotulo": "Status", "de": old_status, "para": "CANCELADO"}],
                dados_anteriores=estado_anterior,
                detalhes_extras={"motivo": "Cancelado via exclusão lógica por conter dependências operacionais."},
            )
        else:
            plan_id = str(instance.id)
            old_status = instance.status
            instance.delete()
            registrar_log(
                tabela="PlanoOperacional",
                entidade_id=plan_id,
                acao="DELETE",
                request=self.request,
                entidade_nome=entidade_nome,
                dados_anteriores=estado_anterior,
                detalhes_extras={
                    "status": old_status,
                    "resumo": f"Plano excluído: {entidade_nome}",
                },
            )

    @action(detail=True, methods=["post"], url_path="transicionar-status", permission_classes=[IsAdminOrManager])
    def transicionar_status(self, request, pk=None):
        plano = self.get_object()
        novo_status = request.data.get("status")
        motivo = request.data.get("motivo", "")

        if not novo_status:
            return Response({"status": "O novo status é obrigatório."}, status=status.HTTP_400_BAD_REQUEST)

        if plano.status != novo_status:
            validar_permissao_alteracao_plano(request.user, plano, {"status": novo_status})
            justificativa, _ = validar_justificativa_alteracao(
                request,
                "PlanoOperacional",
                [{"campo": "status", "rotulo": "Status", "de": plano.status, "para": novo_status}],
                fallback_justificativa=motivo,
            )
            if justificativa and not motivo:
                motivo = justificativa

        try:
            plano = executar_transicao_status(
                plano=plano,
                novo_status=novo_status,
                user=request.user,
                motivo=motivo,
                origem="WEB"
            )
        except Exception as exc:
            msg = exc.detail if hasattr(exc, "detail") else str(exc)
            if isinstance(msg, dict):
                return Response(msg, status=status.HTTP_400_BAD_REQUEST)
            return Response({"detail": str(msg)}, status=status.HTTP_400_BAD_REQUEST)

        return Response(PlanoOperacionalSerializer(plano, context={"request": request}).data)

    @action(detail=False, methods=["get"], url_path="minhas-permissoes", permission_classes=[IsAuthenticated])
    def minhas_permissoes(self, request):
        """Retorna as permissões efetivas do usuário autenticado na tela de Planejamento."""
        return Response(resolver_permissoes_planejamento_usuario(request.user))

    @action(detail=False, methods=["get", "put"], url_path="permissoes-config", permission_classes=[IsAuthenticated])
    def permissoes_config(self, request):
        """Consulta ou atualiza a configuração granular de permissões por status/campo do Planejamento (somente Admins)."""
        if not is_user_admin(request.user):
            return Response(
                {"detail": "Apenas administradores podem gerenciar as permissões específicas do Planejamento."},
                status=status.HTTP_403_FORBIDDEN,
            )

        if request.method == "GET":
            cfg = get_planejamento_permissoes_config()
            alvos = listar_alvos_elegiveis_planejamento()
            return Response({
                "config": cfg,
                "catalogo_status": PLANEJAMENTO_STATUS_CATALOGO,
                "catalogo_campos": PLANEJAMENTO_CAMPOS_CATALOGO,
                "grupos": alvos["grupos"],
                "usuarios": alvos["usuarios"],
            })

        anterior = get_planejamento_permissoes_config()
        payload = request.data.get("config") if isinstance(request.data.get("config"), dict) else request.data
        novo = save_planejamento_permissoes_config(payload, user=request.user)
        alvos = listar_alvos_elegiveis_planejamento()

        registrar_log(
            tabela="ParametroSistema",
            entidade_id="planejamento_permissoes_status_config",
            acao="UPDATE",
            request=request,
            entidade_nome="Permissões Específicas do Planejamento",
            dados_anteriores=anterior,
            dados_novos=novo,
            detalhes_extras={
                "ativo": novo.get("ativo", False),
                "total_regras_alteracao": len(novo.get("regras_alteracao") or []),
                "resumo": (
                    "Controle granular de permissões do Planejamento ativado/atualizado"
                    if novo.get("ativo")
                    else "Controle granular de permissões do Planejamento desativado/atualizado"
                ),
            },
        )

        return Response({
            "config": novo,
            "catalogo_status": PLANEJAMENTO_STATUS_CATALOGO,
            "catalogo_campos": PLANEJAMENTO_CAMPOS_CATALOGO,
            "grupos": alvos["grupos"],
            "usuarios": alvos["usuarios"],
        })

    @action(detail=False, methods=["get"], url_path="calendario", permission_classes=[IsAuthenticated])
    def calendario(self, request):
        from django.db.models import Max
        from django.db.models.functions import Coalesce

        qs = self.filter_queryset(self.get_queryset())

        # Última data de colheita ativa no recorte filtrado (para autoposicionamento quando a janela inicial estiver vazia)
        agg = qs.exclude(status="CANCELADO").aggregate(
            max_real=Max("data_colheita_real"),
            max_prev=Max("data_colheita_prevista"),
        )
        max_dates = [d for d in (agg.get("max_real"), agg.get("max_prev")) if d is not None]
        ultimo_fim = str(max(max_dates)) if max_dates else None

        ano = request.query_params.get("ano")
        periodo_inicio = (request.query_params.get("periodo_inicio") or "").strip()
        periodo_fim = (request.query_params.get("periodo_fim") or "").strip()

        def apply_period_filter(queryset):
            q = queryset
            if ano and ano.isdigit():
                ano_num = int(ano)
                q = q.filter(Q(data_plantio__year=ano_num) | Q(data_colheita_prevista__year=ano_num))
            if periodo_inicio or periodo_fim:
                q = q.annotate(
                    _eff_start=Coalesce("data_plantio_real", "data_plantio"),
                    _eff_end=Coalesce("data_colheita_real", "data_colheita_prevista"),
                )
                if periodo_fim:
                    q = q.filter(_eff_start__lte=periodo_fim)
                if periodo_inicio:
                    q = q.filter(Q(_eff_end__gte=periodo_inicio) | Q(_eff_end__isnull=True))
            return q

        # Base restrita ao RBAC do usuário e ao período visível (para filtros contextuais)
        period_base = PlanoOperacional.objects.exclude(status="CANCELADO")
        user = request.user
        if user.is_authenticated and not is_user_admin(user):
            profile = getattr(user, "profile", None)
            if profile and profile.fazendas.exists():
                period_base = period_base.filter(fazenda__in=profile.fazendas.all())
        period_base = apply_period_filter(period_base)

        def parse_ids(param_name):
            raw = request.query_params.get(param_name) or ""
            return [i.strip() for i in raw.split(",") if i.strip()]

        fazenda_ids_param = parse_ids("fazenda")
        safra_ids_param = parse_ids("safra")
        cultura_ids_param = parse_ids("cultura")

        # Opções disponíveis apenas dentro do período selecionado (e compatíveis com os demais filtros ativos)
        qs_for_fazendas = period_base
        if safra_ids_param:
            qs_for_fazendas = qs_for_fazendas.filter(safra_id__in=safra_ids_param)
        if cultura_ids_param:
            qs_for_fazendas = qs_for_fazendas.filter(cultura_id__in=cultura_ids_param)

        qs_for_safras = period_base
        if fazenda_ids_param:
            qs_for_safras = qs_for_safras.filter(fazenda_id__in=fazenda_ids_param)
        if cultura_ids_param:
            qs_for_safras = qs_for_safras.filter(cultura_id__in=cultura_ids_param)

        qs_for_culturas = period_base
        if fazenda_ids_param:
            qs_for_culturas = qs_for_culturas.filter(fazenda_id__in=fazenda_ids_param)
        if safra_ids_param:
            qs_for_culturas = qs_for_culturas.filter(safra_id__in=safra_ids_param)

        filtros_disponiveis = {
            "fazenda_ids": [
                str(x) for x in qs_for_fazendas.exclude(fazenda_id__isnull=True).values_list("fazenda_id", flat=True).distinct()
            ],
            "safra_ids": [
                str(x) for x in qs_for_safras.exclude(safra_id__isnull=True).values_list("safra_id", flat=True).distinct()
            ],
            "cultura_ids": [
                str(x) for x in qs_for_culturas.exclude(cultura_id__isnull=True).values_list("cultura_id", flat=True).distinct()
            ],
        }

        qs = apply_period_filter(qs)

        qs = qs.select_related(
            "safra",
            "cultura",
            "fazenda",
            "talhao",
            "pivo",
            "parceiro",
            "pivo_talhao",
            "pivo_talhao__pivo_fisico",
            "variedade",
            "ciclo",
        ).defer(
            "geojson_snapshot",
            "cultura__imagem",
            "talhao__kml_conteudo",
            "talhao__geojson_geometria",
            "pivo_talhao__kml_conteudo",
            "pivo_talhao__geojson_geometria",
            "pivo_talhao__pivo_fisico__kml_conteudo",
            "pivo_talhao__pivo_fisico__geojson_geometria",
        )

        dados_calendario = calcular_cronograma_disponibilidade(qs)
        dados_calendario["filtros_disponiveis"] = filtros_disponiveis
        dados_calendario["ultimo_fim"] = ultimo_fim
        return Response(dados_calendario)

    @staticmethod
    def _resolve_plano_irrigacao(p):
        pt = getattr(p, "pivo_talhao", None)
        tl = getattr(p, "talhao", None)
        pt_cond = (getattr(pt, "condicao_irrigacao", "") or "").strip().upper() if pt else ""
        pt_tipo = (getattr(pt, "tipo_irrigacao", "") or "").strip().upper() if pt else ""
        tl_cond = (getattr(tl, "condicao_irrigacao", "") or "").strip().upper() if tl else ""
        tl_tipo = (getattr(tl, "tipo_irrigacao", "") or "").strip().upper() if tl else ""
        cond = pt_cond or tl_cond
        tipo = pt_tipo if pt_cond else tl_tipo
        if cond == "SEQUEIRO":
            return ("SEQUEIRO", "", "SEQUEIRO")
        if cond == "IRRIGADO":
            if tipo == "PIVO":
                return ("IRRIGADO", "PIVO", "IRRIGADO:PIVO")
            if tipo == "GOTEJAMENTO":
                return ("IRRIGADO", "GOTEJAMENTO", "IRRIGADO:GOTEJAMENTO")
            return ("IRRIGADO", "", "IRRIGADO:SEM_TIPO")
        return ("", "", "NAO_INFORMADO")

    @action(detail=False, methods=["get"], url_path="indicadores", permission_classes=[IsAuthenticated])
    def indicadores(self, request):
        from .planning_efficiency import calcular_eficiencia_planejamento, parse_tolerancia_dias

        qs = (
            self.filter_queryset(self.get_queryset())
            .select_related(
                "talhao",
                "pivo_talhao",
                "cultura",
                "safra",
                "fazenda",
                "parceiro",
                "pivo",
                "ciclo",
            )
            .defer(
                "geojson_snapshot",
                "cultura__imagem",
                "talhao__kml_conteudo",
                "talhao__geojson_geometria",
                "pivo_talhao__kml_conteudo",
                "pivo_talhao__geojson_geometria",
            )
        )

        # Contagens de irrigação antes de aplicar o próprio filtro de irrigação
        status_param = (request.query_params.get("status") or "").strip().upper()
        requested_statuses = [s.strip() for s in status_param.split(",") if s.strip()]
        base_para_contagem = qs if "CANCELADO" in requested_statuses else qs.exclude(status="CANCELADO")
        contagens_irrigacao = {
            "IRRIGADO:PIVO": 0,
            "IRRIGADO:GOTEJAMENTO": 0,
            "IRRIGADO:SEM_TIPO": 0,
            "SEQUEIRO": 0,
            "NAO_INFORMADO": 0,
        }
        for p in base_para_contagem:
            _, _, key = self._resolve_plano_irrigacao(p)
            contagens_irrigacao[key] = contagens_irrigacao.get(key, 0) + 1

        # Filtro opcional por irrigação (chaves drilldown separadas por vírgula)
        irrigacao_param = (request.query_params.get("irrigacao") or "").strip().upper()
        requested_irrig = {k.strip() for k in irrigacao_param.split(",") if k.strip()}
        if requested_irrig:
            matched_ids = [
                p.id for p in qs
                if self._resolve_plano_irrigacao(p)[2] in requested_irrig
            ]
            qs = qs.filter(id__in=matched_ids)

        total_planos = qs.count()

        statuses = ["RASCUNHO", "PLANEJADO", "FINALIZADO", "COLHIDO", "EM_ANDAMENTO", "CONCLUIDO", "CANCELADO"]
        planos_por_status = {s: qs.filter(status=s).count() for s in statuses}
        area_por_status = {
            s: round(float(sum(p.area_planejada_ha for p in qs.filter(status=s))), 2)
            for s in statuses
        }

        # Área total planejada (exclui cancelados por padrão para não inflacionar o cálculo, exceto se filtrados explicitamente)
        ativos_qs = qs if "CANCELADO" in requested_statuses else qs.exclude(status="CANCELADO")
        ativos_list = list(ativos_qs)
        area_total_ha = float(sum((p.area_planejada_ha or 0) for p in ativos_list))

        # Distribuição por Condição / Tipo de Irrigação
        irrig_stats = {
            "irrigado_ha": 0.0,
            "irrigado_planos": 0,
            "pivo_ha": 0.0,
            "pivo_planos": 0,
            "gotejamento_ha": 0.0,
            "gotejamento_planos": 0,
            "irrigado_sem_tipo_ha": 0.0,
            "irrigado_sem_tipo_planos": 0,
            "sequeiro_ha": 0.0,
            "sequeiro_planos": 0,
            "nao_informado_ha": 0.0,
            "nao_informado_planos": 0,
        }
        for p in ativos_list:
            area_val = float(p.area_planejada_ha or 0)
            _, _, key = self._resolve_plano_irrigacao(p)
            if key == "SEQUEIRO":
                irrig_stats["sequeiro_ha"] = round(irrig_stats["sequeiro_ha"] + area_val, 2)
                irrig_stats["sequeiro_planos"] += 1
            elif key.startswith("IRRIGADO:"):
                irrig_stats["irrigado_ha"] = round(irrig_stats["irrigado_ha"] + area_val, 2)
                irrig_stats["irrigado_planos"] += 1
                if key == "IRRIGADO:PIVO":
                    irrig_stats["pivo_ha"] = round(irrig_stats["pivo_ha"] + area_val, 2)
                    irrig_stats["pivo_planos"] += 1
                elif key == "IRRIGADO:GOTEJAMENTO":
                    irrig_stats["gotejamento_ha"] = round(irrig_stats["gotejamento_ha"] + area_val, 2)
                    irrig_stats["gotejamento_planos"] += 1
                else:
                    irrig_stats["irrigado_sem_tipo_ha"] = round(irrig_stats["irrigado_sem_tipo_ha"] + area_val, 2)
                    irrig_stats["irrigado_sem_tipo_planos"] += 1
            else:
                irrig_stats["nao_informado_ha"] = round(irrig_stats["nao_informado_ha"] + area_val, 2)
                irrig_stats["nao_informado_planos"] += 1

        # Distribuição por cultura
        culturas_dict = {}
        for p in ativos_list:
            c_id = str(p.cultura_id) if p.cultura_id else "sem-cultura"
            c_nome = p.cultura.nome if p.cultura else "Sem cultura"
            if c_id not in culturas_dict:
                culturas_dict[c_id] = {
                    "cultura_id": c_id,
                    "cultura_nome": c_nome,
                    "area_ha": 0.0,
                    "planos_count": 0,
                }
            culturas_dict[c_id]["area_ha"] = round(culturas_dict[c_id]["area_ha"] + float(p.area_planejada_ha or 0), 2)
            culturas_dict[c_id]["planos_count"] += 1
        area_por_cultura = sorted(culturas_dict.values(), key=lambda x: x["area_ha"], reverse=True)

        # Distribuição por safra
        safras_dict = {}
        for p in ativos_list:
            s_id = str(p.safra_id) if p.safra_id else "sem-safra"
            s_nome = p.safra.nome if p.safra else "Sem safra"
            if s_id not in safras_dict:
                safras_dict[s_id] = {
                    "safra_id": s_id,
                    "safra_nome": s_nome,
                    "area_ha": 0.0,
                    "planos_count": 0,
                }
            safras_dict[s_id]["area_ha"] = round(safras_dict[s_id]["area_ha"] + float(p.area_planejada_ha or 0), 2)
            safras_dict[s_id]["planos_count"] += 1
        area_por_safra = sorted(safras_dict.values(), key=lambda x: x["area_ha"], reverse=True)

        # Distribuição por fazenda
        fazendas_dict = {}
        for p in ativos_list:
            f_id = str(p.fazenda_id) if p.fazenda_id else "sem-fazenda"
            f_nome = p.fazenda.nome if p.fazenda else "Geral / Não atribuída"
            if f_id not in fazendas_dict:
                fazendas_dict[f_id] = {
                    "fazenda_id": f_id,
                    "fazenda_nome": f_nome,
                    "area_ha": 0.0,
                    "planos_count": 0,
                }
            fazendas_dict[f_id]["area_ha"] = round(fazendas_dict[f_id]["area_ha"] + float(p.area_planejada_ha or 0), 2)
            fazendas_dict[f_id]["planos_count"] += 1
        planos_por_fazenda = sorted(fazendas_dict.values(), key=lambda x: x["area_ha"], reverse=True)

        # Eficiência de Planejamento (aderência Previsto × Realizado com tolerância em dias)
        tolerancia_dias = parse_tolerancia_dias(request.query_params.get("tolerancia_dias"))
        eficiencia_planejamento = calcular_eficiencia_planejamento(
            ativos_list,
            tolerancia_dias=tolerancia_dias,
        )

        # Próximos plantios nos próximos 60 dias
        hoje = timezone.localdate()
        proximos_plantios_qs = qs.filter(
            data_plantio__gte=hoje,
            status__in=["RASCUNHO", "PLANEJADO"]
        ).order_by("data_plantio")[:10]

        proximos_plantios = []
        for p in proximos_plantios_qs:
            proximos_plantios.append({
                "id": str(p.id),
                "cultura_nome": p.cultura.nome,
                "safra_nome": p.safra.nome,
                "fazenda_nome": p.fazenda.nome if p.fazenda else "",
                "alvo": p.pivo.codigo if p.pivo else (p.talhao.codigo if p.talhao else ""),
                "data_plantio": str(p.data_plantio),
                "area_planejada_ha": float(p.area_planejada_ha),
                "status": p.status,
            })

        # Distribuição por parceiro
        parceiros_dict = {}
        for p in ativos_list:
            if getattr(p, "parceiro_id", None):
                p_id = str(p.parceiro_id)
                p_nome = p.parceiro.nome if p.parceiro else "Parceiro"
                p_cor = getattr(p.parceiro, "cor", None) or "#3B82F6"
                p_logo = getattr(p.parceiro, "logo", None)
                if p_id not in parceiros_dict:
                    parceiros_dict[p_id] = {
                        "parceiro_id": p_id,
                        "parceiro_nome": p_nome,
                        "parceiro_cor": p_cor,
                        "parceiro_logo": p_logo,
                        "area_ha": 0.0,
                        "planos_count": 0,
                    }
                parceiros_dict[p_id]["area_ha"] = round(parceiros_dict[p_id]["area_ha"] + float(p.area_planejada_ha), 2)
                parceiros_dict[p_id]["planos_count"] += 1
        area_por_parceiro = sorted(parceiros_dict.values(), key=lambda x: x["area_ha"], reverse=True)
        area_com_parceiro_ha = round(sum(p["area_ha"] for p in area_por_parceiro), 2)
        planos_com_parceiro_count = sum(p["planos_count"] for p in area_por_parceiro)

        # IDs distintos de filtros com planejamento ativo respeitando apenas RBAC por Fazenda
        # (sem aplicar os filtros ativos da própria tela, para manter todas as opções visíveis sem precisar desmarcar)
        base_ativos_qs = PlanoOperacional.objects.exclude(status="CANCELADO")
        user = request.user
        if user.is_authenticated and not is_user_admin(user):
            profile = getattr(user, "profile", None)
            if profile and profile.fazendas.exists():
                base_ativos_qs = base_ativos_qs.filter(fazenda__in=profile.fazendas.all())
        filtros_disponiveis = {
            "fazendas": [str(x) for x in base_ativos_qs.exclude(fazenda_id__isnull=True).values_list("fazenda_id", flat=True).distinct()],
            "safras": [str(x) for x in base_ativos_qs.exclude(safra_id__isnull=True).values_list("safra_id", flat=True).distinct()],
            "culturas": [str(x) for x in base_ativos_qs.exclude(cultura_id__isnull=True).values_list("cultura_id", flat=True).distinct()],
            "parceiros": [str(x) for x in base_ativos_qs.exclude(parceiro_id__isnull=True).values_list("parceiro_id", flat=True).distinct()],
        }

        return Response({
            "timestamp": timezone.now().isoformat(),
            "total_planos": total_planos,
            "planos_por_status": planos_por_status,
            "area_por_status": area_por_status,
            "area_total_planejada_ha": round(area_total_ha, 2),
            "area_por_cultura": area_por_cultura,
            "area_por_safra": area_por_safra,
            "planos_por_fazenda": planos_por_fazenda,
            "area_com_parceiro_ha": area_com_parceiro_ha,
            "planos_com_parceiro_count": planos_com_parceiro_count,
            "total_parceiros_com_planejamento": len(area_por_parceiro),
            "area_por_parceiro": area_por_parceiro,
            "area_por_irrigacao": irrig_stats,
            "contagens_irrigacao": contagens_irrigacao,
            "eficiencia_planejamento": eficiencia_planejamento,
            "proximos_plantios": proximos_plantios,
            "filtros_disponiveis": filtros_disponiveis,
        })

    @action(detail=False, methods=["get"], url_path="eficiencia-talhoes", permission_classes=[IsAuthenticated])
    def eficiencia_talhoes(self, request):
        """
        Retorna indicadores de Eficiência dos Talhões (Ciclo dos Talhões),
        nos níveis Empresa, Fazenda e Talhão, com Evolução entre Safras
        e Memória de Cálculo 100% auditável.
        """
        from .field_efficiency import calcular_ciclo_talhoes, _parse_date_safe

        user = request.user
        allowed_fazenda_ids = None
        if user.is_authenticated and not is_user_admin(user):
            profile = getattr(user, "profile", None)
            if profile and profile.fazendas.exists():
                allowed_fazenda_ids = list(profile.fazendas.values_list("id", flat=True))

        # 1. Base de planos respeitando RBAC (sem pré-filtrar por safra_id/data_plantio
        #    para que culturas que cruzam safras e a evolução histórica sejam calculadas corretamente)
        planos_qs = (
            PlanoOperacional.objects.select_related(
                "safra",
                "ciclo",
                "cultura",
                "variedade",
                "parceiro",
                "fazenda",
                "fazenda__empresa",
                "talhao",
                "pivo_talhao",
                "pivo_talhao__pivo_fisico",
                "pivo_talhao__fazenda",
                "pivo_talhao__fazenda__empresa",
                "pivo",
            )
            .prefetch_related("pivo_talhao__vigencias", "talhao__vigencias")
            .defer(
                "geojson_snapshot",
                "cultura__imagem",
                "talhao__kml_conteudo",
                "talhao__geojson_geometria",
                "pivo_talhao__kml_conteudo",
                "pivo_talhao__geojson_geometria",
                "pivo_talhao__pivo_fisico__kml_conteudo",
                "pivo_talhao__pivo_fisico__geojson_geometria",
            )
        )

        talhoes_qs = (
            PivoTalhao.objects.filter(ativo=True)
            .select_related("fazenda", "fazenda__empresa", "pivo_fisico")
            .prefetch_related("vigencias", "pivo_fisico__vigencias")
            .defer(
                "kml_conteudo",
                "geojson_geometria",
                "pivo_fisico__kml_conteudo",
                "pivo_fisico__geojson_geometria",
            )
        )

        if allowed_fazenda_ids is not None:
            planos_qs = planos_qs.filter(fazenda_id__in=allowed_fazenda_ids)
            talhoes_qs = talhoes_qs.filter(fazenda_id__in=allowed_fazenda_ids)

        # Filtros dimensionais (Fazenda, Empresa, Cultura, Parceiro, Status, Irrigação)
        fazenda_param = (request.query_params.get("fazenda") or "").strip()
        selected_fazendas = [i.strip() for i in fazenda_param.split(",") if i.strip()]
        if selected_fazendas:
            planos_qs = planos_qs.filter(fazenda_id__in=selected_fazendas)
            talhoes_qs = talhoes_qs.filter(fazenda_id__in=selected_fazendas)

        empresa_param = (request.query_params.get("empresa") or "").strip()
        selected_empresas = [i.strip() for i in empresa_param.split(",") if i.strip()]
        if selected_empresas:
            planos_qs = planos_qs.filter(fazenda__empresa_id__in=selected_empresas)
            talhoes_qs = talhoes_qs.filter(fazenda__empresa_id__in=selected_empresas)

        cultura_param = (request.query_params.get("cultura") or "").strip()
        selected_culturas = [i.strip() for i in cultura_param.split(",") if i.strip()]
        if selected_culturas:
            planos_qs = planos_qs.filter(cultura_id__in=selected_culturas)

        parceiro_param = (request.query_params.get("parceiro") or "").strip()
        selected_parceiros = [i.strip() for i in parceiro_param.split(",") if i.strip()]
        if selected_parceiros:
            planos_qs = planos_qs.filter(parceiro_id__in=selected_parceiros)

        status_param = (request.query_params.get("status") or "").strip().upper()
        requested_statuses = [s.strip() for s in status_param.split(",") if s.strip()]

        irrigacao_param = (request.query_params.get("irrigacao") or "").strip().upper()
        requested_irrig = {k.strip() for k in irrigacao_param.split(",") if k.strip()}

        # Separa ativos x cancelados para manter transparência na Memória de Cálculo
        planos_todos = list(planos_qs)
        if requested_irrig:
            planos_todos = [
                p for p in planos_todos
                if self._resolve_plano_irrigacao(p)[2] in requested_irrig
            ]

        if status_param == "NONE":
            planos_ativos = []
            planos_cancelados = list(planos_todos)
        elif requested_statuses:
            status_set = set(requested_statuses)
            planos_ativos = [p for p in planos_todos if p.status in status_set]
            planos_cancelados = [p for p in planos_todos if p.status not in status_set]
        else:
            # Default no servidor (caso o cliente não envie `status`): apenas Plantado e Colhido
            default_statuses = {"FINALIZADO", "COLHIDO"}
            planos_ativos = [p for p in planos_todos if p.status in default_statuses]
            planos_cancelados = [p for p in planos_todos if p.status not in default_statuses]

        # Filtra talhões base por irrigação (quando o filtro está ativo)
        talhoes_base = list(talhoes_qs)
        if requested_irrig:
            def _talhao_irrig_key(pt):
                tl = getattr(pt, "pivo_fisico", None)
                pt_cond = (getattr(pt, "condicao_irrigacao", "") or "").strip().upper()
                pt_tipo = (getattr(pt, "tipo_irrigacao", "") or "").strip().upper()
                tl_cond = (getattr(tl, "condicao_irrigacao", "") or "").strip().upper() if tl else ""
                tl_tipo = (getattr(tl, "tipo_irrigacao", "") or "").strip().upper() if tl else ""
                cond = pt_cond or tl_cond
                tipo = pt_tipo if pt_cond else tl_tipo
                if cond == "SEQUEIRO":
                    return "SEQUEIRO"
                if cond == "IRRIGADO":
                    if tipo == "PIVO":
                        return "IRRIGADO:PIVO"
                    if tipo == "GOTEJAMENTO":
                        return "IRRIGADO:GOTEJAMENTO"
                    return "IRRIGADO:SEM_TIPO"
                return "NAO_INFORMADO"

            talhoes_base = [pt for pt in talhoes_base if _talhao_irrig_key(pt) in requested_irrig]

        # Parâmetros de janela (Safra / Período customizado) e toggle de talhões sem planejamento
        safra_param = (request.query_params.get("safra") or "").strip()
        selected_safras = [i.strip() for i in safra_param.split(",") if i.strip()]
        data_inicio_custom = _parse_date_safe(request.query_params.get("data_inicio"))
        data_fim_custom = _parse_date_safe(request.query_params.get("data_fim"))

        incluir_param = (request.query_params.get("incluir_sem_planejamento") or "true").strip().lower()
        incluir_sem_planejamento = incluir_param not in ("false", "0", "nao", "no")

        todas_safras = list(Safra.objects.all())

        resultado = calcular_ciclo_talhoes(
            planos_ativos=planos_ativos,
            planos_cancelados=planos_cancelados,
            talhoes_base=talhoes_base,
            todas_safras=todas_safras,
            selected_safra_ids=selected_safras,
            data_inicio_custom=data_inicio_custom,
            data_fim_custom=data_fim_custom,
            incluir_sem_planejamento=incluir_sem_planejamento,
            filtro_cultura_ou_parceiro_ativo=bool(selected_culturas or selected_parceiros),
            contexto_filtros={
                "safras": selected_safras,
                "fazendas": selected_fazendas,
                "empresas": selected_empresas,
                "culturas": selected_culturas,
                "parceiros": selected_parceiros,
                "status": requested_statuses,
                "irrigacao": sorted(requested_irrig),
                "data_inicio": str(data_inicio_custom) if data_inicio_custom else None,
                "data_fim": str(data_fim_custom) if data_fim_custom else None,
            },
        )
        resultado["timestamp"] = timezone.now().isoformat()
        return Response(resultado)

    @action(detail=False, methods=["get"], url_path="alertas-datas", permission_classes=[IsAuthenticated])
    def alertas_datas(self, request):
        """
        Retorna planejamentos ativos com pendências ou inconsistências:
        - SEM_PREVISAO_COLHEITA: planejamento sem data prevista de colheita
        - SEM_PLANTIO_REAL: plantio cuja data prevista já passou, sem data real de plantio
        - SEM_COLHEITA_REAL: colheita cuja data prevista já passou, sem data real de colheita
        - RASCUNHO_NA_DATA_PLANTIO: chegou na data de plantio e segue em rascunho
        - NAO_FINALIZADO: colheita passou e status não finalizado/colhido
        - SEM_CICLO: planejamento sem ciclo agrícola vinculado
        - AREA_MAIOR_QUE_TALHAO: área apontada no planejamento maior que a área cadastrada no talhão
        """
        qs = (
            self.get_queryset()
            .exclude(status="CANCELADO")
            .select_related(
                "safra", "ciclo", "cultura", "variedade", "parceiro", "fazenda", "talhao", "pivo_talhao", "pivo"
            )
            .prefetch_related("pivo_talhao__vigencias", "talhao__vigencias")
        )
        hoje = timezone.localdate()
        tipo_filtro = (request.query_params.get("tipo_alerta") or "").strip().upper()

        itens = []
        cnt_sem_prev_colheita = 0
        cnt_sem_plantio_real = 0
        cnt_sem_colheita_real = 0
        cnt_rascunho_plantio = 0
        cnt_nao_finalizado = 0
        cnt_sem_ciclo = 0
        cnt_area_maior_que_talhao = 0

        for p in qs.order_by("data_plantio"):
            alertas = []
            if p.data_colheita_prevista is None:
                alertas.append("SEM_PREVISAO_COLHEITA")
                cnt_sem_prev_colheita += 1

            if p.data_plantio is not None and p.data_plantio < hoje and p.data_plantio_real is None:
                alertas.append("SEM_PLANTIO_REAL")
                cnt_sem_plantio_real += 1

            if p.data_colheita_prevista is not None and p.data_colheita_prevista < hoje and p.data_colheita_real is None:
                alertas.append("SEM_COLHEITA_REAL")
                cnt_sem_colheita_real += 1

            if p.status == "RASCUNHO" and p.data_plantio is not None and p.data_plantio <= hoje:
                alertas.append("RASCUNHO_NA_DATA_PLANTIO")
                cnt_rascunho_plantio += 1

            ref_colheita = p.data_colheita_real or p.data_colheita_prevista
            if p.status not in ("FINALIZADO", "COLHIDO", "CONCLUIDO") and ref_colheita is not None and ref_colheita < hoje:
                alertas.append("NAO_FINALIZADO")
                cnt_nao_finalizado += 1

            if p.ciclo_id is None:
                alertas.append("SEM_CICLO")
                cnt_sem_ciclo += 1

            # Verifica se a área apontada no planejamento excede a área cadastrada no talhão (respeitando vigência na data de referência)
            data_ref_area = p.data_plantio_real or p.data_plantio
            area_cadastrada = 0.0
            if p.pivo_talhao:
                versao_pt = resolver_versao_na_data(p.pivo_talhao, data_ref_area)
                if versao_pt is not None and float(versao_pt.area_ha or 0) > 0:
                    area_cadastrada = float(versao_pt.area_ha)
                elif float(p.pivo_talhao.area_ha or 0) > 0:
                    area_cadastrada = float(p.pivo_talhao.area_ha)
            if area_cadastrada <= 0 and p.talhao:
                versao_t = resolver_versao_na_data(p.talhao, data_ref_area)
                if versao_t is not None and float(versao_t.area_ha or 0) > 0:
                    area_cadastrada = float(versao_t.area_ha)
                elif float(p.talhao.area_ha or 0) > 0:
                    area_cadastrada = float(p.talhao.area_ha)
            if area_cadastrada <= 0 and p.pivo and float(p.pivo.area_irrigada_ha or 0) > 0:
                area_cadastrada = float(p.pivo.area_irrigada_ha)

            area_planejada = round(float(p.area_planejada_ha or 0), 2)
            area_cad_round = round(area_cadastrada, 2)
            area_excedente = 0.0
            if area_cad_round > 0 and area_planejada > area_cad_round:
                alertas.append("AREA_MAIOR_QUE_TALHAO")
                cnt_area_maior_que_talhao += 1
                area_excedente = round(area_planejada - area_cad_round, 2)

            if not alertas:
                continue
            if tipo_filtro and tipo_filtro not in alertas:
                continue

            cod_ext = (getattr(p, "codigo_talhao_externo", "") or "").strip()
            alvo_codigo = (
                p.pivo_talhao.codigo if p.pivo_talhao
                else (p.pivo.codigo if p.pivo
                else (p.talhao.codigo if p.talhao else cod_ext))
            )
            cond_irr, tipo_irr, _ = self._resolve_plano_irrigacao(p)
            itens.append({
                "id": str(p.id),
                "id_externo": p.id_externo or "",
                "safra_id": str(p.safra_id) if p.safra_id else None,
                "safra_nome": p.safra.nome if p.safra else "",
                "ciclo_id": str(p.ciclo_id) if getattr(p, "ciclo_id", None) else None,
                "ciclo_descricao": p.ciclo.descricao if getattr(p, "ciclo", None) else "",
                "fazenda_id": str(p.fazenda_id) if p.fazenda_id else None,
                "fazenda_nome": p.fazenda.nome if p.fazenda else "",
                "talhao_id": str(p.talhao_id) if p.talhao_id else None,
                "talhao_codigo": p.talhao.codigo if p.talhao else "",
                "pivo_talhao_id": str(p.pivo_talhao_id) if p.pivo_talhao_id else None,
                "pivo_talhao_codigo": alvo_codigo,
                "condicao_irrigacao": cond_irr,
                "tipo_irrigacao": tipo_irr,
                "cultura_id": str(p.cultura_id) if p.cultura_id else None,
                "cultura_nome": p.cultura.nome if p.cultura else "",
                "variedade_descricao": p.variedade.descricao if getattr(p, "variedade", None) else "",
                "parceiro_nome": p.parceiro.nome if getattr(p, "parceiro", None) else None,
                "area_planejada_ha": area_planejada,
                "area_talhao_cadastrada_ha": area_cad_round if area_cad_round > 0 else None,
                "area_excedente_ha": area_excedente,
                "status": p.status,
                "status_display": p.get_status_display(),
                "data_plantio": str(p.data_plantio) if p.data_plantio else None,
                "data_colheita_prevista": str(p.data_colheita_prevista) if p.data_colheita_prevista else None,
                "data_plantio_real": str(p.data_plantio_real) if p.data_plantio_real else None,
                "data_colheita_real": str(p.data_colheita_real) if p.data_colheita_real else None,
                "is_futuro": bool(p.data_plantio and p.data_plantio >= hoje),
                "alertas": alertas,
            })

        return Response({
            "resumo": {
                "total": len(itens),
                "sem_previsao_colheita": cnt_sem_prev_colheita,
                "sem_plantio_real": cnt_sem_plantio_real,
                "sem_colheita_real": cnt_sem_colheita_real,
                "rascunho_na_data_plantio": cnt_rascunho_plantio,
                "nao_finalizado": cnt_nao_finalizado,
                "sem_ciclo": cnt_sem_ciclo,
                "area_maior_que_talhao": cnt_area_maior_que_talhao,
            },
            "itens": itens,
        })

    @action(detail=True, methods=["get"], url_path="historico-auditoria", permission_classes=[IsAuthenticated])
    def historico_auditoria(self, request, pk=None):
        plano = self.get_object()
        logs = (
            AuditLog.objects.filter(
                tabela__in=["PlanoOperacional", "plano_operacional"],
                entidade_id=str(plano.id),
            )
            .select_related("usuario")
            .order_by("-criado_em")[:200]
        )
        serialized = AuditLogSerializer(logs, many=True).data
        return Response({"results": serialized, "total": len(serialized)})

class RegistroIrrigacaoViewSet(AuditedModelViewSetMixin, viewsets.ModelViewSet):
    """Apontamentos de campo e histórico de lâmina de irrigação."""
    queryset = RegistroIrrigacao.objects.select_related("pivo", "operador").all()
    serializer_class = RegistroIrrigacaoSerializer
    permission_classes = [IsFieldOperatorOrAbove]
    audit_tabela_nome = "RegistroIrrigacao"
    permission_module = "planejamento"

    def get_queryset(self):
        qs = super().get_queryset()
        user = self.request.user
        if user.is_authenticated and not is_user_admin(user):
            profile = getattr(user, "profile", None)
            if profile and profile.fazendas.exists():
                qs = qs.filter(pivo__fazenda__in=profile.fazendas.all())
        return qs

    def create(self, request, *args, **kwargs):
        client_op_id = request.data.get("client_op_id")
        if client_op_id:
            existente = RegistroIrrigacao.objects.filter(client_op_id=client_op_id).first()
            if existente:
                serializer = self.get_serializer(existente)
                return Response(serializer.data, status=status.HTTP_200_OK)
        return super().create(request, *args, **kwargs)

class AlertaViewSet(AuditedModelViewSetMixin, viewsets.ModelViewSet):
    """Alertas e monitoramento de anomalias operacionais."""
    queryset = Alerta.objects.select_related("pivo").all()
    serializer_class = AlertaSerializer
    permission_classes = [IsFieldOperatorOrAbove]
    audit_tabela_nome = "Alerta"
    permission_module = "planejamento"

    def get_queryset(self):
        qs = super().get_queryset()
        user = self.request.user
        if user.is_authenticated and not is_user_admin(user):
            profile = getattr(user, "profile", None)
            if profile and profile.fazendas.exists():
                qs = qs.filter(pivo__fazenda__in=profile.fazendas.all())
        return qs

    @action(detail=True, methods=["post"], url_path="reconhecer")
    def reconhecer(self, request, pk=None):
        alerta = self.get_object()
        alerta.reconhecido_em = timezone.now()
        if request.user.is_authenticated:
            alerta.reconhecido_por = request.user
        alerta.save()
        registrar_log(
            tabela="Alerta",
            entidade_id=str(alerta.id),
            acao="UPDATE",
            request=request,
            entidade_nome=str(alerta),
            alteracoes=[{"campo": "reconhecido_em", "rotulo": "Reconhecido em", "de": "Pendente", "para": alerta.reconhecido_em.isoformat()}],
            detalhes_extras={"resumo": f"Alerta reconhecido: {alerta.titulo}"},
        )
        return Response(AlertaSerializer(alerta).data)

    @action(detail=True, methods=["post"], url_path="resolver")
    def resolver(self, request, pk=None):
        alerta = self.get_object()
        alerta.resolvido_em = timezone.now()
        alerta.save()
        registrar_log(
            tabela="Alerta",
            entidade_id=str(alerta.id),
            acao="UPDATE",
            request=request,
            entidade_nome=str(alerta),
            alteracoes=[{"campo": "resolvido_em", "rotulo": "Resolvido em", "de": "Em aberto", "para": alerta.resolvido_em.isoformat()}],
            detalhes_extras={"resumo": f"Alerta resolvido: {alerta.titulo}"},
        )
        return Response(AlertaSerializer(alerta).data)

class JanelaOportunidadeViewSet(viewsets.ModelViewSet):
    """Gestão centralizada de Janelas de Oportunidade Agrícola."""
    queryset = JanelaOportunidade.objects.select_related(
        "pivo", "fazenda", "empresa", "talhao", "cultura", "safra", "plano_operacional",
        "autor", "reconhecido_por", "resolvido_por", "descartado_por"
    ).all()
    serializer_class = JanelaOportunidadeSerializer
    permission_module = "planejamento"

    def get_permissions(self):
        if self.action in ["list", "retrieve", "indicadores", "historico_auditoria"]:
            return [IsAuthenticated()]
        if self.action in ["reconhecer", "resolver", "descartar", "avaliar_regras"]:
            return [IsFieldOperatorOrAbove()]
        return [IsAdminOrManager()]

    def get_queryset(self):
        qs = super().get_queryset()
        user = self.request.user

        # Isolamento e controle de acesso baseado no perfil do usuário
        if user.is_authenticated and not is_user_admin(user):
            profile = getattr(user, "profile", None)
            if profile and profile.fazendas.exists():
                qs = qs.filter(Q(fazenda__in=profile.fazendas.all()) | Q(fazenda__isnull=True))

        # Filtros relacionais estruturais e agrícolas
        empresa_id = self.request.query_params.get("empresa")
        if empresa_id:
            qs = qs.filter(empresa_id=empresa_id)

        fazenda_id = self.request.query_params.get("fazenda")
        if fazenda_id:
            qs = qs.filter(fazenda_id=fazenda_id)

        talhao_id = self.request.query_params.get("talhao")
        if talhao_id:
            qs = qs.filter(talhao_id=talhao_id)

        pivo_id = self.request.query_params.get("pivo")
        if pivo_id:
            qs = qs.filter(pivo_id=pivo_id)

        cultura_id = self.request.query_params.get("cultura")
        if cultura_id:
            qs = qs.filter(cultura_id=cultura_id)

        safra_id = self.request.query_params.get("safra")
        if safra_id:
            qs = qs.filter(safra_id=safra_id)

        plano_id = self.request.query_params.get("plano_operacional") or self.request.query_params.get("plano")
        if plano_id:
            qs = qs.filter(plano_operacional_id=plano_id)

        # Filtros de classificação e ciclo de vida
        tipo = self.request.query_params.get("tipo")
        if tipo:
            qs = qs.filter(tipo=tipo)

        prioridade = self.request.query_params.get("prioridade")
        if prioridade:
            qs = qs.filter(prioridade=prioridade)

        st = self.request.query_params.get("status") or self.request.query_params.get("situacao")
        if st:
            qs = qs.filter(status=st)

        origem = self.request.query_params.get("origem")
        if origem:
            qs = qs.filter(origem=origem)

        aproveitada = self.request.query_params.get("aproveitada")
        if aproveitada is not None:
            if aproveitada.lower() in ["true", "1"]:
                qs = qs.filter(aproveitada=True)
            elif aproveitada.lower() in ["false", "0"]:
                qs = qs.filter(aproveitada=False)

        # Filtro de janelas vencidas
        vencida = self.request.query_params.get("vencida")
        if vencida is not None:
            agora = timezone.now()
            if vencida.lower() in ["true", "1"]:
                qs = qs.filter(fim_previsto__lt=agora, status__in=["DETECTADA", "RECONHECIDA"])
            elif vencida.lower() in ["false", "0"]:
                qs = qs.filter(Q(fim_previsto__gte=agora) | Q(status__in=["RESOLVIDA", "DESCARTADA"]))

        data_inicio = self.request.query_params.get("data_inicio")
        if data_inicio:
            qs = qs.filter(inicio_previsto__gte=data_inicio)

        data_fim = self.request.query_params.get("data_fim")
        if data_fim:
            qs = qs.filter(fim_previsto__lte=data_fim)

        search = self.request.query_params.get("search")
        if search:
            qs = qs.filter(
                Q(titulo__icontains=search) |
                Q(descricao__icontains=search) |
                Q(motivo__icontains=search) |
                Q(justificativa__icontains=search) |
                Q(pivo__codigo__icontains=search) |
                Q(pivo__nome__icontains=search) |
                Q(fazenda__nome__icontains=search) |
                Q(cultura__descricao__icontains=search) |
                Q(safra__nome__icontains=search)
            )

        ordering = self.request.query_params.get("ordering")
        if ordering:
            qs = qs.order_by(ordering)

        return qs

    def perform_create(self, serializer):
        user = self.request.user if self.request.user.is_authenticated else None
        instance = serializer.save(autor=user)
        estado_novo = capturar_estado_instancia(instance)
        entidade_nome = obter_identificador_entidade(instance)
        alteracoes_criacao = [
            {"campo": k, "rotulo": get_field_label(k), "de": "—", "para": v}
            for k, v in estado_novo.items()
            if v not in (None, "", [], {})
        ]
        registrar_log(
            tabela="JanelaOportunidade",
            entidade_id=str(instance.id),
            acao="CREATE",
            request=self.request,
            usuario=user,
            entidade_nome=entidade_nome,
            alteracoes=alteracoes_criacao,
            dados_novos=estado_novo,
            detalhes_extras={
                "titulo": instance.titulo,
                "tipo": instance.tipo,
                "prioridade": instance.prioridade,
                "status": instance.status,
                "inicio_previsto": instance.inicio_previsto.isoformat() if instance.inicio_previsto else "",
                "fim_previsto": instance.fim_previsto.isoformat() if instance.fim_previsto else "",
                "fazenda": instance.fazenda.nome if instance.fazenda else "",
                "pivo": instance.pivo.codigo if instance.pivo else "",
            },
        )

    def perform_update(self, serializer):
        user = self.request.user if self.request.user.is_authenticated else None
        instance_before = self.get_object()
        old_status = instance_before.status
        estado_anterior = capturar_estado_instancia(instance_before)
        instance = serializer.save()
        instance.refresh_from_db()
        estado_novo = capturar_estado_instancia(instance)
        entidade_nome = obter_identificador_entidade(instance)
        alteracoes = calcular_alteracoes(estado_anterior, estado_novo, instance=instance)

        registrar_log(
            tabela="JanelaOportunidade",
            entidade_id=str(instance.id),
            acao="UPDATE",
            request=self.request,
            usuario=user,
            entidade_nome=entidade_nome,
            alteracoes=alteracoes,
            dados_anteriores=estado_anterior,
            dados_novos=estado_novo,
            detalhes_extras={
                "titulo": instance.titulo,
                "antigo_status": old_status,
                "novo_status": instance.status,
                "prioridade": instance.prioridade,
            },
        )

    def perform_destroy(self, instance):
        if instance.status == "RESOLVIDA":
            raise serializers.ValidationError({
                "detail": "Oportunidades já resolvidas não podem ser excluídas para preservar o histórico operacional. Descarte a oportunidade caso necessário."
            })
        user = self.request.user if self.request.user.is_authenticated else None
        estado_anterior = capturar_estado_instancia(instance)
        entidade_nome = obter_identificador_entidade(instance)
        entidade_id = str(instance.id)
        titulo = instance.titulo
        status_inst = instance.status
        motivo = instance.motivo
        instance.delete()
        registrar_log(
            tabela="JanelaOportunidade",
            entidade_id=entidade_id,
            acao="DELETE",
            request=self.request,
            usuario=user,
            entidade_nome=entidade_nome,
            dados_anteriores=estado_anterior,
            detalhes_extras={
                "titulo": titulo,
                "status": status_inst,
                "motivo": motivo,
            },
        )

    @action(detail=True, methods=["post"], url_path="reconhecer")
    def reconhecer(self, request, pk=None):
        """Transiciona oportunidade para RECONHECIDA pela equipe de campo."""
        janela = self.get_object()
        janela = executar_transicao_oportunidade(janela, "RECONHECIDA", user=request.user)
        return Response(JanelaOportunidadeSerializer(janela).data)

    @action(detail=True, methods=["post"], url_path="resolver")
    def resolver(self, request, pk=None):
        """Marca oportunidade como RESOLVIDA / aproveitada."""
        janela = self.get_object()
        justificativa = request.data.get("justificativa", "")
        janela = executar_transicao_oportunidade(janela, "RESOLVIDA", user=request.user, justificativa=justificativa)
        return Response(JanelaOportunidadeSerializer(janela).data)

    @action(detail=True, methods=["post"], url_path="descartar")
    def descartar(self, request, pk=None):
        """Marca oportunidade como DESCARTADA mediante justificativa obrigatória."""
        janela = self.get_object()
        justificativa = request.data.get("justificativa") or request.data.get("motivo_descarte", "")
        janela = executar_transicao_oportunidade(janela, "DESCARTADA", user=request.user, justificativa=justificativa)
        return Response(JanelaOportunidadeSerializer(janela).data)

    @action(detail=False, methods=["post"], url_path="avaliar-regras")
    def avaliar_regras(self, request):
        """Executa regras automáticas para geração/atualização de oportunidades sem duplicidade."""
        fazenda_id = request.data.get("fazenda") or request.query_params.get("fazenda")
        fazenda = None
        if fazenda_id:
            fazenda = Fazenda.objects.filter(id=fazenda_id).first()
        res = avaliar_regras_oportunidades(fazenda=fazenda, user=request.user)
        return Response(res, status=status.HTTP_200_OK)

    @action(detail=False, methods=["get"], url_path="indicadores")
    def indicadores(self, request):
        """Métricas e contadores consolidados de oportunidades."""
        qs = self.get_queryset()
        agora = timezone.now()
        total = qs.count()
        detectadas = qs.filter(status="DETECTADA").count()
        reconhecidas = qs.filter(status="RECONHECIDA").count()
        resolvidas = qs.filter(status="RESOLVIDA").count()
        descartadas = qs.filter(status="DESCARTADA").count()
        ativas = detectadas + reconhecidas
        vencidas = qs.filter(fim_previsto__lt=agora, status__in=["DETECTADA", "RECONHECIDA"]).count()

        por_prioridade = {
            "CRITICA": qs.filter(prioridade="CRITICA").count(),
            "ALTA": qs.filter(prioridade="ALTA").count(),
            "MEDIA": qs.filter(prioridade="MEDIA").count(),
            "BAIXA": qs.filter(prioridade="BAIXA").count(),
        }

        por_tipo = {}
        for t, _ in TipoOportunidade.choices:
            por_tipo[t] = qs.filter(tipo=t).count()

        return Response({
            "total": total,
            "ativas": ativas,
            "detectadas": detectadas,
            "reconhecidas": reconhecidas,
            "resolvidas": resolvidas,
            "descartadas": descartadas,
            "vencidas": vencidas,
            "por_prioridade": por_prioridade,
            "por_tipo": por_tipo,
        })

    @action(detail=True, methods=["get"], url_path="historico-auditoria")
    def historico_auditoria(self, request, pk=None):
        """Retorna histórico de auditoria associado à oportunidade."""
        janela = self.get_object()
        logs = AuditLog.objects.filter(tabela="JanelaOportunidade", entidade_id=str(janela.id)).order_by("-criado_em")
        data = [
            {
                "id": str(log.id),
                "acao": log.acao,
                "detalhes": log.detalhes,
                "usuario": log.usuario.username if log.usuario else "Sistema",
                "criado_em": log.criado_em.isoformat(),
            }
            for log in logs
        ]
        return Response({"results": data, "total": len(data)})


class GrupoProdutoViewSet(AuditedModelViewSetMixin, viewsets.ModelViewSet):
    """Cadastro, consulta e manutenção de Grupos de Produto."""

    queryset = GrupoProduto.objects.annotate(produtos_count_agg=Count("produtos")).all()
    serializer_class = GrupoProdutoSerializer
    audit_tabela_nome = "GrupoProduto"
    permission_module = "grupos_produto"

    def get_permissions(self):
        if self.action in ["list", "retrieve"]:
            return [IsAuthenticated()]
        return [IsAdminOrManager()]

    def get_queryset(self):
        qs = super().get_queryset()
        search = (self.request.query_params.get("search") or "").strip()
        if search:
            qs = qs.filter(
                Q(codigo__icontains=search)
                | Q(descricao__icontains=search)
                | Q(id_externo__icontains=search)
            )
        ativo = self.request.query_params.get("ativo")
        if ativo is not None:
            if ativo.lower() in ["true", "1"]:
                qs = qs.filter(ativo=True)
            elif ativo.lower() in ["false", "0"]:
                qs = qs.filter(ativo=False)
        return qs

    def destroy(self, request, *args, **kwargs):
        from django.db.models import ProtectedError

        try:
            return super().destroy(request, *args, **kwargs)
        except ProtectedError:
            instance = self.get_object()
            qtd_produtos = instance.produtos.count()
            return Response(
                {
                    "detail": (
                        f"Não é possível excluir o grupo de produto '{instance.codigo} - {instance.descricao}' "
                        f"porque ele possui {qtd_produtos} produto(s) vinculado(s)."
                    )
                },
                status=status.HTTP_400_BAD_REQUEST,
            )


class ProdutoViewSet(AuditedModelViewSetMixin, viewsets.ModelViewSet):
    """Cadastro, consulta e manutenção de Produtos vinculados a Grupos de Produto."""

    queryset = Produto.objects.select_related("grupo_produto").all()
    serializer_class = ProdutoSerializer
    audit_tabela_nome = "Produto"
    permission_module = "produtos"

    def get_permissions(self):
        if self.action in ["list", "retrieve"]:
            return [IsAuthenticated()]
        return [IsAdminOrManager()]

    def get_queryset(self):
        qs = super().get_queryset()
        grupo_param = (self.request.query_params.get("grupo_produto") or "").strip()
        if grupo_param:
            grupo_ids = [g.strip() for g in grupo_param.split(",") if g.strip()]
            if len(grupo_ids) == 1:
                qs = qs.filter(grupo_produto_id=grupo_ids[0])
            elif grupo_ids:
                qs = qs.filter(grupo_produto_id__in=grupo_ids)

        search = (self.request.query_params.get("search") or "").strip()
        if search:
            qs = qs.filter(
                Q(codigo__icontains=search)
                | Q(descricao__icontains=search)
                | Q(id_externo__icontains=search)
                | Q(grupo_produto__codigo__icontains=search)
                | Q(grupo_produto__descricao__icontains=search)
            )
        ativo = self.request.query_params.get("ativo")
        if ativo is not None:
            if ativo.lower() in ["true", "1"]:
                qs = qs.filter(ativo=True)
            elif ativo.lower() in ["false", "0"]:
                qs = qs.filter(ativo=False)
        return qs

    def destroy(self, request, *args, **kwargs):
        from django.db.models import ProtectedError

        try:
            return super().destroy(request, *args, **kwargs)
        except ProtectedError:
            instance = self.get_object()
            return Response(
                {
                    "detail": (
                        f"Não é possível excluir o produto '{instance.codigo} - {instance.descricao}' "
                        "porque ele possui registros vinculados."
                    )
                },
                status=status.HTTP_400_BAD_REQUEST,
            )


class OperacaoViewSet(AuditedModelViewSetMixin, viewsets.ModelViewSet):
    """Cadastro, consulta e manutenção de Operações Agrícolas."""

    queryset = Operacao.objects.all()
    serializer_class = OperacaoSerializer
    audit_tabela_nome = "Operacao"
    permission_module = "operacoes"

    def get_permissions(self):
        if self.action in ["list", "retrieve"]:
            return [IsAuthenticated()]
        return [IsAdminOrManager()]

    def get_queryset(self):
        qs = super().get_queryset()
        tipo_param = (self.request.query_params.get("tipo") or "").strip().upper()
        if tipo_param:
            tipos = [t.strip() for t in tipo_param.split(",") if t.strip()]
            if len(tipos) == 1:
                qs = qs.filter(tipo=tipos[0])
            elif tipos:
                qs = qs.filter(tipo__in=tipos)

        search = (self.request.query_params.get("search") or "").strip()
        if search:
            qs = qs.filter(
                Q(codigo__icontains=search)
                | Q(descricao__icontains=search)
                | Q(id_externo__icontains=search)
            )
        ativo = self.request.query_params.get("ativo")
        if ativo is not None:
            if ativo.lower() in ["true", "1"]:
                qs = qs.filter(ativo=True)
            elif ativo.lower() in ["false", "0"]:
                qs = qs.filter(ativo=False)
        return qs

    def destroy(self, request, *args, **kwargs):
        from django.db.models import ProtectedError

        try:
            return super().destroy(request, *args, **kwargs)
        except ProtectedError:
            instance = self.get_object()
            return Response(
                {
                    "detail": (
                        f"Não é possível excluir a operação '{instance.codigo} - {instance.descricao}' "
                        "porque ela possui registros vinculados."
                    )
                },
                status=status.HTTP_400_BAD_REQUEST,
            )


@extend_schema(responses={200: serializers.DictField()})
@api_view(["GET"])
@permission_classes([IsAuthenticated])
def cockpit_resumo(request):
    """Endpoint consolidado de indicadores operacionais (requer autenticação)."""
    pivos = Pivo.objects.filter(ativo=True)
    total_pivos = pivos.count()
    irrigando = pivos.filter(status_operacional__in=["IRRIGANDO", "FERTIRRIGANDO"]).count()
    parados = pivos.filter(status_operacional="PARADO").count()
    falhas = pivos.filter(status_operacional="FALHA").count()
    manutencao = pivos.filter(status_operacional="MANUTENCAO").count()
    
    area_total_ha = sum(float(p.area_irrigada_ha) for p in pivos)
    
    alertas_criticos = Alerta.objects.filter(resolvido_em__isnull=True, severidade="CRITICO").count()
    alertas_atencao = Alerta.objects.filter(resolvido_em__isnull=True, severidade="ATENCAO").count()
    
    janelas_ativas = JanelaOportunidade.objects.filter(aproveitada=False).count()
    
    return Response({
        "timestamp": timezone.now().isoformat(),
        "indicadores": {
            "total_pivos": total_pivos,
            "irrigando_count": irrigando,
            "parados_count": parados,
            "falhas_count": falhas,
            "manutencao_count": manutencao,
            "area_total_ha": round(area_total_ha, 2),
            "taxa_operacao_pct": round((irrigando / total_pivos * 100), 1) if total_pivos > 0 else 0,
            "alertas_criticos": alertas_criticos,
            "alertas_atencao": alertas_atencao,
            "janelas_ativas": janelas_ativas,
        }
    })
