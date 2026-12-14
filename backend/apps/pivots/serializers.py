from rest_framework import serializers
from .models import (
    CondicaoIrrigacao,
    Empresa,
    Fazenda,
    Pivo,
    PivoTalhao,
    PivoTalhaoVigencia,
    Talhao,
    TalhaoVigencia,
    TipoIrrigacao,
)
from .vigencia import (
    criar_nova_vigencia,
    garantir_vigencia_inicial,
    parse_date_opt,
    projetar_campos_na_data,
    sincronizar_vigencia_atual_com_pai,
    status_vigencia_obj,
)

class EmpresaSerializer(serializers.ModelSerializer):
    fazendas_count = serializers.IntegerField(source="fazendas.count", read_only=True)

    class Meta:
        model = Empresa
        fields = ["id", "nome", "cnpj", "ativo", "fazendas_count", "criado_em", "atualizado_em"]

class FazendaSerializer(serializers.ModelSerializer):
    empresa_nome = serializers.ReadOnlyField(source="empresa.nome")
    pivos_count = serializers.IntegerField(source="pivos.count", read_only=True)
    usuarios_ids = serializers.ListField(
        child=serializers.IntegerField(),
        required=False,
        write_only=False,
        help_text="Lista de IDs de usuários (auth.User) autorizados para esta filial",
    )
    usuarios_autorizados = serializers.SerializerMethodField(read_only=True)

    class Meta:
        model = Fazenda
        fields = [
            "id",
            "empresa",
            "empresa_nome",
            "nome",
            "codigo",
            "filial",
            "id_externo",
            "municipio",
            "uf",
            "latitude",
            "longitude",
            "area_total_ha",
            "ativo",
            "pivos_count",
            "usuarios_ids",
            "usuarios_autorizados",
            "criado_em",
            "atualizado_em",
        ]
        extra_kwargs = {
            "codigo": {"required": False, "allow_blank": True},
            "filial": {"required": False, "allow_blank": True},
            "id_externo": {"required": False, "allow_blank": True},
            "municipio": {"required": False, "allow_blank": True},
            "uf": {"required": False, "allow_blank": True},
        }

    def to_representation(self, instance):
        data = super().to_representation(instance)
        data["usuarios_ids"] = list(
            instance.usuarios_autorizados.values_list("user_id", flat=True)
        )
        return data

    def get_usuarios_autorizados(self, obj):
        profiles = obj.usuarios_autorizados.select_related("user").all()
        return [
            {
                "id": p.user_id,
                "nome": (p.user.get_full_name() or p.user.username).strip(),
                "email": p.user.email or "",
            }
            for p in profiles
            if p.user_id
        ]

    def _sync_usuarios(self, instance, usuarios_ids):
        from django.contrib.auth.models import User
        from apps.core.models import UserProfile

        profiles = []
        for uid in usuarios_ids:
            user_obj = User.objects.filter(id=uid).first()
            if user_obj:
                profile, _ = UserProfile.objects.get_or_create(user=user_obj)
                profiles.append(profile)
        instance.usuarios_autorizados.set(profiles)

    def create(self, validated_data):
        usuarios_ids = validated_data.pop("usuarios_ids", None)
        instance = super().create(validated_data)
        if usuarios_ids is not None:
            self._sync_usuarios(instance, usuarios_ids)
        return instance

    def update(self, instance, validated_data):
        usuarios_ids = validated_data.pop("usuarios_ids", None)
        instance = super().update(instance, validated_data)
        if usuarios_ids is not None:
            self._sync_usuarios(instance, usuarios_ids)
        return instance

    def validate(self, attrs):
        instance = getattr(self, "instance", None)

        # 1. Validação e unicidade da Filial
        filial = attrs.get("filial")
        if filial is not None:
            filial = str(filial).strip()
            attrs["filial"] = filial
            if filial:
                if len(filial) != 6 or not filial.isdigit():
                    raise serializers.ValidationError({
                        "filial": "A filial deve conter exatamente 6 dígitos numéricos."
                    })
                qs_filial = Fazenda.objects.filter(filial__iexact=filial)
                if instance:
                    qs_filial = qs_filial.exclude(id=instance.id)
                if qs_filial.exists():
                    conflito = qs_filial.first()
                    raise serializers.ValidationError({
                        "filial": f"A Filial '{filial}' já está cadastrada na fazenda '{conflito.nome}'."
                    })

        # 2. Validação e unicidade do ID Externo
        id_externo = attrs.get("id_externo")
        if id_externo is not None:
            id_externo = str(id_externo).strip()
            attrs["id_externo"] = id_externo
            if id_externo:
                qs_ext = Fazenda.objects.filter(id_externo__iexact=id_externo)
                if instance:
                    qs_ext = qs_ext.exclude(id=instance.id)
                if qs_ext.exists():
                    conflito = qs_ext.first()
                    raise serializers.ValidationError({
                        "id_externo": f"O ID Externo '{id_externo}' já está cadastrado na fazenda '{conflito.nome}'."
                    })

        # 3. Forçar nome em maiúsculo
        nome = attrs.get("nome")
        if nome:
            attrs["nome"] = nome.strip().upper()

        return attrs

