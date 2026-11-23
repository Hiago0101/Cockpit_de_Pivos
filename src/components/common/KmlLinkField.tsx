import React, { useState, useRef } from "react";
import {
  FileCode,
  Upload,
  CheckCircle2,
  Trash2,
  ExternalLink,
  MapPin,
  Loader2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { parseKmlFile, type ParsedKmlData } from "@/lib/kml-parser";

interface KmlLinkFieldProps {
  kmlNome?: string;
  areaKmlHa?: number | null;
  centroideLat?: number | null;
  centroideLon?: number | null;
  geojsonGeometria?: any;
  codigoPivo?: string;
  fazendaCodigoOrName?: string;
  onKmlChange: (data: ParsedKmlData | null) => void;
  onApplyArea?: (areaHa: number) => void;
  disabled?: boolean;
}

export function KmlLinkField({
  kmlNome,
  areaKmlHa,
  centroideLat,
  centroideLon,
  geojsonGeometria,
  codigoPivo = "",
  fazendaCodigoOrName = "",
  onKmlChange,
  onApplyArea,
  disabled = false,
}: KmlLinkFieldProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isParsing, setIsParsing] = useState(false);

  // Manipula upload de arquivo .kml do usuário
  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.name.toLowerCase().endsWith(".kml")) {
      toast.error("Formato inválido. Por favor selecione um arquivo com extensão .kml.");
      return;
    }

    try {
      setIsParsing(true);
      const parsed = await parseKmlFile(file);
      onKmlChange(parsed);
      toast.success(`KML "${file.name}" vinculado com sucesso! Área: ${parsed.area_ha} ha`);
      if (onApplyArea && parsed.area_ha > 0) {
        onApplyArea(parsed.area_ha);
      }
    } catch (err: any) {
      toast.error(err.message || "Erro ao processar o arquivo KML.");
    } finally {
      setIsParsing(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleRemoveKml = () => {
    onKmlChange(null);
    toast.info("KML desvinculado deste pivô.");
  };

  return (
    <div className="w-full space-y-1.5">
      <div className="flex items-center justify-between">
        <label className="text-xs font-semibold text-muted-foreground flex items-center gap-1.5">
          <MapPin className="size-3.5 text-primary" />
          Vínculo Georreferenciado (KML)
        </label>
        {kmlNome && (
          <Badge variant="outline" className="text-[10px] py-0 h-4 bg-emerald-500/10 text-emerald-600 border-emerald-500/30 font-semibold gap-1">
            <CheckCircle2 className="size-2.5" /> Vinculado
          </Badge>
        )}
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept=".kml"
        className="hidden"
        onChange={handleFileUpload}
        disabled={disabled || isParsing}
      />

      {/* ESTADO 1: KML VINCULADO */}
      {kmlNome ? (
        <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-2.5 space-y-2 transition-all">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <div className="grid size-7 shrink-0 place-items-center rounded bg-emerald-500/15 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 font-bold">
                <FileCode className="size-3.5" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold text-foreground truncate max-w-[280px] sm:max-w-[360px]" title={kmlNome}>
                  {kmlNome}
                </p>
                <div className="flex items-center gap-2 text-[10px] text-muted-foreground">
                  {areaKmlHa !== undefined && areaKmlHa !== null && (
                    <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                      {Number(areaKmlHa).toFixed(2)} ha
                    </span>
                  )}
                  {centroideLat && centroideLon && (
                    <span className="font-mono">
                      GPS: {Number(centroideLat).toFixed(4)}, {Number(centroideLon).toFixed(4)}
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {onApplyArea && areaKmlHa && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => onApplyArea(Number(areaKmlHa))}
                  className="h-6 text-[10px] px-2 font-medium cursor-pointer"
                  title="Usar área calculada no cadastro"
                >
                  Usar {Number(areaKmlHa).toFixed(2)} ha
                </Button>
              )}
              {centroideLat && centroideLon && (
                <a
                  href={`https://www.google.com/maps?q=${centroideLat},${centroideLon}&t=k`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 h-6 px-1.5 rounded text-[10px] font-medium text-emerald-600 hover:bg-emerald-500/10"
                  title="Abrir no Google Maps"
                >
                  <ExternalLink className="size-3" />
                </a>
              )}
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => fileInputRef.current?.click()}
                className="h-6 text-[10px] text-muted-foreground hover:text-foreground px-1.5 cursor-pointer"
                title="Substituir arquivo KML"
              >
                Trocar
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={handleRemoveKml}
                disabled={disabled}
                className="h-6 text-[10px] text-destructive hover:bg-destructive/10 px-1.5 cursor-pointer"
                title="Desvincular KML"
              >
                <Trash2 className="size-3" />
              </Button>
            </div>
          </div>
        </div>
      ) : (
        /* ESTADO 2: SEM KML VINCULADO (SOMENTE UPLOAD) */
        <div className="rounded-lg border border-dashed border-border bg-muted/20 p-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => fileInputRef.current?.click()}
              disabled={disabled || isParsing}
              className="h-7 text-xs gap-1.5 cursor-pointer border-primary/30 text-primary hover:bg-primary/5"
            >
              {isParsing ? (
                <>
                  <Loader2 className="size-3 animate-spin" />
                  Processando KML...
                </>
              ) : (
                <>
                  <Upload className="size-3" />
                  Fazer Upload do Arquivo .KML
                </>
              )}
            </Button>

            <span className="text-[11px] text-muted-foreground">
              Selecione o arquivo .kml do pivô para georreferenciá-lo e calcular a área.
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
