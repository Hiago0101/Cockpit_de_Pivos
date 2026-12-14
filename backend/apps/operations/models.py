import uuid
from django.db import models
from django.contrib.auth.models import User
from apps.pivots.models import Pivo, Fazenda, Talhao, Empresa, PivoTalhao

class Cultura(models.Model):
    """Culturas agrícolas cadastradas no sistema.
    Campos estritos:
      - ID do Sistema (id - UUIDField)
      - Descrição Abreviada (descricao_abreviada - DA_OCUPACAO no PIMS)
      - Descrição Completa (descricao - DE_OCUPACAO no PIMS)
      - ID Externo (id_externo - opcional, único quando informado)
      - Fazenda / Filial (fazenda - opcional, não amarrado)
    """
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    descricao_abreviada = models.CharField(
        max_length=100,
        blank=True,
        default="",
        help_text="Descrição abreviada da cultura (DA_OCUPACAO no PIMS)"
    )
    descricao = models.CharField(
        max_length=255,
        blank=False,
        default="",
        help_text="Descrição completa da cultura (DE_OCUPACAO no PIMS)"
    )
    id_externo = models.CharField(
        max_length=100,
        blank=True,
        default="",
        help_text="Identificador no PIMS (ID_OCUPACAO, opcional)"
    )
    cor = models.CharField(
        max_length=20,
        blank=True,
        default="#10B981",
        help_text="Cor hexadecimal da cultura para visualização no Gantt e Mapas"
    )
    imagem = models.TextField(
        blank=True,
        default="",
        help_text="Imagem da cultura em formato Base64 ou URL"
    )
    dias_ciclo = models.PositiveIntegerField(
        null=True,
        blank=True,
        default=None,
        help_text="Quantidade padrão de dias entre o plantio e a previsão de colheita desta cultura"
    )
    fazenda = models.ForeignKey(
        Fazenda,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="culturas",
        help_text="Fazenda / Filial vinculada (opcional)"
    )
    criado_em = models.DateTimeField(auto_now_add=True)
    atualizado_em = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["descricao"]
        verbose_name = "Cultura"
        verbose_name_plural = "Culturas"
        constraints = [
            models.UniqueConstraint(
                fields=["id_externo"],
                name="unique_cultura_id_externo",
                condition=models.Q(id_externo__gt=""),
            ),
        ]

    @property
    def nome(self):
        """Propriedade para compatibilidade com código que acessa cultura.nome."""
        return self.descricao

    @property
    def da_ocupacao(self):
        return self.descricao_abreviada

    @property
    def de_ocupacao(self):
        return self.descricao

    def save(self, *args, **kwargs):
        # 1. Forçar descrição completa e abreviada em maiúsculo
        if self.descricao:
            self.descricao = self.descricao.strip().upper()
        if self.descricao_abreviada:
            self.descricao_abreviada = self.descricao_abreviada.strip().upper()

        # 2. Limpeza e validação de duplicidade do ID PIMS (quando informado)
        if self.id_externo:
            self.id_externo = self.id_externo.strip()
            if self.id_externo:
                qs_pims = Cultura.objects.filter(id_externo__iexact=self.id_externo)
                if self.id:
                    qs_pims = qs_pims.exclude(id=self.id)
                if qs_pims.exists():
                    conflito = qs_pims.first()
                    from django.core.exceptions import ValidationError
                    raise ValidationError({
                        "id_externo": f"Já existe uma cultura com o ID Externo '{self.id_externo}' ({conflito.descricao})."
                    })

        super().save(*args, **kwargs)

    def __str__(self):
        if self.descricao_abreviada and self.descricao != self.descricao_abreviada:
            return f"{self.descricao_abreviada} - {self.descricao}"
        return self.descricao

