import { calculatePolygonAreaHa } from "./kml-parser";

export interface SplitPart {
  id: string;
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
  cultura_id?: string;
  variedade_id?: string;
}

export const PART_COLORS: string[] = [
  "#10b981", // Emerald / Verde
  "#f59e0b", // Amber / Amarelo
  "#8b5cf6", // Purple / Roxo
  "#06b6d4", // Cyan / Azul
  "#ec4899", // Pink / Rosa
  "#f97316", // Orange / Laranja
];

/**
 * Normaliza um ângulo em graus para o intervalo [0, 360)
 */
function normalizeAngleDeg(deg: number): number {
  let a = deg % 360;
  if (a < 0) a += 360;
  return a;
}

/**
 * Converte graus para radianos
 */
/**
 * Retorna o centroide [lon, lat] e bbox [minLon, minLat, maxLon, maxLat] no padrão GeoJSON
 */
function getGeoJsonCentroidAndBbox(ring: [number, number][]): {
  center: [number, number]; // [lon, lat]
  bbox: [number, number, number, number]; // [minLon, minLat, maxLon, maxLat]
} {
  if (!ring || ring.length === 0) {
    return { center: [-46.5, -18.5], bbox: [-47, -19, -46, -18] };
  }
  let minLon = Infinity;
  let maxLon = -Infinity;
  let minLat = Infinity;
  let maxLat = -Infinity;
  let sumLon = 0;
  let sumLat = 0;

  for (const pt of ring) {
    const lon = Number(pt[0]) || 0;
    const lat = Number(pt[1]) || 0;
    if (lon < minLon) minLon = lon;
    if (lon > maxLon) maxLon = lon;
    if (lat < minLat) minLat = lat;
    if (lat > maxLat) maxLat = lat;
    sumLon += lon;
    sumLat += lat;
  }

  const n = ring.length;
  return {
    center: [
      Number((sumLon / n).toFixed(6)),
      Number((sumLat / n).toFixed(6)),
    ],
    bbox: [minLon, minLat, maxLon, maxLat],
  };
}

/**
 * Converte graus para radianos
 */
function degToRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

/**
 * Calcula o ângulo em graus [0, 360) de um ponto em relação ao centroide [lon, lat]
 */
function getAngleFromCentroid(pt: [number, number], centroid: [number, number]): number {
  const dx = pt[0] - centroid[0]; // dLon
  const dy = pt[1] - centroid[1]; // dLat
  let rad = Math.atan2(dy, dx);
  let deg = (rad * 180) / Math.PI;
  return normalizeAngleDeg(deg);
}

/**
 * Interseção entre uma semirreta que sai do centroide em direção a 'angleDeg'
 * e o segmento de reta formado por p1 e p2 (todos em coordenadas [lon, lat]).
 */
function raySegmentIntersection(
  c: [number, number],
  angleDeg: number,
  p1: [number, number],
  p2: [number, number]
): [number, number] | null {
  const rad = degToRad(angleDeg);
  const dx = Math.cos(rad);
  const dy = Math.sin(rad);

  const x1 = p1[0];
  const y1 = p1[1];
  const x2 = p2[0];
  const y2 = p2[1];

  const segDx = x2 - x1;
  const segDy = y2 - y1;

  // c + t*(dx, dy) = p1 + u*(segDx, segDy)
  const denom = dx * segDy - dy * segDx;
  if (Math.abs(denom) < 1e-12) return null; // Linhas paralelas

  const t = ((x1 - c[0]) * segDy - (y1 - c[1]) * segDx) / denom;
  const u = ((x1 - c[0]) * dy - (y1 - c[1]) * dx) / denom;

  if (t >= 0 && u >= 0 && u <= 1) {
    return [
      Number((x1 + u * segDx).toFixed(6)),
      Number((y1 + u * segDy).toFixed(6)),
    ];
  }

  return null;
}

