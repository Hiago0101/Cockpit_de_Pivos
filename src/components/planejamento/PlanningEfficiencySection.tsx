import React, { useMemo, useState } from "react";
import {
  type PlanningEfficiencyData,
  type PlanningEfficiencyMarco,
  type PlanningEfficiencyGroupRow,
  type EfficiencyClassification,
  type DeviationCategory,
} from "@/services/api";
import { StatusBadge } from "./StatusBadge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import {
  Target,
  Sprout,
  Wheat,
  Clock,
  Building2,
  Search,
  Info,
  CheckCircle2,
  AlertTriangle,
  ArrowUpDown,
  CalendarClock,
  ChevronDown,
  ChevronUp,
  SlidersHorizontal,
} from "lucide-react";

const TOLERANCE_PRESETS = [0, 3, 5, 7, 10, 15];

const BAND_COLORS: Record<
  string,
  { bar: string; dot: string; text: string; bgSoft: string }
> = {
  muito_adiantado: {
    bar: "bg-indigo-500",
    dot: "bg-indigo-500",
    text: "text-indigo-700 dark:text-indigo-300",
    bgSoft: "bg-indigo-500/10",
  },
  adiantado: {
    bar: "bg-sky-500",
    dot: "bg-sky-500",
    text: "text-sky-700 dark:text-sky-300",
    bgSoft: "bg-sky-500/10",
  },
  no_prazo: {
    bar: "bg-emerald-500",
    dot: "bg-emerald-500",
    text: "text-emerald-700 dark:text-emerald-300",
    bgSoft: "bg-emerald-500/10",
  },
  atraso_moderado: {
    bar: "bg-amber-500",
    dot: "bg-amber-500",
    text: "text-amber-700 dark:text-amber-300",
    bgSoft: "bg-amber-500/10",
  },
  atraso_critico: {
    bar: "bg-rose-500",
    dot: "bg-rose-500",
    text: "text-rose-700 dark:text-rose-300",
    bgSoft: "bg-rose-500/10",
  },
};

export function getEfficiencyStyle(classification: EfficiencyClassification) {
  switch (classification) {
    case "ALTA":
      return {
        label: "Alta Aderência",
        text: "text-emerald-600 dark:text-emerald-400",
        bar: "bg-emerald-500",
        badge: "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/30",
      };
    case "MODERADA":
      return {
        label: "Atenção",
        text: "text-amber-600 dark:text-amber-400",
        bar: "bg-amber-500",
        badge: "bg-amber-500/12 text-amber-700 dark:text-amber-300 border-amber-500/30",
      };
    case "BAIXA":
      return {
        label: "Baixa Aderência",
        text: "text-rose-600 dark:text-rose-400",
        bar: "bg-rose-500",
        badge: "bg-rose-500/12 text-rose-700 dark:text-rose-300 border-rose-500/30",
      };
    default:
      return {
        label: "Sem dados reais",
        text: "text-muted-foreground",
        bar: "bg-muted-foreground/30",
        badge: "bg-muted text-muted-foreground border-border",
      };
  }
}

function classifyFromPct(pct: number | null | undefined): EfficiencyClassification {
  if (pct == null) return "SEM_DADOS";
  if (pct >= 80) return "ALTA";
  if (pct >= 60) return "MODERADA";
  return "BAIXA";
}

