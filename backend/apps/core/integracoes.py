import json
import urllib.request
import urllib.parse
import base64
from typing import Dict, Any, List, Optional, Tuple
from django.utils import timezone
from .models import ConfiguracaoIntegracaoAPI

# Definição dos esquemas de gravação do sistema e mapeamentos padrão (De/Para)
ESQUEMAS_ENTIDADES_INTEGRACAO: Dict[str, Dict[str, Any]] = {
    "fazendas": {
        "entidade": "fazendas",
        "nome": "Fazendas",
        "descricao": "Integração de fazendas.",
        "campos_sistema": [
            {
                "campo": "id_externo",
                "rotulo": "ID Externo",
                "obrigatorio": False,
                "descricao": "Identificador único do registro no sistema externo",
                "exemplo": "101",
            },
            {
                "campo": "filial",
                "rotulo": "Código da Fazenda (6 dígitos)",
                "obrigatorio": True,
                "descricao": "Código identificador da fazenda (ex: 010101)",
                "exemplo": "010101",
            },
            {
                "campo": "nome",
                "rotulo": "Nome da Fazenda",
                "obrigatorio": True,
                "descricao": "Nome oficial da fazenda / unidade",
                "exemplo": "FAZENDA FARROUPILHA I",
            },
        ],
        "mapeamento_padrao": {
            "id_externo": "ID_UNIDADEADM",
            "filial": "CD_FILIAL",
            "nome": "DE_FILIAL",
        },
        "exemplo_payload_recebimento": {
            "ID_UNIDADEADM": "101",
            "CD_FILIAL": "010101",
            "DE_FILIAL": "FAZENDA FARROUPILHA I",
        },
        "exemplo_payload_gravacao": {
            "id_externo": "101",
            "filial": "010101",
            "nome": "FAZENDA FARROUPILHA I",
        },
    },
    "talhoes_fisicos": {
        "entidade": "talhoes_fisicos",
        "nome": "Talhão Físico",
        "descricao": "Integração de pivôs/talhões físicos e áreas produtivas.",
        "campos_sistema": [
            {
                "campo": "id_externo",
                "rotulo": "ID Externo",
                "obrigatorio": False,
                "descricao": "Identificador único do talhão físico no sistema externo",
                "exemplo": "5001",
            },
            {
                "campo": "codigo",
                "rotulo": "Código do Talhão Físico",
                "obrigatorio": True,
                "descricao": "Código identificador do pivô/talhão físico (ex: PIVO 01)",
                "exemplo": "PIVO 01",
            },
            {
                "campo": "descricao",
                "rotulo": "Descrição / Nome",
                "obrigatorio": True,
                "descricao": "Descrição ou nome do talhão físico",
                "exemplo": "PIVO 01",
            },
            {
                "campo": "area_ha",
                "rotulo": "Área Produtiva (ha)",
                "obrigatorio": False,
                "descricao": "Área total irrigada/produtiva em hectares",
                "exemplo": 206.67,
            },
            {
                "campo": "fazenda_id_externo",
                "rotulo": "Código ou ID Externo da Fazenda",
                "obrigatorio": True,
                "descricao": "Código da filial ou ID externo da fazenda proprietária",
                "exemplo": "010101",
            },
            {
                "campo": "condicao_irrigacao",
                "rotulo": "Condição de Irrigação",
                "obrigatorio": False,
                "descricao": "Condição hídrica do talhão (SEQUEIRO ou IRRIGADO)",
                "exemplo": "IRRIGADO",
            },
            {
                "campo": "tipo_irrigacao",
                "rotulo": "Tipo de Irrigação",
                "obrigatorio": False,
                "descricao": "Tipo de irrigação quando Irrigado (PIVO ou GOTEJAMENTO)",
                "exemplo": "PIVO",
            },
        ],
        "mapeamento_padrao": {
            "id_externo": "ID_UPN3_FISICO",
            "codigo": "CD_UPN3_FISICO",
            "descricao": "CD_UPN3_FISICO",
            "area_ha": "QT_AREA_PROD",
            "fazenda_id_externo": "CD_FILIAL",
            "condicao_irrigacao": "CONDICAO_IRRIGACAO, FG_IRRIGADO",
            "tipo_irrigacao": "TIPO_IRRIGACAO, TP_IRRIGACAO",
        },
        "exemplo_payload_recebimento": {
            "ID_UPN3_FISICO": "5001",
            "CD_UPN3_FISICO": "PIVO 01",
            "QT_AREA_PROD": 206.67,
            "CD_FILIAL": "010101",
        },
        "exemplo_payload_gravacao": {
            "id_externo": "5001",
            "codigo": "PIVO 01",
            "descricao": "PIVO 01",
            "area_ha": 206.67,
            "fazenda_id_externo": "010101",
        },
    },
    "talhoes": {
        "entidade": "talhoes",
        "nome": "Talhão",
        "descricao": "Integração de subdivisões agronômicas (talhões vinculados a pivôs físicos).",
        "campos_sistema": [
            {
                "campo": "id_externo",
                "rotulo": "ID Externo",
                "obrigatorio": False,
                "descricao": "Identificador único do talhão no sistema externo",
                "exemplo": "8010",
            },
            {
                "campo": "codigo",
                "rotulo": "Código do Talhão",
                "obrigatorio": True,
                "descricao": "Código do sub-talhão (ex: PIVO 1-A)",
                "exemplo": "PIVO 1-A",
            },
            {
                "campo": "descricao",
                "rotulo": "Descrição",
                "obrigatorio": True,
                "descricao": "Descrição do talhão",
                "exemplo": "PIVO 1 - ALGODAO - 1º CICLO",
            },
            {
                "campo": "area_ha",
                "rotulo": "Área (ha)",
                "obrigatorio": False,
                "descricao": "Área do talhão em hectares",
                "exemplo": 103.0,
            },
            {
                "campo": "id_externo_fisico",
                "rotulo": "ID Externo do Talhão Físico Pai",
                "obrigatorio": False,
                "descricao": "ID externo do talhão físico ao qual pertence",
                "exemplo": "5001",
            },
            {
                "campo": "fazenda_id_externo",
                "rotulo": "Código ou ID Externo da Fazenda",
                "obrigatorio": True,
                "descricao": "Código da filial ou ID externo da fazenda",
                "exemplo": "010101",
            },
            {
                "campo": "condicao_irrigacao",
                "rotulo": "Condição de Irrigação",
                "obrigatorio": False,
                "descricao": "Condição hídrica do talhão (SEQUEIRO ou IRRIGADO)",
                "exemplo": "IRRIGADO",
            },
            {
                "campo": "tipo_irrigacao",
                "rotulo": "Tipo de Irrigação",
                "obrigatorio": False,
                "descricao": "Tipo de irrigação quando Irrigado (PIVO ou GOTEJAMENTO)",
                "exemplo": "PIVO",
            },
        ],
        "mapeamento_padrao": {
            "id_externo": "ID_UPNIVEL3",
            "codigo": "CD_UPNIVEL3",
            "descricao": "DE_UPNIVEL3",
            "area_ha": "QT_AREA_PROD",
            "id_externo_fisico": "ID_UPN3_FISICO",
            "fazenda_id_externo": "CD_FILIAL",
            "condicao_irrigacao": "CONDICAO_IRRIGACAO, FG_IRRIGADO",
            "tipo_irrigacao": "TIPO_IRRIGACAO, TP_IRRIGACAO",
        },
        "exemplo_payload_recebimento": {
            "ID_UPNIVEL3": "8010",
            "CD_UPNIVEL3": "PIVO 1-A",
            "DE_UPNIVEL3": "PIVO 1-A",
            "QT_AREA_PROD": 103.0,
            "ID_UPN3_FISICO": "5001",
            "CD_FILIAL": "010101",
        },
        "exemplo_payload_gravacao": {
            "id_externo": "8010",
            "codigo": "PIVO 1-A",
            "descricao": "PIVO 1-A",
            "area_ha": 103.0,
            "id_externo_fisico": "5001",
            "fazenda_id_externo": "010101",
        },
    },
    "safras": {
        "entidade": "safras",
        "nome": "Safras",
        "descricao": "Integração de anos agrícolas / safras corporativas.",
        "campos_sistema": [
            {
                "campo": "id_externo",
                "rotulo": "ID Externo",
                "obrigatorio": False,
                "descricao": "Identificador único da safra no sistema externo",
                "exemplo": "26",
            },
            {
                "campo": "nome",
                "rotulo": "Safra (AA/AA)",
                "obrigatorio": True,
                "descricao": "Código da safra no padrão AA/AA ou AAAA/AAAA (ex: 25/26)",
                "exemplo": "25/26",
            },
            {
                "campo": "descricao",
                "rotulo": "Descrição da Safra",
                "obrigatorio": False,
                "descricao": "Descrição textual da safra",
                "exemplo": "SAFRA 2025/2026",
            },
            {
                "campo": "data_inicio",
                "rotulo": "Data de Início",
                "obrigatorio": False,
                "descricao": "Data inicial da safra (YYYY-MM-DD)",
                "exemplo": "2025-04-01",
            },
            {
                "campo": "data_fim",
                "rotulo": "Data de Término",
                "obrigatorio": False,
                "descricao": "Data final da safra (YYYY-MM-DD)",
                "exemplo": "2026-03-31",
            },
        ],
        "mapeamento_padrao": {
            "id_externo": "ID_SAFRA",
            "nome": "DA_SAFRA",
            "descricao": "DE_SAFRA",
            "data_inicio": "DT_INI_SAFRA",
            "data_fim": "DT_FIM_SAFRA",
        },
        "exemplo_payload_recebimento": {
            "ID_SAFRA": "26",
            "DA_SAFRA": "25/26",
            "DE_SAFRA": "SAFRA 2025/2026",
            "DT_INI_SAFRA": "2025-04-01",
            "DT_FIM_SAFRA": "2026-03-31",
        },
        "exemplo_payload_gravacao": {
            "id_externo": "26",
            "nome": "25/26",
            "descricao": "SAFRA 2025/2026",
            "data_inicio": "2025-04-01",
            "data_fim": "2026-03-31",
        },
    },
    "culturas": {
        "entidade": "culturas",
        "nome": "Culturas",
        "descricao": "Integração do catálogo corporativo de culturas agrícolas.",
        "campos_sistema": [
            {
                "campo": "id_externo",
                "rotulo": "ID Externo",
                "obrigatorio": False,
                "descricao": "Identificador único da cultura no sistema externo",
                "exemplo": "12",
            },
            {
                "campo": "descricao_abreviada",
                "rotulo": "Descrição Abreviada",
                "obrigatorio": False,
                "descricao": "Sigla ou nome curto da cultura",
                "exemplo": "ALGODAO",
            },
            {
                "campo": "descricao",
                "rotulo": "Descrição Completa",
                "obrigatorio": True,
                "descricao": "Nome oficial da cultura agrícola",
                "exemplo": "ALGODAO HERBACEO",
            },
            {
                "campo": "dias_ciclo",
                "rotulo": "Dias de Ciclo",
                "obrigatorio": False,
                "descricao": "Quantidade padrão de dias entre o plantio e a previsão de colheita da cultura (opcional)",
                "exemplo": 120,
            },
        ],
        "mapeamento_padrao": {
            "id_externo": "ID_OCUPACAO",
            "descricao_abreviada": "DA_OCUPACAO",
            "descricao": "DE_OCUPACAO",
            "dias_ciclo": "",
        },
        "exemplo_payload_recebimento": {
            "ID_OCUPACAO": "12",
            "DA_OCUPACAO": "ALGODAO",
            "DE_OCUPACAO": "ALGODAO HERBACEO",
            "DIAS_CICLO": 120,
        },
        "exemplo_payload_gravacao": {
            "id_externo": "12",
            "descricao_abreviada": "ALGODAO",
            "descricao": "ALGODAO HERBACEO",
            "dias_ciclo": 120,
        },
    },
    "variedades": {
        "entidade": "variedades",
        "nome": "Variedades",
        "descricao": "Integração de variedades e cultivares vinculados às culturas.",
        "campos_sistema": [
            {
                "campo": "id_externo",
                "rotulo": "ID Externo",
                "obrigatorio": False,
                "descricao": "Identificador único da variedade no sistema externo",
                "exemplo": "450",
            },
            {
                "campo": "descricao",
                "rotulo": "Descrição da Variedade",
                "obrigatorio": True,
                "descricao": "Nome comercial / técnico da variedade",
                "exemplo": "TMG 44 B2RF",
            },
            {
                "campo": "cultura_id_externo",
                "rotulo": "ID Externo da Cultura",
                "obrigatorio": True,
                "descricao": "ID externo da cultura à qual a variedade pertence",
                "exemplo": "12",
            },
            {
                "campo": "dias_ciclo",
                "rotulo": "Dias de Ciclo",
                "obrigatorio": False,
                "descricao": "Quantidade padrão de dias entre o plantio e a previsão de colheita da variedade (opcional)",
                "exemplo": 120,
            },
        ],
        "mapeamento_padrao": {
            "id_externo": "ID_VARIEDADE",
            "descricao": "DE_VARIEDADE",
            "cultura_id_externo": "ID_OCUPACAO",
            "dias_ciclo": "",
        },
        "exemplo_payload_recebimento": {
            "ID_VARIEDADE": "450",
            "DE_VARIEDADE": "TMG 44 B2RF",
            "ID_OCUPACAO": "12",
            "DIAS_CICLO": 120,
        },
        "exemplo_payload_gravacao": {
            "id_externo": "450",
            "descricao": "TMG 44 B2RF",
            "cultura_id_externo": "12",
            "dias_ciclo": 120,
        },
    },
    "grupos_produto": {
        "entidade": "grupos_produto",
        "nome": "Grupos de Produto",
        "descricao": "Integração de grupos de produtos e categorias de insumos agrícolas.",
        "campos_sistema": [
            {
                "campo": "id_externo",
                "rotulo": "ID Externo",
                "obrigatorio": False,
                "descricao": "Identificador único do grupo de produto no sistema externo",
                "exemplo": "10",
            },
            {
                "campo": "codigo",
                "rotulo": "Código do Grupo",
                "obrigatorio": True,
                "descricao": "Código identificador único do grupo de produto",
                "exemplo": "HERB",
            },
            {
                "campo": "descricao",
                "rotulo": "Descrição do Grupo",
                "obrigatorio": True,
                "descricao": "Descrição completa do grupo de produto",
                "exemplo": "HERBICIDAS",
            },
        ],
        "mapeamento_padrao": {
            "id_externo": "ID_GRUPO, ID_GRUPO_PRODUTO",
            "codigo": "CD_GRUPO, CODIGO",
            "descricao": "DE_GRUPO, DESCRICAO",
        },
        "exemplo_payload_recebimento": {
            "ID_GRUPO": "10",
            "CD_GRUPO": "HERB",
            "DE_GRUPO": "HERBICIDAS",
        },
        "exemplo_payload_gravacao": {
            "id_externo": "10",
            "codigo": "HERB",
            "descricao": "HERBICIDAS",
        },
    },
    "produtos": {
        "entidade": "produtos",
        "nome": "Produtos",
        "descricao": "Integração de produtos / insumos vinculados aos grupos de produto.",
        "campos_sistema": [
            {
                "campo": "id_externo",
                "rotulo": "ID Externo",
                "obrigatorio": False,
                "descricao": "Identificador único do produto no sistema externo",
                "exemplo": "205",
            },
            {
                "campo": "codigo",
                "rotulo": "Código do Produto",
                "obrigatorio": True,
                "descricao": "Código identificador único do produto",
                "exemplo": "PRD-001",
            },
            {
                "campo": "descricao",
                "rotulo": "Descrição do Produto",
                "obrigatorio": True,
                "descricao": "Descrição completa do produto / insumo",
                "exemplo": "GLIFOSATO 480 SL",
            },
            {
                "campo": "grupo_produto_id_externo",
                "rotulo": "Grupo de Produto (ID Externo, Código ou Descrição)",
                "obrigatorio": True,
                "descricao": "ID externo, código ou descrição do Grupo de Produto vinculado",
                "exemplo": "10",
            },
        ],
        "mapeamento_padrao": {
            "id_externo": "ID_PRODUTO, ID_INSUMO",
            "codigo": "CD_PRODUTO, CODIGO",
            "descricao": "DE_PRODUTO, DESCRICAO",
            "grupo_produto_id_externo": "ID_GRUPO, CD_GRUPO",
        },
        "exemplo_payload_recebimento": {
            "ID_PRODUTO": "205",
            "CD_PRODUTO": "PRD-001",
            "DE_PRODUTO": "GLIFOSATO 480 SL",
            "ID_GRUPO": "10",
        },
        "exemplo_payload_gravacao": {
            "id_externo": "205",
            "codigo": "PRD-001",
            "descricao": "GLIFOSATO 480 SL",
            "grupo_produto_id_externo": "10",
        },
    },
    "operacoes": {
        "entidade": "operacoes",
        "nome": "Operações",
        "descricao": "Integração de operações agrícolas (Manual, Mecanizado e Semi-mecanizada).",
        "campos_sistema": [
            {
                "campo": "id_externo",
                "rotulo": "ID Externo",
                "obrigatorio": False,
                "descricao": "Identificador único da operação no sistema externo",
                "exemplo": "301",
            },
            {
                "campo": "codigo",
                "rotulo": "Código da Operação",
                "obrigatorio": True,
                "descricao": "Código identificador único da operação agrícola",
                "exemplo": "OP-010",
            },
            {
                "campo": "descricao",
                "rotulo": "Descrição da Operação",
                "obrigatorio": True,
                "descricao": "Descrição completa da operação agrícola",
                "exemplo": "PULVERIZAÇÃO TERRESTRE",
            },
            {
                "campo": "tipo",
                "rotulo": "Tipo de Operação",
                "obrigatorio": True,
                "descricao": "Classificação: MANUAL, MECANIZADO ou SEMI_MECANIZADA",
                "exemplo": "MECANIZADO",
            },
        ],
        "mapeamento_padrao": {
            "id_externo": "ID_OPERACAO",
            "codigo": "CD_OPERACAO, CODIGO",
            "descricao": "DE_OPERACAO, DESCRICAO",
            "tipo": "TP_OPERACAO, TIPO",
        },
        "exemplo_payload_recebimento": {
            "ID_OPERACAO": "301",
            "CD_OPERACAO": "OP-010",
            "DE_OPERACAO": "PULVERIZAÇÃO TERRESTRE",
            "TP_OPERACAO": "MECANIZADO",
        },
        "exemplo_payload_gravacao": {
            "id_externo": "301",
            "codigo": "OP-010",
            "descricao": "PULVERIZAÇÃO TERRESTRE",
            "tipo": "MECANIZADO",
        },
    },
    "planejamento": {
        "entidade": "planejamento",
        "nome": "Planejamento Agrícola",
        "descricao": "Integração de planos operacionais, culturas por talhão e plantios agrícolas via API externa / ERP.",
        "campos_sistema": [
            {
                "campo": "id_externo",
                "rotulo": "ID Externo (Ordem / Plano)",
                "obrigatorio": False,
                "descricao": "Identificador único do planejamento no sistema externo (ex: ID_PLANO, ID_ORDEM)",
                "exemplo": "90210",
            },
            {
                "campo": "fazenda_id_externo",
                "rotulo": "Código ou ID Externo da Fazenda",
                "obrigatorio": True,
                "descricao": "Código da filial (ex: 010101) ou ID externo da fazenda onde ocorre o plantio",
                "exemplo": "010101",
            },
            {
                "campo": "safra_id_externo",
                "rotulo": "Safra Agrícola (AA/AA)",
                "obrigatorio": True,
                "descricao": "Safra agrícola do cultivo (ex: 25/26, 26/27)",
                "exemplo": "25/26",
            },
            {
                "campo": "ciclo_numero",
                "rotulo": "Ciclo de Produção (Opcional)",
                "obrigatorio": False,
                "descricao": "Opcional — deixe em branco ou informe o campo da API com o nome/número do ciclo (ex: VERÃO, SAFRINHA, INVERNO)",
                "exemplo": "VERÃO",
            },
            {
                "campo": "cultura_id_externo",
                "rotulo": "Cultura (ID ou Nome)",
                "obrigatorio": True,
                "descricao": "Identificador, sigla ou nome da cultura (ex: 12, ALGODAO, SOJA)",
                "exemplo": "ALGODAO",
            },
            {
                "campo": "variedade_id_externo",
                "rotulo": "Variedade / Cultivar",
                "obrigatorio": False,
                "descricao": "Nome ou ID da variedade da cultura (ex: TMG 44 B2RF)",
                "exemplo": "TMG 44 B2RF",
            },
            {
                "campo": "parceiro_id_externo",
                "rotulo": "Parceiro Agrícola (ID, CNPJ ou Nome)",
                "obrigatorio": False,
                "descricao": "Parceiro comercial ou produtor associado",
                "exemplo": "AGROPECUARIA SANTA LUZIA LTDA",
            },
            {
                "campo": "talhao_fisico_codigo",
                "rotulo": "Pivô / Talhão Físico",
                "obrigatorio": True,
                "descricao": "Código ou identificador do talhão físico / pivô (ex: PIVO 01)",
                "exemplo": "PIVO 01",
            },
            {
                "campo": "pivo_talhao_codigo",
                "rotulo": "Subdivisão / Talhão",
                "obrigatorio": False,
                "descricao": "Código da subdivisão agronômica ou sub-talhão (ex: PIVO 1-A)",
                "exemplo": "PIVO 1-A",
            },
            {
                "campo": "data_plantio",
                "rotulo": "Data Prevista de Plantio",
                "obrigatorio": True,
                "descricao": "Data prevista para início do plantio (YYYY-MM-DD)",
                "exemplo": "2025-11-20",
            },
            {
                "campo": "data_colheita_prevista",
                "rotulo": "Data Prevista de Colheita",
                "obrigatorio": True,
                "descricao": "Data prevista para término / colheita (YYYY-MM-DD)",
                "exemplo": "2026-04-15",
            },
            {
                "campo": "data_plantio_real",
                "rotulo": "Data Real de Plantio",
                "obrigatorio": False,
                "descricao": "Data efetiva em que o plantio ocorreu (YYYY-MM-DD)",
                "exemplo": "2025-11-22",
            },
            {
                "campo": "data_colheita_real",
                "rotulo": "Data Real de Colheita",
                "obrigatorio": False,
                "descricao": "Data efetiva em que a colheita ocorreu (YYYY-MM-DD)",
                "exemplo": "",
            },
            {
                "campo": "area_planejada_ha",
                "rotulo": "Área Planejada (ha)",
                "obrigatorio": False,
                "descricao": "Área de plantio planejada em hectares",
                "exemplo": 103.00,
            },
            {
                "campo": "status",
                "rotulo": "Status do Plano",
                "obrigatorio": False,
                "descricao": "Status operacional: RASCUNHO, PLANEJADO, EM_ANDAMENTO, CONCLUIDO ou CANCELADO",
                "exemplo": "PLANEJADO",
            },
            {
                "campo": "observacoes",
                "rotulo": "Observações",
                "obrigatorio": False,
                "descricao": "Notas e observações complementares do planejamento",
                "exemplo": "Planejamento importado via API externa",
            },
        ],
        "mapeamento_padrao": {
            "id_externo": "ID_PLANO,ID_UPNIVEL3",
            "fazenda_id_externo": "CD_FILIAL,DE_FILIAL,ID_UNIDADEADM",
            "safra_id_externo": "CD_SAFRA,DA_SAFRA",
            "ciclo_numero": "",
            "cultura_id_externo": "DE_OCUPACAO,ID_OCUPACAO,DA_OCUPACAO",
            "variedade_id_externo": "DE_VARIEDADE",
            "parceiro_id_externo": "PARCEIRO",
            "talhao_fisico_codigo": "CD_UPN3_FISICO,CD_UPNIVEL3",
            "pivo_talhao_codigo": "CD_UPNIVEL3",
            "data_plantio": "DATA_PLANTIO,DT_PLANTIO",
            "data_colheita_prevista": "DATA_COLHEITA,DT_COLHEITA",
            "data_plantio_real": "DT_PLANTIO_REAL",
            "data_colheita_real": "DT_COLHEITA_REAL",
            "area_planejada_ha": "AREA_HA,QT_AREA_PROD",
            "status": "ST_PLANO",
            "observacoes": "OBSERVACOES,DE_PER_SAFRA",
        },
        "exemplo_payload_recebimento": {
            "ID_PLANO": "90210",
            "CD_FILIAL": "010101",
            "DA_SAFRA": "25/26",
            "NR_CICLO": "1",
            "DA_OCUPACAO": "ALGODAO",
            "DE_VARIEDADE": "TMG 44 B2RF",
            "PARCEIRO": "AGROPECUARIA SANTA LUZIA LTDA",
            "CD_UPN3_FISICO": "PIVO 01",
            "CD_UPNIVEL3": "PIVO 1-A",
            "DT_PLANTIO": "2025-11-20",
            "DT_COLHEITA": "2026-04-15",
            "DT_PLANTIO_REAL": None,
            "DT_COLHEITA_REAL": None,
            "QT_AREA_PROD": 103.00,
            "ST_PLANO": "PLANEJADO",
            "OBSERVACOES": "Planejamento importado via API externa",
        },
        "exemplo_payload_gravacao": {
            "id_externo": "90210",
            "fazenda_id_externo": "010101",
            "safra_id_externo": "25/26",
            "ciclo_numero": "1",
            "cultura_id_externo": "ALGODAO",
            "variedade_id_externo": "TMG 44 B2RF",
            "parceiro_id_externo": "AGROPECUARIA SANTA LUZIA LTDA",
            "talhao_fisico_codigo": "PIVO 01",
            "pivo_talhao_codigo": "PIVO 1-A",
            "data_plantio": "2025-11-20",
            "data_colheita_prevista": "2026-04-15",
            "data_plantio_real": None,
            "data_colheita_real": None,
            "area_planejada_ha": 103.00,
            "status": "PLANEJADO",
            "observacoes": "Planejamento importado via API externa",
        },
    },
}

