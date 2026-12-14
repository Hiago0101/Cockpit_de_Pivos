import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Ban,
  Building2,
  Calendar,
  Check,
  CheckCircle2,
  FileCode,
  FileUp,
  GitMerge,
  Grid3x3,
  Layers,
  Loader2,
  MapPin,
  Search,
  Sparkles,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { SearchableFilterSelect } from "@/components/common/SearchableFilterSelect";
import {
  api,
  type Farm,
  type Field,
  type PivotTalhao,
} from "@/services/api";
import {
  parseKmlFilesBatch,
  matchKmlToCandidate,
  type ParsedKmlBatchItem,
  type KmlBatchParseError,
} from "@/lib/kml-parser";
import { getTodayIso } from "@/lib/vigencia";
import {
  startAuditJustificationBatch,
  endAuditJustificationBatch,
} from "@/lib/audit-justification-bus";

export type KmlBatchEntityType = "fisico" | "logico";

export type KmlBatchTargetRecord = (Field | PivotTalhao) & {
  id: string;
  fazenda: string;
  codigo: string;
  nome?: string;
  descricao?: string;
  area_ha?: number;
  kml_nome?: string;
  geojson_geometria?: { type: string; coordinates: number[][][] } | null;
  area_kml_ha?: number | null;
  centroide_lat?: number | null;
  centroide_lon?: number | null;
  kml_conteudo?: string;
};

interface KmlBatchRowState {
  uid: string;
  item: ParsedKmlBatchItem;
  targetId: string | null;
  matchConfidence: "EXATO" | "NORMALIZADO" | "MANUAL" | "SEM_MATCH";
  matchReason: string;
  acao: "ATUALIZAR" | "IGNORAR";
  updateShape: boolean;
  updateArea: boolean;
  statusExecucao: "PENDENTE" | "SALVANDO" | "APLICADO" | "ERRO";
  erroMensagem?: string;
}

interface KmlBatchImportModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  entityType: KmlBatchEntityType;
  farms: Farm[];
  records: KmlBatchTargetRecord[];
  defaultFarmId?: string;
  onCompleted: () => Promise<void> | void;
}

type RowFilterKey =
  | "TODOS"
  | "VINCULADOS"
  | "SEM_MATCH"
  | "SELECIONADOS"
  | "APLICADOS"
  | "IGNORADOS";

/**
 * Miniatura SVG leve para comparação visual de polígonos (Atual vs Novo KML)
 */
