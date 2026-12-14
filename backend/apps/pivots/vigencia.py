"""
Motor de Vigência e Versionamento Temporal para Talhão Físico (`Talhao`) e
Talhão / Subdivisão (`PivoTalhao`).

Responsabilidades:
- Resolver se um talhão/subdivisão está vigente em uma data ou período;
- Resolver a versão exata (área, KML, GeoJSON, centroide) ativa em uma data de referência;
- Criar novas vigências fechando automaticamente a anterior em `data_inicio - 1 dia`;
- Encerrar vigências (com cascata opcional do Talhão Físico para suas subdivisões);
- Reativar talhões encerrados em novo intervalo sem sobreposição;
- Validar se a data de plantio de um planejamento cai dentro da vigência do talhão.
"""

import datetime
from typing import Any, Dict, Iterable, List, Optional, Tuple

from django.db import transaction
from django.utils import timezone


def parse_date_opt(val: Any) -> Optional[datetime.date]:
    if val in (None, ""):
        return None
    if isinstance(val, datetime.datetime):
        return val.date()
    if isinstance(val, datetime.date):
        return val
    s = str(val).strip()
    if not s:
        return None
    s = s[:10].replace("/", "-")
    parts = s.split("-")
    try:
        if len(parts) == 3 and len(parts[0]) == 4:
            return datetime.date(int(parts[0]), int(parts[1]), int(parts[2]))
        if len(parts) == 3 and len(parts[2]) == 4:
            return datetime.date(int(parts[2]), int(parts[1]), int(parts[0]))
    except (TypeError, ValueError):
        return None
    return None


def fmt_date_br(d: Optional[datetime.date]) -> str:
    if not d:
        return "—"
    return d.strftime("%d/%m/%Y")


def data_dentro_intervalo(
    data_ref: datetime.date,
    ini: Optional[datetime.date],
    fim: Optional[datetime.date],
) -> bool:
    if ini is not None and data_ref < ini:
        return False
    if fim is not None and data_ref > fim:
        return False
    return True


def intervalos_se_sobrepoem(
    ini_a: Optional[datetime.date],
    fim_a: Optional[datetime.date],
    ini_b: Optional[datetime.date],
    fim_b: Optional[datetime.date],
) -> bool:
    """Retorna True se [ini_a, fim_a] e [ini_b, fim_b] possuem ao menos 1 dia em comum (None = aberto)."""
    if fim_a is not None and ini_b is not None and fim_a < ini_b:
        return False
    if fim_b is not None and ini_a is not None and fim_b < ini_a:
        return False
    return True


def _get_vigencias_list(obj: Any) -> List[Any]:
    """Obtém a lista de vigências do objeto respeitando prefetch_related quando presente."""
    cache = getattr(obj, "_prefetched_objects_cache", None)
    if isinstance(cache, dict) and "vigencias" in cache:
        return list(cache["vigencias"])
    mgr = getattr(obj, "vigencias", None)
    if mgr is None:
        return []
    if hasattr(mgr, "all"):
        return list(mgr.all())
    if isinstance(mgr, list):
        return list(mgr)
    return []


def status_vigencia_obj(obj: Any, hoje: Optional[datetime.date] = None) -> str:
    """Classifica o status atual do cadastro em VIGENTE | FUTURO | ENCERRADO."""
    ref = hoje or timezone.localdate()
    vigencias = _get_vigencias_list(obj)
    if vigencias:
        if any(data_dentro_intervalo(ref, parse_date_opt(v.data_inicio), parse_date_opt(v.data_fim)) for v in vigencias):
            return "VIGENTE"
        if any(
            (parse_date_opt(v.data_inicio) is not None and parse_date_opt(v.data_inicio) > ref)
            for v in vigencias
        ):
            return "FUTURO"
        return "ENCERRADO"

    ini = parse_date_opt(getattr(obj, "data_inicio_vigencia", None))
    fim = parse_date_opt(getattr(obj, "data_fim_vigencia", None))
    if ini is not None and ref < ini:
        return "FUTURO"
    if fim is not None and ref > fim:
        return "ENCERRADO"
    return "VIGENTE"


