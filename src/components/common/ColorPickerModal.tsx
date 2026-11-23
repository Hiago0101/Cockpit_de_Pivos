import React, { useState, useEffect, useRef, useCallback } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { ChevronLeft, Check, Palette } from "lucide-react";
import { cn } from "@/lib/utils";


// Funções utilitárias de conversão de cores (HSV <-> RGB <-> HEX)
export function hexToRgb(hex: string): { r: number; g: number; b: number } | null {
  const clean = hex.replace(/^#/, "").trim();
  if (clean.length === 3) {
    const c0 = clean.charAt(0);
    const c1 = clean.charAt(1);
    const c2 = clean.charAt(2);
    const r = parseInt(c0 + c0, 16);
    const g = parseInt(c1 + c1, 16);
    const b = parseInt(c2 + c2, 16);
    return isNaN(r) || isNaN(g) || isNaN(b) ? null : { r, g, b };
  }
  if (clean.length === 6) {
    const r = parseInt(clean.substring(0, 2), 16);
    const g = parseInt(clean.substring(2, 4), 16);
    const b = parseInt(clean.substring(4, 6), 16);
    return isNaN(r) || isNaN(g) || isNaN(b) ? null : { r, g, b };
  }
  return null;
}

export function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  const toHex = (v: number) => clamp(v).toString(16).padStart(2, "0").toUpperCase();
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

export function rgbToHsv(r: number, g: number, b: number): { h: number; s: number; v: number } {
  const rNorm = r / 255;
  const gNorm = g / 255;
  const bNorm = b / 255;
  const max = Math.max(rNorm, gNorm, bNorm);
  const min = Math.min(rNorm, gNorm, bNorm);
  const delta = max - min;

  let h = 0;
  if (delta !== 0) {
    if (max === rNorm) {
      h = ((gNorm - bNorm) / delta) % 6;
    } else if (max === gNorm) {
      h = (bNorm - rNorm) / delta + 2;
    } else {
      h = (rNorm - gNorm) / delta + 4;
    }
    h = Math.round(h * 60);
    if (h < 0) h += 360;
  }

  const s = max === 0 ? 0 : delta / max;
  const v = max;

  return { h, s, v };
}

export function hsvToRgb(h: number, s: number, v: number): { r: number; g: number; b: number } {
  const c = v * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = v - c;

  let rPrime = 0;
  let gPrime = 0;
  let bPrime = 0;

  if (h >= 0 && h < 60) {
    rPrime = c;
    gPrime = x;
    bPrime = 0;
  } else if (h >= 60 && h < 120) {
    rPrime = x;
    gPrime = c;
    bPrime = 0;
  } else if (h >= 120 && h < 180) {
    rPrime = 0;
    gPrime = c;
    bPrime = x;
  } else if (h >= 180 && h < 240) {
    rPrime = 0;
    gPrime = x;
    bPrime = c;
  } else if (h >= 240 && h < 300) {
    rPrime = x;
    gPrime = 0;
    bPrime = c;
  } else {
    rPrime = c;
    gPrime = 0;
    bPrime = x;
  }

  return {
    r: Math.round((rPrime + m) * 255),
    g: Math.round((gPrime + m) * 255),
    b: Math.round((bPrime + m) * 255),
  };
}

interface ColorPickerModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  color: string;
  onChange: (color: string) => void;
  title?: string;
  previewLabel?: string;
}

