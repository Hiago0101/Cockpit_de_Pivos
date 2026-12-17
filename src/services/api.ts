import {
  encodeJustificationHeader,
  getBatchAuditJustification,
  requestAuditJustification,
  type JustificationRequiredPayload,
} from "@/lib/audit-justification-bus";

/**
 * Camada de comunicação com a API Central do Cockpit de Pivôs.
 * Consome os endpoints versionados sob /api/v1/ do backend Django REST Framework.
 */

function resolveApiBaseUrl(): string {
  if (typeof window !== "undefined") {
    return "/api/v1";
  }
  return (import.meta.env as Record<string, string>)["VITE_API_URL"] || "http://localhost:8000/api/v1";
}

const API_BASE_URL = resolveApiBaseUrl();

export interface Company {
  id: string;
  nome: string;
  cnpj: string;
  ativo: boolean;
  fazendas_count?: number;
  criado_em?: string;
  atualizado_em?: string;
}

export interface Farm {
  id: string;
  empresa?: string | null;
  empresa_nome?: string;
  nome: string;
  codigo?: string;
  filial?: string;

  id_externo?: string;
  municipio?: string;
  uf?: string;
  latitude?: number | null;
  longitude?: number | null;
  area_total_ha?: number;
  ativo?: boolean;
  pivos_count?: number;
  usuarios_ids?: number[];
  usuarios_autorizados?: Array<{ id: number; nome: string; email: string }>;
  criado_em?: string;
  atualizado_em?: string;
}

export type StatusVigenciaTalhao = "VIGENTE" | "FUTURO" | "ENCERRADO";
export type CondicaoIrrigacao = "SEQUEIRO" | "IRRIGADO" | "";
export type TipoIrrigacao = "PIVO" | "GOTEJAMENTO" | "";

export interface TalhaoVigenciaItem {
  id: string;
  talhao?: string;
  pivo_talhao?: string;
  pivo_fisico?: string | null;
  pivo_fisico_codigo?: string | null;
  data_inicio: string | null;
  data_fim: string | null;
  area_ha: number | string;
  kml_nome?: string;
  geojson_geometria?: { type: string; coordinates: number[][][] } | null;
  area_kml_ha?: number | string | null;
  centroide_lat?: number | string | null;
  centroide_lon?: number | string | null;
  kml_conteudo?: string;
  motivo_alteracao?: string;
  criado_por?: number | null;
  criado_por_nome?: string;
  criado_em?: string;
  atualizado_em?: string;
}

export interface NovaVigenciaPayload {
  data_inicio: string;
  data_fim?: string | null;
  area_ha?: number | string;
  kml_nome?: string;
  geojson_geometria?: any;
  area_kml_ha?: number | null;
  centroide_lat?: number | null;
  centroide_lon?: number | null;
  kml_conteudo?: string;
  pivo_fisico?: string | null;
  motivo_alteracao?: string;
}

export interface EncerrarVigenciaPayload {
  data_fim: string;
  motivo_alteracao?: string;
  encerrar_subdivisoes?: boolean;
}

export interface EncerrarVigenciaResumo {
  data_fim: string;
  subdivisoes_encerradas: number;
  planos_futuros_count: number;
}

export interface Field {
  id: string;
  fazenda: string;
  fazenda_nome?: string;
  fazenda_filial?: string;
  codigo: string;
  nome?: string;
  descricao?: string;

  id_externo?: string;
  area_ha?: number;
  condicao_irrigacao?: CondicaoIrrigacao;
  condicao_irrigacao_display?: string;
  tipo_irrigacao?: TipoIrrigacao;
  tipo_irrigacao_display?: string;
  kml_nome?: string;
  geojson_geometria?: { type: string; coordinates: number[][][] } | null;
  area_kml_ha?: number | null;
  centroide_lat?: number | null;
  centroide_lon?: number | null;
  kml_conteudo?: string;
  data_inicio_vigencia?: string | null;
  data_fim_vigencia?: string | null;
  status_vigencia?: StatusVigenciaTalhao;
  vigencias_count?: number;
  vigencia_ativa_id?: string | null;
  vigencia_data_inicio?: string | null;
  vigencia_data_fim?: string | null;
  criar_nova_vigencia?: boolean;
  nova_vigencia_data_inicio?: string | null;
  nova_vigencia_motivo?: string;
  ativo?: boolean;
  criado_em?: string;
  atualizado_em?: string;
}

export interface PivotTalhao {
  id: string;
  fazenda: string;
  fazenda_nome?: string;
  fazenda_filial?: string;
  pivo_fisico?: string | null;
  pivo_fisico_codigo?: string;
  pivo_fisico_nome?: string;
  ciclo?: string | null;
  ciclo_descricao?: string;
  ciclo_cor?: string;
  codigo: string;
  nome?: string;
  descricao?: string;

  id_externo?: string;

  id_externo_fisico?: string;
  area_ha?: number;
  condicao_irrigacao?: CondicaoIrrigacao;
  condicao_irrigacao_display?: string;
  tipo_irrigacao?: TipoIrrigacao;
  tipo_irrigacao_display?: string;
  kml_nome?: string;
  geojson_geometria?: { type: string; coordinates: number[][][] } | null;
  area_kml_ha?: number | null;
  centroide_lat?: number | null;
  centroide_lon?: number | null;
  kml_conteudo?: string;
  data_inicio_vigencia?: string | null;
  data_fim_vigencia?: string | null;
  status_vigencia?: StatusVigenciaTalhao;
  vigencias_count?: number;
  vigencia_ativa_id?: string | null;
  vigencia_data_inicio?: string | null;
  vigencia_data_fim?: string | null;
  criar_nova_vigencia?: boolean;
  nova_vigencia_data_inicio?: string | null;
  nova_vigencia_motivo?: string;
  ativo?: boolean;
  criado_em?: string;
  atualizado_em?: string;
}

export interface SyncPimsResponse {
  sucesso: boolean;
  sobrescrever_existentes: boolean;
  total_recebidos: number;
  total_criados: number;
  total_atualizados: number;
  total_ignorados: number;
  total_erros: number;
  criados: any[];
  atualizados: any[];
  ignorados: any[];
  erros: any[];
}

export interface Crop {
  id: string;
  descricao: string;
  descricao_abreviada?: string;
  cor?: string;
  imagem?: string;
  dias_ciclo?: number | null;
  fazenda?: string | null;
  fazenda_nome?: string;
  fazenda_filial?: string;

  id_externo?: string;
  criado_em?: string;
  atualizado_em?: string;
}

export type SeasonStatus = "PLANEJADA" | "EM_ANDAMENTO" | "CONCLUIDA" | "CANCELADA";

export interface Season {
  id: string;

  id_externo?: string;
  nome: string;
  descricao?: string;
  data_inicio?: string | null;
  data_fim?: string | null;
  status?: SeasonStatus;
  ativa?: boolean;
  observacoes?: string;
  fazenda?: string | null;
  fazenda_nome?: string;
  empresa?: string | null;
  empresa_nome?: string;
  planos_count?: number;
  area_total_planejada_ha?: number;
  criado_em?: string;
  atualizado_em?: string;
}

export interface Ciclo {
  id: string;
  descricao: string;
  cor?: string;
  ativo?: boolean;
  planos_count?: number;
  criado_em?: string;
  atualizado_em?: string;
}

export interface Variedade {
  id: string;
  descricao: string;

  id_externo?: string;
  cultura: string;
  cultura_descricao?: string;
  cultura_nome?: string;
  cultura_cor?: string;
  dias_ciclo?: number | null;
  ativo?: boolean;
  criado_em?: string;
  atualizado_em?: string;
}

export type CropPlanStatus = "RASCUNHO" | "PLANEJADO" | "FINALIZADO" | "COLHIDO" | "EM_ANDAMENTO" | "CONCLUIDO" | "CANCELADO";

export interface CropPlan {
  id: string;
  id_externo?: string;
  codigo_talhao_externo?: string;
  ciclo?: string | null;
  ciclo_descricao?: string;
  ciclo_cor?: string;
  safra?: string | null;
  safra_nome?: string;
  safra_data_inicio?: string;
  safra_data_fim?: string;
  cultura?: string | null;
  cultura_nome?: string;
  cultura_cor?: string;
  cultura_imagem?: string;
  variedade?: string | null;
  variedade_descricao?: string;
  variedade_nome?: string;
  fazenda?: string | null;
  fazenda_nome?: string;
  talhao?: string | null;
  talhao_codigo?: string;
  talhao_nome?: string;
  talhao_area_ha?: number;
  talhao_fisico_codigo?: string | null;
  talhao_fisico_area_ha?: number | null;
  geojson_snapshot?: { type: string; coordinates: number[][][] } | null;
  pivo_talhao?: string | null;
  pivo_talhao_codigo?: string;
  pivo_talhao_nome?: string;
  pivo_talhao_area_ha?: number;
  pivo?: string | null;
  pivo_codigo?: string;
  pivo_nome?: string;
  pivo_area_irrigada_ha?: number;
  data_plantio: string;
  data_colheita_prevista: string;
  data_plantio_real?: string | null;
  data_colheita_real?: string | null;
  area_planejada_ha: number;
  lamina_total_planejada_mm: number;
  lamina_acumulada_realizada_mm: number;
  status: CropPlanStatus;
  status_display: string;
  permite_sobreposicao?: boolean;
  justificativa_sobreposicao?: string;
  autorizado_por?: string | null;
  autorizado_por_nome?: string | null;
  parceiro?: string | null;
  parceiro_id?: string | null;
  parceiro_nome?: string | null;
  parceiro_logo?: string | null;
  parceiro_cor?: string | null;
  observacoes: string;
  criado_em?: string;
  atualizado_em?: string;
}

export interface Partner {
  id: string;
  nome: string;
  cpf_cnpj?: string | undefined;
  id_externo?: string | undefined;
  cor?: string | undefined;
  logo?: string | null | undefined;
  descricao?: string | undefined;
  ativo?: boolean | undefined;
  criado_em?: string | undefined;
  atualizado_em?: string | undefined;
}

export interface OraclePartnerCandidate {
  nome: string;
  cpf_cnpj: string;
  id_externo: string;
  ja_cadastrado?: boolean;
}

export interface PlanCalendarEvent {
  id: string;
  title: string;
  safra_id: string;
  safra_nome: string;
  ciclo_id?: string | null;
  ciclo_descricao?: string;
  variedade_id?: string | null;
  variedade_descricao?: string;
  variedade_nome?: string;
  pivo_fisico_id?: string | null;
  pivo_fisico_codigo?: string;
  is_inherited_from_pivo?: boolean;
  cultura_id: string;
  cultura_nome: string;
  cultura_cor?: string;
  cultura_imagem?: string;
  parceiro_id?: string | null;
  parceiro_nome?: string | null;
  parceiro_logo?: string | null;
  parceiro_cor?: string | null;
  fazenda_id?: string | null;
  fazenda_nome?: string;
  pivo_talhao_id?: string | null;
  pivo_talhao_codigo?: string;
  talhao_id?: string | null;
  talhao_codigo?: string;
  talhao_data_inicio_vigencia?: string | null;
  talhao_data_fim_vigencia?: string | null;
  pivo_id?: string | null;
  pivo_codigo?: string;
  pivo_nome?: string;
  start: string;
  end: string;
  data_plantio: string;
  data_colheita_prevista: string;
  data_plantio_real?: string | null;
  data_colheita_real?: string | null;
  area_planejada_ha: number;
  duracao_planejada_dias?: number;
  duracao_real_dias?: number | null;
  status: CropPlanStatus;
  status_display: string;
  permite_sobreposicao?: boolean;
  justificativa_sobreposicao?: string;
  observacoes?: string;
}

export interface FreePeriodWindow {
  id: string;
  pivo_talhao_id?: string | null;
  pivo_talhao_codigo?: string;
  pivo_id?: string | null;
  pivo_codigo?: string;
  talhao_id?: string | null;
  talhao_codigo?: string;
  fazenda_id?: string | null;
  fazenda_nome?: string;
  start: string;
  end: string;
  dias_livres: number;
  label: string;
  tipo: "LIVRE";
  cultura_anterior: string;
  cultura_proxima: string;
  plano_anterior_id: string;
  plano_proximo_id: string;
}

export interface PlanningConflict {
  id: string;
  pivo_talhao_id?: string | null;
  pivo_talhao_codigo?: string;
  pivo_id?: string | null;
  pivo_codigo?: string;
  talhao_id?: string | null;
  talhao_codigo?: string;
  fazenda_id?: string | null;
  fazenda_nome?: string;
  start: string;
  end: string;
  dias_sobreposicao: number;
  label: string;
  tipo: "CONFLITO";
  cultura_anterior: string;
  cultura_proxima: string;
  plano_anterior_id: string;
  plano_proximo_id: string;
  mensagem: string;
}

export interface PlanCalendarResponse {
  events: PlanCalendarEvent[];
  total: number;
  periodos_livres?: FreePeriodWindow[];
  conflitos?: PlanningConflict[];
  sem_planejamento_futuro?: Array<{
    pivo_talhao_id?: string | null;
    pivo_talhao_codigo?: string;
    pivo_id?: string | null;
    pivo_codigo?: string;
    talhao_id?: string | null;
    talhao_codigo?: string;
    fazenda_id?: string | null;
    fazenda_nome?: string;
    apos_data: string;
    ultima_cultura: string;
    tipo: "SEM_PLANEJAMENTO_FUTURO";
  }>;
  dias_tolerancia_sobreposicao?: number;
  parceiro_logos?: Record<string, string>;
  ultimo_fim?: string | null;
  filtros_disponiveis?: {
    fazenda_ids: string[];
    safra_ids: string[];
    cultura_ids: string[];
  };
}