class Variedade(models.Model):
    """Variedade de cultura agrícola (ex: sementes/híbridos vinculados a uma Cultura/Ocupação)."""
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    id_externo = models.CharField(
        max_length=100,
        blank=True,
        default="",
        help_text="Identificador no PIMS (ID_VARIEDADE)"
    )
    descricao = models.CharField(
        max_length=255,
        default="",
        help_text="Descrição da variedade (DE_VARIEDADE no PIMS)"
    )
    cultura = models.ForeignKey(
        Cultura,
        on_delete=models.CASCADE,
        related_name="variedades",
        help_text="Cultura agrícola vinculada (ID_OCUPACAO no PIMS)"
    )
    dias_ciclo = models.PositiveIntegerField(
        null=True,
        blank=True,
        default=None,
        help_text="Quantidade padrão de dias entre o plantio e a previsão de colheita desta variedade"
    )
    ativo = models.BooleanField(default=True)
    criado_em = models.DateTimeField(auto_now_add=True)
    atualizado_em = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["descricao"]
        verbose_name = "Variedade"
        verbose_name_plural = "Variedades"
        constraints = [
            models.UniqueConstraint(
                fields=["id_externo"],
                name="unique_variedade_id_externo",
                condition=models.Q(id_externo__gt=""),
            ),
        ]

    def save(self, *args, **kwargs):
        if self.descricao:
            self.descricao = self.descricao.strip().upper()
        if self.id_externo:
            self.id_externo = self.id_externo.strip()
        super().save(*args, **kwargs)

    def __str__(self):
        cultura_desc = self.cultura.descricao if self.cultura else ""
        if cultura_desc:
            return f"{self.descricao} ({cultura_desc})"
        return self.descricao

class Safra(models.Model):
    """Ano agrícola ou ciclo de safra/safrinha."""
    STATUS_CHOICES = [
        ("PLANEJADA", "Planejada"),
        ("EM_ANDAMENTO", "Em Andamento"),
        ("CONCLUIDA", "Concluída"),
        ("CANCELADA", "Cancelada"),
    ]

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    id_externo = models.CharField(max_length=50, blank=True, default="", help_text="Identificador no PIMS (ID_SAFRA)")
    nome = models.CharField(max_length=50, unique=True, help_text="Safra no padrão AA/AA (ex: 25/26 - DA_SAFRA)")
    descricao = models.CharField(max_length=150, blank=True, default="", help_text="Descrição da safra no PIMS (DE_SAFRA)")
    data_inicio = models.DateField(null=True, blank=True, help_text="Data de início (DT_INI_SAFRA)")
    data_fim = models.DateField(null=True, blank=True, help_text="Data de término (DT_FIM_SAFRA)")
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default="EM_ANDAMENTO", blank=True)
    ativa = models.BooleanField(default=True)
    observacoes = models.TextField(blank=True, default="")
    fazenda = models.ForeignKey(Fazenda, on_delete=models.SET_NULL, null=True, blank=True, related_name="safras")
    empresa = models.ForeignKey(Empresa, on_delete=models.SET_NULL, null=True, blank=True, related_name="safras")
    criado_em = models.DateTimeField(auto_now_add=True, null=True)
    atualizado_em = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-nome"]
        verbose_name = "Safra"
        verbose_name_plural = "Safras"

    def __str__(self):
        return self.nome

class Ciclo(models.Model):
    """Ciclo de produção agrícola."""
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    descricao = models.CharField(
        max_length=255,
        default="",
        help_text="Descrição do ciclo"
    )
    cor = models.CharField(
        max_length=20,
        blank=True,
        default="#10B981",
        help_text="Cor hexadecimal do ciclo para visualização no Planejamento"
    )
    ativo = models.BooleanField(default=True)
    criado_em = models.DateTimeField(auto_now_add=True)
    atualizado_em = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["descricao"]
        verbose_name = "Ciclo"
        verbose_name_plural = "Ciclos"

    def save(self, *args, **kwargs):
        if self.descricao:
            self.descricao = self.descricao.strip().upper()
        super().save(*args, **kwargs)

    def __str__(self):
        return self.descricao or str(self.id)

