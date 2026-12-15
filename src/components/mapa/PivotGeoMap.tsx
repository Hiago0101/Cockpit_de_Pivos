import React, { useState, useEffect, useRef, useMemo, useCallback } from "react";
import L from "leaflet";
import { Link } from "@tanstack/react-router";
import { api, type CropPlan, type PivotTalhao, type Field, type Crop, type Partner } from "@/services/api";
import { SearchableFilterSelect } from "@/components/common/SearchableFilterSelect";
import {
  IrrigationFilterSelect,
  matchesIrrigationFilter,
} from "@/components/common/IrrigationFilterSelect";
import {
  HierarchicalFieldFilterSelect,
  type HierarchicalFieldGroup,
} from "@/components/common/HierarchicalFieldFilterSelect";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  MapPin,
  Layers,
  Search,
  Crosshair,
  ExternalLink,
  X,
  Sprout,
  Calendar,
  Building2,
  Compass,
  CheckCircle2,
  Handshake,
  History,
  RotateCcw,
  Eye,
  EyeOff,
  Maximize2,
  Minimize2,
} from "lucide-react";
import { isLightColor } from "@/lib/color-utils";
import type { CockpitSharedFilters } from "@/components/planejamento/PivotPlanningGantt";

export interface PivoFeatureProperties {
  fazenda_codigo: string;
  fazenda_nome: string;
  fazenda_filial: string;
  municipio: string;
  pivo_talhao: string;
  pivo_fisico: string;
  area_ha: number;
  center: [number, number]; // [lat, lon]
  bbox?: [number, number, number, number];
  kml_nome?: string;
  id_talhao?: string;
  ciclo_id?: string | null;
  ciclo_descricao?: string;
}

interface GeoJSONFeature {
  type: "Feature";
  id: string;
  properties: PivoFeatureProperties;
  geometry: {
    type: "Polygon" | "MultiPolygon";
    coordinates: number[][][] | number[][][][];
  };
}

export interface PivotGeoMapProps {
  referenceDate?: string;
  onReferenceDateChange?: (date: string) => void;
  externalFilters?: CockpitSharedFilters | undefined;
  hideFilters?: boolean;
}

// Paleta de cores e configurações por fazenda
export const FARM_CONFIG: Record<
  string,
  {
    name: string;
    filial: string;
    count: number;
    areaHa: number;
    color: string;
    border: string;
    bgBadge: string;
    center: [number, number];
    zoom: number;
  }
> = {
  FFA: {
    name: "Fazenda Farroupilha I",
    filial: "010101",
    count: 16,
    areaHa: 828.48,
    color: "#10b981", // Emerald
    border: "#059669",
    bgBadge: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30",
    center: [-18.078, -46.48],
    zoom: 13,
  },
  FSF: {
    name: "Fazenda São Francisco",
    filial: "010301",
    count: 15,
    areaHa: 734.8,
    color: "#8b5cf6", // Violet
    border: "#7c3aed",
    bgBadge: "bg-violet-500/15 text-violet-700 dark:text-violet-300 border-violet-500/30",
    center: [-18.445, -47.071],
    zoom: 13,
  },
  FPI: {
    name: "Fazenda Pirulito",
    filial: "010401",
    count: 14,
    areaHa: 589.73,
    color: "#0284c7", // Sky Blue
    border: "#0369a1",
    bgBadge: "bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30",
    center: [-18.303, -45.907],
    zoom: 13,
  },
  FRB: {
    name: "Fazenda Rio Brilhante",
    filial: "010201",
    count: 29,
    areaHa: 1456.54,
    color: "#f59e0b", // Amber
    border: "#d97706",
    bgBadge: "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30",
    center: [-18.621, -46.889],
    zoom: 12,
  },
};

export const ACTIVE_FARM_CODES = ["FFA", "FSF"] as const;

type BaseLayerType = "satellite" | "light" | "dark";

export const DEFAULT_EMPTY_COLOR = "#64748b"; // Cinza neutro para talhões sem plantio ativo na data de referência
export const UNIFORM_DIVISION_COLOR = "#10b981"; // Cor uniforme para o modo Marcação / Divisões dos talhões