function MiniPolygonSvg({
  geojson,
  centroidLat,
  centroidLon,
  variant = "new",
  emptyLabel = "Sem KML",
}: {
  geojson?: { type: string; coordinates: number[][][] } | null;
  centroidLat?: number | null;
  centroidLon?: number | null;
  variant?: "current" | "new";
  emptyLabel?: string;
}) {
  const shape = useMemo(() => {
    if (!geojson) return null;
    let geom: any = geojson;
    if (typeof geom === "string") {
      try {
        geom = JSON.parse(geom);
      } catch {
        return null;
      }
    }
    let ring: number[][] | null = null;
    if (geom?.type === "Polygon" && Array.isArray(geom.coordinates?.[0])) {
      ring = geom.coordinates[0];
    } else if (geom?.type === "MultiPolygon" && Array.isArray(geom.coordinates?.[0]?.[0])) {
      ring = geom.coordinates[0][0];
    }
    if (!ring || ring.length < 3) return null;

    let minLon = Infinity;
    let maxLon = -Infinity;
    let minLat = Infinity;
    let maxLat = -Infinity;
    for (const pt of ring) {
      if (!pt || pt.length < 2) continue;
      const lon = pt[0] ?? 0;
      const lat = pt[1] ?? 0;
      if (lon < minLon) minLon = lon;
      if (lon > maxLon) maxLon = lon;
      if (lat < minLat) minLat = lat;
      if (lat > maxLat) maxLat = lat;
    }

    const rangeLon = maxLon - minLon || 0.00001;
    const rangeLat = maxLat - minLat || 0.00001;
    const midLat = (minLat + maxLat) / 2;
    const aspectCorrection = Math.cos((midLat * Math.PI) / 180) || 1;
    const correctedRangeLon = rangeLon * aspectCorrection;
    const maxSpan = Math.max(correctedRangeLon, rangeLat) || 0.00001;

    const size = 44;
    const pad = 5;
    const drawSize = size - pad * 2;
    const drawW = (correctedRangeLon / maxSpan) * drawSize;
    const drawH = (rangeLat / maxSpan) * drawSize;
    const startX = pad + (drawSize - drawW) / 2;
    const startY = pad + (drawSize - drawH) / 2;

    const points = ring
      .filter(
        (pt): pt is [number, number] =>
          Array.isArray(pt) &&
          pt.length >= 2 &&
          typeof pt[0] === "number" &&
          typeof pt[1] === "number"
      )
      .map(([px, py]) => {
        const x = startX + (((px - minLon) * aspectCorrection) / correctedRangeLon) * drawW;
        const y = size - startY - ((py - minLat) / rangeLat) * drawH;
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(" ");

    const cLon = centroidLon ?? (minLon + maxLon) / 2;
    const cLat = centroidLat ?? (minLat + maxLat) / 2;
    const dotX = startX + (((cLon - minLon) * aspectCorrection) / correctedRangeLon) * drawW;
    const dotY = size - startY - ((cLat - minLat) / rangeLat) * drawH;

    return { points, dotX, dotY };
  }, [geojson, centroidLat, centroidLon]);

  if (!shape) {
    return (
      <div className="size-11 shrink-0 rounded-md border border-dashed border-border/80 bg-muted/30 flex items-center justify-center text-[9px] text-muted-foreground text-center px-1 leading-tight select-none">
        {emptyLabel}
      </div>
    );
  }

  const isNew = variant === "new";
  return (
    <div
      className={`size-11 shrink-0 rounded-md border p-0.5 overflow-hidden select-none ${
        isNew
          ? "border-emerald-500/40 bg-slate-950"
          : "border-sky-500/35 bg-slate-900/95"
      }`}
    >
      <svg viewBox="0 0 44 44" className="size-full rounded-[4px]">
        <polygon
          points={shape.points}
          className={
            isNew
              ? "fill-emerald-500/35 stroke-emerald-400 stroke-[1.4]"
              : "fill-sky-500/30 stroke-sky-400 stroke-[1.4]"
          }
        />
        <circle
          cx={shape.dotX.toFixed(1)}
          cy={shape.dotY.toFixed(1)}
          r="2"
          className={isNew ? "fill-amber-400" : "fill-sky-200"}
        />
      </svg>
    </div>
  );
}

export function KmlBatchImportModal({
  open,
  onOpenChange,
  entityType,
  farms,
  records,
  defaultFarmId,
  onCompleted,
}: KmlBatchImportModalProps) {
  const entityLabel = entityType === "fisico" ? "Talhão Físico" : "Talhão Lógico";
  const entityPlural = entityType === "fisico" ? "talhões físicos" : "talhões lógicos";

  const [selectedFarmId, setSelectedFarmId] = useState<string>("");
  const [rows, setRows] = useState<KmlBatchRowState[]>([]);
  const [parseErrors, setParseErrors] = useState<KmlBatchParseError[]>([]);
  const [isParsingFiles, setIsParsingFiles] = useState(false);
  const [isDragging, setIsDragging] = useState(false);

  // Filtros e busca na lista de revisão
  const [filterKey, setFilterKey] = useState<RowFilterKey>("TODOS");
  const [searchTerm, setSearchTerm] = useState("");

  // Vigência do lote
  const [modoVigencia, setModoVigencia] = useState<"corrigir" | "nova">("corrigir");
  const [novaVigenciaInicio, setNovaVigenciaInicio] = useState<string>(getTodayIso());
  const [novaVigenciaMotivo, setNovaVigenciaMotivo] = useState<string>(
    "Importação de KML em lote"
  );

  // Execução em lote
  const [isApplyingBatch, setIsApplyingBatch] = useState(false);
  const [batchProgress, setBatchProgress] = useState<{ done: number; total: number } | null>(
    null
  );
  const [hadAnyApplied, setHadAnyApplied] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const wasOpenRef = useRef(false);

  // Inicializa fazenda apenas na transição de abertura do modal (não sobrescreve ao recarregar dados após confirmação individual)
  useEffect(() => {
    if (open && !wasOpenRef.current) {
      const initialFarm =
        defaultFarmId ||
        (farms.length === 1 && farms[0] ? farms[0].id : "") ||
        "";
      setSelectedFarmId(initialFarm);
    } else if (!open && wasOpenRef.current) {
      // Limpa estado ao fechar
      setRows([]);
      setParseErrors([]);
      setSearchTerm("");
      setFilterKey("TODOS");
      setModoVigencia("corrigir");
      setNovaVigenciaInicio(getTodayIso());
      setNovaVigenciaMotivo("Importação de KML em lote");
      setBatchProgress(null);
      setHadAnyApplied(false);
    }
    wasOpenRef.current = open;
  }, [open, defaultFarmId, farms]);

  // Registros pertencentes à fazenda selecionada
  const farmRecords = useMemo(() => {
    if (!selectedFarmId) return [];
    return records.filter((r) => String(r.fazenda) === String(selectedFarmId));
  }, [records, selectedFarmId]);

  const farmRecordsById = useMemo(() => {
    const map = new Map<string, KmlBatchTargetRecord>();
    for (const r of farmRecords) {
      map.set(r.id, r);
    }
    return map;
  }, [farmRecords]);

  const farmOptions = useMemo(
    () =>
      farms.map((f) => {
        const count = records.filter((r) => String(r.fazenda) === String(f.id)).length;
        return {
          id: f.id,
          label: `${f.nome}${f.filial ? ` (Cód: ${f.filial})` : ""} — ${count} ${
            count === 1 ? "cadastro" : "cadastros"
          }`,
        };
      }),
    [farms, records]
  );

  const targetSelectOptions = useMemo(
    () =>
      [...farmRecords]
        .sort((a, b) => (a.codigo || "").localeCompare(b.codigo || "", "pt-BR", { numeric: true }))
        .map((r) => {
          const areaStr = r.area_ha ? `${Number(r.area_ha).toFixed(2)} ha` : "sem área";
          const descPart =
            r.descricao && r.descricao.trim().toUpperCase() !== (r.codigo || "").trim().toUpperCase()
              ? ` — ${r.descricao}`
              : "";
          return {
            id: r.id,
            label: `${r.codigo}${descPart} (${areaStr})`,
          };
        }),
    [farmRecords]
  );

  // Helper para construir o estado inicial de um item KML contra os registros da fazenda
  const buildRowFromItem = (
    item: ParsedKmlBatchItem,
    candidates: KmlBatchTargetRecord[]
  ): KmlBatchRowState => {
    const match = matchKmlToCandidate(item, candidates);
    const matchedRecord = match.record;
    const hasCurrentArea = matchedRecord ? Number(matchedRecord.area_ha || 0) > 0 : false;
    return {
      uid: item.uid,
      item,
      targetId: matchedRecord ? matchedRecord.id : null,
      matchConfidence: match.confidence,
      matchReason: match.reason,
      acao: matchedRecord ? "ATUALIZAR" : "IGNORAR",
      updateShape: true,
      // Por segurança, se o talhão já tem área cadastrada, começa desmarcado para o usuário optar;
      // se ainda não tem área cadastrada (0/vazio), começa marcado.
      updateArea: !hasCurrentArea,
      statusExecucao: "PENDENTE",
    };
  };

  // Quando o usuário troca a fazenda já tendo KMLs carregados, refaz o match automático para os pendentes
  const handleFarmChange = (newFarmId: string) => {
    setSelectedFarmId(newFarmId);
    const nextFarmRecords = newFarmId
      ? records.filter((r) => String(r.fazenda) === String(newFarmId))
      : [];
    setRows((prev) =>
      prev.map((row) => {
        if (row.statusExecucao === "APLICADO") return row;
        return buildRowFromItem(row.item, nextFarmRecords);
      })
    );
  };

  // Processamento de arquivos .kml selecionados ou arrastados
  const handleProcessFiles = async (fileList: FileList | File[]) => {
    const files = Array.from(fileList || []);
    if (files.length === 0) return;

    if (!selectedFarmId) {
      toast.warning("Selecione primeiro a fazenda antes de carregar os arquivos KML.");
      return;
    }

    setIsParsingFiles(true);
    try {
      const { items, errors } = await parseKmlFilesBatch(files);
      if (errors.length > 0) {
        setParseErrors((prev) => [...prev, ...errors]);
      }
      if (items.length > 0) {
        const newRows = items.map((it) => buildRowFromItem(it, farmRecords));
        setRows((prev) => [...prev, ...newRows]);
        const matchedCount = newRows.filter((r) => r.targetId !== null).length;
        toast.success(
          `${items.length} geometria(s) KML carregada(s): ${matchedCount} vinculada(s) automaticamente.`
        );
      } else if (errors.length > 0) {
        toast.error("Nenhum arquivo KML válido pôde ser processado.");
      }
    } finally {
      setIsParsingFiles(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  // Detecta se mais de um KML ativo aponta para o mesmo talhão
  const duplicateTargetIds = useMemo(() => {
    const counts = new Map<string, number>();
    for (const r of rows) {
      if (r.targetId && r.acao === "ATUALIZAR" && r.statusExecucao !== "APLICADO") {
        counts.set(r.targetId, (counts.get(r.targetId) || 0) + 1);
      }
    }
    const dups = new Set<string>();
    for (const [id, c] of counts.entries()) {
      if (c > 1) dups.add(id);
    }
    return dups;
  }, [rows]);

  // Contadores para as pílulas e resumo
  const stats = useMemo(() => {
    let vinculados = 0;
    let semMatch = 0;
    let selecionados = 0;
    let aplicados = 0;
    let ignorados = 0;
    let erros = 0;

    for (const r of rows) {
      if (r.statusExecucao === "APLICADO") {
        aplicados += 1;
        continue;
      }
      if (r.statusExecucao === "ERRO") erros += 1;
      if (r.targetId) vinculados += 1;
      else semMatch += 1;

      if (r.acao === "ATUALIZAR" && r.targetId && (r.updateShape || r.updateArea)) {
        selecionados += 1;
      }
      if (r.acao === "IGNORAR") {
        ignorados += 1;
      }
    }
    return {
      total: rows.length,
      vinculados,
      semMatch,
      selecionados,
      aplicados,
      ignorados,
      erros,
    };
  }, [rows]);

  // Linhas filtradas para exibição
  const filteredRows = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    return rows.filter((r) => {
      if (filterKey === "VINCULADOS" && (!r.targetId || r.statusExecucao === "APLICADO")) {
        return false;
      }
      if (filterKey === "SEM_MATCH" && (r.targetId || r.statusExecucao === "APLICADO")) {
        return false;
      }
      if (
        filterKey === "SELECIONADOS" &&
        !(
          r.statusExecucao !== "APLICADO" &&
          r.acao === "ATUALIZAR" &&
          r.targetId &&
          (r.updateShape || r.updateArea)
        )
      ) {
        return false;
      }
      if (filterKey === "APLICADOS" && r.statusExecucao !== "APLICADO") {
        return false;
      }
      if (
        filterKey === "IGNORADOS" &&
        !(r.statusExecucao !== "APLICADO" && r.acao === "IGNORAR")
      ) {
        return false;
      }

      if (!term) return true;
      const target = r.targetId ? farmRecordsById.get(r.targetId) : undefined;
      return (
        r.item.displayName.toLowerCase().includes(term) ||
        r.item.sourceFilename.toLowerCase().includes(term) ||
        (target?.codigo || "").toLowerCase().includes(term) ||
        (target?.descricao || target?.nome || "").toLowerCase().includes(term)
      );
    });
  }, [rows, filterKey, searchTerm, farmRecordsById]);

  // Monta payload PATCH respeitando exatamente os campos marcados na linha
  const buildUpdatePayload = (row: KmlBatchRowState): Record<string, any> => {
    const payload: Record<string, any> = {};

    if (row.updateShape) {
      payload.kml_nome = row.item.data.kml_nome;
      payload.geojson_geometria = row.item.data.geojson_geometria;
      payload.area_kml_ha = row.item.data.area_ha;
      payload.centroide_lat = row.item.data.center[0];
      payload.centroide_lon = row.item.data.center[1];
      payload.kml_conteudo = row.item.data.kml_conteudo || "";
    }

    if (row.updateArea) {
      payload.area_ha = row.item.data.area_ha;
    }

    if (modoVigencia === "nova") {
      payload.criar_nova_vigencia = true;
      payload.nova_vigencia_data_inicio = novaVigenciaInicio;
      payload.nova_vigencia_motivo =
        novaVigenciaMotivo.trim() || "Importação de KML em lote";
    }

    return payload;
  };

  // Executa atualização de 1 item específico (botão individual ou parte do lote)
  const applySingleRow = async (
    row: KmlBatchRowState,
    opts?: { silentToast?: boolean; reloadAfter?: boolean }
  ): Promise<"ok" | "cancelled" | "error"> => {
    if (!row.targetId) {
      if (!opts?.silentToast) {
        toast.warning(`Vincule um ${entityLabel.toLowerCase()} antes de confirmar "${row.item.displayName}".`);
      }
      return "error";
    }
    if (!row.updateShape && !row.updateArea) {
      if (!opts?.silentToast) {
        toast.warning("Marque ao menos um campo (Shape/KML ou Área) para atualizar.");
      }
      return "error";
    }
    if (modoVigencia === "nova" && !novaVigenciaInicio) {
      if (!opts?.silentToast) {
        toast.warning("Informe a data de início da nova vigência.");
      }
      return "error";
    }

    const payload = buildUpdatePayload(row);
    setRows((prev) =>
      prev.map((r) =>
        r.uid === row.uid ? { ...r, statusExecucao: "SALVANDO", erroMensagem: undefined } : r
      )
    );

    try {
      if (entityType === "fisico") {
        await api.updateField(row.targetId, payload);
      } else {
        await api.updatePivotTalhao(row.targetId, payload);
      }

      setRows((prev) =>
        prev.map((r) =>
          r.uid === row.uid
            ? { ...r, statusExecucao: "APLICADO", acao: "ATUALIZAR", erroMensagem: undefined }
            : r
        )
      );
      setHadAnyApplied(true);

      if (!opts?.silentToast) {
        const target = farmRecordsById.get(row.targetId);
        toast.success(
          `${entityLabel} "${target?.codigo || row.item.displayName}" atualizado com sucesso!`
        );
      }
      if (opts?.reloadAfter) {
        await onCompleted();
      }
      return "ok";
    } catch (err: any) {
      if (err?.isJustificationCancelled) {
        setRows((prev) =>
          prev.map((r) =>
            r.uid === row.uid ? { ...r, statusExecucao: "PENDENTE", erroMensagem: undefined } : r
          )
        );
        return "cancelled";
      }
      const msg = err?.message || "Erro ao atualizar registro.";
      setRows((prev) =>
        prev.map((r) =>
          r.uid === row.uid ? { ...r, statusExecucao: "ERRO", erroMensagem: msg } : r
        )
      );
      if (!opts?.silentToast) {
        toast.error(msg);
      }
      return "error";
    }
  };

  // Executa atualização em lote de todos os selecionados
  const handleApplyBatch = async () => {
    const queue = rows.filter(
      (r) =>
        r.statusExecucao !== "APLICADO" &&
        r.acao === "ATUALIZAR" &&
        r.targetId &&
        (r.updateShape || r.updateArea)
    );

    if (queue.length === 0) {
      toast.warning("Nenhum item pronto para atualização. Verifique os vínculos e campos marcados.");
      return;
    }

    if (modoVigencia === "nova" && !novaVigenciaInicio) {
      toast.warning("Informe a data de início para criar a nova vigência.");
      return;
    }

    setIsApplyingBatch(true);
    setBatchProgress({ done: 0, total: queue.length });
    startAuditJustificationBatch();

    let successCount = 0;
    let errorCount = 0;
    let cancelled = false;

    try {
      for (let i = 0; i < queue.length; i++) {
        const current = queue[i]!;
        const res = await applySingleRow(current, { silentToast: true, reloadAfter: false });
        setBatchProgress({ done: i + 1, total: queue.length });
        if (res === "ok") {
          successCount += 1;
        } else if (res === "cancelled") {
          cancelled = true;
          break;
        } else {
          errorCount += 1;
        }
      }

      if (successCount > 0) {
        await onCompleted();
      }

      if (cancelled) {
        toast.info(
          successCount > 0
            ? `Lote interrompido após cancelar justificativa (${successCount} já atualizado(s)).`
            : "Atualização em lote cancelada."
        );
      } else if (errorCount === 0) {
        toast.success(`${successCount} ${entityPlural} atualizado(s) com sucesso!`);
      } else {
        toast.warning(
          `Lote concluído: ${successCount} atualizado(s) e ${errorCount} com erro. Verifique os itens destacados.`
        );
      }
    } finally {
      endAuditJustificationBatch();
      setIsApplyingBatch(false);
      setBatchProgress(null);
    }
  };

  // Ações rápidas globais sobre linhas pendentes
  const handleBulkAction = (action: "SELECIONAR_VINCULADOS" | "IGNORAR_TODOS") => {
    setRows((prev) =>
      prev.map((r) => {
        if (r.statusExecucao === "APLICADO") return r;
        if (action === "SELECIONAR_VINCULADOS") {
          return r.targetId ? { ...r, acao: "ATUALIZAR" } : r;
        }
        return { ...r, acao: "IGNORAR" };
      })
    );
  };

  const handleBulkToggleField = (field: "updateShape" | "updateArea", value: boolean) => {
    setRows((prev) =>
      prev.map((r) => {
        if (r.statusExecucao === "APLICADO") return r;
        return { ...r, [field]: value };
      })
    );
  };

  const handleManualTargetChange = (uid: string, targetId: string) => {
    const cleanId = targetId || null;
    const rec = cleanId ? farmRecordsById.get(cleanId) : undefined;
    const hasArea = rec ? Number(rec.area_ha || 0) > 0 : false;
    setRows((prev) =>
      prev.map((r) => {
        if (r.uid !== uid) return r;
        return {
          ...r,
          targetId: cleanId,
          matchConfidence: cleanId ? "MANUAL" : "SEM_MATCH",
          matchReason: cleanId
            ? `Vinculado manualmente a "${rec?.codigo || ""}"`
            : "Sem correspondência selecionada.",
          acao: cleanId ? "ATUALIZAR" : "IGNORAR",
          updateArea: cleanId ? !hasArea : r.updateArea,
          statusExecucao: r.statusExecucao === "ERRO" ? "PENDENTE" : r.statusExecucao,
          erroMensagem: undefined,
        };
      })
    );
  };

  const handleRemoveRow = (uid: string) => {
    setRows((prev) => prev.filter((r) => r.uid !== uid));
  };

  const allPendingAreaChecked =
    rows.filter((r) => r.statusExecucao !== "APLICADO" && r.targetId).length > 0 &&
    rows
      .filter((r) => r.statusExecucao !== "APLICADO" && r.targetId)
      .every((r) => r.updateArea);

  return (
    <Dialog open={open} onOpenChange={(next) => !isApplyingBatch && onOpenChange(next)}>
      <DialogContent className="w-[96vw] max-w-[96vw] sm:max-w-[92vw] xl:max-w-6xl max-h-[92vh] flex flex-col p-0 gap-0 overflow-hidden">
        {/* Cabeçalho */}
        <DialogHeader className="px-5 py-4 border-b border-border/70 bg-muted/20 shrink-0">
          <div className="flex items-center justify-between gap-3 pr-6">
            <div className="flex items-center gap-3">
              <div className="grid size-10 place-items-center rounded-xl bg-primary/10 border border-primary/20 text-primary shrink-0">
                <FileUp className="size-5" />
              </div>
              <div>
                <DialogTitle className="text-base sm:text-lg font-bold flex items-center gap-2 flex-wrap">
                  <span>Importar KML em Lote — {entityLabel}</span>
                  <Badge variant="outline" className="text-[10px] font-semibold bg-primary/5 text-primary border-primary/25">
                    Confirmação estilo Merge
                  </Badge>
                </DialogTitle>
                <DialogDescription className="text-xs text-muted-foreground mt-0.5">
                  Selecione a fazenda e envie múltiplos arquivos <code className="font-mono">.kml</code> (ou um KML com vários polígonos). O sistema vincula automaticamente pelo código e permite escolher quais registros e campos atualizar.
                </DialogDescription>
              </div>
            </div>
          </div>
        </DialogHeader>

        {/* Corpo com scroll */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {/* Barra Superior: Fazenda + Upload + Vigência */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 rounded-xl border border-border/80 bg-muted/15 p-3.5">
            {/* 1. Seleção de Fazenda */}
            <div className="lg:col-span-4 space-y-1.5">
              <Label className="text-xs font-semibold flex items-center gap-1.5">
                <Building2 className="size-3.5 text-primary" />
                1. Fazenda de Destino *
              </Label>
              <SearchableFilterSelect
                label="Fazenda"
                placeholder="Selecione a fazenda..."
                searchPlaceholder="Pesquisar fazenda..."
                icon={<Building2 className="size-3.5 text-muted-foreground" />}
                singleSelect={true}
                hideAllOption={true}
                options={farmOptions}
                selectedIds={selectedFarmId ? [selectedFarmId] : []}
                onChange={(ids) => handleFarmChange(ids[0] || "")}
                className="h-9 w-full bg-background"
              />
              {selectedFarmId && (
                <p className="text-[11px] text-muted-foreground">
                  {farmRecords.length} {entityPlural} disponíveis nesta fazenda para correspondência.
                </p>
              )}
            </div>

            {/* 2. Upload de Arquivos KML */}
            <div className="lg:col-span-5 space-y-1.5">
              <Label className="text-xs font-semibold flex items-center gap-1.5">
                <Upload className="size-3.5 text-primary" />
                2. Arquivos KML (.kml)
              </Label>
              <input
                ref={fileInputRef}
                type="file"
                accept=".kml"
                multiple
                className="hidden"
                onChange={(e) => {
                  if (e.target.files) {
                    handleProcessFiles(e.target.files);
                  }
                }}
                disabled={!selectedFarmId || isParsingFiles || isApplyingBatch}
              />
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  if (selectedFarmId && !isApplyingBatch) setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDragging(false);
                  if (selectedFarmId && !isApplyingBatch && e.dataTransfer.files?.length) {
                    handleProcessFiles(e.dataTransfer.files);
                  }
                }}
                onClick={() => {
                  if (!selectedFarmId) {
                    toast.warning("Selecione a fazenda primeiro.");
                    return;
                  }
                  if (!isApplyingBatch) fileInputRef.current?.click();
                }}
                className={`rounded-lg border-2 border-dashed px-3 py-2.5 transition-colors flex items-center justify-between gap-3 ${
                  !selectedFarmId
                    ? "border-border/60 bg-muted/30 opacity-60 cursor-not-allowed"
                    : isDragging
                    ? "border-primary bg-primary/10 cursor-pointer"
                    : "border-primary/35 bg-background hover:border-primary/70 hover:bg-primary/5 cursor-pointer"
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  {isParsingFiles ? (
                    <Loader2 className="size-5 text-primary animate-spin shrink-0" />
                  ) : (
                    <FileCode className="size-5 text-primary shrink-0" />
                  )}
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-foreground truncate">
                      {rows.length > 0
                        ? "Adicionar mais arquivos .kml ou arrastar aqui"
                        : "Clique para selecionar vários .kml ou arraste aqui"}
                    </p>
                    <p className="text-[11px] text-muted-foreground truncate">
                      Suporta múltiplos arquivos ou um único KML com vários polígonos
                    </p>
                  </div>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={!selectedFarmId || isParsingFiles || isApplyingBatch}
                  className="h-7 px-2.5 text-[11px] shrink-0 pointer-events-none"
                >
                  Selecionar
                </Button>
              </div>
            </div>

            {/* 3. Modo de Vigência */}
            <div className="lg:col-span-3 space-y-1.5">
              <Label className="text-xs font-semibold flex items-center gap-1.5">
                <Calendar className="size-3.5 text-primary" />
                3. Vigência ao Salvar
              </Label>
              <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-muted/60 border border-border/70">
                <button
                  type="button"
                  onClick={() => setModoVigencia("corrigir")}
                  disabled={isApplyingBatch}
                  className={`px-2 py-1.5 rounded-md text-[11px] font-semibold transition-colors cursor-pointer ${
                    modoVigencia === "corrigir"
                      ? "bg-background text-foreground shadow-2xs border border-border/60"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  Vigência Atual
                </button>
                <button
                  type="button"
                  onClick={() => setModoVigencia("nova")}
                  disabled={isApplyingBatch}
                  className={`px-2 py-1.5 rounded-md text-[11px] font-semibold transition-colors cursor-pointer ${
                    modoVigencia === "nova"
                      ? "bg-background text-primary shadow-2xs border border-primary/30"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  Nova Vigência
                </button>
              </div>
              {modoVigencia === "nova" ? (
                <div className="space-y-1.5 pt-0.5">
                  <Input
                    type="date"
                    value={novaVigenciaInicio}
                    onChange={(e) => setNovaVigenciaInicio(e.target.value)}
                    className="h-7 text-[11px] bg-background"
                    title="Data de início da nova vigência"
                    disabled={isApplyingBatch}
                  />
                  <Input
                    type="text"
                    value={novaVigenciaMotivo}
                    onChange={(e) => setNovaVigenciaMotivo(e.target.value)}
                    placeholder="Motivo da nova vigência..."
                    className="h-7 text-[11px] bg-background"
                    disabled={isApplyingBatch}
                  />
                </div>
              ) : (
                <p className="text-[11px] text-muted-foreground">
                  Atualiza os dados diretamente na vigência atual do cadastro.
                </p>
              )}
            </div>
          </div>

          {/* Alertas de erros de leitura de arquivos */}
          {parseErrors.length > 0 && (
            <div className="rounded-lg border border-amber-500/35 bg-amber-500/10 p-3 text-xs space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                  <AlertTriangle className="size-4" />
                  {parseErrors.length} arquivo(s) não puderam ser lidos:
                </span>
                <button
                  type="button"
                  onClick={() => setParseErrors([])}
                  className="text-amber-700 dark:text-amber-300 hover:underline text-[11px] cursor-pointer"
                >
                  Dispensar
                </button>
              </div>
              <ul className="list-disc pl-5 space-y-0.5 text-[11px] text-amber-900/90 dark:text-amber-200/90">
                {parseErrors.map((err, idx) => (
                  <li key={`${err.filename}_${idx}`}>
                    <span className="font-mono font-semibold">{err.filename}</span>: {err.message}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Barra de Filtros, Ações em Massa e Busca (quando há itens) */}
          {rows.length > 0 && (
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border/70 bg-muted/20 px-3 py-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      { key: "TODOS", label: "Todos", count: stats.total },
                      { key: "VINCULADOS", label: "Vinculados", count: stats.vinculados },
                      { key: "SEM_MATCH", label: "Sem correspondência", count: stats.semMatch },
                      { key: "SELECIONADOS", label: "Para atualizar", count: stats.selecionados },
                      { key: "APLICADOS", label: "Atualizados", count: stats.aplicados },
                      { key: "IGNORADOS", label: "Ignorados", count: stats.ignorados },
                    ] as const
                  ).map((pill) => {
                    const active = filterKey === pill.key;
                    return (
                      <button
                        key={pill.key}
                        type="button"
                        onClick={() => setFilterKey(pill.key)}
                        className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold border transition-colors cursor-pointer ${
                          active
                            ? "bg-primary text-primary-foreground border-primary shadow-2xs"
                            : "bg-background text-muted-foreground border-border/80 hover:text-foreground hover:bg-muted/60"
                        }`}
                      >
                        <span>{pill.label}</span>
                        <span
                          className={`text-[10px] px-1.5 rounded-full ${
                            active
                              ? "bg-primary-foreground/20 text-primary-foreground"
                              : "bg-muted text-muted-foreground"
                          }`}
                        >
                          {pill.count}
                        </span>
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center gap-1.5 flex-wrap">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => handleBulkAction("SELECIONAR_VINCULADOS")}
                    disabled={isApplyingBatch}
                    className="h-7 px-2 text-[11px] gap-1 cursor-pointer"
                  >
                    <GitMerge className="size-3" />
                    Atualizar todos vinculados
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => handleBulkToggleField("updateArea", !allPendingAreaChecked)}
                    disabled={isApplyingBatch}
                    className={`h-7 px-2 text-[11px] gap-1 cursor-pointer ${
                      allPendingAreaChecked
                        ? "border-primary/40 bg-primary/10 text-primary"
                        : ""
                    }`}
                    title="Marca ou desmarca o campo Área do Talhão (ha) em todos os itens pendentes"
                  >
                    <Check className="size-3" />
                    {allPendingAreaChecked ? "Desmarcar Área em todos" : "Marcar Área em todos"}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => handleBulkAction("IGNORAR_TODOS")}
                    disabled={isApplyingBatch}
                    className="h-7 px-2 text-[11px] gap-1 cursor-pointer text-muted-foreground"
                  >
                    <Ban className="size-3" />
                    Ignorar todos
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      setRows([]);
                      setParseErrors([]);
                    }}
                    disabled={isApplyingBatch}
                    className="h-7 px-2 text-[11px] gap-1 cursor-pointer text-destructive hover:text-destructive hover:bg-destructive/10"
                    title="Limpar todos os KMLs carregados"
                  >
                    <Trash2 className="size-3" />
                    Limpar
                  </Button>
                </div>
              </div>

              <div className="relative max-w-md">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground" />
                <Input
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Filtrar por nome do KML, código ou descrição do talhão..."
                  className="h-8 pl-8 text-xs bg-background"
                />
                {searchTerm && (
                  <button
                    type="button"
                    onClick={() => setSearchTerm("")}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
                  >
                    <X className="size-3.5" />
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Estado vazio */}
          {rows.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border/80 bg-muted/10 py-12 px-4 text-center space-y-2">
              <div className="mx-auto size-12 rounded-full bg-primary/10 text-primary flex items-center justify-center">
                <MapPin className="size-6" />
              </div>
              <h3 className="text-sm font-semibold text-foreground">
                Nenhum arquivo KML carregado ainda
              </h3>
              <p className="text-xs text-muted-foreground max-w-md mx-auto">
                Escolha a fazenda acima e selecione um ou vários arquivos{" "}
                <code className="font-mono">.kml</code>. O sistema buscará automaticamente os{" "}
                {entityPlural} com código correspondente para você revisar e confirmar antes de salvar.
              </p>
            </div>
          ) : filteredRows.length === 0 ? (
            <div className="rounded-xl border border-border/70 bg-muted/10 py-10 text-center text-xs text-muted-foreground">
              Nenhum item encontrado para o filtro/busca atual.
            </div>
          ) : (
            /* Lista de Cards estilo Merge */
            <div className="space-y-3">
              {filteredRows.map((row) => {
                const target = row.targetId ? farmRecordsById.get(row.targetId) : undefined;
                const isApplied = row.statusExecucao === "APLICADO";
                const isSaving = row.statusExecucao === "SALVANDO";
                const isError = row.statusExecucao === "ERRO";
                const isDupTarget = Boolean(
                  row.targetId &&
                    row.acao === "ATUALIZAR" &&
                    !isApplied &&
                    duplicateTargetIds.has(row.targetId)
                );

                const currentArea = target ? Number(target.area_ha || 0) : 0;
                const newArea = row.item.data.area_ha;
                const areaDiff = newArea - currentArea;
                const areaSame = target && currentArea > 0 && Math.abs(areaDiff) < 0.01;
                const canConfirmThisRow =
                  !isApplied &&
                  !isSaving &&
                  !isApplyingBatch &&
                  Boolean(row.targetId) &&
                  (row.updateShape || row.updateArea);

                return (
                  <div
                    key={row.uid}
                    className={`rounded-xl border transition-all overflow-hidden ${
                      isApplied
                        ? "border-emerald-500/40 bg-emerald-500/5"
                        : isError
                        ? "border-destructive/50 bg-destructive/5"
                        : row.acao === "IGNORAR"
                        ? "border-border/70 bg-muted/20 opacity-80"
                        : "border-border bg-card shadow-2xs"
                    }`}
                  >
                    {/* Topo do Card */}
                    <div className="px-3.5 py-2.5 border-b border-border/60 bg-muted/20 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0 flex-wrap">
                        <Badge
                          variant="secondary"
                          className="font-mono text-xs font-bold gap-1 max-w-[260px] truncate"
                          title={row.item.sourceFilename}
                        >
                          <FileCode className="size-3 text-primary shrink-0" />
                          <span className="truncate">{row.item.displayName}</span>
                        </Badge>

                        <Badge
                          variant="outline"
                          className="font-mono text-[11px] bg-background text-emerald-700 dark:text-emerald-400 border-emerald-500/30"
                        >
                          KML: {newArea.toFixed(2)} ha
                        </Badge>

                        {isApplied ? (
                          <Badge className="text-[10px] bg-emerald-600 text-white gap-1">
                            <CheckCircle2 className="size-3" />
                            Atualizado
                          </Badge>
                        ) : isError ? (
                          <Badge variant="destructive" className="text-[10px] gap-1">
                            <AlertCircle className="size-3" />
                            Erro ao salvar
                          </Badge>
                        ) : row.matchConfidence === "EXATO" ? (
                          <Badge
                            variant="outline"
                            className="text-[10px] gap-1 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/30"
                            title={row.matchReason}
                          >
                            <Sparkles className="size-3" />
                            Match Exato
                          </Badge>
                        ) : row.matchConfidence === "NORMALIZADO" ? (
                          <Badge
                            variant="outline"
                            className="text-[10px] gap-1 bg-sky-500/10 text-sky-700 dark:text-sky-300 border-sky-500/30"
                            title={row.matchReason}
                          >
                            <Sparkles className="size-3" />
                            Match Automático
                          </Badge>
                        ) : row.matchConfidence === "MANUAL" ? (
                          <Badge
                            variant="outline"
                            className="text-[10px] gap-1 bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 border-indigo-500/30"
                            title={row.matchReason}
                          >
                            Vinculado Manualmente
                          </Badge>
                        ) : (
                          <Badge
                            variant="outline"
                            className="text-[10px] gap-1 bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/35"
                            title={row.matchReason}
                          >
                            <AlertTriangle className="size-3" />
                            Sem correspondência
                          </Badge>
                        )}

                        {isDupTarget && (
                          <Badge
                            variant="outline"
                            className="text-[10px] gap-1 bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/40"
                          >
                            <AlertTriangle className="size-3" />
                            Mesmo talhão em outro KML
                          </Badge>
                        )}
                      </div>

                      {/* Ações do Card: Toggle Atualizar/Ignorar + Botão Individual Confirmar */}
                      <div className="flex items-center gap-1.5">
                        {!isApplied && (
                          <>
                            <div className="inline-flex rounded-md border border-border/80 bg-background p-0.5">
                              <button
                                type="button"
                                disabled={!row.targetId || isSaving || isApplyingBatch}
                                onClick={() =>
                                  setRows((prev) =>
                                    prev.map((r) =>
                                      r.uid === row.uid ? { ...r, acao: "ATUALIZAR" } : r
                                    )
                                  )
                                }
                                className={`px-2 py-0.5 rounded text-[11px] font-semibold transition-colors flex items-center gap-1 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                                  row.acao === "ATUALIZAR"
                                    ? "bg-primary text-primary-foreground"
                                    : "text-muted-foreground hover:text-foreground"
                                }`}
                              >
                                <GitMerge className="size-3" />
                                Atualizar
                              </button>
                              <button
                                type="button"
                                disabled={isSaving || isApplyingBatch}
                                onClick={() =>
                                  setRows((prev) =>
                                    prev.map((r) =>
                                      r.uid === row.uid ? { ...r, acao: "IGNORAR" } : r
                                    )
                                  )
                                }
                                className={`px-2 py-0.5 rounded text-[11px] font-semibold transition-colors flex items-center gap-1 cursor-pointer ${
                                  row.acao === "IGNORAR"
                                    ? "bg-muted-foreground/20 text-foreground"
                                    : "text-muted-foreground hover:text-foreground"
                                }`}
                              >
                                <Ban className="size-3" />
                                Ignorar
                              </button>
                            </div>

                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={!canConfirmThisRow}
                              onClick={() =>
                                applySingleRow(row, { silentToast: false, reloadAfter: true })
                              }
                              className="h-7 px-2.5 text-[11px] font-semibold gap-1 border-emerald-500/40 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-500/10 cursor-pointer disabled:opacity-40"
                              title="Confirmar e salvar apenas este registro agora"
                            >
                              {isSaving ? (
                                <Loader2 className="size-3 animate-spin" />
                              ) : (
                                <Check className="size-3" />
                              )}
                              Confirmar
                            </Button>

                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              disabled={isSaving || isApplyingBatch}
                              onClick={() => handleRemoveRow(row.uid)}
                              className="size-7 p-0 text-muted-foreground hover:text-destructive cursor-pointer"
                              title="Remover este KML da lista"
                            >
                              <X className="size-3.5" />
                            </Button>
                          </>
                        )}
                      </div>
                    </div>

                    {/* Corpo do Card: Comparação Visual + Seletor de Talhão + Campos */}
                    <div className="p-3.5 space-y-3">
                      {isError && row.erroMensagem && (
                        <div className="rounded-md border border-destructive/35 bg-destructive/10 px-3 py-2 text-xs text-destructive flex items-center gap-2">
                          <AlertCircle className="size-4 shrink-0" />
                          <span>{row.erroMensagem}</span>
                        </div>
                      )}

                      <div className="flex flex-col md:flex-row md:items-center gap-3">
                        {/* Comparação visual mini-shapes */}
                        <div className="flex items-center gap-2 shrink-0">
                          <div className="flex flex-col items-center gap-0.5">
                            <MiniPolygonSvg
                              geojson={target?.geojson_geometria}
                              centroidLat={target?.centroide_lat}
                              centroidLon={target?.centroide_lon}
                              variant="current"
                              emptyLabel={target ? "Sem KML" : "—"}
                            />
                            <span className="text-[9px] uppercase font-semibold text-muted-foreground">
                              Atual
                            </span>
                          </div>
                          <ArrowRight className="size-3.5 text-muted-foreground shrink-0 mb-3" />
                          <div className="flex flex-col items-center gap-0.5">
                            <MiniPolygonSvg
                              geojson={row.item.data.geojson_geometria}
                              centroidLat={row.item.data.center[0]}
                              centroidLon={row.item.data.center[1]}
                              variant="new"
                            />
                            <span className="text-[9px] uppercase font-semibold text-emerald-600 dark:text-emerald-400">
                              Novo KML
                            </span>
                          </div>
                        </div>

                        {/* Seletor do Talhão de Destino */}
                        <div className="flex-1 min-w-0 space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <Label className="text-[11px] font-semibold text-muted-foreground flex items-center gap-1">
                              {entityType === "fisico" ? (
                                <Grid3x3 className="size-3 text-primary" />
                              ) : (
                                <Layers className="size-3 text-primary" />
                              )}
                              {entityLabel} de Destino
                            </Label>
                            <span className="text-[10px] text-muted-foreground truncate">
                              {row.matchReason}
                            </span>
                          </div>
                          <SearchableFilterSelect
                            label={entityLabel}
                            placeholder={`Selecione o ${entityLabel.toLowerCase()} na fazenda...`}
                            searchPlaceholder="Buscar por código ou descrição..."
                            icon={
                              entityType === "fisico" ? (
                                <Grid3x3 className="size-3.5 text-muted-foreground" />
                              ) : (
                                <Layers className="size-3.5 text-muted-foreground" />
                              )
                            }
                            singleSelect={true}
                            hideAllOption={true}
                            options={[
                              { id: "", label: "Nenhum (Não vincular)" },
                              ...targetSelectOptions,
                            ]}
                            selectedIds={row.targetId ? [row.targetId] : []}
                            onChange={(ids) => handleManualTargetChange(row.uid, ids[0] || "")}
                            disabled={isApplied || isSaving || isApplyingBatch}
                            className="h-8 w-full bg-background"
                          />
                        </div>
                      </div>

                      {/* Matriz de Campos para Merge (quando vinculado e marcado para atualizar) */}
                      {target && (row.acao === "ATUALIZAR" || isApplied) && (
                        <div className="rounded-lg border border-border/70 bg-muted/15 overflow-hidden">
                          <div className="grid grid-cols-12 gap-2 px-3 py-1.5 bg-muted/40 border-b border-border/60 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                            <div className="col-span-4">Campo a Atualizar</div>
                            <div className="col-span-4">Valor Atual no Cadastro</div>
                            <div className="col-span-4">Novo Valor do KML</div>
                          </div>

                          {/* Linha 1: Shape / Geometria KML */}
                          <label
                            className={`grid grid-cols-12 gap-2 px-3 py-2 items-center text-xs border-b border-border/40 transition-colors ${
                              isApplied ? "" : "hover:bg-muted/30 cursor-pointer"
                            }`}
                          >
                            <div className="col-span-4 flex items-center gap-2">
                              <Checkbox
                                checked={row.updateShape}
                                disabled={isApplied || isSaving || isApplyingBatch}
                                onCheckedChange={(checked) =>
                                  setRows((prev) =>
                                    prev.map((r) =>
                                      r.uid === row.uid
                                        ? { ...r, updateShape: Boolean(checked) }
                                        : r
                                    )
                                  )
                                }
                              />
                              <span className="font-semibold text-foreground">
                                Shape / Geometria KML
                              </span>
                            </div>
                            <div className="col-span-4 text-muted-foreground truncate">
                              {target.kml_nome ? (
                                <span title={target.kml_nome}>
                                  {target.kml_nome}
                                  {target.area_kml_ha
                                    ? ` (${Number(target.area_kml_ha).toFixed(2)} ha)`
                                    : ""}
                                </span>
                              ) : (
                                <span className="italic">Sem KML vinculado</span>
                              )}
                            </div>
                            <div className="col-span-4 flex items-center gap-1.5 min-w-0">
                              <span
                                className={`truncate font-medium ${
                                  row.updateShape
                                    ? "text-emerald-700 dark:text-emerald-400"
                                    : "text-muted-foreground line-through"
                                }`}
                                title={row.item.data.kml_nome}
                              >
                                {row.item.data.kml_nome} ({newArea.toFixed(2)} ha)
                              </span>
                            </div>
                          </label>

                          {/* Linha 2: Área do Talhão (ha) */}
                          <label
                            className={`grid grid-cols-12 gap-2 px-3 py-2 items-center text-xs transition-colors ${
                              isApplied ? "" : "hover:bg-muted/30 cursor-pointer"
                            }`}
                          >
                            <div className="col-span-4 flex items-center gap-2">
                              <Checkbox
                                checked={row.updateArea}
                                disabled={isApplied || isSaving || isApplyingBatch}
                                onCheckedChange={(checked) =>
                                  setRows((prev) =>
                                    prev.map((r) =>
                                      r.uid === row.uid
                                        ? { ...r, updateArea: Boolean(checked) }
                                        : r
                                    )
                                  )
                                }
                              />
                              <span className="font-semibold text-foreground">
                                Área do Talhão (ha)
                              </span>
                            </div>
                            <div className="col-span-4 text-muted-foreground font-mono">
                              {currentArea > 0 ? `${currentArea.toFixed(2)} ha` : "Não informada"}
                            </div>
                            <div className="col-span-4 flex items-center gap-1.5 flex-wrap">
                              <span
                                className={`font-mono font-semibold ${
                                  row.updateArea
                                    ? "text-emerald-700 dark:text-emerald-400"
                                    : "text-muted-foreground"
                                }`}
                              >
                                {newArea.toFixed(2)} ha
                              </span>
                              {areaSame ? (
                                <Badge
                                  variant="outline"
                                  className="text-[10px] py-0 h-4 px-1.5 text-muted-foreground"
                                >
                                  Igual
                                </Badge>
                              ) : currentArea > 0 ? (
                                <Badge
                                  variant="outline"
                                  className={`text-[10px] py-0 h-4 px-1.5 font-mono ${
                                    row.updateArea
                                      ? "bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/35"
                                      : "bg-muted text-muted-foreground border-border/80"
                                  }`}
                                >
                                  {areaDiff > 0 ? `+${areaDiff.toFixed(2)}` : areaDiff.toFixed(2)} ha
                                </Badge>
                              ) : (
                                <Badge
                                  variant="outline"
                                  className="text-[10px] py-0 h-4 px-1.5 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/30"
                                >
                                  Preencher
                                </Badge>
                              )}
                              {!row.updateArea && !isApplied && (
                                <span className="text-[10px] text-muted-foreground italic">
                                  (mantém atual)
                                </span>
                              )}
                            </div>
                          </label>

                          {!row.updateShape && !row.updateArea && !isApplied && (
                            <div className="px-3 py-1.5 bg-amber-500/10 border-t border-amber-500/25 text-[11px] text-amber-800 dark:text-amber-300">
                              Selecione ao menos um campo acima para atualizar este registro.
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Rodapé Fixo */}
        <div className="px-5 py-3.5 border-t border-border/70 bg-muted/20 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 shrink-0">
          <div className="text-xs text-muted-foreground flex items-center gap-2 flex-wrap">
            {batchProgress ? (
              <span className="font-semibold text-primary flex items-center gap-2">
                <Loader2 className="size-3.5 animate-spin" />
                Atualizando {batchProgress.done} de {batchProgress.total}...
              </span>
            ) : (
              <>
                <span className="font-semibold text-foreground">
                  {stats.selecionados} selecionado(s) para atualizar
                </span>
                <span>·</span>
                <span>{stats.aplicados} aplicado(s)</span>
                <span>·</span>
                <span>{stats.ignorados} ignorado(s)</span>
                {stats.semMatch > 0 && (
                  <>
                    <span>·</span>
                    <span className="text-amber-700 dark:text-amber-400 font-medium">
                      {stats.semMatch} sem correspondência
                    </span>
                  </>
                )}
              </>
            )}
          </div>

          <div className="flex items-center justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isApplyingBatch}
              onClick={() => onOpenChange(false)}
              className="h-9 text-xs cursor-pointer"
            >
              {hadAnyApplied && stats.selecionados === 0 ? "Concluir" : "Fechar"}
            </Button>

            <Button
              type="button"
              size="sm"
              disabled={isApplyingBatch || stats.selecionados === 0}
              onClick={handleApplyBatch}
              className="h-9 px-4 text-xs font-semibold gap-1.5 cursor-pointer bg-primary hover:bg-primary/90 text-primary-foreground"
            >
              {isApplyingBatch ? (
                <>
                  <Loader2 className="size-3.5 animate-spin" />
                  Aplicando...
                </>
              ) : (
                <>
                  <CheckCircle2 className="size-3.5" />
                  Confirmar Selecionados ({stats.selecionados})
                </>
              )}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
