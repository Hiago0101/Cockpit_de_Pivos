import React, { useState, useEffect, useMemo } from "react";
import {
  api,
  type Farm,
  type Field,
  type PivotTalhao,
  type CropPlan,
  type CropPlanStatus,
  type Season,
  type Ciclo,
  type Crop,
  type Variedade,
  type Partner,
  type EffectivePlanningPermissions,
} from "@/services/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { SearchableFilterSelect } from "@/components/common/SearchableFilterSelect";
import { IndeterminateProgressBar, RefreshingOverlay } from "@/components/common/RefreshingOverlay";
import {
  IrrigationFilterSelect,
  computeIrrigationCounts,
  matchesIrrigationFilter,
} from "@/components/common/IrrigationFilterSelect";
import { CultureShapeModal } from "./CultureShapeModal";
import { PlanHistoryModal } from "./PlanHistoryModal";
import { PlanningPermissionsModal } from "./PlanningPermissionsModal";
import { KmlPreviewModal } from "@/components/common/KmlPreviewModal";
import { SincronizacaoModal } from "@/components/common/SincronizacaoModal";
import { toast } from "sonner";
import {
  CalendarDays,
  Calendar,
  Building2,
  Search,
  Plus,
  RefreshCw,
  CloudDownload,
  Scissors,
  Layers,
  MapPin,
  Sprout,
  Dna,
  CheckCircle2,
  Clock,
  Trash2,
  FilterX,
  Edit2,
  X,
  Check,
  Info,
  Sparkles,
  Grid3x3,
  Handshake,
  Loader2,
  AlertTriangle,
  History,
  ShieldCheck,
  Lock,
  Droplets,
  Sun,
} from "lucide-react";
import { usePermissions } from "@/hooks/usePermissions";
import {
  computeStatusVigencia,
  formatIsoDateBr,
  formatVigenciaResumo,
  getVigenciaBadgeConfig,
  isVigenteNaData,
  isVigenteNoPeriodo,
} from "@/lib/vigencia";