export interface GuiaFluxoEtapa {
  id: string;
  ordem: number;
  titulo: string;
  subtitulo: string;
  equipe_responsavel: string;
  pessoas_responsaveis: string;
  contato: string;
  grupos_ids: string[];
  status_relacionados: string[];
  modulo_codigo: string;
  acao_necessaria: "acessar" | "incluir" | "alterar" | "sincronizar";
  rota_destino: string;
  label_acao: string;
  passos: string[];
  dicas: string[];
  observacoes_internas: string;
  link_treinamento_url: string;
  link_treinamento_titulo: string;
}

export interface GuiaFluxoGrupoResumo {
  id: string;
  nome: string;
  descricao: string;
  cor: string;
  is_admin_padrao: boolean;
  modulos_acesso: string[];
  modulos_editar: string[];
  modulos_sincronizar: string[];
}

export interface GuiaFluxoResponse {
  mensagem_boas_vindas: string;
  etapas: GuiaFluxoEtapa[];
  personalizado: boolean;
  atualizado_em: string | null;
  atualizado_por: string;
  grupos_disponiveis: GuiaFluxoGrupoResumo[];
}

export interface ParametroSistema {
  id: string;
  chave: string;
  nome: string;
  descricao: string;
  tipo: "INTEGER" | "BOOLEAN" | "STRING" | "FLOAT" | "JSON";
  valor: string;
  categoria: string;
  atualizado_por?: string | null;
  atualizado_por_nome?: string;
  criado_em?: string;
  atualizado_em?: string;
}

export type EfficiencyClassification = "ALTA" | "MODERADA" | "BAIXA" | "SEM_DADOS";
export type DeviationCategory = "NO_PRAZO" | "ADIANTADO" | "ATRASADO";

export interface PlanningEfficiencyBand {
  chave: "muito_adiantado" | "adiantado" | "no_prazo" | "atraso_moderado" | "atraso_critico";
  label: string;
  faixa_dias: string;
  quantidade: number;
  pct: number;
  area_ha: number;
  area_pct: number;
}

export interface PlanningEfficiencyMarco {
  avaliados: number;
  sem_realizado: number;
  com_previsto_sem_real: number;
  cobertura_pct: number;
  no_prazo: number;
  adiantados: number;
  atrasados: number;
  eficiencia_pct: number | null;
  eficiencia_area_pct: number | null;
  classificacao: EfficiencyClassification;
  area_avaliada_ha: number;
  area_no_prazo_ha: number;
  area_adiantada_ha: number;
  area_atrasada_ha: number;
  desvio_medio_dias: number | null;
  desvio_absoluto_medio_dias: number | null;
  mediana_desvio_dias: number | null;
  maior_atraso_dias: number | null;
  maior_adiantamento_dias: number | null;
  faixas: PlanningEfficiencyBand[];
}

export interface PlanningEfficiencyCycle {
  avaliados: number;
  duracao_prevista_media_dias: number | null;
  duracao_real_media_dias: number | null;
  desvio_medio_dias: number | null;
  desvio_absoluto_medio_dias: number | null;
  no_prazo: number;
  mais_curto: number;
  mais_longo: number;
  eficiencia_pct: number | null;
}

export interface PlanningEfficiencyGroupRow {
  fazenda_id?: string;
  fazenda_nome?: string;
  cultura_id?: string;
  cultura_nome?: string;
  cor?: string;
  planos_ativos: number;
  marcos_avaliados: number;
  marcos_no_prazo: number;
  eficiencia_geral_pct: number;
  eficiencia_area_pct: number | null;
  classificacao: EfficiencyClassification;
  area_avaliada_ha: number;
  desvio_absoluto_medio_dias: number;
  plantio_avaliados: number;
  plantio_eficiencia_pct: number | null;
  plantio_desvio_medio_dias: number | null;
  plantio_desvio_abs_medio_dias: number | null;
  colheita_avaliados: number;
  colheita_eficiencia_pct: number | null;
  colheita_desvio_medio_dias: number | null;
  colheita_desvio_abs_medio_dias: number | null;
}

export interface PlanningEfficiencyDetailItem {
  id: string;
  fazenda_nome: string;
  talhao_codigo: string;
  cultura_nome: string;
  cultura_cor?: string;
  safra_nome: string;
  ciclo_nome: string;
  status: CropPlanStatus;
  area_planejada_ha: number;
  data_plantio: string | null;
  data_plantio_real: string | null;
  desvio_plantio_dias: number | null;
  classificacao_plantio: DeviationCategory | null;
  data_colheita_prevista: string | null;
  data_colheita_real: string | null;
  desvio_colheita_dias: number | null;
  classificacao_colheita: DeviationCategory | null;
  duracao_prevista_dias: number | null;
  duracao_real_dias: number | null;
  desvio_ciclo_dias: number | null;
  max_desvio_absoluto_dias: number;
  fora_do_prazo: boolean;
}

export interface PlanningEfficiencyData {
  resumo: {
    tolerancia_dias: number;
    critico_limite_dias: number;
    total_planos_ativos: number;
    planos_com_algum_realizado: number;
    marcos_avaliados: number;
    marcos_no_prazo: number;
    eficiencia_geral_pct: number | null;
    eficiencia_geral_area_pct: number | null;
    classificacao: EfficiencyClassification;
    classificacao_area: EfficiencyClassification;
  };
  plantio: PlanningEfficiencyMarco;
  colheita: PlanningEfficiencyMarco;
  ciclo: PlanningEfficiencyCycle;
  por_fazenda: PlanningEfficiencyGroupRow[];
  por_cultura: PlanningEfficiencyGroupRow[];
  total_detalhes_avaliados: number;
  detalhes_desvios: PlanningEfficiencyDetailItem[];
}

export interface PlanningIndicators {
  timestamp: string;
  total_planos: number;
  planos_por_status: Record<CropPlanStatus, number>;
  area_por_status?: Record<CropPlanStatus, number>;
  area_total_planejada_ha: number;
  area_com_parceiro_ha?: number;
  planos_com_parceiro_count?: number;
  total_parceiros_com_planejamento?: number;
  area_por_parceiro?: Array<{
    parceiro_id: string;
    parceiro_nome: string;
    parceiro_cor?: string;
    parceiro_logo?: string | null;
    area_ha: number;
    planos_count: number;
  }>;
  area_por_irrigacao?: {
    irrigado_ha: number;
    irrigado_planos: number;
    pivo_ha: number;
    pivo_planos: number;
    gotejamento_ha: number;
    gotejamento_planos: number;
    irrigado_sem_tipo_ha: number;
    irrigado_sem_tipo_planos: number;
    sequeiro_ha: number;
    sequeiro_planos: number;
    nao_informado_ha: number;
    nao_informado_planos: number;
  };
  contagens_irrigacao?: Record<string, number>;
  eficiencia_planejamento?: PlanningEfficiencyData;
  filtros_disponiveis?: {
    fazendas: string[];
    safras: string[];
    culturas: string[];
    parceiros: string[];
  };
  area_por_cultura: Array<{
    cultura_id: string;
    cultura_nome: string;
    area_ha: number;
    planos_count: number;
  }>;
  area_por_safra: Array<{
    safra_id: string;
    safra_nome: string;
  ciclo_id?: string | null;
  ciclo_descricao?: string;
  variedade_id?: string | null;
  variedade_descricao?: string;
  pivo_fisico_id?: string | null;
  pivo_fisico_codigo?: string;
  is_inherited_from_pivo?: boolean;
    area_ha: number;
    planos_count: number;
  }>;
  planos_por_fazenda: Array<{
    fazenda_id: string;
    fazenda_nome: string;
    area_ha: number;
    planos_count: number;
  }>;
  proximos_plantios: Array<{
    id: string;
    cultura_nome: string;
    safra_nome: string;
  ciclo_id?: string | null;
  ciclo_descricao?: string;
  variedade_id?: string | null;
  variedade_descricao?: string;
  pivo_fisico_id?: string | null;
  pivo_fisico_codigo?: string;
  is_inherited_from_pivo?: boolean;
    fazenda_nome: string;
    alvo: string;
    data_plantio: string;
    area_planejada_ha: number;
    status: CropPlanStatus;
  }>;
}

// --- EFICIÊNCIA DOS TALHÕES (CICLO DOS TALHÕES + EVOLUÇÃO ENTRE SAFRAS + MEMÓRIA DE CÁLCULO) ---
export type FieldCycleMetricMode = "proporcional" | "colheita";

export interface FieldCycleWindowInfo {
  id: string;
  safra_id: string | null;
  nome: string;
  data_inicio: string;
  data_fim: string;
  dias_janela: number;
  selecionada_no_filtro: boolean;
  origem_datas: "CADASTRO_SAFRA" | "INFERIDA_NOME" | "PERIODO_CUSTOMIZADO" | string;
}

export interface FieldCycleDistributionBand {
  chave: "0" | "0_1" | "1_2" | "2_3" | "3_plus" | string;
  label: string;
  quantidade: number;
  pct: number;
  area_ha: number;
  area_pct: number;
}

export interface FieldCycleAggregateRow {
  id: string;
  nome: string;
  fazenda_id?: string;
  fazenda_nome?: string;
  empresa_id?: string;
  empresa_nome?: string;
  talhao_fisico_id?: string;
  talhao_fisico_codigo?: string;
  condicao_irrigacao?: string;
  tipo_irrigacao?: string;
  fazendas_count?: number;
  empresas_count?: number;
  talhoes_fisicos_count?: number;
  total_talhoes: number;
  talhoes_com_cultivo: number;
  talhoes_sem_cultivo: number;
  total_ciclos?: number;
  total_planos: number;
  area_cadastrada_ha: number;
  area_cultivada_ha: number;
  soma_ciclos_proporcional?: number;
  soma_ciclos_colheita?: number;
  hectares_ciclo_proporcional: number;
  hectares_ciclo_colheita: number;
  ciclo_proporcional: number;
  ciclo_colheita: number;
  ciclo_proporcional_medio_simples: number;
  ciclo_colheita_medio_simples: number;
  criterio_agregacao: "MEDIA_TALHOES" | "PONDERADO_AREA" | "MEDIA_SIMPLES_FALLBACK" | "SEM_DADOS" | string;
  taxa_ocupacao_pct: number;
  taxa_otimizacao_pct: number;
  taxa_ociosidade_pct: number;
  dias_disponiveis_totais: number;
  dias_ocupados_totais: number;
  dias_ociosos_totais: number;
  media_dias_ocupados: number;
  media_dias_ociosos?: number;
  media_dias_janela: number;
  maior_periodo_ocioso_dias?: number;
  maior_ocioso_talhao?: string;
  maior_ocioso_dias?: number;
  talhoes_2_plus_proporcional: number;
  talhoes_2_plus_proporcional_pct: number;
  talhoes_2_plus_colheita: number;
  talhoes_2_plus_colheita_pct: number;
  distribuicao_proporcional: FieldCycleDistributionBand[];
  distribuicao_colheita: FieldCycleDistributionBand[];
}

export interface FieldCyclePlanDetail {
  plano_id: string;
  id_externo?: string;
  cultura_nome: string;
  variedade_descricao?: string;
  parceiro_nome?: string | null;
  status: CropPlanStatus | string;
  status_display: string;
  data_plantio: string;
  data_colheita: string;
  origem_plantio: "REAL" | "PREVISTO";
  origem_colheita: "REAL" | "PREVISTO";
  dias_plano: number;
  area_planejada_ha: number;
  eh_menor_plantio: boolean;
  eh_maior_colheita: boolean;
}

export interface FieldCyclePlanRecord {
  plano_id: string;
  id_externo?: string;
  safra_id: string;
  safra_nome: string;
  plano_safra_nome?: string;
  janela_inicio: string;
  janela_fim: string;
  fazenda_id: string;
  fazenda_nome: string;
  empresa_id: string;
  empresa_nome: string;
  pivo_talhao_codigo: string;
  talhao_fisico_id: string;
  talhao_fisico_codigo: string;
  ciclo_id?: string | null;
  ciclo_agricola: string;
  ciclo_agricola_cor: string;
  sem_ciclo?: boolean;
  cultura_nome: string;
  culturas_resumo?: string[];
  variedade_descricao?: string;
  parceiro_nome?: string | null;
  status: CropPlanStatus | string;
  status_display: string;
  statuses?: string[];
  qtd_planos?: number;
  planos_detalhe?: FieldCyclePlanDetail[];
  data_plantio: string;
  data_colheita: string;
  origem_plantio: "REAL" | "PREVISTO";
  origem_colheita: "REAL" | "PREVISTO";
  inicio_na_janela: string;
  fim_na_janela: string;
  ciclo_total_dias: number;
  ciclo_total_inclusivo: number;
  dias_na_janela: number;
  colheita_na_janela: boolean;
  area_planejada_ha: number;
  area_talhao_ha: number;
  origem_area: string;
  fator_area: number;
  fator_temporal_proporcional: number;
  ciclo_proporcional: number;
  ciclo_proporcional_exato: number;
  ciclo_colheita: number;
  ciclo_colheita_exato: number;
  hectares_ciclo_proporcional: number;
  hectares_ciclo_colheita: number;
  alerta_area_excedida: boolean;
  alerta_sem_area_talhao: boolean;
  cruza_safra: boolean;
}

export interface FieldCycleIdlePeriod {
  inicio: string;
  fim: string;
  dias: number;
  tipo: string;
}

