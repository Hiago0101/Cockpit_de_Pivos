import re
from decimal import Decimal
from rest_framework import serializers
from drf_spectacular.utils import extend_schema_field
from apps.pivots.models import PivoTalhao, Talhao, Pivo, Fazenda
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
    GrupoProduto,
    Produto,
    Operacao,
    TipoOperacao,
)
from .services import validar_transicao_status, validar_sobreposicao_plano

class CulturaSerializer(serializers.ModelSerializer):
    fazenda_nome = serializers.ReadOnlyField(source="fazenda.nome")
    fazenda_filial = serializers.ReadOnlyField(source="fazenda.filial")
    da_ocupacao = serializers.ReadOnlyField(source="descricao_abreviada")
    de_ocupacao = serializers.ReadOnlyField(source="descricao")


    class Meta:
        model = Cultura
        fields = [
            "id",
            "descricao_abreviada",
            "descricao",

            "id_externo",
            "cor",
            "imagem",
            "dias_ciclo",
            "da_ocupacao",
            "de_ocupacao",
            "fazenda",
            "fazenda_nome",
            "fazenda_filial",
            "criado_em",
            "atualizado_em",
        ]
        extra_kwargs = {
            "descricao_abreviada": {"required": False, "allow_blank": True},
            "cor": {"required": False, "allow_blank": True},
            "imagem": {"required": False, "allow_blank": True},
            "dias_ciclo": {"required": False, "allow_null": True},
            "fazenda": {"required": False, "allow_null": True},
            "id_externo": {"required": False, "allow_blank": True},
        }

    def validate(self, attrs):
        # 1. Descrição completa da cultura obrigatória
        descricao = attrs.get("descricao")
        if descricao:
            descricao = descricao.strip().upper()
        elif self.instance:
            descricao = self.instance.descricao

        if not descricao:
            raise serializers.ValidationError({
                "descricao": "A descrição completa da cultura é obrigatória."
            })

        attrs["descricao"] = descricao

        # 2. Descrição abreviada (DA_OCUPACAO)
        if "descricao_abreviada" in attrs and attrs["descricao_abreviada"]:
            attrs["descricao_abreviada"] = attrs["descricao_abreviada"].strip().upper()

        # 3. Validar duplicidade de descrição (Cultura é global/corporativa)
        qs = Cultura.objects.filter(descricao__iexact=descricao)
        if self.instance:
            qs = qs.exclude(id=self.instance.id)
        if qs.exists():
            raise serializers.ValidationError({
                "descricao": f"Já existe uma cultura cadastrada com a descrição '{descricao}'."
            })

        # 4. ID Externo (Opcional, porém estritamente único quando informado)
        id_externo = attrs.get("id_externo")
        if id_externo is not None:
            id_externo = str(id_externo).strip()
            attrs["id_externo"] = id_externo
            if id_externo:
                qs_ext = Cultura.objects.filter(id_externo__iexact=id_externo)
                if self.instance:
                    qs_ext = qs_ext.exclude(id=self.instance.id)
                if qs_ext.exists():
                    conflito = qs_ext.first()
                    raise serializers.ValidationError({
                        "id_externo": f"Já existe uma cultura cadastrada com o ID Externo '{id_externo}' ({conflito.descricao})."
                    })

        return attrs

class VariedadeSerializer(serializers.ModelSerializer):
    cultura_descricao = serializers.ReadOnlyField(source="cultura.descricao")
    cultura_nome = serializers.ReadOnlyField(source="cultura.descricao")
    cultura_cor = serializers.ReadOnlyField(source="cultura.cor")


    class Meta:
        model = Variedade
        fields = [
            "id",
            "descricao",

            "id_externo",
            "cultura",
            "cultura_descricao",
            "cultura_nome",
            "cultura_cor",
            "dias_ciclo",
            "ativo",
            "criado_em",
            "atualizado_em",
        ]
        extra_kwargs = {
            "id_externo": {"required": False, "allow_blank": True},
            "dias_ciclo": {"required": False, "allow_null": True},
            "ativo": {"required": False},
        }

    def validate_descricao(self, value):
        clean = (value or "").strip().upper()
        if not clean:
            raise serializers.ValidationError("A descrição da variedade é obrigatória.")
        return clean

