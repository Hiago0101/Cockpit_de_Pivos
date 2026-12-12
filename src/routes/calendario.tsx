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
    <div className="flex-1 min-w-0 w-full space-y-6 p-4 sm:p-6 lg:p-8 2xl:px-10">
      <PlanningCalendar />
    </div>
  ),
});