ID_EXTERNO_ANTERIOR_FIELD_SPEC: Dict[str, Any] = {
    "campo": "id_externo_anterior",
    "rotulo": "ID Externo Anterior (Troca de ID — Opcional)",
    "obrigatorio": False,
    "descricao": (
        "Opcional — preencha somente quando precisar trocar o ID Externo dos registros já cadastrados: "
        "informe o campo da API que traz o ID antigo para localizar exatamente o registro atual "
        "e atualizar para o novo ID Externo sem duplicar"
    ),
    "exemplo": "",
}

ID_EXTERNO_MAX_LEN_ENTIDADE: Dict[str, int] = {
    "fazendas": 50,
    "talhoes_fisicos": 50,
    "talhoes": 50,
    "safras": 50,
    "culturas": 100,
    "variedades": 100,
    "parceiros": 100,
    "grupos_produto": 100,
    "produtos": 100,
    "operacoes": 100,
    "planejamento": 100,
}

# Injeta o campo opcional `id_externo_anterior` logo após `id_externo` em todas as entidades do catálogo
for _ent_key, _esquema in ESQUEMAS_ENTIDADES_INTEGRACAO.items():
    _campos = _esquema.get("campos_sistema") or []
    if not any(c.get("campo") == "id_externo_anterior" for c in _campos):
        _idx_id = next((i for i, c in enumerate(_campos) if c.get("campo") == "id_externo"), -1)
        _insert_at = _idx_id + 1 if _idx_id >= 0 else 0
        _campos.insert(_insert_at, dict(ID_EXTERNO_ANTERIOR_FIELD_SPEC))
        _esquema["campos_sistema"] = _campos
    _mapa_pad = _esquema.get("mapeamento_padrao")
    if isinstance(_mapa_pad, dict) and "id_externo_anterior" not in _mapa_pad:
        _mapa_pad["id_externo_anterior"] = ""