class SafraSerializer(serializers.ModelSerializer):
    fazenda_nome = serializers.ReadOnlyField(source="fazenda.nome")
    empresa_nome = serializers.ReadOnlyField(source="empresa.nome")
    planos_count = serializers.IntegerField(source="planos.count", read_only=True)
    area_total_planejada_ha = serializers.SerializerMethodField()

    id_externo = serializers.CharField(required=False, allow_blank=True, default="")

    descricao = serializers.CharField(required=False, allow_blank=True, default="")
    data_inicio = serializers.DateField(required=False, allow_null=True)
    data_fim = serializers.DateField(required=False, allow_null=True)
    status = serializers.CharField(required=False, default="EM_ANDAMENTO")
    observacoes = serializers.CharField(required=False, allow_blank=True, default="")
    fazenda = serializers.PrimaryKeyRelatedField(
        queryset=Safra._meta.get_field("fazenda").related_model.objects.all(),
        required=False,
        allow_null=True,
    )

    class Meta:
        model = Safra
        fields = [
            "id",

            "id_externo",
            "nome",
            "descricao",
            "data_inicio",
            "data_fim",
            "status",
            "ativa",
            "observacoes",
            "fazenda",
            "fazenda_nome",
            "empresa",
            "empresa_nome",
            "planos_count",
            "area_total_planejada_ha",
            "criado_em",
            "atualizado_em",
        ]

    @extend_schema_field(serializers.FloatField)
    def get_area_total_planejada_ha(self, obj):
        total = sum(p.area_planejada_ha for p in obj.planos.all())
        return float(total)

    def validate_nome(self, value):
        clean = (value or "").strip()
        # Se informado com 4 dígitos AAAA/AAAA (ex: 2025/2026), normaliza para o padrão 25/26
        match_4 = re.match(r"^(\d{4})/(\d{4})$", clean)
        if match_4:
            clean = f"{match_4.group(1)[-2:]}/{match_4.group(2)[-2:]}"

        # Validação do padrão AA/AA (ex: 25/26, 26/27)
        match_2 = re.match(r"^(\d{2})/(\d{2})$", clean)
        if not match_2:
            raise serializers.ValidationError(
                "A safra deve seguir o padrão AA/AA (ex: 25/26, 26/27)."
            )

        qs = Safra.objects.filter(nome=clean)
        if self.instance:
            qs = qs.exclude(pk=self.instance.pk)
        if qs.exists():
            raise serializers.ValidationError(f"A safra '{clean}' já está cadastrada no sistema.")
        return clean

    def validate_id_externo(self, value):
        clean = (value or "").strip()
        if clean:
            qs = Safra.objects.filter(id_externo=clean)
            if self.instance:
                qs = qs.exclude(pk=self.instance.pk)
            if qs.exists():
                raise serializers.ValidationError(f"O ID Externo '{clean}' já está cadastrado em outra safra.")
        return clean

    def validate(self, attrs):
        data_inicio = attrs.get("data_inicio") or (self.instance.data_inicio if self.instance else None)
        data_fim = attrs.get("data_fim") or (self.instance.data_fim if self.instance else None)
        if data_inicio and data_fim and data_fim < data_inicio:
            raise serializers.ValidationError({
                "data_fim": "A data de término prevista não pode anteceder a data de início da safra."
            })
        return attrs

class CicloSerializer(serializers.ModelSerializer):
    planos_count = serializers.IntegerField(source="planos.count", read_only=True)

    class Meta:
        model = Ciclo
        fields = [
            "id",
            "descricao",
            "cor",
            "ativo",
            "planos_count",
            "criado_em",
            "atualizado_em",
        ]
        extra_kwargs = {
            "cor": {"required": False, "allow_blank": True},
        }

    def validate_descricao(self, value):
        clean = (value or "").strip().upper()
        if not clean:
            raise serializers.ValidationError("A descrição do ciclo é obrigatória.")
        qs = Ciclo.objects.filter(descricao__iexact=clean)
        if self.instance:
            qs = qs.exclude(pk=self.instance.pk)
        if qs.exists():
            raise serializers.ValidationError(f"Já existe um ciclo com a descrição '{clean}'.")
        return clean

class ParceiroSerializer(serializers.ModelSerializer):
    class Meta:
        model = Parceiro
        fields = [
            "id",
            "nome",
            "cpf_cnpj",
            "id_externo",
            "cor",
            "descricao",
            "logo",
            "ativo",
            "criado_em",
            "atualizado_em",
        ]
        extra_kwargs = {
            "cpf_cnpj": {"required": False, "allow_blank": True},
            "id_externo": {"required": False, "allow_blank": True},
            "cor": {"required": False, "allow_blank": True},
            "descricao": {"required": False, "allow_blank": True},
            "logo": {"required": False, "allow_blank": True, "allow_null": True},
            "ativo": {"required": False},
        }

    def validate_nome(self, value):
        clean = (value or "").strip()
        if not clean:
            raise serializers.ValidationError("O nome do parceiro é obrigatório.")
        return clean