function formatDateBR(iso: string | null | undefined): string {
  if (!iso) return "—";
  const parts = iso.split("-");
  if (parts.length !== 3) return iso;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

function formatSignedDays(val: number | null | undefined, decimals = 1): string {
  if (val == null) return "—";
  const formatted =
    decimals === 0
      ? String(Math.round(val))
      : val.toLocaleString("pt-BR", {
          minimumFractionDigits: decimals,
          maximumFractionDigits: decimals,
        });
  if (val > 0) return `+${formatted}d`;
  return `${formatted}d`;
}

function formatPct(val: number | null | undefined): string {
  if (val == null) return "—";
  return `${val.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`;
}

function formatHa(val: number): string {
  return `${val.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} ha`;
}

function DeviationBadge({
  days,
  category,
}: {
  days: number | null;
  category: DeviationCategory | null;
}) {
  if (days == null || !category) {
    return <span className="text-[11px] text-muted-foreground">Sem realizado</span>;
  }

  const label = days === 0 ? "Exato (0d)" : formatSignedDays(days, 0);
  const styleClass =
    category === "NO_PRAZO"
      ? "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/30"
      : category === "ADIANTADO"
        ? "bg-sky-500/12 text-sky-700 dark:text-sky-300 border-sky-500/30"
        : Math.abs(days) > 15
          ? "bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/35"
          : "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/35";

  return (
    <Badge
      variant="outline"
      className={cn("text-[10px] font-mono font-semibold py-0 px-1.5 whitespace-nowrap", styleClass)}
    >
      {label}
    </Badge>
  );
}

interface MarcoDistributionCardProps {
  title: string;
  icon: React.ReactNode;
  marco: PlanningEfficiencyMarco;
  metricMode: "planos" | "area";
}

function MarcoDistributionCard({ title, icon, marco, metricMode }: MarcoDistributionCardProps) {
  const mainPct = metricMode === "area" ? marco.eficiencia_area_pct : marco.eficiencia_pct;
  const style = getEfficiencyStyle(classifyFromPct(mainPct));

  return (
    <div className="rounded-xl border border-border bg-card p-4 shadow-sm space-y-3.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          {icon}
          <h4 className="text-xs font-bold text-foreground uppercase tracking-wider truncate">
            {title}
          </h4>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <Badge variant="outline" className={cn("text-[10px] font-semibold", style.badge)}>
            {formatPct(mainPct)} no prazo
          </Badge>
          <span className="text-[11px] text-muted-foreground">
            {marco.avaliados} {marco.avaliados === 1 ? "plano" : "planos"}
          </span>
        </div>
      </div>

      {marco.avaliados === 0 ? (
        <div className="py-8 text-center text-xs text-muted-foreground">
          Nenhum planejamento com data prevista e realizada preenchidas neste filtro.
        </div>
      ) : (
        <>
          {/* Barra horizontal empilhada das 5 faixas */}
          <div className="space-y-1.5">
            <div className="flex h-3.5 w-full rounded-full overflow-hidden bg-muted">
              {marco.faixas.map((faixa) => {
                const widthPct = metricMode === "area" ? faixa.area_pct : faixa.pct;
                if (widthPct <= 0) return null;
                const colors = BAND_COLORS[faixa.chave] || BAND_COLORS.no_prazo;
                return (
                  <div
                    key={faixa.chave}
                    className={cn("h-full transition-all duration-300", colors.bar)}
                    style={{ width: `${widthPct}%` }}
                    title={`${faixa.label} (${faixa.faixa_dias}): ${faixa.quantidade} planos (${faixa.pct}%) · ${formatHa(faixa.area_ha)} (${faixa.area_pct}%)`}
                  />
                );
              })}
            </div>
            <div className="flex items-center justify-between text-[10px] text-muted-foreground">
              <span>← Adiantado (antes do previsto)</span>
              <span>No Prazo</span>
              <span>Atrasado (após o previsto) →</span>
            </div>
          </div>

          {/* Lista detalhada das faixas */}
          <div className="space-y-1.5">
            {marco.faixas.map((faixa) => {
              const colors = BAND_COLORS[faixa.chave] || BAND_COLORS.no_prazo;
              const pctVal = metricMode === "area" ? faixa.area_pct : faixa.pct;
              return (
                <div
                  key={faixa.chave}
                  className={cn(
                    "flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-xs border border-transparent",
                    faixa.chave === "no_prazo"
                      ? "bg-emerald-500/8 border-emerald-500/20"
                      : "bg-muted/30"
                  )}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className={cn("size-2.5 rounded-full shrink-0", colors.dot)} />
                    <span className="font-medium text-foreground truncate">{faixa.label}</span>
                    <span className="text-[10px] font-mono text-muted-foreground shrink-0">
                      ({faixa.faixa_dias})
                    </span>
                  </div>
                  <div className="flex items-center gap-3 shrink-0 text-[11px]">
                    <span className="text-muted-foreground font-mono hidden sm:inline">
                      {formatHa(faixa.area_ha)}
                    </span>
                    <span className="text-muted-foreground">
                      {faixa.quantidade} {faixa.quantidade === 1 ? "plano" : "planos"}
                    </span>
                    <span className={cn("font-bold font-mono w-12 text-right", colors.text)}>
                      {pctVal.toLocaleString("pt-BR", {
                        minimumFractionDigits: 1,
                        maximumFractionDigits: 1,
                      })}
                      %
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Rodapé estatístico do marco */}
          <div className="grid grid-cols-3 gap-2 pt-2 border-t border-border/60 text-center">
            <div className="rounded-md bg-muted/30 p-2">
              <div className="text-[10px] text-muted-foreground uppercase">Desvio Médio Abs.</div>
              <div className="text-xs font-bold font-mono text-foreground mt-0.5">
                {marco.desvio_absoluto_medio_dias != null
                  ? `±${marco.desvio_absoluto_medio_dias.toLocaleString("pt-BR", { minimumFractionDigits: 1 })}d`
                  : "—"}
              </div>
            </div>
            <div className="rounded-md bg-muted/30 p-2">
              <div className="text-[10px] text-muted-foreground uppercase">Tendência (Viés)</div>
              <div className="text-xs font-bold font-mono text-foreground mt-0.5">
                {formatSignedDays(marco.desvio_medio_dias)}
              </div>
            </div>
            <div className="rounded-md bg-muted/30 p-2">
              <div className="text-[10px] text-muted-foreground uppercase">Mediana</div>
              <div className="text-xs font-bold font-mono text-foreground mt-0.5">
                {formatSignedDays(marco.mediana_desvio_dias)}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

interface GroupRankingCardProps {
  title: string;
  icon: React.ReactNode;
  rows: PlanningEfficiencyGroupRow[];
  type: "fazenda" | "cultura";
  metricMode: "planos" | "area";
}

function GroupRankingCard({ title, icon, rows, type, metricMode }: GroupRankingCardProps) {
  const [sortBy, setSortBy] = useState<"menor_ef" | "maior_ef" | "area">("menor_ef");

  const sortedRows = useMemo(() => {
    const copy = [...rows];
    const getPct = (r: PlanningEfficiencyGroupRow) =>
      metricMode === "area" ? (r.eficiencia_area_pct ?? r.eficiencia_geral_pct) : r.eficiencia_geral_pct;

    copy.sort((a, b) => {
      if (sortBy === "menor_ef") {
        return getPct(a) - getPct(b) || b.area_avaliada_ha - a.area_avaliada_ha;
      }
      if (sortBy === "maior_ef") {
        return getPct(b) - getPct(a) || b.area_avaliada_ha - a.area_avaliada_ha;
      }
      return b.area_avaliada_ha - a.area_avaliada_ha;
    });
    return copy;
  }, [rows, sortBy, metricMode]);

  return (
    <div className="rounded-xl border border-border bg-card p-4 shadow-sm space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          {icon}
          <h4 className="text-xs font-bold text-foreground uppercase tracking-wider">{title}</h4>
        </div>
        {rows.length > 1 && (
          <div className="inline-flex items-center rounded-md border border-border bg-muted/40 p-0.5 text-[10px]">
            {(
              [
                { id: "menor_ef", label: "Menor Efic." },
                { id: "maior_ef", label: "Maior Efic." },
                { id: "area", label: "Maior Área" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setSortBy(opt.id)}
                className={cn(
                  "px-2 py-0.5 rounded font-medium transition-colors cursor-pointer",
                  sortBy === opt.id
                    ? "bg-background text-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                {opt.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {sortedRows.length === 0 ? (
        <p className="py-6 text-center text-xs text-muted-foreground">
          Sem registros realizados suficientes para comparativo.
        </p>
      ) : (
        <div className="space-y-2.5 max-h-[380px] overflow-y-auto pr-1">
          {sortedRows.map((row) => {
            const id = (type === "fazenda" ? row.fazenda_id : row.cultura_id) || "item";
            const nome = (type === "fazenda" ? row.fazenda_nome : row.cultura_nome) || "—";
            const pct =
              metricMode === "area"
                ? (row.eficiencia_area_pct ?? row.eficiencia_geral_pct)
                : row.eficiencia_geral_pct;
            const style = getEfficiencyStyle(classifyFromPct(pct));

            return (
              <div
                key={id}
                className="rounded-lg border border-border/80 bg-muted/20 p-2.5 space-y-2"
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-1.5 min-w-0">
                    {type === "cultura" && (
                      <span
                        className="size-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: row.cor || "#10B981" }}
                      />
                    )}
                    <span className="font-semibold text-foreground truncate" title={nome}>
                      {nome}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-[11px] text-muted-foreground font-mono">
                      ±{row.desvio_absoluto_medio_dias.toLocaleString("pt-BR", { minimumFractionDigits: 1 })}d
                    </span>
                    <span className={cn("font-bold font-mono text-xs", style.text)}>
                      {formatPct(pct)}
                    </span>
                  </div>
                </div>

                <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
                  <div
                    className={cn("h-full rounded-full transition-all duration-300", style.bar)}
                    style={{ width: `${Math.min(100, Math.max(0, pct))}%` }}
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[10px] text-muted-foreground">
                  <div className="flex items-center gap-2.5">
                    <span>
                      Plantio:{" "}
                      <strong className="text-foreground">
                        {row.plantio_avaliados > 0
                          ? `${formatPct(row.plantio_eficiencia_pct)} (${formatSignedDays(row.plantio_desvio_medio_dias)})`
                          : "—"}
                      </strong>
                    </span>
                    <span>
                      Colheita:{" "}
                      <strong className="text-foreground">
                        {row.colheita_avaliados > 0
                          ? `${formatPct(row.colheita_eficiencia_pct)} (${formatSignedDays(row.colheita_desvio_medio_dias)})`
                          : "—"}
                      </strong>
                    </span>
                  </div>
                  <span className="font-mono">
                    {row.marcos_no_prazo}/{row.marcos_avaliados} marcos · {formatHa(row.area_avaliada_ha)}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export interface PlanningEfficiencySectionProps {
  data?: PlanningEfficiencyData;
  toleranciaDias: number;
  onToleranciaChange: (val: number) => void;
  loading?: boolean;
}

export function PlanningEfficiencySection({
  data,
  toleranciaDias,
  onToleranciaChange,
  loading = false,
}: PlanningEfficiencySectionProps) {
  const [metricMode, setMetricMode] = useState<"planos" | "area">("planos");
  const [customTol, setCustomTol] = useState<string>(String(toleranciaDias));
  const [detailFilter, setDetailFilter] = useState<
    "todos" | "fora_prazo" | "atrasados" | "adiantados" | "no_prazo"
  >("fora_prazo");
  const [detailSearch, setDetailSearch] = useState("");
  const [detailSort, setDetailSort] = useState<
    "max_desvio" | "plantio" | "colheita" | "area"
  >("max_desvio");
  const [showAllDetails, setShowAllDetails] = useState(false);

  React.useEffect(() => {
    setCustomTol(String(toleranciaDias));
  }, [toleranciaDias]);

  const resumo = data?.resumo;
  const plantio = data?.plantio;
  const colheita = data?.colheita;
  const ciclo = data?.ciclo;

  const geralPct =
    metricMode === "area" ? resumo?.eficiencia_geral_area_pct : resumo?.eficiencia_geral_pct;
  const geralStyle = getEfficiencyStyle(classifyFromPct(geralPct));

  const plantioPct =
    metricMode === "area" ? plantio?.eficiencia_area_pct : plantio?.eficiencia_pct;
  const plantioStyle = getEfficiencyStyle(classifyFromPct(plantioPct));

  const colheitaPct =
    metricMode === "area" ? colheita?.eficiencia_area_pct : colheita?.eficiencia_pct;
  const colheitaStyle = getEfficiencyStyle(classifyFromPct(colheitaPct));

  const cicloStyle = getEfficiencyStyle(classifyFromPct(ciclo?.eficiencia_pct));

  const filteredDetails = useMemo(() => {
    const items = data?.detalhes_desvios || [];
    const q = detailSearch.trim().toLowerCase();

    const filtered = items.filter((item) => {
      if (detailFilter === "fora_prazo" && !item.fora_do_prazo) return false;
      if (
        detailFilter === "atrasados" &&
        item.classificacao_plantio !== "ATRASADO" &&
        item.classificacao_colheita !== "ATRASADO"
      ) {
        return false;
      }
      if (
        detailFilter === "adiantados" &&
        item.classificacao_plantio !== "ADIANTADO" &&
        item.classificacao_colheita !== "ADIANTADO"
      ) {
        return false;
      }
      if (detailFilter === "no_prazo" && item.fora_do_prazo) return false;

      if (q) {
        const hay = `${item.fazenda_nome} ${item.talhao_codigo} ${item.cultura_nome} ${item.safra_nome} ${item.ciclo_nome}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    filtered.sort((a, b) => {
      if (detailSort === "plantio") {
        return (
          Math.abs(b.desvio_plantio_dias ?? -1) - Math.abs(a.desvio_plantio_dias ?? -1) ||
          b.area_planejada_ha - a.area_planejada_ha
        );
      }
      if (detailSort === "colheita") {
        return (
          Math.abs(b.desvio_colheita_dias ?? -1) - Math.abs(a.desvio_colheita_dias ?? -1) ||
          b.area_planejada_ha - a.area_planejada_ha
        );
      }
      if (detailSort === "area") {
        return b.area_planejada_ha - a.area_planejada_ha;
      }
      return (
        b.max_desvio_absoluto_dias - a.max_desvio_absoluto_dias ||
        b.area_planejada_ha - a.area_planejada_ha
      );
    });

    return filtered;
  }, [data?.detalhes_desvios, detailFilter, detailSearch, detailSort]);

  const detailCounts = useMemo(() => {
    const items = data?.detalhes_desvios || [];
    return {
      todos: items.length,
      fora_prazo: items.filter((i) => i.fora_do_prazo).length,
      atrasados: items.filter(
        (i) => i.classificacao_plantio === "ATRASADO" || i.classificacao_colheita === "ATRASADO"
      ).length,
      adiantados: items.filter(
        (i) => i.classificacao_plantio === "ADIANTADO" || i.classificacao_colheita === "ADIANTADO"
      ).length,
      no_prazo: items.filter((i) => !i.fora_do_prazo).length,
    };
  }, [data?.detalhes_desvios]);

  const visibleDetails = showAllDetails ? filteredDetails : filteredDetails.slice(0, 20);

  const handleApplyCustomTol = () => {
    const parsed = parseInt(customTol, 10);
    if (!Number.isNaN(parsed)) {
      const clamped = Math.max(0, Math.min(90, parsed));
      setCustomTol(String(clamped));
      if (clamped !== toleranciaDias) {
        onToleranciaChange(clamped);
      }
    } else {
      setCustomTol(String(toleranciaDias));
    }
  };

  if (!data || !resumo || !plantio || !colheita || !ciclo) {
    return (
      <div className="rounded-xl border border-border bg-card p-8 text-center text-xs text-muted-foreground">
        Dados de eficiência de planejamento indisponíveis no momento.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Barra de Controles de Tolerância e Ponderação */}
      <div className="rounded-xl border border-border bg-card p-4 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <div className="grid size-9 place-items-center rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 shrink-0">
            <Target className="size-4" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h4 className="text-sm font-bold text-foreground">
                Eficiência de Planejamento (Previsto × Realizado)
              </h4>
              <Popover>
                <PopoverTrigger asChild>
                  <button
                    type="button"
                    className="inline-flex items-center gap-1 text-[11px] text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                    title="Entenda como a eficiência é calculada"
                  >
                    <Info className="size-3.5" />
                    <span className="underline decoration-dotted">Como é calculado?</span>
                  </button>
                </PopoverTrigger>
                <PopoverContent className="w-80 sm:w-96 p-3.5 text-xs space-y-2.5 shadow-xl" align="start">
                  <div className="font-bold text-foreground flex items-center gap-1.5">
                    <Target className="size-3.5 text-primary" />
                    Metodologia de Aderência ao Cronograma
                  </div>
                  <p className="text-muted-foreground leading-relaxed">
                    Compara a <strong>Data Realizada</strong> com a <strong>Data Prevista</strong> de cada planejamento ativo (excluindo cancelados):
                    <code className="mx-1 px-1 py-0.5 rounded bg-muted text-foreground">Desvio = Realizado − Previsto</code>.
                  </p>
                  <ul className="space-y-1 text-[11px] text-muted-foreground list-disc pl-4">
                    <li>
                      <strong className="text-emerald-600 dark:text-emerald-400">No Prazo:</strong>{" "}
                      desvio dentro da tolerância selecionada (<code>-{resumo.tolerancia_dias}d</code> a <code>+{resumo.tolerancia_dias}d</code>).
                    </li>
                    <li>
                      <strong className="text-sky-600 dark:text-sky-400">Adiantado:</strong>{" "}
                      executado antes do previsto além da tolerância (<code>&lt; -{resumo.tolerancia_dias}d</code>).
                    </li>
                    <li>
                      <strong className="text-amber-600 dark:text-amber-400">Atrasado:</strong>{" "}
                      executado após o previsto além da tolerância (<code>&gt; +{resumo.tolerancia_dias}d</code>).
                    </li>
                    <li>
                      <strong>Desvio Médio Absoluto:</strong> distância média em dias (adiantamentos e atrasos não se anulam).
                    </li>
                    <li>
                      <strong>Tendência (Viés):</strong> média com sinal (+ tende a atrasar; − tende a adiantar).
                    </li>
                  </ul>
                  <div className="pt-1.5 border-t border-border/60 flex items-center justify-between text-[10px] text-muted-foreground">
                    <span>Semáforo:</span>
                    <span>
                      <strong className="text-emerald-600">≥80%</strong> Alta ·{" "}
                      <strong className="text-amber-600">60–79%</strong> Atenção ·{" "}
                      <strong className="text-rose-600">&lt;60%</strong> Baixa
                    </span>
                  </div>
                </PopoverContent>
              </Popover>
            </div>
            <p className="text-xs text-muted-foreground">
              Coerência entre datas planejadas e realizadas de plantio, colheita e duração do ciclo ·{" "}
              <strong className="text-foreground">{resumo.planos_com_algum_realizado}</strong> de{" "}
              <strong className="text-foreground">{resumo.total_planos_ativos}</strong> planos ativos com realizado apontado
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Seletor de Tolerância */}
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-[11px] font-medium text-muted-foreground flex items-center gap-1">
              <SlidersHorizontal className="size-3" />
              Tolerância:
            </span>
            <div className="inline-flex items-center rounded-lg border border-border bg-muted/40 p-0.5">
              {TOLERANCE_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  disabled={loading}
                  onClick={() => onToleranciaChange(preset)}
                  className={cn(
                    "px-2 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer",
                    toleranciaDias === preset
                      ? "bg-primary text-primary-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  {preset === 0 ? "0d" : `±${preset}d`}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-1">
              <Input
                type="number"
                min={0}
                max={90}
                value={customTol}
                onChange={(e) => setCustomTol(e.target.value)}
                onBlur={handleApplyCustomTol}
                onKeyDown={(e) => {
                  if (e.key === "Enter") handleApplyCustomTol();
                }}
                className="h-7 w-14 text-xs text-center px-1.5 font-mono"
                title="Tolerância personalizada em dias (0 a 90)"
              />
              <span className="text-[11px] text-muted-foreground">d</span>
            </div>
          </div>

          {/* Alternador Planos vs Área */}
          <div className="inline-flex items-center rounded-lg border border-border bg-muted/40 p-0.5">
            <button
              type="button"
              onClick={() => setMetricMode("planos")}
              className={cn(
                "px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer",
                metricMode === "planos"
                  ? "bg-background text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              Por Planos
            </button>
            <button
              type="button"
              onClick={() => setMetricMode("area")}
              className={cn(
                "px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer",
                metricMode === "area"
                  ? "bg-background text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              Por Área (ha)
            </button>
          </div>
        </div>
      </div>

      {/* Estado sem dados realizados */}
      {resumo.marcos_avaliados === 0 ? (
        <div className="rounded-xl border border-dashed border-border bg-card p-10 text-center space-y-2.5">
          <div className="mx-auto grid size-11 place-items-center rounded-full bg-muted text-muted-foreground">
            <CalendarClock className="size-5" />
          </div>
          <h5 className="text-sm font-semibold text-foreground">
            Ainda não há datas realizadas nos planejamentos filtrados
          </h5>
          <p className="text-xs text-muted-foreground max-w-lg mx-auto leading-relaxed">
            Para calcular a eficiência de planejamento, é necessário que os planejamentos possuam{" "}
            <strong>Data de Plantio Real</strong> e/ou <strong>Data de Colheita Real</strong> preenchidas
            (via apontamento manual ou sincronização com o ERP). Experimente selecionar uma safra anterior ou
            limpar parte dos filtros acima.
          </p>
        </div>
      ) : (
        <>
          {/* 4 Cards Executivos de Eficiência */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
            {/* 1. Índice Geral */}
            <div className="rounded-xl border border-border bg-card p-4 shadow-sm space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-muted-foreground">
                  Índice Geral de Eficiência
                </span>
                <Badge variant="outline" className={cn("text-[10px] font-semibold", geralStyle.badge)}>
                  {geralStyle.label}
                </Badge>
              </div>
              <div className="flex items-baseline gap-2">
                <span className={cn("text-3xl font-bold font-mono", geralStyle.text)}>
                  {formatPct(geralPct)}
                </span>
                <span className="text-[11px] text-muted-foreground">
                  ({metricMode === "area" ? "ponderado por ha" : "por marcos"})
                </span>
              </div>
              <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
                <div
                  className={cn("h-full rounded-full transition-all duration-300", geralStyle.bar)}
                  style={{ width: `${Math.min(100, Math.max(0, geralPct ?? 0))}%` }}
                />
              </div>
              <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                <span>
                  {resumo.marcos_no_prazo}/{resumo.marcos_avaliados} marcos no prazo
                </span>
                <span className="font-mono">
                  {metricMode === "area"
                    ? `Planos: ${formatPct(resumo.eficiencia_geral_pct)}`
                    : `Área: ${formatPct(resumo.eficiencia_geral_area_pct)}`}
                </span>
              </div>
            </div>

            {/* 2. Aderência de Plantio */}
            <div className="rounded-xl border border-border bg-card p-4 shadow-sm space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-muted-foreground flex items-center gap-1.5">
                  <Sprout className="size-3.5 text-emerald-600 dark:text-emerald-400" />
                  Aderência de Plantio
                </span>
                <span className="text-[10px] text-muted-foreground font-mono">
                  {plantio.avaliados}/{resumo.total_planos_ativos} ({plantio.cobertura_pct}%)
                </span>
              </div>
              <div className="flex items-baseline gap-2">
                <span className={cn("text-3xl font-bold font-mono", plantioStyle.text)}>
                  {formatPct(plantioPct)}
                </span>
                {plantio.desvio_absoluto_medio_dias != null && (
                  <span className="text-[11px] text-muted-foreground font-mono">
                    MAE ±{plantio.desvio_absoluto_medio_dias.toLocaleString("pt-BR", { minimumFractionDigits: 1 })}d
                  </span>
                )}
              </div>
              <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
                <div
                  className={cn("h-full rounded-full transition-all duration-300", plantioStyle.bar)}
                  style={{ width: `${Math.min(100, Math.max(0, plantioPct ?? 0))}%` }}
                />
              </div>
              <div className="flex items-center justify-between text-[10px] gap-1">
                <span className="text-sky-600 dark:text-sky-400 font-medium">
                  Adiant.: {plantio.adiantados}
                </span>
                <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                  No prazo: {plantio.no_prazo}
                </span>
                <span className="text-rose-600 dark:text-rose-400 font-medium">
                  Atras.: {plantio.atrasados}
                </span>
              </div>
            </div>

            {/* 3. Aderência de Colheita */}
            <div className="rounded-xl border border-border bg-card p-4 shadow-sm space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-muted-foreground flex items-center gap-1.5">
                  <Wheat className="size-3.5 text-amber-600 dark:text-amber-400" />
                  Aderência de Colheita
                </span>
                <span className="text-[10px] text-muted-foreground font-mono">
                  {colheita.avaliados}/{resumo.total_planos_ativos} ({colheita.cobertura_pct}%)
                </span>
              </div>
              <div className="flex items-baseline gap-2">
                <span className={cn("text-3xl font-bold font-mono", colheitaStyle.text)}>
                  {formatPct(colheitaPct)}
                </span>
                {colheita.desvio_absoluto_medio_dias != null && (
                  <span className="text-[11px] text-muted-foreground font-mono">
                    MAE ±{colheita.desvio_absoluto_medio_dias.toLocaleString("pt-BR", { minimumFractionDigits: 1 })}d
                  </span>
                )}
              </div>
              <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
                <div
                  className={cn("h-full rounded-full transition-all duration-300", colheitaStyle.bar)}
                  style={{ width: `${Math.min(100, Math.max(0, colheitaPct ?? 0))}%` }}
                />
              </div>
              <div className="flex items-center justify-between text-[10px] gap-1">
                <span className="text-sky-600 dark:text-sky-400 font-medium">
                  Adiant.: {colheita.adiantados}
                </span>
                <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                  No prazo: {colheita.no_prazo}
                </span>
                <span className="text-rose-600 dark:text-rose-400 font-medium">
                  Atras.: {colheita.atrasados}
                </span>
              </div>
            </div>

            {/* 4. Duração do Ciclo (Previsto × Realizado) */}
            <div className="rounded-xl border border-border bg-card p-4 shadow-sm space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-muted-foreground flex items-center gap-1.5">
                  <Clock className="size-3.5 text-violet-600 dark:text-violet-400" />
                  Duração do Ciclo
                </span>
                <span className="text-[10px] text-muted-foreground font-mono">
                  {ciclo.avaliados} completos
                </span>
              </div>
              <div className="flex items-baseline gap-2">
                <span className={cn("text-3xl font-bold font-mono", cicloStyle.text)}>
                  {formatPct(ciclo.eficiencia_pct)}
                </span>
                {ciclo.desvio_medio_dias != null && (
                  <span className="text-[11px] text-muted-foreground font-mono">
                    Viés {formatSignedDays(ciclo.desvio_medio_dias)}
                  </span>
                )}
              </div>
              <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
                <div
                  className={cn("h-full rounded-full transition-all duration-300", cicloStyle.bar)}
                  style={{ width: `${Math.min(100, Math.max(0, ciclo.eficiencia_pct ?? 0))}%` }}
                />
              </div>
              <div className="flex items-center justify-between text-[10px] text-muted-foreground">
                <span>
                  Prev. médio:{" "}
                  <strong className="text-foreground font-mono">
                    {ciclo.duracao_prevista_media_dias != null
                      ? `${ciclo.duracao_prevista_media_dias.toLocaleString("pt-BR", { minimumFractionDigits: 1 })}d`
                      : "—"}
                  </strong>
                </span>
                <span>
                  Real médio:{" "}
                  <strong className="text-foreground font-mono">
                    {ciclo.duracao_real_media_dias != null
                      ? `${ciclo.duracao_real_media_dias.toLocaleString("pt-BR", { minimumFractionDigits: 1 })}d`
                      : "—"}
                  </strong>
                </span>
              </div>
            </div>
          </div>

          {/* Distribuição por Faixas de Desvio (Plantio e Colheita) */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <MarcoDistributionCard
              title="Distribuição de Desvios — Plantio"
              icon={<Sprout className="size-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />}
              marco={plantio}
              metricMode={metricMode}
            />
            <MarcoDistributionCard
              title="Distribuição de Desvios — Colheita"
              icon={<Wheat className="size-3.5 text-amber-600 dark:text-amber-400 shrink-0" />}
              marco={colheita}
              metricMode={metricMode}
            />
          </div>

          {/* Comparativos por Fazenda e por Cultura */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <GroupRankingCard
              title="Eficiência por Fazenda"
              icon={<Building2 className="size-3.5 text-primary shrink-0" />}
              rows={data.por_fazenda}
              type="fazenda"
              metricMode={metricMode}
            />
            <GroupRankingCard
              title="Eficiência por Cultura"
              icon={<Sprout className="size-3.5 text-primary shrink-0" />}
              rows={data.por_cultura}
              type="cultura"
              metricMode={metricMode}
            />
          </div>

          {/* Tabela Drill-Down: Maiores Desvios */}
          <div className="rounded-xl border border-border bg-card p-4 shadow-sm space-y-3.5">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div>
                <h4 className="text-xs font-bold text-foreground uppercase tracking-wider flex items-center gap-1.5">
                  <AlertTriangle className="size-3.5 text-amber-500" />
                  Detalhamento de Desvios (Previsto × Realizado)
                </h4>
                <p className="text-[11px] text-muted-foreground mt-0.5">
                  Exibindo {filteredDetails.length} registro(s)
                  {data.total_detalhes_avaliados > data.detalhes_desvios.length
                    ? ` (top ${data.detalhes_desvios.length} maiores desvios de ${data.total_detalhes_avaliados} avaliados)`
                    : ` de ${data.total_detalhes_avaliados} avaliados`}
                  {" · "}tolerância {resumo.tolerancia_dias === 0 ? "exata (0d)" : `±${resumo.tolerancia_dias}d`}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {/* Filtro rápido de situação */}
                <div className="inline-flex items-center rounded-lg border border-border bg-muted/40 p-0.5 text-[11px] flex-wrap">
                  {(
                    [
                      { id: "fora_prazo", label: `Fora do Prazo (${detailCounts.fora_prazo})` },
                      { id: "atrasados", label: `Atrasados (${detailCounts.atrasados})` },
                      { id: "adiantados", label: `Adiantados (${detailCounts.adiantados})` },
                      { id: "no_prazo", label: `No Prazo (${detailCounts.no_prazo})` },
                      { id: "todos", label: `Todos (${detailCounts.todos})` },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => {
                        setDetailFilter(tab.id);
                        setShowAllDetails(false);
                      }}
                      className={cn(
                        "px-2 py-1 rounded-md font-medium transition-colors cursor-pointer",
                        detailFilter === tab.id
                          ? "bg-background text-foreground shadow-xs"
                          : "text-muted-foreground hover:text-foreground"
                      )}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Busca e Ordenação da Tabela */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="relative flex-1 max-w-sm">
                <Search className="size-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2" />
                <Input
                  value={detailSearch}
                  onChange={(e) => setDetailSearch(e.target.value)}
                  placeholder="Filtrar por fazenda, talhão, cultura ou safra..."
                  className="h-8 pl-8 text-xs"
                />
              </div>

              <div className="flex items-center gap-1.5 text-[11px]">
                <ArrowUpDown className="size-3.5 text-muted-foreground" />
                <span className="text-muted-foreground">Ordenar:</span>
                <select
                  value={detailSort}
                  onChange={(e) => setDetailSort(e.target.value as any)}
                  className="h-8 rounded-md border border-input bg-background px-2 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-ring"
                >
                  <option value="max_desvio">Maior Desvio</option>
                  <option value="plantio">Desvio Plantio</option>
                  <option value="colheita">Desvio Colheita</option>
                  <option value="area">Maior Área (ha)</option>
                </select>
              </div>
            </div>

            {filteredDetails.length === 0 ? (
              <div className="py-8 text-center text-xs text-muted-foreground flex flex-col items-center gap-1.5">
                <CheckCircle2 className="size-5 text-emerald-500" />
                <span>
                  {detailFilter === "fora_prazo"
                    ? "Nenhum planejamento fora do prazo para os filtros e tolerância selecionados!"
                    : "Nenhum registro encontrado para este filtro."}
                </span>
              </div>
            ) : (
              <>
                <div className="overflow-x-auto rounded-lg border border-border">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="bg-muted/50 border-b border-border text-[11px] text-muted-foreground uppercase tracking-wider">
                        <th className="py-2 px-3 text-left font-semibold">Fazenda / Talhão</th>
                        <th className="py-2 px-3 text-left font-semibold">Cultura / Safra</th>
                        <th className="py-2 px-3 text-right font-semibold">Área</th>
                        <th className="py-2 px-3 text-left font-semibold">Plantio (Prev. → Real)</th>
                        <th className="py-2 px-3 text-left font-semibold">Colheita (Prev. → Real)</th>
                        <th className="py-2 px-3 text-left font-semibold">Ciclo</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/70">
                      {visibleDetails.map((item) => (
                        <tr key={item.id} className="hover:bg-muted/25 transition-colors">
                          <td className="py-2.5 px-3 align-top">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="font-semibold text-foreground">
                                {item.talhao_codigo}
                              </span>
                              <StatusBadge status={item.status} className="text-[10px] py-0 px-1.5" />
                            </div>
                            <div className="text-[11px] text-muted-foreground truncate max-w-[220px]">
                              {item.fazenda_nome}
                            </div>
                          </td>
                          <td className="py-2.5 px-3 align-top">
                            <div className="flex items-center gap-1.5 font-medium text-foreground">
                              <span
                                className="size-2 rounded-full shrink-0"
                                style={{ backgroundColor: item.cultura_cor || "#10B981" }}
                              />
                              <span>{item.cultura_nome}</span>
                            </div>
                            <div className="text-[11px] text-muted-foreground">
                              {item.safra_nome}
                              {item.ciclo_nome ? ` · ${item.ciclo_nome}` : ""}
                            </div>
                          </td>
                          <td className="py-2.5 px-3 align-top text-right font-mono font-medium text-foreground whitespace-nowrap">
                            {formatHa(item.area_planejada_ha)}
                          </td>
                          <td className="py-2.5 px-3 align-top whitespace-nowrap">
                            <div className="flex items-center gap-2">
                              <span className="font-mono text-[11px] text-foreground">
                                {formatDateBR(item.data_plantio)} → {formatDateBR(item.data_plantio_real)}
                              </span>
                              <DeviationBadge
                                days={item.desvio_plantio_dias}
                                category={item.classificacao_plantio}
                              />
                            </div>
                          </td>
                          <td className="py-2.5 px-3 align-top whitespace-nowrap">
                            <div className="flex items-center gap-2">
                              <span className="font-mono text-[11px] text-foreground">
                                {formatDateBR(item.data_colheita_prevista)} →{" "}
                                {formatDateBR(item.data_colheita_real)}
                              </span>
                              <DeviationBadge
                                days={item.desvio_colheita_dias}
                                category={item.classificacao_colheita}
                              />
                            </div>
                          </td>
                          <td className="py-2.5 px-3 align-top whitespace-nowrap">
                            {item.duracao_prevista_dias != null && item.duracao_real_dias != null ? (
                              <div className="flex items-center gap-1.5 font-mono text-[11px]">
                                <span className="text-muted-foreground">
                                  {item.duracao_prevista_dias}d → {item.duracao_real_dias}d
                                </span>
                                <span
                                  className={cn(
                                    "font-semibold",
                                    Math.abs(item.desvio_ciclo_dias ?? 0) <= resumo.tolerancia_dias
                                      ? "text-emerald-600 dark:text-emerald-400"
                                      : (item.desvio_ciclo_dias ?? 0) > 0
                                        ? "text-amber-600 dark:text-amber-400"
                                        : "text-sky-600 dark:text-sky-400"
                                  )}
                                >
                                  ({formatSignedDays(item.desvio_ciclo_dias, 0)})
                                </span>
                              </div>
                            ) : (
                              <span className="text-[11px] text-muted-foreground">—</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {filteredDetails.length > 20 && (
                  <div className="flex justify-center pt-1">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setShowAllDetails((v) => !v)}
                      className="h-8 text-xs gap-1.5 cursor-pointer"
                    >
                      {showAllDetails ? (
                        <>
                          <ChevronUp className="size-3.5" />
                          Mostrar apenas os 20 principais
                        </>
                      ) : (
                        <>
                          <ChevronDown className="size-3.5" />
                          Ver todos os {filteredDetails.length} registros
                        </>
                      )}
                    </Button>
                  </div>
                )}
              </>
            )}
          </div>
        </>
      )}
    </div>
  );
}
