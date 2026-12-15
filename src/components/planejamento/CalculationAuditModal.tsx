import React, { Fragment, useMemo, useState, useEffect } from "react";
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
  ChevronDown,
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

export type AuditInnerTab = "composicao" | "registros" | "ociosidade" | "excluidos";

export interface AuditTarget {
  level: AuditLevel;
  id: string;
  /** Quando informado, audita a fotografia exata daquela safra em evolucao_safras.detalhes_por_safra */
  safraId?: string | null;
  initialTab?: AuditInnerTab;
}

export function getUnitTerms(isOnlyPivot: boolean) {
  if (isOnlyPivot) {
    return {
      singular: "Pivô",
      plural: "Pivôs",
      singularLower: "pivô",
      pluralLower: "pivôs",
      singularPluralLower: "pivô(s)",
      fisico: "Pivô Físico",
      fisicos: "Pivôs Físicos",
      fisicoLower: "pivô físico",
      fisicosLower: "pivô(s) físico(s)",
      logico: "Pivô Lógico",
      logicos: "Pivôs Lógicos",
      logicoLower: "pivô lógico",
      doSingular: "do pivô",
      dosPlural: "dos pivôs",
      dosPluralCap: "dos Pivôs",
      todosFisicos: "Todos os pivôs físicos",
      semPlanejamento: "Incluir pivôs sem planejamento (0,00)",
    };
  }
  return {
    singular: "Talhão",
    plural: "Talhões",
    singularLower: "talhão",
    pluralLower: "talhões",
    singularPluralLower: "talhão(ões)",
    fisico: "Talhão Físico",
    fisicos: "Talhões Físicos",
    fisicoLower: "talhão físico",
    fisicosLower: "talhão(ões) físico(s)",
    logico: "Talhão Lógico",
    logicos: "Talhões Lógicos",
    logicoLower: "talhão lógico",
    doSingular: "do talhão",
    dosPlural: "dos talhões",
    dosPluralCap: "dos Talhões",
    todosFisicos: "Todos os talhões físicos",
    semPlanejamento: "Incluir talhões sem planejamento (0,00)",
  };
}