class PlanoOperacionalSerializer(serializers.ModelSerializer):
    ciclo = serializers.PrimaryKeyRelatedField(
        queryset=Ciclo.objects.all(),
        required=False,
        allow_null=True
    )
    ciclo_descricao = serializers.ReadOnlyField(source="ciclo.descricao")
    ciclo_cor = serializers.ReadOnlyField(source="ciclo.cor")
    safra_nome = serializers.ReadOnlyField(source="safra.nome")
    safra_data_inicio = serializers.ReadOnlyField(source="safra.data_inicio")
    safra_data_fim = serializers.ReadOnlyField(source="safra.data_fim")
    cultura_nome = serializers.ReadOnlyField(source="cultura.nome")
    cultura_cor = serializers.ReadOnlyField(source="cultura.cor")
    cultura_imagem = serializers.ReadOnlyField(source="cultura.imagem")
    variedade = serializers.PrimaryKeyRelatedField(
        queryset=Variedade.objects.all(),
        required=False,
        allow_null=True
    )
    variedade_descricao = serializers.ReadOnlyField(source="variedade.descricao")
    variedade_nome = serializers.ReadOnlyField(source="variedade.descricao")
    parceiro = serializers.PrimaryKeyRelatedField(
        queryset=Parceiro.objects.all(),
        required=False,
        allow_null=True
    )
    parceiro_nome = serializers.ReadOnlyField(source="parceiro.nome")
    parceiro_logo = serializers.ReadOnlyField(source="parceiro.logo")
    parceiro_cor = serializers.ReadOnlyField(source="parceiro.cor")
    fazenda_nome = serializers.ReadOnlyField(source="fazenda.nome")
    pivo_talhao = serializers.PrimaryKeyRelatedField(
        queryset=PivoTalhao.objects.all(),
        required=False,
        allow_null=True
    )
    pivo_talhao_codigo = serializers.ReadOnlyField(source="pivo_talhao.codigo")
    pivo_talhao_nome = serializers.SerializerMethodField()
    pivo_talhao_area_ha = serializers.ReadOnlyField(source="pivo_talhao.area_ha")
    talhao_codigo = serializers.SerializerMethodField()
    talhao_nome = serializers.SerializerMethodField()
    talhao_area_ha = serializers.SerializerMethodField()
    talhao_fisico_codigo = serializers.SerializerMethodField()
    talhao_fisico_area_ha = serializers.SerializerMethodField()
    pivo_codigo = serializers.ReadOnlyField(source="pivo.codigo")
    pivo_nome = serializers.ReadOnlyField(source="pivo.nome")
    pivo_area_irrigada_ha = serializers.ReadOnlyField(source="pivo.area_irrigada_ha")
    status_display = serializers.CharField(source="get_status_display", read_only=True)
    autorizado_por_nome = serializers.SerializerMethodField()

    class Meta:
        model = PlanoOperacional
        fields = [
            "id",
            "id_externo",
            "codigo_talhao_externo",
            "geojson_snapshot",
            "ciclo",
            "ciclo_descricao",
            "ciclo_cor",
            "safra",
            "safra_nome",
            "safra_data_inicio",
            "safra_data_fim",
            "cultura",
            "cultura_nome",
            "cultura_cor",
            "cultura_imagem",
            "variedade",
            "variedade_descricao",
            "variedade_nome",
            "parceiro",
            "parceiro_nome",
            "parceiro_logo",
            "parceiro_cor",
            "fazenda",
            "fazenda_nome",
            "pivo_talhao",
            "pivo_talhao_codigo",
            "pivo_talhao_nome",
            "pivo_talhao_area_ha",
            "talhao",
            "talhao_codigo",
            "talhao_nome",
            "talhao_area_ha",
            "talhao_fisico_codigo",
            "talhao_fisico_area_ha",
            "pivo",
            "pivo_codigo",
            "pivo_nome",
            "pivo_area_irrigada_ha",
            "data_plantio",
            "data_colheita_prevista",
            "data_plantio_real",
            "data_colheita_real",
            "area_planejada_ha",
            "lamina_total_planejada_mm",
            "lamina_acumulada_realizada_mm",
            "status",
            "status_display",
            "permite_sobreposicao",
            "justificativa_sobreposicao",
            "autorizado_por",
            "autorizado_por_nome",
            "observacoes",
            "criado_em",
            "atualizado_em",
        ]
        extra_kwargs = {
            "ciclo": {"required": False, "allow_null": True},
            "safra": {"required": False, "allow_null": True},
            "cultura": {"required": False, "allow_null": True},
            "pivo_talhao": {"required": False, "allow_null": True},
            "talhao": {"required": False, "allow_null": True},
            "data_colheita_prevista": {"required": False, "allow_null": True},
            "data_plantio_real": {"required": False, "allow_null": True},
            "data_colheita_real": {"required": False, "allow_null": True},
            "permite_sobreposicao": {"required": False},
            "justificativa_sobreposicao": {"required": False, "allow_blank": True},
            "autorizado_por": {"read_only": True},
        }

    def to_internal_value(self, data):
        data = data.copy() if hasattr(data, "copy") else dict(data)
        
        # Converte strings vazias para None nos campos de relacionamento
        for rel_field in ["talhao", "pivo_talhao", "pivo", "fazenda"]:
            if rel_field in data and not data[rel_field]:
                data[rel_field] = None

        talhao_val = data.get("talhao")
        pivo_talhao_val = data.get("pivo_talhao")

        # 1. Determina se algum dos campos aponta para um PivoTalhao
        target_pt = None
        if pivo_talhao_val:
            target_pt = PivoTalhao.objects.filter(pk=pivo_talhao_val).first()
        elif talhao_val:
            target_pt = PivoTalhao.objects.filter(pk=talhao_val).first()

        if target_pt:
            data["pivo_talhao"] = str(target_pt.id)
            talhao_fisico_id = str(target_pt.pivo_fisico_id) if target_pt.pivo_fisico_id else None
            # Se talhao não foi informado, foi enviado com o PK do PivoTalhao,
            # ou não existe em Talhao físico, associa ao talhão físico correto (pivo_fisico)
            if not talhao_val or str(talhao_val) == str(target_pt.id) or not Talhao.objects.filter(pk=talhao_val).exists():
                data["talhao"] = talhao_fisico_id
            
            # Se fazenda não foi informada, deduz da fazenda do PivoTalhao
            if not data.get("fazenda") and target_pt.fazenda_id:
                data["fazenda"] = str(target_pt.fazenda_id)
        elif talhao_val and not Talhao.objects.filter(pk=talhao_val).exists():
            data["talhao"] = None

        return super().to_internal_value(data)

    @extend_schema_field(serializers.CharField)
    def get_talhao_codigo(self, obj):
        if obj.pivo_talhao:
            return obj.pivo_talhao.codigo
        return obj.talhao.codigo if obj.talhao else None

    @extend_schema_field(serializers.CharField)
    def get_talhao_nome(self, obj):
        if obj.pivo_talhao:
            return obj.pivo_talhao.descricao or obj.pivo_talhao.nome
        return (obj.talhao.descricao or obj.talhao.nome) if obj.talhao else None

    @extend_schema_field(serializers.FloatField)
    def get_talhao_area_ha(self, obj):
        if obj.pivo_talhao and obj.pivo_talhao.area_ha:
            return float(obj.pivo_talhao.area_ha)
        return float(obj.talhao.area_ha) if (obj.talhao and obj.talhao.area_ha) else None

    @extend_schema_field(serializers.CharField)
    def get_talhao_fisico_codigo(self, obj):
        tf = obj.talhao or (obj.pivo_talhao.pivo_fisico if obj.pivo_talhao else None)
        return tf.codigo if tf else None

    @extend_schema_field(serializers.FloatField)
    def get_talhao_fisico_area_ha(self, obj):
        tf = obj.talhao or (obj.pivo_talhao.pivo_fisico if obj.pivo_talhao else None)
        if not tf:
            return None
        area = tf.area_ha or tf.area_kml_ha
        return float(area) if area else None

    @extend_schema_field(serializers.CharField)
    def get_pivo_talhao_nome(self, obj):
        if obj.pivo_talhao:
            return obj.pivo_talhao.descricao or obj.pivo_talhao.nome
        return None

    @extend_schema_field(serializers.CharField)
    def get_autorizado_por_nome(self, obj):
        return obj.autorizado_por.get_full_name() or obj.autorizado_por.username if obj.autorizado_por else None

    def validate(self, attrs):
        data_plantio = attrs.get("data_plantio") if "data_plantio" in attrs else (self.instance.data_plantio if self.instance else None)
        data_colheita = attrs.get("data_colheita_prevista") if "data_colheita_prevista" in attrs else (self.instance.data_colheita_prevista if self.instance else None)
        data_plantio_real = attrs.get("data_plantio_real") if "data_plantio_real" in attrs else (self.instance.data_plantio_real if self.instance else None)
        data_colheita_real = attrs.get("data_colheita_real") if "data_colheita_real" in attrs else (self.instance.data_colheita_real if self.instance else None)

        if "area_planejada_ha" in attrs:
            area_ha = attrs["area_planejada_ha"]
        elif self.instance:
            area_ha = self.instance.area_planejada_ha
        else:
            area_ha = None

        # 1. Validação cronológica das datas previstas
        if data_plantio and data_colheita and data_colheita < data_plantio:
            raise serializers.ValidationError({
                "data_colheita_prevista": "A data de colheita prevista não pode ser anterior à data de plantio."
            })

        # 1.1. Validação cronológica das datas reais (quando ambas preenchidas)
        if data_plantio_real and data_colheita_real and data_colheita_real < data_plantio_real:
            raise serializers.ValidationError({
                "data_colheita_real": "A data real de colheita não pode ser anterior à data real de plantio."
            })

        safra = attrs.get("safra") if "safra" in attrs else (self.instance.safra if self.instance else None)

        # 2. Validação de período com relação à Safra (quando a safra possuir datas definidas)
        if safra and data_plantio and data_colheita and safra.data_inicio and safra.data_fim:
            if data_plantio < safra.data_inicio or data_colheita > safra.data_fim:
                raise serializers.ValidationError({
                    "data_plantio": f"O período planejado ({data_plantio} a {data_colheita}) deve estar contido no intervalo da safra selecionada ({safra.data_inicio} a {safra.data_fim})."
                })

        # 3. Validação de área positiva
        if area_ha is not None and Decimal(str(area_ha)) <= Decimal("0.00"):
            raise serializers.ValidationError({
                "area_planejada_ha": "A área planejada deve ser maior que zero hectares."
            })

        # 4. Consistência e integridade de Fazenda e obrigatoriedade de Talhão Lógico (PivoTalhao)
        fazenda = attrs.get("fazenda") if "fazenda" in attrs else (self.instance.fazenda if self.instance else None)
        pivo_talhao = attrs.get("pivo_talhao") if "pivo_talhao" in attrs else (self.instance.pivo_talhao if self.instance else None)
        talhao = attrs.get("talhao") if "talhao" in attrs else (self.instance.talhao if self.instance else None)
        pivo = attrs.get("pivo") if "pivo" in attrs else (self.instance.pivo if self.instance else None)

        if self.instance is None and not pivo_talhao:
            raise serializers.ValidationError({
                "pivo_talhao": "É obrigatório vincular um Talhão (cadastro de Talhão) ao planejamento."
            })
        if self.instance is not None and "pivo_talhao" in attrs and not pivo_talhao:
            raise serializers.ValidationError({
                "pivo_talhao": "É obrigatório manter um Talhão (cadastro de Talhão) vinculado ao planejamento."
            })

        if pivo_talhao and not talhao and pivo_talhao.pivo_fisico:
            talhao = pivo_talhao.pivo_fisico
            attrs["talhao"] = talhao

        if not fazenda:
            if pivo_talhao:
                fazenda = pivo_talhao.fazenda
                attrs["fazenda"] = fazenda
            elif talhao:
                fazenda = talhao.fazenda
                attrs["fazenda"] = fazenda
            elif pivo:
                fazenda = pivo.fazenda
                attrs["fazenda"] = fazenda
            elif safra and safra.fazenda:
                fazenda = safra.fazenda
                attrs["fazenda"] = fazenda

        # 4.1. Compatibilidade entre Safra e Fazenda / Empresa
        if safra and fazenda:
            if safra.fazenda_id and safra.fazenda_id != fazenda.id:
                raise serializers.ValidationError({
                    "safra": f"A safra '{safra.nome}' é restrita à fazenda '{safra.fazenda.nome}' e não pode ser vinculada à fazenda '{fazenda.nome}'."
                })
            elif not safra.fazenda_id and safra.empresa_id:
                if fazenda.empresa_id and fazenda.empresa_id != safra.empresa_id:
                    raise serializers.ValidationError({
                        "safra": f"A safra corporativa '{safra.nome}' pertence à empresa '{safra.empresa.nome}' e não pode ser vinculada à fazenda '{fazenda.nome}', vinculada a outra empresa."
                    })

        if fazenda and pivo_talhao and pivo_talhao.fazenda_id != fazenda.id:
            raise serializers.ValidationError({
                "pivo_talhao": "O pivô talhão selecionado não pertence à fazenda informada."
            })

        if fazenda and talhao and talhao.fazenda_id != fazenda.id:
            raise serializers.ValidationError({
                "talhao": "O talhão selecionado não pertence à fazenda informada."
            })

        if fazenda and pivo and pivo.fazenda_id != fazenda.id:
            raise serializers.ValidationError({
                "pivo": "O pivô central selecionado não pertence à fazenda informada."
            })

        if talhao and pivo and talhao.fazenda_id != pivo.fazenda_id:
            raise serializers.ValidationError({
                "talhao": "O pivô e o talhão associados devem pertencer à mesma fazenda."
            })

        # 5. Validação de vigência temporal do Talhão Físico / Subdivisão na data de plantio
        status_alvo = attrs.get("status") if "status" in attrs else (self.instance.status if self.instance else "PLANEJADO")
        if status_alvo != "CANCELADO" and data_plantio:
            checar_vigencia = (
                self.instance is None
                or ("data_plantio" in attrs and attrs.get("data_plantio") != self.instance.data_plantio)
                or ("talhao" in attrs and attrs.get("talhao") != self.instance.talhao)
                or ("pivo_talhao" in attrs and attrs.get("pivo_talhao") != self.instance.pivo_talhao)
            )
            if checar_vigencia:
                from apps.pivots.vigencia import validar_vigencia_para_planejamento
                erros_vig = validar_vigencia_para_planejamento(talhao, pivo_talhao, data_plantio)
                if erros_vig:
                    raise serializers.ValidationError(erros_vig)

        # 6. Validação de transição de status usando serviço compartilhado
        user = self.context.get("request").user if self.context.get("request") else None
        if self.instance and "status" in attrs:
            novo = attrs["status"]
            validar_transicao_status(self.instance, novo, user=user)

        # 7. Identificação e validação de sobreposições na mesma unidade de área (Pivô ou Talhão)
        validar_sobreposicao_plano(attrs, instance=self.instance, user=user)

        return attrs

    def create(self, validated_data):
        if not validated_data.get("geojson_snapshot"):
            alvo = validated_data.get("pivo_talhao") or validated_data.get("talhao")
            data_ref = validated_data.get("data_plantio_real") or validated_data.get("data_plantio")
            if alvo is not None:
                from apps.pivots.vigencia import projetar_campos_na_data
                proj = projetar_campos_na_data(alvo, data_ref)
                if proj.get("geojson_geometria"):
                    validated_data["geojson_snapshot"] = proj["geojson_geometria"]
        return super().create(validated_data)