class Parceiro(models.Model):
    """Parceiro agrícola (cliente/fornecedor) associado aos plantios e talhões."""
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    nome = models.CharField(max_length=255, help_text="Nome do parceiro (A1_NOME / A2_NOME)")
    cpf_cnpj = models.CharField(max_length=30, blank=True, default="", help_text="CPF ou CNPJ do parceiro (A1_CGC / A2_CGC)")
    id_externo = models.CharField(max_length=100, blank=True, default="", help_text="ID externo R_E_C_N_O_ no banco Oracle/Protheus")
    cor = models.CharField(
        max_length=20,
        blank=True,
        default="#3B82F6",
        help_text="Cor hexadecimal do parceiro para visualização no Gantt e Mapas"
    )
    descricao = models.TextField(blank=True, default="", help_text="Descrição ou observações do parceiro")
    logo = models.TextField(blank=True, null=True, default=None, help_text="Logo do parceiro em Base64 ou URL")
    ativo = models.BooleanField(default=True)
    criado_em = models.DateTimeField(auto_now_add=True)
    atualizado_em = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["nome"]
        verbose_name = "Parceiro"
        verbose_name_plural = "Parceiros"

    def save(self, *args, **kwargs):
        if self.nome:
            self.nome = self.nome.strip()
        if self.cpf_cnpj:
            self.cpf_cnpj = self.cpf_cnpj.strip()
        if self.id_externo:
            self.id_externo = str(self.id_externo).strip()
        super().save(*args, **kwargs)

    def __str__(self):
        return self.nome

