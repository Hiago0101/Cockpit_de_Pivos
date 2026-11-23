import { describe, expect, it } from "vitest";

describe("Parceiros — Cores e Filtros", () => {
  it("atribui cor personalizada ao parceiro com fallback padrão", () => {
    const defaultColor = "#3B82F6";
    const customPartner = {
      id: "p-1",
      nome: "Agro Sementes",
      cor: "#8B5CF6",
    };
    const defaultPartner = {
      id: "p-2",
      nome: "Bio Fertilizantes",
    };

    expect(customPartner.cor).toBe("#8B5CF6");
    expect((defaultPartner as any).cor || defaultColor).toBe("#3B82F6");
  });

  it("resolve corretamente as cores no modo Cultura vs modo Parceiro", () => {
    const plan = {
      id: "pl-1",
      cultura_nome: "Soja",
      cultura_cor: "#10B981",
      parceiro_id: "parc-1",
      parceiro_nome: "Sementes Ouro",
      parceiro_cor: "#F59E0B",
    };

    const getPivoColor = (mode: "cultura" | "parceiro", p: typeof plan | null) => {
      const EMPTY = "#64748b";
      if (!p) return EMPTY;
      if (mode === "cultura") {
        return p.cultura_cor || "#10B981";
      } else {
        if (p.parceiro_cor) return p.parceiro_cor;
        if (p.parceiro_nome) return "#3B82F6";
        return "#10B981"; // Produção própria
      }
    };

    expect(getPivoColor("cultura", plan)).toBe("#10B981");
    expect(getPivoColor("parceiro", plan)).toBe("#F59E0B");

    // Plano sem parceiro (Produção própria)
    const ownPlan = {
      ...plan,
      parceiro_id: undefined,
      parceiro_nome: undefined,
      parceiro_cor: undefined,
    };
    expect(getPivoColor("parceiro", ownPlan as any)).toBe("#10B981");

    // Sem plantio ativo
    expect(getPivoColor("cultura", null)).toBe("#64748b");
    expect(getPivoColor("parceiro", null)).toBe("#64748b");
  });

  it("filtra pivôs corretamente por Cultura e por Parceiro", () => {
    const plots = [
      { id: "1", farm: "FFA", cultura: "SOJA", parceiro: "PARC_A" },
      { id: "2", farm: "FFA", cultura: "MILHO", parceiro: "PARC_B" },
      { id: "3", farm: "FSF", cultura: "SOJA", parceiro: "" }, // Produção própria
      { id: "4", farm: "FSF", cultura: "FEIJAO", parceiro: "PARC_A" },
    ];

    const filterPlots = (
      selectedFarms: string[],
      selectedCrops: string[],
      selectedPartners: string[]
    ) => {
      return plots.filter((p) => {
        if (selectedFarms.length > 0 && !selectedFarms.includes(p.farm)) return false;
        if (selectedCrops.length > 0 && !selectedCrops.includes(p.cultura)) return false;
        if (selectedPartners.length > 0) {
          const isOwn = !p.parceiro;
          if (isOwn) {
            if (!selectedPartners.includes("__PROPRIO__")) return false;
          } else {
            if (!selectedPartners.includes(p.parceiro)) return false;
          }
        }
        return true;
      });
    };

    // Sem filtros: todos os 4
    expect(filterPlots([], [], [])).toHaveLength(4);

    // Filtro por cultura: SOJA
    expect(filterPlots([], ["SOJA"], [])).toHaveLength(2);

    // Filtro por parceiro: PARC_A
    expect(filterPlots([], [], ["PARC_A"])).toHaveLength(2);

    // Filtro por Produção Própria
    expect(filterPlots([], [], ["__PROPRIO__"])).toHaveLength(1);

    // Filtros combinados: FFA + SOJA + PARC_A
    expect(filterPlots(["FFA"], ["SOJA"], ["PARC_A"])).toHaveLength(1);
    expect(filterPlots(["FFA"], ["SOJA"], ["PARC_B"])).toHaveLength(0);
  });
});

describe("Mapa Gantt — Navegação no Tempo e Seleção de Mês", () => {
  it("calcula a data correta ao clicar em um mês do cabeçalho", () => {
    const calculateTargetDate = (col: { year: number; month: number; days: number }, refDate: string) => {
      const currentDay = refDate ? parseInt(refDate.split("-")[2] || "1", 10) : 1;
      const validDay = Math.min(Math.max(1, currentDay), col.days);
      const dayStr = String(validDay).padStart(2, "0");
      const monthStr = String(col.month + 1).padStart(2, "0");
      return `${col.year}-${monthStr}-${dayStr}`;
    };

    // Clicando em Maio de 2026 com data atual sendo 15/11/2026
    const targetMay = calculateTargetDate({ year: 2026, month: 4, days: 31 }, "2026-11-15");
    expect(targetMay).toBe("2026-05-15");

    // Clicando em Fevereiro de 2026 (28 dias) quando dia atual é 31
    const targetFeb = calculateTargetDate({ year: 2026, month: 1, days: 28 }, "2026-01-31");
    expect(targetFeb).toBe("2026-02-28");
  });

  it("avança e retrocede meses corretamente (+1 mês / -1 mês)", () => {
    const shiftMonth = (isoDate: string, delta: number): string => {
      const d = new Date(isoDate + "T12:00:00");
      d.setMonth(d.getMonth() + delta);
      const year = d.getFullYear();
      const month = String(d.getMonth() + 1).padStart(2, "0");
      const day = String(d.getDate()).padStart(2, "0");
      return `${year}-${month}-${day}`;
    };

    expect(shiftMonth("2026-11-03", 1)).toBe("2026-12-03");
    expect(shiftMonth("2026-11-03", -1)).toBe("2026-10-03");
    expect(shiftMonth("2026-12-15", 1)).toBe("2027-01-15");
    expect(shiftMonth("2026-01-15", -1)).toBe("2025-12-15");
  });
});