class TalhaoVigenciaSerializer(serializers.ModelSerializer):
    criado_por_nome = serializers.SerializerMethodField()

    class Meta:
        model = TalhaoVigencia
        fields = [
            "id",
            "talhao",
            "data_inicio",
            "data_fim",
            "area_ha",
            "kml_nome",
            "geojson_geometria",
            "area_kml_ha",
            "centroide_lat",
            "centroide_lon",
            "kml_conteudo",
            "motivo_alteracao",
            "criado_por",
            "criado_por_nome",
            "criado_em",
            "atualizado_em",
        ]
        read_only_fields = ["id", "talhao", "criado_por", "criado_por_nome", "criado_em", "atualizado_em"]

    def get_criado_por_nome(self, obj):
        if obj.criado_por:
            return (obj.criado_por.get_full_name() or obj.criado_por.username).strip()
        return ""


class PivoTalhaoVigenciaSerializer(serializers.ModelSerializer):
    criado_por_nome = serializers.SerializerMethodField()
    pivo_fisico_codigo = serializers.ReadOnlyField(source="pivo_fisico.codigo")

    class Meta:
        model = PivoTalhaoVigencia
        fields = [
            "id",
            "pivo_talhao",
            "pivo_fisico",
            "pivo_fisico_codigo",
            "data_inicio",
            "data_fim",
            "area_ha",
            "kml_nome",
            "geojson_geometria",
            "area_kml_ha",
            "centroide_lat",
            "centroide_lon",
            "kml_conteudo",
            "motivo_alteracao",
            "criado_por",
            "criado_por_nome",
            "criado_em",
            "atualizado_em",
        ]
        read_only_fields = ["id", "pivo_talhao", "pivo_fisico_codigo", "criado_por", "criado_por_nome", "criado_em", "atualizado_em"]

    def get_criado_por_nome(self, obj):
        if obj.criado_por:
            return (obj.criado_por.get_full_name() or obj.criado_por.username).strip()
        return ""


