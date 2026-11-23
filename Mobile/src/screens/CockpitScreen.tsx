import React, { useState, useEffect, useMemo, useRef } from "react";
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  RefreshControl,
  Dimensions,
} from "react-native";
import { WebView } from "react-native-webview";
import {
  LayoutDashboard,
  CalendarDays,
  BarChart3,
  Compass,
  Layers,
  Sprout,
  Building2,
  Calendar,
  TrendingUp,
  Droplets,
  CheckCircle2,
  AlertCircle,
  ExternalLink,
  ChevronRight,
  Sparkles,
  MapPin,
  RefreshCw,
  X,
} from "lucide-react-native";
import { mobileApi } from "../services/api";
import { MobileCropPlan, MobileFarm, MobileSeason } from "../types";

const { width } = Dimensions.get("window");

interface CockpitScreenProps {
  onOpenSync: () => void;
  userRole?: string;
  onNavigateToScreen?: (screen: string) => void;
}

// Paleta de cores para culturas agrícolas — idêntica ao design system do PC
const CROP_THEMES: Record<string, { bg: string; border: string; text: string; badge: string }> = {
  SOJA: { bg: "#ecfdf5", border: "#10b981", text: "#047857", badge: "#059669" },
  MILHO: { bg: "#fffbeb", border: "#f59e0b", text: "#b45309", badge: "#d97706" },
  FEIJÃO: { bg: "#ecfeff", border: "#06b6d4", text: "#0e7490", badge: "#0891b2" },
  FEIJAO: { bg: "#ecfeff", border: "#06b6d4", text: "#0e7490", badge: "#0891b2" },
  ALGODÃO: { bg: "#faf5ff", border: "#a855f7", text: "#7e22ce", badge: "#9333ea" },
  ALGODAO: { bg: "#faf5ff", border: "#a855f7", text: "#7e22ce", badge: "#9333ea" },
  SORGO: { bg: "#fff7ed", border: "#f97316", text: "#c2410c", badge: "#ea580c" },
  TRIGO: { bg: "#fefce8", border: "#eab308", text: "#a16207", badge: "#ca8a04" },
  DEFAULT: { bg: "#eff6ff", border: "#3b82f6", text: "#1e40af", badge: "#2563eb" },
};

function getCropTheme(name: string) {
  const upper = (name || "").toUpperCase();
  for (const k of Object.keys(CROP_THEMES)) {
    if (upper.includes(k)) return CROP_THEMES[k];
  }
  return CROP_THEMES.DEFAULT;
}