export function BatchPivotPlanningView() {
  const { isAdmin, canCreate, canEdit, canDelete, canSync } = usePermissions();
  const [myPlanningPerms, setMyPlanningPerms] = useState<EffectivePlanningPermissions | null>(null);
  const [permissionsModalOpen, setPermissionsModalOpen] = useState(false);

  // Catálogos principais
  const [farms, setFarms] = useState<Farm[]>([]);
  const [seasons, setSeasons] = useState<Season[]>([]);
  const [ciclos, setCiclos] = useState<Ciclo[]>([]);
  const [crops, setCrops] = useState<Crop[]>([]);
  const [variedades, setVariedades] = useState<Variedade[]>([]);
  const [partners, setPartners] = useState<Partner[]>([]);
  const [defaultCicloColheitaDias, setDefaultCicloColheitaDias] = useState<number>(120);

  // Filtros Padronizados (com multiselect) - safra inicia vazia sem auto-seleção
  const [safraFilters, setSafraFilters] = useState<string[]>([]);
  const [fazendaFilters, setFazendaFilters] = useState<string[]>([]);
  const [cicloFilters, setCicloFilters] = useState<string[]>([]);
  const [culturaFilters, setCulturaFilters] = useState<string[]>([]);
  const [statusFilters, setStatusFilters] = useState<string[]>([]);
  const [irrigationFilters, setIrrigationFilters] = useState<string[]>([]);
  const [searchTerm, setSearchTerm] = useState<string>("");

  // Dados carregados
  const [fields, setFields] = useState<Field[]>([]); // Talhões físicos
  const [pivotsTalhao, setPivotsTalhao] = useState<PivotTalhao[]>([]); // Subdivisões agronômicas
  const [plans, setPlans] = useState<CropPlan[]>([]); // Planos cadastrados na safra selecionada
  const [allHistoricalPlans, setAllHistoricalPlans] = useState<CropPlan[]>([]); // Todos os planos para detectar última cultura no talhão
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [isSyncModalOpen, setIsSyncModalOpen] = useState<boolean>(false);

  // Modal de Exclusão de Cultura
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [planToDelete, setPlanToDelete] = useState<CropPlan | null>(null);
  const [isDeletingPlan, setIsDeletingPlan] = useState(false);

  // Modal de Histórico / Timeline de Alterações do Planejamento
  const [historyPlan, setHistoryPlan] = useState<CropPlan | null>(null);

  // Modal de Edição Individual de Shape da Cultura
  const [cultureShapeModalOpen, setCultureShapeModalOpen] = useState(false);
  const [shapeEditMode, setShapeEditMode] = useState<"cycle" | "culture">("cycle");
  const [targetPlanForShape, setTargetPlanForShape] = useState<CropPlan | null>(null);
  const [targetFieldForShape, setTargetFieldForShape] = useState<Field | null>(null);
  const [targetPivoTalhaoForShape, setTargetPivoTalhaoForShape] = useState<PivotTalhao | null>(null);

  // Linha Inline de Cadastro / Edição de Cultura no Pivô
  const [activeAddingFieldId, setActiveAddingFieldId] = useState<string | null>(null);
  const [editingPlan, setEditingPlan] = useState<CropPlan | null>(null);
  const [formCicloId, setFormCicloId] = useState("");
  const [formPivoTalhaoId, setFormPivoTalhaoId] = useState("");
  const [formCulturaId, setFormCulturaId] = useState("");
  const [formVariedadeId, setFormVariedadeId] = useState("");
  const [formParceiroId, setFormParceiroId] = useState("");
  const [formAreaHa, setFormAreaHa] = useState("");
  const [formDataPlantio, setFormDataPlantio] = useState("");
  const [formDiasColheita, setFormDiasColheita] = useState("");
  const [formDiasOrigem, setFormDiasOrigem] = useState<string>("");
  const [formDataColheita, setFormDataColheita] = useState("");
  const [formStatus, setFormStatus] = useState<CropPlanStatus>("PLANEJADO");
  const [formSubmitting, setFormSubmitting] = useState(false);

  // Linhas Múltiplas de Cadastro de Cultura em Aberto por Pivô
  const [draftRowsByField, setDraftRowsByField] = useState<
    Record<
      string,
      {
        tempId: string;
        cicloId: string;
        culturaId: string;
        variedadeId: string;
        pivoTalhaoId: string;
        parceiroId: string;
        areaHa: string;
        dataPlantio: string;
        diasColheita: string;
        diasOrigem: string;
        dataColheita: string;
        status: CropPlanStatus;
      }[]
    >
  >({});

  // Modal de Pré-visualização KML do Talhão Físico
  const [kmlPreviewItem, setKmlPreviewItem] = useState<{
    title: string;
    kmlNome?: string | null | undefined;
    areaHa?: number | null | undefined;
    center?: [number, number] | null | undefined;
    geojsonGeometria?: any;
    fazendaNome?: string | null | undefined;
  } | null>(null);

  // Funções auxiliares de cálculo de dias e datas (ordem: Variedade -> Cultura -> Parâmetro do Sistema)
  const resolveDiasColheitaInfo = (culturaId?: string, variedadeId?: string): { dias: number; origem: string } => {
    if (variedadeId) {
      const varObj = variedades.find((v) => v.id === variedadeId);
      if (varObj?.dias_ciclo && varObj.dias_ciclo > 0) {
        return { dias: varObj.dias_ciclo, origem: "Variedade" };
      }
    }
    if (culturaId) {
      const cropObj = crops.find((c) => c.id === culturaId);
      if (cropObj?.dias_ciclo && cropObj.dias_ciclo > 0) {
        return { dias: cropObj.dias_ciclo, origem: "Cultura" };
      }
    }
    return { dias: defaultCicloColheitaDias || 120, origem: "Parâmetro" };
  };

  const addDaysToIsoDate = (dateIso: string, days: number): string => {
    if (!dateIso || isNaN(days)) return "";
    const parts = dateIso.split("-").map(Number);
    if (parts.length !== 3 || !parts[0] || !parts[1] || !parts[2]) return "";
    const dt = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
    dt.setUTCDate(dt.getUTCDate() + days);
    return dt.toISOString().split("T")[0] || "";
  };

  const diffDaysBetweenIsoDates = (startIso: string, endIso: string): number | null => {
    if (!startIso || !endIso) return null;
    const sParts = startIso.split("-").map(Number);
    const eParts = endIso.split("-").map(Number);
    if (sParts.length !== 3 || eParts.length !== 3 || !sParts[0] || !sParts[1] || !sParts[2] || !eParts[0] || !eParts[1] || !eParts[2]) {
      return null;
    }
    const sDate = Date.UTC(sParts[0], sParts[1] - 1, sParts[2]);
    const eDate = Date.UTC(eParts[0], eParts[1] - 1, eParts[2]);
    return Math.round((eDate - sDate) / 86400000);
  };

  // Carrega catálogos iniciais
  useEffect(() => {
    async function loadCatalogs() {
      try {
        const [farmsData, seasonsData, ciclosData, cropsData, variedadesData, partnersData, parametrosData] =
          await Promise.all([
            api.getFarms(),
            api.getSeasons({ ativa: true }),
            api.getCiclos({ ativo: true }),
            api.getCrops(),
            api.getVariedades({ ativo: true }),
            api.getPartners({ ativo: true }),
            api.getParametros().catch(() => []),
          ]);

        setFarms(farmsData);
        setSeasons(seasonsData);
        setCiclos(ciclosData);
        setCrops(cropsData);
        setVariedades(variedadesData);
        setPartners(partnersData);

        const paramCiclo = parametrosData.find((p) => p.chave === "dias_ciclo_colheita_padrao");
        if (paramCiclo && Number(paramCiclo.valor) > 0) {
          setDefaultCicloColheitaDias(Number(paramCiclo.valor));
        }

        // A safra inicial deve vir vazia: não seleciona automaticamente
        setSafraFilters([]);
      } catch (err: any) {
        toast.error("Erro ao carregar dados de apoio para planejamento.");
      }
    }
    loadCatalogs();
    loadMyPlanningPermissions();
  }, []);

  const loadMyPlanningPermissions = async () => {
    try {
      const perms = await api.getMyPlanningPermissions();
      setMyPlanningPerms(perms);
    } catch {
      setMyPlanningPerms(null);
    }
  };

  // Carrega todos os talhões físicos e planejamentos conforme filtros
  const loadPlanningData = async (silent = false) => {
    if (safraFilters.length === 0) {
      setFields([]);
      setPivotsTalhao([]);
      setPlans([]);
      setAllHistoricalPlans([]);
      setIsLoading(false);
      setIsRefreshing(false);
      return;
    }

    if (silent) {
      setIsRefreshing(true);
    } else {
      setIsLoading(true);
    }
    try {
      const [fieldsData, pivosTalhaoData, plansData, allPlansData] = await Promise.all([
        api.getFields(),
        api.getPivotsTalhao(),
        api.getPlans({
          safra: safraFilters.join(","),
          page_size: 1000,
        }),
        api.getPlans({
          page_size: 2000,
        }).catch(() => ({ results: [] as CropPlan[] })),
      ]);

      setFields(fieldsData);
      setPivotsTalhao(pivosTalhaoData);
      setPlans(plansData.results || []);
      setAllHistoricalPlans(allPlansData.results || []);
    } catch (err: any) {
      toast.error("Erro ao carregar talhões e planejamentos.");
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  };

  useEffect(() => {
    loadPlanningData();
  }, [safraFilters]);

  // Opções para os Filtros Padronizados SearchableFilterSelect (exibindo opções que possuem planejamento)
  const plannedFilterSets = useMemo(() => {
    const farmIds = new Set<string>();
    const seasonIds = new Set<string>();
    const cicloIds = new Set<string>();
    const cropIds = new Set<string>();
    for (const p of plans) {
      if (p.fazenda) farmIds.add(String(p.fazenda));
      if (p.safra) seasonIds.add(String(p.safra));
      if (p.ciclo) cicloIds.add(String(p.ciclo));
      if (p.cultura) cropIds.add(String(p.cultura));
    }
    return { farmIds, seasonIds, cicloIds, cropIds };
  }, [plans]);

  const seasonOptions = useMemo(
    () => seasons.map((s) => ({ id: s.id, label: s.nome })),
    [seasons]
  );
  const farmOptions = useMemo(() => {
    const fieldFarmIds = new Set(fields.map((fld) => String(fld.fazenda)).filter(Boolean));
    return farms
      .filter(
        (f) =>
          fieldFarmIds.size === 0 ||
          fieldFarmIds.has(String(f.id)) ||
          plannedFilterSets.farmIds.has(String(f.id))
      )
      .map((f) => ({ id: f.id, label: f.nome }));
  }, [farms, fields, plannedFilterSets.farmIds]);
  const cicloOptions = useMemo(
    () =>
      ciclos
        .filter((c) => plannedFilterSets.cicloIds.size === 0 || plannedFilterSets.cicloIds.has(String(c.id)))
        .map((c) => ({ id: c.id, label: c.descricao })),
    [ciclos, plannedFilterSets.cicloIds]
  );
  const cropOptions = useMemo(
    () =>
      crops
        .filter((c) => plannedFilterSets.cropIds.size === 0 || plannedFilterSets.cropIds.has(String(c.id)))
        .map((c) => ({ id: c.id, label: c.descricao })),
    [crops, plannedFilterSets.cropIds]
  );
  const statusOptions = useMemo(
    () => [
      { id: "RASCUNHO", label: "Rascunho" },
      { id: "PLANEJADO", label: "Planejado" },
      { id: "FINALIZADO", label: "Plantado" },
      { id: "COLHIDO", label: "Colhido" },
      { id: "CANCELADO", label: "Cancelado" },
    ],
    []
  );

  // Helpers de permissão granular da tela de Planejamento (soma/interseção com o grupo padrão)
  const allowedCreateStatuses = useMemo<CropPlanStatus[]>(() => {
    const defaultCreate: CropPlanStatus[] = ["RASCUNHO", "PLANEJADO", "FINALIZADO", "COLHIDO"];
    if (isAdmin || !myPlanningPerms || !myPlanningPerms.ativo) {
      return defaultCreate;
    }
    return myPlanningPerms.pode_incluir_status as CropPlanStatus[];
  }, [isAdmin, myPlanningPerms]);

  const canCreateAnyPlan = canCreate("planejamento") && allowedCreateStatuses.length > 0;

  const canEditPlanInStatus = (st: string): boolean => {
    if (!canEdit("planejamento")) return false;
    if (isAdmin || !myPlanningPerms || !myPlanningPerms.ativo) return true;
    return Boolean(myPlanningPerms.alteracao_por_status?.[st]?.pode_alterar);
  };

  const canEditPlanField = (st: string | undefined, campo: string): boolean => {
    if (!st) return true;
    if (isAdmin || !myPlanningPerms || !myPlanningPerms.ativo) return true;
    const rule = myPlanningPerms.alteracao_por_status?.[st];
    if (!rule || !rule.pode_alterar) return false;
    return rule.todos_campos || rule.campos.includes(campo);
  };

  const getEditableTargetStatuses = (currentStatus: string) => {
    if (isAdmin || !myPlanningPerms || !myPlanningPerms.ativo) {
      return statusOptions.filter((s) => s.id !== "CANCELADO" || s.id === currentStatus);
    }
    const rule = myPlanningPerms.alteracao_por_status?.[currentStatus];
    if (!rule || !rule.pode_alterar || (!rule.todos_campos && !rule.campos.includes("status"))) {
      return statusOptions.filter((s) => s.id === currentStatus);
    }
    if (rule.status_destino && rule.status_destino.length > 0) {
      const allowedSet = new Set([currentStatus, ...rule.status_destino]);
      return statusOptions.filter((s) => allowedSet.has(s.id));
    }
    return statusOptions;
  };

  const canDeletePlanInStatus = (st: string): boolean => {
    if (!canDelete("planejamento")) return false;
    if (isAdmin || !myPlanningPerms || !myPlanningPerms.ativo) return true;
    return myPlanningPerms.pode_excluir_status.includes(st);
  };

  // Opções completas para os formulários de adição/edição de cultura
  const allCicloOptions = useMemo(
    () => ciclos.map((c) => ({ id: c.id, label: c.descricao })),
    [ciclos]
  );
  const allCropOptions = useMemo(
    () => crops.map((c) => ({ id: c.id, label: c.descricao })),
    [crops]
  );
  const allPartnerOptions = useMemo(
    () => partners.map((p) => ({ id: p.id, label: p.nome })),
    [partners]
  );

  // Filtra planos conforme filtros ativos
  const filteredPlans = useMemo(() => {
    const fieldById = new Map(fields.map((f) => [f.id, f]));
    const ptById = new Map(pivotsTalhao.map((pt) => [pt.id, pt]));
    return plans.filter((p) => {
      if (safraFilters.length > 0 && p.safra && !safraFilters.includes(p.safra)) {
        return false;
      }
      if (fazendaFilters.length > 0 && p.fazenda && !fazendaFilters.includes(p.fazenda)) {
        return false;
      }
      if (cicloFilters.length > 0 && p.ciclo && !cicloFilters.includes(p.ciclo)) {
        return false;
      }
      if (culturaFilters.length > 0 && p.cultura && !culturaFilters.includes(p.cultura)) {
        return false;
      }
      if (statusFilters.length > 0 && !statusFilters.includes(p.status)) {
        return false;
      }
      if (irrigationFilters.length > 0) {
        const pt = p.pivo_talhao ? ptById.get(p.pivo_talhao) : undefined;
        const fieldId = p.talhao || pt?.pivo_fisico || "";
        const fl = fieldId ? fieldById.get(fieldId) : undefined;
        const cond = pt?.condicao_irrigacao || fl?.condicao_irrigacao || "";
        const tipo = pt?.condicao_irrigacao
          ? pt.tipo_irrigacao || ""
          : fl?.tipo_irrigacao || "";
        if (!matchesIrrigationFilter(irrigationFilters, cond, tipo)) {
          return false;
        }
      }
      return true;
    });
  }, [plans, safraFilters, fazendaFilters, cicloFilters, culturaFilters, statusFilters, irrigationFilters, fields, pivotsTalhao]);

  // Agrupa planos filtrados por talhão físico
  const plansByField = useMemo(() => {
    const map = new Map<string, CropPlan[]>();
    const normalizePivotNum = (code: string) => {
      const clean = (code || "").trim().toUpperCase();
      const m = clean.match(/^(?:PIVO|PIVÔ|PV|P)\s*[-_]?\s*0*([1-9]\d*)$/);
      return m?.[1] ? `PIVO ${parseInt(m[1], 10)}` : clean;
    };

    filteredPlans.forEach((p) => {
      let fieldId = p.talhao;
      if (!fieldId && p.pivo_talhao) {
        const pt = pivotsTalhao.find((item) => item.id === p.pivo_talhao);
        if (pt?.pivo_fisico) {
          fieldId = pt.pivo_fisico;
        }
      }
      if (!fieldId && p.fazenda && (p.codigo_talhao_externo || p.pivo_codigo)) {
        const targetNorm = normalizePivotNum(p.codigo_talhao_externo || p.pivo_codigo || "");
        const matchedField = fields.find(
          (f) => f.fazenda === p.fazenda && normalizePivotNum(f.codigo) === targetNorm
        );
        if (matchedField) {
          fieldId = matchedField.id;
        }
      }

      if (fieldId) {
        const list = map.get(fieldId) || [];
        list.push(p);
        map.set(fieldId, list);
      }
    });
    return map;
  }, [filteredPlans, pivotsTalhao, fields]);

  // Identifica todos os planejamentos da safra selecionada por talhão físico (sem filtros secundários de ciclo/cultura)
  const rawSafraPlansByField = useMemo(() => {
    const map = new Map<string, CropPlan[]>();
    const normalizePivotNum = (code: string) => {
      const clean = (code || "").trim().toUpperCase();
      const m = clean.match(/^(?:PIVO|PIVÔ|PV|P)\s*[-_]?\s*0*([1-9]\d*)$/);
      return m?.[1] ? `PIVO ${parseInt(m[1], 10)}` : clean;
    };

    plans.forEach((p) => {
      let fieldId = p.talhao;
      if (!fieldId && p.pivo_talhao) {
        const pt = pivotsTalhao.find((item) => item.id === p.pivo_talhao);
        if (pt?.pivo_fisico) {
          fieldId = pt.pivo_fisico;
        }
      }
      if (!fieldId && p.fazenda && (p.codigo_talhao_externo || p.pivo_codigo)) {
        const targetNorm = normalizePivotNum(p.codigo_talhao_externo || p.pivo_codigo || "");
        const matchedField = fields.find(
          (f) => f.fazenda === p.fazenda && normalizePivotNum(f.codigo) === targetNorm
        );
        if (matchedField) {
          fieldId = matchedField.id;
        }
      }

      if (fieldId) {
        const list = map.get(fieldId) || [];
        list.push(p);
        map.set(fieldId, list);
      }
    });
    return map;
  }, [plans, pivotsTalhao, fields]);

  // Identifica a última cultura de safras anteriores por talhão físico (maior data prevista de colheita)
  const lastPreviousPlanByField = useMemo(() => {
    const map = new Map<string, CropPlan>();
    const normalizePivotNum = (code: string) => {
      const clean = (code || "").trim().toUpperCase();
      const m = clean.match(/^(?:PIVO|PIVÔ|PV|P)\s*[-_]?\s*0*([1-9]\d*)$/);
      return m?.[1] ? `PIVO ${parseInt(m[1], 10)}` : clean;
    };

    allHistoricalPlans.forEach((p) => {
      if (p.status === "CANCELADO") return;
      // Ignora planejamentos que já pertencem à safra atualmente selecionada
      if (safraFilters.length > 0 && p.safra && safraFilters.includes(p.safra)) return;
      const harvestDate = (p.data_colheita_prevista || p.data_colheita_real || "").slice(0, 10);
      if (!harvestDate) return;

      let fieldId = p.talhao;
      if (!fieldId && p.pivo_talhao) {
        const pt = pivotsTalhao.find((item) => item.id === p.pivo_talhao);
        if (pt?.pivo_fisico) {
          fieldId = pt.pivo_fisico;
        }
      }
      if (!fieldId && p.fazenda && (p.codigo_talhao_externo || p.pivo_codigo)) {
        const targetNorm = normalizePivotNum(p.codigo_talhao_externo || p.pivo_codigo || "");
        const matchedField = fields.find(
          (f) => f.fazenda === p.fazenda && normalizePivotNum(f.codigo) === targetNorm
        );
        if (matchedField) {
          fieldId = matchedField.id;
        }
      }

      if (fieldId) {
        const currentBest = map.get(fieldId);
        const currentBestDate = (
          currentBest?.data_colheita_prevista ||
          currentBest?.data_colheita_real ||
          ""
        ).slice(0, 10);
        if (!currentBest || harvestDate > currentBestDate) {
          map.set(fieldId, p);
        }
      }
    });
    return map;
  }, [allHistoricalPlans, safraFilters, pivotsTalhao, fields]);

  // Período consolidado das safras selecionadas (para filtrar talhões vigentes na safra)
  const selectedSafraPeriod = useMemo(() => {
    const selected = seasons.filter((s) => safraFilters.includes(s.id));
    const starts = selected.map((s) => s.data_inicio).filter((d): d is string => Boolean(d)).sort();
    const ends = selected.map((s) => s.data_fim).filter((d): d is string => Boolean(d)).sort();
    return {
      inicio: starts[0] || null,
      fim: ends[ends.length - 1] || null,
    };
  }, [seasons, safraFilters]);

  // Contagens por irrigação nos talhões físicos elegíveis (antes do filtro de irrigação)
  const irrigationCounts = useMemo(() => {
    const base = fields.filter((f) => {
      const hasPlansInSafra = rawSafraPlansByField.has(f.id);
      if (!hasPlansInSafra) {
        if (selectedSafraPeriod.inicio || selectedSafraPeriod.fim) {
          if (!isVigenteNoPeriodo(f, selectedSafraPeriod.inicio, selectedSafraPeriod.fim)) {
            return false;
          }
        } else if (computeStatusVigencia(f) === "ENCERRADO") {
          return false;
        }
      }
      if (fazendaFilters.length > 0 && !fazendaFilters.includes(f.fazenda)) {
        return false;
      }
      return true;
    });
    return computeIrrigationCounts(base, (f) => ({
      condicao: f.condicao_irrigacao,
      tipo: f.tipo_irrigacao,
    }));
  }, [fields, fazendaFilters, rawSafraPlansByField, selectedSafraPeriod]);

  // Filtra talhões físicos por vigência na safra, fazenda selecionada, irrigação e termo de busca, ordenando por FAZENDA
  const filteredFields = useMemo(() => {
    const list = fields.filter((f) => {
      const hasPlansInSafra = rawSafraPlansByField.has(f.id);
      // Exibe talhões vigentes no período da safra selecionada (e preserva qualquer talhão que já possua planejamento na safra)
      if (!hasPlansInSafra) {
        if (selectedSafraPeriod.inicio || selectedSafraPeriod.fim) {
          if (!isVigenteNoPeriodo(f, selectedSafraPeriod.inicio, selectedSafraPeriod.fim)) {
            return false;
          }
        } else if (computeStatusVigencia(f) === "ENCERRADO") {
          return false;
        }
      }
      if (fazendaFilters.length > 0 && !fazendaFilters.includes(f.fazenda)) {
        return false;
      }
      if (irrigationFilters.length > 0) {
        const selfMatches = matchesIrrigationFilter(
          irrigationFilters,
          f.condicao_irrigacao,
          f.tipo_irrigacao
        );
        if (!selfMatches && !plansByField.has(f.id)) {
          return false;
        }
      }
      if (searchTerm.trim()) {
        const term = searchTerm.toLowerCase();
        const matchCode = f.codigo.toLowerCase().includes(term);
        const matchName = f.nome && f.nome.toLowerCase().includes(term);
        if (!matchCode && !matchName) return false;
      }
      if (statusFilters.length > 0 && !plansByField.has(f.id)) {
        return false;
      }
      return true;
    });

    return list.sort((a, b) => {
      const farmA = (farms.find((f) => f.id === a.fazenda)?.nome || a.fazenda_nome || "").toLowerCase();
      const farmB = (farms.find((f) => f.id === b.fazenda)?.nome || b.fazenda_nome || "").toLowerCase();
      const farmComp = farmA.localeCompare(farmB, "pt-BR");
      if (farmComp !== 0) return farmComp;
      return a.codigo.localeCompare(b.codigo, undefined, { numeric: true, sensitivity: "base" });
    });
  }, [fields, fazendaFilters, irrigationFilters, searchTerm, farms, statusFilters, plansByField, rawSafraPlansByField, selectedSafraPeriod]);

  // KPIs
  const totalPhysicalAreaHa = filteredFields.reduce(
    (acc, f) => acc + (Number(f.area_ha) || 0),
    0
  );
  const fieldsWithPlanCount = filteredFields.filter((f) =>
    plansByField.has(f.id)
  ).length;
  const totalPlannedAreaHa = filteredPlans.reduce(
    (acc, p) => acc + (Number(p.area_planejada_ha) || 0),
    0
  );

  const hasActiveFilters =
    fazendaFilters.length > 0 ||
    cicloFilters.length > 0 ||
    culturaFilters.length > 0 ||
    statusFilters.length > 0 ||
    irrigationFilters.length > 0 ||
    searchTerm.trim().length > 0;

  const handleClearFilters = () => {
    setFazendaFilters([]);
    setCicloFilters([]);
    setCulturaFilters([]);
    setStatusFilters([]);
    setIrrigationFilters([]);
    setSearchTerm("");
  };

  // Abre Linha Inline de Cadastro / Edição de Cultura no Pivô
  const handleOpenInlineAdd = (field: Field, planToEdit?: CropPlan) => {
    setActiveAddingFieldId(field.id);
    setEditingPlan(planToEdit || null);

    if (planToEdit) {
      const plantio = planToEdit.data_plantio || "";
      const colheita = planToEdit.data_colheita_prevista || "";
      setFormCicloId(planToEdit.ciclo || "");
      setFormPivoTalhaoId(planToEdit.pivo_talhao || "");
      setFormCulturaId(planToEdit.cultura || "");
      setFormVariedadeId(planToEdit.variedade || "");
      setFormParceiroId(planToEdit.parceiro || "");
      setFormAreaHa(String(planToEdit.area_planejada_ha || ""));
      setFormDataPlantio(plantio);
      setFormDataColheita(colheita);
      const diff = diffDaysBetweenIsoDates(plantio, colheita);
      if (diff !== null && diff >= 0) {
        setFormDiasColheita(String(diff));
        const resolved = resolveDiasColheitaInfo(planToEdit.cultura || "", planToEdit.variedade || "");
        setFormDiasOrigem(diff === resolved.dias ? resolved.origem : "Manual");
      } else {
        const resolved = resolveDiasColheitaInfo(planToEdit.cultura || "", planToEdit.variedade || "");
        setFormDiasColheita(String(resolved.dias));
        setFormDiasOrigem(resolved.origem);
      }
      setFormStatus((planToEdit.status as CropPlanStatus) || "PLANEJADO");
    } else {
      setFormCicloId(ciclos[0]?.id || "");
      setFormCulturaId("");
      setFormVariedadeId("");
      setFormParceiroId("");
      setFormStatus("PLANEJADO");

      const usedPtIds = new Set(
        (plansByField.get(field.id) || []).map((p) => p.pivo_talhao).filter(Boolean)
      );
      const availablePts = pivotsTalhao.filter(
        (pt) => pt.pivo_fisico === field.id && !usedPtIds.has(pt.id)
      );
      const nextPt = availablePts[0] || null;
      setFormPivoTalhaoId(nextPt ? nextPt.id : "");
      if (nextPt?.area_ha) {
        setFormAreaHa(String(nextPt.area_ha));
      } else {
        setFormAreaHa(String(field.area_ha || ""));
      }

      setFormDataPlantio("");
      setFormDiasColheita("");
      setFormDiasOrigem("");
      setFormDataColheita("");
    }
  };

  // Salva cultura preenchida na linha inline
  const handleSaveInlineCrop = async (field: Field) => {
    const currentSafraId = safraFilters[0] || seasons[0]?.id;
    if (!currentSafraId) {
      toast.error("Selecione a safra agrícola nos filtros superiores.");
      return;
    }
    if (!formCicloId) {
      toast.error("Selecione o ciclo de produção.");
      return;
    }
    if (!formCulturaId) {
      toast.error("Selecione a cultura agrícola.");
      return;
    }
    if (!formAreaHa || Number(formAreaHa) <= 0) {
      toast.error("Informe uma área planejada válida maior que zero.");
      return;
    }

    const normalizedPtId = formPivoTalhaoId || null;
    const matchedInlinePt = normalizedPtId
      ? pivotsTalhao.find((pt) => pt.id === normalizedPtId)
      : null;

    if (!editingPlan && !matchedInlinePt) {
      toast.error("Selecione o talhão vinculado (cadastro de Talhão) para salvar o planejamento.");
      return;
    }
    if (editingPlan && canEditPlanField(editingPlan.status, "pivo_talhao") && !matchedInlinePt) {
      toast.error("Selecione o talhão vinculado (cadastro de Talhão) para salvar o planejamento.");
      return;
    }

    // Validação preventiva de vigência na data de plantio (também aplicada no backend)
    if (formDataPlantio && formStatus !== "CANCELADO") {
      if (!isVigenteNaData(field, formDataPlantio)) {
        toast.error(
          `O talhão físico "${field.codigo}" não está vigente em ${formatIsoDateBr(formDataPlantio)} (${formatVigenciaResumo(field)}).`
        );
        return;
      }
      if (matchedInlinePt && !isVigenteNaData(matchedInlinePt, formDataPlantio)) {
        toast.error(
          `O talhão "${matchedInlinePt.codigo}" não está vigente em ${formatIsoDateBr(formDataPlantio)} (${formatVigenciaResumo(matchedInlinePt)}).`
        );
        return;
      }
    }

    setFormSubmitting(true);
    try {
      const partnerObj = partners.find((p) => p.id === formParceiroId);
      if (editingPlan) {
        const updatePayload: Partial<CropPlan> = {
          ciclo: formCicloId,
          cultura: formCulturaId,
          variedade: formVariedadeId || null,
          parceiro: formParceiroId || null,
          parceiro_nome: partnerObj?.nome || null,
          parceiro_logo: partnerObj?.logo || null,
          area_planejada_ha: Number(formAreaHa),
          data_plantio: formDataPlantio,
          data_colheita_prevista: formDataColheita,
          status: formStatus,
          permite_sobreposicao: true,
          justificativa_sobreposicao: "Subdivisão agronômica / múltiplas culturas no mesmo ciclo do talhão",
        };
        if (matchedInlinePt) {
          updatePayload.pivo_talhao = matchedInlinePt.id;
        }
        await api.updatePlan(editingPlan.id, updatePayload);
        toast.success("Linha de planejamento atualizada com sucesso!");
      } else {
        await api.createPlan({
          safra: currentSafraId,
          ciclo: formCicloId,
          fazenda: field.fazenda,
          talhao: field.id,
          pivo_talhao: matchedInlinePt!.id,
          cultura: formCulturaId,
          variedade: formVariedadeId || null,
          parceiro: formParceiroId || null,
          parceiro_nome: partnerObj?.nome || null,
          parceiro_logo: partnerObj?.logo || null,
          area_planejada_ha: Number(formAreaHa),
          data_plantio: formDataPlantio,
          data_colheita_prevista: formDataColheita,
          status: formStatus,
          permite_sobreposicao: true,
          justificativa_sobreposicao: "Subdivisão agronômica / múltiplas culturas no mesmo ciclo do talhão",
        });

        toast.success(`Cultura adicionada com sucesso ao talhão ${matchedInlinePt!.codigo}!`);
      }

      setActiveAddingFieldId(null);
      setEditingPlan(null);
      loadPlanningData(true);
    } catch (err: any) {
      toast.error(err?.message || "Erro ao salvar cultura no talhão.");
    } finally {
      setFormSubmitting(false);
    }
  };

  // Adiciona nova linha de cultura em rascunho (permite clicar várias vezes para adicionar N linhas)
  const handleAddDraftRow = (field: Field, preferredCicloId?: string) => {
    if (!canCreateAnyPlan) {
      toast.error("Seu perfil não possui permissão para incluir planejamentos em nenhum status.");
      return;
    }
    const defaultStatus: CropPlanStatus = allowedCreateStatuses.includes("PLANEJADO")
      ? "PLANEJADO"
      : allowedCreateStatuses[0] || "PLANEJADO";
    const eligiblePts = pivotsTalhao.filter((pt) => {
      if (pt.fazenda !== field.fazenda || pt.pivo_fisico !== field.id) return false;
      if (selectedSafraPeriod.inicio || selectedSafraPeriod.fim) {
        return isVigenteNoPeriodo(pt, selectedSafraPeriod.inicio, selectedSafraPeriod.fim);
      }
      return computeStatusVigencia(pt) !== "ENCERRADO";
    });
    const autoPt = eligiblePts.length === 1 ? eligiblePts[0]! : null;
    const newDraft = {
      tempId: `draft-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
      cicloId: preferredCicloId || "",
      culturaId: "",
      variedadeId: "",
      pivoTalhaoId: autoPt ? autoPt.id : "",
      parceiroId: "",
      areaHa: autoPt?.area_ha ? String(autoPt.area_ha) : "",
      dataPlantio: "",
      diasColheita: "",
      diasOrigem: "",
      dataColheita: "",
      status: defaultStatus,
    };

    setDraftRowsByField((prev) => ({
      ...prev,
      [field.id]: [...(prev[field.id] || []), newDraft],
    }));
  };

  const handleUpdateDraftRow = (
    fieldId: string,
    tempId: string,
    key: string,
    value: string
  ) => {
    setDraftRowsByField((prev) => {
      const rows = prev[fieldId] || [];
      const updated = rows.map((r) => {
        if (r.tempId !== tempId) return r;
        const next: any = { ...r, [key]: value };

        // Se alterou o talhão vinculado, auto-preenche a área cadastrada do talhão lógico
        if (key === "pivoTalhaoId") {
          if (!value) {
            next.areaHa = "";
          } else {
            const pt = pivotsTalhao.find((item) => item.id === value);
            if (pt?.area_ha) {
              next.areaHa = String(pt.area_ha);
            }
          }
        }

        if (key === "culturaId") {
          next.variedadeId = "";
          if (value) {
            const info = resolveDiasColheitaInfo(value, "");
            next.diasColheita = String(info.dias);
            next.diasOrigem = info.origem;
            if (next.dataPlantio) {
              next.dataColheita = addDaysToIsoDate(next.dataPlantio, info.dias);
            }
          } else {
            next.diasColheita = "";
            next.diasOrigem = "";
          }
        }

        if (key === "variedadeId") {
          const info = resolveDiasColheitaInfo(next.culturaId, value);
          next.diasColheita = String(info.dias);
          next.diasOrigem = info.origem;
          if (next.dataPlantio) {
            next.dataColheita = addDaysToIsoDate(next.dataPlantio, info.dias);
          }
        }

        if (key === "dataPlantio") {
          if (value) {
            let currentDias = parseInt(next.diasColheita, 10);
            if (isNaN(currentDias) || currentDias <= 0) {
              const info = resolveDiasColheitaInfo(next.culturaId, next.variedadeId);
              currentDias = info.dias;
              next.diasColheita = String(info.dias);
              next.diasOrigem = info.origem;
            }
            next.dataColheita = addDaysToIsoDate(value, currentDias);
          } else {
            next.dataColheita = "";
          }
        }

        if (key === "diasColheita") {
          const parsed = parseInt(value, 10);
          next.diasOrigem = "Manual";
          if (!isNaN(parsed) && parsed >= 0 && next.dataPlantio) {
            next.dataColheita = addDaysToIsoDate(next.dataPlantio, parsed);
          }
        }

        if (key === "dataColheita") {
          if (value && next.dataPlantio) {
            const diff = diffDaysBetweenIsoDates(next.dataPlantio, value);
            if (diff !== null) {
              next.diasColheita = String(diff);
              next.diasOrigem = "Manual";
            }
          }
        }

        return next;
      });
      return { ...prev, [fieldId]: updated };
    });
  };

  const handleRemoveDraftRow = (fieldId: string, tempId: string) => {
    setDraftRowsByField((prev) => {
      const rows = (prev[fieldId] || []).filter((r) => r.tempId !== tempId);
      if (rows.length === 0) {
        const next = { ...prev };
        delete next[fieldId];
        return next;
      }
      return { ...prev, [fieldId]: rows };
    });
  };

  const handleClearDraftsForField = (fieldId: string) => {
    setDraftRowsByField((prev) => {
      const next = { ...prev };
      delete next[fieldId];
      return next;
    });
  };

  const handleSaveAllDraftsForField = async (field: Field) => {
    if (formSubmitting) return;
    const drafts = draftRowsByField[field.id] || [];
    if (!drafts.length) return;

    const currentSafraId = safraFilters[0] || seasons[0]?.id;
    if (!currentSafraId) {
      toast.error("Selecione a safra agrícola nos filtros superiores.");
      return;
    }

    for (let i = 0; i < drafts.length; i++) {
      const d = drafts[i]!;
      const ptDraft = d.pivoTalhaoId
        ? pivotsTalhao.find((pt) => pt.id === d.pivoTalhaoId && String(pt.fazenda) === String(field.fazenda))
        : null;
      if (!ptDraft) {
        toast.error(`Selecione um talhão cadastrado (Talhão Lógico) na linha ${i + 1}.`);
        return;
      }
      if (!d.cicloId) {
        toast.error(`Selecione o ciclo na linha ${i + 1}.`);
        return;
      }
      if (!d.culturaId) {
        toast.error(`Selecione a cultura na linha ${i + 1}.`);
        return;
      }
      if (!d.areaHa || Number(d.areaHa) <= 0) {
        toast.error(`Informe uma área válida na linha ${i + 1}.`);
        return;
      }
      if (!d.dataPlantio || !d.dataColheita) {
        toast.error(`Informe as datas de plantio e colheita na linha ${i + 1}.`);
        return;
      }
      if (d.dataColheita < d.dataPlantio) {
        toast.error(`A data de colheita não pode ser anterior ao plantio na linha ${i + 1}.`);
        return;
      }
      if (d.status !== "CANCELADO") {
        if (!isVigenteNaData(field, d.dataPlantio)) {
          toast.error(
            `Linha ${i + 1}: o talhão físico "${field.codigo}" não está vigente na data de plantio ${formatIsoDateBr(d.dataPlantio)} (${formatVigenciaResumo(field)}).`
          );
          return;
        }
        if (!isVigenteNaData(ptDraft, d.dataPlantio)) {
          toast.error(
            `Linha ${i + 1}: o talhão "${ptDraft.codigo}" não está vigente na data de plantio ${formatIsoDateBr(d.dataPlantio)} (${formatVigenciaResumo(ptDraft)}).`
          );
          return;
        }
      }
    }

    setFormSubmitting(true);
    const savedTempIds = new Set<string>();
    try {
      for (let i = 0; i < drafts.length; i++) {
        const d = drafts[i]!;
        const matchedPt = d.pivoTalhaoId
          ? pivotsTalhao.find((pt) => pt.id === d.pivoTalhaoId && String(pt.fazenda) === String(field.fazenda))
          : null;
        const targetPtId = matchedPt ? matchedPt.id : null;
        const partnerObj = partners.find((p) => p.id === d.parceiroId);

        await api.createPlan({
          safra: currentSafraId,
          ciclo: d.cicloId,
          fazenda: field.fazenda,
          talhao: field.id,
          pivo_talhao: targetPtId,
          cultura: d.culturaId,
          variedade: d.variedadeId || null,
          parceiro: d.parceiroId || null,
          parceiro_nome: partnerObj?.nome || null,
          parceiro_logo: partnerObj?.logo || null,
          area_planejada_ha: Number(d.areaHa),
          data_plantio: d.dataPlantio,
          data_colheita_prevista: d.dataColheita,
          status: d.status || "PLANEJADO",
          permite_sobreposicao: true,
          justificativa_sobreposicao: "Subdivisão agronômica / múltiplas culturas no mesmo ciclo do talhão",
        });

        // Marca esta linha como já salva para nunca ser duplicada caso uma linha seguinte dê erro
        savedTempIds.add(d.tempId);
      }

      toast.success(`${savedTempIds.size} cultura(s) adicionada(s) com sucesso ao talhão ${field.codigo}!`);
      handleClearDraftsForField(field.id);
      loadPlanningData(true);
    } catch (err: any) {
      if (savedTempIds.size > 0) {
        setDraftRowsByField((prev) => {
          const remaining = (prev[field.id] || []).filter((r) => !savedTempIds.has(r.tempId));
          if (remaining.length === 0) {
            const next = { ...prev };
            delete next[field.id];
            return next;
          }
          return { ...prev, [field.id]: remaining };
        });
        loadPlanningData(true);
      }
      toast.error(err?.message || "Erro ao salvar culturas no talhão.");
    } finally {
      setFormSubmitting(false);
    }
  };

  // Abre Modal de Edição de Shape no Mapa para uma Cultura Específica ou para o Ciclo todo
  const handleOpenCultureShape = (
    plan: CropPlan,
    field: Field,
    mode: "cycle" | "culture" = "culture"
  ) => {
    const pt = pivotsTalhao.find((item) => item.id === plan.pivo_talhao) || null;
    setTargetPlanForShape(plan);
    setTargetFieldForShape(field);
    setTargetPivoTalhaoForShape(pt);
    setShapeEditMode(mode);
    setCultureShapeModalOpen(true);
  };

  // Abre Modal Bonito de Confirmação de Exclusão de Cultura
  const handleRequestDeletePlan = (plan: CropPlan) => {
    setPlanToDelete(plan);
    setDeleteModalOpen(true);
  };

  const handleConfirmDeletePlan = async () => {
    if (!planToDelete) return;
    setIsDeletingPlan(true);
    try {
      await api.deletePlan(planToDelete.id);

      toast.success("Cultura removida do planejamento com sucesso.");
      setDeleteModalOpen(false);
      setPlanToDelete(null);
      loadPlanningData(true);
    } catch (err: any) {
      toast.error(err?.message || "Erro ao remover cultura.");
    } finally {
      setIsDeletingPlan(false);
    }
  };

  const formatDateBR = (dateStr?: string | null) => {
    if (!dateStr) return "—";
    const parts = dateStr.slice(0, 10).split("-");
    if (parts.length === 3) return `${parts[2]}/${parts[1]}/${parts[0]}`;
    return dateStr;
  };

  return (
    <div className="space-y-6 w-full">
      {/* Cabeçalho */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <div className="grid size-11 place-items-center rounded-xl bg-primary/10 border border-primary/20 text-primary shadow-xs">
            <CalendarDays className="size-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
                Planejamento por Talhão Físico
              </h1>
            </div>
            <p className="mt-1 text-xs sm:text-sm text-muted-foreground">
              Cadastre culturas diretamente em linha por talhão físico. Edite o shape de cada cultura no mapa com rapidez.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {isAdmin && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => setPermissionsModalOpen(true)}
              className="h-9 gap-1.5 text-xs font-semibold cursor-pointer border-border text-foreground hover:bg-muted shadow-xs"
              title="Configurar permissões por status e por campo na tela de Planejamento"
            >
              <ShieldCheck className={`size-3.5 ${myPlanningPerms?.ativo ? "text-emerald-600 dark:text-emerald-400" : "text-primary"}`} />
              <span className="hidden sm:inline">Permissões</span>
              {myPlanningPerms?.ativo && (
                <span className="size-1.5 rounded-full bg-emerald-500" title="Controle por status ativo" />
              )}
            </Button>
          )}
          {canSync("planejamento") && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => setIsSyncModalOpen(true)}
              className="h-9 gap-1.5 text-xs font-semibold cursor-pointer border-primary/30 text-primary hover:bg-primary/10 shadow-xs"
              title="Sincronizar planejamento via API externa"
            >
              <CloudDownload className="size-3.5" />
              <span className="hidden sm:inline">Sincronização</span>
            </Button>
          )}
          <Button
            variant="outline"
            size="sm"
            onClick={() => loadPlanningData(true)}
            disabled={isLoading || isRefreshing}
            className="h-9 gap-1.5 text-xs font-medium cursor-pointer shadow-xs"
            title="Atualizar dados"
          >
            <RefreshCw className={`size-3.5 ${isLoading || isRefreshing ? "animate-spin" : ""}`} />
            <span className="hidden sm:inline">Atualizar</span>
          </Button>
        </div>
      </div>

      {/* Linha de Busca e Filtros Padronizados SearchableFilterSelect */}
      <div className="space-y-2.5 pt-1">
        <div className="flex flex-wrap items-center gap-2.5">
          {/* Campo de Busca Padronizado */}
          <div className="relative w-full sm:w-72 lg:w-80 shrink-0">
            <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground pointer-events-none" />
            <Input
              type="text"
              placeholder="Pesquisar talhão por código ou nome..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-9 h-9 text-xs bg-background border-border/80 w-full shadow-xs"
            />
          </div>

          {/* Filtro Safra */}
          <div className="w-full sm:w-44 shrink-0">
            <SearchableFilterSelect
              label="Safras"
              allLabel="Todas as Safras"
              searchPlaceholder="Pesquisar safra..."
              icon={<Calendar className="size-3.5 text-muted-foreground" />}
              options={seasonOptions}
              selectedIds={safraFilters}
              singleSelect={true}
              onChange={(ids) => setSafraFilters(ids)}
            />
          </div>

          {/* Filtro Fazenda */}
          <div className="w-full sm:w-48 shrink-0">
            <SearchableFilterSelect
              label="Fazendas"
              allLabel="Todas as Fazendas"
              searchPlaceholder="Pesquisar fazenda..."
              icon={<Building2 className="size-3.5 text-muted-foreground" />}
              options={farmOptions}
              selectedIds={fazendaFilters}
              onChange={(ids) => setFazendaFilters(ids)}
            />
          </div>

          {/* Filtro Ciclo */}
          <div className="w-full sm:w-48 shrink-0">
            <SearchableFilterSelect
              label="Ciclos"
              allLabel="Todos os Ciclos"
              searchPlaceholder="Pesquisar ciclo..."
              icon={<CalendarDays className="size-3.5 text-muted-foreground" />}
              options={cicloOptions}
              selectedIds={cicloFilters}
              onChange={(ids) => setCicloFilters(ids)}
            />
          </div>

          {/* Filtro Cultura */}
          <div className="w-full sm:w-48 shrink-0">
            <SearchableFilterSelect
              label="Culturas"
              allLabel="Todas as Culturas"
              searchPlaceholder="Pesquisar cultura..."
              icon={<Sprout className="size-3.5 text-muted-foreground" />}
              options={cropOptions}
              selectedIds={culturaFilters}
              onChange={(ids) => setCulturaFilters(ids)}
            />
          </div>

          {/* Filtro Status (Múltipla Seleção) */}
          <div className="w-full sm:w-48 shrink-0">
            <SearchableFilterSelect
              label="Status"
              allLabel="Todos os Status"
              searchPlaceholder="Pesquisar status..."
              icon={<CheckCircle2 className="size-3.5 text-muted-foreground" />}
              options={statusOptions}
              selectedIds={statusFilters}
              onChange={(ids) => setStatusFilters(ids)}
            />
          </div>

          {/* Filtro Irrigação (Drilldown Condição -> Tipo) */}
          <div className="w-full sm:w-48 shrink-0">
            <IrrigationFilterSelect
              selectedKeys={irrigationFilters}
              onChange={setIrrigationFilters}
              counts={irrigationCounts}
            />
          </div>

          {/* Botão Limpar Filtros */}
          {hasActiveFilters && (
            <Button
              variant="ghost"
              size="sm"
              onClick={handleClearFilters}
              className="h-9 px-2.5 text-xs text-muted-foreground hover:text-foreground gap-1.5 cursor-pointer"
            >
              <FilterX className="size-3.5" />
              <span>Limpar</span>
            </Button>
          )}
        </div>
      </div>

      {/* Cards de Resumo Executivo (KPIs) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Card className="border-border shadow-xs bg-card/60">
          <CardContent className="p-3.5 flex items-center justify-between">
            <div>
              <p className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider">
                Talhões Físicos
              </p>
              <h3 className="text-xl font-bold text-foreground mt-0.5">
                {filteredFields.length}
              </h3>
              <p className="text-[10px] text-muted-foreground">
                {totalPhysicalAreaHa.toFixed(1)} ha de área física
              </p>
            </div>
            <div className="size-9 rounded-lg bg-primary/10 border border-primary/20 text-primary grid place-items-center">
              <Layers className="size-4.5" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-border shadow-xs bg-card/60">
          <CardContent className="p-3.5 flex items-center justify-between">
            <div>
              <p className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider">
                Talhões com Culturas
              </p>
              <h3 className="text-xl font-bold text-emerald-600 dark:text-emerald-400 mt-0.5">
                {fieldsWithPlanCount} / {filteredFields.length}
              </h3>
              <p className="text-[10px] text-muted-foreground">
                {filteredFields.length > 0
                  ? `${((fieldsWithPlanCount / filteredFields.length) * 100).toFixed(0)}% ocupados`
                  : "0%"}
              </p>
            </div>
            <div className="size-9 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 grid place-items-center">
              <CheckCircle2 className="size-4.5" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-border shadow-xs bg-card/60">
          <CardContent className="p-3.5 flex items-center justify-between">
            <div>
              <p className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider">
                Área Total Planejada
              </p>
              <h3 className="text-xl font-bold text-foreground mt-0.5 font-mono">
                {totalPlannedAreaHa.toFixed(1)} ha
              </h3>
              <p className="text-[10px] text-muted-foreground">
                {filteredPlans.length} alocações de culturas
              </p>
            </div>
            <div className="size-9 rounded-lg bg-amber-500/10 border border-amber-500/20 text-amber-600 grid place-items-center">
              <Sprout className="size-4.5" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-border shadow-xs bg-card/60">
          <CardContent className="p-3.5 flex items-center justify-between">
            <div>
              <p className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider">
                Safra Selecionada
              </p>
              <h3 className="text-sm font-bold text-foreground mt-0.5 truncate">
                {seasons.find((s) => s.id === safraFilters[0])?.nome || "Todas as Safras"}
              </h3>
              <p className="text-[10px] text-muted-foreground">
                {ciclos.length} ciclos cadastrados no sistema
              </p>
            </div>
            <div className="size-9 rounded-lg bg-purple-500/10 border border-purple-500/20 text-purple-600 grid place-items-center">
              <Clock className="size-4.5" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Lista de Talhões Físicos com Cadastro em Linha de Culturas */}
      <IndeterminateProgressBar
        active={isLoading || isRefreshing}
        className="rounded-full"
      />
      <RefreshingOverlay
        isLoading={isRefreshing && !isLoading}
        message="Atualizando planejamentos..."
      >
      <div className="space-y-4">
        {safraFilters.length === 0 ? (
          <div className="p-12 text-center rounded-2xl border-2 border-dashed border-primary/20 bg-primary/5 flex flex-col items-center justify-center max-w-xl mx-auto my-6 space-y-3">
            <div className="size-14 rounded-2xl bg-primary/10 border border-primary/20 text-primary grid place-items-center shadow-xs">
              <Calendar className="size-7" />
            </div>
            <div className="space-y-1">
              <h3 className="text-base font-bold text-foreground">
                Selecione uma Safra para Planejar
              </h3>
              <p className="text-xs text-muted-foreground leading-relaxed max-w-sm">
                Selecione a safra desejada no filtro superior para carregar os talhões físicos e gerenciar os planejamentos agrícolas.
              </p>
            </div>
            {seasons.length > 0 && (
              <div className="flex flex-wrap items-center justify-center gap-1.5 pt-2">
                <span className="text-[11px] text-muted-foreground mr-1">Safras disponíveis:</span>
                {seasons.map((s) => (
                  <Button
                    key={s.id}
                    variant="outline"
                    size="sm"
                    onClick={() => setSafraFilters([s.id])}
                    className="h-7 text-xs font-semibold bg-background hover:bg-primary/10 hover:text-primary border-border cursor-pointer shadow-2xs"
                  >
                    {s.nome}
                  </Button>
                ))}
              </div>
            )}
          </div>
        ) : isLoading ? (
          <div className="p-12 text-center text-muted-foreground flex flex-col items-center justify-center gap-2">
            <RefreshCw className="size-6 animate-spin text-primary" />
            <p className="text-xs">Carregando talhões físicos e planejamentos...</p>
          </div>
        ) : filteredFields.length === 0 ? (
          <div className="p-10 text-center rounded-xl border border-dashed border-border bg-card/40">
            <Layers className="size-8 mx-auto text-muted-foreground/60 mb-2" />
            <h3 className="text-sm font-semibold text-foreground">
              Nenhum talhão físico encontrado
            </h3>
            <p className="text-xs text-muted-foreground mt-1 max-w-md mx-auto">
              Nenhum talhão corresponde aos filtros selecionados. Altere ou limpe os filtros selecionados para visualizar os talhões.
            </p>
          </div>
        ) : (
          filteredFields.map((field) => {
            const fieldPlans = plansByField.get(field.id) || [];
            const hasShape = Boolean(field.geojson_geometria);
            const farmObj = farms.find((f) => f.id === field.fazenda);
            const isAddingInline = activeAddingFieldId === field.id;
            const fieldDrafts = draftRowsByField[field.id] || [];
            const usedPtIdsInPlans = new Set(
              fieldPlans.map((p) => p.pivo_talhao).filter(Boolean)
            );
            const subTalhoesForField = pivotsTalhao.filter(
              (pt) =>
                (pt.pivo_fisico && String(pt.pivo_fisico) === String(field.id)) ||
                (pt.pivo_fisico_codigo && pt.pivo_fisico_codigo === field.codigo) ||
                fieldPlans.some((p) => p.pivo_talhao === pt.id)
            );
            const isDivided = subTalhoesForField.length > 1;
            const availableSubTalhoes = subTalhoesForField.filter(
              (pt) => !usedPtIdsInPlans.has(pt.id)
            );

            return (
              <Card
                key={field.id}
                className="border border-border/80 shadow-xs hover:border-primary/40 transition-all overflow-hidden"
              >
                {/* Cabeçalho Individual do Pivô */}
                <div className="px-3.5 py-2.5 border-b border-border/60 bg-muted/20 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div className="size-8 rounded-lg bg-primary/10 border border-primary/20 text-primary grid place-items-center shrink-0">
                      <Layers className="size-4" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold text-sm text-foreground">
                          {field.nome || field.codigo}
                        </span>
                        {field.codigo && field.nome && field.codigo.trim().toLowerCase() !== field.nome.trim().toLowerCase() && (
                          <span className="text-[11px] text-muted-foreground font-mono">
                            ({field.codigo})
                          </span>
                        )}
                        {farmObj?.nome && (
                          <Badge variant="outline" className="text-[10px] py-0 bg-background">
                            <Building2 className="size-2.5 mr-1 text-muted-foreground" />
                            {farmObj.nome}
                          </Badge>
                        )}
                        {field.condicao_irrigacao === "IRRIGADO" && (
                          <Badge
                            variant="outline"
                            className="text-[10px] py-0 font-semibold gap-1 bg-sky-500/10 text-sky-700 dark:text-sky-300 border-sky-500/30"
                          >
                            <Droplets className="size-2.5" />
                            Irrigado
                            {field.tipo_irrigacao === "PIVO"
                              ? " · Pivô"
                              : field.tipo_irrigacao === "GOTEJAMENTO"
                              ? " · Gotejamento"
                              : ""}
                          </Badge>
                        )}
                        {field.condicao_irrigacao === "SEQUEIRO" && (
                          <Badge
                            variant="outline"
                            className="text-[10px] py-0 font-semibold gap-1 bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/30"
                          >
                            <Sun className="size-2.5" />
                            Sequeiro
                          </Badge>
                        )}
                        {(field.data_inicio_vigencia || field.data_fim_vigencia) && (() => {
                          const stVig = computeStatusVigencia(field);
                          const badgeVig = getVigenciaBadgeConfig(stVig);
                          return (
                            <Badge
                              variant="outline"
                              className={`text-[10px] py-0 font-semibold gap-1 ${badgeVig.className}`}
                              title={`Vigência do talhão físico: ${formatVigenciaResumo(field)}`}
                            >
                              <span className={`size-1.5 rounded-full ${badgeVig.dotClassName}`} />
                              {formatVigenciaResumo(field)}
                            </Badge>
                          );
                        })()}
                      </div>

                      <div className="text-[11px] text-muted-foreground mt-0.5 flex items-center gap-2">
                        <span>
                          Área Total:{" "}
                          <strong className="text-foreground font-mono">
                            {Number(field.area_ha || 0).toFixed(2)} ha
                          </strong>
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Ações Rápidas de Cadastro no Pivô */}
                  {canCreateAnyPlan && (
                    <div className="flex items-center gap-2 self-end sm:self-center">
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => handleAddDraftRow(field)}
                        className="h-7 px-2.5 text-[11px] font-semibold gap-1 bg-primary hover:bg-primary/90 text-primary-foreground shadow-xs cursor-pointer"
                      >
                        <Plus className="size-3" />
                        Adicionar Cultura
                        {(draftRowsByField[field.id]?.length || 0) > 0 && (
                          <span className="size-4 rounded-full bg-primary-foreground text-primary font-bold text-[10px] grid place-items-center ml-0.5">
                            {draftRowsByField[field.id]!.length}
                          </span>
                        )}
                      </Button>
                    </div>
                  )}
                </div>

                {/* Área de Culturas Adicionadas e Linha Inline de Edição/Adição */}
                <div className="p-4 sm:p-5 space-y-3.5">
                  {/* Bloco Múltiplo de Cadastro de Culturas (permite clicar várias vezes para adicionar N linhas) */}
                  {(() => {
                    const fieldDrafts = draftRowsByField[field.id] || [];
                    const usedPtIdsInPlans = new Set(
                      (plansByField.get(field.id) || []).map((p) => p.pivo_talhao).filter(Boolean)
                    );
                    const availableSubTalhoes = pivotsTalhao.filter(
                      (pt) => pt.pivo_fisico === field.id && !usedPtIdsInPlans.has(pt.id)
                    );

                    if (fieldDrafts.length === 0) return null;
                    return (
                      <div className="p-4 rounded-xl border-2 border-primary/50 bg-primary/5 space-y-4 shadow-xs animate-in fade-in duration-150">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <div className="size-6 rounded-md bg-primary/20 text-primary grid place-items-center">
                              <Layers className="size-3.5" />
                            </div>
                            <span className="font-bold text-xs text-foreground">
                              Adicionar Novas Culturas ({fieldDrafts.length} linha{fieldDrafts.length > 1 ? "s" : ""})
                            </span>
                            <Badge variant="outline" className="text-[10px] bg-primary/10 text-primary border-primary/20 font-semibold">
                              Preenchimento em Lote
                            </Badge>
                          </div>

                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => handleClearDraftsForField(field.id)}
                            className="h-6 w-6 p-0 text-muted-foreground hover:text-foreground cursor-pointer"
                            title="Cancelar todas as linhas"
                          >
                            <X className="size-3.5" />
                          </Button>
                        </div>

                        {/* Linhas de Cadastro */}
                        <div className="space-y-3">
                          {fieldDrafts.map((draft, idx) => {
                            const sameFieldPts = pivotsTalhao
                              .filter((pt) => {
                                if (pt.fazenda !== field.fazenda || pt.pivo_fisico !== field.id) {
                                  return false;
                                }
                                if (draft.pivoTalhaoId === pt.id) return true;
                                if (selectedSafraPeriod.inicio || selectedSafraPeriod.fim) {
                                  return isVigenteNoPeriodo(pt, selectedSafraPeriod.inicio, selectedSafraPeriod.fim);
                                }
                                return computeStatusVigencia(pt) !== "ENCERRADO";
                              })
                              .sort((a, b) =>
                                (a.codigo || "").localeCompare(b.codigo || "", "pt-BR", {
                                  numeric: true,
                                  sensitivity: "base",
                                })
                              );
                            const draftTalhaoOptions = sameFieldPts.map((pt) => ({
                              id: pt.id,
                              label: `${pt.codigo}${pt.area_ha ? ` (${Number(pt.area_ha).toFixed(2)} ha)` : ""
                                }`,
                            }));

                            return (
                              <div
                                key={draft.tempId}
                                className="p-3.5 rounded-lg border border-border/80 bg-background/95 shadow-2xs space-y-2.5"
                              >
                                <div className="flex items-center justify-between">
                                  <span className="text-[11px] font-bold text-muted-foreground flex items-center gap-1.5">
                                    <span className="size-4 rounded-full bg-primary/15 text-primary text-[10px] font-bold grid place-items-center">
                                      {idx + 1}
                                    </span>
                                    Linha de Cultura {idx + 1}
                                  </span>
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => handleRemoveDraftRow(field.id, draft.tempId)}
                                    className="h-6 px-2 text-[11px] text-destructive hover:bg-destructive/10 cursor-pointer"
                                    title="Remover esta linha"
                                  >
                                    <Trash2 className="size-3 mr-1" />
                                    Remover
                                  </Button>
                                </div>

                                <div className="flex flex-wrap items-end gap-3 w-full">
                                  {/* Talhão Vinculado: obrigatório selecionar do cadastro de Talhão (Lógico) */}
                                  <div className="space-y-1 w-full sm:w-56 md:w-64 shrink-0">
                                    <div className="flex items-center justify-between gap-2">
                                      <Label className="text-[11px] font-semibold text-muted-foreground flex items-center gap-1">
                                        <Grid3x3 className="size-3 text-primary" />
                                        Talhão Vinculado *
                                      </Label>
                                      <a
                                        href="/pivos-talhao"
                                        target="_blank"
                                        rel="noreferrer"
                                        className="text-[10px] text-primary hover:underline font-semibold"
                                        title="Abrir cadastro de talhões em nova aba"
                                      >
                                        + Novo Talhão
                                      </a>
                                    </div>
                                    <SearchableFilterSelect
                                      label="Talhão"
                                      placeholder={
                                        draftTalhaoOptions.length === 0
                                          ? "Nenhum talhão cadastrado..."
                                          : "Selecione o talhão..."
                                      }
                                      searchPlaceholder="Buscar talhão..."
                                      icon={<Grid3x3 className="size-3 text-muted-foreground" />}
                                      singleSelect={true}
                                      hideAllOption={true}
                                      options={draftTalhaoOptions}
                                      selectedIds={draft.pivoTalhaoId ? [draft.pivoTalhaoId] : []}
                                      onChange={(ids) =>
                                        handleUpdateDraftRow(
                                          field.id,
                                          draft.tempId,
                                          "pivoTalhaoId",
                                          ids[0] || ""
                                        )
                                      }
                                      className="h-9 w-full text-xs shadow-xs"
                                    />
                                    {draftTalhaoOptions.length === 0 && (
                                      <p className="text-[10px] text-amber-600 dark:text-amber-400">
                                        Cadastre ao menos um talhão em "+ Novo Talhão".
                                      </p>
                                    )}
                                  </div>

                                  {/* Ciclo */}
                                  <div className="space-y-1 w-full sm:w-44 md:w-48 shrink-0">
                                    <Label className="text-[11px] font-semibold text-muted-foreground flex items-center gap-1">
                                      <Clock className="size-3 text-primary" />
                                      Ciclo *
                                    </Label>
                                    <SearchableFilterSelect
                                      label="Ciclo"
                                      placeholder="Selecione o ciclo..."
                                      searchPlaceholder="Buscar ciclo..."
                                      icon={<Clock className="size-3 text-muted-foreground" />}
                                      singleSelect={true}
                                      hideAllOption={true}
                                      options={allCicloOptions}
                                      selectedIds={draft.cicloId ? [draft.cicloId] : []}
                                      onChange={(ids) =>
                                        handleUpdateDraftRow(field.id, draft.tempId, "cicloId", ids[0] || "")
                                      }
                                      className="h-9 w-full text-xs shadow-xs"
                                    />
                                  </div>

                                  {/* Cultura */}
                                  <div className="space-y-1 w-full sm:w-60 md:w-64 shrink-0">
                                    <Label className="text-[11px] font-semibold text-muted-foreground flex items-center gap-1">
                                      <Sprout className="size-3 text-emerald-500" />
                                      Cultura *
                                    </Label>
                                    <div className="flex items-center gap-2">
                                      {(() => {
                                        const selCrop = crops.find((c) => c.id === draft.culturaId);
                                        if (selCrop?.imagem) {
                                          return (
                                            <img
                                              src={selCrop.imagem}
                                              alt={selCrop.descricao}
                                              className="size-9 rounded-lg object-cover border border-border shrink-0 bg-muted shadow-2xs"
                                            />
                                          );
                                        }
                                        return (
                                          <div
                                            className="size-9 rounded-lg grid place-items-center shrink-0 border border-border/80 text-white shadow-2xs"
                                            style={{ backgroundColor: selCrop?.cor || "#10b981" }}
                                          >
                                            <Sprout className="size-4" />
                                          </div>
                                        );
                                      })()}
                                      <SearchableFilterSelect
                                        label="Cultura"
                                        placeholder="Selecione a cultura..."
                                        searchPlaceholder="Buscar cultura..."
                                        icon={<Sprout className="size-3 text-muted-foreground" />}
                                        singleSelect={true}
                                        hideAllOption={true}
                                        options={allCropOptions}
                                        selectedIds={draft.culturaId ? [draft.culturaId] : []}
                                        onChange={(ids) =>
                                          handleUpdateDraftRow(field.id, draft.tempId, "culturaId", ids[0] || "")
                                        }
                                        className="h-9 w-full text-xs shadow-xs"
                                      />
                                    </div>
                                  </div>

                                  {/* Variedade */}
                                  <div className="space-y-1 w-full sm:w-52 md:w-60 shrink-0">
                                    <Label className="text-[11px] font-semibold text-muted-foreground flex items-center gap-1">
                                      <Dna className="size-3 text-primary" />
                                      Variedade
                                    </Label>
                                    <SearchableFilterSelect
                                      label="Variedade"
                                      placeholder={draft.culturaId ? "Selecione a variedade..." : "Selecione cultura primeiro..."}
                                      searchPlaceholder="Buscar variedade..."
                                      icon={<Dna className="size-3 text-muted-foreground" />}
                                      singleSelect={true}
                                      hideAllOption={true}
                                      options={variedades
                                        .filter((v) => !draft.culturaId || v.cultura === draft.culturaId)
                                        .map((v) => ({ id: v.id, label: v.descricao }))}
                                      selectedIds={draft.variedadeId ? [draft.variedadeId] : []}
                                      onChange={(ids) =>
                                        handleUpdateDraftRow(field.id, draft.tempId, "variedadeId", ids[0] || "")
                                      }
                                      className="h-9 w-full text-xs shadow-xs"
                                      disabled={!draft.culturaId}
                                    />
                                  </div>

                                  {/* Parceiro */}
                                  <div className="space-y-1 w-full sm:w-52 md:w-60 shrink-0">
                                    <Label className="text-[11px] font-semibold text-muted-foreground flex items-center gap-1">
                                      <Handshake className="size-3 text-primary" />
                                      Parceiro (Opcional)
                                    </Label>
                                    <div className="flex items-center gap-2">
                                      {(() => {
                                        const partnerObj = partners.find((p) => p.id === draft.parceiroId);
                                        if (partnerObj?.logo) {
                                          return (
                                            <img
                                              src={partnerObj.logo}
                                              alt={partnerObj.nome}
                                              className="size-9 rounded-lg object-contain p-0.5 border border-border shrink-0 bg-background shadow-2xs"
                                            />
                                          );
                                        }
                                        return (
                                          <div className="size-9 rounded-lg grid place-items-center shrink-0 border border-border/80 bg-muted/60 text-muted-foreground shadow-2xs">
                                            <Handshake className="size-4" />
                                          </div>
                                        );
                                      })()}
                                      <SearchableFilterSelect
                                        label="Parceiro"
                                        placeholder="Sem parceiro (Próprio)"
                                        searchPlaceholder="Buscar parceiro..."
                                        icon={<Handshake className="size-3 text-muted-foreground" />}
                                        singleSelect={true}
                                        hideAllOption={true}
                                        options={allPartnerOptions}
                                        selectedIds={draft.parceiroId ? [draft.parceiroId] : []}
                                        onChange={(ids) =>
                                          handleUpdateDraftRow(field.id, draft.tempId, "parceiroId", ids[0] || "")
                                        }
                                        className="h-9 w-full text-xs shadow-xs"
                                      />
                                    </div>
                                  </div>

                                  {/* Data Plantio */}
                                  <div className="space-y-1 w-full sm:w-36 lg:w-40 shrink-0">
                                    <Label className="text-[11px] font-semibold text-muted-foreground">
                                      Data Plantio *
                                    </Label>
                                    <Input
                                      type="date"
                                      value={draft.dataPlantio}
                                      onChange={(e) =>
                                        handleUpdateDraftRow(field.id, draft.tempId, "dataPlantio", e.target.value)
                                      }
                                      className="h-9 text-xs bg-background shadow-xs font-medium"
                                    />
                                  </div>

                                  {/* Dias para Colheita (Bidirecional) */}
                                  <div className="space-y-1 w-full sm:w-28 lg:w-32 shrink-0">
                                    <div className="flex items-center justify-between gap-1">
                                      <Label className="text-[11px] font-semibold text-muted-foreground">
                                        Dias Colheita
                                      </Label>
                                      {draft.diasOrigem && (
                                        <span className="text-[9px] font-semibold px-1 py-0.2 rounded bg-primary/10 text-primary">
                                          {draft.diasOrigem}
                                        </span>
                                      )}
                                    </div>
                                    <Input
                                      type="number"
                                      min={0}
                                      max={1000}
                                      placeholder="Ex: 120"
                                      value={draft.diasColheita}
                                      onChange={(e) =>
                                        handleUpdateDraftRow(field.id, draft.tempId, "diasColheita", e.target.value)
                                      }
                                      title="Dias entre Data de Plantio e Previsão de Colheita (Variedade → Cultura → Parâmetro)"
                                      className="h-9 text-xs font-mono font-semibold bg-background shadow-xs"
                                    />
                                  </div>

                                  {/* Previsão Colheita */}
                                  <div className="space-y-1 w-full sm:w-36 lg:w-40 shrink-0">
                                    <Label className="text-[11px] font-semibold text-muted-foreground">
                                      Previsão Colheita *
                                    </Label>
                                    <Input
                                      type="date"
                                      value={draft.dataColheita}
                                      onChange={(e) =>
                                        handleUpdateDraftRow(field.id, draft.tempId, "dataColheita", e.target.value)
                                      }
                                      className="h-9 text-xs bg-background shadow-xs font-medium"
                                    />
                                  </div>

                                  {/* Área (ha) */}
                                  <div className="space-y-1 w-full sm:w-28 lg:w-32 shrink-0">
                                    <Label className="text-[11px] font-semibold text-muted-foreground">
                                      Área (ha) *
                                    </Label>
                                    <Input
                                      type="number"
                                      step="0.01"
                                      value={draft.areaHa}
                                      onChange={(e) =>
                                        handleUpdateDraftRow(field.id, draft.tempId, "areaHa", e.target.value)
                                      }
                                      className="h-9 text-xs font-mono font-semibold bg-background shadow-xs"
                                    />
                                  </div>

                                  {/* Status */}
                                  <div className="space-y-1 w-full sm:w-36 shrink-0">
                                    <Label className="text-[11px] font-semibold text-muted-foreground">
                                      Status *
                                    </Label>
                                    <Select
                                      value={draft.status || "PLANEJADO"}
                                      onValueChange={(val) =>
                                        handleUpdateDraftRow(field.id, draft.tempId, "status", val)
                                      }
                                    >
                                      <SelectTrigger className="h-9 text-xs bg-background shadow-xs">
                                        <SelectValue />
                                      </SelectTrigger>
                                      <SelectContent>
                                        {statusOptions
                                          .filter((opt) =>
                                            allowedCreateStatuses.includes(opt.id as CropPlanStatus)
                                          )
                                          .map((opt) => (
                                            <SelectItem key={opt.id} value={opt.id}>
                                              {opt.label}
                                            </SelectItem>
                                          ))}
                                      </SelectContent>
                                    </Select>
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>

                        {/* Barra de Ações do Preenchimento Múltiplo */}
                        <div className="flex items-center justify-between flex-wrap gap-2 pt-2 border-t border-primary/20">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => handleAddDraftRow(field)}
                            className="h-8 text-xs font-semibold gap-1.5 cursor-pointer text-primary border-primary/30 hover:bg-primary/10 shadow-xs"
                          >
                            <Plus className="size-3.5" />
                            + Adicionar Outra Linha
                          </Button>

                          <div className="flex items-center gap-2 ml-auto">
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => handleClearDraftsForField(field.id)}
                              disabled={formSubmitting}
                              className="h-8 text-xs cursor-pointer text-muted-foreground hover:text-foreground"
                            >
                              Cancelar
                            </Button>

                            <Button
                              type="button"
                              size="sm"
                              onClick={() => handleSaveAllDraftsForField(field)}
                              disabled={formSubmitting}
                              className="h-8 px-4 text-xs font-semibold gap-1.5 bg-primary hover:bg-primary/90 text-primary-foreground shadow-xs cursor-pointer"
                            >
                              <Check className="size-3.5" />
                              {formSubmitting ? "Salvando..." : `Salvar Todas as Culturas (${fieldDrafts.length})`}
                            </Button>
                          </div>
                        </div>
                      </div>
                    );
                  })()}

                  {/* Linha Inline de Cadastro Preenchendo as Informações */}
                  {isAddingInline && (
                    <div className="p-3.5 sm:p-4 rounded-xl border-2 border-primary/50 bg-primary/5 space-y-3 shadow-xs animate-in fade-in duration-150">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <div className="size-6 rounded-md bg-primary/20 text-primary grid place-items-center">
                            <Plus className="size-3.5" />
                          </div>
                          <span className="font-bold text-xs text-foreground">
                            {editingPlan ? "Editar Informações da Linha" : "Preencher Nova Cultura em Linha"}
                          </span>
                          <Badge variant="outline" className="text-[10px] bg-primary/10 text-primary border-primary/20 font-semibold">
                            Preenchimento Direto
                          </Badge>
                        </div>

                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            setActiveAddingFieldId(null);
                            setEditingPlan(null);
                          }}
                          className="h-6 w-6 p-0 text-muted-foreground hover:text-foreground"
                        >
                          <X className="size-3.5" />
                        </Button>
                      </div>

                      {/* Grid de Inputs em Linha com SearchableFilterSelect e Larguras Ajustadas */}
                      {(() => {
                        const allowField = (campo: string) =>
                          !editingPlan || canEditPlanField(editingPlan.status, campo);
                        const lockHint = "Campo bloqueado pela permissão do status atual";
                        const canTalhao = allowField("pivo_talhao");
                        const canCiclo = allowField("ciclo");
                        const canCultura = allowField("cultura");
                        const canVariedade = allowField("variedade");
                        const canParceiro = allowField("parceiro");
                        const canPlantio = allowField("data_plantio");
                        const canColheita = allowField("data_colheita_prevista");
                        const canArea = allowField("area_planejada_ha");
                        const canStatus = allowField("status");
                        const inlineStatusList = editingPlan
                          ? getEditableTargetStatuses(editingPlan.status)
                          : statusOptions.filter((opt) =>
                              allowedCreateStatuses.includes(opt.id as CropPlanStatus)
                            );

                        return (
                      <div className="flex flex-wrap items-end gap-3 w-full">
                        {/* Talhão Vinculado: obrigatório selecionar do cadastro de Talhão (Lógico) */}
                        {(() => {
                          const sameFieldPts = pivotsTalhao
                            .filter((pt) => {
                              if (pt.fazenda !== field.fazenda || pt.pivo_fisico !== field.id) {
                                return false;
                              }
                              if (formPivoTalhaoId === pt.id) return true;
                              if (selectedSafraPeriod.inicio || selectedSafraPeriod.fim) {
                                return isVigenteNoPeriodo(pt, selectedSafraPeriod.inicio, selectedSafraPeriod.fim);
                              }
                              return computeStatusVigencia(pt) !== "ENCERRADO";
                            })
                            .sort((a, b) =>
                              (a.codigo || "").localeCompare(b.codigo || "", "pt-BR", {
                                numeric: true,
                                sensitivity: "base",
                              })
                            );
                          const talhaoOptions = sameFieldPts.map((pt) => ({
                            id: pt.id,
                            label: `${pt.codigo}${pt.area_ha ? ` (${Number(pt.area_ha).toFixed(2)} ha)` : ""
                              }`,
                          }));

                          return (
                            <div className="space-y-1 w-full sm:w-56 md:w-64 shrink-0" title={!canTalhao ? lockHint : undefined}>
                              <div className="flex items-center justify-between gap-2">
                                <Label className="text-[11px] font-semibold text-muted-foreground flex items-center gap-1">
                                  <Grid3x3 className="size-3 text-primary" />
                                  Talhão Vinculado *
                                  {!canTalhao && <Lock className="size-2.5 text-amber-500" />}
                                </Label>
                                <a
                                  href="/pivos-talhao"
                                  target="_blank"
                                  rel="noreferrer"
                                  className="text-[10px] text-primary hover:underline font-semibold"
                                  title="Abrir cadastro de talhões em nova aba"
                                >
                                  + Novo Talhão
                                </a>
                              </div>
                              <SearchableFilterSelect
                                label="Talhão"
                                placeholder={
                                  talhaoOptions.length === 0
                                    ? "Nenhum talhão cadastrado..."
                                    : "Selecione o talhão..."
                                }
                                searchPlaceholder="Buscar talhão..."
                                icon={<Grid3x3 className="size-3 text-muted-foreground" />}
                                singleSelect={true}
                                hideAllOption={true}
                                options={talhaoOptions}
                                selectedIds={formPivoTalhaoId ? [formPivoTalhaoId] : []}
                                disabled={!canTalhao}
                                onChange={(ids) => {
                                  const val = ids[0] || "";
                                  setFormPivoTalhaoId(val);
                                  const pt = pivotsTalhao.find((item) => item.id === val);
                                  if (pt?.area_ha && canArea) {
                                    setFormAreaHa(String(pt.area_ha));
                                  }
                                  if (pt?.ciclo && !formCicloId && canCiclo) {
                                    setFormCicloId(pt.ciclo);
                                  }
                                }}
                                className="h-9 w-full text-xs shadow-xs"
                              />
                              {talhaoOptions.length === 0 && (
                                <p className="text-[10px] text-amber-600 dark:text-amber-400">
                                  Cadastre ao menos um talhão em "+ Novo Talhão".
                                </p>
                              )}
                            </div>
                          );
                        })()}

                        {/* Ciclo */}
                        <div className="space-y-1 w-full sm:w-44 md:w-48 lg:w-52 shrink-0" title={!canCiclo ? lockHint : undefined}>
                          <Label className="text-[11px] font-semibold text-muted-foreground flex items-center gap-1">
                            <Clock className="size-3 text-primary" />
                            Ciclo *
                            {!canCiclo && <Lock className="size-2.5 text-amber-500" />}
                          </Label>
                          <SearchableFilterSelect
                            label="Ciclo"
                            placeholder="Selecione o ciclo..."
                            searchPlaceholder="Buscar ciclo..."
                            icon={<Clock className="size-3 text-muted-foreground" />}
                            singleSelect={true}
                            hideAllOption={true}
                            options={allCicloOptions}
                            selectedIds={formCicloId ? [formCicloId] : []}
                            onChange={(ids) => setFormCicloId(ids[0] || "")}
                            disabled={!canCiclo}
                            className="h-9 w-full text-xs shadow-xs"
                          />
                        </div>

                        {/* Cultura */}
                        <div className="space-y-1 w-full sm:w-60 md:w-64 lg:w-72 shrink-0" title={!canCultura ? lockHint : undefined}>
                          <Label className="text-[11px] font-semibold text-muted-foreground flex items-center gap-1">
                            <Sprout className="size-3 text-emerald-500" />
                            Cultura *
                            {!canCultura && <Lock className="size-2.5 text-amber-500" />}
                          </Label>
                          <div className="flex items-center gap-2">
                            {(() => {
                              const selCrop = crops.find((c) => c.id === formCulturaId);
                              if (selCrop?.imagem) {
                                return (
                                  <img
                                    src={selCrop.imagem}
                                    alt={selCrop.descricao}
                                    className="size-9 rounded-lg object-cover border border-border shrink-0 bg-muted shadow-2xs"
                                  />
                                );
                              }
                              return (
                                <div
                                  className="size-9 rounded-lg grid place-items-center shrink-0 border border-border/80 text-white shadow-2xs"
                                  style={{ backgroundColor: selCrop?.cor || "#10b981" }}
                                >
                                  <Sprout className="size-4" />
                                </div>
                              );
                            })()}
                            <SearchableFilterSelect
                              label="Cultura"
                              placeholder="Selecione a cultura..."
                              searchPlaceholder="Buscar cultura..."
                              icon={<Sprout className="size-3 text-muted-foreground" />}
                              singleSelect={true}
                              hideAllOption={true}
                              options={allCropOptions}
                              selectedIds={formCulturaId ? [formCulturaId] : []}
                              disabled={!canCultura}
                              onChange={(ids) => {
                                const newCropId = ids[0] || "";
                                setFormCulturaId(newCropId);
                                if (canVariedade) setFormVariedadeId("");
                                if (canColheita) {
                                  if (newCropId) {
                                    const info = resolveDiasColheitaInfo(newCropId, "");
                                    setFormDiasColheita(String(info.dias));
                                    setFormDiasOrigem(info.origem);
                                    if (formDataPlantio) {
                                      setFormDataColheita(addDaysToIsoDate(formDataPlantio, info.dias));
                                    }
                                  } else {
                                    setFormDiasColheita("");
                                    setFormDiasOrigem("");
                                  }
                                }
                              }}
                              className="h-9 w-full text-xs shadow-xs"
                            />
                          </div>
                        </div>

                        {/* Variedade */}
                        <div className="space-y-1 w-full sm:w-56 md:w-64 lg:w-72 shrink-0" title={!canVariedade ? lockHint : undefined}>
                          <div className="flex items-center justify-between">
                            <Label className="text-[11px] font-semibold text-muted-foreground flex items-center gap-1">
                              <Dna className="size-3 text-primary" />
                              Variedade
                              {!canVariedade && <Lock className="size-2.5 text-amber-500" />}
                            </Label>
                            <a
                              href="/variedades"
                              target="_blank"
                              rel="noreferrer"
                              className="text-[10px] text-primary hover:underline font-semibold"
                            >
                              + Nova
                            </a>
                          </div>
                          <SearchableFilterSelect
                            label="Variedade"
                            placeholder={formCulturaId ? "Selecione a variedade..." : "Selecione cultura primeiro..."}
                            searchPlaceholder="Buscar variedade..."
                            icon={<Dna className="size-3 text-muted-foreground" />}
                            singleSelect={true}
                            hideAllOption={true}
                            options={variedades
                              .filter((v) => !formCulturaId || v.cultura === formCulturaId)
                              .map((v) => ({ id: v.id, label: v.descricao }))}
                            selectedIds={formVariedadeId ? [formVariedadeId] : []}
                            onChange={(ids) => {
                              const newVarId = ids[0] || "";
                              setFormVariedadeId(newVarId);
                              if (canColheita) {
                                const info = resolveDiasColheitaInfo(formCulturaId, newVarId);
                                setFormDiasColheita(String(info.dias));
                                setFormDiasOrigem(info.origem);
                                if (formDataPlantio) {
                                  setFormDataColheita(addDaysToIsoDate(formDataPlantio, info.dias));
                                }
                              }
                            }}
                            className="h-9 w-full text-xs shadow-xs"
                            disabled={!formCulturaId || !canVariedade}
                          />
                        </div>

                        {/* Parceiro */}
                        <div className="space-y-1 w-full sm:w-52 md:w-60 shrink-0" title={!canParceiro ? lockHint : undefined}>
                          <Label className="text-[11px] font-semibold text-muted-foreground flex items-center gap-1">
                            <Handshake className="size-3 text-primary" />
                            Parceiro (Opcional)
                            {!canParceiro && <Lock className="size-2.5 text-amber-500" />}
                          </Label>
                          <div className="flex items-center gap-2">
                            {(() => {
                              const partnerObj = partners.find((p) => p.id === formParceiroId);
                              if (partnerObj?.logo) {
                                return (
                                  <img
                                    src={partnerObj.logo}
                                    alt={partnerObj.nome}
                                    className="size-9 rounded-lg object-contain p-0.5 border border-border shrink-0 bg-background shadow-2xs"
                                  />
                                );
                              }
                              return (
                                <div className="size-9 rounded-lg grid place-items-center shrink-0 border border-border/80 bg-muted/60 text-muted-foreground shadow-2xs">
                                  <Handshake className="size-4" />
                                </div>
                              );
                            })()}
                            <SearchableFilterSelect
                              label="Parceiro"
                              placeholder="Sem parceiro (Próprio)"
                              searchPlaceholder="Buscar parceiro..."
                              icon={<Handshake className="size-3 text-muted-foreground" />}
                              singleSelect={true}
                              hideAllOption={true}
                              options={allPartnerOptions}
                              selectedIds={formParceiroId ? [formParceiroId] : []}
                              onChange={(ids) => setFormParceiroId(ids[0] || "")}
                              disabled={!canParceiro}
                              className="h-9 w-full text-xs shadow-xs"
                            />
                          </div>
                        </div>

                        {/* Data Plantio */}
                        <div className="space-y-1 w-full sm:w-36 lg:w-40 shrink-0" title={!canPlantio ? lockHint : undefined}>
                          <Label className="text-[11px] font-semibold text-muted-foreground flex items-center gap-1">
                            <span>Data Plantio *</span>
                            {!canPlantio && <Lock className="size-2.5 text-amber-500" />}
                          </Label>
                          <Input
                            type="date"
                            value={formDataPlantio}
                            disabled={!canPlantio}
                            onChange={(e) => {
                              const val = e.target.value;
                              setFormDataPlantio(val);
                              if (canColheita) {
                                if (val) {
                                  let currentDias = parseInt(formDiasColheita, 10);
                                  if (isNaN(currentDias) || currentDias <= 0) {
                                    const info = resolveDiasColheitaInfo(formCulturaId, formVariedadeId);
                                    currentDias = info.dias;
                                    setFormDiasColheita(String(info.dias));
                                    setFormDiasOrigem(info.origem);
                                  }
                                  setFormDataColheita(addDaysToIsoDate(val, currentDias));
                                } else {
                                  setFormDataColheita("");
                                }
                              }
                            }}
                            className="h-9 text-xs bg-background shadow-xs font-medium disabled:opacity-60"
                          />
                        </div>

                        {/* Dias para Colheita (Bidirecional) */}
                        <div className="space-y-1 w-full sm:w-28 lg:w-32 shrink-0" title={!canColheita ? lockHint : undefined}>
                          <div className="flex items-center justify-between gap-1">
                            <Label className="text-[11px] font-semibold text-muted-foreground flex items-center gap-1">
                              <span>Dias Colheita</span>
                              {!canColheita && <Lock className="size-2.5 text-amber-500" />}
                            </Label>
                            {formDiasOrigem && (
                              <span className="text-[9px] font-semibold px-1 py-0.2 rounded bg-primary/10 text-primary">
                                {formDiasOrigem}
                              </span>
                            )}
                          </div>
                          <Input
                            type="number"
                            min={0}
                            max={1000}
                            placeholder="Ex: 120"
                            value={formDiasColheita}
                            disabled={!canColheita}
                            onChange={(e) => {
                              const val = e.target.value;
                              setFormDiasColheita(val);
                              setFormDiasOrigem("Manual");
                              const parsed = parseInt(val, 10);
                              if (!isNaN(parsed) && parsed >= 0 && formDataPlantio) {
                                setFormDataColheita(addDaysToIsoDate(formDataPlantio, parsed));
                              }
                            }}
                            title={!canColheita ? lockHint : "Dias entre Data de Plantio e Previsão de Colheita (Variedade → Cultura → Parâmetro)"}
                            className="h-9 text-xs font-mono font-semibold bg-background shadow-xs disabled:opacity-60"
                          />
                        </div>

                        {/* Previsão Colheita */}
                        <div className="space-y-1 w-full sm:w-36 lg:w-40 shrink-0" title={!canColheita ? lockHint : undefined}>
                          <Label className="text-[11px] font-semibold text-muted-foreground flex items-center gap-1">
                            <span>Previsão Colheita *</span>
                            {!canColheita && <Lock className="size-2.5 text-amber-500" />}
                          </Label>
                          <Input
                            type="date"
                            value={formDataColheita}
                            disabled={!canColheita}
                            onChange={(e) => {
                              const val = e.target.value;
                              setFormDataColheita(val);
                              if (val && formDataPlantio) {
                                const diff = diffDaysBetweenIsoDates(formDataPlantio, val);
                                if (diff !== null) {
                                  setFormDiasColheita(String(diff));
                                  setFormDiasOrigem("Manual");
                                }
                              }
                            }}
                            className="h-9 text-xs bg-background shadow-xs font-medium disabled:opacity-60"
                          />
                        </div>

                        {/* Área (ha) */}
                        <div className="space-y-1 w-full sm:w-28 lg:w-32 shrink-0" title={!canArea ? lockHint : undefined}>
                          <Label className="text-[11px] font-semibold text-muted-foreground flex items-center gap-1">
                            <span>Área (ha) *</span>
                            {!canArea && <Lock className="size-2.5 text-amber-500" />}
                          </Label>
                          <Input
                            type="number"
                            step="0.01"
                            value={formAreaHa}
                            disabled={!canArea}
                            onChange={(e) => setFormAreaHa(e.target.value)}
                            className="h-9 text-xs font-mono font-semibold bg-background shadow-xs disabled:opacity-60"
                          />
                        </div>

                        {/* Status */}
                        <div className="space-y-1 w-full sm:w-36 shrink-0" title={!canStatus ? lockHint : undefined}>
                          <Label className="text-[11px] font-semibold text-muted-foreground flex items-center gap-1">
                            <span>Status *</span>
                            {!canStatus && <Lock className="size-2.5 text-amber-500" />}
                          </Label>
                          <Select
                            value={formStatus}
                            onValueChange={(val) => setFormStatus(val as CropPlanStatus)}
                            disabled={!canStatus}
                          >
                            <SelectTrigger className="h-9 text-xs bg-background shadow-xs disabled:opacity-60">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {inlineStatusList.map((opt) => (
                                <SelectItem key={opt.id} value={opt.id}>
                                  {opt.label}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>

                        {/* Ações da Linha */}
                        <div className="flex items-center gap-2 pb-0.5 ml-auto sm:ml-0 shrink-0">
                          <Button
                            type="button"
                            size="sm"
                            onClick={() => handleSaveInlineCrop(field)}
                            disabled={formSubmitting}
                            className="h-9 px-3.5 text-xs font-semibold gap-1.5 bg-primary hover:bg-primary/90 text-primary-foreground shadow-xs cursor-pointer"
                          >
                            <Check className="size-4" />
                            {formSubmitting ? "Salvando..." : editingPlan ? "Atualizar" : "Salvar Linha"}
                          </Button>

                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              setActiveAddingFieldId(null);
                              setEditingPlan(null);
                            }}
                            disabled={formSubmitting}
                            className="h-9 px-2.5 text-xs cursor-pointer text-muted-foreground hover:text-foreground"
                            title="Cancelar"
                          >
                            <X className="size-4" />
                          </Button>
                        </div>
                      </div>
                        );
                      })()}
                    </div>
                  )}

                  {fieldPlans.length === 0 && !isAddingInline ? (
                    (() => {
                      const hasAnySafraPlan = (rawSafraPlansByField.get(field.id) || []).length > 0;
                      const selectedSeasonObj = seasons.find((s) => s.id === safraFilters[0]);
                      const safraStartIso = (selectedSeasonObj?.data_inicio || "").slice(0, 10);
                      const lastPrevPlan = !hasAnySafraPlan ? lastPreviousPlanByField.get(field.id) : undefined;
                      const lastPrevHarvestIso = (
                        lastPrevPlan?.data_colheita_prevista ||
                        lastPrevPlan?.data_colheita_real ||
                        ""
                      ).slice(0, 10);

                      const showLateHarvestAlert = Boolean(
                        !hasAnySafraPlan &&
                        lastPrevPlan &&
                        safraStartIso &&
                        lastPrevHarvestIso &&
                        lastPrevHarvestIso > safraStartIso
                      );

                      if (showLateHarvestAlert && lastPrevPlan && selectedSeasonObj) {
                        const prevCropObj = crops.find((c) => c.id === lastPrevPlan.cultura);
                        const prevCropName =
                          lastPrevPlan.cultura_nome || prevCropObj?.descricao || "Cultura";
                        const prevCropColor =
                          lastPrevPlan.cultura_cor || prevCropObj?.cor || "#10b981";

                        return (
                          <div className="p-3.5 sm:px-4 rounded-xl border border-amber-500/35 bg-amber-500/10 flex items-center gap-3.5 text-xs">
                            <AlertTriangle className="size-5 text-amber-600 dark:text-amber-400 shrink-0" />
                            <div className="space-y-1 min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="font-bold text-amber-900 dark:text-amber-300">
                                  Atenção: última cultura no talhão
                                </span>
                                <span className="text-amber-800/60 dark:text-amber-400/60 font-bold">·</span>
                                <div className="inline-flex items-center gap-1.5">
                                  {prevCropObj?.imagem ? (
                                    <img
                                      src={prevCropObj.imagem}
                                      alt={prevCropName}
                                      className="size-5 rounded object-cover border border-amber-500/30 shrink-0"
                                    />
                                  ) : (
                                    <span
                                      className="size-4 rounded grid place-items-center text-white shrink-0"
                                      style={{ backgroundColor: prevCropColor }}
                                    >
                                      <Sprout className="size-2.5" />
                                    </span>
                                  )}
                                  <span className="font-bold text-foreground uppercase">
                                    {prevCropName}
                                  </span>
                                </div>
                                <span className="text-muted-foreground font-medium ml-1">
                                  Colheita planejada: <strong className="text-foreground font-semibold">{formatDateBR(lastPrevHarvestIso)}</strong>
                                </span>
                              </div>
                              <p className="text-muted-foreground leading-relaxed">
                                A colheita da cultura anterior ocorre após o início previsto da safra{" "}
                                <strong className="text-foreground font-semibold">{selectedSeasonObj.nome}</strong>{" "}
                                ({formatDateBR(safraStartIso)}).
                              </p>
                            </div>
                          </div>
                        );
                      }

                      return (
                        <div className="p-3.5 rounded-xl border border-dashed border-border/80 bg-muted/20 flex items-center gap-2 text-xs text-muted-foreground">
                          <Info className="size-4 text-muted-foreground/60 shrink-0" />
                          <span>
                            Nenhuma cultura cadastrada neste talhão ainda. Clique em <strong>+ Adicionar Cultura</strong> para planejar.
                          </span>
                        </div>
                      );
                    })()
                  ) : (
                  <div className="space-y-4">
                    {(() => {
                      const fieldArea = Number(field.area_ha || 0);

                      // Agrupa as culturas deste pivô por Ciclo
                      const groupsMap = new Map<
                        string,
                        {
                          cicloId: string;
                          cicloNome: string;
                          cicloCor: string;
                          plans: CropPlan[];
                        }
                      >();

                      fieldPlans.forEach((p) => {
                        const cId = p.ciclo || "sem-ciclo";
                        const cicloObj = ciclos.find((c) => c.id === p.ciclo);
                        const cNome =
                          p.ciclo_descricao ||
                          cicloObj?.descricao ||
                          "Sem Ciclo Definido";
                        const cCor = (cicloObj?.cor || p.ciclo_cor || "").trim();
                        const existing = groupsMap.get(cId);
                        if (existing) {
                          existing.plans.push(p);
                          if (!existing.cicloCor && cCor) {
                            existing.cicloCor = cCor;
                          }
                        } else {
                          groupsMap.set(cId, {
                            cicloId: cId,
                            cicloNome: cNome,
                            cicloCor: cCor,
                            plans: [p],
                          });
                        }
                      });

                      // Ordena os grupos na ordem natural dos ciclos (1º Ciclo -> 2º Ciclo -> 3º Ciclo)
                      const cycleGroups = Array.from(groupsMap.values()).sort((a, b) => {
                        const idxA = ciclos.findIndex((c) => c.id === a.cicloId);
                        const idxB = ciclos.findIndex((c) => c.id === b.cicloId);
                        if (idxA !== -1 && idxB !== -1 && idxA !== idxB) {
                          return idxA - idxB;
                        }
                        return a.cicloNome.localeCompare(b.cicloNome, "pt-BR", {
                          numeric: true,
                        });
                      });

                      const fallbackCycleColors = ["#10B981", "#3B82F6", "#F59E0B", "#8B5CF6"];
                      const normalizeHex = (raw: string, fallback: string) => {
                        const clean = (raw || "").trim();
                        if (/^#[0-9a-fA-F]{6}$/.test(clean)) return clean;
                        if (/^#[0-9a-fA-F]{3}$/.test(clean)) {
                          return `#${clean[1]}${clean[1]}${clean[2]}${clean[2]}${clean[3]}${clean[3]}`;
                        }
                        return fallback;
                      };

                      return cycleGroups.map((group, groupIdx) => {
                        const defaultHex =
                          group.cicloId === "sem-ciclo"
                            ? "#64748B"
                            : fallbackCycleColors[groupIdx % fallbackCycleColors.length]!;
                        const cycleColor = normalizeHex(group.cicloCor, defaultHex);
                        const sortedGroupPlans = [...group.plans].sort((a, b) =>
                          (a.pivo_talhao_codigo || a.cultura_nome || "").localeCompare(
                            b.pivo_talhao_codigo || b.cultura_nome || "",
                            "pt-BR",
                            { numeric: true }
                          )
                        );
                        const cycleTotalHa = sortedGroupPlans.reduce(
                          (acc, p) => acc + Number(p.area_planejada_ha || 0),
                          0
                        );
                        const cyclePct =
                          fieldArea > 0 ? Math.round((cycleTotalHa / fieldArea) * 100) : 100;

                        return (
                          <div
                            key={group.cicloId}
                            className="rounded-xl border overflow-hidden shadow-2xs"
                            style={{
                              borderColor: `${cycleColor}55`,
                              backgroundColor: `${cycleColor}0A`,
                            }}
                          >
                            {/* Cabeçalho de Separação do Ciclo */}
                            <div
                              className="px-3 py-1.5 border-b flex flex-wrap items-center justify-between gap-2"
                              style={{
                                backgroundColor: `${cycleColor}1A`,
                                borderBottomColor: `${cycleColor}35`,
                              }}
                            >
                              <div className="flex items-center gap-2.5 flex-wrap">
                                <Badge
                                  variant="outline"
                                  className="text-xs font-bold px-2.5 py-0.5 gap-1.5 shadow-2xs"
                                  style={{
                                    backgroundColor: `${cycleColor}24`,
                                    borderColor: `${cycleColor}55`,
                                    color: cycleColor,
                                  }}
                                >
                                  <span
                                    className="size-2 rounded-full shrink-0"
                                    style={{ backgroundColor: cycleColor }}
                                  />
                                  <Clock className="size-3" />
                                  {group.cicloNome}
                                </Badge>

                                <span className="text-xs font-medium text-muted-foreground">
                                  {sortedGroupPlans.length}{" "}
                                  {sortedGroupPlans.length === 1
                                    ? "cultura planejada"
                                    : "culturas planejadas"}
                                </span>
                              </div>

                              <div className="flex items-center gap-2.5 flex-wrap">
                                <div className="flex items-center gap-1.5 text-xs bg-background/80 px-2.5 py-1 rounded-lg border border-border/60">
                                  <span className="text-muted-foreground">Total no ciclo:</span>
                                  <strong className="font-mono text-foreground">
                                    {cycleTotalHa.toFixed(2)} ha
                                  </strong>
                                  {fieldArea > 0 && (
                                    <span
                                      className={`text-[11px] font-mono font-semibold ${Math.abs(cycleTotalHa - fieldArea) <= 0.5
                                          ? "text-emerald-600 dark:text-emerald-400"
                                          : "text-amber-600 dark:text-amber-400"
                                        }`}
                                    >
                                      ({cyclePct}% do talhão)
                                    </span>
                                  )}
                                </div>

                                {canCreateAnyPlan && group.cicloId !== "sem-ciclo" && (
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => handleAddDraftRow(field, group.cicloId)}
                                    className="h-7 px-2 text-[11px] font-semibold gap-1 text-foreground hover:bg-background/80 cursor-pointer"
                                    title={`Adicionar nova cultura diretamente no ${group.cicloNome}`}
                                  >
                                    <Plus className="size-3" />
                                    + Cultura neste Ciclo
                                  </Button>
                                )}
                              </div>
                            </div>

                            {/* Grid de Culturas exclusivas deste Ciclo */}
                            <div className="p-2.5 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5">
                              {sortedGroupPlans.map((plan) => {
                                const cropColor = plan.cultura_cor || "#10b981";
                                const planArea = Number(plan.area_planejada_ha || 0);
                                const percentOfPivot =
                                  fieldArea > 0 ? ((planArea / fieldArea) * 100).toFixed(0) : 100;

                                return (
                                  <div
                                    key={plan.id}
                                    className="p-2.5 rounded-lg border border-border/80 bg-card hover:border-primary/30 transition-all flex flex-col justify-between gap-2 shadow-xs"
                                  >
                                    <div className="flex items-start justify-between gap-2">
                                      <div className="flex items-start gap-2 min-w-0">
                                        {(() => {
                                          const cropObj = crops.find((c) => c.id === plan.cultura);
                                          if (cropObj?.imagem) {
                                            return (
                                              <img
                                                src={cropObj.imagem}
                                                alt={plan.cultura_nome || "Cultura"}
                                                className="size-8 rounded-md object-cover border border-border shrink-0 bg-muted shadow-2xs"
                                              />
                                            );
                                          }
                                          return (
                                            <div
                                              className="size-8 rounded-md grid place-items-center shrink-0 border border-border/80 text-white shadow-2xs"
                                              style={{ backgroundColor: cropColor }}
                                            >
                                              <Sprout className="size-4" />
                                            </div>
                                          );
                                        })()}
                                        <div className="space-y-0.5">
                                          <div className="flex items-center gap-2 flex-wrap">
                                            <span className="font-bold text-sm text-foreground">
                                              {plan.cultura_nome}
                                            </span>
                                            {plan.variedade_descricao && (
                                              <Badge
                                                variant="outline"
                                                className="text-[10px] font-semibold bg-primary/10 text-primary border-primary/20"
                                              >
                                                <Dna className="size-2.5 mr-1" />
                                                {plan.variedade_descricao}
                                              </Badge>
                                            )}
                                            {(plan.parceiro_nome || plan.parceiro) && (
                                              <Badge
                                                variant="outline"
                                                className="text-[10px] font-semibold bg-blue-500/10 text-blue-600 border-blue-500/20 gap-1 py-0.5"
                                              >
                                                {plan.parceiro_logo ? (
                                                  <img
                                                    src={plan.parceiro_logo}
                                                    alt={plan.parceiro_nome || "Parceiro"}
                                                    className="size-3.5 rounded object-contain"
                                                  />
                                                ) : (
                                                  <Handshake className="size-3" />
                                                )}
                                                {plan.parceiro_nome || "Parceiro"}
                                              </Badge>
                                            )}
                                          </div>

                                          <div className="text-xs text-muted-foreground flex items-center gap-2 flex-wrap">
                                            {plan.pivo_talhao_codigo && (
                                              <Badge
                                                variant="outline"
                                                className="text-[10px] font-mono font-semibold bg-primary/10 text-primary border-primary/20"
                                              >
                                                <Grid3x3 className="size-2.5 mr-1" />
                                                {plan.pivo_talhao_codigo}
                                              </Badge>
                                            )}
                                            <span>
                                              Plantio: {formatDateBR(plan.data_plantio)} · Colheita: {formatDateBR(plan.data_colheita_prevista)}
                                            </span>
                                          </div>
                                        </div>
                                      </div>

                                      {/* Área da Cultura */}
                                      <div className="text-right shrink-0">
                                        <div className="font-mono font-bold text-sm text-foreground">
                                          {planArea.toFixed(2)} ha
                                        </div>
                                        <div className="text-[10px] text-muted-foreground">
                                          {percentOfPivot}% do talhão
                                        </div>
                                      </div>
                                    </div>

                                    {/* Barra de Ações da Cultura */}
                                    <div className="pt-1.5 border-t border-border/40 flex items-center justify-between text-[11px]">
                                      <div className="flex items-center gap-1.5 flex-wrap">
                                        {(() => {
                                          const linkedPt = pivotsTalhao.find((item) => item.id === plan.pivo_talhao);
                                          const hasCustomShape = Boolean(
                                            linkedPt?.geojson_geometria?.coordinates?.[0] &&
                                            Array.isArray(linkedPt.geojson_geometria.coordinates[0]) &&
                                            linkedPt.geojson_geometria.coordinates[0].length >= 3
                                          );
                                          return hasCustomShape ? (
                                            <Badge variant="outline" className="text-[9.5px] font-semibold bg-emerald-500/10 text-emerald-600 border-emerald-500/30 gap-0.5 py-0 px-1.5">
                                              <Sparkles className="size-2.5" />
                                              Shape Próprio
                                            </Badge>
                                          ) : null;
                                        })()}
                                      </div>

                                      <div className="flex items-center gap-0.5">
                                        <TooltipProvider delayDuration={150}>
                                          <Tooltip>
                                            <TooltipTrigger asChild>
                                              <Button
                                                type="button"
                                                size="sm"
                                                variant="ghost"
                                                onClick={() => setHistoryPlan(plan)}
                                                className="h-6 px-1.5 text-[11px] text-muted-foreground hover:text-primary cursor-pointer"
                                                aria-label="Histórico Alterações"
                                              >
                                                <History className="size-3.5" />
                                              </Button>
                                            </TooltipTrigger>
                                            <TooltipContent side="top" className="text-[11px] font-medium px-2.5 py-1">
                                              Histórico Alterações
                                            </TooltipContent>
                                          </Tooltip>
                                        </TooltipProvider>

                                        {canEdit("planejamento") && (
                                          <Button
                                            type="button"
                                            size="sm"
                                            variant="ghost"
                                            disabled={!canEditPlanInStatus(plan.status)}
                                            onClick={() => handleOpenInlineAdd(field, plan)}
                                            className="h-6 px-1.5 text-[11px] text-muted-foreground hover:text-foreground disabled:opacity-40 disabled:cursor-not-allowed"
                                            title={
                                              canEditPlanInStatus(plan.status)
                                                ? "Editar dados desta linha"
                                                : `Sem permissão para alterar planejamentos com status "${statusOptions.find((s) => s.id === plan.status)?.label || plan.status}"`
                                            }
                                          >
                                            {canEditPlanInStatus(plan.status) ? (
                                              <Edit2 className="size-3 mr-1" />
                                            ) : (
                                              <Lock className="size-3 mr-1" />
                                            )}
                                            Editar
                                          </Button>
                                        )}

                                        {canDelete("planejamento") && (
                                          <Button
                                            type="button"
                                            size="sm"
                                            variant="ghost"
                                            disabled={!canDeletePlanInStatus(plan.status)}
                                            onClick={() => handleRequestDeletePlan(plan)}
                                            className="h-6 px-1.5 text-[11px] text-muted-foreground hover:text-destructive cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                                            title={
                                              canDeletePlanInStatus(plan.status)
                                                ? "Remover cultura do talhão"
                                                : `Sem permissão para excluir planejamentos com status "${statusOptions.find((s) => s.id === plan.status)?.label || plan.status}"`
                                            }
                                          >
                                            <Trash2 className="size-3" />
                                          </Button>
                                        )}
                                      </div>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        );
                      });
                    })()}
                  </div>
                  )}
                </div>
              </Card>
            );
          })
        )}
      </div>
      </RefreshingOverlay>

      {/* Modal Unificado de Edição de Shape e Divisão de Talhão da Cultura */}
      {cultureShapeModalOpen && targetPlanForShape && targetFieldForShape && (
        <CultureShapeModal
          isOpen={cultureShapeModalOpen}
          onClose={() => setCultureShapeModalOpen(false)}
          onSuccess={() => {
            loadPlanningData(true);
            setCultureShapeModalOpen(false);
          }}
          plan={targetPlanForShape}
          talhaoFisico={targetFieldForShape}
          singleCultureOnly={shapeEditMode === "culture"}
          siblingPlans={
            shapeEditMode === "cycle"
              ? plans.filter((p) => {
                if (p.ciclo !== targetPlanForShape.ciclo) return false;
                if (p.talhao === targetFieldForShape.id) return true;
                if (p.pivo_talhao) {
                  const pt = pivotsTalhao.find((item) => item.id === p.pivo_talhao);
                  if (pt?.pivo_fisico === targetFieldForShape.id) return true;
                }
                return false;
              })
              : []
          }
          fazendaNome={farms.find((f) => f.id === targetFieldForShape.fazenda)?.nome}
          safraNome={seasons.find((s) => s.id === (safraFilters[0] || seasons[0]?.id))?.nome}
          cicloId={targetPlanForShape.ciclo}
          cicloNome={
            targetPlanForShape.ciclo_descricao ||
            ciclos.find((c) => c.id === targetPlanForShape.ciclo)?.descricao
          }
          crops={crops}
          variedades={variedades}
          pivotsTalhao={pivotsTalhao}
        />
      )}

      {/* Modal de Pré-visualização KML do Talhão Físico */}
      {kmlPreviewItem && (
        <KmlPreviewModal
          isOpen={Boolean(kmlPreviewItem)}
          onClose={() => setKmlPreviewItem(null)}
          title={kmlPreviewItem.title}
          kmlNome={kmlPreviewItem.kmlNome}
          areaHa={kmlPreviewItem.areaHa}
          center={kmlPreviewItem.center}
          geojsonGeometria={kmlPreviewItem.geojsonGeometria}
          fazendaNome={kmlPreviewItem.fazendaNome}
        />
      )}

      {/* Modal Bonito de Confirmação de Exclusão de Cultura */}
      <AlertDialog open={deleteModalOpen} onOpenChange={setDeleteModalOpen}>
        <AlertDialogContent className="max-w-md">
          <AlertDialogHeader>
            <div className="size-11 rounded-xl bg-destructive/10 text-destructive grid place-items-center mb-1">
              <Trash2 className="size-5" />
            </div>
            <AlertDialogTitle className="text-lg font-bold">
              Remover Cultura do Talhão
            </AlertDialogTitle>
            <AlertDialogDescription className="text-xs text-muted-foreground leading-relaxed">
              Tem certeza que deseja remover o planejamento da cultura{" "}
              <strong className="text-foreground">{planToDelete?.cultura_nome || "selecionada"}</strong>
              {planToDelete?.area_planejada_ha ? ` (${Number(planToDelete.area_planejada_ha).toFixed(2)} ha)` : ""}?
              Essa ação removerá a alocação do talhão e limpará o sub-talhão associado se não estiver em uso.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="gap-2 sm:gap-0">
            <AlertDialogCancel disabled={isDeletingPlan} className="text-xs cursor-pointer">
              Cancelar
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                handleConfirmDeletePlan();
              }}
              disabled={isDeletingPlan}
              className="bg-destructive hover:bg-destructive/90 text-destructive-foreground text-xs font-semibold cursor-pointer gap-1.5"
            >
              {isDeletingPlan && <Loader2 className="size-3.5 animate-spin" />}
              {isDeletingPlan ? "Removendo..." : "Sim, Remover Cultura"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Modal de Histórico / Timeline de Alterações do Planejamento */}
      <PlanHistoryModal
        plan={historyPlan}
        isOpen={Boolean(historyPlan)}
        onClose={() => setHistoryPlan(null)}
      />

      {/* Modal de Sincronização de Planejamento via API Externa */}
      <SincronizacaoModal
        open={isSyncModalOpen}
        onOpenChange={setIsSyncModalOpen}
        entidade="planejamento"
        titulo="Sincronização de Planejamento Agrícola"
        descricao="Consulte e selecione os planejamentos agrícolas retornados pela API externa para importar no sistema."
        colunas={[
          {
            header: "Talhão",
            accessor: (it: any) => (
              <div>
                <span className="font-semibold text-foreground">
                  {it["pivo_talhao_codigo"] || it["talhao_fisico_codigo"] || "—"}
                </span>
                {it["talhao_fisico_codigo"] && it["pivo_talhao_codigo"] && (
                  <span className="text-[10px] text-muted-foreground block">
                    Físico: {it["talhao_fisico_codigo"]}
                  </span>
                )}
              </div>
            ),
          },
          {
            header: "Cultura / Variedade",
            accessor: (it: any) => (
              <div>
                <span className="font-semibold text-foreground">{it["cultura_id_externo"] || "—"}</span>
                {it["variedade_id_externo"] && (
                  <span className="text-[10px] text-muted-foreground block">{it["variedade_id_externo"]}</span>
                )}
              </div>
            ),
          },
          {
            header: "Safra / Ciclo",
            accessor: (it: any) => (
              <div>
                <span className="text-foreground font-medium">{it["safra_id_externo"] || "—"}</span>
                {it["ciclo_numero"] && (
                  <span className="text-[10px] text-muted-foreground block">Ciclo {it["ciclo_numero"]}</span>
                )}
              </div>
            ),
          },
          {
            header: "Período Previsto",
            accessor: (it: any) => (
              <div className="text-[11px] font-mono text-muted-foreground">
                <span>{it["data_plantio"] || "—"}</span> &rarr; <span>{it["data_colheita_prevista"] || "—"}</span>
              </div>
            ),
          },
          {
            header: "Área (ha)",
            accessor: (it: any) => (
              <span className="font-mono text-foreground font-medium">
                {it["area_planejada_ha"] ? `${Number(it["area_planejada_ha"]).toFixed(2)} ha` : "—"}
              </span>
            ),
          },
        ]}
        onSuccess={() => {
          loadPlanningData(true);
        }}
      />

      {/* Modal de Permissões Específicas da Tela de Planejamento (Admin) */}
      <PlanningPermissionsModal
        open={permissionsModalOpen}
        onOpenChange={setPermissionsModalOpen}
        onSaved={() => {
          loadMyPlanningPermissions();
        }}
      />
    </div>
  );
}