class PlanoOperacional(models.Model):
    """Planejamento agrícola que associa ciclo, safra, cultura, fazenda, talhão e pivô."""
    STATUS_CHOICES = [
        ("RASCUNHO", "Rascunho"),
        ("PLANEJADO", "Planejado"),
        ("FINALIZADO", "Plantado"),
        ("COLHIDO", "Colhido"),
        ("EM_ANDAMENTO", "Em Andamento"),
        ("CONCLUIDO", "Concluído"),
        ("CANCELADO", "Cancelado"),
    ]

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    id_externo = models.CharField(
        max_length=100,
        blank=True,
        default="",
        help_text="Identificador único no sistema externo / PIMS (ID_ORDEM / ID_PLANO)"
    )
    codigo_talhao_externo = models.CharField(
        max_length=80,
        blank=True,
        default="",
        help_text="Código do talhão/pivô de origem externa (ex: CD_UPNIVEL3) quando sem talhão físico vinculado"
    )
    ciclo = models.ForeignKey(
        Ciclo,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="planos",
        help_text="Ciclo Agrícola"
    )
    safra = models.ForeignKey(Safra, on_delete=models.PROTECT, null=True, blank=True, related_name="planos")
    cultura = models.ForeignKey(Cultura, on_delete=models.PROTECT, null=True, blank=True, related_name="planos")
    variedade = models.ForeignKey(
        Variedade,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="planos",
        help_text="Variedade da cultura associada"
    )
    parceiro = models.ForeignKey(
        Parceiro,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="planos",
        help_text="Parceiro agrícola associado ao plantio"
    )
    fazenda = models.ForeignKey(Fazenda, on_delete=models.PROTECT, null=True, blank=True, related_name="planos_agricolas")
    talhao = models.ForeignKey(Talhao, on_delete=models.SET_NULL, null=True, blank=True, related_name="planos", help_text="Pivô Físico associado")
    pivo_talhao = models.ForeignKey(PivoTalhao, on_delete=models.SET_NULL, null=True, blank=True, related_name="planos", help_text="Pivô Talhão (subdivisão agronômica) selecionado como unidade de cultivo")
    pivo = models.ForeignKey(Pivo, on_delete=models.SET_NULL, null=True, blank=True, related_name="planos")
    
    data_plantio = models.DateField(help_text="Data prevista do plantio")
    data_colheita_prevista = models.DateField(null=True, blank=True, help_text="Data prevista da colheita")
    data_plantio_real = models.DateField(null=True, blank=True, help_text="Data efetiva do plantio")
    data_colheita_real = models.DateField(null=True, blank=True, help_text="Data efetiva da colheita")
    area_planejada_ha = models.DecimalField(max_digits=10, decimal_places=2, default=0.00)
    lamina_total_planejada_mm = models.DecimalField(max_digits=7, decimal_places=2, default=450.00)
    lamina_acumulada_realizada_mm = models.DecimalField(max_digits=7, decimal_places=2, default=0.00)
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default="PLANEJADO")
    permite_sobreposicao = models.BooleanField(default=False, help_text="Indica se eventual sobreposição de datas foi autorizada")
    justificativa_sobreposicao = models.TextField(blank=True, default="", help_text="Justificativa auditável para autorização de sobreposição")
    autorizado_por = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True, related_name="planos_autorizados")
    observacoes = models.TextField(blank=True, default="")
    geojson_snapshot = models.JSONField(
        null=True,
        blank=True,
        help_text="Cópia histórica da geometria GeoJSON do talhão no momento do planejamento (preserva o formato da safra no Mapa)",
    )
    criado_em = models.DateTimeField(auto_now_add=True)
    atualizado_em = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-data_plantio"]
        verbose_name = "Plano Operacional"
        verbose_name_plural = "Planos Operacionais"

    def save(self, *args, **kwargs):
        if self.pivo_talhao:
            if not self.fazenda:
                self.fazenda = self.pivo_talhao.fazenda
            if not self.talhao and self.pivo_talhao.pivo_fisico:
                self.talhao = self.pivo_talhao.pivo_fisico
            if not self.pivo and self.pivo_talhao.pivo_fisico:
                pivo_match = Pivo.objects.filter(
                    fazenda=self.pivo_talhao.fazenda,
                    talhao=self.pivo_talhao.pivo_fisico
                ).first()
                if pivo_match:
                    self.pivo = pivo_match
        elif not self.fazenda:
            if self.pivo:
                self.fazenda = self.pivo.fazenda
            elif self.talhao:
                self.fazenda = self.talhao.fazenda
        # Congela o snapshot histórico da geometria na primeira gravação (preserva divisões passadas no Mapa)
        if not self.geojson_snapshot:
            if self.pivo_talhao and self.pivo_talhao.geojson_geometria:
                self.geojson_snapshot = self.pivo_talhao.geojson_geometria
            elif not self.pivo_talhao and self.talhao and self.talhao.geojson_geometria:
                self.geojson_snapshot = self.talhao.geojson_geometria
        super().save(*args, **kwargs)

    def __str__(self):
        alvo = (
            self.pivo_talhao.codigo if self.pivo_talhao
            else (self.pivo.codigo if self.pivo
            else (self.talhao.codigo if self.talhao
            else (self.fazenda.nome if self.fazenda else "Área")))
        )
        cultura_desc = self.cultura.nome if self.cultura else "Sem cultura"
        safra_desc = (
            self.safra.nome if self.safra
            else (self.ciclo.descricao if self.ciclo else "Sem safra")
        )
        return f"{alvo} - {cultura_desc} ({safra_desc})"

