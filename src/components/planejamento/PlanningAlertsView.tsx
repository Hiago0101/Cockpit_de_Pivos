import { useEffect, useMemo, useRef, useState } from "react";
import { DataTablePagination } from "@/components/common/DataTablePagination";
import { SearchableFilterSelect } from "@/components/common/SearchableFilterSelect";
import { RefreshingOverlay } from "@/components/common/RefreshingOverlay";
import {
  IrrigationFilterSelect,
  computeIrrigationCounts,
  matchesIrrigationFilter,
} from "@/components/common/IrrigationFilterSelect";
import { SortableTh, useTableSort } from "@/components/common/SortableTableHeader";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  Calendar,
  CalendarClock,
  CalendarX2,
  CheckCircle2,
  Edit3,
  Maximize2,
  RefreshCw,
  Search,
  Sprout,
} from "lucide-react";
import { toast } from "sonner";
import {
  api,
  type CropPlanStatus,
  type PlanDateAlertCode,
  type PlanDateAlertItem,
  type Season,
} from "@/services/api";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

function formatDateBR(iso: string | null | undefined): string {
  if (!iso) return "—";
  const parts = iso.slice(0, 10).split("-");
  if (parts.length === 3 && parts[0] && parts[1] && parts[2]) {
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
  }
  return iso;
}