class RegistroIrrigacaoSerializer(serializers.ModelSerializer):
    pivo_codigo = serializers.ReadOnlyField(source="pivo.codigo")

    @extend_schema_field(serializers.CharField)
    def get_operador_nome(self, obj):
        return obj.operador.get_full_name() if obj.operador else ""

    operador_nome = serializers.SerializerMethodField()

    class Meta:
        model = RegistroIrrigacao
        fields = [
            "id",
            "client_op_id",
            "pivo",
            "pivo_codigo",
            "plano_operacional",
            "operador",
            "operador_nome",
            "inicio_em",
            "fim_em",
            "percentimetro",
            "lamina_aplicada_mm",
            "angulo_inicial_graus",
            "angulo_final_graus",
            "sentido",
            "hidrometro_inicial_m3",
            "hidrometro_final_m3",
            "consumo_kwh",
            "tarifa_aplicada",
            "origem",
            "observacoes",
            "criado_em",
            "atualizado_em",
        ]

class AlertaSerializer(serializers.ModelSerializer):
    pivo_codigo = serializers.ReadOnlyField(source="pivo.codigo")
    severidade_display = serializers.CharField(source="get_severidade_display", read_only=True)

    class Meta:
        model = Alerta
        fields = [
            "id",
            "pivo",
            "pivo_codigo",
            "tipo",
            "severidade",
            "severidade_display",
            "titulo",
            "mensagem",
            "gerado_em",
            "reconhecido_em",
            "reconhecido_por",
            "resolvido_em",
        ]

