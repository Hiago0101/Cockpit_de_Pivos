"""
Configuração dinâmica do Guia Interativo & Fluxo Operacional ("Como Funciona").

Armazenado em JSON na tabela `ParametroSistema` (chave `guia_fluxo_operacional_config`),
sem necessidade de migrações no banco de dados.

Permite que Administradores personalizem as equipes/pessoas responsáveis, contatos,
grupos de permissão vinculados, observações internas e links de vídeo/manual por etapa,
mantendo um fluxo padrão completo pronto para uso imediato.
"""

import json
from typing import Any, Dict, List, Optional

from .models import GrupoPermissao, ModuloSistema, ParametroSistema

GUIA_FLUXO_PARAM_KEY = "guia_fluxo_operacional_config"

DEFAULT_GUIA_FLUXO_ETAPAS: List[Dict[str, Any]] = [
    {
        "id": "planejamento",
        "ordem": 1,
        "titulo": "Realiza Planejamento",
        "subtitulo": "Montagem inicial do plano de cultivo em Rascunho por safra, ciclo e talhão",
        "equipe_responsavel": "Equipe de Planejamento Agrícola / Agronomia",
        "pessoas_responsaveis": "",
        "contato": "",
        "grupos_ids": [],
        "status_relacionados": ["RASCUNHO"],
        "modulo_codigo": "planejamento",
        "acao_necessaria": "incluir",
        "rota_destino": "/planejamento",
        "label_acao": "Abrir Planejamento",
        "passos": [
            "Selecione a Safra desejada e filtre por Fazenda ou regime hídrico (Irrigado · Pivô / Gotejamento ou Sequeiro).",
            "No card do Talhão Físico, clique em '+ Adicionar Cultura' e informe Ciclo, Subdivisão (Talhão), Cultura, Variedade, Parceiro e Área.",
            "Defina a Data de Plantio Prevista — a Previsão de Colheita é sugerida automaticamente pelos dias de ciclo da variedade ou cultura.",
            "Quando houver divisão de área no mesmo talhão físico, utilize 'Ajustar Divisão / Shape' para recortar o polígono no mapa.",
        ],
        "dicas": [
            "Planos novos podem começar como Rascunho para conferência antes da aprovação oficial.",
            "Apenas talhões vigentes no período da safra aparecem disponíveis para novos planejamentos.",
        ],
        "observacoes_internas": "",
        "link_treinamento_url": "",
        "link_treinamento_titulo": "",
    },
    {
        "id": "efetivacao",
        "ordem": 2,
        "titulo": "Efetiva Planejamento",
        "subtitulo": "Validação técnica, aprovação de datas e promoção de Rascunho para Planejado",
        "equipe_responsavel": "Coordenação / Gestão Agrícola",
        "pessoas_responsaveis": "",
        "contato": "",
        "grupos_ids": [],
        "status_relacionados": ["RASCUNHO", "PLANEJADO"],
        "modulo_codigo": "planejamento",
        "acao_necessaria": "alterar",
        "rota_destino": "/planejamento",
        "label_acao": "Revisar no Planejamento",
        "passos": [
            "Filtre os planejamentos pelo status 'Rascunho' na tela de Planejamento.",
            "Valide áreas planejadas, culturas, variedades, parceiros e possíveis sobreposições de datas no mesmo talhão.",
            "Altere o status de 'Rascunho' para 'Planejado' para oficializar o cronograma no Cockpit.",
            "Se algum campo auditado for alterado após a aprovação, informe a justificativa solicitada pelo sistema.",
        ],
        "dicas": [
            "As Permissões Específicas do Planejamento controlam quais grupos/usuários podem incluir ou alterar cada status e campo.",
            "Alterações em campos críticos exigem justificativa obrigatória registrada no histórico de auditoria.",
        ],
        "observacoes_internas": "",
        "link_treinamento_url": "",
        "link_treinamento_titulo": "",
    },
    {
        "id": "monitoramento",
        "ordem": 3,
        "titulo": "Monitora Operação & Alertas",
        "subtitulo": "Acompanhamento visual do cronograma Gantt, janelas livres, mapa e pendências",
        "equipe_responsavel": "Gestão Operacional / Gerentes de Fazenda",
        "pessoas_responsaveis": "",
        "contato": "",
        "grupos_ids": [],
        "status_relacionados": ["PLANEJADO", "FINALIZADO"],
        "modulo_codigo": "cockpit",
        "acao_necessaria": "acessar",
        "rota_destino": "/",
        "label_acao": "Abrir Cockpit",
        "passos": [
            "No Cockpit (Cronograma & Mapa), acompanhe as barras de cultivo, janelas livres entre safras e a linha da data atual.",
            "Use os filtros de Fazenda, Talhão, Irrigação (Irrigado › Pivô / Gotejamento ou Sequeiro), Safra e Cultura — o mapa acompanha automaticamente.",
            "Ordene os talhões por Nome, Área (ha), Data de Plantio ou Data de Colheita (ASC/DESC) e alterne o agrupamento por Fazenda.",
            "Verifique periodicamente a aba 'Alertas' no Cockpit para tratar planos sem previsão de colheita, sem ciclo ou com datas reais pendentes.",
        ],
        "dicas": [
            "Use o seletor de data ('Viagem no Tempo') no Cockpit para visualizar como estavam os talhões e culturas em qualquer data passada ou futura.",
            "As barras e ordenações priorizam sempre as datas realizadas quando preenchidas, usando as previstas apenas enquanto não há realização.",
        ],
        "observacoes_internas": "",
        "link_treinamento_url": "",
        "link_treinamento_titulo": "",
    },
    {
        "id": "integracao_erp",
        "ordem": 4,
        "titulo": "Atualizações de Plantio e Colheita (ERP)",
        "subtitulo": "Sincronização de apontamentos reais via integração API com conciliação e regras automáticas",
        "equipe_responsavel": "Equipe de Integrações / Dados / Controle Agrícola",
        "pessoas_responsaveis": "",
        "contato": "",
        "grupos_ids": [],
        "status_relacionados": ["FINALIZADO", "COLHIDO"],
        "modulo_codigo": "planejamento",
        "acao_necessaria": "sincronizar",
        "rota_destino": "/planejamento",
        "label_acao": "Sincronizar no Planejamento",
        "passos": [
            "Na tela de Planejamento (ou cadastros base), clique em 'Sincronização' (disponível para grupos com permissão de sincronizar).",
            "Informe eventuais parâmetros de consulta solicitados pela API externa (ex.: safra ou período) e execute a análise.",
            "Na tela de Conciliação / Merge, confira os vínculos exatos ou sugeridos, os campos liberados para atualização e os indicadores de divergência.",
            "Confirme os registros desejados (individualmente ou em lote); as Regras Automáticas atualizam o status (ex.: Plantado / Colhido) conforme datas reais.",
        ],
        "dicas": [
            "Apenas campos liberados na configuração da API são alterados durante o Merge, protegendo dados planejados manualmente.",
            "Quando o Merge altera campos configurados como auditados, o sistema solicita 1 única justificativa para o lote confirmado.",
        ],
        "observacoes_internas": "",
        "link_treinamento_url": "",
        "link_treinamento_titulo": "",
    },
    {
        "id": "indicadores",
        "ordem": 5,
        "titulo": "Indicadores & Visão Gerencial",
        "subtitulo": "Consolidação de área produtiva por safra, fazenda, cultura, parceiro e regime hídrico",
        "equipe_responsavel": "Diretoria / Gestão Agrícola / Controladoria",
        "pessoas_responsaveis": "",
        "contato": "",
        "grupos_ids": [],
        "status_relacionados": ["PLANEJADO", "FINALIZADO", "COLHIDO"],
        "modulo_codigo": "cockpit",
        "acao_necessaria": "acessar",
        "rota_destino": "/",
        "label_acao": "Ver Indicadores no Cockpit",
        "passos": [
            "Acesse o Cockpit e clique na aba 'Indicadores' (já inicia automaticamente filtrada pela safra vigente).",
            "Combine filtros de Fazenda, Safra, Cultura, Parceiro, Status, Irrigação (Irrigado × Sequeiro) e Período.",
            "Analise o painel de Área Planejada por Condição e Tipo de Irrigação (Irrigado Total, Pivô, Gotejamento e Sequeiro).",
            "Acompanhe a distribuição de hectares por Status, Cultura, Parceiro, Fazenda e a lista de próximos plantios.",
        ],
        "dicas": [
            "Planos com status 'Cancelado' são desconsiderados por padrão nas somas de área para evitar distorção nos indicadores.",
            "Você pode limpar o filtro de safra vigente ou selecionar múltiplas safras para comparar evolução entre anos agrícolas.",
        ],
        "observacoes_internas": "",
        "link_treinamento_url": "",
        "link_treinamento_titulo": "",
    },
    {
        "id": "consultas_historico",
        "ordem": 6,
        "titulo": "Consultas, Vigências & Auditoria",
        "subtitulo": "Rastreabilidade completa de alterações, histórico temporal de talhões e logs de acesso",
        "equipe_responsavel": "Auditoria / Administração / Equipes Autorizadas",
        "pessoas_responsaveis": "",
        "contato": "",
        "grupos_ids": [],
        "status_relacionados": [],
        "modulo_codigo": "usuarios_grupos",
        "acao_necessaria": "acessar",
        "rota_destino": "/configuracoes",
        "label_acao": "Abrir Administração & Logs",
        "passos": [
            "Em qualquer planejamento, clique no ícone de Histórico (relógio) para abrir a linha do tempo com quem alterou cada campo, valor anterior/novo e justificativa.",
            "Nos cadastros de Talhão Físico e Talhão, clique em 'Vigências' ou use o filtro 'Na data' para consultar área e KML vigentes em datas passadas.",
            "Em Administração → Log de Alterações e Log de Acesso, pesquise todo o histórico do banco por período, usuário, módulo ou ação e exporte em CSV.",
        ],
        "dicas": [
            "A consulta de histórico individual no card do planejamento está disponível para qualquer usuário com acesso à tela de Planejamento.",
            "Alterações de área ou KML em talhões podem gerar nova vigência sem perder o histórico de safras anteriores.",
        ],
        "observacoes_internas": "",
        "link_treinamento_url": "",
        "link_treinamento_titulo": "",
    },
]

