import { SincronizacaoModal } from "@/components/common/SincronizacaoModal";
import { KmlBatchImportModal } from "@/components/common/KmlBatchImportModal";
import { useState, useEffect, useMemo, useRef } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  Layers,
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
  Grid3x3,
  MapPin,
  Download,
  Upload,
  Scissors,
  Compass,
  Clock,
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
import {
  api,
  type Farm,
  type Field,
  type PivotTalhao,
  type SyncPimsResponse,
  type Crop,
  type Variedade,
  type Ciclo,
  type StatusVigenciaTalhao,
  type CondicaoIrrigacao,
  type TipoIrrigacao,
} from "@/services/api";
import { usePermissions } from "@/hooks/usePermissions";
import { CultureShapeModal } from "@/components/planejamento/CultureShapeModal";
import { KmlLinkField } from "@/components/common/KmlLinkField";
import { KmlPreviewModal } from "@/components/common/KmlPreviewModal";
import { TalhaoVigenciasModal } from "@/components/common/TalhaoVigenciasModal";
import { parseKmlString, calculatePolygonAreaHa } from "@/lib/kml-parser";
import {
  computeStatusVigencia,
  formatVigenciaResumo,
  getTodayIso,
  getVigenciaBadgeConfig,
} from "@/lib/vigencia";

