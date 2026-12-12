import {
  Building2,
  Calendar,
  CalendarDays,
  CalendarRange,
  CircleGauge,
  Grid3x3,
  Layers,
  Leaf,
  Settings,
  Sprout,
  Dna,
  Handshake,
  Sparkles,
  type LucideIcon,
} from "lucide-react";

export type AppPath =
  | "/"
  | "/planejamento"
  | "/ciclos"
  | "/safras"
  | "/fazendas"
  | "/talhoes"
  | "/pivos-talhao"
  | "/culturas"
  | "/variedades"
  | "/parceiros"
  | "/mapa"
  | "/janelas-de-oportunidade"
  | "/calendario"
  | "/irrigacao"
  | "/operacoes"
  | "/alertas"
  | "/indicadores"
  | "/configuracoes"
  | "/sistema"
  | "/guia";

export type NavigationItem = {
  label: string;
  path: AppPath;
  icon: LucideIcon;
  modulo?: string;
};

// Rotas ativas exibidas no painel esquerdo
export const primaryNavigation: NavigationItem[] = [
  { label: "Cockpit", path: "/", icon: CircleGauge, modulo: "cockpit" },
  { label: "Planejamento", path: "/planejamento", icon: CalendarDays, modulo: "planejamento" },
  { label: "Ciclos", path: "/ciclos", icon: CalendarRange, modulo: "ciclos" },
  { label: "Safras", path: "/safras", icon: Calendar, modulo: "safras" },
  { label: "Fazendas", path: "/fazendas", icon: Building2, modulo: "fazendas" },
  { label: "Talhão Físico", path: "/talhoes", icon: Grid3x3, modulo: "talhoes" },
  { label: "Talhão", path: "/pivos-talhao", icon: Layers, modulo: "pivos_talhao" },
  { label: "Culturas", path: "/culturas", icon: Sprout, modulo: "culturas" },
  { label: "Variedades", path: "/variedades", icon: Dna, modulo: "variedades" },
  { label: "Parceiros", path: "/parceiros", icon: Handshake, modulo: "parceiros" },
];

export const secondaryNavigation: NavigationItem[] = [
  { label: "Administração", path: "/configuracoes", icon: Settings, modulo: "usuarios_grupos" },
  { label: "Sobre & Novidades", path: "/sistema", icon: Sparkles },
];

export const BrandIcon = Leaf;

export function getPageTitle(pathname: string) {
  if (pathname === "/guia") return "Como Funciona — Fluxo Operacional";
  return [...primaryNavigation, ...secondaryNavigation].find((item) => item.path === pathname)?.label ?? "Cockpit";
}