export interface FieldCyclePlotRow {
  row_id: string;
  talhao_key: string;
  safra_id: string;
  safra_nome: string;
  janela_inicio: string;
  janela_fim: string;
  dias_janela: number;
  pivo_talhao_id: string | null;
  pivo_talhao_codigo: string;
  talhao_fisico_id: string;
  talhao_fisico_codigo: string;
  fazenda_id: string;
  fazenda_nome: string;
  empresa_id: string;
  empresa_nome: string;
  condicao_irrigacao?: CondicaoIrrigacao | string;
  tipo_irrigacao?: TipoIrrigacao | string;
  area_cadastrada_ha: number;
  origem_area: string;
  area_cultivada_ha: number;
  ciclos_count?: number;
  planos_count: number;
  ocioso: boolean;
  dias_na_janela_soma: number;
  dias_ocupados_unicos: number;
  dias_ociosos: number;
  periodos_ociosos?: FieldCycleIdlePeriod[];
  qtd_periodos_ociosos?: number;
  maior_periodo_ocioso_dias?: number;
  maior_periodo_ocioso_inicio?: string | null;
  maior_periodo_ocioso_fim?: string | null;
  maior_periodo_ocioso_tipo?: string;
  taxa_ocupacao_pct: number;
  taxa_otimizacao_pct: number;
  taxa_ociosidade_pct: number;
  ciclo_proporcional: number;
  ciclo_colheita: number;
  hectares_ciclo_proporcional: number;
  hectares_ciclo_colheita: number;
  faixa_proporcional: string;
  faixa_colheita: string;
  culturas: string[];
  ciclos_agricolas: Array<{ descricao: string; cor: string }>;
  alerta_sem_area_talhao: boolean;
  alerta_area_excedida: boolean;
  registros: FieldCyclePlanRecord[];
}

export interface FieldCycleExcludedRecord {
  plano_id: string;
  id_externo?: string;
  safra_id: string;
  safra_nome: string;
  plano_safra_nome?: string;
  fazenda_id: string;
  fazenda_nome: string;
  pivo_talhao_codigo: string;
  cultura_nome: string;
  status: string;
  status_display: string;
  data_plantio: string | null;
  data_colheita: string | null;
  area_planejada_ha: number;
  motivo: string;
}

export interface FieldCycleEvolutionPoint {
  safra_id: string;
  safra_nome: string;
  data_inicio: string;
  data_fim: string;
  dias_janela: number;
  selecionada_no_filtro: boolean;
  ciclo_proporcional: number;
  ciclo_colheita: number;
  taxa_ocupacao_pct: number;
  taxa_otimizacao_pct?: number;
  taxa_ociosidade_pct?: number;
  area_cadastrada_ha: number;
  area_cultivada_ha: number;
  total_talhoes: number;
  talhoes_com_cultivo: number;
  total_planos: number;
  delta_proporcional: number | null;
  delta_proporcional_pct: number | null;
  delta_colheita: number | null;
  delta_colheita_pct: number | null;
}

export interface FieldCycleEvolutionCell {
  row_id?: string;
  ciclo_proporcional: number;
  ciclo_colheita: number;
  taxa_ocupacao_pct: number;
  taxa_otimizacao_pct?: number;
  dias_ocupados_unicos?: number;
  dias_ociosos?: number;
  dias_janela?: number;
  area_cadastrada_ha: number;
  total_talhoes?: number;
  total_planos?: number;
  planos_count?: number;
  ocioso?: boolean;
  culturas?: string[];
}

export interface FieldCycleEvolutionCompanyRow {
  empresa_id: string;
  empresa_nome: string;
  media_proporcional: number;
  media_colheita: number;
  delta_proporcional: number | null;
  delta_colheita: number | null;
  por_safra: Record<string, FieldCycleEvolutionCell>;
}

export interface FieldCycleEvolutionFarmRow {
  fazenda_id: string;
  fazenda_nome: string;
  empresa_id: string;
  empresa_nome: string;
  media_proporcional: number;
  media_colheita: number;
  delta_proporcional: number | null;
  delta_colheita: number | null;
  por_safra: Record<string, FieldCycleEvolutionCell>;
}

export interface FieldCycleEvolutionPhysicalPlotRow {
  talhao_fisico_id: string;
  talhao_fisico_codigo: string;
  fazenda_id: string;
  fazenda_nome: string;
  empresa_id: string;
  empresa_nome: string;
  condicao_irrigacao?: string;
  tipo_irrigacao?: string;
  media_proporcional: number;
  media_colheita: number;
  delta_proporcional: number | null;
  delta_colheita: number | null;
  por_safra: Record<string, FieldCycleEvolutionCell>;
}

export interface FieldCycleEvolutionPlotRow {
  talhao_key: string;
  pivo_talhao_id: string | null;
  pivo_talhao_codigo: string;
  talhao_fisico_id: string;
  talhao_fisico_codigo: string;
  fazenda_id: string;
  fazenda_nome: string;
  empresa_id: string;
  empresa_nome: string;
  condicao_irrigacao?: string;
  tipo_irrigacao?: string;
  media_proporcional: number;
  media_colheita: number;
  delta_proporcional: number | null;
  delta_colheita: number | null;
  por_safra: Record<string, FieldCycleEvolutionCell>;
}

export interface FieldCycleSeasonSnapshot {
  janela: FieldCycleWindowInfo;
  consolidado: FieldCycleAggregateRow;
  empresas: FieldCycleAggregateRow[];
  por_fazenda: FieldCycleAggregateRow[];
  por_talhao_fisico: FieldCycleAggregateRow[];
  por_talhao: FieldCyclePlotRow[];
  registros_excluidos: FieldCycleExcludedRecord[];
}

export interface FieldEfficiencyResponse {
  timestamp?: string;
  contexto: {
    incluir_sem_planejamento_solicitado: boolean;
    incluir_sem_planejamento_efetivo: boolean;
    motivo_base_talhoes: string;
    janelas_ativas: FieldCycleWindowInfo[];
    multiplas_safras_ativas: boolean;
    total_ciclos_considerados?: number;
    total_planos_considerados: number;
    total_registros_excluidos: number;
    filtros: Record<string, any>;
  };
  resumo_empresa: {
    consolidado: FieldCycleAggregateRow;
    empresas: FieldCycleAggregateRow[];
  };
  por_fazenda: FieldCycleAggregateRow[];
  por_talhao_fisico: FieldCycleAggregateRow[];
  por_talhao: FieldCyclePlotRow[];
  registros_excluidos: FieldCycleExcludedRecord[];
  evolucao_safras: {
    safras: FieldCycleWindowInfo[];
    consolidado: FieldCycleEvolutionPoint[];
    empresas: FieldCycleEvolutionCompanyRow[];
    por_fazenda: FieldCycleEvolutionFarmRow[];
    por_talhao_fisico: FieldCycleEvolutionPhysicalPlotRow[];
    por_talhao: FieldCycleEvolutionPlotRow[];
    detalhes_por_safra: Record<string, FieldCycleSeasonSnapshot>;
  };
}

export interface PlanAuditItem {
  id: string;
  tabela?: string;
  tabela_display?: string;
  entidade_id?: string;
  acao: string;
  acao_display?: string;
  detalhes: {
    entidade_nome?: string;
    registro_nome?: string;
    resumo?: string;
    ip?: string;
    dispositivo?: string;
    user_agent?: string;
    justificativa_alteracao?: string;
    justificativa_sobreposicao?: string;
    campos_justificados?: string[];
    motivo?: string;
    alteracoes?: Array<{
      campo: string;
      rotulo?: string;
      de: any;
      para: any;
    }>;
    dados_anteriores?: Record<string, any>;
    dados_novos?: Record<string, any>;
    [key: string]: any;
  };
  usuario?: number | string | null;
  usuario_nome?: string;
  usuario_email?: string;
  usuario_username?: string;
  ip_address?: string | null;
  criado_em: string;
}

export interface AuditJustificationFieldDef {
  campo: string;
  rotulo: string;
}

export interface AuditJustificationModuleCatalog {
  tabela: string;
  nome: string;
  campos: AuditJustificationFieldDef[];
}

export interface AuditJustificationConfig {
  habilitado: boolean;
  modulos: Record<string, string[]>;
  somente_com_conteudo_anterior?: Record<string, string[]>;
  catalogo: AuditJustificationModuleCatalog[];
}

export type PlanDateAlertCode =
  | "SEM_PREVISAO_COLHEITA"
  | "SEM_PLANTIO_REAL"
  | "SEM_COLHEITA_REAL"
  | "RASCUNHO_NA_DATA_PLANTIO"
  | "NAO_FINALIZADO"
  | "SEM_CICLO"
  | "AREA_MAIOR_QUE_TALHAO";

export interface PlanDateAlertItem {
  id: string;
  id_externo?: string;
  safra_id?: string | null;
  safra_nome: string;
  ciclo_id?: string | null;
  ciclo_descricao?: string;
  fazenda_id?: string | null;
  fazenda_nome: string;
  talhao_id?: string | null;
  talhao_codigo?: string;
  pivo_talhao_id?: string | null;
  pivo_talhao_codigo: string;
  condicao_irrigacao?: CondicaoIrrigacao;
  tipo_irrigacao?: TipoIrrigacao;
  cultura_id?: string | null;
  cultura_nome: string;
  variedade_descricao?: string;
  parceiro_nome?: string | null;
  area_planejada_ha: number;
  area_talhao_cadastrada_ha?: number | null;
  area_excedente_ha?: number;
  status: CropPlanStatus;
  status_display: string;
  data_plantio: string | null;
  data_colheita_prevista: string | null;
  data_plantio_real: string | null;
  data_colheita_real: string | null;
  is_futuro: boolean;
  alertas: PlanDateAlertCode[];
}

export interface PlanDateAlertsResponse {
  resumo: {
    total: number;
    sem_previsao_colheita: number;
    sem_plantio_real: number;
    sem_colheita_real: number;
    rascunho_na_data_plantio?: number;
    nao_finalizado?: number;
    sem_ciclo?: number;
    area_maior_que_talhao?: number;
  };
  itens: PlanDateAlertItem[];
}

// --- PERMISSÕES ESPECÍFICAS DA TELA DE PLANEJAMENTO (POR STATUS E CAMPO) ---
export interface PlanningStatusCatalogItem {
  codigo: string;
  rotulo: string;
}

export interface PlanningFieldCatalogItem {
  campo: string;
  rotulo: string;
}

export interface PlanningTargetGroupOption {
  id: string;
  nome: string;
  cor: string;
  pode_incluir: boolean;
  pode_alterar: boolean;
  pode_excluir: boolean;
}

export interface PlanningTargetUserOption {
  id: string;
  nome: string;
  email: string;
  username: string;
  grupo_id: string;
  grupo_nome: string;
  pode_incluir: boolean;
  pode_alterar: boolean;
  pode_excluir: boolean;
}

export interface PlanningStatusTargetBinding {
  grupos: string[];
  usuarios: string[];
}

export interface PlanningEditRule {
  id: string;
  status: string;
  grupos: string[];
  usuarios: string[];
  alvo_tipo?: "grupo" | "usuario";
  alvo_id?: string;
  todos_campos: boolean;
  campos: string[];
  status_destino: string[];
}

export interface PlanningStatusPermissionsConfig {
  ativo: boolean;
  inclusao_por_status: Record<string, PlanningStatusTargetBinding>;
  regras_alteracao: PlanningEditRule[];
  exclusao_por_status: Record<string, PlanningStatusTargetBinding>;
}

export interface PlanningPermissionsConfigResponse {
  config: PlanningStatusPermissionsConfig;
  catalogo_status: PlanningStatusCatalogItem[];
  catalogo_campos: PlanningFieldCatalogItem[];
  grupos: PlanningTargetGroupOption[];
  usuarios: PlanningTargetUserOption[];
}

export interface EffectivePlanningStatusEditPermission {
  pode_alterar: boolean;
  todos_campos: boolean;
  campos: string[];
  status_destino: string[];
}

export interface EffectivePlanningPermissions {
  ativo: boolean;
  is_admin: boolean;
  base_incluir: boolean;
  base_alterar: boolean;
  base_excluir: boolean;
  pode_incluir_status: string[];
  pode_excluir_status: string[];
  alteracao_por_status: Record<string, EffectivePlanningStatusEditPermission>;
}

// --- JANELAS DE OPORTUNIDADE AGRÍCOLA ---
export type OpportunityType =
  | "TARIFA_NOTURNA"
  | "JANELA_PLANTIO"
  | "JANELA_COLHEITA"
  | "MANUTENCAO_PREVENTIVA"
  | "APORTE_HIDRICO"
  | "TRATAMENTO_FITOSSANITARIO"
  | "OUTRO";

export type OpportunityPriority = "BAIXA" | "MEDIA" | "ALTA" | "CRITICA";

export type OpportunityStatus = "DETECTADA" | "RECONHECIDA" | "RESOLVIDA" | "DESCARTADA";

export type OpportunityOrigin = "MANUAL" | "REGRA_INTERNA" | "INTEGRACAO_EXTERNA";

export interface Opportunity {
  id: string;
  titulo: string;
  descricao: string;
  tipo: OpportunityType;
  tipo_display?: string;
  prioridade: OpportunityPriority;
  prioridade_display?: string;
  status: OpportunityStatus;
  status_display?: string;
  origem: OpportunityOrigin;
  origem_display?: string;

  inicio_janela: string;
  fim_janela: string;
  is_vencida?: boolean;
  aproveitada?: boolean;

  empresa: string;
  empresa_nome?: string;
  fazenda: string;
  fazenda_nome?: string;
  talhao?: string | null;
  talhao_codigo?: string;
  talhao_nome?: string;
  pivo?: string | null;
  pivo_codigo?: string;
  pivo_nome?: string;
  cultura?: string | null;
  cultura_nome?: string;
  safra?: string | null;
  safra_nome?: string;
  plano_operacional?: string | null;
  plano_operacional_titulo?: string;

  autor?: string | null;
  autor_nome?: string;
  justificativa?: string | null;
  evidencia_dados?: Record<string, any>;
  motivo_descarte?: string | null;

  reconhecido_em?: string | null;
  reconhecido_por?: string | null;
  resolvido_em?: string | null;
  resolvido_por?: string | null;
  descartado_em?: string | null;
  descartado_por?: string | null;

  criado_em?: string;
  atualizado_em?: string;
}

export interface OpportunityIndicators {
  timestamp: string;
  total: number;
  ativas: number;
  vencidas: number;
  aproveitadas: number;
  por_status: Record<OpportunityStatus, number>;
  por_prioridade: Record<OpportunityPriority, number>;
  por_tipo?: Record<OpportunityType, number>;
}