def talhao_vigente_na_data(obj: Any, data_ref: Any) -> bool:
    ref = parse_date_opt(data_ref)
    if ref is None:
        return True
    vigencias = _get_vigencias_list(obj)
    if vigencias:
        return any(
            data_dentro_intervalo(ref, parse_date_opt(v.data_inicio), parse_date_opt(v.data_fim))
            for v in vigencias
        )
    ini = parse_date_opt(getattr(obj, "data_inicio_vigencia", None))
    fim = parse_date_opt(getattr(obj, "data_fim_vigencia", None))
    return data_dentro_intervalo(ref, ini, fim)


def talhao_vigente_no_periodo(obj: Any, periodo_ini: Any, periodo_fim: Any) -> bool:
    p_ini = parse_date_opt(periodo_ini)
    p_fim = parse_date_opt(periodo_fim)
    if p_ini is None and p_fim is None:
        return True
    vigencias = _get_vigencias_list(obj)
    if vigencias:
        return any(
            intervalos_se_sobrepoem(
                parse_date_opt(v.data_inicio),
                parse_date_opt(v.data_fim),
                p_ini,
                p_fim,
            )
            for v in vigencias
        )
    ini = parse_date_opt(getattr(obj, "data_inicio_vigencia", None))
    fim = parse_date_opt(getattr(obj, "data_fim_vigencia", None))
    return intervalos_se_sobrepoem(ini, fim, p_ini, p_fim)


def _ordenar_vigencias_cronologicamente(vigencias: Iterable[Any]) -> List[Any]:
    return sorted(
        vigencias,
        key=lambda v: (
            parse_date_opt(v.data_inicio) or datetime.date.min,
            getattr(v, "criado_em", None) or datetime.datetime.min,
        ),
    )


def resolver_versao_na_data(obj: Any, data_ref: Any = None) -> Optional[Any]:
    """
    Retorna a vigência ativa na `data_ref`.
    Se `data_ref` for None, retorna a vigência mais recente (aberta primeiro, ou maior data_inicio).
    """
    vigencias = _get_vigencias_list(obj)
    if not vigencias:
        return None

    ordenadas = _ordenar_vigencias_cronologicamente(vigencias)
    ref = parse_date_opt(data_ref)
    if ref is None:
        abertas = [v for v in ordenadas if parse_date_opt(v.data_fim) is None]
        return abertas[-1] if abertas else ordenadas[-1]

    matches = [
        v
        for v in ordenadas
        if data_dentro_intervalo(ref, parse_date_opt(v.data_inicio), parse_date_opt(v.data_fim))
    ]
    return matches[-1] if matches else None


def projetar_campos_na_data(obj: Any, data_ref: Any = None) -> Dict[str, Any]:
    """Retorna os campos efetivos (área, geometria/KML e vínculo físico) vigentes na data de referência."""
    v = resolver_versao_na_data(obj, data_ref)
    if v is not None:
        pivo_fisico_id = getattr(v, "pivo_fisico_id", None) or getattr(obj, "pivo_fisico_id", None)
        return {
            "vigencia_ativa_id": str(v.id),
            "vigencia_data_inicio": v.data_inicio.isoformat() if v.data_inicio else None,
            "vigencia_data_fim": v.data_fim.isoformat() if v.data_fim else None,
            "area_ha": v.area_ha,
            "kml_nome": v.kml_nome or "",
            "geojson_geometria": v.geojson_geometria,
            "area_kml_ha": v.area_kml_ha,
            "centroide_lat": v.centroide_lat,
            "centroide_lon": v.centroide_lon,
            "kml_conteudo": v.kml_conteudo or "",
            "pivo_fisico_id": str(pivo_fisico_id) if pivo_fisico_id else None,
        }
    pivo_fisico_id = getattr(obj, "pivo_fisico_id", None)
    return {
        "vigencia_ativa_id": None,
        "vigencia_data_inicio": obj.data_inicio_vigencia.isoformat() if getattr(obj, "data_inicio_vigencia", None) else None,
        "vigencia_data_fim": obj.data_fim_vigencia.isoformat() if getattr(obj, "data_fim_vigencia", None) else None,
        "area_ha": obj.area_ha,
        "kml_nome": obj.kml_nome or "",
        "geojson_geometria": obj.geojson_geometria,
        "area_kml_ha": obj.area_kml_ha,
        "centroide_lat": obj.centroide_lat,
        "centroide_lon": obj.centroide_lon,
        "kml_conteudo": obj.kml_conteudo or "",
        "pivo_fisico_id": str(pivo_fisico_id) if pivo_fisico_id else None,
    }


