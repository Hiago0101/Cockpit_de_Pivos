import React, { useEffect, useRef } from "react";
import L from "leaflet";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ExternalLink, MapPin, Compass, Scissors } from "lucide-react";

export interface KmlPreviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  kmlNome?: string | null | undefined;
  areaHa?: number | null | undefined;
  center?: [number, number] | null | undefined;
  geojsonGeometria?: any;
  fazendaNome?: string | null | undefined;
  onEditShape?: () => void;
}

export function KmlPreviewModal({
  isOpen,
  onClose,
  title,
  kmlNome,
  areaHa,
  center,
  geojsonGeometria,
  fazendaNome,
  onEditShape,
}: KmlPreviewModalProps) {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);

  useEffect(() => {
    if (!isOpen || !mapContainerRef.current) return;

    // Se já existir, remove antes de recriar
    if (mapInstanceRef.current) {
      mapInstanceRef.current.remove();
      mapInstanceRef.current = null;
    }

    const defaultCenter = center || [-18.35, -46.5];

    const map = L.map(mapContainerRef.current, {
      center: defaultCenter,
      zoom: 14,
      zoomControl: false,
    });

    L.control.zoom({ position: "bottomright" }).addTo(map);

    // Satélite Esri
    L.tileLayer(
      "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
      {
        maxZoom: 19,
        attribution: "Esri World Imagery",
      }
    ).addTo(map);

    // Rótulos transparentes
    L.tileLayer(
      "https://services.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}",
      { maxZoom: 19, opacity: 0.85 }
    ).addTo(map);

    // Renderiza geometria do polígono se presente
    if (geojsonGeometria) {
      try {
        const geoLayer = L.geoJSON(geojsonGeometria, {
          style: {
            color: "#10b981",
            weight: 3,
            fillColor: "#10b981",
            fillOpacity: 0.45,
          },
        }).addTo(map);

        const bounds = geoLayer.getBounds();
        if (bounds.isValid()) {
          map.fitBounds(bounds, { padding: [40, 40] });
        }
      } catch (err) {
        console.warn("Erro ao renderizar geometria GeoJSON:", err);
      }
    }

    mapInstanceRef.current = map;

    // Timeout para garantir que o container do Dialog tenha dimensões corretas
    const timer = setTimeout(() => {
      map.invalidateSize();
    }, 150);

    return () => {
      clearTimeout(timer);
      map.remove();
      mapInstanceRef.current = null;
    };
  }, [isOpen, center, geojsonGeometria]);

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-3xl overflow-hidden p-0 rounded-2xl border border-border">
        <DialogHeader className="p-4 sm:p-5 border-b border-border bg-card/60">
          <div className="flex items-center justify-between pr-6">
            <div className="flex items-center gap-2.5">
              <div className="size-9 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 grid place-items-center">
                <Compass className="size-5" />
              </div>
              <div>
                <DialogTitle className="text-base font-bold text-foreground">
                  {title}
                </DialogTitle>
                <p className="text-xs text-muted-foreground">
                  {fazendaNome ? `${fazendaNome} • ` : ""}Arquivo: {kmlNome || "KML Vinculado"}
                </p>
              </div>
            </div>

            {areaHa && (
              <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30 font-bold text-xs">
                {Number(areaHa).toFixed(2)} ha
              </Badge>
            )}
          </div>
        </DialogHeader>

        <div className="relative w-full h-[380px] bg-muted/30">
          <div ref={mapContainerRef} className="w-full h-full" />
        </div>

        <div className="p-3 sm:px-5 bg-card border-t border-border flex items-center justify-between text-xs text-muted-foreground">
          <div className="flex items-center gap-1 font-mono text-[11px]">
            {center ? (
              <span>
                Centroide: <strong>{center[0].toFixed(5)}, {center[1].toFixed(5)}</strong>
              </span>
            ) : (
              <span>Coordenadas não disponíveis</span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <Button variant="secondary" size="sm" onClick={onClose} className="h-7 text-xs cursor-pointer">
              Fechar
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