export interface OpportunityAuditItem {
  id: string;
  acao: string;
  detalhes: any;
  usuario: string;
  ip_address?: string | null;
  criado_em: string;
}

export type PivotStatus = "PARADO" | "IRRIGANDO" | "FERTIRRIGANDO" | "MANUTENCAO" | "FALHA";
export type PivotDirection = "HORARIO" | "ANTI_HORARIO" | "ESTACIONARIO";

export interface Pivot {
  id: string;
  fazenda: string;
  fazenda_nome: string;
  talhao?: string | null;
  talhao_id?: string | null;
  talhao_codigo?: string;
  codigo: string;
  nome: string;
  fabricante: string;
  modelo: string;
  latitude_centro: number;
  longitude_centro: number;
  raio_metros: number;
  area_irrigada_ha: number;
  vazao_nominal_m3h: number;
  pressao_nominal_bar: number;
  velocidade_100_percent_mh: number;
  status_operacional: PivotStatus;
  status_display: string;
  angulo_atual_graus: number;
  sentido_rotacao: PivotDirection;
  sentido_display: string;
  percentimetro_atual: number;
  lamina_atual_mm: number;
  pressao_atual_bar: number;
  tensao_eletrica_v: number;
  ultima_comunicacao: string;
  ativo: boolean;
  criado_em: string;
  atualizado_em: string;
}

export interface CockpitSummary {
  timestamp: string;
  indicadores: {
    total_pivos: number;
    irrigando_count: number;
    parados_count: number;
    falhas_count: number;
    manutencao_count: number;
    area_total_ha: number;
    taxa_operacao_pct: number;
    alertas_criticos: number;
    alertas_atencao: number;
    janelas_ativas: number;
  };
}

export interface IrrigationRecord {
  id: string;
  client_op_id?: string;
  pivo: string;
  pivo_codigo: string;
  operador_nome?: string;
  inicio_em: string;
  fim_em?: string | null;
  percentimetro: number;
  lamina_aplicada_mm: number;
  sentido: string;
  tarifa_aplicada: string;
  origem: string;
  observacoes: string;
}

export interface AlertItem {
  id: string;
  pivo: string;
  pivo_codigo: string;
  tipo: string;
  severidade: "INFO" | "ATENCAO" | "CRITICO";
  severidade_display: string;
  titulo: string;
  mensagem: string;
  gerado_em: string;
  reconhecido_em?: string | null;
  resolvido_em?: string | null;
}

export interface OpportunityWindow {
  id: string;
  pivo: string;
  pivo_codigo: string;
  inicio_previsto: string;
  fim_previsto: string;
  motivo: string;
  tarifa_vigente: string;
  economia_estimada_reais: number;
  recomendacao: string;
  aproveitada: boolean;
}

export interface ModuloPermissao {
  pode_acessar_tela: boolean;
  pode_visualizar_completo: boolean;
  pode_incluir: boolean;
  pode_alterar: boolean;
  pode_excluir: boolean;
  pode_sincronizar?: boolean;
}

export interface GrupoPermissaoItem {
  id?: string;
  modulo: string;
  modulo_display?: string;
  pode_acessar_tela: boolean;
  pode_visualizar_completo: boolean;
  pode_incluir: boolean;
  pode_alterar: boolean;
  pode_excluir: boolean;
  pode_sincronizar?: boolean;
}

export interface GrupoPermissao {
  id: string;
  nome: string;
  descricao: string;
  cor?: string;
  is_admin_padrao: boolean;
  ativo: boolean;
  usuarios_count?: number;
  permissoes?: GrupoPermissaoItem[];
  criado_em?: string;
  atualizado_em?: string;
}

export interface CampoGravacaoSistema {
  campo: string;
  label: string;
  obrigatorio: boolean;
  descricao: string;
}

export interface HeaderParamItem {
  chave: string;
  valor: string;
}

export type QueryParamTipoValor = "FIXO" | "SOLICITAR";
export type QueryParamTipoDado = "text" | "date" | "number";

export interface QueryParamItem {
  chave: string;
  rotulo?: string;
  tipo_valor: QueryParamTipoValor;
  tipo_dado?: QueryParamTipoDado;
  valor: string;
  obrigatorio?: boolean;
}

export type ModoSemEquivalenciaIntegracao = "INCLUIR_DIRETO" | "FLUXO_CONFIRMACAO";

export type IntegracaoRegraOperador =
  | "PREENCHIDO"
  | "VAZIO"
  | "IGUAL"
  | "DIFERENTE"
  | "MENOR"
  | "MENOR_IGUAL"
  | "MAIOR"
  | "MAIOR_IGUAL"
  | "CONTEM";

export type IntegracaoRegraValorTipo = "FIXO" | "HOJE" | "CAMPO";
export type IntegracaoRegraAplicarEm = "MERGE" | "INCLUSAO" | "AMBOS";

export interface IntegracaoRegraCondicao {
  campo: string;
  operador: IntegracaoRegraOperador;
  valor_tipo: IntegracaoRegraValorTipo;
  valor: string;
}

export interface IntegracaoRegraAutomatica {
  id: string;
  nome: string;
  ativa: boolean;
  aplicar_em: IntegracaoRegraAplicarEm;
  condicoes: IntegracaoRegraCondicao[];
  campo_destino: string;
  valor_destino: string;
}

export interface IntegracaoRegraAplicadaPreview {
  regra_id: string;
  regra_nome: string;
  valor: string;
  resumo: string;
}

export interface IntegracaoMergeFieldOption {
  campo: string;
  rotulo: string;
  tipo?: "text" | "number" | "date" | "status";
  opcoes?: { valor: string; rotulo: string }[];
}

export interface IntegracaoDeParaItem {
  de: string;
  para: string;
}

export interface IntegracaoMergeConfig {
  modo_sem_equivalencia: ModoSemEquivalenciaIntegracao;
  campos_correspondencia: string[];
  campos_alteracao_permitidos: string[];
  regras_automaticas?: IntegracaoRegraAutomatica[];
  parametros_query?: QueryParamItem[];
  de_para_valores?: Record<string, IntegracaoDeParaItem[]>;
}

export interface IntegracaoMergeLocalRecord {
  id: string;
  rotulo: string;
  subtitulo: string;
  id_externo: string;
  origem_manual: boolean;
  status_plano?: string;
  valores: Record<string, string>;
}

export interface IntegracaoMergeItem {
  item_key: string;
  id_externo: string;
  id_externo_anterior?: string;
  match_por_id_anterior?: boolean;
  rotulo: string;
  subtitulo: string;
  dados_api: Record<string, any>;
  valores_api: Record<string, string>;
  regras_automaticas_aplicadas?: Record<string, IntegracaoRegraAplicadaPreview>;
  tipo_match: "EXATO" | "SUGERIDO" | "SEM_MATCH";
  score_match: number;
  motivos_match: string[];
  registro_sugerido_id: string | null;
  candidatos_sugeridos: string[];
}

export interface IntegracaoMergeAnalysisResponse {
  sucesso: boolean;
  entidade: string;
  config_merge: IntegracaoMergeConfig;
  parametros_query?: QueryParamItem[];
  catalogo_campos_alteracao: IntegracaoMergeFieldOption[];
  catalogo_campos_correspondencia: IntegracaoMergeFieldOption[];
  total: number;
  itens: IntegracaoMergeItem[];
  registros_locais: IntegracaoMergeLocalRecord[];
}

export interface IntegracaoMergeApplyOperation {
  acao: "INCLUIR" | "MERGE" | "DESCARTAR";
  item_key?: string;
  rotulo?: string;
  registro_local_id?: string | null;
  vincular_id_externo?: boolean;
  id_externo?: string;
  campos_selecionados?: string[];
  dados_api?: Record<string, any>;
}

export interface IntegracaoMergeApplyResponse {
  sucesso: boolean;
  entidade: string;
  total_incluidos: number;
  total_atualizados: number;
  total_descartados: number;
  total_vinculados_id_externo: number;
  justificativa_registrada?: boolean;
  erros: any[];
}

export type OperacaoTipo = "MANUAL" | "MECANIZADO" | "SEMI_MECANIZADA";

export interface GrupoProduto {
  id: string;
  codigo: string;
  descricao: string;
  id_externo?: string;
  ativo: boolean;
  produtos_count?: number;
  criado_em?: string;
  atualizado_em?: string;
}

export interface Produto {
  id: string;
  codigo: string;
  descricao: string;
  grupo_produto: string;
  grupo_produto_codigo?: string;
  grupo_produto_descricao?: string;
  id_externo?: string;
  ativo: boolean;
  criado_em?: string;
  atualizado_em?: string;
}

export interface Operacao {
  id: string;
  codigo: string;
  descricao: string;
  tipo: OperacaoTipo;
  tipo_display?: string;
  id_externo?: string;
  ativo: boolean;
  criado_em?: string;
  atualizado_em?: string;
}

export interface ConfiguracaoIntegracaoAPI {
  id: string;
  entidade:
    | "fazendas"
    | "talhoes_fisicos"
    | "talhoes"
    | "safras"
    | "culturas"
    | "variedades"
    | "parceiros"
    | "grupos_produto"
    | "produtos"
    | "operacoes"
    | "planejamento";
  entidade_display: string;
  nome_integracao: string;
  url_endpoint: string;
  metodo_http: "GET" | "POST";
  tipo_autenticacao: "NONE" | "CLIENT_ID" | "BEARER" | "CUSTOM" | "API_KEY" | "BASIC" | "NENHUMA";
  header_autenticacao: string;
  token_autenticacao: string;
  headers_requisicao?: HeaderParamItem[];
  parametros_query?: QueryParamItem[];
  caminho_lista_json: string;
  mapeamento_payload: Record<string, string>;
  ativo: boolean;
  ultima_sincronizacao?: string | null;
  campos_gravacao_sistema?: CampoGravacaoSistema[];
  exemplo_payload_recebimento?: Record<string, any>;
  exemplo_payload_gravacao?: Record<string, any>;
  config_merge?: IntegracaoMergeConfig;
  catalogo_campos_correspondencia?: IntegracaoMergeFieldOption[];
  catalogo_campos_alteracao?: IntegracaoMergeFieldOption[];
  criado_em?: string;
  atualizado_em?: string;
}

export interface AzureUserInfo {
  found: boolean;
  configured?: boolean;
  id?: string;
  displayName?: string;
  givenName?: string;
  surname?: string;
  mail?: string;
  userPrincipalName?: string;
  jobTitle?: string;
  department?: string;
  accountEnabled?: boolean;
  mobilePhone?: string;
  detail?: string;
}

export interface UserProfileData {
  id?: string;
  grupo?: GrupoPermissao | null;
  ad_oid?: string;
  ad_upn?: string;
  empresa_nome: string;
  cargo: string;
  telefone: string;
  departamento?: string;
  ativo: boolean;
  fazendas: string[];
}

export interface UserData {
  id: number;
  username: string;
  email: string;
  first_name: string;
  last_name: string;
  nome_completo?: string;
  is_active: boolean;
  is_staff?: boolean;
  is_superuser?: boolean;
  profile: UserProfileData;
  permissoes?: Record<string, ModuloPermissao>;
}

export interface AuthResponse {
  token: string;
  user: UserData;
  message: string;
}

export interface CreateUserData {
  email: string;
  first_name: string;
  last_name?: string;
  username?: string;
  password?: string;
  grupo_id?: string;
  cargo?: string;
  telefone?: string;
  departamento?: string;
  empresa_nome?: string;
  ativo?: boolean;
  fazendas?: string[];
  ad_oid?: string;
  ad_upn?: string;
}

export interface UpdateUserData {
  email?: string;
  first_name?: string;
  last_name?: string;
  username?: string;
  password?: string;
  grupo_id?: string;
  cargo?: string;
  telefone?: string;
  departamento?: string;
  empresa_nome?: string;
  ativo?: boolean;
  fazendas?: string[];
}

export interface AuditLogFieldChange {
  campo: string;
  rotulo: string;
  de: any;
  para: any;
}

export interface AuditLogEntry {
  id: string;
  tabela: string;
  tabela_display?: string;
  entidade_id: string;
  acao: string;
  acao_display?: string;
  categoria?: "ACESSO" | "ALTERACAO";
  detalhes?: {
    entidade_nome?: string;
    resumo?: string;
    alteracoes?: AuditLogFieldChange[];
    dados_anteriores?: Record<string, any>;
    dados_novos?: Record<string, any>;
    dispositivo?: string;
    user_agent?: string;
    metodo?: string;
    status_acesso?: "SUCESSO" | "NEGADO" | "LOGOUT";
    motivo?: string;
    email?: string;
    username?: string;
    grupo?: string;
    role?: string;
    [key: string]: any;
  };
  usuario?: number | null;
  usuario_nome?: string;
  usuario_email?: string;
  usuario_username?: string;
  ip_address?: string | null;
  criado_em: string;
}

export interface AuditLogFilters {
  categoria?: "ALTERACAO" | "ACESSO" | "TODAS";
  tabela?: string;
  acao?: string;
  usuario?: string;
  data_inicio?: string;
  data_fim?: string;
  search?: string;
  page?: number;
  page_size?: number;
}

export interface AuditLogSummary {
  total: number;
  inclusoes?: number;
  edicoes_status?: number;
  exclusoes_sync?: number;
  login_azure_365?: number;
  login_local_logout?: number;
  acessos_negados?: number;
}

export interface AuditLogPageResponse {
  count: number;
  next: string | null;
  previous: string | null;
  results: AuditLogEntry[];
  summary?: AuditLogSummary;
}

let authToken: string | null = null;

export const setAuthToken = (token: string | null) => {
  authToken = token;
  if (typeof window !== "undefined") {
    if (token) localStorage.setItem("cockpit_auth_token", token);
    else localStorage.removeItem("cockpit_auth_token");
  }
};