class RegistroIrrigacao(models.Model):
    """Registro histórico de evento de irrigação com proteção por client_op_id."""
    ORIGEM_CHOICES = [
        ("WEB", "Aplicação Web"),
        ("MOBILE_OFFLINE", "Aplicativo Mobile (Offline Sync)"),
        ("TELEMETRIA", "Telemetria Automática"),
    ]

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    client_op_id = models.UUIDField(unique=True, null=True, blank=True, help_text="Chave de idempotência enviada pelo mobile")
    pivo = models.ForeignKey(Pivo, on_delete=models.CASCADE, related_name="irrigações")
    plano_operacional = models.ForeignKey(PlanoOperacional, on_delete=models.SET_NULL, null=True, blank=True, related_name="irrigações")
    operador = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True, related_name="irrigações_operadas")
    
    inicio_em = models.DateTimeField()
    fim_em = models.DateTimeField(null=True, blank=True)
    percentimetro = models.PositiveSmallIntegerField(default=100)
    lamina_aplicada_mm = models.DecimalField(max_digits=6, decimal_places=2, default=0.00)
    angulo_inicial_graus = models.DecimalField(max_digits=5, decimal_places=2, default=0.00)
    angulo_final_graus = models.DecimalField(max_digits=5, decimal_places=2, default=360.00)
    sentido = models.CharField(max_length=20, default="HORARIO")
    
    hidrometro_inicial_m3 = models.DecimalField(max_digits=12, decimal_places=2, null=True, blank=True)
    hidrometro_final_m3 = models.DecimalField(max_digits=12, decimal_places=2, null=True, blank=True)
    consumo_kwh = models.DecimalField(max_digits=10, decimal_places=2, null=True, blank=True)
    tarifa_aplicada = models.CharField(max_length=50, default="FORA_PONTA")
    origem = models.CharField(max_length=30, choices=ORIGEM_CHOICES, default="WEB")
    observacoes = models.TextField(blank=True, default="")
    
    criado_em = models.DateTimeField(auto_now_add=True)
    atualizado_em = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-inicio_em"]
        verbose_name = "Registro de Irrigação"
        verbose_name_plural = "Registros de Irrigação"

    def __str__(self):
        return f"{self.pivo.codigo} - {self.lamina_aplicada_mm}mm em {self.inicio_em.strftime('%d/%m/%Y %H:%M')}"

class AlertaSeveridade(models.TextChoices):
    INFO = "INFO", "Informativo"
    ATENCAO = "ATENCAO", "Atenção Operacional"
    CRITICO = "CRITICO", "Crítico / Parada de Emergência"

class Alerta(models.Model):
    """Alertas operacionais do pivô (pressão, alinhamento, energia, lâmina)."""
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    pivo = models.ForeignKey(Pivo, on_delete=models.CASCADE, related_name="alertas")
    tipo = models.CharField(max_length=60, default="PRESSAO_ANORMAL")
    severidade = models.CharField(max_length=20, choices=AlertaSeveridade.choices, default=AlertaSeveridade.ATENCAO)
    titulo = models.CharField(max_length=150)
    mensagem = models.TextField()
    gerado_em = models.DateTimeField(auto_now_add=True)
    reconhecido_em = models.DateTimeField(null=True, blank=True)
    reconhecido_por = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True, related_name="alertas_reconhecidos")
    resolvido_em = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-gerado_em"]
        verbose_name = "Alerta Operacional"
        verbose_name_plural = "Alertas Operacionais"

    def __str__(self):
        return f"[{self.severidade}] {self.pivo.codigo} - {self.titulo}"

class TipoOportunidade(models.TextChoices):
    TARIFA_NOTURNA = "TARIFA_NOTURNA", "Tarifa Fora de Ponta Noturna"
    PLANTIO_IDEAL = "PLANTIO_IDEAL", "Janela Ideal de Plantio"
    IRRIGACAO_OTIMA = "IRRIGACAO_OTIMA", "Janela Ótima de Irrigação"
    COLHEITA_PREVISTA = "COLHEITA_PREVISTA", "Janela de Colheita Estimada"
    MANUTENCAO_PREVENTIVA = "MANUTENCAO_PREVENTIVA", "Manutenção Preventiva"
    OUTRO = "OUTRO", "Operacional / Outro"

class PrioridadeOportunidade(models.TextChoices):
    BAIXA = "BAIXA", "Baixa"
    MEDIA = "MEDIA", "Média"
    ALTA = "ALTA", "Alta"
    CRITICA = "CRITICA", "Crítica"

class SituacaoOportunidade(models.TextChoices):
    DETECTADA = "DETECTADA", "Detectada"
    RECONHECIDA = "RECONHECIDA", "Reconhecida"
    RESOLVIDA = "RESOLVIDA", "Resolvida"
    DESCARTADA = "DESCARTADA", "Descartada"

