from rest_framework import serializers
from .models import Empresa, Fazenda, Talhao, Pivo, PivoTalhao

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

class TalhaoSerializer(serializers.ModelSerializer):
    fazenda_nome = serializers.ReadOnlyField(source="fazenda.nome")
    fazenda_filial = serializers.ReadOnlyField(source="fazenda.filial")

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
            "kml_nome",
            "geojson_geometria",
            "area_kml_ha",
            "centroide_lat",
            "centroide_lon",
            "kml_conteudo",
            "ativo",
            "criado_em",
            "atualizado_em",
        ]
        extra_kwargs = {
            "nome": {"required": False, "allow_blank": True},
            "descricao": {"required": False, "allow_blank": True},
            "id_externo": {"required": False, "allow_blank": True},
            "area_ha": {"required": False},
            "kml_nome": {"required": False, "allow_blank": True},
            "geojson_geometria": {"required": False, "allow_null": True},
            "area_kml_ha": {"required": False, "allow_null": True},
            "centroide_lat": {"required": False, "allow_null": True},
            "centroide_lon": {"required": False, "allow_null": True},
            "kml_conteudo": {"required": False, "allow_blank": True},
        }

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

        return attrs

class PivoTalhaoSerializer(serializers.ModelSerializer):
    fazenda_nome = serializers.ReadOnlyField(source="fazenda.nome")
    fazenda_filial = serializers.ReadOnlyField(source="fazenda.filial")
    pivo_fisico_codigo = serializers.ReadOnlyField(source="pivo_fisico.codigo")
    pivo_fisico_nome = serializers.ReadOnlyField(source="pivo_fisico.nome")
    ciclo_descricao = serializers.ReadOnlyField(source="ciclo.descricao")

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
            "kml_nome",
            "geojson_geometria",
            "area_kml_ha",
            "centroide_lat",
            "centroide_lon",
            "kml_conteudo",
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
            "kml_nome": {"required": False, "allow_blank": True},
            "geojson_geometria": {"required": False, "allow_null": True},
            "area_kml_ha": {"required": False, "allow_null": True},
            "centroide_lat": {"required": False, "allow_null": True},
            "centroide_lon": {"required": False, "allow_null": True},
            "kml_conteudo": {"required": False, "allow_blank": True},
        }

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
                    "codigo": f"Já existe um pivô talhão com o código '{codigo}' cadastrado nesta fazenda{ciclo_str}."
                })
        elif not self.instance:
            raise serializers.ValidationError({"codigo": "O código do pivô talhão é obrigatório."})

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
            raise serializers.ValidationError({"descricao": "A descrição do pivô talhão é obrigatória."})

        pivo_fisico = attrs.get("pivo_fisico")
        if pivo_fisico and pivo_fisico.fazenda_id != fazenda.id:
            raise serializers.ValidationError({"pivo_fisico": "O pivô físico selecionado deve pertencer à mesma fazenda."})

        id_externo = attrs.get("id_externo")
        if id_externo is not None:
            attrs["id_externo"] = str(id_externo).strip()

        id_externo_fisico = attrs.get("id_externo_fisico")
        if id_externo_fisico is not None:
            attrs["id_externo_fisico"] = str(id_externo_fisico).strip()

        return attrs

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