def buscar_por_id_externo_com_migracao(
    model_cls: Any,
    id_ext: str,
    id_ext_anterior: str = "",
    max_len: int = 100,
) -> Tuple[Optional[Any], bool]:
    """
    Localiza um registro existente priorizando:
      1. Match exato pelo novo `id_externo` (idempotente após migração)
      2. Match exato pelo `id_externo_anterior` (migração segura de chave)
    Retorna (instancia_ou_None, encontrado_pelo_id_anterior).
    """
    id_novo_safe = (id_ext or "").strip()[:max_len]
    id_ant_safe = (id_ext_anterior or "").strip()[:max_len]
    if id_novo_safe:
        found = model_cls.objects.filter(id_externo=id_novo_safe).first()
        if found is not None:
            return (found, False)
    if id_ant_safe and id_ant_safe != id_novo_safe:
        found_ant = model_cls.objects.filter(id_externo=id_ant_safe).first()
        if found_ant is not None:
            return (found_ant, True)
    return (None, False)


def aplicar_troca_id_externo_segura(
    model_cls: Any,
    obj: Any,
    id_novo: str,
    max_len: int = 100,
    nome_entidade: str = "registro",
    permitir_substituir_existente: bool = True,
) -> bool:
    """
    Atualiza `obj.id_externo` para `id_novo[:max_len]` preservando o mesmo registro (UUID).
    Valida colisão contra outros registros da mesma tabela antes de alterar.
    Retorna True se `id_externo` foi efetivamente alterado no objeto em memória.
    """
    id_safe = (id_novo or "").strip()[:max_len]
    if not id_safe:
        return False
    atual = (getattr(obj, "id_externo", "") or "").strip()
    if atual == id_safe:
        return False
    if atual and not permitir_substituir_existente:
        return False
    if model_cls.objects.filter(id_externo=id_safe).exclude(id=obj.id).exists():
        raise ValueError(
            f"O novo ID Externo '{id_safe}' já está vinculado a outro registro de {nome_entidade}."
        )
    obj.id_externo = id_safe
    return True


def obter_ou_criar_config_integracao(entidade: str) -> ConfiguracaoIntegracaoAPI:
    """Retorna a configuração persistida da entidade ou cria com o mapeamento padrão."""
    esquema = ESQUEMAS_ENTIDADES_INTEGRACAO.get(entidade, {})
    default_map = esquema.get("mapeamento_padrao", {})
    nome_entidade = esquema.get("nome", entidade.capitalize())

    cfg, created = ConfiguracaoIntegracaoAPI.objects.get_or_create(
        entidade=entidade,
        defaults={
            "nome_integracao": f"API de {nome_entidade}",
            "url_endpoint": "",
            "metodo_http": "GET",
            "tipo_autenticacao": "CLIENT_ID",
            "header_autenticacao": "client_id",
            "token_autenticacao": "",
            "caminho_lista_json": "",
            "mapeamento_payload": default_map,
            "ativo": True,
        },
    )
    # Garante que todas as chaves de campos_sistema existam no mapeamento_payload
    mudou = False
    mapa_atual = dict(cfg.mapeamento_payload or {})
    for k, v in default_map.items():
        if k not in mapa_atual or (v and not str(mapa_atual[k]).strip()):
            mapa_atual[k] = v
            mudou = True
    if mudou:
        cfg.mapeamento_payload = mapa_atual
        cfg.save(update_fields=["mapeamento_payload"])
    return cfg


def _get_nested_value(obj: dict, path: str) -> Any:
    """Busca um valor em dicionário suportando notação de ponto (ex: 'dados.cliente.nome') e case-insensitive."""
    if not isinstance(obj, dict) or not path:
        return None
    parts = [p.strip() for p in path.split(".") if p.strip()]
    curr: Any = obj
    for part in parts:
        if not isinstance(curr, dict):
            return None
        if part in curr:
            curr = curr[part]
        else:
            # Tentativa case-insensitive
            part_lower = part.lower()
            found_key = next((k for k in curr.keys() if str(k).lower() == part_lower), None)
            if found_key is not None:
                curr = curr[found_key]
            else:
                return None
    return curr


def _normalizar_int_positivo_integracao(valor: Any) -> Optional[int]:
    if valor in (None, ""):
        return None
    try:
        num = int(round(float(str(valor).strip().replace(",", "."))))
        return num if num > 0 else None
    except (TypeError, ValueError):
        return None


def _normalizar_condicao_irrigacao(valor: Any) -> str:
    if valor in (None, ""):
        return ""
    import unicodedata
    s = "".join(
        ch for ch in unicodedata.normalize("NFD", str(valor).strip().upper())
        if unicodedata.category(ch) != "Mn"
    )
    if s in ("SEQUEIRO", "SEQ", "N", "NAO", "0", "FALSE"):
        return "SEQUEIRO"
    if s in ("IRRIGADO", "IRRIGADA", "IRR", "S", "SIM", "1", "TRUE"):
        return "IRRIGADO"
    return ""


def _normalizar_tipo_irrigacao(valor: Any) -> str:
    if valor in (None, ""):
        return ""
    import unicodedata
    s = "".join(
        ch for ch in unicodedata.normalize("NFD", str(valor).strip().upper())
        if unicodedata.category(ch) != "Mn"
    )
    if "PIVO" in s:
        return "PIVO"
    if "GOTEJ" in s:
        return "GOTEJAMENTO"
    return ""


def _normalizar_tipo_operacao(valor: Any) -> str:
    if valor in (None, ""):
        return ""
    import unicodedata
    s = "".join(
        ch for ch in unicodedata.normalize("NFD", str(valor).strip().upper())
        if unicodedata.category(ch) != "Mn"
    )
    s_clean = s.replace("-", "_").replace(" ", "_")
    if "SEMI" in s_clean or s_clean in ("SM", "S_M"):
        return "SEMI_MECANIZADA"
    if "MANUAL" in s_clean or s_clean == "M":
        return "MANUAL"
    if "MECANIZ" in s_clean or s_clean in ("MEC", "MC"):
        return "MECANIZADO"
    return ""


def _normalizar_chave_de_para(valor: Any) -> str:
    if valor is None:
        return ""
    txt = str(valor).strip()
    if not txt:
        return ""
    import unicodedata
    return "".join(
        ch for ch in unicodedata.normalize("NFD", txt.upper())
        if unicodedata.category(ch) != "Mn"
    )


def _aplicar_de_para_campo(
    valor: Any,
    regras_campo: Optional[List[Dict[str, Any]]],
) -> Tuple[Any, bool]:
    """
    Aplica a tabela DE/PARA de valores configurada para um campo.
    - Comparação insensível a caixa, espaços extras e acentos;
    - Suporta múltiplos sinônimos separados por vírgula em `de` (ex: 'M, MEC' -> 'MECANIZADO');
    - Retorna (valor_traduzido, aplicou_bool).
    """
    if valor is None or not regras_campo or not isinstance(regras_campo, list):
        return valor, False

    val_norm = _normalizar_chave_de_para(valor)
    if not val_norm:
        return valor, False

    for regra in regras_campo:
        if not isinstance(regra, dict):
            continue
        de_raw = str(regra.get("de") if regra.get("de") is not None else "").strip()
        para_val = str(regra.get("para") if regra.get("para") is not None else "").strip()
        if not de_raw or not para_val:
            continue
        # Verifica primeiro o texto completo e depois sinônimos separados por vírgula
        if _normalizar_chave_de_para(de_raw) == val_norm:
            return para_val, True
        if "," in de_raw:
            for token in de_raw.split(","):
                if _normalizar_chave_de_para(token) == val_norm:
                    return para_val, True

    return valor, False


def mapear_item_payload(
    raw_item: Dict[str, Any],
    mapeamento: Dict[str, str],
    entidade: str,
    de_para_valores: Optional[Dict[str, List[Dict[str, Any]]]] = None,
) -> Dict[str, Any]:
    """
    Transforma um item do payload de recebimento (qualquer formato externo)
    no payload de gravação padronizado do sistema usando o mapeamento configurado
    e a tabela DE/PARA de valores por campo (quando configurada).
    Cada valor em `mapeamento` pode ser uma chave simples (ex: 'DE_OCUPACAO')
    ou múltiplas chaves de fallback separadas por vírgula (ex: 'id_externo, ID_OCUPACAO, id').
    """
    esquema = ESQUEMAS_ENTIDADES_INTEGRACAO.get(entidade, {})
    mapa_efetivo = {**(esquema.get("mapeamento_padrao", {})), **(mapeamento or {})}
    if "id_externo_anterior" not in mapa_efetivo:
        mapa_efetivo["id_externo_anterior"] = ""
    de_para_efetivo = de_para_valores if isinstance(de_para_valores, dict) else {}
    resultado: Dict[str, Any] = {}

    for campo_sistema, expressao_origem in mapa_efetivo.items():
        candidatos = [c.strip() for c in str(expressao_origem or "").split(",") if c.strip()]
        # Sempre inclui o próprio nome do campo do sistema como candidato de fallback
        if campo_sistema not in candidatos:
            candidatos.append(campo_sistema)

        valor_encontrado = None
        for cand in candidatos:
            val = _get_nested_value(raw_item, cand)
            if val is not None and str(val).strip() != "":
                valor_encontrado = val
                break

        # Aplica DE/PARA de valores antes dos normalizadores padrão (precedência absoluta)
        regras_campo = de_para_efetivo.get(campo_sistema)
        if valor_encontrado is not None and regras_campo:
            valor_traduzido, aplicou_dp = _aplicar_de_para_campo(valor_encontrado, regras_campo)
            if aplicou_dp:
                valor_encontrado = valor_traduzido

        if campo_sistema == "dias_ciclo":
            resultado[campo_sistema] = _normalizar_int_positivo_integracao(valor_encontrado)
        elif campo_sistema == "condicao_irrigacao":
            resultado[campo_sistema] = _normalizar_condicao_irrigacao(valor_encontrado)
        elif campo_sistema == "tipo_irrigacao":
            resultado[campo_sistema] = _normalizar_tipo_irrigacao(valor_encontrado)
        elif entidade == "operacoes" and campo_sistema == "tipo":
            resultado[campo_sistema] = _normalizar_tipo_operacao(valor_encontrado)
        elif valor_encontrado is None:
            resultado[campo_sistema] = ""
        elif isinstance(valor_encontrado, (int, float)):
            if campo_sistema in ("area_ha", "area_planejada_ha"):
                resultado[campo_sistema] = float(valor_encontrado)
            else:
                resultado[campo_sistema] = str(valor_encontrado).strip()
        else:
            resultado[campo_sistema] = str(valor_encontrado).strip()

    return resultado


def extrair_lista_do_payload(raw_data: Any, caminho_lista_json: str = "") -> List[Dict[str, Any]]:
    """Extrai a lista de registros de um payload JSON recebido."""
    if isinstance(raw_data, list):
        return [r for r in raw_data if isinstance(r, dict)]

    if not isinstance(raw_data, dict):
        return []

    if caminho_lista_json and caminho_lista_json.strip():
        extraido = _get_nested_value(raw_data, caminho_lista_json.strip())
        if isinstance(extraido, list):
            return [r for r in extraido if isinstance(r, dict)]
        if isinstance(extraido, dict):
            return [extraido]

    for key in ["itens", "items", "results", "data", "registros", "parceiros", "culturas", "variedades", "safras", "fazendas", "talhoes"]:
        if key in raw_data and isinstance(raw_data[key], list):
            return [r for r in raw_data[key] if isinstance(r, dict)]

    return [raw_data]


