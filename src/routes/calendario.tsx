import { createFileRoute } from "@tanstack/react-router";
import { PlanningCalendar } from "@/components/planejamento/PlanningCalendar";

export const Route = createFileRoute("/calendario")({
  head: () => ({
    meta: [
      { title: "Calendário Operacional — Cockpit Agrícola" },
      { name: "description", content: "Cronograma temporal integrado de plantio e colheita dos talhões e safras." },
      { property: "og:title", content: "Calendário Operacional — Cockpit Agrícola" },
      { property: "og:description", content: "Cronograma temporal integrado de plantio e colheita dos talhões e safras." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => (
    <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto space-y-6">
      <PlanningCalendar />
    </div>
  ),
});