export const getAuthToken = (): string | null => {
  if (authToken) return authToken;
  if (typeof window !== "undefined") {
    authToken = localStorage.getItem("cockpit_auth_token");
  }
  return authToken;
};

export const getStoredUser = (): UserData | null => {
  if (typeof window === "undefined") return null;
  const raw = localStorage.getItem("cockpit_user");
  if (!raw) return null;
  try {
    return JSON.parse(raw) as UserData;
  } catch {
    return null;
  }
};

export const setStoredUser = (user: UserData | null) => {
  if (typeof window !== "undefined") {
    if (user) {
      localStorage.setItem("cockpit_user", JSON.stringify(user));
      localStorage.setItem("cockpit_authenticated", "true");
    } else {
      localStorage.removeItem("cockpit_user");
      localStorage.removeItem("cockpit_authenticated");
    }
  }
};

async function request<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
  const url = `${API_BASE_URL}${endpoint}`;
  const token = getAuthToken();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    Accept: "application/json",
    ...(options.headers as Record<string, string>),
  };

  if (token) {
    headers["Authorization"] = `Token ${token}`;
  }
  if (!headers["X-Audit-Justification"]) {
    const batchJust = getBatchAuditJustification();
    if (batchJust) {
      headers["X-Audit-Justification"] = encodeJustificationHeader(batchJust);
    }
  }

  try {
    const response = await fetch(url, { ...options, headers });
    if (!response.ok) {
      if (response.status === 401) {
        setAuthToken(null);
        setStoredUser(null);
        if (typeof window !== "undefined" && !window.location.pathname.includes("/login")) {
          window.location.href = "/login";
        }
      }
      const errorBody = await response.json().catch(() => ({}));

      // Interceptação global de Justificativa Obrigatória (HTTP 428)
      if (
        response.status === 428 &&
        errorBody?.code === "JUSTIFICATIVA_OBRIGATORIA" &&
        !headers["X-Audit-Justification"]
      ) {
        const justificationText = await requestAuditJustification(
          errorBody as JustificationRequiredPayload
        );
        if (!justificationText) {
          const cancelErr: any = new Error(
            "Alteração cancelada: é necessário informar uma justificativa para salvar."
          );
          cancelErr.isJustificationCancelled = true;
          throw cancelErr;
        }
        return request<T>(endpoint, {
          ...options,
          headers: {
            ...(options.headers as Record<string, string>),
            "X-Audit-Justification": encodeJustificationHeader(justificationText),
          },
        });
      }

      const message =
        errorBody.detail ||
        errorBody.message ||
        (typeof errorBody === "object" ? Object.values(errorBody).flat().join(" ") : "") ||
        `Erro HTTP ${response.status} na API`;
      const err: any = new Error(message || `Erro HTTP ${response.status} na API`);
      err.data = errorBody;
      err.status = response.status;
      throw err;
    }

    if (response.status === 204 || response.headers?.get?.("content-length") === "0") {
      return {} as T;
    }
    if (typeof response.text === "function") {
      const text = await response.text();
      if (!text || !text.trim()) {
        return {} as T;
      }
      return JSON.parse(text) as T;
    }
    return (await response.json()) as T;
  } catch (error) {
    if (error instanceof TypeError && error.message.includes("fetch")) {
      throw new Error(`Não foi possível conectar ao servidor da API em ${API_BASE_URL}. Verifique a rede corporativa.`);
    }
    throw error;
  }
}

