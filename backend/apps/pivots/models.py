import uuid
from decimal import Decimal
from django.conf import settings
from django.db import models
from django.core.validators import MinValueValidator, MaxValueValidator

class Empresa(models.Model):
    """Empresa ou Organização controladora das unidades agrícolas."""
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    nome = models.CharField(max_length=150)
    cnpj = models.CharField(max_length=20, blank=True, default="")
    ativo = models.BooleanField(default=True)
    criado_em = models.DateTimeField(auto_now_add=True)
    atualizado_em = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["nome"]
        verbose_name = "Empresa"
        verbose_name_plural = "Empresas"

    def __str__(self):
        return self.nome

class Fazenda(models.Model):
    """Unidade agrícola corporativa onde os pivôs estão alocados."""
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    empresa = models.ForeignKey(Empresa, on_delete=models.SET_NULL, null=True, blank=True, related_name="fazendas")
    nome = models.CharField(max_length=150)
    codigo = models.CharField(max_length=50, blank=True, default="")
    filial = models.CharField(max_length=6, blank=True, default="", help_text="Código da filial (máx 6 dígitos)")
    id_externo = models.CharField(max_length=50, blank=True, default="", help_text="Identificador no sistema externo (opcional)")
    municipio = models.CharField(max_length=100, blank=True, default="")
    uf = models.CharField(max_length=2, blank=True, default="")
    latitude = models.DecimalField(max_digits=9, decimal_places=6, null=True, blank=True)
    longitude = models.DecimalField(max_digits=9, decimal_places=6, null=True, blank=True)
    area_total_ha = models.DecimalField(max_digits=10, decimal_places=2, default=0.0)
    ativo = models.BooleanField(default=True)
    criado_em = models.DateTimeField(auto_now_add=True)
    atualizado_em = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["nome"]
        verbose_name = "Fazenda"
        verbose_name_plural = "Fazendas"

    def save(self, *args, **kwargs):
        if self.nome:
            self.nome = self.nome.strip().upper()
        if not self.codigo:
            self.codigo = self.filial or f"FAZ-{str(self.id)[:8]}"
        if not self.filial and self.codigo and len(self.codigo) <= 6:
            self.filial = self.codigo
        super().save(*args, **kwargs)

    def __str__(self):
        ident = self.filial or self.codigo or str(self.id)[:8]
        return f"{self.nome} ({ident})"

class CondicaoIrrigacao(models.TextChoices):
    SEQUEIRO = "SEQUEIRO", "Sequeiro"
    IRRIGADO = "IRRIGADO", "Irrigado"


class TipoIrrigacao(models.TextChoices):
    PIVO = "PIVO", "Pivô"
    GOTEJAMENTO = "GOTEJAMENTO", "Gotejamento"


