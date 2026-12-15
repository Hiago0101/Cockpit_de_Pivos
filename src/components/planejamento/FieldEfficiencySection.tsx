import React, { Fragment, useMemo, useState, useEffect } from "react";
import {
  type FieldEfficiencyResponse,
  type FieldCycleMetricMode,
  type FieldCyclePlotRow,
} from "@/services/api";
import {
  CalculationAuditModal,
  getUnitTerms,
  type AuditTarget,
} from "./CalculationAuditModal";
import { StatusBadge } from "./StatusBadge";
import { DataTablePagination } from "@/components/common/DataTablePagination";
import { SearchableFilterSelect } from "@/components/common/SearchableFilterSelect";
import { IndeterminateProgressBar, RefreshingOverlay } from "@/components/common/RefreshingOverlay";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpDown,
  BarChart3,
  Building2,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Droplets,
  Eye,
  Info,
  Layers,
  MapPin,
  RefreshCw,
  Search,
  Sprout,
  Sun,
  TrendingUp,
} from "lucide-react";

interface FieldEfficiencySectionProps {
  data: FieldEfficiencyResponse | null | undefined;
  loading: boolean;
  incluirSemPlanejamento: boolean;
  onIncluirSemPlanejamentoChange: (val: boolean) => void;
  selectedStatuses: string[];
  onSelectedStatusesChange: (statuses: string[]) => void;
  isOnlyPivot?: boolean;
}

type ViewMode = "safra" | "ociosidade" | "evolucao";
type HierarchyLevel = "empresa" | "fazenda" | "talhao_fisico" | "talhao";

const STATUS_FILTER_OPTIONS = [
  { code: "RASCUNHO", label: "Rascunho", activeClass: "bg-slate-500/15 text-slate-800 dark:text-slate-200 border-slate-500/40" },
  { code: "PLANEJADO", label: "Planejado", activeClass: "bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-500/40" },
  { code: "FINALIZADO", label: "Plantado", activeClass: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/40" },
  { code: "COLHIDO", label: "Colhido", activeClass: "bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/40" },
  { code: "CANCELADO", label: "Cancelado", activeClass: "bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/40" },
] as const;

const DEFAULT_EFF_STATUSES = ["FINALIZADO", "COLHIDO"];

const BAND_STYLES: Record<
  string,
  { bar: string; badge: string; text: string }
> = {
  "0": {
    bar: "bg-slate-400 dark:bg-slate-600",
    badge: "bg-slate-500/12 text-slate-700 dark:text-slate-300 border-slate-500/30",
    text: "text-slate-600 dark:text-slate-400",
  },
  "0_1": {
    bar: "bg-amber-500",
    badge: "bg-amber-500/12 text-amber-700 dark:text-amber-300 border-amber-500/30",
    text: "text-amber-600 dark:text-amber-400",
  },
  "1_2": {
    bar: "bg-sky-500",
    badge: "bg-sky-500/12 text-sky-700 dark:text-sky-300 border-sky-500/30",
    text: "text-sky-600 dark:text-sky-400",
  },
  "2_3": {
    bar: "bg-emerald-500",
    badge: "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/30",
    text: "text-emerald-600 dark:text-emerald-400",
  },
  "3_plus": {
    bar: "bg-teal-600",
    badge: "bg-teal-500/15 text-teal-700 dark:text-teal-300 border-teal-500/30",
    text: "text-teal-600 dark:text-teal-400",
  },
};

function fmtNum(val: number | null | undefined, dec = 2): string {
  if (val == null || Number.isNaN(Number(val))) return "—";
  return Number(val).toLocaleString("pt-BR", {
    minimumFractionDigits: dec,
    maximumFractionDigits: dec,
  });
}

function fmtDateBR(iso: string | null | undefined): string {
  if (!iso) return "—";
  const parts = iso.slice(0, 10).split("-");
  if (parts.length !== 3) return iso;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

function getCycleColorClass(val: number): string {
  if (val <= 0) return "text-slate-500 dark:text-slate-400";
  if (val < 1) return "text-amber-600 dark:text-amber-400";
  if (val < 2) return "text-sky-600 dark:text-sky-400";
  return "text-emerald-600 dark:text-emerald-400";
}

function DeltaPill({ delta }: { delta: number | null | undefined }) {
  if (delta == null) {
    return <span className="text-[11px] text-muted-foreground">—</span>;
  }
  if (Math.abs(delta) < 0.005) {
    return (
      <span className="inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-mono font-semibold bg-muted text-muted-foreground">
        0,00
      </span>
    );
  }
  const positive = delta > 0;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[10px] font-mono font-semibold",
        positive
          ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
          : "bg-rose-500/15 text-rose-700 dark:text-rose-300"
      )}
    >
      {positive ? "↑" : "↓"} {positive ? "+" : ""}
      {fmtNum(delta, 2)}
    </span>
  );
}