class JanelaOportunidadeSerializer(serializers.ModelSerializer):
    empresa_nome = serializers.ReadOnlyField(source="empresa.nome")
    fazenda_nome = serializers.ReadOnlyField(source="fazenda.nome")
    talhao_codigo = serializers.ReadOnlyField(source="talhao.codigo")
    talhao_nome = serializers.ReadOnlyField(source="talhao.nome")
    pivo_codigo = serializers.ReadOnlyField(source="pivo.codigo")
    pivo_nome = serializers.ReadOnlyField(source="pivo.nome")
    cultura_nome = serializers.ReadOnlyField(source="cultura.nome")
    safra_nome = serializers.ReadOnlyField(source="safra.nome")
    tipo_display = serializers.CharField(source="get_tipo_display", read_only=True)
    prioridade_display = serializers.CharField(source="get_prioridade_display", read_only=True)
    status_display = serializers.CharField(source="get_status_display", read_only=True)
    origem_display = serializers.CharField(source="get_origem_display", read_only=True)
    is_vencida = serializers.ReadOnlyField()
    autor_nome = serializers.ReadOnlyField(source="autor.username")
    reconhecido_por_nome = serializers.ReadOnlyField(source="reconhecido_por.username")
    resolvido_por_nome = serializers.ReadOnlyField(source="resolvido_por.username")
    descartado_por_nome = serializers.ReadOnlyField(source="descartado_por.username")

    class Meta:
        model = JanelaOportunidade
        fields = [
            "id",
            "titulo",
            "descricao",
            "tipo",
            "tipo_display",
            "prioridade",
            "prioridade_display",
            "status",
            "status_display",
            "origem",
            "origem_display",
            "inicio_previsto",
            "fim_previsto",
            "is_vencida",
            "empresa",
            "empresa_nome",
            "fazenda",
            "fazenda_nome",
            "talhao",
            "talhao_codigo",
            "talhao_nome",
            "pivo",
            "pivo_codigo",
            "pivo_nome",
            "cultura",
            "cultura_nome",
            "safra",
            "safra_nome",
            "plano_operacional",
            "justificativa",
            "motivo_descarte",
            "motivo",
            "tarifa_vigente",
            "economia_estimada_reais",
            "recomendacao",
            "aproveitada",
            "autor",
            "autor_nome",
            "reconhecido_por",
            "reconhecido_por_nome",
            "reconhecido_em",
            "resolvido_por",
            "resolvido_por_nome",
            "resolvido_em",
            "descartado_por",
            "descartado_por_nome",
            "descartado_em",
            "criado_em",
            "atualizado_em",
        ]
        read_only_fields = [
            "id",
            "reconhecido_por",
            "reconhecido_em",
            "resolvido_por",
            "resolvido_em",
            "descartado_por",
            "descartado_em",
            "criado_em",
            "atualizado_em",
        ]

    def validate(self, attrs):
        inicio = attrs.get("inicio_previsto") or (self.instance.inicio_previsto if self.instance else None)
        fim = attrs.get("fim_previsto") or (self.instance.fim_previsto if self.instance else None)
        if inicio and fim and fim < inicio:
            raise serializers.ValidationError({
                "fim_previsto": "A data/hora de término da janela não pode ser anterior ao início."
            })

        fazenda = attrs.get("fazenda") if "fazenda" in attrs else (self.instance.fazenda if self.instance else None)
        talhao = attrs.get("talhao") if "talhao" in attrs else (self.instance.talhao if self.instance else None)
        pivo = attrs.get("pivo") if "pivo" in attrs else (self.instance.pivo if self.instance else None)
        plano = attrs.get("plano_operacional") if "plano_operacional" in attrs else (self.instance.plano_operacional if self.instance else None)
        safra = attrs.get("safra") if "safra" in attrs else (self.instance.safra if self.instance else None)
        empresa = attrs.get("empresa") if "empresa" in attrs else (self.instance.empresa if self.instance else None)

        if not fazenda:
            if pivo:
                fazenda = pivo.fazenda
                attrs["fazenda"] = fazenda
            elif talhao:
                fazenda = talhao.fazenda
                attrs["fazenda"] = fazenda
            elif plano and plano.fazenda:
                fazenda = plano.fazenda
                attrs["fazenda"] = fazenda

        if fazenda:
            if pivo and pivo.fazenda_id != fazenda.id:
                raise serializers.ValidationError({
                    "pivo": f"O pivô '{pivo.codigo}' pertence à fazenda '{pivo.fazenda.nome}', incompatível com a fazenda vinculada."
                })
            if talhao and talhao.fazenda_id != fazenda.id:
                raise serializers.ValidationError({
                    "talhao": f"O talhão '{talhao.codigo}' pertence à fazenda '{talhao.fazenda.nome}', incompatível com a fazenda vinculada."
                })
            if plano and plano.fazenda_id and plano.fazenda_id != fazenda.id:
                raise serializers.ValidationError({
                    "plano_operacional": "O plano operacional selecionado pertence a outra fazenda."
                })
            if safra and safra.fazenda_id and safra.fazenda_id != fazenda.id:
                raise serializers.ValidationError({
                    "safra": "A safra selecionada é restrita a outra fazenda."
                })
            if empresa and fazenda.empresa_id and fazenda.empresa_id != empresa.id:
                raise serializers.ValidationError({
                    "empresa": "A fazenda selecionada não pertence à empresa informada."
                })

        return attrs