def requisitar_endpoint_externo(
    cfg: ConfiguracaoIntegracaoAPI,
    params_extras: Optional[Dict[str, Any]] = None,
    query_params: Optional[Dict[str, Any]] = None,
) -> List[Dict[str, Any]]:
    """Realiza chamada HTTP para a API externa configurada e extrai a lista de itens."""
    url = (cfg.url_endpoint or "").strip()
    if not url:
        raise ValueError(f"Nenhuma URL de endpoint configurada para '{cfg.get_entidade_display()}'.")

    from .integracoes_merge import resolver_query_params_entidade

    resolved_query = resolver_query_params_entidade(
        cfg.entidade,
        query_params_runtime=query_params,
        validar_obrigatorios=True,
    )

    headers = {
        "Accept": "application/json",
        "Content-Type": "application/json",
        "User-Agent": "CockpitAgricola-Integracao/1.0",
    }

    headers_list = cfg.headers_requisicao or []
    has_dynamic = False
    if isinstance(headers_list, list):
        for h in headers_list:
            if isinstance(h, dict):
                k = (h.get("chave") or h.get("key") or "").strip()
                v = str(h.get("valor") if h.get("valor") is not None else h.get("value") or "").strip()
                if k:
                    headers[k] = v
                    has_dynamic = True

    if not has_dynamic:
        token = (cfg.token_autenticacao or "").strip()
        header_name = (cfg.header_autenticacao or "Authorization").strip() or "Authorization"

        if cfg.tipo_autenticacao == "CLIENT_ID" and token:
            headers[header_name] = token
        elif cfg.tipo_autenticacao == "BEARER" and token:
            headers[header_name] = token if token.lower().startswith("bearer ") else f"Bearer {token}"
        elif cfg.tipo_autenticacao in ("API_KEY", "CUSTOM") and token:
            headers[header_name] = token
        elif cfg.tipo_autenticacao == "BASIC" and token:
            encoded = base64.b64encode(token.encode("utf-8")).decode("ascii") if ":" in token else token
            headers[header_name] = f"Basic {encoded}"
        elif token and header_name:
            headers[header_name] = token

    import requests

    metodo = (cfg.metodo_http or "GET").upper()
    clean_params: Dict[str, str] = {}
    if metodo == "GET" and params_extras:
        clean_params = {k: str(v) for k, v in params_extras.items() if v is not None and str(v).strip() != ""}
    if resolved_query:
        clean_params.update(resolved_query)

    if metodo == "POST":
        resp = requests.post(
            url,
            headers=headers,
            params=resolved_query or None,
            json=params_extras or {},
            timeout=25,
        )
    else:
        resp = requests.get(url, headers=headers, params=clean_params or None, timeout=25)

    resp.raise_for_status()
    try:
        parsed = resp.json()
    except Exception:
        raw_body = resp.text
        parsed = json.loads(raw_body) if raw_body.strip() else []

    if isinstance(parsed, dict):
        erro_api = parsed.get("error") or parsed.get("erro") or parsed.get("errorMessage")
        if erro_api and not any(
            isinstance(parsed.get(k), list)
            for k in ("itens", "items", "results", "data", "registros")
        ):
            raise ValueError(f"Erro retornado pela API externa: {erro_api}")

    return extrair_lista_do_payload(parsed, cfg.caminho_lista_json)


def obter_itens_mapeados_integracao(
    entidade: str,
    payload_direto: Optional[Any] = None,
    filtro: str = "",
    cd_filial: str = "",
    limit: int = 300,
    ambiente: str = "PROD",
    query_params: Optional[Dict[str, Any]] = None,
) -> List[Dict[str, Any]]:
    """
    Obtém os dados brutos (de um payload JSON enviado, da URL da API configurada,
    ou do conector interno legado caso nenhuma URL externa esteja preenchida)
    e retorna os registros já transformados pelo Mapeamento de Payload (De/Para).
    """
    cfg = obter_ou_criar_config_integracao(entidade)

    if payload_direto is not None:
        raw_items = extrair_lista_do_payload(payload_direto, cfg.caminho_lista_json)
    elif cfg.url_endpoint and cfg.url_endpoint.strip():
        raw_items = requisitar_endpoint_externo(
            cfg,
            params_extras={
                "filtro": filtro,
                "search": filtro,
                "cd_filial": cd_filial,
                "limit": limit,
                "ambiente": ambiente,
            },
            query_params=query_params,
        )
    else:
        # Provedor interno padrão quando nenhuma URL externa estiver configurada
        from apps.pivots.pims_oracle import (
            fetch_fazendas_pims,
            fetch_talhoes_pims,
            fetch_pivos_talhao_pims,
            fetch_safras_pims,
            fetch_culturas_pims,
            fetch_variedades_pims,
            fetch_parceiros_oracle,
        )

        if entidade == "fazendas":
            raw_items = fetch_fazendas_pims(ambiente=ambiente)
        elif entidade == "talhoes_fisicos":
            raw_items = fetch_talhoes_pims(ambiente=ambiente, filtro=filtro or None, cd_filial=cd_filial or None)
        elif entidade == "talhoes":
            raw_items = fetch_pivos_talhao_pims(ambiente=ambiente, filtro=filtro or None, cd_filial=cd_filial or None)
        elif entidade == "safras":
            raw_items = fetch_safras_pims(ambiente=ambiente)
        elif entidade == "culturas":
            raw_items = fetch_culturas_pims(ambiente=ambiente)
        elif entidade == "variedades":
            raw_items = fetch_variedades_pims(ambiente=ambiente)
        elif entidade == "parceiros":
            raw_items = fetch_parceiros_oracle(ambiente=ambiente, filtro=filtro or None, limit=limit)
        else:
            raw_items = []

    cfg.ultima_sincronizacao = timezone.now()
    cfg.save(update_fields=["ultima_sincronizacao"])

    from .integracoes_merge import get_de_para_valores_entidade
    de_para_valores = get_de_para_valores_entidade(entidade)

    return [
        mapear_item_payload(item, cfg.mapeamento_payload, entidade, de_para_valores=de_para_valores)
        for item in raw_items
    ]




