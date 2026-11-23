export interface ParsedKmlData {
  nome: string;
  kml_nome: string;
  area_ha: number;
  center: [number, number]; // [lat, lon]
  bbox: [number, number, number, number]; // [min_lat, min_lon, max_lat, max_lon]
  geojson_geometria: {
    type: "Polygon";
    coordinates: number[][][]; // GeoJSON [lon, lat]
  };
  kml_conteudo?: string;
}

/**
 * Calcula a área de um polígono em hectares usando a fórmula esférica
 */
export function calculatePolygonAreaHa(ring: [number, number][]): number {
  if (!ring || ring.length < 3) return 0;
  const R = 6378137; // Raio da Terra em metros (WGS84)
  let total = 0;

  for (let i = 0; i < ring.length; i++) {
    const pt1 = ring[i];
    const pt2 = ring[(i + 1) % ring.length];
    if (!pt1 || !pt2) continue;

    const [lon1, lat1] = pt1;
    const [lon2, lat2] = pt2;

    const p1 = (lat1 * Math.PI) / 180;
    const p2 = (lat2 * Math.PI) / 180;
    const dLon = ((lon2 - lon1) * Math.PI) / 180;

    total += dLon * (2 + Math.sin(p1) + Math.sin(p2));
  }

  const areaM2 = Math.abs((total * R * R) / 2);
  return Number((areaM2 / 10000).toFixed(2));
}

/**
 * Calcula o centroide e a bounding box de uma lista de coordenadas [lon, lat]
 */
export function calculateCentroidAndBbox(ring: [number, number][]): {
  center: [number, number];
  bbox: [number, number, number, number];
} {
  if (!ring || ring.length === 0) {
    return { center: [-18.5, -46.5], bbox: [-19, -47, -18, -46] };
  }

  let minLat = Infinity;
  let maxLat = -Infinity;
  let minLon = Infinity;
  let maxLon = -Infinity;
  let sumLat = 0;
  let sumLon = 0;

  for (const pt of ring) {
    const lon = pt[0];
    const lat = pt[1];
    if (lat < minLat) minLat = lat;
    if (lat > maxLat) maxLat = lat;
    if (lon < minLon) minLon = lon;
    if (lon > maxLon) maxLon = lon;
    sumLat += lat;
    sumLon += lon;
  }

  const center: [number, number] = [
    Number((sumLat / ring.length).toFixed(6)),
    Number((sumLon / ring.length).toFixed(6)),
  ];

  const bbox: [number, number, number, number] = [
    Number(minLat.toFixed(6)),
    Number(minLon.toFixed(6)),
    Number(maxLat.toFixed(6)),
    Number(maxLon.toFixed(6)),
  ];

  return { center, bbox };
}

/**
 * Realiza o parse de um conteúdo KML bruto (XML) e extrai o polígono, área e centroide
 */
export function parseKmlString(kmlText: string, filename: string = "pivo.kml"): ParsedKmlData {
  if (!kmlText || typeof kmlText !== "string") {
    throw new Error("Arquivo KML vazio ou inválido.");
  }

  let coordinatesText = "";
  let name = "";

  // Tenta usar DOMParser se estiver no browser
  if (typeof window !== "undefined" && window.DOMParser) {
    try {
      const parser = new DOMParser();
      const doc = parser.parseFromString(kmlText, "text/xml");
      const nameElem = doc.querySelector("name");
      if (nameElem && nameElem.textContent) {
        name = nameElem.textContent.trim();
      }
      const coordsElem = doc.querySelector("coordinates");
      if (coordsElem && coordsElem.textContent) {
        coordinatesText = coordsElem.textContent.trim();
      }
    } catch {
      // fallback regex
    }
  }

  // Fallback regex se DOMParser falhar ou não encontrar coordinates
  if (!coordinatesText) {
    const matchCoords = kmlText.match(/<coordinates>([\s\S]*?)<\/coordinates>/i);
    if (matchCoords && matchCoords[1]) {
      coordinatesText = matchCoords[1].trim();
    }
  }

  if (!name) {
    const matchName = kmlText.match(/<name>([\s\S]*?)<\/name>/i);
    if (matchName && matchName[1]) {
      name = matchName[1].trim();
    }
  }

  if (!name) {
    name = filename.replace(/\.kml$/i, "");
  }

  if (!coordinatesText) {
    throw new Error("Não foi encontrada nenhuma tag <coordinates> com geometria de polígono no KML.");
  }

  // Parse dos pares de coordenadas: lon,lat[,alt]
  const rawPoints = coordinatesText
    .split(/\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);

  const ring: [number, number][] = [];

  for (const rawPoint of rawPoints) {
    const parts = rawPoint.split(",");
    if (parts.length >= 2) {
      const lon = parseFloat(parts[0] || "0");
      const lat = parseFloat(parts[1] || "0");
      if (!isNaN(lon) && !isNaN(lat)) {
        ring.push([lon, lat]);
      }
    }
  }

  if (ring.length < 3) {
    throw new Error("O polígono KML precisa de pelo menos 3 pontos de coordenadas válidos.");
  }

  // Garante fechamento do polígono se necessário
  const first = ring[0]!;
  const last = ring[ring.length - 1]!;
  if (first[0] !== last[0] || first[1] !== last[1]) {
    ring.push([first[0], first[1]]);
  }

  const area_ha = calculatePolygonAreaHa(ring);
  const { center, bbox } = calculateCentroidAndBbox(ring);

  return {
    nome: name,
    kml_nome: filename,
    area_ha,
    center,
    bbox,
    geojson_geometria: {
      type: "Polygon",
      coordinates: [ring],
    },
    kml_conteudo: kmlText,
  };
}

/**
 * Lê e faz parse de um arquivo File KML selecionado pelo usuário
 */
export async function parseKmlFile(file: File): Promise<ParsedKmlData> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const text = e.target?.result as string;
        const result = parseKmlString(text, file.name);
        resolve(result);
      } catch (err: any) {
        reject(err);
      }
    };
    reader.onerror = () => reject(new Error("Falha ao ler o arquivo KML."));
    reader.readAsText(file, "utf-8");
  });
}


