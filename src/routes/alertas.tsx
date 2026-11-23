import { createFileRoute } from "@tanstack/react-router";
import { AlertTriangle } from "lucide-react";
import { PlanningAlertsView } from "@/components/planejamento/PlanningAlertsView";

export const Route = createFileRoute("/alertas")({
  head: () => ({ meta: [
    { title: "Alertas — Cockpit de Pivôs" },
    { name: "description", content: "Área de alertas e pendências de datas do planejamento agrícola." },
    { property: "og:title", content: "Alertas — Cockpit de Pivôs" },
    { property: "og:description", content: "Área de alertas e pendências de datas do planejamento agrícola." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }),
  component: AlertasPage,
});

function AlertasPage() {
  return (
    <div className="flex-1 space-y-6 p-4 sm:p-6 lg:p-8 w-full max-w-[1600px] mx-auto">
      <div className="flex items-center gap-3">
        <div className="grid size-11 place-items-center rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-600 dark:text-amber-400 shadow-xs">
          <AlertTriangle className="size-5" />
        </div>
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
            Alertas de Planejamento
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-muted-foreground">
            Acompanhe planejamentos sem previsão de colheita ou plantios/colheitas passadas sem datas reais preenchidas.
          </p>
        </div>
      </div>
      <PlanningAlertsView />
    </div>
  );
}