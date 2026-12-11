import React from "react";
import { createFileRoute } from "@tanstack/react-router";
import { BatchPivotPlanningView } from "@/components/planejamento/BatchPivotPlanningView";

export const Route = createFileRoute("/planejamento")({
  head: () => ({
    meta: [
      { title: "Planejamento de Cultivo — Cockpit Agrícola" },
      {
        name: "description",
        content:
          "Módulo de planejamento de cultivo ágil por talhão físico, ciclos agronômicos e ocupação das áreas produtivas.",
      },
      { property: "og:title", content: "Planejamento de Cultivo — Cockpit Agrícola" },
      {
        property: "og:description",
        content:
          "Módulo de planejamento de cultivo ágil por talhão físico, ciclos agronômicos e ocupação das áreas produtivas.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: PlanejamentoPage,
});

function PlanejamentoPage() {
  return (
    <div className="flex-1 space-y-6 p-4 sm:p-6 lg:p-8 w-full max-w-[1600px] mx-auto">
      <BatchPivotPlanningView />
    </div>
  );
}