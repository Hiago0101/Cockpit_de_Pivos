import React, { useState, useEffect, useMemo, useRef } from "react";
import L from "leaflet";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Hand, RotateCcw, Check, Loader2, Layers, Scissors, Info, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { api, type Field } from "@/services/api";
import { calculateCentroidAndBbox } from "@/lib/kml-parser";
import { insertVertexAtNearestEdge } from "@/lib/polygon-edit";
import { slicePolygonWithLine, PART_COLORS } from "@/lib/polygon-splitter";
import { useVertexBoxSelection } from "@/hooks/useVertexBoxSelection";

export interface FieldShapeModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  field: Field;
  fazendaNome?: string | null | undefined;
}

function ensureClosed(ring: [number, number][]): [number, number][] {
  if (!ring || ring.length < 3) return ring;
  const pts = [...ring];
  const f = pts[0]!;
  const l = pts[pts.length - 1]!;
  if (f[0] !== l[0] || f[1] !== l[1]) {
    pts.push([f[0], f[1]]);
  }
  return pts;
}

function extractBodies(field: Field): [number, number][][] {
  const geom = field.geojson_geometria;
  if (geom?.type === "MultiPolygon" && Array.isArray(geom.coordinates)) {
    const list: [number, number][][] = [];
    for (const poly of geom.coordinates) {
      if (Array.isArray(poly) && Array.isArray(poly[0]) && poly[0].length >= 3) {
        list.push(poly[0].map((pt: any) => [Number(pt[0]), Number(pt[1])]));
      }
    }
    if (list.length > 0) return list;
  }
  if (geom?.type === "Polygon" && Array.isArray(geom.coordinates?.[0]) && geom.coordinates[0].length >= 3) {
    return [geom.coordinates[0].map((pt: any) => [Number(pt[0]), Number(pt[1])])];
  }

  const lat = Number(field.centroide_lat) || -18.096;
  const lon = Number(field.centroide_lon) || -46.497;
  const ring: [number, number][] = [];
  for (let i = 0; i <= 36; i++) {
    const rad = (i * 10 * Math.PI) / 180;
    ring.push([lon + 0.004 * Math.cos(rad), lat + 0.004 * Math.sin(rad)]);
  }
  return [ring];
}