class GrupoProdutoSerializer(serializers.ModelSerializer):
    produtos_count = serializers.SerializerMethodField(read_only=True)

    class Meta:
        model = GrupoProduto
        fields = [
            "id",
            "codigo",
            "descricao",
            "id_externo",
            "ativo",
            "produtos_count",
            "criado_em",
            "atualizado_em",
        ]
        extra_kwargs = {
            "id_externo": {"required": False, "allow_blank": True},
            "ativo": {"required": False},
        }

    def get_produtos_count(self, obj):
        agg = getattr(obj, "produtos_count_agg", None)
        if agg is not None:
            return int(agg)
        return obj.produtos.count()

    def validate_codigo(self, value):
        clean = (value or "").strip().upper()
        if not clean:
            raise serializers.ValidationError("O código do grupo de produto é obrigatório.")
        qs = GrupoProduto.objects.filter(codigo__iexact=clean)
        if self.instance:
            qs = qs.exclude(pk=self.instance.pk)
        if qs.exists():
            raise serializers.ValidationError(
                f"Já existe um grupo de produto cadastrado com o código '{clean}'."
            )
        return clean

    def validate_descricao(self, value):
        clean = (value or "").strip().upper()
        if not clean:
            raise serializers.ValidationError("A descrição do grupo de produto é obrigatória.")
        return clean

    def validate_id_externo(self, value):
        clean = (value or "").strip()
        if clean:
            qs = GrupoProduto.objects.filter(id_externo__iexact=clean)
            if self.instance:
                qs = qs.exclude(pk=self.instance.pk)
            if qs.exists():
                conflito = qs.first()
                raise serializers.ValidationError(
                    f"Já existe um grupo de produto com o ID Externo '{clean}' ({conflito.codigo} - {conflito.descricao})."
                )
        return clean


