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

export interface ParsedKmlBatchItem {
  uid: string;
  sourceFilename: string;
  rawFileBaseName: string;
  placemarkName: string;
  displayName: string;
  isMultiPlacemark: boolean;
  data: ParsedKmlData;
}

export interface KmlBatchParseError {
  filename: string;
  message: string;
}

function parseCoordinatesToRing(coordinatesText: string): [number, number][] {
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
  if (ring.length >= 3) {
    const first = ring[0]!;
    const last = ring[ring.length - 1]!;
    if (first[0] !== last[0] || first[1] !== last[1]) {
      ring.push([first[0], first[1]]);
    }
  }
  return ring;
}

function escapeXmlBasic(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .split('"')
    .join("&quot;");
}

function buildStandaloneKml(name: string, ring: [number, number][]): string {
  const coordStr = ring.map((pt) => `${pt[0]},${pt[1]},0`).join(" ");
  return `<?xml version="1.0" encoding="UTF-8"?>
<kml xmlns="http://www.opengis.net/kml/2.2">
  <Document>
    <name>${escapeXmlBasic(name)}</name>
    <Placemark>
      <name>${escapeXmlBasic(name)}</name>
      <Polygon>
        <outerBoundaryIs>
          <LinearRing>
            <coordinates>${coordStr}</coordinates>
          </LinearRing>
        </outerBoundaryIs>
      </Polygon>
    </Placemark>
  </Document>
</kml>`;
}

/**
 * Extrai 1 ou N polígonos (Placemarks) de um arquivo KML.
 * Suporta tanto 1 polígono por arquivo (.kml individual) quanto múltiplos Placemarks em um único arquivo.
 */
export function parseKmlStringAll(
  kmlText: string,
  filename: string = "pivo.kml"
): ParsedKmlBatchItem[] {
  if (!kmlText || typeof kmlText !== "string") {
    throw new Error("Arquivo KML vazio ou inválido.");
  }

  const rawFileBaseName = filename.replace(/\.kml$/i, "").trim() || filename;
  const results: ParsedKmlBatchItem[] = [];

  if (typeof window !== "undefined" && window.DOMParser) {
    try {
      const parser = new DOMParser();
      const doc = parser.parseFromString(kmlText, "text/xml");
      const placemarks = Array.from(doc.getElementsByTagName("Placemark"));

      const validPlacemarks: Array<{ name: string; ring: [number, number][] }> = [];

      for (const pm of placemarks) {
        // Prioriza Polygon > outerBoundaryIs > LinearRing > coordinates
        const polygonEl = pm.getElementsByTagName("Polygon")[0];
        const coordsEl =
          (polygonEl && polygonEl.getElementsByTagName("coordinates")[0]) ||
          pm.getElementsByTagName("coordinates")[0];
        if (!coordsEl || !coordsEl.textContent) continue;

        const ring = parseCoordinatesToRing(coordsEl.textContent.trim());
        if (ring.length < 3) continue;

        let pmName = "";
        for (let i = 0; i < pm.childNodes.length; i++) {
          const child = pm.childNodes[i];
          if (child && child.nodeName.toLowerCase() === "name" && child.textContent?.trim()) {
            pmName = child.textContent.trim();
            break;
          }
        }
        validPlacemarks.push({ name: pmName, ring });
      }

      if (validPlacemarks.length > 1) {
        validPlacemarks.forEach((vp, idx) => {
          const effectiveName = vp.name || `${rawFileBaseName} #${idx + 1}`;
          const area_ha = calculatePolygonAreaHa(vp.ring);
          const { center, bbox } = calculateCentroidAndBbox(vp.ring);
          const kmlFileLabel = effectiveName.toLowerCase().endsWith(".kml")
            ? effectiveName
            : `${effectiveName}.kml`;
          results.push({
            uid: `${filename}::${idx}::${effectiveName}`,
            sourceFilename: filename,
            rawFileBaseName,
            placemarkName: vp.name || effectiveName,
            displayName: effectiveName,
            isMultiPlacemark: true,
            data: {
              nome: effectiveName,
              kml_nome: kmlFileLabel,
              area_ha,
              center,
              bbox,
              geojson_geometria: {
                type: "Polygon",
                coordinates: [vp.ring],
              },
              kml_conteudo: buildStandaloneKml(effectiveName, vp.ring),
            },
          });
        });
        return results;
      }

      if (validPlacemarks.length === 1) {
        const vp = validPlacemarks[0]!;
        const area_ha = calculatePolygonAreaHa(vp.ring);
        const { center, bbox } = calculateCentroidAndBbox(vp.ring);
        results.push({
          uid: `${filename}::0`,
          sourceFilename: filename,
          rawFileBaseName,
          placemarkName: vp.name || rawFileBaseName,
          displayName: rawFileBaseName,
          isMultiPlacemark: false,
          data: {
            nome: vp.name || rawFileBaseName,
            kml_nome: filename,
            area_ha,
            center,
            bbox,
            geojson_geometria: {
              type: "Polygon",
              coordinates: [vp.ring],
            },
            kml_conteudo: kmlText,
          },
        });
        return results;
      }
    } catch {
      // fallback abaixo
    }
  }

  // Fallback para parse simples
  const single = parseKmlString(kmlText, filename);
  return [
    {
      uid: `${filename}::0`,
      sourceFilename: filename,
      rawFileBaseName,
      placemarkName: single.nome || rawFileBaseName,
      displayName: rawFileBaseName,
      isMultiPlacemark: false,
      data: single,
    },
  ];
}

