import json
from pathlib import Path
from django.core.management.base import BaseCommand
from apps.pivots.models import Talhao, PivoTalhao


def _dec(val):
    return str(val) if val is not None else None


class Command(BaseCommand):
    help = "Exporta Talhões Físicos (e opcionalmente Talhões/subdivisões com KML) com KML/GeoJSON para JSON portável."

    def add_arguments(self, parser):
        parser.add_argument(
            "arquivo_saida",
            nargs="?",
            default="talhoes_fisicos_kml.json",
            help="Caminho do arquivo JSON de saída (padrão: talhoes_fisicos_kml.json)",
        )
        parser.add_argument(
            "--incluir-subdivisoes",
            action="store_true",
            help="Inclui também PivoTalhao que possuem KML/GeoJSON próprio.",
        )

    def handle(self, *args, **options):
        saida = Path(options["arquivo_saida"])
        incluir_sub = options["incluir_subdivisoes"]

        talhoes_fisicos = []
        for t in Talhao.objects.select_related("fazenda").order_by("fazenda__filial", "codigo"):
            talhoes_fisicos.append({
                "fazenda_filial": t.fazenda.filial if t.fazenda else "",
                "fazenda_id_externo": t.fazenda.id_externo if t.fazenda else "",
                "fazenda_nome": t.fazenda.nome if t.fazenda else "",
                "codigo": t.codigo,
                "nome": t.nome,
                "descricao": t.descricao,
                "id_externo": t.id_externo,
                "area_ha": _dec(t.area_ha),
                "kml_nome": t.kml_nome,
                "geojson_geometria": t.geojson_geometria,
                "area_kml_ha": _dec(t.area_kml_ha),
                "centroide_lat": _dec(t.centroide_lat),
                "centroide_lon": _dec(t.centroide_lon),
                "kml_conteudo": t.kml_conteudo,
                "ativo": t.ativo,
            })

        pivos_talhoes = []
        if incluir_sub:
            qs_sub = (
                PivoTalhao.objects.select_related("fazenda", "pivo_fisico")
                .exclude(geojson_geometria__isnull=True)
                .order_by("fazenda__filial", "codigo")
            )
            for pt in qs_sub:
                pivos_talhoes.append({
                    "fazenda_filial": pt.fazenda.filial if pt.fazenda else "",
                    "fazenda_id_externo": pt.fazenda.id_externo if pt.fazenda else "",
                    "fazenda_nome": pt.fazenda.nome if pt.fazenda else "",
                    "pivo_fisico_codigo": pt.pivo_fisico.codigo if pt.pivo_fisico else "",
                    "codigo": pt.codigo,
                    "nome": pt.nome,
                    "descricao": pt.descricao,
                    "id_externo": pt.id_externo,
                    "id_externo_fisico": pt.id_externo_fisico,
                    "area_ha": _dec(pt.area_ha),
                    "kml_nome": pt.kml_nome,
                    "geojson_geometria": pt.geojson_geometria,
                    "area_kml_ha": _dec(pt.area_kml_ha),
                    "centroide_lat": _dec(pt.centroide_lat),
                    "centroide_lon": _dec(pt.centroide_lon),
                    "kml_conteudo": pt.kml_conteudo,
                    "ativo": pt.ativo,
                })

        payload = {
            "versao": 1,
            "talhoes_fisicos": talhoes_fisicos,
            "pivos_talhoes": pivos_talhoes,
        }

        saida.parent.mkdir(parents=True, exist_ok=True)
        saida.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")

        self.stdout.write(
            self.style.SUCCESS(
                f"Exportação concluída em '{saida}': {len(talhoes_fisicos)} talhão(ões) físico(s) e {len(pivos_talhoes)} subdivisão(ões) com KML."
            )
        )