class TalhaoSerializer(serializers.ModelSerializer):
    fazenda_nome = serializers.ReadOnlyField(source="fazenda.nome")
    fazenda_filial = serializers.ReadOnlyField(source="fazenda.filial")
    condicao_irrigacao_display = serializers.CharField(source="get_condicao_irrigacao_display", read_only=True)
    tipo_irrigacao_display = serializers.CharField(source="get_tipo_irrigacao_display", read_only=True)
    status_vigencia = serializers.SerializerMethodField()
    vigencias_count = serializers.SerializerMethodField()
    vigencia_ativa_id = serializers.SerializerMethodField()
    vigencia_data_inicio = serializers.SerializerMethodField()
    vigencia_data_fim = serializers.SerializerMethodField()
    criar_nova_vigencia = serializers.BooleanField(write_only=True, required=False, default=False)
    nova_vigencia_data_inicio = serializers.DateField(write_only=True, required=False, allow_null=True)
    nova_vigencia_motivo = serializers.CharField(write_only=True, required=False, allow_blank=True, default="")

    class Meta:
        model = Talhao
        fields = [
            "id",
            "fazenda",
            "fazenda_nome",
            "fazenda_filial",
            "codigo",
            "nome",
            "descricao",
            "id_externo",
            "area_ha",
            "condicao_irrigacao",
            "condicao_irrigacao_display",
            "tipo_irrigacao",
            "tipo_irrigacao_display",
            "kml_nome",
            "geojson_geometria",
            "area_kml_ha",
            "centroide_lat",
            "centroide_lon",
            "kml_conteudo",
            "data_inicio_vigencia",
            "data_fim_vigencia",
            "status_vigencia",
            "vigencias_count",
            "vigencia_ativa_id",
            "vigencia_data_inicio",
            "vigencia_data_fim",
            "criar_nova_vigencia",
            "nova_vigencia_data_inicio",
            "nova_vigencia_motivo",
            "ativo",
            "criado_em",
            "atualizado_em",
        ]
        extra_kwargs = {
            "nome": {"required": False, "allow_blank": True},
            "descricao": {"required": False, "allow_blank": True},
            "id_externo": {"required": False, "allow_blank": True},
            "area_ha": {"required": False},
            "condicao_irrigacao": {"required": False, "allow_blank": True},
            "tipo_irrigacao": {"required": False, "allow_blank": True},
            "kml_nome": {"required": False, "allow_blank": True},
            "geojson_geometria": {"required": False, "allow_null": True},
            "area_kml_ha": {"required": False, "allow_null": True},
            "centroide_lat": {"required": False, "allow_null": True},
            "centroide_lon": {"required": False, "allow_null": True},
            "kml_conteudo": {"required": False, "allow_blank": True},
            "data_inicio_vigencia": {"required": False, "allow_null": True},
            "data_fim_vigencia": {"required": False, "allow_null": True},
        }

    def _get_data_ref(self):
        return parse_date_opt(self.context.get("data_referencia"))

    def get_status_vigencia(self, obj):
        return status_vigencia_obj(obj, hoje=self._get_data_ref())

    def get_vigencias_count(self, obj):
        cache = getattr(obj, "_prefetched_objects_cache", None)
        if isinstance(cache, dict) and "vigencias" in cache:
            return len(cache["vigencias"])
        return obj.vigencias.count()

    def get_vigencia_ativa_id(self, obj):
        return projetar_campos_na_data(obj, self._get_data_ref())["vigencia_ativa_id"]

    def get_vigencia_data_inicio(self, obj):
        return projetar_campos_na_data(obj, self._get_data_ref())["vigencia_data_inicio"]

    def get_vigencia_data_fim(self, obj):
        return projetar_campos_na_data(obj, self._get_data_ref())["vigencia_data_fim"]

    def to_representation(self, instance):
        data = super().to_representation(instance)
        data_ref = self._get_data_ref()
        if data_ref is not None:
            proj = projetar_campos_na_data(instance, data_ref)
            data["area_ha"] = str(proj["area_ha"]) if proj["area_ha"] is not None else "0.00"
            data["kml_nome"] = proj["kml_nome"]
            data["geojson_geometria"] = proj["geojson_geometria"]
            data["area_kml_ha"] = str(proj["area_kml_ha"]) if proj["area_kml_ha"] is not None else None
            data["centroide_lat"] = str(proj["centroide_lat"]) if proj["centroide_lat"] is not None else None
            data["centroide_lon"] = str(proj["centroide_lon"]) if proj["centroide_lon"] is not None else None
            data["kml_conteudo"] = proj["kml_conteudo"]
            data["vigencia_ativa_id"] = proj["vigencia_ativa_id"]
            data["vigencia_data_inicio"] = proj["vigencia_data_inicio"]
            data["vigencia_data_fim"] = proj["vigencia_data_fim"]
        return data

    def validate(self, attrs):
        # 1. Fazenda validation
        fazenda = attrs.get("fazenda") or getattr(self.instance, "fazenda", None)
        if not fazenda:
            raise serializers.ValidationError({"fazenda": "A fazenda vinculada é obrigatória."})

        # 2. Código validation & uppercase
        codigo = attrs.get("codigo")
        if codigo:
            codigo = codigo.strip().upper()
            attrs["codigo"] = codigo

            # Verificar se código já existe na fazenda (unique_together fazenda + codigo)
            qs = Talhao.objects.filter(fazenda=fazenda, codigo=codigo)
            if self.instance:
                qs = qs.exclude(id=self.instance.id)
            if qs.exists():
                raise serializers.ValidationError({
                    "codigo": f"Já existe um talhão com o código '{codigo}' cadastrado nesta fazenda."
                })
        elif not self.instance:
            raise serializers.ValidationError({"codigo": "O código do talhão é obrigatório."})

        # 3. Descrição / Nome
        descricao = attrs.get("descricao")
        nome = attrs.get("nome")
        if descricao:
            descricao = descricao.strip()
            attrs["descricao"] = descricao
            if not nome:
                attrs["nome"] = descricao[:100]
        elif nome:
            nome = nome.strip()
            attrs["nome"] = nome
            if not descricao:
                attrs["descricao"] = nome
        elif not self.instance:
            raise serializers.ValidationError({"descricao": "A descrição do talhão é obrigatória."})

        # 4. ID Externo (Opcional)
        id_externo = attrs.get("id_externo")
        if id_externo is not None:
            attrs["id_externo"] = str(id_externo).strip()

        # 4.1. Condição e Tipo de Irrigação
        cond_irr = (
            attrs.get("condicao_irrigacao")
            if "condicao_irrigacao" in attrs
            else getattr(self.instance, "condicao_irrigacao", "")
        )
        tipo_irr = (
            attrs.get("tipo_irrigacao")
            if "tipo_irrigacao" in attrs
            else getattr(self.instance, "tipo_irrigacao", "")
        )
        cond_irr = (cond_irr or "").strip().upper()
        tipo_irr = (tipo_irr or "").strip().upper()
        if cond_irr == CondicaoIrrigacao.SEQUEIRO:
            tipo_irr = ""
        elif tipo_irr and not cond_irr:
            cond_irr = CondicaoIrrigacao.IRRIGADO
        if "condicao_irrigacao" in attrs or (tipo_irr and not getattr(self.instance, "condicao_irrigacao", "")):
            attrs["condicao_irrigacao"] = cond_irr
        if "tipo_irrigacao" in attrs or cond_irr == CondicaoIrrigacao.SEQUEIRO:
            attrs["tipo_irrigacao"] = tipo_irr

        # 5. Vigência: validação cronológica
        d_ini = attrs.get("data_inicio_vigencia") if "data_inicio_vigencia" in attrs else getattr(self.instance, "data_inicio_vigencia", None)
        d_fim = attrs.get("data_fim_vigencia") if "data_fim_vigencia" in attrs else getattr(self.instance, "data_fim_vigencia", None)
        if d_ini and d_fim and d_fim < d_ini:
            raise serializers.ValidationError({
                "data_fim_vigencia": "A data de fim da vigência não pode ser anterior à data de início."
            })

        if attrs.get("criar_nova_vigencia") and not attrs.get("nova_vigencia_data_inicio"):
            raise serializers.ValidationError({
                "nova_vigencia_data_inicio": "Informe a data de início para criar a nova vigência."
            })

        return attrs

    def create(self, validated_data):
        validated_data.pop("criar_nova_vigencia", None)
        validated_data.pop("nova_vigencia_data_inicio", None)
        motivo = validated_data.pop("nova_vigencia_motivo", "") or "Vigência inicial"
        req = self.context.get("request")
        user = req.user if req else None
        instance = super().create(validated_data)
        garantir_vigencia_inicial(instance, user=user, motivo=motivo)
        return instance

    def update(self, instance, validated_data):
        criar_nova = validated_data.pop("criar_nova_vigencia", False)
        nova_ini = validated_data.pop("nova_vigencia_data_inicio", None)
        nova_motivo = validated_data.pop("nova_vigencia_motivo", "") or ""
        req = self.context.get("request")
        user = req.user if req else None

        if criar_nova and nova_ini:
            version_keys = (
                "area_ha",
                "kml_nome",
                "geojson_geometria",
                "area_kml_ha",
                "centroide_lat",
                "centroide_lon",
                "kml_conteudo",
            )
            version_payload = {}
            for k in version_keys:
                if k in validated_data:
                    version_payload[k] = validated_data.pop(k)
            validated_data.pop("data_inicio_vigencia", None)
            validated_data.pop("data_fim_vigencia", None)
            if validated_data:
                instance = super().update(instance, validated_data)
            try:
                criar_nova_vigencia(
                    instance,
                    data_inicio=nova_ini,
                    payload=version_payload,
                    motivo=nova_motivo or "Alteração cadastral com nova vigência",
                    user=user,
                )
            except ValueError as exc:
                raise serializers.ValidationError({"nova_vigencia_data_inicio": str(exc)})
            instance.refresh_from_db()
            return instance

        instance = super().update(instance, validated_data)
        sincronizar_vigencia_atual_com_pai(instance, user=user)
        return instance