/**
 * Lê e extrai polígonos de múltiplos arquivos .kml em lote
 */
export async function parseKmlFilesBatch(
  files: File[]
): Promise<{ items: ParsedKmlBatchItem[]; errors: KmlBatchParseError[] }> {
  const items: ParsedKmlBatchItem[] = [];
  const errors: KmlBatchParseError[] = [];

  for (let i = 0; i < files.length; i++) {
    const file = files[i];
    if (!file) continue;
    if (!file.name.toLowerCase().endsWith(".kml")) {
      errors.push({
        filename: file.name,
        message: "Extensão inválida (apenas arquivos .kml são aceitos).",
      });
      continue;
    }

    try {
      const text = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = (e) => resolve((e.target?.result as string) || "");
        reader.onerror = () => reject(new Error("Falha na leitura do arquivo."));
        reader.readAsText(file, "utf-8");
      });
      const parsedList = parseKmlStringAll(text, file.name);
      parsedList.forEach((p, idx) => {
        items.push({
          ...p,
          uid: `${Date.now()}_${i}_${idx}_${p.displayName}`,
        });
      });
    } catch (err: any) {
      errors.push({
        filename: file.name,
        message: err?.message || "Erro ao interpretar geometria KML.",
      });
    }
  }

  return { items, errors };
}

export interface KmlMatchCandidate {
  id: string;
  codigo: string;
  nome?: string;
  descricao?: string;
}

export interface KmlMatchResult<T extends KmlMatchCandidate> {
  record: T | null;
  confidence: "EXATO" | "NORMALIZADO" | "SEM_MATCH";
  reason: string;
}

const GENERIC_PLACEMARK_NAMES = new Set([
  "POLIGONO SEM TITULO",
  "UNTITLED POLYGON",
  "DOC",
  "DOCUMENT",
  "PLACEMARK",
  "CAMADA",
  "LAYER",
]);