interface CalculationAuditModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  target: AuditTarget | null;
  onNavigateTarget: (next: AuditTarget) => void;
  data: FieldEfficiencyResponse;
  metricMode: FieldCycleMetricMode;
  isOnlyPivot?: boolean;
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
  isOnlyPivot = false,
}: CalculationAuditModalProps) {
  const t = useMemo(() => getUnitTerms(isOnlyPivot), [isOnlyPivot]);
  const [innerTab, setInnerTab] = useState<AuditInnerTab>("composicao");
  const [searchTerm, setSearchTerm] = useState("");
  const [expandedCycleKeys, setExpandedCycleKeys] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (!target) return;
    setSearchTerm("");
    setExpandedCycleKeys({});
    if (target.initialTab) {
      if (target.initialTab === "composicao" && target.level === "talhao") {
        setInnerTab("registros");
      } else {
        setInnerTab(target.initialTab);
      }
      return;
    }
    if (target.level === "talhao") {
      setInnerTab("registros");
    } else {
      setInnerTab("composicao");
    }
  }, [target?.level, target?.id, target?.safraId, target?.initialTab]);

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
      subtitle = `${sourceConsolidado.fazendas_count ?? sourceFazendas.length} fazenda(s) · ${sourceConsolidado.total_talhoes} ${t.singularPluralLower}`;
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
      subtitle = `${aggregate.fazendas_count ?? 0} fazenda(s) · ${aggregate.total_talhoes} ${t.singularPluralLower}`;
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
      subtitle = `${aggregate?.empresa_nome || ""} · ${aggregate?.talhoes_fisicos_count ?? 0} ${t.fisicosLower} · ${aggregate?.total_talhoes ?? 0} lógico(s)`;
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
      title = aggregate?.talhao_fisico_codigo || aggregate?.nome || t.fisico;
      subtitle = `${aggregate?.fazenda_nome || ""} · ${aggregate?.total_talhoes ?? 0} ${t.singularPluralLower} lógico(s)`;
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

    // Lista detalhada de TODAS as janelas ociosas no recorte (ordenada da maior para a menor)
    const janelasOciosas: Array<{
      key: string;
      row_id: string;
      pivo_talhao_codigo: string;
      talhao_fisico_codigo: string;
      fazenda_nome: string;
      safra_nome: string;
      inicio: string;
      fim: string;
      dias: number;
      tipo: string;
      dias_janela: number;
      pct_safra: number;
    }> = [];
    for (const p of scopedPlots) {
      const gaps = p.periodos_ociosos || [];
      for (let i = 0; i < gaps.length; i++) {
        const g = gaps[i];
        janelasOciosas.push({
          key: `${p.row_id}-${i}-${g.inicio}`,
          row_id: p.row_id,
          pivo_talhao_codigo: p.pivo_talhao_codigo,
          talhao_fisico_codigo: p.talhao_fisico_codigo,
          fazenda_nome: p.fazenda_nome,
          safra_nome: p.safra_nome,
          inicio: g.inicio,
          fim: g.fim,
          dias: g.dias,
          tipo: g.tipo,
          dias_janela: p.dias_janela,
          pct_safra: p.dias_janela > 0 ? Math.round((g.dias / p.dias_janela) * 1000) / 10 : 0,
        });
      }
    }
    janelasOciosas.sort((a, b) => b.dias - a.dias || a.fazenda_nome.localeCompare(b.fazenda_nome));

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
      janelasOciosas,
      janelas,
      breadcrumbs,
      safraCtx,
    };
  }, [target, data]);

  const filteredOciosas = useMemo(() => {
    if (!resolved) return [];
    const q = searchTerm.trim().toLowerCase();
    if (!q) return resolved.janelasOciosas;
    return resolved.janelasOciosas.filter((g) =>
      [g.pivo_talhao_codigo, g.talhao_fisico_codigo, g.fazenda_nome, g.safra_nome, g.tipo]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
        .includes(q)
    );
  }, [resolved, searchTerm]);

  const filteredRegistros = useMemo(() => {
    if (!resolved) return [];
    const q = searchTerm.trim().toLowerCase();
    if (!q) return resolved.registros;
    return resolved.registros.filter((r) => {
      const detalhesTxt = (r.planos_detalhe || [])
        .map((d) => `${d.cultura_nome} ${d.variedade_descricao || ""} ${d.parceiro_nome || ""}`)
        .join(" ");
      return [
        r.pivo_talhao_codigo,
        r.talhao_fisico_codigo,
        r.fazenda_nome,
        r.cultura_nome,
        r.variedade_descricao,
        r.ciclo_agricola,
        r.safra_nome,
        r.id_externo,
        detalhesTxt,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
        .includes(q);
    });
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
      "Ciclo Agricola",
      "Qtd Planejamentos no Ciclo",
      "Culturas / Variedades",
      "Status",
      "Menor Data Plantio",
      "Origem Plantio",
      "Maior Data Colheita",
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
      r.ciclo_agricola,
      r.qtd_planos ?? (r.planos_detalhe?.length || 1),
      (r.planos_detalhe && r.planos_detalhe.length > 0
        ? r.planos_detalhe
            .map((d) =>
              d.variedade_descricao
                ? `${d.cultura_nome} (${d.variedade_descricao})`
                : d.cultura_nome
            )
            .join(" | ")
        : r.cultura_nome),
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
  const activeWindows = data.contexto.janelas_ativas || [];
  const singleActiveSafraId =
    activeWindows.length === 1 &&
    safrasDisponiveis.some((s) => s.id === activeWindows[0].id)
      ? activeWindows[0].id
      : null;
  const effectiveSafraId = target.safraId || singleActiveSafraId;
  const showFiltroAtualBtn = !singleActiveSafraId;

  const isPlot = target.level === "talhao" && resolved.plotRow != null;
  const agg = resolved.aggregate;
  const plot = resolved.plotRow;

  const valProp = isPlot ? plot!.ciclo_proporcional : agg?.ciclo_proporcional ?? 0;
  const valColh = isPlot ? plot!.ciclo_colheita : agg?.ciclo_colheita ?? 0;
  const somaCiclosProp = isPlot ? plot!.ciclo_proporcional : agg?.soma_ciclos_proporcional ?? 0;
  const somaCiclosColh = isPlot ? plot!.ciclo_colheita : agg?.soma_ciclos_colheita ?? 0;
  const diasDispTotais = isPlot ? plot!.dias_janela : agg?.dias_disponiveis_totais ?? 0;
  const diasOcupTotais = isPlot ? plot!.dias_ocupados_unicos : agg?.dias_ocupados_totais ?? 0;
  const diasOciososTotais = isPlot ? plot!.dias_ociosos : agg?.dias_ociosos_totais ?? 0;
  const mediaDiasOcup = isPlot ? plot!.dias_ocupados_unicos : agg?.media_dias_ocupados ?? 0;
  const mediaDiasOciosos = isPlot ? plot!.dias_ociosos : agg?.media_dias_ociosos ?? 0;
  const mediaDiasJanela = isPlot ? plot!.dias_janela : agg?.media_dias_janela ?? 0;
  const taxaOtimPct = isPlot ? plot!.taxa_otimizacao_pct : agg?.taxa_otimizacao_pct ?? 0;
  const taxaOciosPct = isPlot ? plot!.taxa_ociosidade_pct : agg?.taxa_ociosidade_pct ?? 0;
  const taxaOcupPct = isPlot ? plot!.taxa_ocupacao_pct : agg?.taxa_ocupacao_pct ?? 0;
  const totalTalhoesBase = isPlot ? 1 : agg?.total_talhoes ?? 0;

  const totalDiasJanelaRegs = filteredRegistros.reduce((acc, r) => acc + r.dias_na_janela, 0);
  const totalAreaPlanRegs = filteredRegistros.reduce((acc, r) => acc + r.area_planejada_ha, 0);
  const totalPropRegs = filteredRegistros.reduce((acc, r) => acc + r.ciclo_proporcional_exato, 0);
  const totalColhRegs = filteredRegistros.reduce((acc, r) => acc + r.ciclo_colheita_exato, 0);
  const totalDiasOciososTab = filteredOciosas.reduce((acc, g) => acc + g.dias, 0);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[96vw] max-w-[96vw] sm:max-w-[95vw] xl:max-w-[1400px] 2xl:max-w-[1560px] max-h-[92vh] flex flex-col p-0 overflow-hidden">
        <DialogHeader className="px-5 pt-4 pb-3 border-b border-border bg-muted/20 shrink-0 space-y-2.5">
          {/* Linha 1: Breadcrumb (com margem direita livre do botão X de fechar) */}
          <div className="flex flex-wrap items-center gap-1 text-[11px] text-muted-foreground pr-10">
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

          {/* Linha 2: Título + Exportar CSV */}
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

          {/* Linha 3: Seletor de Safra em linha própria (sem conflitar com o botão X) */}
          {safrasDisponiveis.length > 1 && (
            <div className="flex items-center gap-1.5 flex-wrap pt-2 border-t border-border/60">
              <span className="text-[11px] font-semibold text-muted-foreground mr-0.5 flex items-center gap-1">
                <Calendar className="size-3 text-primary" />
                Safra:
              </span>
              {showFiltroAtualBtn && (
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
                  Filtro Atual ({activeWindows.length} safras)
                </button>
              )}
              {safrasDisponiveis.map((sf) => {
                const isSelected = effectiveSafraId === sf.id;
                return (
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
                        initialTab: innerTab,
                      });
                    }}
                    className={cn(
                      "px-2 py-0.5 rounded text-[11px] font-medium border transition-colors cursor-pointer",
                      isSelected
                        ? "bg-primary text-primary-foreground border-primary shadow-2xs"
                        : "bg-background text-muted-foreground border-border hover:text-foreground"
                    )}
                  >
                    {sf.nome}
                  </button>
                );
              })}
            </div>
          )}
        </DialogHeader>

        {/* Corpo com rolagem */}
        <div className="flex-1 min-w-0 overflow-y-auto overflow-x-hidden px-5 py-4 space-y-4">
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
                    Σ por Ciclo (Dias na Janela ÷ Ciclo Total Inclusivo)
                  </p>
                  {plot.registros.length > 0 ? (
                    <p className="text-foreground/90 font-mono text-[11px] break-words">
                      ={" "}
                      {plot.registros
                        .slice(0, 6)
                        .map((r) => `${fmtNum(r.ciclo_proporcional, 2)} (${r.ciclo_agricola})`)
                        .join(" + ")}
                      {plot.registros.length > 6
                        ? ` + ... (+${plot.registros.length - 6} ciclos)`
                        : ""}{" "}
                      = <strong>{fmtNum(plot.ciclo_proporcional, 2)}</strong>
                    </p>
                  ) : (
                    <p>Nenhum ciclo ativo na janela → 0,00 ciclo.</p>
                  )}
                </div>
              ) : (
                <div className="space-y-1 text-[11px] text-muted-foreground">
                  <p className="font-mono text-[11px] bg-background/80 border border-border/70 rounded px-2.5 py-1.5 text-foreground">
                    Σ(Ciclos {t.dosPluralCap}) ÷ Qtd. de {t.plural}
                  </p>
                  <p className="text-foreground/90 font-mono text-[11px]">
                    = <strong>{fmtNum(somaCiclosProp, 2)} ciclos</strong> ÷{" "}
                    <strong>{totalTalhoesBase} {t.singularPluralLower}</strong> ={" "}
                    <strong className="text-primary">{fmtNum(valProp, 2)} ciclos/{t.singularLower}</strong>
                  </p>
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
                    Σ por Ciclo (1,00 se Maior Colheita ∈ Janela da Safra, senão 0,00)
                  </p>
                  {plot.registros.length > 0 ? (
                    <p className="text-foreground/90 font-mono text-[11px] break-words">
                      ={" "}
                      {plot.registros
                        .slice(0, 6)
                        .map((r) => `${fmtNum(r.ciclo_colheita, 2)} (${r.ciclo_agricola})`)
                        .join(" + ")}
                      {plot.registros.length > 6
                        ? ` + ... (+${plot.registros.length - 6} ciclos)`
                        : ""}{" "}
                      = <strong>{fmtNum(plot.ciclo_colheita, 2)}</strong>
                    </p>
                  ) : (
                    <p>Nenhum ciclo com colheita na janela → 0,00 ciclo.</p>
                  )}
                </div>
              ) : (
                <div className="space-y-1 text-[11px] text-muted-foreground">
                  <p className="font-mono text-[11px] bg-background/80 border border-border/70 rounded px-2.5 py-1.5 text-foreground">
                    Σ(Colheitas {t.dosPluralCap}) ÷ Qtd. de {t.plural}
                  </p>
                  <p className="text-foreground/90 font-mono text-[11px]">
                    = <strong>{fmtNum(somaCiclosColh, 2)} colheitas</strong> ÷{" "}
                    <strong>{totalTalhoesBase} {t.singularPluralLower}</strong> ={" "}
                    <strong className="text-emerald-600 dark:text-emerald-400">
                      {fmtNum(valColh, 2)} colheitas/{t.singularLower}
                    </strong>
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* Bloco 1B: Ocupação Temporal Média + Taxa de Otimização & Ociosidade */}
          <div className="rounded-xl border border-sky-500/30 bg-sky-500/5 p-3.5 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-foreground flex items-center gap-1.5">
                <Clock className="size-3.5 text-sky-600 dark:text-sky-400" />
                Ocupação Temporal & Taxa de Otimização (Ociosidade)
              </span>
              <div className="flex items-center gap-2 flex-wrap">
                <Badge variant="outline" className="font-mono text-xs font-bold bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30">
                  Otimização: {fmtNum(taxaOtimPct, 1)}%
                </Badge>
                <Badge variant="outline" className="font-mono text-xs font-semibold bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30">
                  Ociosidade: {fmtNum(taxaOciosPct, 1)}%
                </Badge>
              </div>
            </div>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5 text-[11px]">
              <div className="rounded-lg border border-border/70 bg-background/80 px-3 py-2 space-y-1">
                <div className="font-semibold text-foreground">
                  1. Ocupação Temporal na Safra (Média em Dias)
                </div>
                <p className="font-mono text-[11px] text-foreground">
                  Média de <strong>{fmtNum(mediaDiasOcup, 1)}d</strong> ocupados de{" "}
                  <strong>{fmtNum(mediaDiasJanela, 0)}d</strong> da safra ={" "}
                  <strong className="text-primary">{fmtNum(taxaOcupPct, 1)}%</strong>
                </p>
                <p className="text-[10px] text-muted-foreground">
                  Média de dias ociosos por {t.singularLower}:{" "}
                  <strong className="text-foreground">{fmtNum(mediaDiasOciosos, 1)}d</strong>
                </p>
              </div>
              <div className="rounded-lg border border-border/70 bg-background/80 px-3 py-2 space-y-1">
                <div className="font-semibold text-foreground">
                  2. Taxa de Otimização (Dias da Safra × {t.plural} vs. Dias Ociosos)
                </div>
                <p className="font-mono text-[10px] text-muted-foreground">
                  Dias Safra × {t.plural} = {fmtNum(mediaDiasJanela, 0)}d × {totalTalhoesBase} ={" "}
                  <strong className="text-foreground">{diasDispTotais.toLocaleString("pt-BR")}</strong> ·
                  Dias Ociosos Totais ={" "}
                  <strong className="text-amber-600 dark:text-amber-400">{diasOciososTotais.toLocaleString("pt-BR")}</strong>
                </p>
                <p className="font-mono text-[11px] text-foreground">
                  Ociosidade = {diasOciososTotais.toLocaleString("pt-BR")} ÷ {diasDispTotais.toLocaleString("pt-BR")} ={" "}
                  <strong className="text-amber-600 dark:text-amber-400">{fmtNum(taxaOciosPct, 1)}%</strong>
                  {" · "}
                  Otimização ={" "}
                  <strong className="text-sky-600 dark:text-sky-400">{fmtNum(taxaOtimPct, 1)}%</strong>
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
              <strong className="text-foreground">Unidade de cálculo:</strong> Por Ciclo do {t.logico} (menor data de plantio → maior data de colheita)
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
                        ? t.fisico
                        : t.logico}{" "}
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
                Ciclos Usados ({resolved.registros.length})
              </button>
              <button
                type="button"
                onClick={() => setInnerTab("ociosidade")}
                className={cn(
                  "px-3 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer flex items-center gap-1.5",
                  innerTab === "ociosidade"
                    ? "bg-background text-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                Janelas Ociosas
                <Badge
                  variant="outline"
                  className="text-[10px] py-0 px-1.5 font-mono bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/30"
                >
                  {resolved.janelasOciosas.length}
                </Badge>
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
                Fora do Cálculo
                <Badge
                  variant="outline"
                  className="text-[10px] py-0 px-1.5 font-mono"
                >
                  {resolved.scopedExcluidos.length}
                </Badge>
              </button>
            </div>

            {(innerTab === "registros" || innerTab === "ociosidade") && (
              <div className="flex items-center gap-2 w-full sm:w-auto">
                {innerTab === "registros" && filteredRegistros.length > 0 && (() => {
                  const allExpanded = filteredRegistros.every(
                    (r) => expandedCycleKeys[`${r.plano_id}-${r.safra_id}`]
                  );
                  return (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-8 px-2.5 text-[11px] gap-1 shrink-0 cursor-pointer"
                      onClick={() => {
                        if (allExpanded) {
                          setExpandedCycleKeys({});
                        } else {
                          const next: Record<string, boolean> = {};
                          for (const r of filteredRegistros) {
                            next[`${r.plano_id}-${r.safra_id}`] = true;
                          }
                          setExpandedCycleKeys(next);
                        }
                      }}
                    >
                      <Sprout className="size-3 text-primary" />
                      {allExpanded ? "Recolher Culturas" : "Expandir Culturas"}
                    </Button>
                  );
                })()}
                <div className="relative flex-1 sm:w-64">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder={
                      innerTab === "ociosidade"
                        ? `Filtrar ${t.singularLower}, fazenda, motivo...`
                        : `Filtrar ${t.singularLower}, ciclo, cultura, variedade...`
                    }
                    className="h-8 pl-8 text-xs"
                  />
                </div>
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
                            ? t.fisico
                            : t.logico}
                    </th>
                    <th className="px-3 py-2.5 text-right">{t.plural}</th>
                    <th className="px-3 py-2.5 text-right">Dias Ocup. / Ociosos</th>
                    <th className="px-3 py-2.5 text-right">Otimiz. / Ocios.</th>
                    <th className="px-3 py-2.5 text-right">Maior Ociosidade</th>
                    <th className="px-3 py-2.5 text-right">Ciclo Prop.</th>
                    <th className="px-3 py-2.5 text-right">Ciclo Colheita</th>
                    <th className="px-3 py-2.5 text-right">Detalhar</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {resolved.childLevel === "talhao"
                    ? resolved.childPlots.map((p) => {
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
                                {p.safra_nome} · {p.ciclos_count ?? p.registros.length} ciclo(s) · {p.planos_count} plan.
                              </div>
                            </td>
                            <td className="px-3 py-2 text-right font-mono">1</td>
                            <td className="px-3 py-2 text-right font-mono">
                              <div>{p.dias_ocupados_unicos}d ocup.</div>
                              <div className="text-[9px] text-amber-600 dark:text-amber-400">
                                {p.dias_ociosos}d ociosos
                              </div>
                            </td>
                            <td className="px-3 py-2 text-right font-mono">
                              <div>{fmtNum(p.taxa_otimizacao_pct, 1)}% otim.</div>
                              <div className="text-[9px] text-muted-foreground">
                                {fmtNum(p.taxa_ociosidade_pct, 1)}% ocios.
                              </div>
                            </td>
                            <td className="px-3 py-2 text-right font-mono">
                              {p.maior_periodo_ocioso_dias ? (
                                <div>
                                  <span className="font-semibold text-amber-600 dark:text-amber-400">
                                    {p.maior_periodo_ocioso_dias}d
                                  </span>
                                  {p.maior_periodo_ocioso_inicio && (
                                    <div className="text-[9px] text-muted-foreground">
                                      {fmtDateBR(p.maior_periodo_ocioso_inicio)} → {fmtDateBR(p.maior_periodo_ocioso_fim)}
                                    </div>
                                  )}
                                </div>
                              ) : (
                                <span className="text-emerald-600 dark:text-emerald-400">0d</span>
                              )}
                            </td>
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
                                {row.talhoes_com_cultivo}/{row.total_talhoes} ativos ·{" "}
                                {row.total_ciclos ?? row.total_planos} ciclos · {row.total_planos} plan.
                              </div>
                            </td>
                            <td className="px-3 py-2 text-right font-mono">{row.total_talhoes}</td>
                            <td className="px-3 py-2 text-right font-mono">
                              <div>{row.dias_ocupados_totais.toLocaleString("pt-BR")}d ocup.</div>
                              <div className="text-[9px] text-amber-600 dark:text-amber-400">
                                {row.dias_ociosos_totais.toLocaleString("pt-BR")}d ociosos
                              </div>
                            </td>
                            <td className="px-3 py-2 text-right font-mono">
                              <div>{fmtNum(row.taxa_otimizacao_pct, 1)}% otim.</div>
                              <div className="text-[9px] text-muted-foreground">
                                {fmtNum(row.taxa_ociosidade_pct, 1)}% ocios.
                              </div>
                            </td>
                            <td className="px-3 py-2 text-right font-mono">
                              {(row.maior_ocioso_dias ?? 0) > 0 ? (
                                <div>
                                  <span className="font-semibold text-amber-600 dark:text-amber-400">
                                    {row.maior_ocioso_dias}d
                                  </span>
                                  {row.maior_ocioso_talhao && (
                                    <div className="text-[9px] text-muted-foreground">
                                      {t.singular} {row.maior_ocioso_talhao}
                                    </div>
                                  )}
                                </div>
                              ) : (
                                <span className="text-emerald-600 dark:text-emerald-400">0d</span>
                              )}
                            </td>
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
                    <td className="px-3 py-2.5">MÉDIA / CONSOLIDADO</td>
                    <td className="px-3 py-2.5 text-right font-mono">{totalTalhoesBase}</td>
                    <td className="px-3 py-2.5 text-right font-mono">
                      <div>{diasOcupTotais.toLocaleString("pt-BR")}d ocup.</div>
                      <div className="text-[9px] font-normal text-amber-600 dark:text-amber-400">
                        {diasOciososTotais.toLocaleString("pt-BR")}d ociosos
                      </div>
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono">
                      <div>{fmtNum(taxaOtimPct, 1)}% otim.</div>
                      <div className="text-[9px] font-normal text-muted-foreground">
                        {fmtNum(taxaOciosPct, 1)}% ocios.
                      </div>
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono">
                      {agg?.maior_periodo_ocioso_dias ? `${agg.maior_periodo_ocioso_dias}d máx.` : "0d"}
                    </td>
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

          {/* Conteúdo da Aba 2: Ciclos Consolidados Usados no Cálculo + Nível Extra de Culturas/Variedades */}
          {innerTab === "registros" && (
            <div className="rounded-xl border border-border overflow-x-auto w-full">
              {filteredRegistros.length === 0 ? (
                <div className="p-8 text-center text-xs text-muted-foreground">
                  Nenhum ciclo produtivo ativo utilizado neste recorte.
                </div>
              ) : (
                <table className="w-full text-left text-xs">
                  <thead className="bg-muted/50 border-b border-border text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                    <tr>
                      <th className="px-2.5 py-2.5">{t.singular} / Fazenda</th>
                      <th className="px-2.5 py-2.5">Ciclo</th>
                      <th className="px-2.5 py-2.5">Safra</th>
                      <th className="px-2.5 py-2.5">Plantio → Colheita</th>
                      <th className="px-2 py-2.5 text-right">Total</th>
                      <th className="px-2 py-2.5 text-right">Janela</th>
                      <th className="px-2 py-2.5 text-right">Área</th>
                      <th className="px-2 py-2.5 text-right">Prop.</th>
                      <th className="px-2 py-2.5 text-right">Colh.</th>
                      <th className="px-2.5 py-2.5 text-right">Culturas</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {filteredRegistros.map((r) => {
                      const rowKey = `${r.plano_id}-${r.safra_id}`;
                      const isExpanded = Boolean(expandedCycleKeys[rowKey]);
                      const detalhes = r.planos_detalhe || [];
                      const qtdPlanos = r.qtd_planos ?? (detalhes.length || 1);

                      return (
                        <Fragment key={rowKey}>
                          <tr className={cn("hover:bg-muted/30", isExpanded && "bg-primary/5")}>
                            <td className="px-2.5 py-2">
                              <div className="font-semibold text-foreground">
                                {r.pivo_talhao_codigo}
                              </div>
                              <div className="text-[10px] text-muted-foreground truncate max-w-[120px]" title={r.fazenda_nome}>
                                {r.fazenda_nome}
                              </div>
                            </td>
                            <td className="px-2.5 py-2">
                              <div className="flex items-center gap-1 flex-wrap">
                                <span
                                  className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold border whitespace-nowrap"
                                  style={{
                                    borderColor: `${r.ciclo_agricola_cor}66`,
                                    backgroundColor: `${r.ciclo_agricola_cor}1F`,
                                    color: r.ciclo_agricola_cor,
                                  }}
                                >
                                  {r.ciclo_agricola}
                                </span>
                                <StatusBadge status={r.status as any} className="text-[9px] py-0 px-1" />
                              </div>
                              <div className="text-[10px] text-muted-foreground mt-0.5 flex items-center gap-1">
                                <Sprout className="size-3 text-primary shrink-0" />
                                <span className="truncate max-w-[140px]" title={r.cultura_nome}>
                                  {r.cultura_nome}
                                </span>
                              </div>
                            </td>
                            <td className="px-2.5 py-2 whitespace-nowrap">
                              <div className="font-medium text-foreground">{r.safra_nome}</div>
                              <div className="text-[10px] text-muted-foreground">
                                {fmtDateBR(r.janela_inicio)} → {fmtDateBR(r.janela_fim)}
                              </div>
                            </td>
                            <td className="px-2.5 py-2 whitespace-nowrap">
                              <div className="font-mono text-[11px] font-semibold text-foreground">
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
                            <td className="px-2 py-2 text-right font-mono whitespace-nowrap">
                              <div>{r.ciclo_total_dias}d</div>
                              <div className="text-[9px] text-muted-foreground">
                                ({r.ciclo_total_inclusivo} incl.)
                              </div>
                            </td>
                            <td className="px-2 py-2 text-right font-mono font-semibold whitespace-nowrap">
                              <div>{r.dias_na_janela}d</div>
                              <div className="text-[9px] text-muted-foreground">
                                {fmtNum(r.fator_temporal_proporcional * 100, 1)}%
                              </div>
                            </td>
                            <td className="px-2 py-2 text-right font-mono whitespace-nowrap">
                              <div className={cn(r.alerta_area_excedida && "text-red-600 dark:text-red-400 font-semibold")}>
                                {fmtNum(r.area_planejada_ha, 2)} ha
                              </div>
                            </td>
                            <td
                              className="px-2 py-2 text-right font-mono font-bold text-primary whitespace-nowrap"
                              title={`${r.dias_na_janela} ÷ ${r.ciclo_total_inclusivo} = ${fmtNum(r.ciclo_proporcional_exato, 4)}`}
                            >
                              <div>{fmtNum(r.ciclo_proporcional, 2)}</div>
                              <div className="text-[9px] font-normal text-muted-foreground">
                                {r.dias_na_janela}/{r.ciclo_total_inclusivo}
                              </div>
                            </td>
                            <td
                              className="px-2 py-2 text-right font-mono font-bold text-emerald-600 dark:text-emerald-400 whitespace-nowrap"
                              title={
                                r.colheita_na_janela
                                  ? "Maior colheita do ciclo dentro da janela: 1,00"
                                  : "Maior colheita do ciclo fora da janela: 0,00"
                              }
                            >
                              <div>{fmtNum(r.ciclo_colheita, 2)}</div>
                              <div className="text-[9px] font-normal text-muted-foreground">
                                {r.colheita_na_janela ? "Na janela" : "Fora"}
                              </div>
                            </td>
                            <td className="px-2.5 py-2 text-right whitespace-nowrap">
                              <Button
                                type="button"
                                size="sm"
                                variant={isExpanded ? "secondary" : "outline"}
                                onClick={() =>
                                  setExpandedCycleKeys((prev) => ({
                                    ...prev,
                                    [rowKey]: !prev[rowKey],
                                  }))
                                }
                                className={cn(
                                  "h-7 px-2 text-[11px] gap-1 cursor-pointer",
                                  isExpanded
                                    ? "bg-primary/15 text-primary border border-primary/30 font-semibold"
                                    : "text-foreground"
                                )}
                                title="Abrir nível extra para visualizar as culturas e variedades plantadas neste ciclo"
                              >
                                <Sprout className="size-3 text-primary" />
                                <span>({qtdPlanos})</span>
                                {isExpanded ? (
                                  <ChevronDown className="size-3" />
                                ) : (
                                  <ChevronRight className="size-3" />
                                )}
                              </Button>
                            </td>
                          </tr>

                          {isExpanded && (
                            <tr className="bg-muted/20">
                              <td colSpan={10} className="px-3 py-2.5 border-t border-dashed border-border/80">
                                <div className="rounded-lg border border-primary/25 bg-background overflow-x-auto w-full">
                                  <div className="px-3 py-2 bg-primary/5 border-b border-border/60 flex flex-wrap items-center justify-between gap-2">
                                    <div className="flex items-center gap-1.5 text-[11px] font-semibold text-foreground">
                                      <Sprout className="size-3.5 text-primary shrink-0" />
                                      <span>
                                        Culturas / Variedades plantadas no ciclo{" "}
                                        <strong>{r.ciclo_agricola}</strong> ({r.pivo_talhao_codigo})
                                      </span>
                                    </div>
                                    <span className="text-[10px] text-muted-foreground italic">
                                      Somente visualização — consolidadas em 1 ciclo ({fmtDateBR(r.data_plantio)} → {fmtDateBR(r.data_colheita)})
                                    </span>
                                  </div>

                                  {detalhes.length === 0 ? (
                                    <div className="px-3 py-3 text-[11px] text-muted-foreground">
                                      {r.cultura_nome}
                                      {r.variedade_descricao ? ` — ${r.variedade_descricao}` : ""}
                                    </div>
                                  ) : (
                                    <table className="w-full text-left text-[11px]">
                                      <thead className="bg-muted/40 border-b border-border/60 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                                        <tr>
                                          <th className="px-3 py-1.5">Cultura / Variedade</th>
                                          <th className="px-3 py-1.5">Parceiro</th>
                                          <th className="px-3 py-1.5">Status</th>
                                          <th className="px-3 py-1.5">Plantio → Colheita</th>
                                          <th className="px-3 py-1.5 text-right">Duração</th>
                                          <th className="px-3 py-1.5 text-right">Área (ha)</th>
                                        </tr>
                                      </thead>
                                      <tbody className="divide-y divide-border/50">
                                        {detalhes.map((d) => (
                                          <tr key={d.plano_id} className="hover:bg-muted/20">
                                            <td className="px-3 py-1.5">
                                              <div className="font-semibold text-foreground">
                                                {d.cultura_nome}
                                              </div>
                                              {d.variedade_descricao && (
                                                <div className="text-[10px] text-muted-foreground">
                                                  {d.variedade_descricao}
                                                </div>
                                              )}
                                            </td>
                                            <td className="px-3 py-1.5 text-muted-foreground">
                                              {d.parceiro_nome || "—"}
                                            </td>
                                            <td className="px-3 py-1.5">
                                              <StatusBadge status={d.status as any} className="text-[9px] py-0 px-1.5" />
                                            </td>
                                            <td className="px-3 py-1.5 whitespace-nowrap">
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
                                            <td className="px-3 py-1.5 text-right font-mono">
                                              {d.dias_plano}d
                                            </td>
                                            <td className="px-3 py-1.5 text-right font-mono font-medium">
                                              {fmtNum(d.area_planejada_ha, 2)} ha
                                            </td>
                                          </tr>
                                        ))}
                                      </tbody>
                                    </table>
                                  )}
                                </div>
                              </td>
                            </tr>
                          )}
                        </Fragment>
                      );
                    })}
                  </tbody>
                  <tfoot className="bg-muted/50 border-t-2 border-border font-semibold text-xs">
                    <tr>
                      <td colSpan={5} className="px-3 py-2.5">
                        TOTAL DOS {filteredRegistros.length} CICLO(S) LISTADOS
                        {!isPlot && totalTalhoesBase > 0 && (
                          <span className="ml-2 font-normal text-muted-foreground">
                            (Soma: {fmtNum(somaCiclosProp, 2)} Prop. · {fmtNum(somaCiclosColh, 2)} Colh. ÷ {totalTalhoesBase} {t.pluralLower})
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
                      <td className="px-3 py-2.5" />
                    </tr>
                  </tfoot>
                </table>
              )}
            </div>
          )}

          {/* Conteúdo da Aba 3: Janelas Ociosas (Ranking das maiores ociosidades) */}
          {innerTab === "ociosidade" && (
            <div className="rounded-xl border border-border overflow-x-auto">
              {filteredOciosas.length === 0 ? (
                <div className="p-8 text-center text-xs text-muted-foreground flex flex-col items-center gap-2">
                  <CheckCircle2 className="size-6 text-emerald-500" />
                  <span>Nenhuma janela ociosa encontrada neste recorte (100% ocupado).</span>
                </div>
              ) : (
                <table className="w-full text-left text-xs">
                  <thead className="bg-muted/50 border-b border-border text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                    <tr>
                      <th className="px-3 py-2.5">{t.singular} / Fazenda</th>
                      <th className="px-3 py-2.5">Safra</th>
                      <th className="px-3 py-2.5">Período Ocioso (Início → Fim)</th>
                      <th className="px-3 py-2.5">Classificação</th>
                      <th className="px-3 py-2.5 text-right">Dias Ociosos</th>
                      <th className="px-3 py-2.5 text-right">% da Safra</th>
                      {!isPlot && <th className="px-3 py-2.5 text-right">{t.singular}</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {filteredOciosas.map((g) => (
                      <tr key={g.key} className="hover:bg-muted/30">
                        <td className="px-3 py-2">
                          <div className="font-semibold text-foreground">
                            {g.pivo_talhao_codigo}
                            {g.talhao_fisico_codigo && g.talhao_fisico_codigo !== g.pivo_talhao_codigo && (
                              <span className="ml-1 text-[10px] font-normal text-muted-foreground">
                                ({g.talhao_fisico_codigo})
                              </span>
                            )}
                          </div>
                          <div className="text-[10px] text-muted-foreground">{g.fazenda_nome}</div>
                        </td>
                        <td className="px-3 py-2 whitespace-nowrap">{g.safra_nome}</td>
                        <td className="px-3 py-2 font-mono text-[11px] whitespace-nowrap">
                          {fmtDateBR(g.inicio)} → {fmtDateBR(g.fim)}
                        </td>
                        <td className="px-3 py-2">
                          <Badge
                            variant="outline"
                            className={cn(
                              "text-[10px] py-0 px-1.5 font-medium",
                              g.tipo === "Sem plantio na safra"
                                ? "bg-rose-500/12 text-rose-700 dark:text-rose-300 border-rose-500/30"
                                : "bg-amber-500/12 text-amber-800 dark:text-amber-300 border-amber-500/30"
                            )}
                          >
                            {g.tipo}
                          </Badge>
                        </td>
                        <td className="px-3 py-2 text-right font-mono font-bold text-amber-600 dark:text-amber-400">
                          {g.dias}d
                        </td>
                        <td className="px-3 py-2 text-right font-mono text-muted-foreground">
                          {fmtNum(g.pct_safra, 1)}%
                        </td>
                        {!isPlot && (
                          <td className="px-3 py-2 text-right">
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              className="h-7 px-2 text-xs gap-1 text-primary"
                              onClick={() =>
                                onNavigateTarget({
                                  level: "talhao",
                                  id: g.row_id,
                                  safraId: resolved.safraCtx,
                                  initialTab: "ociosidade",
                                })
                              }
                            >
                              Ver
                              <ArrowRight className="size-3" />
                            </Button>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                  <tfoot className="bg-muted/50 border-t-2 border-border font-semibold text-xs">
                    <tr>
                      <td colSpan={4} className="px-3 py-2.5">
                        TOTAL DE {filteredOciosas.length} JANELA(S) OCIOSA(S)
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono font-bold text-amber-600 dark:text-amber-400">
                        {totalDiasOciososTab.toLocaleString("pt-BR")}d
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono">
                        {fmtNum(taxaOciosPct, 1)}%
                      </td>
                      {!isPlot && <td className="px-3 py-2.5" />}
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
