from datetime import date
from django.test import TestCase
from django.contrib.auth.models import User
from rest_framework.exceptions import ValidationError
from apps.core.models import ParametroSistema
from apps.pivots.models import Fazenda, Talhao, Pivo
from apps.operations.models import Cultura, Safra, Ciclo, PlanoOperacional
from apps.operations.services import validar_sobreposicao_plano, calcular_cronograma_disponibilidade


class ParametrosESobreposicaoTestCase(TestCase):
    def setUp(self):
        self.user = User.objects.create_user(username="agronomo", email="agronomo@farroupilha.com.br")
        self.fazenda = Fazenda.objects.create(nome="Fazenda Farroupilha", filial="010101")
        self.talhao_fisico = Talhao.objects.create(
            fazenda=self.fazenda,
            codigo="PIVO 01",
            nome="Pivô Central 01",
            area_ha=100.0,
        )
        self.safra = Safra.objects.create(nome="25/26", data_inicio=date(2025, 10, 1), data_fim=date(2026, 9, 30))
        self.ciclo1 = Ciclo.objects.create(descricao="1º Ciclo")
        self.ciclo2 = Ciclo.objects.create(descricao="2º Ciclo")
        self.soja = Cultura.objects.create(descricao="Soja", cor="#10B981")
        self.milho = Cultura.objects.create(descricao="Milho", cor="#F59E0B")

        # Configura parâmetro de 5 dias de sobreposição
        ParametroSistema.objects.update_or_create(
            chave="dias_sobreposicao_maximo",
            defaults={
                "nome": "Dias de Sobreposição Permitidos",
                "descricao": "Tolerância máxima de dias entre safras consecutivas no mesmo pivô",
                "tipo": "INTEGER",
                "valor": "5",
                "categoria": "PLANEJAMENTO",
            }
        )

    def test_parametro_sistema_get_valor(self):
        val = ParametroSistema.get_valor("dias_sobreposicao_maximo", default=0)
        self.assertEqual(val, 5)

    def test_sobreposicao_dentro_da_tolerancia_autorizada_automaticamente(self):
        # Plano 1: Colheita prevista em 10/05/2026
        p1 = PlanoOperacional.objects.create(
            fazenda=self.fazenda,
            talhao=self.talhao_fisico,
            safra=self.safra,
            ciclo=self.ciclo1,
            cultura=self.soja,
            area_planejada_ha=100.0,
            data_plantio=date(2026, 1, 15),
            data_colheita_prevista=date(2026, 5, 10),
            status="PLANEJADO",
        )

        # Plano 2: Plantio em 06/05/2026 (4 dias de sobreposição em relação a 10/05)
        # Com tolerância de 5 dias, 4 <= 5 -> DEVE ser permitido sem lançar ValidationError
        attrs = {
            "fazenda": self.fazenda,
            "talhao": self.talhao_fisico,
            "safra": self.safra,
            "ciclo": self.ciclo2,
            "cultura": self.milho,
            "area_planejada_ha": 100.0,
            "data_plantio": date(2026, 5, 6),
            "data_colheita_prevista": date(2026, 9, 15),
        }
        validar_sobreposicao_plano(attrs, user=self.user)
        self.assertTrue(attrs.get("permite_sobreposicao"))

    def test_sobreposicao_acima_da_tolerancia_bloqueia_sem_autorizacao(self):
        # Plano 1: Colheita prevista em 10/05/2026
        PlanoOperacional.objects.create(
            fazenda=self.fazenda,
            talhao=self.talhao_fisico,
            safra=self.safra,
            ciclo=self.ciclo1,
            cultura=self.soja,
            area_planejada_ha=100.0,
            data_plantio=date(2026, 1, 15),
            data_colheita_prevista=date(2026, 5, 10),
            status="PLANEJADO",
        )

        # Plano 2: Plantio em 01/05/2026 (9 dias de sobreposição, excede tolerância de 5 dias)
        attrs = {
            "fazenda": self.fazenda,
            "talhao": self.talhao_fisico,
            "safra": self.safra,
            "ciclo": self.ciclo2,
            "cultura": self.milho,
            "area_planejada_ha": 100.0,
            "data_plantio": date(2026, 5, 1),
            "data_colheita_prevista": date(2026, 9, 15),
            "permite_sobreposicao": False,
        }
        with self.assertRaises(ValidationError) as ctx:
            validar_sobreposicao_plano(attrs, user=self.user)
        self.assertIn("conflito_sobreposicao", ctx.exception.detail)

    def test_culturas_simultaneas_no_mesmo_pivo_com_autorizacao(self):
        # Plano 1: Soja (50 ha)
        p1 = PlanoOperacional.objects.create(
            fazenda=self.fazenda,
            talhao=self.talhao_fisico,
            safra=self.safra,
            ciclo=self.ciclo1,
            cultura=self.soja,
            area_planejada_ha=50.0,
            data_plantio=date(2026, 1, 15),
            data_colheita_prevista=date(2026, 5, 10),
            status="PLANEJADO",
            permite_sobreposicao=True,
            justificativa_sobreposicao="Duas culturas simultâneas no pivô",
        )

        # Plano 2: Milho (50 ha) simultâneo no mesmo pivô físico
        p2 = PlanoOperacional.objects.create(
            fazenda=self.fazenda,
            talhao=self.talhao_fisico,
            safra=self.safra,
            ciclo=self.ciclo1,
            cultura=self.milho,
            area_planejada_ha=50.0,
            data_plantio=date(2026, 1, 20),
            data_colheita_prevista=date(2026, 5, 20),
            status="PLANEJADO",
            permite_sobreposicao=True,
            justificativa_sobreposicao="Duas culturas simultâneas no pivô",
        )

        cronograma = calcular_cronograma_disponibilidade([p1, p2])
        # Não deve haver conflitos acusados pois foram devidamente autorizados/consorciados
        self.assertEqual(len(cronograma["conflitos"]), 0)
        self.assertEqual(cronograma["dias_tolerancia_sobreposicao"], 5)