export const Route = createFileRoute("/pivos-talhao")({
  head: () => ({
    meta: [
      { title: "Cadastro de Talhões — Cockpit Agrícola" },
      {
        name: "description",
        content:
          "Cadastro, edição e manutenção de talhões (subdivisões agronômicas) vinculados às fazendas e talhões físicos.",
      },
      { property: "og:title", content: "Cadastro de Talhões — Cockpit Agrícola" },
      {
        property: "og:description",
        content:
          "Cadastro, edição e manutenção de talhões (subdivisões agronômicas) vinculados às fazendas e talhões físicos.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: PivosTalhaoPage,
});

/**
 * Componente de miniatura geométrica (Shape) do Talhão (subdivisão agronômica)
 */
function ShapeThumbnail({
  item,
}: {
  item: PivotTalhao;
}) {
  const shapeData = useMemo(() => {
    if (!item.geojson_geometria) return null;
    let geom: any = item.geojson_geometria;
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

    const cLon = item.centroide_lon ?? (minLon + maxLon) / 2;
    const cLat = item.centroide_lat ?? (minLat + maxLat) / 2;
    const dotX = startX + (((cLon - minLon) * aspectCorrection) / correctedRangeLon) * drawW;
    const dotY = (size - startY) - ((cLat - minLat) / rangeLat) * drawH;

    return { points, dotX, dotY };
  }, [item.geojson_geometria, item.centroide_lat, item.centroide_lon]);

  if (!shapeData) {
    return (
      <div
        className="h-11 px-3 rounded-lg border border-dashed border-border/80 bg-muted/20 flex items-center justify-center text-muted-foreground/70 select-none"
        title="Nenhum KML vinculado. Use a opção Editar para anexar o arquivo .kml."
      >
        <span className="text-[11px] font-medium tracking-tight">Sem KML</span>
      </div>
    );
  }

  return (
    <div
      className="relative size-12 shrink-0 rounded-lg border border-emerald-500/40 bg-slate-950 dark:bg-black p-0.5 overflow-hidden shadow-xs select-none"
      title={`Shape: ${item.kml_nome || item.codigo}`}
    >
      <svg viewBox="0 0 52 52" className="size-full overflow-hidden rounded-[6px]">
        <circle cx="26" cy="26" r="13" fill="none" stroke="#10b981" strokeOpacity="0.15" strokeDasharray="2 2" />
        <circle cx="26" cy="26" r="22" fill="none" stroke="#10b981" strokeOpacity="0.10" />
        <line x1="26" y1="4" x2="26" y2="48" stroke="#10b981" strokeOpacity="0.15" />
        <line x1="4" y1="26" x2="48" y2="26" stroke="#10b981" strokeOpacity="0.15" />

        <polygon
          points={shapeData.points}
          className="fill-emerald-500/35 stroke-emerald-400 stroke-[1.5]"
          style={{ filter: "drop-shadow(0 0 2px rgba(52, 211, 153, 0.6))" }}
        />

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

function PivosTalhaoPage() {
  const { canCreate, canEdit, canDelete, canSync } = usePermissions();
  const [items, setItems] = useState<PivotTalhao[]>([]);
  const [farms, setFarms] = useState<Farm[]>([]);
  const [physicalPivots, setPhysicalPivots] = useState<Field[]>([]);
  const [ciclos, setCiclos] = useState<Ciclo[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedFarmFilters, setSelectedFarmFilters] = useState<string[]>([]);
  const [selectedPivotFilters, setSelectedPivotFilters] = useState<string[]>([]);
  const [selectedCicloFilters, setSelectedCicloFilters] = useState<string[]>([]);
  const [irrigationFilters, setIrrigationFilters] = useState<string[]>([]);
  const [vigenciaFilter, setVigenciaFilter] = useState<StatusVigenciaTalhao | "TODOS">("VIGENTE");
  const [vigenciaRefDate, setVigenciaRefDate] = useState("");
  const [vigenciasModalItem, setVigenciasModalItem] = useState<PivotTalhao | null>(null);
  const [isBatchKmlModalOpen, setIsBatchKmlModalOpen] = useState(false);

  // Paginação
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  // Modal de Visualização (Somente Leitura)
  const [viewingItem, setViewingItem] = useState<PivotTalhao | null>(null);

  // Modal de Criação / Edição
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<PivotTalhao | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  // Campos do formulário
  const [formFazendaId, setFormFazendaId] = useState("");
  const [formPivoFisicoId, setFormPivoFisicoId] = useState("");
  const [formCicloId, setFormCicloId] = useState("");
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

  // Modal de Sincronização com PIMS (Oracle UPNIVEL3)
  const [isSyncModalOpen, setIsSyncModalOpen] = useState(false);
  const [syncAmbiente, setSyncAmbiente] = useState<"PROD" | "TESTE">("PROD");
  const [syncFiltro, setSyncFiltro] = useState("");
  const [syncSobrescrever, setSyncSobrescrever] = useState(false);
  const [syncFazendaId, setSyncFazendaId] = useState("");
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncResult, setSyncResult] = useState<SyncPimsResponse | null>(null);

  // Modal de Exclusão
  const [itemToDelete, setItemToDelete] = useState<PivotTalhao | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Feedback de cópia do ID
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Estados de Shape, KML e Importação
  const [crops, setCrops] = useState<Crop[]>([]);
  const [variedades, setVariedades] = useState<Variedade[]>([]);
  const [shapeModalOpen, setShapeModalOpen] = useState(false);
  const [targetPtForShape, setTargetPtForShape] = useState<PivotTalhao | null>(null);
  const [kmlPreviewItem, setKmlPreviewItem] = useState<{
    title: string;
    kmlNome?: string | undefined;
    areaHa?: number | undefined;
    center?: [number, number] | null | undefined;
    geojsonGeometria?: any;
    fazendaNome?: string | undefined;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const importTargetItemId = useRef<string | null>(null);

  const loadData = async (refDateOverride?: string) => {
    setIsLoading(true);
    const refDate = refDateOverride !== undefined ? refDateOverride : vigenciaRefDate;
    try {
      const [farmsData, pivotsFisicosData, talhoesData, cropsData, variedadesData, ciclosData] = await Promise.all([
        api.getFarms(),
        api.getFields(refDate ? { data_referencia: refDate } : undefined),
        api.getPivotsTalhao(refDate ? { data_referencia: refDate } : undefined),
        api.getCrops().catch(() => []),
        api.getVariedades().catch(() => []),
        api.getCiclos().catch(() => []),
      ]);
      setFarms(farmsData);
      setPhysicalPivots(pivotsFisicosData);
      setItems(talhoesData);
      setCrops(cropsData);
      setVariedades(variedadesData);
      setCiclos(ciclosData);
    } catch (err: any) {
      toast.error(err?.message || "Não foi possível carregar os dados de talhões.");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [vigenciaRefDate]);

  // Download do arquivo KML do shape do talhão
  const handleDownloadKml = (item: PivotTalhao) => {
    if (!item.geojson_geometria?.coordinates?.[0]) {
      toast.warning("Este talhão ainda não possui geometria para download.");
      return;
    }

    const ring = item.geojson_geometria.coordinates[0];
    const coordString = ring.map((pt) => `${pt[0]},${pt[1]},0`).join(" ");

    const kmlContent = `<?xml version="1.0" encoding="UTF-8"?>
<kml xmlns="http://www.opengis.net/kml/2.2">
  <Document>
    <name>${item.codigo}</name>
    <Placemark>
      <name>${item.codigo} - ${item.nome || item.descricao || "Talhão"}</name>
      <description>Área: ${Number(item.area_ha || 0).toFixed(2)} ha</description>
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
    a.download = `${item.codigo.replace(/[^a-zA-Z0-9_-]/g, "_")}_shape.kml`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    toast.success(`Download do KML iniciado para o talhão ${item.codigo}!`);
  };

  // Dispara o seletor de arquivos para importar KML / GeoJSON
  const handleTriggerImport = (itemId: string) => {
    importTargetItemId.current = itemId;
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
      fileInputRef.current.click();
    }
  };

  // Processa a importação de arquivo KML ou GeoJSON
  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    const targetId = importTargetItemId.current;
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

      const updatePayload: Partial<PivotTalhao> = {
        geojson_geometria: geojson,
        kml_nome: file.name,
      };
      if (areaHa > 0) {
        updatePayload.area_ha = areaHa;
      }

      await api.updatePivotTalhao(targetId, updatePayload);

      toast.success(`Shape importado com sucesso para o talhão!`);
      loadData();
    } catch (err: any) {
      toast.error(err?.message || "Erro ao importar arquivo de shape.");
    }
  };

  // Abre editor de shape no mapa para este talhão
  const handleOpenShapeEditor = (item: PivotTalhao) => {
    setTargetPtForShape(item);
    setShapeModalOpen(true);
  };

  const handleOpenCreate = () => {
    setEditingItem(null);
    const initialFarm =
      farms.length === 1 && farms[0]
        ? farms[0].id
        : selectedFarmFilters.length === 1 && selectedFarmFilters[0]
        ? selectedFarmFilters[0]
        : "";
    setFormFazendaId(initialFarm);
    setFormPivoFisicoId(
      selectedPivotFilters.length === 1 && selectedPivotFilters[0] ? selectedPivotFilters[0] : ""
    );
    setFormCicloId(
      selectedCicloFilters.length === 1 && selectedCicloFilters[0]
        ? selectedCicloFilters[0]
        : ""
    );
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

  const handleOpenEdit = (item: PivotTalhao) => {
    setEditingItem(item);
    setFormFazendaId(item.fazenda);
    setFormPivoFisicoId(item.pivo_fisico || "");
    setFormCicloId(item.ciclo || "");
    setFormCodigo(item.codigo || "");
    setFormDescricao(item.descricao || item.nome || "");
    setFormAreaHa(item.area_ha ? String(item.area_ha) : "");
    setFormCondicaoIrrigacao((item.condicao_irrigacao as CondicaoIrrigacao) || "");
    setFormTipoIrrigacao((item.tipo_irrigacao as TipoIrrigacao) || "");
    setFormIdExterno(item.id_externo || "");
    setFormKmlNome(item.kml_nome || "");
    setFormAreaKmlHa(item.area_kml_ha ?? null);
    setFormCentroideLat(item.centroide_lat ?? null);
    setFormCentroideLon(item.centroide_lon ?? null);
    setFormGeojsonGeometria(item.geojson_geometria ?? null);
    setFormKmlConteudo(item.kml_conteudo || "");
    setFormDataInicioVigencia(item.data_inicio_vigencia || "");
    setFormDataFimVigencia(item.data_fim_vigencia || "");
    setFormModoVigencia("corrigir");
    setFormNovaVigenciaInicio(getTodayIso());
    setFormNovaVigenciaMotivo("");
    setModalError(null);
    setIsModalOpen(true);
  };

  // Abre modal de criação pré-preenchido com cópia de um talhão existente
  const handleOpenDuplicate = (item: PivotTalhao) => {
    setEditingItem(null);
    setFormFazendaId(item.fazenda);
    setFormPivoFisicoId(item.pivo_fisico || "");
    setFormCicloId(item.ciclo || "");
    setFormCodigo(item.codigo || "");
    setFormDescricao(item.descricao || item.nome || "");
    setFormAreaHa(item.area_ha ? String(item.area_ha) : "");
    setFormCondicaoIrrigacao((item.condicao_irrigacao as CondicaoIrrigacao) || "");
    setFormTipoIrrigacao((item.tipo_irrigacao as TipoIrrigacao) || "");
    setFormIdExterno("");
    setFormKmlNome(item.kml_nome || "");
    setFormAreaKmlHa(item.area_kml_ha ?? null);
    setFormCentroideLat(item.centroide_lat ?? null);
    setFormCentroideLon(item.centroide_lon ?? null);
    setFormGeojsonGeometria(item.geojson_geometria ?? null);
    setFormKmlConteudo(item.kml_conteudo || "");
    setFormDataInicioVigencia("");
    setFormDataFimVigencia("");
    setFormModoVigencia("corrigir");
    setFormNovaVigenciaInicio(getTodayIso());
    setFormNovaVigenciaMotivo("");
    setModalError(null);
    setIsModalOpen(true);
    toast.info(`Cópia de "${item.codigo}" carregada! Ajuste o código ou ciclo e salve para criar um novo talhão.`);
  };

  const handleSaveItem = async (e: React.FormEvent) => {
    e.preventDefault();
    setModalError(null);

    const cleanFazendaId = formFazendaId.trim();
    const cleanPivoFisicoId = formPivoFisicoId.trim();
    const cleanCicloId = formCicloId.trim();
    const cleanCodigo = formCodigo.trim().toUpperCase();
    const cleanDescricao = formDescricao.trim();
    const cleanIdExterno = formIdExterno.trim();

    if (!cleanFazendaId) {
      setModalError("Selecione a fazenda vinculada ao talhão.");
      return;
    }

    if (!cleanCodigo) {
      setModalError("O código do talhão é obrigatório (ex: P1A, 01A).");
      return;
    }

    if (!cleanDescricao) {
      setModalError("A descrição do talhão é obrigatória.");
      return;
    }

    // Validação de duplicidade de código dentro da mesma fazenda (não permite duplicar P1A, P1B, etc.)
    const duplicado = items.find(
      (it) =>
        it.fazenda === cleanFazendaId &&
        it.codigo?.trim().toUpperCase() === cleanCodigo &&
        (!editingItem || it.id !== editingItem.id)
    );

    if (duplicado) {
      const fazendaNome =
        farms.find((f) => f.id === cleanFazendaId)?.nome || "nesta fazenda";
      setModalError(
        `Já existe um talhão com o código "${cleanCodigo}" cadastrado na ${fazendaNome}. Não é permitido duplicar talhões.`
      );
      return;
    }

    setIsSubmitting(true);

    try {
      const payload: Partial<PivotTalhao> = {
        fazenda: cleanFazendaId,
        pivo_fisico: cleanPivoFisicoId || null,
        ciclo: cleanCicloId || null,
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

      if (editingItem) {
        if (formModoVigencia === "nova") {
          if (!formNovaVigenciaInicio) {
            setModalError("Informe a data de início para criar a nova vigência.");
            setIsSubmitting(false);
            return;
          }
          payload.criar_nova_vigencia = true;
          payload.nova_vigencia_data_inicio = formNovaVigenciaInicio;
          payload.nova_vigencia_motivo = formNovaVigenciaMotivo.trim() || "Alteração de área/KML";
        } else if ((editingItem.vigencias_count ?? 1) <= 1) {
          payload.data_inicio_vigencia = formDataInicioVigencia || null;
          payload.data_fim_vigencia = formDataFimVigencia || null;
        }
        await api.updatePivotTalhao(editingItem.id, payload);
        toast.success(
          formModoVigencia === "nova"
            ? `Nova vigência do talhão "${cleanCodigo}" criada com sucesso!`
            : `Talhão "${cleanCodigo}" atualizado com sucesso!`
        );
      } else {
        payload.data_inicio_vigencia = formDataInicioVigencia || null;
        payload.data_fim_vigencia = formDataFimVigencia || null;
        await api.createPivotTalhao(payload);
        toast.success(`Talhão "${cleanCodigo}" cadastrado com sucesso!`);
      }

      setIsModalOpen(false);
      await loadData();
    } catch (err: any) {
      setModalError(err?.message || "Erro ao salvar talhão no servidor.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!itemToDelete) return;
    const target = itemToDelete;
    setIsDeleting(true);

    try {
      await api.deletePivotTalhao(target.id);
      setItemToDelete(null);
      toast.success(`Talhão "${target.codigo}" excluído com sucesso!`);
      await loadData();
    } catch (err: any) {
      toast.error(
        err?.message || `Não foi possível excluir o talhão "${target.codigo}".`
      );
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

  const handleExecuteSyncOracle = async () => {
    setIsSyncing(true);
    setSyncResult(null);

    try {
      const res = await api.syncPivotsTalhaoPimsOracle({
        ambiente: syncAmbiente,
        filtro: syncFiltro.trim() || undefined,
        sobrescrever_existentes: syncSobrescrever,
        fazenda_id: syncFazendaId || undefined,
      });

      setSyncResult(res);
      const totalCriados = res.total_criados ?? 0;
      const totalAtualizados = res.total_atualizados ?? 0;
      const totalErros = res.total_erros ?? 0;

      if (totalErros === 0) {
        toast.success(
          `Sincronização concluída: ${totalCriados} talhões criados, ${totalAtualizados} atualizados.`
        );
      } else {
        toast.warning(
          `Sincronização finalizada com ${totalErros} alertas/erros. Verifique o relatório no modal.`
        );
      }

      await loadData();
    } catch (err: any) {
      toast.error(
        err?.message || "Falha na comunicação ao sincronizar com o sistema externo."
      );
    } finally {
      setIsSyncing(false);
    }
  };

  // Contagens por status de vigência
  const vigenciaCounts = useMemo(() => {
    const counts = { VIGENTE: 0, FUTURO: 0, ENCERRADO: 0, TODOS: items.length };
    for (const it of items) {
      const st = computeStatusVigencia(it, vigenciaRefDate || undefined);
      counts[st] += 1;
    }
    return counts;
  }, [items, vigenciaRefDate]);

  // Detecta se houve alteração de Área ou KML durante edição
  const hasVersionedEditChange = useMemo(() => {
    if (!editingItem) return false;
    const origArea = Number(editingItem.area_ha || 0);
    const currArea = formAreaHa ? Number(formAreaHa) : 0;
    const areaChanged = Math.abs(origArea - currArea) > 0.001;
    const kmlChanged =
      (editingItem.kml_nome || "") !== (formKmlNome || "") ||
      JSON.stringify(editingItem.geojson_geometria || null) !==
        JSON.stringify(formGeojsonGeometria || null);
    return areaChanged || kmlChanged;
  }, [editingItem, formAreaHa, formKmlNome, formGeojsonGeometria]);

  // Contagens por irrigação (baseado nos demais filtros ativos)
  const irrigationCounts = useMemo(() => {
    const base = items.filter((it) => {
      if (!vigenciaRefDate && vigenciaFilter !== "TODOS") {
        if (computeStatusVigencia(it) !== vigenciaFilter) return false;
      }
      if (selectedFarmFilters.length > 0 && !selectedFarmFilters.includes(it.fazenda)) {
        return false;
      }
      if (selectedPivotFilters.length > 0 && (!it.pivo_fisico || !selectedPivotFilters.includes(it.pivo_fisico))) {
        return false;
      }
      if (selectedCicloFilters.length > 0 && (!it.ciclo || !selectedCicloFilters.includes(it.ciclo))) {
        return false;
      }
      return true;
    });
    return computeIrrigationCounts(base, (it) => ({
      condicao: it.condicao_irrigacao,
      tipo: it.tipo_irrigacao,
    }));
  }, [items, vigenciaRefDate, vigenciaFilter, selectedFarmFilters, selectedPivotFilters, selectedCicloFilters]);

  // Filtragem
  const filteredItems = items.filter((it) => {
    if (!vigenciaRefDate && vigenciaFilter !== "TODOS") {
      if (computeStatusVigencia(it) !== vigenciaFilter) return false;
    }
    if (selectedFarmFilters.length > 0 && !selectedFarmFilters.includes(it.fazenda)) {
      return false;
    }
    if (selectedPivotFilters.length > 0 && (!it.pivo_fisico || !selectedPivotFilters.includes(it.pivo_fisico))) {
      return false;
    }
    if (selectedCicloFilters.length > 0 && (!it.ciclo || !selectedCicloFilters.includes(it.ciclo))) {
      return false;
    }
    if (!matchesIrrigationFilter(irrigationFilters, it.condicao_irrigacao, it.tipo_irrigacao)) {
      return false;
    }
    const term = searchTerm.toLowerCase();
    const matchesCodigo = it.codigo?.toLowerCase().includes(term);
    const matchesDescricao = it.descricao?.toLowerCase().includes(term);
    const matchesPivoFisico = it.pivo_fisico_codigo?.toLowerCase().includes(term);
    const cicloObj = ciclos.find((c) => c.id === it.ciclo);
    const matchesCiclo =
      it.ciclo_descricao?.toLowerCase().includes(term) ||
      cicloObj?.descricao?.toLowerCase().includes(term);
    const farmObj = farms.find((f) => f.id === it.fazenda);
    const matchesFazenda =
      farmObj?.nome.toLowerCase().includes(term) ||
      farmObj?.filial?.toLowerCase().includes(term);
    const matchesIrrigacao =
      (CONDICAO_IRRIGACAO_LABELS[it.condicao_irrigacao || ""] || "").toLowerCase().includes(term) ||
      (TIPO_IRRIGACAO_LABELS[it.tipo_irrigacao || ""] || "").toLowerCase().includes(term);

    return matchesCodigo || matchesDescricao || matchesPivoFisico || matchesCiclo || matchesFazenda || matchesIrrigacao;
  });

  const pivoTalhaoSortAccessors = useMemo(
    () => ({
      shape: (it: PivotTalhao) => (it.geojson_geometria ? 1 : 0),
      fazenda: (it: PivotTalhao) => {
        const farmObj = farms.find((f) => f.id === it.fazenda);
        return it.fazenda_nome || farmObj?.nome || "";
      },
      ciclo: (it: PivotTalhao) => {
        const cicloObj = ciclos.find((c) => c.id === it.ciclo);
        return it.ciclo_descricao || cicloObj?.descricao || "";
      },
      codigo: (it: PivotTalhao) => it.codigo || "",
      descricao: (it: PivotTalhao) => it.descricao || it.nome || "",
      pivo_fisico: (it: PivotTalhao) => {
        const pivotObj = physicalPivots.find((p) => p.id === it.pivo_fisico);
        return it.pivo_fisico_codigo || pivotObj?.codigo || "";
      },
      area_ha: (it: PivotTalhao) => (it.area_ha != null ? Number(it.area_ha) : null),
      irrigacao: (it: PivotTalhao) =>
        `${CONDICAO_IRRIGACAO_LABELS[it.condicao_irrigacao || ""] || "ZZZ"}_${TIPO_IRRIGACAO_LABELS[it.tipo_irrigacao || ""] || ""}`,
      vigencia: (it: PivotTalhao) => {
        const st = computeStatusVigencia(it, vigenciaRefDate || undefined);
        const rank = st === "VIGENTE" ? 0 : st === "FUTURO" ? 1 : 2;
        return `${rank}_${it.data_inicio_vigencia || "0000-00-00"}`;
      },
    }),
    [farms, ciclos, physicalPivots, vigenciaRefDate]
  );

  const {
    sortedItems: sortedItems,
    sortKey: itemSortKey,
    sortDir: itemSortDir,
    toggleSort: toggleItemSort,
  } = useTableSort(filteredItems, pivoTalhaoSortAccessors);

  const totalPages = Math.ceil(sortedItems.length / pageSize) || 1;
  const paginatedItems = sortedItems.slice(
    (currentPage - 1) * pageSize,
    currentPage * pageSize
  );

  // Talhões físicos disponíveis para a fazenda selecionada no formulário
  const formPhysicalPivots = formFazendaId
    ? physicalPivots.filter((p) => p.fazenda === formFazendaId)
    : physicalPivots;

  // Opções de filtro dinâmicas (facetadas): mostram apenas opções com dados existentes nos talhões cadastrados
  const farmOptions = useMemo(() => {
    const relevantItems = items.filter((it) => {
      if (selectedPivotFilters.length > 0 && (!it.pivo_fisico || !selectedPivotFilters.includes(it.pivo_fisico))) {
        return false;
      }
      if (selectedCicloFilters.length > 0 && (!it.ciclo || !selectedCicloFilters.includes(it.ciclo))) {
        return false;
      }
      return true;
    });
    const existingFarmIds = new Set(relevantItems.map((it) => it.fazenda).filter(Boolean));
    return farms
      .filter((f) => existingFarmIds.has(f.id) || selectedFarmFilters.includes(f.id))
      .map((f) => ({
        id: f.id,
        label: f.nome,
      }));
  }, [farms, items, selectedFarmFilters, selectedPivotFilters, selectedCicloFilters]);

  const physicalPivotOptions = useMemo(() => {
    const relevantItems = items.filter((it) => {
      if (selectedFarmFilters.length > 0 && !selectedFarmFilters.includes(it.fazenda)) {
        return false;
      }
      if (selectedCicloFilters.length > 0 && (!it.ciclo || !selectedCicloFilters.includes(it.ciclo))) {
        return false;
      }
      return true;
    });
    const existingPivotIds = new Set(
      relevantItems.map((it) => it.pivo_fisico).filter((id): id is string => Boolean(id))
    );
    const farmNameById = new Map(farms.map((f) => [f.id, f.nome]));
    const showFarmInLabel = selectedFarmFilters.length !== 1;

    return physicalPivots
      .filter((p) => existingPivotIds.has(p.id) || selectedPivotFilters.includes(p.id))
      .sort((a, b) => {
        const cmpCode = (a.codigo || "").localeCompare(b.codigo || "", "pt-BR", { numeric: true });
        if (cmpCode !== 0) return cmpCode;
        const fA = a.fazenda_nome || farmNameById.get(a.fazenda) || "";
        const fB = b.fazenda_nome || farmNameById.get(b.fazenda) || "";
        return fA.localeCompare(fB, "pt-BR");
      })
      .map((p) => {
        const farmName = p.fazenda_nome || farmNameById.get(p.fazenda) || "";
        const label =
          showFarmInLabel && farmName
            ? `${p.codigo} — ${farmName}`
            : p.codigo + (p.descricao && p.descricao !== p.codigo ? ` (${p.descricao})` : "");
        return {
          id: p.id,
          label,
        };
      });
  }, [physicalPivots, items, farms, selectedFarmFilters, selectedPivotFilters, selectedCicloFilters]);

  const formPhysicalPivotOptions = formPhysicalPivots.map((p) => ({
    id: p.id,
    label: p.codigo + (p.descricao && p.descricao !== p.codigo ? ` (${p.descricao})` : ""),
  }));

  const formCicloOptions = useMemo(
    () =>
      ciclos.map((c) => ({
        id: c.id,
        label: c.descricao,
      })),
    [ciclos]
  );

  const cicloOptions = useMemo(() => {
    const relevantItems = items.filter((it) => {
      if (selectedFarmFilters.length > 0 && !selectedFarmFilters.includes(it.fazenda)) {
        return false;
      }
      if (selectedPivotFilters.length > 0 && (!it.pivo_fisico || !selectedPivotFilters.includes(it.pivo_fisico))) {
        return false;
      }
      return true;
    });
    const existingCicloIds = new Set(
      relevantItems.map((it) => it.ciclo).filter((id): id is string => Boolean(id))
    );
    return ciclos
      .filter((c) => existingCicloIds.has(c.id) || selectedCicloFilters.includes(c.id))
      .map((c) => ({
        id: c.id,
        label: c.descricao,
      }));
  }, [ciclos, items, selectedFarmFilters, selectedPivotFilters, selectedCicloFilters]);

  return (
    <div className="flex-1 min-w-0 w-full space-y-6 p-4 sm:p-6 lg:p-8 2xl:px-10">
      {/* Cabeçalho */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <div className="grid size-11 place-items-center rounded-xl bg-primary/10 border border-primary/20 text-primary shadow-xs">
            <Layers className="size-5" />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
              Cadastro de Talhões
            </h1>
            <p className="mt-1 text-xs sm:text-sm text-muted-foreground">
              Gerencie as subdivisões agronômicas e partições de plantio vinculadas às fazendas e aos talhões físicos.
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
            title="Atualizar lista de talhões"
          >
            <RefreshCw className={`size-3.5 ${isLoading ? "animate-spin" : ""}`} />
            <span className="hidden sm:inline">Atualizar</span>
          </Button>

          {(canEdit("pivos_talhao") || canEdit("talhoes")) && (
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

          {canSync("pivos_talhao") && (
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

          {(canCreate("pivos_talhao") || canCreate("talhoes")) && (
            <Button
              size="sm"
              onClick={handleOpenCreate}
              className="h-9 gap-1.5 text-xs font-semibold cursor-pointer shadow-xs bg-primary hover:bg-primary/90 text-primary-foreground"
            >
              <Plus className="size-4" />
              Novo Talhão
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
                Para cadastrar talhões, você precisa vincular a uma fazenda existente. Cadastre primeiro uma fazenda no sistema.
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
                placeholder="Buscar por código, descrição, talhão físico ou fazenda..."
                value={searchTerm}
                onChange={(e) => {
                  setSearchTerm(e.target.value);
                  setCurrentPage(1);
                }}
                className="pl-9 h-9 text-xs bg-background border-border/80"
              />
            </div>
            <div className="text-xs font-medium text-muted-foreground pl-1">
              Total de {filteredItems.length} talhão(ões) listado(s)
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
                    setSelectedPivotFilters([]);
                    setCurrentPage(1);
                  }}
                />
              </div>
            )}

            {physicalPivotOptions.length > 0 && (
              <div className="w-56 sm:w-64">
                <SearchableFilterSelect
                  label="Talhões Físicos"
                  allLabel="Todos os Talhões Físicos"
                  searchPlaceholder="Pesquisar talhão físico..."
                  icon={<Grid3x3 className="size-3.5 text-muted-foreground" />}
                  options={physicalPivotOptions}
                  selectedIds={selectedPivotFilters}
                  onChange={(ids) => {
                    setSelectedPivotFilters(ids);
                    setCurrentPage(1);
                  }}
                />
              </div>
            )}

            {cicloOptions.length > 0 && (
              <div className="w-48 sm:w-56">
                <SearchableFilterSelect
                  label="Ciclos"
                  allLabel="Todos os Ciclos"
                  searchPlaceholder="Pesquisar ciclo..."
                  icon={<Clock className="size-3.5 text-muted-foreground" />}
                  options={cicloOptions}
                  selectedIds={selectedCicloFilters}
                  onChange={(ids) => {
                    setSelectedCicloFilters(ids);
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

      {/* Tabela de Talhões */}
      <Card className="shadow-xs border-border/80 overflow-hidden">
        <CardContent className="p-0">
          {isLoading ? (
            <div className="flex flex-col items-center justify-center py-16 text-center">
              <Loader2 className="size-8 animate-spin text-primary mb-2" />
              <p className="text-sm font-medium text-muted-foreground">Carregando talhões...</p>
            </div>
          ) : filteredItems.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-center px-4">
              <div className="size-12 rounded-full bg-muted/60 flex items-center justify-center mb-3">
                <Layers className="size-6 text-muted-foreground/60" />
              </div>
              <h3 className="text-base font-semibold text-foreground">Nenhum talhão encontrado</h3>
              <p className="text-xs text-muted-foreground max-w-sm mt-1 mb-4">
                {searchTerm || selectedFarmFilters.length > 0 || selectedPivotFilters.length > 0
                  ? "Nenhum resultado corresponde aos filtros aplicados. Tente ajustar os termos."
                  : farms.length === 0
                  ? "Cadastre uma fazenda primeiro para poder registrar seus talhões."
                  : "Nenhum talhão cadastrado. Cadastre o primeiro talhão para a fazenda."}
              </p>
              {farms.length === 0 ? (
                <Button asChild size="sm" className="gap-1.5 text-xs font-semibold cursor-pointer">
                  <Link to="/fazendas">Cadastrar Fazenda</Link>
                </Button>
              ) : (
                <Button size="sm" onClick={handleOpenCreate} className="gap-1.5 text-xs font-semibold cursor-pointer">
                  <Plus className="size-3.5" />
                  Cadastrar Primeiro Talhão
                </Button>
              )}
            </div>
          ) : (
            <>
              <DataTablePagination
                currentPage={currentPage}
                totalPages={totalPages}
                pageSize={pageSize}
                totalItems={filteredItems.length}
                onPageChange={setCurrentPage}
                onPageSizeChange={(newSize) => {
                  setPageSize(newSize);
                  setCurrentPage(1);
                }}
                itemName="talhões"
                position="top"
              />
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                <thead className="bg-muted/40 border-b border-border/60 text-[11px] font-semibold text-muted-foreground uppercase tracking-wider select-none">
                  <tr>
                    <SortableTh columnKey="shape" sortKey={itemSortKey} sortDir={itemSortDir} onSort={(k) => { toggleItemSort(k); setCurrentPage(1); }} className="px-5 py-3.5 text-left w-20">
                      Shape
                    </SortableTh>
                    <SortableTh columnKey="fazenda" sortKey={itemSortKey} sortDir={itemSortDir} onSort={(k) => { toggleItemSort(k); setCurrentPage(1); }} className="px-6 py-3.5">
                      Fazenda Vinculada
                    </SortableTh>
                    <SortableTh columnKey="ciclo" sortKey={itemSortKey} sortDir={itemSortDir} onSort={(k) => { toggleItemSort(k); setCurrentPage(1); }} className="px-6 py-3.5">
                      Ciclo
                    </SortableTh>
                    <SortableTh columnKey="codigo" sortKey={itemSortKey} sortDir={itemSortDir} onSort={(k) => { toggleItemSort(k); setCurrentPage(1); }} className="px-6 py-3.5">
                      Talhão
                    </SortableTh>
                    <SortableTh columnKey="descricao" sortKey={itemSortKey} sortDir={itemSortDir} onSort={(k) => { toggleItemSort(k); setCurrentPage(1); }} className="px-6 py-3.5">
                      Descrição
                    </SortableTh>
                    <SortableTh columnKey="pivo_fisico" sortKey={itemSortKey} sortDir={itemSortDir} onSort={(k) => { toggleItemSort(k); setCurrentPage(1); }} className="px-6 py-3.5">
                      Talhão Físico Vinculado
                    </SortableTh>
                    <SortableTh columnKey="area_ha" sortKey={itemSortKey} sortDir={itemSortDir} onSort={(k) => { toggleItemSort(k); setCurrentPage(1); }} className="px-6 py-3.5">
                      Área (ha)
                    </SortableTh>
                    <SortableTh columnKey="irrigacao" sortKey={itemSortKey} sortDir={itemSortDir} onSort={(k) => { toggleItemSort(k); setCurrentPage(1); }} className="px-6 py-3.5">
                      Irrigação
                    </SortableTh>
                    <SortableTh columnKey="vigencia" sortKey={itemSortKey} sortDir={itemSortDir} onSort={(k) => { toggleItemSort(k); setCurrentPage(1); }} className="px-6 py-3.5">
                      Vigência
                    </SortableTh>
                    <th className="px-6 py-3.5 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {paginatedItems.map((item) => {
                    const farmObj = farms.find((f) => f.id === item.fazenda);
                    const farmNome = item.fazenda_nome || farmObj?.nome || "Fazenda Vinculada";
                    const farmFilial = item.fazenda_filial || farmObj?.filial || farmObj?.codigo || "";

                    const pivotObj = physicalPivots.find((p) => p.id === item.pivo_fisico);
                    const pivotCodigo = item.pivo_fisico_codigo || pivotObj?.codigo || "";
                    const cicloObj = ciclos.find((c) => c.id === item.ciclo);
                    const cicloNome = item.ciclo_descricao || cicloObj?.descricao || "";

                    return (
                      <tr key={item.id} className="hover:bg-muted/30 transition-colors">
                        {/* Coluna Shape */}
                        <td className="px-5 py-3">
                          <ShapeThumbnail item={item} />
                        </td>

                        {/* Coluna Fazenda */}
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

                        {/* Coluna Ciclo */}
                        <td className="px-6 py-4">
                          {cicloNome ? (
                            <Badge
                              variant="outline"
                              className="text-xs font-semibold bg-primary/10 text-primary border-primary/20 gap-1"
                            >
                              <Clock className="size-3" />
                              {cicloNome}
                            </Badge>
                          ) : (
                            <span className="text-muted-foreground italic text-xs">—</span>
                          )}
                        </td>

                        {/* Coluna Código */}
                        <td className="px-6 py-4">
                          <Badge variant="secondary" className="font-mono font-bold text-xs uppercase px-2.5 py-0.5">
                            {item.codigo}
                          </Badge>
                        </td>

                        {/* Coluna Descrição */}
                        <td className="px-6 py-4">
                          <span className="text-foreground text-sm font-medium">
                            {item.descricao || item.nome || "—"}
                          </span>
                        </td>

                        {/* Coluna Talhão Físico Vinculado */}
                        <td className="px-6 py-4">
                          {pivotCodigo ? (
                            <div className="flex items-center gap-1.5">
                              <Grid3x3 className="size-3.5 text-muted-foreground" />
                              <Badge variant="outline" className="font-mono text-xs font-semibold bg-muted/40">
                                {pivotCodigo}
                              </Badge>
                            </div>
                          ) : (
                            <span className="text-muted-foreground italic text-xs">Sem vínculo</span>
                          )}
                        </td>

                        {/* Coluna Área */}
                        <td className="px-6 py-4">
                          <span className="font-bold text-foreground text-sm">
                            {item.area_ha ? `${Number(item.area_ha).toFixed(2)} ha` : "—"}
                          </span>
                        </td>

                        {/* Coluna Irrigação */}
                        <td className="px-6 py-4">
                          {item.condicao_irrigacao === "IRRIGADO" ? (
                            <div className="flex flex-col items-start gap-1">
                              <Badge
                                variant="outline"
                                className="text-[11px] font-semibold gap-1 bg-sky-500/10 text-sky-700 dark:text-sky-300 border-sky-500/30"
                              >
                                <Droplets className="size-3" />
                                Irrigado
                              </Badge>
                              {item.tipo_irrigacao && (
                                <span className="text-[11px] font-medium text-muted-foreground pl-0.5">
                                  {TIPO_IRRIGACAO_LABELS[item.tipo_irrigacao] || item.tipo_irrigacao}
                                </span>
                              )}
                            </div>
                          ) : item.condicao_irrigacao === "SEQUEIRO" ? (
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
                            const stVig = computeStatusVigencia(item, vigenciaRefDate || undefined);
                            const badgeVig = getVigenciaBadgeConfig(stVig);
                            const vCount = item.vigencias_count ?? 1;
                            return (
                              <button
                                type="button"
                                onClick={() => setVigenciasModalItem(item)}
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
                                  {formatVigenciaResumo(item)}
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
                              onClick={() => setVigenciasModalItem(item)}
                              className="size-8 p-0 text-muted-foreground hover:text-primary hover:bg-primary/10 cursor-pointer"
                              title="Vigências e Histórico de Versões"
                            >
                              <History className="size-4" />
                            </Button>
                            {/* Baixar KML / Shape */}
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => handleDownloadKml(item)}
                              disabled={!item.geojson_geometria}
                              className="size-8 p-0 text-muted-foreground hover:text-primary hover:bg-primary/10 cursor-pointer disabled:opacity-30"
                              title={item.geojson_geometria ? "Baixar arquivo KML deste talhão" : "Talhão sem shape cadastrado"}
                            >
                              <Download className="size-4" />
                            </Button>

                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => setViewingItem(item)}
                              className="size-8 p-0 text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer"
                              title="Visualizar detalhes do talhão"
                            >
                              <Eye className="size-4" />
                            </Button>

                            {(canCreate("pivos_talhao") || canCreate("talhoes")) && (
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => handleOpenDuplicate(item)}
                                className="size-8 p-0 text-muted-foreground hover:text-primary hover:bg-primary/10 cursor-pointer"
                                title="Copiar talhão para criar um novo"
                              >
                                <Copy className="size-4" />
                              </Button>
                            )}

                            {(canEdit("pivos_talhao") || canEdit("talhoes")) && (
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => handleOpenEdit(item)}
                                className="size-8 p-0 text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer"
                                title="Editar talhão"
                              >
                                <Edit2 className="size-4" />
                              </Button>
                            )}

                            {(canDelete("pivos_talhao") || canDelete("talhoes")) && (
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => setItemToDelete(item)}
                                className="size-8 p-0 text-muted-foreground hover:text-destructive hover:bg-destructive/10 cursor-pointer"
                                title="Excluir talhão"
                              >
                                <Trash2 className="size-4" />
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

      {/* MODAL: Criação / Edição de Talhão */}
      <Dialog open={isModalOpen} onOpenChange={setIsModalOpen}>
        <DialogContent className="max-w-2xl sm:max-w-2xl max-h-[92vh] overflow-y-auto p-5 sm:p-6">
          <DialogHeader className="pb-1">
            <DialogTitle className="text-lg font-bold">
              {editingItem ? "Editar Talhão" : "Novo Talhão"}
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              {editingItem
                ? "Atualize as informações da partição/talhão."
                : "Preencha os dados do talhão e vincule-o a uma fazenda e a um talhão físico."}
            </DialogDescription>
          </DialogHeader>

          {modalError && (
            <div className="rounded-md border border-destructive/30 bg-destructive/10 p-2.5 text-xs text-destructive flex items-center gap-2">
              <AlertCircle className="size-4 shrink-0" />
              <span>{modalError}</span>
            </div>
          )}

          <form onSubmit={handleSaveItem} className="space-y-3 pt-1">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-3">
              {/* Vincular Fazenda */}
              <div className="space-y-1">
                <Label className="text-xs font-semibold">
                  Fazenda Vinculada *
                </Label>
                <SearchableFilterSelect
                  label="Fazenda"
                  placeholder="Selecione uma fazenda..."
                  searchPlaceholder="Buscar fazenda..."
                  icon={<Building2 className="size-3.5 text-muted-foreground" />}
                  singleSelect={true}
                  options={farmOptions}
                  selectedIds={formFazendaId ? [formFazendaId] : []}
                  onChange={(ids) => {
                    setFormFazendaId(ids[0] || "");
                    setFormPivoFisicoId("");
                  }}
                  className="h-9 w-full"
                />
              </div>

              {/* Vincular Talhão Físico (Opcional) */}
              <div className="space-y-1">
                <Label className="text-xs font-semibold">
                  Talhão Físico Vinculado (Opcional)
                </Label>
                <SearchableFilterSelect
                  label="Talhão Físico"
                  placeholder="Nenhum (Talhão avulso)"
                  searchPlaceholder="Buscar talhão físico..."
                  icon={<Grid3x3 className="size-3.5 text-muted-foreground" />}
                  singleSelect={true}
                  options={[{ id: "", label: "Nenhum (Talhão avulso)" }, ...formPhysicalPivotOptions]}
                  selectedIds={formPivoFisicoId ? [formPivoFisicoId] : []}
                  onChange={(ids) => {
                    const selectedId = ids[0] || "";
                    setFormPivoFisicoId(selectedId);
                    if (selectedId && !formCondicaoIrrigacao) {
                      const pf = physicalPivots.find((p) => p.id === selectedId);
                      if (pf?.condicao_irrigacao) {
                        setFormCondicaoIrrigacao(pf.condicao_irrigacao as CondicaoIrrigacao);
                        setFormTipoIrrigacao(
                          pf.condicao_irrigacao === "SEQUEIRO"
                            ? ""
                            : ((pf.tipo_irrigacao as TipoIrrigacao) || "")
                        );
                      }
                    }
                  }}
                  className="h-9 w-full"
                />
              </div>

              {/* Vincular Ciclo (Opcional) */}
              <div className="space-y-1">
                <Label className="text-xs font-semibold">
                  Ciclo Vinculado (Opcional)
                </Label>
                <SearchableFilterSelect
                  label="Ciclo"
                  placeholder="Nenhum (Sem ciclo)"
                  searchPlaceholder="Buscar ciclo..."
                  icon={<Clock className="size-3.5 text-muted-foreground" />}
                  singleSelect={true}
                  hideAllOption={true}
                  options={[{ id: "", label: "Nenhum (Sem ciclo)" }, ...formCicloOptions]}
                  selectedIds={formCicloId ? [formCicloId] : []}
                  onChange={(ids) => setFormCicloId(ids[0] || "")}
                  className="h-9 w-full"
                />
              </div>

              {/* Código */}
              <div className="space-y-1">
                <Label htmlFor="codigo" className="text-xs font-semibold">
                  Código do Talhão *
                </Label>
                <Input
                  id="codigo"
                  placeholder="Ex: PV-01A, 01A"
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
                  placeholder="Ex: T1-A, P1A, SETOR NORTE"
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
                  placeholder="Ex: 60.00"
                  value={formAreaHa}
                  onChange={(e) => setFormAreaHa(e.target.value)}
                  className="h-9 text-xs sm:text-sm"
                />
              </div>

              {/* Condição de Irrigação */}
              <div className="space-y-1">
                <Label htmlFor="pt_condicao_irrigacao" className="text-xs font-semibold">
                  Condição de Irrigação
                </Label>
                <select
                  id="pt_condicao_irrigacao"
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
                <Label htmlFor="pt_tipo_irrigacao" className="text-xs font-semibold">
                  Tipo de Irrigação
                </Label>
                <select
                  id="pt_tipo_irrigacao"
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
              <div className="space-y-1">
                <Label htmlFor="id_externo" className="text-xs font-semibold">
                  ID Externo (Opcional)
                </Label>
                <Input
                  id="id_externo"
                  placeholder="Ex: 555171100186836522"
                  value={formIdExterno}
                  onChange={(e) => setFormIdExterno(e.target.value)}
                  className="h-9 text-xs sm:text-sm font-mono"
                />
              </div>

              {/* Vigência (Início / Fim) — criação ou talhão com 1 versão */}
              {(!editingItem || (editingItem.vigencias_count ?? 1) <= 1) && (
                <>
                  <div className="space-y-1">
                    <Label htmlFor="pt_data_inicio_vigencia" className="text-xs font-semibold">
                      Início da Vigência (Opcional)
                    </Label>
                    <Input
                      id="pt_data_inicio_vigencia"
                      type="date"
                      value={formDataInicioVigencia}
                      onChange={(e) => setFormDataInicioVigencia(e.target.value)}
                      className="h-9 text-xs sm:text-sm"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="pt_data_fim_vigencia" className="text-xs font-semibold">
                      Fim da Vigência (Opcional)
                    </Label>
                    <Input
                      id="pt_data_fim_vigencia"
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
                {editingItem && (
                  <div className="flex justify-end pt-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setIsModalOpen(false);
                        handleOpenShapeEditor(editingItem);
                      }}
                      className="text-xs gap-1.5 text-emerald-600 hover:text-emerald-700 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 border-emerald-300 dark:border-emerald-800 cursor-pointer shadow-2xs font-semibold"
                    >
                      <Scissors className="size-3.5" />
                      Modificar Vértices e Shape no Mapa Interativo
                    </Button>
                  </div>
                )}
              </div>

              {/* Opção de Versionamento ao alterar Área ou KML em edição */}
              {editingItem && hasVersionedEditChange && (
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
                        name="modo_vigencia_pt"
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
                        name="modo_vigencia_pt"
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
                          placeholder="Ex: Nova divisão / Ajuste de KML"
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
                ) : editingItem ? (
                  "Salvar Alterações"
                ) : (
                  "Cadastrar Talhão"
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* MODAL: Visualização (Somente Leitura) */}
      <Dialog open={Boolean(viewingItem)} onOpenChange={(open) => !open && setViewingItem(null)}>
        <DialogContent className="sm:max-w-[500px]">
          <DialogHeader>
            <div className="flex items-center gap-2">
              <div className="grid size-8 place-items-center rounded-lg bg-primary/10 text-primary">
                <Layers className="size-4" />
              </div>
              <div>
                <DialogTitle className="text-lg font-bold">
                  Detalhes do Talhão
                </DialogTitle>
                <DialogDescription className="text-xs text-muted-foreground">
                  Informações cadastrais completas em modo de visualização.
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          {viewingItem && (
            <div className="space-y-4 py-2 text-xs">
              <div className="grid grid-cols-2 gap-3 p-3.5 rounded-lg border border-border/80 bg-muted/20">
                <div className="space-y-1">
                  <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                    Fazenda Vinculada
                  </span>
                  <p className="font-bold text-foreground text-sm flex items-center gap-1.5">
                    <Building2 className="size-3.5 text-muted-foreground" />
                    {viewingItem.fazenda_nome || farms.find((f) => f.id === viewingItem.fazenda)?.nome || "—"}
                  </p>
                  {(viewingItem.fazenda_filial || farms.find((f) => f.id === viewingItem.fazenda)?.filial) && (
                    <Badge variant="outline" className="font-mono text-[10px] bg-primary/5 text-primary border-primary/20">
                      Cód: {viewingItem.fazenda_filial || farms.find((f) => f.id === viewingItem.fazenda)?.filial}
                    </Badge>
                  )}
                </div>

                <div className="space-y-1">
                  <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                    Código do Talhão
                  </span>
                  <div>
                    <Badge variant="secondary" className="font-mono font-bold text-xs uppercase px-2.5 py-0.5">
                      {viewingItem.codigo}
                    </Badge>
                  </div>
                </div>

                <div className="space-y-1 border-t border-border/40 pt-2.5">
                  <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                    Ciclo Vinculado
                  </span>
                  <div>
                    {viewingItem.ciclo_descricao || ciclos.find((c) => c.id === viewingItem.ciclo)?.descricao ? (
                      <Badge variant="outline" className="text-xs font-semibold bg-primary/10 text-primary border-primary/20 gap-1">
                        <Clock className="size-3" />
                        {viewingItem.ciclo_descricao || ciclos.find((c) => c.id === viewingItem.ciclo)?.descricao}
                      </Badge>
                    ) : (
                      <span className="text-muted-foreground italic text-xs">Sem ciclo vinculado</span>
                    )}
                  </div>
                </div>

                <div className="space-y-1 border-t border-border/40 pt-2.5">
                  <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                    Talhão Físico Vinculado
                  </span>
                  <div>
                    {viewingItem.pivo_fisico_codigo ? (
                      <Badge variant="outline" className="font-mono text-xs font-semibold bg-muted/40">
                        {viewingItem.pivo_fisico_codigo}
                      </Badge>
                    ) : (
                      <span className="text-muted-foreground italic text-xs">Sem vínculo com talhão físico</span>
                    )}
                  </div>
                </div>

                <div className="space-y-1 border-t border-border/40 pt-2.5">
                  <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                    Área Cultivável
                  </span>
                  <p className="font-bold text-foreground text-sm">
                    {viewingItem.area_ha ? `${Number(viewingItem.area_ha).toFixed(2)} ha` : "Não informada"}
                  </p>
                </div>

                <div className="space-y-1 border-t border-border/40 pt-2.5">
                  <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                    Condição de Irrigação
                  </span>
                  <div>
                    {viewingItem.condicao_irrigacao === "IRRIGADO" ? (
                      <Badge
                        variant="outline"
                        className="text-xs font-semibold gap-1 bg-sky-500/10 text-sky-700 dark:text-sky-300 border-sky-500/30"
                      >
                        <Droplets className="size-3" />
                        Irrigado
                      </Badge>
                    ) : viewingItem.condicao_irrigacao === "SEQUEIRO" ? (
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
                    {viewingItem.condicao_irrigacao === "SEQUEIRO"
                      ? "Não se aplica"
                      : viewingItem.tipo_irrigacao
                      ? TIPO_IRRIGACAO_LABELS[viewingItem.tipo_irrigacao] || viewingItem.tipo_irrigacao
                      : "Não informado"}
                  </p>
                </div>

                <div className="col-span-2 space-y-1 border-t border-border/40 pt-2.5">
                  <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                    Descrição do Talhão
                  </span>
                  <p className="font-medium text-foreground text-sm">
                    {viewingItem.descricao || viewingItem.nome || "—"}
                  </p>
                </div>

                <div className="space-y-1 border-t border-border/40 pt-2.5">
                  <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                    ID Externo
                  </span>
                  <div>
                    {viewingItem.id_externo || viewingItem.id_externo ? (
                      <Badge variant="outline" className="font-mono text-xs bg-muted/60 text-foreground border-border">
                        {viewingItem.id_externo || viewingItem.id_externo}
                      </Badge>
                    ) : (
                      <span className="text-muted-foreground italic text-xs">Sem ID Externo</span>
                    )}
                  </div>
                </div>

                <div className="space-y-1 border-t border-border/40 pt-2.5">
                  <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                    ID Externo Talhão Físico
                  </span>
                  <div>
                    {viewingItem.id_externo_fisico || viewingItem.id_externo_fisico ? (
                      <Badge variant="outline" className="font-mono text-xs bg-muted/60 text-foreground border-border">
                        {viewingItem.id_externo_fisico || viewingItem.id_externo_fisico}
                      </Badge>
                    ) : (
                      <span className="text-muted-foreground italic text-xs">—</span>
                    )}
                  </div>
                </div>

                <div className="col-span-2 space-y-1 border-t border-border/40 pt-2.5">
                  <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                    ID do Sistema (Cockpit)
                  </span>
                  <div className="flex items-center gap-2 font-mono text-[11px] text-muted-foreground bg-background p-2 rounded border border-border/60">
                    <span className="truncate flex-1">{viewingItem.id}</span>
                    <button
                      onClick={() => handleCopyId(viewingItem.id)}
                      className="p-1 rounded hover:bg-muted text-muted-foreground hover:text-foreground cursor-pointer"
                      title="Copiar ID"
                    >
                      {copiedId === viewingItem.id ? (
                        <Check className="size-3.5 text-emerald-500" />
                      ) : (
                        <Copy className="size-3.5" />
                      )}
                    </button>
                  </div>
                </div>

                {/* Vínculo Talhão Físico */}
                <div className="col-span-2 space-y-2 border-t border-border/40 pt-2.5">
                  <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider flex items-center gap-1.5">
                    <Grid3x3 className="size-3.5 text-primary" />
                    Talhão Físico Associado
                  </span>
                  {viewingItem.pivo_fisico_nome || viewingItem.pivo_fisico ? (
                    <div className="flex items-center justify-between p-2.5 rounded-lg border border-primary/20 bg-primary/5">
                      <div>
                        <div className="font-semibold text-foreground flex items-center gap-2">
                          <span>{viewingItem.pivo_fisico_nome || `Talhão Físico #${viewingItem.pivo_fisico}`}</span>
                          <Badge variant="outline" className="text-[10px] bg-primary/10 text-primary border-primary/20">
                            Vínculo Físico
                          </Badge>
                        </div>
                        <div className="text-[11px] text-muted-foreground mt-0.5">
                          {(viewingItem.id_externo_fisico || viewingItem.id_externo_fisico) &&
                            `ID Externo Físico: ${viewingItem.id_externo_fisico || viewingItem.id_externo_fisico}`}
                        </div>
                      </div>
                    </div>
                  ) : (
                    <p className="text-muted-foreground italic text-xs">Nenhum talhão físico vinculado a esta subdivisão.</p>
                  )}
                </div>
              </div>
            </div>
          )}

          <DialogFooter className="gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setViewingItem(null)}
              className="cursor-pointer"
            >
              Fechar
            </Button>
            {(canEdit("pivos_talhao") || canEdit("talhoes")) && viewingItem && (
              <Button
                size="sm"
                onClick={() => {
                  const target = viewingItem;
                  setViewingItem(null);
                  handleOpenEdit(target);
                }}
                className="cursor-pointer font-semibold gap-1.5"
              >
                <Edit2 className="size-3.5" />
                Editar Talhão
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* MODAL: Sincronização de Talhões */}
      <SincronizacaoModal
        open={isSyncModalOpen}
        onOpenChange={setIsSyncModalOpen}
        entidade="talhoes"
        titulo="Sincronização de Talhões"
        descricao="Consulte e selecione os talhões retornados pela API para importar no sistema."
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
            header: "Talhão Físico Pai",
            accessor: (it: any) => <span className="text-muted-foreground">{it["id_externo_fisico"] || "—"}</span>,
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

      {/* AlertDialog de Exclusão */}
      <AlertDialog open={Boolean(itemToDelete)} onOpenChange={(open) => !open && setItemToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="text-destructive flex items-center gap-2">
              <Trash2 className="size-5" />
              Excluir Talhão
            </AlertDialogTitle>
            <AlertDialogDescription className="text-sm">
              Tem certeza que deseja excluir o talhão{" "}
              <strong className="text-foreground font-mono font-bold">"{itemToDelete?.codigo}"</strong> (
              {itemToDelete?.descricao || itemToDelete?.nome})?
              <br />
              <span className="block mt-2 text-xs text-muted-foreground">
                Esta ação não pode ser desfeita.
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
                "Sim, Excluir Talhão"
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Input oculto para importação de Shape/KML */}
      <input
        type="file"
        ref={fileInputRef}
        onChange={handleImportFile}
        accept=".kml,.kmz,.geojson,.json"
        className="hidden"
      />

      {/* Modal de Edição de Shape e Vértices no Mapa */}
      {shapeModalOpen && targetPtForShape && (
        <CultureShapeModal
          isOpen={shapeModalOpen}
          onClose={() => setShapeModalOpen(false)}
          onSuccess={() => {
            loadData();
            setShapeModalOpen(false);
          }}
          targetPivoTalhaoId={targetPtForShape.id}
          talhaoFisico={
            physicalPivots.find((p) => p.id === targetPtForShape.pivo_fisico) || ({
              id: targetPtForShape.pivo_fisico || targetPtForShape.id,
              codigo: targetPtForShape.pivo_fisico_codigo || targetPtForShape.codigo,
              nome: targetPtForShape.pivo_fisico_nome || targetPtForShape.nome,
              fazenda: targetPtForShape.fazenda,
              area_ha: targetPtForShape.area_ha,
              geojson_geometria: targetPtForShape.geojson_geometria,
            } as Field)
          }
          fazendaNome={
            farms.find((f) => f.id === targetPtForShape.fazenda)?.nome ||
            targetPtForShape.fazenda_nome
          }
          cicloId={targetPtForShape.ciclo}
          cicloNome={
            targetPtForShape.ciclo_descricao ||
            ciclos.find((c) => c.id === targetPtForShape.ciclo)?.descricao
          }
          crops={crops}
          variedades={variedades}
          pivotsTalhao={items}
        />
      )}

      {/* Modal de Pré-visualização KML / Satélite */}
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

      {/* MODAL: Histórico e Gestão de Vigências */}
      <TalhaoVigenciasModal
        open={Boolean(vigenciasModalItem)}
        onClose={() => setVigenciasModalItem(null)}
        tipo="pivo_talhao"
        registro={vigenciasModalItem}
        canEdit={canEdit("pivos_talhao") || canEdit("talhoes")}
        canDelete={canDelete("pivos_talhao") || canDelete("talhoes")}
        onChanged={() => loadData()}
      />

      {/* MODAL: Importação de KML em Lote por Fazenda (estilo Merge) */}
      <KmlBatchImportModal
        open={isBatchKmlModalOpen}
        onOpenChange={setIsBatchKmlModalOpen}
        entityType="logico"
        farms={farms}
        records={items}
        defaultFarmId={selectedFarmFilters.length === 1 ? selectedFarmFilters[0] : undefined}
        onCompleted={() => loadData()}
      />
    </div>
  );
}