export function FieldEfficiencySection({
  data,
  loading,
  incluirSemPlanejamento,
  onIncluirSemPlanejamentoChange,
  selectedStatuses,
  onSelectedStatusesChange,
  isOnlyPivot = false,
}: FieldEfficiencySectionProps) {
  const [metricMode, setMetricMode] = useState<FieldCycleMetricMode>("proporcional");
  const [viewMode, setViewMode] = useState<ViewMode>("safra");
  const [level, setLevel] = useState<HierarchyLevel>("empresa");

  // Filtros locais das tabelas de talhões físicos/lógicos e matriz de evolução
  const [searchPlot, setSearchPlot] = useState("");
  const [farmFiltersLocal, setFarmFiltersLocal] = useState<string[]>([]);
  const [physicalFiltersLocal, setPhysicalFiltersLocal] = useState<string[]>([]);
  const [bandFilter, setBandFilter] = useState<string>("TODAS");
  const [plotSortField, setPlotSortField] = useState<"ciclo" | "ocupacao" | "area" | "codigo">("ciclo");
  const [plotSortDesc, setPlotSortDesc] = useState<boolean>(true);
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(15);

  // Modal de Memória de Cálculo Auditável
  const [auditTarget, setAuditTarget] = useState<AuditTarget | null>(null);
  // Expansão inline na tabela de Talhões Lógicos (Nível Ciclos → Nível Culturas/Variedades)
  const [expandedPlotRows, setExpandedPlotRows] = useState<Record<string, boolean>>({});
  const [expandedPlotCycleKeys, setExpandedPlotCycleKeys] = useState<Record<string, boolean>>({});
  // Safras ocultadas manualmente nas tabelas e gráficos de Evolução entre Safras (null = padrão das últimas 5 safras)
  const [hiddenEvolSafraIds, setHiddenEvolSafraIds] = useState<string[] | null>(null);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchPlot, farmFiltersLocal, physicalFiltersLocal, bandFilter, metricMode, viewMode, level, data?.timestamp]);

  const toggleStatusFilter = (code: string) => {
    if (selectedStatuses.includes(code)) {
      onSelectedStatusesChange(selectedStatuses.filter((s) => s !== code));
    } else {
      onSelectedStatusesChange([...selectedStatuses, code]);
    }
  };

  const isDefaultStatuses =
    selectedStatuses.length === DEFAULT_EFF_STATUSES.length &&
    DEFAULT_EFF_STATUSES.every((s) => selectedStatuses.includes(s));

  const metricKey = metricMode === "proporcional" ? "ciclo_proporcional" : "ciclo_colheita";
  const altMetricKey = metricMode === "proporcional" ? "ciclo_colheita" : "ciclo_proporcional";

  const consolidado = data?.resumo_empresa?.consolidado;
  const empresas = data?.resumo_empresa?.empresas ?? [];
  const fazendas = data?.por_fazenda ?? [];
  const talhoesFisicos = data?.por_talhao_fisico ?? [];
  const talhoes = data?.por_talhao ?? [];
  const evol = data?.evolucao_safras;
  const safrasEvol = evol?.safras ?? [];
  const defaultHiddenEvolSafraIds = useMemo(
    () => (safrasEvol.length > 5 ? safrasEvol.slice(0, -5).map((s) => s.id) : []),
    [safrasEvol]
  );
  const effectiveHiddenEvolSafraIds = hiddenEvolSafraIds ?? defaultHiddenEvolSafraIds;
  const visibleSafrasEvol = useMemo(() => {
    const hiddenSet = new Set(effectiveHiddenEvolSafraIds);
    const filtered = safrasEvol.filter((sf) => !hiddenSet.has(sf.id));
    return filtered.length > 0 ? filtered : safrasEvol;
  }, [safrasEvol, effectiveHiddenEvolSafraIds]);

  const isShowingLast5 =
    safrasEvol.length > 5 &&
    effectiveHiddenEvolSafraIds.length === defaultHiddenEvolSafraIds.length &&
    defaultHiddenEvolSafraIds.every((id) => effectiveHiddenEvolSafraIds.includes(id));

  const toggleEvolSafraVisibility = (safraId: string) => {
    setHiddenEvolSafraIds((prev) => {
      const current = prev ?? defaultHiddenEvolSafraIds;
      if (current.includes(safraId)) {
        return current.filter((id) => id !== safraId);
      }
      // Garante que pelo menos 1 safra permaneça visível
      const remaining = safrasEvol.filter((sf) => sf.id !== safraId && !current.includes(sf.id));
      if (remaining.length === 0) {
        return current;
      }
      return [...current, safraId];
    });
  };

  const computeVisibleEvolStats = (
    porSafra: Record<string, { ciclo_proporcional: number; ciclo_colheita: number }>
  ): { media: number; delta: number | null } => {
    const vals: number[] = [];
    for (const sf of visibleSafrasEvol) {
      const cell = porSafra[sf.id];
      if (cell != null && typeof cell[metricKey] === "number") {
        vals.push(cell[metricKey]);
      }
    }
    const media = vals.length > 0 ? vals.reduce((acc, v) => acc + v, 0) / vals.length : 0;
    const delta = vals.length >= 2 ? vals[vals.length - 1]! - vals[vals.length - 2]! : null;
    return { media, delta };
  };

  const onlyPivot = useMemo(() => {
    if (isOnlyPivot) return true;
    return (
      talhoes.length > 0 &&
      talhoes.every(
        (p) => p.condicao_irrigacao === "IRRIGADO" && p.tipo_irrigacao === "PIVO"
      )
    );
  }, [isOnlyPivot, talhoes]);

  const terms = useMemo(() => getUnitTerms(onlyPivot), [onlyPivot]);

  // Fazendas disponíveis para SearchableFilterSelect local
  const localFarmOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const f of fazendas) {
      map.set(f.fazenda_id || f.id, f.fazenda_nome || f.nome);
    }
    for (const f of evol?.por_fazenda ?? []) {
      map.set(f.fazenda_id, f.fazenda_nome);
    }
    return Array.from(map.entries())
      .sort((a, b) => a[1].localeCompare(b[1]))
      .map(([id, label]) => ({ id, label }));
  }, [fazendas, evol?.por_fazenda]);

  // Talhões Físicos disponíveis para SearchableFilterSelect local no nível Talhão Lógico
  const localPhysicalOptions = useMemo(() => {
    const map = new Map<string, { label: string; sublabel?: string }>();
    const farmSet = new Set(farmFiltersLocal);
    for (const tf of talhoesFisicos) {
      if (farmSet.size > 0 && tf.fazenda_id && !farmSet.has(tf.fazenda_id)) continue;
      const id = tf.talhao_fisico_id || tf.id;
      map.set(id, {
        label: tf.talhao_fisico_codigo || tf.nome,
        sublabel: tf.fazenda_nome,
      });
    }
    for (const tf of evol?.por_talhao_fisico ?? []) {
      if (farmSet.size > 0 && !farmSet.has(tf.fazenda_id)) continue;
      if (!map.has(tf.talhao_fisico_id)) {
        map.set(tf.talhao_fisico_id, {
          label: tf.talhao_fisico_codigo,
          sublabel: tf.fazenda_nome,
        });
      }
    }
    return Array.from(map.entries())
      .map(([id, meta]) => ({ id, label: meta.label, sublabel: meta.sublabel }))
      .sort((a, b) => a.label.localeCompare(b.label, undefined, { numeric: true }));
  }, [talhoesFisicos, evol?.por_talhao_fisico, farmFiltersLocal]);

  // Talhões Físicos filtrados e ordenados (Visão da Safra)
  const filteredFisicos = useMemo(() => {
    const q = searchPlot.trim().toLowerCase();
    const farmSet = new Set(farmFiltersLocal);
    const list = talhoesFisicos.filter((tf) => {
      if (farmSet.size > 0 && tf.fazenda_id && !farmSet.has(tf.fazenda_id)) {
        return false;
      }
      if (!q) return true;
      return [
        tf.talhao_fisico_codigo,
        tf.nome,
        tf.fazenda_nome,
        tf.empresa_nome,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
        .includes(q);
    });

    return [...list].sort((a, b) => {
      let cmp = 0;
      if (plotSortField === "ciclo") {
        cmp = a[metricKey] - b[metricKey];
      } else if (plotSortField === "ocupacao") {
        cmp = a.taxa_ocupacao_pct - b.taxa_ocupacao_pct;
      } else if (plotSortField === "area") {
        cmp = a.area_cadastrada_ha - b.area_cadastrada_ha;
      } else {
        cmp = (a.talhao_fisico_codigo || a.nome).localeCompare(
          b.talhao_fisico_codigo || b.nome,
          undefined,
          { numeric: true }
        );
      }
      if (cmp === 0) {
        cmp = (a.talhao_fisico_codigo || a.nome).localeCompare(
          b.talhao_fisico_codigo || b.nome,
          undefined,
          { numeric: true }
        );
      }
      return plotSortDesc ? -cmp : cmp;
    });
  }, [talhoesFisicos, searchPlot, farmFiltersLocal, metricKey, plotSortField, plotSortDesc]);

  // Talhões Lógicos filtrados e ordenados (Visão da Safra)
  const filteredTalhoes = useMemo(() => {
    const q = searchPlot.trim().toLowerCase();
    const farmSet = new Set(farmFiltersLocal);
    const physSet = new Set(physicalFiltersLocal);
    const list = talhoes.filter((t) => {
      if (farmSet.size > 0 && !farmSet.has(t.fazenda_id)) {
        return false;
      }
      if (physSet.size > 0 && !physSet.has(t.talhao_fisico_id)) {
        return false;
      }
      const faixa = metricMode === "proporcional" ? t.faixa_proporcional : t.faixa_colheita;
      if (bandFilter !== "TODAS" && faixa !== bandFilter) {
        return false;
      }
      if (!q) return true;
      return [
        t.pivo_talhao_codigo,
        t.talhao_fisico_codigo,
        t.fazenda_nome,
        t.safra_nome,
        ...t.culturas,
        ...t.ciclos_agricolas.map((c) => c.descricao),
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
        .includes(q);
    });

    const sorted = [...list].sort((a, b) => {
      let cmp = 0;
      if (plotSortField === "ciclo") {
        cmp = a[metricKey] - b[metricKey];
      } else if (plotSortField === "ocupacao") {
        cmp = a.taxa_ocupacao_pct - b.taxa_ocupacao_pct;
      } else if (plotSortField === "area") {
        cmp = a.area_cadastrada_ha - b.area_cadastrada_ha;
      } else {
        cmp = a.pivo_talhao_codigo.localeCompare(b.pivo_talhao_codigo, undefined, { numeric: true });
      }
      if (cmp === 0) {
        cmp = a.pivo_talhao_codigo.localeCompare(b.pivo_talhao_codigo, undefined, { numeric: true });
      }
      return plotSortDesc ? -cmp : cmp;
    });

    return sorted;
  }, [talhoes, searchPlot, farmFiltersLocal, physicalFiltersLocal, bandFilter, metricMode, metricKey, plotSortField, plotSortDesc]);

  // Talhões Físicos filtrados (Modo Evolução entre Safras)
  const filteredEvolFisicos = useMemo(() => {
    const rows = evol?.por_talhao_fisico ?? [];
    const q = searchPlot.trim().toLowerCase();
    const farmSet = new Set(farmFiltersLocal);
    return rows.filter((tf) => {
      if (farmSet.size > 0 && !farmSet.has(tf.fazenda_id)) {
        return false;
      }
      if (!q) return true;
      return [tf.talhao_fisico_codigo, tf.fazenda_nome]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
        .includes(q);
    });
  }, [evol?.por_talhao_fisico, searchPlot, farmFiltersLocal]);

  // Talhões Lógicos filtrados (Modo Evolução entre Safras)
  const filteredEvolTalhoes = useMemo(() => {
    const rows = evol?.por_talhao ?? [];
    const q = searchPlot.trim().toLowerCase();
    const farmSet = new Set(farmFiltersLocal);
    const physSet = new Set(physicalFiltersLocal);
    return rows.filter((t) => {
      if (farmSet.size > 0 && !farmSet.has(t.fazenda_id)) {
        return false;
      }
      if (physSet.size > 0 && !physSet.has(t.talhao_fisico_id)) {
        return false;
      }
      if (!q) return true;
      return [
        t.pivo_talhao_codigo,
        t.talhao_fisico_codigo,
        t.fazenda_nome,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
        .includes(q);
    });
  }, [evol?.por_talhao, searchPlot, farmFiltersLocal, physicalFiltersLocal]);

  const activeListLength =
    level === "talhao_fisico"
      ? viewMode === "safra"
        ? filteredFisicos.length
        : filteredEvolFisicos.length
      : viewMode === "safra"
        ? filteredTalhoes.length
        : filteredEvolTalhoes.length;
  const totalPages = Math.ceil(activeListLength / pageSize) || 1;
  const paginatedFisicos = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredFisicos.slice(start, start + pageSize);
  }, [filteredFisicos, currentPage, pageSize]);

  const paginatedEvolFisicos = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredEvolFisicos.slice(start, start + pageSize);
  }, [filteredEvolFisicos, currentPage, pageSize]);

  const paginatedTalhoes = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredTalhoes.slice(start, start + pageSize);
  }, [filteredTalhoes, currentPage, pageSize]);

  const paginatedEvolTalhoes = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredEvolTalhoes.slice(start, start + pageSize);
  }, [filteredEvolTalhoes, currentPage, pageSize]);

  // Último delta da empresa na evolução (para exibir no card KPI)
  const latestCompanyEvolutionDelta = useMemo(() => {
    const pts = evol?.consolidado ?? [];
    if (pts.length < 2) return null;
    const selectedPt = [...pts].reverse().find((p) => p.selecionada_no_filtro) || pts[pts.length - 1];
    return metricMode === "proporcional"
      ? selectedPt.delta_proporcional
      : selectedPt.delta_colheita;
  }, [evol?.consolidado, metricMode]);

  const togglePlotSort = (field: "ciclo" | "ocupacao" | "area" | "codigo") => {
    if (plotSortField === field) {
      setPlotSortDesc((d) => !d);
    } else {
      setPlotSortField(field);
      setPlotSortDesc(field !== "codigo");
    }
  };

  if (loading && !data) {
    return (
      <div className="rounded-xl border border-border bg-card py-16 text-center text-xs text-muted-foreground flex flex-col items-center gap-2">
        <RefreshCw className="size-5 animate-spin text-primary" />
        <span>Calculando Ciclo {terms.dosPluralCap} e evolução histórica entre safras...</span>
      </div>
    );
  }

  if (!data || !consolidado) {
    return (
      <div className="rounded-xl border border-border bg-card p-10 text-center text-xs text-muted-foreground">
        Não foi possível carregar os indicadores de Eficiência {terms.dosPluralCap}.
      </div>
    );
  }

  const distribuicaoAtiva =
    metricMode === "proporcional"
      ? consolidado.distribuicao_proporcional
      : consolidado.distribuicao_colheita;

  const twoPlusCount =
    metricMode === "proporcional"
      ? consolidado.talhoes_2_plus_proporcional
      : consolidado.talhoes_2_plus_colheita;
  const twoPlusPct =
    metricMode === "proporcional"
      ? consolidado.talhoes_2_plus_proporcional_pct
      : consolidado.talhoes_2_plus_colheita_pct;

  const maxEvolVal = Math.max(
    3.0,
    ...(evol?.consolidado ?? []).map((p) =>
      Math.max(p.ciclo_proporcional, p.ciclo_colheita)
    )
  );

  const disabledIdleByFilter =
    incluirSemPlanejamento && !data.contexto.incluir_sem_planejamento_efetivo;

  // Barra de seleção de nível hierárquico posicionada diretamente acima das tabelas
  const levelSwitcherBar = (
    <div className="rounded-xl border border-border bg-card px-4 py-2.5 shadow-2xs flex flex-wrap items-center justify-between gap-2.5">
      <div className="flex items-center gap-2 flex-wrap">
        <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
          Nível de visualização:
        </span>
        <div className="inline-flex items-center rounded-lg border border-border bg-muted/40 p-0.5 gap-0.5 flex-wrap">
          {(
            [
              { key: "empresa", label: "Empresa", count: empresas.length, icon: Building2 },
              { key: "fazenda", label: "Fazenda", count: fazendas.length, icon: MapPin },
              { key: "talhao_fisico", label: terms.fisico, count: talhoesFisicos.length, icon: Layers },
              { key: "talhao", label: terms.logico, count: talhoes.length, icon: Sprout },
            ] as const
          ).map(({ key, label, count, icon: Icon }, idx) => (
            <React.Fragment key={key}>
              {idx > 0 && (
                <ChevronRight className="size-3 text-muted-foreground/50 shrink-0" />
              )}
              <button
                type="button"
                onClick={() => setLevel(key)}
                className={cn(
                  "inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold transition-all cursor-pointer",
                  level === key
                    ? "bg-background text-primary shadow-xs ring-1 ring-primary/20"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                <Icon className="size-3.5" />
                <span>{label}</span>
                <span
                  className={cn(
                    "text-[10px] font-mono px-1 rounded",
                    level === key
                      ? "bg-primary/10 text-primary"
                      : "bg-muted text-muted-foreground"
                  )}
                >
                  {count}
                </span>
              </button>
            </React.Fragment>
          ))}
        </div>
      </div>

      {(farmFiltersLocal.length > 0 || physicalFiltersLocal.length > 0) && (
        <button
          type="button"
          onClick={() => {
            setFarmFiltersLocal([]);
            setPhysicalFiltersLocal([]);
          }}
          className="text-[11px] font-medium text-primary hover:underline cursor-pointer"
        >
          Limpar filtro de tabela
        </button>
      )}
    </div>
  );

  return (
    <div className="space-y-4">
      {/* Barra Superior de Controles do Indicador (extensível para futuros indicadores de talhões) */}
      <div className="rounded-xl border border-border bg-card shadow-sm overflow-hidden">
        <IndeterminateProgressBar active={loading} />
        <div className="p-4 space-y-3">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <Badge
              variant="outline"
              className="bg-primary/10 text-primary border-primary/30 text-xs font-semibold py-1 px-2.5 gap-1.5"
            >
              <Layers className="size-3.5" />
              Indicador: Ciclo {terms.dosPluralCap}
            </Badge>
            {loading && (
              <Badge
                variant="outline"
                className="text-[11px] gap-1.5 py-0.5 px-2 bg-primary/10 text-primary border-primary/30 font-semibold"
              >
                <RefreshCw className="size-3 animate-spin text-primary" />
                Recalculando...
              </Badge>
            )}

            {data.contexto.janelas_ativas.length > 0 && (
              <span className="text-[11px] text-muted-foreground flex items-center gap-1">
                <Calendar className="size-3.5 text-primary/80" />
                {data.contexto.janelas_ativas
                  .map(
                    (j) =>
                      `${j.nome} (${fmtDateBR(j.data_inicio)} a ${fmtDateBR(j.data_fim)} · ${j.dias_janela}d)`
                  )
                  .join(" | ")}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Alternador de Modo: Visão da Safra | Ociosidade | Evolução entre Safras */}
            <div className="inline-flex items-center rounded-lg border border-border bg-muted/40 p-0.5 gap-0.5 flex-wrap">
              <button
                type="button"
                onClick={() => setViewMode("safra")}
                className={cn(
                  "px-2.5 py-1 rounded-md text-xs font-semibold transition-all cursor-pointer",
                  viewMode === "safra"
                    ? "bg-background text-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                Visão da Safra
              </button>
              <button
                type="button"
                onClick={() => setViewMode("ociosidade")}
                className={cn(
                  "px-2.5 py-1 rounded-md text-xs font-semibold transition-all cursor-pointer flex items-center gap-1",
                  viewMode === "ociosidade"
                    ? "bg-background text-amber-700 dark:text-amber-300 shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                <Clock className="size-3.5" />
                Ociosidade
                {consolidado.taxa_ociosidade_pct > 0 && (
                  <span className="text-[10px] font-mono px-1 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300">
                    {fmtNum(consolidado.taxa_ociosidade_pct, 1)}%
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() => setViewMode("evolucao")}
                className={cn(
                  "px-2.5 py-1 rounded-md text-xs font-semibold transition-all cursor-pointer flex items-center gap-1",
                  viewMode === "evolucao"
                    ? "bg-background text-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                <TrendingUp className="size-3.5" />
                Evolução entre Safras
                {safrasEvol.length > 1 && (
                  <span className="text-[10px] font-mono px-1 rounded bg-primary/10 text-primary">
                    {safrasEvol.length}
                  </span>
                )}
              </button>
            </div>

            {/* Botão Principal de Memória de Cálculo */}
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8 gap-1.5 text-xs border-primary/40 text-primary hover:bg-primary/5"
              onClick={() =>
                setAuditTarget({
                  level: "consolidado",
                  id: "CONSOLIDADO",
                  safraId: null,
                })
              }
            >
              <Eye className="size-3.5" />
              Detalhar Cálculo
            </Button>
          </div>
        </div>

        {/* Segunda linha de controles: Critério + Toggle Ociosos */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pt-2.5 border-t border-border/60">
          <div className="flex flex-wrap items-center gap-3">
            {/* Critério de cálculo (Coluna J vs Coluna K) */}
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-[11px] font-semibold text-muted-foreground">Critério:</span>
              <div className="inline-flex items-center rounded-lg border border-border bg-muted/40 p-0.5 gap-0.5 flex-wrap">
                <button
                  type="button"
                  onClick={() => setMetricMode("proporcional")}
                  className={cn(
                    "px-2.5 py-1 rounded-md text-[11px] font-semibold transition-all cursor-pointer",
                    metricMode === "proporcional"
                      ? "bg-background text-primary shadow-xs"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                  title="Mede a intensidade real de uso e ocupação do talhão em ciclos dentro da janela da safra (fatia cultivos que cruzam safras pelos dias no período)."
                >
                  Proporcional (Ocupação na Safra)
                </button>
                <button
                  type="button"
                  onClick={() => setMetricMode("colheita")}
                  className={cn(
                    "px-2.5 py-1 rounded-md text-[11px] font-semibold transition-all cursor-pointer",
                    metricMode === "colheita"
                      ? "bg-background text-emerald-600 dark:text-emerald-400 shadow-xs"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                  title="Mede quantos ciclos foram efetivamente colhidos dentro da safra (conta 1,00 integral na safra em que ocorre a colheita)."
                >
                  Por Colheita (Colheitas na Safra)
                </button>
              </div>
            </div>
          </div>

          {/* Toggle de talhões sem planejamento (0,00) */}
          <label
            className="inline-flex items-center gap-2 text-xs text-muted-foreground cursor-pointer select-none"
            title={data.contexto.motivo_base_talhoes}
          >
            <input
              type="checkbox"
              checked={incluirSemPlanejamento}
              onChange={(e) => onIncluirSemPlanejamentoChange(e.target.checked)}
              className="size-3.5 rounded border-border accent-primary cursor-pointer"
            />
            <span className="font-medium text-foreground">
              {terms.semPlanejamento}
            </span>
            {disabledIdleByFilter && (
              <Badge variant="outline" className="text-[10px] py-0 px-1.5 bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/30">
                Filtro Cultura/Parceiro ativo
              </Badge>
            )}
          </label>
        </div>

        {/* Terceira linha: Filtro de Status considerados (Rascunho e Planejado desmarcados por padrão) */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-border/60">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-semibold text-muted-foreground mr-1">
              Status considerados:
            </span>
            {STATUS_FILTER_OPTIONS.map((opt) => {
              const checked = selectedStatuses.includes(opt.code);
              return (
                <button
                  key={opt.code}
                  type="button"
                  onClick={() => toggleStatusFilter(opt.code)}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-[11px] font-semibold transition-all cursor-pointer",
                    checked
                      ? opt.activeClass
                      : "border-border bg-background/60 text-muted-foreground hover:text-foreground hover:bg-muted/40"
                  )}
                >
                  <span
                    className={cn(
                      "inline-grid size-3.5 place-items-center rounded-[3px] border text-[9px] leading-none",
                      checked
                        ? "border-current bg-current/15"
                        : "border-muted-foreground/40 bg-transparent"
                    )}
                  >
                    {checked ? "✓" : ""}
                  </span>
                  {opt.label}
                </button>
              );
            })}
            {!isDefaultStatuses && (
              <button
                type="button"
                onClick={() => onSelectedStatusesChange([...DEFAULT_EFF_STATUSES])}
                className="ml-1 text-[11px] font-medium text-primary hover:underline cursor-pointer"
              >
                Restaurar padrão (Plantado e Colhido)
              </button>
            )}
          </div>
          {selectedStatuses.length === 0 && (
            <span className="text-[11px] font-semibold text-amber-600 dark:text-amber-400">
              Selecione ao menos 1 status para contabilizar cultivos.
            </span>
          )}
        </div>

        {/* Explicação curta do critério selecionado */}
        <div className="rounded-lg bg-muted/30 border border-border/60 px-3 py-1.5 text-[11px] text-muted-foreground flex items-center gap-2">
          <Info className="size-3.5 text-primary shrink-0" />
          {metricMode === "proporcional" ? (
            <span>
              <strong className="text-foreground">Proporcional (Ocupação na Safra):</strong> mede a intensidade de uso {terms.doSingular} em ciclos dentro da janela da safra, rateando cultivos que cruzam safras pelos dias ocupados em cada período.
            </span>
          ) : (
            <span>
              <strong className="text-foreground">Por Colheita (Colheitas na Safra):</strong> mede quantas colheitas completas foram realizadas dentro da safra — cada cultivo conta 1,00 na safra em que é colhido.
            </span>
          )}
        </div>

        {data.contexto.multiplas_safras_ativas && viewMode === "safra" && (
          <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-800 dark:text-amber-200 flex items-center gap-2">
            <Info className="size-3.5 shrink-0" />
            <span>
              Há <strong>{data.contexto.janelas_ativas.length} safras</strong> selecionadas no filtro. Os valores consolidados representam a média por safra/talhão; para comparar uma safra com a outra, use o modo{" "}
              <button
                type="button"
                onClick={() => setViewMode("evolucao")}
                className="underline font-semibold cursor-pointer"
              >
                Evolução entre Safras
              </button>
              .
            </span>
          </div>
        )}
        </div>
      </div>

      <RefreshingOverlay
        isLoading={loading}
        message={`Recalculando eficiência ${terms.dosPlural}...`}
      >
      <div className="space-y-4">
      {/* Cards KPI Principais (5 cards: mantendo Ocupação Temporal e adicionando Taxa de Otimização) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <button
          type="button"
          onClick={() =>
            setAuditTarget({ level: "consolidado", id: "CONSOLIDADO", safraId: null })
          }
          className="rounded-xl border border-border bg-card p-4 shadow-sm text-left hover:border-primary/50 hover:shadow-md transition-all cursor-pointer group"
        >
          <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
            <span className="font-semibold">
              Ciclo {terms.dosPluralCap} ({metricMode === "proporcional" ? "Ocupação" : "Colheitas"})
            </span>
            <Eye className="size-3.5 text-primary opacity-70 group-hover:opacity-100 shrink-0" />
          </div>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <span className={cn("text-2xl font-bold font-mono", getCycleColorClass(consolidado[metricKey]))}>
              {fmtNum(consolidado[metricKey], 2)}
              <span className="text-xs font-sans font-normal text-muted-foreground ml-1">
                ciclos
              </span>
            </span>
            <DeltaPill delta={latestCompanyEvolutionDelta} />
          </div>
          <p className="mt-1 text-[11px] text-muted-foreground flex items-center justify-between gap-2">
            <span>
              {metricMode === "proporcional" ? "Por colheita" : "Proporcional"}:{" "}
              <strong className="text-foreground font-mono">
                {fmtNum(consolidado[altMetricKey], 2)}
              </strong>
            </span>
            <span className="text-primary font-medium group-hover:underline">
              Ver conta →
            </span>
          </p>
        </button>

        {/* Card 2 (mantido): Ocupação Temporal na Safra */}
        <button
          type="button"
          onClick={() =>
            setAuditTarget({ level: "consolidado", id: "CONSOLIDADO", safraId: null })
          }
          className="rounded-xl border border-border bg-card p-4 shadow-sm text-left hover:border-primary/50 hover:shadow-md transition-all cursor-pointer group"
        >
          <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
            <span className="font-semibold">Ocupação Temporal na Safra</span>
            <Clock className="size-4 text-sky-500 shrink-0" />
          </div>
          <div className="mt-2 text-2xl font-bold font-mono text-foreground">
            {fmtNum(consolidado.taxa_ocupacao_pct, 1)}%
          </div>
          <p className="mt-1 text-[11px] text-muted-foreground">
            Média de{" "}
            <strong className="text-foreground font-mono">
              {fmtNum(consolidado.media_dias_ocupados, 0)}
            </strong>{" "}
            de {fmtNum(consolidado.media_dias_janela, 0)} dias ocupados
          </p>
        </button>

        {/* Card 3 (adicionado): Taxa de Otimização & Ociosidade */}
        <button
          type="button"
          onClick={() => setViewMode("ociosidade")}
          className={cn(
            "rounded-xl border bg-card p-4 shadow-sm text-left hover:border-amber-500/60 hover:shadow-md transition-all cursor-pointer group",
            viewMode === "ociosidade" ? "border-amber-500 ring-1 ring-amber-500/25" : "border-border"
          )}
          title="Clique para abrir o ranking e detalhamento completo de onde está a ociosidade"
        >
          <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
            <span className="font-semibold">Taxa de Otimização</span>
            <Badge
              variant="outline"
              className="text-[10px] py-0 px-1.5 font-mono bg-amber-500/12 text-amber-700 dark:text-amber-300 border-amber-500/30"
            >
              Ocios.: {fmtNum(consolidado.taxa_ociosidade_pct, 1)}%
            </Badge>
          </div>
          <div className="mt-2 text-2xl font-bold font-mono text-sky-600 dark:text-sky-400">
            {fmtNum(consolidado.taxa_otimizacao_pct, 1)}%
          </div>
          <p className="mt-1 text-[11px] text-muted-foreground flex items-center justify-between gap-1">
            <span>
              {consolidado.dias_ociosos_totais.toLocaleString("pt-BR")} /{" "}
              {consolidado.dias_disponiveis_totais.toLocaleString("pt-BR")}d ociosos
            </span>
            <span className="text-amber-700 dark:text-amber-300 font-medium group-hover:underline">
              Detalhar →
            </span>
          </p>
        </button>

        <div className="rounded-xl border border-border bg-card p-4 shadow-sm">
          <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
            <span className="font-semibold">{terms.plural} com ≥ 2,0 Ciclos</span>
            <CheckCircle2 className="size-4 text-emerald-500" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold font-mono text-emerald-600 dark:text-emerald-400">
              {twoPlusCount}
            </span>
            <span className="text-xs font-semibold text-muted-foreground">
              ({fmtNum(twoPlusPct, 1)}% da base)
            </span>
          </div>
          <p className="mt-1 text-[11px] text-muted-foreground">
            Média simples:{" "}
            <strong className="text-foreground font-mono">
              {fmtNum(
                metricMode === "proporcional"
                  ? consolidado.ciclo_proporcional_medio_simples
                  : consolidado.ciclo_colheita_medio_simples,
                2
              )}
            </strong>{" "}
            ciclos/{terms.singularLower}
          </p>
        </div>

        <button
          type="button"
          onClick={() =>
            setAuditTarget({ level: "consolidado", id: "CONSOLIDADO", safraId: null })
          }
          className="rounded-xl border border-border bg-card p-4 shadow-sm text-left hover:border-primary/50 hover:shadow-md transition-all cursor-pointer group"
        >
          <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
            <span className="font-semibold">Base & Registros Auditados</span>
            <BarChart3 className="size-4 text-primary" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold font-mono text-foreground">
              {consolidado.talhoes_com_cultivo}
              <span className="text-sm text-muted-foreground font-normal">
                /{consolidado.total_talhoes}
              </span>
            </span>
            <span className="text-xs text-muted-foreground">{terms.pluralLower} ativos</span>
          </div>
          <p className="mt-1 text-[11px] text-muted-foreground flex items-center justify-between gap-2">
            <span>
              {fmtNum(consolidado.area_cadastrada_ha, 1)} ha ·{" "}
              {data.contexto.total_ciclos_considerados ?? data.contexto.total_planos_considerados} ciclos ·{" "}
              {data.contexto.total_planos_considerados} plan.
            </span>
            {data.contexto.total_registros_excluidos > 0 && (
              <span className="text-amber-600 dark:text-amber-400 font-semibold">
                {data.contexto.total_registros_excluidos} fora
              </span>
            )}
          </p>
        </button>
      </div>

      {/* =================================================================== */}
      {/* MODO 1: VISÃO DA SAFRA                                              */}
      {/* =================================================================== */}
      {viewMode === "safra" && (
        <>
          {/* Painel Visual: Distribuição por Faixa + Mini Evolução da Empresa */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Distribuição de Talhões por Faixa de Ciclos */}
            <div className="rounded-xl border border-border bg-card p-4 shadow-sm space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-xs font-bold uppercase tracking-wider text-foreground">
                  Distribuição de {terms.plural} por Faixa de Ciclos
                </h4>
                {bandFilter !== "TODAS" && (
                  <button
                    type="button"
                    onClick={() => setBandFilter("TODAS")}
                    className="text-[11px] text-primary hover:underline cursor-pointer"
                  >
                    Limpar faixa
                  </button>
                )}
              </div>
              <div className="space-y-2">
                {distribuicaoAtiva.map((b) => {
                  const st = BAND_STYLES[b.chave] || BAND_STYLES["1_2"];
                  const isSelected = bandFilter === b.chave;
                  return (
                    <button
                      key={b.chave}
                      type="button"
                      onClick={() => {
                        setBandFilter(isSelected ? "TODAS" : b.chave);
                        setLevel("talhao");
                      }}
                      className={cn(
                        "w-full text-left rounded-lg border px-3 py-2 transition-all cursor-pointer",
                        isSelected
                          ? "border-primary bg-primary/5 ring-1 ring-primary/30"
                          : "border-border/70 bg-muted/15 hover:bg-muted/35"
                      )}
                    >
                      <div className="flex items-center justify-between text-xs mb-1">
                        <span className="font-semibold text-foreground">{b.label}</span>
                        <span className="font-mono text-[11px] text-muted-foreground">
                          <strong className="text-foreground">{b.quantidade}</strong> {terms.singularPluralLower} ({fmtNum(b.pct, 1)}%) ·{" "}
                          {fmtNum(b.area_ha, 1)} ha
                        </span>
                      </div>
                      <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
                        <div
                          className={cn("h-full rounded-full transition-all", st.bar)}
                          style={{ width: `${Math.min(100, b.pct)}%` }}
                        />
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Mini-gráfico de Evolução da Empresa entre Safras */}
            <div className="rounded-xl border border-border bg-card p-4 shadow-sm flex flex-col justify-between space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-foreground flex items-center gap-1.5">
                    <TrendingUp className="size-3.5 text-primary" />
                    Evolução da Empresa entre Safras
                  </h4>
                  <p className="text-[11px] text-muted-foreground">
                    Clique em qualquer barra para abrir a Memória de Cálculo daquela safra
                  </p>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-7 text-xs gap-1 text-primary shrink-0"
                  onClick={() => setViewMode("evolucao")}
                >
                  Evolução Completa
                  <ArrowRight className="size-3" />
                </Button>
              </div>

              {(evol?.consolidado?.length ?? 0) === 0 ? (
                <div className="py-10 text-center text-xs text-muted-foreground">
                  Sem histórico de safras com datas para exibir evolução.
                </div>
              ) : (
                <div className="flex items-end justify-around gap-3 pt-4 pb-1 px-2 min-h-[190px] border-t border-border/50">
                  {evol!.consolidado.map((pt) => {
                    const val = metricMode === "proporcional" ? pt.ciclo_proporcional : pt.ciclo_colheita;
                    const delta = metricMode === "proporcional" ? pt.delta_proporcional : pt.delta_colheita;
                    const heightPct = Math.max(8, Math.round((val / maxEvolVal) * 100));
                    return (
                      <button
                        key={pt.safra_id}
                        type="button"
                        onClick={() =>
                          setAuditTarget({
                            level: "consolidado",
                            id: "CONSOLIDADO",
                            safraId: pt.safra_id,
                          })
                        }
                        className="flex-1 max-w-[92px] flex flex-col items-center gap-1 group cursor-pointer"
                        title={`Safra ${pt.safra_nome}: ${fmtNum(pt.ciclo_proporcional, 2)} (Prop.) / ${fmtNum(pt.ciclo_colheita, 2)} (Colh.) · Clique para auditar`}
                      >
                        <div className="text-[10px] h-4 flex items-center">
                          <DeltaPill delta={delta} />
                        </div>
                        <span className="text-xs font-bold font-mono text-foreground group-hover:text-primary">
                          {fmtNum(val, 2)}
                        </span>
                        <div className="w-full h-28 bg-muted/40 rounded-md flex items-end p-1 overflow-hidden">
                          <div
                            className={cn(
                              "w-full rounded-sm transition-all",
                              pt.selecionada_no_filtro
                                ? "bg-primary group-hover:bg-primary/90"
                                : "bg-primary/45 group-hover:bg-primary/70"
                            )}
                            style={{ height: `${heightPct}%` }}
                          />
                        </div>
                        <span
                          className={cn(
                            "text-[11px] font-semibold mt-0.5 truncate max-w-full",
                            pt.selecionada_no_filtro ? "text-primary" : "text-muted-foreground"
                          )}
                        >
                          {pt.safra_nome}
                        </span>
                        <span className="text-[9px] text-muted-foreground font-mono">
                          {fmtNum(pt.taxa_ocupacao_pct, 0)}% ocup.
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Seletor de Nível diretamente acima da tabela */}
          {levelSwitcherBar}

          {/* NÍVEL EMPRESA */}
          {level === "empresa" && (
            <div className="rounded-xl border border-border bg-card shadow-sm overflow-hidden">
              <div className="px-4 py-3 border-b border-border flex items-center justify-between">
                <h4 className="text-xs font-bold uppercase tracking-wider text-foreground flex items-center gap-1.5">
                  <Building2 className="size-3.5 text-primary" />
                  Análise por Empresa ({empresas.length})
                </h4>
                <span className="text-[11px] text-muted-foreground">
                  Média direta entre os {terms.pluralLower}
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-muted/50 border-b border-border text-[11px] font-semibold uppercase text-muted-foreground">
                    <tr>
                      <th className="px-4 py-2.5">Empresa</th>
                      <th className="px-4 py-2.5 text-right">Fazendas</th>
                      <th className="px-4 py-2.5 text-right">{terms.plural} (Ativos/Total)</th>
                      <th className="px-4 py-2.5 text-right">Área Cadastrada</th>
                      <th className="px-4 py-2.5 text-right">Otimiz. / Ocup.</th>
                      <th className="px-4 py-2.5 text-right">Ciclo Prop.</th>
                      <th className="px-4 py-2.5 text-right">Ciclo Colheita</th>
                      <th className="px-4 py-2.5 text-right">Ações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {empresas.map((emp) => {
                      const empId = emp.empresa_id || emp.id;
                      return (
                        <tr key={empId} className="hover:bg-muted/30">
                          <td className="px-4 py-3 font-semibold text-foreground">
                            {emp.empresa_nome || emp.nome}
                          </td>
                          <td className="px-4 py-3 text-right font-mono">{emp.fazendas_count ?? 0}</td>
                          <td className="px-4 py-3 text-right font-mono">
                            {emp.talhoes_com_cultivo}/{emp.total_talhoes}
                          </td>
                          <td className="px-4 py-3 text-right font-mono">
                            {fmtNum(emp.area_cadastrada_ha, 2)} ha
                          </td>
                          <td className="px-4 py-3 text-right font-mono">
                            <div className="font-semibold text-foreground">
                              {fmtNum(emp.taxa_otimizacao_pct, 1)}%{" "}
                              <span className="text-[10px] font-normal text-muted-foreground">otim.</span>
                            </div>
                            <div className="text-[10px] text-muted-foreground">
                              Ocios.: {fmtNum(emp.taxa_ociosidade_pct, 1)}% ({emp.dias_ociosos_totais.toLocaleString("pt-BR")}d)
                            </div>
                          </td>
                          <td className="px-4 py-3 text-right font-mono font-bold text-primary">
                            {fmtNum(emp.ciclo_proporcional, 2)}
                          </td>
                          <td className="px-4 py-3 text-right font-mono font-bold text-emerald-600 dark:text-emerald-400">
                            {fmtNum(emp.ciclo_colheita, 2)}
                          </td>
                          <td className="px-4 py-3 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                className="h-7 px-2 text-xs"
                                onClick={() => setLevel("fazenda")}
                              >
                                Ver Fazendas
                              </Button>
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                className="h-7 px-2.5 text-xs gap-1 text-primary border-primary/30"
                                onClick={() =>
                                  setAuditTarget({
                                    level: "empresa",
                                    id: empId,
                                    safraId: null,
                                  })
                                }
                              >
                                <Eye className="size-3" />
                                Detalhar Cálculo
                              </Button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* NÍVEL FAZENDA */}
          {level === "fazenda" && (
            <div className="rounded-xl border border-border bg-card shadow-sm overflow-hidden">
              <div className="px-4 py-3 border-b border-border flex items-center justify-between">
                <h4 className="text-xs font-bold uppercase tracking-wider text-foreground flex items-center gap-1.5">
                  <MapPin className="size-3.5 text-primary" />
                  Ranking e Comparativo por Fazenda ({fazendas.length})
                </h4>
                <span className="text-[11px] text-muted-foreground">
                  Clique em "Detalhar Cálculo" para abrir a fórmula e os registros da fazenda
                </span>
              </div>
              {fazendas.length === 0 ? (
                <div className="p-8 text-center text-xs text-muted-foreground">
                  Nenhuma fazenda encontrada para os filtros selecionados.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-muted/50 border-b border-border text-[11px] font-semibold uppercase text-muted-foreground">
                      <tr>
                        <th className="px-4 py-2.5">Fazenda</th>
                        <th className="px-4 py-2.5 text-right">{terms.plural} (Ativos/Total)</th>
                        <th className="px-4 py-2.5 text-right">Área Cadastrada</th>
                        <th className="px-4 py-2.5 text-right">Otimiz. / Ocup.</th>
                        <th className="px-4 py-2.5 text-right">≥ 2,0 Ciclos</th>
                        <th className="px-4 py-2.5 text-right">Ciclo Prop.</th>
                        <th className="px-4 py-2.5 text-right">Ciclo Colheita</th>
                        <th className="px-4 py-2.5 text-right">Ações</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {fazendas.map((fz) => {
                        const fId = fz.fazenda_id || fz.id;
                        const twoPlusF =
                          metricMode === "proporcional"
                            ? `${fz.talhoes_2_plus_proporcional} (${fmtNum(fz.talhoes_2_plus_proporcional_pct, 0)}%)`
                            : `${fz.talhoes_2_plus_colheita} (${fmtNum(fz.talhoes_2_plus_colheita_pct, 0)}%)`;
                        return (
                          <tr key={fId} className="hover:bg-muted/30">
                            <td className="px-4 py-3">
                              <div className="font-semibold text-foreground">{fz.fazenda_nome || fz.nome}</div>
                              <div className="text-[10px] text-muted-foreground">
                                {fz.empresa_nome} · {fz.talhoes_fisicos_count ?? 0} físico(s) · {fz.total_planos} plano(s)
                              </div>
                            </td>
                            <td className="px-4 py-3 text-right font-mono">
                              {fz.talhoes_com_cultivo}/{fz.total_talhoes}
                              {fz.talhoes_sem_cultivo > 0 && (
                                <div className="text-[10px] text-muted-foreground">
                                  {fz.talhoes_sem_cultivo} ocioso(s)
                                </div>
                              )}
                            </td>
                            <td className="px-4 py-3 text-right font-mono">
                              {fmtNum(fz.area_cadastrada_ha, 2)} ha
                            </td>
                            <td className="px-4 py-3 text-right font-mono">
                              <div className="font-semibold text-foreground">
                                {fmtNum(fz.taxa_otimizacao_pct, 1)}%{" "}
                                <span className="text-[10px] font-normal text-muted-foreground">otim.</span>
                              </div>
                              <div className="text-[10px] text-muted-foreground">
                                Ocios.: {fmtNum(fz.taxa_ociosidade_pct, 1)}% · {fz.dias_ociosos_totais.toLocaleString("pt-BR")}d
                              </div>
                            </td>
                            <td className="px-4 py-3 text-right font-mono">{twoPlusF}</td>
                            <td className="px-4 py-3 text-right">
                              <span
                                className={cn(
                                  "font-mono font-bold text-sm",
                                  metricMode === "proporcional"
                                    ? getCycleColorClass(fz.ciclo_proporcional)
                                    : "text-foreground"
                                )}
                              >
                                {fmtNum(fz.ciclo_proporcional, 2)}
                              </span>
                            </td>
                            <td className="px-4 py-3 text-right">
                              <span
                                className={cn(
                                  "font-mono font-bold text-sm",
                                  metricMode === "colheita"
                                    ? getCycleColorClass(fz.ciclo_colheita)
                                    : "text-emerald-600 dark:text-emerald-400"
                                )}
                              >
                                {fmtNum(fz.ciclo_colheita, 2)}
                              </span>
                            </td>
                            <td className="px-4 py-3 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-1.5">
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="sm"
                                  className="h-7 px-2 text-xs"
                                  onClick={() => {
                                    setFarmFiltersLocal([fId]);
                                    setPhysicalFiltersLocal([]);
                                    setLevel("talhao_fisico");
                                  }}
                                >
                                  Ver Físicos
                                </Button>
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  className="h-7 px-2.5 text-xs gap-1 text-primary border-primary/30"
                                  onClick={() =>
                                    setAuditTarget({
                                      level: "fazenda",
                                      id: fId,
                                      safraId: null,
                                    })
                                  }
                                >
                                  <Eye className="size-3" />
                                  Detalhar Cálculo
                                </Button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* NÍVEL TALHÃO FÍSICO */}
          {level === "talhao_fisico" && (
            <div className="rounded-xl border border-border bg-card shadow-sm overflow-hidden">
              <div className="p-4 border-b border-border flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-foreground flex items-center gap-1.5">
                    <Layers className="size-3.5 text-primary" />
                    Análise por {terms.fisico} ({filteredFisicos.length})
                  </h4>
                  <p className="text-[11px] text-muted-foreground">
                    Consolidação {terms.dosPlural} lógicos (subdivisões) por {terms.fisicoLower} (média direta {terms.dosPlural})
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative w-full sm:w-56">
                    <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      value={searchPlot}
                      onChange={(e) => setSearchPlot(e.target.value)}
                      placeholder={`Buscar ${terms.fisicoLower} ou fazenda...`}
                      className="h-8 pl-8 text-xs"
                    />
                  </div>
                  <div className="w-full sm:w-56">
                    <SearchableFilterSelect
                      label="Fazendas"
                      allLabel="Todas as fazendas"
                      searchPlaceholder="Pesquisar fazenda..."
                      icon={<MapPin className="size-3.5 text-muted-foreground" />}
                      options={localFarmOptions}
                      selectedIds={farmFiltersLocal}
                      onChange={(ids) => {
                        setFarmFiltersLocal(ids);
                        setPhysicalFiltersLocal([]);
                      }}
                    />
                  </div>
                </div>
              </div>

              {filteredFisicos.length === 0 ? (
                <div className="p-8 text-center text-xs text-muted-foreground">
                  Nenhum {terms.fisicoLower} encontrado para os filtros aplicados.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <DataTablePagination
                    currentPage={currentPage}
                    totalPages={totalPages}
                    pageSize={pageSize}
                    totalItems={filteredFisicos.length}
                    onPageChange={setCurrentPage}
                    onPageSizeChange={(s) => {
                      setPageSize(s);
                      setCurrentPage(1);
                    }}
                    itemName={terms.fisicosLower}
                    position="top"
                  />
                  <table className="w-full text-left text-xs">
                    <thead className="bg-muted/50 border-b border-border text-[11px] font-semibold uppercase text-muted-foreground">
                      <tr>
                        <th className="px-4 py-2.5">
                          <button
                            type="button"
                            onClick={() => togglePlotSort("codigo")}
                            className="inline-flex items-center gap-1 hover:text-foreground cursor-pointer"
                          >
                            {terms.fisico} / Fazenda
                            <ArrowUpDown className="size-3" />
                          </button>
                        </th>
                        <th className="px-4 py-2.5 text-right">Lógicos (Ativos/Total)</th>
                        <th className="px-4 py-2.5 text-right">
                          <button
                            type="button"
                            onClick={() => togglePlotSort("area")}
                            className="inline-flex items-center gap-1 hover:text-foreground cursor-pointer"
                          >
                            Área Cad. (ha)
                            <ArrowUpDown className="size-3" />
                          </button>
                        </th>
                        <th className="px-4 py-2.5 text-right">
                          <button
                            type="button"
                            onClick={() => togglePlotSort("ocupacao")}
                            className="inline-flex items-center gap-1 hover:text-foreground cursor-pointer"
                          >
                            Ocupação Média
                            <ArrowUpDown className="size-3" />
                          </button>
                        </th>
                        <th className="px-4 py-2.5 text-right">
                          <button
                            type="button"
                            onClick={() => togglePlotSort("ciclo")}
                            className="inline-flex items-center gap-1 hover:text-foreground cursor-pointer"
                          >
                            Ciclo Prop.
                            <ArrowUpDown className="size-3" />
                          </button>
                        </th>
                        <th className="px-4 py-2.5 text-right">Ciclo Colheita</th>
                        <th className="px-4 py-2.5 text-right">Ações</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {paginatedFisicos.map((tf) => {
                        const tfId = tf.talhao_fisico_id || tf.id;
                        return (
                          <tr key={tfId} className="hover:bg-muted/30">
                            <td className="px-4 py-2.5">
                              <div className="flex items-center gap-1.5">
                                <span className="font-semibold text-foreground">
                                  {tf.talhao_fisico_codigo || tf.nome}
                                </span>
                                {tf.condicao_irrigacao === "IRRIGADO" ? (
                                  <Droplets className="size-3 text-sky-500" />
                                ) : tf.condicao_irrigacao === "SEQUEIRO" ? (
                                  <Sun className="size-3 text-amber-500" />
                                ) : null}
                              </div>
                              <div className="text-[10px] text-muted-foreground">
                                {tf.fazenda_nome} · {tf.total_planos} plano(s)
                              </div>
                            </td>
                            <td className="px-4 py-2.5 text-right font-mono">
                              {tf.talhoes_com_cultivo}/{tf.total_talhoes}
                              {tf.talhoes_sem_cultivo > 0 && (
                                <div className="text-[10px] text-muted-foreground">
                                  {tf.talhoes_sem_cultivo} ocioso(s)
                                </div>
                              )}
                            </td>
                            <td className="px-4 py-2.5 text-right font-mono">
                              {fmtNum(tf.area_cadastrada_ha, 2)} ha
                            </td>
                            <td className="px-4 py-2.5 text-right font-mono">
                              <div className="font-semibold text-foreground">
                                {fmtNum(tf.taxa_otimizacao_pct, 1)}%{" "}
                                <span className="text-[10px] font-normal text-muted-foreground">otim.</span>
                              </div>
                              <div className="text-[10px] text-muted-foreground">
                                Ocios.: {fmtNum(tf.taxa_ociosidade_pct, 1)}% · {tf.dias_ociosos_totais.toLocaleString("pt-BR")}d
                              </div>
                            </td>
                            <td className="px-4 py-2.5 text-right font-mono font-bold text-sm">
                              <span className={getCycleColorClass(tf.ciclo_proporcional)}>
                                {fmtNum(tf.ciclo_proporcional, 2)}
                              </span>
                            </td>
                            <td className="px-4 py-2.5 text-right font-mono font-bold text-sm text-emerald-600 dark:text-emerald-400">
                              {fmtNum(tf.ciclo_colheita, 2)}
                            </td>
                            <td className="px-4 py-2.5 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-1.5">
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="sm"
                                  className="h-7 px-2 text-xs"
                                  onClick={() => {
                                    if (tf.fazenda_id) setFarmFiltersLocal([tf.fazenda_id]);
                                    setPhysicalFiltersLocal([tfId]);
                                    setLevel("talhao");
                                  }}
                                >
                                  Ver Lógicos
                                </Button>
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  className="h-7 px-2.5 text-xs gap-1 text-primary border-primary/30"
                                  onClick={() =>
                                    setAuditTarget({
                                      level: "talhao_fisico",
                                      id: tfId,
                                      safraId: null,
                                    })
                                  }
                                >
                                  <Eye className="size-3" />
                                  Detalhar Cálculo
                                </Button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                  <DataTablePagination
                    currentPage={currentPage}
                    totalPages={totalPages}
                    pageSize={pageSize}
                    totalItems={filteredFisicos.length}
                    onPageChange={setCurrentPage}
                    onPageSizeChange={(s) => {
                      setPageSize(s);
                      setCurrentPage(1);
                    }}
                    itemName={terms.fisicosLower}
                    position="bottom"
                  />
                </div>
              )}
            </div>
          )}

          {/* NÍVEL TALHÃO LÓGICO */}
          {level === "talhao" && (
            <div className="rounded-xl border border-border bg-card shadow-sm overflow-hidden">
              <div className="p-4 border-b border-border flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-foreground flex items-center gap-1.5">
                    <Sprout className="size-3.5 text-primary" />
                    Detalhamento por {terms.logico} ({filteredTalhoes.length})
                  </h4>
                  <p className="text-[11px] text-muted-foreground">
                    Cada linha exibe os ciclos na janela e abre a Memória de Cálculo completa com os registros usados
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative w-full sm:w-52">
                    <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      value={searchPlot}
                      onChange={(e) => setSearchPlot(e.target.value)}
                      placeholder={`Buscar ${terms.singularLower}, cultura, ciclo...`}
                      className="h-8 pl-8 text-xs"
                    />
                  </div>
                  <div className="w-full sm:w-52">
                    <SearchableFilterSelect
                      label="Fazendas"
                      allLabel="Todas as fazendas"
                      searchPlaceholder="Pesquisar fazenda..."
                      icon={<MapPin className="size-3.5 text-muted-foreground" />}
                      options={localFarmOptions}
                      selectedIds={farmFiltersLocal}
                      onChange={(ids) => {
                        setFarmFiltersLocal(ids);
                        setPhysicalFiltersLocal([]);
                      }}
                    />
                  </div>
                  <div className="w-full sm:w-56">
                    <SearchableFilterSelect
                      label={terms.fisicos}
                      allLabel={terms.todosFisicos}
                      searchPlaceholder={`Pesquisar ${terms.fisicoLower}...`}
                      icon={<Layers className="size-3.5 text-muted-foreground" />}
                      options={localPhysicalOptions}
                      selectedIds={physicalFiltersLocal}
                      onChange={setPhysicalFiltersLocal}
                    />
                  </div>
                </div>
              </div>

              {filteredTalhoes.length === 0 ? (
                <div className="p-8 text-center text-xs text-muted-foreground">
                  Nenhum talhão encontrado para os filtros aplicados.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <DataTablePagination
                    currentPage={currentPage}
                    totalPages={totalPages}
                    pageSize={pageSize}
                    totalItems={filteredTalhoes.length}
                    onPageChange={setCurrentPage}
                    onPageSizeChange={(s) => {
                      setPageSize(s);
                      setCurrentPage(1);
                    }}
                    itemName={terms.singularPluralLower}
                    position="top"
                  />
                  <table className="w-full text-left text-xs">
                    <thead className="bg-muted/50 border-b border-border text-[11px] font-semibold uppercase text-muted-foreground">
                      <tr>
                        <th className="px-4 py-2.5">
                          <button
                            type="button"
                            onClick={() => togglePlotSort("codigo")}
                            className="inline-flex items-center gap-1 hover:text-foreground cursor-pointer"
                          >
                            {terms.singular} / Fazenda
                            <ArrowUpDown className="size-3" />
                          </button>
                        </th>
                        <th className="px-4 py-2.5">Safra / Culturas & Ciclos</th>
                        <th className="px-4 py-2.5 text-right">
                          <button
                            type="button"
                            onClick={() => togglePlotSort("area")}
                            className="inline-flex items-center gap-1 hover:text-foreground cursor-pointer"
                          >
                            Área Cad. (ha)
                            <ArrowUpDown className="size-3" />
                          </button>
                        </th>
                        <th className="px-4 py-2.5 text-right">
                          <button
                            type="button"
                            onClick={() => togglePlotSort("ocupacao")}
                            className="inline-flex items-center gap-1 hover:text-foreground cursor-pointer"
                          >
                            Dias na Janela
                            <ArrowUpDown className="size-3" />
                          </button>
                        </th>
                        <th className="px-4 py-2.5 text-right">
                          <button
                            type="button"
                            onClick={() => togglePlotSort("ciclo")}
                            className="inline-flex items-center gap-1 hover:text-foreground cursor-pointer"
                          >
                            Ciclo Prop.
                            <ArrowUpDown className="size-3" />
                          </button>
                        </th>
                        <th className="px-4 py-2.5 text-right">Ciclo Colheita</th>
                        <th className="px-4 py-2.5 text-right">Memória de Cálculo</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {paginatedTalhoes.map((t: FieldCyclePlotRow) => {
                        const isRowExpanded = Boolean(expandedPlotRows[t.row_id]);
                        const ciclosCount = t.ciclos_count ?? t.registros.length;

                        return (
                          <Fragment key={t.row_id}>
                            <tr className={cn("hover:bg-muted/30", isRowExpanded && "bg-primary/5")}>
                              <td className="px-4 py-2.5">
                                <div className="flex items-center gap-1.5">
                                  <span className="font-semibold text-foreground">
                                    {t.pivo_talhao_codigo}
                                  </span>
                                  {t.talhao_fisico_codigo &&
                                    t.talhao_fisico_codigo !== t.pivo_talhao_codigo && (
                                      <span className="text-[10px] px-1.5 py-0 rounded bg-muted text-muted-foreground">
                                        {t.talhao_fisico_codigo}
                                      </span>
                                    )}
                                  {t.condicao_irrigacao === "IRRIGADO" ? (
                                    <Droplets className="size-3 text-sky-500" />
                                  ) : t.condicao_irrigacao === "SEQUEIRO" ? (
                                    <Sun className="size-3 text-amber-500" />
                                  ) : null}
                                </div>
                                <div className="text-[10px] text-muted-foreground">
                                  {t.fazenda_nome}
                                </div>
                              </td>
                              <td className="px-4 py-2.5">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <Badge variant="outline" className="text-[10px] py-0 px-1.5">
                                    {t.safra_nome}
                                  </Badge>
                                  {t.ocioso ? (
                                    <span className="text-[11px] text-muted-foreground italic">
                                      Sem planejamento na janela
                                    </span>
                                  ) : (
                                    <>
                                      {t.ciclos_agricolas.map((ca) => (
                                        <span
                                          key={ca.descricao}
                                          className="inline-flex items-center px-1.5 py-0 rounded text-[10px] font-semibold border"
                                          style={{
                                            borderColor: `${ca.cor}55`,
                                            backgroundColor: `${ca.cor}18`,
                                            color: ca.cor,
                                          }}
                                        >
                                          {ca.descricao}
                                        </span>
                                      ))}
                                      <span className="text-[11px] text-muted-foreground flex items-center gap-1">
                                        <Sprout className="size-3 text-primary" />
                                        {t.culturas.join(", ")} ({ciclosCount} {ciclosCount === 1 ? "ciclo" : "ciclos"} · {t.planos_count} plan.)
                                      </span>
                                    </>
                                  )}
                                </div>
                              </td>
                              <td className="px-4 py-2.5 text-right font-mono whitespace-nowrap">
                                <div>{fmtNum(t.area_cadastrada_ha, 2)}</div>
                                {t.alerta_area_excedida && (
                                  <span
                                    className="inline-flex items-center gap-0.5 text-[9px] text-red-600 dark:text-red-400 font-semibold"
                                    title="Há ciclo com área planejada maior que a cadastrada no talhão"
                                  >
                                    <AlertTriangle className="size-2.5" /> Área excedida
                                  </span>
                                )}
                              </td>
                              <td className="px-4 py-2.5 text-right font-mono whitespace-nowrap">
                                <div className="font-semibold text-foreground">
                                  {t.dias_ocupados_unicos}d{" "}
                                  <span className="text-[10px] font-normal text-muted-foreground">
                                    / {t.dias_janela}d
                                  </span>
                                </div>
                                <div className="mt-1 h-1.5 w-20 ml-auto rounded-full bg-muted overflow-hidden">
                                  <div
                                    className="h-full rounded-full bg-sky-500"
                                    style={{ width: `${Math.min(100, t.taxa_ocupacao_pct)}%` }}
                                  />
                                </div>
                              </td>
                              <td className="px-4 py-2.5 text-right font-mono font-bold text-sm">
                                <span className={getCycleColorClass(t.ciclo_proporcional)}>
                                  {fmtNum(t.ciclo_proporcional, 2)}
                                </span>
                              </td>
                              <td className="px-4 py-2.5 text-right font-mono font-bold text-sm text-emerald-600 dark:text-emerald-400">
                                {fmtNum(t.ciclo_colheita, 2)}
                              </td>
                              <td className="px-4 py-2.5 text-right">
                                <div className="inline-flex items-center justify-end gap-1.5">
                                  {t.registros.length > 0 && (
                                    <Button
                                      type="button"
                                      variant={isRowExpanded ? "secondary" : "outline"}
                                      size="sm"
                                      className={cn(
                                        "h-7 px-2 text-xs gap-1 cursor-pointer",
                                        isRowExpanded && "bg-primary/15 text-primary border-primary/30 font-semibold"
                                      )}
                                      onClick={() =>
                                        setExpandedPlotRows((prev) => ({
                                          ...prev,
                                          [t.row_id]: !prev[t.row_id],
                                        }))
                                      }
                                      title="Expandir ciclos do talhão e visualizar culturas/variedades plantadas"
                                    >
                                      <Sprout className="size-3 text-primary" />
                                      <span>Ciclos ({t.registros.length})</span>
                                      {isRowExpanded ? (
                                        <ChevronDown className="size-3" />
                                      ) : (
                                        <ChevronRight className="size-3" />
                                      )}
                                    </Button>
                                  )}
                                  <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    className="h-7 px-2.5 text-xs gap-1 text-primary border-primary/30 cursor-pointer"
                                    onClick={() =>
                                      setAuditTarget({
                                        level: "talhao",
                                        id: t.row_id,
                                        safraId: null,
                                      })
                                    }
                                  >
                                    <Eye className="size-3" />
                                    Detalhar
                                  </Button>
                                </div>
                              </td>
                            </tr>

                            {isRowExpanded && t.registros.length > 0 && (
                              <tr className="bg-muted/20">
                                <td colSpan={7} className="px-4 py-3 border-t border-dashed border-border/80">
                                  <div className="rounded-lg border border-primary/25 bg-background overflow-hidden">
                                    <div className="px-3 py-2 bg-primary/5 border-b border-border/60 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                                      <span className="font-semibold text-foreground flex items-center gap-1.5">
                                        <Layers className="size-3.5 text-primary" />
                                        Ciclos consolidados de {t.pivo_talhao_codigo} ({t.safra_nome})
                                      </span>
                                      <span className="text-[10px] text-muted-foreground">
                                        Cada ciclo usa a menor data de plantio e a maior data de colheita · Clique em <strong>Ver Culturas</strong> para abrir o nível de culturas/variedades
                                      </span>
                                    </div>
                                    <div className="divide-y divide-border/60">
                                      {t.registros.map((reg) => {
                                        const cycleKey = `${t.row_id}::${reg.plano_id}`;
                                        const isCycleOpen = Boolean(expandedPlotCycleKeys[cycleKey]);
                                        const detalhes = reg.planos_detalhe || [];
                                        const qtdPlanos = reg.qtd_planos ?? (detalhes.length || 1);

                                        return (
                                          <div key={cycleKey} className="p-2.5 space-y-2">
                                            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                                              <div className="flex items-center gap-2 flex-wrap">
                                                <span
                                                  className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold border"
                                                  style={{
                                                    borderColor: `${reg.ciclo_agricola_cor}66`,
                                                    backgroundColor: `${reg.ciclo_agricola_cor}1F`,
                                                    color: reg.ciclo_agricola_cor,
                                                  }}
                                                >
                                                  {reg.ciclo_agricola}
                                                </span>
                                                <span className="font-mono text-[11px] font-semibold text-foreground">
                                                  {fmtDateBR(reg.data_plantio)} → {fmtDateBR(reg.data_colheita)}
                                                </span>
                                                <span className="text-[10px] text-muted-foreground">
                                                  ({reg.ciclo_total_dias}d · {reg.dias_na_janela}d na janela)
                                                </span>
                                                <span className="text-[11px] text-muted-foreground flex items-center gap-1">
                                                  <Sprout className="size-3 text-primary" />
                                                  {reg.cultura_nome}
                                                </span>
                                              </div>

                                              <div className="flex items-center gap-3 flex-wrap">
                                                <div className="flex items-center gap-2 font-mono text-[11px]">
                                                  <span className="text-primary font-bold">
                                                    Prop.: {fmtNum(reg.ciclo_proporcional, 2)}
                                                  </span>
                                                  <span className="text-muted-foreground">·</span>
                                                  <span className="text-emerald-600 dark:text-emerald-400 font-bold">
                                                    Colh.: {fmtNum(reg.ciclo_colheita, 2)}
                                                  </span>
                                                </div>

                                                <Button
                                                  type="button"
                                                  size="sm"
                                                  variant={isCycleOpen ? "secondary" : "outline"}
                                                  onClick={() =>
                                                    setExpandedPlotCycleKeys((prev) => ({
                                                      ...prev,
                                                      [cycleKey]: !prev[cycleKey],
                                                    }))
                                                  }
                                                  className={cn(
                                                    "h-6 px-2 text-[11px] gap-1 cursor-pointer",
                                                    isCycleOpen && "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/35 font-semibold"
                                                  )}
                                                  title="Abrir nível extra (apenas visualização) com as culturas e variedades plantadas neste ciclo"
                                                >
                                                  <Sprout className="size-3" />
                                                  <span>Ver Culturas ({qtdPlanos})</span>
                                                  {isCycleOpen ? (
                                                    <ChevronDown className="size-3" />
                                                  ) : (
                                                    <ChevronRight className="size-3" />
                                                  )}
                                                </Button>
                                              </div>
                                            </div>

                                            {isCycleOpen && (
                                              <div className="rounded-md border border-border/80 bg-muted/20 overflow-x-auto">
                                                <div className="px-2.5 py-1 bg-muted/40 border-b border-border/60 text-[10px] text-muted-foreground flex items-center justify-between gap-2">
                                                  <span className="font-semibold text-foreground">
                                                    Culturas / Variedades plantadas neste ciclo (apenas visualização)
                                                  </span>
                                                  <span>Não altera nem duplica a contagem do ciclo</span>
                                                </div>
                                                {detalhes.length === 0 ? (
                                                  <div className="px-3 py-2 text-[11px] text-muted-foreground">
                                                    {reg.cultura_nome}
                                                    {reg.variedade_descricao ? ` — ${reg.variedade_descricao}` : ""}
                                                  </div>
                                                ) : (
                                                  <table className="w-full text-left text-[11px]">
                                                    <thead className="border-b border-border/60 text-[10px] font-semibold uppercase text-muted-foreground">
                                                      <tr>
                                                        <th className="px-2.5 py-1.5">Cultura / Variedade</th>
                                                        <th className="px-2.5 py-1.5">Parceiro</th>
                                                        <th className="px-2.5 py-1.5">Status</th>
                                                        <th className="px-2.5 py-1.5">Plantio → Colheita</th>
                                                        <th className="px-2.5 py-1.5 text-right">Duração</th>
                                                        <th className="px-2.5 py-1.5 text-right">Área (ha)</th>
                                                      </tr>
                                                    </thead>
                                                    <tbody className="divide-y divide-border/40">
                                                      {detalhes.map((d) => (
                                                        <tr key={d.plano_id} className="hover:bg-background/60">
                                                          <td className="px-2.5 py-1.5">
                                                            <div className="font-semibold text-foreground">
                                                              {d.cultura_nome}
                                                            </div>
                                                            {d.variedade_descricao && (
                                                              <div className="text-[10px] text-muted-foreground">
                                                                {d.variedade_descricao}
                                                              </div>
                                                            )}
                                                          </td>
                                                          <td className="px-2.5 py-1.5 text-muted-foreground">
                                                            {d.parceiro_nome || "—"}
                                                          </td>
                                                          <td className="px-2.5 py-1.5">
                                                            <StatusBadge status={d.status as any} className="text-[9px] py-0 px-1.5" />
                                                          </td>
                                                          <td className="px-2.5 py-1.5 whitespace-nowrap">
                                                            <div className="font-mono text-foreground">
                                                              {fmtDateBR(d.data_plantio)} → {fmtDateBR(d.data_colheita)}
                                                            </div>
                                                            <div className="flex items-center gap-1 mt-0.5 flex-wrap text-[9px]">
                                                              <span className="px-1 rounded bg-muted text-muted-foreground">
                                                                P: {d.origem_plantio === "REAL" ? "Real" : "Prev."}
                                                              </span>
                                                              <span className="px-1 rounded bg-muted text-muted-foreground">
                                                                C: {d.origem_colheita === "REAL" ? "Real" : "Prev."}
                                                              </span>
                                                              {detalhes.length > 1 && d.eh_menor_plantio && (
                                                                <span className="px-1.5 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-semibold">
                                                                  Menor plantio
                                                                </span>
                                                              )}
                                                              {detalhes.length > 1 && d.eh_maior_colheita && (
                                                                <span className="px-1.5 rounded bg-sky-500/15 text-sky-700 dark:text-sky-300 font-semibold">
                                                                  Maior colheita
                                                                </span>
                                                              )}
                                                            </div>
                                                          </td>
                                                          <td className="px-2.5 py-1.5 text-right font-mono">
                                                            {d.dias_plano}d
                                                          </td>
                                                          <td className="px-2.5 py-1.5 text-right font-mono font-medium">
                                                            {fmtNum(d.area_planejada_ha, 2)} ha
                                                          </td>
                                                        </tr>
                                                      ))}
                                                    </tbody>
                                                  </table>
                                                )}
                                              </div>
                                            )}
                                          </div>
                                        );
                                      })}
                                    </div>
                                  </div>
                                </td>
                              </tr>
                            )}
                          </Fragment>
                        );
                      })}
                    </tbody>
                  </table>
                  <DataTablePagination
                    currentPage={currentPage}
                    totalPages={totalPages}
                    pageSize={pageSize}
                    totalItems={filteredTalhoes.length}
                    onPageChange={setCurrentPage}
                    onPageSizeChange={(s) => {
                      setPageSize(s);
                      setCurrentPage(1);
                    }}
                    itemName={terms.singularPluralLower}
                    position="bottom"
                  />
                </div>
              )}
            </div>
          )}
        </>
      )}

      {/* =================================================================== */}
      {/* MODO 2: DETALHAMENTO DE OCIOSIDADE & TAXA DE OTIMIZAÇÃO             */}
      {/* =================================================================== */}
      {viewMode === "ociosidade" && (
        <div className="space-y-4">
          {/* Destaques: Onde está a maior ociosidade? */}
          {(() => {
            const topFazenda = [...fazendas].sort(
              (a, b) => b.dias_ociosos_totais - a.dias_ociosos_totais || b.taxa_ociosidade_pct - a.taxa_ociosidade_pct
            )[0];
            const topFisico = [...talhoesFisicos].sort(
              (a, b) => b.dias_ociosos_totais - a.dias_ociosos_totais || b.taxa_ociosidade_pct - a.taxa_ociosidade_pct
            )[0];
            const topTalhao = [...talhoes].sort(
              (a, b) => b.dias_ociosos - a.dias_ociosos || (b.maior_periodo_ocioso_dias ?? 0) - (a.maior_periodo_ocioso_dias ?? 0)
            )[0];
            const topGapTalhao = [...talhoes].sort(
              (a, b) => (b.maior_periodo_ocioso_dias ?? 0) - (a.maior_periodo_ocioso_dias ?? 0)
            )[0];

            return (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <button
                  type="button"
                  disabled={!topFazenda}
                  onClick={() =>
                    topFazenda &&
                    setAuditTarget({
                      level: "fazenda",
                      id: topFazenda.fazenda_id || topFazenda.id,
                      safraId: null,
                      initialTab: "ociosidade",
                    })
                  }
                  className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-4 text-left hover:border-amber-500/60 transition-all cursor-pointer"
                >
                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span className="font-semibold">Fazenda com Mais Dias Ociosos</span>
                    <MapPin className="size-4 text-amber-600 dark:text-amber-400" />
                  </div>
                  <div className="mt-1.5 text-base font-bold text-foreground truncate">
                    {topFazenda ? topFazenda.fazenda_nome || topFazenda.nome : "—"}
                  </div>
                  {topFazenda && (
                    <p className="mt-1 text-[11px] text-muted-foreground">
                      <strong className="text-amber-700 dark:text-amber-300 font-mono">
                        {topFazenda.dias_ociosos_totais.toLocaleString("pt-BR")}d ociosos
                      </strong>{" "}
                      ({fmtNum(topFazenda.taxa_ociosidade_pct, 1)}% · Otimização:{" "}
                      {fmtNum(topFazenda.taxa_otimizacao_pct, 1)}%)
                    </p>
                  )}
                </button>

                <button
                  type="button"
                  disabled={!topFisico}
                  onClick={() =>
                    topFisico &&
                    setAuditTarget({
                      level: "talhao_fisico",
                      id: topFisico.talhao_fisico_id || topFisico.id,
                      safraId: null,
                      initialTab: "ociosidade",
                    })
                  }
                  className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-4 text-left hover:border-amber-500/60 transition-all cursor-pointer"
                >
                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span className="font-semibold">{terms.fisico} com Maior Ociosidade</span>
                    <Layers className="size-4 text-amber-600 dark:text-amber-400" />
                  </div>
                  <div className="mt-1.5 text-base font-bold text-foreground truncate">
                    {topFisico
                      ? `${topFisico.talhao_fisico_codigo || topFisico.nome} · ${topFisico.fazenda_nome}`
                      : "—"}
                  </div>
                  {topFisico && (
                    <p className="mt-1 text-[11px] text-muted-foreground">
                      <strong className="text-amber-700 dark:text-amber-300 font-mono">
                        {topFisico.dias_ociosos_totais.toLocaleString("pt-BR")}d ociosos
                      </strong>{" "}
                      ({fmtNum(topFisico.taxa_ociosidade_pct, 1)}% · {topFisico.total_talhoes} lógico(s))
                    </p>
                  )}
                </button>

                <button
                  type="button"
                  disabled={!topGapTalhao}
                  onClick={() =>
                    topGapTalhao &&
                    setAuditTarget({
                      level: "talhao",
                      id: topGapTalhao.row_id,
                      safraId: null,
                      initialTab: "ociosidade",
                    })
                  }
                  className="rounded-xl border border-rose-500/30 bg-rose-500/5 p-4 text-left hover:border-rose-500/60 transition-all cursor-pointer"
                >
                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span className="font-semibold">Maior Janela Ociosa Contínua</span>
                    <AlertTriangle className="size-4 text-rose-500" />
                  </div>
                  <div className="mt-1.5 text-base font-bold text-foreground truncate">
                    {topGapTalhao
                      ? `${topGapTalhao.pivo_talhao_codigo} · ${topGapTalhao.maior_periodo_ocioso_dias ?? 0}d seguidos`
                      : "—"}
                  </div>
                  {topGapTalhao && (
                    <p className="mt-1 text-[11px] text-muted-foreground truncate">
                      {topGapTalhao.fazenda_nome}
                      {topGapTalhao.maior_periodo_ocioso_inicio
                        ? ` · ${fmtDateBR(topGapTalhao.maior_periodo_ocioso_inicio)} → ${fmtDateBR(topGapTalhao.maior_periodo_ocioso_fim)}`
                        : ""}
                      {topTalhao && topTalhao.row_id !== topGapTalhao.row_id
                        ? ` (Total máx: ${topTalhao.pivo_talhao_codigo} ${topTalhao.dias_ociosos}d)`
                        : ""}
                    </p>
                  )}
                </button>
              </div>
            );
          })()}

          {/* Seletor de Nível diretamente acima do ranking de ociosidade */}
          {levelSwitcherBar}

          {/* Ranking de Ociosidade conforme o Nível selecionado (Empresa / Fazenda / Talhão Físico / Talhão Lógico) */}
          <div className="rounded-xl border border-border bg-card shadow-sm overflow-hidden">
            <div className="p-4 border-b border-border flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-foreground flex items-center gap-1.5">
                  <Clock className="size-3.5 text-amber-600 dark:text-amber-400" />
                  Ranking de Ociosidade por{" "}
                  {level === "empresa"
                    ? "Empresa"
                    : level === "fazenda"
                      ? "Fazenda"
                      : level === "talhao_fisico"
                        ? terms.fisico
                        : terms.logico}{" "}
                  (Maior → Menor)
                </h4>
                <p className="text-[11px] text-muted-foreground">
                  Fórmula: Dias da Safra × {terms.plural} vs. Dias Ociosos Totais. Clique em "Ver Janelas Ociosas" para listar cada intervalo livre com datas exatas.
                </p>
              </div>

              {(level === "talhao_fisico" || level === "talhao") && (
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative w-full sm:w-52">
                    <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      value={searchPlot}
                      onChange={(e) => setSearchPlot(e.target.value)}
                      placeholder="Buscar talhão ou fazenda..."
                      className="h-8 pl-8 text-xs"
                    />
                  </div>
                  <div className="w-full sm:w-52">
                    <SearchableFilterSelect
                      label="Fazendas"
                      allLabel="Todas as fazendas"
                      searchPlaceholder="Pesquisar fazenda..."
                      icon={<MapPin className="size-3.5 text-muted-foreground" />}
                      options={localFarmOptions}
                      selectedIds={farmFiltersLocal}
                      onChange={(ids) => {
                        setFarmFiltersLocal(ids);
                        setPhysicalFiltersLocal([]);
                      }}
                    />
                  </div>
                  {level === "talhao" && (
                    <div className="w-full sm:w-56">
                      <SearchableFilterSelect
                        label="Talhões Físicos"
                        allLabel="Todos os talhões físicos"
                        searchPlaceholder="Pesquisar talhão físico..."
                        icon={<Layers className="size-3.5 text-muted-foreground" />}
                        options={localPhysicalOptions}
                        selectedIds={physicalFiltersLocal}
                        onChange={setPhysicalFiltersLocal}
                      />
                    </div>
                  )}
                </div>
              )}
            </div>

            {level === "talhao" ? (
              (() => {
                const sortedIdlePlots = [...filteredTalhoes].sort(
                  (a, b) =>
                    b.dias_ociosos - a.dias_ociosos ||
                    (b.maior_periodo_ocioso_dias ?? 0) - (a.maior_periodo_ocioso_dias ?? 0)
                );
                const idlePages = Math.ceil(sortedIdlePlots.length / pageSize) || 1;
                const pageItems = sortedIdlePlots.slice(
                  (currentPage - 1) * pageSize,
                  currentPage * pageSize
                );
                return (
                  <div className="overflow-x-auto">
                    <DataTablePagination
                      currentPage={currentPage}
                      totalPages={idlePages}
                      pageSize={pageSize}
                      totalItems={sortedIdlePlots.length}
                      onPageChange={setCurrentPage}
                      onPageSizeChange={(s) => {
                        setPageSize(s);
                        setCurrentPage(1);
                      }}
                      itemName={terms.singularPluralLower}
                      position="top"
                    />
                    <table className="w-full text-left text-xs">
                      <thead className="bg-muted/50 border-b border-border text-[11px] font-semibold uppercase text-muted-foreground">
                        <tr>
                          <th className="px-4 py-2.5">{terms.logico} / Fazenda</th>
                          <th className="px-4 py-2.5 text-right">Dias Safra</th>
                          <th className="px-4 py-2.5 text-right">Dias Ocupados</th>
                          <th className="px-4 py-2.5 text-right">Dias Ociosos</th>
                          <th className="px-4 py-2.5 text-right">% Ociosidade</th>
                          <th className="px-4 py-2.5 text-right">Otimização</th>
                          <th className="px-4 py-2.5">Maior Janela Ociosa</th>
                          <th className="px-4 py-2.5 text-right">Ação</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {pageItems.map((t) => (
                          <tr key={t.row_id} className="hover:bg-muted/30">
                            <td className="px-4 py-2.5">
                              <div className="font-semibold text-foreground flex items-center gap-1.5">
                                <span>{t.pivo_talhao_codigo}</span>
                                {t.talhao_fisico_codigo && t.talhao_fisico_codigo !== t.pivo_talhao_codigo && (
                                  <span className="text-[10px] px-1 rounded bg-muted text-muted-foreground">
                                    {t.talhao_fisico_codigo}
                                  </span>
                                )}
                              </div>
                              <div className="text-[10px] text-muted-foreground">
                                {t.fazenda_nome} · {t.safra_nome}
                              </div>
                            </td>
                            <td className="px-4 py-2.5 text-right font-mono">{t.dias_janela}d</td>
                            <td className="px-4 py-2.5 text-right font-mono text-emerald-600 dark:text-emerald-400">
                              {t.dias_ocupados_unicos}d
                            </td>
                            <td className="px-4 py-2.5 text-right font-mono font-bold text-amber-600 dark:text-amber-400">
                              {t.dias_ociosos}d
                            </td>
                            <td className="px-4 py-2.5 text-right font-mono font-semibold">
                              {fmtNum(t.taxa_ociosidade_pct, 1)}%
                            </td>
                            <td className="px-4 py-2.5 text-right font-mono font-semibold text-sky-600 dark:text-sky-400">
                              {fmtNum(t.taxa_otimizacao_pct, 1)}%
                            </td>
                            <td className="px-4 py-2.5">
                              {(t.maior_periodo_ocioso_dias ?? 0) > 0 ? (
                                <div>
                                  <span className="font-mono font-semibold text-amber-700 dark:text-amber-300">
                                    {t.maior_periodo_ocioso_dias}d
                                  </span>
                                  {t.maior_periodo_ocioso_inicio && (
                                    <span className="ml-1.5 font-mono text-[10px] text-muted-foreground">
                                      ({fmtDateBR(t.maior_periodo_ocioso_inicio)} → {fmtDateBR(t.maior_periodo_ocioso_fim)})
                                    </span>
                                  )}
                                  <div className="text-[10px] text-muted-foreground">
                                    {t.maior_periodo_ocioso_tipo}
                                    {(t.qtd_periodos_ociosos ?? 0) > 1 && ` · +${(t.qtd_periodos_ociosos ?? 1) - 1} outra(s) janela(s)`}
                                  </div>
                                </div>
                              ) : (
                                <span className="text-emerald-600 dark:text-emerald-400 font-medium">
                                  Sem ociosidade
                                </span>
                              )}
                            </td>
                            <td className="px-4 py-2.5 text-right">
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                className="h-7 px-2.5 text-xs gap-1 text-amber-700 dark:text-amber-300 border-amber-500/30"
                                onClick={() =>
                                  setAuditTarget({
                                    level: "talhao",
                                    id: t.row_id,
                                    safraId: null,
                                    initialTab: "ociosidade",
                                  })
                                }
                              >
                                <Eye className="size-3" />
                                Ver Janelas ({t.qtd_periodos_ociosos ?? 0})
                              </Button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    <DataTablePagination
                      currentPage={currentPage}
                      totalPages={idlePages}
                      pageSize={pageSize}
                      totalItems={sortedIdlePlots.length}
                      onPageChange={setCurrentPage}
                      onPageSizeChange={(s) => {
                        setPageSize(s);
                        setCurrentPage(1);
                      }}
                      itemName={terms.singularPluralLower}
                      position="bottom"
                    />
                  </div>
                );
              })()
            ) : (
              (() => {
                const rawRows =
                  level === "empresa"
                    ? empresas
                    : level === "fazenda"
                      ? fazendas
                      : filteredFisicos;
                const sortedAgg = [...rawRows].sort(
                  (a, b) =>
                    b.dias_ociosos_totais - a.dias_ociosos_totais ||
                    b.taxa_ociosidade_pct - a.taxa_ociosidade_pct
                );
                return (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-muted/50 border-b border-border text-[11px] font-semibold uppercase text-muted-foreground">
                        <tr>
                          <th className="px-4 py-2.5">
                            {level === "empresa"
                              ? "Empresa"
                              : level === "fazenda"
                                ? "Fazenda"
                                : terms.fisico}
                          </th>
                          <th className="px-4 py-2.5 text-right">{terms.plural}</th>
                          <th className="px-4 py-2.5 text-right">Dias Safra × {terms.plural}</th>
                          <th className="px-4 py-2.5 text-right">Dias Ociosos</th>
                          <th className="px-4 py-2.5 text-right">% Ociosidade</th>
                          <th className="px-4 py-2.5 text-right">Taxa Otimização</th>
                          <th className="px-4 py-2.5">Maior Ocioso</th>
                          <th className="px-4 py-2.5 text-right">Ações</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {sortedAgg.map((row) => {
                          const rowId =
                            level === "empresa"
                              ? row.empresa_id || row.id
                              : level === "fazenda"
                                ? row.fazenda_id || row.id
                                : row.talhao_fisico_id || row.id;
                          return (
                            <tr key={rowId} className="hover:bg-muted/30">
                              <td className="px-4 py-2.5">
                                <div className="font-semibold text-foreground">{row.nome}</div>
                                <div className="text-[10px] text-muted-foreground">
                                  {level === "talhao_fisico"
                                    ? `${row.fazenda_nome} · `
                                    : ""}
                                  {row.talhoes_sem_cultivo > 0
                                    ? `${row.talhoes_sem_cultivo} sem plantio na safra`
                                    : "Todos com plantio"}
                                </div>
                              </td>
                              <td className="px-4 py-2.5 text-right font-mono">{row.total_talhoes}</td>
                              <td className="px-4 py-2.5 text-right font-mono">
                                {row.dias_disponiveis_totais.toLocaleString("pt-BR")}d
                              </td>
                              <td className="px-4 py-2.5 text-right font-mono font-bold text-amber-600 dark:text-amber-400">
                                {row.dias_ociosos_totais.toLocaleString("pt-BR")}d
                              </td>
                              <td className="px-4 py-2.5 text-right font-mono font-semibold text-amber-700 dark:text-amber-300">
                                {fmtNum(row.taxa_ociosidade_pct, 1)}%
                              </td>
                              <td className="px-4 py-2.5 text-right font-mono font-bold text-sky-600 dark:text-sky-400">
                                {fmtNum(row.taxa_otimizacao_pct, 1)}%
                              </td>
                              <td className="px-4 py-2.5">
                                {(row.maior_ocioso_dias ?? 0) > 0 ? (
                                  <div>
                                    <span className="font-semibold text-foreground">
                                      {row.maior_ocioso_talhao}
                                    </span>{" "}
                                    <span className="font-mono text-amber-700 dark:text-amber-300">
                                      ({row.maior_ocioso_dias}d)
                                    </span>
                                    {(row.maior_periodo_ocioso_dias ?? 0) > 0 && (
                                      <div className="text-[10px] text-muted-foreground">
                                        Maior janela contínua: {row.maior_periodo_ocioso_dias}d
                                      </div>
                                    )}
                                  </div>
                                ) : (
                                  <span className="text-emerald-600 dark:text-emerald-400">0d</span>
                                )}
                              </td>
                              <td className="px-4 py-2.5 text-right whitespace-nowrap">
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  className="h-7 px-2.5 text-xs gap-1 text-amber-700 dark:text-amber-300 border-amber-500/30"
                                  onClick={() =>
                                    setAuditTarget({
                                      level,
                                      id: rowId,
                                      safraId: null,
                                      initialTab: "ociosidade",
                                    })
                                  }
                                >
                                  <Eye className="size-3" />
                                  Ver Janelas Ociosas
                                </Button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                );
              })()
            )}
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* MODO 3: EVOLUÇÃO ENTRE SAFRAS (EMPRESA / FAZENDA / TALHÃO)          */}
      {/* =================================================================== */}
      {viewMode === "evolucao" && (
        <div className="space-y-4">
          {safrasEvol.length === 0 ? (
            <div className="rounded-xl border border-border bg-card p-10 text-center text-xs text-muted-foreground">
              Nenhuma safra com datas válidas encontrada para montar a evolução histórica.
            </div>
          ) : (
            <>
              {/* Seletor de Nível diretamente acima da evolução */}
              {levelSwitcherBar}

              {/* Barra de seleção das Safras exibidas nas tabelas e gráficos de Evolução */}
              <div className="rounded-xl border border-border bg-card px-4 py-2.5 shadow-sm flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] font-semibold text-muted-foreground flex items-center gap-1 mr-1">
                    <Calendar className="size-3.5 text-primary" />
                    Safras exibidas ({visibleSafrasEvol.length}/{safrasEvol.length}):
                  </span>
                  {safrasEvol.map((sf) => {
                    const isVisible = visibleSafrasEvol.some((v) => v.id === sf.id);
                    const isLastVisible = isVisible && visibleSafrasEvol.length === 1;
                    return (
                      <button
                        key={sf.id}
                        type="button"
                        disabled={isLastVisible}
                        onClick={() => toggleEvolSafraVisibility(sf.id)}
                        title={
                          isLastVisible
                            ? "Mantenha ao menos 1 safra marcada"
                            : isVisible
                              ? `Clique para ocultar a safra ${sf.nome}`
                              : `Clique para exibir a safra ${sf.nome}`
                        }
                        className={cn(
                          "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold border transition-colors cursor-pointer disabled:cursor-not-allowed",
                          isVisible
                            ? "bg-primary/10 text-primary border-primary/35 hover:bg-primary/15"
                            : "bg-muted/40 text-muted-foreground/70 border-border/70 line-through hover:text-foreground hover:bg-muted"
                        )}
                      >
                        <CheckCircle2
                          className={cn(
                            "size-3 shrink-0",
                            isVisible ? "text-primary" : "text-muted-foreground/40"
                          )}
                        />
                        <span>{sf.nome}</span>
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center gap-1.5">
                  {safrasEvol.length > 5 && (
                    <button
                      type="button"
                      onClick={() => setHiddenEvolSafraIds(null)}
                      className={cn(
                        "text-[11px] font-medium px-2 py-0.5 rounded border cursor-pointer transition-colors",
                        isShowingLast5
                          ? "border-primary/40 bg-primary/10 text-primary font-semibold"
                          : "text-muted-foreground hover:text-foreground border-border/80 bg-background"
                      )}
                      title="Exibir somente as 5 safras mais recentes"
                    >
                      Últimas 5
                    </button>
                  )}
                  {visibleSafrasEvol.length < safrasEvol.length && (
                    <button
                      type="button"
                      onClick={() => setHiddenEvolSafraIds([])}
                      className="text-[11px] font-semibold text-primary hover:underline px-1.5 py-0.5 cursor-pointer"
                    >
                      Exibir todas
                    </button>
                  )}
                </div>
              </div>

              {/* NÍVEL EMPRESA — Gráfico comparativo + Tabela Empresas × Safras */}
              {level === "empresa" && (
                <div className="space-y-4">
                  <div className="rounded-xl border border-border bg-card p-5 shadow-sm space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <h4 className="text-xs font-bold uppercase tracking-wider text-foreground flex items-center gap-1.5">
                          <TrendingUp className="size-4 text-primary" />
                          Curva Evolutiva — Consolidado da Empresa ({visibleSafrasEvol.length} safra(s))
                        </h4>
                        <p className="text-[11px] text-muted-foreground">
                          Comparativo entre Proporcional na Janela e Por Data de Colheita. Clique em qualquer safra para auditar os cálculos.
                        </p>
                      </div>
                      <div className="flex items-center gap-3 text-[11px]">
                        <span className="inline-flex items-center gap-1.5">
                          <span className="size-2.5 rounded-xs bg-primary" />
                          Proporcional na Janela
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <span className="size-2.5 rounded-xs bg-emerald-500" />
                          Por Data de Colheita
                        </span>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3 pt-2">
                      {(() => {
                        const visibleIds = new Set(visibleSafrasEvol.map((s) => s.id));
                        const visibleSeries = evol!.consolidado.filter((pt) =>
                          visibleIds.has(pt.safra_id)
                        );
                        return visibleSeries.map((pt, idx) => {
                          const hProp = Math.max(8, Math.round((pt.ciclo_proporcional / maxEvolVal) * 100));
                          const hColh = Math.max(8, Math.round((pt.ciclo_colheita / maxEvolVal) * 100));
                          const prevPt = idx > 0 ? visibleSeries[idx - 1] : null;
                          const delta = prevPt
                            ? metricMode === "proporcional"
                              ? pt.ciclo_proporcional - prevPt.ciclo_proporcional
                              : pt.ciclo_colheita - prevPt.ciclo_colheita
                            : null;
                          return (
                            <button
                              key={pt.safra_id}
                              type="button"
                              onClick={() =>
                                setAuditTarget({
                                  level: "consolidado",
                                  id: "CONSOLIDADO",
                                  safraId: pt.safra_id,
                                })
                              }
                              className={cn(
                                "rounded-xl border p-3 text-left transition-all cursor-pointer hover:border-primary/60 hover:shadow-sm",
                                pt.selecionada_no_filtro
                                  ? "border-primary/50 bg-primary/5"
                                  : "border-border bg-muted/15"
                              )}
                            >
                              <div className="flex items-center justify-between gap-1 mb-2">
                                <span className="text-xs font-bold text-foreground">
                                  {pt.safra_nome}
                                </span>
                                <DeltaPill delta={delta} />
                              </div>
                              <div className="h-24 flex items-end justify-center gap-2 px-2 py-1 rounded bg-background/70 border border-border/50">
                                <div className="flex flex-col items-center gap-0.5 flex-1 h-full justify-end">
                                  <span className="text-[10px] font-mono font-bold text-primary">
                                    {fmtNum(pt.ciclo_proporcional, 2)}
                                  </span>
                                  <div
                                    className="w-full max-w-[26px] rounded-t bg-primary"
                                    style={{ height: `${hProp}%` }}
                                  />
                                </div>
                                <div className="flex flex-col items-center gap-0.5 flex-1 h-full justify-end">
                                  <span className="text-[10px] font-mono font-bold text-emerald-600 dark:text-emerald-400">
                                    {fmtNum(pt.ciclo_colheita, 2)}
                                  </span>
                                  <div
                                    className="w-full max-w-[26px] rounded-t bg-emerald-500"
                                    style={{ height: `${hColh}%` }}
                                  />
                                </div>
                              </div>
                              <div className="mt-2 flex items-center justify-between text-[10px] text-muted-foreground">
                                <span>{fmtNum(pt.taxa_ocupacao_pct, 0)}% ocup.</span>
                                <span className="text-primary font-medium">Auditar →</span>
                              </div>
                            </button>
                          );
                        });
                      })()}
                    </div>
                  </div>

                  {/* Tabela por Empresa × Safras */}
                  <div className="rounded-xl border border-border bg-card shadow-sm overflow-hidden">
                    <div className="px-4 py-3 border-b border-border flex items-center justify-between flex-wrap gap-2">
                      <h4 className="text-xs font-bold uppercase tracking-wider text-foreground">
                        Matriz Evolutiva por Empresa ({metricMode === "proporcional" ? "Proporcional" : "Por Colheita"})
                      </h4>
                      <span className="text-[11px] text-muted-foreground">
                        Subtítulo da célula: % de ocupação temporal · Clique para auditar a safra
                      </span>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-muted/50 border-b border-border text-[11px] font-semibold uppercase text-muted-foreground">
                          <tr>
                            <th className="px-4 py-2.5">Empresa</th>
                            {visibleSafrasEvol.map((sf) => (
                              <th
                                key={sf.id}
                                className={cn(
                                  "px-3 py-2.5 text-right whitespace-nowrap",
                                  sf.selecionada_no_filtro && "text-primary"
                                )}
                              >
                                {sf.nome}
                              </th>
                            ))}
                            <th className="px-3 py-2.5 text-right">Média</th>
                            <th className="px-3 py-2.5 text-right">Δ Últ. Safra</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border">
                          {evol!.empresas.map((emp) => {
                            const { media, delta } = computeVisibleEvolStats(emp.por_safra);
                            return (
                              <tr key={emp.empresa_id} className="hover:bg-muted/30">
                                <td className="px-4 py-2.5 font-semibold text-foreground">
                                  {emp.empresa_nome}
                                </td>
                                {visibleSafrasEvol.map((sf) => {
                                  const cell = emp.por_safra[sf.id];
                                  if (!cell) {
                                    return (
                                      <td key={sf.id} className="px-3 py-2.5 text-right text-muted-foreground">
                                        —
                                      </td>
                                    );
                                  }
                                  const val = cell[metricKey];
                                  return (
                                    <td key={sf.id} className="px-3 py-2.5 text-right">
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setAuditTarget({
                                            level: "empresa",
                                            id: emp.empresa_id,
                                            safraId: sf.id,
                                          })
                                        }
                                        className="inline-flex flex-col items-end hover:underline cursor-pointer"
                                        title={`Auditar ${emp.empresa_nome} na safra ${sf.nome} · Ocupação temporal: ${fmtNum(cell.taxa_ocupacao_pct, 1)}% · Base: ${cell.total_talhoes} ${terms.pluralLower}`}
                                      >
                                        <span className={cn("font-mono font-bold", getCycleColorClass(val))}>
                                          {fmtNum(val, 2)}
                                        </span>
                                        <span className="text-[9px] text-muted-foreground font-mono">
                                          {fmtNum(cell.taxa_ocupacao_pct, 0)}% ocup.
                                        </span>
                                      </button>
                                    </td>
                                  );
                                })}
                                <td className="px-3 py-2.5 text-right font-mono font-bold text-foreground">
                                  {fmtNum(media, 2)}
                                </td>
                                <td className="px-3 py-2.5 text-right">
                                  <DeltaPill delta={delta} />
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}

              {/* NÍVEL FAZENDA — Matriz Fazendas × Safras */}
              {level === "fazenda" && (
                <div className="rounded-xl border border-border bg-card shadow-sm overflow-hidden">
                  <div className="px-4 py-3 border-b border-border flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <h4 className="text-xs font-bold uppercase tracking-wider text-foreground flex items-center gap-1.5">
                        <MapPin className="size-3.5 text-primary" />
                        Evolução por Fazenda entre Safras ({evol!.por_fazenda.length})
                      </h4>
                      <p className="text-[11px] text-muted-foreground">
                        Critério ativo: <strong>{metricMode === "proporcional" ? "Proporcional na Janela" : "Por Data de Colheita"}</strong>. Abaixo do ciclo: <strong>% de ocupação temporal</strong> e <strong>qtd. de {terms.pluralLower}</strong> na base. Clique para auditar.
                      </p>
                    </div>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-muted/50 border-b border-border text-[11px] font-semibold uppercase text-muted-foreground">
                        <tr>
                          <th className="px-4 py-2.5">Fazenda</th>
                          {visibleSafrasEvol.map((sf) => (
                            <th
                              key={sf.id}
                              className={cn(
                                "px-3 py-2.5 text-right whitespace-nowrap",
                                sf.selecionada_no_filtro && "text-primary"
                              )}
                            >
                              {sf.nome}
                            </th>
                          ))}
                          <th className="px-3 py-2.5 text-right">Média</th>
                          <th className="px-3 py-2.5 text-right">Δ Últ. Safra</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {evol!.por_fazenda.map((fz) => {
                          const { media, delta } = computeVisibleEvolStats(fz.por_safra);
                          return (
                            <tr key={fz.fazenda_id} className="hover:bg-muted/30">
                              <td className="px-4 py-2.5">
                                <div className="font-semibold text-foreground">{fz.fazenda_nome}</div>
                                <div className="text-[10px] text-muted-foreground">{fz.empresa_nome}</div>
                              </td>
                              {visibleSafrasEvol.map((sf) => {
                                const cell = fz.por_safra[sf.id];
                                if (!cell) {
                                  return (
                                    <td key={sf.id} className="px-3 py-2.5 text-right text-muted-foreground">
                                      —
                                    </td>
                                  );
                                }
                                const val = cell[metricKey];
                                return (
                                  <td key={sf.id} className="px-3 py-2.5 text-right">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setAuditTarget({
                                          level: "fazenda",
                                          id: fz.fazenda_id,
                                          safraId: sf.id,
                                        })
                                      }
                                      className="inline-flex flex-col items-end hover:underline cursor-pointer"
                                      title={`Auditar ${fz.fazenda_nome} na safra ${sf.nome} · Prop: ${fmtNum(cell.ciclo_proporcional, 2)} · Colh: ${fmtNum(cell.ciclo_colheita, 2)} · Ocupação temporal: ${fmtNum(cell.taxa_ocupacao_pct, 1)}% · Base: ${cell.total_talhoes} ${terms.pluralLower}`}
                                    >
                                      <span className={cn("font-mono font-bold", getCycleColorClass(val))}>
                                        {fmtNum(val, 2)}
                                      </span>
                                      <span className="text-[9px] text-muted-foreground font-mono whitespace-nowrap">
                                        {fmtNum(cell.taxa_ocupacao_pct, 0)}% ocup. · {cell.total_talhoes}{" "}
                                        {onlyPivot ? "piv." : "talh."}
                                      </span>
                                    </button>
                                  </td>
                                );
                              })}
                              <td className="px-3 py-2.5 text-right font-mono font-bold text-foreground">
                                {fmtNum(media, 2)}
                              </td>
                              <td className="px-3 py-2.5 text-right">
                                <DeltaPill delta={delta} />
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* NÍVEL TALHÃO FÍSICO — Matriz Talhões Físicos × Safras */}
              {level === "talhao_fisico" && (
                <div className="rounded-xl border border-border bg-card shadow-sm overflow-hidden">
                  <div className="p-4 border-b border-border flex flex-col md:flex-row md:items-center justify-between gap-3">
                    <div>
                      <h4 className="text-xs font-bold uppercase tracking-wider text-foreground flex items-center gap-1.5">
                        <Layers className="size-3.5 text-primary" />
                        Evolução por {terms.fisico} entre Safras ({filteredEvolFisicos.length})
                      </h4>
                      <p className="text-[11px] text-muted-foreground">
                        Abaixo do ciclo: <strong>% de ocupação temporal</strong> e <strong>qtd. de {terms.logicos.toLowerCase()}</strong>. Clique em qualquer valor para auditar.
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <div className="relative w-full sm:w-56">
                        <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
                        <Input
                          value={searchPlot}
                          onChange={(e) => setSearchPlot(e.target.value)}
                          placeholder={`Buscar ${terms.fisicoLower} ou fazenda...`}
                          className="h-8 pl-8 text-xs"
                        />
                      </div>
                      <div className="w-full sm:w-56">
                        <SearchableFilterSelect
                          label="Fazendas"
                          allLabel="Todas as fazendas"
                          searchPlaceholder="Pesquisar fazenda..."
                          icon={<MapPin className="size-3.5 text-muted-foreground" />}
                          options={localFarmOptions}
                          selectedIds={farmFiltersLocal}
                          onChange={(ids) => {
                            setFarmFiltersLocal(ids);
                            setPhysicalFiltersLocal([]);
                          }}
                        />
                      </div>
                    </div>
                  </div>

                  <div className="overflow-x-auto">
                    <DataTablePagination
                      currentPage={currentPage}
                      totalPages={totalPages}
                      pageSize={pageSize}
                      totalItems={filteredEvolFisicos.length}
                      onPageChange={setCurrentPage}
                      onPageSizeChange={(s) => {
                        setPageSize(s);
                        setCurrentPage(1);
                      }}
                      itemName={terms.fisicosLower}
                      position="top"
                    />
                    <table className="w-full text-left text-xs">
                      <thead className="bg-muted/50 border-b border-border text-[11px] font-semibold uppercase text-muted-foreground">
                        <tr>
                          <th className="px-4 py-2.5">{terms.fisico} / Fazenda</th>
                          {visibleSafrasEvol.map((sf) => (
                            <th
                              key={sf.id}
                              className={cn(
                                "px-3 py-2.5 text-right whitespace-nowrap",
                                sf.selecionada_no_filtro && "text-primary"
                              )}
                            >
                              {sf.nome}
                            </th>
                          ))}
                          <th className="px-3 py-2.5 text-right">Média</th>
                          <th className="px-3 py-2.5 text-right">Δ Últ. Safra</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {paginatedEvolFisicos.map((tf) => {
                          const { media, delta } = computeVisibleEvolStats(tf.por_safra);
                          return (
                            <tr key={tf.talhao_fisico_id} className="hover:bg-muted/30">
                              <td className="px-4 py-2.5">
                                <div className="font-semibold text-foreground">
                                  {tf.talhao_fisico_codigo}
                                </div>
                                <div className="text-[10px] text-muted-foreground">
                                  {tf.fazenda_nome}
                                </div>
                              </td>
                              {visibleSafrasEvol.map((sf) => {
                                const cell = tf.por_safra[sf.id];
                                if (!cell) {
                                  return (
                                    <td key={sf.id} className="px-3 py-2.5 text-right text-muted-foreground">
                                      —
                                    </td>
                                  );
                                }
                                const val = cell[metricKey];
                                return (
                                  <td key={sf.id} className="px-3 py-2.5 text-right">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setAuditTarget({
                                          level: "talhao_fisico",
                                          id: tf.talhao_fisico_id,
                                          safraId: sf.id,
                                        })
                                      }
                                      className="inline-flex flex-col items-end hover:underline cursor-pointer"
                                      title={`Auditar ${tf.talhao_fisico_codigo} na safra ${sf.nome} · Prop: ${fmtNum(cell.ciclo_proporcional, 2)} · Colh: ${fmtNum(cell.ciclo_colheita, 2)} · Ocupação temporal: ${fmtNum(cell.taxa_ocupacao_pct, 1)}% · Divisões lógicas: ${cell.total_talhoes}`}
                                    >
                                      <span className={cn("font-mono font-bold", getCycleColorClass(val))}>
                                        {fmtNum(val, 2)}
                                      </span>
                                      <span className="text-[9px] text-muted-foreground font-mono whitespace-nowrap">
                                        {fmtNum(cell.taxa_ocupacao_pct, 0)}% ocup. · {cell.total_talhoes}{" "}
                                        {onlyPivot ? "piv." : "talh."}
                                      </span>
                                    </button>
                                  </td>
                                );
                              })}
                              <td className="px-3 py-2.5 text-right font-mono font-bold text-foreground">
                                {fmtNum(media, 2)}
                              </td>
                              <td className="px-3 py-2.5 text-right">
                                <DeltaPill delta={delta} />
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                    <DataTablePagination
                      currentPage={currentPage}
                      totalPages={totalPages}
                      pageSize={pageSize}
                      totalItems={filteredEvolFisicos.length}
                      onPageChange={setCurrentPage}
                      onPageSizeChange={(s) => {
                        setPageSize(s);
                        setCurrentPage(1);
                      }}
                      itemName={terms.fisicosLower}
                      position="bottom"
                    />
                  </div>
                </div>
              )}

              {/* NÍVEL TALHÃO LÓGICO — Matriz Talhões Lógicos × Safras */}
              {level === "talhao" && (
                <div className="rounded-xl border border-border bg-card shadow-sm overflow-hidden">
                  <div className="p-4 border-b border-border flex flex-col md:flex-row md:items-center justify-between gap-3">
                    <div>
                      <h4 className="text-xs font-bold uppercase tracking-wider text-foreground flex items-center gap-1.5">
                        <Sprout className="size-3.5 text-primary" />
                        Evolução por {terms.logico} entre Safras ({filteredEvolTalhoes.length})
                      </h4>
                      <p className="text-[11px] text-muted-foreground">
                        Clique em qualquer valor da matriz para abrir a Memória de Cálculo daquele {terms.logico} naquela Safra
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <div className="relative w-full sm:w-52">
                        <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
                        <Input
                          value={searchPlot}
                          onChange={(e) => setSearchPlot(e.target.value)}
                          placeholder={`Buscar ${terms.singularLower} ou fazenda...`}
                          className="h-8 pl-8 text-xs"
                        />
                      </div>
                      <div className="w-full sm:w-52">
                        <SearchableFilterSelect
                          label="Fazendas"
                          allLabel="Todas as fazendas"
                          searchPlaceholder="Pesquisar fazenda..."
                          icon={<MapPin className="size-3.5 text-muted-foreground" />}
                          options={localFarmOptions}
                          selectedIds={farmFiltersLocal}
                          onChange={(ids) => {
                            setFarmFiltersLocal(ids);
                            setPhysicalFiltersLocal([]);
                          }}
                        />
                      </div>
                      <div className="w-full sm:w-56">
                        <SearchableFilterSelect
                          label={terms.fisicos}
                          allLabel={terms.todosFisicos}
                          searchPlaceholder={`Pesquisar ${terms.fisicoLower}...`}
                          icon={<Layers className="size-3.5 text-muted-foreground" />}
                          options={localPhysicalOptions}
                          selectedIds={physicalFiltersLocal}
                          onChange={setPhysicalFiltersLocal}
                        />
                      </div>
                    </div>
                  </div>

                  <div className="overflow-x-auto">
                    <DataTablePagination
                      currentPage={currentPage}
                      totalPages={totalPages}
                      pageSize={pageSize}
                      totalItems={filteredEvolTalhoes.length}
                      onPageChange={setCurrentPage}
                      onPageSizeChange={(s) => {
                        setPageSize(s);
                        setCurrentPage(1);
                      }}
                      itemName={terms.singularPluralLower}
                      position="top"
                    />
                    <table className="w-full text-left text-xs">
                      <thead className="bg-muted/50 border-b border-border text-[11px] font-semibold uppercase text-muted-foreground">
                        <tr>
                          <th className="px-4 py-2.5">{terms.singular} / Fazenda</th>
                          {visibleSafrasEvol.map((sf) => (
                            <th
                              key={sf.id}
                              className={cn(
                                "px-3 py-2.5 text-right whitespace-nowrap",
                                sf.selecionada_no_filtro && "text-primary"
                              )}
                            >
                              {sf.nome}
                            </th>
                          ))}
                          <th className="px-3 py-2.5 text-right">Média</th>
                          <th className="px-3 py-2.5 text-right">Δ Últ. Safra</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {paginatedEvolTalhoes.map((t) => {
                          const { media, delta } = computeVisibleEvolStats(t.por_safra);
                          return (
                            <tr key={t.talhao_key} className="hover:bg-muted/30">
                              <td className="px-4 py-2.5">
                                <div className="font-semibold text-foreground flex items-center gap-1.5">
                                  <span>{t.pivo_talhao_codigo}</span>
                                  {t.talhao_fisico_codigo &&
                                    t.talhao_fisico_codigo !== t.pivo_talhao_codigo && (
                                      <span className="text-[10px] px-1 rounded bg-muted text-muted-foreground">
                                        {t.talhao_fisico_codigo}
                                      </span>
                                    )}
                                </div>
                                <div className="text-[10px] text-muted-foreground">
                                  {t.fazenda_nome}
                                </div>
                              </td>
                              {visibleSafrasEvol.map((sf) => {
                                const cell = t.por_safra[sf.id];
                                if (!cell) {
                                  return (
                                    <td key={sf.id} className="px-3 py-2.5 text-right text-muted-foreground">
                                      —
                                    </td>
                                  );
                                }
                                const val = cell[metricKey];
                                return (
                                  <td key={sf.id} className="px-3 py-2.5 text-right">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setAuditTarget({
                                          level: "talhao",
                                          id: cell.row_id || `${t.talhao_key}@${sf.id}`,
                                          safraId: sf.id,
                                        })
                                      }
                                      className="inline-flex flex-col items-end hover:underline cursor-pointer"
                                      title={`Auditar ${t.pivo_talhao_codigo} na safra ${sf.nome} (Prop: ${fmtNum(cell.ciclo_proporcional, 2)} · Colh: ${fmtNum(cell.ciclo_colheita, 2)} · ${cell.dias_ocupados_unicos}/${cell.dias_janela}d)`}
                                    >
                                      <span className={cn("font-mono font-bold", getCycleColorClass(val))}>
                                        {fmtNum(val, 2)}
                                      </span>
                                      <span className="text-[9px] text-muted-foreground font-mono">
                                        {cell.dias_ocupados_unicos ?? 0}d ocup.
                                      </span>
                                    </button>
                                  </td>
                                );
                              })}
                              <td className="px-3 py-2.5 text-right font-mono font-bold text-foreground">
                                {fmtNum(media, 2)}
                              </td>
                              <td className="px-3 py-2.5 text-right">
                                <DeltaPill delta={delta} />
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                    <DataTablePagination
                      currentPage={currentPage}
                      totalPages={totalPages}
                      pageSize={pageSize}
                      totalItems={filteredEvolTalhoes.length}
                      onPageChange={setCurrentPage}
                      onPageSizeChange={(s) => {
                        setPageSize(s);
                        setCurrentPage(1);
                      }}
                      itemName={terms.singularPluralLower}
                      position="bottom"
                    />
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      )}
      </div>
      </RefreshingOverlay>

      {/* Modal Reutilizável de Memória de Cálculo Auditável */}
      <CalculationAuditModal
        open={Boolean(auditTarget)}
        onOpenChange={(open) => {
          if (!open) setAuditTarget(null);
        }}
        target={auditTarget}
        onNavigateTarget={setAuditTarget}
        data={data}
        metricMode={metricMode}
        isOnlyPivot={onlyPivot}
      />
    </div>
  );
}