function getTodayIso(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function isPlanActiveOnDate(plan: CropPlan, refDateIso: string): boolean {
  if (plan.status === "CANCELADO") {
    return false;
  }
  const effectiveStart = plan.data_plantio_real || plan.data_plantio;
  const effectiveEnd = plan.data_colheita_real || plan.data_colheita_prevista;
  if (!effectiveStart || !effectiveEnd) return false;
  return effectiveStart <= refDateIso && refDateIso <= effectiveEnd;
}

function resolveFarmCode(farmNameRaw?: string | null): string {
  const farmName = (farmNameRaw || "").toUpperCase();
  if (farmName.includes("FRANCISCO")) return "FSF";
  if (farmName.includes("PIRULITO")) return "FPI";
  if (farmName.includes("BRILHANTE")) return "FRB";
  return "FFA";
}

// Calcula coordenadas do canto superior (Noroeste) estritamente dentro da área do pivô
function getCropIconCornerPosition(feat: GeoJSONFeature): [number, number] {
  const [cLat, cLng] = feat.properties.center;
  const geom = feat.geometry as any;
  if (!geom || !geom.coordinates) return [cLat, cLng];

  let ring: [number, number][] = [];
  if (geom.type === "Polygon" && Array.isArray(geom.coordinates[0])) {
    ring = geom.coordinates[0];
  } else if (geom.type === "MultiPolygon" && Array.isArray(geom.coordinates[0]?.[0])) {
    ring = geom.coordinates[0][0];
  }

  if (ring.length === 0) return [cLat, cLng];

  let bestPoint = ring[0];
  let bestScore = -Infinity;

  for (let i = 0; i < ring.length; i++) {
    const pt = ring[i];
    if (!Array.isArray(pt) || pt.length < 2) continue;
    const [lon, lat] = pt;
    const score = lat * 1.5 - lon;
    if (score > bestScore) {
      bestScore = score;
      bestPoint = pt;
    }
  }

  if (!bestPoint || !Array.isArray(bestPoint) || bestPoint.length < 2) {
    return [cLat, cLng];
  }

  const [cornerLon, cornerLat] = bestPoint;
  const iconLat = cLat + (cornerLat - cLat) * 0.65;
  const iconLng = cLng + (cornerLon - cLng) * 0.65;

  return [iconLat, iconLng];
}

export function PivotGeoMap({
  referenceDate,
  onReferenceDateChange,
  externalFilters,
  hideFilters = false,
}: PivotGeoMapProps = {}) {
  const todayIso = useMemo(() => getTodayIso(), []);
  const effectiveRefDate = referenceDate || todayIso;
  const isTimeTravelActive = Boolean(referenceDate && referenceDate !== todayIso);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const labelsLayerRef = useRef<L.TileLayer | null>(null);
  const geoJsonLayerRef = useRef<L.GeoJSON | null>(null);
  const cropMarkersLayerRef = useRef<L.LayerGroup | null>(null);
  const polygonLayersMapRef = useRef<Map<string, L.Path>>(new Map());

  const [colorMode, setColorMode] = useState<"cultura" | "parceiro">("cultura");
  const [mapRenderStyle, setMapRenderStyle] = useState<"planejamento" | "marcacao">("planejamento");
  const [selectedFarms, setSelectedFarms] = useState<string[]>([]);
  const [selectedCrops, setSelectedCrops] = useState<string[]>([]);
  const [selectedPartners, setSelectedPartners] = useState<string[]>([]);
  const [selectedFields, setSelectedFields] = useState<string[]>([]);
  const [selectedIrrigations, setSelectedIrrigations] = useState<string[]>([]);
  const [showUnplanned, setShowUnplanned] = useState<boolean>(false);
  // No Mapa, o padrão é sempre "logico" para exibir as divisões reais (KML cortado) no território
  const [viewMode, setViewMode] = useState<"logico" | "fisico">("logico");
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);

  const useExternalFilters = Boolean(externalFilters && !isFullscreen);
  const effectiveShowUnplanned = useExternalFilters ? externalFilters!.showUnplanned : showUnplanned;
  const effectiveViewMode = viewMode;
  const effectiveColorMode = useExternalFilters ? externalFilters!.colorMode : colorMode;
  const isUniformMode = mapRenderStyle === "marcacao";

  // Ao abrir a tela cheia do mapa, sincroniza "mostrar sem planejamento" e modo de cores com o filtro global
  useEffect(() => {
    if (isFullscreen && externalFilters) {
      setShowUnplanned(externalFilters.showUnplanned);
      setColorMode(externalFilters.colorMode);
      setSelectedIrrigations(externalFilters.irrigationFilters || []);
    }
  }, [isFullscreen, externalFilters]);

  // Tela cheia CSS segura para Leaflet (sem alterar className do container do Leaflet) + tecla Esc
  useEffect(() => {
    const refreshMap = () => {
      mapRef.current?.invalidateSize({ animate: false });
    };

    if (isFullscreen) {
      const prevOverflow = document.body.style.overflow;
      document.body.style.overflow = "hidden";
      const handleKeyDown = (e: KeyboardEvent) => {
        if (e.key === "Escape") setIsFullscreen(false);
      };
      window.addEventListener("keydown", handleKeyDown);
      const t1 = window.requestAnimationFrame(refreshMap);
      const t2 = window.setTimeout(refreshMap, 120);
      const t3 = window.setTimeout(refreshMap, 300);
      return () => {
        document.body.style.overflow = prevOverflow;
        window.removeEventListener("keydown", handleKeyDown);
        window.cancelAnimationFrame(t1);
        window.clearTimeout(t2);
        window.clearTimeout(t3);
      };
    } else {
      const t1 = window.requestAnimationFrame(refreshMap);
      const t2 = window.setTimeout(refreshMap, 150);
      return () => {
        window.cancelAnimationFrame(t1);
        window.clearTimeout(t2);
      };
    }
  }, [isFullscreen]);
  const [selectedPivo, setSelectedPivo] = useState<PivoFeatureProperties | null>(null);
  const [searchTerm, setSearchTerm] = useState<string>("");
  const [, setBaseLayer] = useState<BaseLayerType>("satellite");
  const [plans, setPlans] = useState<CropPlan[]>([]);
  const [crops, setCrops] = useState<Crop[]>([]);
  const [partners, setPartners] = useState<Partner[]>([]);
  const [pivotsTalhao, setPivotsTalhao] = useState<PivotTalhao[]>([]);
  const [fields, setFields] = useState<Field[]>([]);
  const [loadingPlans, setLoadingPlans] = useState<boolean>(false);

  // Carrega planejamentos, culturas e parceiros (independentes da data de referência dos talhões)
  useEffect(() => {
    let isMounted = true;
    async function loadBaseData() {
      try {
        setLoadingPlans(true);
        const [plansRes, cropsRes, partnersRes] = await Promise.all([
          api.getPlans({ page_size: 1000 }).catch(() => ({ results: [] })),
          api.getCrops().catch(() => []),
          api.getPartners().catch(() => []),
        ]);
        if (isMounted) {
          if (plansRes && "results" in plansRes && plansRes.results) {
            setPlans(plansRes.results);
          }
          if (Array.isArray(cropsRes)) setCrops(cropsRes);
          if (Array.isArray(partnersRes)) setPartners(partnersRes);
        }
      } catch (err) {
        console.warn("Não foi possível carregar dados para o mapa:", err);
      } finally {
        if (isMounted) setLoadingPlans(false);
      }
    }
    loadBaseData();
    return () => {
      isMounted = false;
    };
  }, []);

  // Carrega Talhões Físicos e Subdivisões vigentes na data de referência (com geometria/KML e área da versão histórica)
  useEffect(() => {
    let isMounted = true;
    async function loadVigenciaGeo() {
      try {
        const [pivosRes, fieldsRes] = await Promise.all([
          api.getPivotsTalhao({ data_referencia: effectiveRefDate }).catch(() => []),
          api.getFields({ data_referencia: effectiveRefDate }).catch(() => []),
        ]);
        if (isMounted) {
          if (Array.isArray(pivosRes)) setPivotsTalhao(pivosRes);
          if (Array.isArray(fieldsRes)) setFields(fieldsRes);
        }
      } catch (err) {
        console.warn("Não foi possível carregar vigência geográfica dos talhões:", err);
      }
    }
    loadVigenciaGeo();
    return () => {
      isMounted = false;
    };
  }, [effectiveRefDate]);

  // Gera os recursos GeoJSON para a data de referência (Hoje ou Viagem no Tempo):
  // - Exibe APENAS os talhões/pivôs do ciclo ativo na data de referência (`effectiveRefDate`).
  // - Se um ciclo ainda vai ser plantado no futuro (ou já foi colhido no passado), seus sub-talhões NÃO aparecem.
  // - Exibe apenas fazendas/pivôs que possuem planejamento cadastrado.
  const activeFeatures = useMemo((): GeoJSONFeature[] => {
    const validPlans = plans.filter((p) => p.status !== "CANCELADO");
    if (!isUniformMode && validPlans.length === 0) return [];

    // Identifica quais planos estão ativos na data de referência (`effectiveRefDate`)
    const activePlansOnDate = validPlans.filter((p) => isPlanActiveOnDate(p, effectiveRefDate));

    // Conjunto de IDs de sub-talhões, snapshots históricos de geometria e ciclos ativos na data de referência
    const activePtIds = new Set<string>();
    const activeCicloByPhysicalPivot = new Map<string, Set<string>>();
    const activeUndividedFieldIds = new Set<string>();
    const snapshotGeomByPtId = new Map<string, { type: string; coordinates: number[][][] }>();

    for (const p of activePlansOnDate) {
      if (p.pivo_talhao) {
        const ptKey = String(p.pivo_talhao);
        activePtIds.add(ptKey);
        if (
          p.geojson_snapshot?.coordinates?.[0] &&
          Array.isArray(p.geojson_snapshot.coordinates[0]) &&
          p.geojson_snapshot.coordinates[0].length >= 3 &&
          !snapshotGeomByPtId.has(ptKey)
        ) {
          snapshotGeomByPtId.set(ptKey, p.geojson_snapshot);
        }
        const ptObj = pivotsTalhao.find((item) => String(item.id) === ptKey);
        const pfId = ptObj?.pivo_fisico || p.talhao;
        const cicloId = p.ciclo || ptObj?.ciclo;
        if (pfId && cicloId) {
          const key = String(pfId);
          if (!activeCicloByPhysicalPivot.has(key)) {
            activeCicloByPhysicalPivot.set(key, new Set());
          }
          activeCicloByPhysicalPivot.get(key)!.add(String(cicloId));
        }
      } else if (p.talhao) {
        activeUndividedFieldIds.add(String(p.talhao));
      }
    }

    const features: GeoJSONFeature[] = [];
    const coveredPhysicalPivotIds = new Set<string>();

    // 1. Sub-talhões (`PivotTalhao`) ativos na data de referência, priorizando o snapshot histórico daquela safra
    if (effectiveViewMode === "logico") {
      pivotsTalhao.forEach((pt) => {
      const snapshotGeom = snapshotGeomByPtId.get(String(pt.id));
      const effectiveGeom = snapshotGeom || pt.geojson_geometria;
      if (
        !effectiveGeom ||
        !effectiveGeom.coordinates ||
        effectiveGeom.coordinates.length === 0
      ) {
        return;
      }

      const pfId = pt.pivo_fisico ? String(pt.pivo_fisico) : null;
      const isDirectlyActive = activePtIds.has(String(pt.id));
      const isSameActiveCycleOnPivot =
        Boolean(pfId) &&
        Boolean(pt.ciclo) &&
        Boolean(activeCicloByPhysicalPivot.get(pfId!)?.has(String(pt.ciclo)));

      // No modo "Marcação / Divisões", exibe todas as divisões vigentes com KML (independente de haver cultivo ativo na data)
      if (!isUniformMode && !isDirectlyActive && !isSameActiveCycleOnPivot) {
        return;
      }

      if (pfId) {
        coveredPhysicalPivotIds.add(pfId);
      }

      const farmCode = resolveFarmCode(pt.fazenda_nome);
      let lat = snapshotGeom ? NaN : Number(pt.centroide_lat);
      let lon = snapshotGeom ? NaN : Number(pt.centroide_lon);
      if (isNaN(lat) || isNaN(lon) || !lat || !lon) {
        try {
          const ring = effectiveGeom.coordinates[0];
          if (Array.isArray(ring) && ring.length > 0) {
            let sumLat = 0;
            let sumLon = 0;
            let count = 0;
            for (const ptCoord of ring) {
              if (Array.isArray(ptCoord) && ptCoord.length >= 2) {
                sumLon += Number(ptCoord[0]);
                sumLat += Number(ptCoord[1]);
                count += 1;
              }
            }
            if (count > 0) {
              lat = sumLat / count;
              lon = sumLon / count;
            }
          }
        } catch {
          lat = farmCode === "FFA" ? -18.078 : -18.445;
          lon = farmCode === "FFA" ? -46.48 : -47.071;
        }
      }

      const areaHa = Number(pt.area_ha || pt.area_kml_ha || 0);

      features.push({
        type: "Feature",
        id: String(pt.id),
        properties: {
          fazenda_codigo: farmCode,
          fazenda_nome:
            pt.fazenda_nome ||
            (farmCode === "FFA" ? "Fazenda Farroupilha I" : "Fazenda São Francisco"),
          fazenda_filial: pt.fazenda_filial || (farmCode === "FFA" ? "010101" : "010301"),
          municipio: farmCode === "FFA" ? "Paracatu / Patos de Minas" : "Vazante",
          pivo_talhao: pt.codigo,
          pivo_fisico: pt.pivo_fisico_codigo || pt.codigo,
          area_ha: areaHa,
          center: [lat, lon],
          kml_nome: pt.kml_nome || "",
          id_talhao: pt.id,
          ciclo_id: pt.ciclo || null,
          ciclo_descricao: pt.ciclo_descricao || "",
        },
        geometry: effectiveGeom as any,
      });
    });
    }

    // 2. Pivôs físicos (`Field`) que possuem plano ativo sem subdivisão na data de referência
    // OU que possuem planejamento cadastrado mas estão em janela livre (pousio) na data selecionada
    const plannedPhysicalPivotIds = new Set<string>();
    for (const p of validPlans) {
      if (p.talhao) {
        plannedPhysicalPivotIds.add(String(p.talhao));
      } else if (p.pivo_talhao) {
        const ptObj = pivotsTalhao.find((item) => String(item.id) === String(p.pivo_talhao));
        if (ptObj?.pivo_fisico) {
          plannedPhysicalPivotIds.add(String(ptObj.pivo_fisico));
        }
      }
    }

    fields.forEach((f) => {
      if (coveredPhysicalPivotIds.has(String(f.id))) return;
      if (
        !isUniformMode &&
        !effectiveShowUnplanned &&
        !plannedPhysicalPivotIds.has(String(f.id)) &&
        !activeUndividedFieldIds.has(String(f.id))
      ) {
        return;
      }
      if (
        !f.geojson_geometria ||
        !f.geojson_geometria.coordinates ||
        f.geojson_geometria.coordinates.length === 0
      ) {
        return;
      }

      const farmCode = resolveFarmCode(f.fazenda_nome);
      let lat = Number(f.centroide_lat);
      let lon = Number(f.centroide_lon);
      if (isNaN(lat) || isNaN(lon) || !lat || !lon) {
        try {
          const firstPoint = f.geojson_geometria.coordinates[0]?.[0];
          if (Array.isArray(firstPoint) && firstPoint.length >= 2) {
            lon = Number(firstPoint[0]);
            lat = Number(firstPoint[1]);
          }
        } catch {
          lat = farmCode === "FFA" ? -18.078 : -18.445;
          lon = farmCode === "FFA" ? -46.48 : -47.071;
        }
      }

      const areaHa = Number(f.area_ha || f.area_kml_ha || 0);

      features.push({
        type: "Feature",
        id: String(f.id),
        properties: {
          fazenda_codigo: farmCode,
          fazenda_nome:
            f.fazenda_nome ||
            (farmCode === "FFA" ? "Fazenda Farroupilha I" : "Fazenda São Francisco"),
          fazenda_filial: f.fazenda_filial || (farmCode === "FFA" ? "010101" : "010301"),
          municipio: farmCode === "FFA" ? "Paracatu / Patos de Minas" : "Vazante",
          pivo_talhao: f.codigo,
          pivo_fisico: f.codigo,
          area_ha: areaHa,
          center: [lat, lon],
          kml_nome: f.kml_nome || "",
          id_talhao: f.id,
        },
        geometry: f.geojson_geometria as any,
      });
    });

    return features;
  }, [pivotsTalhao, fields, plans, effectiveRefDate, effectiveShowUnplanned, effectiveViewMode, isUniformMode]);

  // Estatísticas calculadas exclusivamente dos pivôs/talhões visíveis na data de referência
  const totalPivosCount = activeFeatures.length;
  const totalAreaHa = activeFeatures.reduce((acc, f) => acc + (f.properties.area_ha || 0), 0);

  // Agrupamento por fazenda presente nas features ativas (somente fazendas com planejamento)
  const farmStats = useMemo(() => {
    const map = new Map<string, { code: string; name: string; count: number; area: number }>();
    activeFeatures.forEach((feat) => {
      const code = feat.properties.fazenda_codigo;
      const name = feat.properties.fazenda_nome;
      const area = feat.properties.area_ha || 0;
      const existing = map.get(code);
      if (existing) {
        existing.count += 1;
        existing.area += area;
      } else {
        map.set(code, { code, name, count: 1, area });
      }
    });
    return Array.from(map.values());
  }, [activeFeatures]);

  // Bounding box enquadrando estritamente as geometrias ativas
  const allBounds = useMemo(() => {
    if (activeFeatures.length === 0) {
      return L.latLngBounds([
        [-18.15, -46.55],
        [-18.02, -46.42],
      ]);
    }
    let minLat = 90;
    let maxLat = -90;
    let minLng = 180;
    let maxLng = -180;

    activeFeatures.forEach((f) => {
      const [lat, lng] = f.properties.center;
      if (lat && lng && !isNaN(lat) && !isNaN(lng)) {
        if (lat < minLat) minLat = lat;
        if (lat > maxLat) maxLat = lat;
        if (lng < minLng) minLng = lng;
        if (lng > maxLng) maxLng = lng;
      }
    });

    if (minLat === 90) {
      return L.latLngBounds([
        [-18.15, -46.55],
        [-18.02, -46.42],
      ]);
    }

    const latPadding = Math.max((maxLat - minLat) * 0.12, 0.015);
    const lngPadding = Math.max((maxLng - minLng) * 0.12, 0.015);

    return L.latLngBounds([
      [minLat - latPadding, minLng - lngPadding],
      [maxLat + latPadding, maxLng + lngPadding],
    ]);
  }, [activeFeatures]);

  // Verifica se o pivô selecionado possui vínculo direto com um cadastro
  const registeredPivotMatch = useMemo(() => {
    if (!selectedPivo) return null;
    const pt = pivotsTalhao.find((p) => p.id === selectedPivo.id_talhao);
    if (pt) return { tipo: "Talhão", codigo: pt.codigo, kml_nome: pt.kml_nome, item: pt };

    const f = fields.find((item) => item.id === selectedPivo.id_talhao);
    if (f) return { tipo: "Talhão Físico", codigo: f.codigo, kml_nome: f.kml_nome, item: f };

    return null;
  }, [selectedPivo, pivotsTalhao, fields]);

  // Busca todos os planos associados especificamente a esta geometria de pivô/talhão
  const getMatchedPlansForFeature = useCallback(
    (props: PivoFeatureProperties): CropPlan[] => {
      if (!plans.length) return [];
      const talhaoId = props.id_talhao;

      // No modo Talhão Físico, consolida todos os planos do talhão físico + todas as suas subdivisões lógicas
      if (effectiveViewMode === "fisico" && talhaoId) {
        const childPtIds = new Set(
          pivotsTalhao
            .filter((pt) => String(pt.pivo_fisico) === String(talhaoId))
            .map((pt) => String(pt.id))
        );
        const pfCodeUpper = (props.pivo_fisico || props.pivo_talhao || "").trim().toUpperCase();
        const combined = plans.filter((p) => {
          if (String(p.talhao) === String(talhaoId)) return true;
          if (p.pivo_talhao && childPtIds.has(String(p.pivo_talhao))) return true;
          if (
            pfCodeUpper &&
            p.pivo_talhao_codigo &&
            p.pivo_talhao_codigo.trim().toUpperCase() === pfCodeUpper &&
            (!props.fazenda_nome ||
              (p.fazenda_nome || "").trim().toUpperCase() ===
                props.fazenda_nome.trim().toUpperCase())
          ) {
            return true;
          }
          return false;
        });
        if (combined.length > 0) return combined;
      }

      // 1. Se a feature corresponde a um sub-talhão específico (id_talhao), filtra pelo ID exato do sub-talhão
      if (talhaoId) {
        const directByPtId = plans.filter((p) => String(p.pivo_talhao) === String(talhaoId));
        if (directByPtId.length > 0) {
          return directByPtId;
        }
        // Caso seja um pivô físico inteiro (em pousio ou sem sub-talhão)
        const directByFieldId = plans.filter(
          (p) => String(p.talhao) === String(talhaoId)
        );
        if (directByFieldId.length > 0) {
          return directByFieldId;
        }
      }

      const pivoCode = (props.pivo_talhao || "").toUpperCase();
      return plans.filter((p) => {
        if (props.ciclo_id && p.ciclo && String(p.ciclo) !== String(props.ciclo_id)) {
          return false;
        }
        return (
          (p.pivo_talhao_codigo && p.pivo_talhao_codigo.toUpperCase() === pivoCode) ||
          (!p.pivo_talhao && p.talhao_codigo && p.talhao_codigo.toUpperCase() === pivoCode)
        );
      });
    },
    [plans, effectiveViewMode, pivotsTalhao]
  );

  // Busca todos os planos em cultivo ativo na data de referência (`effectiveRefDate`)
  const getActivePlansForFeature = useCallback(
    (props: PivoFeatureProperties): CropPlan[] => {
      const matched = getMatchedPlansForFeature(props);
      if (!matched.length) return [];
      return matched.filter((p) => isPlanActiveOnDate(p, effectiveRefDate));
    },
    [getMatchedPlansForFeature, effectiveRefDate]
  );

  // Busca primeiro plano em cultivo ativo na data de referência (`effectiveRefDate`)
  const getActivePlanForFeature = useCallback(
    (props: PivoFeatureProperties): CropPlan | null => {
      const activeList = getActivePlansForFeature(props);
      return activeList.length > 0 ? activeList[0]! : null;
    },
    [getActivePlansForFeature]
  );

  // Busca próximo plano agendado após `effectiveRefDate` (apenas informativo no card/tooltip de pousio)
  const getUpcomingPlanForFeature = useCallback(
    (props: PivoFeatureProperties): CropPlan | null => {
      const matched = getMatchedPlansForFeature(props);
      if (!matched.length) return null;
      const upcoming = matched.filter(
        (p) =>
          p.status !== "CANCELADO" &&
          p.data_plantio &&
          p.data_plantio > effectiveRefDate
      );
      upcoming.sort((a, b) => (a.data_plantio || "").localeCompare(b.data_plantio || ""));
      return upcoming[0] || null;
    },
    [getMatchedPlansForFeature, effectiveRefDate]
  );

  // Busca o parceiro vinculado ao plano
  const getPartnerForPlan = useCallback(
    (plan?: CropPlan | null): Partner | null => {
      if (!plan) return null;
      if (plan.parceiro) {
        const found = partners.find((p) => String(p.id) === String(plan.parceiro));
        if (found) return found;
      }
      if (plan.parceiro_id) {
        const found = partners.find((p) => String(p.id) === String(plan.parceiro_id));
        if (found) return found;
      }
      if (plan.parceiro_nome) {
        const pNorm = plan.parceiro_nome.trim().toUpperCase();
        const found = partners.find((p) => p.nome.trim().toUpperCase() === pNorm);
        if (found) return found;
      }
      return null;
    },
    [partners]
  );

  // Retorna a cor do pivô conforme o modo selecionado (Cultura, Parceiro ou Marcação Uniforme) na data de referência
  const getPivoColor = useCallback(
    (props: PivoFeatureProperties): string => {
      if (isUniformMode) return UNIFORM_DIVISION_COLOR;

      const activePlan = getActivePlanForFeature(props);
      if (!activePlan) return DEFAULT_EMPTY_COLOR;

      if (effectiveColorMode === "cultura") {
        if (activePlan.cultura_cor) return activePlan.cultura_cor;
        const cropObj = crops.find(
          (c) =>
            c.id === activePlan.cultura ||
            c.descricao?.toUpperCase() === activePlan.cultura_nome?.toUpperCase()
        );
        if (cropObj?.cor) return cropObj.cor;
        return "#10B981";
      } else {
        // effectiveColorMode === "parceiro"
        const partnerObj = getPartnerForPlan(activePlan);
        if (activePlan.parceiro_cor) return activePlan.parceiro_cor;
        if (partnerObj?.cor) return partnerObj.cor;
        if (activePlan.parceiro_nome || activePlan.parceiro || activePlan.parceiro_id) {
          return "#3B82F6";
        }
        // Produção própria (sem parceiro comercial vinculado)
        return "#10B981";
      }
    },
    [getActivePlanForFeature, crops, getPartnerForPlan, effectiveColorMode, isUniformMode]
  );

  // Verifica se o planejamento ativo no pivô está em status RASCUNHO (para aplicar borda pontilhada)
  const isFeatureDraft = useCallback(
    (props: PivoFeatureProperties): boolean => {
      if (isUniformMode) return false;
      const activePlans = getActivePlansForFeature(props);
      if (activePlans.length === 0) return false;
      return activePlans.some((p) => p.status === "RASCUNHO");
    },
    [getActivePlansForFeature, isUniformMode]
  );

  // Helper de estilo uniforme para Leaflet
  const getPolygonStyle = useCallback(
    (pivoColor: string, isSelected: boolean, isMatch: boolean, isDraft = false) => {
      if (isUniformMode) {
        if (isSelected) {
          return {
            color: "#ffffff",
            weight: 4,
            opacity: 1,
            fillColor: UNIFORM_DIVISION_COLOR,
            fillOpacity: 0.55,
            dashArray: "",
          };
        }
        if (isMatch) {
          return {
            color: "#ecfdf5",
            weight: 2,
            opacity: 0.95,
            fillColor: UNIFORM_DIVISION_COLOR,
            fillOpacity: 0.28,
            dashArray: "",
          };
        }
        return {
          color: UNIFORM_DIVISION_COLOR,
          weight: 1,
          opacity: 0.3,
          fillColor: UNIFORM_DIVISION_COLOR,
          fillOpacity: 0.08,
          dashArray: "",
        };
      }
      const dashArray = isDraft ? "4, 6" : "";
      if (isSelected) {
        return {
          color: "#ffffff",
          weight: 4,
          opacity: 1,
          fillColor: pivoColor,
          fillOpacity: isDraft ? 0.45 : 0.85,
          dashArray,
        };
      }
      if (isMatch) {
        return {
          color: pivoColor,
          weight: isDraft ? 3 : 2,
          opacity: 1,
          fillColor: pivoColor,
          fillOpacity: isDraft ? 0.22 : 0.5,
          dashArray,
        };
      }
      return {
        color: pivoColor,
        weight: isDraft ? 2 : 1,
        opacity: isDraft ? 0.65 : 0.35,
        fillColor: pivoColor,
        fillOpacity: isDraft ? 0.08 : 0.12,
        dashArray,
      };
    },
    [isUniformMode]
  );

  // Planejamento ativo e agendado para o pivô selecionado (suporta 1 ou múltiplas culturas no mesmo pivô)
  const activePlansForSelectedPivo = useMemo(() => {
    if (!selectedPivo) return [];
    return getActivePlansForFeature(selectedPivo);
  }, [selectedPivo, getActivePlansForFeature]);

  const activePlanForSelectedPivo = useMemo(() => {
    return activePlansForSelectedPivo.length > 0 ? activePlansForSelectedPivo[0]! : null;
  }, [activePlansForSelectedPivo]);

  const upcomingPlanForSelectedPivo = useMemo(() => {
    if (!selectedPivo) return null;
    return getUpcomingPlanForFeature(selectedPivo);
  }, [selectedPivo, getUpcomingPlanForFeature]);

  const pivoColorForSelected = useMemo(() => {
    if (!selectedPivo) return DEFAULT_EMPTY_COLOR;
    return getPivoColor(selectedPivo);
  }, [selectedPivo, getPivoColor]);

  // Constrói HTML do tooltip rico e atualizado para a data de referência
  const buildTooltipHtml = useCallback(
    (props: PivoFeatureProperties) => {
      const farmName = FARM_CONFIG[props.fazenda_codigo]?.name || props.fazenda_nome;
      const activePlans = getActivePlansForFeature(props);
      const isMulti = activePlans.length >= 2;
      const activePlan = activePlans.length > 0 ? activePlans[0]! : null;
      const pivoColor = getPivoColor(props);
      const cycleLabel = activePlan?.ciclo_descricao || props.ciclo_descricao || "";

      return `
        <div style="font-family: inherit; line-height: 1.35; padding: 2px;">
          <div style="font-weight: 700; font-size: 13px; color: #38bdf8;">
            Talhão ${props.pivo_talhao}${cycleLabel ? ` · ${cycleLabel}` : ""}
          </div>
          <div style="font-size: 11px; opacity: 0.9; margin-top: 2px;">
            ${farmName} (${props.fazenda_codigo})
          </div>
          <div style="font-size: 11px; color: #a3e635; font-weight: 600; margin-top: 2px;">
            Área: ${props.area_ha.toFixed(2)} ha
          </div>
          ${
            isMulti
              ? `
            <div style="font-size: 11px; font-weight: 700; color: #38bdf8; margin-top: 5px; display: flex; align-items: center; gap: 4px;">
              <span>🌱 ${activePlans.length} Culturas no Talhão (Cultivo Simultâneo)</span>
            </div>
            <div style="margin-top: 4px; display: flex; flex-direction: column; gap: 4px; border-top: 1px solid rgba(255,255,255,0.12); padding-top: 4px;">
              ${activePlans.map((p) => {
                const cObj = crops.find(c => c.id === p.cultura || c.descricao?.toUpperCase() === p.cultura_nome?.toUpperCase());
                const cImg = p.cultura_imagem || cObj?.imagem;
                const cColor = p.cultura_cor || cObj?.cor || "#10B981";
                const partnerObj = getPartnerForPlan(p);
                const partnerColor = p.parceiro_cor || partnerObj?.cor || "#3B82F6";
                return `
                  <div style="background: rgba(255,255,255,0.06); border-radius: 4px; padding: 4px 6px; border-left: 2px solid ${cColor};">
                    <div style="font-weight: 700; font-size: 11px; color: ${isLightColor(cColor) ? '#38bdf8' : cColor}; display: flex; align-items: center; gap: 4px;">
                      ${cImg ? `<img src="${cImg}" style="width: 13px; height: 13px; border-radius: 2px; object-fit: cover;" />` : `<span style="width: 6px; height: 6px; border-radius: 50%; background: ${cColor};"></span>`}
                      <span>${p.cultura_nome}${p.variedade_descricao ? ` (${p.variedade_descricao})` : ""}</span>
                      ${p.area_planejada_ha ? `<span style="color: #a3e635; font-size: 10px; margin-left: auto;">${Number(p.area_planejada_ha).toFixed(0)} ha</span>` : ""}
                    </div>
                    <div style="font-size: 9.5px; color: #cbd5e1; margin-top: 1px;">
                      Plantio: ${new Date(p.data_plantio + "T00:00:00").toLocaleDateString("pt-BR")} &rarr; Colheita: ${new Date(p.data_colheita_prevista + "T00:00:00").toLocaleDateString("pt-BR")}
                    </div>
                    ${p.parceiro_nome ? (() => {
                      const pLogo = p.parceiro_logo || partnerObj?.logo;
                      return `<div style="font-size: 9.5px; color: #f8fafc; font-weight: 700; margin-top: 3px; display: inline-flex; align-items: center; gap: 4px; background: rgba(255,255,255,0.12); border-left: 3px solid ${partnerColor}; padding: 1px 6px; border-radius: 4px;">${pLogo ? `<img src="${pLogo}" style="width: 12px; height: 12px; border-radius: 2px; object-fit: contain; background: #fff; padding: 1px;" />` : `🤝`}<span>Parceria: ${p.parceiro_nome}</span></div>`;
                    })() : ""}
                  </div>
                `;
              }).join("")}
            </div>
          `
              : activePlan
              ? effectiveColorMode === "cultura"
                ? (() => {
                    const cropObj = crops.find(
                      (c) =>
                        c.id === activePlan.cultura ||
                        c.descricao?.toUpperCase() === activePlan.cultura_nome?.toUpperCase()
                    );
                    const cropImg = activePlan?.cultura_imagem || cropObj?.imagem;
                    const partnerObj = getPartnerForPlan(activePlan);
                    const partnerColor = activePlan?.parceiro_cor || partnerObj?.cor || "#3B82F6";
                    const partnerLogo = activePlan?.parceiro_logo || partnerObj?.logo;
                    return `
                      <div style="font-size: 11px; font-weight: 700; color: ${
                        isLightColor(pivoColor) ? "#38bdf8" : pivoColor
                      }; margin-top: 4px; display: flex; align-items: center; gap: 4px;">
                        ${
                          cropImg
                            ? `<img src="${cropImg}" style="width: 14px; height: 14px; border-radius: 2px; object-fit: cover;" />`
                            : `<span style="display: inline-block; width: 7px; height: 7px; border-radius: 50%; background-color: ${pivoColor};"></span>`
                        }
                        <span>${activePlan.cultura_nome}${
                            activePlan.variedade_descricao ? ` (${activePlan.variedade_descricao})` : ""
                          }</span>
                      </div>
                      <div style="font-size: 10px; color: #cbd5e1; margin-top: 2px;">
                        Plantio: ${new Date(activePlan.data_plantio + "T00:00:00").toLocaleDateString(
                          "pt-BR"
                        )} &rarr; Colheita: ${new Date(
                            activePlan.data_colheita_prevista + "T00:00:00"
                          ).toLocaleDateString("pt-BR")}
                      </div>
                      ${
                        activePlan.parceiro_nome
                          ? `<div style="font-size: 10px; font-weight: 700; color: #f8fafc; margin-top: 4px; display: inline-flex; align-items: center; gap: 5px; background: rgba(255,255,255,0.12); border-left: 3px solid ${partnerColor}; padding: 2px 6px; border-radius: 4px;">${
                              partnerLogo
                                ? `<img src="${partnerLogo}" style="width: 14px; height: 14px; border-radius: 2px; object-fit: contain; background: #fff; padding: 1px;" />`
                                : `<span>🤝</span>`
                            }<span>Parceria: ${activePlan.parceiro_nome}</span></div>`
                          : `<div style="font-size: 10px; color: #94a3b8; margin-top: 2px;">Produção Própria</div>`
                      }
                    `;
                  })()
                : (() => {
                    const partnerObj = getPartnerForPlan(activePlan);
                    const partnerLogo = activePlan?.parceiro_logo || partnerObj?.logo;
                    const isOwn = !activePlan?.parceiro_nome && !activePlan?.parceiro && !activePlan?.parceiro_id;
                    return `
                      <div style="font-size: 11px; font-weight: 700; color: #f8fafc; margin-top: 4px; display: inline-flex; align-items: center; gap: 5px; background: rgba(255,255,255,0.12); border-left: 3px solid ${pivoColor}; padding: 2px 6px; border-radius: 4px;">
                        ${
                          partnerLogo
                            ? `<img src="${partnerLogo}" style="width: 14px; height: 14px; border-radius: 2px; object-fit: contain; background: #fff; padding: 1px;" />`
                            : `<span style="display: inline-block; width: 7px; height: 7px; border-radius: 50%; background-color: ${pivoColor};"></span>`
                        }
                        <span>${isOwn ? "Produção Própria" : `Parceiro: ${activePlan.parceiro_nome}`}</span>
                      </div>
                      <div style="font-size: 10px; color: #cbd5e1; margin-top: 2px;">
                        Cultura: <strong style="color: #38bdf8;">${activePlan.cultura_nome}</strong>${
                          activePlan.variedade_descricao ? ` (${activePlan.variedade_descricao})` : ""
                        }
                      </div>
                      <div style="font-size: 10px; color: #cbd5e1; margin-top: 2px;">
                        Plantio: ${new Date(activePlan.data_plantio + "T00:00:00").toLocaleDateString(
                          "pt-BR"
                        )} &rarr; Colheita: ${new Date(
                            activePlan.data_colheita_prevista + "T00:00:00"
                          ).toLocaleDateString("pt-BR")}
                      </div>
                    `;
                  })()
              : `
            <div style="font-size: 11px; font-weight: 500; color: #94a3b8; margin-top: 4px; display: flex; align-items: center; gap: 4px;">
              <span style="display: inline-block; width: 7px; height: 7px; border-radius: 50%; background-color: #64748b;"></span>
              <span>Sem cultivo plantado em ${effectiveRefDate.split("-").reverse().join("/")}</span>
            </div>
          `
          }
        </div>
      `;
    },
    [getActivePlansForFeature, getPivoColor, getPartnerForPlan, crops, effectiveColorMode, effectiveRefDate]
  );

  // Função unificada para verificar correspondência com filtros de Fazenda, Talhão, Safra, Cultura e Parceiro
  const isFeatureMatch = useCallback(
    (props: PivoFeatureProperties): boolean => {
      const activePlans = getActivePlansForFeature(props);

      // Quando conectado ao filtro global unificado do Cockpit (fora da tela cheia do Mapa)
      if (useExternalFilters && externalFilters) {
        // 1. Filial / Fazenda
        if (externalFilters.farmIds.length > 0) {
          const propFarmUpper = (props.fazenda_nome || "").trim().toUpperCase();
          const matchedField = props.id_talhao
            ? fields.find((f) => String(f.id) === String(props.id_talhao))
            : undefined;
          const matchedPt = props.id_talhao
            ? pivotsTalhao.find((pt) => String(pt.id) === String(props.id_talhao))
            : undefined;
          const featFarmId = String(matchedField?.fazenda || matchedPt?.fazenda || "");
          const matchesFarm =
            (featFarmId && externalFilters.farmIds.includes(featFarmId)) ||
            (propFarmUpper && externalFilters.farmNames.includes(propFarmUpper));
          if (!matchesFarm) return false;
        }

        // 2. Talhão (Físico e/ou Divisões)
        if (externalFilters.unitKeys.length > 0) {
          const propCode = (props.pivo_talhao || "").trim().toUpperCase();
          const propPhys = (props.pivo_fisico || "").trim().toUpperCase();
          const matchedField = props.id_talhao
            ? fields.find((f) => String(f.id) === String(props.id_talhao))
            : undefined;
          const matchedPt = props.id_talhao
            ? pivotsTalhao.find((pt) => String(pt.id) === String(props.id_talhao))
            : undefined;
          const featFarmId = String(matchedField?.fazenda || matchedPt?.fazenda || "");

          const matchesKey = (code: string) => {
            const c = code.trim().toUpperCase();
            if (!c) return false;
            if (featFarmId && externalFilters.unitKeys.includes(`${featFarmId}::${c}`)) {
              return true;
            }
            return !featFarmId && externalFilters.unitCodes.includes(c);
          };

          const matchesSelf = matchesKey(propCode) || (effectiveViewMode === "fisico" && matchesKey(propPhys));
          const matchesPlanDiv = activePlans.some((p) => {
            const pFarm = String(p.fazenda || featFarmId || "");
            const divCode = (p.pivo_talhao_codigo || p.talhao_codigo || "").trim().toUpperCase();
            if (!divCode) return false;
            if (pFarm && externalFilters.unitKeys.includes(`${pFarm}::${divCode}`)) return true;
            return !pFarm && externalFilters.unitCodes.includes(divCode);
          });
          if (!matchesSelf && !matchesPlanDiv) return false;
        }

        // 3. Safra
        if (externalFilters.seasonIds.length > 0) {
          if (!activePlans.length) return false;
          const matchSeason = activePlans.some(
            (p) => p.safra && externalFilters.seasonIds.includes(String(p.safra))
          );
          if (!matchSeason) return false;
        }

        // 4. Cultura
        if (externalFilters.cropIds.length > 0) {
          if (!activePlans.length) return false;
          const matchCrop = activePlans.some((p) => {
            const cId = String(p.cultura || "");
            const cName = String(p.cultura_nome || "").trim().toUpperCase();
            return (
              (cId && externalFilters.cropIds.includes(cId)) ||
              (cName && externalFilters.cropNames.includes(cName))
            );
          });
          if (!matchCrop) return false;
        }

        // 5. Irrigação (Condição / Tipo)
        if (externalFilters.irrigationFilters && externalFilters.irrigationFilters.length > 0) {
          const matchedPt = props.id_talhao
            ? pivotsTalhao.find((pt) => String(pt.id) === String(props.id_talhao))
            : undefined;
          const matchedField =
            (props.id_talhao
              ? fields.find((f) => String(f.id) === String(props.id_talhao))
              : undefined) ||
            (matchedPt?.pivo_fisico
              ? fields.find((f) => String(f.id) === String(matchedPt.pivo_fisico))
              : undefined);
          const cond = matchedPt?.condicao_irrigacao || matchedField?.condicao_irrigacao || "";
          const tipo = matchedPt?.condicao_irrigacao
            ? matchedPt.tipo_irrigacao || ""
            : matchedField?.tipo_irrigacao || "";
          if (!matchesIrrigationFilter(externalFilters.irrigationFilters, cond, tipo)) {
            return false;
          }
        }

        return true;
      }

      // 1. Filtro de Fazenda (modo autônomo)
      if (selectedFarms.length > 0 && !selectedFarms.includes(props.fazenda_codigo)) {
        return false;
      }

      // 1.5 Filtro Hierárquico de Talhão (Talhão Físico e/ou Divisões)
      if (selectedFields.length > 0) {
        const featKey = `feat::${props.id_talhao || `${props.fazenda_codigo}::${props.pivo_talhao}`}`;
        const matchesSelf = selectedFields.includes(featKey);
        const matchesDivision = activePlans.some((p) => {
          const divCode = (p.pivo_talhao_codigo || "").trim().toUpperCase();
          if (!divCode) return false;
          return selectedFields.includes(`div::${props.fazenda_codigo}::${divCode}`);
        });
        if (!matchesSelf && !matchesDivision) {
          return false;
        }
      }

      // 2. Filtro de Cultura
      if (selectedCrops.length > 0) {
        if (!activePlans.length) return false;
        const matchCrop = activePlans.some((p) => {
          const cKey = String(p.cultura || p.cultura_nome || "").toUpperCase();
          const cName = String(p.cultura_nome || "").toUpperCase();
          return selectedCrops.some((sc) => sc.toUpperCase() === cKey || sc.toUpperCase() === cName);
        });
        if (!matchCrop) return false;
      }

      // 3. Filtro de Parceiro
      if (selectedPartners.length > 0) {
        if (!activePlans.length) return false;
        const matchPartner = activePlans.some((p) => {
          const isOwn = !p.parceiro_nome && !p.parceiro && !p.parceiro_id;
          if (isOwn) {
            return selectedPartners.includes("__PROPRIO__");
          }
          const partnerObj = getPartnerForPlan(p);
          const pName = (partnerObj?.nome || p.parceiro_nome || "").toUpperCase();
          const pId = String(partnerObj?.id || p.parceiro || p.parceiro_id || "");
          return selectedPartners.some(
            (sp) => sp.toUpperCase() === pName || sp === pId
          );
        });
        if (!matchPartner) return false;
      }

      // 4. Filtro de Irrigação (modo autônomo / tela cheia)
      if (selectedIrrigations.length > 0) {
        const matchedPt = props.id_talhao
          ? pivotsTalhao.find((pt) => String(pt.id) === String(props.id_talhao))
          : undefined;
        const matchedField =
          (props.id_talhao
            ? fields.find((f) => String(f.id) === String(props.id_talhao))
            : undefined) ||
          (matchedPt?.pivo_fisico
            ? fields.find((f) => String(f.id) === String(matchedPt.pivo_fisico))
            : undefined);
        const cond = matchedPt?.condicao_irrigacao || matchedField?.condicao_irrigacao || "";
        const tipo = matchedPt?.condicao_irrigacao
          ? matchedPt.tipo_irrigacao || ""
          : matchedField?.tipo_irrigacao || "";
        if (!matchesIrrigationFilter(selectedIrrigations, cond, tipo)) {
          return false;
        }
      }

      return true;
    },
    [
      useExternalFilters,
      externalFilters,
      effectiveViewMode,
      fields,
      pivotsTalhao,
      selectedFarms,
      selectedIrrigations,
      selectedFields,
      selectedCrops,
      selectedPartners,
      getActivePlansForFeature,
      getPartnerForPlan,
    ]
  );

  // Mantém referências sempre frescas para evitar stale closures em eventos do Leaflet
  const stateRef = useRef({
    getPivoColor,
    getPolygonStyle,
    isFeatureMatch,
    isFeatureDraft,
    selectedPivo,
    buildTooltipHtml,
  });

  useEffect(() => {
    stateRef.current = {
      getPivoColor,
      getPolygonStyle,
      isFeatureMatch,
      isFeatureDraft,
      selectedPivo,
      buildTooltipHtml,
    };
  });

  // Inicializa mapa Leaflet
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [-18.08, -46.48],
      zoom: 12,
      zoomControl: false,
      attributionControl: true,
    });

    L.control
      .zoom({
        position: "bottomright",
      })
      .addTo(map);

    mapRef.current = map;

    const satLayer = L.tileLayer(
      "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
      {
        maxZoom: 19,
        maxNativeZoom: 17,
        keepBuffer: 6,
        updateWhenIdle: false,
        attribution:
          "Tiles &copy; Esri &mdash; Source: Esri, i-cubed, USDA, USGS, AEX, GeoEye, Getmapping, Aerogrid, IGN, IGP, UPR-EGP",
      }
    ).addTo(map);
    tileLayerRef.current = satLayer;

    let esriErrors = 0;
    let switchedToFallback = false;
    satLayer.on("tileerror", () => {
      esriErrors += 1;
      if (!switchedToFallback && esriErrors >= 3) {
        switchedToFallback = true;
        satLayer.setUrl("https://mt1.google.com/vt/lyrs=y&x={x}&y={y}&z={z}");
      }
    });

    const labels = L.tileLayer(
      "https://services.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}",
      {
        maxZoom: 19,
        opacity: 0.85,
      }
    ).addTo(map);
    labelsLayerRef.current = labels;

    const polygonMap = new Map<string, L.Path>();

    const geoLayer = L.geoJSON(null, {
      style: (feature) => {
        const props = feature?.properties as PivoFeatureProperties;
        const pivoColor = stateRef.current.getPivoColor(props);
        const isDraft = stateRef.current.isFeatureDraft(props);
        return stateRef.current.getPolygonStyle(pivoColor, false, true, isDraft);
      },
      onEachFeature: (feature, layer) => {
        const props = feature.properties as PivoFeatureProperties;
        polygonMap.set(props.pivo_talhao, layer as L.Path);
        if (feature.id !== undefined && feature.id !== null) {
          polygonMap.set(String(feature.id), layer as L.Path);
        }

        layer.bindTooltip(stateRef.current.buildTooltipHtml(props), {
          direction: "top",
          sticky: true,
          className: "custom-pivo-tooltip",
        });

        layer.on({
          mouseover: (e) => {
            const target = e.target as L.Path;
            target.setStyle({
              weight: 3.5,
              fillOpacity: 0.75,
              color: "#ffffff",
              opacity: 1,
            });
            if (!L.Browser.ie && !L.Browser.opera && !L.Browser.edge) {
              target.bringToFront();
            }
          },
          mouseout: (e) => {
            const target = e.target as L.Path;
            const currentPivoColor = stateRef.current.getPivoColor(props);
            const isMatch = stateRef.current.isFeatureMatch(props);
            const isDraft = stateRef.current.isFeatureDraft(props);
            const isSelected = stateRef.current.selectedPivo?.pivo_talhao === props.pivo_talhao;
            target.setStyle(
              stateRef.current.getPolygonStyle(currentPivoColor, isSelected, isMatch, isDraft)
            );
          },
          click: (e) => {
            L.DomEvent.stopPropagation(e);
            setSelectedPivo(props);
            if (mapRef.current) {
              const bounds = (layer as any).getBounds();
              mapRef.current.fitBounds(bounds, {
                padding: [60, 60],
                maxZoom: 16,
                animate: true,
                duration: 0.8,
              });
            }
          },
        });
      },
    }).addTo(map);

    geoJsonLayerRef.current = geoLayer;
    polygonLayersMapRef.current = polygonMap;

    const markersLayer = L.layerGroup().addTo(map);
    cropMarkersLayerRef.current = markersLayer;

    const resizeObserver = new ResizeObserver(() => {
      map.invalidateSize();
    });
    resizeObserver.observe(containerRef.current);

    return () => {
      resizeObserver.disconnect();
      markersLayer.clearLayers();
      cropMarkersLayerRef.current = null;
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // Atualiza os polígonos no mapa reativamente quando os pivôs ou a data de referência mudarem
  useEffect(() => {
    if (!geoJsonLayerRef.current) return;
    geoJsonLayerRef.current.clearLayers();
    polygonLayersMapRef.current.clear();
    activeFeatures.forEach((feat) => {
      geoJsonLayerRef.current?.addData(feat as any);
    });
    if (mapRef.current && activeFeatures.length > 0) {
      mapRef.current.fitBounds(allBounds, { padding: [35, 35] });
    }
  }, [activeFeatures, allBounds]);

  // Altera estilo dos polígonos quando filtros, data de referência ou modo de cor mudarem
  useEffect(() => {
    if (!geoJsonLayerRef.current) return;

    geoJsonLayerRef.current.eachLayer((layer: any) => {
      const props = layer.feature?.properties as PivoFeatureProperties;
      if (!props) return;

      const pivoColor = getPivoColor(props);
      const isMatch = isFeatureMatch(props);
      const isDraft = isFeatureDraft(props);
      const isSelected = selectedPivo?.pivo_talhao === props.pivo_talhao;

      layer.setStyle(getPolygonStyle(pivoColor, isSelected, isMatch, isDraft));
      if (layer.setTooltipContent) {
        layer.setTooltipContent(buildTooltipHtml(props));
      }
      if (isSelected && layer.bringToFront) {
        layer.bringToFront();
      }
    });
  }, [selectedFarms, selectedCrops, selectedPartners, effectiveColorMode, selectedPivo, getPivoColor, getPolygonStyle, buildTooltipHtml, isFeatureMatch, isFeatureDraft, effectiveRefDate]);

  // Renderiza marcadores visuais (Cultura/Parceiro OU etiquetas de código no modo Marcação/Divisões)
  useEffect(() => {
    if (!cropMarkersLayerRef.current) return;
    cropMarkersLayerRef.current.clearLayers();

    if (isUniformMode) {
      activeFeatures.forEach((feat) => {
        const props = feat.properties;
        const [lat, lng] = props.center;
        if (!lat || !lng || isNaN(lat) || isNaN(lng)) return;

        const isMatch = isFeatureMatch(props);
        if (!isMatch) return;

        const labelText = (props.pivo_talhao || "").trim();
        if (!labelText) return;

        const badgeWidth = Math.max(38, Math.min(110, labelText.length * 7 + 16));
        const customIcon = L.divIcon({
          className: "custom-crop-map-icon-container",
          html: `
            <div style="
              display: inline-flex;
              align-items: center;
              justify-content: center;
              padding: 1px 6px;
              border-radius: 9999px;
              background: rgba(15, 23, 42, 0.82);
              border: 1px solid rgba(52, 211, 153, 0.9);
              color: #ecfdf5;
              font-size: 10px;
              font-weight: 700;
              letter-spacing: 0.02em;
              white-space: nowrap;
              box-shadow: 0 1px 4px rgba(0,0,0,0.45);
              cursor: pointer;
            ">${labelText}</div>
          `,
          iconSize: [badgeWidth, 20],
          iconAnchor: [Math.round(badgeWidth / 2), 10],
        });

        const marker = L.marker([lat, lng], {
          icon: customIcon,
          zIndexOffset: 150,
        });

        marker.bindTooltip(buildTooltipHtml(props), {
          direction: "top",
          sticky: true,
          className: "custom-pivo-tooltip",
        });

        marker.on("click", (e) => {
          L.DomEvent.stopPropagation(e);
          setSelectedPivo(props);
          if (mapRef.current) {
            mapRef.current.setView([lat, lng], Math.max(mapRef.current.getZoom(), 14), {
              animate: true,
              duration: 0.7,
            });
          }
        });

        marker.addTo(cropMarkersLayerRef.current!);
      });
      return;
    }

    activeFeatures.forEach((feat) => {
      const props = feat.properties;
      const [lat, lng] = props.center;
      if (!lat || !lng || isNaN(lat) || !lng) return;

      const isMatch = isFeatureMatch(props);
      if (!isMatch) return;

      // SOMENTE exibe marcador para cultivo ATIVO na data de referência
      const activePlans = getActivePlansForFeature(props);
      if (!activePlans.length) return;

      const [iconLat, iconLng] = getCropIconCornerPosition(feat);

      let badgeHtml = "";
      let iconWidth = 22;
      let iconHeight = 22;

      if (activePlans.length >= 2) {
        // Deduplica por cultura para exibir os ícones nítidos lado a lado
        const uniqueCropPlans: typeof activePlans = [];
        const seenCults = new Set<string>();
        for (const p of activePlans) {
          const cKey = (p.cultura_nome || String(p.cultura || "")).trim().toUpperCase();
          if (!seenCults.has(cKey)) {
            seenCults.add(cKey);
            uniqueCropPlans.push(p);
          }
        }
        const plansToRender = uniqueCropPlans.length > 0 ? uniqueCropPlans : activePlans;
        const maxIcons = 3;
        const shownPlans = plansToRender.slice(0, maxIcons);
        const extraCount = plansToRender.length - shownPlans.length;
        // Parceiros únicos presentes nos planos ativos deste polígono
        const uniquePartners: Array<{ nome: string; logo?: string | null | undefined; cor: string }> = [];
        for (const p of activePlans) {
          if (!p.parceiro_nome && !p.parceiro && !p.parceiro_id) continue;
          const pObj = getPartnerForPlan(p);
          const pNome = pObj?.nome || p.parceiro_nome || "";
          if (!pNome || uniquePartners.some((up) => up.nome.toUpperCase() === pNome.toUpperCase())) continue;
          uniquePartners.push({
            nome: pNome,
            logo: p.parceiro_logo || pObj?.logo,
            cor: p.parceiro_cor || pObj?.cor || "#3B82F6",
          });
        }
        const shownPartners = uniquePartners.slice(0, 2);
        iconWidth =
          shownPlans.length * 24 +
          shownPartners.length * 22 +
          (extraCount > 0 ? 22 : 8);
        iconHeight = 28;

        // Marcador Composto para 2 ou mais culturas (com selo da marca do parceiro quando houver)
        badgeHtml = `
          <div class="crop-area-badge multi-crops active" style="
            display: inline-flex;
            align-items: center;
            background: rgba(15, 23, 42, 0.94);
            border: 1.5px solid #38bdf8;
            border-radius: 9999px;
            padding: 2px 4px;
            box-shadow: 0 2px 8px rgba(0,0,0,0.6);
            cursor: pointer;
            gap: 3px;
            width: max-content;
          ">
            ${shownPlans.map((p, idx) => {
              const cObj = crops.find(
                (c) =>
                  c.id === p.cultura ||
                  c.id === (p as any).cultura_id ||
                  c.descricao?.toUpperCase() === p.cultura_nome?.toUpperCase()
              );
              const cImg = p.cultura_imagem || cObj?.imagem;
              const cCol = p.cultura_cor || cObj?.cor || (idx === 0 ? "#10b981" : "#f59e0b");
              return `
                <div style="
                  width: 21px;
                  height: 21px;
                  flex-shrink: 0;
                  border-radius: 50%;
                  border: 1.5px solid ${cCol};
                  overflow: hidden;
                  background: #0f172a;
                  display: flex;
                  align-items: center;
                  justify-content: center;
                ">
                  ${cImg ? `<img src="${cImg}" alt="${p.cultura_nome || ""}" style="width: 100%; height: 100%; object-fit: cover; border-radius: 50%;" />` : `<span style="color: ${cCol}; font-weight: 800; font-size: 7px;">${(p.cultura_nome || "").slice(0, 2).toUpperCase()}</span>`}
                </div>
              `;
            }).join("")}
            ${shownPartners.map((ptn) => `
              <div title="Parceiro: ${ptn.nome}" style="
                width: 20px;
                height: 20px;
                flex-shrink: 0;
                border-radius: 50%;
                border: 1.5px solid ${ptn.cor};
                overflow: hidden;
                background: #ffffff;
                display: flex;
                align-items: center;
                justify-content: center;
              ">
                ${ptn.logo ? `<img src="${ptn.logo}" alt="${ptn.nome}" style="width: 100%; height: 100%; object-fit: contain; padding: 1px;" />` : `<span style="color: ${ptn.cor}; font-weight: 800; font-size: 7px;">${ptn.nome.slice(0, 2).toUpperCase()}</span>`}
              </div>
            `).join("")}
            ${extraCount > 0 ? `<span style="font-size: 9px; font-weight: 800; color: #38bdf8; padding: 0 2px;">+${extraCount}</span>` : ""}
          </div>
        `;
      } else {
        const activePlan = activePlans[0]!;
        const cropObj = crops.find(
          (c) =>
            c.id === activePlan.cultura ||
            c.descricao?.toUpperCase() === activePlan.cultura_nome?.toUpperCase()
        );
        const cropImg = activePlan.cultura_imagem || cropObj?.imagem;
        const cropColor = activePlan.cultura_cor || cropObj?.cor || "#10b981";

        const partnerObj = getPartnerForPlan(activePlan);
        const partnerLogo = activePlan.parceiro_logo || partnerObj?.logo;
        const partnerColor = activePlan.parceiro_cor || partnerObj?.cor || "#3B82F6";
        const isOwn = !activePlan.parceiro_nome && !activePlan.parceiro && !activePlan.parceiro_id;
        const badgeBorderStyle = activePlan.status === "RASCUNHO" ? "dashed" : "solid";

        if (effectiveColorMode === "cultura") {
          const hasPartner = !isOwn;
          if (hasPartner) {
            iconWidth = 48;
            iconHeight = 26;
          }
          badgeHtml = hasPartner
            ? `
              <div class="crop-area-badge active" style="
                display: inline-flex;
                align-items: center;
                gap: 3px;
                padding: 2px 3px;
                border-radius: 9999px;
                background: rgba(15, 23, 42, 0.92);
                border: 1.5px ${badgeBorderStyle} ${cropColor};
                box-shadow: 0 2px 6px rgba(0,0,0,0.55);
                cursor: pointer;
              ">
                <div style="
                  width: 20px;
                  height: 20px;
                  border-radius: 50%;
                  border: 1.5px solid ${cropColor};
                  overflow: hidden;
                  background: #0f172a;
                  display: flex;
                  align-items: center;
                  justify-content: center;
                ">
                  ${
                    cropImg
                      ? `<img src="${cropImg}" alt="${activePlan.cultura_nome || ""}" style="width: 100%; height: 100%; object-fit: cover; border-radius: 50%;" />`
                      : `<span style="color: ${cropColor}; font-weight: 800; font-size: 7px;">${(activePlan.cultura_nome || "").slice(0, 2).toUpperCase()}</span>`
                  }
                </div>
                <div title="Parceiro: ${partnerObj?.nome || activePlan.parceiro_nome || ""}" style="
                  width: 20px;
                  height: 20px;
                  border-radius: 50%;
                  border: 1.5px solid ${partnerColor};
                  overflow: hidden;
                  background: #ffffff;
                  display: flex;
                  align-items: center;
                  justify-content: center;
                ">
                  ${
                    partnerLogo
                      ? `<img src="${partnerLogo}" alt="${partnerObj?.nome || activePlan.parceiro_nome || ""}" style="width: 100%; height: 100%; object-fit: contain; padding: 1px;" />`
                      : `<span style="color: ${partnerColor}; font-weight: 800; font-size: 7px;">${(partnerObj?.nome || activePlan.parceiro_nome || "PA").slice(0, 2).toUpperCase()}</span>`
                  }
                </div>
              </div>
            `
            : `
              <div class="crop-area-badge active" style="
                position: relative;
                width: 22px;
                height: 22px;
                border-radius: 50%;
                border: 1.5px ${badgeBorderStyle} ${cropColor};
                background-color: #0f172a;
                box-shadow: 0 1px 4px rgba(0,0,0,0.5), 0 0 0 1px rgba(255,255,255,0.25);
                display: flex;
                align-items: center;
                justify-content: center;
                cursor: pointer;
                overflow: hidden;
              ">
                ${
                  cropImg
                    ? `<img src="${cropImg}" alt="${activePlan.cultura_nome || ""}" style="
                        width: 100%;
                        height: 100%;
                        object-fit: cover;
                        border-radius: 50%;
                      " />`
                    : `<span style="
                        color: ${cropColor};
                        font-weight: 800;
                        font-size: 8px;
                        line-height: 1;
                      ">${(activePlan.cultura_nome || "").slice(0, 2).toUpperCase()}</span>`
                }
              </div>
            `;
        } else {
          // colorMode === "parceiro"
          const borderCol = isOwn ? "#10B981" : partnerColor;
          badgeHtml = `
            <div class="partner-area-badge active" style="
              position: relative;
              width: 22px;
              height: 22px;
              border-radius: 50%;
              border: 1.5px ${badgeBorderStyle} ${borderCol};
              background-color: #0f172a;
              box-shadow: 0 1px 4px rgba(0,0,0,0.5), 0 0 0 1px rgba(255,255,255,0.25);
              display: flex;
              align-items: center;
              justify-content: center;
              cursor: pointer;
              overflow: hidden;
            ">
              ${
                partnerLogo
                  ? `<img src="${partnerLogo}" alt="${activePlan.parceiro_nome || ""}" style="
                      width: 100%;
                      height: 100%;
                      object-fit: contain;
                      background: #ffffff;
                      border-radius: 50%;
                    " />`
                  : `<span style="
                      color: ${borderCol};
                      font-weight: 800;
                      font-size: 8px;
                      line-height: 1;
                    ">${isOwn ? "PR" : (activePlan.parceiro_nome || "PA").slice(0, 2).toUpperCase()}</span>`
              }
            </div>
          `;
        }
      }

      const customIcon = L.divIcon({
        className: "custom-crop-map-icon-container",
        html: badgeHtml,
        iconSize: [iconWidth, iconHeight],
        iconAnchor: [Math.round(iconWidth / 2), Math.round(iconHeight / 2)],
      });

      const marker = L.marker([iconLat, iconLng], {
        icon: customIcon,
        zIndexOffset: 150,
      });

      marker.bindTooltip(buildTooltipHtml(props), {
        direction: "top",
        sticky: true,
        className: "custom-pivo-tooltip",
      });

      marker.on("click", (e) => {
        L.DomEvent.stopPropagation(e);
        setSelectedPivo(props);
        if (mapRef.current) {
          mapRef.current.setView([lat, lng], Math.max(mapRef.current.getZoom(), 14), {
            animate: true,
            duration: 0.7,
          });
        }
      });

      marker.addTo(cropMarkersLayerRef.current!);
    });
  }, [
    activeFeatures,
    plans,
    crops,
    partners,
    effectiveColorMode,
    isUniformMode,
    isFeatureMatch,
    getActivePlanForFeature,
    getPartnerForPlan,
    buildTooltipHtml,
    effectiveRefDate,
  ]);

  // Opções para o filtro de fazendas exibindo SOMENTE fazendas com planejamento
  const farmFilterOptions = useMemo(() => {
    return farmStats.map((f) => ({
      id: f.code,
      label: f.name,
      badge: `${f.count} talh${f.count > 1 ? "ões" : "ão"}`,
    }));
  }, [farmStats]);

  // Opções para o filtro de Culturas ativas na data de referência (considera todas as culturas simultâneas de cada pivô)
  const cropFilterOptions = useMemo(() => {
    const map = new Map<string, { label: string; count: number }>();
    activeFeatures.forEach((feat) => {
      const plansForFeat = getActivePlansForFeature(feat.properties);
      const seenInFeat = new Set<string>();
      for (const plan of plansForFeat) {
        const key = String(plan.cultura || plan.cultura_nome || "").toUpperCase();
        if (!key || seenInFeat.has(key)) continue;
        seenInFeat.add(key);
        const label = plan.cultura_nome || "Cultura";
        const item = map.get(key) || { label, count: 0 };
        item.count += 1;
        map.set(key, item);
      }
    });

    return Array.from(map.entries())
      .sort((a, b) => a[1].label.localeCompare(b[1].label, "pt-BR"))
      .map(([key, item]) => ({
        id: key,
        label: item.label,
        badge: `${item.count} talh${item.count > 1 ? "ões" : "ão"}`,
      }));
  }, [activeFeatures, getActivePlansForFeature]);

  // Opções para o filtro de Parceiros ativos na data de referência (considera todos os planos simultâneos de cada pivô)
  const partnerFilterOptions = useMemo(() => {
    const map = new Map<string, { label: string; count: number }>();
    let ownCount = 0;

    activeFeatures.forEach((feat) => {
      const plansForFeat = getActivePlansForFeature(feat.properties);
      const seenPartnersInFeat = new Set<string>();
      let hasOwnInFeat = false;

      for (const plan of plansForFeat) {
        if (plan.parceiro_nome || plan.parceiro || plan.parceiro_id) {
          const partnerObj = getPartnerForPlan(plan);
          const key = (partnerObj?.nome || plan.parceiro_nome || "").toUpperCase();
          if (!key || seenPartnersInFeat.has(key)) continue;
          seenPartnersInFeat.add(key);
          const label = partnerObj?.nome || plan.parceiro_nome || "Parceiro";
          const item = map.get(key) || { label, count: 0 };
          item.count += 1;
          map.set(key, item);
        } else {
          hasOwnInFeat = true;
        }
      }

      if (hasOwnInFeat) {
        ownCount += 1;
      }
    });

    const list = Array.from(map.entries())
      .sort((a, b) => a[1].label.localeCompare(b[1].label, "pt-BR"))
      .map(([key, item]) => ({
        id: key,
        label: item.label,
        badge: `${item.count} talh${item.count > 1 ? "ões" : "ão"}`,
      }));

    if (ownCount > 0) {
      list.push({
        id: "__PROPRIO__",
        label: "Produção Própria (Sem Parceiro)",
        badge: `${ownCount} talh${ownCount > 1 ? "ões" : "ão"}`,
      });
    }

    return list;
  }, [activeFeatures, getActivePlansForFeature, getPartnerForPlan]);

  const matchedPivosCount = useMemo(() => {
    return activeFeatures.filter((f) => isFeatureMatch(f.properties)).length;
  }, [activeFeatures, isFeatureMatch]);

  // Seleciona fazendas e ajusta o enquadramento do mapa
  const handleSelectFarms = (newSelected: string[]) => {
    setSelectedFarms(newSelected);
    if (!mapRef.current) return;

    if (newSelected.length === 0) {
      mapRef.current.fitBounds(allBounds, {
        padding: [35, 35],
        animate: true,
        duration: 1.2,
      });
      return;
    }

    const filtered = activeFeatures.filter((f) => newSelected.includes(f.properties.fazenda_codigo));
    if (filtered.length > 0) {
      let minLat = 90;
      let maxLat = -90;
      let minLng = 180;
      let maxLng = -180;
      filtered.forEach((f) => {
        const [lat, lng] = f.properties.center;
        if (lat < minLat) minLat = lat;
        if (lat > maxLat) maxLat = lat;
        if (lng < minLng) minLng = lng;
        if (lng > maxLng) maxLng = lng;
      });
      const latPadding = Math.max((maxLat - minLat) * 0.12, 0.015);
      const lngPadding = Math.max((maxLng - minLng) * 0.12, 0.015);
      mapRef.current.fitBounds(
        [
          [minLat - latPadding, minLng - lngPadding],
          [maxLat + latPadding, maxLng + lngPadding],
        ],
        {
          padding: [35, 35],
          animate: true,
          duration: 1.2,
        }
      );
    }
  };

  // Busca rápida por pivô
  const handleSearchPivo = (query: string) => {
    setSearchTerm(query);
    const trimmed = query.trim().toUpperCase();
    if (!trimmed) return;

    const found = activeFeatures.find((f) => {
      const code = f.properties.pivo_talhao.toUpperCase();
      const fisico = f.properties.pivo_fisico.toUpperCase();
      return code === trimmed || fisico === trimmed || code.includes(trimmed);
    });

    if (found) {
      setSelectedPivo(found.properties);
      if (mapRef.current) {
        mapRef.current.flyTo(found.properties.center, 15, {
          duration: 1,
        });
      }
    }
  };

  // Zoom no pivô selecionado
  const handleCenterOnPivo = (pivo: PivoFeatureProperties) => {
    if (!mapRef.current) return;
    mapRef.current.flyTo(pivo.center, 16, {
      duration: 1,
    });
  };

  // Grupos hierárquicos (Talhão Físico -> Divisões) baseados estritamente nas features visíveis no Mapa
  const hierarchicalFieldGroups = useMemo<HierarchicalFieldGroup[]>(() => {
    const showFarmSubtitle = selectedFarms.length !== 1;
    const groupMap = new Map<string, HierarchicalFieldGroup>();

    const relevantFeatures =
      selectedFarms.length > 0
        ? activeFeatures.filter((f) => selectedFarms.includes(f.properties.fazenda_codigo))
        : activeFeatures;

    for (const feat of relevantFeatures) {
      const props = feat.properties;
      const pfCode = (props.pivo_fisico || props.pivo_talhao || "").trim().toUpperCase();
      const talhaoCode = (props.pivo_talhao || "").trim().toUpperCase();
      const groupKey = `${props.fazenda_codigo}::${pfCode}`;
      const featKey = `feat::${props.id_talhao || `${props.fazenda_codigo}::${props.pivo_talhao}`}`;

      if (!groupMap.has(groupKey)) {
        groupMap.set(groupKey, {
          id: groupKey,
          label: pfCode,
          subtitle: showFarmSubtitle ? props.fazenda_nome : undefined,
          children: [],
        });
      }
      const group = groupMap.get(groupKey)!;

      const activePlans = getActivePlansForFeature(props);
      const divisionCodes = new Map<string, number>();
      for (const p of activePlans) {
        const divCode = (p.pivo_talhao_codigo || "").trim().toUpperCase();
        if (divCode && divCode !== pfCode) {
          divisionCodes.set(divCode, (divisionCodes.get(divCode) || 0) + Number(p.area_planejada_ha || 0));
        }
      }

      if (viewMode === "fisico") {
        // No modo Talhão Físico, cada feature já é o pivô físico consolidado
        group.selfId = featKey;
        if (!group.badge && props.area_ha > 0) {
          group.badge = `${Number(props.area_ha).toFixed(0)} ha`;
        }
      } else if (talhaoCode !== pfCode) {
        // Feature própria de uma subdivisão com KML
        if (!group.children.some((c) => c.id === featKey)) {
          group.children.push({
            id: featKey,
            label: talhaoCode,
            badge: props.area_ha > 0 ? `${Number(props.area_ha).toFixed(1)} ha` : undefined,
          });
        }
      } else if (divisionCodes.size > 0) {
        // Pivô físico com divisões ativas herdando o KML dele
        for (const [divCode, areaSum] of divisionCodes.entries()) {
          const divKey = `div::${props.fazenda_codigo}::${divCode}`;
          if (!group.children.some((c) => c.id === divKey)) {
            group.children.push({
              id: divKey,
              label: divCode,
              badge: areaSum > 0 ? `${areaSum.toFixed(1)} ha` : undefined,
            });
          }
        }
      } else {
        // Pivô físico sem divisões (ou sem planejamento no momento)
        group.selfId = featKey;
        if (!group.badge && props.area_ha > 0) {
          group.badge = `${Number(props.area_ha).toFixed(0)} ha`;
        }
      }
    }

    return Array.from(groupMap.values())
      .map((g) => ({
        ...g,
        children: g.children.sort((a, b) =>
          a.label.localeCompare(b.label, "pt-BR", { numeric: true, sensitivity: "base" })
        ),
        badge: g.children.length > 0 ? `${g.children.length} div.` : g.badge,
      }))
      .sort((a, b) => {
        const cmp = a.label.localeCompare(b.label, "pt-BR", { numeric: true, sensitivity: "base" });
        if (cmp !== 0) return cmp;
        return (a.subtitle || "").localeCompare(b.subtitle || "", "pt-BR");
      });
  }, [activeFeatures, selectedFarms, getActivePlansForFeature, viewMode]);

  // Reseta para visão geral
  const handleResetView = () => {
    setSelectedFarms([]);
    setSelectedFields([]);
    setSelectedCrops([]);
    setSelectedPartners([]);
    setSelectedPivo(null);
    setSearchTerm("");
    if (mapRef.current) {
      mapRef.current.fitBounds(allBounds, {
        padding: [35, 35],
        animate: true,
        duration: 1,
      });
    }
  };

  return (
    <div className="w-full space-y-4">
      {/* Card Principal do Mapa */}
      <div
        className={
          isFullscreen
            ? "fixed inset-0 !m-0 h-dvh w-screen z-[48] bg-card flex flex-col overflow-hidden shadow-2xl"
            : "rounded-2xl border border-border bg-card shadow-sm overflow-hidden transition-all duration-300"
        }
      >
        {/* Cabeçalho do Mapa com Controles Organizados em 2 Linhas Responsivas */}
        <div className="p-4 sm:p-5 border-b border-border bg-card/60 backdrop-blur-sm shrink-0 space-y-3">
          {/* Linha 1: Identidade do Mapa + Ações Rápidas (Visão Geral e Tela Cheia) */}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            {/* Título e Subtítulo */}
            <div className="flex items-start gap-3 min-w-0 flex-1">
              <div className="grid size-10 shrink-0 place-items-center rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400">
                <Compass className="size-5" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-base sm:text-lg font-bold tracking-tight text-foreground">
                    Mapa Territorial dos Talhões
                  </h2>
                  <Badge
                    variant="outline"
                    className="text-xs font-semibold bg-primary/5 text-primary border-primary/20 whitespace-nowrap"
                  >
                    {totalPivosCount}{" "}
                    {isUniformMode
                      ? totalPivosCount === 1
                        ? "Talhão / Divisão"
                        : "Talhões / Divisões"
                      : totalPivosCount === 1
                      ? "Talhão Ativo"
                      : "Talhões Ativos"}
                  </Badge>
                  <Badge
                    variant="outline"
                    className="text-xs font-semibold bg-emerald-500/10 text-emerald-600 border-emerald-500/20 whitespace-nowrap"
                  >
                    {totalAreaHa.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ha
                  </Badge>
                </div>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {isUniformMode
                    ? "Exibindo a marcação territorial uniforme dos talhões e suas divisões vigentes na data selecionada (mesma cor)."
                    : "Exibindo exclusivamente os talhões e culturas em cultivo no momento selecionado. Ciclos futuros não plantados ficam ocultos até sua época."}
                </p>
              </div>
            </div>

            {/* Ações Rápidas Fixas à Direita */}
            <div className="flex items-center gap-2 shrink-0 self-start sm:self-center">
              <Button
                variant="outline"
                size="sm"
                onClick={handleResetView}
                className="h-8 px-2.5 text-xs gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                title="Enquadrar todos os talhões vinculados e limpar filtros"
              >
                <Crosshair className="size-3.5 text-primary shrink-0" />
                <span>Visão Geral</span>
              </Button>

              <Button
                variant="outline"
                size="sm"
                onClick={() => setIsFullscreen((prev) => !prev)}
                className="h-8 px-2.5 text-xs gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                title={isFullscreen ? "Sair da tela cheia (Esc)" : "Expandir Mapa em tela cheia"}
              >
                {isFullscreen ? (
                  <>
                    <Minimize2 className="size-3.5 text-primary shrink-0" />
                    <span>Sair (Esc)</span>
                  </>
                ) : (
                  <>
                    <Maximize2 className="size-3.5 text-primary shrink-0" />
                    <span>Tela Cheia</span>
                  </>
                )}
              </Button>
            </div>
          </div>

          {/* Linha 2: Controles de Visualização/Estilo à Esquerda + Busca de Talhão à Direita */}
          <div className="pt-3 border-t border-border/60 flex flex-col gap-2.5 md:flex-row md:items-center md:justify-between">
            <div className="flex flex-wrap items-center gap-2">
              {/* Alternador de Visualização: Talhão Lógico vs Talhão Físico (visível fora do Cockpit ou em Tela Cheia) */}
              {(!hideFilters || isFullscreen) && (
                <div className="inline-flex items-center rounded-lg border border-border bg-muted/40 p-0.5 shadow-2xs shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setViewMode("logico");
                      setSelectedFields([]);
                    }}
                    className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                      effectiveViewMode === "logico"
                        ? "bg-card text-foreground shadow-xs"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                    title="Exibir polígonos das subdivisões (talhões lógicos) quando disponíveis"
                  >
                    Talhão Lógico
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setViewMode("fisico");
                      setSelectedFields([]);
                    }}
                    className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                      effectiveViewMode === "fisico"
                        ? "bg-card text-foreground shadow-xs"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                    title="Consolidar a visualização pelos polígonos dos talhões físicos"
                  >
                    Talhão Físico
                  </button>
                </div>
              )}

              {/* Alternador de Modo de Cores / Marcação Uniforme dos Talhões */}
              {!hideFilters || isFullscreen ? (
                <div className="inline-flex items-center rounded-lg border border-border bg-muted/40 p-0.5 shadow-2xs shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setColorMode("cultura");
                      setMapRenderStyle("planejamento");
                    }}
                    className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                      !isUniformMode && effectiveColorMode === "cultura"
                        ? "bg-card text-foreground shadow-xs"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                    title="Visualizar cores do mapa por cultura agrícola"
                  >
                    <Sprout className="size-3.5 text-emerald-500 shrink-0" />
                    <span>Cultura</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setColorMode("parceiro");
                      setMapRenderStyle("planejamento");
                    }}
                    className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                      !isUniformMode && effectiveColorMode === "parceiro"
                        ? "bg-card text-foreground shadow-xs"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                    title="Visualizar cores do mapa por parceiro comercial"
                  >
                    <Handshake className="size-3.5 text-blue-500 shrink-0" />
                    <span>Parceiro</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setMapRenderStyle("marcacao")}
                    className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                      isUniformMode
                        ? "bg-card text-foreground shadow-xs"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                    title="Exibir apenas a marcação dos talhões e suas divisões com a mesma cor uniforme"
                  >
                    <Layers className="size-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    <span>Marcação / Divisões</span>
                  </button>
                </div>
              ) : (
                <div className="inline-flex items-center rounded-lg border border-border bg-muted/40 p-0.5 shadow-2xs shrink-0">
                  <button
                    type="button"
                    onClick={() => setMapRenderStyle("planejamento")}
                    className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                      !isUniformMode
                        ? "bg-card text-foreground shadow-xs"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                    title="Colorir os talhões conforme a cultura ou parceiro selecionado no Cockpit"
                  >
                    {effectiveColorMode === "parceiro" ? (
                      <Handshake className="size-3.5 text-blue-500 shrink-0" />
                    ) : (
                      <Sprout className="size-3.5 text-emerald-500 shrink-0" />
                    )}
                    <span>Cultura / Parceiro</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setMapRenderStyle("marcacao")}
                    className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                      isUniformMode
                        ? "bg-card text-foreground shadow-xs"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                    title="Exibir apenas a marcação dos talhões e suas divisões com a mesma cor uniforme"
                  >
                    <Layers className="size-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    <span>Marcação / Divisões</span>
                  </button>
                </div>
              )}
            </div>

            {/* Busca de Talhão / Pivô */}
            <div className="relative w-full md:w-64 lg:w-72 shrink-0">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground" />
              <Input
                type="text"
                placeholder="Buscar talhão (ex: P1A, PIVO 1)..."
                value={searchTerm}
                onChange={(e) => handleSearchPivo(e.target.value)}
                className="h-8 pl-8 pr-7 text-xs bg-background w-full"
              />
              {searchTerm && (
                <button
                  type="button"
                  onClick={() => setSearchTerm("")}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
                  title="Limpar busca"
                >
                  <X className="size-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Linha de Filtros: exibida fora do Cockpit unificado ou quando o Mapa estiver em Tela Cheia */}
          {(!hideFilters || isFullscreen) && (
          <>
          <div className="mt-4 pt-3 border-t border-border/60 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-center">
            <div>
              <SearchableFilterSelect
                label="Fazendas"
                allLabel={showUnplanned ? "Todas as Fazendas" : "Todas as Fazendas com Planejamento"}
                searchPlaceholder="Pesquisar fazenda por nome..."
                icon={<Building2 className="size-3.5 text-muted-foreground" />}
                options={farmFilterOptions}
                selectedIds={selectedFarms}
                onChange={handleSelectFarms}
              />
            </div>

            <div>
              <HierarchicalFieldFilterSelect
                allLabel="Todos os Talhões"
                searchPlaceholder="Pesquisar talhão físico ou divisão..."
                groups={hierarchicalFieldGroups}
                selectedIds={selectedFields}
                onChange={setSelectedFields}
              />
            </div>

            <div>
              <IrrigationFilterSelect
                selectedKeys={selectedIrrigations}
                onChange={setSelectedIrrigations}
              />
            </div>

            <div>
              <SearchableFilterSelect
                label="Culturas"
                allLabel="Todas as Culturas no Momento"
                searchPlaceholder="Pesquisar cultura..."
                icon={<Sprout className="size-3.5 text-muted-foreground" />}
                options={cropFilterOptions}
                selectedIds={selectedCrops}
                onChange={setSelectedCrops}
              />
            </div>

            <div>
              <SearchableFilterSelect
                label="Parceiros"
                allLabel="Todos os Parceiros no Momento"
                searchPlaceholder="Pesquisar parceiro..."
                icon={<Handshake className="size-3.5 text-muted-foreground" />}
                options={partnerFilterOptions}
                selectedIds={selectedPartners}
                onChange={setSelectedPartners}
              />
            </div>

            <div>
              <button
                type="button"
                onClick={() => setShowUnplanned((prev) => !prev)}
                className={`flex h-9 w-full items-center justify-between gap-2 rounded-md border px-3 text-xs font-medium transition-colors cursor-pointer ${
                  showUnplanned
                    ? "border-primary/60 bg-primary/10 text-primary shadow-2xs"
                    : "border-input bg-background text-muted-foreground hover:bg-muted/50 hover:text-foreground"
                }`}
                title="Exibir também talhões sem planejamento na data visualizada"
              >
                <span className="flex items-center gap-1.5 truncate">
                  {showUnplanned ? <Eye className="size-3.5 shrink-0" /> : <EyeOff className="size-3.5 shrink-0" />}
                  <span className="truncate">Mostrar sem planejamento</span>
                </span>
                <span
                  className={`inline-flex h-4 w-7 shrink-0 items-center rounded-full p-0.5 transition-colors ${
                    showUnplanned ? "bg-primary justify-end" : "bg-muted-foreground/30 justify-start"
                  }`}
                >
                  <span className="size-3 rounded-full bg-white shadow-xs" />
                </span>
              </button>
            </div>
          </div>

          {(selectedFarms.length > 0 || selectedFields.length > 0 || selectedIrrigations.length > 0 || selectedCrops.length > 0 || selectedPartners.length > 0) && (
            <div className="mt-2 flex items-center justify-between text-xs text-muted-foreground">
              <span>
                Exibindo <strong>{matchedPivosCount}</strong> de <strong>{totalPivosCount}</strong> talhões ativos na data
              </span>
              <button
                type="button"
                onClick={() => {
                  setSelectedFarms([]);
                  setSelectedFields([]);
                  setSelectedIrrigations([]);
                  setSelectedCrops([]);
                  setSelectedPartners([]);
                }}
                className="text-[11px] font-semibold text-primary hover:underline cursor-pointer flex items-center gap-1"
              >
                <X className="size-3" />
                Limpar filtros
              </button>
            </div>
          )}
          </>
          )}
        </div>

        {/* Área do Mapa Leaflet (o tamanho varia no wrapper pai; o div do Leaflet mantém className estático) */}
        <div
          className={
            isFullscreen
              ? "relative z-0 isolate w-full flex-1 min-h-0"
              : "relative z-0 isolate w-full h-[540px] lg:h-[600px] 2xl:h-[680px]"
          }
          style={isFullscreen ? undefined : { minHeight: "440px" }}
        >
          <div
            ref={containerRef}
            className="w-full h-full bg-muted/20"
          />

          {/* Overlay de carregamento */}
          {loadingPlans && (
            <div className="absolute top-4 left-4 z-[500] flex items-center gap-2 bg-card/90 backdrop-blur-xs px-3 py-1.5 rounded-lg border border-border shadow-xs text-xs text-muted-foreground">
              <div className="size-3 animate-spin rounded-full border-2 border-primary border-t-transparent" />
              <span>Carregando talhões vinculados...</span>
            </div>
          )}

          {/* Overlay quando nenhum pivô tiver planejamento/KML vinculado */}
          {activeFeatures.length === 0 && !loadingPlans && (
            <div className="absolute inset-0 z-[500] flex flex-col items-center justify-center bg-background/80 backdrop-blur-xs p-6 text-center">
              <Compass className="size-12 text-muted-foreground/50 mb-3" />
              <h3 className="text-base font-semibold text-foreground">
                Nenhum talhão com planejamento ativo encontrado
              </h3>
              <p className="text-xs text-muted-foreground max-w-md mt-1 mb-4">
                Cadastre planejamentos agrícolas nos talhões ou selecione outra data na Viagem no Tempo para visualizar os perímetros no mapa.
              </p>
              <Button asChild size="sm">
                <Link to="/planejamento">
                  <Layers className="size-3.5 mr-1.5" />
                  Ir para Planejamento de Culturas
                </Link>
              </Button>
            </div>
          )}

          {/* Card Flutuante Compacto de Detalhes do Pivô Selecionado */}
          {selectedPivo && (
            <div className="absolute top-3 right-3 z-[1000] w-[290px] max-w-[calc(100vw-24px)] max-h-[calc(100%-24px)] flex flex-col rounded-xl border border-border bg-card/95 backdrop-blur-md p-3 shadow-xl animate-in fade-in slide-in-from-top-2 duration-200">
              {/* Header Enxuto */}
              <div className="flex items-start justify-between gap-2 border-b border-border/70 pb-2.5 shrink-0">
                <div className="flex items-center gap-2 min-w-0">
                  <div
                    className="px-2 h-8 rounded-lg grid place-items-center font-bold text-[11px] text-white shadow-xs shrink-0"
                    style={{
                      backgroundColor: pivoColorForSelected,
                    }}
                  >
                    {selectedPivo.pivo_talhao}
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-sm font-bold text-foreground leading-tight truncate">
                      {selectedPivo.pivo_talhao} · {selectedPivo.area_ha.toFixed(2)} ha
                    </h3>
                    <p className="text-[11px] text-muted-foreground truncate">
                      {FARM_CONFIG[selectedPivo.fazenda_codigo]?.name || selectedPivo.fazenda_nome}
                    </p>
                    {(() => {
                      const mPt = selectedPivo.id_talhao
                        ? pivotsTalhao.find((pt) => String(pt.id) === String(selectedPivo.id_talhao))
                        : undefined;
                      const mFl =
                        (selectedPivo.id_talhao
                          ? fields.find((f) => String(f.id) === String(selectedPivo.id_talhao))
                          : undefined) ||
                        (mPt?.pivo_fisico
                          ? fields.find((f) => String(f.id) === String(mPt.pivo_fisico))
                          : undefined);
                      const cond = mPt?.condicao_irrigacao || mFl?.condicao_irrigacao || "";
                      const tipo = mPt?.condicao_irrigacao ? mPt.tipo_irrigacao || "" : mFl?.tipo_irrigacao || "";
                      if (cond === "IRRIGADO") {
                        return (
                          <span className="mt-0.5 inline-flex items-center gap-1 rounded px-1.5 py-0 text-[10px] font-semibold bg-sky-500/10 text-sky-700 dark:text-sky-300 border border-sky-500/25">
                            Irrigado{tipo === "PIVO" ? " · Pivô" : tipo === "GOTEJAMENTO" ? " · Gotejamento" : ""}
                          </span>
                        );
                      }
                      if (cond === "SEQUEIRO") {
                        return (
                          <span className="mt-0.5 inline-flex items-center gap-1 rounded px-1.5 py-0 text-[10px] font-semibold bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/25">
                            Sequeiro
                          </span>
                        );
                      }
                      return null;
                    })()}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedPivo(null)}
                  className="rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground transition-colors cursor-pointer shrink-0"
                  title="Fechar"
                >
                  <X className="size-4" />
                </button>
              </div>

              {/* Lista Compacta de Culturas (com rolagem interna se houver muitas) */}
              <div className="pt-2.5 overflow-y-auto space-y-1.5 pr-0.5">
              {activePlansForSelectedPivo.length > 0 ? (
                <div className="space-y-1.5">
                  {activePlansForSelectedPivo.length > 1 && (
                    <div className="flex items-center justify-between px-2 py-1 rounded-md bg-sky-500/12 border border-sky-500/25 text-[11px] font-bold text-sky-700 dark:text-sky-300">
                      <span className="flex items-center gap-1">
                        <Sprout className="size-3 text-sky-600 dark:text-sky-400" />
                        Cultivo Simultâneo
                      </span>
                      <span>{activePlansForSelectedPivo.length} culturas</span>
                    </div>
                  )}

                  {activePlansForSelectedPivo.map((planItem, planIdx) => {
                    const activeCrop = crops.find(
                      (c) =>
                        c.id === planItem.cultura ||
                        c.descricao?.toUpperCase() === planItem.cultura_nome?.toUpperCase()
                    );
                    const activeCropColor =
                      planItem.cultura_cor || activeCrop?.cor || pivoColorForSelected;
                    const activeCropImg = planItem.cultura_imagem || activeCrop?.imagem;
                    const isLight = isLightColor(activeCropColor);
                    const contrastTextColor = isLight ? "#0f172a" : activeCropColor;

                    return (
                      <div
                        key={planItem.id || planIdx}
                        className="rounded-lg border px-2.5 py-2 text-xs space-y-1 shadow-2xs"
                        style={{
                          backgroundColor: isLight ? "#f8fafc" : `${activeCropColor}10`,
                          borderColor: isLight ? "#cbd5e1" : `${activeCropColor}35`,
                        }}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 font-bold min-w-0">
                            {activeCropImg ? (
                              <img
                                src={activeCropImg}
                                alt=""
                                className="size-4 rounded object-cover shrink-0 border"
                                style={{ borderColor: isLight ? "#94a3b8" : activeCropColor }}
                              />
                            ) : (
                              <span
                                className="size-2.5 rounded-full border border-black/20 shrink-0"
                                style={{ backgroundColor: activeCropColor }}
                              />
                            )}
                            <span className="truncate text-[11.5px]" style={{ color: contrastTextColor }}>
                              {planItem.cultura_nome}
                            </span>
                          </div>
                          {planItem.area_planejada_ha && (
                            <span className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400 shrink-0">
                              {Number(planItem.area_planejada_ha).toFixed(2)} ha
                            </span>
                          )}
                        </div>

                        <div className="flex items-center justify-between text-[10.5px] text-muted-foreground gap-2">
                          <span className="truncate">
                            {new Date(planItem.data_plantio + "T00:00:00").toLocaleDateString("pt-BR")} →{" "}
                            {new Date(planItem.data_colheita_prevista + "T00:00:00").toLocaleDateString("pt-BR")}
                          </span>
                          <span className="shrink-0 font-medium text-foreground/80">
                            {planItem.safra_nome}
                          </span>
                        </div>

                        {(planItem.variedade_descricao || planItem.parceiro_nome || planItem.parceiro) && (() => {
                          const pObj = getPartnerForPlan(planItem);
                          const pLogo = planItem.parceiro_logo || pObj?.logo;
                          const pNome = pObj?.nome || planItem.parceiro_nome || "";
                          return (
                            <div className="flex items-center justify-between gap-2 text-[10px] text-muted-foreground pt-0.5">
                              <span className="truncate">
                                {planItem.variedade_descricao || ""}
                              </span>
                              {pNome && (
                                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-background/90 border border-border/70 text-[10px] font-semibold text-foreground shrink-0">
                                  {pLogo ? (
                                    <img
                                      src={pLogo}
                                      alt={pNome}
                                      className="size-3.5 rounded-sm object-contain bg-white shrink-0"
                                    />
                                  ) : (
                                    <Handshake className="size-3 text-blue-500 shrink-0" />
                                  )}
                                  <span>{pNome}</span>
                                </span>
                              )}
                            </div>
                          );
                        })()}
                      </div>
                    );
                  })}
                </div>
              ) : upcomingPlanForSelectedPivo ? (
                <div className="mt-2 rounded-lg border border-slate-700/60 bg-slate-800/40 p-2.5 text-xs space-y-2 shadow-xs">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5 font-bold text-slate-300">
                      <span className="size-2 rounded-full bg-slate-400" />
                      <span>Sem cultivo ativo em {effectiveRefDate.split("-").reverse().join("/")}</span>
                    </div>
                    <Badge variant="outline" className="text-[10px] bg-slate-700/40 text-slate-300 border-slate-600">
                      Janela Livre / Pousio
                    </Badge>
                  </div>

                  <div className="rounded-md border border-border/80 bg-background/60 p-2 space-y-1">
                    <div className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">
                      Próximo Plantio Programado:
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-foreground text-xs flex items-center gap-1">
                        <Sprout className="size-3.5 text-primary" />
                        {upcomingPlanForSelectedPivo.cultura_nome}
                      </span>
                      <Badge variant="secondary" className="text-[10px]">
                        {upcomingPlanForSelectedPivo.ciclo_descricao || "Planejado"}
                      </Badge>
                    </div>
                    <div className="text-[11px] text-muted-foreground flex items-center justify-between pt-0.5">
                      <span className="flex items-center gap-1">
                        <Calendar className="size-3 text-muted-foreground" /> Início Previsto:
                      </span>
                      <span className="font-semibold text-foreground">
                        {new Date(
                          upcomingPlanForSelectedPivo.data_plantio + "T00:00:00"
                        ).toLocaleDateString("pt-BR")}
                      </span>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="mt-2 rounded-lg border border-border/80 bg-muted/30 p-2 text-center text-[11px] text-muted-foreground">
                  Sem plano ativo neste talhão em {effectiveRefDate.split("-").reverse().join("/")}
                </div>
              )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