class Talhao(models.Model):
    """Subdivisão geográfica e agronômica da fazenda."""
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    fazenda = models.ForeignKey(Fazenda, on_delete=models.PROTECT, related_name="talhoes")
    codigo = models.CharField(max_length=50)
    nome = models.CharField(max_length=100, blank=True, default="")
    descricao = models.CharField(max_length=255, blank=True, default="", help_text="Descrição do talhão")
    id_externo = models.CharField(max_length=50, blank=True, default="", help_text="Identificador no sistema externo (opcional)")
    area_ha = models.DecimalField(max_digits=8, decimal_places=2, default=0.0, blank=True)
    condicao_irrigacao = models.CharField(
        max_length=20,
        choices=CondicaoIrrigacao.choices,
        blank=True,
        default="",
        help_text="Condição de irrigação do talhão (Sequeiro ou Irrigado)",
    )
    tipo_irrigacao = models.CharField(
        max_length=20,
        choices=TipoIrrigacao.choices,
        blank=True,
        default="",
        help_text="Tipo de irrigação do talhão quando irrigado (Pivô ou Gotejamento)",
    )
    # Georreferenciamento e KML
    kml_nome = models.CharField(max_length=255, blank=True, default="", help_text="Nome do arquivo KML vinculado")
    geojson_geometria = models.JSONField(null=True, blank=True, help_text="Geometria GeoJSON do polígono")
    area_kml_ha = models.DecimalField(max_digits=10, decimal_places=2, null=True, blank=True, help_text="Área em ha calculada a partir do KML")
    centroide_lat = models.DecimalField(max_digits=9, decimal_places=6, null=True, blank=True)
    centroide_lon = models.DecimalField(max_digits=9, decimal_places=6, null=True, blank=True)
    kml_conteudo = models.TextField(blank=True, default="", help_text="Conteúdo do arquivo KML")
    data_inicio_vigencia = models.DateField(null=True, blank=True, help_text="Início da vigência operacional do talhão físico (vazio = desde sempre)")
    data_fim_vigencia = models.DateField(null=True, blank=True, help_text="Fim da vigência / desativação do talhão físico (vazio = vigente)")
    ativo = models.BooleanField(default=True)
    criado_em = models.DateTimeField(auto_now_add=True)
    atualizado_em = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["codigo"]
        unique_together = ("fazenda", "codigo")
        verbose_name = "Talhão"
        verbose_name_plural = "Talhões"

    def save(self, *args, **kwargs):
        if self.codigo:
            self.codigo = self.codigo.strip().upper()
        if self.id_externo:
            self.id_externo = self.id_externo.strip()
        if self.descricao and not self.nome:
            self.nome = self.descricao[:100]
        elif self.nome and not self.descricao:
            self.descricao = self.nome
        self.condicao_irrigacao = (self.condicao_irrigacao or "").strip().upper()
        self.tipo_irrigacao = (self.tipo_irrigacao or "").strip().upper()
        if self.condicao_irrigacao == CondicaoIrrigacao.SEQUEIRO:
            self.tipo_irrigacao = ""
        elif self.tipo_irrigacao and not self.condicao_irrigacao:
            self.condicao_irrigacao = CondicaoIrrigacao.IRRIGADO

        # Antes de sobrescrever ou limpar a geometria do talhão físico, congela a geometria anterior
        # nos planejamentos inteiros (sem subdivisão) que ainda estavam sem snapshot
        if self.pk:
            old_geo = (
                Talhao.objects.filter(pk=self.pk)
                .values_list("geojson_geometria", flat=True)
                .first()
            )
            if old_geo and old_geo != self.geojson_geometria:
                self.planos.filter(pivo_talhao__isnull=True, geojson_snapshot__isnull=True).update(
                    geojson_snapshot=old_geo
                )

        super().save(*args, **kwargs)

    def __str__(self):
        desc = self.descricao or self.nome or self.codigo
        return f"{self.fazenda.nome} - {self.codigo} ({desc})"