function formatAreaBR(val: number | null | undefined): string {
  if (val == null || Number.isNaN(Number(val))) return "—";
  return Number(val).toLocaleString("pt-BR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

const ALERT_META: Record<
  PlanDateAlertCode,
  { label: string; className: string }
> = {
  SEM_PREVISAO_COLHEITA: {
    label: "Sem previsão de colheita",
    className:
      "bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/30",
  },
  SEM_PLANTIO_REAL: {
    label: "Plantio sem data real",
    className:
      "bg-rose-500/15 text-rose-800 dark:text-rose-300 border-rose-500/30",
  },
  SEM_COLHEITA_REAL: {
    label: "Colheita sem data real",
    className:
      "bg-orange-500/15 text-orange-800 dark:text-orange-300 border-orange-500/30",
  },
  RASCUNHO_NA_DATA_PLANTIO: {
    label: "Ainda em rascunho",
    className:
      "bg-slate-500/15 text-slate-800 dark:text-slate-300 border-slate-500/30",
  },
  NAO_FINALIZADO: {
    label: "Pendente de finalização",
    className:
      "bg-purple-500/15 text-purple-800 dark:text-purple-300 border-purple-500/30",
  },
  SEM_CICLO: {
    label: "Sem ciclo vinculado",
    className:
      "bg-sky-500/15 text-sky-800 dark:text-sky-300 border-sky-500/30",
  },
  AREA_MAIOR_QUE_TALHAO: {
    label: "Área maior que talhão",
    className:
      "bg-red-500/15 text-red-800 dark:text-red-300 border-red-500/30",
  },
};

export function getDefaultCurrentSeasonIds(seasons: Season[], todayIso?: string): string[] {
  if (!seasons || seasons.length === 0) return [];
  const today =
    todayIso ||
    (() => {
      const now = new Date();
      const y = now.getFullYear();
      const m = String(now.getMonth() + 1).padStart(2, "0");
      const d = String(now.getDate()).padStart(2, "0");
      return `${y}-${m}-${d}`;
    })();

  // 1. Safras cujo intervalo [data_inicio, data_fim] contém a data HOJE
  const matchingByDate = seasons.filter((s) => {
    const start = s.data_inicio ? s.data_inicio.slice(0, 10) : null;
    const end = s.data_fim ? s.data_fim.slice(0, 10) : null;
    if (start && end) {
      return start <= today && today <= end;
    }
    if (start && !end) {
      return start <= today;
    }
    if (!start && end) {
      return today <= end;
    }
    return false;
  });

  if (matchingByDate.length > 0) {
    return matchingByDate.map((s) => String(s.id));
  }

  // 2. Fallback pelo nome da safra (ex: "26/27" ou "25/26") em relação ao ano/mês atual
  const [yStr, mStr] = today.split("-");
  const yearFull = Number(yStr);
  const monthNum = Number(mStr);
  const yy = yearFull % 100;
  // No calendário agrícola (abril a março), de jan-mar pertence a (yy-1)/yy e de abr-dez a yy/(yy+1)
  const expectedName =
    monthNum >= 4
      ? `${String(yy).padStart(2, "0")}/${String((yy + 1) % 100).padStart(2, "0")}`
      : `${String((yy - 1 + 100) % 100).padStart(2, "0")}/${String(yy).padStart(2, "0")}`;

  const matchByName = seasons.find((s) => s.nome?.trim() === expectedName);
  if (matchByName) {
    return [String(matchByName.id)];
  }

  return [];
}

interface PlanningAlertsViewProps {
  onTotalChange?: (total: number) => void;
}

export function PlanningAlertsView({ onTotalChange }: PlanningAlertsViewProps = {}) {
  const queryClient = useQueryClient();
  const [searchTerm, setSearchTerm] = useState("");
  const [tipoFiltro, setTipoFiltro] = useState<string>("TODOS");
  const [fazendaFiltro, setFazendaFiltro] = useState<string>("TODAS");
  const [irrigationFilters, setIrrigationFilters] = useState<string[]>([]);
  const [selectedSafras, setSelectedSafras] = useState<string[]>([]);
  const hasInitializedDefaultSafraRef = useRef(false);

  const [editingItem, setEditingItem] = useState<PlanDateAlertItem | null>(null);
  const [formColheitaPrevista, setFormColheitaPrevista] = useState("");
  const [formPlantioReal, setFormPlantioReal] = useState("");
  const [formColheitaReal, setFormColheitaReal] = useState("");
  const [formStatus, setFormStatus] = useState<CropPlanStatus>("PLANEJADO");
  const [formCicloId, setFormCicloId] = useState<string>("");
  const [formAreaPlanejada, setFormAreaPlanejada] = useState<string>("");
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const { data: seasons = [] } = useQuery({
    queryKey: ["safras-alertas"],
    queryFn: () => api.getSeasons().catch(() => []),
  });

  // Inicializa como default a safra vigente conforme data de início/fim em relação à data HOJE
  useEffect(() => {
    if (!hasInitializedDefaultSafraRef.current && seasons.length > 0) {
      hasInitializedDefaultSafraRef.current = true;
      const defaultIds = getDefaultCurrentSeasonIds(seasons);
      if (defaultIds.length > 0) {
        setSelectedSafras(defaultIds);
      }
    }
  }, [seasons]);

  const { data, isLoading, isFetching, refetch } = useQuery({
    queryKey: ["plan-date-alerts"],
    queryFn: () => api.getPlanDateAlerts(),
  });

  const { data: cycles = [] } = useQuery({
    queryKey: ["ciclos"],
    queryFn: () => api.getCiclos({ ativo: true }).catch(() => []),
  });

  const updateMutation = useMutation({
    mutationFn: async (payload: {
      id: string;
      data_colheita_prevista?: string | null;
      data_plantio_real?: string | null;
      data_colheita_real?: string | null;
      status?: CropPlanStatus;
      ciclo?: string | null;
      area_planejada_ha?: number;
    }) => {
      const { id, ...body } = payload;
      return api.updatePlan(id, body as any);
    },
    onSuccess: () => {
      toast.success("Planejamento atualizado com sucesso!");
      setEditingItem(null);
      queryClient.invalidateQueries({ queryKey: ["plan-date-alerts"] });
      queryClient.invalidateQueries({ queryKey: ["planos"] });
      queryClient.invalidateQueries({ queryKey: ["planos-gantt"] });
    },
    onError: (err: any) => {
      toast.error(err?.message || "Erro ao atualizar planejamento.");
    },
  });

  const itens = data?.itens ?? [];

  // Opções de safras para o SearchableFilterSelect (com suporte a Selecionar Todos)
  const safraOptions = useMemo(() => {
    const today = (() => {
      const now = new Date();
      return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
    })();
    const currentIds = new Set(getDefaultCurrentSeasonIds(seasons, today));

    return seasons.map((s) => {
      const isCurrent = currentIds.has(String(s.id));
      const periodLabel =
        s.data_inicio && s.data_fim
          ? `${formatDateBR(s.data_inicio)} a ${formatDateBR(s.data_fim)}`
          : undefined;
      return {
        id: String(s.id),
        label: s.nome,
        sublabel: periodLabel,
        badge: isCurrent ? "Vigente" : undefined,
      };
    });
  }, [seasons]);

  // Filtra os itens base pela(s) safra(s) selecionada(s) antes de calcular os cards de resumo
  const itensFiltradosPorSafra = useMemo(() => {
    if (selectedSafras.length === 0) return itens;
    const selectedSet = new Set(selectedSafras.map(String));
    return itens.filter((item) => item.safra_id && selectedSet.has(String(item.safra_id)));
  }, [itens, selectedSafras]);

  // Resumo calculado dinamicamente sobre os itens filtrados pela Safra (para que os cards reflitam o filtro)
  const resumo = useMemo(() => {
    let sem_previsao_colheita = 0;
    let sem_plantio_real = 0;
    let sem_colheita_real = 0;
    let rascunho_na_data_plantio = 0;
    let nao_finalizado = 0;
    let sem_ciclo = 0;
    let area_maior_que_talhao = 0;

    for (const item of itensFiltradosPorSafra) {
      if (item.alertas.includes("SEM_PREVISAO_COLHEITA")) sem_previsao_colheita++;
      if (item.alertas.includes("SEM_PLANTIO_REAL")) sem_plantio_real++;
      if (item.alertas.includes("SEM_COLHEITA_REAL")) sem_colheita_real++;
      if (item.alertas.includes("RASCUNHO_NA_DATA_PLANTIO")) rascunho_na_data_plantio++;
      if (item.alertas.includes("NAO_FINALIZADO")) nao_finalizado++;
      if (item.alertas.includes("SEM_CICLO")) sem_ciclo++;
      if (item.alertas.includes("AREA_MAIOR_QUE_TALHAO")) area_maior_que_talhao++;
    }

    return {
      total: itensFiltradosPorSafra.length,
      sem_previsao_colheita,
      sem_plantio_real,
      sem_colheita_real,
      rascunho_na_data_plantio,
      nao_finalizado,
      sem_ciclo,
      area_maior_que_talhao,
    };
  }, [itensFiltradosPorSafra]);

  useEffect(() => {
    onTotalChange?.(resumo.total);
  }, [resumo.total, onTotalChange]);

  const fazendasDisponiveis = useMemo(() => {
    const map = new Map<string, string>();
    for (const item of itensFiltradosPorSafra) {
      if (item.fazenda_id && item.fazenda_nome) {
        map.set(item.fazenda_id, item.fazenda_nome);
      }
    }
    return Array.from(map.entries()).sort((a, b) => a[1].localeCompare(b[1]));
  }, [itensFiltradosPorSafra]);

  const irrigationCounts = useMemo(
    () =>
      computeIrrigationCounts(
        fazendaFiltro === "TODAS"
          ? itensFiltradosPorSafra
          : itensFiltradosPorSafra.filter((i) => i.fazenda_id === fazendaFiltro),
        (i) => ({
          condicao: i.condicao_irrigacao,
          tipo: i.tipo_irrigacao,
        })
      ),
    [itensFiltradosPorSafra, fazendaFiltro]
  );

  const filteredItens = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return itensFiltradosPorSafra.filter((item) => {
      if (
        tipoFiltro !== "TODOS" &&
        !item.alertas.includes(tipoFiltro as PlanDateAlertCode)
      ) {
        return false;
      }
      if (fazendaFiltro !== "TODAS" && item.fazenda_id !== fazendaFiltro) {
        return false;
      }
      if (
        !matchesIrrigationFilter(
          irrigationFilters,
          item.condicao_irrigacao,
          item.tipo_irrigacao
        )
      ) {
        return false;
      }
      if (!q) return true;
      const hay = [
        item.fazenda_nome,
        item.pivo_talhao_codigo,
        item.talhao_codigo,
        item.cultura_nome,
        item.variedade_descricao,
        item.safra_nome,
        item.ciclo_descricao,
        item.id_externo,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return hay.includes(q);
    });
  }, [itensFiltradosPorSafra, tipoFiltro, fazendaFiltro, irrigationFilters, searchTerm]);

  const alertSortAccessors = useMemo(
    () => ({
      fazenda_pivo: (item: PlanDateAlertItem) =>
        `${item.pivo_talhao_codigo || item.talhao_codigo || ""} ${item.fazenda_nome || ""}`.trim(),
      cultura_safra: (item: PlanDateAlertItem) =>
        `${item.cultura_nome || ""} ${item.variedade_descricao || ""} ${item.safra_nome || ""}`.trim(),
      ciclo: (item: PlanDateAlertItem) => item.ciclo_descricao || "",
      area_planejada: (item: PlanDateAlertItem) => Number(item.area_planejada_ha || 0),
      data_plantio: (item: PlanDateAlertItem) => item.data_plantio || "",
      data_colheita_prevista: (item: PlanDateAlertItem) => item.data_colheita_prevista || "",
      data_plantio_real: (item: PlanDateAlertItem) => item.data_plantio_real || "",
      data_colheita_real: (item: PlanDateAlertItem) => item.data_colheita_real || "",
      alertas: (item: PlanDateAlertItem) =>
        item.alertas.map((code) => ALERT_META[code]?.label || code).join(", "),
    }),
    []
  );

  const {
    sortedItems: sortedAlertItens,
    sortKey: alertSortKey,
    sortDir: alertSortDir,
    toggleSort: toggleAlertSort,
  } = useTableSort(filteredItens, alertSortAccessors);

  useEffect(() => {
    setCurrentPage(1);
  }, [selectedSafras, tipoFiltro, fazendaFiltro, searchTerm, alertSortKey, alertSortDir]);

  const totalPages = Math.ceil(sortedAlertItens.length / pageSize) || 1;
  const paginatedItens = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return sortedAlertItens.slice(start, start + pageSize);
  }, [sortedAlertItens, currentPage, pageSize]);

  const openEditModal = (item: PlanDateAlertItem) => {
    setEditingItem(item);
    setFormColheitaPrevista(item.data_colheita_prevista ?? "");
    setFormPlantioReal(item.data_plantio_real ?? "");
    setFormColheitaReal(item.data_colheita_real ?? "");
    setFormStatus(item.status || "PLANEJADO");
    setFormCicloId(item.ciclo_id ?? "");
    setFormAreaPlanejada(
      item.area_planejada_ha != null ? String(item.area_planejada_ha) : ""
    );
  };

  const handleSaveDates = () => {
    if (!editingItem) return;
    const isAreaAlert = editingItem.alertas.includes("AREA_MAIOR_QUE_TALHAO");
    let parsedArea: number | undefined;
    if (isAreaAlert) {
      const normalized = formAreaPlanejada.replace(",", ".").trim();
      const num = Number(normalized);
      if (!normalized || Number.isNaN(num) || num <= 0) {
        toast.error("Informe uma área planejada válida maior que zero.");
        return;
      }
      parsedArea = num;
    }

    updateMutation.mutate({
      id: editingItem.id,
      ...(editingItem.alertas.includes("SEM_PREVISAO_COLHEITA")
        ? { data_colheita_prevista: formColheitaPrevista || null }
        : {}),
      ...(editingItem.alertas.includes("SEM_PLANTIO_REAL")
        ? { data_plantio_real: formPlantioReal || null }
        : {}),
      ...(editingItem.alertas.includes("SEM_COLHEITA_REAL")
        ? { data_colheita_real: formColheitaReal || null }
        : {}),
      ...(editingItem.alertas.includes("RASCUNHO_NA_DATA_PLANTIO") ||
      editingItem.alertas.includes("NAO_FINALIZADO")
        ? { status: formStatus }
        : {}),
      ...(editingItem.alertas.includes("SEM_CICLO")
        ? { ciclo: formCicloId || null }
        : {}),
      ...(isAreaAlert && parsedArea !== undefined
        ? { area_planejada_ha: parsedArea }
        : {}),
    });
  };

  return (
    <div className="space-y-5">
      {/* Filtro de Safra antes dos Cards de Resumo (filtra os cards e a listagem) */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-3 shadow-2xs">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <Calendar className="size-4 text-primary shrink-0" />
            <span className="text-xs font-semibold text-foreground">
              Safra Agrícola:
            </span>
          </div>
          <div className="w-64 sm:w-72">
            <SearchableFilterSelect
              label="Safras"
              allLabel="Todas as Safras"
              placeholder="Todas as Safras"
              searchPlaceholder="Buscar safra..."
              options={safraOptions}
              selectedIds={selectedSafras}
              onChange={setSelectedSafras}
              icon={<Calendar className="size-3.5 text-muted-foreground" />}
            />
          </div>
        </div>

        <div className="text-[11px] text-muted-foreground flex items-center gap-2">
          {selectedSafras.length === 0 || (safraOptions.length > 0 && selectedSafras.length === safraOptions.length) ? (
            <span>Exibindo pendências de <strong className="text-foreground">todas as safras</strong></span>
          ) : (
            <span>
              Safra selecionada:{" "}
              <strong className="text-foreground">
                {safraOptions
                  .filter((o) => selectedSafras.includes(o.id))
                  .map((o) => o.label)
                  .join(", ")}
              </strong>
            </span>
          )}
        </div>
      </div>

      {/* Cards de Resumo (clicáveis para filtrar) */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 2xl:grid-cols-8">
        <button
          type="button"
          onClick={() => setTipoFiltro("TODOS")}
          className={`rounded-xl border p-4 text-left transition-all ${
            tipoFiltro === "TODOS"
              ? "border-primary bg-primary/5 ring-1 ring-primary/30"
              : "border-border bg-card hover:bg-muted/40"
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-muted-foreground">
              Total de Pendências
            </span>
            <AlertTriangle className="size-4 text-primary" />
          </div>
          <p className="mt-2 text-2xl font-bold text-foreground">
            {resumo.total}
          </p>
          <p className="mt-0.5 text-[11px] text-muted-foreground">
            Planejamentos com pendências ou divergências
          </p>
        </button>

        <button
          type="button"
          onClick={() => setTipoFiltro("SEM_PREVISAO_COLHEITA")}
          className={`rounded-xl border p-4 text-left transition-all ${
            tipoFiltro === "SEM_PREVISAO_COLHEITA"
              ? "border-amber-500 bg-amber-500/10 ring-1 ring-amber-500/30"
              : "border-border bg-card hover:bg-muted/40"
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-muted-foreground">
              Sem Previsão de Colheita
            </span>
            <CalendarX2 className="size-4 text-amber-500" />
          </div>
          <p className="mt-2 text-2xl font-bold text-amber-600 dark:text-amber-400">
            {resumo.sem_previsao_colheita}
          </p>
          <p className="mt-0.5 text-[11px] text-muted-foreground">
            Planos sem data prevista de colheita
          </p>
        </button>

        <button
          type="button"
          onClick={() => setTipoFiltro("SEM_PLANTIO_REAL")}
          className={`rounded-xl border p-4 text-left transition-all ${
            tipoFiltro === "SEM_PLANTIO_REAL"
              ? "border-rose-500 bg-rose-500/10 ring-1 ring-rose-500/30"
              : "border-border bg-card hover:bg-muted/40"
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-muted-foreground">
              Plantio s/ Data Real
            </span>
            <Sprout className="size-4 text-rose-500" />
          </div>
          <p className="mt-2 text-2xl font-bold text-rose-600 dark:text-rose-400">
            {resumo.sem_plantio_real}
          </p>
          <p className="mt-0.5 text-[11px] text-muted-foreground">
            Plantio previsto já passou sem data real
          </p>
        </button>

        <button
          type="button"
          onClick={() => setTipoFiltro("SEM_COLHEITA_REAL")}
          className={`rounded-xl border p-4 text-left transition-all ${
            tipoFiltro === "SEM_COLHEITA_REAL"
              ? "border-orange-500 bg-orange-500/10 ring-1 ring-orange-500/30"
              : "border-border bg-card hover:bg-muted/40"
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-muted-foreground">
              Colheita s/ Data Real
            </span>
            <CalendarClock className="size-4 text-orange-500" />
          </div>
          <p className="mt-2 text-2xl font-bold text-orange-600 dark:text-orange-400">
            {resumo.sem_colheita_real}
          </p>
          <p className="mt-0.5 text-[11px] text-muted-foreground">
            Colheita prevista já passou sem data real
          </p>
        </button>

        <button
          type="button"
          onClick={() => setTipoFiltro("RASCUNHO_NA_DATA_PLANTIO")}
          className={`rounded-xl border p-4 text-left transition-all ${
            tipoFiltro === "RASCUNHO_NA_DATA_PLANTIO"
              ? "border-slate-500 bg-slate-500/10 ring-1 ring-slate-500/30"
              : "border-border bg-card hover:bg-muted/40"
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-muted-foreground">
              Rascunho no Plantio
            </span>
            <AlertTriangle className="size-4 text-slate-500" />
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-700 dark:text-slate-300">
            {resumo.rascunho_na_data_plantio ?? 0}
          </p>
          <p className="mt-0.5 text-[11px] text-muted-foreground">
            Chegou na data de plantio e segue rascunho
          </p>
        </button>

        <button
          type="button"
          onClick={() => setTipoFiltro("NAO_FINALIZADO")}
          className={`rounded-xl border p-4 text-left transition-all ${
            tipoFiltro === "NAO_FINALIZADO"
              ? "border-purple-500 bg-purple-500/10 ring-1 ring-purple-500/30"
              : "border-border bg-card hover:bg-muted/40"
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-muted-foreground">
              Sem Finalizar
            </span>
            <CheckCircle2 className="size-4 text-purple-500" />
          </div>
          <p className="mt-2 text-2xl font-bold text-purple-600 dark:text-purple-400">
            {resumo.nao_finalizado ?? 0}
          </p>
          <p className="mt-0.5 text-[11px] text-muted-foreground">
            Colheita passou e status não finalizado
          </p>
        </button>

        <button
          type="button"
          onClick={() => setTipoFiltro("SEM_CICLO")}
          className={`rounded-xl border p-4 text-left transition-all ${
            tipoFiltro === "SEM_CICLO"
              ? "border-sky-500 bg-sky-500/10 ring-1 ring-sky-500/30"
              : "border-border bg-card hover:bg-muted/40"
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-muted-foreground">
              Sem Ciclo
            </span>
            <AlertTriangle className="size-4 text-sky-500" />
          </div>
          <p className="mt-2 text-2xl font-bold text-sky-600 dark:text-sky-400">
            {resumo.sem_ciclo ?? 0}
          </p>
          <p className="mt-0.5 text-[11px] text-muted-foreground">
            Planejamentos sem ciclo vinculado
          </p>
        </button>

        <button
          type="button"
          onClick={() => setTipoFiltro("AREA_MAIOR_QUE_TALHAO")}
          className={`rounded-xl border p-4 text-left transition-all ${
            tipoFiltro === "AREA_MAIOR_QUE_TALHAO"
              ? "border-red-500 bg-red-500/10 ring-1 ring-red-500/30"
              : "border-border bg-card hover:bg-muted/40"
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-muted-foreground">
              Área &gt; Talhão
            </span>
            <Maximize2 className="size-4 text-red-500" />
          </div>
          <p className="mt-2 text-2xl font-bold text-red-600 dark:text-red-400">
            {resumo.area_maior_que_talhao ?? 0}
          </p>
          <p className="mt-0.5 text-[11px] text-muted-foreground">
            Área apontada maior que a cadastrada
          </p>
        </button>
      </div>

      {/* Barra de Filtros */}
      <div className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-1 flex-col gap-2 sm:flex-row sm:items-center">
          <div className="relative flex-1 max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Buscar talhão, fazenda, cultura, ID externo..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-9"
            />
          </div>

          <Select value={fazendaFiltro} onValueChange={setFazendaFiltro}>
            <SelectTrigger className="w-full sm:w-[220px]">
              <SelectValue placeholder="Todas as fazendas" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="TODAS">Todas as fazendas</SelectItem>
              {fazendasDisponiveis.map(([id, nome]) => (
                <SelectItem key={id} value={id}>
                  {nome}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <div className="w-full sm:w-[210px]">
            <IrrigationFilterSelect
              selectedKeys={irrigationFilters}
              onChange={setIrrigationFilters}
              counts={irrigationCounts}
            />
          </div>

          <Select value={tipoFiltro} onValueChange={setTipoFiltro}>
            <SelectTrigger className="w-full sm:w-[240px]">
              <SelectValue placeholder="Todos os alertas" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="TODOS">Todos os alertas</SelectItem>
              <SelectItem value="SEM_PREVISAO_COLHEITA">
                Sem previsão de colheita
              </SelectItem>
              <SelectItem value="SEM_PLANTIO_REAL">
                Plantio sem data real
              </SelectItem>
              <SelectItem value="SEM_COLHEITA_REAL">
                Colheita sem data real
              </SelectItem>
              <SelectItem value="RASCUNHO_NA_DATA_PLANTIO">
                Ainda em rascunho
              </SelectItem>
              <SelectItem value="NAO_FINALIZADO">
                Pendente de finalização
              </SelectItem>
              <SelectItem value="SEM_CICLO">
                Sem ciclo vinculado
              </SelectItem>
              <SelectItem value="AREA_MAIOR_QUE_TALHAO">
                Área maior que o talhão
              </SelectItem>
            </SelectContent>
          </Select>
        </div>

        <Button
          variant="outline"
          size="sm"
          onClick={() => refetch()}
          disabled={isFetching}
          className="gap-2 shrink-0"
        >
          <RefreshCw className={`size-4 ${isFetching ? "animate-spin" : ""}`} />
          Atualizar
        </Button>
      </div>

      {/* Lista de Alertas */}
      <RefreshingOverlay
        isLoading={isFetching && !isLoading}
        message="Atualizando alertas..."
      >
      <div className="rounded-xl border border-border bg-card overflow-hidden">
        {isLoading ? (
          <div className="p-8 text-center text-sm text-muted-foreground">
            Carregando alertas de planejamento...
          </div>
        ) : filteredItens.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 p-10 text-center">
            <CheckCircle2 className="size-10 text-emerald-500" />
            <p className="text-sm font-semibold text-foreground">
              Nenhuma pendência encontrada
            </p>
            <p className="text-xs text-muted-foreground max-w-md">
              Todos os planejamentos filtrados estão com datas, ciclos e áreas
              consistentes com o cadastro.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <DataTablePagination
              currentPage={currentPage}
              totalPages={totalPages}
              pageSize={pageSize}
              totalItems={filteredItens.length}
              onPageChange={setCurrentPage}
              onPageSizeChange={(size) => {
                setPageSize(size);
                setCurrentPage(1);
              }}
              itemName="alerta(s)"
              position="top"
            />
            <table className="w-full text-left text-xs">
              <thead className="border-b border-border bg-muted/50 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                <tr>
                  <SortableTh columnKey="fazenda_pivo" sortKey={alertSortKey} sortDir={alertSortDir} onSort={toggleAlertSort} className="px-4 py-3">
                    Fazenda / Talhão
                  </SortableTh>
                  <SortableTh columnKey="cultura_safra" sortKey={alertSortKey} sortDir={alertSortDir} onSort={toggleAlertSort} className="px-4 py-3">
                    Cultura / Safra
                  </SortableTh>
                  <SortableTh columnKey="ciclo" sortKey={alertSortKey} sortDir={alertSortDir} onSort={toggleAlertSort} className="px-4 py-3">
                    Ciclo
                  </SortableTh>
                  <SortableTh columnKey="area_planejada" sortKey={alertSortKey} sortDir={alertSortDir} onSort={toggleAlertSort} className="px-4 py-3">
                    Área (ha)
                  </SortableTh>
                  <SortableTh columnKey="data_plantio" sortKey={alertSortKey} sortDir={alertSortDir} onSort={toggleAlertSort} className="px-4 py-3">
                    Plantio Prev.
                  </SortableTh>
                  <SortableTh columnKey="data_colheita_prevista" sortKey={alertSortKey} sortDir={alertSortDir} onSort={toggleAlertSort} className="px-4 py-3">
                    Colheita Prev.
                  </SortableTh>
                  <SortableTh columnKey="data_plantio_real" sortKey={alertSortKey} sortDir={alertSortDir} onSort={toggleAlertSort} className="px-4 py-3">
                    Plantio Real
                  </SortableTh>
                  <SortableTh columnKey="data_colheita_real" sortKey={alertSortKey} sortDir={alertSortDir} onSort={toggleAlertSort} className="px-4 py-3">
                    Colheita Real
                  </SortableTh>
                  <SortableTh columnKey="alertas" sortKey={alertSortKey} sortDir={alertSortDir} onSort={toggleAlertSort} className="px-4 py-3">
                    Alertas
                  </SortableTh>
                  <th className="px-4 py-3 text-right">Ação</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {paginatedItens.map((item) => (
                  <tr
                    key={item.id}
                    className="hover:bg-muted/30 transition-colors"
                  >
                    <td className="px-4 py-3">
                      <div className="font-semibold text-foreground">
                        {item.pivo_talhao_codigo || item.talhao_codigo || "—"}
                      </div>
                      <div className="text-[11px] text-muted-foreground">
                        {item.fazenda_nome || "Sem fazenda"}
                        {item.id_externo ? ` · Ext: ${item.id_externo}` : ""}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-foreground">
                        {item.cultura_nome}
                        {item.variedade_descricao
                          ? ` (${item.variedade_descricao})`
                          : ""}
                      </div>
                      <div className="text-[11px] text-muted-foreground">
                        {item.safra_nome}
                      </div>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      {item.ciclo_descricao ? (
                        <Badge
                          variant="outline"
                          className="text-[11px] font-medium bg-muted/60 text-foreground border-border"
                        >
                          {item.ciclo_descricao}
                        </Badge>
                      ) : (
                        <span className="font-semibold text-sky-600 dark:text-sky-400">
                          Sem ciclo
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      {(() => {
                        const isExcedida = item.alertas.includes("AREA_MAIOR_QUE_TALHAO");
                        return (
                          <div>
                            <div
                              className={`font-semibold ${
                                isExcedida
                                  ? "text-red-600 dark:text-red-400"
                                  : "text-foreground"
                              }`}
                            >
                              {formatAreaBR(item.area_planejada_ha)} ha
                            </div>
                            {item.area_talhao_cadastrada_ha != null && (
                              <div className="text-[11px] text-muted-foreground">
                                Talhão: {formatAreaBR(item.area_talhao_cadastrada_ha)} ha
                                {isExcedida && (item.area_excedente_ha ?? 0) > 0 && (
                                  <span className="ml-1 font-semibold text-red-600 dark:text-red-400">
                                    (+{formatAreaBR(item.area_excedente_ha)})
                                  </span>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })()}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap font-medium">
                      {formatDateBR(item.data_plantio)}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      {item.data_colheita_prevista ? (
                        <span className="font-medium">
                          {formatDateBR(item.data_colheita_prevista)}
                        </span>
                      ) : (
                        <span className="font-semibold text-amber-600 dark:text-amber-400">
                          Não informada
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      {item.data_plantio_real ? (
                        <span className="font-medium text-emerald-700 dark:text-emerald-400">
                          {formatDateBR(item.data_plantio_real)}
                        </span>
                      ) : item.alertas.includes("SEM_PLANTIO_REAL") ? (
                        <span className="font-semibold text-rose-600 dark:text-rose-400">
                          Pendente
                        </span>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      {item.data_colheita_real ? (
                        <span className="font-medium text-emerald-700 dark:text-emerald-400">
                          {formatDateBR(item.data_colheita_real)}
                        </span>
                      ) : item.alertas.includes("SEM_COLHEITA_REAL") ? (
                        <span className="font-semibold text-orange-600 dark:text-orange-400">
                          Pendente
                        </span>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1">
                        {item.alertas.map((code) => {
                          const meta = ALERT_META[code];
                          return (
                            <Badge
                              key={code}
                              variant="outline"
                              className={`text-[10px] font-semibold ${meta.className}`}
                            >
                              {meta.label}
                            </Badge>
                          );
                        })}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => openEditModal(item)}
                        className="h-7 gap-1.5 text-xs"
                      >
                        <Edit3 className="size-3.5" />
                        Editar
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <DataTablePagination
              currentPage={currentPage}
              totalPages={totalPages}
              pageSize={pageSize}
              totalItems={filteredItens.length}
              onPageChange={setCurrentPage}
              onPageSizeChange={(size) => {
                setPageSize(size);
                setCurrentPage(1);
              }}
              itemName="alerta(s)"
              position="bottom"
            />
          </div>
        )}
      </div>
      </RefreshingOverlay>

      {/* Modal de Edição Focada nas Pendências */}
      <Dialog
        open={Boolean(editingItem)}
        onOpenChange={(open) => {
          if (!open) setEditingItem(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Editar Pendências do Planejamento</DialogTitle>
            <DialogDescription>
              {editingItem
                ? `${editingItem.pivo_talhao_codigo || editingItem.talhao_codigo} · ${editingItem.cultura_nome} (${editingItem.fazenda_nome})`
                : ""}
            </DialogDescription>
          </DialogHeader>

          {editingItem && (
            <div className="space-y-4 py-2">
              <div className="rounded-lg bg-muted/50 px-3 py-2 text-xs text-muted-foreground flex items-center justify-between">
                <span>
                  Plantio Previsto:{" "}
                  <strong className="text-foreground">
                    {formatDateBR(editingItem.data_plantio)}
                  </strong>
                </span>
                <span>
                  Colheita Prev.:{" "}
                  <strong className="text-foreground">
                    {formatDateBR(editingItem.data_colheita_prevista)}
                  </strong>
                </span>
              </div>

              {editingItem.alertas.includes("SEM_PREVISAO_COLHEITA") && (
                <div className="space-y-1.5">
                  <Label htmlFor="alert-colheita-prevista">
                    Previsão de Colheita
                  </Label>
                  <Input
                    id="alert-colheita-prevista"
                    type="date"
                    value={formColheitaPrevista}
                    onChange={(e) => setFormColheitaPrevista(e.target.value)}
                  />
                </div>
              )}

              {editingItem.alertas.includes("SEM_PLANTIO_REAL") && (
                <div className="space-y-1.5">
                  <Label htmlFor="alert-plantio-real">Data Real de Plantio</Label>
                  <Input
                    id="alert-plantio-real"
                    type="date"
                    value={formPlantioReal}
                    onChange={(e) => setFormPlantioReal(e.target.value)}
                  />
                </div>
              )}

              {editingItem.alertas.includes("SEM_COLHEITA_REAL") && (
                <div className="space-y-1.5">
                  <Label htmlFor="alert-colheita-real">Data Real de Colheita</Label>
                  <Input
                    id="alert-colheita-real"
                    type="date"
                    value={formColheitaReal}
                    onChange={(e) => setFormColheitaReal(e.target.value)}
                  />
                </div>
              )}

              {(editingItem.alertas.includes("RASCUNHO_NA_DATA_PLANTIO") ||
                editingItem.alertas.includes("NAO_FINALIZADO")) && (
                <div className="space-y-1.5">
                  <Label htmlFor="alert-status">Status do Planejamento</Label>
                  <Select
                    value={formStatus}
                    onValueChange={(val) => setFormStatus(val as CropPlanStatus)}
                  >
                    <SelectTrigger id="alert-status">
                      <SelectValue placeholder="Selecione o status..." />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="RASCUNHO">Rascunho</SelectItem>
                      <SelectItem value="PLANEJADO">Planejado</SelectItem>
                      <SelectItem value="FINALIZADO">Plantado</SelectItem>
                      <SelectItem value="COLHIDO">Colhido</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              )}

              {editingItem.alertas.includes("SEM_CICLO") && (
                <div className="space-y-1.5">
                  <Label htmlFor="alert-ciclo">Ciclo Agrícola</Label>
                  <Select
                    value={formCicloId}
                    onValueChange={(val) => setFormCicloId(val)}
                  >
                    <SelectTrigger id="alert-ciclo">
                      <SelectValue placeholder="Selecione o ciclo..." />
                    </SelectTrigger>
                    <SelectContent>
                      {cycles.map((c: any) => (
                        <SelectItem key={c.id} value={String(c.id)}>
                          {c.descricao}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}

              {editingItem.alertas.includes("AREA_MAIOR_QUE_TALHAO") && (
                <div className="space-y-1.5 rounded-lg border border-red-500/30 bg-red-500/5 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <Label htmlFor="alert-area-planejada">
                      Área Planejada (ha)
                    </Label>
                    {editingItem.area_talhao_cadastrada_ha != null && (
                      <button
                        type="button"
                        onClick={() =>
                          setFormAreaPlanejada(
                            String(editingItem.area_talhao_cadastrada_ha)
                          )
                        }
                        className="text-[11px] font-medium text-primary hover:underline"
                      >
                        Usar área do talhão ({formatAreaBR(editingItem.area_talhao_cadastrada_ha)} ha)
                      </button>
                    )}
                  </div>
                  <Input
                    id="alert-area-planejada"
                    type="number"
                    step="0.01"
                    min="0.01"
                    value={formAreaPlanejada}
                    onChange={(e) => setFormAreaPlanejada(e.target.value)}
                  />
                  {editingItem.area_talhao_cadastrada_ha != null && (
                    <p className="text-[11px] text-muted-foreground">
                      Área cadastrada no talhão:{" "}
                      <strong className="text-foreground">
                        {formatAreaBR(editingItem.area_talhao_cadastrada_ha)} ha
                      </strong>
                      {(editingItem.area_excedente_ha ?? 0) > 0 && (
                        <span className="ml-1 font-semibold text-red-600 dark:text-red-400">
                          (excedente atual: +{formatAreaBR(editingItem.area_excedente_ha)} ha)
                        </span>
                      )}
                    </p>
                  )}
                </div>
              )}
            </div>
          )}

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setEditingItem(null)}
              disabled={updateMutation.isPending}
            >
              Cancelar
            </Button>
            <Button
              onClick={handleSaveDates}
              disabled={updateMutation.isPending}
            >
              {updateMutation.isPending ? "Salvando..." : "Salvar Alterações"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
