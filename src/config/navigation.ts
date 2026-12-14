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
  FolderKanban,
  Package,
  Wrench,
  MapPinned,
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
  | "/grupos-produto"
  | "/produtos"
  | "/operacoes"
  | "/mapa"
  | "/janelas-de-oportunidade"
  | "/calendario"
  | "/irrigacao"
  | "/alertas"
  | "/indicadores"
  | "/configuracoes"
  | "/sistema"
  | "/guia";

export type NavigationLeafItem = {
  kind?: "item";
  label: string;
  path: AppPath;
  icon: LucideIcon;
  modulo?: string;
  keywords?: string[];
};

export type NavigationGroupItem = {
  kind: "group";
  id: string;
  label: string;
  icon: LucideIcon;
  children: NavigationLeafItem[];
};

export type NavigationNode = NavigationLeafItem | NavigationGroupItem;

export type NavigationItem = NavigationLeafItem;

export function isNavigationGroup(node: NavigationNode): node is NavigationGroupItem {
  return node.kind === "group";
}

// 1. Telas Operacionais (uso diário em 1 clique)
export const operationalNavigation: NavigationLeafItem[] = [
  {
    label: "Cockpit",
    path: "/",
    icon: CircleGauge,
    modulo: "cockpit",
    keywords: ["gantt", "cronograma", "mapa", "indicadores", "alertas", "painel"],
  },
  {
    label: "Planejamento",
    path: "/planejamento",
    icon: CalendarDays,
    modulo: "planejamento",
    keywords: ["planos", "plantio", "colheita", "safra", "efetivacao"],
  },
];

// 2. Cadastros Mestres organizados em 2 níveis (expansíveis por domínio)
export const cadastrosNavigation: NavigationNode[] = [
  {
    kind: "group",
    id: "estrutura_areas",
    label: "Estrutura & Áreas",
    icon: MapPinned,
    children: [
      {
        label: "Fazendas",
        path: "/fazendas",
        icon: Building2,
        modulo: "fazendas",
        keywords: ["filial", "unidade", "fazenda"],
      },
      {
        label: "Talhão Físico",
        path: "/talhoes",
        icon: Grid3x3,
        modulo: "talhoes",
        keywords: ["pivo", "area", "kml", "vigencia", "sequeiro", "irrigado"],
      },
      {
        label: "Talhão",
        path: "/pivos-talhao",
        icon: Layers,
        modulo: "pivos_talhao",
        keywords: ["subdivisao", "particao", "pivo", "kml", "vigencia"],
      },
    ],
  },
  {
    kind: "group",
    id: "agricola_safra",
    label: "Agrícola & Safra",
    icon: Sprout,
    children: [
      {
        label: "Safras",
        path: "/safras",
        icon: Calendar,
        modulo: "safras",
        keywords: ["ano", "periodo", "safra"],
      },
      {
        label: "Ciclos",
        path: "/ciclos",
        icon: CalendarRange,
        modulo: "ciclos",
        keywords: ["verao", "safrinha", "inverno", "ciclo"],
      },
      {
        label: "Culturas",
        path: "/culturas",
        icon: Sprout,
        modulo: "culturas",
        keywords: ["soja", "milho", "algodao", "tomate", "ocupacao"],
      },
      {
        label: "Variedades",
        path: "/variedades",
        icon: Dna,
        modulo: "variedades",
        keywords: ["cultivar", "hibrido", "semente"],
      },
    ],
  },
  {
    kind: "group",
    id: "insumos_operacoes",
    label: "Insumos & Operações",
    icon: Package,
    children: [
      {
        label: "Grupos de Produto",
        path: "/grupos-produto",
        icon: FolderKanban,
        modulo: "grupos_produto",
        keywords: ["categoria", "insumo", "grupo", "produto"],
      },
      {
        label: "Produtos",
        path: "/produtos",
        icon: Package,
        modulo: "produtos",
        keywords: ["insumo", "defensivo", "fertilizante", "semente", "produto"],
      },
      {
        label: "Operações",
        path: "/operacoes",
        icon: Wrench,
        modulo: "operacoes",
        keywords: ["manual", "mecanizado", "semi-mecanizada", "atividade"],
      },
    ],
  },
  {
    label: "Parceiros",
    path: "/parceiros",
    icon: Handshake,
    modulo: "parceiros",
    keywords: ["cliente", "fornecedor", "parceria"],
  },
];

// 3. Rodapé / Sistema
export const secondaryNavigation: NavigationLeafItem[] = [
  {
    label: "Administração",
    path: "/configuracoes",
    icon: Settings,
    modulo: "usuarios_grupos",
    keywords: ["usuarios", "grupos", "permissoes", "integracoes", "api", "auditoria", "log", "configuracoes"],
  },
  {
    label: "Sobre & Novidades",
    path: "/sistema",
    icon: Sparkles,
    keywords: ["versao", "changelog", "novidades", "sistema", "ajuda"],
  },
];

// Lista achatada para retrocompatibilidade
export const primaryNavigation: NavigationLeafItem[] = [
  ...operationalNavigation,
  ...cadastrosNavigation.flatMap((node) => (isNavigationGroup(node) ? node.children : [node])),
];

export const BrandIcon = Leaf;

export interface PageBreadcrumb {
  section: string;
  group?: string;
  title: string;
}

const STANDALONE_BREADCRUMBS: Record<string, PageBreadcrumb> = {
  "/guia": { section: "Sistema", title: "Como Funciona — Fluxo Operacional" },
  "/indicadores": { section: "Operação", title: "Indicadores" },
  "/alertas": { section: "Operação", title: "Alertas" },
  "/mapa": { section: "Operação", title: "Mapa Georreferenciado" },
  "/calendario": { section: "Operação", title: "Calendário Agrícola" },
  "/janelas-de-oportunidade": { section: "Operação", title: "Janelas de Oportunidade" },
  "/irrigacao": { section: "Operação", title: "Irrigação" },
};

export function getPageBreadcrumb(pathname: string): PageBreadcrumb {
  if (STANDALONE_BREADCRUMBS[pathname]) {
    return STANDALONE_BREADCRUMBS[pathname]!;
  }

  for (const item of operationalNavigation) {
    if (item.path === pathname) {
      return { section: "Operação", title: item.label };
    }
  }

  for (const node of cadastrosNavigation) {
    if (isNavigationGroup(node)) {
      for (const child of node.children) {
        if (child.path === pathname) {
          return { section: "Cadastros", group: node.label, title: child.label };
        }
      }
    } else if (node.path === pathname) {
      return { section: "Cadastros", title: node.label };
    }
  }

  for (const item of secondaryNavigation) {
    if (item.path === pathname) {
      return { section: "Sistema", title: item.label };
    }
  }

  return { section: "Operação", title: "Cockpit" };
}

export function getPageTitle(pathname: string): string {
  return getPageBreadcrumb(pathname).title;
}