/**
 * Divide um polígono radialmente (em fatias de pizza/setores a partir do centroide)
 * Ideal para Pivôs Centrais de Irrigação.
 */
export function splitPolygonRadial(
  ring: [number, number][],
  partsCount: 2 | 3 | 4,
  startAngleDeg: number = 0,
  baseCode: string = "TALHAO",
  totalAreaHa?: number
): SplitPart[] {
  if (!ring || ring.length < 3) return [];

  // Garante que o anel está fechado
  const pts: [number, number][] = [...ring];
  const first = pts[0];
  const last = pts[pts.length - 1];
  if (first && last && (first[0] !== last[0] || first[1] !== last[1])) {
    pts.push([first[0], first[1]]);
  }

  const { center } = getGeoJsonCentroidAndBbox(pts);
  const stepDeg = 360 / partsCount;
  const parts: SplitPart[] = [];
  const suffixLetters = ["A", "B", "C", "D"];

  for (let i = 0; i < partsCount; i++) {
    const aStart = normalizeAngleDeg(startAngleDeg + i * stepDeg);
    const aEnd = normalizeAngleDeg(startAngleDeg + (i + 1) * stepDeg);

    // Encontra os pontos de interseção dos raios que delimitam o setor
    const sectorCoords: [number, number][] = [center];

    let startIntersection: [number, number] | null = null;
    let endIntersection: [number, number] | null = null;

    for (let j = 0; j < pts.length - 1; j++) {
      const p1 = pts[j];
      const p2 = pts[j + 1];
      if (!p1 || !p2) continue;

      if (!startIntersection) {
        const hit = raySegmentIntersection(center, aStart, p1, p2);
        if (hit) {
          startIntersection = hit;
        }
      }

      if (!endIntersection) {
        const hit = raySegmentIntersection(center, aEnd, p1, p2);
        if (hit) {
          endIntersection = hit;
        }
      }
    }

    // Se encontrou ambas as interseções, constrói o polígono do setor
    if (startIntersection && endIntersection) {
      sectorCoords.push(startIntersection);

      // Função para calcular a diferença angular no sentido anti-horário de aStart
      const getAngleOffset = (deg: number) => {
        let diff = deg - aStart;
        while (diff < 0) diff += 360;
        while (diff >= 360) diff -= 360;
        return diff;
      };

      const maxOffset = getAngleOffset(aEnd);

      // Coleta todos os vértices do polígono original que estão dentro deste setor
      const sectorArcPoints: { pt: [number, number]; offset: number }[] = [];
      for (let j = 0; j < pts.length - 1; j++) {
        const p = pts[j];
        if (!p) continue;
        const ang = getAngleFromCentroid(p, center);
        const offset = getAngleOffset(ang);
        if (offset > 0.05 && offset < maxOffset - 0.05) {
          sectorArcPoints.push({ pt: p, offset });
        }
      }

      // Ordena os pontos do arco por offset angular para garantir geometria limpa sem auto-interseções
      sectorArcPoints.sort((a, b) => a.offset - b.offset);
      for (const item of sectorArcPoints) {
        sectorCoords.push(item.pt);
      }

      sectorCoords.push(endIntersection);
      sectorCoords.push(center); // Fecha o anel
    } else {
      // Fallback geométrico aproximado se o polígono for irregular
      const arcPoints = 16;
      sectorCoords.push(center);
      for (let s = 0; s <= arcPoints; s++) {
        const fraction = s / arcPoints;
        const curDeg = aStart + fraction * stepDeg;
        const rad = degToRad(curDeg);
        const rApprox = 0.0035; // ~350 metros em graus
        sectorCoords.push([
          Number((center[0] + rApprox * Math.cos(rad)).toFixed(6)),
          Number((center[1] + rApprox * Math.sin(rad)).toFixed(6)),
        ]);
      }
      sectorCoords.push(center);
    }

    let area = calculatePolygonAreaHa(sectorCoords);
    if (totalAreaHa && totalAreaHa > 0) {
      area = Number((totalAreaHa / partsCount).toFixed(2));
    }

    const codeSuffix = suffixLetters[i] || `${i + 1}`;
    const partCode = `${baseCode}-${codeSuffix}`;
    const color = PART_COLORS[i % PART_COLORS.length] || "#10b981";

    parts.push({
      id: `split-part-${i + 1}`,
      index: i + 1,
      codigo: partCode,
      nome: `Talhão ${partCode}`,
      area_ha: area,
      percentual: Number((100 / partsCount).toFixed(1)),
      color,
      geojson_geometria: {
        type: "Polygon",
        coordinates: [sectorCoords],
      },
    });
  }

  return parts;
}