def validar_sobreposicao_vigencias(
    vigencias: Iterable[Any],
    nova_ini: Optional[datetime.date],
    nova_fim: Optional[datetime.date],
    exclude_id: Any = None,
) -> None:
    if nova_ini is not None and nova_fim is not None and nova_fim < nova_ini:
        raise ValueError("A data de fim da vigência não pode ser anterior à data de início.")

    ex_str = str(exclude_id) if exclude_id is not None else None
    for v in vigencias:
        if ex_str is not None and str(getattr(v, "id", "")) == ex_str:
            continue
        v_ini = parse_date_opt(v.data_inicio)
        v_fim = parse_date_opt(v.data_fim)
        if intervalos_se_sobrepoem(nova_ini, nova_fim, v_ini, v_fim):
            raise ValueError(
                f"O intervalo ({fmt_date_br(nova_ini)} → {fmt_date_br(nova_fim) if nova_fim else 'Atual'}) "
                f"sobrepõe uma vigência existente ({fmt_date_br(v_ini)} → {fmt_date_br(v_fim) if v_fim else 'Atual'})."
            )


def _get_vigencia_model_and_fk(obj: Any) -> Tuple[Any, str, bool]:
    from .models import PivoTalhao, PivoTalhaoVigencia, Talhao, TalhaoVigencia

    if isinstance(obj, Talhao):
        return (TalhaoVigencia, "talhao", True)
    if isinstance(obj, PivoTalhao):
        return (PivoTalhaoVigencia, "pivo_talhao", False)
    raise ValueError(f"Tipo '{type(obj).__name__}' não suporta versionamento de vigência.")


def garantir_vigencia_inicial(obj: Any, user: Any = None, motivo: str = "Vigência inicial") -> Any:
    """Garante que o Talhao/PivoTalhao possua ao menos 1 registro de vigência."""
    ModelVig, fk_name, is_fisico = _get_vigencia_model_and_fk(obj)
    existente = ModelVig.objects.filter(**{fk_name: obj}).first()
    if existente:
        return existente

    kwargs: Dict[str, Any] = {
        fk_name: obj,
        "data_inicio": obj.data_inicio_vigencia,
        "data_fim": obj.data_fim_vigencia,
        "area_ha": obj.area_ha or 0,
        "kml_nome": obj.kml_nome or "",
        "geojson_geometria": obj.geojson_geometria,
        "area_kml_ha": obj.area_kml_ha,
        "centroide_lat": obj.centroide_lat,
        "centroide_lon": obj.centroide_lon,
        "kml_conteudo": obj.kml_conteudo or "",
        "motivo_alteracao": motivo[:255],
        "criado_por": user if (user and getattr(user, "is_authenticated", False)) else None,
    }
    if not is_fisico:
        kwargs["pivo_fisico"] = obj.pivo_fisico
    return ModelVig.objects.create(**kwargs)