class PivoTalhaoSerializer(serializers.ModelSerializer):
    fazenda_nome = serializers.ReadOnlyField(source="fazenda.nome")
    fazenda_filial = serializers.ReadOnlyField(source="fazenda.filial")
    pivo_fisico_codigo = serializers.ReadOnlyField(source="pivo_fisico.codigo")
    pivo_fisico_nome = serializers.ReadOnlyField(source="pivo_fisico.nome")
    ciclo_descricao = serializers.ReadOnlyField(source="ciclo.descricao")
    condicao_irrigacao_display = serializers.CharField(source="get_condicao_irrigacao_display", read_only=True)
    tipo_irrigacao_display = serializers.CharField(source="get_tipo_irrigacao_display", read_only=True)
    status_vigencia = serializers.SerializerMethodField()
    vigencias_count = serializers.SerializerMethodField()
    vigencia_ativa_id = serializers.SerializerMethodField()
    vigencia_data_inicio = serializers.SerializerMethodField()
    vigencia_data_fim = serializers.SerializerMethodField()
    criar_nova_vigencia = serializers.BooleanField(write_only=True, required=False, default=False)
    nova_vigencia_data_inicio = serializers.DateField(write_only=True, required=False, allow_null=True)
    nova_vigencia_motivo = serializers.CharField(write_only=True, required=False, allow_blank=True, default="")

    class Meta:
        model = PivoTalhao
        fields = [
            "id",
            "fazenda",
            "fazenda_nome",
            "fazenda_filial",
            "pivo_fisico",
            "pivo_fisico_codigo",
            "pivo_fisico_nome",
            "ciclo",
            "ciclo_descricao",
            "codigo",
            "nome",
            "descricao",
            "id_externo",
            "id_externo_fisico",
            "area_ha",
            "condicao_irrigacao",
            "condicao_irrigacao_display",
            "tipo_irrigacao",
            "tipo_irrigacao_display",
            "kml_nome",
            "geojson_geometria",
            "area_kml_ha",
            "centroide_lat",
            "centroide_lon",
            "kml_conteudo",
            "data_inicio_vigencia",
            "data_fim_vigencia",
            "status_vigencia",
            "vigencias_count",
            "vigencia_ativa_id",
            "vigencia_data_inicio",
            "vigencia_data_fim",
            "criar_nova_vigencia",
            "nova_vigencia_data_inicio",
            "nova_vigencia_motivo",
            "ativo",
            "criado_em",
            "atualizado_em",
        ]
        extra_kwargs = {
            "pivo_fisico": {"required": False, "allow_null": True},
            "ciclo": {"required": False, "allow_null": True},
            "nome": {"required": False, "allow_blank": True},
            "descricao": {"required": False, "allow_blank": True},
            "id_externo": {"required": False, "allow_blank": True},
            "id_externo_fisico": {"required": False, "allow_blank": True},
            "area_ha": {"required": False},
            "condicao_irrigacao": {"required": False, "allow_blank": True},
            "tipo_irrigacao": {"required": False, "allow_blank": True},
            "kml_nome": {"required": False, "allow_blank": True},
            "geojson_geometria": {"required": False, "allow_null": True},
            "area_kml_ha": {"required": False, "allow_null": True},
            "centroide_lat": {"required": False, "allow_null": True},
            "centroide_lon": {"required": False, "allow_null": True},
            "kml_conteudo": {"required": False, "allow_blank": True},
            "data_inicio_vigencia": {"required": False, "allow_null": True},
            "data_fim_vigencia": {"required": False, "allow_null": True},
        }

    def _get_data_ref(self):
        return parse_date_opt(self.context.get("data_referencia"))

    def get_status_vigencia(self, obj):
        return status_vigencia_obj(obj, hoje=self._get_data_ref())

    def get_vigencias_count(self, obj):
        cache = getattr(obj, "_prefetched_objects_cache", None)
        if isinstance(cache, dict) and "vigencias" in cache:
            return len(cache["vigencias"])
        return obj.vigencias.count()

    def get_vigencia_ativa_id(self, obj):
        return projetar_campos_na_data(obj, self._get_data_ref())["vigencia_ativa_id"]

    def get_vigencia_data_inicio(self, obj):
        return projetar_campos_na_data(obj, self._get_data_ref())["vigencia_data_inicio"]

    def get_vigencia_data_fim(self, obj):
        return projetar_campos_na_data(obj, self._get_data_ref())["vigencia_data_fim"]

    def to_representation(self, instance):
        data = super().to_representation(instance)
        data_ref = self._get_data_ref()
        if data_ref is not None:
            proj = projetar_campos_na_data(instance, data_ref)
            data["area_ha"] = str(proj["area_ha"]) if proj["area_ha"] is not None else "0.00"
            data["kml_nome"] = proj["kml_nome"]
            data["geojson_geometria"] = proj["geojson_geometria"]
            data["area_kml_ha"] = str(proj["area_kml_ha"]) if proj["area_kml_ha"] is not None else None
            data["centroide_lat"] = str(proj["centroide_lat"]) if proj["centroide_lat"] is not None else None
            data["centroide_lon"] = str(proj["centroide_lon"]) if proj["centroide_lon"] is not None else None
            data["kml_conteudo"] = proj["kml_conteudo"]
            data["vigencia_ativa_id"] = proj["vigencia_ativa_id"]
            data["vigencia_data_inicio"] = proj["vigencia_data_inicio"]
            data["vigencia_data_fim"] = proj["vigencia_data_fim"]
            if proj.get("pivo_fisico_id"):
                data["pivo_fisico"] = proj["pivo_fisico_id"]
        return data

    def validate(self, attrs):
        fazenda = attrs.get("fazenda") or getattr(self.instance, "fazenda", None)
        if not fazenda:
            raise serializers.ValidationError({"fazenda": "A fazenda vinculada é obrigatória."})

        ciclo = attrs.get("ciclo") if "ciclo" in attrs else getattr(self.instance, "ciclo", None)

        codigo = attrs.get("codigo")
        if codigo:
            codigo = codigo.strip().upper()
            attrs["codigo"] = codigo

            qs = PivoTalhao.objects.filter(fazenda=fazenda, codigo=codigo, ciclo=ciclo)
            if self.instance:
                qs = qs.exclude(id=self.instance.id)
            if qs.exists():
                ciclo_str = f" no ciclo '{ciclo.descricao}'" if ciclo else ""
                raise serializers.ValidationError({
                    "codigo": f"Já existe um talhão com o código '{codigo}' cadastrado nesta fazenda{ciclo_str}."
                })
        elif not self.instance:
            raise serializers.ValidationError({"codigo": "O código do talhão é obrigatório."})

        descricao = attrs.get("descricao")
        nome = attrs.get("nome")
        if descricao:
            descricao = descricao.strip()
            attrs["descricao"] = descricao
            if not nome:
                attrs["nome"] = descricao[:100]
        elif nome:
            nome = nome.strip()
            attrs["nome"] = nome
            if not descricao:
                attrs["descricao"] = nome
        elif not self.instance:
            raise serializers.ValidationError({"descricao": "A descrição do talhão é obrigatória."})

        pivo_fisico = attrs.get("pivo_fisico")
        if pivo_fisico and pivo_fisico.fazenda_id != fazenda.id:
            raise serializers.ValidationError({"pivo_fisico": "O talhão físico selecionado deve pertencer à mesma fazenda."})

        id_externo = attrs.get("id_externo")
        if id_externo is not None:
            attrs["id_externo"] = str(id_externo).strip()

        id_externo_fisico = attrs.get("id_externo_fisico")
        if id_externo_fisico is not None:
            attrs["id_externo_fisico"] = str(id_externo_fisico).strip()

        # Condição e Tipo de Irrigação
        cond_irr = (
            attrs.get("condicao_irrigacao")
            if "condicao_irrigacao" in attrs
            else getattr(self.instance, "condicao_irrigacao", "")
        )
        tipo_irr = (
            attrs.get("tipo_irrigacao")
            if "tipo_irrigacao" in attrs
            else getattr(self.instance, "tipo_irrigacao", "")
        )
        cond_irr = (cond_irr or "").strip().upper()
        tipo_irr = (tipo_irr or "").strip().upper()
        if cond_irr == CondicaoIrrigacao.SEQUEIRO:
            tipo_irr = ""
        elif tipo_irr and not cond_irr:
            cond_irr = CondicaoIrrigacao.IRRIGADO
        if "condicao_irrigacao" in attrs or (tipo_irr and not getattr(self.instance, "condicao_irrigacao", "")):
            attrs["condicao_irrigacao"] = cond_irr
        if "tipo_irrigacao" in attrs or cond_irr == CondicaoIrrigacao.SEQUEIRO:
            attrs["tipo_irrigacao"] = tipo_irr

        # Vigência: validação cronológica
        d_ini = attrs.get("data_inicio_vigencia") if "data_inicio_vigencia" in attrs else getattr(self.instance, "data_inicio_vigencia", None)
        d_fim = attrs.get("data_fim_vigencia") if "data_fim_vigencia" in attrs else getattr(self.instance, "data_fim_vigencia", None)
        if d_ini and d_fim and d_fim < d_ini:
            raise serializers.ValidationError({
                "data_fim_vigencia": "A data de fim da vigência não pode ser anterior à data de início."
            })

        if attrs.get("criar_nova_vigencia") and not attrs.get("nova_vigencia_data_inicio"):
            raise serializers.ValidationError({
                "nova_vigencia_data_inicio": "Informe a data de início para criar a nova vigência."
            })

        return attrs

    def create(self, validated_data):
        validated_data.pop("criar_nova_vigencia", None)
        validated_data.pop("nova_vigencia_data_inicio", None)
        motivo = validated_data.pop("nova_vigencia_motivo", "") or "Vigência inicial"
        req = self.context.get("request")
        user = req.user if req else None
        instance = super().create(validated_data)
        garantir_vigencia_inicial(instance, user=user, motivo=motivo)
        return instance

    def update(self, instance, validated_data):
        criar_nova = validated_data.pop("criar_nova_vigencia", False)
        nova_ini = validated_data.pop("nova_vigencia_data_inicio", None)
        nova_motivo = validated_data.pop("nova_vigencia_motivo", "") or ""
        req = self.context.get("request")
        user = req.user if req else None

        if criar_nova and nova_ini:
            version_keys = (
                "area_ha",
                "kml_nome",
                "geojson_geometria",
                "area_kml_ha",
                "centroide_lat",
                "centroide_lon",
                "kml_conteudo",
            )
            version_payload = {}
            for k in version_keys:
                if k in validated_data:
                    version_payload[k] = validated_data.pop(k)
            if "pivo_fisico" in validated_data:
                pf_obj = validated_data.pop("pivo_fisico")
                version_payload["pivo_fisico"] = pf_obj.id if pf_obj is not None else None
            validated_data.pop("data_inicio_vigencia", None)
            validated_data.pop("data_fim_vigencia", None)
            if validated_data:
                instance = super().update(instance, validated_data)
            try:
                criar_nova_vigencia(
                    instance,
                    data_inicio=nova_ini,
                    payload=version_payload,
                    motivo=nova_motivo or "Alteração cadastral com nova vigência",
                    user=user,
                )
            except ValueError as exc:
                raise serializers.ValidationError({"nova_vigencia_data_inicio": str(exc)})
            instance.refresh_from_db()
            return instance

        instance = super().update(instance, validated_data)
        sincronizar_vigencia_atual_com_pai(instance, user=user)
        return instance