class PivoTalhao(models.Model):
    """Subdivisão agronômica / partição de plantio do pivô (Pivô Talhão)."""
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    fazenda = models.ForeignKey(Fazenda, on_delete=models.PROTECT, related_name="pivos_talhoes")
    pivo_fisico = models.ForeignKey(Talhao, on_delete=models.SET_NULL, null=True, blank=True, related_name="pivos_talhoes", help_text="Pivô Físico associado (opcional)")
    ciclo = models.ForeignKey("operations.Ciclo", on_delete=models.SET_NULL, null=True, blank=True, related_name="pivos_talhoes", help_text="Ciclo de produção agrícola vinculado ao talhão")
    codigo = models.CharField(max_length=50, help_text="Código do talhão (ex: P1A, 01A)")
    nome = models.CharField(max_length=100, blank=True, default="")
    descricao = models.CharField(max_length=255, blank=True, default="", help_text="Descrição do pivô talhão (ex: PIVO 1A)")
    id_externo = models.CharField(max_length=50, blank=True, default="", help_text="Identificador no sistema externo")
    id_externo_fisico = models.CharField(max_length=50, blank=True, default="", help_text="ID Externo do Pivô Físico")
    area_ha = models.DecimalField(max_digits=10, decimal_places=2, default=0.0, blank=True)
    condicao_irrigacao = models.CharField(
        max_length=20,
        choices=CondicaoIrrigacao.choices,
        blank=True,
        default="",
        help_text="Condição de irrigação do talhão (Sequeiro ou Irrigado)",
    )
    tipo_irrigacao = models.CharField(
        max_length=20,
        choices=TipoIrrigacao.choices,
        blank=True,
        default="",
        help_text="Tipo de irrigação do talhão quando irrigado (Pivô ou Gotejamento)",
    )
    # Georreferenciamento e KML
    kml_nome = models.CharField(max_length=255, blank=True, default="", help_text="Nome do arquivo KML vinculado")
    geojson_geometria = models.JSONField(null=True, blank=True, help_text="Geometria GeoJSON do polígono")
    area_kml_ha = models.DecimalField(max_digits=10, decimal_places=2, null=True, blank=True, help_text="Área em ha calculada a partir do KML")
    centroide_lat = models.DecimalField(max_digits=9, decimal_places=6, null=True, blank=True)
    centroide_lon = models.DecimalField(max_digits=9, decimal_places=6, null=True, blank=True)
    kml_conteudo = models.TextField(blank=True, default="", help_text="Conteúdo do arquivo KML")
    data_inicio_vigencia = models.DateField(null=True, blank=True, help_text="Início da vigência operacional da subdivisão (vazio = desde sempre)")
    data_fim_vigencia = models.DateField(null=True, blank=True, help_text="Fim da vigência / desativação da subdivisão (vazio = vigente)")
    ativo = models.BooleanField(default=True)
    criado_em = models.DateTimeField(auto_now_add=True)
    atualizado_em = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["fazenda", "codigo"]
        unique_together = ("fazenda", "ciclo", "codigo")
        verbose_name = "Pivô Talhão"
        verbose_name_plural = "Pivôs Talhões"

    def save(self, *args, **kwargs):
        if self.codigo:
            self.codigo = self.codigo.strip().upper()
        if self.id_externo:
            self.id_externo = self.id_externo.strip()
        if self.descricao and not self.nome:
            self.nome = self.descricao[:100]
        elif self.nome and not self.descricao:
            self.descricao = self.nome
        self.condicao_irrigacao = (self.condicao_irrigacao or "").strip().upper()
        self.tipo_irrigacao = (self.tipo_irrigacao or "").strip().upper()
        if self.condicao_irrigacao == CondicaoIrrigacao.SEQUEIRO:
            self.tipo_irrigacao = ""
        elif self.tipo_irrigacao and not self.condicao_irrigacao:
            self.condicao_irrigacao = CondicaoIrrigacao.IRRIGADO

        # Antes de sobrescrever ou limpar uma geometria já existente, congela a geometria anterior
        # nos planejamentos existentes que ainda estavam sem snapshot (ex: criados/importados antes do KML)
        if self.pk:
            old_geo = (
                PivoTalhao.objects.filter(pk=self.pk)
                .values_list("geojson_geometria", flat=True)
                .first()
            )
            if old_geo and old_geo != self.geojson_geometria:
                self.planos.filter(geojson_snapshot__isnull=True).update(
                    geojson_snapshot=old_geo
                )

        super().save(*args, **kwargs)

    def __str__(self):
        desc = self.descricao or self.nome or self.codigo
        return f"{self.fazenda.nome} - {self.codigo} ({desc})"

class PivoStatus(models.TextChoices):
    PARADO = "PARADO", "Parado / Desligado"
    IRRIGANDO = "IRRIGANDO", "Irrigando com Água"
    FERTIRRIGANDO = "FERTIRRIGANDO", "Fertirrigação Ativa"
    MANUTENCAO = "MANUTENCAO", "Em Manutenção"
    FALHA = "FALHA", "Falha Operacional / Interrompido"

