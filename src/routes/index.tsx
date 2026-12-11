import { useState, useMemo } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import {
  LayoutDashboard,
  CalendarDays,
  BarChart3,
  AlertTriangle,
} from "lucide-react";
import {
  PivotPlanningGantt,
  type CockpitSharedFilters,
} from "@/components/planejamento/PivotPlanningGantt";
import { PlanningIndicators } from "@/components/planejamento/PlanningIndicators";
import {
  PlanningAlertsView,
  getDefaultCurrentSeasonIds,
} from "@/components/planejamento/PlanningAlertsView";
import { PivotGeoMap } from "@/components/mapa/PivotGeoMap";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { api } from "@/services/api";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Cockpit — Cockpit Agrícola" },
      { name: "description", content: "Visão consolidada do planejamento agrícola, cronograma de talhões irrigados e sequeiro, mapa georreferenciado e indicadores." },
      { property: "og:title", content: "Cockpit — Cockpit Agrícola" },
      { property: "og:description", content: "Visão consolidada do planejamento agrícola, cronograma de talhões irrigados e sequeiro, mapa georreferenciado e indicadores." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: CockpitPage,
});

function getTodayIso(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function CockpitPage() {
  const todayIso = useMemo(() => getTodayIso(), []);
  const [activeTab, setActiveTab] = useState<string>("cronograma");
  const [referenceDate, setReferenceDate] = useState<string>(todayIso);
  const [sharedFilters, setSharedFilters] = useState<CockpitSharedFilters | undefined>(undefined);
  const [customAlertsTotal, setCustomAlertsTotal] = useState<number | null>(null);

  const { data: seasons = [] } = useQuery({
    queryKey: ["safras-alertas"],
    queryFn: () => api.getSeasons().catch(() => []),
  });

  const { data: alertsData } = useQuery({
    queryKey: ["plan-date-alerts"],
    queryFn: () => api.getPlanDateAlerts(),
  });

  const defaultSeasonAlertsCount = useMemo(() => {
    const items = alertsData?.itens ?? [];
    if (seasons.length === 0) return alertsData?.resumo?.total ?? 0;
    const defaultSafraIds = getDefaultCurrentSeasonIds(seasons, todayIso);
    if (defaultSafraIds.length === 0) return alertsData?.resumo?.total ?? 0;
    const idSet = new Set(defaultSafraIds.map(String));
    return items.filter((it) => it.safra_id && idSet.has(String(it.safra_id))).length;
  }, [alertsData, seasons, todayIso]);

  const totalAlerts = customAlertsTotal !== null ? customAlertsTotal : defaultSeasonAlertsCount;


  const handleTabChange = (val: string) => {
    setActiveTab(val);
    if (val === "cronograma") {
      // Dispara resize para revalidar tamanho das camadas do Leaflet
      setTimeout(() => {
        window.dispatchEvent(new Event("resize"));
      }, 100);
    }
  };

  return (
    <div className="flex-1 space-y-6 p-4 sm:p-6 lg:p-8 w-full max-w-[1600px] mx-auto">
      {/* Cabeçalho */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-center gap-3">
          <div className="grid size-11 place-items-center rounded-xl bg-primary/10 border border-primary/20 text-primary shadow-xs">
            <LayoutDashboard className="size-5" />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
              Cockpit Operacional
            </h1>
            <p className="mt-1 text-xs sm:text-sm text-muted-foreground">
              Acompanhe o cronograma dinâmico de plantio dos talhões, mapa territorial georreferenciado e indicadores consolidados.
            </p>
          </div>
        </div>
      </div>

      {/* Abas do Cockpit: "Cronograma & Mapa", "Indicadores" e "Alertas" */}
      <Tabs value={activeTab} onValueChange={handleTabChange} className="w-full space-y-6">
        <div className="flex items-center justify-between border-b border-border pb-3">
          <TabsList className="bg-muted/70 p-1 border border-border/50">
            <TabsTrigger value="cronograma" className="flex items-center gap-2 px-4 py-2 text-sm font-semibold">
              <CalendarDays className="size-4" />
              Cronograma & Mapa
            </TabsTrigger>
            <TabsTrigger value="indicadores" className="flex items-center gap-2 px-4 py-2 text-sm font-semibold">
              <BarChart3 className="size-4" />
              Indicadores
            </TabsTrigger>
            <TabsTrigger value="alertas" className="flex items-center gap-2 px-4 py-2 text-sm font-semibold">
              <AlertTriangle className="size-4" />
              Alertas
              {totalAlerts > 0 && (
                <Badge
                  variant="destructive"
                  className="ml-0.5 h-5 min-w-5 px-1.5 text-[10px] font-bold"
                >
                  {totalAlerts}
                </Badge>
              )}
            </TabsTrigger>
          </TabsList>
        </div>

        {/* Aba 1: Cronograma (Gantt) + Mapa Geográfico Territorial de Pivôs com Filtro Unificado Sticky */}
        <TabsContent value="cronograma" className="space-y-6 focus-visible:outline-none">
          <div className="w-full">
            <PivotPlanningGantt
              showNewPlanButton={false}
              showRefreshButton={false}
              referenceDate={referenceDate}
              onReferenceDateChange={setReferenceDate}
              stickyFilterBar={true}
              onSharedFiltersChange={setSharedFilters}
            >
              {/* Mapa Territorial Geográfico dos Pivôs (Sincronizado com o Filtro Unificado acima) */}
              <div className="w-full pt-2">
                <PivotGeoMap
                  referenceDate={referenceDate}
                  onReferenceDateChange={setReferenceDate}
                  externalFilters={sharedFilters}
                  hideFilters={true}
                />
              </div>
            </PivotPlanningGantt>
          </div>
        </TabsContent>

        {/* Aba 2: Indicadores Agrícolas Separados */}
        <TabsContent value="indicadores" className="space-y-6 focus-visible:outline-none">
          <div className="w-full">
            <PlanningIndicators />
          </div>
        </TabsContent>

        {/* Aba 3: Alertas de Datas (Falta de Previsão de Colheita / Datas Reais Pendentes) */}
        <TabsContent value="alertas" className="space-y-6 focus-visible:outline-none">
          <div className="w-full">
            <PlanningAlertsView onTotalChange={setCustomAlertsTotal} />
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