VALID_ETAPA_IDS = {e["id"] for e in DEFAULT_GUIA_FLUXO_ETAPAS}
VALID_STATUS_SET = {"RASCUNHO", "PLANEJADO", "FINALIZADO", "COLHIDO", "CANCELADO"}


def _sanitizar_url(raw_url: Any) -> str:
    url = str(raw_url or "").strip()[:500]
    if not url:
        return ""
    lower = url.lower()
    if lower.startswith("https://") or lower.startswith("http://"):
        return url
    return ""


def _sanitizar_lista_str(raw: Any, fallback: List[str], max_items: int = 8, max_len: int = 320) -> List[str]:
    if not isinstance(raw, list):
        return list(fallback)
    clean: List[str] = []
    for item in raw[:max_items]:
        txt = str(item or "").strip()[:max_len]
        if txt:
            clean.append(txt)
    return clean if clean else list(fallback)


def _sanitizar_guia_config(raw: Any) -> Dict[str, Any]:
    defaults_by_id = {e["id"]: e for e in DEFAULT_GUIA_FLUXO_ETAPAS}
    raw_dict = raw if isinstance(raw, dict) else {}
    raw_etapas = raw_dict.get("etapas")
    raw_by_id: Dict[str, Dict[str, Any]] = {}
    if isinstance(raw_etapas, list):
        for item in raw_etapas:
            if isinstance(item, dict) and item.get("id") in VALID_ETAPA_IDS:
                raw_by_id[str(item["id"])] = item

    etapas_out: List[Dict[str, Any]] = []
    for base in DEFAULT_GUIA_FLUXO_ETAPAS:
        eid = base["id"]
        ov = raw_by_id.get(eid) or {}
        raw_gids = ov.get("grupos_ids")
        grupos_ids = (
            list(dict.fromkeys(str(g).strip()[:64] for g in raw_gids if str(g).strip()))[:20]
            if isinstance(raw_gids, list)
            else list(base["grupos_ids"])
        )
        raw_sts = ov.get("status_relacionados")
        status_rel = (
            [str(s).strip().upper() for s in raw_sts if str(s).strip().upper() in VALID_STATUS_SET]
            if isinstance(raw_sts, list)
            else list(base["status_relacionados"])
        )

        etapas_out.append({
            "id": eid,
            "ordem": base["ordem"],
            "titulo": str(ov.get("titulo") or base["titulo"]).strip()[:120] or base["titulo"],
            "subtitulo": str(ov.get("subtitulo") or base["subtitulo"]).strip()[:240] or base["subtitulo"],
            "equipe_responsavel": str(
                ov.get("equipe_responsavel") if ov.get("equipe_responsavel") is not None else base["equipe_responsavel"]
            ).strip()[:160],
            "pessoas_responsaveis": str(ov.get("pessoas_responsaveis") or "").strip()[:300],
            "contato": str(ov.get("contato") or "").strip()[:160],
            "grupos_ids": grupos_ids,
            "status_relacionados": status_rel,
            "modulo_codigo": base["modulo_codigo"],
            "acao_necessaria": base["acao_necessaria"],
            "rota_destino": base["rota_destino"],
            "label_acao": base["label_acao"],
            "passos": _sanitizar_lista_str(ov.get("passos"), base["passos"]),
            "dicas": _sanitizar_lista_str(ov.get("dicas"), base["dicas"], max_items=6),
            "observacoes_internas": str(ov.get("observacoes_internas") or "").strip()[:600],
            "link_treinamento_url": _sanitizar_url(ov.get("link_treinamento_url")),
            "link_treinamento_titulo": str(ov.get("link_treinamento_titulo") or "").strip()[:120],
        })

    mensagem_boas_vindas = str(
        raw_dict.get("mensagem_boas_vindas")
        or "Entenda de ponta a ponta como o Cockpit Agrícola organiza o planejamento de safras, o acompanhamento no campo, as integrações com o ERP e os indicadores gerenciais."
    ).strip()[:500]

    return {
        "mensagem_boas_vindas": mensagem_boas_vindas,
        "etapas": etapas_out,
    }