def sincronizar_espelho_pai(obj: Any) -> None:
    """
    Atualiza os campos espelho (área, KML, geometria e datas de início/fim) no registro pai
    a partir das vigências cadastradas, mantendo queries legadas 100% consistentes.
    """
    ModelVig, fk_name, is_fisico = _get_vigencia_model_and_fk(obj)
    vigencias = _ordenar_vigencias_cronologicamente(ModelVig.objects.filter(**{fk_name: obj}))
    if not vigencias:
        return

    # Início global = menor data_inicio (None se alguma começa aberta)
    if any(v.data_inicio is None for v in vigencias):
        global_ini = None
    else:
        global_ini = min(v.data_inicio for v in vigencias)

    # Fim global = None se alguma vigência está aberta; caso contrário, a maior data_fim
    abertas = [v for v in vigencias if v.data_fim is None]
    if abertas:
        global_fim = None
        atual = abertas[-1]
    else:
        global_fim = max(v.data_fim for v in vigencias)
        atual = vigencias[-1]

    obj.data_inicio_vigencia = global_ini
    obj.data_fim_vigencia = global_fim
    obj.area_ha = atual.area_ha or 0
    obj.kml_nome = atual.kml_nome or ""
    obj.geojson_geometria = atual.geojson_geometria
    obj.area_kml_ha = atual.area_kml_ha
    obj.centroide_lat = atual.centroide_lat
    obj.centroide_lon = atual.centroide_lon
    obj.kml_conteudo = atual.kml_conteudo or ""
    if not is_fisico and atual.pivo_fisico_id:
        obj.pivo_fisico_id = atual.pivo_fisico_id
    obj.save()


def sincronizar_vigencia_atual_com_pai(obj: Any, user: Any = None) -> Any:
    """
    Chamado após uma edição normal ("Corrigir vigência atual" ou atualização via API):
    garante a vigência inicial e atualiza a vigência mais recente com os dados atuais do pai.
    """
    ModelVig, fk_name, is_fisico = _get_vigencia_model_and_fk(obj)
    vigencias = _ordenar_vigencias_cronologicamente(ModelVig.objects.filter(**{fk_name: obj}))
    if not vigencias:
        return garantir_vigencia_inicial(obj, user=user)

    atual = next((v for v in reversed(vigencias) if v.data_fim is None), vigencias[-1])
    atual.area_ha = obj.area_ha or 0
    atual.kml_nome = obj.kml_nome or ""
    atual.geojson_geometria = obj.geojson_geometria
    atual.area_kml_ha = obj.area_kml_ha
    atual.centroide_lat = obj.centroide_lat
    atual.centroide_lon = obj.centroide_lon
    atual.kml_conteudo = obj.kml_conteudo or ""
    if len(vigencias) == 1:
        atual.data_inicio = obj.data_inicio_vigencia
        atual.data_fim = obj.data_fim_vigencia
    if not is_fisico:
        atual.pivo_fisico = obj.pivo_fisico
    atual.save()
    return atual