function normTextUpper(value?: string | null): string {
  return (value || "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toUpperCase();
}

function compactCode(value?: string | null): string {
  return normTextUpper(value).replace(/[^A-Z0-9]/g, "");
}

function stripLeadingZerosInNumbers(compact: string): string {
  return compact.replace(/0+(\d+)/g, "$1");
}

function canonicalPivotAlias(value?: string | null): string {
  const c = stripLeadingZerosInNumbers(compactCode(value));
  const m = c.match(/^(?:PIVO|PIV|PV|P)(\d+)([A-Z]*)$/);
  if (m) {
    return `P${m[1]}${m[2] || ""}`;
  }
  return c;
}

/**
 * Tenta vincular automaticamente um item KML a um talhão (físico ou lógico) da fazenda selecionada.
 */
export function matchKmlToCandidate<T extends KmlMatchCandidate>(
  item: ParsedKmlBatchItem,
  candidates: T[]
): KmlMatchResult<T> {
  if (!candidates || candidates.length === 0) {
    return { record: null, confidence: "SEM_MATCH", reason: "Nenhum talhão cadastrado nesta fazenda." };
  }

  // Constrói nomes candidatos extraídos do KML (prioriza nome principal, depois nome interno do Placemark)
  const rawNames: Array<{ label: string; text: string }> = [];
  const primaryText = normTextUpper(item.displayName);
  if (primaryText) {
    rawNames.push({ label: item.isMultiPlacemark ? "Placemark" : "Nome do arquivo", text: primaryText });
  }
  const pmText = normTextUpper(item.placemarkName);
  if (pmText && pmText !== primaryText && !GENERIC_PLACEMARK_NAMES.has(pmText)) {
    rawNames.push({ label: "Nome interno KML", text: pmText });
  }

  // Tier 1: Match EXATO com código (ignorando maiúsculas/acentos/espaços extras)
  for (const src of rawNames) {
    const exact = candidates.filter((c) => normTextUpper(c.codigo) === src.text);
    if (exact.length === 1 && exact[0]) {
      return {
        record: exact[0],
        confidence: "EXATO",
        reason: `${src.label} igual ao código "${exact[0].codigo}"`,
      };
    }
  }

  // Tier 2: Match por código compactado + zeros à esquerda (ex.: PIV-01 / PIVO_01 -> PIVO 1)
  for (const src of rawNames) {
    const srcZero = stripLeadingZerosInNumbers(compactCode(src.text));
    if (!srcZero) continue;
    const matches = candidates.filter(
      (c) => stripLeadingZerosInNumbers(compactCode(c.codigo)) === srcZero
    );
    if (matches.length === 1 && matches[0]) {
      return {
        record: matches[0],
        confidence: "NORMALIZADO",
        reason: `${src.label} normalizado para código "${matches[0].codigo}"`,
      };
    }
  }

  // Tier 3: Match por prefixo/token separado por hífen/barra/underline (ex.: "P1A - FAZENDA FARROUPILHA I")
  for (const src of rawNames) {
    const firstToken = src.text.split(/\s*[-_|\/]\s*/)[0]?.trim() || "";
    if (!firstToken || firstToken === src.text) continue;
    const tokZero = stripLeadingZerosInNumbers(compactCode(firstToken));
    if (!tokZero) continue;
    const matches = candidates.filter(
      (c) => stripLeadingZerosInNumbers(compactCode(c.codigo)) === tokZero
    );
    if (matches.length === 1 && matches[0]) {
      return {
        record: matches[0],
        confidence: "NORMALIZADO",
        reason: `Prefixo "${firstToken}" corresponde ao código "${matches[0].codigo}"`,
      };
    }
  }

  // Tier 4: Match por alias de pivô (ex.: PV01 / PIV-01 <-> PIVO 1; P1A <-> PIVO 1A)
  for (const src of rawNames) {
    const srcAlias = canonicalPivotAlias(src.text);
    if (!srcAlias) continue;
    const matches = candidates.filter((c) => canonicalPivotAlias(c.codigo) === srcAlias);
    if (matches.length === 1 && matches[0]) {
      return {
        record: matches[0],
        confidence: "NORMALIZADO",
        reason: `Equivalência de código "${item.displayName}" → "${matches[0].codigo}"`,
      };
    }
  }

  // Tier 5: Match por descrição ou nome exato do talhão
  for (const src of rawNames) {
    const srcZero = stripLeadingZerosInNumbers(compactCode(src.text));
    if (!srcZero) continue;
    const matches = candidates.filter((c) => {
      const d = stripLeadingZerosInNumbers(compactCode(c.descricao || c.nome || ""));
      return d !== "" && d === srcZero;
    });
    if (matches.length === 1 && matches[0]) {
      return {
        record: matches[0],
        confidence: "NORMALIZADO",
        reason: `${src.label} corresponde à descrição "${matches[0].descricao || matches[0].nome}"`,
      };
    }
  }

  return {
    record: null,
    confidence: "SEM_MATCH",
    reason: "Nenhum talhão encontrado com código compatível nesta fazenda.",
  };
}