class PivoSentido(models.TextChoices):
    HORARIO = "HORARIO", "Horário (Sentido dos Ponteiros)"
    ANTI_HORARIO = "ANTI_HORARIO", "Anti-Horário"
    ESTACIONARIO = "ESTACIONARIO", "Estacionário"

class Pivo(models.Model):
    """Pivô Central de Irrigação."""
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    fazenda = models.ForeignKey(Fazenda, on_delete=models.PROTECT, related_name="pivos")
    talhao = models.ForeignKey(Talhao, on_delete=models.SET_NULL, null=True, blank=True, related_name="pivos")
    codigo = models.CharField(max_length=50, help_text="Identificador único na fazenda, ex: PIV-01")
    nome = models.CharField(max_length=100, help_text="Nome descritivo, ex: Pivô Sede Norte")
    fabricante = models.CharField(max_length=80, blank=True, default="Lindsay Zimmatic")
    modelo = models.CharField(max_length=80, blank=True, default="Pivô Central Standard")
    
    # Coordenadas georreferenciadas do centro (base do pivô)
    latitude_centro = models.DecimalField(max_digits=9, decimal_places=6, default=-16.452300)
    longitude_centro = models.DecimalField(max_digits=9, decimal_places=6, default=-47.854200)
    
    # Parâmetros de Engenharia de Irrigação
    raio_metros = models.DecimalField(max_digits=7, decimal_places=2, default=450.00, help_text="Comprimento total da estrutura em metros")
    area_irrigada_ha = models.DecimalField(max_digits=8, decimal_places=2, default=63.62, help_text="Área irrigada total em hectares")
    vazao_nominal_m3h = models.DecimalField(max_digits=8, decimal_places=2, default=280.00, help_text="Vazão de projeto em m³/h")
    pressao_nominal_bar = models.DecimalField(max_digits=6, decimal_places=2, default=3.50, help_text="Pressão recomendada na base em bar")
    velocidade_100_percent_mh = models.DecimalField(max_digits=6, decimal_places=2, default=210.00, help_text="Velocidade da última torre a 100% (m/h)")

    # Limites angulares (pivôs setoriais ou circulares)
    angulo_inicial_graus = models.DecimalField(max_digits=5, decimal_places=2, default=0.00, validators=[MinValueValidator(Decimal("0.00")), MaxValueValidator(Decimal("360.00"))])
    angulo_final_graus = models.DecimalField(max_digits=5, decimal_places=2, default=360.00, validators=[MinValueValidator(Decimal("0.00")), MaxValueValidator(Decimal("360.00"))])
    
    # Status Operacional e Telemetria
    status_operacional = models.CharField(max_length=20, choices=PivoStatus.choices, default=PivoStatus.PARADO)
    angulo_atual_graus = models.DecimalField(max_digits=5, decimal_places=2, default=0.00, validators=[MinValueValidator(Decimal("0.00")), MaxValueValidator(Decimal("360.00"))])
    sentido_rotacao = models.CharField(max_length=20, choices=PivoSentido.choices, default=PivoSentido.ESTACIONARIO)
    percentimetro_atual = models.IntegerField(default=100, validators=[MinValueValidator(1), MaxValueValidator(100)])
    lamina_atual_mm = models.DecimalField(max_digits=6, decimal_places=2, default=0.00, help_text="Lâmina de água em mm aplicada no percentímetro atual")
    pressao_atual_bar = models.DecimalField(max_digits=6, decimal_places=2, default=0.00)
    tensao_eletrica_v = models.DecimalField(max_digits=6, decimal_places=2, default=380.00)
    
    ultima_comunicacao = models.DateTimeField(auto_now=True)
    ativo = models.BooleanField(default=True)
    criado_em = models.DateTimeField(auto_now_add=True)
    atualizado_em = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["fazenda", "codigo"]
        unique_together = ("fazenda", "codigo")
        verbose_name = "Pivô Central"
        verbose_name_plural = "Pivôs Centrais"

    def __str__(self):
        return f"{self.codigo} - {self.nome} ({self.fazenda.nome})"


