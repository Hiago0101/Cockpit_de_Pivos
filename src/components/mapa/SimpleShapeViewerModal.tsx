import React, { useEffect, useRef } from "react";
import L from "leaflet";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { MapPin, X } from "lucide-react";

interface SimpleShapeViewerModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  subtitle?: string;
  geojson?: any;
  areaHa?: number | null;
}

export function SimpleShapeViewerModal({
  open,
  onOpenChange,
  title,
  subtitle,
  geojson,
  areaHa,
}: SimpleShapeViewerModalProps) {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const geojsonLayerRef = useRef<L.GeoJSON | null>(null);

  useEffect(() => {
    if (!open) {
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
      }
      return;
    }

    const timer = setTimeout(() => {
      if (!mapContainerRef.current) return;

      if (!mapInstanceRef.current) {
        const map = L.map(mapContainerRef.current, {
          zoomControl: true,
          attributionControl: false,
        }).setView([-16.45, -47.85], 13);

        L.tileLayer(
          "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
          { maxZoom: 19 }
        ).addTo(map);

        mapInstanceRef.current = map;
      }

      const map = mapInstanceRef.current;

      if (geojsonLayerRef.current) {
        geojsonLayerRef.current.remove();
        geojsonLayerRef.current = null;
      }

      if (geojson && (geojson.type === "Polygon" || geojson.type === "MultiPolygon" || geojson.features)) {
        try {
          const layer = L.geoJSON(geojson, {
            style: {
              color: "#10b981",
              weight: 3,
              fillColor: "#10b981",
              fillOpacity: 0.35,
            },
          }).addTo(map);

          geojsonLayerRef.current = layer;
          const bounds = layer.getBounds();
          if (bounds.isValid()) {
            map.fitBounds(bounds, { padding: [40, 40] });
          }
        } catch (e) {
          console.error("Erro ao desenhar polígono no mapa:", e);
        }
      }
    }, 150);

    return () => clearTimeout(timer);
  }, [open, geojson]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl p-0 overflow-hidden border border-border">
        <DialogHeader className="p-4 pb-2 border-b border-border bg-muted/20">
          <div className="flex items-center gap-2 text-foreground font-bold text-base">
            <MapPin className="size-4 text-primary" />
            <DialogTitle className="text-base">{title}</DialogTitle>
          </div>
          {subtitle && (
            <p className="text-xs text-muted-foreground mt-0.5">
              {subtitle} {areaHa ? `• Área: ${Number(areaHa).toFixed(2)} ha` : ""}
            </p>
          )}
        </DialogHeader>

        <div className="relative w-full h-[400px] bg-slate-900">
          <div ref={mapContainerRef} className="w-full h-full" />
          {!geojson && (
            <div className="absolute inset-0 flex items-center justify-center bg-background/80 text-xs text-muted-foreground">
              Nenhuma geometria ou arquivo KML vinculado a este talhão.
            </div>
          )}
        </div>

        <DialogFooter className="p-3 border-t border-border bg-muted/20 flex justify-end">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onOpenChange(false)}
            className="cursor-pointer font-semibold gap-1.5"
          >
            <X className="size-3.5" />
            Fechar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