@transaction.atomic
def criar_nova_vigencia(
    obj: Any,
    data_inicio: Any,
    payload: Optional[Dict[str, Any]] = None,
    data_fim: Any = None,
    motivo: str = "",
    user: Any = None,
) -> Any:
    """
    Cria uma nova versão de vigência a partir de `data_inicio`:
    - Garante que o estado atual já esteja registrado como vigência anterior;
    - Fecha automaticamente a vigência anterior (aberta ou cobrindo `data_inicio`) em `data_inicio - 1 dia`;
    - Valida que não haja sobreposição com vigências posteriores;
    - Cria a nova vigência herdando os dados atuais nos campos não enviados em `payload`;
    - Sincroniza os campos espelho do registro pai.
    """
    d_ini = parse_date_opt(data_inicio)
    if d_ini is None:
        raise ValueError("Informe a data de início da nova vigência.")
    d_fim = parse_date_opt(data_fim)
    if d_fim is not None and d_fim < d_ini:
        raise ValueError("A data de fim da vigência não pode ser anterior à data de início.")

    garantir_vigencia_inicial(obj, user=user)
    ModelVig, fk_name, is_fisico = _get_vigencia_model_and_fk(obj)
    vigencias = _ordenar_vigencias_cronologicamente(ModelVig.objects.filter(**{fk_name: obj}))

    # Fecha automaticamente a vigência anterior cujo início seja < d_ini e que esteja aberta ou alcance d_ini
    dia_anterior = d_ini - datetime.timedelta(days=1)
    for v in vigencias:
        v_ini = parse_date_opt(v.data_inicio)
        v_fim = parse_date_opt(v.data_fim)
        if v_ini is not None and v_ini == d_ini:
            raise ValueError(
                f"Já existe uma vigência iniciando exatamente em {fmt_date_br(d_ini)}. Edite a vigência existente ou escolha outra data."
            )
        if (v_ini is None or v_ini < d_ini) and (v_fim is None or v_fim >= d_ini):
            if v_ini is not None and dia_anterior < v_ini:
                raise ValueError(
                    f"Não é possível iniciar nova vigência em {fmt_date_br(d_ini)} pois conflita com a vigência iniciada em {fmt_date_br(v_ini)}."
                )
            v.data_fim = dia_anterior
            v.save(update_fields=["data_fim", "atualizado_em"])

    # Recarrega e valida sobreposição contra todas as vigências (inclusive futuras)
    vigencias_atualizadas = _ordenar_vigencias_cronologicamente(ModelVig.objects.filter(**{fk_name: obj}))
    validar_sobreposicao_vigencias(vigencias_atualizadas, d_ini, d_fim)

    p = payload or {}
    base = vigencias_atualizadas[-1] if vigencias_atualizadas else obj

    def _pick(key: str, default_attr: Any) -> Any:
        return p[key] if key in p else default_attr

    kwargs: Dict[str, Any] = {
        fk_name: obj,
        "data_inicio": d_ini,
        "data_fim": d_fim,
        "area_ha": _pick("area_ha", base.area_ha) or 0,
        "kml_nome": _pick("kml_nome", base.kml_nome) or "",
        "geojson_geometria": _pick("geojson_geometria", base.geojson_geometria),
        "area_kml_ha": _pick("area_kml_ha", base.area_kml_ha),
        "centroide_lat": _pick("centroide_lat", base.centroide_lat),
        "centroide_lon": _pick("centroide_lon", base.centroide_lon),
        "kml_conteudo": _pick("kml_conteudo", base.kml_conteudo) or "",
        "motivo_alteracao": (motivo or p.get("motivo_alteracao") or "").strip()[:255],
        "criado_por": user if (user and getattr(user, "is_authenticated", False)) else None,
    }
    if not is_fisico:
        if "pivo_fisico" in p and p["pivo_fisico"] is not None:
            kwargs["pivo_fisico_id"] = p["pivo_fisico"]
        else:
            kwargs["pivo_fisico"] = getattr(base, "pivo_fisico", None) or obj.pivo_fisico

    nova = ModelVig.objects.create(**kwargs)
    sincronizar_espelho_pai(obj)
    return nova