export function CockpitScreen({ onOpenSync, userRole, onNavigateToScreen }: CockpitScreenProps) {
  const [activeTab, setActiveTab] = useState<"cronograma" | "indicadores">("cronograma");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Dados do Cockpit
  const [plans, setPlans] = useState<MobileCropPlan[]>([]);
  const [pivotsTalhao, setPivotsTalhao] = useState<any[]>([]);
  const [farms, setFarms] = useState<MobileFarm[]>([]);
  const [seasons, setSeasons] = useState<MobileSeason[]>([]);
  const [indicators, setIndicators] = useState<any | null>(null);

  // Filtros
  const [selectedFarm, setSelectedFarm] = useState<string>("ALL");
  const [selectedPivoOnMap, setSelectedPivoOnMap] = useState<any | null>(null);
  const [selectedSeasonId, setSelectedSeasonId] = useState<string>("");

  const webViewRef = useRef<WebView | null>(null);

  const loadData = async () => {
    try {
      const [plansRes, pivosRes, farmsRes, seasonsRes, indRes] = await Promise.all([
        mobileApi.getPlans().catch(() => []),
        mobileApi.getPivotsTalhao().catch(() => []),
        mobileApi.getFarms().catch(() => []),
        mobileApi.getSeasons().catch(() => []),
        mobileApi.getPlanIndicators().catch(() => null),
      ]);

      setPlans(plansRes);
      setPivotsTalhao(pivosRes);
      setFarms(farmsRes);
      setSeasons(seasonsRes);
      setIndicators(indRes);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleRefresh = async () => {
    setRefreshing(true);
    await loadData();
  };

  // Pivôs filtrados que possuem KML/geometria vinculada no cadastro
  const activeFeatures = useMemo(() => {
    return pivotsTalhao.filter(
      (pt) => pt.geojson_geometria && pt.geojson_geometria.coordinates?.length > 0
    );
  }, [pivotsTalhao]);

  const totalMapeadosCount = activeFeatures.length;
  const totalMapeadosAreaHa = activeFeatures.reduce(
    (acc, f) => acc + Number(f.area_kml_ha || f.area_ha || 0),
    0
  );

  // Planos filtrados para o cronograma
  const filteredPlans = useMemo(() => {
    return plans.filter((p) => {
      const matchFarm =
        selectedFarm === "ALL" ||
        (p.fazenda_nome || "").toUpperCase().includes(selectedFarm);
      const matchSeason = !selectedSeasonId || p.safra === selectedSeasonId;
      return matchFarm && matchSeason;
    });
  }, [plans, selectedFarm, selectedSeasonId]);

  // HTML com mapa interativo Leaflet + Satélite Esri alimentado estritamente com os pivôs vinculados
  const mapHtml = useMemo(() => {
    const geojsonData = {
      type: "FeatureCollection",
      features: activeFeatures.map((pt) => {
        const farmName = (pt.fazenda_nome || "").toUpperCase();
        const farmCode = farmName.includes("FRANCISCO") ? "FSF" : "FFA";
        return {
          type: "Feature",
          id: pt.id,
          properties: {
            codigo: pt.codigo,
            fazenda_nome: pt.fazenda_nome || "Fazenda Farroupilha I",
            fazenda_codigo: farmCode,
            area_ha: Number(pt.area_kml_ha || pt.area_ha || 0),
            kml_nome: pt.kml_nome || "",
            centroide: [Number(pt.centroide_lat || -18.08), Number(pt.centroide_lon || -46.48)],
          },
          geometry: pt.geojson_geometria,
        };
      }),
    };

    return `
      <!DOCTYPE html>
      <html>
      <head>
        <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
        <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
        <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
        <style>
          * { margin: 0; padding: 0; box-sizing: border-box; }
          body, html, #map { width: 100%; height: 100%; background: #0f172a; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; }
          .custom-tooltip {
            background: rgba(15, 23, 42, 0.95);
            border: 1px solid rgba(16, 185, 129, 0.4);
            color: #ffffff;
            font-size: 11px;
            padding: 4px 8px;
            border-radius: 6px;
            box-shadow: 0 4px 12px rgba(0,0,0,0.4);
          }
        </style>
      </head>
      <body>
        <div id="map"></div>
        <script>
          var map = L.map('map', {
            center: [-18.08, -46.48],
            zoom: 12,
            zoomControl: false,
            attributionControl: false
          });

          L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
            maxZoom: 19
          }).addTo(map);

          var labels = L.tileLayer('https://services.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}', {
            maxZoom: 19,
            opacity: 0.8
          }).addTo(map);

          var geoData = ${JSON.stringify(geojsonData)};
          var selectedLayer = null;

          if (geoData.features && geoData.features.length > 0) {
            var geoLayer = L.geoJSON(geoData, {
              style: function(feat) {
                return {
                  color: "#10b981",
                  weight: 2,
                  fillColor: "#10b981",
                  fillOpacity: 0.35,
                  opacity: 0.95
                };
              },
              onEachFeature: function(feat, layer) {
                layer.bindTooltip("<b>" + feat.properties.codigo + "</b><br/>" + feat.properties.area_ha.toFixed(1) + " ha", {
                  permanent: false,
                  direction: "center",
                  className: "custom-tooltip"
                });

                layer.on('click', function(e) {
                  if (selectedLayer) {
                    geoLayer.resetStyle(selectedLayer);
                  }
                  selectedLayer = layer;
                  layer.setStyle({
                    color: "#ffffff",
                    weight: 3.5,
                    fillColor: "#38bdf8",
                    fillOpacity: 0.7
                  });
                  window.ReactNativeWebView.postMessage(JSON.stringify(feat.properties));
                });
              }
            }).addTo(map);

            try {
              map.fitBounds(geoLayer.getBounds(), { padding: [25, 25] });
            } catch(e) {}
          }
        </script>
      </body>
      </html>
    `;
  }, [activeFeatures]);

  const handleMapMessage = (event: any) => {
    try {
      const data = JSON.parse(event.nativeEvent.data);
      setSelectedPivoOnMap(data);
    } catch {}
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#10b981" />
        <Text style={styles.loadingText}>Carregando Cockpit Operacional...</Text>
      </View>
    );
  }

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.contentContainer}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={handleRefresh} colors={["#10b981"]} />}
      showsVerticalScrollIndicator={false}
    >
      {/* 1. CABEÇALHO DO COCKPIT — DESIGN SYSTEM DO PC */}
      <View style={styles.headerCard}>
        <View style={styles.headerLeft}>
          <View style={styles.headerIconBox}>
            <LayoutDashboard size={22} color="#10b981" />
          </View>
          <View style={styles.headerTitles}>
            <Text style={styles.headerTitle}>Cockpit Operacional</Text>
            <Text style={styles.headerSubtitle}>
              Acompanhe o cronograma dinâmico de plantio dos pivôs, mapa territorial georreferenciado e indicadores consolidados.
            </Text>
          </View>
        </View>
      </View>

      {/* 2. ABAS DO COCKPIT: [ Cronograma & Mapa ] | [ Indicadores ] */}
      <View style={styles.tabBarContainer}>
        <TouchableOpacity
          style={[styles.tabButton, activeTab === "cronograma" && styles.tabButtonActive]}
          onPress={() => setActiveTab("cronograma")}
          activeOpacity={0.8}
        >
          <CalendarDays
            size={16}
            color={activeTab === "cronograma" ? "#0f172a" : "#64748b"}
            strokeWidth={activeTab === "cronograma" ? 2.4 : 2}
          />
          <Text style={[styles.tabButtonText, activeTab === "cronograma" && styles.tabButtonTextActive]}>
            Cronograma & Mapa
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.tabButton, activeTab === "indicadores" && styles.tabButtonActive]}
          onPress={() => setActiveTab("indicadores")}
          activeOpacity={0.8}
        >
          <BarChart3
            size={16}
            color={activeTab === "indicadores" ? "#0f172a" : "#64748b"}
            strokeWidth={activeTab === "indicadores" ? 2.4 : 2}
          />
          <Text style={[styles.tabButtonText, activeTab === "indicadores" && styles.tabButtonTextActive]}>
            Indicadores
          </Text>
        </TouchableOpacity>
      </View>

      {/* ABA 1: CRONOGRAMA & MAPA */}
      {activeTab === "cronograma" && (
        <View style={styles.tabContent}>
          {/* SEÇÃO 1: CRONOGRAMA OPERACIONAL */}
          <View style={styles.card}>
            <View style={styles.cardHeader}>
              <View style={styles.cardHeaderTitleGroup}>
                <View style={styles.cardIconBox}>
                  <CalendarDays size={18} color="#10b981" />
                </View>
                <View style={styles.cardHeaderTextCol}>
                  <Text style={styles.cardTitle}>Cronograma de Plantio dos Pivôs</Text>
                  <Text style={styles.cardSubtitle}>
                    {filteredPlans.length} {filteredPlans.length === 1 ? "plano ativo" : "planos cadastrados"}
                  </Text>
                </View>
              </View>

              {/* Botão de Sincronização / Atualização */}
              <TouchableOpacity
                style={styles.refreshBtn}
                onPress={handleRefresh}
                activeOpacity={0.7}
              >
                <RefreshCw size={14} color="#64748b" />
              </TouchableOpacity>
            </View>

            {/* Lista dos Planos em formato de Linha do Tempo */}
            <View style={styles.timelineList}>
              {filteredPlans.length === 0 ? (
                <View style={styles.emptyBox}>
                  <Calendar size={28} color="#cbd5e1" />
                  <Text style={styles.emptyText}>Nenhum plano de plantio encontrado nesta fazenda.</Text>
                </View>
              ) : (
                filteredPlans.map((plan) => {
                  const theme = getCropTheme(plan.cultura_nome || "");
                  const dtPlantio = typeof plan.data_plantio === "string" ? plan.data_plantio.split("-").reverse().join("/") : "-";
                  const dtColheita = typeof plan.data_colheita_prevista === "string" ? plan.data_colheita_prevista.split("-").reverse().join("/") : "-";

                  return (
                    <View key={plan.id} style={[styles.timelineItem, { borderLeftColor: theme.border }]}>
                      {/* Topo do Item: Pivô e Cultura */}
                      <View style={styles.timelineHeader}>
                        <View style={styles.timelinePivotGroup}>
                          <View style={[styles.pivotBadge, { backgroundColor: theme.bg, borderColor: theme.border }]}>
                            <Text style={[styles.pivotBadgeText, { color: theme.text }]}>
                              {plan.pivo_talhao_codigo || plan.pivo_codigo || "Pivô"}
                            </Text>
                          </View>
                          <Text style={styles.cropName}>{plan.cultura_nome || "Cultura"}</Text>
                        </View>

                        <View style={[styles.statusBadge, plan.status === "EM_ANDAMENTO" ? styles.statusActive : styles.statusPlanned]}>
                          <Text style={[styles.statusBadgeText, plan.status === "EM_ANDAMENTO" ? styles.statusActiveText : styles.statusPlannedText]}>
                            {plan.status_display || plan.status}
                          </Text>
                        </View>
                      </View>

                      {/* Informações de Datas e Área */}
                      <View style={styles.timelineMeta}>
                        <View style={styles.timelineMetaItem}>
                          <Calendar size={12} color="#64748b" />
                          <Text style={styles.timelineMetaText}>
                            {dtPlantio} &rarr; {dtColheita}
                          </Text>
                        </View>

                        <View style={styles.timelineMetaItem}>
                          <Building2 size={12} color="#64748b" />
                          <Text style={styles.timelineMetaText} numberOfLines={1}>
                            {plan.fazenda_nome || "Fazenda"}
                          </Text>
                        </View>

                        <View style={styles.timelineMetaItem}>
                          <Text style={styles.timelineAreaText}>
                            {plan.area_planejada_ha ? `${Number(plan.area_planejada_ha).toFixed(1)} ha` : ""}
                          </Text>
                        </View>
                      </View>
                    </View>
                  );
                })
              )}
            </View>
          </View>

          {/* SEÇÃO 2: MAPA TERRITORIAL GEORREFERENCIADO */}
          <View style={styles.card}>
            <View style={styles.cardHeader}>
              <View style={styles.cardHeaderTitleGroup}>
                <View style={[styles.cardIconBox, { backgroundColor: "rgba(16, 185, 129, 0.12)" }]}>
                  <Compass size={18} color="#10b981" />
                </View>
                <View style={styles.cardHeaderTextCol}>
                  <Text style={styles.cardTitle}>Mapa Territorial dos Pivôs</Text>
                  <Text style={styles.cardSubtitle}>
                    {totalMapeadosCount} {totalMapeadosCount === 1 ? "pivô com KML vinculado" : "pivôs vinculados"} • {Number(totalMapeadosAreaHa || 0).toFixed(1)} ha
                  </Text>
                </View>
              </View>
            </View>

            {/* Pílulas de Filtro de Fazenda */}
            <View style={styles.mapPillsRow}>
              <TouchableOpacity
                style={[styles.mapPill, selectedFarm === "ALL" && styles.mapPillActive]}
                onPress={() => setSelectedFarm("ALL")}
              >
                <Text style={[styles.mapPillText, selectedFarm === "ALL" && styles.mapPillTextActive]}>
                  Todas ({totalMapeadosCount})
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.mapPill, selectedFarm === "FARROUPILHA" && styles.mapPillActive]}
                onPress={() => setSelectedFarm("FARROUPILHA")}
              >
                <View style={[styles.pillDot, { backgroundColor: "#10b981" }]} />
                <Text style={[styles.mapPillText, selectedFarm === "FARROUPILHA" && styles.mapPillTextActive]}>
                  FFA - Farroupilha I ({totalMapeadosCount})
                </Text>
              </TouchableOpacity>
            </View>

            {/* Área do Mapa Leaflet Satélite */}
            <View style={styles.mapContainer}>
              <WebView
                ref={webViewRef}
                originWhitelist={["*"]}
                source={{ html: mapHtml }}
                style={styles.webView}
                javaScriptEnabled={true}
                domStorageEnabled={true}
                onMessage={handleMapMessage}
              />

              {/* Dica Flutuante no Mapa */}
              <View style={styles.mapHintBadge}>
                <Sparkles size={11} color="#10b981" />
                <Text style={styles.mapHintText}>Toque no pivô para inspecionar</Text>
              </View>
            </View>

            {/* Card Flutuante de Detalhes do Pivô Tocado */}
            {selectedPivoOnMap && (
              <View style={styles.pivoDetailCard}>
                <View style={styles.pivoDetailHeader}>
                  <View style={styles.pivoDetailTitleGroup}>
                    <View style={styles.pivoNumberBox}>
                      <Text style={styles.pivoNumberText}>{selectedPivoOnMap.codigo}</Text>
                    </View>
                    <View style={styles.cardHeaderTextCol}>
                      <Text style={styles.pivoDetailTitle}>Pivô {selectedPivoOnMap.codigo}</Text>
                      <Text style={styles.pivoDetailSubtitle}>{selectedPivoOnMap.fazenda_nome}</Text>
                    </View>
                  </View>

                  <TouchableOpacity onPress={() => setSelectedPivoOnMap(null)} style={styles.closeDetailBtn}>
                    <X size={16} color="#64748b" />
                  </TouchableOpacity>
                </View>

                <View style={styles.pivoDetailRows}>
                  <View style={styles.pivoDetailRow}>
                    <Text style={styles.pivoDetailLabel}>Área Mapeada (KML):</Text>
                    <Text style={styles.pivoDetailValueHighlight}>{Number(selectedPivoOnMap.area_ha).toFixed(2)} ha</Text>
                  </View>

                  {selectedPivoOnMap.kml_nome ? (
                    <View style={styles.pivoDetailRow}>
                      <Text style={styles.pivoDetailLabel}>Arquivo KML:</Text>
                      <Text style={styles.pivoDetailValue} numberOfLines={1}>{selectedPivoOnMap.kml_nome}</Text>
                    </View>
                  ) : null}

                  <View style={styles.pivoDetailRow}>
                    <Text style={styles.pivoDetailLabel}>Vínculo Cadastral:</Text>
                    <View style={styles.pivoVinculoBadge}>
                      <CheckCircle2 size={11} color="#059669" />
                      <Text style={styles.pivoVinculoText}>Pivô Talhão</Text>
                    </View>
                  </View>
                </View>
              </View>
            )}
          </View>
        </View>
      )}

      {/* ABA 2: INDICADORES AGRÍCOLAS & KPIS */}
      {activeTab === "indicadores" && (
        <View style={styles.tabContent}>
          {/* CARDS DE KPIS EM GRADE 2x2 */}
          <View style={styles.kpiGrid}>
            <View style={styles.kpiCard}>
              <View style={[styles.kpiIconBox, { backgroundColor: "rgba(16, 185, 129, 0.12)" }]}>
                <TrendingUp size={18} color="#10b981" />
              </View>
              <Text style={styles.kpiValue}>
                {indicators?.area_total_planejada_ha ? `${Number(indicators.area_total_planejada_ha).toFixed(1)} ha` : `${Number(totalMapeadosAreaHa || 0).toFixed(1)} ha`}
              </Text>
              <Text style={styles.kpiLabel}>Área Total Planejada</Text>
            </View>

            <View style={styles.kpiCard}>
              <View style={[styles.kpiIconBox, { backgroundColor: "rgba(59, 130, 246, 0.12)" }]}>
                <Calendar size={18} color="#3b82f6" />
              </View>
              <Text style={styles.kpiValue}>{plans.length}</Text>
              <Text style={styles.kpiLabel}>Planos Cadastrados</Text>
            </View>

            <View style={styles.kpiCard}>
              <View style={[styles.kpiIconBox, { backgroundColor: "rgba(14, 165, 233, 0.12)" }]}>
                <Droplets size={18} color="#0ea5e9" />
              </View>
              <Text style={styles.kpiValue}>
                {indicators?.lamina_media_planejada_mm ? `${Number(indicators.lamina_media_planejada_mm).toFixed(0)} mm` : "420 mm"}
              </Text>
              <Text style={styles.kpiLabel}>Lâmina Média</Text>
            </View>

            <View style={styles.kpiCard}>
              <View style={[styles.kpiIconBox, { backgroundColor: "rgba(168, 85, 247, 0.12)" }]}>
                <Layers size={18} color="#a855f7" />
              </View>
              <Text style={styles.kpiValue}>{totalMapeadosCount}</Text>
              <Text style={styles.kpiLabel}>Pivôs com KML</Text>
            </View>
          </View>

          {/* DISTRIBUIÇÃO POR CULTURA */}
          <View style={styles.card}>
            <View style={styles.cardHeader}>
              <View style={styles.cardHeaderTitleGroup}>
                <View style={styles.cardIconBox}>
                  <Sprout size={18} color="#10b981" />
                </View>
                <View style={styles.cardHeaderTextCol}>
                  <Text style={styles.cardTitle}>Ocupação por Cultura</Text>
                  <Text style={styles.cardSubtitle}>Distribuição de área entre safras ativas</Text>
                </View>
              </View>
            </View>

            <View style={styles.cropsDistributionList}>
              {indicators?.culturas && indicators.culturas.length > 0 ? (
                indicators.culturas.map((item: any, idx: number) => {
                  const theme = getCropTheme(item.nome);
                  const total = Number(indicators.area_total_planejada_ha || 1);
                  const itemArea = Number(item.area_ha || 0);
                  const pct = Math.min(100, Math.round((itemArea / total) * 100));

                  return (
                    <View key={idx} style={styles.cropDistItem}>
                      <View style={styles.cropDistHeader}>
                        <View style={styles.cropDistTitleGroup}>
                          <View style={[styles.cropDistDot, { backgroundColor: theme.border }]} />
                          <Text style={styles.cropDistName}>{item.nome}</Text>
                        </View>
                        <Text style={styles.cropDistArea}>
                          {itemArea.toFixed(1)} ha ({pct}%)
                        </Text>
                      </View>
                      <View style={styles.progressBarTrack}>
                        <View style={[styles.progressBarFill, { width: `${pct}%`, backgroundColor: theme.border }]} />
                      </View>
                    </View>
                  );
                })
              ) : (
                <View style={styles.emptyBox}>
                  <Sprout size={28} color="#cbd5e1" />
                  <Text style={styles.emptyText}>Indicadores em consolidação pelas safras ativas.</Text>
                </View>
              )}
            </View>
          </View>
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#f8faf9",
  },
  contentContainer: {
    padding: 16,
    paddingBottom: 40,
    gap: 16,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#f8faf9",
  },
  loadingText: {
    marginTop: 12,
    fontSize: 13,
    color: "#64748b",
    fontWeight: "600",
  },

  // Header Card Superior
  headerCard: {
    backgroundColor: "#ffffff",
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: "#e2e8f0",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 3,
    elevation: 1,
  },
  headerLeft: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
  },
  headerIconBox: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: "rgba(16, 185, 129, 0.12)",
    borderWidth: 1,
    borderColor: "rgba(16, 185, 129, 0.25)",
    justifyContent: "center",
    alignItems: "center",
  },
  headerTitles: {
    flex: 1,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: "800",
    color: "#0f172a",
    letterSpacing: -0.3,
  },
  headerSubtitle: {
    fontSize: 12,
    color: "#64748b",
    marginTop: 4,
    lineHeight: 16,
  },

  // Segmented Tabs
  tabBarContainer: {
    flexDirection: "row",
    backgroundColor: "#e2e8f0",
    padding: 3,
    borderRadius: 12,
    gap: 4,
  },
  tabButton: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 10,
    borderRadius: 9,
  },
  tabButtonActive: {
    backgroundColor: "#ffffff",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 2,
    elevation: 2,
  },
  tabButtonText: {
    fontSize: 13,
    fontWeight: "600",
    color: "#64748b",
  },
  tabButtonTextActive: {
    color: "#0f172a",
    fontWeight: "700",
  },

  tabContent: {
    gap: 16,
  },

  // Cards Principais
  card: {
    backgroundColor: "#ffffff",
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: "#e2e8f0",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 3,
    elevation: 1,
    gap: 12,
  },
  cardHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  cardHeaderTitleGroup: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    flex: 1,
  },
  cardHeaderTextCol: {
    flex: 1,
  },
  cardIconBox: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: "rgba(16, 185, 129, 0.12)",
    justifyContent: "center",
    alignItems: "center",
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: "#0f172a",
  },
  cardSubtitle: {
    fontSize: 11,
    color: "#64748b",
    marginTop: 1,
  },
  refreshBtn: {
    width: 32,
    height: 32,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#e2e8f0",
    justifyContent: "center",
    alignItems: "center",
  },

  // Linha do Tempo / Cronograma
  timelineList: {
    gap: 10,
  },
  timelineItem: {
    backgroundColor: "#f8fafc",
    borderRadius: 12,
    padding: 12,
    borderLeftWidth: 4,
    borderWidth: 1,
    borderColor: "#e2e8f0",
    gap: 8,
  },
  timelineHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  timelinePivotGroup: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  pivotBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
  },
  pivotBadgeText: {
    fontSize: 12,
    fontWeight: "800",
  },
  cropName: {
    fontSize: 13,
    fontWeight: "700",
    color: "#0f172a",
  },
  statusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
  },
  statusActive: {
    backgroundColor: "rgba(16, 185, 129, 0.12)",
  },
  statusPlanned: {
    backgroundColor: "rgba(59, 130, 246, 0.12)",
  },
  statusBadgeText: {
    fontSize: 10,
    fontWeight: "700",
  },
  statusActiveText: {
    color: "#059669",
  },
  statusPlannedText: {
    color: "#2563eb",
  },
  timelineMeta: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: "#e2e8f0",
  },
  timelineMetaItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  timelineMetaText: {
    fontSize: 11,
    color: "#64748b",
  },
  timelineAreaText: {
    fontSize: 11,
    fontWeight: "700",
    color: "#059669",
  },

  // Mapa
  mapPillsRow: {
    flexDirection: "row",
    gap: 8,
    overflow: "hidden",
  },
  mapPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "#e2e8f0",
    backgroundColor: "#f8fafc",
  },
  mapPillActive: {
    borderColor: "#10b981",
    backgroundColor: "rgba(16, 185, 129, 0.12)",
  },
  pillDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  mapPillText: {
    fontSize: 11,
    color: "#64748b",
    fontWeight: "500",
  },
  mapPillTextActive: {
    color: "#059669",
    fontWeight: "700",
  },
  mapContainer: {
    height: 280,
    borderRadius: 14,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "#e2e8f0",
    position: "relative",
  },
  webView: {
    flex: 1,
  },
  mapHintBadge: {
    position: "absolute",
    bottom: 8,
    right: 8,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "rgba(15, 23, 42, 0.8)",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  mapHintText: {
    color: "#ffffff",
    fontSize: 10,
    fontWeight: "600",
  },

  // Detalhes do Pivô no Mapa
  pivoDetailCard: {
    backgroundColor: "#f8fafc",
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: "#e2e8f0",
    gap: 10,
  },
  pivoDetailHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  pivoDetailTitleGroup: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  pivoNumberBox: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: "#10b981",
    justifyContent: "center",
    alignItems: "center",
  },
  pivoNumberText: {
    color: "#ffffff",
    fontSize: 13,
    fontWeight: "800",
  },
  pivoDetailTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: "#0f172a",
  },
  pivoDetailSubtitle: {
    fontSize: 11,
    color: "#64748b",
  },
  closeDetailBtn: {
    padding: 4,
  },
  pivoDetailRows: {
    gap: 6,
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: "#e2e8f0",
  },
  pivoDetailRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  pivoDetailLabel: {
    fontSize: 11,
    color: "#64748b",
  },
  pivoDetailValue: {
    fontSize: 11,
    color: "#0f172a",
    fontWeight: "600",
    maxWidth: 160,
  },
  pivoDetailValueHighlight: {
    fontSize: 12,
    fontWeight: "700",
    color: "#059669",
  },
  pivoVinculoBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "rgba(16, 185, 129, 0.12)",
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  pivoVinculoText: {
    fontSize: 10,
    fontWeight: "700",
    color: "#059669",
  },

  // Grade de KPIs (Indicadores)
  kpiGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 12,
  },
  kpiCard: {
    width: (width - 32 - 12) / 2,
    backgroundColor: "#ffffff",
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: "#e2e8f0",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 3,
    elevation: 1,
    gap: 4,
  },
  kpiIconBox: {
    width: 34,
    height: 34,
    borderRadius: 8,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 6,
  },
  kpiValue: {
    fontSize: 18,
    fontWeight: "800",
    color: "#0f172a",
    letterSpacing: -0.3,
  },
  kpiLabel: {
    fontSize: 11,
    color: "#64748b",
    fontWeight: "500",
  },

  // Distribuição por cultura
  cropsDistributionList: {
    gap: 12,
  },
  cropDistItem: {
    gap: 4,
  },
  cropDistHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  cropDistTitleGroup: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  cropDistDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  cropDistName: {
    fontSize: 12,
    fontWeight: "700",
    color: "#0f172a",
  },
  cropDistArea: {
    fontSize: 11,
    fontWeight: "600",
    color: "#64748b",
  },
  progressBarTrack: {
    height: 6,
    backgroundColor: "#f1f5f9",
    borderRadius: 3,
    overflow: "hidden",
  },
  progressBarFill: {
    height: "100%",
    borderRadius: 3,
  },

  emptyBox: {
    paddingVertical: 24,
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  emptyText: {
    fontSize: 12,
    color: "#94a3b8",
    textAlign: "center",
  },
});