def get_guia_fluxo_config() -> Dict[str, Any]:
    param = ParametroSistema.objects.filter(chave=GUIA_FLUXO_PARAM_KEY).first()
    personalizado = False
    atualizado_em: Optional[str] = None
    atualizado_por = ""
    raw_data: Any = {}

    if param and param.valor:
        try:
            raw_data = json.loads(param.valor)
            personalizado = True
            atualizado_em = param.atualizado_em.isoformat() if param.atualizado_em else None
            if param.atualizado_por:
                atualizado_por = (param.atualizado_por.get_full_name() or param.atualizado_por.username).strip()
        except Exception:
            raw_data = {}

    cfg = _sanitizar_guia_config(raw_data)
    cfg["personalizado"] = personalizado
    cfg["atualizado_em"] = atualizado_em
    cfg["atualizado_por"] = atualizado_por
    return cfg


def save_guia_fluxo_config(raw_data: Any, user=None) -> Dict[str, Any]:
    cfg = _sanitizar_guia_config(raw_data)
    payload_str = json.dumps(cfg, ensure_ascii=False)
    ParametroSistema.objects.update_or_create(
        chave=GUIA_FLUXO_PARAM_KEY,
        defaults={
            "nome": "Guia Interativo e Fluxo Operacional",
            "descricao": "Configuração das equipes/pessoas responsáveis, grupos vinculados e orientações de cada etapa na tela Como Funciona.",
            "tipo": "JSON",
            "valor": payload_str,
            "categoria": "SISTEMA",
            "atualizado_por": user if (user and getattr(user, "is_authenticated", False)) else None,
        },
    )
    return get_guia_fluxo_config()