class OrigemOportunidade(models.TextChoices):
    MANUAL = "MANUAL", "Registro Manual"
    REGRA_INTERNA = "REGRA_INTERNA", "Regra Interna do Sistema"
    INTEGRACAO_EXTERNA = "INTEGRACAO_EXTERNA", "Integração Externa"

class JanelaOportunidade(models.Model):
    """Recomendações e janelas operacionais agrícolas (tarifárias, plantio, lâmina, colheita)."""
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    
    titulo = models.CharField(max_length=150, default="Oportunidade Operacional")
    descricao = models.TextField(blank=True, default="")
    tipo = models.CharField(max_length=40, choices=TipoOportunidade.choices, default=TipoOportunidade.TARIFA_NOTURNA)
    prioridade = models.CharField(max_length=20, choices=PrioridadeOportunidade.choices, default=PrioridadeOportunidade.MEDIA)
    status = models.CharField(max_length=20, choices=SituacaoOportunidade.choices, default=SituacaoOportunidade.DETECTADA)
    origem = models.CharField(max_length=30, choices=OrigemOportunidade.choices, default=OrigemOportunidade.REGRA_INTERNA)
    
    inicio_previsto = models.DateTimeField()
    fim_previsto = models.DateTimeField()
    
    # Vínculos com entidades estruturais e agrícolas
    empresa = models.ForeignKey(Empresa, on_delete=models.SET_NULL, null=True, blank=True, related_name="janelas_oportunidade")
    fazenda = models.ForeignKey(Fazenda, on_delete=models.PROTECT, null=True, blank=True, related_name="janelas_oportunidade")
    talhao = models.ForeignKey(Talhao, on_delete=models.SET_NULL, null=True, blank=True, related_name="janelas_oportunidade")
    pivo = models.ForeignKey(Pivo, on_delete=models.CASCADE, null=True, blank=True, related_name="janelas_oportunidade")
    cultura = models.ForeignKey(Cultura, on_delete=models.SET_NULL, null=True, blank=True, related_name="janelas_oportunidade")
    safra = models.ForeignKey(Safra, on_delete=models.SET_NULL, null=True, blank=True, related_name="janelas_oportunidade")
    plano_operacional = models.ForeignKey(PlanoOperacional, on_delete=models.SET_NULL, null=True, blank=True, related_name="janelas_oportunidade")
    
    # Justificativas técnicas e rastreabilidade
    justificativa = models.TextField(blank=True, default="", help_text="Evidência ou justificativa técnica da oportunidade")
    motivo_descarte = models.TextField(blank=True, default="", help_text="Motivo caso a oportunidade seja descartada")
    
    # Campos legados mantidos para compatibilidade
    motivo = models.CharField(max_length=150, blank=True, default="Tarifa Fora de Ponta Noturna")
    tarifa_vigente = models.CharField(max_length=50, blank=True, default="REDUZIDA_NOTURNA")
    economia_estimada_reais = models.DecimalField(max_digits=8, decimal_places=2, default=0.00)
    recomendacao = models.TextField(blank=True, default="")
    aproveitada = models.BooleanField(default=False)
    
    # Autoria e ciclo de vida
    autor = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True, related_name="oportunidades_criadas")
    reconhecido_por = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True, related_name="oportunidades_reconhecidas")
    reconhecido_em = models.DateTimeField(null=True, blank=True)
    resolvido_por = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True, related_name="oportunidades_resolvidas")
    resolvido_em = models.DateTimeField(null=True, blank=True)
    descartado_por = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True, related_name="oportunidades_descartadas")
    descartado_em = models.DateTimeField(null=True, blank=True)
    
    criado_em = models.DateTimeField(auto_now_add=True, null=True)
    atualizado_em = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-prioridade", "inicio_previsto"]
        verbose_name = "Janela de Oportunidade"
        verbose_name_plural = "Janelas de Oportunidade"

    def __str__(self):
        alvo = self.pivo.codigo if self.pivo else (self.talhao.codigo if self.talhao else (self.fazenda.nome if self.fazenda else "Área"))
        return f"[{self.get_prioridade_display()}] {self.titulo} ({alvo})"

    @property
    def is_vencida(self):
        from django.utils import timezone
        return (
            bool(self.fim_previsto)
            and self.fim_previsto < timezone.now()
            and self.status in [SituacaoOportunidade.DETECTADA, SituacaoOportunidade.RECONHECIDA]
        )

    def clean(self):
        super().clean()
        from django.core.exceptions import ValidationError
        
        if self.inicio_previsto and self.fim_previsto:
            if self.fim_previsto < self.inicio_previsto:
                raise ValidationError({"fim_previsto": "A data/hora de término da janela não pode ser anterior ao início."})
        
        # Dedução automática de contexto hierárquico
        if self.pivo and not self.fazenda:
            self.fazenda = self.pivo.fazenda
        if self.talhao and not self.fazenda:
            self.fazenda = self.talhao.fazenda
        if self.plano_operacional and not self.fazenda:
            self.fazenda = self.plano_operacional.fazenda
        if self.fazenda and not self.empresa:
            self.empresa = self.fazenda.empresa
            
        if self.plano_operacional:
            if not self.cultura:
                self.cultura = self.plano_operacional.cultura
            if not self.safra:
                self.safra = self.plano_operacional.safra
            if not self.pivo and self.plano_operacional.pivo:
                self.pivo = self.plano_operacional.pivo
            if not self.talhao and self.plano_operacional.talhao:
                self.talhao = self.plano_operacional.talhao
                
        # Consistência entre fazenda e outras entidades
        if self.fazenda:
            if self.pivo and self.pivo.fazenda_id != self.fazenda_id:
                raise ValidationError({"pivo": f"O pivô '{self.pivo.codigo}' pertence à fazenda '{self.pivo.fazenda.nome}', incompatível com a fazenda vinculada."})
            if self.talhao and self.talhao.fazenda_id != self.fazenda_id:
                raise ValidationError({"talhao": f"O talhão '{self.talhao.codigo}' pertence à fazenda '{self.talhao.fazenda.nome}', incompatível com a fazenda vinculada."})
            if self.plano_operacional and self.plano_operacional.fazenda_id and self.plano_operacional.fazenda_id != self.fazenda_id:
                raise ValidationError({"plano_operacional": "O plano operacional selecionado pertence a outra fazenda."})
            if self.safra and self.safra.fazenda_id and self.safra.fazenda_id != self.fazenda_id:
                raise ValidationError({"safra": "A safra selecionada é restrita a outra fazenda."})
                
        if self.empresa and self.fazenda and self.fazenda.empresa_id:
            if self.fazenda.empresa_id != self.empresa_id:
                raise ValidationError({"empresa": "A fazenda selecionada não pertence à empresa informada."})

    def save(self, *args, **kwargs):
        if not self.titulo or self.titulo == "Oportunidade Operacional":
            if self.motivo and self.motivo != "Tarifa Fora de Ponta Noturna":
                self.titulo = self.motivo
            else:
                self.titulo = f"Janela: {self.get_tipo_display()}"
        if not self.motivo:
            self.motivo = self.titulo
        self.aproveitada = (self.status == SituacaoOportunidade.RESOLVIDA)
        self.clean()
        super().save(*args, **kwargs)


