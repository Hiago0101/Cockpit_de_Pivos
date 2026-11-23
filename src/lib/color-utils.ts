/**
 * Utilitários para detecção de contraste e acessibilidade de cores no Cockpit Agrícola.
 */

export function isLightColor(hexColor?: string | null): boolean {
  if (!hexColor || typeof hexColor !== "string") return false;
  let hex = hexColor.trim().replace("#", "");
  if (hex.length === 3) {
    hex = hex.split("").map((c) => c + c).join("");
  }
  if (hex.length !== 6) return false;
  const r = parseInt(hex.substring(0, 2), 16);
  const g = parseInt(hex.substring(2, 4), 16);
  const b = parseInt(hex.substring(4, 6), 16);
  if (isNaN(r) || isNaN(g) || isNaN(b)) return false;
  // Fórmula de luminância YIQ (padrão ITU-R BT.601)
  const yiq = (r * 299 + g * 587 + b * 114) / 1000;
  return yiq >= 160;
}

export function getContrastTextColor(hexColor?: string | null): string {
  return isLightColor(hexColor) ? "#0f172a" : "#ffffff";
}