/**
 * Divide um polígono linearmente (cortes paralelos em faixas)
 */
export function splitPolygonLinear(
  ring: [number, number][],
  partsCount: 2 | 3 | 4,
  angleDeg: number = 0,
  baseCode: string = "TALHAO",
  totalAreaHa?: number
): SplitPart[] {
  if (!ring || ring.length < 3) return [];

  const pts: [number, number][] = [...ring];
  const first = pts[0];
  const last = pts[pts.length - 1];
  if (first && last && (first[0] !== last[0] || first[1] !== last[1])) {
    pts.push([first[0], first[1]]);
  }

  const { center, bbox } = getGeoJsonCentroidAndBbox(pts);
  const parts: SplitPart[] = [];
  const suffixLetters = ["A", "B", "C", "D"];

  const rad = degToRad(angleDeg + 90);
  const nx = Math.cos(rad);
  const ny = Math.sin(rad);

  let minProj = Infinity;
  let maxProj = -Infinity;

  for (const p of pts) {
    const proj = (p[0] - center[0]) * nx + (p[1] - center[1]) * ny;
    if (proj < minProj) minProj = proj;
    if (proj > maxProj) maxProj = proj;
  }

  const span = maxProj - minProj;
  const step = span / partsCount;

  for (let i = 0; i < partsCount; i++) {
    const pStart = minProj + i * step;
    const pEnd = minProj + (i + 1) * step;

    const rSpan = Math.max(bbox[2] - bbox[0], bbox[3] - bbox[1]) * 1.5;
    const tanRad = degToRad(angleDeg);
    const tx = Math.cos(tanRad);
    const ty = Math.sin(tanRad);

    const corner1: [number, number] = [
      center[0] + pStart * nx - rSpan * tx,
      center[1] + pStart * ny - rSpan * ty,
    ];
    const corner2: [number, number] = [
      center[0] + pStart * nx + rSpan * tx,
      center[1] + pStart * ny + rSpan * ty,
    ];
    const corner3: [number, number] = [
      center[0] + pEnd * nx + rSpan * tx,
      center[1] + pEnd * ny + rSpan * ty,
    ];
    const corner4: [number, number] = [
      center[0] + pEnd * nx - rSpan * tx,
      center[1] + pEnd * ny - rSpan * ty,
    ];

    const boxCoords: [number, number][] = [
      corner1,
      corner2,
      corner3,
      corner4,
      corner1,
    ];

    let area = calculatePolygonAreaHa(boxCoords);
    if (totalAreaHa && totalAreaHa > 0) {
      area = Number((totalAreaHa / partsCount).toFixed(2));
    }

    const codeSuffix = suffixLetters[i] || `${i + 1}`;
    const partCode = `${baseCode}-${codeSuffix}`;
    const color = PART_COLORS[i % PART_COLORS.length] || "#10b981";

    parts.push({
      id: `split-part-linear-${i + 1}`,
      index: i + 1,
      codigo: partCode,
      nome: `Talhão ${partCode}`,
      area_ha: area,
      percentual: Number((100 / partsCount).toFixed(1)),
      color,
      geojson_geometria: {
        type: "Polygon",
        coordinates: [boxCoords],
      },
    });
  }

  return parts;
}