class GrupoProduto(models.Model):
    """Cadastro de Grupos de Produto (ex: Herbicidas, Fungicidas, Adubos, Sementes)."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    codigo = models.CharField(
        max_length=50,
        unique=True,
        help_text="Código identificador único do grupo de produto",
    )
    descricao = models.CharField(
        max_length=255,
        help_text="Descrição completa do grupo de produto",
    )
    id_externo = models.CharField(
        max_length=100,
        blank=True,
        default="",
        help_text="Identificador único do grupo de produto no sistema externo (opcional)",
    )
    ativo = models.BooleanField(default=True)
    criado_em = models.DateTimeField(auto_now_add=True)
    atualizado_em = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["codigo", "descricao"]
        verbose_name = "Grupo de Produto"
        verbose_name_plural = "Grupos de Produto"
        constraints = [
            models.UniqueConstraint(
                fields=["id_externo"],
                name="unique_grupoproduto_id_externo",
                condition=models.Q(id_externo__gt=""),
            ),
        ]

    def save(self, *args, **kwargs):
        if self.codigo:
            self.codigo = self.codigo.strip().upper()
        if self.descricao:
            self.descricao = self.descricao.strip().upper()
        if self.id_externo:
            self.id_externo = self.id_externo.strip()
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.codigo} - {self.descricao}"


class Produto(models.Model):
    """Cadastro de Produtos / Insumos agrícolas vinculados a um Grupo de Produto."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    codigo = models.CharField(
        max_length=50,
        unique=True,
        help_text="Código identificador único do produto",
    )
    descricao = models.CharField(
        max_length=255,
        help_text="Descrição completa do produto",
    )
    grupo_produto = models.ForeignKey(
        GrupoProduto,
        on_delete=models.PROTECT,
        related_name="produtos",
        help_text="Grupo de produto ao qual este produto pertence",
    )
    id_externo = models.CharField(
        max_length=100,
        blank=True,
        default="",
        help_text="Identificador único do produto no sistema externo (opcional)",
    )
    ativo = models.BooleanField(default=True)
    criado_em = models.DateTimeField(auto_now_add=True)
    atualizado_em = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["codigo", "descricao"]
        verbose_name = "Produto"
        verbose_name_plural = "Produtos"
        constraints = [
            models.UniqueConstraint(
                fields=["id_externo"],
                name="unique_produto_id_externo",
                condition=models.Q(id_externo__gt=""),
            ),
        ]

    def save(self, *args, **kwargs):
        if self.codigo:
            self.codigo = self.codigo.strip().upper()
        if self.descricao:
            self.descricao = self.descricao.strip().upper()
        if self.id_externo:
            self.id_externo = self.id_externo.strip()
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.codigo} - {self.descricao}"