export const api = {
  // Auth
  login: async (username: string, password: string): Promise<AuthResponse> => {
    const res = await request<AuthResponse>("/core/auth/login/", {
      method: "POST",
      body: JSON.stringify({ username, password }),
    });
    setAuthToken(res.token);
    setStoredUser(res.user);
    return res;
  },

  getMe: async (): Promise<UserData> => {
    const res = await request<UserData>("/core/auth/me/");
    setStoredUser(res);
    return res;
  },

  logout: async (): Promise<void> => {
    try {
      await request<{ message: string }>("/core/auth/logout/", {
        method: "POST",
      });
    } catch {
      // Ignora erro caso a sessão já tenha expirado
    } finally {
      setAuthToken(null);
      setStoredUser(null);
    }
  },

  // User Management (RBAC)
  getUsers: async (): Promise<UserData[]> => {
    const res = await request<UserData[] | { results: UserData[] }>("/core/users/");
    return Array.isArray(res) ? res : res.results;
  },

  createUser: async (data: CreateUserData): Promise<UserData> => {
    return request<UserData>("/core/users/", {
      method: "POST",
      body: JSON.stringify(data),
    });
  },

  updateUser: async (id: number, data: UpdateUserData): Promise<UserData> => {
    return request<UserData>(`/core/users/${id}/`, {
      method: "PATCH",
      body: JSON.stringify(data),
    });
  },

  // Microsoft 365 / Azure AD Auth
  loginAzure: async (payload: { access_token?: string; id_token?: string; code?: string; redirect_uri?: string; email?: string }): Promise<AuthResponse> => {
    const res = await request<AuthResponse>("/core/auth/azure/", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    setAuthToken(res.token);
    setStoredUser(res.user);
    return res;
  },

  lookupAzureUser: (email: string): Promise<AzureUserInfo> => {
    return request<AzureUserInfo>(`/core/azure/lookup-user/?email=${encodeURIComponent(email)}`);
  },

  getAzureStatus: (): Promise<{ client_id: string; tenant_id: string; is_configured: boolean; has_client_secret: boolean; redirect_uri: string }> => {
    return request<{ client_id: string; tenant_id: string; is_configured: boolean; has_client_secret: boolean; redirect_uri: string }>("/core/azure/status/");
  },

  // Grupo de Permissões (RBAC)
  getGruposPermissao: async (): Promise<GrupoPermissao[]> => {
    const res = await request<GrupoPermissao[] | { results: GrupoPermissao[] }>("/core/grupos-permissao/");
    return Array.isArray(res) ? res : res.results;
  },

  createGrupoPermissao: (data: Partial<GrupoPermissao>): Promise<GrupoPermissao> => {
    return request<GrupoPermissao>("/core/grupos-permissao/", {
      method: "POST",
      body: JSON.stringify(data),
    });
  },

  updateGrupoPermissao: (id: string, data: Partial<GrupoPermissao>): Promise<GrupoPermissao> => {
    return request<GrupoPermissao>(`/core/grupos-permissao/${id}/`, {
      method: "PATCH",
      body: JSON.stringify(data),
    });
  },

  deleteGrupoPermissao: (id: string): Promise<void> => {
    return request<void>(`/core/grupos-permissao/${id}/`, {
      method: "DELETE",
    });
  },

  cloneGrupoPermissao: (id: string): Promise<GrupoPermissao> => {
    return request<GrupoPermissao>(`/core/grupos-permissao/${id}/clonar/`, {
      method: "POST",
    });
  },

  getModulosDisponiveis: (): Promise<{ codigo: string; nome: string; is_cadastro?: boolean; suporta_sincronizacao?: boolean }[]> => {
    return request<{ codigo: string; nome: string; is_cadastro?: boolean }[]>("/core/grupos-permissao/modulos_disponiveis/");
  },

  // Integrações via API Configurável & Amarra de Payload (De/Para)
  getIntegracoesApi: async (): Promise<ConfiguracaoIntegracaoAPI[]> => {
    const res = await request<ConfiguracaoIntegracaoAPI[] | { results: ConfiguracaoIntegracaoAPI[] }>("/core/integracoes-api/");
    return Array.isArray(res) ? res : res.results;
  },

  updateIntegracaoApi: (id: string, data: Partial<ConfiguracaoIntegracaoAPI>): Promise<ConfiguracaoIntegracaoAPI> => {
    return request<ConfiguracaoIntegracaoAPI>(`/core/integracoes-api/${id}/`, {
      method: "PATCH",
      body: JSON.stringify(data),
    });
  },

  restoreDefaultIntegracaoApi: (id: string): Promise<ConfiguracaoIntegracaoAPI> => {
    return request<ConfiguracaoIntegracaoAPI>(`/core/integracoes-api/${id}/restaurar-padrao/`, {
      method: "POST",
    });
  },

  testIntegracaoMapeamento: (
    id: string,
    payload: {
      payload_recebimento?: any;
      mapeamento_payload?: Record<string, string>;
      de_para_valores?: Record<string, IntegracaoDeParaItem[]>;
    }
  ): Promise<{
    sucesso: boolean;
    entidade: string;
    total_itens_recebidos: number;
    payload_recebimento_amostra: any[];
    payload_gravacao_sistema: any[];
    mapeamento_aplicado: Record<string, string>;
  }> => {
    return request(`/core/integracoes-api/${id}/testar-mapeamento/`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  testarConexaoApi: (
    id: string,
    data?: {
      url_endpoint?: string;
      metodo_http?: string;
      tipo_autenticacao?: string;
      header_autenticacao?: string;
      token_autenticacao?: string;
      headers_requisicao?: HeaderParamItem[];
      parametros_query?: QueryParamItem[];
      query_params?: Record<string, string>;
      caminho_lista_json?: string;
      mapeamento_payload?: Record<string, string>;
      de_para_valores?: Record<string, IntegracaoDeParaItem[]>;
    }
  ): Promise<{
    sucesso: boolean;
    status_code?: number | null;
    tempo_ms: number;
    total_itens?: number;
    mensagem: string;
    detalhe?: string;
    amostra_recebida?: any[];
    amostra_mapeada?: any[];
    headers_enviados?: string[];
    query_params_enviados?: Record<string, string>;
  }> => {
    return request(`/core/integracoes-api/${id}/testar-conexao/`, {
      method: "POST",
      body: JSON.stringify(data || {}),
    });
  },

  getConfigSincronizacaoIntegracao: (entidade: string) =>
    request<{
      sucesso: boolean;
      entidade: string;
      metodo_http: "GET" | "POST";
      config_merge: IntegracaoMergeConfig;
      parametros_query: QueryParamItem[];
    }>(`/core/integracoes-api/${entidade}/config-sincronizacao/`),

  consultarCandidatosIntegracao: (
    entidade: string,
    filtro?: string,
    queryParams?: Record<string, string>
  ) =>
    request<{
      sucesso: boolean;
      total: number;
      itens: any[];
      config_merge?: IntegracaoMergeConfig;
      parametros_query?: QueryParamItem[];
    }>(`/core/integracoes-api/${entidade}/buscar-candidatos/`, {
      method: "POST",
      body: JSON.stringify({
        filtro: filtro || "",
        query_params: queryParams || {},
      }),
    }),

  importarCandidatosIntegracao: (
    entidade: string,
    data: { itens: any[]; sobrescrever_existentes: boolean }
  ) =>
    request<{
      sucesso: boolean;
      total_processados: number;
      total_criados: number;
      total_atualizados: number;
      total_ignorados: number;
      erros: any[];
    }>(`/core/integracoes-api/${entidade}/importar-selecionados/`, {
      method: "POST",
      body: JSON.stringify(data),
    }),

  analisarMergeIntegracao: (
    entidade: string,
    filtro?: string,
    limit = 300,
    queryParams?: Record<string, string>
  ) =>
    request<IntegracaoMergeAnalysisResponse>(
      `/core/integracoes-api/${entidade}/analisar-merge/`,
      {
        method: "POST",
        body: JSON.stringify({
          filtro: filtro || "",
          limit,
          query_params: queryParams || {},
        }),
      }
    ),

  aplicarMergeIntegracao: (
    entidade: string,
    operacoes: IntegracaoMergeApplyOperation[]
  ) =>
    request<IntegracaoMergeApplyResponse>(
      `/core/integracoes-api/${entidade}/aplicar-merge/`,
      {
        method: "POST",
        body: JSON.stringify({ operacoes }),
      }
    ),

  toggleUserActive: async (id: number): Promise<{ message: string; is_active: boolean; profile_ativo: boolean }> => {
    return request<{ message: string; is_active: boolean; profile_ativo: boolean }>(`/core/users/${id}/toggle_ativo/`, {
      method: "POST",
    });
  },

  // Auditoria & Logs (Alterações e Acessos)
  getAuditLogsPaginated: async (filters?: AuditLogFilters): Promise<AuditLogPageResponse> => {
    const query = new URLSearchParams();
    if (filters?.categoria && filters.categoria !== "TODAS") query.set("categoria", filters.categoria);
    if (filters?.tabela && filters.tabela !== "TODAS") query.set("tabela", filters.tabela);
    if (filters?.acao && filters.acao !== "TODAS") query.set("acao", filters.acao);
    if (filters?.usuario && filters.usuario !== "TODOS") query.set("usuario", filters.usuario);
    if (filters?.data_inicio) query.set("data_inicio", filters.data_inicio);
    if (filters?.data_fim) query.set("data_fim", filters.data_fim);
    if (filters?.search) query.set("search", filters.search);
    if (filters?.page && filters.page > 0) query.set("page", String(filters.page));
    query.set("page_size", String(filters?.page_size ?? 50));
    const qs = query.toString() ? `?${query.toString()}` : "";
    const res = await request<AuditLogEntry[] | AuditLogPageResponse>(`/core/audit-logs/${qs}`);
    if (Array.isArray(res)) {
      return {
        count: res.length,
        next: null,
        previous: null,
        results: res,
      };
    }
    return {
      count: res.count ?? (res.results?.length || 0),
      next: res.next ?? null,
      previous: res.previous ?? null,
      results: res.results || [],
      summary: res.summary,
    };
  },

  getAuditLogs: async (filters?: AuditLogFilters): Promise<AuditLogEntry[]> => {
    const pageRes = await api.getAuditLogsPaginated({
      ...filters,
      page_size: filters?.page_size ?? 500,
    });
    return pageRes.results;
  },

  getAuditJustificationRules: (): Promise<AuditJustificationConfig> =>
    request<AuditJustificationConfig>("/core/audit-logs/regras-justificativa/"),

  saveAuditJustificationRules: (payload: {
    habilitado: boolean;
    modulos: Record<string, string[]>;
    somente_com_conteudo_anterior?: Record<string, string[]>;
  }): Promise<AuditJustificationConfig> =>
    request<AuditJustificationConfig>("/core/audit-logs/regras-justificativa/", {
      method: "PUT",
      body: JSON.stringify(payload),
    }),

  // Health
  checkHealth: () => request<{ status: string }>("/health/"),

  // Cockpit Resumo
  getCockpitSummary: () => request<CockpitSummary>("/operations/cockpit-resumo/"),

  // Fazendas
  getFarms: () =>
    request<Farm[] | { results: Farm[] }>("/pivots/fazendas/?page_size=1000").then((res) => (Array.isArray(res) ? res : res.results)),

  getFarm: (id: string) => request<Farm>(`/pivots/fazendas/${id}/`),

  createFarm: (data: Partial<Farm>) =>
    request<Farm>("/pivots/fazendas/", {
      method: "POST",
      body: JSON.stringify(data),
    }),

  updateFarm: (id: string, data: Partial<Farm>) =>
    request<Farm>(`/pivots/fazendas/${id}/`, {
      method: "PATCH",
      body: JSON.stringify(data),
    }),

  deleteFarm: (id: string) =>
    request<void>(`/pivots/fazendas/${id}/`, {
      method: "DELETE",
    }),

  syncFarmsPims: (data: {
    sobrescrever_existentes?: boolean;
    itens?: any[];
    fazendas?: any[];
  }) =>
    request<SyncPimsResponse>("/pivots/fazendas/sync-pims/", {
      method: "POST",
      body: JSON.stringify(data),
    }),

  syncFarmsPimsOracle: (data?: {
    sobrescrever_existentes?: boolean | undefined;
    ambiente?: string | undefined;
    payload?: any;
  }) =>
    request<SyncPimsResponse>("/pivots/fazendas/sync-pims-oracle/", {
      method: "POST",
      body: JSON.stringify(data || {}),
    }),

  // Pivôs
  getPivots: (filters?: { fazenda?: string; status?: string; page_size?: number }) => {
    const query = new URLSearchParams();
    if (filters?.fazenda) query.set("fazenda", filters.fazenda);
    if (filters?.status) query.set("status", filters.status);
    query.set("page_size", String(filters?.page_size ?? 1000));
    const qs = query.toString() ? `?${query.toString()}` : "";
    return request<Pivot[] | { results: Pivot[] }>(`/pivots/pivos/${qs}`).then((res) =>
      Array.isArray(res) ? res : res.results
    );
  },

  getPivot: (id: string) => request<Pivot>(`/pivots/pivos/${id}/`),

  createPivot: (data: Partial<Pivot>) =>
    request<Pivot>("/pivots/pivos/", {
      method: "POST",
      body: JSON.stringify(data),
    }),

  updatePivot: (id: string, data: Partial<Pivot>) =>
    request<Pivot>(`/pivots/pivos/${id}/`, {
      method: "PATCH",
      body: JSON.stringify(data),
    }),

  quickCommand: (id: string, data: { status_operacional?: PivotStatus; percentimetro_atual?: number; sentido_rotacao?: PivotDirection; lamina_atual_mm?: number }) =>
    request<Pivot>(`/pivots/pivos/${id}/comando-rapido/`, {
      method: "POST",
      body: JSON.stringify(data),
    }),

  // Irrigação & Operações
  getIrrigations: () =>
    request<IrrigationRecord[] | { results: IrrigationRecord[] }>("/operations/irrigacoes/").then((res) =>
      Array.isArray(res) ? res : res.results
    ),

  createIrrigation: (data: Partial<IrrigationRecord>) =>
    request<IrrigationRecord>("/operations/irrigacoes/", {
      method: "POST",
      body: JSON.stringify(data),
    }),

  // --- GRUPOS DE PRODUTO ---
  getGruposProduto: (filters?: { search?: string; ativo?: boolean; page_size?: number }) => {
    const query = new URLSearchParams();
    if (filters?.search) query.set("search", filters.search);
    if (typeof filters?.ativo === "boolean") query.set("ativo", String(filters.ativo));
    query.set("page_size", String(filters?.page_size ?? 1000));
    const qs = query.toString() ? `?${query.toString()}` : "";
    return request<GrupoProduto[] | { results: GrupoProduto[] }>(`/operations/grupos-produto/${qs}`).then((res) =>
      Array.isArray(res) ? res : res.results
    );
  },

  createGrupoProduto: (data: Partial<GrupoProduto>) =>
    request<GrupoProduto>("/operations/grupos-produto/", {
      method: "POST",
      body: JSON.stringify(data),
    }),

  updateGrupoProduto: (id: string, data: Partial<GrupoProduto>) =>
    request<GrupoProduto>(`/operations/grupos-produto/${id}/`, {
      method: "PATCH",
      body: JSON.stringify(data),
    }),

  deleteGrupoProduto: (id: string) =>
    request<{ detail?: string }>(`/operations/grupos-produto/${id}/`, {
      method: "DELETE",
    }),

  // --- PRODUTOS ---
  getProdutos: (filters?: { grupo_produto?: string; search?: string; ativo?: boolean; page_size?: number }) => {
    const query = new URLSearchParams();
    if (filters?.grupo_produto) query.set("grupo_produto", filters.grupo_produto);
    if (filters?.search) query.set("search", filters.search);
    if (typeof filters?.ativo === "boolean") query.set("ativo", String(filters.ativo));
    query.set("page_size", String(filters?.page_size ?? 1000));
    const qs = query.toString() ? `?${query.toString()}` : "";
    return request<Produto[] | { results: Produto[] }>(`/operations/produtos/${qs}`).then((res) =>
      Array.isArray(res) ? res : res.results
    );
  },

  createProduto: (data: Partial<Produto>) =>
    request<Produto>("/operations/produtos/", {
      method: "POST",
      body: JSON.stringify(data),
    }),

  updateProduto: (id: string, data: Partial<Produto>) =>
    request<Produto>(`/operations/produtos/${id}/`, {
      method: "PATCH",
      body: JSON.stringify(data),
    }),

  deleteProduto: (id: string) =>
    request<{ detail?: string }>(`/operations/produtos/${id}/`, {
      method: "DELETE",
    }),

  // --- OPERAÇÕES ---
  getOperacoes: (filters?: { tipo?: string; search?: string; ativo?: boolean; page_size?: number }) => {
    const query = new URLSearchParams();
    if (filters?.tipo) query.set("tipo", filters.tipo);
    if (filters?.search) query.set("search", filters.search);
    if (typeof filters?.ativo === "boolean") query.set("ativo", String(filters.ativo));
    query.set("page_size", String(filters?.page_size ?? 1000));
    const qs = query.toString() ? `?${query.toString()}` : "";
    return request<Operacao[] | { results: Operacao[] }>(`/operations/operacoes/${qs}`).then((res) =>
      Array.isArray(res) ? res : res.results
    );
  },

  createOperacao: (data: Partial<Operacao>) =>
    request<Operacao>("/operations/operacoes/", {
      method: "POST",
      body: JSON.stringify(data),
    }),

  updateOperacao: (id: string, data: Partial<Operacao>) =>
    request<Operacao>(`/operations/operacoes/${id}/`, {
      method: "PATCH",
      body: JSON.stringify(data),
    }),

  deleteOperacao: (id: string) =>
    request<{ detail?: string }>(`/operations/operacoes/${id}/`, {
      method: "DELETE",
    }),

  // Alertas
  getAlerts: () =>
    request<AlertItem[] | { results: AlertItem[] }>("/operations/alertas/").then((res) =>
      Array.isArray(res) ? res : res.results
    ),

  acknowledgeAlert: (id: string) =>
    request<AlertItem>(`/operations/alertas/${id}/reconhecer/`, { method: "POST" }),

  // Janelas de Oportunidade
  getWindows: () =>
    request<OpportunityWindow[] | { results: OpportunityWindow[] }>("/operations/janelas/").then((res) =>
      Array.isArray(res) ? res : res.results
    ),

  // --- ESTRUTURA AGRÍCOLA (EMPRESAS & TALHÕES) ---
  getCompanies: () =>
    request<Company[] | { results: Company[] }>("/pivots/empresas/").then((res) =>
      Array.isArray(res) ? res : res.results
    ),

  createCompany: (data: Partial<Company>) =>
    request<Company>("/pivots/empresas/", {
      method: "POST",
      body: JSON.stringify(data),
    }),

  getFields: (filters?: {
    fazenda?: string;
    data_referencia?: string;
    periodo_inicio?: string;
    periodo_fim?: string;
    status_vigencia?: StatusVigenciaTalhao | "TODOS";
    page_size?: number;
  }) => {
    const query = new URLSearchParams();
    if (filters?.fazenda) query.set("fazenda", filters.fazenda);
    if (filters?.data_referencia) query.set("data_referencia", filters.data_referencia);
    if (filters?.periodo_inicio) query.set("periodo_inicio", filters.periodo_inicio);
    if (filters?.periodo_fim) query.set("periodo_fim", filters.periodo_fim);
    if (filters?.status_vigencia && filters.status_vigencia !== "TODOS") {
      query.set("status_vigencia", filters.status_vigencia);
    }
    query.set("page_size", String(filters?.page_size ?? 1000));
    const qs = query.toString() ? `?${query.toString()}` : "";
    return request<Field[] | { results: Field[] }>(`/pivots/talhoes/${qs}`).then((res) =>
      Array.isArray(res) ? res : res.results
    );
  },

  createField: (data: Partial<Field>) =>
    request<Field>("/pivots/talhoes/", {
      method: "POST",
      body: JSON.stringify(data),
    }),

  updateField: (id: string, data: Partial<Field>) =>
    request<Field>(`/pivots/talhoes/${id}/`, {
      method: "PATCH",
      body: JSON.stringify(data),
    }),

  deleteField: (id: string) =>
    request<{ detail?: string }>(`/pivots/talhoes/${id}/`, {
      method: "DELETE",
    }),

  getFieldVigencias: (id: string) =>
    request<TalhaoVigenciaItem[]>(`/pivots/talhoes/${id}/vigencias/`),

  createFieldNovaVigencia: (id: string, data: NovaVigenciaPayload) =>
    request<{ vigencia: TalhaoVigenciaItem; registro: Field }>(`/pivots/talhoes/${id}/nova-vigencia/`, {
      method: "POST",
      body: JSON.stringify(data),
    }),

  encerrarFieldVigencia: (id: string, data: EncerrarVigenciaPayload) =>
    request<{ resumo: EncerrarVigenciaResumo; registro: Field }>(`/pivots/talhoes/${id}/encerrar-vigencia/`, {
      method: "POST",
      body: JSON.stringify(data),
    }),

  reativarFieldVigencia: (id: string, data: NovaVigenciaPayload) =>
    request<{ vigencia: TalhaoVigenciaItem; registro: Field }>(`/pivots/talhoes/${id}/reativar-vigencia/`, {
      method: "POST",
      body: JSON.stringify(data),
    }),

  deleteFieldVigencia: (id: string, vigenciaId: string) =>
    request<{ registro: Field }>(`/pivots/talhoes/${id}/vigencias/${vigenciaId}/`, {
      method: "DELETE",
    }),

  syncFieldsPims: (data: {
    sobrescrever_existentes?: boolean;
    fazenda_id?: string;
    itens?: any[];
    talhoes?: any[];
  }) =>
    request<SyncPimsResponse>("/pivots/talhoes/sync-pims/", {
      method: "POST",
      body: JSON.stringify(data),
    }),

  syncFieldsPimsOracle: (data?: {
    sobrescrever_existentes?: boolean | undefined;
    filtro?: string | undefined;
    cd_filial?: string | undefined;
    fazenda_id?: string | undefined;
    ambiente?: string | undefined;
    payload?: any;
  }) =>
    request<SyncPimsResponse>("/pivots/talhoes/sync-pims-oracle/", {
      method: "POST",
      body: JSON.stringify(data || {}),
    }),

  // --- PIVÔS TALHÃO (SUBDIVISÕES AGRONÔMICAS / PARTIÇÕES DO PIVÔ) ---
  getPivotsTalhao: (filters?: {
    fazenda?: string | undefined;
    pivo_fisico?: string | undefined;
    ciclo?: string | undefined;
    search?: string | undefined;
    data_referencia?: string | undefined;
    periodo_inicio?: string | undefined;
    periodo_fim?: string | undefined;
    status_vigencia?: StatusVigenciaTalhao | "TODOS" | undefined;
    page_size?: number | undefined;
  }) => {
    const query = new URLSearchParams();
    if (filters?.fazenda) query.set("fazenda", filters.fazenda);
    if (filters?.pivo_fisico) query.set("pivo_fisico", filters.pivo_fisico);
    if (filters?.ciclo) query.set("ciclo", filters.ciclo);
    if (filters?.search) query.set("search", filters.search);
    if (filters?.data_referencia) query.set("data_referencia", filters.data_referencia);
    if (filters?.periodo_inicio) query.set("periodo_inicio", filters.periodo_inicio);
    if (filters?.periodo_fim) query.set("periodo_fim", filters.periodo_fim);
    if (filters?.status_vigencia && filters.status_vigencia !== "TODOS") {
      query.set("status_vigencia", filters.status_vigencia);
    }
    query.set("page_size", String(filters?.page_size ?? 1000));
    const qs = query.toString() ? `?${query.toString()}` : "";
    return request<PivotTalhao[] | { results: PivotTalhao[] }>(`/pivots/pivos-talhao/${qs}`).then((res) =>
      Array.isArray(res) ? res : res.results
    );
  },

  getPivotTalhao: (id: string) => request<PivotTalhao>(`/pivots/pivos-talhao/${id}/`),

  createPivotTalhao: (data: Partial<PivotTalhao>) =>
    request<PivotTalhao>("/pivots/pivos-talhao/", {
      method: "POST",
      body: JSON.stringify(data),
    }),

  updatePivotTalhao: (id: string, data: Partial<PivotTalhao>) =>
    request<PivotTalhao>(`/pivots/pivos-talhao/${id}/`, {
      method: "PATCH",
      body: JSON.stringify(data),
    }),

  deletePivotTalhao: (id: string) =>
    request<{ detail?: string }>(`/pivots/pivos-talhao/${id}/`, {
      method: "DELETE",
    }),

  getPivotTalhaoVigencias: (id: string) =>
    request<TalhaoVigenciaItem[]>(`/pivots/pivos-talhao/${id}/vigencias/`),

  createPivotTalhaoNovaVigencia: (id: string, data: NovaVigenciaPayload) =>
    request<{ vigencia: TalhaoVigenciaItem; registro: PivotTalhao }>(`/pivots/pivos-talhao/${id}/nova-vigencia/`, {
      method: "POST",
      body: JSON.stringify(data),
    }),

  encerrarPivotTalhaoVigencia: (id: string, data: EncerrarVigenciaPayload) =>
    request<{ resumo: EncerrarVigenciaResumo; registro: PivotTalhao }>(`/pivots/pivos-talhao/${id}/encerrar-vigencia/`, {
      method: "POST",
      body: JSON.stringify(data),
    }),

  reativarPivotTalhaoVigencia: (id: string, data: NovaVigenciaPayload) =>
    request<{ vigencia: TalhaoVigenciaItem; registro: PivotTalhao }>(`/pivots/pivos-talhao/${id}/reativar-vigencia/`, {
      method: "POST",
      body: JSON.stringify(data),
    }),

  deletePivotTalhaoVigencia: (id: string, vigenciaId: string) =>
    request<{ registro: PivotTalhao }>(`/pivots/pivos-talhao/${id}/vigencias/${vigenciaId}/`, {
      method: "DELETE",
    }),

  syncPivotsTalhaoPimsOracle: (data?: {
    sobrescrever_existentes?: boolean | undefined;
    filtro?: string | undefined;
    cd_filial?: string | undefined;
    fazenda_id?: string | undefined;
    ambiente?: string | undefined;
    payload?: any;
  }) =>
    request<SyncPimsResponse>("/pivots/pivos-talhao/sync-pims-oracle/", {
      method: "POST",
      body: JSON.stringify(data || {}),
    }),

  getCrops: (filters?: { search?: string | undefined; fazenda?: string | undefined; page_size?: number }) => {
    const query = new URLSearchParams();
    if (filters?.search) query.set("search", filters.search);
    if (filters?.fazenda) query.set("fazenda", filters.fazenda);
    query.set("page_size", String(filters?.page_size ?? 1000));
    const qs = query.toString() ? `?${query.toString()}` : "";
    return request<Crop[] | { results: Crop[] }>(`/operations/culturas/${qs}`).then((res) =>
      Array.isArray(res) ? res : res.results
    );
  },

  getCrop: (id: string) => request<Crop>(`/operations/culturas/${id}/`),

  createCrop: (data: Partial<Crop>) =>
    request<Crop>("/operations/culturas/", {
      method: "POST",
      body: JSON.stringify(data),
    }),

  updateCrop: (id: string, data: Partial<Crop>) =>
    request<Crop>(`/operations/culturas/${id}/`, {
      method: "PATCH",
      body: JSON.stringify(data),
    }),

  deleteCrop: (id: string) =>
    request<{ detail?: string }>(`/operations/culturas/${id}/`, {
      method: "DELETE",
    }),

  syncCropsPims: (payload: { itens?: any[]; culturas?: any[]; sobrescrever_existentes?: boolean }) =>
    request<SyncPimsResponse>("/operations/culturas/sync-pims/", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  syncCropsPimsOracle: (payload?: { ambiente?: "PROD" | "TESTE"; sobrescrever_existentes?: boolean; payload?: any }) =>
    request<SyncPimsResponse>("/operations/culturas/sync-pims-oracle/", {
      method: "POST",
      body: JSON.stringify(payload || {}),
    }),

  // --- VARIEDADES ---
  getVariedades: (filters?: { cultura?: string | undefined; search?: string | undefined; ativo?: boolean | undefined; page_size?: number }) => {
    const query = new URLSearchParams();
    if (filters?.cultura) query.set("cultura", filters.cultura);
    if (filters?.search) query.set("search", filters.search);
    if (filters?.ativo !== undefined) query.set("ativo", String(filters.ativo));
    query.set("page_size", String(filters?.page_size ?? 1000));
    const qs = query.toString() ? `?${query.toString()}` : "";
    return request<Variedade[] | { results: Variedade[] }>(`/operations/variedades/${qs}`).then((res) =>
      Array.isArray(res) ? res : res.results
    );
  },

  getVariedade: (id: string) => request<Variedade>(`/operations/variedades/${id}/`),

  createVariedade: (data: Partial<Variedade>) =>
    request<Variedade>("/operations/variedades/", {
      method: "POST",
      body: JSON.stringify(data),
    }),

  updateVariedade: (id: string, data: Partial<Variedade>) =>
    request<Variedade>(`/operations/variedades/${id}/`, {
      method: "PATCH",
      body: JSON.stringify(data),
    }),

  deleteVariedade: (id: string) =>
    request<{ detail?: string }>(`/operations/variedades/${id}/`, {
      method: "DELETE",
    }),

  syncVariedadesPimsOracle: (payload?: { ambiente?: "PROD" | "TESTE"; sobrescrever_existentes?: boolean; payload?: any }) =>
    request<SyncPimsResponse>("/operations/variedades/sync-pims-oracle/", {
      method: "POST",
      body: JSON.stringify(payload || {}),
    }),

  // --- SAFRAS & CICLOS ---
  getSeasons: (filters?: { search?: string | undefined; ativa?: boolean | undefined; fazenda?: string | undefined; status?: string | undefined; page_size?: number }) => {
    const query = new URLSearchParams();
    if (filters?.search) query.set("search", filters.search);
    if (filters?.ativa !== undefined) query.set("ativa", String(filters.ativa));
    if (filters?.fazenda) query.set("fazenda", filters.fazenda);
    if (filters?.status) query.set("status", filters.status);
    query.set("page_size", String(filters?.page_size ?? 1000));
    const qs = query.toString() ? `?${query.toString()}` : "";
    return request<Season[] | { results: Season[] }>(`/operations/safras/${qs}`).then((res) =>
      Array.isArray(res) ? res : res.results
    );
  },

  getSeason: (id: string) => request<Season>(`/operations/safras/${id}/`),

  createSeason: (data: Partial<Season>) =>
    request<Season>("/operations/safras/", {
      method: "POST",
      body: JSON.stringify(data),
    }),

  updateSeason: (id: string, data: Partial<Season>) =>
    request<Season>(`/operations/safras/${id}/`, {
      method: "PATCH",
      body: JSON.stringify(data),
    }),

  deleteSeason: (id: string) =>
    request<{ detail?: string }>(`/operations/safras/${id}/`, {
      method: "DELETE",
    }),

  syncSeasonsPims: (payload: { itens?: any[]; safras?: any[]; sobrescrever_existentes?: boolean }) =>
    request<SyncPimsResponse>("/operations/safras/sync-pims/", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  syncSeasonsPimsOracle: (payload?: { ambiente?: "PROD" | "TESTE"; sobrescrever_existentes?: boolean; payload?: any }) =>
    request<SyncPimsResponse>("/operations/safras/sync-pims-oracle/", {
      method: "POST",
      body: JSON.stringify(payload || {}),
    }),

  // --- CICLOS DE PRODUÇÃO ---
  getCiclos: (filters?: {
    search?: string | undefined;
    ativo?: boolean | undefined;
    ordering?: string | undefined;
    page_size?: number;
  }) => {
    const query = new URLSearchParams();
    if (filters?.search) query.set("search", filters.search);
    if (filters?.ativo !== undefined) query.set("ativo", String(filters.ativo));
    if (filters?.ordering) query.set("ordering", filters.ordering);
    query.set("page_size", String(filters?.page_size ?? 1000));
    const qs = query.toString() ? `?${query.toString()}` : "";
    return request<Ciclo[] | { results: Ciclo[] }>(`/operations/ciclos/${qs}`).then((res) =>
      Array.isArray(res) ? res : res.results
    );
  },

  getCiclo: (id: string) => request<Ciclo>(`/operations/ciclos/${id}/`),

  createCiclo: (data: Partial<Ciclo>) =>
    request<Ciclo>("/operations/ciclos/", {
      method: "POST",
      body: JSON.stringify(data),
    }),

  updateCiclo: (id: string, data: Partial<Ciclo>) =>
    request<Ciclo>(`/operations/ciclos/${id}/`, {
      method: "PATCH",
      body: JSON.stringify(data),
    }),

  deleteCiclo: (id: string) =>
    request<{ detail?: string }>(`/operations/ciclos/${id}/`, {
      method: "DELETE",
    }),

  // --- PLANOS DE CULTIVO (PLANEJAMENTO AGRÍCOLA) ---
  getPlans: (filters?: {
    ciclo?: string | undefined;
    safra?: string | undefined;
    fazenda?: string | undefined;
    cultura?: string | undefined;
    parceiro?: string | undefined;
    status?: string | undefined;
    pivo?: string | undefined;
    talhao?: string | undefined;
    pivo_talhao?: string | undefined;
    search?: string | undefined;
    ordering?: string | undefined;
    page?: number | undefined;
    page_size?: number | undefined;
  }) => {
    const query = new URLSearchParams();
    if (filters?.ciclo) query.set("ciclo", filters.ciclo);
    if (filters?.safra) query.set("safra", filters.safra);
    if (filters?.fazenda) query.set("fazenda", filters.fazenda);
    if (filters?.cultura) query.set("cultura", filters.cultura);
    if (filters?.parceiro) query.set("parceiro", filters.parceiro);
    if (filters?.status) query.set("status", filters.status);
    if (filters?.pivo) query.set("pivo", filters.pivo);
    if (filters?.talhao) query.set("talhao", filters.talhao);
    if (filters?.pivo_talhao) query.set("pivo_talhao", filters.pivo_talhao);
    if (filters?.search) query.set("search", filters.search);
    if (filters?.ordering) query.set("ordering", filters.ordering);
    if (filters?.page) query.set("page", String(filters.page));
    if (filters?.page_size) query.set("page_size", String(filters.page_size));
    const qs = query.toString() ? `?${query.toString()}` : "";
    return request<CropPlan[] | { results: CropPlan[]; count?: number }>(`/operations/planos/${qs}`).then((res) =>
      Array.isArray(res) ? { results: res, count: res.length } : res
    );
  },

  getPlan: (id: string) => request<CropPlan>(`/operations/planos/${id}/`),

  createPlan: (data: Partial<CropPlan>) =>
    request<CropPlan>("/operations/planos/", {
      method: "POST",
      body: JSON.stringify(data),
    }),

  updatePlan: (id: string, data: Partial<CropPlan>) =>
    request<CropPlan>(`/operations/planos/${id}/`, {
      method: "PATCH",
      body: JSON.stringify(data),
    }),

  deletePlan: (id: string, force?: boolean) => {
    const qs = force ? "?force=true" : "";
    return request<{ detail?: string }>(`/operations/planos/${id}/${qs}`, {
      method: "DELETE",
    });
  },

  transitionPlanStatus: (id: string, status: CropPlanStatus, motivo?: string) =>
    request<CropPlan>(`/operations/planos/${id}/transicionar-status/`, {
      method: "POST",
      body: JSON.stringify({ status, motivo }),
    }),

  getMyPlanningPermissions: () =>
    request<EffectivePlanningPermissions>("/operations/planos/minhas-permissoes/"),

  getPlanningPermissionsConfig: () =>
    request<PlanningPermissionsConfigResponse>("/operations/planos/permissoes-config/"),

  updatePlanningPermissionsConfig: (config: PlanningStatusPermissionsConfig) =>
    request<PlanningPermissionsConfigResponse>("/operations/planos/permissoes-config/", {
      method: "PUT",
      body: JSON.stringify({ config }),
    }),

  getPlanCalendar: (
    filters?: {
      ano?: number | undefined;
      safra?: string | undefined;
      fazenda?: string | undefined;
      cultura?: string | undefined;
      parceiro?: string | undefined;
      status?: string | undefined;
      pivo?: string | undefined;
      periodo_inicio?: string | undefined;
      periodo_fim?: string | undefined;
    },
    options?: { signal?: AbortSignal }
  ) => {
    const query = new URLSearchParams();
    if (filters?.ano) query.set("ano", String(filters.ano));
    if (filters?.safra) query.set("safra", filters.safra);
    if (filters?.fazenda) query.set("fazenda", filters.fazenda);
    if (filters?.cultura) query.set("cultura", filters.cultura);
    if (filters?.parceiro) query.set("parceiro", filters.parceiro);
    if (filters?.status) query.set("status", filters.status);
    if (filters?.pivo) query.set("pivo", filters.pivo);
    if (filters?.periodo_inicio) query.set("periodo_inicio", filters.periodo_inicio);
    if (filters?.periodo_fim) query.set("periodo_fim", filters.periodo_fim);
    const qs = query.toString() ? `?${query.toString()}` : "";
    return request<PlanCalendarResponse>(
      `/operations/planos/calendario/${qs}`,
      options?.signal ? { signal: options.signal } : {}
    );
  },

  getPlanIndicators: (filters?: {
    safra?: string | undefined;
    fazenda?: string | undefined;
    cultura?: string | undefined;
    parceiro?: string | undefined;
    status?: string | undefined;
    irrigacao?: string | undefined;
    data_inicio?: string | undefined;
    data_fim?: string | undefined;
    tolerancia_dias?: number | undefined;
  }) => {
    const query = new URLSearchParams();
    if (filters?.safra) query.set("safra", filters.safra);
    if (filters?.fazenda) query.set("fazenda", filters.fazenda);
    if (filters?.cultura) query.set("cultura", filters.cultura);
    if (filters?.parceiro) query.set("parceiro", filters.parceiro);
    if (filters?.status) query.set("status", filters.status);
    if (filters?.irrigacao) query.set("irrigacao", filters.irrigacao);
    if (filters?.data_inicio) query.set("data_inicio", filters.data_inicio);
    if (filters?.data_fim) query.set("data_fim", filters.data_fim);
    if (typeof filters?.tolerancia_dias === "number" && !Number.isNaN(filters.tolerancia_dias)) {
      query.set("tolerancia_dias", String(filters.tolerancia_dias));
    }
    const qs = query.toString() ? `?${query.toString()}` : "";
    return request<PlanningIndicators>(`/operations/planos/indicadores/${qs}`);
  },

  getFieldEfficiency: (filters?: {
    safra?: string | undefined;
    fazenda?: string | undefined;
    empresa?: string | undefined;
    cultura?: string | undefined;
    parceiro?: string | undefined;
    status?: string | undefined;
    irrigacao?: string | undefined;
    data_inicio?: string | undefined;
    data_fim?: string | undefined;
    incluir_sem_planejamento?: boolean | undefined;
  }) => {
    const query = new URLSearchParams();
    if (filters?.safra) query.set("safra", filters.safra);
    if (filters?.fazenda) query.set("fazenda", filters.fazenda);
    if (filters?.empresa) query.set("empresa", filters.empresa);
    if (filters?.cultura) query.set("cultura", filters.cultura);
    if (filters?.parceiro) query.set("parceiro", filters.parceiro);
    if (filters?.status) query.set("status", filters.status);
    if (filters?.irrigacao) query.set("irrigacao", filters.irrigacao);
    if (filters?.data_inicio) query.set("data_inicio", filters.data_inicio);
    if (filters?.data_fim) query.set("data_fim", filters.data_fim);
    if (filters?.incluir_sem_planejamento !== undefined) {
      query.set("incluir_sem_planejamento", String(filters.incluir_sem_planejamento));
    }
    const qs = query.toString() ? `?${query.toString()}` : "";
    return request<FieldEfficiencyResponse>(`/operations/planos/eficiencia-talhoes/${qs}`);
  },

  getPlanAudit: (id: string) =>
    request<{ results: PlanAuditItem[]; total: number }>(`/operations/planos/${id}/historico-auditoria/`),

  getPlanDateAlerts: (filters?: {
    safra?: string | undefined;
    fazenda?: string | undefined;
    cultura?: string | undefined;
    tipo_alerta?: string | undefined;
  }) => {
    const query = new URLSearchParams();
    if (filters?.safra) query.set("safra", filters.safra);
    if (filters?.fazenda) query.set("fazenda", filters.fazenda);
    if (filters?.cultura) query.set("cultura", filters.cultura);
    if (filters?.tipo_alerta) query.set("tipo_alerta", filters.tipo_alerta);
    const qs = query.toString() ? `?${query.toString()}` : "";
    return request<PlanDateAlertsResponse>(`/operations/planos/alertas-datas/${qs}`);
  },

  // --- JANELAS DE OPORTUNIDADE AGRÍCOLA ---
  getOpportunities: (filters?: {
    empresa?: string | undefined;
    fazenda?: string | undefined;
    talhao?: string | undefined;
    pivo?: string | undefined;
    cultura?: string | undefined;
    safra?: string | undefined;
    plano?: string | undefined;
    status?: string | undefined;
    prioridade?: string | undefined;
    tipo?: string | undefined;
    origem?: string | undefined;
    search?: string | undefined;
    ordering?: string | undefined;
    page?: number | undefined;
    vencidas?: boolean | undefined;
  }) => {
    const query = new URLSearchParams();
    if (filters?.empresa) query.set("empresa", filters.empresa);
    if (filters?.fazenda) query.set("fazenda", filters.fazenda);
    if (filters?.talhao) query.set("talhao", filters.talhao);
    if (filters?.pivo) query.set("pivo", filters.pivo);
    if (filters?.cultura) query.set("cultura", filters.cultura);
    if (filters?.safra) query.set("safra", filters.safra);
    if (filters?.plano) query.set("plano", filters.plano);
    if (filters?.status) query.set("status", filters.status);
    if (filters?.prioridade) query.set("prioridade", filters.prioridade);
    if (filters?.tipo) query.set("tipo", filters.tipo);
    if (filters?.origem) query.set("origem", filters.origem);
    if (filters?.search) query.set("search", filters.search);
    if (filters?.ordering) query.set("ordering", filters.ordering);
    if (filters?.page) query.set("page", String(filters.page));
    if (filters?.vencidas !== undefined) query.set("vencidas", String(filters.vencidas));
    const qs = query.toString() ? `?${query.toString()}` : "";
    return request<Opportunity[] | { results: Opportunity[]; count?: number }>(`/operations/oportunidades/${qs}`).then((res) =>
      Array.isArray(res) ? { results: res, count: res.length } : res
    );
  },

  getOpportunity: (id: string) => request<Opportunity>(`/operations/oportunidades/${id}/`),

  createOpportunity: (data: Partial<Opportunity>) =>
    request<Opportunity>("/operations/oportunidades/", {
      method: "POST",
      body: JSON.stringify(data),
    }),

  updateOpportunity: (id: string, data: Partial<Opportunity>) =>
    request<Opportunity>(`/operations/oportunidades/${id}/`, {
      method: "PATCH",
      body: JSON.stringify(data),
    }),

  deleteOpportunity: (id: string) =>
    request<{ detail?: string }>(`/operations/oportunidades/${id}/`, {
      method: "DELETE",
    }),

  recognizeOpportunity: (id: string) =>
    request<Opportunity>(`/operations/oportunidades/${id}/reconhecer/`, {
      method: "POST",
    }),

  resolveOpportunity: (id: string, justificativa?: string) =>
    request<Opportunity>(`/operations/oportunidades/${id}/resolver/`, {
      method: "POST",
      body: JSON.stringify({ justificativa }),
    }),

  discardOpportunity: (id: string, motivo: string) =>
    request<Opportunity>(`/operations/oportunidades/${id}/descartar/`, {
      method: "POST",
      body: JSON.stringify({ motivo }),
    }),

  evaluateOpportunityRules: (fazendaId?: string) =>
    request<{ detail: string; novas_oportunidades_count: number; total_avaliadas: number }>(
      "/operations/oportunidades/avaliar-regras/",
      {
        method: "POST",
        body: JSON.stringify({ fazenda: fazendaId }),
      }
    ),

  getOpportunityIndicators: (filters?: { fazenda?: string | undefined }) => {
    const query = new URLSearchParams();
    if (filters?.fazenda) query.set("fazenda", filters.fazenda);
    const qs = query.toString() ? `?${query.toString()}` : "";
    return request<OpportunityIndicators>(`/operations/oportunidades/indicadores/${qs}`);
  },

  getOpportunityAudit: (id: string) =>
    request<{ results: OpportunityAuditItem[]; total: number }>(
      `/operations/oportunidades/${id}/historico-auditoria/`
    ),

  // --- PARCEIROS ---
  getPartners: async (filters?: { search?: string; ativo?: boolean }) => {
    try {
      const query = new URLSearchParams();
      if (filters?.search) query.set("search", filters.search);
      if (filters?.ativo !== undefined) query.set("ativo", String(filters.ativo));
      query.set("page_size", "1000");
      const qs = query.toString() ? `?${query.toString()}` : "";
      const res = await request<Partner[] | { results: Partner[] }>(`/operations/parceiros/${qs}`);
      const list = Array.isArray(res) ? res : res.results;
      if (list) {
        localStorage.setItem("cockpit_partners", JSON.stringify(list));
        return list;
      }
    } catch {}
    const stored = typeof window !== "undefined" ? localStorage.getItem("cockpit_partners") : null;
    if (stored) {
      try {
        let list: Partner[] = JSON.parse(stored);
        if (filters?.search) {
          const s = filters.search.toLowerCase();
          list = list.filter(
            (p) =>
              p.nome.toLowerCase().includes(s) ||
              (p.cpf_cnpj && p.cpf_cnpj.toLowerCase().includes(s)) ||
              (p.id_externo && p.id_externo.toLowerCase().includes(s))
          );
        }
        if (filters?.ativo !== undefined) {
          list = list.filter((p) => p.ativo === filters.ativo);
        }
        return list;
      } catch {}
    }
    return [];
  },

  getPartner: async (id: string) => {
    try {
      return await request<Partner>(`/operations/parceiros/${id}/`);
    } catch {}
    const stored = typeof window !== "undefined" ? localStorage.getItem("cockpit_partners") : null;
    if (stored) {
      const list: Partner[] = JSON.parse(stored);
      const found = list.find((p) => p.id === id);
      if (found) return found;
    }
    throw new Error("Parceiro não encontrado.");
  },

  createPartner: async (data: Partial<Partner>) => {
    let created: Partner = {
      id: "partner-" + Date.now(),
      nome: data.nome || "Novo Parceiro",
      cpf_cnpj: data.cpf_cnpj || "",
      id_externo: data.id_externo || "",
      cor: data.cor || "#3B82F6",
      logo: data.logo || null,
      descricao: data.descricao || "",
      ativo: data.ativo ?? true,
      criado_em: new Date().toISOString(),
      atualizado_em: new Date().toISOString(),
    };
    try {
      const res = await request<Partner>("/operations/parceiros/", {
        method: "POST",
        body: JSON.stringify(data),
      });
      if (res && res.id) created = res;
    } catch {}
    if (typeof window !== "undefined") {
      const stored = localStorage.getItem("cockpit_partners");
      const list: Partner[] = stored ? JSON.parse(stored) : [];
      list.unshift(created);
      localStorage.setItem("cockpit_partners", JSON.stringify(list));
    }
    return created;
  },

  updatePartner: async (id: string, data: Partial<Partner>) => {
    let updated: Partner | null = null;
    try {
      updated = await request<Partner>(`/operations/parceiros/${id}/`, {
        method: "PATCH",
        body: JSON.stringify(data),
      });
    } catch (err: any) {
      if (err?.isJustificationCancelled) {
        throw err;
      }
    }
    if (typeof window !== "undefined") {
      const stored = localStorage.getItem("cockpit_partners");
      const list: Partner[] = stored ? JSON.parse(stored) : [];
      const idx = list.findIndex((p) => p.id === id);
      if (idx >= 0) {
        const current = list[idx]!;
        const updatedItem: Partner = {
          id: current.id,
          nome: data.nome !== undefined ? data.nome : current.nome,
          cpf_cnpj: data.cpf_cnpj !== undefined ? data.cpf_cnpj : current.cpf_cnpj,
          id_externo: data.id_externo !== undefined ? data.id_externo : current.id_externo,
          cor: data.cor !== undefined ? data.cor : (current.cor || "#3B82F6"),
          logo: data.logo !== undefined ? data.logo : current.logo,
          descricao: data.descricao !== undefined ? data.descricao : current.descricao,
          ativo: data.ativo !== undefined ? data.ativo : current.ativo,
          criado_em: current.criado_em,
          atualizado_em: new Date().toISOString(),
        };
        list[idx] = updatedItem;
        localStorage.setItem("cockpit_partners", JSON.stringify(list));
        return updated || updatedItem;
      }
    }
    if (updated) return updated;
    throw new Error("Parceiro não encontrado.");
  },

  deletePartner: async (id: string) => {
    try {
      await request<{ detail?: string }>(`/operations/parceiros/${id}/`, {
        method: "DELETE",
      });
    } catch {}
    if (typeof window !== "undefined") {
      const stored = localStorage.getItem("cockpit_partners");
      if (stored) {
        const list: Partner[] = JSON.parse(stored);
        const next = list.filter((p) => p.id !== id);
        localStorage.setItem("cockpit_partners", JSON.stringify(next));
      }
    }
    return { detail: "Parceiro removido com sucesso." };
  },

  searchPartnersOracle: (params?: {
    ambiente?: "PROD" | "TESTE";
    filtro?: string;
    limit?: number;
    payload?: any;
  }) =>
    request<{ sucesso: boolean; total: number; itens: OraclePartnerCandidate[] }>(
      "/operations/parceiros/buscar-oracle/",
      {
        method: "POST",
        body: JSON.stringify(params || {}),
      }
    ),

  importPartnersOracle: (payload: {
    itens: Array<{ nome: string; cpf_cnpj?: string; id_externo?: string }>;
    sobrescrever_existentes?: boolean;
  }) =>
    request<SyncPimsResponse>("/operations/parceiros/importar-oracle/", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  // Parâmetros Operacionais do Sistema
  getParametros: async (): Promise<ParametroSistema[]> => {
    const res = await request<ParametroSistema[] | { results?: ParametroSistema[] }>("/core/parametros/");
    return Array.isArray(res) ? res : res?.results || [];
  },
  updateParametro: async (id: string, data: Partial<ParametroSistema>): Promise<ParametroSistema> => {
    return (await request(`/core/parametros/${id}/`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    })) as ParametroSistema;
  },
  getParametroPorChave: async (chave: string): Promise<ParametroSistema | null> => {
    try {
      const res = await request<ParametroSistema[] | { results?: ParametroSistema[] }>("/core/parametros/");
      const list = Array.isArray(res) ? res : res?.results || [];
      return list.find((p) => p.chave === chave) || null;
    } catch {
      return null;
    }
  },

  // Guia Interativo & Fluxo Operacional ("Como Funciona")
  getGuiaFluxo: () =>
    request<GuiaFluxoResponse>("/core/parametros/guia-fluxo/"),

  saveGuiaFluxo: (payload: { mensagem_boas_vindas: string; etapas: GuiaFluxoEtapa[] }) =>
    request<GuiaFluxoResponse>("/core/parametros/guia-fluxo/", {
      method: "PUT",
      body: JSON.stringify(payload),
    }),

  resetGuiaFluxo: () =>
    request<GuiaFluxoResponse>("/core/parametros/guia-fluxo/", {
      method: "DELETE",
    }),
};
