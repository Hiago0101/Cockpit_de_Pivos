import { describe, expect, it } from "vitest";
import pivosGeoDataRaw from "@/data/pivos_geojson.json";
import { FARM_CONFIG } from "@/components/mapa/PivotGeoMap";

describe("Georreferenciamento dos Pivôs KML — Integridade e Dados", () => {
  it("contém exatamente 74 pivôs centrais mapeados", () => {
    expect(pivosGeoDataRaw.features).toHaveLength(74);
    expect(pivosGeoDataRaw.metadata.total_pivos).toBe(74);
  });

  it("distribui corretamente os pivôs entre as 4 fazendas do Grupo Farroupilha", () => {
    const counts: Record<string, number> = {};
    pivosGeoDataRaw.features.forEach((f: any) => {
      const code = f.properties.fazenda_codigo;
      counts[code] = (counts[code] || 0) + 1;
    });

    expect(counts["FFA"]).toBe(16); // Fazenda Farroupilha I
    expect(counts["FPI"]).toBe(14); // Fazenda Pirulito
    expect(counts["FRB"]).toBe(29); // Fazenda Rio Brilhante
    expect(counts["FSF"]).toBe(15); // Fazenda São Francisco
    expect(Object.values(counts).reduce((a, b) => a + b, 0)).toBe(74);
  });

  it("calcula área total coerente de ~3.609,55 ha a partir das geometrias KML", () => {
    const totalArea = pivosGeoDataRaw.features.reduce((sum: number, f: any) => sum + f.properties.area_ha, 0);
    expect(totalArea).toBeCloseTo(3609.55, 1);
  });

  it("garante propriedades completas e válidas para cada pivô talhão", () => {
    pivosGeoDataRaw.features.forEach((f: any) => {
      expect(f.type).toBe("Feature");
      expect(f.geometry.type).toBe("Polygon");
      expect(f.geometry.coordinates[0].length).toBeGreaterThan(10); // Polígono fechado com pontos suficientes
      expect(f.properties.pivo_talhao).toBeTruthy();
      expect(f.properties.pivo_fisico).toBeTruthy();
      expect(f.properties.fazenda_codigo).toMatch(/^(FFA|FPI|FRB|FSF)$/);
      expect(f.properties.area_ha).toBeGreaterThan(0);
      expect(f.properties.center).toHaveLength(2);
      expect(f.properties.center[0]).toBeLessThan(0); // Latitude sul (negativa)
      expect(f.properties.center[1]).toBeLessThan(0); // Longitude oeste (negativa)
    });
  });

  it("possui configuração visual e cores para todas as 4 fazendas no mapa", () => {
    expect(FARM_CONFIG["FFA"]).toBeDefined();
    expect(FARM_CONFIG["FPI"]).toBeDefined();
    expect(FARM_CONFIG["FRB"]).toBeDefined();
    expect(FARM_CONFIG["FSF"]).toBeDefined();

    expect(FARM_CONFIG["FFA"]!.count).toBe(16);
    expect(FARM_CONFIG["FPI"]!.count).toBe(14);
    expect(FARM_CONFIG["FRB"]!.count).toBe(29);
    expect(FARM_CONFIG["FSF"]!.count).toBe(15);
  });
});