def reset_guia_fluxo_config() -> Dict[str, Any]:
    ParametroSistema.objects.filter(chave=GUIA_FLUXO_PARAM_KEY).delete()
    return get_guia_fluxo_config()


def get_grupos_resumo_guia() -> List[Dict[str, Any]]:
    """Retorna resumo somente-leitura dos grupos ativos para exibir badges e a visão 'Quem Faz o Quê'."""
    abas_map = {a["codigo"]: a["nome"] for a in ModuloSistema.get_abas_sistema()}
    grupos = (
        GrupoPermissao.objects.filter(ativo=True)
        .prefetch_related("permissoes")
        .order_by("-is_admin_padrao", "nome")
    )
    out: List[Dict[str, Any]] = []
    for g in grupos:
        if g.is_admin_padrao:
            acesso = list(abas_map.values())
            editar = list(abas_map.values())
            sincronizar = [
                abas_map[m] for m in ModuloSistema.get_modulos_com_sincronizacao() if m in abas_map
            ]
        else:
            acesso = []
            editar = []
            sincronizar = []
            for p in g.permissoes.all():
                if p.modulo not in abas_map:
                    continue
                nome_mod = abas_map[p.modulo]
                if p.pode_acessar_tela:
                    acesso.append(nome_mod)
                if p.pode_incluir or p.pode_alterar or p.pode_excluir:
                    editar.append(nome_mod)
                if p.pode_sincronizar:
                    sincronizar.append(nome_mod)
        out.append({
            "id": str(g.id),
            "nome": g.nome,
            "descricao": g.descricao or "",
            "cor": g.cor or ("#10B981" if g.is_admin_padrao else "#3B82F6"),
            "is_admin_padrao": bool(g.is_admin_padrao),
            "modulos_acesso": acesso,
            "modulos_editar": editar,
            "modulos_sincronizar": sincronizar,
        })
    return out
