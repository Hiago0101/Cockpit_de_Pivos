import React from "react";
import { describe, expect, it, vi } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { StatusBadge } from "@/components/planejamento/StatusBadge";
import { PlanFormModal } from "@/components/planejamento/PlanFormModal";
import { api, type CropPlanStatus } from "@/services/api";

describe("Planejamento Agrícola — Componentes e Regras", () => {
  it.each([
    ["RASCUNHO", "Rascunho"],
    ["PLANEJADO", "Planejado"],
    ["FINALIZADO", "Plantado"],
    ["EM_ANDAMENTO", "Em Andamento"],
    ["CONCLUIDO", "Concluído"],
    ["CANCELADO", "Cancelado"],
  ] as [CropPlanStatus, string][])("renders correct status badge for %s", (status, expectedText) => {
    const { getByText } = render(<StatusBadge status={status} />);
    expect(getByText(expectedText)).toBeDefined();
  });

  it("calculates progress and handles custom status values gracefully", () => {
    const { getByText } = render(<StatusBadge status="CUSTOM_STATUS" />);
    expect(getByText("CUSTOM_STATUS")).toBeDefined();
  });

  it("PlanFormModal loads Pivôs Talhão and displays them in field selector", async () => {
    vi.spyOn(api, "getCrops").mockResolvedValue([
      { id: "c-1", descricao: "SOJA TRANSGÊNICA" },
    ]);
    vi.spyOn(api, "getSeasons").mockResolvedValue([
      { id: "s-1", nome: "25/26", data_inicio: "2025-10-01", data_fim: "2026-03-31" },
    ]);
    vi.spyOn(api, "getFarms").mockResolvedValue([
      { id: "faz-1", nome: "FAZENDA FARROUPILHA I", codigo: "FAZ-01" },
    ]);
    const mockPivotsTalhao = [
      {
        id: "pt-1",
        codigo: "PV-01A",
        nome: "PV-01A",
        descricao: "Talhão 01A",
        area_ha: 103.00,
        fazenda: "faz-1",
        pivo_fisico: "fis-1",
        pivo_fisico_codigo: "PIVO 1",
      },
      {
        id: "pt-2",
        codigo: "PV-01B",
        nome: "PV-01B",
        descricao: "Talhão 01B",
        area_ha: 103.00,
        fazenda: "faz-1",
        pivo_fisico: "fis-1",
        pivo_fisico_codigo: "PIVO 1",
      },
    ];
    vi.spyOn(api, "getPivotsTalhao").mockResolvedValue(mockPivotsTalhao as any);
    vi.spyOn(api, "getPivots").mockResolvedValue([
      { id: "p-1", codigo: "PIV-01", nome: "Pivô Central 01", talhao: "fis-1", fazenda: "faz-1" },
    ] as any);

    render(
      <PlanFormModal
        isOpen={true}
        onClose={vi.fn()}
        onSuccess={vi.fn()}
      />
    );

    // Confirma que api.getPivotsTalhao foi chamado
    await waitFor(() => {
      expect(api.getPivotsTalhao).toHaveBeenCalled();
    });

    // Seleciona a fazenda
    const farmSelect = screen.getByLabelText(/Fazenda \/ Filial/i);
    fireEvent.change(farmSelect, { target: { value: "faz-1" } });

    // Verifica que as opções do Pivô Talhão estão presentes no seletor
    await waitFor(() => {
      expect(screen.getByText(/PV-01A/)).toBeDefined();
      expect(screen.getByText(/PV-01B/)).toBeDefined();
    });

    // Seleciona o Pivô Talhão PV-01A
    const fieldSelect = screen.getByLabelText(/Talhão de Cultivo/i);
    fireEvent.change(fieldSelect, { target: { value: "pt-1" } });

    // Verifica que a área planejada foi preenchida automaticamente com a área do Pivô Talhão (103 ha)
    const areaInput = screen.getByLabelText(/Área Planejada/i) as HTMLInputElement;
    expect(areaInput.value).toBe("103");
  });
});