class ProdutoSerializer(serializers.ModelSerializer):
    grupo_produto_codigo = serializers.ReadOnlyField(source="grupo_produto.codigo")
    grupo_produto_descricao = serializers.ReadOnlyField(source="grupo_produto.descricao")

    class Meta:
        model = Produto
        fields = [
            "id",
            "codigo",
            "descricao",
            "grupo_produto",
            "grupo_produto_codigo",
            "grupo_produto_descricao",
            "id_externo",
            "ativo",
            "criado_em",
            "atualizado_em",
        ]
        extra_kwargs = {
            "id_externo": {"required": False, "allow_blank": True},
            "ativo": {"required": False},
        }

    def validate_codigo(self, value):
        clean = (value or "").strip().upper()
        if not clean:
            raise serializers.ValidationError("O código do produto é obrigatório.")
        qs = Produto.objects.filter(codigo__iexact=clean)
        if self.instance:
            qs = qs.exclude(pk=self.instance.pk)
        if qs.exists():
            raise serializers.ValidationError(
                f"Já existe um produto cadastrado com o código '{clean}'."
            )
        return clean

    def validate_descricao(self, value):
        clean = (value or "").strip().upper()
        if not clean:
            raise serializers.ValidationError("A descrição do produto é obrigatória.")
        return clean

    def validate_id_externo(self, value):
        clean = (value or "").strip()
        if clean:
            qs = Produto.objects.filter(id_externo__iexact=clean)
            if self.instance:
                qs = qs.exclude(pk=self.instance.pk)
            if qs.exists():
                conflito = qs.first()
                raise serializers.ValidationError(
                    f"Já existe um produto com o ID Externo '{clean}' ({conflito.codigo} - {conflito.descricao})."
                )
        return clean