@transaction.atomic
def encerrar_vigencia(
    obj: Any,
    data_fim: Any,
    motivo: str = "",
    encerrar_subdivisoes: bool = True,
    user: Any = None,
) -> Dict[str, Any]:
    """
    Encerra a vigência ativa do Talhao ou PivoTalhao na `data_fim`.
    Se for Talhao e `encerrar_subdivisoes=True`, encerra também as subdivisões vigentes vinculadas.
    Retorna resumo contendo eventuais planejamentos futuros após `data_fim` para aviso.
    """
    d_fim = parse_date_opt(data_fim)
    if d_fim is None:
        raise ValueError("Informe a data de encerramento da vigência.")

    garantir_vigencia_inicial(obj, user=user)
    ModelVig, fk_name, is_fisico = _get_vigencia_model_and_fk(obj)
    vigencias = _ordenar_vigencias_cronologicamente(ModelVig.objects.filter(**{fk_name: obj}))

    alvo = next((v for v in reversed(vigencias) if v.data_fim is None), vigencias[-1])
    v_ini = parse_date_opt(alvo.data_inicio)
    if v_ini is not None and d_fim < v_ini:
        raise ValueError(
            f"A data de encerramento ({fmt_date_br(d_fim)}) não pode ser anterior ao início da vigência atual ({fmt_date_br(v_ini)})."
        )

    alvo.data_fim = d_fim
    if motivo and motivo.strip():
        alvo.motivo_alteracao = motivo.strip()[:255]
    alvo.save(update_fields=["data_fim", "motivo_alteracao", "atualizado_em"])
    sincronizar_espelho_pai(obj)

    subdivisoes_encerradas = 0
    if is_fisico and encerrar_subdivisoes:
        from .models import PivoTalhao
        for pt in PivoTalhao.objects.filter(pivo_fisico=obj):
            if status_vigencia_obj(pt, hoje=d_fim) == "VIGENTE" or pt.data_fim_vigencia is None:
                try:
                    encerrar_vigencia(
                        pt,
                        data_fim=d_fim,
                        motivo=motivo or f"Encerrado junto com o Talhão Físico {obj.codigo}",
                        encerrar_subdivisoes=False,
                        user=user,
                    )
                    subdivisoes_encerradas += 1
                except ValueError:
                    # Subdivisão iniciada após d_fim não é forçada
                    pass

    # Verifica planejamentos ativos iniciando após d_fim (apenas aviso informativo)
    planos_futuros_count = 0
    try:
        from apps.operations.models import PlanoOperacional
        qs_planos = PlanoOperacional.objects.exclude(status="CANCELADO").filter(data_plantio__gt=d_fim)
        if is_fisico:
            qs_planos = qs_planos.filter(talhao=obj)
        else:
            qs_planos = qs_planos.filter(pivo_talhao=obj)
        planos_futuros_count = qs_planos.count()
    except Exception:
        pass

    return {
        "data_fim": d_fim.isoformat(),
        "subdivisoes_encerradas": subdivisoes_encerradas,
        "planos_futuros_count": planos_futuros_count,
    }


def validar_vigencia_para_planejamento(
    talhao_obj: Any,
    pivo_talhao_obj: Any,
    data_plantio: Any,
) -> Dict[str, str]:
    """
    Retorna dict de erros de validação (vazio se tudo OK) caso a data de plantio
    esteja fora da vigência do Talhão Físico ou da Subdivisão (Pivô Talhão).
    """
    d_plantio = parse_date_opt(data_plantio)
    if d_plantio is None:
        return {}

    erros: Dict[str, str] = {}
    if talhao_obj is not None and not talhao_vigente_na_data(talhao_obj, d_plantio):
        ini = parse_date_opt(getattr(talhao_obj, "data_inicio_vigencia", None))
        fim = parse_date_opt(getattr(talhao_obj, "data_fim_vigencia", None))
        faixa = f"{fmt_date_br(ini) if ini else 'Início'} até {fmt_date_br(fim) if fim else 'Atual'}"
        erros["talhao"] = (
            f"O Talhão Físico '{talhao_obj.codigo}' não está vigente na data de plantio "
            f"{fmt_date_br(d_plantio)} (vigência cadastrada: {faixa})."
        )

    if pivo_talhao_obj is not None and not talhao_vigente_na_data(pivo_talhao_obj, d_plantio):
        ini = parse_date_opt(getattr(pivo_talhao_obj, "data_inicio_vigencia", None))
        fim = parse_date_opt(getattr(pivo_talhao_obj, "data_fim_vigencia", None))
        faixa = f"{fmt_date_br(ini) if ini else 'Início'} até {fmt_date_br(fim) if fim else 'Atual'}"
        erros["pivo_talhao"] = (
            f"O Talhão '{pivo_talhao_obj.codigo}' não está vigente na data de plantio "
            f"{fmt_date_br(d_plantio)} (vigência cadastrada: {faixa})."
        )

    return erros
