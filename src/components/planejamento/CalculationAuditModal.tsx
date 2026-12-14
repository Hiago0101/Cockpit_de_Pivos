import React, { useMemo, useState, useEffect } from "react";
import {
  type FieldEfficiencyResponse,
  type FieldCycleMetricMode,
  type FieldCycleAggregateRow,
  type FieldCyclePlotRow,
  type FieldCyclePlanRecord,
  type FieldCycleExcludedRecord,
  type FieldCycleWindowInfo,
} from "@/services/api";
import { StatusBadge } from "./StatusBadge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Building2,
  Calendar,
  CheckCircle2,
  ChevronRight,
  Clock,
  Download,
  Eye,
  Info,
  Layers,
  MapPin,
  Search,
  Sprout,
} from "lucide-react";

export type AuditLevel = "consolidado" | "empresa" | "fazenda" | "talhao_fisico" | "talhao";

export interface AuditTarget {
  level: AuditLevel;
  id: string;
  /** Quando informado, audita a fotografia exata daquela safra em evolucao_safras.detalhes_por_safra */
  safraId?: string | null;
}

interface CalculationAuditModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  target: AuditTarget | null;
  onNavigateTarget: (next: AuditTarget) => void;
  data: FieldEfficiencyResponse;
  metricMode: FieldCycleMetricMode;
}