export function FieldShapeModal({ isOpen, onClose, onSuccess, field, fazendaNome }: FieldShapeModalProps) {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const polyGroupRef = useRef<L.LayerGroup | null>(null);
  const markersGroupRef = useRef<L.LayerGroup | null>(null);
  const cutLineGroupRef = useRef<L.LayerGroup | null>(null);
  const initialBodiesRef = useRef<[number, number][][]>([]);

  const [mapReady, setMapReady] = useState(0);
  const [bodies, setBodies] = useState<[number, number][][]>([]);
  const [activeBodyIndex, setActiveBodyIndex] = useState<number>(0);
  const [isEditingVertices, setIsEditingVertices] = useState(false);
  const [isDrawingCut, setIsDrawingCut] = useState(false);
  const [areaHa, setAreaHa] = useState<string>(field.area_ha ? String(field.area_ha) : "");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const bodiesRef = useRef(bodies);
  bodiesRef.current = bodies;

  const activeBodyIndexRef = useRef(activeBodyIndex);
  activeBodyIndexRef.current = activeBodyIndex;

  const isEditingRef = useRef(isEditingVertices);
  isEditingRef.current = isEditingVertices;

  const isDrawingCutRef = useRef(isDrawingCut);
  isDrawingCutRef.current = isDrawingCut;

  // Carrega corpos iniciais
  useEffect(() => {
    if (!isOpen) return;
    const b = extractBodies(field);
    initialBodiesRef.current = b.map((poly) => poly.map((pt) => [pt[0], pt[1]] as [number, number]));
    setBodies(b);
    setActiveBodyIndex(0);
    setAreaHa(field.area_ha ? String(field.area_ha) : "");
    setIsEditingVertices(false);
    setIsDrawingCut(false);
  }, [isOpen, field]);

  // Inicializa mapa Leaflet
  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    let timer: any = null;

    const setup = () => {
      if (cancelled) return;
      const el = mapContainerRef.current;
      if (!el || el.clientWidth === 0) {
        timer = setTimeout(setup, 60);
        return;
      }
      const map = L.map(el, { zoomControl: false, doubleClickZoom: false, center: [-18.096, -46.497], zoom: 15 });
      map.doubleClickZoom.disable();
      L.control.zoom({ position: "bottomright" }).addTo(map);

      L.tileLayer(
        "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
        { maxZoom: 19, attribution: "Esri World Imagery" }
      ).addTo(map);

      L.tileLayer(
        "https://services.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}",
        { maxZoom: 19, opacity: 0.85 }
      ).addTo(map);

      polyGroupRef.current = L.layerGroup().addTo(map);
      markersGroupRef.current = L.layerGroup().addTo(map);
      cutLineGroupRef.current = L.layerGroup().addTo(map);
      mapInstanceRef.current = map;

      // Fit bounds inicial
      try {
        const b = extractBodies(field);
        const allPts: [number, number][] = [];
        b.forEach((poly) => poly.forEach((pt) => allPts.push([pt[1], pt[0]])));
        const bounds = L.latLngBounds(allPts);
        if (bounds.isValid()) map.fitBounds(bounds, { padding: [40, 40], maxZoom: 16 });
      } catch {}

      // Duplo clique no mapa: quando editando pontos, adiciona ponto na aresta mais próxima do corpo ativo
      map.on("dblclick", (ev: L.LeafletMouseEvent) => {
        if (!isEditingRef.current) return;
        const currentBodies = bodiesRef.current;
        const targetIdx = activeBodyIndexRef.current;
        const currentRing = currentBodies[targetIdx];
        if (!currentRing || currentRing.length < 3) return;

        const updated = insertVertexAtNearestEdge(currentRing, [ev.latlng.lng, ev.latlng.lat]);
        setBodies((prev) => {
          const next = [...prev];
          next[targetIdx] = updated;
          return next;
        });
        toast.success("Novo ponto adicionado na aresta!");
      });

      setMapReady((v) => v + 1);
      setTimeout(() => map.invalidateSize(), 100);
      setTimeout(() => map.invalidateSize(), 400);
    };

    setup();

    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
      }
      polyGroupRef.current = null;
      markersGroupRef.current = null;
      cutLineGroupRef.current = null;
    };
  }, [isOpen]);

  // Ferramenta: Traçar Corte no Mapa por arrasto
  useEffect(() => {
    if (!mapInstanceRef.current) return;
    const map = mapInstanceRef.current;

    if (!isDrawingCut) {
      map.dragging.enable();
      if (mapContainerRef.current) mapContainerRef.current.style.cursor = "";
      return;
    }

    map.dragging.disable();
    if (mapContainerRef.current) mapContainerRef.current.style.cursor = "crosshair";

    let isMouseDown = false;
    let startPt: [number, number] | null = null;
    let tempLine: L.Polyline | null = null;

    const onMouseDown = (e: L.LeafletMouseEvent) => {
      isMouseDown = true;
      startPt = [e.latlng.lng, e.latlng.lat];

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
      if (!isMouseDown || !startPt || !tempLine) return;
      tempLine.setLatLngs([
        [startPt[1], startPt[0]],
        [e.latlng.lat, e.latlng.lng],
      ]);
    };

    const onMouseUp = (e: L.LeafletMouseEvent) => {
      if (!isMouseDown || !startPt) return;
      isMouseDown = false;
      const endPt: [number, number] = [e.latlng.lng, e.latlng.lat];

      if (tempLine) {
        tempLine.remove();
        tempLine = null;
      }

      const dx = endPt[0] - startPt[0];
      const dy = endPt[1] - startPt[1];
      const dist = Math.hypot(dx, dy);

      if (dist < 0.0003) {
        toast.info("Clique e arraste cruzando o talhão para traçar a linha de corte.");
        return;
      }

      // Estende a linha para garantir interseção completa
      const extP1: [number, number] = [startPt[0] - dx * 3, startPt[1] - dy * 3];
      const extP2: [number, number] = [endPt[0] + dx * 3, endPt[1] + dy * 3];

      const currentBodies = bodiesRef.current;
      let targetIdx = activeBodyIndexRef.current;
      const targetBody = currentBodies[targetIdx];
      let res = targetBody
        ? slicePolygonWithLine(targetBody, extP1, extP2)
        : null;

      // Se o corpo ativo não for cortado por essa linha, testa todos os outros corpos existentes
      if (!res || res.sideA.length < 3 || res.sideB.length < 3) {
        for (let i = 0; i < currentBodies.length; i++) {
          const bodyItem = currentBodies[i];
          if (!bodyItem) continue;
          const testRes = slicePolygonWithLine(bodyItem, extP1, extP2);
          if (testRes.sideA.length >= 3 && testRes.sideB.length >= 3) {
            targetIdx = i;
            res = testRes;
            break;
          }
        }
      }

      if (!res || res.sideA.length < 3 || res.sideB.length < 3) {
        toast.warning(
          "A linha de corte precisa atravessar completamente uma das partes do talhão para dividi-la."
        );
        return;
      }

      // Divide o corpo alvo em 2 partes
      const nextBodies = [...currentBodies];
      nextBodies.splice(targetIdx, 1, res.sideA, res.sideB);
      setBodies(nextBodies);
      setActiveBodyIndex(targetIdx);
      toast.success(
        `Talhão cortado com sucesso! Agora dividido em ${nextBodies.length} corpos.`
      );
    };

    map.on("mousedown", onMouseDown);
    map.on("mousemove", onMouseMove);
    map.on("mouseup", onMouseUp);

    return () => {
      map.off("mousedown", onMouseDown);
      map.off("mousemove", onMouseMove);
      map.off("mouseup", onMouseUp);
      if (tempLine) tempLine.remove();
      map.dragging.enable();
      if (mapContainerRef.current) mapContainerRef.current.style.cursor = "";
    };
  }, [isDrawingCut]);

  // Remover um ou mais vértices
  const handleRemoveVertices = (bodyIdx: number, vertexIndices: number[]) => {
    if (vertexIndices.length === 0) return;
    const indexSet = new Set(vertexIndices);
    setBodies((prev) => {
      const next = [...prev];
      const currentRing = next[bodyIdx];
      if (!currentRing) return prev;

      const first = currentRing[0]!;
      const last = currentRing[currentRing.length - 1]!;
      const closed = first[0] === last[0] && first[1] === last[1];
      const open = closed ? currentRing.slice(0, -1) : [...currentRing];

      const remaining = open.filter((_, i) => !indexSet.has(i));
      if (remaining.length < 3) {
        toast.warning("O polígono precisa de no mínimo 3 pontos.");
        return prev;
      }

      if (closed) remaining.push([remaining[0]![0], remaining[0]![1]]);
      next[bodyIdx] = remaining;
      return next;
    });
  };

  const activeVertices = useMemo<[number, number][]>(() => {
    const ring = bodies[activeBodyIndex];
    if (!ring || ring.length === 0) return [];
    const first = ring[0]!;
    const last = ring[ring.length - 1]!;
    const closed = first[0] === last[0] && first[1] === last[1];
    return closed ? ring.slice(0, -1) : ring;
  }, [bodies, activeBodyIndex]);

  const { selectedIndices, setSelectedIndices, selectionBox } = useVertexBoxSelection({
    map: mapInstanceRef.current,
    mapReady,
    enabled: isEditingVertices,
    vertices: activeVertices,
    onDeleteSelected: (indices) => {
      handleRemoveVertices(activeBodyIndexRef.current, indices);
    },
  });

  // Renderiza polígonos e vértices
  useEffect(() => {
    const map = mapInstanceRef.current;
    const polyGroup = polyGroupRef.current;
    const markersGroup = markersGroupRef.current;
    if (!mapReady || !map || !polyGroup || !markersGroup) return;

    polyGroup.clearLayers();
    markersGroup.clearLayers();
    if (bodies.length === 0) return;

    bodies.forEach((bodyRing, bIdx) => {
      if (bodyRing.length < 3) return;
      const latLngs = bodyRing.map((p) => [p[1], p[0]] as [number, number]);
      const isCurrentActive = bIdx === activeBodyIndex;
      const color = PART_COLORS[bIdx % PART_COLORS.length] || "#10b981";

      const poly = L.polygon(latLngs, {
        color: isCurrentActive ? "#38bdf8" : color,
        weight: isCurrentActive ? 4 : 2.5,
        fillColor: color,
        fillOpacity: isCurrentActive ? 0.5 : 0.35,
      }).addTo(polyGroup);

      poly.on("click", (e) => {
        L.DomEvent.stopPropagation(e as any);
        setActiveBodyIndex(bIdx);
      });

      // Se estamos editando vértices, cria marcadores para o corpo ativo
      if (isEditingVertices && isCurrentActive) {
        const first = bodyRing[0]!;
        const last = bodyRing[bodyRing.length - 1]!;
        const closed = first[0] === last[0] && first[1] === last[1];
        const count = closed ? bodyRing.length - 1 : bodyRing.length;
        const temp = [...latLngs];

        for (let idx = 0; idx < count; idx++) {
          const pt = bodyRing[idx]!;
          const isSelected = selectedIndices.has(idx);
          const marker = L.marker([pt[1], pt[0]], {
            draggable: true,
            zIndexOffset: isSelected ? 600 : 100,
            icon: L.divIcon({
              className: "field-vertex-marker",
              html: isSelected
                ? `<div style="width:16px;height:16px;background:#ef4444;border:2.5px solid #fff;border-radius:50%;box-shadow:0 0 0 3px rgba(239,68,68,0.45),0 2px 5px rgba(0,0,0,.6);cursor:grab;"></div>`
                : `<div style="width:14px;height:14px;background:#2563eb;border:2.5px solid #fff;border-radius:50%;box-shadow:0 1px 4px rgba(0,0,0,.5);cursor:grab;"></div>`,
              iconSize: isSelected ? [16, 16] : [14, 14],
              iconAnchor: isSelected ? [8, 8] : [7, 7],
            }),
          }).addTo(markersGroup);

          marker.on("dblclick", (ev: L.LeafletMouseEvent) => {
            if (ev.originalEvent) {
              L.DomEvent.stopPropagation(ev.originalEvent);
              L.DomEvent.preventDefault(ev.originalEvent);
            }
            handleRemoveVertices(bIdx, [idx]);
          });

          marker.on("dragstart", () => map.dragging.disable());
          marker.on("drag", (ev) => {
            const pos = ev.target.getLatLng();
            temp[idx] = [pos.lat, pos.lng];
            if (idx === 0 && closed) temp[temp.length - 1] = [pos.lat, pos.lng];
            poly.setLatLngs([temp]);
          });
          marker.on("dragend", (ev) => {
            map.dragging.enable();
            const pos = ev.target.getLatLng();
            setBodies((prev) => {
              const target = prev[bIdx];
              if (!target) return prev;
              const next = [...prev];
              const cur = [...target];
              cur[idx] = [pos.lng, pos.lat];
              if (idx === 0 && closed) cur[cur.length - 1] = [pos.lng, pos.lat];
              next[bIdx] = cur;
              return next;
            });
          });
        }
      }
    });
  }, [mapReady, bodies, activeBodyIndex, isEditingVertices, selectedIndices]);

  const handleRevert = () => {
    const orig = initialBodiesRef.current.map((poly) =>
      poly.map((pt) => [pt[0], pt[1]] as [number, number])
    );
    setBodies(orig);
    setActiveBodyIndex(0);
    setIsEditingVertices(false);
    setIsDrawingCut(false);
    toast.success("Shape restaurado para o formato original!");
  };

  const handleSave = async () => {
    if (bodies.length === 0 || bodies.some((b) => b.length < 3)) {
      toast.error("O polígono precisa ter no mínimo 3 pontos válidos em cada corpo.");
      return;
    }

    const closedBodies = bodies.map((b) => ensureClosed(b));
    const firstPoly = closedBodies[0]!;
    const { center } = calculateCentroidAndBbox(firstPoly);

    setIsSubmitting(true);
    try {
      const payload: Partial<Field> = {
        geojson_geometria:
          closedBodies.length > 1
            ? ({
                type: "MultiPolygon",
                coordinates: closedBodies.map((b) => [b]),
              } as any)
            : ({
                type: "Polygon",
                coordinates: [firstPoly],
              } as any),
        centroide_lat: center[0],
        centroide_lon: center[1],
      };
      if (Number(areaHa) > 0) payload.area_ha = Number(areaHa);

      await api.updateField(field.id, payload);
      toast.success(`Shape do talhão físico "${field.codigo}" salvo com sucesso!`);
      onSuccess();
      onClose();
    } catch (err: any) {
      toast.error(err?.message || "Erro ao salvar shape do talhão físico.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-[96vw] sm:max-w-[96vw] w-[96vw] h-[95vh] max-h-[95vh] flex flex-col p-0 overflow-hidden rounded-2xl border border-border shadow-2xl bg-card">
        <DialogHeader className="p-4 sm:p-5 border-b border-border bg-card/80 shrink-0">
          <div className="flex items-center gap-3 pr-6">
            <div className="size-11 rounded-xl bg-primary/10 border border-primary/20 text-primary grid place-items-center shrink-0">
              <Scissors className="size-5" />
            </div>
            <div>
              <DialogTitle className="text-lg font-bold text-foreground flex items-center gap-2">
                Shape do Talhão Físico — {field.codigo}
                {bodies.length > 1 && (
                  <Badge variant="outline" className="text-xs bg-primary/10 text-primary border-primary/20">
                    {bodies.length} Corpos
                  </Badge>
                )}
              </DialogTitle>
              <p className="text-xs text-muted-foreground mt-0.5">
                {fazendaNome ? `${fazendaNome} • ` : ""}
                {field.descricao || field.nome || ""}
              </p>
            </div>
          </div>
        </DialogHeader>

        {/* Barra de Ferramentas */}
        <div className="p-3 border-b border-border bg-muted/30 flex flex-wrap items-center gap-2.5 text-xs shrink-0">
          <span className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">
            Ferramentas:
          </span>

          <Button
            type="button"
            variant={isDrawingCut ? "default" : "outline"}
            size="sm"
            onClick={() => {
              setIsDrawingCut((v) => !v);
              setIsEditingVertices(false);
            }}
            className="h-8 text-xs font-semibold gap-1.5 cursor-pointer shadow-xs"
          >
            <Scissors className="size-3.5" />
            {isDrawingCut ? "Cancelando Traçado..." : "Traçar Corte no Mapa"}
          </Button>

          <Button
            type="button"
            variant={isEditingVertices ? "default" : "outline"}
            size="sm"
            onClick={() => {
              setIsEditingVertices((v) => !v);
              setIsDrawingCut(false);
            }}
            className="h-8 text-xs font-semibold gap-1.5 cursor-pointer shadow-xs"
          >
            <Hand className="size-3.5" />
            {isEditingVertices ? "Concluir Ajuste de Pontos" : "Arrastar Pontos"}
          </Button>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleRevert}
            className="h-8 text-xs font-semibold gap-1.5 cursor-pointer text-amber-700 dark:text-amber-400 border-amber-300 dark:border-amber-800 hover:bg-amber-50 dark:hover:bg-amber-950/40 shadow-xs"
          >
            <RotateCcw className="size-3.5" />
            Reverter
          </Button>
        </div>

        <div className="flex-1 min-h-0 flex flex-col md:flex-row overflow-hidden">
          <div className="flex-1 h-full min-h-[450px] relative overflow-hidden bg-slate-950">
            <div
              ref={mapContainerRef}
              className="absolute inset-0 w-full h-full z-0"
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

            {/* Guia contextual flutuante */}
            <div className="absolute top-3 left-3 z-[1000] bg-background/95 backdrop-blur-md p-3 rounded-xl border border-border shadow-xl text-xs max-w-md">
              {isDrawingCut ? (
                <div className="space-y-0.5">
                  <span className="font-bold text-destructive flex items-center gap-1.5">
                    <Scissors className="size-3.5" />
                    Corte Livre Ativo
                  </span>
                  <p className="text-[11px] text-muted-foreground">
                    Clique e arraste uma linha reta atravessando o talhão para dividi-lo. Repita quantas vezes quiser (ex: dividir em 4).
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
                          handleRemoveVertices(activeBodyIndex, toDel);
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
                  <span className="font-bold text-foreground">
                    {bodies.length > 1 ? `${bodies.length} Corpos de Talhão Físico` : "Área do Talhão Físico"}
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Painel Lateral */}
          <div className="w-full md:w-[320px] border-t md:border-t-0 md:border-l border-border bg-card p-4 space-y-4 text-xs shrink-0 overflow-y-auto">
            <div className="flex items-center justify-between">
              <span className="font-bold text-foreground">{field.codigo}</span>
              <Badge variant="outline" className="font-mono text-[11px]">
                Talhão Físico
              </Badge>
            </div>

            <div className="space-y-1">
              <Label className="text-[11px] font-semibold text-muted-foreground">Área Total (ha)</Label>
              <Input
                type="number"
                step="0.01"
                value={areaHa}
                onChange={(e) => setAreaHa(e.target.value)}
                className="h-8 text-xs font-mono font-bold text-right"
              />
            </div>

            {bodies.length > 1 && (
              <div className="space-y-2 border-t border-border/60 pt-3">
                <Label className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">
                  Corpos do Talhão ({bodies.length}):
                </Label>
                <div className="space-y-1.5">
                  {bodies.map((b, idx) => {
                    const color = PART_COLORS[idx % PART_COLORS.length] || "#10b981";
                    const isSelected = idx === activeBodyIndex;
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setActiveBodyIndex(idx)}
                        className={`w-full p-2 rounded-lg border text-left flex items-center justify-between transition-all cursor-pointer ${
                          isSelected
                            ? "border-primary bg-primary/10 font-bold text-foreground"
                            : "border-border/80 hover:bg-muted/40 text-muted-foreground"
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <span
                            className="size-3 rounded-full shrink-0"
                            style={{ backgroundColor: color }}
                          />
                          <span>Corpo {idx + 1}</span>
                        </div>
                        <span className="text-[10px] font-mono">
                          {b.length} pontos
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>

        <DialogFooter className="p-4 border-t border-border bg-card/80 flex items-center gap-2 shrink-0">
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
            onClick={handleSave}
            disabled={isSubmitting}
            className="font-semibold gap-1.5 cursor-pointer"
          >
            {isSubmitting ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />}
            Salvar Shape
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
