import React, { useState, useEffect, useRef, useMemo } from "react";
import L from "leaflet";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Slider } from "@/components/ui/slider";
import { Card, CardContent } from "@/components/ui/card";
import {
  api,
  type CropPlan,
  type Field,
  type PivotTalhao,
  type Crop,
  type Variedade,
} from "@/services/api";
import { SearchableFilterSelect } from "@/components/common/SearchableFilterSelect";
import {
  slicePolygonWithLine,
  PART_COLORS,
} from "@/lib/polygon-splitter";
import {
  parseKmlString,
  calculatePolygonAreaHa,
} from "@/lib/kml-parser";
import { insertVertexAtNearestEdge } from "@/lib/polygon-edit";
import { useVertexBoxSelection } from "@/hooks/useVertexBoxSelection";
import { toast } from "sonner";
import {
  Scissors,
  Upload,
  CheckCircle2,
  Sprout,
  Check,
  Hand,
  Layers,
  Dna,
  Grid3x3,
  RotateCcw,
  Trash2,
  Sparkles,
  ArrowLeftRight,
} from "lucide-react";

export interface CulturePartItem {
  id: string;
  planId?: string | null | undefined;
  index: number;
  codigo: string;
  nome: string;
  area_ha: number;
  percentual: number;
  color: string;
  geojson_geometria: {
    type: "Polygon";
    coordinates: number[][][];
  };
  cultura_id?: string | undefined;
  cultura_nome?: string | undefined;
  variedade_id?: string | undefined;
  variedade_descricao?: string | undefined;
  pivo_talhao_id?: string | null | undefined;
}

export interface CultureShapeModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  plan?: CropPlan | null;
  talhaoFisico: Field | null;
  targetPivoTalhaoId?: string | undefined;
  siblingPlans?: CropPlan[] | undefined;
  fazendaNome?: string | undefined;
  safraNome?: string | undefined;
  cicloId?: string | null | undefined;
  cicloNome?: string | undefined;
  crops?: Crop[] | undefined;
  variedades?: Variedade[] | undefined;
  pivotsTalhao?: PivotTalhao[] | undefined;
  singleCultureOnly?: boolean | undefined;
  /** Modo exclusivo de Ajuste de Divisão a partir do cadastro de Talhões Físicos (sem duplicar existentes) */
  divisionOnlyMode?: boolean | undefined;
}

const EMPTY_PLANS: CropPlan[] = [];
const EMPTY_CROPS: Crop[] = [];
const EMPTY_VARIEDADES: Variedade[] = [];
const EMPTY_PIVOTS_TALHAO: PivotTalhao[] = [];

function formatDivisionCode(baseCode: string, suffix: string): string {
  const clean = (baseCode || "TALHAO").trim().toUpperCase();
  const m = clean.match(/^PIV[OÔ]\s*0*(\d+)$/i);
  if (m && m[1]) {
    return `P${Number(m[1])}${suffix}`;
  }
  const mp = clean.match(/^P0*(\d+)$/i);
  if (mp && mp[1]) {
    return `P${Number(mp[1])}${suffix}`;
  }
  return `${clean}${suffix}`;
}

