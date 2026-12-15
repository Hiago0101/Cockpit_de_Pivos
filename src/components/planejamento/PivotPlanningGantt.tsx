import React, { useState, useEffect, useMemo, useRef } from "react";
import {
  api,
  type PlanCalendarEvent,
  type FreePeriodWindow,
  type PlanningConflict,
  type PlanCalendarResponse,
  type CropPlan,
  type Season,
  type Farm,
  type Pivot,
  type Field,
  type PivotTalhao,
  type Crop,
} from "@/services/api";
import { PlanDetailModal } from "./PlanDetailModal";
import { PlanFormModal } from "./PlanFormModal";
import { isVigenteNoPeriodo, formatIsoDateBr } from "@/lib/vigencia";
import { SearchableFilterSelect } from "@/components/common/SearchableFilterSelect";
import { IndeterminateProgressBar } from "@/components/common/RefreshingOverlay";
import {
  IrrigationFilterSelect,
  computeIrrigationCounts,
  matchesIrrigationFilter,
} from "@/components/common/IrrigationFilterSelect";
import {
  HierarchicalFieldFilterSelect,
  type HierarchicalFieldGroup,
} from "@/components/common/HierarchicalFieldFilterSelect";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  Plus,
  Clock,
  AlertTriangle,
  Sprout,
  Calendar,
  Building2,
  Handshake,
  History,
  RotateCcw,
  Eye,
  EyeOff,
  Maximize2,
  Minimize2,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  Droplets,
  Sun,
} from "lucide-react";
import { isLightColor } from "@/lib/color-utils";

export interface CockpitSharedFilters {
  farmIds: string[];
  farmNames: string[];
  unitKeys: string[];
  unitCodes: string[];
  seasonIds: string[];
  cropIds: string[];
  cropNames: string[];
  irrigationFilters: string[];
  showUnplanned: boolean;
  viewMode: "logico" | "fisico";
  colorMode: "cultura" | "parceiro";
}

interface PivotPlanningGanttProps {
  compact?: boolean;
  initialHorizon?: 3 | 6 | 12 | 24;
  defaultFazendaId?: string;
  showNewPlanButton?: boolean;
  showRefreshButton?: boolean;
  onNewPlanClick?: () => void;
  referenceDate?: string;
  onReferenceDateChange?: (date: string) => void;
  stickyFilterBar?: boolean;
  onSharedFiltersChange?: (filters: CockpitSharedFilters) => void;
  children?: React.ReactNode;
}

// Cores harmoniosas e específicas por cultura
const DEFAULT_CROP_COLOR = {
  bg: "bg-blue-500/15 dark:bg-blue-500/20",
  border: "border-blue-500",
  text: "text-blue-700 dark:text-blue-300",
  dot: "bg-blue-500",
};

// Paleta dinâmica de fallback determinístico para qualquer cultura não mapeada (sem verdes para nunca colidir com Soja)
const DYNAMIC_CROP_PALETTE = [
  { bg: "bg-indigo-500/15 dark:bg-indigo-500/20", border: "border-indigo-500", text: "text-indigo-700 dark:text-indigo-300", dot: "bg-indigo-500" },
  { bg: "bg-rose-500/15 dark:bg-rose-500/20", border: "border-rose-500", text: "text-rose-700 dark:text-rose-300", dot: "bg-rose-500" },
  { bg: "bg-violet-500/15 dark:bg-violet-500/20", border: "border-violet-500", text: "text-violet-700 dark:text-violet-300", dot: "bg-violet-500" },
  { bg: "bg-amber-600/15 dark:bg-amber-600/20", border: "border-amber-600", text: "text-amber-800 dark:text-amber-200", dot: "bg-amber-600" },
  { bg: "bg-cyan-500/15 dark:bg-cyan-500/20", border: "border-cyan-500", text: "text-cyan-700 dark:text-cyan-300", dot: "bg-cyan-500" },
  { bg: "bg-fuchsia-500/15 dark:bg-fuchsia-500/20", border: "border-fuchsia-500", text: "text-fuchsia-700 dark:text-fuchsia-300", dot: "bg-fuchsia-500" },
  { bg: "bg-sky-500/15 dark:bg-sky-500/20", border: "border-sky-500", text: "text-sky-700 dark:text-sky-300", dot: "bg-sky-500" },
  { bg: "bg-orange-500/15 dark:bg-orange-500/20", border: "border-orange-500", text: "text-orange-700 dark:text-orange-300", dot: "bg-orange-500" },
  { bg: "bg-purple-600/15 dark:bg-purple-600/20", border: "border-purple-600", text: "text-purple-700 dark:text-purple-300", dot: "bg-purple-600" },
  { bg: "bg-red-500/15 dark:bg-red-500/20", border: "border-red-500", text: "text-red-700 dark:text-red-300", dot: "bg-red-500" },
  { bg: "bg-stone-600/15 dark:bg-stone-600/20", border: "border-stone-600", text: "text-stone-700 dark:text-stone-300", dot: "bg-stone-600" },
  { bg: "bg-pink-500/15 dark:bg-pink-500/20", border: "border-pink-500", text: "text-pink-700 dark:text-pink-300", dot: "bg-pink-500" },
];

const CROP_COLOR_MAP: Record<string, { bg: string; border: string; text: string; dot: string }> = {
  // Soja - Verde Esmeralda clássico
  SOJA: { bg: "bg-emerald-500/15 dark:bg-emerald-500/20", border: "border-emerald-500", text: "text-emerald-700 dark:text-emerald-300", dot: "bg-emerald-500" },

  // Cacau - Marrom Chocolate profundo (totalmente contrastante com o verde da soja)
  CACAU: { bg: "bg-amber-950/20 dark:bg-amber-900/30", border: "border-amber-900 dark:border-amber-700", text: "text-amber-950 dark:text-amber-200", dot: "bg-amber-900" },

  // Café - Marrom Café / Stone
  CAFE: { bg: "bg-stone-600/15 dark:bg-stone-600/20", border: "border-stone-600", text: "text-stone-700 dark:text-stone-300", dot: "bg-stone-600" },

  // Variedades de Milho com cores estritamente distintas
  "MILHO SEMENTE": { bg: "bg-indigo-500/15 dark:bg-indigo-500/20", border: "border-indigo-500", text: "text-indigo-700 dark:text-indigo-300", dot: "bg-indigo-500" },
  "MILHO DOCE": { bg: "bg-amber-500/15 dark:bg-amber-500/20", border: "border-amber-500", text: "text-amber-700 dark:text-amber-300", dot: "bg-amber-500" },
  "MILHO PIPOCA": { bg: "bg-rose-500/15 dark:bg-rose-500/20", border: "border-rose-500", text: "text-rose-700 dark:text-rose-300", dot: "bg-rose-500" },
  "MILHO SILAGEM": { bg: "bg-lime-500/15 dark:bg-lime-500/20", border: "border-lime-600", text: "text-lime-700 dark:text-lime-300", dot: "bg-lime-600" },
  "MILHO SAFRINHA": { bg: "bg-orange-500/15 dark:bg-orange-500/20", border: "border-orange-500", text: "text-orange-700 dark:text-orange-300", dot: "bg-orange-500" },
  MILHO: { bg: "bg-yellow-500/15 dark:bg-yellow-500/20", border: "border-yellow-500", text: "text-yellow-700 dark:text-yellow-300", dot: "bg-yellow-500" },

  // Batata, Alho e Tomate
  BATATA: { bg: "bg-sky-500/15 dark:bg-sky-500/20", border: "border-sky-500", text: "text-sky-700 dark:text-sky-300", dot: "bg-sky-500" },
  ALHO: { bg: "bg-purple-600/15 dark:bg-purple-600/20", border: "border-purple-600", text: "text-purple-700 dark:text-purple-300", dot: "bg-purple-600" },
  TOMATE: { bg: "bg-red-500/15 dark:bg-red-500/20", border: "border-red-500", text: "text-red-700 dark:text-red-300", dot: "bg-red-500" },

  // Feijão e Leguminosas
  FEIJAO: { bg: "bg-cyan-500/15 dark:bg-cyan-500/20", border: "border-cyan-500", text: "text-cyan-700 dark:text-cyan-300", dot: "bg-cyan-500" },
  "GRAO DE BICO": { bg: "bg-amber-600/15 dark:bg-amber-600/20", border: "border-amber-600", text: "text-amber-800 dark:text-amber-200", dot: "bg-amber-600" },
  ERVILHA: { bg: "bg-teal-600/15 dark:bg-teal-600/20", border: "border-teal-600", text: "text-teal-800 dark:text-teal-200", dot: "bg-teal-600" },
  LENTILHA: { bg: "bg-orange-600/15 dark:bg-orange-600/20", border: "border-orange-600", text: "text-orange-800 dark:text-orange-200", dot: "bg-orange-600" },

  // Algodão
  ALGODAO: { bg: "bg-fuchsia-500/15 dark:bg-fuchsia-500/20", border: "border-fuchsia-500", text: "text-fuchsia-700 dark:text-fuchsia-300", dot: "bg-fuchsia-500" },

  // Sorgo
  "SORGO SEMENTE": { bg: "bg-violet-600/15 dark:bg-violet-600/20", border: "border-violet-600", text: "text-violet-700 dark:text-violet-300", dot: "bg-violet-600" },
  SORGO: { bg: "bg-amber-700/15 dark:bg-amber-700/20", border: "border-amber-700", text: "text-amber-800 dark:text-amber-200", dot: "bg-amber-700" },

  // Cereais e outros
  TRIGO: { bg: "bg-yellow-600/15 dark:bg-yellow-600/20", border: "border-yellow-600", text: "text-yellow-800 dark:text-yellow-200", dot: "bg-yellow-600" },
  ARROZ: { bg: "bg-blue-600/15 dark:bg-blue-600/20", border: "border-blue-600", text: "text-blue-800 dark:text-blue-200", dot: "bg-blue-600" },
  AVEIA: { bg: "bg-yellow-700/15 dark:bg-yellow-700/20", border: "border-yellow-700", text: "text-yellow-800 dark:text-yellow-200", dot: "bg-yellow-700" },
  GIRASSOL: { bg: "bg-yellow-400/15 dark:bg-yellow-400/20", border: "border-yellow-400", text: "text-yellow-700 dark:text-yellow-300", dot: "bg-yellow-400" },
  CROTALARIA: { bg: "bg-green-700/15 dark:bg-green-700/20", border: "border-green-700", text: "text-green-800 dark:text-green-200", dot: "bg-green-700" },
  MILHETO: { bg: "bg-zinc-600/15 dark:bg-zinc-600/20", border: "border-zinc-600", text: "text-zinc-700 dark:text-zinc-300", dot: "bg-zinc-600" },
  "CANA DE ACUCAR": { bg: "bg-green-600/15 dark:bg-green-600/20", border: "border-green-600", text: "text-green-800 dark:text-green-200", dot: "bg-green-600" },
  BANANA: { bg: "bg-amber-300/20 dark:bg-amber-300/20", border: "border-amber-400", text: "text-amber-800 dark:text-amber-200", dot: "bg-amber-400" },
  LARANJA: { bg: "bg-orange-500/15 dark:bg-orange-500/20", border: "border-orange-500", text: "text-orange-700 dark:text-orange-300", dot: "bg-orange-500" },
  LIMAO: { bg: "bg-lime-400/15 dark:bg-lime-400/20", border: "border-lime-500", text: "text-lime-800 dark:text-lime-200", dot: "bg-lime-500" },
  EUCALIPTO: { bg: "bg-teal-800/15 dark:bg-teal-800/20", border: "border-teal-800", text: "text-teal-800 dark:text-teal-200", dot: "bg-teal-800" },
};

function getCropColors(cultureName: string, customHex?: string): {
  bg: string;
  border: string;
  text: string;
  dot: string;
  style?: React.CSSProperties;
  textStyle?: React.CSSProperties;
  dotStyle?: React.CSSProperties;
} {
  if (customHex && customHex.startsWith("#")) {
    const isLight = isLightColor(customHex);
    return {
      bg: "",
      border: "",
      text: "",
      dot: "",
      style: {
        backgroundColor: isLight ? "#f8fafc" : `${customHex}24`,
        borderColor: isLight ? "#94a3b8" : customHex,
      },
      textStyle: {
        color: isLight ? "#0f172a" : customHex,
      },
      dotStyle: {
        backgroundColor: customHex,
        border: isLight ? "1px solid #94a3b8" : undefined,
      },
    };
  }

  const norm = (cultureName || "")
    .toUpperCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();

  if (!norm) return DEFAULT_CROP_COLOR;

  const exact = CROP_COLOR_MAP[norm];
  if (exact) {
    return exact;
  }

  const keys = Object.keys(CROP_COLOR_MAP).sort((a, b) => b.length - a.length);
  for (const key of keys) {
    if (norm.includes(key)) {
      const match = CROP_COLOR_MAP[key];
      if (match) return match;
    }
  }

  let hash = 0;
  for (let i = 0; i < norm.length; i++) {
    hash = norm.charCodeAt(i) + ((hash << 5) - hash);
  }
  const index = Math.abs(hash) % DYNAMIC_CROP_PALETTE.length;
  return DYNAMIC_CROP_PALETTE[index] || DEFAULT_CROP_COLOR;
}