class TipoOperacao(models.TextChoices):
    MANUAL = "MANUAL", "Manual"
    MECANIZADO = "MECANIZADO", "Mecanizado"
    SEMI_MECANIZADA = "SEMI_MECANIZADA", "Semi-mecanizada"


class Operacao(models.Model):
    """Cadastro de Operações Agrícolas (Manual, Mecanizado ou Semi-mecanizada)."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    codigo = models.CharField(
        max_length=50,
        unique=True,
        help_text="Código identificador único da operação",
    )
    descricao = models.CharField(
        max_length=255,
        help_text="Descrição completa da operação",
    )
    tipo = models.CharField(
        max_length=20,
        choices=TipoOperacao.choices,
        default=TipoOperacao.MECANIZADO,
        help_text="Classificação da operação (Manual, Mecanizado ou Semi-mecanizada)",
    )
    id_externo = models.CharField(
        max_length=100,
        blank=True,
        default="",
        help_text="Identificador único da operação no sistema externo (opcional)",
    )
    ativo = models.BooleanField(default=True)
    criado_em = models.DateTimeField(auto_now_add=True)
    atualizado_em = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["codigo", "descricao"]
        verbose_name = "Operação"
        verbose_name_plural = "Operações"
        constraints = [
            models.UniqueConstraint(
                fields=["id_externo"],
                name="unique_operacao_id_externo",
                condition=models.Q(id_externo__gt=""),
            ),
        ]

    def save(self, *args, **kwargs):
        if self.codigo:
            self.codigo = self.codigo.strip().upper()
        if self.descricao:
            self.descricao = self.descricao.strip().upper()
        if self.id_externo:
            self.id_externo = self.id_externo.strip()
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.codigo} - {self.descricao}"

