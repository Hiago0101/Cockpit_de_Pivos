import { SincronizacaoModal } from "@/components/common/SincronizacaoModal";
import { useState, useEffect, useMemo, useRef } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  Grid3x3,
  Plus,
  Search,
  Edit2,
  Trash2,
  RefreshCw,
  Loader2,
  AlertCircle,
  Copy,
  Check,
  Building2,
  Eye,
  CloudDownload,
  Database,
  Layers,
  Compass,
  Upload,
  Download,
  Scissors,
  History,
  Calendar,
  Droplets,
  Sun,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { KmlLinkField } from "@/components/common/KmlLinkField";
import { KmlPreviewModal } from "@/components/common/KmlPreviewModal";
import { KmlBatchImportModal } from "@/components/common/KmlBatchImportModal";
import { FieldShapeModal } from "@/components/common/FieldShapeModal";
import { CultureShapeModal } from "@/components/planejamento/CultureShapeModal";
import { parseKmlString, calculatePolygonAreaHa } from "@/lib/kml-parser";
import type { PivotTalhao } from "@/services/api";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
import { DataTablePagination } from "@/components/common/DataTablePagination";
import { SearchableFilterSelect } from "@/components/common/SearchableFilterSelect";
import {
  IrrigationFilterSelect,
  computeIrrigationCounts,
  matchesIrrigationFilter,
} from "@/components/common/IrrigationFilterSelect";
import { SortableTh, useTableSort } from "@/components/common/SortableTableHeader";
import { api, type Farm, type Field, type SyncPimsResponse, type StatusVigenciaTalhao, type CondicaoIrrigacao, type TipoIrrigacao } from "@/services/api";
import { usePermissions } from "@/hooks/usePermissions";
import { TalhaoVigenciasModal } from "@/components/common/TalhaoVigenciasModal";
import {
  computeStatusVigencia,
  formatVigenciaResumo,
  getTodayIso,
  getVigenciaBadgeConfig,
} from "@/lib/vigencia";