function getTodayIso(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function getCultureWithVariety(culturaNome?: string | null, variedade?: string | null): string {
  if (!culturaNome) return "";
  if (!variedade || !variedade.trim()) return culturaNome;
  const v = variedade.trim();
  const c = culturaNome.trim();
  if (v.toLowerCase() === c.toLowerCase()) return c;

  // Se a variedade já começar com o nome da cultura (ex: "ALGODAO 16R137B2RF"), evita duplicar "ALGODAO - ALGODAO 16R137B2RF"
  const cPrefixRegex = new RegExp(`^${c}[\\s\\-_/]+`, "i");
  const cleanedVariety = v.replace(cPrefixRegex, "").trim();

  if (!cleanedVariety) return c;
  return `${c} - ${cleanedVariety}`;
}

function getCanonicalUnitKey(fazendaId: string | null | undefined, codigo: string | null | undefined): string {
  const f = (fazendaId || "sem_fazenda").trim();
  const c = (codigo || "AREA").trim().toUpperCase();
  return `${f}::${c}`;
}

export function PivotPlanningGantt({
  compact = false,
  initialHorizon = 12,
  defaultFazendaId = "",
  showNewPlanButton = true,
  showRefreshButton = false,
  onNewPlanClick,
  referenceDate,
  onReferenceDateChange,
  stickyFilterBar = false,
  onSharedFiltersChange,
  children,
}: PivotPlanningGanttProps) {
  const todayIso = useMemo(() => getTodayIso(), []);
  const [internalRefDate, setInternalRefDate] = useState<string>(() => referenceDate || todayIso);
  const effectiveRefDate = referenceDate || internalRefDate;
  const isTimeTravelActive = Boolean(effectiveRefDate && effectiveRefDate !== todayIso);
  const isFutureDate = Boolean(effectiveRefDate && effectiveRefDate > todayIso);

  // Conversão ISO (YYYY-MM-DD) para BR (DD/MM/AAAA)
  const isoToBR = (iso: string) => {
    if (!iso) return "";
    const parts = iso.slice(0, 10).split("-");
    const p0 = parts[0];
    const p1 = parts[1];
    const p2 = parts[2];
    if (parts.length === 3 && p0 && p1 && p2) {
      return `${p2}/${p1}/${p0}`;
    }
    return iso;
  };

  // Conversão BR (DD/MM/AAAA) para ISO (YYYY-MM-DD) válido
  const brToIso = (br: string): string | null => {
    const parts = br.trim().split("/");
    if (parts.length !== 3) return null;
    const p0 = parts[0];
    const p1 = parts[1];
    const p2 = parts[2];
    if (!p0 || !p1 || !p2) return null;
    const day = parseInt(p0, 10);
    const month = parseInt(p1, 10);
    const year = parseInt(p2, 10);
    if (isNaN(day) || isNaN(month) || isNaN(year)) return null;
    if (year < 1900 || year > 2100) return null;
    if (month < 1 || month > 12) return null;
    const maxDays = new Date(year, month, 0).getDate();
    if (day < 1 || day > maxDays) return null;
    return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  };

  const [manualDateText, setManualDateText] = useState<string>(() => isoToBR(effectiveRefDate));
  const datePickerRef = useRef<HTMLInputElement>(null);
  const hasAutoPositionedRef = useRef(false);

  // Sincroniza o texto manual sempre que effectiveRefDate mudar
  useEffect(() => {
    setManualDateText(isoToBR(effectiveRefDate));
  }, [effectiveRefDate]);

  const handleUpdateReferenceDate = (newDateIso: string) => {
    if (onReferenceDateChange) {
      onReferenceDateChange(newDateIso);
    } else {
      setInternalRefDate(newDateIso);
    }
  };

  const [horizonMonths, setHorizonMonths] = useState<3 | 6 | 12 | 24>(initialHorizon);
  const [viewDate, setViewDate] = useState<Date>(() => {
    const base = referenceDate ? new Date(referenceDate + "T00:00:00") : new Date();
    base.setDate(1);
    return base;
  });

  // Sempre que a data atual definida pelo usuário mudar (ou voltar para Hoje),
  // reposiciona o início dos meses do Gantt exatamente no mês da data selecionada
  useEffect(() => {
    if (!referenceDate) return;
    const target = new Date(referenceDate + "T00:00:00");
    if (isNaN(target.getTime())) return;
    setViewDate(new Date(target.getFullYear(), target.getMonth(), 1));
  }, [referenceDate]);

  // Filtros com suporte a multi-seleção e pesquisa
  const [selectedFarms, setSelectedFarms] = useState<string[]>(
    defaultFazendaId ? [defaultFazendaId] : []
  );
  const [selectedSeasons, setSelectedSeasons] = useState<string[]>([]);
  const [selectedCrops, setSelectedCrops] = useState<string[]>([]);
  const [selectedUnits, setSelectedUnits] = useState<string[]>([]);
  const [selectedIrrigations, setSelectedIrrigations] = useState<string[]>([]);
  const [showUnplanned, setShowUnplanned] = useState<boolean>(false);
  const [groupByUnit, setGroupByUnit] = useState<boolean>(true);
  const [viewMode, setViewMode] = useState<"logico" | "fisico">("fisico");
  const [colorMode, setColorMode] = useState<"cultura" | "parceiro">("cultura");
  const [sortBy, setSortBy] = useState<"nome" | "area" | "plantio_efetivo" | "colheita_efetiva">("nome");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);

  const handleToggleColumnSort = (target: "nome" | "area") => {
    if (sortBy === target) {
      setSortDir((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortBy(target);
      setSortDir(target === "area" ? "desc" : "asc");
    }
  };

  // Tecla Esc fecha a tela cheia do Gantt e bloqueia scroll da página enquanto aberto
  useEffect(() => {
    if (!isFullscreen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsFullscreen(false);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isFullscreen]);

  // Dados
  const [farms, setFarms] = useState<Farm[]>([]);
  const [pivots, setPivots] = useState<Pivot[]>([]);
  const [fields, setFields] = useState<Field[]>([]);
  const [pivotsTalhao, setPivotsTalhao] = useState<PivotTalhao[]>([]);
  const [seasons, setSeasons] = useState<Season[]>([]);
  const [crops, setCrops] = useState<Crop[]>([]);
  const [availableFilters, setAvailableFilters] = useState<{
    fazenda_ids: string[];
    safra_ids: string[];
    cultura_ids: string[];
  } | null>(null);
  const [calendarData, setCalendarData] = useState<PlanCalendarResponse>({ events: [], total: 0 });
  const [loading, setLoading] = useState<boolean>(true);
  // Cache de janelas ampliadas (±12 meses) por combinação de filtros para navegação instantânea
  const calendarCacheRef = useRef<
    Map<string, Array<{ startIso: string; endIso: string; data: PlanCalendarResponse }>>
  >(new Map());
  const requestSeqRef = useRef<number>(0);
  const abortControllerRef = useRef<AbortController | null>(null);

  // Arrasto com botão esquerdo do mouse (drag-to-pan) para avançar/voltar meses na linha do tempo
  const ganttScrollRef = useRef<HTMLDivElement | null>(null);
  const [isDraggingTimeline, setIsDraggingTimeline] = useState<boolean>(false);
  const dragStateRef = useRef<{
    active: boolean;
    hasMoved: boolean;
    startX: number;
    startYear: number;
    startMonth: number;
    lastAppliedShift: number;
    monthWidthPx: number;
  }>({
    active: false,
    hasMoved: false,
    startX: 0,
    startYear: 0,
    startMonth: 0,
    lastAppliedShift: 0,
    monthWidthPx: 90,
  });
  const suppressNextClickRef = useRef<boolean>(false);

  const handleTimelineMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    // Apenas botão esquerdo do mouse
    if (e.button !== 0) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest("button, input, select, textarea, a")) return;

    const containerWidth = ganttScrollRef.current?.clientWidth || 1000;
    const trackWidth = Math.max(300, containerWidth - 240);
    const monthWidthPx = Math.max(55, trackWidth / Math.max(1, horizonMonths));

    dragStateRef.current = {
      active: true,
      hasMoved: false,
      startX: e.clientX,
      startYear: viewDate.getFullYear(),
      startMonth: viewDate.getMonth(),
      lastAppliedShift: 0,
      monthWidthPx,
    };
  };

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      const ds = dragStateRef.current;
      if (!ds.active) return;

      const deltaX = e.clientX - ds.startX;
      if (!ds.hasMoved && Math.abs(deltaX) >= 8) {
        ds.hasMoved = true;
        setIsDraggingTimeline(true);
      }

      if (ds.hasMoved) {
        const monthsShift = Math.round(-deltaX / ds.monthWidthPx);
        if (monthsShift !== ds.lastAppliedShift) {
          ds.lastAppliedShift = monthsShift;
          setViewDate(new Date(ds.startYear, ds.startMonth + monthsShift, 1));
        }
      }
    };

    const handleMouseUp = () => {
      const ds = dragStateRef.current;
      if (!ds.active) return;
      const moved = ds.hasMoved;
      ds.active = false;
      ds.hasMoved = false;
      setIsDraggingTimeline(false);

      if (moved) {
        suppressNextClickRef.current = true;
        window.setTimeout(() => {
          suppressNextClickRef.current = false;
        }, 60);
      }
    };

    window.addEventListener("mousemove", handleMouseMove);
    window.addEventListener("mouseup", handleMouseUp);
    return () => {
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("mouseup", handleMouseUp);
    };
  }, []);

  const handleTimelineClickCapture = (e: React.MouseEvent<HTMLDivElement>) => {
    if (suppressNextClickRef.current) {
      e.preventDefault();
      e.stopPropagation();
    }
  };

  // Modais de interação
  const [selectedPlanForDetail, setSelectedPlanForDetail] = useState<CropPlan | null>(null);
  const [selectedRelatedPlans, setSelectedRelatedPlans] = useState<CropPlan[]>([]);
  const [detailModalOpen, setDetailModalOpen] = useState(false);
  const [formModalOpen, setFormModalOpen] = useState(false);
  const [planToEdit, setPlanToEdit] = useState<CropPlan | null>(null);

  // Carrega apenas catálogos leves (sem duplicar chamada completa do calendário)
  const loadCatalogsAndBaseEvents = async () => {
    const [fData, pData, fldData, ptData, sData, cData] = await Promise.all([
      api.getFarms().catch(() => []),
      api.getPivots().catch(() => []),
      api.getFields().catch(() => []),
      api.getPivotsTalhao().catch(() => []),
      api.getSeasons().catch(() => []),
      api.getCrops().catch(() => []),
    ]);
    setFarms(fData);
    setPivots(pData);
    setFields(fldData);
    setPivotsTalhao(ptData);
    setSeasons(sData);
    setCrops(cData);
  };

  useEffect(() => {
    loadCatalogsAndBaseEvents();
  }, []);

  // Conjunto de Fazendas, Safras e Culturas que efetivamente possuem planejamento
  const plannedSets = useMemo(() => {
    if (availableFilters) {
      return {
        farmIds: new Set<string>(availableFilters.fazenda_ids),
        seasonIds: new Set<string>(availableFilters.safra_ids),
        cropIds: new Set<string>(availableFilters.cultura_ids),
      };
    }
    const sourceEvents = calendarData.events || [];
    const farmIds = new Set<string>();
    const seasonIds = new Set<string>();
    const cropIds = new Set<string>();

    for (const evt of sourceEvents) {
      if (evt.fazenda_id) farmIds.add(String(evt.fazenda_id));
      if (evt.safra_id) seasonIds.add(String(evt.safra_id));
      if (evt.cultura_id) cropIds.add(String(evt.cultura_id));
    }
    return { farmIds, seasonIds, cropIds };
  }, [availableFilters, calendarData.events]);

  // Opções para os filtros exibindo SOMENTE o que possui planejamento no período/recorte atual
  // (ou todas as fazendas com talhões cadastrados quando "Mostrar sem planejamento" estiver ativo)
  const farmOptions = useMemo(() => {
    const farmIdsWithUnits = showUnplanned
      ? new Set<string>([
        ...fields.map((fl) => String(fl.fazenda)),
        ...pivotsTalhao.map((pt) => String(pt.fazenda)),
      ])
      : null;
    return farms
      .filter(
        (f) =>
          plannedSets.farmIds.has(String(f.id)) ||
          selectedFarms.includes(f.id) ||
          (farmIdsWithUnits !== null && farmIdsWithUnits.has(String(f.id)))
      )
      .map((f) => ({ id: f.id, label: f.nome }));
  }, [farms, plannedSets.farmIds, selectedFarms, showUnplanned, fields, pivotsTalhao]);
  const seasonOptions = useMemo(
    () =>
      seasons
        .filter((s) => plannedSets.seasonIds.has(String(s.id)) || selectedSeasons.includes(s.id))
        .map((s) => ({
          id: s.id,
          label: s.nome,
          badge: s.ativa ? "Ativa" : undefined,
        })),
    [seasons, plannedSets.seasonIds, selectedSeasons]
  );
  const cropOptions = useMemo(
    () =>
      crops
        .filter((c) => plannedSets.cropIds.has(String(c.id)) || selectedCrops.includes(c.id))
        .map((c) => ({ id: c.id, label: c.descricao })),
    [crops, plannedSets.cropIds, selectedCrops]
  );

  // Propaga filtros unificados para componentes irmãos (ex.: Mapa Territorial no Cockpit)
  useEffect(() => {
    if (!onSharedFiltersChange) return;
    const farmNameById = new Map(farms.map((f) => [String(f.id), (f.nome || "").trim().toUpperCase()]));
    const cropNameById = new Map(crops.map((c) => [String(c.id), (c.descricao || "").trim().toUpperCase()]));
    const unitCodes = selectedUnits
      .map((k) => {
        const idx = k.indexOf("::");
        return (idx >= 0 ? k.slice(idx + 2) : k).trim().toUpperCase();
      })
      .filter(Boolean);

    onSharedFiltersChange({
      farmIds: selectedFarms,
      farmNames: selectedFarms.map((id) => farmNameById.get(String(id)) || "").filter(Boolean),
      unitKeys: selectedUnits,
      unitCodes,
      seasonIds: selectedSeasons,
      cropIds: selectedCrops,
      cropNames: selectedCrops.map((id) => cropNameById.get(String(id)) || "").filter(Boolean),
      irrigationFilters: selectedIrrigations,
      showUnplanned,
      viewMode,
      colorMode,
    });
  }, [
    onSharedFiltersChange,
    selectedFarms,
    selectedUnits,
    selectedSeasons,
    selectedCrops,
    selectedIrrigations,
    showUnplanned,
    viewMode,
    colorMode,
    farms,
    crops,
  ]);

  // Janela de datas ISO atualmente posicionada no Gantt (carga sob demanda por período)
  const formatDateIsoLocal = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

  const queryPeriod = useMemo(() => {
    const start = new Date(viewDate.getFullYear(), viewDate.getMonth(), 1);
    // Último dia do último mês visível
    const end = new Date(viewDate.getFullYear(), viewDate.getMonth() + horizonMonths, 0);
    // Margem ampliada (±12 meses) para evitar novas consultas ao servidor ao avançar/voltar meses
    const bufferedStart = new Date(viewDate.getFullYear(), viewDate.getMonth() - 12, 1);
    const bufferedEnd = new Date(viewDate.getFullYear(), viewDate.getMonth() + horizonMonths + 12, 0);
    return {
      periodo_inicio: formatDateIsoLocal(start),
      periodo_fim: formatDateIsoLocal(end),
      buffered_inicio: formatDateIsoLocal(bufferedStart),
      buffered_fim: formatDateIsoLocal(bufferedEnd),
    };
  }, [viewDate, horizonMonths]);

  // Carrega dados dinâmicos do calendário com janela ampliada (±12 meses) em cache
  const fetchCalendar = async (forceRefresh = false) => {
    const safraParam = selectedSeasons.length > 0 ? selectedSeasons.join(",") : undefined;
    const fazendaParam = selectedFarms.length > 0 ? selectedFarms.join(",") : undefined;
    const culturaParam = selectedCrops.length > 0 ? selectedCrops.join(",") : undefined;
    const filterKey = `${fazendaParam || ""}|${safraParam || ""}|${culturaParam || ""}`;

    if (forceRefresh) {
      calendarCacheRef.current.clear();
    } else {
      const entries = calendarCacheRef.current.get(filterKey);
      const coveringEntry = entries?.find(
        (entry) =>
          entry.startIso <= queryPeriod.periodo_inicio &&
          entry.endIso >= queryPeriod.periodo_fim
      );
      if (coveringEntry) {
        setCalendarData(coveringEntry.data);
        if (coveringEntry.data.filtros_disponiveis) {
          setAvailableFilters(coveringEntry.data.filtros_disponiveis);
        }
        setLoading(false);
        return;
      }
    }

    // Cancela requisição anterior em andamento para não congestionar o backend
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    const controller = new AbortController();
    abortControllerRef.current = controller;

    const seq = ++requestSeqRef.current;
    setLoading(true);
    try {
      const res = await api.getPlanCalendar(
        {
          safra: safraParam,
          fazenda: fazendaParam,
          cultura: culturaParam,
          periodo_inicio: queryPeriod.buffered_inicio,
          periodo_fim: queryPeriod.buffered_fim,
        },
        { signal: controller.signal }
      );
      if (seq !== requestSeqRef.current) return;
      const existing = calendarCacheRef.current.get(filterKey) || [];
      existing.unshift({
        startIso: queryPeriod.buffered_inicio,
        endIso: queryPeriod.buffered_fim,
        data: res,
      });
      // Mantém até 6 janelas recentes por combinação de filtro
      calendarCacheRef.current.set(filterKey, existing.slice(0, 6));
      setCalendarData(res);
      if (res.filtros_disponiveis) {
        setAvailableFilters(res.filtros_disponiveis);
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return;
      if (seq !== requestSeqRef.current) return;
      setCalendarData({ events: [], total: 0 });
    } finally {
      if (seq === requestSeqRef.current) {
        setLoading(false);
      }
    }
  };

  useEffect(() => {
    const safraParam = selectedSeasons.length > 0 ? selectedSeasons.join(",") : undefined;
    const fazendaParam = selectedFarms.length > 0 ? selectedFarms.join(",") : undefined;
    const culturaParam = selectedCrops.length > 0 ? selectedCrops.join(",") : undefined;
    const filterKey = `${fazendaParam || ""}|${safraParam || ""}|${culturaParam || ""}`;
    const entries = calendarCacheRef.current.get(filterKey);
    const hasCacheHit = Boolean(
      entries?.some(
        (entry) =>
          entry.startIso <= queryPeriod.periodo_inicio &&
          entry.endIso >= queryPeriod.periodo_fim
      )
    );

    // Se já está coberto pelo cache em memória, atualiza instantaneamente (mesmo durante o arraste)
    if (hasCacheHit) {
      fetchCalendar();
      return;
    }

    // Se saiu da janela em cache durante um arraste, aguarda o usuário soltar o mouse
    if (isDraggingTimeline) {
      return;
    }

    // Debounce curto para cliques rápidos consecutivos em avançar/voltar meses
    const timer = window.setTimeout(() => {
      fetchCalendar();
    }, 150);
    return () => window.clearTimeout(timer);
  }, [
    selectedFarms,
    selectedSeasons,
    selectedCrops,
    queryPeriod.periodo_inicio,
    queryPeriod.periodo_fim,
    isDraggingTimeline,
  ]);

  // Se na janela inicial padrão ("Hoje") não existir nenhum plano ativo,
  // posiciona automaticamente o Gantt e a data de referência no último período com cultivos
  useEffect(() => {
    if (hasAutoPositionedRef.current || loading) return;
    const evts = calendarData.events || [];
    const ultimoFim = calendarData.ultimo_fim;

    // Aguarda primeira resposta real do servidor
    if (evts.length === 0 && ultimoFim === undefined) return;

    hasAutoPositionedRef.current = true;
    if (evts.length > 0 || !ultimoFim) return;

    const maxEndDate = new Date(ultimoFim + "T12:00:00");
    if (isNaN(maxEndDate.getTime())) return;

    // Enquadra os meses terminando no mês do último planejamento
    const targetView = new Date(maxEndDate.getFullYear(), maxEndDate.getMonth() - horizonMonths + 1, 1);
    setViewDate(targetView);

    // Move a data de referência para um dia ativo dentro do último mês com planejamento (ex: dia 15 ou o próprio maxEnd)
    const refDay = Math.min(15, maxEndDate.getDate());
    const refIso = `${maxEndDate.getFullYear()}-${String(maxEndDate.getMonth() + 1).padStart(2, "0")}-${String(refDay).padStart(2, "0")}`;
    handleUpdateReferenceDate(refIso);
  }, [loading, calendarData.events, calendarData.ultimo_fim]);

  // Navegação no tempo (Horizonte visível)
  const handlePrev = () => {
    setViewDate((prev) => {
      const next = new Date(prev);
      next.setMonth(next.getMonth() - Math.min(horizonMonths, 6));
      return next;
    });
  };

  const handleNext = () => {
    setViewDate((prev) => {
      const next = new Date(prev);
      next.setMonth(next.getMonth() + Math.min(horizonMonths, 6));
      return next;
    });
  };

  // Mover a data atual/referência para frente ou para trás
  const handleShiftMonth = (monthsDelta: number) => {
    const d = new Date(effectiveRefDate + "T12:00:00");
    if (isNaN(d.getTime())) return;
    d.setMonth(d.getMonth() + monthsDelta);
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    const nextIso = `${year}-${month}-${day}`;
    handleUpdateReferenceDate(nextIso);

    // Ajusta a visão do Gantt se a nova data estiver fora do horizonte visível
    const nextD = new Date(nextIso + "T00:00:00");
    if (nextD < windowStart || nextD >= windowEnd) {
      setViewDate(new Date(nextD.getFullYear(), nextD.getMonth(), 1));
    }
  };

  // Clicar diretamente no mês desejado no cabeçalho
  const handleMonthClick = (col: (typeof monthColumns)[0]) => {
    const now = new Date();
    let day = "01";
    if (col.year === now.getFullYear() && col.month === now.getMonth()) {
      day = String(now.getDate()).padStart(2, "0");
    } else {
      const currentDay = effectiveRefDate ? parseInt(effectiveRefDate.split("-")[2] || "1", 10) : 1;
      const validDay = Math.min(Math.max(1, currentDay), col.days);
      day = String(validDay).padStart(2, "0");
    }
    const newDateIso = `${col.year}-${String(col.month + 1).padStart(2, "0")}-${day}`;
    handleUpdateReferenceDate(newDateIso);
  };

  const handleToday = () => {
    handleUpdateReferenceDate(todayIso);
    const d = new Date();
    d.setDate(1);
    setViewDate(d);
  };

  const handleManualDateChange = (val: string) => {
    const cleanDigits = val.replace(/\D/g, "").slice(0, 8);
    let formatted = cleanDigits;
    if (cleanDigits.length > 2 && cleanDigits.length <= 4) {
      formatted = `${cleanDigits.slice(0, 2)}/${cleanDigits.slice(2)}`;
    } else if (cleanDigits.length > 4) {
      formatted = `${cleanDigits.slice(0, 2)}/${cleanDigits.slice(2, 4)}/${cleanDigits.slice(4)}`;
    }
    setManualDateText(formatted);

    // Se completou 8 dígitos (DD/MM/AAAA), tenta validar e aplicar imediatamente
    if (cleanDigits.length === 8) {
      const iso = brToIso(formatted);
      if (iso) {
        handleUpdateReferenceDate(iso);
        const target = new Date(iso + "T00:00:00");
        if (!isNaN(target.getTime()) && (target < windowStart || target >= windowEnd)) {
          setViewDate(new Date(target.getFullYear(), target.getMonth(), 1));
        }
      }
    }
  };

  const handleManualDateBlur = () => {
    const iso = brToIso(manualDateText);
    if (iso) {
      handleUpdateReferenceDate(iso);
      const target = new Date(iso + "T00:00:00");
      if (!isNaN(target.getTime()) && (target < windowStart || target >= windowEnd)) {
        setViewDate(new Date(target.getFullYear(), target.getMonth(), 1));
      }
      setManualDateText(isoToBR(iso));
    } else {
      setManualDateText(isoToBR(effectiveRefDate));
    }
  };

  const handleManualDateKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      (e.target as HTMLInputElement).blur();
    }
  };

  // Cálculo das colunas do horizonte de meses
  const monthColumns = useMemo(() => {
    const list: Array<{ label: string; year: number; month: number; start: Date; end: Date; days: number }> = [];
    const monthNames = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];

    for (let i = 0; i < horizonMonths; i++) {
      const cur = new Date(viewDate.getFullYear(), viewDate.getMonth() + i, 1);
      const nextMonth = new Date(cur.getFullYear(), cur.getMonth() + 1, 1);
      const daysInMonth = Math.round((nextMonth.getTime() - cur.getTime()) / (1000 * 60 * 60 * 24));

      list.push({
        label: `${monthNames[cur.getMonth()]} ${String(cur.getFullYear()).slice(-2)}`,
        year: cur.getFullYear(),
        month: cur.getMonth(),
        start: cur,
        end: nextMonth,
        days: daysInMonth,
      });
    }
    return list;
  }, [viewDate, horizonMonths]);

  // Intervalo global visível do Gantt
  const windowStart = monthColumns[0]?.start || viewDate;
  const windowEnd = monthColumns[monthColumns.length - 1]?.end || new Date();
  const totalWindowDays = Math.max(
    1,
    Math.round((windowEnd.getTime() - windowStart.getTime()) / (1000 * 60 * 60 * 24))
  );

  // Posição da linha vertical de Data de Referência (Hoje ou Viagem no Tempo)
  const referenceLineLeftPercent = useMemo(() => {
    const refD = new Date(effectiveRefDate + "T12:00:00");
    if (isNaN(refD.getTime()) || refD < windowStart || refD > windowEnd) {
      return null;
    }
    const daysFromStart = (refD.getTime() - windowStart.getTime()) / (1000 * 60 * 60 * 24);
    return Math.max(0, Math.min(100, (daysFromStart / totalWindowDays) * 100));
  }, [effectiveRefDate, windowStart, windowEnd, totalWindowDays]);

  // Unidades de planejamento consolidadas por (fazenda, codigo) antes do filtro de irrigação e talhão
  const farmFilteredUnits = useMemo(() => {
    const unitMap = new Map<
      string,
      {
        id: string;
        tipo: "PIVO" | "TALHAO";
        codigo: string;
        nome: string;
        area_ha: number;
        areas_por_ciclo: number[];
        fazenda: string;
        fazenda_nome?: string | undefined;
        pivo_fisico_id?: string | null;
        pivo_fisico_codigo?: string;
        status_operacional?: string | undefined;
        hasVisibleEvent: boolean;
        data_inicio_vigencia?: string | null;
        data_fim_vigencia?: string | null;
        condicao_irrigacao?: string;
        tipo_irrigacao?: string;
      }
    >();

    // Indexa metadados dos sub-talhões por (fazenda, codigo)
    const ptByKey = new Map<string, PivotTalhao[]>();
    for (const pt of pivotsTalhao) {
      const k = getCanonicalUnitKey(pt.fazenda, pt.codigo);
      if (!ptByKey.has(k)) ptByKey.set(k, []);
      ptByKey.get(k)!.push(pt);
    }

    // Constrói as unidades a partir dos eventos reais de planejamento
    for (const evt of calendarData.events || []) {
      const codigo =
        evt.pivo_talhao_codigo ||
        evt.pivo_codigo ||
        evt.talhao_codigo ||
        "Área";
      const fazendaId = evt.fazenda_id || "";
      const rawKey = getCanonicalUnitKey(fazendaId, codigo);
      const pts = ptByKey.get(rawKey) || [];
      const firstPt = pts[0];

      const evtStartStr = evt.data_plantio_real || evt.data_plantio;
      const evtEndStr = evt.data_colheita_real || evt.data_colheita_prevista;
      const evtStartDate = new Date(evtStartStr + "T00:00:00");
      const evtEndDate = new Date(evtEndStr + "T23:59:59");
      const isVisibleInCurrentMonths =
        !isNaN(evtStartDate.getTime()) &&
        !isNaN(evtEndDate.getTime()) &&
        evtEndDate >= windowStart &&
        evtStartDate < windowEnd;

      // Resolve pivô físico pai (ex: "PIVO 1" para "PIVO 1-A", "PIVO 1-B", "PIVO 1-C")
      const inferredBasePivotCode = codigo.includes("-")
        ? codigo.split("-")[0]!.trim().toUpperCase()
        : codigo.trim().toUpperCase();
      const parentPivoFisicoId =
        evt.pivo_fisico_id ||
        firstPt?.pivo_fisico ||
        fields.find(
          (f) =>
            f.fazenda === fazendaId &&
            f.codigo.trim().toUpperCase() === inferredBasePivotCode
        )?.id ||
        pivots.find(
          (p) =>
            p.fazenda === fazendaId &&
            p.codigo.trim().toUpperCase() === inferredBasePivotCode
        )?.talhao ||
        null;
      const parentPivoFisicoCodigo = (
        evt.pivo_fisico_codigo ||
        firstPt?.pivo_fisico_codigo ||
        inferredBasePivotCode
      )
        .trim()
        .toUpperCase();

      const effectiveCode =
        viewMode === "fisico"
          ? parentPivoFisicoCodigo || codigo.trim().toUpperCase()
          : codigo.trim().toUpperCase();
      const key = getCanonicalUnitKey(fazendaId, effectiveCode);

      if (!unitMap.has(key)) {
        const cleanParentUpper = parentPivoFisicoCodigo;
        const isSubTalhaoUnit =
          viewMode === "logico" &&
          Boolean(cleanParentUpper && effectiveCode !== cleanParentUpper);
        const physFieldObj = fields.find(
          (f) =>
            f.fazenda === fazendaId &&
            ((parentPivoFisicoId && String(f.id) === String(parentPivoFisicoId)) ||
              String(f.id) === String(evt.talhao_id || "") ||
              f.codigo.trim().toUpperCase() === effectiveCode)
        );
        const physPivotObj = pivots.find(
          (p) =>
            p.fazenda === fazendaId &&
            (String(p.talhao) === String(evt.talhao_id || "") ||
              p.codigo.trim().toUpperCase() === effectiveCode)
        );
        const areaVal = isSubTalhaoUnit
          ? Number(firstPt?.area_ha || evt.area_planejada_ha || 0)
          : Number(
            physFieldObj?.area_ha ||
            physFieldObj?.area_kml_ha ||
            (physPivotObj as any)?.area_ha ||
            evt.area_planejada_ha ||
            0
          );
        unitMap.set(key, {
          id: key,
          tipo: isSubTalhaoUnit ? "TALHAO" : "PIVO",
          codigo: effectiveCode,
          nome:
            viewMode === "fisico"
              ? physFieldObj?.nome || effectiveCode
              : firstPt?.nome || firstPt?.codigo || effectiveCode,
          area_ha: areaVal,
          areas_por_ciclo: areaVal > 0 ? [areaVal] : [],
          fazenda: fazendaId,
          fazenda_nome: evt.fazenda_nome || firstPt?.fazenda_nome || physFieldObj?.fazenda_nome,
          pivo_fisico_id: parentPivoFisicoId ? String(parentPivoFisicoId) : null,
          pivo_fisico_codigo: parentPivoFisicoCodigo,
          hasVisibleEvent: isVisibleInCurrentMonths,
          data_inicio_vigencia:
            viewMode === "fisico"
              ? physFieldObj?.data_inicio_vigencia ?? evt.talhao_data_inicio_vigencia ?? null
              : firstPt?.data_inicio_vigencia ?? physFieldObj?.data_inicio_vigencia ?? evt.talhao_data_inicio_vigencia ?? null,
          data_fim_vigencia:
            viewMode === "fisico"
              ? physFieldObj?.data_fim_vigencia ?? evt.talhao_data_fim_vigencia ?? null
              : firstPt?.data_fim_vigencia ?? physFieldObj?.data_fim_vigencia ?? evt.talhao_data_fim_vigencia ?? null,
          condicao_irrigacao:
            viewMode === "fisico"
              ? physFieldObj?.condicao_irrigacao || firstPt?.condicao_irrigacao || ""
              : firstPt?.condicao_irrigacao || physFieldObj?.condicao_irrigacao || "",
          tipo_irrigacao:
            viewMode === "fisico"
              ? physFieldObj?.condicao_irrigacao
                ? physFieldObj.tipo_irrigacao || ""
                : firstPt?.tipo_irrigacao || ""
              : firstPt?.condicao_irrigacao
              ? firstPt.tipo_irrigacao || ""
              : physFieldObj?.tipo_irrigacao || "",
        });
      } else {
        const existing = unitMap.get(key)!;
        if (isVisibleInCurrentMonths) {
          existing.hasVisibleEvent = true;
        }
        const areaVal = Number(evt.area_planejada_ha || 0);
        if (
          areaVal > 0 &&
          !existing.areas_por_ciclo.some((a) => Math.abs(a - areaVal) < 0.05)
        ) {
          existing.areas_por_ciclo.push(areaVal);
        }
        // Se este evento está ativo na data de referência e não é um pivô físico com área própria, atualiza a área
        if (
          existing.tipo !== "PIVO" &&
          evtStartStr <= effectiveRefDate &&
          effectiveRefDate <= evtEndStr &&
          areaVal > 0
        ) {
          existing.area_ha = areaVal;
        }
      }
    }

    // Quando "Mostrar sem planejamento" estiver ativo, inclui apenas talhões vigentes na janela visível
    if (showUnplanned) {
      const toLocalIso = (d: Date) =>
        `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      const windowStartIso = toLocalIso(windowStart);
      const windowEndIso = toLocalIso(windowEnd);
      const farmNameById = new Map(farms.map((f) => [String(f.id), f.nome]));
      const fieldCodeById = new Map(fields.map((f) => [String(f.id), f.codigo]));
      const coveredPhysicalKeys = new Set<string>();

      if (viewMode === "logico") {
        for (const pt of pivotsTalhao) {
          if (!isVigenteNoPeriodo(pt, windowStartIso, windowEndIso)) continue;
          const fazendaId = String(pt.fazenda || "");
          const codigo = (pt.codigo || "").trim().toUpperCase();
          if (!fazendaId || !codigo) continue;
          const key = getCanonicalUnitKey(fazendaId, codigo);
          const pfCode = (
            pt.pivo_fisico_codigo ||
            (pt.pivo_fisico ? fieldCodeById.get(String(pt.pivo_fisico)) : "") ||
            (codigo.includes("-") ? codigo.split("-")[0]!.trim().toUpperCase() : codigo)
          ).trim().toUpperCase();

          if (pfCode) {
            coveredPhysicalKeys.add(getCanonicalUnitKey(fazendaId, pfCode));
          }

          if (!unitMap.has(key)) {
            const isSubTalhaoUnit = Boolean(pfCode && codigo !== pfCode);
            const areaVal = Number(pt.area_ha || pt.area_kml_ha || 0);
            const pfObj = pt.pivo_fisico
              ? fields.find((f) => String(f.id) === String(pt.pivo_fisico))
              : undefined;
            unitMap.set(key, {
              id: key,
              tipo: isSubTalhaoUnit ? "TALHAO" : "PIVO",
              codigo,
              nome: pt.nome || codigo,
              area_ha: areaVal,
              areas_por_ciclo: areaVal > 0 ? [areaVal] : [],
              fazenda: fazendaId,
              fazenda_nome: pt.fazenda_nome || farmNameById.get(fazendaId),
              pivo_fisico_id: pt.pivo_fisico ? String(pt.pivo_fisico) : null,
              pivo_fisico_codigo: pfCode,
              hasVisibleEvent: false,
              data_inicio_vigencia: pt.data_inicio_vigencia ?? null,
              data_fim_vigencia: pt.data_fim_vigencia ?? null,
              condicao_irrigacao: pt.condicao_irrigacao || pfObj?.condicao_irrigacao || "",
              tipo_irrigacao: pt.condicao_irrigacao
                ? pt.tipo_irrigacao || ""
                : pfObj?.tipo_irrigacao || "",
            });
          }
        }
      }

      for (const fl of fields) {
        if (!isVigenteNoPeriodo(fl, windowStartIso, windowEndIso)) continue;
        const fazendaId = String(fl.fazenda || "");
        const codigo = (fl.codigo || "").trim().toUpperCase();
        if (!fazendaId || !codigo) continue;
        const key = getCanonicalUnitKey(fazendaId, codigo);
        if (unitMap.has(key) || (viewMode === "logico" && coveredPhysicalKeys.has(key))) continue;
        const areaVal = Number(fl.area_ha || fl.area_kml_ha || 0);
        unitMap.set(key, {
          id: key,
          tipo: "PIVO",
          codigo,
          nome: fl.nome || codigo,
          area_ha: areaVal,
          areas_por_ciclo: areaVal > 0 ? [areaVal] : [],
          fazenda: fazendaId,
          fazenda_nome: fl.fazenda_nome || farmNameById.get(fazendaId),
          pivo_fisico_id: String(fl.id),
          pivo_fisico_codigo: codigo,
          hasVisibleEvent: false,
          data_inicio_vigencia: fl.data_inicio_vigencia ?? null,
          data_fim_vigencia: fl.data_fim_vigencia ?? null,
          condicao_irrigacao: fl.condicao_irrigacao || "",
          tipo_irrigacao: fl.tipo_irrigacao || "",
        });
      }
    }

    const list = Array.from(unitMap.values())
      .filter((u) => showUnplanned || u.hasVisibleEvent)
      .sort((a, b) =>
        a.codigo.localeCompare(b.codigo, undefined, { numeric: true, sensitivity: "base" })
      );

    if (selectedFarms.length > 0) {
      return list.filter((u) => u.fazenda && selectedFarms.includes(u.fazenda));
    }
    return list;
  }, [pivots, fields, pivotsTalhao, farms, calendarData.events, selectedFarms, effectiveRefDate, windowStart, windowEnd, showUnplanned, viewMode]);

  const irrigationCounts = useMemo(
    () =>
      computeIrrigationCounts(farmFilteredUnits, (u) => ({
        condicao: u.condicao_irrigacao,
        tipo: u.tipo_irrigacao,
      })),
    [farmFilteredUnits]
  );

  const allPlanningUnits = useMemo(() => {
    if (selectedIrrigations.length === 0) return farmFilteredUnits;
    return farmFilteredUnits.filter((u) =>
      matchesIrrigationFilter(selectedIrrigations, u.condicao_irrigacao, u.tipo_irrigacao)
    );
  }, [farmFilteredUnits, selectedIrrigations]);

  // Grupos hierárquicos (Talhão Físico -> Divisões) baseados estritamente nos dados visíveis no Gantt
  const hierarchicalUnitGroups = useMemo<HierarchicalFieldGroup[]>(() => {
    const farmNameById = new Map(farms.map((f) => [String(f.id), f.nome]));
    const showFarmSubtitle = selectedFarms.length !== 1;
    const groupMap = new Map<string, HierarchicalFieldGroup>();

    for (const unit of allPlanningUnits) {
      const pfCode = (unit.pivo_fisico_codigo || unit.codigo).trim().toUpperCase();
      const groupKey = `${unit.fazenda}::${pfCode}`;
      const farmName = unit.fazenda_nome || farmNameById.get(String(unit.fazenda)) || "";

      if (!groupMap.has(groupKey)) {
        groupMap.set(groupKey, {
          id: groupKey,
          label: pfCode,
          subtitle: showFarmSubtitle ? farmName : undefined,
          children: [],
        });
      }
      const group = groupMap.get(groupKey)!;

      if (unit.tipo === "PIVO" || unit.codigo.trim().toUpperCase() === pfCode) {
        group.selfId = unit.id;
        if (!group.badge && unit.area_ha > 0) {
          group.badge = `${Number(unit.area_ha).toFixed(0)} ha`;
        }
      } else {
        group.children.push({
          id: unit.id,
          label: unit.nome || unit.codigo,
          badge: unit.area_ha > 0 ? `${Number(unit.area_ha).toFixed(1)} ha` : undefined,
        });
      }
    }

    return Array.from(groupMap.values())
      .map((g) => ({
        ...g,
        children: g.children.sort((a, b) =>
          a.label.localeCompare(b.label, "pt-BR", { numeric: true, sensitivity: "base" })
        ),
        badge:
          g.children.length > 0
            ? `${g.children.length} div.`
            : g.badge,
      }))
      .sort((a, b) => {
        const cmp = a.label.localeCompare(b.label, "pt-BR", { numeric: true, sensitivity: "base" });
        if (cmp !== 0) return cmp;
        return (a.subtitle || "").localeCompare(b.subtitle || "", "pt-BR");
      });
  }, [allPlanningUnits, farms, selectedFarms.length]);

  const planningUnits = useMemo(() => {
    if (selectedUnits.length === 0) return allPlanningUnits;
    const sel = new Set(selectedUnits);
    return allPlanningUnits.filter((u) => sel.has(u.id));
  }, [allPlanningUnits, selectedUnits]);

  type UnitDateSortKey = {
    tier: number; // 0 = tem evento no período selecionado, 1 = apenas fora da janela, 2 = sem data
    date: string | null;
  };

  const resolveEventsSortKey = (
    events: PlanCalendarEvent[],
    field: "plantio_efetivo" | "colheita_efetiva",
    windowStartIso: string,
    windowEndIso: string
  ): UnitDateSortKey => {
    const nonInherited = events.filter((e) => !e.is_inherited_from_pivo);
    const source = nonInherited.length > 0 ? nonInherited : events;
    if (source.length === 0) return { tier: 2, date: null };

    const getEffStart = (evt: PlanCalendarEvent): string =>
      (evt.data_plantio_real || evt.data_plantio || "").slice(0, 10);
    const getEffEnd = (evt: PlanCalendarEvent): string =>
      (evt.data_colheita_real || evt.data_colheita_prevista || "").slice(0, 10);

    // Considera todos os eventos visíveis no período selecionado do Gantt
    const visibleEvts = source.filter((evt) => {
      const s = getEffStart(evt);
      const e = getEffEnd(evt) || s;
      return Boolean(s) && e >= windowStartIso && s <= windowEndIso;
    });

    const hasVisible = visibleEvts.length > 0;
    const pool = hasVisible ? visibleEvts : source;

    const dates = pool
      .map((evt) => (field === "plantio_efetivo" ? getEffStart(evt) : getEffEnd(evt)))
      .filter((d) => Boolean(d));

    if (dates.length === 0) return { tier: 2, date: null };
    dates.sort((a, b) => a.localeCompare(b));
    // Para Data Plantio, sempre usa a menor data do talhão/divisão no período;
    // para Data Colheita, sempre usa a maior data do talhão/divisão no período.
    // A direção ASC/DESC é aplicada sobre essa mesma data em compareSortKeys.
    return {
      tier: hasVisible ? 0 : 1,
      date: field === "plantio_efetivo" ? dates[0]! : dates[dates.length - 1]!,
    };
  };

  const compareSortKeys = (
    a: UnitDateSortKey,
    b: UnitDateSortKey,
    dirFactor: number
  ): number => {
    if (a.tier !== b.tier) return a.tier - b.tier;
    if (!a.date && !b.date) return 0;
    if (!a.date) return 1;
    if (!b.date) return -1;
    return a.date.localeCompare(b.date) * dirFactor;
  };

  // Consolida eventos, janelas livres (incluindo transição entre ciclos do mesmo pivô físico),
  // conflitos e marcador de "Sem planejamento futuro" por unidade canônica
  const timelineByUnit = useMemo(() => {
    const eventsMap = new Map<string, PlanCalendarEvent[]>();
    const freeMap = new Map<string, FreePeriodWindow[]>();
    const conflictMap = new Map<string, PlanningConflict[]>();
    const semFuturoMap = new Map<string, { apos_data: string; ultima_cultura: string }>();
    const eventLanesMap = new Map<string, number>();
    const unitTotalLanesMap = new Map<string, number>();
    const groupedEventIdsMap = new Map<string, string[]>();
    const diasTolerancia = (calendarData as any)?.dias_tolerancia_sobreposicao ?? 5;
    const windowStartIso = formatDateIsoLocal(windowStart);
    const windowEndIso = formatDateIsoLocal(windowEnd);
    const dirFactor = sortDir === "asc" ? 1 : -1;

    // Indexa pivo_fisico_codigo e área dos sub-talhões para garantir o mesmo agrupamento físico de allPlanningUnits
    const ptPhysCodeByKey = new Map<string, string>();
    const ptAreaByKey = new Map<string, number>();
    for (const pt of pivotsTalhao) {
      const ptKey = getCanonicalUnitKey(pt.fazenda, pt.codigo);
      const areaVal = Number(pt.area_ha || pt.area_kml_ha || 0);
      if (areaVal > 0) {
        ptAreaByKey.set(ptKey, areaVal);
      }
      if (pt.pivo_fisico_codigo) {
        ptPhysCodeByKey.set(
          ptKey,
          pt.pivo_fisico_codigo.trim().toUpperCase()
        );
      }
    }

    // Agrupa eventos diretamente por chave canônica (fazenda::codigo) e também por pivô físico pai
    const directEventsByUnit = new Map<string, PlanCalendarEvent[]>();
    const eventsByPhysicalPivot = new Map<string, PlanCalendarEvent[]>();

    for (const evt of calendarData.events || []) {
      const codigo =
        evt.pivo_talhao_codigo ||
        evt.pivo_codigo ||
        evt.talhao_codigo ||
        "Área";
      const unitKey = getCanonicalUnitKey(evt.fazenda_id, codigo);
      const basePivotCode = (
        evt.pivo_fisico_codigo ||
        ptPhysCodeByKey.get(unitKey) ||
        (codigo.includes("-") ? codigo.split("-")[0] : codigo) ||
        ""
      ).trim().toUpperCase();
      const physKey = getCanonicalUnitKey(evt.fazenda_id, basePivotCode);
      if (!directEventsByUnit.has(unitKey)) {
        directEventsByUnit.set(unitKey, []);
      }
      directEventsByUnit.get(unitKey)!.push(evt);

      if (!eventsByPhysicalPivot.has(physKey)) {
        eventsByPhysicalPivot.set(physKey, []);
      }
      eventsByPhysicalPivot.get(physKey)!.push(evt);
    }

    const getStart = (e: PlanCalendarEvent) => e.data_plantio_real || e.data_plantio || "";
    const getEnd = (e: PlanCalendarEvent) =>
      e.data_colheita_real || e.data_colheita_prevista || e.data_plantio_real || e.data_plantio || "";

    for (const unit of planningUnits) {
      const sourceList =
        viewMode === "fisico"
          ? eventsByPhysicalPivot.get(unit.id) || directEventsByUnit.get(unit.id) || []
          : directEventsByUnit.get(unit.id) || [];
      const rawDirect = [...sourceList].sort((a, b) =>
        getStart(a).localeCompare(getStart(b))
      );

      // Agrupa planejamentos sobrepostos da MESMA cultura (ex.: variedades diferentes no mesmo pivô/divisão)
      // em uma única barra/linha no Gantt
      const direct: (PlanCalendarEvent & { _groupedIds?: string[] })[] = [];
      for (const evt of rawDirect) {
        const evtStart = getStart(evt);
        const evtEnd = getEnd(evt);
        const cultureKey = (evt.cultura_id || evt.cultura_nome || "").trim().toUpperCase();
        const evtDivKey = (evt.pivo_talhao_codigo || evt.talhao_codigo || "").trim().toUpperCase();

        const match = direct.find((existing) => {
          if (existing.safra_id !== evt.safra_id) return false;
          if (viewMode === "fisico") {
            const exDivKey = (existing.pivo_talhao_codigo || existing.talhao_codigo || "").trim().toUpperCase();
            if (exDivKey !== evtDivKey) return false;
          }
          const existingCulture = (existing.cultura_id || existing.cultura_nome || "").trim().toUpperCase();
          if (!cultureKey || existingCulture !== cultureKey) return false;
          const exStart = getStart(existing);
          const exEnd = getEnd(existing);
          return evtStart <= exEnd && exStart <= evtEnd;
        });

        if (match) {
          const prevIds = match._groupedIds || [match.id];
          match._groupedIds = [...prevIds, evt.id];
          if (evt.data_plantio && (!match.data_plantio || evt.data_plantio < match.data_plantio)) {
            match.data_plantio = evt.data_plantio;
          }
          if (evt.data_colheita_prevista && (!match.data_colheita_prevista || evt.data_colheita_prevista > match.data_colheita_prevista)) {
            match.data_colheita_prevista = evt.data_colheita_prevista;
          }
          if (evt.data_plantio_real && (!match.data_plantio_real || evt.data_plantio_real < match.data_plantio_real)) {
            match.data_plantio_real = evt.data_plantio_real;
          }
          if (evt.data_colheita_real && (!match.data_colheita_real || evt.data_colheita_real > match.data_colheita_real)) {
            match.data_colheita_real = evt.data_colheita_real;
          }
          match.area_planejada_ha = Number(match.area_planejada_ha || 0) + Number(evt.area_planejada_ha || 0);
          match.variedade_descricao = "";
        } else {
          direct.push({ ...evt, _groupedIds: [evt.id] });
        }
      }

      for (const item of direct) {
        groupedEventIdsMap.set(item.id, item._groupedIds || [item.id]);
      }

      const combinedEvents: PlanCalendarEvent[] = [...direct];

      // Se esta sub-unidade (ex: PIVO 1-C criada só no 2º Ciclo) pertence a um pivô físico
      // que teve ciclo anterior (ex: PIVO 1 no 1º Ciclo), herda a referência de ocupação do ciclo anterior
      // do pivô físico para exibir claramente a janela livre entre o 1º Ciclo e o 2º Ciclo.
      // Nunca exibe isso no pivô físico cheio (PIVO 3), pois ele já é a unidade principal.
      if (
        direct.length > 0 &&
        unit.tipo === "TALHAO" &&
        unit.pivo_fisico_codigo &&
        unit.codigo !== unit.pivo_fisico_codigo
      ) {
        const physKey = getCanonicalUnitKey(unit.fazenda, unit.pivo_fisico_codigo);
        const allPhysEvents = eventsByPhysicalPivot.get(physKey) || [];
        const firstStart = getStart(direct[0]!);

        // Procura eventos no mesmo pivô físico que encerraram antes ou no início do primeiro evento desta sub-unidade
        const precedingPhysEvents = allPhysEvents.filter(
          (pe) => pe.id !== direct[0]!.id && getEnd(pe) <= firstStart
        );
        if (precedingPhysEvents.length > 0) {
          // Pega o evento anterior do pivô físico que terminou mais próximo do início desta sub-unidade
          const latestPreceding = precedingPhysEvents.reduce((best, cur) =>
            getEnd(cur) > getEnd(best) ? cur : best
          );
          const targetCycleName = direct[0]!.ciclo_descricao || "próximo ciclo";

          combinedEvents.unshift({
            ...latestPreceding,
            id: `inherited-${unit.id}-${latestPreceding.id}`,
            cultura_nome: `Surge no ${targetCycleName}`,
            ciclo_descricao: latestPreceding.ciclo_descricao || "Ciclo anterior",
            is_inherited_from_pivo: true,
          });
        }
      }

      combinedEvents.sort((a, b) => getStart(a).localeCompare(getStart(b)));
      eventsMap.set(unit.id, combinedEvents);

      const unitFree: (FreePeriodWindow & { _laneStart?: number; _laneCount?: number; _divisionLabel?: string })[] = [];
      const unitConf: PlanningConflict[] = [];

      // Atribui faixas paralelas (lanes):
      // No modo "Talhão Físico", alinha cada divisão lógica (ex: P1A com P1A, P1B com P1B, P1C com P1C)
      // em blocos próprios de faixas E calcula janelas livres individualmente por divisão!
      if (viewMode === "fisico") {
        const byDivision = new Map<string, PlanCalendarEvent[]>();
        for (const evt of combinedEvents) {
          const divKey = (
            evt.pivo_talhao_codigo ||
            evt.talhao_codigo ||
            unit.codigo ||
            "__GERAL__"
          )
            .trim()
            .toUpperCase();
          const list = byDivision.get(divKey);
          if (list) list.push(evt);
          else byDivision.set(divKey, [evt]);
        }

        const getDivisionArea = (divKey: string, divEvts: PlanCalendarEvent[]): number => {
          const fromCadastro = ptAreaByKey.get(getCanonicalUnitKey(unit.fazenda, divKey));
          if (fromCadastro && fromCadastro > 0) return fromCadastro;
          let maxArea = 0;
          for (const e of divEvts) {
            const a = Number(e.area_planejada_ha || 0);
            if (a > maxArea) maxArea = a;
          }
          return maxArea;
        };

        const divSortKeyCache = new Map<string, UnitDateSortKey>();
        if (sortBy === "plantio_efetivo" || sortBy === "colheita_efetiva") {
          for (const [divKey, divEvts] of byDivision.entries()) {
            divSortKeyCache.set(
              divKey,
              resolveEventsSortKey(divEvts, sortBy, windowStartIso, windowEndIso)
            );
          }
        }

        const sortedDivisions = Array.from(byDivision.entries()).sort(([a, evtsA], [b, evtsB]) => {
          const tieBreak = () =>
            a.localeCompare(b, "pt-BR", { numeric: true, sensitivity: "base" });

          if (sortBy === "nome") {
            return tieBreak() * dirFactor;
          }

          if (sortBy === "area") {
            const areaA = getDivisionArea(a, evtsA);
            const areaB = getDivisionArea(b, evtsB);
            if (areaA === 0 && areaB === 0) return tieBreak();
            if (areaA === 0) return 1;
            if (areaB === 0) return -1;
            if (areaA !== areaB) return (areaA - areaB) * dirFactor;
            return tieBreak();
          }

          const keyA = divSortKeyCache.get(a) ?? { tier: 2, date: null };
          const keyB = divSortKeyCache.get(b) ?? { tier: 2, date: null };
          const cmp = compareSortKeys(keyA, keyB, dirFactor);
          if (cmp !== 0) return cmp;
          return tieBreak();
        });

        const isEventVisibleInWindow = (evt: PlanCalendarEvent): boolean => {
          const sStr = (evt.data_plantio_real || evt.data_plantio || "").slice(0, 10);
          if (!sStr) return false;
          const sDate = new Date(sStr + "T00:00:00");
          if (isNaN(sDate.getTime())) return false;
          const eStr = (evt.data_colheita_real || evt.data_colheita_prevista || sStr).slice(0, 10);
          const parsedE = eStr ? new Date(eStr + "T00:00:00") : sDate;
          const eDate = isNaN(parsedE.getTime()) ? sDate : parsedE;
          return eDate >= windowStart && sDate <= windowEnd;
        };

        let laneOffset = 0;
        for (const [divKey, divEvents] of sortedDivisions) {
          // Aloca faixas visuais apenas para planejamentos visíveis no período filtrado
          // (evita que sobreposições ou divisões de anos anteriores reservem linhas vazias)
          const visibleDivEvents = divEvents.filter(isEventVisibleInWindow);
          if (visibleDivEvents.length === 0) {
            continue;
          }

          const divLaneEnds: Date[] = [];
          const localLaneByEvent = new Map<string, number>();
          for (const evt of visibleDivEvents) {
            const sDate = new Date(getStart(evt) + "T00:00:00");
            const rawEnd = new Date(getEnd(evt) + "T00:00:00");
            const eDate = isNaN(rawEnd.getTime()) ? sDate : rawEnd;

            let assigned = -1;
            for (let l = 0; l < divLaneEnds.length; l++) {
              const allowedReentry = new Date(
                divLaneEnds[l]!.getTime() - diasTolerancia * 24 * 60 * 60 * 1000
              );
              if (allowedReentry <= sDate) {
                assigned = l;
                divLaneEnds[l] = eDate;
                break;
              }
            }
            if (assigned === -1) {
              assigned = divLaneEnds.length;
              divLaneEnds.push(eDate);
            }
            localLaneByEvent.set(evt.id, assigned);
          }

          const divLanes = Math.max(1, divLaneEnds.length);

          // Se a divisão possui múltiplas faixas paralelas e a ordenação é por data, ordena também as sub-faixas
          const laneRemap = new Map<number, number>();
          if (divLanes > 1 && (sortBy === "plantio_efetivo" || sortBy === "colheita_efetiva")) {
            const eventsByLocalLane: PlanCalendarEvent[][] = Array.from({ length: divLanes }, () => []);
            for (const evt of visibleDivEvents) {
              const l = localLaneByEvent.get(evt.id) ?? 0;
              eventsByLocalLane[l]?.push(evt);
            }
            const laneIndices = Array.from({ length: divLanes }, (_, idx) => idx);
            const laneKeys = laneIndices.map((idx) =>
              resolveEventsSortKey(eventsByLocalLane[idx] || [], sortBy, windowStartIso, windowEndIso)
            );
            laneIndices.sort((ia, ib) => {
              const cmp = compareSortKeys(laneKeys[ia]!, laneKeys[ib]!, dirFactor);
              return cmp !== 0 ? cmp : ia - ib;
            });
            laneIndices.forEach((oldIdx, newIdx) => laneRemap.set(oldIdx, newIdx));
          }

          for (const evt of visibleDivEvents) {
            const oldLocal = localLaneByEvent.get(evt.id) ?? 0;
            const finalLocal = laneRemap.has(oldLocal) ? laneRemap.get(oldLocal)! : oldLocal;
            eventLanesMap.set(evt.id, laneOffset + finalLocal);
          }

          // Sweep-line de janelas livres específico desta divisão (ex: P1B livre entre Algodão e Milho Doce)
          if (divEvents.length > 1) {
            let maxEndEvt = divEvents[0]!;
            let maxEndStr = getEnd(maxEndEvt);
            for (let i = 1; i < divEvents.length; i++) {
              const eProx = divEvents[i]!;
              const iniProx = getStart(eProx);
              const fimProx = getEnd(eProx);
              const dMaxFim = new Date(maxEndStr + "T00:00:00");
              const dIniProx = new Date(iniProx + "T00:00:00");
              const gapDays = Math.round((dIniProx.getTime() - dMaxFim.getTime()) / (1000 * 60 * 60 * 24));
              if (gapDays >= 5) {
                unitFree.push({
                  id: `fp-${unit.id}-${divKey}-${maxEndEvt.id}-${eProx.id}`,
                  start: maxEndStr,
                  end: iniProx,
                  dias_livres: gapDays,
                  label: `LIVRE (${gapDays} dias)`,
                  tipo: "LIVRE",
                  cultura_anterior: maxEndEvt.cultura_nome,
                  cultura_proxima: eProx.cultura_nome,
                  plano_anterior_id: maxEndEvt.id,
                  plano_proximo_id: eProx.id,
                  _laneStart: laneOffset,
                  _laneCount: divLanes,
                  ...(divKey !== "__GERAL__" ? { _divisionLabel: divKey } : {}),
                });
              }
              if (fimProx > maxEndStr) {
                maxEndStr = fimProx;
                maxEndEvt = eProx;
              }
            }
          }

          laneOffset += divLanes;
        }
        unitTotalLanesMap.set(unit.id, Math.max(1, laneOffset));
      } else {
        const isEventVisibleInWindow = (evt: PlanCalendarEvent): boolean => {
          const sStr = (evt.data_plantio_real || evt.data_plantio || "").slice(0, 10);
          if (!sStr) return false;
          const sDate = new Date(sStr + "T00:00:00");
          if (isNaN(sDate.getTime())) return false;
          const eStr = (evt.data_colheita_real || evt.data_colheita_prevista || sStr).slice(0, 10);
          const parsedE = eStr ? new Date(eStr + "T00:00:00") : sDate;
          const eDate = isNaN(parsedE.getTime()) ? sDate : parsedE;
          return eDate >= windowStart && sDate <= windowEnd;
        };

        const visibleCombinedEvents = combinedEvents.filter(isEventVisibleInWindow);
        const laneEndDates: Date[] = [];
        const localLaneByEvent = new Map<string, number>();
        for (const evt of visibleCombinedEvents) {
          const sDate = new Date(getStart(evt) + "T00:00:00");
          const rawEnd = new Date(getEnd(evt) + "T00:00:00");
          const eDate = isNaN(rawEnd.getTime()) ? sDate : rawEnd;

          let assigned = -1;
          for (let l = 0; l < laneEndDates.length; l++) {
            // Permite que culturas consecutivas com sobreposição de transição (<= diasTolerancia) fiquem na mesma faixa
            const allowedReentry = new Date(laneEndDates[l]!.getTime() - (diasTolerancia * 24 * 60 * 60 * 1000));
            if (allowedReentry <= sDate) {
              assigned = l;
              laneEndDates[l] = eDate;
              break;
            }
          }
          if (assigned === -1) {
            assigned = laneEndDates.length;
            laneEndDates.push(eDate);
          }
          localLaneByEvent.set(evt.id, assigned);
        }

        const totalLogicalLanes = Math.max(1, laneEndDates.length);
        const laneRemap = new Map<number, number>();
        if (totalLogicalLanes > 1 && (sortBy === "plantio_efetivo" || sortBy === "colheita_efetiva")) {
          const eventsByLocalLane: PlanCalendarEvent[][] = Array.from({ length: totalLogicalLanes }, () => []);
          for (const evt of visibleCombinedEvents) {
            const l = localLaneByEvent.get(evt.id) ?? 0;
            eventsByLocalLane[l]?.push(evt);
          }
          const laneIndices = Array.from({ length: totalLogicalLanes }, (_, idx) => idx);
          const laneKeys = laneIndices.map((idx) =>
            resolveEventsSortKey(eventsByLocalLane[idx] || [], sortBy, windowStartIso, windowEndIso)
          );
          laneIndices.sort((ia, ib) => {
            const cmp = compareSortKeys(laneKeys[ia]!, laneKeys[ib]!, dirFactor);
            return cmp !== 0 ? cmp : ia - ib;
          });
          laneIndices.forEach((oldIdx, newIdx) => laneRemap.set(oldIdx, newIdx));
        }
        for (const evt of visibleCombinedEvents) {
          const oldLocal = localLaneByEvent.get(evt.id) ?? 0;
          eventLanesMap.set(evt.id, laneRemap.has(oldLocal) ? laneRemap.get(oldLocal)! : oldLocal);
        }
        unitTotalLanesMap.set(unit.id, totalLogicalLanes);

        // Sweep-line (interval merge) para modo Talhão Lógico
        if (visibleCombinedEvents.length > 0 && combinedEvents.length > 1) {
          let maxEndEvt = combinedEvents[0]!;
          let maxEndStr = getEnd(maxEndEvt);

          for (let i = 1; i < combinedEvents.length; i++) {
            const eProx = combinedEvents[i]!;
            const iniProx = getStart(eProx);
            const fimProx = getEnd(eProx);

            const dMaxFim = new Date(maxEndStr + "T00:00:00");
            const dIniProx = new Date(iniProx + "T00:00:00");
            const gapDays = Math.round((dIniProx.getTime() - dMaxFim.getTime()) / (1000 * 60 * 60 * 24));

            if (gapDays >= 5) {
              unitFree.push({
                id: `fp-${unit.id}-${maxEndEvt.id}-${eProx.id}`,
                start: maxEndStr,
                end: iniProx,
                dias_livres: gapDays,
                label: `LIVRE (${gapDays} dias)`,
                tipo: "LIVRE",
                cultura_anterior: maxEndEvt.cultura_nome,
                cultura_proxima: eProx.cultura_nome,
                plano_anterior_id: maxEndEvt.id,
                plano_proximo_id: eProx.id,
              });
            }

            if (fimProx > maxEndStr) {
              maxEndStr = fimProx;
              maxEndEvt = eProx;
            }
          }
        }
      }

      for (let i = 0; i < combinedEvents.length - 1; i++) {
        const eAnt = combinedEvents[i]!;
        const eProx = combinedEvents[i + 1]!;
        const fimAnt = getEnd(eAnt);
        const iniProx = getStart(eProx);
        const dFim = new Date(fimAnt + "T00:00:00");
        const dIni = new Date(iniProx + "T00:00:00");
        const deltaDays = Math.round((dIni.getTime() - dFim.getTime()) / (1000 * 60 * 60 * 24));

        if (deltaDays < 0 && !eAnt.is_inherited_from_pivo && !eProx.is_inherited_from_pivo) {
          const diasSobreposicao = Math.abs(deltaDays);
          const isAutorizado = Boolean(eAnt.permite_sobreposicao || eProx.permite_sobreposicao);
          // Só acusa conflito se a sobreposição for superior à tolerância do sistema E não for autorizado
          if (diasSobreposicao > diasTolerancia && !isAutorizado) {
            unitConf.push({
              id: `conf-${unit.id}-${eAnt.id}-${eProx.id}`,
              start: iniProx,
              end: fimAnt,
              dias_sobreposicao: diasSobreposicao,
              label: `CONFLITO (${diasSobreposicao} dias)`,
              tipo: "CONFLITO",
              cultura_anterior: eAnt.cultura_nome,
              cultura_proxima: eProx.cultura_nome,
              plano_anterior_id: eAnt.id,
              plano_proximo_id: eProx.id,
              mensagem: `Sobreposição de ${diasSobreposicao} dias entre ${eAnt.cultura_nome} e ${eProx.cultura_nome} (tolerância: ${diasTolerancia}d)`,
            });
          }
        }
      }

      freeMap.set(unit.id, unitFree);
      conflictMap.set(unit.id, unitConf);

      if (combinedEvents.length > 0) {
        const ultimo = combinedEvents[combinedEvents.length - 1]!;
        const fimUltimo = getEnd(ultimo);

        // Verifica se há ciclo posterior no pivô físico pai
        let hasSubsequentInPhysicalPivot = false;
        if (unit.pivo_fisico_codigo) {
          const physKey = getCanonicalUnitKey(unit.fazenda, unit.pivo_fisico_codigo);
          const allPhysEvents = eventsByPhysicalPivot.get(physKey) || [];
          hasSubsequentInPhysicalPivot = allPhysEvents.some(
            (pe) => pe.id !== ultimo.id && getStart(pe) >= fimUltimo
          );
        }

        if (!hasSubsequentInPhysicalPivot) {
          semFuturoMap.set(unit.id, {
            apos_data: fimUltimo,
            ultima_cultura: ultimo.cultura_nome,
          });
        }
      }
    }

    return { eventsMap, freeMap, conflictMap, semFuturoMap, eventLanesMap, unitTotalLanesMap, groupedEventIdsMap };
  }, [
    calendarData.events,
    (calendarData as any)?.dias_tolerancia_sobreposicao,
    planningUnits,
    pivotsTalhao,
    viewMode,
    sortBy,
    sortDir,
    effectiveRefDate,
    windowStart,
    windowEnd,
  ]);

  const farmNameById = useMemo(() => {
    const m = new Map<string, string>();
    for (const f of farms) {
      m.set(String(f.id), f.nome);
    }
    return m;
  }, [farms]);

  const distinctFarmsCount = useMemo(() => {
    const ids = new Set(planningUnits.map((u) => u.fazenda || "sem_fazenda"));
    return ids.size;
  }, [planningUnits]);

  // Agrupamento das unidades por filial/fazenda (opcional) com ordenação configurável (ASC/DESC)
  const unitsByFarm = useMemo(() => {
    const windowStartIso = formatDateIsoLocal(windowStart);
    const windowEndIso = formatDateIsoLocal(windowEnd);
    const dirFactor = sortDir === "asc" ? 1 : -1;

    let groups: { farm: Farm | null; units: typeof planningUnits }[];

    if (groupByUnit) {
      const map = new Map<string, { farm: Farm | null; units: typeof planningUnits }>();

      for (const unit of planningUnits) {
        const farmId = unit.fazenda || "sem_fazenda";
        if (!map.has(farmId)) {
          const farmObj = farms.find((f) => f.id === farmId) || null;
          map.set(farmId, { farm: farmObj, units: [] });
        }
        map.get(farmId)!.units.push(unit);
      }

      groups = Array.from(map.values()).sort((a, b) => {
        const nameA = a.farm?.nome || "ZZZ";
        const nameB = b.farm?.nome || "ZZZ";
        return nameA.localeCompare(nameB, "pt-BR", { numeric: true, sensitivity: "base" });
      });
    } else {
      groups = planningUnits.length > 0 ? [{ farm: null, units: [...planningUnits] }] : [];
    }

    for (const group of groups) {
      const dateKeyCache = new Map<string, UnitDateSortKey>();
      if (sortBy === "plantio_efetivo" || sortBy === "colheita_efetiva") {
        for (const u of group.units) {
          const evts = timelineByUnit.eventsMap.get(u.id) || [];
          dateKeyCache.set(
            u.id,
            resolveEventsSortKey(evts, sortBy, windowStartIso, windowEndIso)
          );
        }
      }

      group.units.sort((a, b) => {
        const tieBreak = () => {
          const cmpCode = a.codigo.localeCompare(b.codigo, "pt-BR", { numeric: true, sensitivity: "base" });
          if (cmpCode !== 0) return cmpCode;
          const fA = a.fazenda_nome || farmNameById.get(String(a.fazenda || "")) || "";
          const fB = b.fazenda_nome || farmNameById.get(String(b.fazenda || "")) || "";
          return fA.localeCompare(fB, "pt-BR", { numeric: true, sensitivity: "base" });
        };

        if (sortBy === "nome") {
          return tieBreak() * dirFactor;
        }

        if (sortBy === "area") {
          const areaA = Number(a.area_ha || 0);
          const areaB = Number(b.area_ha || 0);
          if (areaA === 0 && areaB === 0) return tieBreak();
          if (areaA === 0) return 1;
          if (areaB === 0) return -1;
          if (areaA !== areaB) return (areaA - areaB) * dirFactor;
          return tieBreak();
        }

        const keyA = dateKeyCache.get(a.id) ?? { tier: 2, date: null };
        const keyB = dateKeyCache.get(b.id) ?? { tier: 2, date: null };
        const cmp = compareSortKeys(keyA, keyB, dirFactor);
        if (cmp !== 0) return cmp;
        return tieBreak();
      });
    }

    return groups;
  }, [planningUnits, farms, farmNameById, groupByUnit, timelineByUnit.eventsMap, sortBy, sortDir, effectiveRefDate, windowStart, windowEnd]);

  // Mapa rápido para resolver o código curto do talhão lógico (ex: P1A, P6B) a partir do evento
  const logicalDivisionNameLookup = useMemo(() => {
    const byId = new Map<string, string>();
    const byKey = new Map<string, string>();
    for (const pt of pivotsTalhao) {
      const displayName = (pt.codigo || pt.nome || "").trim();
      if (!displayName) continue;
      if (pt.id) byId.set(String(pt.id), displayName);
      if (pt.fazenda && pt.codigo) {
        byKey.set(getCanonicalUnitKey(pt.fazenda, pt.codigo), displayName);
      }
    }
    return { byId, byKey };
  }, [pivotsTalhao]);

  const getLogicalDivisionLabel = (evt: PlanCalendarEvent): string => {
    if (evt.pivo_talhao_id) {
      const byId = logicalDivisionNameLookup.byId.get(String(evt.pivo_talhao_id));
      if (byId) return byId;
    }
    const rawCode = (evt.pivo_talhao_codigo || evt.talhao_codigo || "").trim();
    if (evt.fazenda_id && rawCode) {
      const byKey = logicalDivisionNameLookup.byKey.get(
        getCanonicalUnitKey(evt.fazenda_id, rawCode)
      );
      if (byKey) return byKey;
    }
    return rawCode;
  };

  // Utilitário para posicionamento percentual no Gantt
  const calculateBarPosition = (
    startDateStr: string | null | undefined,
    endDateStr: string | null | undefined,
    minWidthPercent = 0.5
  ) => {
    if (!startDateStr) return null;
    const start = new Date(startDateStr.slice(0, 10) + "T00:00:00");
    if (isNaN(start.getTime())) return null;

    const parsedEnd = endDateStr ? new Date(endDateStr.slice(0, 10) + "T00:00:00") : null;
    const hasValidEnd = Boolean(parsedEnd && !isNaN(parsedEnd.getTime()));
    const end = hasValidEnd ? parsedEnd! : start;

    if (end < windowStart || start > windowEnd) {
      return null;
    }

    const effectiveStart = start < windowStart ? windowStart : start;
    const effectiveEnd = end > windowEnd ? windowEnd : end;

    const daysFromStart = Math.max(
      0,
      Math.round((effectiveStart.getTime() - windowStart.getTime()) / (1000 * 60 * 60 * 24))
    );
    const durationDays = hasValidEnd
      ? Math.max(
          1,
          Math.round((effectiveEnd.getTime() - effectiveStart.getTime()) / (1000 * 60 * 60 * 24))
        )
      : Math.max(15, Math.round(totalWindowDays * 0.04));

    const leftPercent = (daysFromStart / totalWindowDays) * 100;
    const widthPercent = (durationDays / totalWindowDays) * 100;
    const computedActualDays = hasValidEnd
      ? Math.max(0, Math.round((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)))
      : null;

    return {
      left: `${Math.max(0, leftPercent)}%`,
      width: `${Math.max(minWidthPercent, Math.min(100 - leftPercent, widthPercent))}%`,
      leftPercent,
      widthPercent,
      actualDays: computedActualDays,
      hasValidEnd,
    };
  };

  const handleOpenPlanDetail = async (planId: string) => {
    if (planId.startsWith("inherited-")) return;
    try {
      const groupedIds = timelineByUnit.groupedEventIdsMap?.get(planId) || [planId];
      const plans = await Promise.all(groupedIds.map((id) => api.getPlan(id)));
      if (plans.length > 0 && plans[0]) {
        setSelectedPlanForDetail(plans[0]);
        setSelectedRelatedPlans(plans);
        setDetailModalOpen(true);
      }
    } catch {
      // Ignora erro de rede
    }
  };

  return (
    <div className="space-y-4 w-full">
      {/* Wrapper de Tela Cheia do Gantt (inclui a barra de filtros + o quadro do Gantt) */}
      <div
        className={
          isFullscreen
            ? "fixed inset-0 !m-0 h-dvh w-screen z-[48] bg-background flex flex-col gap-3 p-3 overflow-hidden"
            : "contents"
        }
      >
        {/* Barra de Controles e Filtros do Gantt (sticky acompanha rolagem sobre Gantt e Mapa no Cockpit) */}
        <div
          className={`relative rounded-xl border border-border bg-card p-4 shadow-sm space-y-3 shrink-0 ${stickyFilterBar && !isFullscreen
              ? "sticky top-16 z-[45] bg-card/95 backdrop-blur-md shadow-md"
              : ""
            }`}
        >
          <IndeterminateProgressBar
            active={loading}
            className="absolute top-0 inset-x-0 rounded-t-xl"
          />
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="grid size-9 place-items-center rounded-lg bg-primary/10 text-primary">
                <CalendarDays className="size-4" />
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="text-sm font-bold text-foreground">
                    Planejamento dos Talhões
                  </h3>
                  {loading && (
                    <Badge
                      variant="outline"
                      className="text-[11px] gap-1.5 py-0.5 px-2 bg-primary/10 text-primary border-primary/30 font-semibold"
                    >
                      <RefreshCw className="size-3 animate-spin text-primary" />
                      Atualizando...
                    </Badge>
                  )}
                </div>
                <p className="text-xs text-muted-foreground">
                  Cronograma operacional consolidado por talhão, janelas livres entre ciclos e períodos sem planejamento futuro
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
              {/* Alternador de Cores: Cultura vs Parceiro (vale para Gantt e Mapa) */}
              <div className="flex items-center rounded-lg border border-border bg-muted/30 p-0.5">
                <button
                  type="button"
                  onClick={() => setColorMode("cultura")}
                  className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold transition-all cursor-pointer whitespace-nowrap ${colorMode === "cultura"
                      ? "bg-card text-foreground shadow-sm"
                      : "text-muted-foreground hover:text-foreground"
                    }`}
                  title="Exibir cores por Cultura no Gantt e no Mapa"
                >
                  <Sprout className="size-3 text-emerald-500" />
                  <span>Cultura</span>
                </button>
                <button
                  type="button"
                  onClick={() => setColorMode("parceiro")}
                  className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold transition-all cursor-pointer whitespace-nowrap ${colorMode === "parceiro"
                      ? "bg-card text-foreground shadow-sm"
                      : "text-muted-foreground hover:text-foreground"
                    }`}
                  title="Exibir cores por Parceiro no Gantt e no Mapa"
                >
                  <Handshake className="size-3 text-blue-500" />
                  <span>Parceiro</span>
                </button>
              </div>

              {/* Alternador de Visualização: Talhão Lógico vs Talhão Físico */}
              <div className="flex items-center rounded-lg border border-border bg-muted/30 p-0.5">
                <button
                  type="button"
                  onClick={() => {
                    setViewMode("logico");
                    setSelectedUnits([]);
                  }}
                  className={`rounded-md px-2 py-1 text-[11px] font-semibold transition-all cursor-pointer whitespace-nowrap ${viewMode === "logico"
                      ? "bg-card text-foreground shadow-sm"
                      : "text-muted-foreground hover:text-foreground"
                    }`}
                  title="Exibir cada subdivisão (talhão lógico) em sua própria linha"
                >
                  Talhão Lógico
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setViewMode("fisico");
                    setSelectedUnits([]);
                  }}
                  className={`rounded-md px-2 py-1 text-[11px] font-semibold transition-all cursor-pointer whitespace-nowrap ${viewMode === "fisico"
                      ? "bg-card text-foreground shadow-sm"
                      : "text-muted-foreground hover:text-foreground"
                    }`}
                  title="Agrupar todas as subdivisões na linha do talhão físico"
                >
                  Talhão Físico
                </button>
              </div>

              {/* Seletor de Horizonte de Meses */}
              <div className="flex items-center rounded-lg border border-border bg-muted/30 p-0.5">
                {([3, 6, 12, 24] as const).map((m) => (
                  <button
                    key={m}
                    onClick={() => setHorizonMonths(m)}
                    className={`rounded-md px-2 py-1 text-[11px] font-semibold transition-all whitespace-nowrap cursor-pointer ${horizonMonths === m
                        ? "bg-card text-foreground shadow-sm"
                        : "text-muted-foreground hover:text-foreground"
                      }`}
                  >
                    {m}m
                  </button>
                ))}
              </div>

              {/* Navegação Temporal: Mover no Tempo (Mês a Mês ou Data Direta) */}
              <div className="flex items-center rounded-lg border border-border bg-background p-0.5 shadow-2xs">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => handleShiftMonth(-1)}
                  className="h-7 px-2 text-xs font-semibold gap-1 text-muted-foreground hover:text-foreground cursor-pointer"
                  title="Voltar 1 mês na data de referência"
                >
                  <ChevronLeft className="size-3.5" />
                  <span className="hidden sm:inline">-1 Mês</span>
                </Button>

                <div className="flex items-center gap-1.5 px-2 border-x border-border/60">
                  <History className={`size-3.5 ${isFutureDate ? "text-amber-500" : "text-primary"} shrink-0`} />
                  <input
                    type="text"
                    value={manualDateText}
                    onChange={(e) => handleManualDateChange(e.target.value)}
                    onBlur={handleManualDateBlur}
                    onKeyDown={handleManualDateKeyDown}
                    placeholder="DD/MM/AAAA"
                    maxLength={10}
                    className="w-[84px] h-6 bg-transparent text-[11px] font-bold text-foreground focus:outline-none focus:bg-muted/30 focus:ring-1 focus:ring-primary/40 rounded px-1 font-mono tracking-tight"
                    title="Data de Referência - Digite manualmente (DD/MM/AAAA) ou use o calendário"
                  />
                  <button
                    type="button"
                    onClick={() => datePickerRef.current?.showPicker?.() || datePickerRef.current?.click()}
                    className="p-0.5 text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                    title="Abrir seletor de calendário"
                  >
                    <Calendar className="size-3.5" />
                  </button>
                  <input
                    ref={datePickerRef}
                    type="date"
                    value={effectiveRefDate}
                    onChange={(e) => {
                      if (e.target.value) {
                        handleUpdateReferenceDate(e.target.value);
                        const target = new Date(e.target.value + "T00:00:00");
                        if (!isNaN(target.getTime()) && (target < windowStart || target >= windowEnd)) {
                          setViewDate(new Date(target.getFullYear(), target.getMonth(), 1));
                        }
                      }
                    }}
                    className="sr-only"
                    tabIndex={-1}
                    aria-hidden="true"
                  />
                </div>

                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => handleShiftMonth(1)}
                  className="h-7 px-2 text-xs font-semibold gap-1 text-muted-foreground hover:text-foreground cursor-pointer"
                  title="Avançar 1 mês na data de referência"
                >
                  <span className="hidden sm:inline">+1 Mês</span>
                  <ChevronRight className="size-3.5" />
                </Button>

                <Button
                  variant="ghost"
                  size="sm"
                  onClick={handleToday}
                  className={`h-7 px-2 text-xs font-semibold ml-0.5 cursor-pointer ${!isTimeTravelActive
                      ? "bg-primary/10 text-primary"
                      : "text-muted-foreground hover:text-foreground"
                    }`}
                  title="Redefinir para data de Hoje"
                >
                  Hoje
                </Button>
              </div>

              {/* Navegação da Janela do Horizonte */}
              <div className="flex items-center rounded-lg border border-border bg-background p-0.5 shadow-2xs">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={handlePrev}
                  className="h-7 w-7 p-0 cursor-pointer text-muted-foreground hover:text-foreground"
                  title="Mover janela de visualização para trás"
                >
                  <ChevronLeft className="size-3.5" />
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={handleNext}
                  className="h-7 w-7 p-0 cursor-pointer text-muted-foreground hover:text-foreground"
                  title="Mover janela de visualização para frente"
                >
                  <ChevronRight className="size-3.5" />
                </Button>
              </div>

              {/* Atualizar */}
              {showRefreshButton && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    fetchCalendar(true);
                    loadCatalogsAndBaseEvents();
                  }}
                  disabled={loading}
                  className="h-8 gap-1.5 text-xs"
                  title="Recarregar dados"
                >
                  <RefreshCw className={`size-3.5 ${loading ? "animate-spin" : ""}`} />
                </Button>
              )}

              {/* Novo Planejamento */}
              {showNewPlanButton && (
                <Button
                  size="sm"
                  onClick={() => {
                    if (onNewPlanClick) {
                      onNewPlanClick();
                    } else {
                      setPlanToEdit(null);
                      setFormModalOpen(true);
                    }
                  }}
                  className="h-8 gap-1.5 text-xs font-semibold"
                >
                  <Plus className="size-3.5" />
                  Novo Planejamento
                </Button>
              )}
            </div>
          </div>

          {/* Linha de Filtros (exibindo apenas opções que possuem planejamento) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7 gap-2.5 pt-1 border-t border-border/60 items-center">
            <SearchableFilterSelect
              label="Fazendas"
              allLabel={showUnplanned ? "Todas as Fazendas" : "Todas as Fazendas com Planejamento"}
              searchPlaceholder="Pesquisar fazenda por nome..."
              icon={<Building2 className="size-3.5 text-muted-foreground" />}
              options={farmOptions}
              selectedIds={selectedFarms}
              onChange={setSelectedFarms}
            />

            <HierarchicalFieldFilterSelect
              allLabel="Todos os Talhões"
              searchPlaceholder="Pesquisar talhão físico ou divisão..."
              groups={hierarchicalUnitGroups}
              selectedIds={selectedUnits}
              onChange={setSelectedUnits}
            />

            <IrrigationFilterSelect
              selectedKeys={selectedIrrigations}
              onChange={setSelectedIrrigations}
              counts={irrigationCounts}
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

            <button
              type="button"
              onClick={() => setShowUnplanned((prev) => !prev)}
              className={`flex h-9 w-full items-center justify-between gap-2 rounded-md border px-3 text-xs font-medium transition-colors cursor-pointer ${showUnplanned
                  ? "border-primary/60 bg-primary/10 text-primary shadow-2xs"
                  : "border-input bg-background text-muted-foreground hover:bg-muted/50 hover:text-foreground"
                }`}
              title="Exibir também talhões sem planejamento nos meses visualizados"
            >
              <span className="flex items-center gap-1.5 truncate">
                {showUnplanned ? <Eye className="size-3.5 shrink-0" /> : <EyeOff className="size-3.5 shrink-0" />}
                <span className="truncate">Mostrar sem planejamento</span>
              </span>
              <span
                className={`inline-flex h-4 w-7 shrink-0 items-center rounded-full p-0.5 transition-colors ${showUnplanned ? "bg-primary justify-end" : "bg-muted-foreground/30 justify-start"
                  }`}
              >
                <span className="size-3 rounded-full bg-white shadow-xs" />
              </span>
            </button>

            <button
              type="button"
              onClick={() => setGroupByUnit((prev) => !prev)}
              className={`flex h-9 w-full items-center justify-between gap-2 rounded-md border px-3 text-xs font-medium transition-colors cursor-pointer ${groupByUnit
                  ? "border-primary/60 bg-primary/10 text-primary shadow-2xs"
                  : "border-input bg-background text-muted-foreground hover:bg-muted/50 hover:text-foreground"
                }`}
              title="Agrupar talhões por Fazenda (desmarque para listar todos os talhões sem agrupamento)"
            >
              <span className="flex items-center gap-1.5 truncate">
                <Building2 className="size-3.5 shrink-0" />
                <span className="truncate">Agrupar por Fazenda</span>
              </span>
              <span
                className={`inline-flex h-4 w-7 shrink-0 items-center rounded-full p-0.5 transition-colors ${groupByUnit ? "bg-primary justify-end" : "bg-muted-foreground/30 justify-start"
                  }`}
              >
                <span className="size-3 rounded-full bg-white shadow-xs" />
              </span>
            </button>
          </div>
        </div>

        {/* Container Principal do Gantt com Rolagem Vertical/Horizontal e Cabeçalho Fixo */}
        <TooltipProvider delayDuration={120}>
          <div
            className={
              isFullscreen
                ? "relative flex-1 min-h-0 flex flex-col rounded-xl border border-border bg-card shadow-sm overflow-hidden"
                : "relative z-0 isolate rounded-xl border border-border bg-card shadow-sm"
            }
            aria-busy={loading}
          >
            {loading && planningUnits.length > 0 && (
              <div className="absolute inset-0 z-40 pointer-events-none rounded-xl bg-background/35 backdrop-blur-[1px]">
                <IndeterminateProgressBar active className="rounded-t-xl sticky top-0" />
                <div className="sticky top-28 flex justify-center pt-6 px-4">
                  <div className="inline-flex items-center gap-2.5 rounded-full border border-primary/30 bg-card/95 backdrop-blur-md px-4 py-2 text-xs font-semibold text-foreground shadow-lg ring-1 ring-primary/10">
                    <RefreshCw className="size-3.5 animate-spin text-primary shrink-0" />
                    <span>Atualizando cronograma...</span>
                  </div>
                </div>
              </div>
            )}
            {loading && planningUnits.length === 0 ? (
              <div className="py-24 text-center text-xs text-muted-foreground flex flex-col items-center gap-2">
                <RefreshCw className="size-5 animate-spin text-primary" />
                <span>Carregando cronograma de planejamento...</span>
              </div>
            ) : planningUnits.length === 0 ? (
              <div className="py-24 text-center text-xs text-muted-foreground space-y-2">
                <p className="font-semibold text-foreground text-sm">Nenhuma fazenda ou talhão com planejamento encontrado.</p>
                <p>Cadastre planos de plantio nos talhões ou ajuste os filtros selecionados.</p>
              </div>
            ) : (
              <>
                <div
                  className={`flex flex-wrap items-center justify-between gap-2 px-3.5 py-1.5 border-b border-border/60 bg-muted/20 text-[11px] text-muted-foreground ${isFullscreen ? "" : "rounded-t-xl"
                    }`}
                >
                  <div className="flex items-center gap-3.5">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="size-2 rounded-full bg-emerald-500 shrink-0" />
                      <span className="font-medium text-foreground/85">Talhão Físico</span>
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="size-2 rounded-full bg-sky-500 shrink-0" />
                      <span className="font-medium text-foreground/85">Talhão (Subdivisão)</span>
                    </span>
                  </div>
                  <div className="flex items-center gap-2 flex-wrap">
                    {/* Controle de Ordenação (mantém agrupamento por filial) */}
                    <div className="flex items-center gap-1.5">
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-muted-foreground">
                        <ArrowUpDown className="size-3" />
                        <span className="hidden sm:inline">Ordenar:</span>
                      </span>
                      <Select
                        value={sortBy}
                        onValueChange={(val) =>
                          setSortBy(val as "nome" | "area" | "plantio_efetivo" | "colheita_efetiva")
                        }
                      >
                        <SelectTrigger
                          className="h-7 w-auto min-w-[160px] bg-background text-[11px] font-semibold text-foreground px-2.5 py-0 gap-1.5 shadow-2xs cursor-pointer"
                          title={groupByUnit ? "Ordenar talhões dentro de cada fazenda" : "Ordenar todos os talhões"}
                        >
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent align="end" className="text-xs">
                          <SelectItem value="nome" className="text-xs cursor-pointer">
                            Nome do Talhão
                          </SelectItem>
                          <SelectItem value="area" className="text-xs cursor-pointer">
                            Tamanho do Talhão (ha)
                          </SelectItem>
                          <SelectItem value="plantio_efetivo" className="text-xs cursor-pointer">
                            Data Plantio
                          </SelectItem>
                          <SelectItem value="colheita_efetiva" className="text-xs cursor-pointer">
                            Data Colheita
                          </SelectItem>
                        </SelectContent>
                      </Select>
                      <button
                        type="button"
                        onClick={() => setSortDir((prev) => (prev === "asc" ? "desc" : "asc"))}
                        className="inline-flex h-7 items-center gap-1 rounded-md border border-primary/35 bg-primary/10 px-2 text-[11px] font-bold text-primary hover:bg-primary/15 transition-colors cursor-pointer shrink-0"
                        title={
                          sortDir === "asc"
                            ? "Ordem Crescente (ASC) — clique para inverter para Decrescente"
                            : "Ordem Decrescente (DESC) — clique para inverter para Crescente"
                        }
                      >
                        {sortDir === "asc" ? (
                          <>
                            <ArrowUp className="size-3" />
                            <span>ASC</span>
                          </>
                        ) : (
                          <>
                            <ArrowDown className="size-3" />
                            <span>DESC</span>
                          </>
                        )}
                      </button>
                    </div>

                    <span className="hidden md:inline text-border">|</span>

                    <span className="font-semibold text-foreground">
                      {distinctFarmsCount} {distinctFarmsCount === 1 ? "fazenda" : "fazendas"}
                    </span>
                    <span>·</span>
                    <span className="font-semibold text-foreground">
                      {planningUnits.length} {planningUnits.length === 1 ? "talhão" : "talhões"}
                    </span>
                    <button
                      type="button"
                      onClick={() => setIsFullscreen((prev) => !prev)}
                      className="ml-1 inline-flex items-center gap-1.5 rounded-md border border-border bg-background px-2 py-0.5 text-[11px] font-semibold text-foreground hover:bg-muted transition-colors cursor-pointer"
                      title={isFullscreen ? "Sair da tela cheia (Esc)" : "Expandir Gantt em tela cheia"}
                    >
                      {isFullscreen ? (
                        <>
                          <Minimize2 className="size-3 text-primary" />
                          <span>Sair (Esc)</span>
                        </>
                      ) : (
                        <>
                          <Maximize2 className="size-3 text-primary" />
                          <span>Tela Cheia</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
                <div
                  ref={ganttScrollRef}
                  onMouseDown={handleTimelineMouseDown}
                  onClickCapture={handleTimelineClickCapture}
                  className={`overflow-auto select-none w-full ${isFullscreen ? "flex-1 min-h-0" : "max-h-[72vh] rounded-b-xl"
                    } ${isDraggingTimeline ? "cursor-grabbing" : "cursor-grab"}`}
                >
                  <div className="w-full min-w-[980px]">
                    {/* Cabeçalho do Eixo de Tempo (Meses e Anos) */}
                    <div className="flex h-10 border-b border-border bg-muted sticky top-0 z-40 text-xs shadow-xs">
                      {/* Coluna de Identificação da Unidade */}
                      <div className="w-60 shrink-0 px-3 font-bold text-foreground border-r border-border flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => handleToggleColumnSort("nome")}
                          className={`inline-flex items-center gap-1 text-left transition-colors cursor-pointer hover:text-primary ${sortBy === "nome" ? "text-primary font-bold" : "text-foreground font-bold"
                            }`}
                          title="Ordenar por Nome do Talhão"
                        >
                          <span>Fazenda / Talhão</span>
                          {sortBy === "nome" &&
                            (sortDir === "asc" ? (
                              <ArrowUp className="size-3 text-primary shrink-0" />
                            ) : (
                              <ArrowDown className="size-3 text-primary shrink-0" />
                            ))}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleColumnSort("area")}
                          className={`inline-flex items-center gap-0.5 text-[10px] transition-colors cursor-pointer hover:text-primary shrink-0 ${sortBy === "area"
                              ? "text-primary font-bold"
                              : "text-muted-foreground font-normal"
                            }`}
                          title="Ordenar por Tamanho do Talhão (ha)"
                        >
                          <span>Área (ha)</span>
                          {sortBy === "area" &&
                            (sortDir === "asc" ? (
                              <ArrowUp className="size-2.5 text-primary shrink-0" />
                            ) : (
                              <ArrowDown className="size-2.5 text-primary shrink-0" />
                            ))}
                        </button>
                      </div>

                      {/* Meses do Horizonte */}
                      <div className="flex-1 flex relative">
                        {monthColumns.map((col, idx) => {
                          const isMonthActive = Boolean(
                            effectiveRefDate &&
                            effectiveRefDate.startsWith(`${col.year}-${String(col.month + 1).padStart(2, "0")}`)
                          );
                          const isDenseHorizon = monthColumns.length > 12;

                          return (
                            <div
                              key={idx}
                              onClick={() => handleMonthClick(col)}
                              className={`flex-1 min-w-0 px-0.5 flex items-center justify-center text-center whitespace-nowrap font-bold ${isDenseHorizon ? "text-[10px] tracking-tight" : "text-[11px]"
                                } border-r border-border/60 last:border-r-0 cursor-pointer select-none transition-all duration-200 group relative ${isMonthActive
                                  ? isFutureDate
                                    ? "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-b-2 border-b-amber-500 font-extrabold shadow-2xs"
                                    : "bg-primary/15 text-primary border-b-2 border-b-primary font-extrabold shadow-2xs"
                                  : "text-muted-foreground hover:bg-muted/80 hover:text-foreground"
                                }`}
                              title={`Clique para ir para ${col.label} e ver o status no Mapa e Gantt`}
                            >
                              <div className={`flex items-center justify-center ${isDenseHorizon ? "gap-0.5" : "gap-1"} whitespace-nowrap`}>
                                <span className="whitespace-nowrap">{col.label}</span>
                                {isMonthActive && (
                                  <span
                                    className={`size-1.5 shrink-0 rounded-full ${isFutureDate ? "bg-amber-500" : "bg-primary"
                                      }`}
                                    title={
                                      isFutureDate
                                        ? "Mês Simulado Ativo"
                                        : isTimeTravelActive
                                          ? "Mês Histórico Selecionado"
                                          : "Mês Atual"
                                    }
                                  />
                                )}
                              </div>
                            </div>
                          );
                        })}

                        {/* Marcador de topo da Data de Referência / Viagem no Tempo */}
                        {referenceLineLeftPercent !== null && (
                          <div
                            style={{ left: `${referenceLineLeftPercent}%` }}
                            className="pointer-events-none absolute top-0 bottom-0 z-30 -translate-x-1/2 flex flex-col items-center"
                          >
                            <span
                              className={`px-1.5 py-0.5 rounded-b text-[9px] font-extrabold shadow-sm whitespace-nowrap ${isFutureDate
                                  ? "bg-amber-500 text-amber-950"
                                  : "bg-primary text-primary-foreground"
                                }`}
                            >
                              {isFutureDate
                                ? `Simulado: ${effectiveRefDate.split("-").reverse().slice(0, 2).join("/")}`
                                : isTimeTravelActive
                                  ? effectiveRefDate.split("-").reverse().slice(0, 2).join("/")
                                  : "Hoje"}
                            </span>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Linhas Agrupadas por Fazenda (ou lista única quando desagrupado) */}
                    <div className="divide-y divide-border">
                      {unitsByFarm.map((group, gIdx) => (
                        <div key={gIdx} className="space-y-0 relative">
                          {/* Header da Fazenda (fixo no topo durante a rolagem do grupo) */}
                          {groupByUnit && (
                            <div className="sticky top-10 z-[35] bg-card/95 backdrop-blur-xs px-3.5 py-1.5 text-xs font-bold text-foreground flex items-center gap-2 border-b border-border shadow-2xs">
                              <Building2 className="size-3.5 text-primary" />
                              <span>{group.farm ? group.farm.nome : "Fazenda Não Atribuída"}</span>
                              {group.farm?.filial && (
                                <span className="text-[10px] text-muted-foreground font-normal">
                                  (Cód. {group.farm.filial})
                                </span>
                              )}
                              <span className="text-[10px] text-muted-foreground ml-auto font-normal">
                                {group.units.length} {group.units.length === 1 ? "talhão" : "talhões"}
                              </span>
                            </div>
                          )}

                          {/* Linhas de cada Unidade / Talhão Consolidado */}
                          {group.units.map((unit) => {
                            const unitEvents = timelineByUnit.eventsMap.get(unit.id) || [];
                            const unitFreePeriods = timelineByUnit.freeMap.get(unit.id) || [];
                            const unitConflicts = timelineByUnit.conflictMap.get(unit.id) || [];
                            const unitSemFuturo = timelineByUnit.semFuturoMap.get(unit.id);
                            const unitFarmName =
                              unit.fazenda_nome ||
                              farmNameById.get(String(unit.fazenda || "")) ||
                              "";

                            const areaLabel = `${Number(unit.area_ha || 0).toFixed(1)} ha`;
                            const areaTitle =
                              unit.areas_por_ciclo.length > 1
                                ? `Área de referência: ${Number(unit.area_ha || 0).toFixed(1)} ha (variações nos ciclos: ${unit.areas_por_ciclo.map((a) => a.toFixed(1)).join(" / ")} ha)`
                                : "Área do talhão";

                            const totalLanes = timelineByUnit.unitTotalLanesMap?.get(unit.id) ?? 1;
                            const rowMinHeight = totalLanes * 32 + 8;

                            return (
                              <div
                                key={unit.id}
                                style={{ minHeight: `${rowMinHeight}px` }}
                                className="flex hover:bg-primary/[0.04] transition-colors group relative before:content-[''] before:pointer-events-none before:absolute before:inset-x-0 before:top-0 before:h-px before:bg-primary/35 before:opacity-0 hover:before:opacity-100 before:z-20 before:transition-opacity after:content-[''] after:pointer-events-none after:absolute after:inset-x-0 after:bottom-0 after:h-px after:bg-primary/35 after:opacity-0 hover:after:opacity-100 after:z-20 after:transition-opacity"
                              >
                                {/* Coluna Esquerda da Unidade */}
                                <div
                                  className={`w-60 shrink-0 ${groupByUnit ? "p-3" : "px-3 py-2"} border-r border-border border-l-2 border-l-transparent group-hover:border-l-primary/60 flex flex-col justify-center bg-card group-hover:bg-primary/[0.06] transition-colors ${unit.tipo === "TALHAO" &&
                                      unit.pivo_fisico_codigo &&
                                      unit.pivo_fisico_codigo.trim().toUpperCase() !== unit.codigo.trim().toUpperCase()
                                      ? "pl-5"
                                      : ""
                                    }`}
                                >
                                  <div className="flex items-center gap-1.5 font-bold text-xs text-foreground">
                                    <span
                                      className={`size-2 rounded-full shrink-0 ${unit.tipo === "PIVO" ? "bg-emerald-500" : "bg-sky-500"
                                        }`}
                                      title={unit.tipo === "PIVO" ? "Talhão Físico" : "Talhão (Subdivisão)"}
                                    />
                                    <span className="truncate" title={unit.nome || unit.codigo}>
                                      {unit.nome || unit.codigo}
                                    </span>
                                    {unit.condicao_irrigacao === "IRRIGADO" && (
                                      <span
                                        className="inline-flex items-center gap-0.5 rounded px-1 py-0 text-[9px] font-semibold bg-sky-500/10 text-sky-700 dark:text-sky-300 border border-sky-500/25 shrink-0"
                                        title={
                                          unit.tipo_irrigacao === "PIVO"
                                            ? "Irrigado · Pivô"
                                            : unit.tipo_irrigacao === "GOTEJAMENTO"
                                            ? "Irrigado · Gotejamento"
                                            : "Irrigado"
                                        }
                                      >
                                        <Droplets className="size-2.5" />
                                        {unit.tipo_irrigacao === "PIVO"
                                          ? "Pivô"
                                          : unit.tipo_irrigacao === "GOTEJAMENTO"
                                          ? "Gotejo"
                                          : "Irrig."}
                                      </span>
                                    )}
                                    {unit.condicao_irrigacao === "SEQUEIRO" && (
                                      <span
                                        className="inline-flex items-center gap-0.5 rounded px-1 py-0 text-[9px] font-semibold bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/25 shrink-0"
                                        title="Sequeiro"
                                      >
                                        <Sun className="size-2.5" />
                                        Seq.
                                      </span>
                                    )}
                                    <span className="text-[10px] text-muted-foreground font-normal ml-auto shrink-0">
                                      {unit.tipo === "PIVO" ? "Talhão Físico" : "Talhão"}
                                    </span>
                                  </div>
                                  {!groupByUnit && unitFarmName && (
                                    <div
                                      className="flex items-center gap-1 text-[10px] text-muted-foreground mt-0.5 pl-3.5 truncate"
                                      title={unitFarmName}
                                    >
                                      <Building2 className="size-2.5 shrink-0 text-primary/70" />
                                      <span className="truncate font-medium">{unitFarmName}</span>
                                    </div>
                                  )}
                                  <div className="flex items-center justify-between text-[11px] text-muted-foreground mt-0.5 gap-2">
                                    {unit.tipo === "TALHAO" &&
                                      unit.pivo_fisico_codigo &&
                                      unit.pivo_fisico_codigo.trim().toUpperCase() !== unit.codigo.trim().toUpperCase() ? (
                                      <span
                                        className="truncate text-[10px] text-muted-foreground"
                                        title={`Divisão do Talhão Físico ${unit.pivo_fisico_codigo}`}
                                      >
                                        ↳ Divisão <strong className="font-semibold text-foreground/80">{unit.pivo_fisico_codigo}</strong>
                                      </span>
                                    ) : unit.codigo &&
                                      unit.nome &&
                                      unit.codigo.trim().toLowerCase() !== unit.nome.trim().toLowerCase() ? (
                                      <span className="truncate max-w-[130px] text-[10px] font-mono text-muted-foreground" title={unit.codigo}>
                                        Cód: {unit.codigo}
                                      </span>
                                    ) : (
                                      <span />
                                    )}
                                    <span className="font-semibold text-foreground shrink-0 ml-auto" title={areaTitle}>
                                      {areaLabel}
                                    </span>
                                  </div>
                                  {(unit.data_fim_vigencia || unit.data_inicio_vigencia) && (
                                    <div className="mt-0.5 flex flex-wrap items-center gap-1">
                                      {unit.data_fim_vigencia && (
                                        <span
                                          className="inline-flex items-center rounded px-1.5 py-0 text-[9px] font-semibold bg-amber-500/10 text-amber-700 dark:text-amber-400 border border-amber-500/25"
                                          title={`Vigência encerrada em ${formatIsoDateBr(unit.data_fim_vigencia)}`}
                                        >
                                          Até {formatIsoDateBr(unit.data_fim_vigencia)}
                                        </span>
                                      )}
                                      {unit.data_inicio_vigencia && (
                                        <span
                                          className="inline-flex items-center rounded px-1.5 py-0 text-[9px] font-semibold bg-sky-500/10 text-sky-700 dark:text-sky-400 border border-sky-500/25"
                                          title={`Vigente a partir de ${formatIsoDateBr(unit.data_inicio_vigencia)}`}
                                        >
                                          Desde {formatIsoDateBr(unit.data_inicio_vigencia)}
                                        </span>
                                      )}
                                    </div>
                                  )}
                                </div>

                                {/* Pista do Gantt (Linha do Tempo) */}
                                <div
                                  style={{ minHeight: `${rowMinHeight}px` }}
                                  className="flex-1 relative flex items-center"
                                >
                                  {/* Grid de fundo por mês */}
                                  <div className="absolute inset-0 flex pointer-events-none">
                                    {monthColumns.map((_, idx) => (
                                      <div
                                        key={idx}
                                        className="flex-1 border-r border-border/40 last:border-r-0"
                                      />
                                    ))}
                                  </div>

                                  {/* Linha vertical da Data de Referência / Viagem no Tempo */}
                                  {referenceLineLeftPercent !== null && (
                                    <div
                                      style={{ left: `${referenceLineLeftPercent}%` }}
                                      className={`pointer-events-none absolute top-0 bottom-0 z-30 w-0.5 -translate-x-1/2 ${isFutureDate
                                          ? "bg-amber-500/80 shadow-[0_0_6px_rgba(245,158,11,0.6)]"
                                          : "bg-primary/70"
                                        }`}
                                    />
                                  )}

                                  {/* BARRAS DE CULTIVO PLANEJADO / REALIZADO (INCLUINDO HERANÇA DE CICLO DO PIVÔ PAI) */}
                                  {unitEvents.map((evt) => {
                                    const barStartDate = evt.data_plantio_real || evt.data_plantio || "";
                                    const barEndDate = evt.data_colheita_real || evt.data_colheita_prevista || "";
                                    const pos = calculateBarPosition(barStartDate, barEndDate, 0.8);
                                    if (!pos) return null;

                                    const isInherited = Boolean(evt.is_inherited_from_pivo);
                                    const cropObj = crops.find(
                                      (c) =>
                                        c.id === evt.cultura_id ||
                                        c.descricao?.toUpperCase() === evt.cultura_nome?.toUpperCase()
                                    );
                                    const hasPartner = Boolean((evt as any).parceiro_nome || evt.parceiro_id);
                                    const partnerLogo =
                                      (evt.parceiro_id && calendarData.parceiro_logos?.[evt.parceiro_id]) ||
                                      (evt as any).parceiro_logo;
                                    const partnerHex = hasPartner
                                      ? (evt as any).parceiro_cor || "#3B82F6"
                                      : "#10B981";
                                    const customHex =
                                      colorMode === "parceiro"
                                        ? partnerHex
                                        : evt.cultura_cor || cropObj?.cor;
                                    const colors = getCropColors(
                                      colorMode === "parceiro"
                                        ? (evt as any).parceiro_nome || "PRODUCAO PROPRIA"
                                        : evt.cultura_nome,
                                      customHex
                                    );
                                    const cropImg =
                                      colorMode === "parceiro"
                                        ? partnerLogo || undefined
                                        : cropObj?.imagem || evt.cultura_imagem;
                                    const barPrimaryLabel =
                                      colorMode === "parceiro" && (evt as any).parceiro_nome
                                        ? `${(evt as any).parceiro_nome} · ${evt.cultura_nome}`
                                        : evt.cultura_nome;
                                    const hasRealPlantio = Boolean(evt.data_plantio_real);
                                    const hasRealColheita = Boolean(evt.data_colheita_real);

                                    const startEffective = evt.data_plantio_real || evt.data_plantio;
                                    const endEffective = evt.data_colheita_real || evt.data_colheita_prevista;
                                    const isActiveOnRefDate =
                                      !isInherited &&
                                      startEffective <= effectiveRefDate &&
                                      effectiveRefDate <= endEffective;

                                    const lane = timelineByUnit.eventLanesMap?.get(evt.id) ?? 0;
                                    const isMultiLane = true;

                                    const laneStyle: React.CSSProperties = {
                                      top: `${lane * 32 + 4}px`,
                                      height: "28px",
                                    };

                                    return (
                                      <Tooltip key={evt.id}>
                                        <TooltipTrigger asChild>
                                          <div
                                            onClick={() => handleOpenPlanDetail(evt.id)}
                                            style={{
                                              left: pos.left,
                                              width: pos.width,
                                              ...laneStyle,
                                              ...(isInherited
                                                ? {
                                                  backgroundImage:
                                                    "repeating-linear-gradient(135deg, transparent, transparent 6px, rgba(148, 163, 184, 0.14) 6px, rgba(148, 163, 184, 0.14) 12px)",
                                                }
                                                : colors.style),
                                            }}
                                            className={`absolute z-20 hover:z-30 rounded-md px-2 py-0.5 flex flex-col justify-center transition-all overflow-hidden ${isInherited
                                                ? "border border-dashed border-slate-400/70 bg-slate-100/60 dark:bg-slate-800/35 text-slate-500 dark:text-slate-400 cursor-default"
                                                : evt.status === "RASCUNHO"
                                                  ? `border-2 border-dashed ${colors.border} ${colors.bg} cursor-pointer shadow-sm hover:ring-2 hover:ring-primary/40`
                                                  : `border ${colors.border} ${colors.bg} cursor-pointer shadow-sm hover:ring-2 hover:ring-primary/40`
                                              } ${isActiveOnRefDate
                                                ? "ring-2 ring-primary/70 shadow-md"
                                                : ""
                                              }`}
                                          >
                                            {isMultiLane ? (
                                              /* Layout compacto para faixas paralelas de culturas simultâneas no pivô */
                                              <div className="flex items-center justify-between gap-1 leading-none w-full">
                                                <div className="flex items-center gap-1.5 min-w-0">
                                                  {!isInherited && cropImg ? (
                                                    <img
                                                      src={cropImg}
                                                      alt=""
                                                      className={
                                                        colorMode === "parceiro"
                                                          ? "h-4 max-w-[36px] rounded bg-white/95 px-0.5 object-contain shrink-0 border border-black/10"
                                                          : "size-3.5 rounded object-cover shrink-0"
                                                      }
                                                    />
                                                  ) : (
                                                    <span
                                                      className={`size-1.5 rounded-full ${isInherited ? "bg-slate-400" : colors.dot
                                                        } shrink-0`}
                                                      style={isInherited ? undefined : colors.dotStyle}
                                                    />
                                                  )}
                                                  <span
                                                    className={`font-bold text-[10.5px] truncate ${isInherited ? "italic text-slate-500 dark:text-slate-400" : colors.text
                                                      }`}
                                                    style={isInherited ? undefined : colors.textStyle}
                                                  >
                                                    {barPrimaryLabel}
                                                  </span>
                                                  {(() => {
                                                    const divLabel = viewMode === "fisico" ? getLogicalDivisionLabel(evt) : "";
                                                    return divLabel && divLabel.trim().toUpperCase() !== unit.codigo ? (
                                                      <span className="inline-flex items-center px-1 py-0.2 rounded text-[8px] font-bold bg-sky-500/15 text-sky-700 dark:text-sky-300 border border-sky-500/30 shrink-0">
                                                        {divLabel}
                                                      </span>
                                                    ) : null;
                                                  })()}
                                                  {evt.ciclo_descricao && (
                                                    <span className="hidden xl:inline-flex items-center px-1 py-0.2 rounded text-[7.5px] font-bold bg-background/80 text-foreground/80 border border-border/60 shrink-0">
                                                      {evt.ciclo_descricao}
                                                    </span>
                                                  )}
                                                  {evt.area_planejada_ha && (
                                                    <span className="text-[9px] font-medium text-muted-foreground shrink-0 hidden sm:inline">
                                                      · {Number(evt.area_planejada_ha).toFixed(0)} ha
                                                    </span>
                                                  )}
                                                </div>
                                                <div className="flex items-center gap-1.5 shrink-0">
                                                  {!isInherited &&
                                                    colorMode !== "parceiro" &&
                                                    partnerLogo &&
                                                    pos.widthPercent >= 14 && (
                                                      <span
                                                        className="inline-flex items-center justify-center rounded bg-white/95 px-1 py-0.5 border border-black/10 shadow-xs shrink-0"
                                                        title={`Parceiro: ${(evt as any).parceiro_nome || "Parceiro"}`}
                                                      >
                                                        <img
                                                          src={partnerLogo}
                                                          alt={(evt as any).parceiro_nome || "Parceiro"}
                                                          className="h-3.5 max-w-[48px] object-contain"
                                                        />
                                                      </span>
                                                    )}
                                                  <span className="text-[9.5px] text-muted-foreground font-semibold shrink-0">
                                                    {pos.actualDays !== null ? `${pos.actualDays}d` : "Sem prev."}
                                                  </span>
                                                </div>
                                              </div>
                                            ) : (
                                              <>
                                                {/* Rótulo da Cultura, Ciclo e Duração */}
                                                <div className="flex items-center justify-between gap-1 leading-none">
                                                  <div className="flex items-center gap-1.5 min-w-0">
                                                    {!isInherited && cropImg ? (
                                                      <img
                                                        src={cropImg}
                                                        alt=""
                                                        className="size-3.5 rounded object-cover shrink-0"
                                                      />
                                                    ) : (
                                                      <span
                                                        className={`size-1.5 rounded-full ${isInherited ? "bg-slate-400" : colors.dot
                                                          } shrink-0`}
                                                        style={isInherited ? undefined : colors.dotStyle}
                                                      />
                                                    )}
                                                    <span
                                                      className={`font-bold text-[11px] truncate ${isInherited ? "italic text-slate-500 dark:text-slate-400" : colors.text
                                                        }`}
                                                      style={isInherited ? undefined : colors.textStyle}
                                                    >
                                                      {evt.cultura_nome}
                                                    </span>
                                                    {(() => {
                                                      const divLabel =
                                                        viewMode === "fisico" && !isInherited
                                                          ? getLogicalDivisionLabel(evt)
                                                          : "";
                                                      return divLabel && divLabel.trim().toUpperCase() !== unit.codigo ? (
                                                        <span className="inline-flex items-center px-1 py-0.2 rounded text-[8px] font-bold bg-sky-500/15 text-sky-700 dark:text-sky-300 border border-sky-500/30 shrink-0">
                                                          {divLabel}
                                                        </span>
                                                      ) : null;
                                                    })()}
                                                    {!isInherited && evt.ciclo_descricao && (
                                                      <span className="hidden sm:inline-flex items-center px-1 py-0.2 rounded text-[8px] font-bold bg-background/80 text-foreground/80 border border-border/60 shrink-0">
                                                        {evt.ciclo_descricao}
                                                      </span>
                                                    )}
                                                    {(evt as any).parceiro_nome && !isInherited && (
                                                      <span
                                                        className="inline-flex items-center gap-0.5 px-1 py-0.2 rounded text-[8px] font-bold bg-amber-500/25 text-amber-900 dark:text-amber-200 border border-amber-500/40 shrink-0"
                                                        title={`Parceiro: ${(evt as any).parceiro_nome}`}
                                                      >
                                                        {((evt.parceiro_id && calendarData.parceiro_logos?.[evt.parceiro_id]) || (evt as any).parceiro_logo) ? (
                                                          <img
                                                            src={(evt.parceiro_id && calendarData.parceiro_logos?.[evt.parceiro_id]) || (evt as any).parceiro_logo}
                                                            alt=""
                                                            className="size-2 rounded object-contain shrink-0"
                                                          />
                                                        ) : (
                                                          <Handshake className="size-2" />
                                                        )}
                                                        {(evt as any).parceiro_nome}
                                                      </span>
                                                    )}
                                                  </div>
                                                  {!isInherited && (
                                                    <span className="text-[10px] text-muted-foreground font-semibold shrink-0">
                                                      {pos.actualDays !== null ? `${pos.actualDays}d` : "Sem prev."}
                                                    </span>
                                                  )}
                                                </div>

                                                {/* Intervalo de Datas, Área e Marco Realizado */}
                                                <div className="flex items-center justify-between text-[9px] text-muted-foreground mt-0.5 leading-none gap-1">
                                                  <span className="truncate">
                                                    {isInherited
                                                      ? `Área integrada ao ${unit.pivo_fisico_codigo || "talhão"} no ${evt.ciclo_descricao || "ciclo anterior"
                                                      } (até ${barEndDate ? isoToBR(barEndDate) : ""})`
                                                      : `${barStartDate ? isoToBR(barStartDate) : ""} → ${barEndDate ? isoToBR(barEndDate) : ""
                                                      }${evt.area_planejada_ha
                                                        ? ` · ${Number(evt.area_planejada_ha).toFixed(0)} ha`
                                                        : ""
                                                      }`}
                                                  </span>
                                                  {!isInherited && hasRealPlantio && (
                                                    <span
                                                      className="rounded bg-emerald-600/20 px-1 py-0.2 text-[9px] font-bold text-emerald-700 dark:text-emerald-300"
                                                      title={`Plantio Real: ${evt.data_plantio_real ? isoToBR(evt.data_plantio_real) : ""}`}
                                                    >
                                                      ✓ Real
                                                    </span>
                                                  )}
                                                </div>
                                              </>
                                            )}
                                          </div>
                                        </TooltipTrigger>
                                        <TooltipContent
                                          side="top"
                                          sideOffset={6}
                                          className="p-0 bg-popover text-popover-foreground border border-border shadow-xl rounded-xl overflow-hidden min-w-[240px] max-w-[300px]"
                                        >
                                          {isInherited ? (
                                            <div className="p-3 space-y-1.5 text-xs">
                                              <div className="font-bold text-foreground">
                                                {unit.codigo} · {evt.cultura_nome}
                                              </div>
                                              <p className="text-[11px] text-muted-foreground leading-relaxed">
                                                Durante o {evt.ciclo_descricao || "ciclo anterior"} ({isoToBR(barStartDate)} a {isoToBR(barEndDate)}), esta área integrava o {unit.pivo_fisico_codigo || "talhão"}.
                                              </p>
                                            </div>
                                          ) : (
                                            <div className="p-3 space-y-2">
                                              <div className="flex items-start justify-between gap-2">
                                                <div className="flex items-center gap-2 min-w-0">
                                                  {cropImg ? (
                                                    <img
                                                      src={cropImg}
                                                      alt=""
                                                      className="size-6 rounded-md object-cover border border-border shrink-0"
                                                    />
                                                  ) : (
                                                    <span
                                                      className={`size-3 rounded-full shrink-0 ${colors.dot}`}
                                                      style={colors.dotStyle}
                                                    />
                                                  )}
                                                  <div className="min-w-0">
                                                    <div className="font-bold text-xs text-foreground truncate">
                                                      {evt.cultura_nome}
                                                    </div>
                                                    <div className="text-[10px] text-muted-foreground truncate">
                                                      {unit.nome || unit.codigo}
                                                      {evt.safra_nome ? ` · Safra ${evt.safra_nome}` : ""}
                                                      {evt.ciclo_descricao ? ` · ${evt.ciclo_descricao}` : ""}
                                                    </div>
                                                  </div>
                                                </div>
                                                <span className="px-1.5 py-0.5 rounded-md bg-muted text-[9.5px] font-semibold text-foreground shrink-0 border border-border/60">
                                                  {evt.status_display}
                                                </span>
                                              </div>

                                              <div className="grid grid-cols-2 gap-1.5 pt-1.5 border-t border-border/60 text-[11px]">
                                                <div className="rounded-md bg-muted/40 px-2 py-1">
                                                  <span className="text-[9.5px] text-muted-foreground block">Área</span>
                                                  <span className="font-bold text-foreground">
                                                    {Number(evt.area_planejada_ha || 0).toFixed(2)} ha
                                                  </span>
                                                </div>
                                                <div className="rounded-md bg-muted/40 px-2 py-1">
                                                  <span className="text-[9.5px] text-muted-foreground block">Duração</span>
                                                  <span className="font-bold text-foreground">
                                                    {pos.actualDays !== null ? `${pos.actualDays} dias` : "Sem previsão"}
                                                  </span>
                                                </div>
                                              </div>

                                              <div className="space-y-1 text-[10.5px]">
                                                <div className="flex items-center justify-between text-muted-foreground">
                                                  <span>Previsto:</span>
                                                  <span className="font-semibold text-foreground">
                                                    {evt.data_plantio ? isoToBR(evt.data_plantio) : "—"} →{" "}
                                                    {evt.data_colheita_prevista
                                                      ? isoToBR(evt.data_colheita_prevista)
                                                      : "Sem previsão"}
                                                  </span>
                                                </div>
                                                {(hasRealPlantio || hasRealColheita) && (
                                                  <div className="flex items-center justify-between text-emerald-700 dark:text-emerald-400">
                                                    <span>Realizado:</span>
                                                    <span className="font-semibold">
                                                      {hasRealPlantio && evt.data_plantio_real ? isoToBR(evt.data_plantio_real) : "—"} → {hasRealColheita && evt.data_colheita_real ? isoToBR(evt.data_colheita_real) : "—"}
                                                    </span>
                                                  </div>
                                                )}
                                                {(evt as any).parceiro_nome && (() => {
                                                  const pLogo =
                                                    (evt.parceiro_id && calendarData.parceiro_logos?.[evt.parceiro_id]) ||
                                                    (evt as any).parceiro_logo;
                                                  return (
                                                    <div className="flex items-center justify-between gap-2 text-muted-foreground pt-1 border-t border-border/50">
                                                      <span>Parceiro:</span>
                                                      <span className="inline-flex items-center gap-1.5 font-semibold text-foreground">
                                                        {pLogo ? (
                                                          <img
                                                            src={pLogo}
                                                            alt={(evt as any).parceiro_nome}
                                                            className="size-4 rounded-sm object-contain bg-white border border-border/50 shrink-0"
                                                          />
                                                        ) : (
                                                          <Handshake className="size-3.5 text-blue-500 shrink-0" />
                                                        )}
                                                        <span>{(evt as any).parceiro_nome}</span>
                                                      </span>
                                                    </div>
                                                  );
                                                })()}
                                              </div>

                                              {(timelineByUnit.groupedEventIdsMap?.get(evt.id)?.length ?? 1) > 1 && (
                                                <div className="text-[10px] font-medium text-primary pt-1 border-t border-border/50">
                                                  {timelineByUnit.groupedEventIdsMap.get(evt.id)!.length} variedades agrupadas · clique para detalhar
                                                </div>
                                              )}
                                            </div>
                                          )}
                                        </TooltipContent>
                                      </Tooltip>
                                    );
                                  })}

                                  {/* FAIXAS DE PERÍODO LIVRE (JANELAS LIVRES ENTRE CICLOS) */}
                                  {unitFreePeriods.map((fp) => {
                                    const pos = calculateBarPosition(fp.start, fp.end, 0);
                                    if (!pos) return null;

                                    const wp = pos.widthPercent ?? 0;
                                    const isWide = wp >= 5.5;
                                    const isMedium = wp >= 1.8 && !isWide;
                                    const laneStart = (fp as any)._laneStart as number | undefined;
                                    const laneCount = ((fp as any)._laneCount as number | undefined) || 1;
                                    const fpStyle: React.CSSProperties =
                                      laneStart !== undefined
                                        ? {
                                          left: pos.left,
                                          width: pos.width,
                                          top: `${laneStart * 32 + 4}px`,
                                          height: `${laneCount * 32 - 4}px`,
                                        }
                                        : { left: pos.left, width: pos.width };

                                    return (
                                      <Tooltip key={fp.id}>
                                        <TooltipTrigger asChild>
                                          <div
                                            style={fpStyle}
                                            className={`absolute ${laneStart !== undefined ? "" : "top-2 bottom-2"
                                              } z-10 hover:z-30 group/fp cursor-default flex items-center justify-center`}
                                          >
                                            {/* Faixa visual da janela livre (cinza neutro discreto) */}
                                            <div className="w-full h-full min-w-[6px] rounded border border-dashed border-slate-300 dark:border-slate-700 bg-slate-100/70 dark:bg-slate-800/40 hover:bg-slate-200/70 dark:hover:bg-slate-700/50 transition-colors flex items-center justify-center overflow-hidden px-1 text-slate-500 dark:text-slate-400">
                                              {fp.dias_livres >= 5 && isWide ? (
                                                <span className="flex items-center gap-1 text-[10px] font-semibold whitespace-nowrap">
                                                  <span>Livre ({fp.dias_livres}d)</span>
                                                </span>
                                              ) : fp.dias_livres >= 5 && isMedium ? (
                                                <span className="text-[9.5px] font-semibold whitespace-nowrap">
                                                  {fp.dias_livres}d
                                                </span>
                                              ) : null}
                                            </div>
                                          </div>
                                        </TooltipTrigger>
                                        <TooltipContent
                                          side="top"
                                          sideOffset={6}
                                          className="z-[100] flex items-center gap-1.5 rounded-md bg-zinc-900/95 dark:bg-zinc-100/95 text-zinc-100 dark:text-zinc-900 text-[10px] font-bold px-2.5 py-1 shadow-lg border border-zinc-700/50 whitespace-nowrap"
                                        >
                                          <Clock className="size-3 shrink-0 text-emerald-400 dark:text-emerald-600" />
                                          <span>
                                            JANELA LIVRE{(fp as any)._divisionLabel ? ` (${(fp as any)._divisionLabel})` : ""} · {fp.dias_livres} dias ({fp.start ? isoToBR(fp.start) : ""} a{" "}
                                            {fp.end ? isoToBR(fp.end) : ""})
                                          </span>
                                          {fp.cultura_anterior && fp.cultura_proxima && (
                                            <span className="text-zinc-400 dark:text-zinc-500 font-normal ml-0.5">
                                              ({fp.cultura_anterior} → {fp.cultura_proxima})
                                            </span>
                                          )}
                                        </TooltipContent>
                                      </Tooltip>
                                    );
                                  })}

                                  {/* FAIXAS DE CONFLITO / SOBREPOSIÇÃO */}
                                  {unitConflicts.map((conf) => {
                                    const pos = calculateBarPosition(conf.start, conf.end, 0.4);
                                    if (!pos) return null;

                                    const wp = pos.widthPercent ?? 0;
                                    const isWide = wp >= 6;

                                    return (
                                      <div
                                        key={conf.id}
                                        style={{ left: pos.left, width: pos.width }}
                                        className="absolute top-1 bottom-1 z-30 group/conf cursor-default"
                                      >
                                        <div className="w-full h-full rounded border-2 border-rose-500 bg-rose-500/30 px-1 flex items-center justify-center text-[10px] font-bold text-rose-700 dark:text-rose-300 animate-pulse shadow-sm overflow-hidden whitespace-nowrap">
                                          <span className="flex items-center gap-1 shrink-0">
                                            <AlertTriangle className="size-3 text-rose-600 shrink-0" />
                                            {isWide ? (
                                              <span>CONFLITO ({conf.dias_sobreposicao}d)</span>
                                            ) : (
                                              <span>{conf.dias_sobreposicao}d</span>
                                            )}
                                          </span>
                                        </div>

                                        {/* Tooltip flutuante de conflito no hover */}
                                        <div className="pointer-events-none absolute -top-8 left-1/2 -translate-x-1/2 hidden group-hover/conf:flex items-center gap-1.5 rounded-md bg-rose-950/95 text-rose-100 text-[10px] font-bold px-2 py-1 shadow-lg border border-rose-700 z-50 whitespace-nowrap">
                                          <AlertTriangle className="size-3 shrink-0 text-rose-400" />
                                          <span>
                                            CONFLITO ({conf.dias_sobreposicao} dias) ·{" "}
                                            {conf.mensagem || `${conf.cultura_anterior} e ${conf.cultura_proxima}`}
                                          </span>
                                        </div>
                                      </div>
                                    );
                                  })}

                                  {/* MARCADOR DE SEM PLANEJAMENTO FUTURO */}
                                  {unitSemFuturo &&
                                    (() => {
                                      const pos = calculateBarPosition(unitSemFuturo.apos_data, unitSemFuturo.apos_data);
                                      if (!pos) return null;

                                      return (
                                        <div
                                          style={{ left: pos.left }}
                                          className="absolute top-3 bottom-3 z-0 flex items-center pl-1.5 text-[9px] text-muted-foreground/60 italic pointer-events-none whitespace-nowrap"
                                        >
                                          <span>• Sem planejamento futuro</span>
                                        </div>
                                      );
                                    })()}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </>
            )}
          </div>
        </TooltipProvider>
      </div>

      {/* Conteúdo adicional compartilhando a mesma barra sticky (ex.: Mapa no Cockpit) */}
      {children}

      {/* Modais de Ação Integrados */}
      {selectedPlanForDetail && (
        <PlanDetailModal
          isOpen={detailModalOpen}
          plan={selectedPlanForDetail}
          relatedPlans={selectedRelatedPlans}
          crops={crops}
          onClose={() => setDetailModalOpen(false)}
          onEdit={(plan) => {
            setDetailModalOpen(false);
            setPlanToEdit(plan);
            setFormModalOpen(true);
          }}
          onTransitionStatus={() => {
            setDetailModalOpen(false);
            fetchCalendar(true);
            loadCatalogsAndBaseEvents();
          }}
        />
      )}

      {formModalOpen && (
        <PlanFormModal
          isOpen={formModalOpen}
          planToEdit={planToEdit}
          onClose={() => setFormModalOpen(false)}
          onSuccess={() => {
            fetchCalendar(true);
            loadCatalogsAndBaseEvents();
          }}
        />
      )}
    </div>
  );
}