class OperacaoSerializer(serializers.ModelSerializer):
    tipo_display = serializers.ReadOnlyField(source="get_tipo_display")

    class Meta:
        model = Operacao
        fields = [
            "id",
            "codigo",
            "descricao",
            "tipo",
            "tipo_display",
            "id_externo",
            "ativo",
            "criado_em",
            "atualizado_em",
        ]
        extra_kwargs = {
            "id_externo": {"required": False, "allow_blank": True},
            "ativo": {"required": False},
        }

    def validate_codigo(self, value):
        clean = (value or "").strip().upper()
        if not clean:
            raise serializers.ValidationError("O código da operação é obrigatório.")
        qs = Operacao.objects.filter(codigo__iexact=clean)
        if self.instance:
            qs = qs.exclude(pk=self.instance.pk)
        if qs.exists():
            raise serializers.ValidationError(
                f"Já existe uma operação cadastrada com o código '{clean}'."
            )
        return clean

    def validate_descricao(self, value):
        clean = (value or "").strip().upper()
        if not clean:
            raise serializers.ValidationError("A descrição da operação é obrigatória.")
        return clean

    def validate_tipo(self, value):
        clean = (value or "").strip().upper().replace("-", "_").replace(" ", "_")
        if clean in ("MANUAL", "M"):
            return TipoOperacao.MANUAL
        if clean in ("MECANIZADO", "MECANIZADA", "MEC"):
            return TipoOperacao.MECANIZADO
        if clean in ("SEMI_MECANIZADA", "SEMI_MECANIZADO", "SEMIMECANIZADA", "SEMIMECANIZADO", "SM"):
            return TipoOperacao.SEMI_MECANIZADA
        raise serializers.ValidationError(
            "Tipo de operação inválido. Utilize: Manual, Mecanizado ou Semi-mecanizada."
        )

    def validate_id_externo(self, value):
        clean = (value or "").strip()
        if clean:
            qs = Operacao.objects.filter(id_externo__iexact=clean)
            if self.instance:
                qs = qs.exclude(pk=self.instance.pk)
            if qs.exists():
                conflito = qs.first()
                raise serializers.ValidationError(
                    f"Já existe uma operação com o ID Externo '{clean}' ({conflito.codigo} - {conflito.descricao})."
                )
        return clean