/**
 * Corta um polígono ao meio por uma linha reta arbitrária (passando por linePt1 e linePt2).
 * Algoritmo de clipping Sutherland-Hodgman retornando os dois sub-polígonos (Lado A e Lado B).
 */
export function slicePolygonWithLine(
  ring: [number, number][],
  linePt1: [number, number],
  linePt2: [number, number]
): {
  sideA: [number, number][];
  sideB: [number, number][];
} {
  if (!ring || ring.length < 3) return { sideA: ring || [], sideB: ring || [] };

  const x1 = linePt1[0];
  const y1 = linePt1[1];
  const x2 = linePt2[0];
  const y2 = linePt2[1];
  const dx = x2 - x1;
  const dy = y2 - y1;

  if (Math.abs(dx) < 1e-12 && Math.abs(dy) < 1e-12) {
    return { sideA: ring, sideB: ring };
  }

  // dist(p) > 0 para lado A, < 0 para lado B
  const dist = (p: [number, number]) => (p[0] - x1) * dy - (p[1] - y1) * dx;

  const pts = [...ring];
  const firstPt = pts[0];
  const lastPt = pts[pts.length - 1];
  if (
    pts.length > 2 &&
    firstPt &&
    lastPt &&
    firstPt[0] === lastPt[0] &&
    firstPt[1] === lastPt[1]
  ) {
    pts.pop();
  }

  const polyA: [number, number][] = [];
  const polyB: [number, number][] = [];

  for (let i = 0; i < pts.length; i++) {
    const cur = pts[i];
    const next = pts[(i + 1) % pts.length];
    if (!cur || !next) continue;

    const dCur = dist(cur);
    const dNext = dist(next);

    if (dCur >= -1e-10) polyA.push(cur);
    if (dCur <= 1e-10) polyB.push(cur);

    if ((dCur > 1e-10 && dNext < -1e-10) || (dCur < -1e-10 && dNext > 1e-10)) {
      const t = dCur / (dCur - dNext);
      const inter: [number, number] = [
        cur[0] + t * (next[0] - cur[0]),
        cur[1] + t * (next[1] - cur[1]),
      ];
      polyA.push(inter);
      polyB.push(inter);
    }
  }

  const firstA = polyA[0];
  if (polyA.length >= 3 && firstA) {
    polyA.push([firstA[0], firstA[1]]);
  }
  const firstB = polyB[0];
  if (polyB.length >= 3 && firstB) {
    polyB.push([firstB[0], firstB[1]]);
  }

  return {
    sideA: polyA.length >= 3 ? polyA : ring,
    sideB: polyB.length >= 3 ? polyB : ring,
  };
}

/**
 * Corta um polígono por um ângulo e um deslocamento percentual a partir do centro.
 * offsetPercent varia de -90 a +90 (0 = exatamente no centro do pivô)
 */
export function slicePolygonWithAngleAndOffset(
  ring: [number, number][],
  angleDeg: number,
  offsetPercent: number = 0
): {
  sideA: [number, number][];
  sideB: [number, number][];
} {
  if (!ring || ring.length < 3) return { sideA: ring || [], sideB: ring || [] };

  const { center, bbox } = getGeoJsonCentroidAndBbox(ring);
  const span = Math.max(bbox[2] - bbox[0], bbox[3] - bbox[1]);
  const offsetDist = (offsetPercent / 100) * (span * 0.5);

  const rad = (angleDeg * Math.PI) / 180;
  const nx = -Math.sin(rad);
  const ny = Math.cos(rad);

  const tx = Math.cos(rad);
  const ty = Math.sin(rad);

  const cutCenter: [number, number] = [
    center[0] + offsetDist * nx,
    center[1] + offsetDist * ny,
  ];

  const L = span * 2;
  const p1: [number, number] = [cutCenter[0] - L * tx, cutCenter[1] - L * ty];
  const p2: [number, number] = [cutCenter[0] + L * tx, cutCenter[1] + L * ty];

  return slicePolygonWithLine(ring, p1, p2);
}