def executar_busca_candidatos(
    entidade: str,
    filtro: str = "",
    limit: int = 300,
    query_params: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    """
    Consulta os registros da integração externa (via API mapeada ou conector legado)
    e sinaliza para cada item se ele já se encontra cadastrado no banco do sistema.
    """
    itens_brutos = obter_itens_mapeados_integracao(
        entidade, filtro=filtro, limit=limit, query_params=query_params
    )
    q_filtro = (filtro or "").strip().lower()

    # Identifica registros já existentes no banco local
    existing_ids = set()
    existing_sec = set()

    if entidade == "fazendas":
        from apps.pivots.models import Fazenda
        existing_ids = set(str(v) for v in Fazenda.objects.exclude(id_externo="").values_list("id_externo", flat=True))
        existing_sec = set(str(v).lower() for v in Fazenda.objects.exclude(filial="").values_list("filial", flat=True))
    elif entidade == "safras":
        from apps.operations.models import Safra
        existing_ids = set(str(v) for v in Safra.objects.exclude(id_externo="").values_list("id_externo", flat=True))
        existing_sec = set(str(v).lower() for v in Safra.objects.values_list("nome", flat=True))
    elif entidade == "culturas":
        from apps.operations.models import Cultura
        existing_ids = set(str(v) for v in Cultura.objects.exclude(id_externo="").values_list("id_externo", flat=True))
        existing_sec = set(str(v).lower() for v in Cultura.objects.values_list("descricao", flat=True))
    elif entidade == "variedades":
        from apps.operations.models import Variedade
        existing_ids = set(str(v) for v in Variedade.objects.exclude(id_externo="").values_list("id_externo", flat=True))
        existing_sec = set(str(v).lower() for v in Variedade.objects.values_list("descricao", flat=True))
    elif entidade == "talhoes_fisicos":
        from apps.pivots.models import Talhao
        existing_ids = set(str(v) for v in Talhao.objects.exclude(id_externo="").values_list("id_externo", flat=True))
        existing_sec = set(str(v).lower() for v in Talhao.objects.values_list("codigo", flat=True))
    elif entidade == "talhoes":
        from apps.pivots.models import PivoTalhao
        existing_ids = set(str(v) for v in PivoTalhao.objects.exclude(id_externo="").values_list("id_externo", flat=True))
        existing_sec = set(str(v).lower() for v in PivoTalhao.objects.values_list("codigo", flat=True))
    elif entidade == "parceiros":
        from apps.operations.models import Parceiro
        existing_ids = set(str(v) for v in Parceiro.objects.exclude(id_externo="").values_list("id_externo", flat=True))
        existing_sec = set(str(v).lower() for v in Parceiro.objects.exclude(cpf_cnpj="").values_list("cpf_cnpj", flat=True))
    elif entidade == "grupos_produto":
        from apps.operations.models import GrupoProduto
        existing_ids = set(str(v) for v in GrupoProduto.objects.exclude(id_externo="").values_list("id_externo", flat=True))
        existing_sec = set(str(v).lower() for v in GrupoProduto.objects.values_list("codigo", flat=True))
    elif entidade == "produtos":
        from apps.operations.models import Produto
        existing_ids = set(str(v) for v in Produto.objects.exclude(id_externo="").values_list("id_externo", flat=True))
        existing_sec = set(str(v).lower() for v in Produto.objects.values_list("codigo", flat=True))
    elif entidade == "operacoes":
        from apps.operations.models import Operacao
        existing_ids = set(str(v) for v in Operacao.objects.exclude(id_externo="").values_list("id_externo", flat=True))
        existing_sec = set(str(v).lower() for v in Operacao.objects.values_list("codigo", flat=True))
    elif entidade == "planejamento":
        from apps.operations.models import PlanoOperacional
        existing_ids = set(str(v) for v in PlanoOperacional.objects.exclude(id_externo="").values_list("id_externo", flat=True))

    candidatos = []
    for it in itens_brutos:
        # Filtro de texto em memória caso a API externa não tenha filtrado
        if q_filtro:
            valores_texto = " ".join(str(v).lower() for v in it.values() if v is not None)
            if q_filtro not in valores_texto:
                continue

        id_ext = str(it.get("id_externo") or "").strip()
        id_ext_ant = str(it.get("id_externo_anterior") or "").strip()
        sec_val = str(it.get("filial") or it.get("nome") or it.get("codigo") or it.get("descricao") or it.get("cpf_cnpj") or it.get("pivo_talhao_codigo") or it.get("talhao_fisico_codigo") or "").strip().lower()

        ja_cadastrado = False
        if (id_ext and id_ext in existing_ids) or (id_ext_ant and id_ext_ant in existing_ids):
            ja_cadastrado = True
        elif sec_val and sec_val in existing_sec:
            ja_cadastrado = True

        candidatos.append({
            **it,
            "ja_cadastrado": ja_cadastrado,
        })

    return {
        "sucesso": True,
        "total": len(candidatos),
        "itens": candidatos,
    }


def _normalizar_data_integracao(valor: Any) -> Optional[str]:
    """Normaliza datas vindas de APIs externas (ISO-8601 com hora/Z, DD/MM/YYYY, YYYY-MM-DD) para YYYY-MM-DD."""
    if valor is None:
        return None
    s = str(valor).strip()
    if not s:
        return None
    # Corta componente de hora em ISO-8601 (ex: "2019-10-01T00:00:00.000Z" ou "2019-10-01 00:00:00")
    if "T" in s:
        s = s.split("T", 1)[0].strip()
    elif " " in s:
        s = s.split(" ", 1)[0].strip()
    d_clean = s[:10].replace("/", "-")
    parts = d_clean.split("-")
    if len(parts) == 3:
        if len(parts[0]) == 4:
            return f"{parts[0]}-{parts[1].zfill(2)}-{parts[2].zfill(2)}"
        elif len(parts[2]) == 4:
            return f"{parts[2]}-{parts[1].zfill(2)}-{parts[0].zfill(2)}"
        elif len(parts[2]) == 2:
            return f"20{parts[2]}-{parts[1].zfill(2)}-{parts[0].zfill(2)}"
    return d_clean


def _normalizar_float_integracao(valor: Any) -> float:
    if valor in (None, ""):
        return 0.0
    try:
        return float(str(valor).replace(",", "."))
    except (TypeError, ValueError):
        return 0.0


def executar_importacao_itens(
    entidade: str,
    itens: List[Dict[str, Any]],
    sobrescrever_existentes: bool = True,
    usuario: Any = None,
) -> Dict[str, Any]:
    """
    Importa ou atualiza em lote os itens selecionados pelo usuário,
    com opção de sobrescrever registros que possuam o mesmo ID Externo.
    """
    from django.db import transaction
    from apps.core.models import AuditLog
    from apps.core.integracoes_merge import (
        aplicar_regras_automaticas_em_instancia,
        get_merge_config_entidade,
    )

    if not itens:
        return {
            "sucesso": False,
            "detail": "Nenhum item selecionado para importação.",
            "total_processados": 0,
            "total_criados": 0,
            "total_atualizados": 0,
            "total_ignorados": 0,
            "erros": [],
        }

    cfg_merge = get_merge_config_entidade(entidade)
    campos_permitidos_api = set(cfg_merge.get("campos_alteracao_permitidos") or [])
    regras_automaticas = cfg_merge.get("regras_automaticas") or []
    has_status_rule = any(
        r.get("ativa", True) and r.get("campo_destino") == "status" for r in regras_automaticas
    )

    total_criados = 0
    total_atualizados = 0
    total_ignorados = 0
    erros = []

    with transaction.atomic():
        if entidade == "fazendas":
            from apps.pivots.models import Fazenda, Empresa
            empresa_padrao = Empresa.objects.first()

            for item in itens:
                nome = str(item.get("nome") or "").strip()
                filial = str(item.get("filial") or "").strip()
                id_ext = str(item.get("id_externo") or "").strip()
                id_ext_anterior = str(item.get("id_externo_anterior") or "").strip()

                if not nome:
                    continue

                try:
                    with transaction.atomic():
                        obj, migrado_id = buscar_por_id_externo_com_migracao(
                            Fazenda, id_ext, id_ext_anterior, max_len=50
                        )
                        if not obj and filial:
                            obj = Fazenda.objects.filter(filial=filial[:6]).first()

                        filial_safe = (filial or (id_ext if len(id_ext) <= 6 else ""))[:6]
                        codigo_safe = (filial or id_ext)[:50]
                        id_ext_safe = (id_ext or filial)[:50]

                        if obj:
                            if sobrescrever_existentes:
                                if "nome" in campos_permitidos_api:
                                    obj.nome = nome[:150]
                                if "filial" in campos_permitidos_api and filial_safe:
                                    obj.filial = filial_safe
                                aplicar_troca_id_externo_segura(
                                    Fazenda,
                                    obj,
                                    id_ext_safe,
                                    max_len=50,
                                    nome_entidade="Fazendas",
                                    permitir_substituir_existente=migrado_id,
                                )
                                obj.save()
                                aplicar_regras_automaticas_em_instancia(
                                    entidade, obj, regras_automaticas, contexto_execucao="MERGE"
                                )
                                total_atualizados += 1
                            else:
                                total_ignorados += 1
                        else:
                            obj = Fazenda.objects.create(
                                empresa=empresa_padrao,
                                nome=nome[:150],
                                filial=filial_safe,
                                id_externo=id_ext_safe,
                                codigo=codigo_safe,
                                ativo=True,
                            )
                            aplicar_regras_automaticas_em_instancia(
                                entidade, obj, regras_automaticas, contexto_execucao="INCLUSAO"
                            )
                            total_criados += 1
                except Exception as e:
                    erros.append({"item": nome, "erro": str(e)})
        elif entidade == "planejamento":
            from datetime import date as _date, timedelta as _timedelta
            from apps.core.models import ParametroSistema
            from apps.operations.models import PlanoOperacional, Safra, Ciclo, Cultura, Variedade, Parceiro
            from apps.pivots.models import Fazenda, Talhao, PivoTalhao, Pivo

            fazenda_padrao = Fazenda.objects.first()
            pivos_talhao_tocados = set()
            dias_ciclo_padrao = 120
            try:
                param_ciclo = ParametroSistema.objects.filter(chave="dias_ciclo_colheita_padrao").first()
                if param_ciclo and param_ciclo.valor:
                    parsed_dias = int(round(float(str(param_ciclo.valor).strip().replace(",", "."))))
                    if parsed_dias > 0:
                        dias_ciclo_padrao = parsed_dias
            except Exception:
                pass

            for item in itens:
                id_ext = str(item.get("id_externo") or "").strip()
                id_ext_anterior = str(item.get("id_externo_anterior") or "").strip()
                fazenda_id_ext = str(item.get("fazenda_id_externo") or "").strip()
                safra_id_ext = str(item.get("safra_id_externo") or "").strip()
                ciclo_raw = str(item.get("ciclo_numero") or "").strip()
                cultura_id_ext = str(item.get("cultura_id_externo") or "").strip()
                variedade_id_ext = str(item.get("variedade_id_externo") or "").strip()
                parceiro_id_ext = str(item.get("parceiro_id_externo") or "").strip()
                talhao_fisico_cod = str(item.get("talhao_fisico_codigo") or "").strip()
                pivo_talhao_cod = str(item.get("pivo_talhao_codigo") or "").strip()
                dt_plantio = str(item.get("data_plantio") or "").strip()
                dt_colheita = str(item.get("data_colheita_prevista") or "").strip()
                dt_plantio_real = str(item.get("data_plantio_real") or "").strip() or None
                dt_colheita_real = str(item.get("data_colheita_real") or "").strip() or None
                status_plano = str(item.get("status") or "").strip().upper()
                obs = str(item.get("observacoes") or "").strip()
                raw_area = item.get("area_planejada_ha")
                try:
                    area_ha = float(str(raw_area).replace(",", ".")) if raw_area not in (None, "") else 0.0
                except (TypeError, ValueError):
                    area_ha = 0.0

                label_identificador = f"{pivo_talhao_cod or talhao_fisico_cod or 'Talhão'} - {cultura_id_ext or 'Cultura'} ({safra_id_ext or 'Safra'})"

                if not dt_plantio:
                    erros.append({"item": label_identificador, "erro": "Data de plantio é obrigatória."})
                    continue

                try:
                    import re

                    def _parse_date(d_str):
                        if not d_str: return None
                        d_clean = d_str[:10].replace("/", "-")
                        parts = d_clean.split("-")
                        if len(parts) == 3:
                            if len(parts[0]) == 4:
                                return d_clean
                            elif len(parts[2]) == 4:
                                return f"{parts[2]}-{parts[1].zfill(2)}-{parts[0].zfill(2)}"
                            elif len(parts[2]) == 2:
                                return f"20{parts[2]}-{parts[1].zfill(2)}-{parts[0].zfill(2)}"
                        return d_clean

                    def _gerar_candidatos_talhao(cod_raw):
                        cod = str(cod_raw or "").strip().upper()
                        if not cod:
                            return [], []
                        sub_cands = [cod]
                        fis_cands = [cod]
                        # Padrão de pivô: P1A, P10B, P6B
                        m = re.match(r"^P0*([1-9]\d*)([A-Z]+)$", cod)
                        if m:
                            num, suf = m.group(1), m.group(2)
                            sub_cands.extend([f"PIVO {num}-{suf}", f"PIVÔ {num}-{suf}", f"PIVO {num}{suf}", f"{num}-{suf}"])
                            fis_cands.extend([f"PIVO {num}", f"PIVÔ {num}", f"P{num}", num])
                        else:
                            m_p = re.match(r"^P0*([1-9]\d*)$", cod)
                            if m_p:
                                num = m_p.group(1)
                                fis_cands.extend([f"PIVO {num}", f"PIVÔ {num}", num])
                            else:
                                # Divisão genérica com hífen para qualquer talhão (ex.: T01-A, TALHAO 5-B, SQ02-A)
                                m_gen = re.match(r"^(.+?)\s*-\s*([A-Z]+)$", cod)
                                if m_gen:
                                    base = m_gen.group(1).strip()
                                    if base:
                                        fis_cands.append(base)
                                else:
                                    m_sub = re.match(r"^0*(\d+)([A-Z]+)$", cod)
                                    if m_sub:
                                        num, suf = m_sub.group(1), m_sub.group(2)
                                        sub_cands.extend([f"{num}-{suf}", f"0{num}-{suf}"])
                                        fis_cands.extend([num, f"TALHAO {num}", cod])
                                    elif cod.isdigit():
                                        num = str(int(cod))
                                        fis_cands.extend([num, f"TALHAO {num}"])
                        return list(dict.fromkeys(sub_cands)), list(dict.fromkeys(fis_cands))

                    d_ini = _parse_date(dt_plantio)
                    d_fim = _parse_date(dt_colheita)
                    d_ini_real = _parse_date(dt_plantio_real)
                    d_fim_real = _parse_date(dt_colheita_real)

                    if not status_plano and not has_status_rule:
                        hoje_iso = timezone.localdate().isoformat()
                        ref_ini = d_ini_real or d_ini
                        ref_fim = d_fim_real or d_fim
                        if ref_fim and ref_fim < hoje_iso:
                            status_plano = "COLHIDO"
                        elif ref_ini and ref_ini <= hoje_iso:
                            status_plano = "FINALIZADO"
                        else:
                            status_plano = "PLANEJADO"

                    # 1. Fazenda
                    fazenda = None
                    if fazenda_id_ext:
                        faz_nome_clean = fazenda_id_ext.split(" - ", 1)[1].strip() if " - " in fazenda_id_ext else fazenda_id_ext
                        fazenda = (
                            Fazenda.objects.filter(id_externo=fazenda_id_ext).first()
                            or Fazenda.objects.filter(filial=fazenda_id_ext).first()
                            or (Fazenda.objects.filter(filial=f"010{fazenda_id_ext}").first() if fazenda_id_ext.isdigit() and len(fazenda_id_ext) == 3 else None)
                            or Fazenda.objects.filter(codigo=fazenda_id_ext).first()
                            or Fazenda.objects.filter(nome__iexact=faz_nome_clean).first()
                        )
                    if not fazenda:
                        if fazenda_id_ext:
                            erros.append({
                                "item": label_identificador,
                                "erro": f"Fazenda '{fazenda_id_ext}' não cadastrada no sistema. Sincronize esta fazenda antes de importar o planejamento.",
                            })
                            continue
                        fazenda = fazenda_padrao

                    sub_cands, fis_cands = _gerar_candidatos_talhao(pivo_talhao_cod or talhao_fisico_cod)
                    if talhao_fisico_cod and talhao_fisico_cod != pivo_talhao_cod:
                        _, extra_fis = _gerar_candidatos_talhao(talhao_fisico_cod)
                        for ef in extra_fis:
                            if ef not in fis_cands:
                                fis_cands.append(ef)

                    # 2. Busca Pivô Talhão (Subdivisão) existente
                    pivo_talhao = None
                    for cand in sub_cands:
                        pivo_talhao = (
                            PivoTalhao.objects.filter(codigo__iexact=cand, fazenda=fazenda).first()
                            if fazenda
                            else PivoTalhao.objects.filter(codigo__iexact=cand).first()
                        )
                        if pivo_talhao:
                            break
                    if not pivo_talhao and id_ext:
                        pivo_talhao = PivoTalhao.objects.filter(id_externo=id_ext).first()

                    # 3. Talhão Físico (Pivô Cheio)
                    talhao_fisico = pivo_talhao.pivo_fisico if (pivo_talhao and pivo_talhao.pivo_fisico) else None
                    if not talhao_fisico:
                        for cand in fis_cands:
                            if fazenda:
                                talhao_fisico = (
                                    Talhao.objects.filter(codigo__iexact=cand, fazenda=fazenda).first()
                                    or Talhao.objects.filter(id_externo=cand, fazenda=fazenda).first()
                                )
                            else:
                                talhao_fisico = (
                                    Talhao.objects.filter(codigo__iexact=cand).first()
                                    or Talhao.objects.filter(id_externo=cand).first()
                                )
                            if talhao_fisico:
                                break

                    # Se ainda não existe Talhão Físico cadastrado na fazenda, cria automaticamente (mesmo sem shape/KML)
                    raw_cod_talhao = (pivo_talhao_cod or talhao_fisico_cod).strip().upper()
                    raw_cod_fis_expl = (talhao_fisico_cod or "").strip().upper()
                    if not talhao_fisico and fazenda and (raw_cod_fis_expl or raw_cod_talhao):
                        novo_cod_fis = ""
                        if raw_cod_fis_expl:
                            m_expl_pivo = re.match(r"^P([1-9]\d*)$", raw_cod_fis_expl)
                            novo_cod_fis = f"PIVO {int(m_expl_pivo.group(1))}" if m_expl_pivo else raw_cod_fis_expl[:50]
                        else:
                            m_pivo_cod = re.match(r"^P([1-9]\d*)([A-Z]*)$", raw_cod_talhao)
                            m_gen_cod = re.match(r"^(.+?)\s*-\s*([A-Z]+)$", raw_cod_talhao)
                            if m_pivo_cod:
                                novo_cod_fis = f"PIVO {int(m_pivo_cod.group(1))}"
                            elif m_gen_cod and m_gen_cod.group(1).strip():
                                novo_cod_fis = m_gen_cod.group(1).strip()[:50]
                            else:
                                novo_cod_fis = raw_cod_talhao[:50]
                        if novo_cod_fis:
                            talhao_fisico, created_tf = Talhao.objects.get_or_create(
                                fazenda=fazenda,
                                codigo=novo_cod_fis,
                                defaults={
                                    "nome": novo_cod_fis,
                                    "descricao": f"{novo_cod_fis} - {fazenda.nome}",
                                    "area_ha": area_ha if area_ha > 0 else 0,
                                    "ativo": True,
                                },
                            )
                            if created_tf:
                                from apps.pivots.vigencia import garantir_vigencia_inicial
                                garantir_vigencia_inicial(talhao_fisico, user=usuario, motivo="Criado via Integração API")

                    # Se ainda não existe o registro na tabela Talhão (PivoTalhao), cria com o código original vinculado ao Talhão Físico
                    if not pivo_talhao and fazenda and raw_cod_talhao:
                        pt_codigo = raw_cod_talhao[:50]

                        pivo_talhao = (
                            PivoTalhao.objects.filter(fazenda=fazenda, codigo__iexact=pt_codigo).first()
                        )
                        if not pivo_talhao:
                            pivo_talhao = PivoTalhao.objects.create(
                                fazenda=fazenda,
                                pivo_fisico=talhao_fisico,
                                codigo=pt_codigo,
                                nome=pt_codigo,
                                descricao=f"{pt_codigo} - {fazenda.nome}",
                                area_ha=area_ha if area_ha > 0 else (talhao_fisico.area_ha if talhao_fisico else 0),
                                ativo=True,
                            )
                            from apps.pivots.vigencia import garantir_vigencia_inicial
                            garantir_vigencia_inicial(pivo_talhao, user=usuario, motivo="Criado via Integração API")

                    if area_ha <= 0.0:
                        from apps.pivots.vigencia import projetar_campos_na_data
                        alvo_area = pivo_talhao or talhao_fisico
                        if alvo_area is not None:
                            proj_area = projetar_campos_na_data(alvo_area, d_ini).get("area_ha")
                            if proj_area:
                                area_ha = float(proj_area)
                        if area_ha <= 0.0:
                            if pivo_talhao and pivo_talhao.area_ha:
                                area_ha = float(pivo_talhao.area_ha)
                            elif talhao_fisico and talhao_fisico.area_ha:
                                area_ha = float(talhao_fisico.area_ha)

                    # 4. Pivô
                    pivo = None
                    if talhao_fisico:
                        pivo = Pivo.objects.filter(fazenda=fazenda, talhao=talhao_fisico).first()

                    # 5. Safra
                    safra = None
                    if safra_id_ext:
                        safra_nome_fmt = (
                            f"{safra_id_ext[:2]}/{safra_id_ext[2:]}"
                            if safra_id_ext.isdigit() and len(safra_id_ext) == 4
                            else safra_id_ext
                        )
                        safra = (
                            Safra.objects.filter(id_externo=safra_id_ext).first()
                            or Safra.objects.filter(nome__iexact=safra_id_ext).first()
                            or Safra.objects.filter(nome__iexact=safra_nome_fmt).first()
                        )
                        if not safra:
                            safra, _ = Safra.objects.get_or_create(
                                nome=safra_nome_fmt,
                                defaults={"descricao": f"Safra {safra_nome_fmt}", "ativa": True}
                            )

                    # 6. Ciclo
                    ciclo = None
                    if ciclo_raw:
                        ciclo = Ciclo.objects.filter(descricao__icontains=ciclo_raw).first()
                        if not ciclo:
                            ciclo_upper = ciclo_raw.upper()
                            if "VERAO" in ciclo_upper or "VERÃO" in ciclo_upper:
                                ciclo = Ciclo.objects.filter(descricao__icontains="VER").first()
                            elif "SAFRINHA" in ciclo_upper:
                                ciclo = Ciclo.objects.filter(descricao__icontains="SAFRINHA").first()
                            elif "INVERNO" in ciclo_upper:
                                ciclo = Ciclo.objects.filter(descricao__icontains="INVERNO").first()

                    # 7. Cultura
                    cultura = None
                    if cultura_id_ext:
                        cultura = (
                            Cultura.objects.filter(id_externo=cultura_id_ext).first()
                            or Cultura.objects.filter(descricao_abreviada__iexact=cultura_id_ext).first()
                            or Cultura.objects.filter(descricao__iexact=cultura_id_ext).first()
                        )
                        if not cultura:
                            cultura = Cultura.objects.create(
                                descricao=cultura_id_ext.upper(),
                                descricao_abreviada=cultura_id_ext.upper(),
                                id_externo=cultura_id_ext if cultura_id_ext.isdigit() else "",
                            )

                    # 8. Variedade
                    variedade = None
                    if variedade_id_ext:
                        variedade = (
                            Variedade.objects.filter(id_externo=variedade_id_ext).first()
                            or (Variedade.objects.filter(descricao__iexact=variedade_id_ext, cultura=cultura).first() if cultura else None)
                            or Variedade.objects.filter(descricao__iexact=variedade_id_ext).first()
                        )
                        if not variedade and cultura:
                            variedade = Variedade.objects.create(
                                descricao=variedade_id_ext.upper(),
                                cultura=cultura,
                                id_externo=variedade_id_ext if variedade_id_ext.isdigit() else "",
                                ativo=True,
                            )

                    # 9. Parceiro
                    parceiro = None
                    if parceiro_id_ext:
                        parceiro = (
                            Parceiro.objects.filter(id_externo=parceiro_id_ext).first()
                            or Parceiro.objects.filter(cpf_cnpj=parceiro_id_ext).first()
                            or Parceiro.objects.filter(nome__icontains=parceiro_id_ext).first()
                        )

                    # 10. Localização do registro existente para criação ou atualização
                    obj, migrado_id = buscar_por_id_externo_com_migracao(
                        PlanoOperacional, id_ext, id_ext_anterior, max_len=100
                    )
                    if not obj and not id_ext and not id_ext_anterior and talhao_fisico and cultura and d_ini:
                        qs_match = PlanoOperacional.objects.filter(
                            fazenda=fazenda,
                            talhao=talhao_fisico,
                            cultura=cultura,
                            data_plantio=d_ini,
                        )
                        if pivo_talhao:
                            qs_match = qs_match.filter(pivo_talhao=pivo_talhao)
                        if variedade:
                            qs_match = qs_match.filter(variedade=variedade)
                        obj = qs_match.first()

                    if obj:
                        if sobrescrever_existentes:
                            aplicar_troca_id_externo_segura(
                                PlanoOperacional,
                                obj,
                                id_ext,
                                max_len=100,
                                nome_entidade="Planejamento",
                                permitir_substituir_existente=migrado_id,
                            )
                            if "pivo_talhao" in campos_permitidos_api:
                                if pivo_talhao_cod or talhao_fisico_cod:
                                    obj.codigo_talhao_externo = (pivo_talhao_cod or talhao_fisico_cod)[:80]
                                if talhao_fisico:
                                    obj.talhao = talhao_fisico
                                if pivo_talhao:
                                    obj.pivo_talhao = pivo_talhao
                                if pivo:
                                    obj.pivo = pivo
                            if "safra" in campos_permitidos_api and safra:
                                obj.safra = safra
                            if "ciclo" in campos_permitidos_api and ciclo:
                                obj.ciclo = ciclo
                            if "cultura" in campos_permitidos_api and cultura:
                                obj.cultura = cultura
                            if "variedade" in campos_permitidos_api and variedade:
                                obj.variedade = variedade
                            if "parceiro" in campos_permitidos_api and parceiro:
                                obj.parceiro = parceiro
                            if "data_plantio" in campos_permitidos_api and d_ini:
                                obj.data_plantio = d_ini
                            if "data_colheita_prevista" in campos_permitidos_api and d_fim:
                                obj.data_colheita_prevista = d_fim
                            if "data_plantio_real" in campos_permitidos_api and d_ini_real:
                                obj.data_plantio_real = d_ini_real
                            if "data_colheita_real" in campos_permitidos_api and d_fim_real:
                                obj.data_colheita_real = d_fim_real
                            if "area_planejada_ha" in campos_permitidos_api and area_ha > 0:
                                obj.area_planejada_ha = area_ha
                            if "status" in campos_permitidos_api and status_plano:
                                obj.status = status_plano
                            if "observacoes" in campos_permitidos_api and obs:
                                obj.observacoes = obs
                            obj.permite_sobreposicao = True
                            obj.justificativa_sobreposicao = "Atualizado via Integração API"
                            obj.save()
                            aplicar_regras_automaticas_em_instancia(
                                entidade, obj, regras_automaticas, contexto_execucao="MERGE"
                            )
                            if pivo_talhao and "area_planejada_ha" in campos_permitidos_api and area_ha > 0:
                                pivos_talhao_tocados.add(pivo_talhao.id)
                            total_atualizados += 1
                        else:
                            total_ignorados += 1
                    else:
                        # Se a API não enviou data de colheita prevista na inclusão, calcula automaticamente
                        # usando: data_colheita_real -> data_plantio + dias_ciclo (Variedade -> Cultura -> Parâmetro -> 120d)
                        d_fim_create = d_fim
                        if not d_fim_create:
                            if d_fim_real:
                                d_fim_create = d_fim_real
                            elif d_ini:
                                try:
                                    dias_efetivos = (
                                        (variedade.dias_ciclo if (variedade and variedade.dias_ciclo and variedade.dias_ciclo > 0) else None)
                                        or (cultura.dias_ciclo if (cultura and cultura.dias_ciclo and cultura.dias_ciclo > 0) else None)
                                        or dias_ciclo_padrao
                                    )
                                    d_ini_obj = _date.fromisoformat(str(d_ini)[:10])
                                    d_fim_create = (d_ini_obj + _timedelta(days=int(dias_efetivos))).isoformat()
                                except Exception:
                                    d_fim_create = None

                        status_create = status_plano
                        if not status_create and not has_status_rule and d_fim_create:
                            hoje_iso = timezone.localdate().isoformat()
                            ref_ini = d_ini_real or d_ini
                            ref_fim = d_fim_real or d_fim_create
                            if ref_fim and ref_fim < hoje_iso:
                                status_create = "COLHIDO"
                            elif ref_ini and ref_ini <= hoje_iso:
                                status_create = "FINALIZADO"
                            else:
                                status_create = "PLANEJADO"

                        obj = PlanoOperacional.objects.create(
                            id_externo=id_ext,
                            codigo_talhao_externo=(pivo_talhao_cod or talhao_fisico_cod)[:80],
                            fazenda=fazenda,
                            talhao=talhao_fisico,
                            pivo_talhao=pivo_talhao,
                            pivo=pivo,
                            safra=safra,
                            ciclo=ciclo,
                            cultura=cultura,
                            variedade=variedade,
                            parceiro=parceiro,
                            data_plantio=d_ini,
                            data_colheita_prevista=d_fim_create,
                            data_plantio_real=d_ini_real,
                            data_colheita_real=d_fim_real,
                            area_planejada_ha=area_ha,
                            status=status_create or "PLANEJADO",
                            observacoes=obs,
                            permite_sobreposicao=True,
                            justificativa_sobreposicao="Importado via Integração API",
                        )
                        aplicar_regras_automaticas_em_instancia(
                            entidade, obj, regras_automaticas, contexto_execucao="INCLUSAO"
                        )
                        if pivo_talhao and area_ha > 0:
                            pivos_talhao_tocados.add(pivo_talhao.id)
                        total_criados += 1
                except Exception as e:
                    erros.append({"item": label_identificador, "erro": str(e)})

            # Mantém a área de referência do cadastro de Talhão alinhada à área total (somando variedades) da safra/cultura mais recente
            for pt_id in pivos_talhao_tocados:
                try:
                    with transaction.atomic():
                        plano_mais_recente = (
                            PlanoOperacional.objects.filter(pivo_talhao_id=pt_id, area_planejada_ha__gt=0)
                            .order_by("-data_plantio", "-criado_em")
                            .first()
                        )
                        if plano_mais_recente:
                            from django.db.models import Sum
                            qs_mesmo_ciclo = PlanoOperacional.objects.filter(
                                pivo_talhao_id=pt_id,
                                safra=plano_mais_recente.safra,
                                cultura=plano_mais_recente.cultura,
                            )
                            area_total_ciclo = qs_mesmo_ciclo.aggregate(total=Sum("area_planejada_ha"))["total"]
                            if area_total_ciclo and area_total_ciclo > 0:
                                pt_obj = PivoTalhao.objects.filter(id=pt_id).first()
                                if pt_obj:
                                    pt_obj.area_ha = area_total_ciclo
                                    pt_obj.save(update_fields=["area_ha", "atualizado_em"])
                                    from apps.pivots.vigencia import sincronizar_vigencia_atual_com_pai
                                    sincronizar_vigencia_atual_com_pai(pt_obj, user=usuario)
                except Exception:
                    pass

        elif entidade == "safras":
            from apps.operations.models import Safra
            for item in itens:
                nome = str(item.get("nome") or "").strip()
                descricao = str(item.get("descricao") or "").strip()
                id_ext = str(item.get("id_externo") or "").strip()
                id_ext_anterior = str(item.get("id_externo_anterior") or "").strip()
                data_inicio = _normalizar_data_integracao(item.get("data_inicio"))
                data_fim = _normalizar_data_integracao(item.get("data_fim"))

                if not nome:
                    continue

                nome_safe = nome[:50]
                desc_safe = descricao[:150]
                id_ext_safe = id_ext[:50]

                try:
                    with transaction.atomic():
                        obj, migrado_id = buscar_por_id_externo_com_migracao(
                            Safra, id_ext_safe, id_ext_anterior, max_len=50
                        )
                        if not obj and nome_safe:
                            obj = Safra.objects.filter(nome=nome_safe).first()

                        if obj:
                            if sobrescrever_existentes:
                                if "nome" in campos_permitidos_api:
                                    obj.nome = nome_safe
                                if "descricao" in campos_permitidos_api and desc_safe:
                                    obj.descricao = desc_safe
                                aplicar_troca_id_externo_segura(
                                    Safra,
                                    obj,
                                    id_ext_safe,
                                    max_len=50,
                                    nome_entidade="Safras",
                                    permitir_substituir_existente=migrado_id,
                                )
                                if "data_inicio" in campos_permitidos_api and data_inicio:
                                    obj.data_inicio = data_inicio
                                if "data_fim" in campos_permitidos_api and data_fim:
                                    obj.data_fim = data_fim
                                obj.save()
                                aplicar_regras_automaticas_em_instancia(
                                    entidade, obj, regras_automaticas, contexto_execucao="MERGE"
                                )
                                total_atualizados += 1
                            else:
                                total_ignorados += 1
                        else:
                            obj = Safra.objects.create(
                                nome=nome_safe,
                                descricao=desc_safe,
                                id_externo=id_ext_safe,
                                data_inicio=data_inicio,
                                data_fim=data_fim,
                                ativa=True,
                            )
                            aplicar_regras_automaticas_em_instancia(
                                entidade, obj, regras_automaticas, contexto_execucao="INCLUSAO"
                            )
                            total_criados += 1
                except Exception as e:
                    erros.append({"item": nome, "erro": str(e)})
        elif entidade == "culturas":
            from apps.operations.models import Cultura
            for item in itens:
                descricao = str(item.get("descricao") or "").strip()
                descricao_abrev = str(item.get("descricao_abreviada") or "").strip()
                id_ext = str(item.get("id_externo") or "").strip()
                id_ext_anterior = str(item.get("id_externo_anterior") or "").strip()
                dias_ciclo = _normalizar_int_positivo_integracao(item.get("dias_ciclo"))

                if not descricao:
                    continue

                desc_safe = descricao[:255]
                abrev_safe = descricao_abrev[:100]
                id_ext_safe = id_ext[:100]

                try:
                    with transaction.atomic():
                        obj, migrado_id = buscar_por_id_externo_com_migracao(
                            Cultura, id_ext_safe, id_ext_anterior, max_len=100
                        )
                        if not obj and desc_safe:
                            obj = Cultura.objects.filter(descricao__iexact=desc_safe).first()
                        if not obj and abrev_safe:
                            obj = Cultura.objects.filter(descricao_abreviada__iexact=abrev_safe).first()

                        if obj:
                            if sobrescrever_existentes:
                                if "descricao" in campos_permitidos_api:
                                    obj.descricao = desc_safe
                                if "descricao_abreviada" in campos_permitidos_api and abrev_safe:
                                    obj.descricao_abreviada = abrev_safe
                                aplicar_troca_id_externo_segura(
                                    Cultura,
                                    obj,
                                    id_ext_safe,
                                    max_len=100,
                                    nome_entidade="Culturas",
                                    permitir_substituir_existente=migrado_id,
                                )
                                if "dias_ciclo" in campos_permitidos_api and dias_ciclo is not None:
                                    obj.dias_ciclo = dias_ciclo
                                obj.save()
                                aplicar_regras_automaticas_em_instancia(
                                    entidade, obj, regras_automaticas, contexto_execucao="MERGE"
                                )
                                total_atualizados += 1
                            else:
                                total_ignorados += 1
                        else:
                            obj = Cultura.objects.create(
                                descricao=desc_safe,
                                descricao_abreviada=abrev_safe,
                                id_externo=id_ext_safe,
                                dias_ciclo=dias_ciclo,
                            )
                            aplicar_regras_automaticas_em_instancia(
                                entidade, obj, regras_automaticas, contexto_execucao="INCLUSAO"
                            )
                            total_criados += 1
                except Exception as e:
                    erros.append({"item": descricao, "erro": str(e)})

        elif entidade == "variedades":
            from apps.operations.models import Variedade, Cultura
            cultura_padrao = Cultura.objects.first()

            for item in itens:
                descricao = str(item.get("descricao") or "").strip()
                cultura_id_ext = str(item.get("cultura_id_externo") or "").strip()
                id_ext = str(item.get("id_externo") or "").strip()
                id_ext_anterior = str(item.get("id_externo_anterior") or "").strip()
                dias_ciclo = _normalizar_int_positivo_integracao(item.get("dias_ciclo"))

                if not descricao:
                    continue

                cultura = None
                if cultura_id_ext:
                    cultura = Cultura.objects.filter(id_externo=cultura_id_ext[:100]).first()
                if not cultura:
                    cultura = cultura_padrao

                if not cultura:
                    erros.append({"item": descricao, "erro": "Nenhuma cultura cadastrada para vincular esta variedade. Importe as Culturas primeiro."})
                    continue

                desc_safe = descricao[:255]
                id_ext_safe = id_ext[:100]

                try:
                    with transaction.atomic():
                        obj, migrado_id = buscar_por_id_externo_com_migracao(
                            Variedade, id_ext_safe, id_ext_anterior, max_len=100
                        )
                        if not obj and cultura:
                            obj = Variedade.objects.filter(descricao__iexact=desc_safe, cultura=cultura).first()

                        if obj:
                            if sobrescrever_existentes:
                                if "descricao" in campos_permitidos_api:
                                    obj.descricao = desc_safe
                                if "cultura" in campos_permitidos_api and cultura:
                                    obj.cultura = cultura
                                aplicar_troca_id_externo_segura(
                                    Variedade,
                                    obj,
                                    id_ext_safe,
                                    max_len=100,
                                    nome_entidade="Variedades",
                                    permitir_substituir_existente=migrado_id,
                                )
                                if "dias_ciclo" in campos_permitidos_api and dias_ciclo is not None:
                                    obj.dias_ciclo = dias_ciclo
                                obj.save()
                                aplicar_regras_automaticas_em_instancia(
                                    entidade, obj, regras_automaticas, contexto_execucao="MERGE"
                                )
                                total_atualizados += 1
                            else:
                                total_ignorados += 1
                        else:
                            obj = Variedade.objects.create(
                                descricao=desc_safe,
                                cultura=cultura,
                                id_externo=id_ext_safe,
                                dias_ciclo=dias_ciclo,
                                ativo=True,
                            )
                            aplicar_regras_automaticas_em_instancia(
                                entidade, obj, regras_automaticas, contexto_execucao="INCLUSAO"
                            )
                            total_criados += 1
                except Exception as e:
                    erros.append({"item": descricao, "erro": str(e)})

        elif entidade == "talhoes_fisicos":
            from apps.pivots.models import Talhao, Fazenda
            fazenda_padrao = Fazenda.objects.first()

            for item in itens:
                codigo = str(item.get("codigo") or "").strip()
                descricao = str(item.get("descricao") or "").strip()
                id_ext = str(item.get("id_externo") or "").strip()
                id_ext_anterior = str(item.get("id_externo_anterior") or "").strip()
                fazenda_id_ext = str(item.get("fazenda_id_externo") or "").strip()
                area_ha = _normalizar_float_integracao(item.get("area_ha"))
                cond_irr = _normalizar_condicao_irrigacao(item.get("condicao_irrigacao"))
                tipo_irr = _normalizar_tipo_irrigacao(item.get("tipo_irrigacao"))
                if cond_irr == "SEQUEIRO":
                    tipo_irr = ""
                elif tipo_irr and not cond_irr:
                    cond_irr = "IRRIGADO"

                if not codigo and not descricao:
                    continue
                cod_final = (codigo or descricao)[:50]
                desc_final = (descricao or cod_final)[:255]
                nome_final = (descricao or cod_final)[:100]
                id_ext_safe = (id_ext or cod_final)[:50]

                fazenda = None
                if fazenda_id_ext:
                    fazenda = (
                        Fazenda.objects.filter(id_externo=fazenda_id_ext[:50]).first()
                        or Fazenda.objects.filter(filial=fazenda_id_ext[:6]).first()
                    )
                if not fazenda:
                    if fazenda_id_ext:
                        erros.append({
                            "item": cod_final,
                            "erro": f"Fazenda '{fazenda_id_ext}' não cadastrada no sistema. Sincronize esta fazenda antes de importar o talhão.",
                        })
                        continue
                    fazenda = fazenda_padrao

                if not fazenda:
                    erros.append({"item": cod_final, "erro": "Nenhuma fazenda encontrada para vincular este talhão físico. Importe as Fazendas primeiro."})
                    continue

                try:
                    with transaction.atomic():
                        obj, migrado_id = buscar_por_id_externo_com_migracao(
                            Talhao, id_ext_safe, id_ext_anterior, max_len=50
                        )
                        if not obj and fazenda:
                            obj = Talhao.objects.filter(codigo=cod_final, fazenda=fazenda).first()

                        if obj:
                            if sobrescrever_existentes:
                                if "codigo" in campos_permitidos_api:
                                    obj.codigo = cod_final
                                if "descricao" in campos_permitidos_api:
                                    obj.nome = nome_final
                                    obj.descricao = desc_final
                                if "area_ha" in campos_permitidos_api and area_ha:
                                    obj.area_ha = area_ha
                                if "fazenda" in campos_permitidos_api and fazenda:
                                    obj.fazenda = fazenda
                                if "condicao_irrigacao" in campos_permitidos_api and cond_irr:
                                    obj.condicao_irrigacao = cond_irr
                                    if cond_irr == "SEQUEIRO":
                                        obj.tipo_irrigacao = ""
                                if "tipo_irrigacao" in campos_permitidos_api and tipo_irr and obj.condicao_irrigacao != "SEQUEIRO":
                                    obj.tipo_irrigacao = tipo_irr
                                aplicar_troca_id_externo_segura(
                                    Talhao,
                                    obj,
                                    id_ext_safe,
                                    max_len=50,
                                    nome_entidade="Talhões Físicos",
                                    permitir_substituir_existente=migrado_id,
                                )
                                obj.save()
                                from apps.pivots.vigencia import sincronizar_vigencia_atual_com_pai
                                sincronizar_vigencia_atual_com_pai(obj, user=usuario)
                                aplicar_regras_automaticas_em_instancia(
                                    entidade, obj, regras_automaticas, contexto_execucao="MERGE"
                                )
                                total_atualizados += 1
                            else:
                                total_ignorados += 1
                        else:
                            obj = Talhao.objects.create(
                                fazenda=fazenda,
                                codigo=cod_final,
                                nome=nome_final,
                                descricao=desc_final,
                                area_ha=area_ha,
                                condicao_irrigacao=cond_irr,
                                tipo_irrigacao=tipo_irr,
                                id_externo=id_ext_safe,
                                ativo=True,
                            )
                            from apps.pivots.vigencia import garantir_vigencia_inicial
                            garantir_vigencia_inicial(obj, user=usuario, motivo="Criado via Integração API")
                            aplicar_regras_automaticas_em_instancia(
                                entidade, obj, regras_automaticas, contexto_execucao="INCLUSAO"
                            )
                            total_criados += 1
                except Exception as e:
                    erros.append({"item": cod_final, "erro": str(e)})

        elif entidade == "talhoes":
            from apps.pivots.models import PivoTalhao, Fazenda, Talhao
            fazenda_padrao = Fazenda.objects.first()

            for item in itens:
                codigo = str(item.get("codigo") or "").strip()
                descricao = str(item.get("descricao") or "").strip()
                id_ext = str(item.get("id_externo") or "").strip()
                id_ext_anterior = str(item.get("id_externo_anterior") or "").strip()
                id_ext_fisico = str(item.get("id_externo_fisico") or "").strip()
                fazenda_id_ext = str(item.get("fazenda_id_externo") or "").strip()
                area_ha = _normalizar_float_integracao(item.get("area_ha"))
                cond_irr = _normalizar_condicao_irrigacao(item.get("condicao_irrigacao"))
                tipo_irr = _normalizar_tipo_irrigacao(item.get("tipo_irrigacao"))
                if cond_irr == "SEQUEIRO":
                    tipo_irr = ""
                elif tipo_irr and not cond_irr:
                    cond_irr = "IRRIGADO"

                if not codigo and not descricao:
                    continue
                cod_final = (codigo or descricao)[:50]
                desc_final = (descricao or cod_final)[:255]
                nome_final = (descricao or cod_final)[:100]
                id_ext_safe = (id_ext or cod_final)[:50]
                id_ext_fis_safe = id_ext_fisico[:50]

                fazenda = None
                if fazenda_id_ext:
                    fazenda = (
                        Fazenda.objects.filter(id_externo=fazenda_id_ext[:50]).first()
                        or Fazenda.objects.filter(filial=fazenda_id_ext[:6]).first()
                        or (Fazenda.objects.filter(filial=f"010{fazenda_id_ext}").first() if fazenda_id_ext.isdigit() and len(fazenda_id_ext) == 3 else None)
                        or Fazenda.objects.filter(codigo=fazenda_id_ext[:50]).first()
                        or Fazenda.objects.filter(nome__iexact=fazenda_id_ext[:150]).first()
                    )
                if not fazenda:
                    if fazenda_id_ext:
                        erros.append({
                            "item": cod_final,
                            "erro": f"Fazenda '{fazenda_id_ext}' não cadastrada no sistema. Sincronize esta fazenda antes de importar o talhão.",
                        })
                        continue
                    fazenda = fazenda_padrao

                if not fazenda:
                    erros.append({"item": cod_final, "erro": "Nenhuma fazenda encontrada para vincular este talhão. Importe as Fazendas primeiro."})
                    continue

                pivo_fisico = None
                if id_ext_fis_safe:
                    pivo_fisico = Talhao.objects.filter(id_externo=id_ext_fis_safe).first()
                if not pivo_fisico and fazenda and cod_final:
                    import re
                    cod_up = cod_final.strip().upper()
                    fis_cands = [cod_up]
                    m_pf = re.match(r"^P([1-9]\d*)([A-Z]*)$", cod_up)
                    m_gen_pf = re.match(r"^(.+?)\s*-\s*([A-Z]+)$", cod_up)
                    if m_pf:
                        num_pf = str(int(m_pf.group(1)))
                        fis_cands.extend([f"PIVO {num_pf}", f"PIVÔ {num_pf}", f"P{num_pf}", num_pf])
                    elif m_gen_pf and m_gen_pf.group(1).strip():
                        fis_cands.append(m_gen_pf.group(1).strip())
                    for cand in dict.fromkeys(fis_cands):
                        pivo_fisico = (
                            Talhao.objects.filter(codigo__iexact=cand, fazenda=fazenda).first()
                            or Talhao.objects.filter(id_externo=cand, fazenda=fazenda).first()
                        )
                        if pivo_fisico:
                            break

                try:
                    with transaction.atomic():
                        obj, migrado_id = buscar_por_id_externo_com_migracao(
                            PivoTalhao, id_ext_safe, id_ext_anterior, max_len=50
                        )
                        if not obj and fazenda:
                            obj = PivoTalhao.objects.filter(codigo=cod_final, fazenda=fazenda).first()

                        if obj:
                            if sobrescrever_existentes:
                                if "codigo" in campos_permitidos_api:
                                    obj.codigo = cod_final
                                if "descricao" in campos_permitidos_api:
                                    obj.nome = nome_final
                                    obj.descricao = desc_final
                                if "area_ha" in campos_permitidos_api and area_ha:
                                    obj.area_ha = area_ha
                                if "fazenda" in campos_permitidos_api and fazenda:
                                    obj.fazenda = fazenda
                                if "pivo_fisico" in campos_permitidos_api:
                                    if pivo_fisico:
                                        obj.pivo_fisico = pivo_fisico
                                    if id_ext_fis_safe:
                                        obj.id_externo_fisico = id_ext_fis_safe
                                if "condicao_irrigacao" in campos_permitidos_api and cond_irr:
                                    obj.condicao_irrigacao = cond_irr
                                    if cond_irr == "SEQUEIRO":
                                        obj.tipo_irrigacao = ""
                                if "tipo_irrigacao" in campos_permitidos_api and tipo_irr and obj.condicao_irrigacao != "SEQUEIRO":
                                    obj.tipo_irrigacao = tipo_irr
                                aplicar_troca_id_externo_segura(
                                    PivoTalhao,
                                    obj,
                                    id_ext_safe,
                                    max_len=50,
                                    nome_entidade="Talhões",
                                    permitir_substituir_existente=migrado_id,
                                )
                                obj.save()
                                from apps.pivots.vigencia import sincronizar_vigencia_atual_com_pai
                                sincronizar_vigencia_atual_com_pai(obj, user=usuario)
                                aplicar_regras_automaticas_em_instancia(
                                    entidade, obj, regras_automaticas, contexto_execucao="MERGE"
                                )
                                total_atualizados += 1
                            else:
                                total_ignorados += 1
                        else:
                            obj = PivoTalhao.objects.create(
                                fazenda=fazenda,
                                pivo_fisico=pivo_fisico,
                                codigo=cod_final,
                                nome=nome_final,
                                descricao=desc_final,
                                area_ha=area_ha,
                                condicao_irrigacao=cond_irr,
                                tipo_irrigacao=tipo_irr,
                                id_externo=id_ext_safe,
                                id_externo_fisico=id_ext_fis_safe,
                                ativo=True,
                            )
                            from apps.pivots.vigencia import garantir_vigencia_inicial
                            garantir_vigencia_inicial(obj, user=usuario, motivo="Criado via Integração API")
                            aplicar_regras_automaticas_em_instancia(
                                entidade, obj, regras_automaticas, contexto_execucao="INCLUSAO"
                            )
                            total_criados += 1
                except Exception as e:
                    erros.append({"item": cod_final, "erro": str(e)})

        elif entidade == "parceiros":
            from apps.operations.models import Parceiro
            for item in itens:
                nome = str(item.get("nome") or "").strip()
                cpf_cnpj = str(item.get("cpf_cnpj") or "").strip()
                id_ext = str(item.get("id_externo") or "").strip()
                id_ext_anterior = str(item.get("id_externo_anterior") or "").strip()
                descricao = str(item.get("descricao") or "").strip()

                if not nome:
                    continue

                nome_safe = nome[:255]
                cpf_safe = cpf_cnpj[:30]
                id_ext_safe = id_ext[:100]

                try:
                    with transaction.atomic():
                        obj, migrado_id = buscar_por_id_externo_com_migracao(
                            Parceiro, id_ext_safe, id_ext_anterior, max_len=100
                        )
                        if not obj and cpf_safe:
                            obj = Parceiro.objects.filter(cpf_cnpj=cpf_safe).first()

                        if obj:
                            if sobrescrever_existentes:
                                if "nome" in campos_permitidos_api:
                                    obj.nome = nome_safe
                                if "cpf_cnpj" in campos_permitidos_api and cpf_safe:
                                    obj.cpf_cnpj = cpf_safe
                                aplicar_troca_id_externo_segura(
                                    Parceiro,
                                    obj,
                                    id_ext_safe,
                                    max_len=100,
                                    nome_entidade="Parceiros",
                                    permitir_substituir_existente=migrado_id,
                                )
                                if "descricao" in campos_permitidos_api and descricao:
                                    obj.descricao = descricao
                                obj.save()
                                aplicar_regras_automaticas_em_instancia(
                                    entidade, obj, regras_automaticas, contexto_execucao="MERGE"
                                )
                                total_atualizados += 1
                            else:
                                total_ignorados += 1
                        else:
                            obj = Parceiro.objects.create(
                                nome=nome_safe,
                                cpf_cnpj=cpf_safe,
                                id_externo=id_ext_safe,
                                descricao=descricao,
                                ativo=True,
                            )
                            aplicar_regras_automaticas_em_instancia(
                                entidade, obj, regras_automaticas, contexto_execucao="INCLUSAO"
                            )
                            total_criados += 1
                except Exception as e:
                    erros.append({"item": nome, "erro": str(e)})

        elif entidade == "grupos_produto":
            from apps.operations.models import GrupoProduto
            for item in itens:
                codigo = str(item.get("codigo") or "").strip().upper()
                descricao = str(item.get("descricao") or "").strip().upper()
                id_ext = str(item.get("id_externo") or "").strip()
                id_ext_anterior = str(item.get("id_externo_anterior") or "").strip()

                if not codigo or not descricao:
                    erros.append({"item": codigo or descricao or "Sem código", "erro": "Código e Descrição são obrigatórios para Grupo de Produto."})
                    continue

                cod_safe = codigo[:50]
                desc_safe = descricao[:255]
                id_ext_safe = id_ext[:100]

                try:
                    with transaction.atomic():
                        obj, migrado_id = buscar_por_id_externo_com_migracao(
                            GrupoProduto, id_ext_safe, id_ext_anterior, max_len=100
                        )
                        if not obj:
                            obj = GrupoProduto.objects.filter(codigo__iexact=cod_safe).first()

                        if obj:
                            if sobrescrever_existentes:
                                if "codigo" in campos_permitidos_api and cod_safe:
                                    if not GrupoProduto.objects.filter(codigo__iexact=cod_safe).exclude(id=obj.id).exists():
                                        obj.codigo = cod_safe
                                if "descricao" in campos_permitidos_api:
                                    obj.descricao = desc_safe
                                aplicar_troca_id_externo_segura(
                                    GrupoProduto,
                                    obj,
                                    id_ext_safe,
                                    max_len=100,
                                    nome_entidade="Grupos de Produto",
                                    permitir_substituir_existente=migrado_id,
                                )
                                obj.save()
                                aplicar_regras_automaticas_em_instancia(
                                    entidade, obj, regras_automaticas, contexto_execucao="MERGE"
                                )
                                total_atualizados += 1
                            else:
                                total_ignorados += 1
                        else:
                            obj = GrupoProduto.objects.create(
                                codigo=cod_safe,
                                descricao=desc_safe,
                                id_externo=id_ext_safe,
                                ativo=True,
                            )
                            aplicar_regras_automaticas_em_instancia(
                                entidade, obj, regras_automaticas, contexto_execucao="INCLUSAO"
                            )
                            total_criados += 1
                except Exception as e:
                    erros.append({"item": f"{codigo} - {descricao}", "erro": str(e)})

        elif entidade == "produtos":
            from apps.operations.models import GrupoProduto, Produto
            for item in itens:
                codigo = str(item.get("codigo") or "").strip().upper()
                descricao = str(item.get("descricao") or "").strip().upper()
                id_ext = str(item.get("id_externo") or "").strip()
                id_ext_anterior = str(item.get("id_externo_anterior") or "").strip()
                grupo_raw = str(item.get("grupo_produto_id_externo") or "").strip()

                if not codigo or not descricao:
                    erros.append({"item": codigo or descricao or "Sem código", "erro": "Código e Descrição são obrigatórios para Produto."})
                    continue

                grupo = None
                if grupo_raw:
                    grupo = (
                        GrupoProduto.objects.filter(id_externo__iexact=grupo_raw[:100]).first()
                        or GrupoProduto.objects.filter(codigo__iexact=grupo_raw[:50]).first()
                        or GrupoProduto.objects.filter(descricao__iexact=grupo_raw[:255]).first()
                    )

                if not grupo:
                    erros.append({
                        "item": f"{codigo} - {descricao}",
                        "erro": f"Grupo de Produto '{grupo_raw or '(vazio)'}' não encontrado. Cadastre ou sincronize os Grupos de Produto primeiro.",
                    })
                    continue

                cod_safe = codigo[:50]
                desc_safe = descricao[:255]
                id_ext_safe = id_ext[:100]

                try:
                    with transaction.atomic():
                        obj, migrado_id = buscar_por_id_externo_com_migracao(
                            Produto, id_ext_safe, id_ext_anterior, max_len=100
                        )
                        if not obj:
                            obj = Produto.objects.filter(codigo__iexact=cod_safe).first()

                        if obj:
                            if sobrescrever_existentes:
                                if "codigo" in campos_permitidos_api and cod_safe:
                                    if not Produto.objects.filter(codigo__iexact=cod_safe).exclude(id=obj.id).exists():
                                        obj.codigo = cod_safe
                                if "descricao" in campos_permitidos_api:
                                    obj.descricao = desc_safe
                                if "grupo_produto" in campos_permitidos_api and grupo:
                                    obj.grupo_produto = grupo
                                aplicar_troca_id_externo_segura(
                                    Produto,
                                    obj,
                                    id_ext_safe,
                                    max_len=100,
                                    nome_entidade="Produtos",
                                    permitir_substituir_existente=migrado_id,
                                )
                                obj.save()
                                aplicar_regras_automaticas_em_instancia(
                                    entidade, obj, regras_automaticas, contexto_execucao="MERGE"
                                )
                                total_atualizados += 1
                            else:
                                total_ignorados += 1
                        else:
                            obj = Produto.objects.create(
                                codigo=cod_safe,
                                descricao=desc_safe,
                                grupo_produto=grupo,
                                id_externo=id_ext_safe,
                                ativo=True,
                            )
                            aplicar_regras_automaticas_em_instancia(
                                entidade, obj, regras_automaticas, contexto_execucao="INCLUSAO"
                            )
                            total_criados += 1
                except Exception as e:
                    erros.append({"item": f"{codigo} - {descricao}", "erro": str(e)})

        elif entidade == "operacoes":
            from apps.operations.models import Operacao
            for item in itens:
                codigo = str(item.get("codigo") or "").strip().upper()
                descricao = str(item.get("descricao") or "").strip().upper()
                id_ext = str(item.get("id_externo") or "").strip()
                id_ext_anterior = str(item.get("id_externo_anterior") or "").strip()
                tipo_norm = _normalizar_tipo_operacao(item.get("tipo")) or "MECANIZADO"

                if not codigo or not descricao:
                    erros.append({"item": codigo or descricao or "Sem código", "erro": "Código e Descrição são obrigatórios para Operação."})
                    continue

                cod_safe = codigo[:50]
                desc_safe = descricao[:255]
                id_ext_safe = id_ext[:100]

                try:
                    with transaction.atomic():
                        obj, migrado_id = buscar_por_id_externo_com_migracao(
                            Operacao, id_ext_safe, id_ext_anterior, max_len=100
                        )
                        if not obj:
                            obj = Operacao.objects.filter(codigo__iexact=cod_safe).first()

                        if obj:
                            if sobrescrever_existentes:
                                if "codigo" in campos_permitidos_api and cod_safe:
                                    if not Operacao.objects.filter(codigo__iexact=cod_safe).exclude(id=obj.id).exists():
                                        obj.codigo = cod_safe
                                if "descricao" in campos_permitidos_api:
                                    obj.descricao = desc_safe
                                if "tipo" in campos_permitidos_api and tipo_norm:
                                    obj.tipo = tipo_norm
                                aplicar_troca_id_externo_segura(
                                    Operacao,
                                    obj,
                                    id_ext_safe,
                                    max_len=100,
                                    nome_entidade="Operações",
                                    permitir_substituir_existente=migrado_id,
                                )
                                obj.save()
                                aplicar_regras_automaticas_em_instancia(
                                    entidade, obj, regras_automaticas, contexto_execucao="MERGE"
                                )
                                total_atualizados += 1
                            else:
                                total_ignorados += 1
                        else:
                            obj = Operacao.objects.create(
                                codigo=cod_safe,
                                descricao=desc_safe,
                                tipo=tipo_norm,
                                id_externo=id_ext_safe,
                                ativo=True,
                            )
                            aplicar_regras_automaticas_em_instancia(
                                entidade, obj, regras_automaticas, contexto_execucao="INCLUSAO"
                            )
                            total_criados += 1
                except Exception as e:
                    erros.append({"item": f"{codigo} - {descricao}", "erro": str(e)})

    # Registro de Auditoria (fora da transação principal para nunca fazer rollback dos dados importados)
    try:
        user_inst = usuario if (usuario and usuario.is_authenticated) else None
        AuditLog.objects.create(
            tabela=f"sincronizacao_{entidade}"[:100],
            entidade_id=str(entidade)[:64],
            acao="SYNC_API",
            detalhes={
                "entidade": entidade,
                "total_recebidos": len(itens),
                "total_criados": total_criados,
                "total_atualizados": total_atualizados,
                "total_ignorados": total_ignorados,
                "sobrescrever_existentes": sobrescrever_existentes,
            },
            usuario=user_inst,
        )
    except Exception:
        pass

    return {
        "sucesso": True,
        "total_processados": len(itens),
        "total_criados": total_criados,
        "total_atualizados": total_atualizados,
        "total_ignorados": total_ignorados,
        "erros": erros,
    }