class TalhaoVigencia(models.Model):
    """Histórico temporal (SCD Type 2) de área, KML e vigência de um Talhão Físico."""
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    talhao = models.ForeignKey(
        Talhao,
        on_delete=models.CASCADE,
        related_name="vigencias",
        help_text="Talhão físico ao qual esta vigência pertence",
    )
    data_inicio = models.DateField(null=True, blank=True, help_text="Data de início desta versão (vazio = desde sempre)")
    data_fim = models.DateField(null=True, blank=True, help_text="Data de fim desta versão (vazio = vigente atualmente)")
    area_ha = models.DecimalField(max_digits=10, decimal_places=2, default=0.0, blank=True)
    kml_nome = models.CharField(max_length=255, blank=True, default="")
    geojson_geometria = models.JSONField(null=True, blank=True)
    area_kml_ha = models.DecimalField(max_digits=10, decimal_places=2, null=True, blank=True)
    centroide_lat = models.DecimalField(max_digits=9, decimal_places=6, null=True, blank=True)
    centroide_lon = models.DecimalField(max_digits=9, decimal_places=6, null=True, blank=True)
    kml_conteudo = models.TextField(blank=True, default="")
    motivo_alteracao = models.CharField(max_length=255, blank=True, default="")
    criado_por = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="talhao_vigencias_criadas",
    )
    criado_em = models.DateTimeField(auto_now_add=True)
    atualizado_em = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-data_inicio", "-criado_em"]
        verbose_name = "Vigência de Talhão Físico"
        verbose_name_plural = "Vigências de Talhões Físicos"

    def __str__(self):
        ini = self.data_inicio.strftime("%d/%m/%Y") if self.data_inicio else "Início"
        fim = self.data_fim.strftime("%d/%m/%Y") if self.data_fim else "Atual"
        return f"{self.talhao.codigo} ({ini} → {fim})"


class PivoTalhaoVigencia(models.Model):
    """Histórico temporal (SCD Type 2) de área, KML e vínculo físico de um Talhão / Subdivisão."""
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    pivo_talhao = models.ForeignKey(
        PivoTalhao,
        on_delete=models.CASCADE,
        related_name="vigencias",
        help_text="Subdivisão (Pivô Talhão) à qual esta vigência pertence",
    )
    pivo_fisico = models.ForeignKey(
        Talhao,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="subdivisoes_vigencias",
        help_text="Talhão físico pai nesta vigência",
    )
    data_inicio = models.DateField(null=True, blank=True, help_text="Data de início desta versão (vazio = desde sempre)")
    data_fim = models.DateField(null=True, blank=True, help_text="Data de fim desta versão (vazio = vigente atualmente)")
    area_ha = models.DecimalField(max_digits=10, decimal_places=2, default=0.0, blank=True)
    kml_nome = models.CharField(max_length=255, blank=True, default="")
    geojson_geometria = models.JSONField(null=True, blank=True)
    area_kml_ha = models.DecimalField(max_digits=10, decimal_places=2, null=True, blank=True)
    centroide_lat = models.DecimalField(max_digits=9, decimal_places=6, null=True, blank=True)
    centroide_lon = models.DecimalField(max_digits=9, decimal_places=6, null=True, blank=True)
    kml_conteudo = models.TextField(blank=True, default="")
    motivo_alteracao = models.CharField(max_length=255, blank=True, default="")
    criado_por = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="pivo_talhao_vigencias_criadas",
    )
    criado_em = models.DateTimeField(auto_now_add=True)
    atualizado_em = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-data_inicio", "-criado_em"]
        verbose_name = "Vigência de Talhão"
        verbose_name_plural = "Vigências de Talhões"

    def __str__(self):
        ini = self.data_inicio.strftime("%d/%m/%Y") if self.data_inicio else "Início"
        fim = self.data_fim.strftime("%d/%m/%Y") if self.data_fim else "Atual"
        return f"{self.pivo_talhao.codigo} ({ini} → {fim})"