export const Route = createFileRoute("/talhoes")({
  head: () => ({
    meta: [
      { title: "Cadastro de Talhões Físicos — Cockpit Agrícola" },
      { name: "description", content: "Cadastro, edição e manutenção de talhões físicos produtivos (irrigados e sequeiro) vinculados às fazendas." },
      { property: "og:title", content: "Cadastro de Talhões Físicos — Cockpit Agrícola" },
      { property: "og:description", content: "Cadastro, edição e manutenção de talhões físicos produtivos (irrigados e sequeiro) vinculados às fazendas." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: TalhoesPage,
});

/**
 * Componente de miniatura geométrica (Shape) do Talhão Físico
 * - Renderiza em escala cartográfica proporcional (aspect-ratio real corrigido pelo cosseno da latitude)
 * - Visual radar GIS de alta precisão com retículo, coordenadas e ponto central (centroide do pivô)
 * - Ação rápida de vincular KML quando o talhão não possuir geometria
 */
function ShapeThumbnail({
  field,
}: {
  field: Field;
}) {
  const shapeData = useMemo(() => {
    if (!field.geojson_geometria) return null;
    let geom: any = field.geojson_geometria;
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
    // Correção de projeção de longitude para latitude real no Brasil
    const aspectCorrection = Math.cos((midLat * Math.PI) / 180);
    const correctedRangeLon = rangeLon * aspectCorrection;

    const maxSpan = Math.max(correctedRangeLon, rangeLat) || 0.00001;

    const size = 52;
    const padding = 6;
    const drawSize = size - padding * 2;

    const drawW = (correctedRangeLon / maxSpan) * drawSize;
    const drawH = (rangeLat / maxSpan) * drawSize;

    const startX = padding + (drawSize - drawW) / 2;
    const startY = padding + (drawSize - drawH) / 2;

    const points = ring
      .filter((pt): pt is [number, number] => Array.isArray(pt) && pt.length >= 2 && typeof pt[0] === "number" && typeof pt[1] === "number")
      .map(([px, py]) => {
        const x = startX + (((px - minLon) * aspectCorrection) / correctedRangeLon) * drawW;
        const y = (size - startY) - ((py - minLat) / rangeLat) * drawH;
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(" ");

    // Centroide / ponto do pivô
    const cLon = field.centroide_lon ?? (minLon + maxLon) / 2;
    const cLat = field.centroide_lat ?? (minLat + maxLat) / 2;
    const dotX = startX + (((cLon - minLon) * aspectCorrection) / correctedRangeLon) * drawW;
    const dotY = (size - startY) - ((cLat - minLat) / rangeLat) * drawH;

    return {
      points,
      dotX,
      dotY,
    };
  }, [field.geojson_geometria, field.centroide_lat, field.centroide_lon]);

  if (!shapeData) {
    return (
      <div
        className="h-11 px-3 rounded-lg border border-dashed border-border/80 bg-muted/20 flex items-center gap-1.5 text-muted-foreground/70 select-none"
        title="Nenhum KML vinculado. Use a opção Editar para anexar o arquivo .kml."
      >
        <span className="text-[11px] font-medium tracking-tight">Sem KML</span>
      </div>
    );
  }

  return (
    <div
      className="relative size-12 shrink-0 rounded-lg border border-emerald-500/40 bg-slate-950 dark:bg-black p-0.5 overflow-hidden shadow-xs select-none"
      title={`Shape: ${field.kml_nome || field.codigo}`}
    >
      <svg viewBox="0 0 52 52" className="size-full overflow-hidden rounded-[6px]">
        {/* Retículo de radar e mira */}
        <circle cx="26" cy="26" r="13" fill="none" stroke="#10b981" strokeOpacity="0.15" strokeDasharray="2 2" />
        <circle cx="26" cy="26" r="22" fill="none" stroke="#10b981" strokeOpacity="0.10" />
        <line x1="26" y1="4" x2="26" y2="48" stroke="#10b981" strokeOpacity="0.15" />
        <line x1="4" y1="26" x2="48" y2="26" stroke="#10b981" strokeOpacity="0.15" />

        {/* Polígono do talhão com glow */}
        <polygon
          points={shapeData.points}
          className="fill-emerald-500/35 stroke-emerald-400 stroke-[1.5]"
          style={{ filter: "drop-shadow(0 0 2px rgba(52, 211, 153, 0.6))" }}
        />

        {/* Ponto central do pivô */}
        <circle
          cx={shapeData.dotX.toFixed(1)}
          cy={shapeData.dotY.toFixed(1)}
          r="2.2"
          className="fill-amber-400 stroke-slate-950 stroke-[0.8]"
        />
      </svg>
    </div>
  );
}

const CONDICAO_IRRIGACAO_LABELS: Record<string, string> = {
  SEQUEIRO: "Sequeiro",
  IRRIGADO: "Irrigado",
};

const TIPO_IRRIGACAO_LABELS: Record<string, string> = {
  PIVO: "Pivô",
  GOTEJAMENTO: "Gotejamento",
};

function TalhoesPage() {
  const { canCreate, canEdit, canDelete, canSync } = usePermissions();
  const [fields, setFields] = useState<Field[]>([]);
  const [farms, setFarms] = useState<Farm[]>([]);
  const [pivotsTalhao, setPivotsTalhao] = useState<PivotTalhao[]>([]);
  const [divisionModalOpen, setDivisionModalOpen] = useState(false);
  const [targetFieldForDivision, setTargetFieldForDivision] = useState<Field | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedFarmFilters, setSelectedFarmFilters] = useState<string[]>([]);
  const [irrigationFilters, setIrrigationFilters] = useState<string[]>([]);
  const [vigenciaFilter, setVigenciaFilter] = useState<StatusVigenciaTalhao | "TODOS">("VIGENTE");
  const [vigenciaRefDate, setVigenciaRefDate] = useState("");
  const [vigenciasModalField, setVigenciasModalField] = useState<Field | null>(null);

  // Paginação
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  // Modal de Visualização (Somente Leitura)
  const [viewingField, setViewingField] = useState<Field | null>(null);

  // Modal de Criação / Edição
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingField, setEditingField] = useState<Field | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  // Campos do formulário
  const [formFazendaId, setFormFazendaId] = useState("");
  const [formCodigo, setFormCodigo] = useState("");
  const [formDescricao, setFormDescricao] = useState("");
  const [formAreaHa, setFormAreaHa] = useState("");
  const [formCondicaoIrrigacao, setFormCondicaoIrrigacao] = useState<CondicaoIrrigacao>("");
  const [formTipoIrrigacao, setFormTipoIrrigacao] = useState<TipoIrrigacao>("");
  const [formIdExterno, setFormIdExterno] = useState("");

  // KML e Geometria do formulário
  const [formKmlNome, setFormKmlNome] = useState("");
  const [formAreaKmlHa, setFormAreaKmlHa] = useState<number | null>(null);
  const [formCentroideLat, setFormCentroideLat] = useState<number | null>(null);
  const [formCentroideLon, setFormCentroideLon] = useState<number | null>(null);
  const [formGeojsonGeometria, setFormGeojsonGeometria] = useState<any>(null);
  const [formKmlConteudo, setFormKmlConteudo] = useState("");
  const [formDataInicioVigencia, setFormDataInicioVigencia] = useState("");
  const [formDataFimVigencia, setFormDataFimVigencia] = useState("");
  const [formModoVigencia, setFormModoVigencia] = useState<"corrigir" | "nova">("corrigir");
  const [formNovaVigenciaInicio, setFormNovaVigenciaInicio] = useState(getTodayIso());
  const [formNovaVigenciaMotivo, setFormNovaVigenciaMotivo] = useState("");

  // Modal de Preview de KML no Mapa
  const [kmlPreviewItem, setKmlPreviewItem] = useState<Field | null>(null);

  // Modal de Importação de KML em Lote por Fazenda
  const [isBatchKmlModalOpen, setIsBatchKmlModalOpen] = useState(false);

  // Modal de Sincronização com PIMS (Exclusivo Oracle direto)
  const [isSyncModalOpen, setIsSyncModalOpen] = useState(false);
  const [syncAmbiente, setSyncAmbiente] = useState<"PROD" | "TESTE">("PROD");
  const [syncFiltro, setSyncFiltro] = useState("");
  const [syncSobrescrever, setSyncSobrescrever] = useState(false);
  const [syncFazendaId, setSyncFazendaId] = useState("");
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncResult, setSyncResult] = useState<SyncPimsResponse | null>(null);

  // Modal de Exclusão
  const [fieldToDelete, setFieldToDelete] = useState<Field | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Copiado ID feedback
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Modal de Edição de Shape e Vértices no Mapa (Talhão Físico)
  const [shapeModalOpen, setShapeModalOpen] = useState(false);
  const [targetFieldForShape, setTargetFieldForShape] = useState<Field | null>(null);
  const importTargetFieldId = useRef<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Abre o editor visual de shape no mapa para o talhão físico
  const handleOpenShapeEditor = (field: Field) => {
    setTargetFieldForShape(field);
    setShapeModalOpen(true);
  };

  // Download do arquivo KML do talhão físico
  const handleDownloadKml = (field: Field) => {
    if (!field.geojson_geometria?.coordinates?.[0]) {
      toast.warning("Este talhão físico ainda não possui geometria cadastrada para download.");
      return;
    }

    const ring = field.geojson_geometria.coordinates[0];
    const coordString = ring.map((pt) => `${pt[0]},${pt[1]},0`).join(" ");

    const kmlContent = `<?xml version="1.0" encoding="UTF-8"?>
<kml xmlns="http://www.opengis.net/kml/2.2">
  <Document>
    <name>${field.codigo}</name>
    <Placemark>
      <name>${field.codigo} - ${field.descricao || field.nome || "Talhão Físico"}</name>
      <description>Área: ${Number(field.area_ha || field.area_kml_ha || 0).toFixed(2)} ha</description>
      <Polygon>
        <outerBoundaryIs>
          <LinearRing>
            <coordinates>${coordString}</coordinates>
          </LinearRing>
        </outerBoundaryIs>
      </Polygon>
    </Placemark>
  </Document>
</kml>`;

    const blob = new Blob([kmlContent], { type: "application/vnd.google-earth.kml+xml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${field.codigo.replace(/[^a-zA-Z0-9_-]/g, "_")}_shape.kml`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    toast.success(`Download do KML iniciado para o talhão físico ${field.codigo}!`);
  };

  // Dispara importação rápida de KML/GeoJSON para o talhão físico
  const handleTriggerImport = (fieldId: string) => {
    importTargetFieldId.current = fieldId;
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
      fileInputRef.current.click();
    }
  };

  // Processa arquivo KML ou GeoJSON importado
  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    const targetId = importTargetFieldId.current;
    if (!file || !targetId) return;

    try {
      const text = await file.text();
      let geojson: any = null;
      let areaHa = 0;

      if (file.name.toLowerCase().endsWith(".json") || file.name.toLowerCase().endsWith(".geojson")) {
        const parsed = JSON.parse(text);
        if (parsed.type === "FeatureCollection" && parsed.features?.[0]?.geometry) {
          geojson = parsed.features[0].geometry;
        } else if (parsed.type === "Polygon" || parsed.type === "MultiPolygon") {
          geojson = parsed;
        } else if (parsed.geometry) {
          geojson = parsed.geometry;
        }
        if (geojson?.coordinates?.[0]) {
          areaHa = calculatePolygonAreaHa(geojson.coordinates[0]);
        }
      } else {
        const parsed = parseKmlString(text, file.name);
        geojson = parsed.geojson_geometria;
        areaHa = parsed.area_ha || 0;
      }

      if (!geojson) {
        toast.error("Não foi possível extrair a geometria deste arquivo.");
        return;
      }

      const updatePayload: Partial<Field> = {
        geojson_geometria: geojson,
        kml_nome: file.name,
      };
      if (areaHa > 0) {
        updatePayload.area_kml_ha = areaHa;
        updatePayload.area_ha = areaHa;
      }

      await api.updateField(targetId, updatePayload);

      toast.success(`Shape importado com sucesso para o talhão físico!`);
      loadData();
    } catch (err: any) {
      toast.error(err?.message || "Erro ao importar arquivo de shape.");
    }
  };

  const loadData = async (refDateOverride?: string) => {
    setIsLoading(true);
    const refDate = refDateOverride !== undefined ? refDateOverride : vigenciaRefDate;
    try {
      const [farmsData, fieldsData, ptsData] = await Promise.all([
        api.getFarms(),
        api.getFields(refDate ? { data_referencia: refDate } : undefined),
        api.getPivotsTalhao(refDate ? { data_referencia: refDate } : undefined).catch(() => []),
      ]);
      setFarms(farmsData);
      setFields(fieldsData);
      setPivotsTalhao(ptsData);
    } catch (err: any) {
      toast.error(err?.message || "Não foi possível carregar os dados de talhões físicos.");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [vigenciaRefDate]);

  const handleOpenCreate = () => {
    setEditingField(null);
    // Se houver apenas 1 fazenda, seleciona automaticamente; caso contrário, vazio
    setFormFazendaId(farms.length === 1 && farms[0] ? farms[0].id : selectedFarmFilters.length === 1 && selectedFarmFilters[0] ? selectedFarmFilters[0] : "");
    setFormCodigo("");
    setFormDescricao("");
    setFormAreaHa("");
    setFormCondicaoIrrigacao("");
    setFormTipoIrrigacao("");
    setFormIdExterno("");
    setFormKmlNome("");
    setFormAreaKmlHa(null);
    setFormCentroideLat(null);
    setFormCentroideLon(null);
    setFormGeojsonGeometria(null);
    setFormKmlConteudo("");
    setFormDataInicioVigencia("");
    setFormDataFimVigencia("");
    setFormModoVigencia("corrigir");
    setFormNovaVigenciaInicio(getTodayIso());
    setFormNovaVigenciaMotivo("");
    setModalError(null);
    setIsModalOpen(true);
  };

  const handleOpenEdit = (field: Field) => {
    setEditingField(field);
    setFormFazendaId(field.fazenda);
    setFormCodigo(field.codigo || "");
    setFormDescricao(field.descricao || field.nome || "");
    setFormAreaHa(field.area_ha ? String(field.area_ha) : "");
    setFormCondicaoIrrigacao((field.condicao_irrigacao as CondicaoIrrigacao) || "");
    setFormTipoIrrigacao((field.tipo_irrigacao as TipoIrrigacao) || "");
    setFormIdExterno(field.id_externo || "");
    setFormKmlNome(field.kml_nome || "");
    setFormAreaKmlHa(field.area_kml_ha ?? null);
    setFormCentroideLat(field.centroide_lat ?? null);
    setFormCentroideLon(field.centroide_lon ?? null);
    setFormGeojsonGeometria(field.geojson_geometria ?? null);
    setFormKmlConteudo(field.kml_conteudo || "");
    setFormDataInicioVigencia(field.data_inicio_vigencia || "");
    setFormDataFimVigencia(field.data_fim_vigencia || "");
    setFormModoVigencia("corrigir");
    setFormNovaVigenciaInicio(getTodayIso());
    setFormNovaVigenciaMotivo("");
    setModalError(null);
    setIsModalOpen(true);
  };

  // Abre modal de criação pré-preenchido com cópia de um talhão físico existente
  const handleOpenDuplicate = (field: Field) => {
    setEditingField(null);
    setFormFazendaId(field.fazenda);
    setFormCodigo(field.codigo || "");
    setFormDescricao(field.descricao || field.nome || "");
    setFormAreaHa(field.area_ha ? String(field.area_ha) : "");
    setFormCondicaoIrrigacao((field.condicao_irrigacao as CondicaoIrrigacao) || "");
    setFormTipoIrrigacao((field.tipo_irrigacao as TipoIrrigacao) || "");
    setFormIdExterno("");
    setFormKmlNome(field.kml_nome || "");
    setFormAreaKmlHa(field.area_kml_ha ?? null);
    setFormCentroideLat(field.centroide_lat ?? null);
    setFormCentroideLon(field.centroide_lon ?? null);
    setFormGeojsonGeometria(field.geojson_geometria ?? null);
    setFormKmlConteudo(field.kml_conteudo || "");
    setFormDataInicioVigencia("");
    setFormDataFimVigencia("");
    setFormModoVigencia("corrigir");
    setFormNovaVigenciaInicio(getTodayIso());
    setFormNovaVigenciaMotivo("");
    setModalError(null);
    setIsModalOpen(true);
    toast.info(`Cópia de "${field.codigo}" carregada! Ajuste o código e salve para criar um novo talhão físico.`);
  };

  const handleSaveField = async (e: React.FormEvent) => {
    e.preventDefault();
    setModalError(null);

    const cleanFazendaId = formFazendaId.trim();
    const cleanCodigo = formCodigo.trim().toUpperCase();
    const cleanDescricao = formDescricao.trim();
    const cleanIdExterno = formIdExterno.trim();

    // 1. Validação de Fazenda
    if (!cleanFazendaId) {
      setModalError("Selecione a fazenda vinculada ao talhão físico.");
      return;
    }

    // 2. Validação de Código
    if (!cleanCodigo) {
      setModalError("O código do talhão físico é obrigatório (ex: PIV-01).");
      return;
    }

    // 3. Validação de Descrição
    if (!cleanDescricao) {
      setModalError("A descrição do talhão físico é obrigatória.");
      return;
    }

    // 4. Validação de duplicidade de código dentro da mesma fazenda
    const codigoDuplicado = fields.find(
      (f) =>
        f.fazenda === cleanFazendaId &&
        f.codigo?.trim().toUpperCase() === cleanCodigo &&
        (!editingField || f.id !== editingField.id)
    );

    if (codigoDuplicado) {
      const fazendaNome = farms.find((farm) => farm.id === cleanFazendaId)?.nome || "nesta fazenda";
      setModalError(`Já existe um talhão físico com o código "${cleanCodigo}" cadastrado na ${fazendaNome}.`);
      return;
    }

    setIsSubmitting(true);

    try {
      const payload: Partial<Field> = {
        fazenda: cleanFazendaId,
        codigo: cleanCodigo,
        descricao: cleanDescricao,
        nome: cleanDescricao.slice(0, 100),
        area_ha: formAreaHa ? Number(formAreaHa) : 0,
        condicao_irrigacao: formCondicaoIrrigacao || "",
        tipo_irrigacao: formCondicaoIrrigacao === "SEQUEIRO" ? "" : (formTipoIrrigacao || ""),
        kml_nome: formKmlNome || "",
        geojson_geometria: formGeojsonGeometria || null,
        area_kml_ha: formAreaKmlHa ?? null,
        centroide_lat: formCentroideLat ?? null,
        centroide_lon: formCentroideLon ?? null,
        kml_conteudo: formKmlConteudo || "",
      };
      if (cleanIdExterno) {
        payload.id_externo = cleanIdExterno;
      }

      if (editingField) {
        if (formModoVigencia === "nova") {
          if (!formNovaVigenciaInicio) {
            setModalError("Informe a data de início para criar a nova vigência.");
            setIsSubmitting(false);
            return;
          }
          payload.criar_nova_vigencia = true;
          payload.nova_vigencia_data_inicio = formNovaVigenciaInicio;
          payload.nova_vigencia_motivo = formNovaVigenciaMotivo.trim() || "Alteração de área/KML";
        } else if ((editingField.vigencias_count ?? 1) <= 1) {
          payload.data_inicio_vigencia = formDataInicioVigencia || null;
          payload.data_fim_vigencia = formDataFimVigencia || null;
        }
        await api.updateField(editingField.id, payload);
        toast.success(
          formModoVigencia === "nova"
            ? `Nova vigência do talhão físico "${cleanCodigo}" criada com sucesso!`
            : `Talhão físico "${cleanCodigo}" atualizado com sucesso!`
        );
      } else {
        payload.data_inicio_vigencia = formDataInicioVigencia || null;
        payload.data_fim_vigencia = formDataFimVigencia || null;
        await api.createField(payload);
        toast.success(`Talhão físico "${cleanCodigo}" cadastrado com sucesso!`);
      }

      setIsModalOpen(false);
      await loadData();
    } catch (err: any) {
      setModalError(err?.message || "Erro ao salvar talhão físico no servidor.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!fieldToDelete) return;
    const target = fieldToDelete;
    setIsDeleting(true);

    try {
      await api.deleteField(target.id);
      setFieldToDelete(null);
      toast.success(`Talhão físico "${target.codigo}" excluído com sucesso!`);
      await loadData();
    } catch (err: any) {
      toast.error(err?.message || `Não foi possível excluir o talhão físico "${target.codigo}".`);
    } finally {
      setIsDeleting(false);
    }
  };

  const handleCopyId = (id: string) => {
    navigator.clipboard.writeText(id);
    setCopiedId(id);
    toast.info("ID copiado para a área de transferência");
    setTimeout(() => setCopiedId(null), 2000);
  };

  const farmOptions = useMemo(() => {
    const existingFarmIds = new Set(fields.map((f) => f.fazenda).filter(Boolean));
    return farms
      .filter((f) => existingFarmIds.has(f.id) || selectedFarmFilters.includes(f.id))
      .map((f) => ({ id: f.id, label: f.nome }));
  }, [farms, fields, selectedFarmFilters]);

  // Contagens por status de vigência (para pílulas rápidas)
  const vigenciaCounts = useMemo(() => {
    const counts = { VIGENTE: 0, FUTURO: 0, ENCERRADO: 0, TODOS: fields.length };
    for (const f of fields) {
      const st = computeStatusVigencia(f, vigenciaRefDate || undefined);
      counts[st] += 1;
    }
    return counts;
  }, [fields, vigenciaRefDate]);

  // Detecta se houve alteração de Área ou KML durante edição (para oferecer nova vigência)
  const hasVersionedEditChange = useMemo(() => {
    if (!editingField) return false;
    const origArea = Number(editingField.area_ha || 0);
    const currArea = formAreaHa ? Number(formAreaHa) : 0;
    const areaChanged = Math.abs(origArea - currArea) > 0.001;
    const kmlChanged =
      (editingField.kml_nome || "") !== (formKmlNome || "") ||
      JSON.stringify(editingField.geojson_geometria || null) !==
        JSON.stringify(formGeojsonGeometria || null);
    return areaChanged || kmlChanged;
  }, [editingField, formAreaHa, formKmlNome, formGeojsonGeometria]);

  // Contagens por irrigação (baseado nos filtros de vigência e fazenda)
  const irrigationCounts = useMemo(() => {
    const base = fields.filter((f) => {
      if (!vigenciaRefDate && vigenciaFilter !== "TODOS") {
        if (computeStatusVigencia(f) !== vigenciaFilter) return false;
      }
      if (selectedFarmFilters.length > 0 && !selectedFarmFilters.includes(f.fazenda)) {
        return false;
      }
      return true;
    });
    return computeIrrigationCounts(base, (f) => ({
      condicao: f.condicao_irrigacao,
      tipo: f.tipo_irrigacao,
    }));
  }, [fields, vigenciaRefDate, vigenciaFilter, selectedFarmFilters]);

  // Filtragem por fazenda, irrigação, status de vigência e termo de busca
  const filteredFields = fields.filter((f) => {
    if (!vigenciaRefDate && vigenciaFilter !== "TODOS") {
      if (computeStatusVigencia(f) !== vigenciaFilter) return false;
    }
    if (selectedFarmFilters.length > 0 && !selectedFarmFilters.includes(f.fazenda)) {
      return false;
    }
    if (!matchesIrrigationFilter(irrigationFilters, f.condicao_irrigacao, f.tipo_irrigacao)) {
      return false;
    }
    const term = searchTerm.toLowerCase();
    const matchesCodigo = f.codigo?.toLowerCase().includes(term);
    const matchesDescricao = (f.descricao || f.nome || "").toLowerCase().includes(term);
    const matchesFazendaNome = f.fazenda_nome?.toLowerCase().includes(term);
    const matchesId = f.id?.toLowerCase().includes(term);
    const matchesExterno = f.id_externo?.toLowerCase().includes(term);
    const matchesIrrigacao =
      (CONDICAO_IRRIGACAO_LABELS[f.condicao_irrigacao || ""] || "").toLowerCase().includes(term) ||
      (TIPO_IRRIGACAO_LABELS[f.tipo_irrigacao || ""] || "").toLowerCase().includes(term);
    return matchesCodigo || matchesDescricao || matchesFazendaNome || matchesId || matchesExterno || matchesIrrigacao;
  });

  // Soma das áreas (ha) dos talhões lógicos vinculados e vigentes conforme a visão selecionada
  const logicalViewLabel = useMemo(() => {
    if (vigenciaRefDate) {
      return `vigentes em ${vigenciaRefDate.split("-").reverse().join("/")}`;
    }
    if (vigenciaFilter === "FUTURO") return "futuros";
    if (vigenciaFilter === "ENCERRADO") return "encerrados";
    return "vigentes";
  }, [vigenciaRefDate, vigenciaFilter]);

  const logicalAreaByPhysicalId = useMemo(() => {
    const map = new Map<
      string,
      {
        totalAreaHa: number;
        count: number;
        items: Array<{ id: string; codigo: string; areaHa: number }>;
      }
    >();
    const targetStatus: StatusVigenciaTalhao = vigenciaRefDate
      ? "VIGENTE"
      : vigenciaFilter === "FUTURO"
      ? "FUTURO"
      : vigenciaFilter === "ENCERRADO"
      ? "ENCERRADO"
      : "VIGENTE";

    for (const pt of pivotsTalhao) {
      if (!pt.pivo_fisico || pt.ativo === false) continue;
      const stPt = pt.status_vigencia || computeStatusVigencia(pt, vigenciaRefDate || undefined);
      if (stPt !== targetStatus) continue;
      const physId = String(pt.pivo_fisico);
      const areaHa = Number(pt.area_ha || 0);
      const entry = map.get(physId) || { totalAreaHa: 0, count: 0, items: [] };
      entry.totalAreaHa += Number.isFinite(areaHa) ? areaHa : 0;
      entry.count += 1;
      entry.items.push({
        id: pt.id,
        codigo: pt.codigo || pt.nome || "Sem código",
        areaHa: Number.isFinite(areaHa) ? areaHa : 0,
      });
      map.set(physId, entry);
    }

    for (const entry of map.values()) {
      entry.items.sort((a, b) => a.codigo.localeCompare(b.codigo, "pt-BR", { numeric: true }));
    }
    return map;
  }, [pivotsTalhao, vigenciaRefDate, vigenciaFilter]);

  const fieldSortAccessors = useMemo(
    () => ({
      kml: (f: Field) => f.kml_nome || (f.geojson_geometria ? "1" : ""),
      fazenda: (f: Field) => {
        const farmObj = farms.find((fm) => fm.id === f.fazenda);
        return f.fazenda_nome || farmObj?.nome || "";
      },
      codigo: (f: Field) => f.codigo || "",
      descricao: (f: Field) => f.descricao || f.nome || "",
      area_ha: (f: Field) => (f.area_ha != null ? Number(f.area_ha) : null),
      area_logicos_ha: (f: Field) => {
        const summary = logicalAreaByPhysicalId.get(f.id);
        return summary ? Number(summary.totalAreaHa.toFixed(4)) : 0;
      },
      irrigacao: (f: Field) =>
        `${CONDICAO_IRRIGACAO_LABELS[f.condicao_irrigacao || ""] || "ZZZ"}_${TIPO_IRRIGACAO_LABELS[f.tipo_irrigacao || ""] || ""}`,
      vigencia: (f: Field) => {
        const st = computeStatusVigencia(f, vigenciaRefDate || undefined);
        const rank = st === "VIGENTE" ? 0 : st === "FUTURO" ? 1 : 2;
        return `${rank}_${f.data_inicio_vigencia || "0000-00-00"}`;
      },
    }),
    [farms, vigenciaRefDate, logicalAreaByPhysicalId]
  );

  const {
    sortedItems: sortedFields,
    sortKey: fieldSortKey,
    sortDir: fieldSortDir,
    toggleSort: toggleFieldSort,
  } = useTableSort(filteredFields, fieldSortAccessors);

  const totalPages = Math.ceil(sortedFields.length / pageSize) || 1;
  const paginatedFields = sortedFields.slice(
    (currentPage - 1) * pageSize,
    currentPage * pageSize
  );

  const handleExecuteSyncTalhoesOracle = async () => {
    setIsSyncing(true);
    setSyncResult(null);

    try {
      const res = await api.syncFieldsPimsOracle({
        sobrescrever_existentes: syncSobrescrever,
        filtro: syncFiltro.trim() || undefined,
        ambiente: syncAmbiente,
        fazenda_id: syncFazendaId || undefined,
      });
      setSyncResult(res);
      if (res.sucesso) {
        toast.success(
          `Sincronização Oracle concluída: ${res.total_criados} talhão(ões) criado(s), ${res.total_atualizados} atualizado(s), ${res.total_ignorados} mantido(s).`
        );
      }
      await loadData();
    } catch (err: any) {
      toast.error(err?.message || "Erro ao consultar e sincronizar talhões diretamente do Oracle.");
    } finally {
      setIsSyncing(false);
    }
  };

  return (
    <div className="flex-1 min-w-0 w-full space-y-6 p-4 sm:p-6 lg:p-8 2xl:px-10">
      {/* Cabeçalho Padronizado */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <div className="grid size-11 place-items-center rounded-xl bg-primary/10 border border-primary/20 text-primary shadow-xs">
            <Grid3x3 className="size-5" />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
              Cadastro de Talhão Físico
            </h1>
            <p className="mt-1 text-xs sm:text-sm text-muted-foreground">
              Gerencie os talhões físicos (irrigados e de sequeiro) vinculados às suas fazendas, códigos, áreas e descrições operacionais.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => loadData()}
            disabled={isLoading}
            className="h-9 gap-1.5 text-xs font-medium cursor-pointer shadow-xs"
            title="Atualizar lista de talhões físicos"
          >
            <RefreshCw className={`size-3.5 ${isLoading ? "animate-spin" : ""}`} />
            <span className="hidden sm:inline">Atualizar</span>
          </Button>

          {canEdit("talhoes") && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => setIsBatchKmlModalOpen(true)}
              disabled={farms.length === 0}
              className="h-9 gap-1.5 text-xs font-medium cursor-pointer shadow-xs border-emerald-500/35 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-500/10"
              title="Importar múltiplos arquivos KML por fazenda com revisão estilo Merge"
            >
              <Upload className="size-3.5" />
              <span>KML em Lote</span>
            </Button>
          )}

          {canSync("talhoes") && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setSyncResult(null);
                setIsSyncModalOpen(true);
              }}
              className="h-9 gap-1.5 text-xs font-medium cursor-pointer shadow-xs border-primary/30 text-primary hover:bg-primary/5"
              title="Sincronização de Talhões"
            >
              <CloudDownload className="size-4" />
              <span>Sincronização</span>
            </Button>
          )}

          {canCreate("talhoes") && (
            <Button
              size="sm"
              onClick={handleOpenCreate}
              className="h-9 gap-1.5 text-xs font-semibold cursor-pointer shadow-xs bg-primary hover:bg-primary/90 text-primary-foreground"
            >
              <Plus className="size-4" />
              Novo Talhão Físico
            </Button>
          )}
        </div>
      </div>

      {/* Alerta se não houver fazendas cadastradas */}
      {!isLoading && farms.length === 0 && (
        <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-800 dark:text-amber-300 flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <AlertCircle className="size-5 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
            <div>
              <p className="font-semibold">Nenhuma fazenda cadastrada</p>
              <p className="text-xs mt-0.5 text-amber-700 dark:text-amber-400">
                Para cadastrar talhões físicos, você precisa vincular a uma fazenda existente. Cadastre primeiro uma fazenda no sistema.
              </p>
            </div>
          </div>
          <Button asChild size="sm" variant="outline" className="shrink-0 bg-background text-xs cursor-pointer">
            <Link to="/fazendas">Ir para Fazendas</Link>
          </Button>
        </div>
      )}

      {/* Barra de Busca e Filtros Padronizada */}
      <div className="flex flex-col gap-3 pt-1">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex flex-col gap-1.5 flex-1 max-w-md">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                type="text"
                placeholder="Buscar por código do talhão físico, descrição ou fazenda..."
                value={searchTerm}
                onChange={(e) => {
                  setSearchTerm(e.target.value);
                  setCurrentPage(1);
                }}
                className="pl-9 h-9 text-xs bg-background border-border/80"
              />
            </div>
            <div className="text-xs font-medium text-muted-foreground pl-1">
              Total de {filteredFields.length} talhão(ões) físico(s) listado(s)
              {vigenciaRefDate ? ` (vigentes em ${vigenciaRefDate.split("-").reverse().join("/")})` : ""}
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {farms.length > 0 && (
              <div className="w-56 sm:w-64">
                <SearchableFilterSelect
                  label="Fazendas"
                  allLabel="Todas as Fazendas"
                  searchPlaceholder="Pesquisar fazenda por nome..."
                  icon={<Building2 className="size-3.5 text-muted-foreground" />}
                  options={farmOptions}
                  selectedIds={selectedFarmFilters}
                  onChange={(ids) => {
                    setSelectedFarmFilters(ids);
                    setCurrentPage(1);
                  }}
                />
              </div>
            )}

            <div className="w-52 sm:w-56">
              <IrrigationFilterSelect
                selectedKeys={irrigationFilters}
                onChange={(keys) => {
                  setIrrigationFilters(keys);
                  setCurrentPage(1);
                }}
                counts={irrigationCounts}
              />
            </div>
          </div>
        </div>

        {/* Pílulas de Status de Vigência + Consulta por Data de Referência */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border/70 bg-muted/20 px-3 py-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-semibold text-muted-foreground mr-1">Vigência:</span>
            {(
              [
                { key: "VIGENTE", label: "Vigentes", count: vigenciaCounts.VIGENTE },
                { key: "FUTURO", label: "Futuros", count: vigenciaCounts.FUTURO },
                { key: "ENCERRADO", label: "Encerrados", count: vigenciaCounts.ENCERRADO },
                { key: "TODOS", label: "Todos", count: vigenciaCounts.TODOS },
              ] as const
            ).map((pill) => {
              const active = !vigenciaRefDate && vigenciaFilter === pill.key;
              return (
                <button
                  key={pill.key}
                  type="button"
                  onClick={() => {
                    if (vigenciaRefDate) setVigenciaRefDate("");
                    setVigenciaFilter(pill.key);
                    setCurrentPage(1);
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold border transition-colors cursor-pointer ${
                    active
                      ? "bg-primary text-primary-foreground border-primary shadow-2xs"
                      : "bg-background text-muted-foreground border-border/80 hover:text-foreground hover:bg-muted/60"
                  }`}
                >
                  <span>{pill.label}</span>
                  <span className={`text-[10px] px-1.5 rounded-full ${active ? "bg-primary-foreground/20 text-primary-foreground" : "bg-muted text-muted-foreground"}`}>
                    {pill.count}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-1.5">
            <Calendar className="size-3.5 text-muted-foreground" />
            <span className="text-[11px] font-medium text-muted-foreground whitespace-nowrap">Na data:</span>
            <Input
              type="date"
              value={vigenciaRefDate}
              onChange={(e) => {
                setVigenciaRefDate(e.target.value);
                setCurrentPage(1);
              }}
              className="h-7 w-36 text-[11px] bg-background px-2"
              title="Consultar talhões e suas áreas/KML vigentes em uma data específica"
            />
            {vigenciaRefDate && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-7 px-2 text-[11px]"
                onClick={() => {
                  setVigenciaRefDate("");
                  setCurrentPage(1);
                }}
              >
                Limpar
              </Button>
            )}
          </div>
        </div>
      </div>

      {/* Tabela de Talhões Físicos Padronizada */}
      <Card className="shadow-xs border-border/80 overflow-hidden">
        <CardContent className="p-0">
          {isLoading ? (
            <div className="flex flex-col items-center justify-center py-16 text-center">
              <Loader2 className="size-8 animate-spin text-primary mb-2" />
              <p className="text-sm font-medium text-muted-foreground">Carregando talhões físicos...</p>
            </div>
          ) : filteredFields.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-center px-4">
              <div className="size-12 rounded-full bg-muted/60 flex items-center justify-center mb-3">
                <Grid3x3 className="size-6 text-muted-foreground/60" />
              </div>
              <h3 className="text-base font-semibold text-foreground">Nenhum talhão físico encontrado</h3>
              <p className="text-xs text-muted-foreground max-w-sm mt-1 mb-4">
                {searchTerm || selectedFarmFilters.length > 0
                  ? "Nenhum resultado corresponde aos filtros aplicados. Tente ajustar os termos."
                  : farms.length === 0
                  ? "Cadastre uma fazenda primeiro para poder registrar seus talhões físicos."
                  : "Nenhum talhão físico cadastrado. Cadastre o primeiro talhão físico para a fazenda."}
              </p>
              {farms.length === 0 ? (
                <Button asChild size="sm" className="gap-1.5 text-xs font-semibold cursor-pointer">
                  <Link to="/fazendas">Cadastrar Fazenda</Link>
                </Button>
              ) : (
                <Button size="sm" onClick={handleOpenCreate} className="gap-1.5 text-xs font-semibold cursor-pointer">
                  <Plus className="size-3.5" />
                  Cadastrar Primeiro Talhão Físico
                </Button>
              )}
            </div>
          ) : (
            <>
              <DataTablePagination
                currentPage={currentPage}
                totalPages={totalPages}
                pageSize={pageSize}
                totalItems={filteredFields.length}
                onPageChange={setCurrentPage}
                onPageSizeChange={(size) => {
                  setPageSize(size);
                  setCurrentPage(1);
                }}
                itemName="talhões físicos"
                position="top"
              />
              <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-muted/40 border-b border-border/60 text-[11px] font-semibold text-muted-foreground uppercase tracking-wider select-none">
                  <tr>
                    <SortableTh columnKey="kml" sortKey={fieldSortKey} sortDir={fieldSortDir} onSort={(k) => { toggleFieldSort(k); setCurrentPage(1); }} className="px-5 py-3.5 text-left">
                      Shape / KML
                    </SortableTh>
                    <SortableTh columnKey="fazenda" sortKey={fieldSortKey} sortDir={fieldSortDir} onSort={(k) => { toggleFieldSort(k); setCurrentPage(1); }} className="px-6 py-3.5">
                      Fazenda Vinculada
                    </SortableTh>
                    <SortableTh columnKey="codigo" sortKey={fieldSortKey} sortDir={fieldSortDir} onSort={(k) => { toggleFieldSort(k); setCurrentPage(1); }} className="px-6 py-3.5">
                      Código do Talhão Físico
                    </SortableTh>
                    <SortableTh columnKey="descricao" sortKey={fieldSortKey} sortDir={fieldSortDir} onSort={(k) => { toggleFieldSort(k); setCurrentPage(1); }} className="px-6 py-3.5">
                      Descrição
                    </SortableTh>
                    <SortableTh columnKey="area_ha" sortKey={fieldSortKey} sortDir={fieldSortDir} onSort={(k) => { toggleFieldSort(k); setCurrentPage(1); }} className="px-6 py-3.5">
                      Área (ha)
                    </SortableTh>
                    <SortableTh
                      columnKey="area_logicos_ha"
                      sortKey={fieldSortKey}
                      sortDir={fieldSortDir}
                      onSort={(k) => { toggleFieldSort(k); setCurrentPage(1); }}
                      className="px-6 py-3.5"
                      title={`Soma das áreas (ha) dos talhões lógicos vinculados e ${logicalViewLabel}`}
                    >
                      Área Lógicos (ha)
                    </SortableTh>
                    <SortableTh columnKey="irrigacao" sortKey={fieldSortKey} sortDir={fieldSortDir} onSort={(k) => { toggleFieldSort(k); setCurrentPage(1); }} className="px-6 py-3.5">
                      Irrigação
                    </SortableTh>
                    <SortableTh columnKey="vigencia" sortKey={fieldSortKey} sortDir={fieldSortDir} onSort={(k) => { toggleFieldSort(k); setCurrentPage(1); }} className="px-6 py-3.5">
                      Vigência
                    </SortableTh>
                    <th className="px-6 py-3.5 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {paginatedFields.map((field) => {
                    const farmObj = farms.find((f) => f.id === field.fazenda);
                    const farmNome = field.fazenda_nome || farmObj?.nome || "Fazenda Vinculada";
                    const farmFilial = field.fazenda_filial || farmObj?.filial || farmObj?.codigo || "";

                    return (
                      <tr key={field.id} className="hover:bg-muted/30 transition-colors">
                        {/* Coluna Shape / KML */}
                        <td className="px-5 py-3">
                          <div className="flex items-center gap-3">
                            <ShapeThumbnail field={field} />
                            {field.kml_nome && (
                              <div className="flex flex-col text-left">
                                <span className="text-xs font-semibold text-foreground truncate max-w-[130px]" title={field.kml_nome}>
                                  {field.kml_nome}
                                </span>
                                <span className="text-[11px] font-mono text-emerald-600 dark:text-emerald-400 font-medium">
                                  {field.area_kml_ha ? `${Number(field.area_kml_ha).toFixed(2)} ha` : field.area_ha ? `${Number(field.area_ha).toFixed(2)} ha` : "—"}
                                </span>
                              </div>
                            )}
                          </div>
                        </td>

                        {/* Coluna Fazenda Vinculada */}
                        <td className="px-6 py-4">
                          <div className="flex items-center gap-2">
<Building2 className="size-3.5 text-muted-foreground shrink-0" />
                            <span className="font-semibold text-foreground text-sm">{farmNome}</span>
                            {farmFilial && (
                              <Badge variant="outline" className="font-mono text-[11px] bg-primary/5 text-primary border-primary/20">
                                Cód: {farmFilial}
                              </Badge>
                            )}
                          </div>
                        </td>

                        {/* Coluna Código */}
                        <td className="px-6 py-4">
                          <Badge variant="secondary" className="font-mono font-bold text-xs uppercase px-2.5 py-0.5">
                            {field.codigo}
                          </Badge>
                        </td>

                        {/* Coluna Descrição */}
                        <td className="px-6 py-4">
                          <span className="text-foreground text-sm font-medium">
                            {field.descricao || field.nome || "—"}
                          </span>
                        </td>

                        {/* Coluna Área (ha) */}
                        <td className="px-6 py-4">
                          <span className="font-semibold text-foreground text-sm">
                            {field.area_ha ? `${Number(field.area_ha).toFixed(2)} ha` : "—"}
                          </span>
                        </td>

                        {/* Coluna Área Lógicos (ha) */}
                        <td className="px-6 py-4">
                          {(() => {
                            const logicalSummary = logicalAreaByPhysicalId.get(field.id);
                            if (!logicalSummary || logicalSummary.count === 0) {
                              return (
                                <div
                                  className="flex flex-col items-start"
                                  title={`Nenhum talhão lógico vinculado (${logicalViewLabel})`}
                                >
                                  <span className="text-muted-foreground text-xs">—</span>
                                  <span className="text-[10px] text-muted-foreground/70">0 vinculados</span>
                                </div>
                              );
                            }

                            const physicalArea = Number(field.area_ha || 0);
                            const diff = logicalSummary.totalAreaHa - physicalArea;
                            const hasDiff = physicalArea > 0 && Math.abs(diff) > 0.05;
                            const tooltipLines = [
                              `Talhões lógicos (${logicalViewLabel}):`,
                              ...logicalSummary.items.map(
                                (it) => `• ${it.codigo}: ${it.areaHa.toFixed(2)} ha`
                              ),
                              `Total: ${logicalSummary.totalAreaHa.toFixed(2)} ha`,
                            ];
                            if (hasDiff) {
                              tooltipLines.push(
                                `Diferença vs. físico: ${diff > 0 ? "+" : ""}${diff.toFixed(2)} ha`
                              );
                            }

                            return (
                              <div
                                className="flex flex-col items-start gap-0.5"
                                title={tooltipLines.join("\n")}
                              >
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className="font-semibold text-foreground text-sm whitespace-nowrap">
                                    {logicalSummary.totalAreaHa.toFixed(2)} ha
                                  </span>
                                  {hasDiff && (
                                    <Badge
                                      variant="outline"
                                      className={`text-[10px] py-0 h-4 px-1.5 font-mono font-semibold ${
                                        diff > 0
                                          ? "bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/30"
                                          : "bg-muted text-muted-foreground border-border/80"
                                      }`}
                                    >
                                      {diff > 0 ? `+${diff.toFixed(2)}` : diff.toFixed(2)} ha
                                    </Badge>
                                  )}
                                </div>
                                <span className="text-[11px] text-muted-foreground">
                                  {logicalSummary.count}{" "}
                                  {logicalSummary.count === 1 ? "talhão lógico" : "talhões lógicos"}
                                </span>
                              </div>
                            );
                          })()}
                        </td>

                        {/* Coluna Irrigação */}
                        <td className="px-6 py-4">
                          {field.condicao_irrigacao === "IRRIGADO" ? (
                            <div className="flex flex-col items-start gap-1">
                              <Badge
                                variant="outline"
                                className="text-[11px] font-semibold gap-1 bg-sky-500/10 text-sky-700 dark:text-sky-300 border-sky-500/30"
                              >
                                <Droplets className="size-3" />
                                Irrigado
                              </Badge>
                              {field.tipo_irrigacao && (
                                <span className="text-[11px] font-medium text-muted-foreground pl-0.5">
                                  {TIPO_IRRIGACAO_LABELS[field.tipo_irrigacao] || field.tipo_irrigacao}
                                </span>
                              )}
                            </div>
                          ) : field.condicao_irrigacao === "SEQUEIRO" ? (
                            <Badge
                              variant="outline"
                              className="text-[11px] font-semibold gap-1 bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/30"
                            >
                              <Sun className="size-3" />
                              Sequeiro
                            </Badge>
                          ) : (
                            <span className="text-muted-foreground italic text-xs">—</span>
                          )}
                        </td>

                        {/* Coluna Vigência */}
                        <td className="px-6 py-4">
                          {(() => {
                            const stVig = computeStatusVigencia(field, vigenciaRefDate || undefined);
                            const badgeVig = getVigenciaBadgeConfig(stVig);
                            const vCount = field.vigencias_count ?? 1;
                            return (
                              <button
                                type="button"
                                onClick={() => setVigenciasModalField(field)}
                                className="flex flex-col items-start gap-1 text-left group cursor-pointer"
                                title="Clique para ver o histórico de vigências"
                              >
                                <div className="flex items-center gap-1.5">
                                  <Badge variant="outline" className={`text-[10px] py-0 h-5 font-semibold gap-1 ${badgeVig.className}`}>
                                    <span className={`size-1.5 rounded-full ${badgeVig.dotClassName}`} />
                                    {badgeVig.label}
                                  </Badge>
                                  {vCount > 1 && (
                                    <Badge variant="outline" className="text-[10px] py-0 h-5 bg-primary/5 text-primary border-primary/25 font-semibold">
                                      {vCount} versões
                                    </Badge>
                                  )}
                                </div>
                                <span className="text-[11px] text-muted-foreground group-hover:text-foreground transition-colors">
                                  {formatVigenciaResumo(field)}
                                </span>
                              </button>
                            );
                          })()}
                        </td>

                        {/* Coluna Ações */}
                        <td className="px-6 py-4 text-right">
                          <div className="flex items-center justify-end gap-1">
                            {/* Gerenciar Vigências */}
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => setVigenciasModalField(field)}
                              className="size-8 p-0 text-muted-foreground hover:text-primary hover:bg-primary/10 cursor-pointer"
                              title="Vigências e Histórico de Versões"
                            >
                              <History className="size-4" />
                            </Button>
                            {/* Ajustar Divisão do Talhão Físico no Mapa */}
                            {canEdit("talhoes") && (
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => {
                                  if (!field.geojson_geometria) {
                                    toast.warning("Anexe um KML ao talhão físico antes de ajustar suas divisões.");
                                    return;
                                  }
                                  setTargetFieldForDivision(field);
                                  setDivisionModalOpen(true);
                                }}
                                disabled={!field.geojson_geometria}
                                className="h-8 px-2.5 text-xs gap-1 text-primary border-primary/30 bg-primary/5 hover:bg-primary/15 cursor-pointer disabled:opacity-40 font-semibold"
                                title={
                                  field.geojson_geometria
                                    ? "Ajustar divisões existentes (ex: P1A, P1B) ou criar nova divisão (ex: P1C)"
                                    : "Anexe um KML neste talhão físico para poder ajustar divisões"
                                }
                              >
                                <Scissors className="size-3.5" />
                                <span className="hidden xl:inline">Ajustar Divisão</span>
                              </Button>
                            )}

                            {/* Baixar KML / Shape */}
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => handleDownloadKml(field)}
                              disabled={!field.geojson_geometria}
                              className="size-8 p-0 text-muted-foreground hover:text-primary hover:bg-primary/10 cursor-pointer disabled:opacity-30"
                              title={field.geojson_geometria ? "Baixar arquivo KML deste talhão físico" : "Talhão físico sem shape cadastrado"}
                            >
                              <Download className="size-4" />
                            </Button>

                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => setViewingField(field)}
                              className="h-8 px-2.5 text-xs text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer"
                              title="Visualizar Talhão Físico"
                            >
                              <Eye className="size-3.5 text-primary" />
                            </Button>

                            {canCreate("talhoes") && (
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => handleOpenDuplicate(field)}
                                className="h-8 px-2.5 text-xs text-muted-foreground hover:text-primary hover:bg-primary/10 cursor-pointer"
                                title="Copiar talhão físico para criar um novo"
                              >
                                <Copy className="size-3.5" />
                              </Button>
                            )}

                            {canEdit("talhoes") && (
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => handleOpenEdit(field)}
                                className="h-8 px-2.5 text-xs cursor-pointer hover:bg-muted"
                                title="Editar Talhão Físico"
                              >
                                <Edit2 className="size-3.5" />
                              </Button>
                            )}

                            {canDelete("talhoes") && (
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => setFieldToDelete(field)}
                                className="h-8 px-2.5 text-xs text-destructive hover:bg-destructive/10 hover:text-destructive cursor-pointer"
                                title="Excluir Talhão Físico"
                              >
                                <Trash2 className="size-3.5" />
                              </Button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
          )}
        </CardContent>
      </Card>

      {/* MODAL: Criação / Edição de Talhão Físico */}
      <Dialog open={isModalOpen} onOpenChange={setIsModalOpen}>
        <DialogContent className="max-w-2xl sm:max-w-2xl max-h-[92vh] overflow-y-auto p-5 sm:p-6">
          <DialogHeader className="pb-1">
            <DialogTitle className="text-lg font-bold">
              {editingField ? "Editar Talhão Físico" : "Novo Talhão Físico"}
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              {editingField
                ? "Atualize as informações do talhão físico selecionado."
                : "Preencha os dados do talhão físico e vincule-o a uma fazenda."}
            </DialogDescription>
          </DialogHeader>

          {modalError && (
            <div className="rounded-md border border-destructive/30 bg-destructive/10 p-2.5 text-xs text-destructive flex items-center gap-2">
              <AlertCircle className="size-4 shrink-0" />
              <span>{modalError}</span>
            </div>
          )}

          <form onSubmit={handleSaveField} className="space-y-3 pt-1">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-3">
              {/* Vincular Fazenda */}
              <div className="space-y-1">
                <Label htmlFor="fazenda" className="text-xs font-semibold">
                  Fazenda Vinculada *
                </Label>
                <SearchableFilterSelect
                  label="Fazenda"
                  placeholder="Selecione uma fazenda..."
                  searchPlaceholder="Pesquisar fazenda por nome..."
                  icon={<Building2 className="size-3.5 text-muted-foreground" />}
                  options={farmOptions}
                  selectedIds={formFazendaId ? [formFazendaId] : []}
                  onChange={(ids) => setFormFazendaId(ids[0] || "")}
                  singleSelect={true}
                  className="h-9"
                />
              </div>

              {/* Código */}
              <div className="space-y-1">
                <Label htmlFor="codigo" className="text-xs font-semibold">
                  Código do Talhão Físico *
                </Label>
                <Input
                  id="codigo"
                  placeholder="Ex: PIV-01, T-01, SQ-05"
                  value={formCodigo}
                  onChange={(e) => setFormCodigo(e.target.value.toUpperCase())}
                  required
                  className="h-9 text-xs sm:text-sm uppercase font-mono"
                />
              </div>

              {/* Descrição */}
              <div className="space-y-1">
                <Label htmlFor="descricao" className="text-xs font-semibold">
                  Descrição *
                </Label>
                <Input
                  id="descricao"
                  placeholder="Ex: Talhão 01 Sede / Pivô 01"
                  value={formDescricao}
                  onChange={(e) => setFormDescricao(e.target.value)}
                  required
                  className="h-9 text-xs sm:text-sm"
                />
              </div>

              {/* Área (ha) */}
              <div className="space-y-1">
                <Label htmlFor="area_ha" className="text-xs font-semibold">
                  Área (ha)
                </Label>
                <Input
                  id="area_ha"
                  type="number"
                  step="0.01"
                  min="0"
                  placeholder="Ex: 85.50"
                  value={formAreaHa}
                  onChange={(e) => setFormAreaHa(e.target.value)}
                  className="h-9 text-xs sm:text-sm"
                />
              </div>

              {/* Condição de Irrigação */}
              <div className="space-y-1">
                <Label htmlFor="condicao_irrigacao" className="text-xs font-semibold">
                  Condição de Irrigação
                </Label>
                <select
                  id="condicao_irrigacao"
                  value={formCondicaoIrrigacao}
                  onChange={(e) => {
                    const val = e.target.value as CondicaoIrrigacao;
                    setFormCondicaoIrrigacao(val);
                    if (val === "SEQUEIRO") {
                      setFormTipoIrrigacao("");
                    }
                  }}
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-xs sm:text-sm shadow-2xs transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                >
                  <option value="">Não informada</option>
                  <option value="IRRIGADO">Irrigado</option>
                  <option value="SEQUEIRO">Sequeiro</option>
                </select>
              </div>

              {/* Tipo de Irrigação */}
              <div className="space-y-1">
                <Label htmlFor="tipo_irrigacao" className="text-xs font-semibold">
                  Tipo de Irrigação
                </Label>
                <select
                  id="tipo_irrigacao"
                  value={formCondicaoIrrigacao === "SEQUEIRO" ? "" : formTipoIrrigacao}
                  disabled={formCondicaoIrrigacao === "SEQUEIRO"}
                  onChange={(e) => {
                    const val = e.target.value as TipoIrrigacao;
                    setFormTipoIrrigacao(val);
                    if (val && !formCondicaoIrrigacao) {
                      setFormCondicaoIrrigacao("IRRIGADO");
                    }
                  }}
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-xs sm:text-sm shadow-2xs transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <option value="">
                    {formCondicaoIrrigacao === "SEQUEIRO"
                      ? "Não se aplica (Sequeiro)"
                      : "Não informado"}
                  </option>
                  <option value="PIVO">Pivô</option>
                  <option value="GOTEJAMENTO">Gotejamento</option>
                </select>
              </div>

              {/* ID Externo (Opcional) */}
              <div className="space-y-1 sm:col-span-2">
                <Label htmlFor="id_externo" className="text-xs font-semibold">
                  ID Externo (Opcional)
                </Label>
                <Input
                  id="id_externo"
                  placeholder="Ex: 90210, PIV-EXT-01"
                  value={formIdExterno}
                  onChange={(e) => setFormIdExterno(e.target.value)}
                  className="h-9 text-xs sm:text-sm font-mono"
                />
              </div>

              {/* Vigência (Início / Fim) — criação ou talhão com 1 versão */}
              {(!editingField || (editingField.vigencias_count ?? 1) <= 1) && (
                <>
                  <div className="space-y-1">
                    <Label htmlFor="data_inicio_vigencia" className="text-xs font-semibold">
                      Início da Vigência (Opcional)
                    </Label>
                    <Input
                      id="data_inicio_vigencia"
                      type="date"
                      value={formDataInicioVigencia}
                      onChange={(e) => setFormDataInicioVigencia(e.target.value)}
                      className="h-9 text-xs sm:text-sm"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="data_fim_vigencia" className="text-xs font-semibold">
                      Fim da Vigência (Opcional)
                    </Label>
                    <Input
                      id="data_fim_vigencia"
                      type="date"
                      value={formDataFimVigencia}
                      onChange={(e) => setFormDataFimVigencia(e.target.value)}
                      className="h-9 text-xs sm:text-sm"
                    />
                  </div>
                </>
              )}

              {/* Vínculo de Shape KML */}
              <div className="sm:col-span-2 pt-2 border-t border-border/60">
                <KmlLinkField
                  kmlNome={formKmlNome}
                  areaKmlHa={formAreaKmlHa}
                  centroideLat={formCentroideLat}
                  centroideLon={formCentroideLon}
                  geojsonGeometria={formGeojsonGeometria}
                  codigoPivo={formCodigo}
                  fazendaCodigoOrName={farms.find((f) => f.id === formFazendaId)?.nome || ""}
                  onKmlChange={(parsed) => {
                    if (parsed) {
                      setFormKmlNome(parsed.kml_nome);
                      setFormAreaKmlHa(parsed.area_ha);
                      setFormCentroideLat(parsed.center[0]);
                      setFormCentroideLon(parsed.center[1]);
                      setFormGeojsonGeometria(parsed.geojson_geometria);
                      setFormKmlConteudo(parsed.kml_conteudo || "");
                    } else {
                      setFormKmlNome("");
                      setFormAreaKmlHa(null);
                      setFormCentroideLat(null);
                      setFormCentroideLon(null);
                      setFormGeojsonGeometria(null);
                      setFormKmlConteudo("");
                    }
                  }}
                  onApplyArea={(areaHa) => {
                    setFormAreaHa(String(areaHa));
                  }}
                />
              </div>

              {/* Opção de Versionamento ao alterar Área ou KML em edição */}
              {editingField && hasVersionedEditChange && (
                <div className="sm:col-span-2 rounded-lg border border-primary/30 bg-primary/5 p-3 space-y-2.5">
                  <div className="text-xs font-bold text-foreground flex items-center gap-1.5">
                    <History className="size-3.5 text-primary" />
                    Área ou KML alterado — como deseja registrar esta mudança?
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <label
                      className={`flex items-start gap-2 rounded-md border p-2.5 cursor-pointer text-xs transition-colors ${
                        formModoVigencia === "corrigir"
                          ? "border-primary bg-background shadow-2xs"
                          : "border-border/70 bg-background/50 hover:bg-background"
                      }`}
                    >
                      <input
                        type="radio"
                        name="modo_vigencia_tf"
                        checked={formModoVigencia === "corrigir"}
                        onChange={() => setFormModoVigencia("corrigir")}
                        className="mt-0.5 accent-primary"
                      />
                      <div>
                        <p className="font-semibold text-foreground">Corrigir vigência atual</p>
                        <p className="text-[11px] text-muted-foreground">
                          Atualiza os dados da versão vigente sem criar novo período.
                        </p>
                      </div>
                    </label>
                    <label
                      className={`flex items-start gap-2 rounded-md border p-2.5 cursor-pointer text-xs transition-colors ${
                        formModoVigencia === "nova"
                          ? "border-primary bg-background shadow-2xs"
                          : "border-border/70 bg-background/50 hover:bg-background"
                      }`}
                    >
                      <input
                        type="radio"
                        name="modo_vigencia_tf"
                        checked={formModoVigencia === "nova"}
                        onChange={() => setFormModoVigencia("nova")}
                        className="mt-0.5 accent-primary"
                      />
                      <div>
                        <p className="font-semibold text-foreground">Criar nova vigência</p>
                        <p className="text-[11px] text-muted-foreground">
                          Preserva área/KML anteriores até o dia anterior e inicia nova versão.
                        </p>
                      </div>
                    </label>
                  </div>

                  {formModoVigencia === "nova" && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                      <div className="space-y-1">
                        <Label className="text-[11px] font-semibold">Válido a partir de *</Label>
                        <Input
                          type="date"
                          value={formNovaVigenciaInicio}
                          onChange={(e) => setFormNovaVigenciaInicio(e.target.value)}
                          required
                          className="h-8 text-xs bg-background"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-[11px] font-semibold">Motivo da mudança</Label>
                        <Input
                          value={formNovaVigenciaMotivo}
                          onChange={(e) => setFormNovaVigenciaMotivo(e.target.value)}
                          placeholder="Ex: Redimensionamento do talhão / Novo KML"
                          className="h-8 text-xs bg-background"
                        />
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            <DialogFooter className="pt-2 gap-2 sm:justify-end">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setIsModalOpen(false)}
                disabled={isSubmitting}
                className="h-8 text-xs cursor-pointer"
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={isSubmitting}
                className="h-8 text-xs cursor-pointer font-semibold"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="size-3.5 animate-spin mr-1.5" />
                    Salvando...
                  </>
                ) : editingField ? (
                  "Salvar Alterações"
                ) : (
                  "Cadastrar Talhão Físico"
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* MODAL: Visualização de Talhão Físico (Somente Leitura) */}
      <Dialog open={Boolean(viewingField)} onOpenChange={(open) => !open && setViewingField(null)}>
        <DialogContent className="sm:max-w-[500px]">
          <DialogHeader>
            <div className="flex items-center gap-2">
              <div className="grid size-8 place-items-center rounded-lg bg-primary/10 text-primary">
                <Grid3x3 className="size-4" />
              </div>
              <div>
                <DialogTitle className="text-lg font-bold">
                  Detalhes do Talhão Físico
                </DialogTitle>
                <DialogDescription className="text-xs text-muted-foreground">
                  Informações cadastrais completas em modo de visualização.
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          {viewingField && (
            <div className="space-y-4 py-2 text-xs">
              <div className="grid grid-cols-2 gap-3 p-3.5 rounded-lg border border-border/80 bg-muted/20">
                <div className="space-y-1">
                  <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                    Fazenda Vinculada
                  </span>
                  <p className="font-bold text-foreground text-sm flex items-center gap-1.5">
                    <Building2 className="size-3.5 text-muted-foreground" />
                    {viewingField.fazenda_nome || farms.find((f) => f.id === viewingField.fazenda)?.nome || "—"}
                  </p>
                  {(viewingField.fazenda_filial || farms.find((f) => f.id === viewingField.fazenda)?.filial) && (
                    <Badge variant="outline" className="font-mono text-[10px] bg-primary/5 text-primary border-primary/20">
                      Cód: {viewingField.fazenda_filial || farms.find((f) => f.id === viewingField.fazenda)?.filial}
                    </Badge>
                  )}
                </div>

                <div className="space-y-1">
                  <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                    Código do Talhão Físico
                  </span>
                  <div>
                    <Badge variant="secondary" className="font-mono font-bold text-xs uppercase px-2.5 py-0.5">
                      {viewingField.codigo}
                    </Badge>
                  </div>
                </div>

                <div className="col-span-2 space-y-1 border-t border-border/40 pt-2.5">
                  <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                    Descrição do Talhão Físico
                  </span>
                  <p className="font-medium text-foreground text-sm">
                    {viewingField.descricao || viewingField.nome || "—"}
                  </p>
                </div>

                <div className="space-y-1 border-t border-border/40 pt-2.5">
                  <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                    Área Cultivável
                  </span>
                  <p className="font-bold text-foreground text-sm">
                    {viewingField.area_ha ? `${Number(viewingField.area_ha).toFixed(2)} ha` : "Não informada"}
                  </p>
                </div>

                <div className="space-y-1 border-t border-border/40 pt-2.5">
                  <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                    Soma Talhões Lógicos ({logicalViewLabel})
                  </span>
                  {(() => {
                    const summary = logicalAreaByPhysicalId.get(viewingField.id);
                    if (!summary || summary.count === 0) {
                      return <p className="text-muted-foreground italic text-xs">Nenhum vinculado</p>;
                    }
                    return (
                      <div className="space-y-1">
                        <p className="font-bold text-foreground text-sm">
                          {summary.totalAreaHa.toFixed(2)} ha{" "}
                          <span className="text-[11px] font-normal text-muted-foreground">
                            ({summary.count} {summary.count === 1 ? "talhão" : "talhões"})
                          </span>
                        </p>
                        <div className="flex flex-wrap gap-1">
                          {summary.items.map((it) => (
                            <Badge
                              key={it.id}
                              variant="outline"
                              className="text-[10px] font-mono bg-background/80"
                            >
                              {it.codigo}: {it.areaHa.toFixed(2)} ha
                            </Badge>
                          ))}
                        </div>
                      </div>
                    );
                  })()}
                </div>

                <div className="space-y-1 border-t border-border/40 pt-2.5">
                  <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                    Condição de Irrigação
                  </span>
                  <div>
                    {viewingField.condicao_irrigacao === "IRRIGADO" ? (
                      <Badge
                        variant="outline"
                        className="text-xs font-semibold gap-1 bg-sky-500/10 text-sky-700 dark:text-sky-300 border-sky-500/30"
                      >
                        <Droplets className="size-3" />
                        Irrigado
                      </Badge>
                    ) : viewingField.condicao_irrigacao === "SEQUEIRO" ? (
                      <Badge
                        variant="outline"
                        className="text-xs font-semibold gap-1 bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/30"
                      >
                        <Sun className="size-3" />
                        Sequeiro
                      </Badge>
                    ) : (
                      <span className="text-muted-foreground italic text-xs">Não informada</span>
                    )}
                  </div>
                </div>

                <div className="space-y-1 border-t border-border/40 pt-2.5">
                  <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                    Tipo de Irrigação
                  </span>
                  <p className="font-semibold text-foreground text-sm">
                    {viewingField.condicao_irrigacao === "SEQUEIRO"
                      ? "Não se aplica"
                      : viewingField.tipo_irrigacao
                      ? TIPO_IRRIGACAO_LABELS[viewingField.tipo_irrigacao] || viewingField.tipo_irrigacao
                      : "Não informado"}
                  </p>
                </div>

                <div className="space-y-1 border-t border-border/40 pt-2.5">
                  <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                    ID Externo
                  </span>
                  <div>
                    {viewingField.id_externo || viewingField.id_externo ? (
                      <Badge variant="outline" className="font-mono text-xs bg-muted/60 text-foreground border-border">
                        {viewingField.id_externo || viewingField.id_externo}
                      </Badge>
                    ) : (
                      <span className="text-muted-foreground italic text-xs">Sem ID Externo</span>
                    )}
                  </div>
                </div>

                <div className="col-span-2 space-y-1 border-t border-border/40 pt-2.5">
                  <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                    ID do Sistema (Cockpit)
                  </span>
                  <div className="flex items-center gap-2 font-mono text-[11px] text-muted-foreground bg-background p-2 rounded border border-border/60">
                    <span className="truncate flex-1">{viewingField.id}</span>
                    <button
                      onClick={() => handleCopyId(viewingField.id)}
                      className="p-1 rounded hover:bg-muted text-muted-foreground hover:text-foreground cursor-pointer"
                      title="Copiar ID"
                    >
                      {copiedId === viewingField.id ? (
                        <Check className="size-3.5 text-emerald-500" />
                      ) : (
                        <Copy className="size-3.5" />
                      )}
                    </button>
                  </div>
                </div>

                {/* Bloco de Shape KML se houver */}
                {(viewingField.kml_nome || viewingField.geojson_geometria) && (
                  <div className="col-span-2 space-y-1.5 border-t border-border/40 pt-2.5">
                    <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                      Shape KML Vinculado
                    </span>
                    <div className="flex items-center justify-between p-2.5 rounded-lg border border-emerald-500/30 bg-emerald-500/5">
                      <div className="flex items-center gap-2.5">
                        <ShapeThumbnail field={viewingField} />
                        <div>
                          <p className="font-semibold text-foreground text-xs">{viewingField.kml_nome || "Shape importado"}</p>
                          <p className="text-[11px] text-muted-foreground">
                            {viewingField.area_kml_ha ? `${viewingField.area_kml_ha} ha` : viewingField.area_ha ? `${viewingField.area_ha} ha` : "Área não calculada"}
                          </p>
                        </div>
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => setKmlPreviewItem(viewingField)}
                        className="h-8 text-xs gap-1 border-emerald-500/40 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-500/10 cursor-pointer"
                      >
                        <Layers className="size-3.5" />
                        Ver no Mapa
                      </Button>
                    </div>
                  </div>
                )}

              </div>
            </div>
          )}

          <DialogFooter className="gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setViewingField(null)}
              className="cursor-pointer"
            >
              Fechar
            </Button>
            {canEdit("talhoes") && viewingField && (
              <Button
                size="sm"
                onClick={() => {
                  const target = viewingField;
                  setViewingField(null);
                  handleOpenEdit(target);
                }}
                className="cursor-pointer font-semibold gap-1.5"
              >
                <Edit2 className="size-3.5" />
                Editar Talhão Físico
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* MODAL: Sincronização de Talhões Físicos */}
      <SincronizacaoModal
        open={isSyncModalOpen}
        onOpenChange={setIsSyncModalOpen}
        entidade="talhoes_fisicos"
        titulo="Sincronização de Talhões Físicos"
        descricao="Consulte e selecione os talhões físicos retornados pela API para importar no sistema."
        colunas={[
          {
            header: "Código do Talhão",
            accessor: (it: any) => <span className="font-semibold text-foreground">{it["codigo"] || it["descricao"]}</span>,
          },
          {
            header: "Descrição",
            accessor: (it: any) => <span className="text-muted-foreground">{it["descricao"] || "—"}</span>,
          },
          {
            header: "Área (ha)",
            accessor: (it: any) => (
              <span className="font-mono text-xs">{it["area_ha"] ? `${it["area_ha"]} ha` : "—"}</span>
            ),
            width: "120px",
          },
          {
            header: "Fazenda",
            accessor: (it: any) => <span className="text-muted-foreground">{it["fazenda_id_externo"] || "—"}</span>,
            width: "140px",
          },
          {
            header: "ID Externo",
            accessor: (it: any) => (
              <code className="font-mono text-xs text-muted-foreground">{it["id_externo"] || "—"}</code>
            ),
            width: "140px",
          },
        ]}
        onSuccess={loadData}
      />

      <AlertDialog open={Boolean(fieldToDelete)} onOpenChange={(open) => !open && setFieldToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="text-destructive flex items-center gap-2">
              <Trash2 className="size-5" />
              Excluir Talhão Físico
            </AlertDialogTitle>
            <AlertDialogDescription className="text-sm">
              Tem certeza que deseja excluir o talhão físico{" "}
              <strong className="text-foreground font-mono font-bold">"{fieldToDelete?.codigo}"</strong> (
              {fieldToDelete?.descricao || fieldToDelete?.nome})?
              <br />
              <span className="block mt-2 text-xs text-muted-foreground">
                Esta ação não pode ser desfeita. Todos os vínculos com operações e planejamentos associados podem ser impactados.
              </span>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeleting} className="cursor-pointer">
              Cancelar
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={handleConfirmDelete}
              disabled={isDeleting}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90 cursor-pointer font-semibold"
            >
              {isDeleting ? (
                <>
                  <Loader2 className="size-3.5 animate-spin mr-1.5" />
                  Excluindo...
                </>
              ) : (
                "Sim, Excluir Talhão Físico"
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* MODAL: Visualização KML no Satélite */}
      {kmlPreviewItem && (
        <KmlPreviewModal
          isOpen={Boolean(kmlPreviewItem)}
          onClose={() => setKmlPreviewItem(null)}
          title={`Shape: ${kmlPreviewItem.codigo} (${kmlPreviewItem.descricao || kmlPreviewItem.nome || ""})`}
          kmlNome={kmlPreviewItem.kml_nome}
          areaHa={kmlPreviewItem.area_kml_ha || kmlPreviewItem.area_ha}
          center={
            kmlPreviewItem.centroide_lat && kmlPreviewItem.centroide_lon
              ? [kmlPreviewItem.centroide_lat, kmlPreviewItem.centroide_lon]
              : undefined
          }
          geojsonGeometria={kmlPreviewItem.geojson_geometria}
          fazendaNome={
            kmlPreviewItem.fazenda_nome ||
            farms.find((f) => f.id === kmlPreviewItem.fazenda)?.nome
          }
          onEditShape={() => handleOpenShapeEditor(kmlPreviewItem)}
        />
      )}

      {/* Input oculto para importação de Shape/KML no talhão físico */}
      <input
        type="file"
        ref={fileInputRef}
        onChange={handleImportFile}
        accept=".kml,.kmz,.geojson,.json"
        className="hidden"
      />

      {/* MODAL: Modificação de Shape e Vértices no Mapa para Talhão Físico */}
      {shapeModalOpen && targetFieldForShape && (
        <FieldShapeModal
          isOpen={shapeModalOpen}
          onClose={() => setShapeModalOpen(false)}
          onSuccess={() => {
            loadData();
            setShapeModalOpen(false);
          }}
          field={targetFieldForShape}
          fazendaNome={
            targetFieldForShape.fazenda_nome ||
            farms.find((f) => f.id === targetFieldForShape.fazenda)?.nome
          }
        />
      )}

      {/* MODAL: Ajustar Divisão de Sub-Talhões (P1A, P1B, P1C...) a partir do Talhão Físico */}
      {divisionModalOpen && targetFieldForDivision && (
        <CultureShapeModal
          isOpen={divisionModalOpen}
          divisionOnlyMode={true}
          talhaoFisico={targetFieldForDivision}
          pivotsTalhao={pivotsTalhao}
          fazendaNome={
            targetFieldForDivision.fazenda_nome ||
            farms.find((f) => f.id === targetFieldForDivision.fazenda)?.nome
          }
          onClose={() => setDivisionModalOpen(false)}
          onSuccess={() => {
            setDivisionModalOpen(false);
            loadData();
          }}
        />
      )}

      {/* MODAL: Histórico e Gestão de Vigências */}
      <TalhaoVigenciasModal
        open={Boolean(vigenciasModalField)}
        onClose={() => setVigenciasModalField(null)}
        tipo="talhao_fisico"
        registro={vigenciasModalField}
        canEdit={canEdit("talhoes")}
        canDelete={canDelete("talhoes")}
        onChanged={() => loadData()}
      />

      {/* MODAL: Importação de KML em Lote por Fazenda (estilo Merge) */}
      <KmlBatchImportModal
        open={isBatchKmlModalOpen}
        onOpenChange={setIsBatchKmlModalOpen}
        entityType="fisico"
        farms={farms}
        records={fields}
        defaultFarmId={selectedFarmFilters.length === 1 ? selectedFarmFilters[0] : undefined}
        onCompleted={() => loadData()}
      />

    </div>
  );
}
