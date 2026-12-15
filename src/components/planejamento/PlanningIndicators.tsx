import React, { useState, useEffect, useMemo, useCallback, useRef } from "react";
import {
  api,
  type PlanningIndicators as IndicatorsType,
  type FieldEfficiencyResponse,
  type Season,
  type Farm,
  type Crop,
  type CropPlan,
  type Partner,
} from "@/services/api";
import { StatusBadge } from "./StatusBadge";
import { getDefaultCurrentSeasonIds } from "./PlanningAlertsView";
import { PlanningEfficiencySection, getEfficiencyStyle } from "./PlanningEfficiencySection";
import { FieldEfficiencySection } from "./FieldEfficiencySection";
import { SearchableFilterSelect } from "@/components/common/SearchableFilterSelect";
import { IrrigationFilterSelect } from "@/components/common/IrrigationFilterSelect";
import { IndeterminateProgressBar, RefreshingOverlay } from "@/components/common/RefreshingOverlay";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import {
  BarChart3,
  Calendar,
  CalendarRange,
  Layers,
  Sprout,
  TrendingUp,
  MapPin,
  Building2,
  FilterX,
  RefreshCw,
  ChevronDown,
  X,
  Handshake,
  CheckCircle2,
  Droplets,
  Sun,
  Target,
  LayoutGrid,
} from "lucide-react";

interface PeriodFilterSelectProps {
  startDate: string;
  endDate: string;
  onStartDateChange: (val: string) => void;
  onEndDateChange: (val: string) => void;
  onClear: () => void;
}