export function ColorPickerModal({
  open,
  onOpenChange,
  color,
  onChange,
  title = "Seletor de Cor",
  previewLabel = "Exemplo no Gantt",
}: ColorPickerModalProps) {
  // Estado HSV
  const [hue, setHue] = useState(160);
  const [saturation, setSaturation] = useState(0.8);
  const [value, setValue] = useState(0.7);

  // Estado RGB & Hex
  const [r, setR] = useState(16);
  const [g, setG] = useState(185);
  const [b, setB] = useState(129);
  const [hexInput, setHexInput] = useState("#10B981");

  const satValRef = useRef<HTMLDivElement>(null);
  const hueRef = useRef<HTMLDivElement>(null);

  // Inicializa quando o modal abre ou a cor externa muda
  useEffect(() => {
    if (open) {
      const parsed = hexToRgb(color || "#10B981") || { r: 16, g: 185, b: 129 };
      setR(parsed.r);
      setG(parsed.g);
      setB(parsed.b);
      setHexInput(rgbToHex(parsed.r, parsed.g, parsed.b));

      const hsv = rgbToHsv(parsed.r, parsed.g, parsed.b);
      if (hsv.s > 0) {
        setHue(hsv.h);
      }
      setSaturation(hsv.s);
      setValue(hsv.v);
    }
  }, [open, color]);

  // Atualiza RGB e Hex a partir de HSV
  const syncFromHsv = useCallback((h: number, s: number, v: number) => {
    const rgb = hsvToRgb(h, s, v);
    setR(rgb.r);
    setG(rgb.g);
    setB(rgb.b);
    setHexInput(rgbToHex(rgb.r, rgb.g, rgb.b));
  }, []);

  // Interação com o Canvas 2D de Saturação / Brilho
  const updateSatValFromEvent = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!satValRef.current) return;
    const rect = satValRef.current.getBoundingClientRect();
    const x = Math.max(0, Math.min(rect.width, e.clientX - rect.left));
    const y = Math.max(0, Math.min(rect.height, e.clientY - rect.top));

    const s = x / rect.width;
    const v = 1 - y / rect.height;

    setSaturation(s);
    setValue(v);
    syncFromHsv(hue, s, v);
  };

  const handleSatValPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    updateSatValFromEvent(e);
  };

  const handleSatValPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.buttons !== 1) return;
    updateSatValFromEvent(e);
  };

  // Interação com a barra de Hue (matiz)
  const updateHueFromEvent = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!hueRef.current) return;
    const rect = hueRef.current.getBoundingClientRect();
    const x = Math.max(0, Math.min(rect.width, e.clientX - rect.left));
    const h = Math.min(359, Math.max(0, Math.round((x / rect.width) * 360)));

    setHue(h);
    syncFromHsv(h, saturation, value);
  };

  const handleHuePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    updateHueFromEvent(e);
  };

  const handleHuePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.buttons !== 1) return;
    updateHueFromEvent(e);
  };

  // Alteração manual do campo Hex
  const handleHexChange = (val: string) => {
    setHexInput(val);
    const parsed = hexToRgb(val);
    if (parsed) {
      setR(parsed.r);
      setG(parsed.g);
      setB(parsed.b);
      const hsv = rgbToHsv(parsed.r, parsed.g, parsed.b);
      if (hsv.s > 0) setHue(hsv.h);
      setSaturation(hsv.s);
      setValue(hsv.v);
    }
  };

  // Alteração manual dos campos RGB
  const handleRgbChange = (newR: number, newG: number, newB: number) => {
    const clampedR = Math.max(0, Math.min(255, isNaN(newR) ? 0 : newR));
    const clampedG = Math.max(0, Math.min(255, isNaN(newG) ? 0 : newG));
    const clampedB = Math.max(0, Math.min(255, isNaN(newB) ? 0 : newB));

    setR(clampedR);
    setG(clampedG);
    setB(clampedB);
    const hex = rgbToHex(clampedR, clampedG, clampedB);
    setHexInput(hex);

    const hsv = rgbToHsv(clampedR, clampedG, clampedB);
    if (hsv.s > 0) setHue(hsv.h);
    setSaturation(hsv.s);
    setValue(hsv.v);
  };


  // Confirmar escolha
  const handleConfirm = () => {
    const validHex = rgbToHex(r, g, b);
    onChange(validHex);
    onOpenChange(false);
  };

  const currentHex = rgbToHex(r, g, b);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[360px] p-4 gap-3 z-[70] shadow-2xl border-border bg-card">
        <DialogHeader className="p-0 space-y-0">
          <div className="flex items-center justify-between pb-1">
            <button
              type="button"
              onClick={() => onOpenChange(false)}
              className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground transition-colors cursor-pointer font-medium"
            >
              <ChevronLeft className="size-4" />
              <span>Voltar</span>
            </button>
            <DialogTitle className="text-xs font-semibold text-foreground flex items-center gap-1.5">
              <Palette className="size-3.5 text-primary" />
              {title}
            </DialogTitle>
          </div>
          <DialogDescription className="sr-only">
            Selecione uma cor para exibição no Gantt e no mapa
          </DialogDescription>
        </DialogHeader>

        {/* 1. Área 2D de Saturação e Brilho (Gradiente estilo Windows / Figma) */}
        <div
          ref={satValRef}
          onPointerDown={handleSatValPointerDown}
          onPointerMove={handleSatValPointerMove}
          className="relative w-full h-44 rounded-lg cursor-crosshair overflow-hidden select-none touch-none shadow-inner border border-black/10"
          style={{
            backgroundColor: `hsl(${hue}, 100%, 50%)`,
            backgroundImage: `
              linear-gradient(to right, #ffffff, transparent),
              linear-gradient(to top, #000000, transparent)
            `,
          }}
        >
          {/* Indicador circular selecionador */}
          <div
            className="absolute size-5 rounded-full border-2 border-white shadow-md -translate-x-1/2 -translate-y-1/2 pointer-events-none ring-1 ring-black/40"
            style={{
              left: `${saturation * 100}%`,
              top: `${(1 - value) * 100}%`,
              backgroundColor: currentHex,
            }}
          />
        </div>

        {/* 2. Barra de Matiz (Hue Rainbow Slider) */}
        <div
          ref={hueRef}
          onPointerDown={handleHuePointerDown}
          onPointerMove={handleHuePointerMove}
          className="relative w-full h-3.5 rounded-full cursor-pointer select-none touch-none shadow-inner border border-black/10"
          style={{
            background:
              "linear-gradient(to right, #ff0000 0%, #ffff00 17%, #00ff00 33%, #00ffff 50%, #0000ff 67%, #ff00ff 83%, #ff0000 100%)",
          }}
        >
          {/* Handle circular do slider de matiz */}
          <div
            className="absolute top-1/2 size-4.5 rounded-full border-2 border-white shadow-md -translate-x-1/2 -translate-y-1/2 pointer-events-none ring-1 ring-black/40"
            style={{
              left: `${(hue / 360) * 100}%`,
              backgroundColor: `hsl(${hue}, 100%, 50%)`,
            }}
          />
        </div>

        {/* 3. Linha de Inputs: Hex, Vermelho, Verde, Azul */}
        <div className="grid grid-cols-4 gap-2 pt-1">
          <div className="space-y-1">
            <label className="text-[10px] font-semibold text-muted-foreground block text-center">
              Hex
            </label>
            <Input
              type="text"
              value={hexInput}
              onChange={(e) => handleHexChange(e.target.value.toUpperCase())}
              maxLength={7}
              className="h-8 text-[11px] font-mono text-center px-1 uppercase bg-background"
            />
          </div>

          <div className="space-y-1">
            <label className="text-[10px] font-semibold text-muted-foreground block text-center">
              Vermelho
            </label>
            <Input
              type="number"
              min={0}
              max={255}
              value={r}
              onChange={(e) => handleRgbChange(parseInt(e.target.value, 10), g, b)}
              className="h-8 text-[11px] font-mono text-center px-1 bg-background"
            />
          </div>

          <div className="space-y-1">
            <label className="text-[10px] font-semibold text-muted-foreground block text-center">
              Verde
            </label>
            <Input
              type="number"
              min={0}
              max={255}
              value={g}
              onChange={(e) => handleRgbChange(r, parseInt(e.target.value, 10), b)}
              className="h-8 text-[11px] font-mono text-center px-1 bg-background"
            />
          </div>

          <div className="space-y-1">
            <label className="text-[10px] font-semibold text-muted-foreground block text-center">
              Azul
            </label>
            <Input
              type="number"
              min={0}
              max={255}
              value={b}
              onChange={(e) => handleRgbChange(r, g, parseInt(e.target.value, 10))}
              className="h-8 text-[11px] font-mono text-center px-1 bg-background"
            />
          </div>
        </div>

        {/* 4. Prévia: Exemplo no Gantt */}
        <div className="space-y-1.5 pt-1">
          <div className="flex items-center justify-between text-[11px]">
            <span className="text-muted-foreground font-medium">Prévia Visual:</span>
            <span className="font-mono font-semibold text-foreground">{currentHex}</span>
          </div>
          <div
            className="h-9 rounded-md border px-3 flex items-center justify-center text-xs font-semibold truncate shadow-xs transition-colors"
            style={{
              backgroundColor: `${currentHex}22`,
              borderColor: currentHex,
              color: currentHex,
            }}
          >
            {previewLabel}
          </div>
        </div>


        {/* 6. Botões de Ação */}
        <div className="flex items-center justify-between pt-2 border-t border-border/60">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => onOpenChange(false)}
            className="h-8 text-xs cursor-pointer"
          >
            Cancelar
          </Button>

          <Button
            type="button"
            size="sm"
            onClick={handleConfirm}
            className="h-8 px-4 text-xs font-semibold cursor-pointer bg-primary hover:bg-primary/90 text-primary-foreground shadow-xs gap-1"
          >
            <Check className="size-3.5" />
            OK
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