function fmtDateBR(iso: string | null | undefined): string {
  if (!iso) return "—";
  const parts = iso.slice(0, 10).split("-");
  if (parts.length !== 3) return iso;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

function fmtNum(val: number | null | undefined, dec = 2): string {
  if (val == null || Number.isNaN(Number(val))) return "—";
  return Number(val).toLocaleString("pt-BR", {
    minimumFractionDigits: dec,
    maximumFractionDigits: dec,
  });
}

function escapeCsvCell(val: unknown): string {
  const s = String(val ?? "");
  if (s.includes(";") || s.includes('"') || s.includes("\n")) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function CalculationAuditModal({
  open,
  onOpenChange,
  target,
  onNavigateTarget,
  data,
  metricMode,
}: CalculationAuditModalProps) {
  const [innerTab, setInnerTab] = useState<"composicao" | "registros" | "excluidos">("composicao");
  const [searchTerm, setSearchTerm] = useState("");

  useEffect(() => {
    if (!target) return;
    setSearchTerm("");
    if (target.level === "talhao") {
      setInnerTab("registros");
    } else {
      setInnerTab("composicao");
    }
  }, [target?.level, target?.id, target?.safraId]);

  const resolved = useMemo(() => {
    if (!target) return null;

    const snapshot =
      target.safraId && data.evolucao_safras?.detalhes_por_safra?.[target.safraId]
        ? data.evolucao_safras.detalhes_por_safra[target.safraId]
        : null;

    const sourceConsolidado: FieldCycleAggregateRow = snapshot
      ? snapshot.consolidado
      : data.resumo_empresa.consolidado;
    const sourceEmpresas: FieldCycleAggregateRow[] = snapshot
      ? snapshot.empresas
      : data.resumo_empresa.empresas;
    const sourceFazendas: FieldCycleAggregateRow[] = snapshot
      ? snapshot.por_fazenda
      : data.por_fazenda;
    const sourceFisicos: FieldCycleAggregateRow[] = snapshot
      ? snapshot.por_talhao_fisico || []
      : data.por_talhao_fisico || [];
    const sourceTalhoes: FieldCyclePlotRow[] = snapshot
      ? snapshot.por_talhao
      : data.por_talhao;
    const sourceExcluidos: FieldCycleExcludedRecord[] = snapshot
      ? snapshot.registros_excluidos
      : data.registros_excluidos;
    const janelas: FieldCycleWindowInfo[] = snapshot
      ? [snapshot.janela]
      : data.contexto.janelas_ativas;

    let title = "";
    let subtitle = "";
    let aggregate: FieldCycleAggregateRow | null = null;
    let plotRow: FieldCyclePlotRow | null = null;
    let childLevel: AuditLevel | null = null;
    let childAggregates: FieldCycleAggregateRow[] = [];
    let childPlots: FieldCyclePlotRow[] = [];
    let scopedPlots: FieldCyclePlotRow[] = [];
    let scopedExcluidos: FieldCycleExcludedRecord[] = [];
    let breadcrumbs: Array<{ label: string; target: AuditTarget }> = [];

    const safraCtx = target.safraId ?? null;

    if (target.level === "consolidado") {
      aggregate = sourceConsolidado;
      title = sourceConsolidado.nome || "Consolidado Geral (Empresa)";
      subtitle = `${sourceConsolidado.fazendas_count ?? sourceFazendas.length} fazenda(s) · ${sourceConsolidado.total_talhoes} talhão(ões)`;
      scopedPlots = sourceTalhoes;
      scopedExcluidos = sourceExcluidos;
      if (sourceEmpresas.length > 1) {
        childLevel = "empresa";
        childAggregates = sourceEmpresas;
      } else {
        childLevel = "fazenda";
        childAggregates = sourceFazendas;
      }
      breadcrumbs = [
        { label: "Consolidado", target: { level: "consolidado", id: "CONSOLIDADO", safraId: safraCtx } },
      ];
    } else if (target.level === "empresa") {
      aggregate =
        sourceEmpresas.find((e) => e.empresa_id === target.id || e.id === target.id) ||
        sourceConsolidado;
      const empId = aggregate.empresa_id || aggregate.id;
      title = aggregate.empresa_nome || aggregate.nome;
      subtitle = `${aggregate.fazendas_count ?? 0} fazenda(s) · ${aggregate.total_talhoes} talhão(ões)`;
      childLevel = "fazenda";
      childAggregates = sourceFazendas.filter((f) => f.empresa_id === empId);
      scopedPlots = sourceTalhoes.filter((t) => t.empresa_id === empId);
      const fazIds = new Set(childAggregates.map((f) => f.fazenda_id || f.id));
      scopedExcluidos = sourceExcluidos.filter((ex) => fazIds.has(ex.fazenda_id));
      breadcrumbs = [
        { label: "Consolidado", target: { level: "consolidado", id: "CONSOLIDADO", safraId: safraCtx } },
        { label: title, target: { level: "empresa", id: empId, safraId: safraCtx } },
      ];
    } else if (target.level === "fazenda") {
      aggregate =
        sourceFazendas.find((f) => f.fazenda_id === target.id || f.id === target.id) || null;
      const fId = aggregate?.fazenda_id || target.id;
      title = aggregate?.fazenda_nome || aggregate?.nome || "Fazenda";
      subtitle = `${aggregate?.empresa_nome || ""} · ${aggregate?.talhoes_fisicos_count ?? 0} talhão(ões) físico(s) · ${aggregate?.total_talhoes ?? 0} lógico(s)`;
      childLevel = "talhao_fisico";
      childAggregates = sourceFisicos.filter((tf) => tf.fazenda_id === fId);
      scopedPlots = sourceTalhoes.filter((t) => t.fazenda_id === fId);
      scopedExcluidos = sourceExcluidos.filter((ex) => ex.fazenda_id === fId);
      breadcrumbs = [
        { label: "Consolidado", target: { level: "consolidado", id: "CONSOLIDADO", safraId: safraCtx } },
        ...(aggregate?.empresa_id && sourceEmpresas.length > 1
          ? [
              {
                label: aggregate.empresa_nome || "Empresa",
                target: { level: "empresa" as AuditLevel, id: aggregate.empresa_id, safraId: safraCtx },
              },
            ]
          : []),
        { label: title, target: { level: "fazenda", id: fId, safraId: safraCtx } },
      ];
    } else if (target.level === "talhao_fisico") {
      aggregate =
        sourceFisicos.find((tf) => tf.talhao_fisico_id === target.id || tf.id === target.id) || null;
      const tfId = aggregate?.talhao_fisico_id || target.id;
      title = aggregate?.talhao_fisico_codigo || aggregate?.nome || "Talhão Físico";
      subtitle = `${aggregate?.fazenda_nome || ""} · ${aggregate?.total_talhoes ?? 0} talhão(ões) lógico(s)`;
      childLevel = "talhao";
      childPlots = sourceTalhoes.filter((t) => t.talhao_fisico_id === tfId);
      scopedPlots = childPlots;
      const codSet = new Set(childPlots.map((p) => p.pivo_talhao_codigo));
      scopedExcluidos = sourceExcluidos.filter(
        (ex) =>
          ex.fazenda_id === (aggregate?.fazenda_id || "") &&
          (codSet.has(ex.pivo_talhao_codigo) || ex.pivo_talhao_codigo === title)
      );
      breadcrumbs = [
        { label: "Consolidado", target: { level: "consolidado", id: "CONSOLIDADO", safraId: safraCtx } },
        ...(aggregate?.empresa_id && sourceEmpresas.length > 1
          ? [
              {
                label: aggregate.empresa_nome || "Empresa",
                target: { level: "empresa" as AuditLevel, id: aggregate.empresa_id, safraId: safraCtx },
              },
            ]
          : []),
        ...(aggregate?.fazenda_id
          ? [
              {
                label: aggregate.fazenda_nome || "Fazenda",
                target: { level: "fazenda" as AuditLevel, id: aggregate.fazenda_id, safraId: safraCtx },
              },
            ]
          : []),
        { label: title, target: { level: "talhao_fisico", id: tfId, safraId: safraCtx } },
      ];
    } else {
      plotRow =
        sourceTalhoes.find((t) => t.row_id === target.id || t.talhao_key === target.id) || null;
      if (plotRow) {
        title = `${plotRow.pivo_talhao_codigo}${plotRow.talhao_fisico_codigo && plotRow.talhao_fisico_codigo !== plotRow.pivo_talhao_codigo ? ` (${plotRow.talhao_fisico_codigo})` : ""}`;
        subtitle = `${plotRow.fazenda_nome} · Safra ${plotRow.safra_nome} (${fmtDateBR(plotRow.janela_inicio)} a ${fmtDateBR(plotRow.janela_fim)})`;
        scopedPlots = [plotRow];
        scopedExcluidos = sourceExcluidos.filter(
          (ex) =>
            ex.fazenda_id === plotRow!.fazenda_id &&
            ex.pivo_talhao_codigo === plotRow!.pivo_talhao_codigo
        );
        breadcrumbs = [
          { label: "Consolidado", target: { level: "consolidado", id: "CONSOLIDADO", safraId: safraCtx } },
          {
            label: plotRow.fazenda_nome,
            target: { level: "fazenda", id: plotRow.fazenda_id, safraId: safraCtx },
          },
          ...(plotRow.talhao_fisico_id
            ? [
                {
                  label: plotRow.talhao_fisico_codigo || "Talhão Físico",
                  target: { level: "talhao_fisico" as AuditLevel, id: plotRow.talhao_fisico_id, safraId: safraCtx },
                },
              ]
            : []),
          { label: plotRow.pivo_talhao_codigo, target: { level: "talhao", id: plotRow.row_id, safraId: safraCtx } },
        ];
      }
    }

    const registros: FieldCyclePlanRecord[] = [];
    for (const p of scopedPlots) {
      registros.push(...p.registros);
    }
    registros.sort((a, b) =>
      (a.fazenda_nome || "").localeCompare(b.fazenda_nome || "") ||
      (a.pivo_talhao_codigo || "").localeCompare(b.pivo_talhao_codigo || "") ||
      (a.data_plantio || "").localeCompare(b.data_plantio || "")
    );

    const idlePlots = scopedPlots.filter((p) => p.ocioso || p.planos_count === 0);

    return {
      title,
      subtitle,
      aggregate,
      plotRow,
      childLevel,
      childAggregates,
      childPlots,
      scopedPlots,
      registros,
      scopedExcluidos,
      idlePlots,
      janelas,
      breadcrumbs,
      safraCtx,
    };
  }, [target, data]);

  const filteredRegistros = useMemo(() => {
    if (!resolved) return [];
    const q = searchTerm.trim().toLowerCase();
    if (!q) return resolved.registros;
    return resolved.registros.filter((r) =>
      [
        r.pivo_talhao_codigo,
        r.talhao_fisico_codigo,
        r.fazenda_nome,
        r.cultura_nome,
        r.variedade_descricao,
        r.ciclo_agricola,
        r.safra_nome,
        r.id_externo,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
        .includes(q)
    );
  }, [resolved, searchTerm]);

  const handleExportCsv = () => {
    if (!resolved) return;
    const headers = [
      "Fazenda",
      "Talhao",
      "Talhao Fisico",
      "Safra Janela",
      "Inicio Safra",
      "Final Safra",
      "Cultura",
      "Ciclo Agricola",
      "Status",
      "Data Plantio",
      "Origem Plantio",
      "Data Colheita",
      "Origem Colheita",
      "Ciclo Total (dias)",
      "Ciclo Total Inclusivo",
      "Dias na Janela",
      "Area Plano (ha)",
      "Area Talhao (ha)",
      "Origem Area",
      "Fator Area",
      "Ciclo Proporcional (Col J)",
      "Ciclo por Colheita (Col K)",
      "Hectares-Ciclo Prop",
      "Hectares-Ciclo Colheita",
    ];
    const rows = resolved.registros.map((r) => [
      r.fazenda_nome,
      r.pivo_talhao_codigo,
      r.talhao_fisico_codigo,
      r.safra_nome,
      fmtDateBR(r.janela_inicio),
      fmtDateBR(r.janela_fim),
      r.cultura_nome,
      r.ciclo_agricola,
      r.status_display,
      fmtDateBR(r.data_plantio),
      r.origem_plantio,
      fmtDateBR(r.data_colheita),
      r.origem_colheita,
      r.ciclo_total_dias,
      r.ciclo_total_inclusivo,
      r.dias_na_janela,
      fmtNum(r.area_planejada_ha, 2),
      fmtNum(r.area_talhao_ha, 2),
      r.origem_area,
      fmtNum(r.fator_area, 4),
      fmtNum(r.ciclo_proporcional, 2),
      fmtNum(r.ciclo_colheita, 2),
      fmtNum(r.hectares_ciclo_proporcional, 2),
      fmtNum(r.hectares_ciclo_colheita, 2),
    ]);

    const csvContent =
      "\uFEFF" +
      [headers, ...rows]
        .map((line) => line.map(escapeCsvCell).join(";"))
        .join("\n");

    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const safeTitle = (resolved.title || "memoria_calculo")
      .replace(/[^a-zA-Z0-9_-]+/g, "_")
      .toLowerCase();
    a.href = url;
    a.download = `memoria_calculo_ciclos_${safeTitle}_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (!target || !resolved) return null;

  const safrasDisponiveis = data.evolucao_safras?.safras || [];
  const isPlot = target.level === "talhao" && resolved.plotRow != null;
  const agg = resolved.aggregate;
  const plot = resolved.plotRow;

  const valProp = isPlot ? plot!.ciclo_proporcional : agg?.ciclo_proporcional ?? 0;
  const valColh = isPlot ? plot!.ciclo_colheita : agg?.ciclo_colheita ?? 0;
  const areaCad = isPlot ? plot!.area_cadastrada_ha : agg?.area_cadastrada_ha ?? 0;
  const haCicloProp = isPlot ? plot!.hectares_ciclo_proporcional : agg?.hectares_ciclo_proporcional ?? 0;
  const haCicloColh = isPlot ? plot!.hectares_ciclo_colheita : agg?.hectares_ciclo_colheita ?? 0;
  const diasDispTotais = isPlot ? plot!.dias_janela : agg?.dias_disponiveis_totais ?? 0;
  const diasOcupTotais = isPlot ? plot!.dias_ocupados_unicos : agg?.dias_ocupados_totais ?? 0;
  const diasOciososTotais = isPlot ? plot!.dias_ociosos : agg?.dias_ociosos_totais ?? 0;
  const taxaOtimPct = isPlot ? plot!.taxa_otimizacao_pct : agg?.taxa_otimizacao_pct ?? 0;
  const taxaOciosPct = isPlot ? plot!.taxa_ociosidade_pct : agg?.taxa_ociosidade_pct ?? 0;
  const taxaOcupAreaPct = isPlot ? plot!.taxa_ocupacao_pct : agg?.taxa_ocupacao_pct ?? 0;
  const totalTalhoesBase = isPlot ? 1 : agg?.total_talhoes ?? 0;

  const totalDiasJanelaRegs = filteredRegistros.reduce((acc, r) => acc + r.dias_na_janela, 0);
  const totalAreaPlanRegs = filteredRegistros.reduce((acc, r) => acc + r.area_planejada_ha, 0);
  const totalPropRegs = filteredRegistros.reduce((acc, r) => acc + r.ciclo_proporcional_exato, 0);
  const totalColhRegs = filteredRegistros.reduce((acc, r) => acc + r.ciclo_colheita_exato, 0);
  const totalHaPropRegs = filteredRegistros.reduce((acc, r) => acc + r.hectares_ciclo_proporcional, 0);
  const totalHaColhRegs = filteredRegistros.reduce((acc, r) => acc + r.hectares_ciclo_colheita, 0);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-6xl max-h-[90vh] flex flex-col p-0 overflow-hidden">
        <DialogHeader className="px-6 pt-5 pb-3 border-b border-border bg-muted/20 shrink-0">
          {/* Breadcrumb + Seletor rápido de safra */}
          <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
            <div className="flex flex-wrap items-center gap-1 text-[11px] text-muted-foreground">
              <Badge variant="outline" className="text-[10px] font-semibold bg-primary/10 text-primary border-primary/25 gap-1">
                <Eye className="size-3" />
                Memória de Cálculo Auditável
              </Badge>
              {resolved.breadcrumbs.map((bc, idx) => (
                <React.Fragment key={`${bc.target.level}-${bc.target.id}-${idx}`}>
                  <ChevronRight className="size-3 text-muted-foreground/60" />
                  <button
                    type="button"
                    onClick={() => onNavigateTarget(bc.target)}
                    className={cn(
                      "hover:text-foreground transition-colors cursor-pointer",
                      idx === resolved.breadcrumbs.length - 1
                        ? "font-semibold text-foreground"
                        : "underline-offset-2 hover:underline"
                    )}
                  >
                    {bc.label}
                  </button>
                </React.Fragment>
              ))}
            </div>

            {safrasDisponiveis.length > 1 && (
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-[11px] text-muted-foreground">Safra:</span>
                <button
                  type="button"
                  onClick={() =>
                    onNavigateTarget({ ...target, safraId: null })
                  }
                  className={cn(
                    "px-2 py-0.5 rounded text-[11px] font-medium border transition-colors cursor-pointer",
                    !target.safraId
                      ? "bg-primary text-primary-foreground border-primary"
                      : "bg-background text-muted-foreground border-border hover:text-foreground"
                  )}
                >
                  Filtro Atual
                </button>
                {safrasDisponiveis.map((sf) => (
                  <button
                    key={sf.id}
                    type="button"
                    onClick={() => {
                      const nextId =
                        target.level === "talhao" && plot
                          ? `${plot.talhao_key}@${sf.id}`
                          : target.id;
                      onNavigateTarget({
                        level: target.level,
                        id: nextId,
                        safraId: sf.id,
                      });
                    }}
                    className={cn(
                      "px-2 py-0.5 rounded text-[11px] font-medium border transition-colors cursor-pointer",
                      target.safraId === sf.id
                        ? "bg-primary text-primary-foreground border-primary"
                        : "bg-background text-muted-foreground border-border hover:text-foreground"
                    )}
                  >
                    {sf.nome}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <DialogTitle className="text-base font-bold flex items-center gap-2">
                {target.level === "talhao" || target.level === "talhao_fisico" ? (
                  <Layers className="size-4 text-primary" />
                ) : target.level === "fazenda" ? (
                  <MapPin className="size-4 text-primary" />
                ) : (
                  <Building2 className="size-4 text-primary" />
                )}
                {resolved.title}
              </DialogTitle>
              <DialogDescription className="text-xs mt-0.5">
                {resolved.subtitle}
              </DialogDescription>
            </div>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleExportCsv}
              disabled={resolved.registros.length === 0}
              className="gap-1.5 text-xs h-8 shrink-0"
            >
              <Download className="size-3.5" />
              Exportar CSV ({resolved.registros.length})
            </Button>
          </div>
        </DialogHeader>

        {/* Corpo com rolagem */}
        <div className="flex-1 overflow-y-auto px-6 py-4 space-y-4">
          {/* Bloco 1: Fórmulas substituídas pelos valores reais */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            {/* Critério A: Proporcional na Janela */}
            <div
              className={cn(
                "rounded-xl border p-3.5 space-y-2",
                metricMode === "proporcional"
                  ? "border-primary/50 bg-primary/5"
                  : "border-border bg-card"
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-foreground flex items-center gap-1.5">
                  <BarChart3 className="size-3.5 text-primary" />
                  Proporcional (Ocupação na Safra)
                </span>
                <span className="text-xl font-bold font-mono text-primary">
                  {fmtNum(valProp, 2)}
                </span>
              </div>

              {isPlot && plot ? (
                <div className="space-y-1 text-[11px] text-muted-foreground">
                  <p className="font-mono text-[11px] bg-background/80 border border-border/70 rounded px-2.5 py-1.5 text-foreground">
                    Σ [ (Dias na Janela ÷ Ciclo Total Inclusivo) × (Área Plano ÷ Área Talhão) ]
                  </p>
                  {plot.registros.length > 0 ? (
                    <p className="text-foreground/90 font-mono text-[11px] break-words">
                      ={" "}
                      {plot.registros
                        .slice(0, 6)
                        .map((r) => `${fmtNum(r.ciclo_proporcional, 2)} (${r.cultura_nome})`)
                        .join(" + ")}
                      {plot.registros.length > 6
                        ? ` + ... (+${plot.registros.length - 6} reg.)`
                        : ""}{" "}
                      = <strong>{fmtNum(plot.ciclo_proporcional, 2)}</strong>
                    </p>
                  ) : (
                    <p>Nenhum registro ativo na janela → 0,00 ciclo.</p>
                  )}
                </div>
              ) : (
                <div className="space-y-1 text-[11px] text-muted-foreground">
                  <p className="font-mono text-[11px] bg-background/80 border border-border/70 rounded px-2.5 py-1.5 text-foreground">
                    Σ(Ciclo_t × Área_t) ÷ Σ(Área Cadastrada_t)
                  </p>
                  <p className="text-foreground/90 font-mono text-[11px]">
                    = <strong>{fmtNum(haCicloProp, 2)} ha-ciclo</strong> ÷{" "}
                    <strong>{fmtNum(areaCad, 2)} ha</strong> ={" "}
                    <strong className="text-primary">{fmtNum(valProp, 2)} ciclos</strong>
                  </p>
                  {agg && (
                    <p className="text-[11px] text-muted-foreground">
                      Média simples entre {agg.total_talhoes} talhão(ões):{" "}
                      <strong className="text-foreground">
                        {fmtNum(agg.ciclo_proporcional_medio_simples, 2)}
                      </strong>{" "}
                      · Ocupação média:{" "}
                      <strong className="text-foreground">
                        {fmtNum(agg.taxa_ocupacao_pct, 1)}%
                      </strong>
                    </p>
                  )}
                </div>
              )}
            </div>

            {/* Critério B: Por Data de Colheita */}
            <div
              className={cn(
                "rounded-xl border p-3.5 space-y-2",
                metricMode === "colheita"
                  ? "border-primary/50 bg-primary/5"
                  : "border-border bg-card"
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-foreground flex items-center gap-1.5">
                  <Calendar className="size-3.5 text-emerald-600 dark:text-emerald-400" />
                  Por Colheita (Colheitas na Safra)
                </span>
                <span className="text-xl font-bold font-mono text-emerald-600 dark:text-emerald-400">
                  {fmtNum(valColh, 2)}
                </span>
              </div>

              {isPlot && plot ? (
                <div className="space-y-1 text-[11px] text-muted-foreground">
                  <p className="font-mono text-[11px] bg-background/80 border border-border/70 rounded px-2.5 py-1.5 text-foreground">
                    Σ [ (1,00 se Colheita ∈ Janela, senão 0,00) × (Área Plano ÷ Área Talhão) ]
                  </p>
                  {plot.registros.length > 0 ? (
                    <p className="text-foreground/90 font-mono text-[11px] break-words">
                      ={" "}
                      {plot.registros
                        .slice(0, 6)
                        .map((r) => `${fmtNum(r.ciclo_colheita, 2)} (${r.cultura_nome})`)
                        .join(" + ")}
                      {plot.registros.length > 6
                        ? ` + ... (+${plot.registros.length - 6} reg.)`
                        : ""}{" "}
                      = <strong>{fmtNum(plot.ciclo_colheita, 2)}</strong>
                    </p>
                  ) : (
                    <p>Nenhum registro com colheita na janela → 0,00 ciclo.</p>
                  )}
                </div>
              ) : (
                <div className="space-y-1 text-[11px] text-muted-foreground">
                  <p className="font-mono text-[11px] bg-background/80 border border-border/70 rounded px-2.5 py-1.5 text-foreground">
                    Σ(Ciclo Colheita_t × Área_t) ÷ Σ(Área Cadastrada_t)
                  </p>
                  <p className="text-foreground/90 font-mono text-[11px]">
                    = <strong>{fmtNum(haCicloColh, 2)} ha-ciclo</strong> ÷{" "}
                    <strong>{fmtNum(areaCad, 2)} ha</strong> ={" "}
                    <strong className="text-emerald-600 dark:text-emerald-400">
                      {fmtNum(valColh, 2)} ciclos
                    </strong>
                  </p>
                  {agg && (
                    <p className="text-[11px] text-muted-foreground">
                      Média simples entre {agg.total_talhoes} talhão(ões):{" "}
                      <strong className="text-foreground">
                        {fmtNum(agg.ciclo_colheita_medio_simples, 2)}
                      </strong>{" "}
                      · ≥ 2 ciclos:{" "}
                      <strong className="text-foreground">
                        {agg.talhoes_2_plus_colheita} ({fmtNum(agg.talhoes_2_plus_colheita_pct, 1)}%)
                      </strong>
                    </p>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Bloco 1B: Ocupação & Taxa de Otimização (Talhão-Dias × Ponderada por Área) */}
          <div className="rounded-xl border border-sky-500/30 bg-sky-500/5 p-3.5 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-foreground flex items-center gap-1.5">
                <Clock className="size-3.5 text-sky-600 dark:text-sky-400" />
                Taxa de Otimização (Talhão-Dias) × Ocupação Ponderada por Área
              </span>
              <div className="flex items-center gap-2">
                <Badge variant="outline" className="font-mono text-xs font-bold bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30">
                  Otimização: {fmtNum(taxaOtimPct, 1)}%
                </Badge>
                <Badge variant="outline" className="font-mono text-xs font-semibold bg-background text-foreground border-border">
                  Pond. Área: {fmtNum(taxaOcupAreaPct, 1)}%
                </Badge>
              </div>
            </div>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5 text-[11px]">
              <div className="rounded-lg border border-border/70 bg-background/80 px-3 py-2 space-y-1">
                <div className="font-semibold text-foreground">
                  1. Taxa de Otimização & Ociosidade (Talhão-Dias)
                </div>
                <p className="font-mono text-[10px] text-muted-foreground">
                  Dias Disponíveis = Σ(Dias da Safra × Talhões) ={" "}
                  <strong className="text-foreground">{diasDispTotais.toLocaleString("pt-BR")}</strong> talhão-dias
                  {totalTalhoesBase > 0 && (
                    <span> ({totalTalhoesBase} talhão(ões))</span>
                  )}
                </p>
                <p className="font-mono text-[11px] text-foreground">
                  Ociosidade = {diasOciososTotais.toLocaleString("pt-BR")} ÷ {diasDispTotais.toLocaleString("pt-BR")} ={" "}
                  <strong className="text-amber-600 dark:text-amber-400">{fmtNum(taxaOciosPct, 1)}%</strong>
                  {" · "}
                  Otimização = ({diasDispTotais.toLocaleString("pt-BR")} − {diasOciososTotais.toLocaleString("pt-BR")}) ÷{" "}
                  {diasDispTotais.toLocaleString("pt-BR")} ={" "}
                  <strong className="text-sky-600 dark:text-sky-400">{fmtNum(taxaOtimPct, 1)}%</strong>
                </p>
              </div>
              <div className="rounded-lg border border-border/70 bg-background/80 px-3 py-2 space-y-1">
                <div className="font-semibold text-foreground">
                  2. Ocupação Temporal Ponderada por Área (ha)
                </div>
                <p className="font-mono text-[10px] text-muted-foreground">
                  Σ(Ocupação_t × Área_t) ÷ Σ(Área Cadastrada_t)
                </p>
                <p className="font-mono text-[11px] text-foreground">
                  Ocupação ponderada sobre {fmtNum(areaCad, 2)} ha ={" "}
                  <strong className="text-primary">{fmtNum(taxaOcupAreaPct, 1)}%</strong>
                  {" · "}
                  Dias ocupados totais:{" "}
                  <strong>{diasOcupTotais.toLocaleString("pt-BR")}d</strong>
                </p>
              </div>
            </div>
          </div>

          {/* Faixa de Critérios e Janela Aplicada */}
          <div className="rounded-lg border border-border bg-muted/30 px-3.5 py-2.5 text-[11px] text-muted-foreground flex flex-wrap items-center gap-x-5 gap-y-1.5">
            <span className="flex items-center gap-1.5">
              <Info className="size-3.5 text-primary shrink-0" />
              <strong className="text-foreground">Janela(s):</strong>{" "}
              {resolved.janelas
                .map(
                  (j) =>
                    `${j.nome} (${fmtDateBR(j.data_inicio)} a ${fmtDateBR(j.data_fim)} · ${j.dias_janela}d)`
                )
                .join(" | ")}
            </span>
            <span>
              <strong className="text-foreground">Datas usadas:</strong> Realizado quando preenchido, senão Previsto
            </span>
            <span>
              <strong className="text-foreground">Base de talhões:</strong> {data.contexto.motivo_base_talhoes}
            </span>
            {isPlot && plot && (
              <span>
                <strong className="text-foreground">Área de referência:</strong>{" "}
                {fmtNum(plot.area_cadastrada_ha, 2)} ha ({plot.origem_area})
              </span>
            )}
          </div>

          {/* Abas internas da Memória de Cálculo */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-2">
            <div className="inline-flex items-center rounded-lg border border-border bg-muted/40 p-1 gap-1">
              {!isPlot && (
                <button
                  type="button"
                  onClick={() => setInnerTab("composicao")}
                  className={cn(
                    "px-3 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer",
                    innerTab === "composicao"
                      ? "bg-background text-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  Composição por{" "}
                  {resolved.childLevel === "empresa"
                    ? "Empresa"
                    : resolved.childLevel === "fazenda"
                      ? "Fazenda"
                      : resolved.childLevel === "talhao_fisico"
                        ? "Talhão Físico"
                        : "Talhão Lógico"}{" "}
                  (
                  {resolved.childLevel === "talhao"
                    ? resolved.childPlots.length
                    : resolved.childAggregates.length}
                  )
                </button>
              )}
              <button
                type="button"
                onClick={() => setInnerTab("registros")}
                className={cn(
                  "px-3 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer",
                  innerTab === "registros"
                    ? "bg-background text-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                Registros Usados no Cálculo ({resolved.registros.length})
              </button>
              <button
                type="button"
                onClick={() => setInnerTab("excluidos")}
                className={cn(
                  "px-3 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer flex items-center gap-1.5",
                  innerTab === "excluidos"
                    ? "bg-background text-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                Fora do Cálculo / Ociosos
                <Badge
                  variant="outline"
                  className="text-[10px] py-0 px-1.5 font-mono"
                >
                  {resolved.scopedExcluidos.length + resolved.idlePlots.length}
                </Badge>
              </button>
            </div>

            {innerTab === "registros" && (
              <div className="relative w-full sm:w-64">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Filtrar talhão, cultura, ciclo..."
                  className="h-8 pl-8 text-xs"
                />
              </div>
            )}
          </div>

          {/* Conteúdo da Aba 1: Composição por Nível (Drill-Down) */}
          {innerTab === "composicao" && !isPlot && (
            <div className="rounded-xl border border-border overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-muted/50 border-b border-border text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                  <tr>
                    <th className="px-3 py-2.5">
                      {resolved.childLevel === "empresa"
                        ? "Empresa"
                        : resolved.childLevel === "fazenda"
                          ? "Fazenda"
                          : resolved.childLevel === "talhao_fisico"
                            ? "Talhão Físico"
                            : "Talhão Lógico"}
                    </th>
                    <th className="px-3 py-2.5 text-right">Área Cad. (ha)</th>
                    <th className="px-3 py-2.5 text-right">Peso Base</th>
                    <th className="px-3 py-2.5 text-right">Otimiz. / Ocios.</th>
                    <th className="px-3 py-2.5 text-right">ha-ciclo (Prop.)</th>
                    <th className="px-3 py-2.5 text-right">Ciclo Prop.</th>
                    <th className="px-3 py-2.5 text-right">Ciclo Colheita</th>
                    <th className="px-3 py-2.5 text-right">Detalhar</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {resolved.childLevel === "talhao"
                    ? resolved.childPlots.map((p) => {
                        const peso = areaCad > 0 ? (p.area_cadastrada_ha / areaCad) * 100 : 0;
                        return (
                          <tr key={p.row_id} className="hover:bg-muted/30">
                            <td className="px-3 py-2">
                              <div className="font-semibold text-foreground flex items-center gap-1.5">
                                {p.pivo_talhao_codigo}
                                {p.ocioso && (
                                  <Badge variant="outline" className="text-[9px] py-0 px-1 text-muted-foreground">
                                    Ocioso
                                  </Badge>
                                )}
                              </div>
                              <div className="text-[10px] text-muted-foreground">
                                {p.talhao_fisico_codigo ? `${p.talhao_fisico_codigo} · ` : ""}
                                {p.safra_nome} · {p.planos_count} reg.
                              </div>
                            </td>
                            <td className="px-3 py-2 text-right font-mono">{fmtNum(p.area_cadastrada_ha, 2)}</td>
                            <td className="px-3 py-2 text-right font-mono text-muted-foreground">{fmtNum(peso, 1)}%</td>
                            <td className="px-3 py-2 text-right font-mono">
                              <div>{fmtNum(p.taxa_otimizacao_pct, 1)}%</div>
                              <div className="text-[9px] text-muted-foreground">
                                {p.dias_ocupados_unicos}d ocup. · {p.dias_ociosos}d ocios.
                              </div>
                            </td>
                            <td className="px-3 py-2 text-right font-mono">{fmtNum(p.hectares_ciclo_proporcional, 2)}</td>
                            <td className="px-3 py-2 text-right font-mono font-bold text-primary">
                              {fmtNum(p.ciclo_proporcional, 2)}
                            </td>
                            <td className="px-3 py-2 text-right font-mono font-bold text-emerald-600 dark:text-emerald-400">
                              {fmtNum(p.ciclo_colheita, 2)}
                            </td>
                            <td className="px-3 py-2 text-right">
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                className="h-7 px-2 text-xs gap-1 text-primary"
                                onClick={() =>
                                  onNavigateTarget({
                                    level: "talhao",
                                    id: p.row_id,
                                    safraId: resolved.safraCtx,
                                  })
                                }
                              >
                                Auditar
                                <ArrowRight className="size-3" />
                              </Button>
                            </td>
                          </tr>
                        );
                      })
                    : resolved.childAggregates.map((row) => {
                        const peso = areaCad > 0 ? (row.area_cadastrada_ha / areaCad) * 100 : 0;
                        const rowId =
                          resolved.childLevel === "empresa"
                            ? row.empresa_id || row.id
                            : resolved.childLevel === "fazenda"
                              ? row.fazenda_id || row.id
                              : row.talhao_fisico_id || row.id;
                        return (
                          <tr key={rowId} className="hover:bg-muted/30">
                            <td className="px-3 py-2">
                              <div className="font-semibold text-foreground">{row.nome}</div>
                              <div className="text-[10px] text-muted-foreground">
                                {row.talhoes_com_cultivo}/{row.total_talhoes} talhões ativos · {row.total_planos} planos
                              </div>
                            </td>
                            <td className="px-3 py-2 text-right font-mono">{fmtNum(row.area_cadastrada_ha, 2)}</td>
                            <td className="px-3 py-2 text-right font-mono text-muted-foreground">{fmtNum(peso, 1)}%</td>
                            <td className="px-3 py-2 text-right font-mono">
                              <div>{fmtNum(row.taxa_otimizacao_pct, 1)}%</div>
                              <div className="text-[9px] text-muted-foreground">
                                Pond: {fmtNum(row.taxa_ocupacao_pct, 1)}% · {row.dias_ociosos_totais}d oc.
                              </div>
                            </td>
                            <td className="px-3 py-2 text-right font-mono">{fmtNum(row.hectares_ciclo_proporcional, 2)}</td>
                            <td className="px-3 py-2 text-right font-mono font-bold text-primary">
                              {fmtNum(row.ciclo_proporcional, 2)}
                            </td>
                            <td className="px-3 py-2 text-right font-mono font-bold text-emerald-600 dark:text-emerald-400">
                              {fmtNum(row.ciclo_colheita, 2)}
                            </td>
                            <td className="px-3 py-2 text-right">
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                className="h-7 px-2 text-xs gap-1 text-primary"
                                onClick={() =>
                                  onNavigateTarget({
                                    level: resolved.childLevel!,
                                    id: rowId,
                                    safraId: resolved.safraCtx,
                                  })
                                }
                              >
                                Auditar
                                <ArrowRight className="size-3" />
                              </Button>
                            </td>
                          </tr>
                        );
                      })}
                </tbody>
                <tfoot className="bg-muted/50 border-t-2 border-border font-semibold text-xs">
                  <tr>
                    <td className="px-3 py-2.5">TOTAL PONDERADO</td>
                    <td className="px-3 py-2.5 text-right font-mono">{fmtNum(areaCad, 2)}</td>
                    <td className="px-3 py-2.5 text-right font-mono">100,0%</td>
                    <td className="px-3 py-2.5 text-right font-mono">
                      <div>{fmtNum(taxaOtimPct, 1)}%</div>
                      <div className="text-[9px] font-normal text-muted-foreground">
                        Pond: {fmtNum(taxaOcupAreaPct, 1)}%
                      </div>
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono">{fmtNum(haCicloProp, 2)}</td>
                    <td className="px-3 py-2.5 text-right font-mono font-bold text-primary">
                      {fmtNum(valProp, 2)}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono font-bold text-emerald-600 dark:text-emerald-400">
                      {fmtNum(valColh, 2)}
                    </td>
                    <td className="px-3 py-2.5" />
                  </tr>
                </tfoot>
              </table>
            </div>
          )}

          {/* Conteúdo da Aba 2: Registros Usados no Cálculo (Espelho da Planilha) */}
          {innerTab === "registros" && (
            <div className="rounded-xl border border-border overflow-x-auto">
              {filteredRegistros.length === 0 ? (
                <div className="p-8 text-center text-xs text-muted-foreground">
                  Nenhum registro de planejamento ativo utilizado neste recorte.
                </div>
              ) : (
                <table className="w-full text-left text-xs">
                  <thead className="bg-muted/50 border-b border-border text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                    <tr>
                      <th className="px-3 py-2.5">Talhão / Fazenda</th>
                      <th className="px-3 py-2.5">Cultura / Ciclo</th>
                      <th className="px-3 py-2.5">Janela Safra</th>
                      <th className="px-3 py-2.5">Plantio → Colheita</th>
                      <th className="px-3 py-2.5 text-right">Ciclo Total</th>
                      <th className="px-3 py-2.5 text-right">Dias Janela</th>
                      <th className="px-3 py-2.5 text-right">Área (Plan. / Talh.)</th>
                      <th className="px-3 py-2.5 text-right">Ciclo Prop.</th>
                      <th className="px-3 py-2.5 text-right">Ciclo Colh.</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {filteredRegistros.map((r) => (
                      <tr key={`${r.plano_id}-${r.safra_id}`} className="hover:bg-muted/30">
                        <td className="px-3 py-2">
                          <div className="font-semibold text-foreground">
                            {r.pivo_talhao_codigo}
                          </div>
                          <div className="text-[10px] text-muted-foreground truncate max-w-[150px]" title={r.fazenda_nome}>
                            {r.fazenda_nome}
                          </div>
                        </td>
                        <td className="px-3 py-2">
                          <div className="font-medium text-foreground flex items-center gap-1.5">
                            <Sprout className="size-3 text-primary shrink-0" />
                            <span>{r.cultura_nome}</span>
                          </div>
                          <div className="flex items-center gap-1 mt-0.5 flex-wrap">
                            <span
                              className="inline-flex items-center px-1.5 py-0 rounded text-[9px] font-semibold border"
                              style={{
                                borderColor: `${r.ciclo_agricola_cor}55`,
                                backgroundColor: `${r.ciclo_agricola_cor}18`,
                                color: r.ciclo_agricola_cor,
                              }}
                            >
                              {r.ciclo_agricola}
                            </span>
                            <StatusBadge status={r.status as any} className="text-[9px] py-0 px-1" />
                          </div>
                        </td>
                        <td className="px-3 py-2 whitespace-nowrap">
                          <div className="font-medium text-foreground">{r.safra_nome}</div>
                          <div className="text-[10px] text-muted-foreground">
                            {fmtDateBR(r.janela_inicio)} → {fmtDateBR(r.janela_fim)}
                          </div>
                        </td>
                        <td className="px-3 py-2 whitespace-nowrap">
                          <div className="font-mono text-[11px] text-foreground">
                            {fmtDateBR(r.data_plantio)} → {fmtDateBR(r.data_colheita)}
                          </div>
                          <div className="flex items-center gap-1 mt-0.5 text-[9px]">
                            <span className="px-1 rounded bg-muted text-muted-foreground">
                              P: {r.origem_plantio === "REAL" ? "Real" : "Prev."}
                            </span>
                            <span className="px-1 rounded bg-muted text-muted-foreground">
                              C: {r.origem_colheita === "REAL" ? "Real" : "Prev."}
                            </span>
                            {r.cruza_safra && (
                              <span className="px-1 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300 font-semibold">
                                Cruza safra
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-3 py-2 text-right font-mono whitespace-nowrap">
                          <div>{r.ciclo_total_dias}d</div>
                          <div className="text-[9px] text-muted-foreground">
                            ({r.ciclo_total_inclusivo} incl.)
                          </div>
                        </td>
                        <td className="px-3 py-2 text-right font-mono font-semibold whitespace-nowrap">
                          <div>{r.dias_na_janela}d</div>
                          <div className="text-[9px] text-muted-foreground">
                            {fmtNum(r.fator_temporal_proporcional * 100, 1)}%
                          </div>
                        </td>
                        <td className="px-3 py-2 text-right font-mono whitespace-nowrap">
                          <div className={cn(r.alerta_area_excedida && "text-red-600 dark:text-red-400 font-semibold")}>
                            {fmtNum(r.area_planejada_ha, 2)} / {fmtNum(r.area_talhao_ha, 2)}
                          </div>
                          <div className="text-[9px] text-muted-foreground">
                            Fator: {fmtNum(r.fator_area, 2)}×
                          </div>
                        </td>
                        <td
                          className="px-3 py-2 text-right font-mono font-bold text-primary whitespace-nowrap"
                          title={`(${r.dias_na_janela} ÷ ${r.ciclo_total_inclusivo}) × ${fmtNum(r.fator_area, 4)} = ${fmtNum(r.ciclo_proporcional_exato, 4)}`}
                        >
                          <div>{fmtNum(r.ciclo_proporcional, 2)}</div>
                          <div className="text-[9px] font-normal text-muted-foreground">
                            {r.dias_na_janela}/{r.ciclo_total_inclusivo}
                            {Math.abs(r.fator_area - 1) > 0.005 ? `×${fmtNum(r.fator_area, 2)}` : ""}
                          </div>
                        </td>
                        <td
                          className="px-3 py-2 text-right font-mono font-bold text-emerald-600 dark:text-emerald-400 whitespace-nowrap"
                          title={
                            r.colheita_na_janela
                              ? `Colheita dentro da janela: 1,00 × ${fmtNum(r.fator_area, 4)}`
                              : "Colheita fora da janela: 0,00"
                          }
                        >
                          <div>{fmtNum(r.ciclo_colheita, 2)}</div>
                          <div className="text-[9px] font-normal text-muted-foreground">
                            {r.colheita_na_janela ? "Colhe na janela" : "Colhe fora"}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot className="bg-muted/50 border-t-2 border-border font-semibold text-xs">
                    <tr>
                      <td colSpan={5} className="px-3 py-2.5">
                        TOTAL DOS {filteredRegistros.length} REGISTRO(S) LISTADOS
                        {!isPlot && areaCad > 0 && (
                          <span className="ml-2 font-normal text-muted-foreground">
                            (ha-ciclo Prop.: {fmtNum(totalHaPropRegs, 2)} · Colh.: {fmtNum(totalHaColhRegs, 2)})
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono">{totalDiasJanelaRegs}d</td>
                      <td className="px-3 py-2.5 text-right font-mono">{fmtNum(totalAreaPlanRegs, 2)} ha</td>
                      <td className="px-3 py-2.5 text-right font-mono font-bold text-primary">
                        {isPlot ? fmtNum(totalPropRegs, 2) : fmtNum(valProp, 2)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono font-bold text-emerald-600 dark:text-emerald-400">
                        {isPlot ? fmtNum(totalColhRegs, 2) : fmtNum(valColh, 2)}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              )}
            </div>
          )}

          {/* Conteúdo da Aba 3: Registros Excluídos e Talhões Ociosos */}
          {innerTab === "excluidos" && (
            <div className="space-y-4">
              {/* Planos fora do cálculo */}
              <div className="space-y-2">
                <h5 className="text-xs font-bold text-foreground flex items-center gap-1.5">
                  <AlertTriangle className="size-3.5 text-amber-500" />
                  Planejamentos desconsiderados no cálculo ({resolved.scopedExcluidos.length})
                </h5>
                {resolved.scopedExcluidos.length === 0 ? (
                  <div className="rounded-lg border border-border bg-muted/20 p-4 text-xs text-muted-foreground flex items-center gap-2">
                    <CheckCircle2 className="size-4 text-emerald-500" />
                    Nenhum planejamento com pendência ou exclusão neste recorte.
                  </div>
                ) : (
                  <div className="rounded-xl border border-border overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-muted/50 border-b border-border text-[10px] font-semibold uppercase text-muted-foreground">
                        <tr>
                          <th className="px-3 py-2">Talhão / Fazenda</th>
                          <th className="px-3 py-2">Cultura</th>
                          <th className="px-3 py-2">Status</th>
                          <th className="px-3 py-2">Plantio → Colheita</th>
                          <th className="px-3 py-2 text-right">Área (ha)</th>
                          <th className="px-3 py-2">Motivo da Exclusão</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {resolved.scopedExcluidos.map((ex, idx) => (
                          <tr key={`${ex.plano_id}-${idx}`}>
                            <td className="px-3 py-2">
                              <div className="font-semibold">{ex.pivo_talhao_codigo}</div>
                              <div className="text-[10px] text-muted-foreground">{ex.fazenda_nome}</div>
                            </td>
                            <td className="px-3 py-2">{ex.cultura_nome || "—"}</td>
                            <td className="px-3 py-2">{ex.status_display}</td>
                            <td className="px-3 py-2 font-mono text-[11px]">
                              {fmtDateBR(ex.data_plantio)} → {fmtDateBR(ex.data_colheita)}
                            </td>
                            <td className="px-3 py-2 text-right font-mono">{fmtNum(ex.area_planejada_ha, 2)}</td>
                            <td className="px-3 py-2 text-amber-700 dark:text-amber-300 font-medium">
                              {ex.motivo}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* Talhões ativos vigentes sem planejamento (entram como 0,00 no denominador) */}
              <div className="space-y-2">
                <h5 className="text-xs font-bold text-foreground flex items-center gap-1.5">
                  <Clock className="size-3.5 text-slate-500" />
                  Talhões vigentes sem planejamento na janela ({resolved.idlePlots.length})
                </h5>
                {resolved.idlePlots.length === 0 ? (
                  <div className="rounded-lg border border-border bg-muted/20 p-4 text-xs text-muted-foreground">
                    Nenhum talhão ocioso (0,00 ciclo) na base atual.
                  </div>
                ) : (
                  <div className="rounded-xl border border-border overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-muted/50 border-b border-border text-[10px] font-semibold uppercase text-muted-foreground">
                        <tr>
                          <th className="px-3 py-2">Talhão</th>
                          <th className="px-3 py-2">Fazenda</th>
                          <th className="px-3 py-2">Safra</th>
                          <th className="px-3 py-2 text-right">Área Cadastrada (ha)</th>
                          <th className="px-3 py-2">Impacto no Cálculo</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {resolved.idlePlots.map((ip) => (
                          <tr key={ip.row_id}>
                            <td className="px-3 py-2 font-semibold">{ip.pivo_talhao_codigo}</td>
                            <td className="px-3 py-2">{ip.fazenda_nome}</td>
                            <td className="px-3 py-2">{ip.safra_nome}</td>
                            <td className="px-3 py-2 text-right font-mono">{fmtNum(ip.area_cadastrada_ha, 2)}</td>
                            <td className="px-3 py-2 text-muted-foreground">
                              Entra com 0,00 ciclo e soma {fmtNum(ip.area_cadastrada_ha, 2)} ha no denominador
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