function PeriodFilterSelect({
  startDate,
  endDate,
  onStartDateChange,
  onEndDateChange,
  onClear,
}: PeriodFilterSelectProps) {
  const [open, setOpen] = useState(false);

  const hasSelection = Boolean(startDate || endDate);

  const triggerText = useMemo(() => {
    if (!startDate && !endDate) return "Todo o Período";
    const formatBR = (d: string) => {
      try {
        const [yyyy, mm, dd] = d.split("-");
        if (dd && mm) return `${dd}/${mm}/${yyyy?.slice(2) || ""}`;
        return d;
      } catch {
        return d;
      }
    };
    if (startDate && endDate) {
      return `${formatBR(startDate)} a ${formatBR(endDate)}`;
    }
    if (startDate) {
      return `De ${formatBR(startDate)}`;
    }
    return `Até ${formatBR(endDate)}`;
  }, [startDate, endDate]);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          className={cn(
            "flex h-8 w-full items-center justify-between gap-1.5 rounded-md border border-input bg-background px-2.5 text-xs text-foreground shadow-xs transition-colors hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring cursor-pointer",
            hasSelection && "border-primary/50 bg-primary/5 font-medium"
          )}
        >
          <div className="flex items-center gap-1.5 min-w-0 truncate">
            <CalendarRange className="size-3.5 text-muted-foreground shrink-0" />
            <span className={cn("truncate", !hasSelection && "text-muted-foreground font-normal")}>
              {triggerText}
            </span>
          </div>

          <div className="flex items-center gap-1 shrink-0 ml-1">
            {hasSelection && (
              <span
                role="button"
                tabIndex={0}
                onClick={(e) => {
                  e.stopPropagation();
                  onClear();
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.stopPropagation();
                    onClear();
                  }
                }}
                className="grid size-4 place-items-center rounded-full hover:bg-muted text-muted-foreground hover:text-foreground cursor-pointer transition-colors"
                title="Limpar período"
              >
                <X className="size-2.5" />
              </span>
            )}
            <ChevronDown
              className={cn(
                "size-3.5 text-muted-foreground transition-transform duration-200",
                open && "rotate-180"
              )}
            />
          </div>
        </button>
      </PopoverTrigger>

      <PopoverContent className="w-[380px] p-4 shadow-xl" align="end">
        <div className="space-y-4">
          <div className="flex items-center justify-between border-b border-border/80 pb-2.5">
            <div className="flex items-center gap-2 font-semibold text-xs text-foreground">
              <CalendarRange className="size-4 text-primary" />
              <span>Filtrar por Período</span>
            </div>
            {hasSelection && (
              <button
                type="button"
                onClick={onClear}
                className="text-xs text-muted-foreground hover:text-foreground underline cursor-pointer"
              >
                Limpar datas
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider block">
                Data Inicial
              </label>
              <Input
                type="date"
                value={startDate}
                onChange={(e) => onStartDateChange(e.target.value)}
                className="h-9 text-xs bg-background px-3"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider block">
                Data Final
              </label>
              <Input
                type="date"
                value={endDate}
                onChange={(e) => onEndDateChange(e.target.value)}
                className="h-9 text-xs bg-background px-3"
              />
            </div>
          </div>

          {/* Atalhos Rápidos */}
          <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
            <button
              type="button"
              onClick={() => {
                const now = new Date();
                const year = now.getFullYear();
                onStartDateChange(`${year}-01-01`);
                onEndDateChange(`${year}-12-31`);
              }}
              className="text-[11px] px-2 py-1 rounded bg-muted/60 hover:bg-muted text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
            >
              Ano Atual
            </button>
            <button
              type="button"
              onClick={() => {
                const now = new Date();
                const past = new Date();
                past.setDate(past.getDate() - 30);
                onStartDateChange(past.toISOString().slice(0, 10));
                onEndDateChange(now.toISOString().slice(0, 10));
              }}
              className="text-[11px] px-2 py-1 rounded bg-muted/60 hover:bg-muted text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
            >
              Últimos 30 dias
            </button>
            <button
              type="button"
              onClick={() => {
                const now = new Date();
                const past = new Date();
                past.setDate(past.getDate() - 90);
                onStartDateChange(past.toISOString().slice(0, 10));
                onEndDateChange(now.toISOString().slice(0, 10));
              }}
              className="text-[11px] px-2 py-1 rounded bg-muted/60 hover:bg-muted text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
            >
              Últimos 90 dias
            </button>
          </div>

          <div className="flex items-center justify-between pt-2 border-t border-border/60">
            <span className="text-[11px] text-muted-foreground">
              {hasSelection ? "Período selecionado" : "Todo o histórico"}
            </span>
            <Button
              type="button"
              size="sm"
              variant="default"
              className="h-8 text-xs px-3.5"
              onClick={() => setOpen(false)}
            >
              Concluir
            </Button>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
}

export function PlanningIndicators() {
  const [indicators, setIndicators] = useState<IndicatorsType | null>(null);
  const [loading, setLoading] = useState(true);
  const [fieldEfficiency, setFieldEfficiency] = useState<FieldEfficiencyResponse | null>(null);
  const [loadingFieldEfficiency, setLoadingFieldEfficiency] = useState(false);
  const [incluirSemPlanejamento, setIncluirSemPlanejamento] = useState<boolean>(true);
  // Default na Eficiência dos Talhões: apenas realizados (Plantado e Colhido); Rascunho e Planejado desmarcados por padrão
  const [fieldEffStatuses, setFieldEffStatuses] = useState<string[]>(["FINALIZADO", "COLHIDO"]);
  const [seasons, setSeasons] = useState<Season[]>([]);
  const [farms, setFarms] = useState<Farm[]>([]);
  const [crops, setCrops] = useState<Crop[]>([]);
  const [partners, setPartners] = useState<Partner[]>([]);

  // Filtros com suporte a multi-seleção e nomes limpos
  const [selectedFarms, setSelectedFarms] = useState<string[]>([]);
  const [selectedSeasons, setSelectedSeasons] = useState<string[]>([]);
  const [catalogLoaded, setCatalogLoaded] = useState(false);
  const hasInitializedDefaultSafraRef = useRef(false);
  const indicatorsReqIdRef = useRef(0);
  const fieldEffReqIdRef = useRef(0);
  const [selectedCrops, setSelectedCrops] = useState<string[]>([]);
  const [selectedPartners, setSelectedPartners] = useState<string[]>([]);
  const [selectedStatuses, setSelectedStatuses] = useState<string[]>([]);
  const [selectedIrrigations, setSelectedIrrigations] = useState<string[]>([]);
  const [startDate, setStartDate] = useState<string>("");
  const [endDate, setEndDate] = useState<string>("");
  const [toleranciaDias, setToleranciaDias] = useState<number>(7);
  const [activeSubTab, setActiveSubTab] = useState<"geral" | "eficiencia" | "talhoes">("geral");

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

  useEffect(() => {
    Promise.all([
      api.getSeasons().catch(() => []),
      api.getFarms().catch(() => []),
      api.getCrops().catch(() => []),
      api.getPartners().catch(() => []),
    ])
      .then(([sData, fData, cData, partData]) => {
        setSeasons(sData);
        setFarms(fData);
        setCrops(cData);
        setPartners(partData);
        if (!hasInitializedDefaultSafraRef.current && sData.length > 0) {
          hasInitializedDefaultSafraRef.current = true;
          const defaultIds = getDefaultCurrentSeasonIds(sData);
          if (defaultIds.length > 0) {
            setSelectedSeasons(defaultIds);
          }
        }
      })
      .finally(() => {
        setCatalogLoaded(true);
      });
  }, []);

  // Conjuntos de IDs que possuem planejamento (retornados direto do backend sem limite de paginação)
  const plannedSets = useMemo(() => {
    const fd = indicators?.filtros_disponiveis;
    return {
      farmIds: new Set<string>((fd?.fazendas || []).map(String)),
      seasonIds: new Set<string>((fd?.safras || []).map(String)),
      cropIds: new Set<string>((fd?.culturas || []).map(String)),
      partnerIds: new Set<string>((fd?.parceiros || []).map(String)),
    };
  }, [indicators?.filtros_disponiveis]);

  // Opções para os filtros exibindo apenas o que possui planejamento
  const farmOptions = useMemo(
    () =>
      farms
        .filter((f) => plannedSets.farmIds.has(String(f.id)) || selectedFarms.includes(String(f.id)))
        .map((f) => ({ id: f.id, label: f.nome })),
    [farms, plannedSets.farmIds, selectedFarms]
  );
  const seasonOptions = useMemo(() => {
    const currentIds = new Set(getDefaultCurrentSeasonIds(seasons));
    return seasons
      .filter((s) => plannedSets.seasonIds.has(String(s.id)) || selectedSeasons.includes(String(s.id)))
      .map((s) => ({
        id: s.id,
        label: s.nome,
        badge: currentIds.has(String(s.id)) ? "Vigente" : s.ativa ? "Ativa" : undefined,
      }));
  }, [seasons, plannedSets.seasonIds, selectedSeasons]);
  const cropOptions = useMemo(
    () =>
      crops
        .filter((c) => plannedSets.cropIds.has(String(c.id)) || selectedCrops.includes(String(c.id)))
        .map((c) => ({ id: c.id, label: c.descricao })),
    [crops, plannedSets.cropIds, selectedCrops]
  );
  const partnerOptions = useMemo(
    () =>
      partners
        .filter((p) => plannedSets.partnerIds.has(String(p.id)) || selectedPartners.includes(String(p.id)))
        .map((p) => ({ id: p.id, label: p.nome })),
    [partners, plannedSets.partnerIds, selectedPartners]
  );

  const loadIndicators = useCallback(async () => {
    const reqId = ++indicatorsReqIdRef.current;
    setLoading(true);
    try {
      const data = await api.getPlanIndicators({
        safra: selectedSeasons.length > 0 ? selectedSeasons.join(",") : undefined,
        fazenda: selectedFarms.length > 0 ? selectedFarms.join(",") : undefined,
        cultura: selectedCrops.length > 0 ? selectedCrops.join(",") : undefined,
        parceiro: selectedPartners.length > 0 ? selectedPartners.join(",") : undefined,
        status: selectedStatuses.length > 0 ? selectedStatuses.join(",") : undefined,
        irrigacao: selectedIrrigations.length > 0 ? selectedIrrigations.join(",") : undefined,
        data_inicio: startDate || undefined,
        data_fim: endDate || undefined,
        tolerancia_dias: toleranciaDias,
      });
      if (reqId === indicatorsReqIdRef.current) {
        setIndicators(data);
      }
    } catch {
      if (reqId === indicatorsReqIdRef.current) {
        setIndicators(null);
      }
    } finally {
      if (reqId === indicatorsReqIdRef.current) {
        setLoading(false);
      }
    }
  }, [selectedSeasons, selectedFarms, selectedCrops, selectedPartners, selectedStatuses, selectedIrrigations, startDate, endDate, toleranciaDias]);

  useEffect(() => {
    if (!catalogLoaded) return;
    loadIndicators();
  }, [catalogLoaded, loadIndicators]);

  const loadFieldEfficiency = useCallback(async () => {
    const reqId = ++fieldEffReqIdRef.current;
    setLoadingFieldEfficiency(true);
    try {
      const data = await api.getFieldEfficiency({
        safra: selectedSeasons.length > 0 ? selectedSeasons.join(",") : undefined,
        fazenda: selectedFarms.length > 0 ? selectedFarms.join(",") : undefined,
        cultura: selectedCrops.length > 0 ? selectedCrops.join(",") : undefined,
        parceiro: selectedPartners.length > 0 ? selectedPartners.join(",") : undefined,
        status: fieldEffStatuses.length > 0 ? fieldEffStatuses.join(",") : "NONE",
        irrigacao: selectedIrrigations.length > 0 ? selectedIrrigations.join(",") : undefined,
        data_inicio: startDate || undefined,
        data_fim: endDate || undefined,
        incluir_sem_planejamento: incluirSemPlanejamento,
      });
      if (reqId === fieldEffReqIdRef.current) {
        setFieldEfficiency(data);
      }
    } catch {
      if (reqId === fieldEffReqIdRef.current) {
        setFieldEfficiency(null);
      }
    } finally {
      if (reqId === fieldEffReqIdRef.current) {
        setLoadingFieldEfficiency(false);
      }
    }
  }, [
    selectedSeasons,
    selectedFarms,
    selectedCrops,
    selectedPartners,
    fieldEffStatuses,
    selectedIrrigations,
    startDate,
    endDate,
    incluirSemPlanejamento,
  ]);

  useEffect(() => {
    if (!catalogLoaded || activeSubTab !== "talhoes") return;
    loadFieldEfficiency();
  }, [catalogLoaded, activeSubTab, loadFieldEfficiency]);

  const defaultSeasonIds = useMemo(() => getDefaultCurrentSeasonIds(seasons), [seasons]);

  const isDefaultSeasonsSelected = useMemo(() => {
    if (selectedSeasons.length !== defaultSeasonIds.length) return false;
    const defSet = new Set(defaultSeasonIds.map(String));
    return selectedSeasons.every((id) => defSet.has(String(id)));
  }, [selectedSeasons, defaultSeasonIds]);

  const isDefaultFieldEffStatuses =
    fieldEffStatuses.length === 2 &&
    fieldEffStatuses.includes("FINALIZADO") &&
    fieldEffStatuses.includes("COLHIDO");

  const hasActiveFilters =
    selectedFarms.length > 0 ||
    !isDefaultSeasonsSelected ||
    selectedCrops.length > 0 ||
    selectedPartners.length > 0 ||
    selectedStatuses.length > 0 ||
    selectedIrrigations.length > 0 ||
    Boolean(startDate) ||
    Boolean(endDate) ||
    (activeSubTab === "talhoes" && (!isDefaultFieldEffStatuses || !incluirSemPlanejamento));

  const handleClearAllFilters = () => {
    setSelectedFarms([]);
    setSelectedSeasons(defaultSeasonIds);
    setSelectedCrops([]);
    setSelectedPartners([]);
    setSelectedStatuses([]);
    setSelectedIrrigations([]);
    setStartDate("");
    setEndDate("");
    setFieldEffStatuses(["FINALIZADO", "COLHIDO"]);
    setIncluirSemPlanejamento(true);
  };

  // Detecta automaticamente quando o recorte é 100% Pivô (pelo filtro Irrigado > Pivô ou pela composição dos dados)
  const isOnlyPivot = useMemo(() => {
    if (selectedIrrigations.length === 1 && selectedIrrigations[0] === "IRRIGADO:PIVO") {
      return true;
    }
    if (selectedIrrigations.length > 0) {
      return false;
    }
    const irr = indicators?.area_por_irrigacao;
    if (
      irr &&
      irr.pivo_planos > 0 &&
      irr.gotejamento_planos === 0 &&
      irr.sequeiro_planos === 0 &&
      irr.irrigado_sem_tipo_planos === 0 &&
      irr.nao_informado_planos === 0
    ) {
      return true;
    }
    const plots = fieldEfficiency?.por_talhao ?? [];
    if (
      plots.length > 0 &&
      plots.every(
        (p) => p.condicao_irrigacao === "IRRIGADO" && p.tipo_irrigacao === "PIVO"
      )
    ) {
      return true;
    }
    return false;
  }, [selectedIrrigations, indicators?.area_por_irrigacao, fieldEfficiency?.por_talhao]);

  if (loading && !indicators) {
    return (
      <div className="py-20 text-center text-xs text-muted-foreground flex flex-col items-center gap-2">
        <RefreshCw className="size-5 animate-spin text-primary" />
        <span>Calculando indicadores consolidados de safras e áreas...</span>
      </div>
    );
  }

  const ind = indicators;
  const isAnyLoading = loading || (activeSubTab === "talhoes" && loadingFieldEfficiency);
  const totalArea = ind?.area_total_planejada_ha || 0;
  const effResumo = ind?.eficiencia_planejamento?.resumo;
  const effPlantio = ind?.eficiencia_planejamento?.plantio;
  const effColheita = ind?.eficiencia_planejamento?.colheita;
  const effStyle = getEfficiencyStyle(effResumo?.classificacao || "SEM_DADOS");

  return (
    <div className="space-y-4">
      {/* Barra de Filtros dos Indicadores */}
      <div className="rounded-xl border border-border bg-card shadow-sm overflow-hidden">
        <IndeterminateProgressBar active={isAnyLoading} />
        <div className="p-4 space-y-3.5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <div className="grid size-9 place-items-center rounded-lg bg-primary/10 text-primary">
              <BarChart3 className="size-4" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-sm font-bold text-foreground">
                  Indicadores de Planejamento Agrícola
                </h3>
                {isAnyLoading && (
                  <Badge
                    variant="outline"
                    className="text-[11px] gap-1.5 py-0.5 px-2 bg-primary/10 text-primary border-primary/30 font-semibold"
                  >
                    <RefreshCw className="size-3 animate-spin text-primary" />
                    Atualizando dados...
                  </Badge>
                )}
              </div>
              <p className="text-xs text-muted-foreground">
                Métricas consolidadas de ocupação de área, safras vigentes e cronograma
              </p>
            </div>
          </div>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={handleClearAllFilters}
              className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors self-start sm:self-auto cursor-pointer"
            >
              <FilterX className="size-3.5" />
              Restaurar filtros padrão
            </button>
          )}
        </div>

        {/* Grade de Filtros com Busca e Seleção Específica + Status + Irrigação + Período */}
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-7 gap-2.5 pt-3 border-t border-border/60">
          <SearchableFilterSelect
            label="Fazendas"
            allLabel="Todas as Fazendas com Planejamento"
            searchPlaceholder="Pesquisar fazenda por nome..."
            icon={<Building2 className="size-3.5 text-muted-foreground" />}
            options={farmOptions}
            selectedIds={selectedFarms}
            onChange={setSelectedFarms}
          />

          <SearchableFilterSelect
            label="Safras"
            allLabel="Todas as Safras com Planejamento"
            searchPlaceholder="Pesquisar safra..."
            icon={<Calendar className="size-3.5 text-muted-foreground" />}
            options={seasonOptions}
            selectedIds={selectedSeasons}
            onChange={setSelectedSeasons}
          />

          <SearchableFilterSelect
            label="Culturas"
            allLabel="Todas as Culturas com Planejamento"
            searchPlaceholder="Pesquisar cultura..."
            icon={<Sprout className="size-3.5 text-muted-foreground" />}
            options={cropOptions}
            selectedIds={selectedCrops}
            onChange={setSelectedCrops}
          />

          <SearchableFilterSelect
            label="Parceiros"
            allLabel="Todos os Parceiros com Planejamento"
            searchPlaceholder="Pesquisar parceiro..."
            icon={<Handshake className="size-3.5 text-muted-foreground" />}
            options={partnerOptions}
            selectedIds={selectedPartners}
            onChange={setSelectedPartners}
          />

          <SearchableFilterSelect
            label="Status"
            allLabel="Todos os Status"
            searchPlaceholder="Pesquisar status..."
            icon={<CheckCircle2 className="size-3.5 text-muted-foreground" />}
            options={statusOptions}
            selectedIds={selectedStatuses}
            onChange={setSelectedStatuses}
          />

          <IrrigationFilterSelect
            selectedKeys={selectedIrrigations}
            onChange={setSelectedIrrigations}
            counts={ind?.contagens_irrigacao as any}
          />

          <PeriodFilterSelect
            startDate={startDate}
            endDate={endDate}
            onStartDateChange={setStartDate}
            onEndDateChange={setEndDate}
            onClear={() => {
              setStartDate("");
              setEndDate("");
            }}
          />
        </div>
        </div>
      </div>

      {/* Cards de Métricas Principais */}
      <div
        className={cn(
          "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 transition-opacity duration-200",
          loading && "opacity-60"
        )}
      >
        <div className="rounded-xl border border-border bg-card p-4 shadow-sm">
          <div className="flex items-center justify-between text-muted-foreground text-xs">
            <span>Área Total Planejada</span>
            <TrendingUp className="size-4 text-primary" />
          </div>
          <div className="mt-2 text-2xl font-bold text-foreground">
            {totalArea.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 2 })}
            <span className="text-xs font-normal text-muted-foreground ml-1">ha</span>
          </div>
          <p className="mt-1 text-[11px] text-muted-foreground">
            Soma de hectares sob cultivo ativo
          </p>
        </div>

        <div className="rounded-xl border border-border bg-card p-4 shadow-sm">
          <div className="flex items-center justify-between text-muted-foreground text-xs">
            <span>Total de Planos</span>
            <Layers className="size-4 text-blue-500" />
          </div>
          <div className="mt-2 text-2xl font-bold text-foreground">
            {ind?.total_planos || 0}
          </div>
          <p className="mt-1 text-[11px] text-muted-foreground">
            Planos agrícolas cadastrados
          </p>
        </div>

        <div className="rounded-xl border border-border bg-card p-4 shadow-sm">
          <div className="flex items-center justify-between text-muted-foreground text-xs">
            <span>Área sob Parceria</span>
            <Handshake className="size-4 text-amber-500" />
          </div>
          <div className="mt-2 text-2xl font-bold text-foreground flex items-baseline">
            {(ind?.area_com_parceiro_ha || 0).toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 2 })}
            <span className="text-xs font-normal text-muted-foreground ml-1">ha</span>
            {totalArea > 0 && (
              <span className="text-xs font-semibold text-amber-600 dark:text-amber-400 ml-2">
                ({Math.round(((ind?.area_com_parceiro_ha || 0) / totalArea) * 100)}%)
              </span>
            )}
          </div>
          <p className="mt-1 text-[11px] text-muted-foreground">
            {ind?.planos_com_parceiro_count || 0} planos · {ind?.total_parceiros_com_planejamento || 0} parceiro(s) vinculado(s)
          </p>
        </div>

        <button
          type="button"
          onClick={() => setActiveSubTab("eficiencia")}
          className={cn(
            "rounded-xl border bg-card p-4 shadow-sm text-left transition-all cursor-pointer hover:border-primary/50 hover:shadow-md",
            activeSubTab === "eficiencia" ? "border-primary ring-1 ring-primary/25" : "border-border"
          )}
          title="Clique para abrir a análise detalhada de Eficiência de Planejamento"
        >
          <div className="flex items-center justify-between text-muted-foreground text-xs gap-2">
            <span className="truncate">Eficiência de Planejamento</span>
            <Target className={cn("size-4 shrink-0", effStyle.text)} />
          </div>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <div className={cn("text-2xl font-bold font-mono", effStyle.text)}>
              {effResumo?.eficiencia_geral_pct != null
                ? `${effResumo.eficiencia_geral_pct.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`
                : "—"}
            </div>
            <Badge variant="outline" className={cn("text-[10px] py-0 px-1.5 font-semibold shrink-0", effStyle.badge)}>
              {effStyle.label}
            </Badge>
          </div>
          <p className="mt-1 text-[11px] text-muted-foreground truncate">
            {effResumo && effResumo.marcos_avaliados > 0
              ? `Plantio: ${effPlantio?.eficiencia_pct != null ? `${effPlantio.eficiencia_pct.toLocaleString("pt-BR", { minimumFractionDigits: 1 })}%` : "—"} · Colheita: ${effColheita?.eficiencia_pct != null ? `${effColheita.eficiencia_pct.toLocaleString("pt-BR", { minimumFractionDigits: 1 })}%` : "—"} (±${toleranciaDias}d)`
              : "Sem datas realizadas nos filtros atuais"}
          </p>
        </button>
      </div>

      {/* Sub-abas Internas dos Indicadores */}
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="inline-flex items-center rounded-lg border border-border bg-muted/40 p-1 gap-1">
          <button
            type="button"
            onClick={() => setActiveSubTab("geral")}
            className={cn(
              "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-all cursor-pointer",
              activeSubTab === "geral"
                ? "bg-background text-foreground shadow-xs"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <LayoutGrid className="size-3.5" />
            Visão Geral de Áreas
          </button>
          <button
            type="button"
            onClick={() => setActiveSubTab("eficiencia")}
            className={cn(
              "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-all cursor-pointer",
              activeSubTab === "eficiencia"
                ? "bg-background text-foreground shadow-xs"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <Target className="size-3.5" />
            Eficiência de Planejamento
            {effResumo?.eficiencia_geral_pct != null && (
              <Badge
                variant="outline"
                className={cn("text-[10px] py-0 px-1.5 font-mono font-semibold ml-0.5", effStyle.badge)}
              >
                {effResumo.eficiencia_geral_pct.toLocaleString("pt-BR", { minimumFractionDigits: 1 })}%
              </Badge>
            )}
          </button>
          <button
            type="button"
            onClick={() => setActiveSubTab("talhoes")}
            className={cn(
              "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-all cursor-pointer",
              activeSubTab === "talhoes"
                ? "bg-background text-foreground shadow-xs"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <Layers className="size-3.5" />
            {isOnlyPivot ? "Eficiência dos Pivôs" : "Eficiência dos Talhões"}
            {fieldEfficiency?.resumo_empresa?.consolidado && (
              <Badge
                variant="outline"
                className="text-[10px] py-0 px-1.5 font-mono font-semibold ml-0.5 bg-primary/10 text-primary border-primary/25"
              >
                {fieldEfficiency.resumo_empresa.consolidado.ciclo_proporcional.toLocaleString("pt-BR", {
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 2,
                })}
              </Badge>
            )}
          </button>
        </div>
      </div>

      {activeSubTab === "eficiencia" ? (
        <RefreshingOverlay
          isLoading={loading}
          message="Atualizando eficiência de planejamento..."
        >
          <PlanningEfficiencySection
            data={ind?.eficiencia_planejamento}
            toleranciaDias={toleranciaDias}
            onToleranciaChange={setToleranciaDias}
            loading={loading}
          />
        </RefreshingOverlay>
      ) : activeSubTab === "talhoes" ? (
        <FieldEfficiencySection
          data={fieldEfficiency}
          loading={loadingFieldEfficiency}
          incluirSemPlanejamento={incluirSemPlanejamento}
          onIncluirSemPlanejamentoChange={setIncluirSemPlanejamento}
          selectedStatuses={fieldEffStatuses}
          onSelectedStatusesChange={setFieldEffStatuses}
          isOnlyPivot={isOnlyPivot}
        />
      ) : (
        <RefreshingOverlay
          isLoading={loading}
          message="Atualizando visão geral dos indicadores..."
        >
        <div className="space-y-4">

      {/* Seção: Distribuição por Condição / Tipo de Irrigação */}
      {ind?.area_por_irrigacao && (
        <div className="rounded-xl border border-border bg-card p-4 shadow-sm space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-bold text-foreground uppercase tracking-wider flex items-center gap-1.5">
              <Droplets className="size-3.5 text-sky-600 dark:text-sky-400" />
              Área Planejada por Condição e Tipo de Irrigação
            </h4>
            <span className="text-[11px] text-muted-foreground">
              Total: {totalArea.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 2 })} ha
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {[
              {
                key: "irrigado",
                label: "Irrigado (Total)",
                area: ind.area_por_irrigacao.irrigado_ha,
                planos: ind.area_por_irrigacao.irrigado_planos,
                barColor: "bg-sky-500",
                badgeClass: "bg-sky-500/10 text-sky-700 dark:text-sky-300 border-sky-500/30",
                icon: <Droplets className="size-3" />,
                subtext: `Pivô: ${ind.area_por_irrigacao.pivo_ha.toLocaleString("pt-BR", { maximumFractionDigits: 1 })} ha · Gotej.: ${ind.area_por_irrigacao.gotejamento_ha.toLocaleString("pt-BR", { maximumFractionDigits: 1 })} ha`,
              },
              {
                key: "pivo",
                label: "Irrigado · Pivô",
                area: ind.area_por_irrigacao.pivo_ha,
                planos: ind.area_por_irrigacao.pivo_planos,
                barColor: "bg-blue-600",
                badgeClass: "bg-blue-500/10 text-blue-700 dark:text-blue-300 border-blue-500/30",
                icon: <Droplets className="size-3" />,
              },
              {
                key: "gotejamento",
                label: "Irrigado · Gotejamento",
                area: ind.area_por_irrigacao.gotejamento_ha,
                planos: ind.area_por_irrigacao.gotejamento_planos,
                barColor: "bg-cyan-500",
                badgeClass: "bg-cyan-500/10 text-cyan-700 dark:text-cyan-300 border-cyan-500/30",
                icon: <Droplets className="size-3" />,
              },
              {
                key: "sequeiro",
                label: "Sequeiro",
                area: ind.area_por_irrigacao.sequeiro_ha,
                planos: ind.area_por_irrigacao.sequeiro_planos,
                barColor: "bg-amber-500",
                badgeClass: "bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/30",
                icon: <Sun className="size-3" />,
                subtext:
                  ind.area_por_irrigacao.nao_informado_ha > 0
                    ? `Não informado: ${ind.area_por_irrigacao.nao_informado_ha.toLocaleString("pt-BR", { maximumFractionDigits: 1 })} ha (${ind.area_por_irrigacao.nao_informado_planos} planos)`
                    : undefined,
              },
            ].map((item) => {
              const pct = totalArea > 0 ? Math.round((item.area / totalArea) * 100) : 0;
              return (
                <div
                  key={item.key}
                  className="rounded-lg border border-border bg-muted/20 p-3 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <Badge variant="outline" className={`text-[11px] font-semibold gap-1 ${item.badgeClass}`}>
                      {item.icon}
                      {item.label}
                    </Badge>
                    <span className="text-xs font-bold text-foreground">{pct}%</span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${item.barColor}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                    <strong className="text-foreground font-mono">
                      {item.area.toLocaleString("pt-BR", {
                        minimumFractionDigits: 1,
                        maximumFractionDigits: 2,
                      })}{" "}
                      ha
                    </strong>
                    <span>{item.planos} {item.planos === 1 ? "plano" : "planos"}</span>
                  </div>
                  {item.subtext && (
                    <p className="text-[10px] text-muted-foreground truncate" title={item.subtext}>
                      {item.subtext}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Seção: Distribuição por Status */}
      <div className="rounded-xl border border-border bg-card p-4 shadow-sm space-y-3">
        <div className="flex items-center justify-between">
          <h4 className="text-xs font-bold text-foreground uppercase tracking-wider">
            Planejamentos por Status
          </h4>
          <span className="text-[11px] text-muted-foreground">
            Total: {ind?.total_planos || 0} planos
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {(
            [
              { key: "RASCUNHO", barColor: "bg-slate-500" },
              { key: "PLANEJADO", barColor: "bg-blue-500" },
              { key: "FINALIZADO", barColor: "bg-emerald-500" },
              { key: "COLHIDO", barColor: "bg-amber-500" },
            ] as const
          ).map(({ key, barColor }) => {
            const count = ind?.planos_por_status?.[key] || 0;
            const area = ind?.area_por_status?.[key] || 0;
            const totalPlanos = ind?.total_planos || 0;
            const pct = totalPlanos > 0 ? Math.round((count / totalPlanos) * 100) : 0;
            return (
              <div
                key={key}
                className="rounded-lg border border-border bg-muted/20 p-3 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <StatusBadge status={key} className="text-[11px]" />
                  <span className="text-xs font-bold text-foreground">
                    {count} {count === 1 ? "plano" : "planos"} ({pct}%)
                  </span>
                </div>
                <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all ${barColor}`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <div className="text-[11px] text-muted-foreground">
                  Área:{" "}
                  <strong className="text-foreground font-mono">
                    {area.toLocaleString("pt-BR", {
                      minimumFractionDigits: 1,
                      maximumFractionDigits: 2,
                    })}{" "}
                    ha
                  </strong>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Grid: Culturas, Parceiros & Fazendas */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Distribuição de Área por Cultura */}
        <div className="rounded-xl border border-border bg-card p-4 shadow-sm space-y-3">
          <h4 className="text-xs font-bold text-foreground uppercase tracking-wider">
            Área Planejada por Cultura (Hectares)
          </h4>
          {ind?.area_por_cultura.length === 0 ? (
            <p className="py-6 text-center text-xs text-muted-foreground">
              Nenhuma cultura alocada para os filtros selecionados.
            </p>
          ) : (
            <div className="space-y-2.5">
              {ind?.area_por_cultura.map((c) => {
                const pct = totalArea > 0 ? Math.round((c.area_ha / totalArea) * 100) : 0;
                return (
                  <div key={c.cultura_id} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-foreground flex items-center gap-1.5">
                        <Sprout className="size-3 text-primary" />
                        {c.cultura_nome}
                      </span>
                      <span className="text-muted-foreground">
                        {c.area_ha.toLocaleString("pt-BR", { minimumFractionDigits: 1 })} ha ({pct}%) · {c.planos_count} planos
                      </span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
                      <div className="h-full rounded-full bg-primary" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Distribuição por Parceiro */}
        <div className="rounded-xl border border-border bg-card p-4 shadow-sm space-y-3">
          <h4 className="text-xs font-bold text-foreground uppercase tracking-wider">
            Área Planejada por Parceiro (Hectares)
          </h4>
          {!ind?.area_por_parceiro || ind.area_por_parceiro.length === 0 ? (
            <p className="py-6 text-center text-xs text-muted-foreground">
              Nenhum parceiro alocado para os filtros selecionados.
            </p>
          ) : (
            <div className="space-y-2.5">
              {ind.area_por_parceiro.map((part) => {
                const pct = totalArea > 0 ? Math.round((part.area_ha / totalArea) * 100) : 0;
                return (
                  <div key={part.parceiro_id} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-foreground flex items-center gap-1.5 truncate max-w-[170px]">
                        {part.parceiro_logo ? (
                          <img
                            src={part.parceiro_logo}
                            alt=""
                            className="size-3.5 rounded object-contain shrink-0"
                          />
                        ) : (
                          <span
                            className="size-2 rounded-full shrink-0"
                            style={{ backgroundColor: part.parceiro_cor || "#3b82f6" }}
                          />
                        )}
                        <span className="truncate" title={part.parceiro_nome}>
                          {part.parceiro_nome}
                        </span>
                      </span>
                      <span className="text-muted-foreground shrink-0">
                        {part.area_ha.toLocaleString("pt-BR", { minimumFractionDigits: 1 })} ha ({pct}%) · {part.planos_count} planos
                      </span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all"
                        style={{
                          width: `${pct}%`,
                          backgroundColor: part.parceiro_cor || "#3b82f6",
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Distribuição por Fazenda */}
        <div className="rounded-xl border border-border bg-card p-4 shadow-sm space-y-3">
          <h4 className="text-xs font-bold text-foreground uppercase tracking-wider">
            Área por Fazenda
          </h4>
          {ind?.planos_por_fazenda.length === 0 ? (
            <p className="py-6 text-center text-xs text-muted-foreground">
              Nenhum registro para as fazendas filtradas.
            </p>
          ) : (
            <div className="space-y-2.5">
              {ind?.planos_por_fazenda.map((f) => (
                <div
                  key={f.fazenda_id}
                  className="flex items-center justify-between rounded-lg border border-border bg-muted/20 p-2.5 text-xs"
                >
                  <div className="flex items-center gap-2">
                    <MapPin className="size-4 text-primary shrink-0" />
                    <div>
                      <div className="font-semibold text-foreground">{f.fazenda_nome}</div>
                      <div className="text-[11px] text-muted-foreground">{f.planos_count} planos associados</div>
                    </div>
                  </div>
                  <div className="text-right">
                    <span className="font-bold text-foreground text-sm">
                      {f.area_ha.toLocaleString("pt-BR", { minimumFractionDigits: 1 })}
                    </span>
                    <span className="text-muted-foreground text-[11px] ml-1">ha</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Próximos Plantios Previstos */}
      <div className="rounded-xl border border-border bg-card p-4 shadow-sm space-y-3">
        <h4 className="text-xs font-bold text-foreground uppercase tracking-wider">
          Próximos Plantios no Calendário
        </h4>
        {ind?.proximos_plantios.length === 0 ? (
          <p className="py-6 text-center text-xs text-muted-foreground">
            Nenhum plantio agendado para as próximas semanas.
          </p>
        ) : (
          <div className="space-y-2">
            {ind?.proximos_plantios.map((pp) => (
              <div
                key={pp.id}
                className="flex items-center justify-between rounded-lg border border-border bg-muted/20 p-2.5 text-xs"
              >
                <div>
                  <span className="font-semibold text-foreground">{pp.cultura_nome}</span>
                  <span className="text-muted-foreground ml-1">· {pp.alvo || pp.fazenda_nome}</span>
                  <div className="text-[11px] text-muted-foreground">
                    Safra {pp.safra_nome} · Previsto para {new Date(pp.data_plantio + "T00:00:00").toLocaleDateString("pt-BR")}
                  </div>
                </div>
                <div className="text-right flex flex-col items-end gap-1">
                  <span className="font-bold text-foreground">{pp.area_planejada_ha} ha</span>
                  <StatusBadge status={pp.status} className="text-[10px] py-0 px-1" />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
        </div>
        </RefreshingOverlay>
      )}
    </div>
  );
}