class PivoSerializer(serializers.ModelSerializer):
    fazenda_nome = serializers.ReadOnlyField(source="fazenda.nome")
    talhao_codigo = serializers.ReadOnlyField(source="talhao.codigo")
    talhao_nome = serializers.ReadOnlyField(source="talhao.nome")
    status_display = serializers.CharField(source="get_status_operacional_display", read_only=True)
    sentido_display = serializers.CharField(source="get_sentido_rotacao_display", read_only=True)

    class Meta:
        model = Pivo
        fields = [
            "id",
            "fazenda",
            "fazenda_nome",
            "talhao",
            "talhao_codigo",
            "talhao_nome",
            "codigo",
            "nome",
            "fabricante",
            "modelo",
            "latitude_centro",
            "longitude_centro",
            "raio_metros",
            "area_irrigada_ha",
            "vazao_nominal_m3h",
            "pressao_nominal_bar",
            "velocidade_100_percent_mh",
            "angulo_inicial_graus",
            "angulo_final_graus",
            "status_operacional",
            "status_display",
            "angulo_atual_graus",
            "sentido_rotacao",
            "sentido_display",
            "percentimetro_atual",
            "lamina_atual_mm",
            "pressao_atual_bar",
            "tensao_eletrica_v",
            "ultima_comunicacao",
            "ativo",
            "criado_em",
            "atualizado_em",
        ]

    def validate_percentimetro_atual(self, value):
        if not (1 <= value <= 100):
            raise serializers.ValidationError("O percentímetro deve estar entre 1% e 100%.")
        return value

    def validate_angulo_atual_graus(self, value):
        if not (0 <= value <= 360):
            raise serializers.ValidationError("O ângulo deve estar entre 0° e 360°.")
        return value

    def validate(self, attrs):
        raio = attrs.get("raio_metros")
        if raio is not None and raio <= 0:
            raise serializers.ValidationError({"raio_metros": "O raio do pivô deve ser maior que zero."})
            
        fazenda = attrs.get("fazenda") or (self.instance.fazenda if self.instance else None)
        talhao = attrs.get("talhao") or (self.instance.talhao if self.instance and "talhao" not in attrs else None)
        if talhao and fazenda and talhao.fazenda_id != fazenda.id:
            raise serializers.ValidationError({"talhao": "O talhão associado deve pertencer à mesma fazenda do pivô."})

        return attrs
