import { createFileRoute } from "@tanstack/react-router";
import { PlanningIndicators } from "@/components/planejamento/PlanningIndicators";

export const Route = createFileRoute("/indicadores")({
  head: () => ({
    meta: [
      { title: "Indicadores Agrícolas — Cockpit Agrícola" },
      { name: "description", content: "Indicadores analíticos de planejamento de safras e produtividade dos talhões." },
      { property: "og:title", content: "Indicadores Agrícolas — Cockpit Agrícola" },
      { property: "og:description", content: "Indicadores analíticos de planejamento de safras e produtividade dos talhões." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => (
    <div className="flex-1 min-w-0 w-full space-y-6 p-4 sm:p-6 lg:p-8 2xl:px-10">
      <PlanningIndicators />
    </div>
  ),
});