export function CultureShapeModal({
  isOpen,
  onClose,
  onSuccess,
  plan,
  talhaoFisico,
  targetPivoTalhaoId,
  siblingPlans = EMPTY_PLANS,
  fazendaNome,
  safraNome,
  cicloId,
  cicloNome,
  crops = EMPTY_CROPS,
  variedades = EMPTY_VARIEDADES,
  pivotsTalhao = EMPTY_PIVOTS_TALHAO,
  singleCultureOnly = false,
  divisionOnlyMode = false,
}: CultureShapeModalProps) {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const geojsonLayersRef = useRef<L.LayerGroup | null>(null);
  const vertexMarkersGroupRef = useRef<L.LayerGroup | null>(null);
  const activePolyLayerRef = useRef<L.Polygon | null>(null);

  // Evita que fitBounds resete o zoom do usuário a cada clique/movimento
  const hasInitialFitRef = useRef(false);
  // Garante que a inicialização das partes rode apenas ao abrir o modal (nunca resetando ferramentas ativas)
  const initializedModalKeyRef = useRef<string | null>(null);

  // Estado que sinaliza que o mapa foi instanciado e está pronto
  const [mapReady, setMapReady] = useState(0);

  // Modos de divisão principais solicitados:
  // "radial": Pizza com slider de ângulo
  // "draw-cut": Traçar corte livre por arrasto
  // "custom": Personalizado / Vértices / KML
  const [splitMethod, setSplitMethod] = useState<"draw-cut" | "custom">("draw-cut");

  // Número de partes desejadas
  const [partsCount, setPartsCount] = useState<number>(1);

  // Vértices editáveis (arrastar pontos no mapa)
  const [isEditingVertices, setIsEditingVertices] = useState(false);

  // Índice da parte atualmente selecionada/focada
  const [selectedPartIndex, setSelectedPartIndex] = useState<number>(0);

  // Lista de partes com suas respectivas geometrias e culturas
  const [parts, setParts] = useState<CulturePartItem[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  // Data opcional de início de vigência para novas divisões / nova versão de shape
  const [vigenciaInicioDivisao, setVigenciaInicioDivisao] = useState<string>("");

  const partsRef = useRef(parts);
  partsRef.current = parts;

  const selectedPartIndexRef = useRef(selectedPartIndex);
  selectedPartIndexRef.current = selectedPartIndex;

  const isEditingRef = useRef(isEditingVertices);
  isEditingRef.current = isEditingVertices;

  const partCardRefs = useRef<Record<number, HTMLDivElement | null>>({});

  // Lista única de planejamentos do ciclo disponíveis para atribuir às partes cortadas
  const assignablePlans = useMemo<CropPlan[]>(() => {
    const list: CropPlan[] = [];
    if (plan) list.push(plan);
    for (const sp of siblingPlans) {
      if (!list.some((x) => x.id === sp.id)) {
        list.push(sp);
      }
    }
    return list;
  }, [plan, siblingPlans]);

  // Ao clicar em uma parte no mapa, rola suavemente o card correspondente no painel lateral
  useEffect(() => {
    const el = partCardRefs.current[selectedPartIndex];
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }, [selectedPartIndex]);

  // Atribui (ou troca automaticamente) um planejamento do ciclo à parte clicada
  const handleAssignPlanToPart = (partIndex: number, targetPlanId: string) => {
    setParts((prev) => {
      const next = prev.map((item) => ({ ...item }));
      const currentPart = next[partIndex];
      if (!currentPart) return prev;

      if (!targetPlanId) {
        currentPart.planId = null;
        currentPart.cultura_id = "";
        currentPart.cultura_nome = "";
        currentPart.variedade_id = "";
        currentPart.variedade_descricao = "";
        currentPart.pivo_talhao_id = null;
        return next;
      }

      // Se o planejamento escolhido já está em outra parte, faz troca (swap) dos dados mantendo as geometrias
      const otherIdx = next.findIndex((p, idx) => idx !== partIndex && p.planId === targetPlanId);
      if (otherIdx >= 0) {
        const otherPart = next[otherIdx]!;
        const fieldsToSwap: Array<keyof CulturePartItem> = [
          "planId",
          "codigo",
          "nome",
          "area_ha",
          "cultura_id",
          "cultura_nome",
          "variedade_id",
          "variedade_descricao",
          "pivo_talhao_id",
          "color",
        ];
        for (const k of fieldsToSwap) {
          const tmp = currentPart[k];
          (currentPart as any)[k] = otherPart[k];
          (otherPart as any)[k] = tmp;
        }
        return next;
      }

      const chosenPlan = assignablePlans.find((p) => p.id === targetPlanId);
      if (!chosenPlan) return prev;

      const ptObj = chosenPlan.pivo_talhao
        ? pivotsTalhao.find((pt) => pt.id === chosenPlan.pivo_talhao)
        : undefined;
      const cropObj = crops.find(
        (c) =>
          c.id === chosenPlan.cultura ||
          c.descricao?.toUpperCase() === chosenPlan.cultura_nome?.toUpperCase()
      );
      const varObj = variedades.find((v) => v.id === chosenPlan.variedade);
      const resolvedCode = (
        ptObj?.codigo ||
        chosenPlan.pivo_talhao_codigo ||
        chosenPlan.talhao_codigo ||
        currentPart.codigo ||
        ""
      )
        .trim()
        .toUpperCase();
      const resolvedArea = Number(chosenPlan.area_planejada_ha || ptObj?.area_ha || currentPart.area_ha || 0);

      currentPart.planId = chosenPlan.id;
      currentPart.pivo_talhao_id = chosenPlan.pivo_talhao || null;
      currentPart.codigo = resolvedCode;
      currentPart.nome = resolvedCode;
      currentPart.area_ha = resolvedArea;
      currentPart.cultura_id = chosenPlan.cultura || "";
      currentPart.cultura_nome = chosenPlan.cultura_nome || cropObj?.descricao || "";
      currentPart.variedade_id = chosenPlan.variedade || "";
      currentPart.variedade_descricao = chosenPlan.variedade_descricao || varObj?.descricao || "";
      if (cropObj?.cor) {
        currentPart.color = cropObj.cor;
      }
      return next;
    });
  };

  // Área física total do pivô garantida como número
  const physicalArea = useMemo<number>(() => {
    return Number(talhaoFisico?.area_ha) || 0;
  }, [talhaoFisico]);

  // Centróide seguro
  const centerCoords = useMemo<[number, number]>(() => {
    let lat = Number(talhaoFisico?.centroide_lat);
    let lon = Number(talhaoFisico?.centroide_lon);

    if (isNaN(lat) || isNaN(lon) || !lat || !lon) {
      if (talhaoFisico?.geojson_geometria?.coordinates?.[0]?.[0]) {
        const pt = talhaoFisico.geojson_geometria.coordinates[0][0];
        lon = Number(pt[0]);
        lat = Number(pt[1]);
      }
    }
    return [lat || -18.096, lon || -46.497];
  }, [talhaoFisico]);

  // Anel base seguro do talhão físico (garante coordenadas numéricas limpas)
  const basePhysicalRing = useMemo<[number, number][]>(() => {
    if (talhaoFisico?.geojson_geometria?.coordinates?.[0]) {
      const ring = talhaoFisico.geojson_geometria.coordinates[0];
      if (Array.isArray(ring) && ring.length >= 3) {
        return ring.map((pt) => [Number(pt[0]), Number(pt[1])]) as [number, number][];
      }
    }
    // Círculo virtual padrão caso não haja geometria KML cadastrada
    const [centerLat, centerLon] = centerCoords;
    const r = 0.004;
    const ring: [number, number][] = [];
    for (let i = 0; i <= 36; i++) {
      const rad = (i * 10 * Math.PI) / 180;
      ring.push([centerLon + r * Math.cos(rad), centerLat + r * Math.sin(rad)]);
    }
    return ring;
  }, [talhaoFisico, centerCoords]);

  // Lista consolidada de culturas vinculadas neste pivô e ciclo
  const linkedPlans = useMemo<CropPlan[]>(() => {
    if (singleCultureOnly) {
      return plan ? [plan] : [];
    }
    if (siblingPlans && siblingPlans.length > 0) {
      return siblingPlans;
    }
    if (!plan) return [];
    return [plan];
  }, [plan, siblingPlans, singleCultureOnly]);

  // Ciclo ativo amarrado a esta edição
  const activeCicloId = useMemo<string | null>(() => {
    return plan?.ciclo || linkedPlans[0]?.ciclo || cicloId || null;
  }, [plan, linkedPlans, cicloId]);

  // Verifica se um anel corresponde ao contorno físico integral do pivô
  const isRingEqualToPhysical = (ring?: number[][] | null): boolean => {
    if (!ring || ring.length !== basePhysicalRing.length) return false;
    for (let i = 0; i < ring.length; i++) {
      const p1 = ring[i];
      const p2 = basePhysicalRing[i];
      if (
        !p1 ||
        !p2 ||
        Math.abs(Number(p1[0]) - Number(p2[0])) > 1e-7 ||
        Math.abs(Number(p1[1]) - Number(p2[1])) > 1e-7
      ) {
        return false;
      }
    }
    return true;
  };

  // Inicializa a configuração de partes quando o modal abre
  useEffect(() => {
    if (!isOpen || !talhaoFisico) {
      initializedModalKeyRef.current = null;
      return;
    }

    const modalInitKey = `${talhaoFisico.id}|${plan?.id || ""}|${targetPivoTalhaoId || ""}|${divisionOnlyMode ? "div" : "plan"}`;
    if (initializedModalKeyRef.current === modalInitKey) {
      return;
    }
    initializedModalKeyRef.current = modalInitKey;

    hasInitialFitRef.current = false;
    setIsEditingVertices(false);

    const baseCode = talhaoFisico.codigo || "TALHAO";
    const suffixLetters = ["A", "B", "C", "D", "E", "F", "G", "H"];

    // Modo dedicado "Ajustar Divisão" a partir de Talhões Físicos:
    // carrega todas as divisões existentes do pivô físico (sem duplicar por ciclo)
    if (divisionOnlyMode) {
      const existingByCode = new Map<string, PivotTalhao>();
      for (const pt of pivotsTalhao) {
        if (String(pt.fazenda) !== String(talhaoFisico.fazenda)) continue;
        const belongsToPivot =
          (pt.pivo_fisico && String(pt.pivo_fisico) === String(talhaoFisico.id)) ||
          (pt.pivo_fisico_codigo &&
            pt.pivo_fisico_codigo.trim().toUpperCase() === baseCode.trim().toUpperCase());
        if (!belongsToPivot) continue;
        const codeUp = (pt.codigo || "").trim().toUpperCase();
        if (!codeUp || codeUp === baseCode.trim().toUpperCase()) continue;
        const prev = existingByCode.get(codeUp);
        const hasGeom = Boolean(
          pt.geojson_geometria?.coordinates?.[0] &&
            Array.isArray(pt.geojson_geometria.coordinates[0]) &&
            pt.geojson_geometria.coordinates[0].length >= 3
        );
        if (!prev || hasGeom) {
          existingByCode.set(codeUp, pt);
        }
      }

      const uniqueDivisions = Array.from(existingByCode.values()).sort((a, b) =>
        (a.codigo || "").localeCompare(b.codigo || "", "pt-BR", { numeric: true, sensitivity: "base" })
      );

      const withGeom = uniqueDivisions.filter(
        (pt) =>
          pt.geojson_geometria?.coordinates?.[0] &&
          Array.isArray(pt.geojson_geometria.coordinates[0]) &&
          pt.geojson_geometria.coordinates[0].length >= 3
      );

      if (withGeom.length >= 1) {
        setSplitMethod("custom");
        const loaded: CulturePartItem[] = withGeom.map((pt, idx) => {
          const areaVal = Number(pt.area_ha || pt.area_kml_ha || 0);
          return {
            id: `div-${pt.id}`,
            index: idx,
            codigo: pt.codigo.trim().toUpperCase(),
            nome: pt.codigo.trim().toUpperCase(),
            area_ha: areaVal,
            percentual: physicalArea > 0 ? Math.round((areaVal / physicalArea) * 100) : Math.round(100 / withGeom.length),
            color: PART_COLORS[idx % PART_COLORS.length] || "#10b981",
            geojson_geometria: pt.geojson_geometria as { type: "Polygon"; coordinates: number[][][] },
            pivo_talhao_id: pt.id,
          };
        });
        setParts(loaded);
        setPartsCount(loaded.length);
        setSelectedPartIndex(0);
        return;
      }

      // Se nenhuma divisão tem KML ainda, carrega todas as divisões cadastradas (ex: P11A e P11B)
      // com o contorno físico aguardando o corte no mapa (ou o pivô inteiro se ainda não houver divisões)
      setSplitMethod("draw-cut");
      if (uniqueDivisions.length >= 1) {
        const unsplitParts: CulturePartItem[] = uniqueDivisions.map((pt, idx) => {
          const areaVal = Number(pt.area_ha || pt.area_kml_ha || 0);
          return {
            id: `div-${pt.id}`,
            index: idx,
            codigo: pt.codigo.trim().toUpperCase(),
            nome: pt.codigo.trim().toUpperCase(),
            area_ha: areaVal,
            percentual:
              physicalArea > 0
                ? Math.round((areaVal / physicalArea) * 100)
                : Math.round(100 / uniqueDivisions.length),
            color: PART_COLORS[idx % PART_COLORS.length] || "#10b981",
            geojson_geometria: {
              type: "Polygon",
              coordinates: [basePhysicalRing],
            },
            pivo_talhao_id: pt.id,
          };
        });
        setParts(unsplitParts);
        setPartsCount(unsplitParts.length);
      } else {
        const defaultCode = baseCode.trim().toUpperCase();
        setParts([
          {
            id: `phys-${talhaoFisico.id}`,
            index: 0,
            codigo: defaultCode,
            nome: defaultCode,
            area_ha: Number(physicalArea || 0),
            percentual: 100,
            color: PART_COLORS[0] || "#10b981",
            geojson_geometria: {
              type: "Polygon",
              coordinates: [basePhysicalRing],
            },
            pivo_talhao_id: null,
          },
        ]);
        setPartsCount(1);
      }
      setSelectedPartIndex(0);
      return;
    }

    // 1. Busca todos os sub-talhões vinculados a este pivô físico E a este ciclo
    const allPivotSubTalhoes = pivotsTalhao.filter((pt) => {
      if (singleCultureOnly) {
        const targetId = plan?.pivo_talhao || targetPivoTalhaoId;
        return Boolean(targetId && pt.id === targetId);
      }
      if (activeCicloId && pt.ciclo && String(pt.ciclo) !== String(activeCicloId)) {
        return false;
      }
      if (activeCicloId && !pt.ciclo) {
        const linkedToThisCycle =
          linkedPlans.some((lp) => lp.pivo_talhao === pt.id) ||
          (targetPivoTalhaoId && pt.id === targetPivoTalhaoId);
        if (!linkedToThisCycle) return false;
      }
      return (
        (pt.pivo_fisico && String(pt.pivo_fisico) === String(talhaoFisico.id)) ||
        (pt.pivo_fisico_codigo && pt.pivo_fisico_codigo === talhaoFisico.codigo) ||
        linkedPlans.some((lp) => lp.pivo_talhao === pt.id) ||
        (targetPivoTalhaoId && pt.id === targetPivoTalhaoId)
      );
    });

    // Sub-talhões que já possuem geometria válida salva (exclui o pivô físico caso tenha sido salvo como residual)
    const subTalhoesWithGeom = allPivotSubTalhoes.filter(
      (pt) =>
        pt.codigo.trim().toUpperCase() !== baseCode.trim().toUpperCase() &&
        Boolean(
          pt.geojson_geometria?.coordinates?.[0] &&
          Array.isArray(pt.geojson_geometria.coordinates[0]) &&
          pt.geojson_geometria.coordinates[0].length >= 3
        )
    );

    // Caso 1: Se este pivô físico já possui 2 ou mais sub-talhões com geometria salvos neste ciclo
    if (subTalhoesWithGeom.length >= 2) {
      setSplitMethod("custom");

      const usedPlanIds = new Set<string>();
      const usedColors = new Set<string>();

      const loadedParts: CulturePartItem[] = subTalhoesWithGeom.map((pt, idx) => {
        // Encontra o plano agronômico associado a este sub-talhão
        let matchPlan = linkedPlans.find(
          (lp) => !usedPlanIds.has(lp.id) && lp.pivo_talhao === pt.id
        );
        if (!matchPlan) {
          matchPlan = linkedPlans.find(
            (lp) =>
              !usedPlanIds.has(lp.id) &&
              lp.pivo_talhao_codigo?.toUpperCase() === pt.codigo.toUpperCase()
          );
        }
        if (!matchPlan && plan && !usedPlanIds.has(plan.id) && plan.pivo_talhao === pt.id) {
          matchPlan = plan;
        }
        if (!matchPlan) {
          matchPlan = linkedPlans.find((lp) => !usedPlanIds.has(lp.id) && !lp.pivo_talhao);
        }

        if (matchPlan) {
          usedPlanIds.add(matchPlan.id);
        }

        let cropColor: string =
          matchPlan?.cultura_cor ||
          (matchPlan ? PART_COLORS[idx % PART_COLORS.length] || "#10b981" : "#64748b");
        if (usedColors.has(cropColor)) {
          cropColor = PART_COLORS[idx % PART_COLORS.length] || "#f59e0b";
        }
        usedColors.add(cropColor);

        const partArea = Number(
          pt.area_ha || matchPlan?.area_planejada_ha || physicalArea / subTalhoesWithGeom.length
        );

        return {
          id: matchPlan?.id || `part-${idx}`,
          planId: matchPlan?.id || null,
          index: idx,
          codigo: pt.codigo,
          nome: pt.nome || `Talhão ${pt.codigo}`,
          area_ha: partArea,
          percentual: physicalArea > 0 ? Math.round((partArea / physicalArea) * 100) : 50,
          color: cropColor,
          geojson_geometria: pt.geojson_geometria as any,
          cultura_id: matchPlan?.cultura || "",
          cultura_nome: matchPlan?.cultura_nome || (matchPlan ? "Cultura" : "(Sem Cultura / Talhão Sobrando)"),
          variedade_id: matchPlan?.variedade || "",
          variedade_descricao: matchPlan?.variedade_descricao || "",
          pivo_talhao_id: pt.id,
        };
      });

      // Se houver ainda outras culturas no mesmo ciclo que não estavam vinculadas aos sub-talhões existentes, adiciona-as também
      const remainingPlans = linkedPlans.filter((lp) => !usedPlanIds.has(lp.id));
      remainingPlans.forEach((lp) => {
        const idx = loadedParts.length;
        const sfx = suffixLetters[idx] || `${idx + 1}`;
        let cropColor = lp.cultura_cor || PART_COLORS[idx % PART_COLORS.length] || "#f59e0b";
        if (usedColors.has(cropColor)) {
          cropColor = PART_COLORS[idx % PART_COLORS.length] || "#3b82f6";
        }
        usedColors.add(cropColor);
        const partArea = Number(lp.area_planejada_ha) || Number((physicalArea / (loadedParts.length + 1)).toFixed(2));
        loadedParts.push({
          id: lp.id,
          planId: lp.id,
          index: idx,
          codigo: formatDivisionCode(baseCode, sfx),
          nome: `${talhaoFisico.nome || `Talhão ${baseCode}`} - Parte ${sfx}`,
          area_ha: partArea,
          percentual: physicalArea > 0 ? Math.round((partArea / physicalArea) * 100) : 50,
          color: cropColor,
          geojson_geometria: { type: "Polygon", coordinates: [basePhysicalRing] },
          cultura_id: lp.cultura || "",
          cultura_nome: lp.cultura_nome || "Cultura",
          variedade_id: lp.variedade || "",
          variedade_descricao: lp.variedade_descricao || "",
          pivo_talhao_id: lp.pivo_talhao || null,
        });
      });

      setPartsCount(loadedParts.length);
      setParts(loadedParts);

      // Define o foco exatamente na cultura que o usuário clicou para editar!
      let targetIndex = loadedParts.findIndex(
        (p) =>
          (targetPivoTalhaoId && p.pivo_talhao_id === targetPivoTalhaoId) ||
          (plan?.id && p.planId === plan.id) ||
          (plan?.pivo_talhao && p.pivo_talhao_id === plan.pivo_talhao)
      );
      if (targetIndex < 0) targetIndex = 0;
      setSelectedPartIndex(targetIndex);
      return;
    }

    // Caso 2: Há 2 ou mais culturas planejadas neste ciclo (ex: 2 Algodão com variedades diferentes)
    // que ainda cobrem o talhão físico sem subdivisão salva -> puxa TODAS as culturas do ciclo imediatamente
    // e referencia a área total do talhão físico (physicalArea) para separar entre elas!
    if (linkedPlans.length >= 2) {
      setSplitMethod("draw-cut");
      setPartsCount(linkedPlans.length);

      const sumDefined = linkedPlans.reduce((acc, lp) => acc + (Number(lp.area_planejada_ha) || 0), 0);
      const definedMatchesPhysical = physicalArea > 0 && Math.abs(sumDefined - physicalArea) <= 0.5;
      const evenShare = physicalArea > 0 ? Number((physicalArea / linkedPlans.length).toFixed(2)) : 50;
      const usedColors = new Set<string>();

      const loadedParts: CulturePartItem[] = linkedPlans.map((lp, idx) => {
        const sfx = suffixLetters[idx] || `${idx + 1}`;
        const ptMatch = lp.pivo_talhao
          ? allPivotSubTalhoes.find(
              (pt) =>
                pt.id === lp.pivo_talhao &&
                pt.codigo.trim().toUpperCase() !== baseCode.trim().toUpperCase()
            )
          : null;

        const hasCustomGeom = Boolean(
          ptMatch?.geojson_geometria?.coordinates?.[0] &&
            Array.isArray(ptMatch.geojson_geometria.coordinates[0]) &&
            ptMatch.geojson_geometria.coordinates[0].length >= 3
        );

        let cropColor = lp.cultura_cor || PART_COLORS[idx % PART_COLORS.length] || "#10b981";
        if (usedColors.has(cropColor)) {
          cropColor = PART_COLORS[idx % PART_COLORS.length] || "#f59e0b";
        }
        usedColors.add(cropColor);

        const partArea = definedMatchesPhysical
          ? Number(lp.area_planejada_ha)
          : idx === linkedPlans.length - 1 && physicalArea > 0
          ? Number((physicalArea - evenShare * (linkedPlans.length - 1)).toFixed(2))
          : evenShare;

        return {
          id: lp.id || `part-${idx}`,
          planId: lp.id || null,
          index: idx,
          codigo: ptMatch?.codigo || formatDivisionCode(baseCode, sfx),
          nome: ptMatch?.nome || `${talhaoFisico.nome || `Talhão ${baseCode}`} - Parte ${sfx}`,
          area_ha: partArea,
          percentual: physicalArea > 0 ? Math.round((partArea / physicalArea) * 100) : Math.round(100 / linkedPlans.length),
          color: cropColor,
          geojson_geometria: hasCustomGeom
            ? (ptMatch!.geojson_geometria as any)
            : { type: "Polygon", coordinates: [basePhysicalRing] },
          cultura_id: lp.cultura || "",
          cultura_nome: lp.cultura_nome || "Cultura",
          variedade_id: lp.variedade || "",
          variedade_descricao: lp.variedade_descricao || "",
          pivo_talhao_id: ptMatch?.id || null,
        };
      });

      setParts(loadedParts);
      let targetIndex = loadedParts.findIndex((p) => plan?.id && p.planId === plan.id);
      if (targetIndex < 0) targetIndex = 0;
      setSelectedPartIndex(targetIndex);
      return;
    }

    // Caso 3: Apenas 1 cultura (ou edição direta de talhão)
    // Usa sempre a área total do talhão físico (physicalArea) quando o polígono for o contorno físico original
    const currentPlan = plan || linkedPlans[0];
    let ptMatch = targetPivoTalhaoId
      ? allPivotSubTalhoes.find((pt) => pt.id === targetPivoTalhaoId)
      : currentPlan?.pivo_talhao
      ? allPivotSubTalhoes.find((pt) => pt.id === currentPlan.pivo_talhao)
      : null;

    const hasCustomGeometry = Boolean(
      ptMatch?.geojson_geometria?.coordinates?.[0] &&
      Array.isArray(ptMatch.geojson_geometria.coordinates[0]) &&
      ptMatch.geojson_geometria.coordinates[0].length >= 3
    );

    const cropColor = currentPlan?.cultura_cor || "#10b981";
    const initialArea = hasCustomGeometry
      ? Number(ptMatch?.area_ha) || Number(currentPlan?.area_planejada_ha) || physicalArea
      : physicalArea > 0
      ? physicalArea
      : Number(currentPlan?.area_planejada_ha) || 0;

    setSplitMethod("custom");
    setPartsCount(1);

    if (hasCustomGeometry && ptMatch?.geojson_geometria) {
      setParts([
        {
          id: currentPlan?.id || "part-0",
          planId: currentPlan?.id || null,
          index: 0,
          codigo: ptMatch.codigo || baseCode,
          nome: ptMatch.nome || `Talhão ${baseCode}`,
          area_ha: initialArea,
          percentual: physicalArea > 0 ? Math.round((initialArea / physicalArea) * 100) : 100,
          color: cropColor,
          geojson_geometria: ptMatch.geojson_geometria as any,
          cultura_id: currentPlan?.cultura || "",
          cultura_nome: currentPlan?.cultura_nome || (currentPlan ? "Cultura" : "(Sem Cultura / Talhão Sobrando)"),
          variedade_id: currentPlan?.variedade || "",
          variedade_descricao: currentPlan?.variedade_descricao || "",
          pivo_talhao_id: ptMatch.id,
        },
      ]);
    } else {
      setParts([
        {
          id: currentPlan?.id || "part-0",
          planId: currentPlan?.id || null,
          index: 0,
          codigo: baseCode,
          nome: talhaoFisico.nome || `Talhão ${baseCode}`,
          area_ha: initialArea,
          percentual: 100,
          color: cropColor,
          geojson_geometria: { type: "Polygon", coordinates: [basePhysicalRing] },
          cultura_id: currentPlan?.cultura || "",
          cultura_nome: currentPlan?.cultura_nome || (currentPlan ? "Cultura" : "(Sem Cultura / Talhão Sobrando)"),
          variedade_id: currentPlan?.variedade || "",
          variedade_descricao: currentPlan?.variedade_descricao || "",
          pivo_talhao_id: null,
        },
      ]);
    }
    setSelectedPartIndex(0);
  }, [isOpen, talhaoFisico, plan, linkedPlans, activeCicloId, basePhysicalRing, physicalArea, pivotsTalhao, targetPivoTalhaoId, divisionOnlyMode]);

  // Reverte a geometria para o contorno do talhão físico original
  const handleRevertToPhysicalRing = () => {
    if (!talhaoFisico || basePhysicalRing.length < 3) {
      toast.warning("Não há contorno físico original cadastrado para este pivô.");
      return;
    }

    const baseCode = talhaoFisico.codigo || "TALHAO";
    const suffixLetters = ["A", "B", "C", "D", "E", "F", "G", "H"];

    if (linkedPlans.length >= 2) {
      const evenShare = physicalArea > 0 ? Number((physicalArea / linkedPlans.length).toFixed(2)) : 50;
      const usedColors = new Set<string>();
      const revertedParts: CulturePartItem[] = linkedPlans.map((lp, idx) => {
        const sfx = suffixLetters[idx] || `${idx + 1}`;
        let cropColor = lp.cultura_cor || PART_COLORS[idx % PART_COLORS.length] || "#10b981";
        if (usedColors.has(cropColor)) {
          cropColor = PART_COLORS[idx % PART_COLORS.length] || "#f59e0b";
        }
        usedColors.add(cropColor);
        const partArea =
          idx === linkedPlans.length - 1 && physicalArea > 0
            ? Number((physicalArea - evenShare * (linkedPlans.length - 1)).toFixed(2))
            : evenShare;

        return {
          id: lp.id || `part-${idx}`,
          planId: lp.id || null,
          index: idx,
          codigo: formatDivisionCode(baseCode, sfx),
          nome: `${talhaoFisico.nome || `Talhão ${baseCode}`} - Parte ${sfx}`,
          area_ha: partArea,
          percentual: physicalArea > 0 ? Math.round((partArea / physicalArea) * 100) : Math.round(100 / linkedPlans.length),
          color: cropColor,
          geojson_geometria: { type: "Polygon", coordinates: [basePhysicalRing] },
          cultura_id: lp.cultura || "",
          cultura_nome: lp.cultura_nome || "Cultura",
          variedade_id: lp.variedade || "",
          variedade_descricao: lp.variedade_descricao || "",
          pivo_talhao_id: null,
        };
      });
      setSplitMethod("draw-cut");
      setPartsCount(revertedParts.length);
      setIsEditingVertices(false);
      setParts(revertedParts);
      setSelectedPartIndex(0);
      toast.success("Shape restaurado para o contorno físico original do pivô! Trace o corte para separar as culturas.");
      return;
    }

    const currentPlan = plan || linkedPlans[0];
    const cropColor = currentPlan?.cultura_cor || "#10b981";
    const totalHa = physicalArea > 0 ? physicalArea : Number(currentPlan?.area_planejada_ha) || 0;

    setSplitMethod("custom");
    setPartsCount(1);
    setIsEditingVertices(false);
    setParts([
      {
        id: currentPlan?.id || "part-0",
        planId: currentPlan?.id || null,
        index: 0,
        codigo: baseCode,
        nome: talhaoFisico.nome || `Talhão ${baseCode}`,
        area_ha: totalHa,
        percentual: 100,
        color: cropColor,
        geojson_geometria: { type: "Polygon", coordinates: [basePhysicalRing] },
        cultura_id: currentPlan?.cultura || "",
        cultura_nome: currentPlan?.cultura_nome || (currentPlan ? "Cultura" : "(Sem Cultura / Talhão Sobrando)"),
        variedade_id: currentPlan?.variedade || "",
        variedade_descricao: currentPlan?.variedade_descricao || "",
        pivo_talhao_id: null,
      },
    ]);
    setSelectedPartIndex(0);
    toast.success("Shape restaurado para o contorno físico original do pivô!");
  };

  // Inicializa e mantém instância única do mapa Leaflet sem destruir ao trocar de ferramentas
  useEffect(() => {
    if (!isOpen) {
      if (mapInstanceRef.current) {
        try {
          mapInstanceRef.current.remove();
        } catch {}
        mapInstanceRef.current = null;
      }
      setMapReady(0);
      hasInitialFitRef.current = false;
      return;
    }

    // Se o mapa já está instanciado para o pivô, apenas ajusta dimensões sem recriar
    if (mapInstanceRef.current) {
      setTimeout(() => {
        if (mapInstanceRef.current) mapInstanceRef.current.invalidateSize();
      }, 50);
      return;
    }

    let isMounted = true;
    let timer: any = null;

    const setupMap = () => {
      if (!isMounted || !mapContainerRef.current) return;

      if ((mapContainerRef.current as any)._leaflet_id) {
        try {
          delete (mapContainerRef.current as any)._leaflet_id;
        } catch {}
      }

      const [centerLat, centerLon] = centerCoords;

      try {
        const map = L.map(mapContainerRef.current, {
          center: [centerLat, centerLon],
          zoom: 15,
          zoomControl: false,
          doubleClickZoom: false, // Desabilita zoom nativo de duplo clique para permitir remover pontos
        });

        map.doubleClickZoom.disable();
        L.control.zoom({ position: "bottomright" }).addTo(map);

        // Satélite Esri
        L.tileLayer(
          "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
          { maxZoom: 19, attribution: "Esri World Imagery" }
        ).addTo(map);

        // Rótulos transparentes
        L.tileLayer(
          "https://services.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}",
          { maxZoom: 19, opacity: 0.85 }
        ).addTo(map);

        const group = L.layerGroup().addTo(map);
        geojsonLayersRef.current = group;

        const markers = L.layerGroup().addTo(map);
        vertexMarkersGroupRef.current = markers;

        mapInstanceRef.current = map;

        // Duplo clique em área vazia no modo de ajuste de pontos: adiciona vértice na aresta mais próxima
        map.on("dblclick", (ev: L.LeafletMouseEvent) => {
          if (!isEditingRef.current) return;
          const currentParts = partsRef.current;
          const currentIdx = selectedPartIndexRef.current;
          const curPart = currentParts[currentIdx];
          if (!curPart) return;
          const ring = curPart.geojson_geometria?.coordinates?.[0] as [number, number][] | undefined;
          if (!ring || ring.length < 3) return;

          const updatedRing = insertVertexAtNearestEdge(ring, [ev.latlng.lng, ev.latlng.lat]);
          setParts((prev) => {
            const target = prev[currentIdx];
            if (!target) return prev;
            const next = [...prev];
            next[currentIdx] = {
              ...target,
              geojson_geometria: {
                type: "Polygon",
                coordinates: [updatedRing],
              },
            };
            return next;
          });
          toast.success("Novo ponto adicionado na aresta!");
        });

        // Ajusta o enquadramento inicial uma única vez ao abrir o modal
        if (talhaoFisico?.geojson_geometria) {
          try {
            const bLayer = L.geoJSON(talhaoFisico.geojson_geometria as any);
            const b = bLayer.getBounds();
            if (b.isValid()) {
              map.fitBounds(b, { padding: [40, 40], maxZoom: 16 });
              hasInitialFitRef.current = true;
            }
          } catch {}
        }

        setMapReady((v) => v + 1);

        setTimeout(() => {
          if (map) map.invalidateSize();
        }, 100);
        setTimeout(() => {
          if (map) map.invalidateSize();
        }, 300);
      } catch (err) {
        console.error("Erro ao inicializar mapa Leaflet:", err);
      }
    };

    timer = setTimeout(setupMap, 60);

    return () => {
      isMounted = false;
      if (timer) clearTimeout(timer);
    };
  }, [isOpen, talhaoFisico?.id]);

  // Garante que o Leaflet recalcule o tamanho e mantenha tiles ativos ao trocar modos de edição
  useEffect(() => {
    if (!mapContainerRef.current) return;
    mapContainerRef.current.style.cursor = splitMethod === "draw-cut" ? "crosshair" : "";
    if (mapInstanceRef.current) {
      mapInstanceRef.current.invalidateSize();
      setTimeout(() => {
        if (mapInstanceRef.current) mapInstanceRef.current.invalidateSize();
      }, 60);
    }
  }, [splitMethod, isEditingVertices]);

  // Observer de redimensionamento do container do mapa (ex: abertura/fechamento da barra de ferramentas)
  useEffect(() => {
    if (!mapContainerRef.current) return;
    const ro = new ResizeObserver(() => {
      if (mapInstanceRef.current) {
        mapInstanceRef.current.invalidateSize();
      }
    });
    ro.observe(mapContainerRef.current);
    return () => ro.disconnect();
  }, [mapReady]);

  // Ferramenta: Traçar Corte no Mapa por Arrasto (clicar e arrastar atravessando a área)
  useEffect(() => {
    if (!mapInstanceRef.current) return;
    const map = mapInstanceRef.current;

    if (splitMethod !== "draw-cut") {
      map.dragging.enable();
      return;
    }

    map.dragging.disable();
    map.doubleClickZoom.disable();

    let isMouseDown = false;
    let startLonLat: [number, number] | null = null;
    let tempLine: L.Polyline | null = null;

    const onMouseDown = (e: L.LeafletMouseEvent) => {
      isMouseDown = true;
      startLonLat = [e.latlng.lng, e.latlng.lat];

      if (tempLine) {
        tempLine.remove();
        tempLine = null;
      }

      tempLine = L.polyline(
        [
          [e.latlng.lat, e.latlng.lng],
          [e.latlng.lat, e.latlng.lng],
        ],
        {
          color: "#ef4444",
          weight: 4,
          dashArray: "6, 6",
          opacity: 0.95,
        }
      ).addTo(map);
    };

    const onMouseMove = (e: L.LeafletMouseEvent) => {
      if (!isMouseDown || !startLonLat || !tempLine) return;
      tempLine.setLatLngs([
        [startLonLat[1], startLonLat[0]],
        [e.latlng.lat, e.latlng.lng],
      ]);
    };

    const onMouseUp = (e: L.LeafletMouseEvent) => {
      if (!isMouseDown || !startLonLat) return;
      isMouseDown = false;
      const endLonLat: [number, number] = [e.latlng.lng, e.latlng.lat];

      if (tempLine) {
        tempLine.remove();
        tempLine = null;
      }

      const dx = endLonLat[0] - startLonLat[0];
      const dy = endLonLat[1] - startLonLat[1];
      const dist = Math.hypot(dx, dy);

      if (dist < 0.0003) {
        toast.info("Clique e arraste cruzando o pivô para traçar a linha de corte.");
        return;
      }

      // Verifica exatamente qual polígono foi realmente atravessado pelo segmento desenhado [startLonLat, endLonLat]
      // (sem usar linha estendida para escolher o alvo, evitando cortar fora do shape ou cortar P1B ao traçar só em P1A)
      const isPointInsideRing = (pt: [number, number], ring: [number, number][]): boolean => {
        let inside = false;
        const x = pt[0];
        const y = pt[1];
        for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
          const xi = ring[i]![0];
          const yi = ring[i]![1];
          const xj = ring[j]![0];
          const yj = ring[j]![1];
          const intersect =
            yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi || 1e-12) + xi;
          if (intersect) inside = !inside;
        }
        return inside;
      };

      const countSegmentHitsInRing = (ring: [number, number][]): number => {
        const samples = 40;
        let hits = 0;
        for (let s = 1; s < samples; s++) {
          const t = s / samples;
          const sx = startLonLat![0] + dx * t;
          const sy = startLonLat![1] + dy * t;
          if (isPointInsideRing([sx, sy], ring)) {
            hits++;
          }
        }
        return hits;
      };

      // Estende a linha apenas após identificar o polígono atingido, para garantir corte limpo nas bordas dele
      const extP1: [number, number] = [startLonLat[0] - dx * 2, startLonLat[1] - dy * 2];
      const extP2: [number, number] = [endLonLat[0] + dx * 2, endLonLat[1] + dy * 2];

      const currentParts = partsRef.current;
      const baseCode = talhaoFisico?.codigo || "TALHAO";
      const suffixLetters = ["A", "B", "C", "D", "E", "F", "G", "H"];

      // Escolhe a parte que teve maior sobreposição real com o traço desenhado pelo usuário
      let targetIdx = -1;
      let targetRing: [number, number][] | undefined = undefined;
      let bestHits = 0;

      for (let i = 0; i < currentParts.length; i++) {
        const r = currentParts[i]?.geojson_geometria?.coordinates?.[0] as [number, number][] | undefined;
        if (!r || r.length < 3) continue;
        const hits = countSegmentHitsInRing(r);
        if (hits >= 2 && hits > bestHits) {
          bestHits = hits;
          targetIdx = i;
          targetRing = r;
        }
      }

      let res: { sideA: [number, number][]; sideB: [number, number][] } | null = null;
      if (targetIdx >= 0 && targetRing) {
        res = slicePolygonWithLine(targetRing, extP1, extP2);
      } else if (currentParts.length === 0 && basePhysicalRing.length >= 3) {
        // Caso ainda esteja apenas no anel físico base, exige que o traço realmente passe por dentro do pivô
        if (countSegmentHitsInRing(basePhysicalRing) >= 2) {
          targetIdx = 0;
          targetRing = basePhysicalRing;
          res = slicePolygonWithLine(basePhysicalRing, extP1, extP2);
        }
      }

      if (targetIdx < 0 || !res || res.sideA.length < 3 || res.sideB.length < 3) {
        toast.warning("A linha de corte não atingiu nenhum talhão. Trace a linha atravessando a área que deseja dividir.");
        return;
      }

      const rawA = calculatePolygonAreaHa(res.sideA);
      const rawB = calculatePolygonAreaHa(res.sideB);
      const totRaw = rawA + rawB || 1;
      const pctA = Math.round((rawA / totRaw) * 100) || 50;
      const pctB = 100 - pctA;

      const existingSub = (suffix: string) => {
        const expectedCode = formatDivisionCode(baseCode, suffix).trim().toUpperCase();
        return pivotsTalhao.find(
          (pt) =>
            (!talhaoFisico?.fazenda || String(pt.fazenda) === String(talhaoFisico.fazenda)) &&
            (divisionOnlyMode || !activeCicloId || !pt.ciclo || String(pt.ciclo) === String(activeCicloId)) &&
            ((talhaoFisico && pt.pivo_fisico && String(pt.pivo_fisico) === String(talhaoFisico.id)) ||
              (talhaoFisico &&
                pt.pivo_fisico_codigo &&
                pt.pivo_fisico_codigo.trim().toUpperCase() === talhaoFisico.codigo.trim().toUpperCase())) &&
            (pt.codigo.trim().toUpperCase() === expectedCode ||
              pt.codigo.trim().toUpperCase().endsWith(`-${suffix}`))
        );
      };

      // Identifica partes que ainda estão com o contorno integral do talhão físico aguardando separação
      const unsplitIndices = currentParts
        .map((p, i) => (isRingEqualToPhysical(p.geojson_geometria?.coordinates?.[0]) ? i : -1))
        .filter((i) => i >= 0);

      // Caso A: Existem 2 ou mais culturas do ciclo carregadas com o contorno físico total ->
      // O corte separa o talhão físico diretamente entre essas culturas existentes (sem criar cultura nova)
      // e considera a área total do talhão físico (physicalArea)!
      if (unsplitIndices.length >= 2 && isRingEqualToPhysical(targetRing)) {
        const idxA = unsplitIndices[0]!;
        const idxB = unsplitIndices[1]!;
        const pA = currentParts[idxA]!;
        const pB = currentParts[idxB]!;

        const totalToSplit =
          physicalArea > 0
            ? physicalArea
            : Number(pA.area_ha || 0) + Number(pB.area_ha || 0) || 100;
        const calcHaA = Number(((totalToSplit * pctA) / 100).toFixed(2));
        const calcHaB = Number((totalToSplit - calcHaA).toFixed(2));
        // No modo Ajustar Divisão, preserva a área já cadastrada sem sobrescrever automaticamente
        const haA = divisionOnlyMode && Number(pA.area_ha) > 0 ? Number(pA.area_ha) : calcHaA;
        const haB = divisionOnlyMode && Number(pB.area_ha) > 0 ? Number(pB.area_ha) : calcHaB;

        const sfxA = suffixLetters[idxA] || `${idxA + 1}`;
        const sfxB = suffixLetters[idxB] || `${idxB + 1}`;
        const subA = existingSub(sfxA);
        const subB = existingSub(sfxB);

        const nextParts = [...currentParts];
        nextParts[idxA] = {
          ...pA,
          codigo: pA.codigo === baseCode ? subA?.codigo || formatDivisionCode(baseCode, sfxA) : pA.codigo,
          nome:
            pA.nome === (talhaoFisico?.nome || `Talhão ${baseCode}`)
              ? subA?.nome || `${talhaoFisico?.nome || `Talhão ${baseCode}`} - Parte ${sfxA}`
              : pA.nome,
          area_ha: haA,
          percentual: pctA,
          geojson_geometria: { type: "Polygon", coordinates: [res.sideA] },
          pivo_talhao_id: pA.pivo_talhao_id || subA?.id || null,
        };
        nextParts[idxB] = {
          ...pB,
          codigo: pB.codigo === baseCode ? subB?.codigo || formatDivisionCode(baseCode, sfxB) : pB.codigo,
          nome:
            pB.nome === (talhaoFisico?.nome || `Talhão ${baseCode}`)
              ? subB?.nome || `${talhaoFisico?.nome || `Talhão ${baseCode}`} - Parte ${sfxB}`
              : pB.nome,
          area_ha: haB,
          percentual: pctB,
          geojson_geometria: { type: "Polygon", coordinates: [res.sideB] },
          pivo_talhao_id: pB.pivo_talhao_id || subB?.id || null,
        };

        setParts(nextParts);
        setPartsCount(nextParts.length);
        setSelectedPartIndex(idxB);
        if (unsplitIndices.length <= 2) {
          setSplitMethod("custom");
        }
        toast.success(
          `Talhão separado entre ${nextParts[idxA]!.cultura_nome || "Parte 1"}${
            nextParts[idxA]!.variedade_descricao ? ` (${nextParts[idxA]!.variedade_descricao})` : ""
          } (${haA} ha) e ${nextParts[idxB]!.cultura_nome || "Parte 2"}${
            nextParts[idxB]!.variedade_descricao ? ` (${nextParts[idxB]!.variedade_descricao})` : ""
          } (${haB} ha)!`
        );
        return;
      }

      // Caso B: Há 1 cultura restante ainda não separada (ex: 3ª cultura no ciclo) e o usuário cortou uma parte já dividida
      if (currentParts.length >= 2 && unsplitIndices.length === 1 && unsplitIndices[0] !== targetIdx) {
        const unsplitIdx = unsplitIndices[0]!;
        const oldPart = currentParts[targetIdx]!;
        const waitingPart = currentParts[unsplitIdx]!;
        const oldHa = Number(oldPart.area_ha) > 0 ? Number(oldPart.area_ha) : physicalArea;
        const calcHaA = Number(((oldHa * pctA) / 100).toFixed(2));
        const calcHaB = Number((oldHa - calcHaA).toFixed(2));
        const haA = divisionOnlyMode && Number(oldPart.area_ha) > 0 ? Number(oldPart.area_ha) : calcHaA;
        const haB = divisionOnlyMode && Number(waitingPart.area_ha) > 0 ? Number(waitingPart.area_ha) : calcHaB;

        const nextParts = [...currentParts];
        nextParts[targetIdx] = {
          ...oldPart,
          area_ha: haA,
          percentual: physicalArea > 0 ? Math.round((haA / physicalArea) * 100) : pctA,
          geojson_geometria: { type: "Polygon", coordinates: [res.sideA] },
        };
        nextParts[unsplitIdx] = {
          ...waitingPart,
          area_ha: haB,
          percentual: physicalArea > 0 ? Math.round((haB / physicalArea) * 100) : pctB,
          geojson_geometria: { type: "Polygon", coordinates: [res.sideB] },
        };

        setParts(nextParts);
        setPartsCount(nextParts.length);
        setSelectedPartIndex(unsplitIdx);
        setSplitMethod("custom");
        toast.success(`Corte vinculado à cultura ${waitingPart.cultura_nome || `Parte ${unsplitIdx + 1}`}!`);
        return;
      }

      // Caso C: Divisão de 1 parte em 2 partes
      const oldPart = currentParts[targetIdx];
      const isCuttingFullPhysical =
        currentParts.length <= 1 && isRingEqualToPhysical(targetRing);

      // Se está cortando o talhão físico integral pela primeira vez, usa sempre a área total do talhão físico (physicalArea)!
      const oldHa = isCuttingFullPhysical && physicalArea > 0
        ? physicalArea
        : oldPart?.area_ha && Number(oldPart.area_ha) > 0
        ? Number(oldPart.area_ha)
        : physicalArea > 0
        ? Number((physicalArea / (currentParts.length || 1)).toFixed(2))
        : 50;

      const calcHaA = Number(((oldHa * pctA) / 100).toFixed(2));
      const calcHaB = Number((oldHa - calcHaA).toFixed(2));
      const matchedSubA = isCuttingFullPhysical ? existingSub("A") : undefined;
      const matchedSubB = isCuttingFullPhysical ? existingSub("B") : undefined;
      const haA = isCuttingFullPhysical
        ? matchedSubA?.area_ha && Number(matchedSubA.area_ha) > 0
          ? Number(matchedSubA.area_ha)
          : calcHaA
        : divisionOnlyMode && oldPart?.area_ha && Number(oldPart.area_ha) > 0
        ? Number(oldPart.area_ha)
        : calcHaA;
      const haB =
        isCuttingFullPhysical && matchedSubB?.area_ha && Number(matchedSubB.area_ha) > 0
          ? Number(matchedSubB.area_ha)
          : calcHaB;

      // Busca planos vinculados deste talhão que ainda NÃO estão em nenhuma parte (incluindo a parte atual!)
      const usedPlanIds = new Set(
        currentParts
          .map((p) => p.planId)
          .filter(Boolean)
      );
      const nextUnassignedPlan = linkedPlans.find((lp) => !usedPlanIds.has(lp.id));

      const partA: CulturePartItem = oldPart
        ? {
            ...oldPart,
            nome:
              oldPart.codigo.trim().toUpperCase() === baseCode.trim().toUpperCase()
                ? existingSub("A")?.nome || `${talhaoFisico?.nome || `Talhão ${baseCode}`} - Parte A`
                : oldPart.nome,
            area_ha: haA,
            percentual: pctA,
            geojson_geometria: { type: "Polygon", coordinates: [res.sideA] },
            pivo_talhao_id:
              oldPart.pivo_talhao_id || existingSub("A")?.id || null,
          }
        : {
            id: linkedPlans[0]?.id || "part-0",
            planId: linkedPlans[0]?.id || null,
            index: 0,
            codigo: existingSub("A")?.codigo || formatDivisionCode(baseCode, "A"),
            nome: existingSub("A")?.nome || `${talhaoFisico?.nome || `Talhão ${baseCode}`} - Parte A`,
            area_ha: haA,
            percentual: pctA,
            color: linkedPlans[0]?.cultura_cor || "#10b981",
            geojson_geometria: { type: "Polygon", coordinates: [res.sideA] },
            cultura_id: linkedPlans[0]?.cultura || "",
            cultura_nome: linkedPlans[0]?.cultura_nome || "Cultura A",
            variedade_id: linkedPlans[0]?.variedade || "",
            variedade_descricao: linkedPlans[0]?.variedade_descricao || "",
            pivo_talhao_id: existingSub("A")?.id || linkedPlans[0]?.pivo_talhao || null,
          };

      const newIdx = currentParts.length;
      const targetSuffix = suffixLetters[newIdx] || `${newIdx + 1}`;
      const foundSub = existingSub(targetSuffix);

      let partBColor =
        nextUnassignedPlan?.cultura_cor ||
        PART_COLORS[newIdx % PART_COLORS.length] ||
        "#f59e0b";
      if (partBColor === partA.color) {
        partBColor = PART_COLORS[newIdx % PART_COLORS.length] || "#f59e0b";
      }

      const partB: CulturePartItem = {
        id: nextUnassignedPlan ? nextUnassignedPlan.id : `part-${Date.now()}`,
        planId: nextUnassignedPlan ? nextUnassignedPlan.id : null,
        index: newIdx,
        codigo: foundSub?.codigo || formatDivisionCode(baseCode, targetSuffix),
        nome:
          foundSub?.nome ||
          `${talhaoFisico?.nome || `Talhão ${baseCode}`} - Parte ${targetSuffix}${
            !nextUnassignedPlan ? " (Sobrando)" : ""
          }`,
        area_ha: haB,
        percentual: pctB,
        color: partBColor,
        geojson_geometria: { type: "Polygon", coordinates: [res.sideB] },
        cultura_id: nextUnassignedPlan?.cultura || "",
        cultura_nome:
          nextUnassignedPlan?.cultura_nome || "(Sem Cultura / Talhão Sobrando)",
        variedade_id: nextUnassignedPlan?.variedade || "",
        variedade_descricao: nextUnassignedPlan?.variedade_descricao || "",
        pivo_talhao_id: foundSub?.id || nextUnassignedPlan?.pivo_talhao || null,
      };

      const nextParts = currentParts.length > 0 ? [...currentParts] : [partA];
      if (currentParts.length > 0) {
        nextParts.splice(targetIdx, 1, partA, partB);
      } else {
        nextParts.push(partB);
      }

      // Re-indexa os códigos e sufixos (garantindo sequência P1A, P1B, P1C... e vínculo automático com existentes)
      const reindexedParts = nextParts.map((p, idx) => {
        const sfx = suffixLetters[idx] || `${idx + 1}`;
        const autoCode = formatDivisionCode(baseCode, sfx);
        const shouldUseAutoCode =
          divisionOnlyMode || p.codigo.trim().toUpperCase().startsWith(baseCode.trim().toUpperCase());
        const finalCode = shouldUseAutoCode ? autoCode : p.codigo;
        const matchedExisting = existingSub(sfx);
        return {
          ...p,
          index: idx,
          codigo: finalCode,
          nome: divisionOnlyMode ? finalCode : p.nome,
          pivo_talhao_id:
            divisionOnlyMode && matchedExisting && matchedExisting.codigo.trim().toUpperCase() === finalCode.trim().toUpperCase()
              ? matchedExisting.id
              : p.pivo_talhao_id || null,
          percentual: physicalArea > 0 ? Math.round((p.area_ha / physicalArea) * 100) : Math.round(100 / nextParts.length),
        };
      });

      setParts(reindexedParts);
      setPartsCount(reindexedParts.length);
      setSelectedPartIndex(targetIdx + 1);
      setSplitMethod("custom");
      toast.success(
        `Corte realizado! Pivô agora dividido em ${reindexedParts.length} partes (${physicalArea.toFixed(2)} ha totais).`
      );
    };

    map.on("mousedown", onMouseDown);
    map.on("mousemove", onMouseMove);
    map.on("mouseup", onMouseUp);

    return () => {
      map.off("mousedown", onMouseDown);
      map.off("mousemove", onMouseMove);
      map.off("mouseup", onMouseUp);
      if (tempLine) {
        tempLine.remove();
        tempLine = null;
      }
      map.dragging.enable();
    };
  }, [splitMethod, basePhysicalRing, linkedPlans, activeCicloId, talhaoFisico, physicalArea, crops, pivotsTalhao]);

  // Manipulador de remoção de um ou mais pontos (os adjacentes se unem)
  const handleRemoveVertices = (vertexIndices: number[]) => {
    if (vertexIndices.length === 0) return;
    const curRing = parts[selectedPartIndex]?.geojson_geometria?.coordinates?.[0];
    if (!curRing) return;

    const uniqueCount = curRing.length - 1;
    const indexSet = new Set(vertexIndices);
    const newRingPts = curRing.slice(0, uniqueCount).filter((_, i) => !indexSet.has(i));
    if (newRingPts.length < 3) {
      toast.warning("O polígono precisa ter pelo menos 3 pontos para formar uma área.");
      return;
    }

    const first = newRingPts[0];
    if (first && typeof first[0] === "number" && typeof first[1] === "number") {
      newRingPts.push([first[0], first[1]]);
    }

    // ATENÇÃO: NÃO calcula nem altera a área ao mexer no shape! Apenas atualiza a geometria.
    setParts((prev) => {
      const next = [...prev];
      const cur = next[selectedPartIndex];
      if (!cur) return prev;
      next[selectedPartIndex] = {
        ...cur,
        geojson_geometria: {
          type: "Polygon",
          coordinates: [newRingPts],
        },
      };
      return next;
    });

    toast.success(
      vertexIndices.length > 1
        ? `${vertexIndices.length} pontos removidos!`
        : "Ponto removido! Os pontos adjacentes foram unidos."
    );
  };

  const activeCultureVertices = useMemo<[number, number][]>(() => {
    const ring = parts[selectedPartIndex]?.geojson_geometria?.coordinates?.[0];
    if (!ring || ring.length <= 1) return [];
    return ring
      .slice(0, ring.length - 1)
      .filter((pt): pt is [number, number] => Array.isArray(pt) && pt.length >= 2);
  }, [parts, selectedPartIndex]);

  const { selectedIndices, setSelectedIndices, selectionBox } = useVertexBoxSelection({
    map: mapInstanceRef.current,
    mapReady,
    enabled: isEditingVertices,
    vertices: activeCultureVertices,
    onDeleteSelected: handleRemoveVertices,
  });

  // Inverte as geometrias espaciais entre as partes 1 e 2 sem alterar as áreas determinadas
  const handleSwapSides = () => {
    if (parts.length < 2) return;
    setParts((prev) => {
      if (prev.length < 2) return prev;
      const p0 = prev[0]!;
      const p1 = prev[1]!;
      // Troca somente a geometria espacial no mapa, preservando a área determinada pelo usuário
      const newP0: CulturePartItem = {
        ...p0,
        geojson_geometria: p1.geojson_geometria,
      };
      const newP1: CulturePartItem = {
        ...p1,
        geojson_geometria: p0.geojson_geometria,
      };
      return [newP0, newP1, ...prev.slice(2)];
    });
    toast.success("Lados do corte invertidos com sucesso! As geometrias no mapa foram alternadas mantendo as áreas determinadas.");
  };

  // Alterna as culturas e variedades entre a Parte 1 e a Parte 2
  const handleSwapCultures = () => {
    if (parts.length < 2) return;
    setParts((prev) => {
      if (prev.length < 2) return prev;
      const p0 = prev[0]!;
      const p1 = prev[1]!;
      const newP0: CulturePartItem = {
        ...p0,
        planId: p1.planId,
        cultura_id: p1.cultura_id,
        cultura_nome: p1.cultura_nome,
        variedade_id: p1.variedade_id,
        variedade_descricao: p1.variedade_descricao,
        color: p1.color,
      };
      const newP1: CulturePartItem = {
        ...p1,
        planId: p0.planId,
        cultura_id: p0.cultura_id,
        cultura_nome: p0.cultura_nome,
        variedade_id: p0.variedade_id,
        variedade_descricao: p0.variedade_descricao,
        color: p0.color,
      };
      return [newP0, newP1, ...prev.slice(2)];
    });
    toast.success("Culturas alternadas entre os talhões divididos!");
  };

  // Renderiza polígonos, contorno base do pivô e vértices arrastáveis no mapa
  useEffect(() => {
    if (!mapReady || !mapInstanceRef.current || !geojsonLayersRef.current || !vertexMarkersGroupRef.current) return;
    const map = mapInstanceRef.current;
    const group = geojsonLayersRef.current;
    const markersGroup = vertexMarkersGroupRef.current;

    group.clearLayers();
    markersGroup.clearLayers();
    activePolyLayerRef.current = null;

    // 1. Contorno base do talhão físico (linha tracejada branca)
    if (talhaoFisico?.geojson_geometria) {
      try {
        L.geoJSON(talhaoFisico.geojson_geometria as any, {
          style: {
            color: "#ffffff",
            weight: 2.5,
            dashArray: "6, 6",
            fillColor: "#ffffff",
            fillOpacity: 0.05,
          },
          interactive: false,
        }).addTo(group);
      } catch (e) {
        console.warn("Erro ao renderizar contorno base do pivô físico:", e);
      }
    }

    // 2. Renderiza polígonos de cada parte/cultura
    parts.forEach((p, idx) => {
      if (!p.geojson_geometria?.coordinates?.[0]) return;
      try {
        const isSelected = idx === selectedPartIndex;
        const color = p.color || PART_COLORS[idx % PART_COLORS.length] || "#10b981";

        const ring = p.geojson_geometria.coordinates[0];
        const latLngs = (ring || [])
          .filter(
            (pt): pt is [number, number] =>
              Array.isArray(pt) &&
              pt.length >= 2 &&
              typeof pt[0] === "number" &&
              typeof pt[1] === "number" &&
              !isNaN(pt[0]) &&
              !isNaN(pt[1])
          )
          .map((pt) => [pt[1], pt[0]] as [number, number]);

        if (latLngs.length < 3) return;

        const poly = L.polygon(latLngs, {
          color: isSelected ? "#38bdf8" : color,
          weight: isSelected ? 3.5 : 2.5,
          fillColor: color,
          fillOpacity: isSelected ? 0.6 : 0.42,
          interactive: splitMethod !== "draw-cut",
        }).addTo(group);

        if (isSelected) {
          activePolyLayerRef.current = poly;
        }

        if (splitMethod !== "draw-cut") {
          const cultWithVar = `${p.cultura_nome || "Cultura"}${p.variedade_descricao ? ` (${p.variedade_descricao})` : ""}`;
          poly.bindTooltip(
            `<strong>${p.codigo}</strong> — ${cultWithVar}<br/>${Number(p.area_ha || 0).toFixed(2)} ha (${p.percentual}%)`,
            {
              permanent: false,
              direction: "center",
              className: "bg-background/95 text-xs font-semibold px-2 py-1 rounded shadow-md border border-border",
            }
          );

          poly.on("click", (e) => {
            L.DomEvent.stopPropagation(e);
            setSelectedPartIndex(idx);
          });

          // Badge flutuante interativo no centro de cada polígono quando houver divisão
          if (parts.length > 1) {
            let sumLat = 0;
            let sumLng = 0;
            latLngs.forEach(([la, lo]) => {
              sumLat += la;
              sumLng += lo;
            });
            const centerLat = sumLat / latLngs.length;
            const centerLng = sumLng / latLngs.length;

            const badgeHtml = `
              <div style="
                background: ${isSelected ? "rgba(15, 23, 42, 0.95)" : "rgba(15, 23, 42, 0.85)"};
                color: #ffffff;
                padding: 4px 8px;
                border-radius: 8px;
                border: 2px solid ${isSelected ? "#38bdf8" : color};
                font-size: 11px;
                font-weight: 700;
                white-space: nowrap;
                box-shadow: 0 4px 12px rgba(0,0,0,0.5);
                display: flex;
                flex-direction: column;
                align-items: center;
                gap: 2px;
                cursor: pointer;
              ">
                <div style="display:flex;align-items:center;gap:4px;">
                  <span style="display:inline-block;width:7px;height:7px;border-radius:50%;background:${color};"></span>
                  <span>Parte ${idx + 1}: ${p.codigo}</span>
                </div>
                <span style="font-size:10px;font-weight:500;color:#94a3b8;">${cultWithVar} • ${Number(p.area_ha || 0).toFixed(2)} ha</span>
              </div>
            `;

            const badgeIcon = L.divIcon({
              className: "part-center-badge",
              html: badgeHtml,
              iconSize: [120, 36],
              iconAnchor: [60, 18],
            });

            const badgeMarker = L.marker([centerLat, centerLng], {
              icon: badgeIcon,
              interactive: true,
            }).addTo(group);

            badgeMarker.on("click", (e) => {
              L.DomEvent.stopPropagation(e);
              setSelectedPartIndex(idx);
            });
          }
        }
      } catch (e) {
        console.warn("Erro ao renderizar polígono de parte:", e);
      }
    });

    // 3. Marcadores arrastáveis para editar vértices (Ajuste de Pontos)
    if (isEditingVertices && parts[selectedPartIndex]?.geojson_geometria?.coordinates?.[0]) {
      const activePart = parts[selectedPartIndex]!;
      const ring = activePart.geojson_geometria.coordinates[0];
      if (ring) {
        const pointsCount = ring.length - 1;
        const tempRingLatlngs: [number, number][] = (ring || [])
          .filter((pt): pt is [number, number] => Array.isArray(pt) && pt.length >= 2 && typeof pt[0] === "number" && typeof pt[1] === "number")
          .map((pt) => [pt[1], pt[0]]);

        ring.forEach((coord, idx) => {
          if (idx >= pointsCount || !coord) return;
          const lat = coord[1];
          const lon = coord[0];
          if (
            typeof lat !== "number" ||
            typeof lon !== "number" ||
            isNaN(lat) ||
            isNaN(lon)
          )
            return;

          const isSelected = selectedIndices.has(idx);
          const vertexIcon = L.divIcon({
            className: "vertex-custom-marker",
            html: isSelected
              ? `<div style="
                  width: 16px;
                  height: 16px;
                  background-color: #ef4444;
                  border: 2.5px solid #ffffff;
                  border-radius: 50%;
                  box-shadow: 0 0 0 3px rgba(239,68,68,0.45), 0 2px 5px rgba(0,0,0,0.6);
                  cursor: grab;
                "></div>`
              : `<div style="
                  width: 14px;
                  height: 14px;
                  background-color: #2563eb;
                  border: 2.5px solid #ffffff;
                  border-radius: 50%;
                  box-shadow: 0 1px 4px rgba(0,0,0,0.5);
                  cursor: grab;
                "></div>`,
            iconSize: isSelected ? [16, 16] : [14, 14],
            iconAnchor: isSelected ? [8, 8] : [7, 7],
          });

          const marker = L.marker([lat, lon], {
            draggable: true,
            zIndexOffset: isSelected ? 600 : 100,
            icon: vertexIcon,
          }).addTo(markersGroup);

          marker.bindTooltip(
            `Ponto ${idx + 1}<br/><span style="font-size:10px;opacity:0.8;">Arraste para mover • Duplo clique para remover</span>`,
            { permanent: false, direction: "top" }
          );

          // Duplo clique remove o vértice e une os adjacentes
          marker.on("dblclick", (ev: L.LeafletMouseEvent) => {
            if (ev.originalEvent) {
              L.DomEvent.stopPropagation(ev.originalEvent);
              L.DomEvent.preventDefault(ev.originalEvent);
            }
            handleRemoveVertices([idx]);
          });

          // Arraste com preview visual instantâneo (60fps sem re-render do React)
          marker.on("dragstart", () => {
            map.dragging.disable();
          });

          marker.on("drag", (ev) => {
            const pos = ev.target.getLatLng();
            tempRingLatlngs[idx] = [pos.lat, pos.lng];
            if (idx === 0) {
              tempRingLatlngs[tempRingLatlngs.length - 1] = [pos.lat, pos.lng];
            }
            if (activePolyLayerRef.current) {
              activePolyLayerRef.current.setLatLngs([tempRingLatlngs]);
            }
          });

          // Ao soltar, atualiza as coordenadas no estado React SEM recalcular nem alterar a área!
          marker.on("dragend", (ev) => {
            map.dragging.enable();
            const pos = ev.target.getLatLng();
            const curRing = parts[selectedPartIndex]?.geojson_geometria?.coordinates?.[0];
            if (!curRing) return;

            const updatedRing = [...curRing];
            updatedRing[idx] = [pos.lng, pos.lat];
            if (idx === 0) {
              updatedRing[updatedRing.length - 1] = [pos.lng, pos.lat];
            }

            // ATENÇÃO: NÃO calcula nem altera a área ao mexer no shape!
            setParts((prev) => {
              const next = [...prev];
              const cur = next[selectedPartIndex];
              if (!cur) return prev;
              next[selectedPartIndex] = {
                ...cur,
                geojson_geometria: {
                  type: "Polygon",
                  coordinates: [updatedRing],
                },
              };
              return next;
            });
          });
        });
      }
    }

    // Força atualização das dimensões dos tiles e camadas após renderizar
    if (mapInstanceRef.current) {
      setTimeout(() => {
        if (mapInstanceRef.current) mapInstanceRef.current.invalidateSize();
      }, 50);
    }
  }, [mapReady, parts, talhaoFisico, selectedPartIndex, isEditingVertices, splitMethod, selectedIndices]);

  // Duplo clique em área vazia do mapa adiciona um ponto na aresta mais próxima da parte selecionada
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!mapReady || !map || !isEditingVertices) return;
    const onDblClick = (ev: L.LeafletMouseEvent) => {
      setParts((prev) => {
        const next = [...prev];
        const cur = next[selectedPartIndex];
        const curRing = cur?.geojson_geometria?.coordinates?.[0] as [number, number][] | undefined;
        if (!cur || !curRing) return prev;
        next[selectedPartIndex] = {
          ...cur,
          geojson_geometria: {
            type: "Polygon",
            coordinates: [insertVertexAtNearestEdge(curRing, [ev.latlng.lng, ev.latlng.lat])],
          },
        };
        return next;
      });
    };
    map.on("dblclick", onDblClick);
    return () => {
      map.off("dblclick", onDblClick);
    };
  }, [mapReady, isEditingVertices, selectedPartIndex]);

  // Upload KML para a parte ativa
  const handlePartKmlUpload = async (index: number, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      const text = await file.text();
      const parsed = parseKmlString(text, file.name);
      const parsedHa = parsed.area_ha || 0;
      const pct = physicalArea > 0 ? Math.round((parsedHa / physicalArea) * 100) : 100;

      setParts((prev) => {
        const next = [...prev];
        const target = next[index];
        if (target) {
          next[index] = {
            ...target,
            area_ha: parsedHa,
            percentual: pct,
            geojson_geometria: parsed.geojson_geometria,
          };
        }
        return next;
      });
      setSplitMethod("custom");
      toast.success(`Arquivo KML carregado para a parte ${index + 1}!`);
    } catch (err: any) {
      toast.error(err.message || "Erro ao ler arquivo KML.");
    }
  };

  // Atualiza campo de uma parte
  const updatePartField = (index: number, field: keyof CulturePartItem, value: any) => {
    setParts((prev) => {
      const next = [...prev];
      const target = next[index];
      if (target) {
        next[index] = { ...target, [field]: value };
      }
      return next;
    });
  };

  // Salvar divisão e atualizar/criar sub-talhões e planos
  const handleSaveAll = async () => {
    if (!talhaoFisico) {
      toast.error("Talhão físico não identificado.");
      return;
    }

    if (parts.length === 0) {
      toast.error("Nenhuma parte configurada para salvar.");
      return;
    }

    // No modo Ajustar Divisão, jamais permite salvar o pivô físico inteiro sem divisão (ex: PIVO 1)
    if (divisionOnlyMode) {
      const physicalCodeUp = (talhaoFisico.codigo || "").trim().toUpperCase();
      if (parts.length < 2) {
        toast.warning("Trace pelo menos um corte no mapa para dividir o pivô antes de salvar.");
        return;
      }
      if (parts.some((p) => p.codigo.trim().toUpperCase() === physicalCodeUp)) {
        toast.warning(
          `Não é permitido salvar uma divisão com o código do pivô inteiro (${physicalCodeUp}). Trace o corte para gerar as subdivisões (ex: ${formatDivisionCode(physicalCodeUp, "A")}, ${formatDivisionCode(physicalCodeUp, "B")}).`
        );
        return;
      }
    }

    // 1. Validação obrigatória do Código do Talhão (Nome do Talhão é sempre igual ao Código)
    for (let i = 0; i < parts.length; i++) {
      const p = parts[i];
      if (!p) continue;
      if (!p.codigo.trim()) {
        toast.error(`Informe ou atribua um planejamento/talhão para a Parte ${i + 1}.`);
        setSelectedPartIndex(i);
        return;
      }
    }

    // 2. Validação se cada parte tem código único entre si
    const cleanCodes = parts.map((p) => p.codigo.trim().toUpperCase());
    const uniqueCodesSet = new Set(cleanCodes);
    if (uniqueCodesSet.size !== cleanCodes.length) {
      toast.error("Cada talhão dividido deve possuir um código diferente (ex: T1-A e T1-B ou PIVO 1-A e PIVO 1-B).");
      return;
    }

    setIsSubmitting(true);
    try {
      const fazendaId = talhaoFisico.fazenda;

      // 3. Carrega lista mais recente de sub-talhões da fazenda no banco (sem duplicar códigos existentes)
      let currentFarmPts: PivotTalhao[] = [];
      try {
        currentFarmPts = await api.getPivotsTalhao({
          fazenda: fazendaId,
          ciclo: divisionOnlyMode ? undefined : activeCicloId || undefined,
        });
      } catch {
        currentFarmPts = pivotsTalhao.filter((item) =>
          divisionOnlyMode
            ? String(item.fazenda) === String(fazendaId)
            : activeCicloId
            ? String(item.ciclo || "") === String(activeCicloId)
            : !item.ciclo
        );
      }

      const matchesActiveCycle = (item: PivotTalhao) =>
        divisionOnlyMode
          ? true
          : activeCicloId
          ? String(item.ciclo || "") === String(activeCicloId)
          : !item.ciclo;

      const updatedPlanIds = new Set<string>();
      const savedPtIds = new Set<string>();

      // Se existir no banco um sub-talhão gravado com o código exato do talhão físico neste ciclo (ex: PIVO 1),
      // e os novos talhões divididos forem sub-talhões (ex: PIVO 1-A e PIVO 1-B),
      // remove o residual do talhão físico para não deixar 3 talhões no cadastro!
      const oldPhysicalPt = currentFarmPts.find(
        (item) =>
          matchesActiveCycle(item) &&
          (String(item.fazenda) === String(fazendaId) || !item.fazenda) &&
          item.codigo.trim().toUpperCase() === talhaoFisico.codigo.trim().toUpperCase()
      );
      if (
        oldPhysicalPt &&
        !parts.some((p) => p.codigo.trim().toUpperCase() === oldPhysicalPt.codigo.trim().toUpperCase())
      ) {
        try {
          await api.deletePivotTalhao(oldPhysicalPt.id);
        } catch (e) {
          console.warn("Sub-talhão residual do pivô físico já excluído:", e);
        }
      }

      for (let i = 0; i < parts.length; i++) {
        const part = parts[i]!;
        const partArea = Number((Number(part.area_ha) || 0).toFixed(2));
        const cleanCode = part.codigo.trim().toUpperCase();

        // Salva exatamente a área determinada pelo usuário, sem alterar ou recalcular automaticamente
        const safePlanArea =
          partArea > 0
            ? partArea
            : physicalArea > 0
            ? physicalArea
            : plan?.area_planejada_ha
            ? Number(plan.area_planejada_ha)
            : 0;

        // Encontra se já existe um sub-talhão cadastrado com este código nesta fazenda E neste ciclo
        const existingByCode = currentFarmPts.find(
          (item) =>
            matchesActiveCycle(item) &&
            (String(item.fazenda) === String(fazendaId) || !item.fazenda) &&
            item.codigo.trim().toUpperCase() === cleanCode
        );

        let targetPtId: string | null = null;
        if (existingByCode) {
          // Atualiza o registro já existente que é dono deste código neste ciclo
          targetPtId = existingByCode.id;
        } else if (
          part.pivo_talhao_id &&
          currentFarmPts.some(
            (item) =>
              item.id === part.pivo_talhao_id &&
              matchesActiveCycle(item) &&
              item.codigo.trim().toUpperCase() === cleanCode
          )
        ) {
          targetPtId = part.pivo_talhao_id;
        }

        const isPhysicalFieldCode = cleanCode === talhaoFisico.codigo.trim().toUpperCase();
        const isUnmodifiedPhysicalShape =
          parts.length === 1 &&
          isPhysicalFieldCode &&
          isRingEqualToPhysical(part.geojson_geometria?.coordinates?.[0]);

        const assignedPlan = part.planId
          ? assignablePlans.find((ap) => ap.id === part.planId)
          : undefined;
        // Preserva sempre a área original do planejamento atribuído (sem sobrescrever)
        const lockedPlanArea = assignedPlan?.area_planejada_ha
          ? Number(assignedPlan.area_planejada_ha)
          : safePlanArea;

        if (isUnmodifiedPhysicalShape) {
          // Shape idêntico ao contorno físico original sem subdivisão -> remove sub-talhão customizado residual deste ciclo
          if (targetPtId) {
            try {
              await api.deletePivotTalhao(targetPtId);
            } catch {}
            targetPtId = null;
          }
        } else {
          const shortDescription = fazendaNome
            ? `${cleanCode} - ${fazendaNome}`
            : cleanCode;

          const talhaoPayload: Partial<PivotTalhao> = {
            fazenda: fazendaId,
            pivo_fisico: talhaoFisico.id,
            ciclo: divisionOnlyMode ? null : activeCicloId,
            codigo: cleanCode,
            nome: cleanCode,
            area_ha: lockedPlanArea,
            geojson_geometria: part.geojson_geometria,
            descricao: shortDescription,
          };

          if (targetPtId) {
            if (vigenciaInicioDivisao) {
              talhaoPayload.criar_nova_vigencia = true;
              talhaoPayload.nova_vigencia_data_inicio = vigenciaInicioDivisao;
              talhaoPayload.nova_vigencia_motivo = "Ajuste de divisão / shape no mapa";
            }
            await api.updatePivotTalhao(targetPtId, talhaoPayload);
          } else {
            if (vigenciaInicioDivisao) {
              talhaoPayload.data_inicio_vigencia = vigenciaInicioDivisao;
            }
            const created = await api.createPivotTalhao(talhaoPayload);
            targetPtId = created.id;
            currentFarmPts.push(created);
          }
          if (targetPtId) {
            savedPtIds.add(String(targetPtId));
          }
        }

        // Atualização e Associação dos Planos Agronômicos (mantendo área, cultura e variedade originais)
        if (part.planId) {
          await api.updatePlan(part.planId, {
            talhao: talhaoFisico.id,
            pivo_talhao: isUnmodifiedPhysicalShape ? null : targetPtId,
            permite_sobreposicao: true,
            justificativa_sobreposicao: `Ajuste de shape / Divisão agronômica (${lockedPlanArea} ha)`,
          });
          updatedPlanIds.add(part.planId);
        } else if (part.cultura_id && part.cultura_id.trim() !== "") {
          // Verifica se há plano irmão deste ciclo ainda não atualizado
          const availableSiblingPlan = linkedPlans.find(
            (lp) =>
              !updatedPlanIds.has(lp.id) &&
              (lp.cultura === part.cultura_id || lp.pivo_talhao === targetPtId || lp.id === plan?.id)
          );

          if (availableSiblingPlan) {
            await api.updatePlan(availableSiblingPlan.id, {
              talhao: talhaoFisico.id,
              pivo_talhao: isUnmodifiedPhysicalShape ? null : targetPtId,
              area_planejada_ha: safePlanArea,
              cultura: part.cultura_id,
              variedade: part.variedade_id || null,
              permite_sobreposicao: true,
              justificativa_sobreposicao: `Ajuste de shape / Divisão agronômica (${safePlanArea} ha)`,
            });
            updatedPlanIds.add(availableSiblingPlan.id);
          } else {
            const today = new Date().toISOString().split("T")[0]!;
            const defaultHarvest = new Date(Date.now() + 120 * 86400000).toISOString().split("T")[0]!;

            const createdPlan = await api.createPlan({
              safra: plan?.safra || linkedPlans[0]?.safra || "",
              ciclo: activeCicloId || plan?.ciclo || "",
              fazenda: fazendaId,
              talhao: talhaoFisico.id,
              pivo_talhao: isUnmodifiedPhysicalShape ? null : targetPtId,
              cultura: part.cultura_id,
              variedade: part.variedade_id || null,
              area_planejada_ha: safePlanArea,
              data_plantio: plan?.data_plantio || linkedPlans[0]?.data_plantio || today,
              data_colheita_prevista: plan?.data_colheita_prevista || linkedPlans[0]?.data_colheita_prevista || defaultHarvest,
              status: "PLANEJADO",
              permite_sobreposicao: true,
              justificativa_sobreposicao: `Divisão agronômica em ${parts.length} talhões no mesmo ciclo.`,
            });
            updatedPlanIds.add(createdPlan.id);
          }
        }
        // Se a cultura não estiver informada (talhão sobrando), NÃO cria plano!
      }

      // No modo Ajustar Divisão, limpa apenas a geometria ativa dos sub-talhões deste pivô que foram
      // retirados da divisão atual (ex: removeu P1C e manteve só P1A e P1B).
      // O cadastro de P1C continua existindo e os planejamentos antigos preservam o geojson_snapshot no Mapa!
      if (divisionOnlyMode) {
        const physicalCodeUp = (talhaoFisico.codigo || "").trim().toUpperCase();
        const removedActiveDivisions = currentFarmPts.filter((item) => {
          if (savedPtIds.has(String(item.id))) return false;
          const belongsToThisPivot =
            (item.pivo_fisico && String(item.pivo_fisico) === String(talhaoFisico.id)) ||
            (item.pivo_fisico_codigo &&
              item.pivo_fisico_codigo.trim().toUpperCase() === physicalCodeUp);
          if (!belongsToThisPivot) return false;
          return Boolean(
            item.geojson_geometria?.coordinates?.[0] &&
              Array.isArray(item.geojson_geometria.coordinates[0]) &&
              item.geojson_geometria.coordinates[0].length >= 3
          );
        });

        for (const removedPt of removedActiveDivisions) {
          try {
            await api.updatePivotTalhao(removedPt.id, {
              geojson_geometria: null,
              kml_conteudo: "",
              kml_nome: "",
              area_kml_ha: null,
              centroide_lat: null,
              centroide_lon: null,
            });
          } catch (e) {
            console.warn("Falha ao desativar geometria da divisão removida:", removedPt.codigo, e);
          }
        }
      }

      toast.success(
        `Divisão salva com sucesso! ${parts.length} talhão(ões) registrado(s) no cadastro e sincronizado(s) no Gantt e no Mapa.`
      );
      onSuccess();
      onClose();
    } catch (err: any) {
      toast.error(err?.message || "Erro ao salvar divisão e atualizar talhões.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const totalDividedArea = parts.reduce((acc, p) => acc + (Number(p.area_ha) || 0), 0);

  // Detecta se a geometria atual da cultura selecionada é diferente do contorno físico original
  const isCurrentShapeCustom = useMemo(() => {
    const curRing = parts[selectedPartIndex]?.geojson_geometria?.coordinates?.[0];
    if (!curRing || curRing.length !== basePhysicalRing.length) return true;
    for (let i = 0; i < curRing.length; i++) {
      const p1 = curRing[i];
      const p2 = basePhysicalRing[i];
      if (!p1 || !p2 || p1[0] !== p2[0] || p1[1] !== p2[1]) return true;
    }
    return false;
  }, [parts, selectedPartIndex, basePhysicalRing]);

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-[96vw] sm:max-w-[96vw] w-[96vw] h-[95vh] max-h-[95vh] flex flex-col p-0 overflow-hidden rounded-2xl border border-border shadow-2xl bg-card">
        {/* Cabeçalho */}
        <DialogHeader className="p-4 sm:p-5 border-b border-border bg-card/80 shrink-0">
          <div className="flex flex-wrap items-center justify-between gap-3 pr-6">
            <div className="flex items-center gap-3">
              <div className="size-11 rounded-xl bg-primary/10 border border-primary/20 text-primary grid place-items-center shrink-0 shadow-xs">
                <Scissors className="size-5" />
              </div>
              <div>
                <DialogTitle className="text-lg font-bold text-foreground flex items-center gap-2 flex-wrap">
                  <span>
                    Shape da Cultura — {talhaoFisico?.codigo || "Pivô"}
                  </span>
                  {cicloNome && (
                    <Badge variant="outline" className="text-xs font-semibold bg-primary/10 text-primary border-primary/20">
                      {cicloNome}
                    </Badge>
                  )}
                  {safraNome && (
                    <Badge variant="outline" className="text-xs font-normal">
                      {safraNome}
                    </Badge>
                  )}
                  {isCurrentShapeCustom ? (
                    <Badge variant="outline" className="text-xs font-semibold bg-emerald-500/10 text-emerald-600 border-emerald-500/30 gap-1">
                      <Sparkles className="size-3" />
                      Shape Novo Vinculado
                    </Badge>
                  ) : (
                    <Badge variant="outline" className="text-xs font-medium bg-muted text-muted-foreground gap-1">
                      Shape Físico Original
                    </Badge>
                  )}
                </DialogTitle>
                <p className="text-xs text-muted-foreground mt-0.5">
                  {fazendaNome ? `${fazendaNome} • ` : ""}
                  Área Física Total do Pivô:{" "}
                  <strong className="text-foreground font-mono">
                    {physicalArea.toFixed(2)} ha
                  </strong>
                  {" • "}
                  {parts.length} cultura(s) no ciclo
                </p>
              </div>
            </div>

            {/* Totalizador de Área Dinâmico */}
            <div className="flex items-center gap-2.5 text-xs bg-muted/60 px-4 py-2 rounded-xl border border-border/70 shadow-xs">
              <span className="text-muted-foreground font-medium">Soma das Partes:</span>
              <strong className="text-foreground font-mono text-sm font-bold">
                {totalDividedArea.toFixed(2)} ha
              </strong>
              <span className="text-muted-foreground">/ {physicalArea.toFixed(2)} ha</span>
              {physicalArea > 0 && (
                <Badge
                  variant="outline"
                  className={`text-[11px] font-mono font-bold ${
                    Math.abs(totalDividedArea - physicalArea) < 0.5
                      ? "bg-emerald-500/10 text-emerald-600 border-emerald-500/20"
                      : "bg-amber-500/10 text-amber-600 border-amber-500/20"
                  }`}
                >
                  {((totalDividedArea / physicalArea) * 100).toFixed(0)}% do pivô
                </Badge>
              )}
            </div>
          </div>
        </DialogHeader>

        {/* Barra de Ferramentas */}
        <div className="p-3 border-b border-border bg-muted/30 flex flex-wrap items-center justify-between gap-3 text-xs shrink-0">
          <div className="flex items-center gap-2.5 flex-wrap">
            <span className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">
              Ferramentas:
            </span>

            {/* 1. Traçar Corte no Mapa (Clique e Arraste) */}
            <Button
              type="button"
              variant={splitMethod === "draw-cut" ? "default" : "outline"}
              size="sm"
              onClick={() => {
                setSplitMethod("draw-cut");
                setIsEditingVertices(false);
                toast.info("Modo de corte ativado! Clique e arraste cruzando a área para cortar.");
              }}
              className="h-8 text-xs font-semibold gap-1.5 cursor-pointer shadow-xs"
              title="Clique e arraste uma linha no mapa atravessando o talhão para cortar"
            >
              <Scissors className="size-3.5 text-destructive" />
              Traçar Corte no Mapa
            </Button>

            {/* 2. Arrastar Pontos */}
            <Button
              type="button"
              variant={isEditingVertices ? "default" : "outline"}
              size="sm"
              onClick={() => {
                const nextState = !isEditingVertices;
                setIsEditingVertices(nextState);
                if (nextState) {
                  setSplitMethod("custom");
                  toast.info("Marcadores azuis ativados! Arraste para mover, dê 2 cliques para remover ou 2 cliques em área vazia para adicionar ponto.");
                }
              }}
              className="h-8 text-xs font-semibold gap-1.5 cursor-pointer shadow-xs"
              title="Arraste vértices, dê 2 cliques para remover ou 2 cliques em área vazia para adicionar pontos"
            >
              <Hand className="size-3.5 text-primary" />
              {isEditingVertices ? "Concluir Ajuste de Pontos" : "Arrastar Pontos"}
            </Button>

            {/* 3. Reverter para Shape do Talhão Físico */}
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleRevertToPhysicalRing}
              className="h-8 text-xs font-semibold gap-1.5 cursor-pointer text-amber-700 dark:text-amber-400 border-amber-300 dark:border-amber-800 hover:bg-amber-50 dark:hover:bg-amber-950/40 shadow-xs"
              title="Descarta o shape customizado e restaura o contorno original do talhão físico"
            >
              <RotateCcw className="size-3.5 text-amber-600 dark:text-amber-400" />
              Reverter para Shape Físico
            </Button>
          </div>
        </div>

        {/* Corpo Principal: Mapa Interativo Grande à Esquerda e Painel de Talhões à Direita */}
        <div className="flex-1 min-h-0 flex flex-col md:flex-row overflow-hidden relative">
          {/* Mapa Leaflet de Alta Definição */}
          <div className="flex-1 h-full min-h-[450px] relative overflow-hidden bg-slate-950">
            <div
              ref={mapContainerRef}
              className="absolute inset-0 w-full h-full z-0 leaflet-container"
              style={{ width: "100%", height: "100%", minHeight: "450px" }}
            />

            {/* Retângulo de seleção em área com botão direito */}
            {selectionBox && (
              <div
                className="pointer-events-none absolute z-[900] border-2 border-dashed border-sky-400 bg-sky-500/20 rounded-xs"
                style={{
                  left: selectionBox.left,
                  top: selectionBox.top,
                  width: selectionBox.width,
                  height: selectionBox.height,
                }}
              />
            )}

            {/* Dica Flutuante no Topo do Mapa */}
            <div className="absolute top-3 left-3 z-[1000] bg-background/95 backdrop-blur-md p-3 rounded-xl border border-border shadow-xl flex items-center gap-3 text-xs max-w-md">
              {splitMethod === "draw-cut" ? (
                <div className="space-y-0.5">
                  <span className="font-bold text-destructive flex items-center gap-1.5">
                    <Scissors className="size-3.5" />
                    Corte Livre por Arrasto Ativo
                  </span>
                  <p className="text-[11px] text-muted-foreground">
                    Clique e arraste uma linha reta atravessando a área para cortar. Repita o traço quantas vezes quiser (ex: dividir em 3, 4 ou mais partes).
                  </p>
                </div>
              ) : isEditingVertices ? (
                <div className="space-y-1.5">
                  <span className="font-bold text-primary flex items-center gap-1.5">
                    <Hand className="size-3.5" />
                    Ajuste de Pontos Ativo
                  </span>
                  <p className="text-[11px] text-muted-foreground">
                    Arraste os círculos azuis • <strong>Botão direito + arrastar</strong> seleciona pontos e{" "}
                    <strong>Delete</strong> remove • <strong>2 cliques</strong> remove/adiciona.
                  </p>
                  {selectedIndices.size > 0 && (
                    <div className="flex items-center gap-2 pt-1">
                      <Button
                        type="button"
                        variant="destructive"
                        size="sm"
                        onClick={() => {
                          const toDel = Array.from(selectedIndices);
                          setSelectedIndices(new Set());
                          handleRemoveVertices(toDel);
                        }}
                        className="h-6 px-2 text-[11px] font-semibold gap-1 cursor-pointer"
                      >
                        <Trash2 className="size-3" />
                        Excluir {selectedIndices.size} selecionado(s) (Del)
                      </Button>
                    </div>
                  )}
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  <Layers className="size-4 text-primary shrink-0" />
                  <div>
                    <span className="font-bold text-foreground">
                      {parts.length > 1
                        ? `Divisão ativa em ${parts.length} partes`
                        : "Área da Cultura"}
                    </span>
                    <p className="text-[11px] text-muted-foreground">
                      {parts.length > 1
                        ? "Clique no mapa ou use o botão para inverter os lados."
                        : "Selecione 'Traçar Corte no Mapa' acima para dividir o talhão."}
                    </p>
                  </div>
                  {parts.length >= 2 && (
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={handleSwapSides}
                      className="h-7 px-2.5 text-xs font-semibold gap-1 ml-2 shadow-xs cursor-pointer border border-border"
                      title="Inverter lados das partes 1 e 2 no mapa"
                    >
                      <ArrowLeftRight className="size-3.5 text-primary" />
                      Inverter Lados (1 ⇄ 2)
                    </Button>
                  )}
                </div>
              )}
            </div>

            {/* Legenda das Partes no Canto Inferior do Mapa */}
            <div className="absolute bottom-3 left-3 z-[1000] bg-background/95 backdrop-blur-md px-3.5 py-2 rounded-xl border border-border shadow-xl flex items-center gap-3 flex-wrap">
              {parts.map((p, idx) => (
                <div
                  key={p.id || idx}
                  onClick={() => setSelectedPartIndex(idx)}
                  className={`flex items-center gap-1.5 cursor-pointer text-xs px-2.5 py-1 rounded-lg transition-all ${
                    idx === selectedPartIndex
                      ? "bg-primary/15 border border-primary/30 font-bold text-foreground shadow-2xs"
                      : "hover:bg-muted/80 text-muted-foreground"
                  }`}
                >
                  <span
                    className="size-3 rounded-full shrink-0 border border-white shadow-2xs"
                    style={{ backgroundColor: p.color }}
                  />
                  <span>
                    Parte {idx + 1} ({p.codigo}): {Number(p.area_ha || 0).toFixed(2)} ha
                  </span>
                  <span className="text-[10px] text-muted-foreground">({p.percentual}%)</span>
                </div>
              ))}
              {parts.length >= 2 && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={handleSwapSides}
                  className="h-6 px-2 text-[11px] font-semibold text-primary hover:bg-primary/10 gap-1 cursor-pointer ml-1"
                  title="Inverter lados geométricos das partes 1 e 2"
                >
                  <ArrowLeftRight className="size-3" />
                  Inverter Lados
                </Button>
              )}
            </div>
          </div>

          {/* Painel Lateral: Talhões Formados e Configurações */}
          <div className="w-full md:w-[400px] lg:w-[440px] xl:w-[480px] border-t md:border-t-0 md:border-l border-border bg-card flex flex-col shrink-0 overflow-hidden">
            <div className="p-3.5 border-b border-border bg-muted/40 flex items-center justify-between gap-2">
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-foreground flex items-center gap-1.5">
                  <Grid3x3 className="size-3.5 text-primary" />
                  {parts.length > 1 ? "Talhões Formados no Cadastro" : "Shape do Talhão / Cultura"}
                </h4>
                <p className="text-[11px] text-muted-foreground mt-0.5">
                  {parts.length > 1
                    ? "Clique em uma parte no mapa ou abaixo para atribuir o planejamento correspondente."
                    : "Geometria vinculada ao planejamento e talhão selecionado."}
                </p>
              </div>

              {parts.length >= 2 && (
                <div className="flex items-center gap-1 shrink-0">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleSwapSides}
                    className="h-7 px-2 text-[11px] font-semibold gap-1 bg-background hover:bg-muted text-primary border-primary/30 cursor-pointer shadow-2xs"
                    title="Inverter lados no mapa (troca os polígonos entre a Parte 1 e a Parte 2)"
                  >
                    <ArrowLeftRight className="size-3" />
                    Inverter Lados (1 ⇄ 2)
                  </Button>
                </div>
              )}
            </div>

            {/* Lista com Cards das Partes/Culturas Formadas */}
            <div className="flex-1 overflow-y-auto p-3.5 space-y-3">
              {parts.map((part, index) => {
                const isSelected = index === selectedPartIndex;
                const partColor = part.color || PART_COLORS[index % PART_COLORS.length] || "#10b981";
                const assignedPlanObj = part.planId
                  ? assignablePlans.find((ap) => ap.id === part.planId)
                  : undefined;
                const displayAreaHa = assignedPlanObj?.area_planejada_ha
                  ? Number(assignedPlanObj.area_planejada_ha)
                  : Number(part.area_ha || 0);

                return (
                  <Card
                    key={part.id || index}
                    ref={(el) => {
                      partCardRefs.current[index] = el;
                    }}
                    onClick={() => setSelectedPartIndex(index)}
                    className={`border transition-all cursor-pointer overflow-hidden ${
                      isSelected
                        ? "border-primary/80 ring-2 ring-primary/20 shadow-md bg-card"
                        : "border-border/70 hover:border-border bg-card/50"
                    }`}
                  >
                    {/* Barra de Título do Card */}
                    <div
                      className="px-3.5 py-2 flex items-center justify-between border-b border-border/60"
                      style={{ borderLeft: `5px solid ${partColor}` }}
                    >
                      <div className="flex items-center gap-2">
                        <span
                          className="size-3.5 rounded-full shrink-0 border border-white shadow-2xs"
                          style={{ backgroundColor: partColor }}
                        />
                        <span className="font-bold text-xs text-foreground">
                          {parts.length > 1 ? `Parte ${index + 1} (${part.percentual}%)` : (part.codigo || "Talhão Integral")}
                        </span>
                      </div>

                      <div className="flex items-center gap-2">
                        {parts.length >= 2 && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleSwapSides();
                            }}
                            className="h-5 px-1.5 text-[10px] text-muted-foreground hover:text-primary gap-1 cursor-pointer hover:bg-primary/10 rounded"
                            title="Inverter polígono deste talhão com o outro lado"
                          >
                            <ArrowLeftRight className="size-2.5" />
                            Inverter Lado
                          </Button>
                        )}
                        <span className="font-mono text-xs font-bold text-foreground">
                          {displayAreaHa.toFixed(2)} ha
                        </span>
                      </div>
                    </div>

                    <CardContent className="p-3.5 space-y-3 text-xs">
                      {/* Seletor para atribuir qual planejamento pertence a esta parte */}
                      {assignablePlans.length > 0 && (
                        <div className="space-y-1" onClick={(e) => e.stopPropagation()}>
                          <Label className="text-[11px] font-semibold text-primary flex items-center gap-1">
                            <Layers className="size-3" />
                            Planejamento Atribuído a esta Parte
                          </Label>
                          <SearchableFilterSelect
                            label="Planejamento"
                            placeholder="Selecione o planejamento..."
                            searchPlaceholder="Buscar por talhão, cultura ou variedade..."
                            singleSelect={true}
                            hideAllOption={true}
                            options={assignablePlans.map((ap) => {
                              const pt = ap.pivo_talhao
                                ? pivotsTalhao.find((item) => item.id === ap.pivo_talhao)
                                : undefined;
                              const codeLabel =
                                pt?.codigo || ap.pivo_talhao_codigo || ap.talhao_codigo || talhaoFisico?.codigo || "Talhão";
                              const varLabel = ap.variedade_descricao ? ` · ${ap.variedade_descricao}` : "";
                              const areaLabel = ap.area_planejada_ha
                                ? ` (${Number(ap.area_planejada_ha).toFixed(2)} ha)`
                                : "";
                              return {
                                id: ap.id,
                                label: `${codeLabel} — ${ap.cultura_nome || "Cultura"}${varLabel}${areaLabel}`,
                              };
                            })}
                            selectedIds={part.planId ? [part.planId] : []}
                            onChange={(ids) => handleAssignPlanToPart(index, ids[0] || "")}
                            className="h-8 text-xs w-full"
                          />
                        </div>
                      )}

                      {/* Código do Talhão e Área em Hectares */}
                      {(() => {
                        const existingPivotDivisions = divisionOnlyMode
                          ? pivotsTalhao
                              .filter(
                                (pt) =>
                                  String(pt.fazenda) === String(talhaoFisico?.fazenda) &&
                                  ((pt.pivo_fisico && String(pt.pivo_fisico) === String(talhaoFisico?.id)) ||
                                    (pt.pivo_fisico_codigo &&
                                      pt.pivo_fisico_codigo.trim().toUpperCase() ===
                                        (talhaoFisico?.codigo || "").trim().toUpperCase()))
                              )
                              .sort((a, b) =>
                                (a.codigo || "").localeCompare(b.codigo || "", "pt-BR", {
                                  numeric: true,
                                  sensitivity: "base",
                                })
                              )
                          : [];

                        return (
                          <>
                            {divisionOnlyMode && parts.length >= 2 && existingPivotDivisions.length > 0 && (
                              <div className="space-y-1" onClick={(e) => e.stopPropagation()}>
                                <Label className="text-[11px] font-semibold text-primary flex items-center gap-1">
                                  <Grid3x3 className="size-3" />
                                  Vincular a Talhão Existente ou Criar Novo
                                </Label>
                                <SearchableFilterSelect
                                  label="Talhão"
                                  placeholder="Novo talhão (sequência automática)"
                                  searchPlaceholder="Buscar divisão existente..."
                                  singleSelect={true}
                                  hideAllOption={true}
                                  options={[
                                    { id: "__NEW__", label: "+ Novo Talhão (sequência automática)" },
                                    ...existingPivotDivisions.map((pt) => ({
                                      id: pt.id,
                                      label: `${pt.codigo}${pt.area_ha ? ` (${Number(pt.area_ha).toFixed(2)} ha)` : ""}`,
                                    })),
                                  ]}
                                  selectedIds={[part.pivo_talhao_id || "__NEW__"]}
                                  onChange={(ids) => {
                                    const chosen = ids[0] || "__NEW__";
                                    if (chosen === "__NEW__") {
                                      const suffixLetters = ["A", "B", "C", "D", "E", "F", "G", "H"];
                                      const seqCode = formatDivisionCode(
                                        talhaoFisico?.codigo || "TALHAO",
                                        suffixLetters[index] || `${index + 1}`
                                      );
                                      updatePartField(index, "pivo_talhao_id", null);
                                      updatePartField(index, "codigo", seqCode);
                                      updatePartField(index, "nome", seqCode);
                                      return;
                                    }
                                    const pt = existingPivotDivisions.find((item) => item.id === chosen);
                                    if (pt) {
                                      updatePartField(index, "pivo_talhao_id", pt.id);
                                      updatePartField(index, "codigo", pt.codigo.trim().toUpperCase());
                                      updatePartField(index, "nome", pt.codigo.trim().toUpperCase());
                                      if (pt.area_ha) {
                                        updatePartField(index, "area_ha", Number(pt.area_ha));
                                      }
                                    }
                                  }}
                                  className="h-8 text-xs w-full"
                                />
                              </div>
                            )}

                            <div className="grid grid-cols-2 gap-2.5">
                              <div className="space-y-1" onClick={(e) => e.stopPropagation()}>
                                <Label className="text-[11px] font-semibold text-muted-foreground">
                                  Código do Talhão
                                </Label>
                                <div className="h-8 px-2.5 rounded-md border border-border/70 bg-muted/50 flex items-center text-xs font-mono font-bold text-foreground select-none">
                                  {part.codigo || "—"}
                                </div>
                              </div>

                              <div className="space-y-1" onClick={(e) => e.stopPropagation()}>
                                <Label className="text-[11px] font-semibold text-muted-foreground">
                                  Área (ha)
                                </Label>
                                {divisionOnlyMode ? (
                                  <Input
                                    type="number"
                                    step="0.01"
                                    min="0"
                                    value={part.area_ha}
                                    onChange={(e) => {
                                      const val = Number(e.target.value) || 0;
                                      updatePartField(index, "area_ha", val);
                                      if (physicalArea > 0) {
                                        updatePartField(index, "percentual", Math.round((val / physicalArea) * 100));
                                      }
                                    }}
                                    className="h-8 text-xs font-mono font-bold bg-background text-right"
                                  />
                                ) : (
                                  <div className="h-8 px-2.5 rounded-md border border-border/70 bg-muted/50 flex items-center justify-end text-xs font-mono font-bold text-foreground select-none">
                                    {displayAreaHa.toFixed(2)} ha
                                  </div>
                                )}
                              </div>
                            </div>

                            {/* Cultura e Variedade Vinculadas (Somente Leitura — exibidas quando há planejamento) */}
                            {!divisionOnlyMode && (
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                <div className="space-y-1">
                                  <Label className="text-[11px] font-semibold text-muted-foreground flex items-center gap-1">
                                    <Sprout className="size-3 text-primary" />
                                    Cultura
                                  </Label>
                                  <div
                                    className="h-8 px-2.5 rounded-md border border-border/70 bg-muted/50 flex items-center text-xs font-semibold text-foreground truncate select-none"
                                    title={part.cultura_nome || "Sem cultura"}
                                  >
                                    <span className="truncate">{part.cultura_nome || "—"}</span>
                                  </div>
                                </div>

                                <div className="space-y-1">
                                  <Label className="text-[11px] font-semibold text-muted-foreground flex items-center gap-1">
                                    <Dna className="size-3 text-muted-foreground" />
                                    Variedade
                                  </Label>
                                  <div
                                    className="h-8 px-2.5 rounded-md border border-border/70 bg-muted/50 flex items-center text-xs font-medium text-foreground truncate select-none"
                                    title={part.variedade_descricao || "Sem variedade"}
                                  >
                                    <span className="truncate">{part.variedade_descricao || "—"}</span>
                                  </div>
                                </div>
                              </div>
                            )}
                          </>
                        );
                      })()}

                      {/* Upload de KML próprio */}
                      <div className="pt-1 flex items-center justify-between text-[11px]">
                        <label className="cursor-pointer text-primary hover:underline flex items-center gap-1 font-semibold">
                          <Upload className="size-3" />
                          <span>Subir KML próprio</span>
                          <input
                            type="file"
                            accept=".kml"
                            className="hidden"
                            onChange={(e) => handlePartKmlUpload(index, e)}
                          />
                        </label>

                        {part.pivo_talhao_id && (
                          <Badge variant="outline" className="text-[10px] bg-muted/60">
                            Talhão já cadastrado
                          </Badge>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          </div>
        </div>

        {/* Rodapé com Confirmação e Salvamento */}
        <DialogFooter className="p-4 border-t border-border bg-card/80 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1.5 text-xs">
              <label className="text-[11px] font-semibold text-muted-foreground whitespace-nowrap">
                Vigência a partir de (opcional):
              </label>
              <Input
                type="date"
                value={vigenciaInicioDivisao}
                onChange={(e) => setVigenciaInicioDivisao(e.target.value)}
                className="h-7 w-36 text-[11px] bg-background px-2"
                title="Se informado, cria nova vigência preservando o shape anterior no histórico"
              />
            </div>
            <div className="text-xs text-muted-foreground hidden lg:flex items-center gap-1.5">
              <CheckCircle2 className="size-3.5 text-primary shrink-0" />
              <span>
                Os talhões são sincronizados com o Gantt e Mapa.
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 ml-auto">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onClose}
              disabled={isSubmitting}
              className="cursor-pointer"
            >
              Cancelar
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={handleSaveAll}
              disabled={
                isSubmitting ||
                (divisionOnlyMode &&
                  (parts.length < 2 ||
                    parts.some(
                      (p) =>
                        p.codigo.trim().toUpperCase() ===
                        (talhaoFisico?.codigo || "").trim().toUpperCase()
                    )))
              }
              className="font-semibold gap-1.5 bg-primary hover:bg-primary/90 text-primary-foreground shadow-xs cursor-pointer disabled:opacity-50"
            >
              <Check className="size-4" />
              {isSubmitting
                ? "Salvando Divisões..."
                : divisionOnlyMode && parts.length < 2
                ? "Trace um Corte para Dividir"
                : parts.length > 1
                ? `Confirmar e Salvar ${parts.length} Talhões`
                : "Salvar Shape da Cultura"}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
