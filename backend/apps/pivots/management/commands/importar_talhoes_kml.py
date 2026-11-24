import json
from decimal import Decimal
from pathlib import Path
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from apps.pivots.models import Fazenda, Talhao, PivoTalhao


def _to_dec(val, default=None):
    if val in (None, ""):
        return default
    return Decimal(str(val))


def _encontrar_fazenda(filial: str, id_externo: str, nome: str, criar_se_faltar: bool = False):
    filial = (filial or "").strip()
    id_externo = (id_externo or "").strip()
    nome = (nome or "").strip()

    fazenda = None
    if filial:
        fazenda = Fazenda.objects.filter(filial=filial[:6]).first()
    if not fazenda and id_externo:
        fazenda = Fazenda.objects.filter(id_externo=id_externo[:50]).first()
    if not fazenda and nome:
        fazenda = Fazenda.objects.filter(nome__iexact=nome[:150]).first()

    if not fazenda and criar_se_faltar and (nome or filial):
        fazenda = Fazenda.objects.create(
            nome=(nome or f"FAZENDA {filial}")[:150],
            filial=filial[:6],
            codigo=(filial or id_externo)[:50],
            id_externo=id_externo[:50],
            ativo=True,
        )
    return fazenda


class Command(BaseCommand):
    help = "Importa Talhões Físicos (e subdivisões com KML) a partir de um JSON gerado por exportar_talhoes_kml."

    def add_arguments(self, parser):
        parser.add_argument(
            "arquivo_entrada",
            nargs="?",
            default="talhoes_fisicos_kml.json",
            help="Caminho do arquivo JSON de entrada (padrão: talhoes_fisicos_kml.json)",
        )
        parser.add_argument(
            "--criar-fazendas",
            action="store_true",
            help="Cria automaticamente a fazenda caso ela ainda não esteja cadastrada no banco de destino.",
        )
        parser.add_argument(
            "--somente-fisicos",
            action="store_true",
            help="Importa apenas os Talhões Físicos, ignorando subdivisões (pivos_talhoes).",
        )

    def handle(self, *args, **options):
        entrada = Path(options["arquivo_entrada"])
        if not entrada.exists():
            raise CommandError(f"Arquivo não encontrado: {entrada}")

        dados = json.loads(entrada.read_text(encoding="utf-8"))
        criar_fazendas = options["criar_fazendas"]
        somente_fisicos = options["somente_fisicos"]

        fisicos = dados.get("talhoes_fisicos", [])
        subdivisoes = [] if somente_fisicos else dados.get("pivos_talhoes", [])

        criados_f = atualizados_f = ignorados_f = 0
        criados_s = atualizados_s = ignorados_s = 0
        fazendas_faltando = set()

        for item in fisicos:
            fazenda = _encontrar_fazenda(
                item.get("fazenda_filial", ""),
                item.get("fazenda_id_externo", ""),
                item.get("fazenda_nome", ""),
                criar_se_faltar=criar_fazendas,
            )
            if not fazenda:
                ignorados_f += 1
                fazendas_faltando.add(f"{item.get('fazenda_filial')} - {item.get('fazenda_nome')}")
                continue

            codigo = (item.get("codigo") or "").strip().upper()[:50]
            if not codigo:
                ignorados_f += 1
                continue

            defaults = {
                "nome": (item.get("nome") or codigo)[:100],
                "descricao": (item.get("descricao") or codigo)[:255],
                "id_externo": (item.get("id_externo") or "")[:50],
                "area_ha": _to_dec(item.get("area_ha"), Decimal("0.00")),
                "kml_nome": (item.get("kml_nome") or "")[:255],
                "geojson_geometria": item.get("geojson_geometria"),
                "area_kml_ha": _to_dec(item.get("area_kml_ha"), None),
                "centroide_lat": _to_dec(item.get("centroide_lat"), None),
                "centroide_lon": _to_dec(item.get("centroide_lon"), None),
                "kml_conteudo": item.get("kml_conteudo") or "",
                "ativo": bool(item.get("ativo", True)),
            }

            with transaction.atomic():
                obj, created = Talhao.objects.update_or_create(
                    fazenda=fazenda,
                    codigo=codigo,
                    defaults=defaults,
                )
                if created:
                    criados_f += 1
                else:
                    atualizados_f += 1

        for item in subdivisoes:
            fazenda = _encontrar_fazenda(
                item.get("fazenda_filial", ""),
                item.get("fazenda_id_externo", ""),
                item.get("fazenda_nome", ""),
                criar_se_faltar=criar_fazendas,
            )
            if not fazenda:
                ignorados_s += 1
                fazendas_faltando.add(f"{item.get('fazenda_filial')} - {item.get('fazenda_nome')}")
                continue

            codigo = (item.get("codigo") or "").strip().upper()[:50]
            if not codigo:
                ignorados_s += 1
                continue

            pivo_fisico = None
            pf_cod = (item.get("pivo_fisico_codigo") or "").strip().upper()
            if pf_cod:
                pivo_fisico = Talhao.objects.filter(fazenda=fazenda, codigo__iexact=pf_cod).first()

            with transaction.atomic():
                obj = PivoTalhao.objects.filter(fazenda=fazenda, codigo__iexact=codigo).first()
                if obj:
                    if pivo_fisico:
                        obj.pivo_fisico = pivo_fisico
                    obj.nome = (item.get("nome") or codigo)[:100]
                    obj.descricao = (item.get("descricao") or codigo)[:255]
                    if item.get("id_externo"):
                        obj.id_externo = str(item["id_externo"])[:50]
                    if item.get("id_externo_fisico"):
                        obj.id_externo_fisico = str(item["id_externo_fisico"])[:50]
                    obj.area_ha = _to_dec(item.get("area_ha"), obj.area_ha or Decimal("0.00"))
                    obj.kml_nome = (item.get("kml_nome") or "")[:255]
                    obj.geojson_geometria = item.get("geojson_geometria")
                    obj.area_kml_ha = _to_dec(item.get("area_kml_ha"), None)
                    obj.centroide_lat = _to_dec(item.get("centroide_lat"), None)
                    obj.centroide_lon = _to_dec(item.get("centroide_lon"), None)
                    obj.kml_conteudo = item.get("kml_conteudo") or ""
                    obj.ativo = bool(item.get("ativo", True))
                    obj.save()
                    atualizados_s += 1
                else:
                    PivoTalhao.objects.create(
                        fazenda=fazenda,
                        pivo_fisico=pivo_fisico,
                        codigo=codigo,
                        nome=(item.get("nome") or codigo)[:100],
                        descricao=(item.get("descricao") or codigo)[:255],
                        id_externo=(item.get("id_externo") or "")[:50],
                        id_externo_fisico=(item.get("id_externo_fisico") or "")[:50],
                        area_ha=_to_dec(item.get("area_ha"), Decimal("0.00")),
                        kml_nome=(item.get("kml_nome") or "")[:255],
                        geojson_geometria=item.get("geojson_geometria"),
                        area_kml_ha=_to_dec(item.get("area_kml_ha"), None),
                        centroide_lat=_to_dec(item.get("centroide_lat"), None),
                        centroide_lon=_to_dec(item.get("centroide_lon"), None),
                        kml_conteudo=item.get("kml_conteudo") or "",
                        ativo=bool(item.get("ativo", True)),
                    )
                    criados_s += 1

        self.stdout.write(
            self.style.SUCCESS(
                f"Talhões Físicos: {criados_f} criado(s), {atualizados_f} atualizado(s), {ignorados_f} ignorado(s)."
            )
        )
        if subdivisoes:
            self.stdout.write(
                self.style.SUCCESS(
                    f"Talhões (Subdivisões com KML): {criados_s} criado(s), {atualizados_s} atualizado(s), {ignorados_s} ignorado(s)."
                )
            )
        if fazendas_faltando:
            self.stdout.write(
                self.style.WARNING(
                    "Fazendas não encontradas no banco (importe-as antes ou use --criar-fazendas): "
                    + ", ".join(sorted(fazendas_faltando))
                )
            )
