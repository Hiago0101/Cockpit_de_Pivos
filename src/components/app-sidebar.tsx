import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useRouterState } from "@tanstack/react-router";
import { ChevronRight, Search, X } from "lucide-react";

import {
  BrandIcon,
  operationalNavigation,
  cadastrosNavigation,
  secondaryNavigation,
  isNavigationGroup,
  type NavigationLeafItem,
  type NavigationGroupItem,
  type NavigationNode,
} from "@/config/navigation";
import { APP_INFO } from "@/config/releases";
import { usePermissions } from "@/hooks/usePermissions";
import { cn } from "@/lib/utils";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  SidebarRail,
  SidebarSeparator,
  useSidebar,
} from "@/components/ui/sidebar";

const OPEN_GROUPS_STORAGE_KEY = "cockpit_sidebar_open_groups_v1";

function normalizeText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function matchesSearch(item: NavigationLeafItem, queryNorm: string, groupLabel = ""): boolean {
  if (!queryNorm) return true;
  const hay = normalizeText(
    [item.label, groupLabel, ...(item.keywords || [])].join(" ")
  );
  return hay.includes(queryNorm);
}

function loadSavedOpenGroups(): Record<string, boolean> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(OPEN_GROUPS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function Brand() {
  const { state } = useSidebar();
  const collapsed = state === "collapsed";

  return (
    <Link
      to="/"
      className="flex h-13 min-w-0 items-center justify-start gap-2.5 overflow-hidden px-1"
      aria-label="Cockpit Agrícola"
    >
      <span className="grid size-8 shrink-0 place-items-center rounded-md bg-sidebar-primary text-sidebar-primary-foreground">
        <BrandIcon className="size-4.5" strokeWidth={2.2} />
      </span>
      {!collapsed && (
        <span className="min-w-0 leading-tight">
          <span className="block truncate text-sm font-bold uppercase text-sidebar-foreground">
            Cockpit
          </span>
          <span className="block truncate text-[10px] font-medium uppercase text-sidebar-foreground/65">
            Agrícola
          </span>
        </span>
      )}
    </Link>
  );
}

export function AppSidebar() {
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const { state, isMobile, setOpenMobile } = useSidebar();
  const { canAccess } = usePermissions();
  const isIconCollapsed = state === "collapsed" && !isMobile;

  const [searchTerm, setSearchTerm] = useState("");
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>(() =>
    loadSavedOpenGroups()
  );

  // Atalho Ctrl+K / Cmd+K para focar na busca rápida do menu quando expandido
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        if (!isIconCollapsed && searchInputRef.current) {
          e.preventDefault();
          searchInputRef.current.focus();
          searchInputRef.current.select();
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isIconCollapsed]);

  // Garante que o subgrupo da tela ativa esteja sempre expandido ao navegar
  useEffect(() => {
    for (const node of cadastrosNavigation) {
      if (isNavigationGroup(node) && node.children.some((c) => c.path === pathname)) {
        setOpenGroups((prev) => {
          if (prev[node.id]) return prev;
          const next = { ...prev, [node.id]: true };
          try {
            window.localStorage.setItem(OPEN_GROUPS_STORAGE_KEY, JSON.stringify(next));
          } catch {
            // ignora erro de quota/privacidade
          }
          return next;
        });
        break;
      }
    }
  }, [pathname]);

  const toggleGroup = (groupId: string, nextOpen: boolean) => {
    setOpenGroups((prev) => {
      const next = { ...prev, [groupId]: nextOpen };
      try {
        window.localStorage.setItem(OPEN_GROUPS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignora erro de quota/privacidade
      }
      return next;
    });
  };

  const queryNorm = normalizeText(searchTerm);
  const isSearching = queryNorm.length > 0;

  // Filtra Operação por RBAC + busca
  const visibleOperational = useMemo(
    () =>
      operationalNavigation.filter(
        (item) =>
          (item.modulo ? canAccess(item.modulo) : true) && matchesSearch(item, queryNorm, "Operação")
      ),
    [canAccess, queryNorm]
  );

  // Filtra Cadastros (grupos e itens diretos) por RBAC + busca
  const visibleCadastros = useMemo(() => {
    const out: NavigationNode[] = [];
    for (const node of cadastrosNavigation) {
      if (isNavigationGroup(node)) {
        const children = node.children.filter(
          (child) =>
            (child.modulo ? canAccess(child.modulo) : true) &&
            matchesSearch(child, queryNorm, node.label)
        );
        if (children.length > 0) {
          out.push({ ...node, children });
        }
      } else {
        if (
          (node.modulo ? canAccess(node.modulo) : true) &&
          matchesSearch(node, queryNorm, "Cadastros")
        ) {
          out.push(node);
        }
      }
    }
    return out;
  }, [canAccess, queryNorm]);

  // Filtra Rodapé (Sistema) por RBAC + busca (sempre visível se não houver busca)
  const visibleSecondary = useMemo(
    () =>
      secondaryNavigation.filter(
        (item) =>
          (item.modulo ? canAccess(item.modulo) : true) &&
          (!isSearching || matchesSearch(item, queryNorm, "Sistema"))
      ),
    [canAccess, isSearching, queryNorm]
  );

  const renderLeafItem = (item: NavigationLeafItem) => (
    <SidebarMenuItem key={item.path}>
      <SidebarMenuButton
        asChild
        isActive={pathname === item.path}
        tooltip={item.label}
        className="h-8.5 gap-2.5 px-2.5 text-[13px] text-sidebar-foreground/75 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground data-[active=true]:bg-sidebar-accent data-[active=true]:font-semibold data-[active=true]:text-sidebar-accent-foreground"
      >
        <Link
          to={item.path}
          onClick={() => {
            setOpenMobile(false);
            if (searchTerm) setSearchTerm("");
          }}
        >
          <item.icon className="size-4 shrink-0" />
          <span className="truncate flex-1">{item.label}</span>
          {item.path === "/sistema" && (
            <span className="ml-auto rounded bg-sidebar-accent px-1.5 py-0.5 font-mono text-[10px] font-semibold text-sidebar-foreground/75">
              v{APP_INFO.versaoAtual}
            </span>
          )}
        </Link>
      </SidebarMenuButton>
    </SidebarMenuItem>
  );

  const renderCadastroGroup = (group: NavigationGroupItem) => {
    const hasActiveChild = group.children.some((c) => c.path === pathname);
    const isOpen = isSearching || Boolean(openGroups[group.id]) || hasActiveChild;

    // Quando a sidebar está recolhida em modo ícone, abrir um flyout (DropdownMenu) ao clicar
    if (isIconCollapsed) {
      return (
        <SidebarMenuItem key={group.id}>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <SidebarMenuButton
                isActive={hasActiveChild}
                tooltip={group.label}
                className="h-8.5 gap-2.5 px-2.5 text-[13px] text-sidebar-foreground/75 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground data-[active=true]:bg-sidebar-accent data-[active=true]:font-semibold data-[active=true]:text-sidebar-accent-foreground cursor-pointer"
              >
                <group.icon className="size-4 shrink-0" />
                <span className="truncate flex-1">{group.label}</span>
              </SidebarMenuButton>
            </DropdownMenuTrigger>
            <DropdownMenuContent
              side="right"
              align="start"
              sideOffset={10}
              className="min-w-52 shadow-lg"
            >
              <DropdownMenuLabel className="text-[11px] uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                <group.icon className="size-3.5 text-primary" />
                {group.label}
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              {group.children.map((child) => {
                const active = pathname === child.path;
                return (
                  <DropdownMenuItem key={child.path} asChild className="cursor-pointer">
                    <Link
                      to={child.path}
                      onClick={() => setOpenMobile(false)}
                      className={cn(
                        "flex items-center gap-2 text-xs",
                        active && "bg-primary/10 font-semibold text-primary"
                      )}
                    >
                      <child.icon className="size-3.5 shrink-0" />
                      <span className="truncate flex-1">{child.label}</span>
                    </Link>
                  </DropdownMenuItem>
                );
              })}
            </DropdownMenuContent>
          </DropdownMenu>
        </SidebarMenuItem>
      );
    }

    return (
      <Collapsible
        key={group.id}
        open={isOpen}
        onOpenChange={(next) => toggleGroup(group.id, next)}
        className="group/collapsible"
      >
        <SidebarMenuItem>
          <CollapsibleTrigger asChild>
            <SidebarMenuButton
              isActive={hasActiveChild && !isOpen}
              tooltip={group.label}
              className={cn(
                "h-8.5 gap-2.5 px-2.5 text-[13px] text-sidebar-foreground/80 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground cursor-pointer",
                hasActiveChild &&
                  "text-sidebar-foreground font-semibold bg-sidebar-accent/45"
              )}
            >
              <group.icon className="size-4 shrink-0" />
              <span className="truncate flex-1">{group.label}</span>
              {!isOpen && (
                <span className="rounded bg-sidebar-accent/60 px-1.5 py-0.5 font-mono text-[10px] text-sidebar-foreground/65">
                  {group.children.length}
                </span>
              )}
              <ChevronRight
                className={cn(
                  "size-3.5 shrink-0 text-sidebar-foreground/50 transition-transform duration-200",
                  isOpen && "rotate-90 text-sidebar-foreground/80"
                )}
              />
            </SidebarMenuButton>
          </CollapsibleTrigger>
          <CollapsibleContent>
            <SidebarMenuSub className="mt-0.5 gap-0.5 border-sidebar-border/80">
              {group.children.map((child) => (
                <SidebarMenuSubItem key={child.path}>
                  <SidebarMenuSubButton
                    asChild
                    isActive={pathname === child.path}
                    className="h-8 gap-2 px-2 text-[12.5px] text-sidebar-foreground/70 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground data-[active=true]:bg-sidebar-accent data-[active=true]:font-semibold data-[active=true]:text-sidebar-accent-foreground"
                  >
                    <Link
                      to={child.path}
                      onClick={() => {
                        setOpenMobile(false);
                        if (searchTerm) setSearchTerm("");
                      }}
                    >
                      <child.icon className="size-3.5 shrink-0" />
                      <span className="truncate">{child.label}</span>
                    </Link>
                  </SidebarMenuSubButton>
                </SidebarMenuSubItem>
              ))}
            </SidebarMenuSub>
          </CollapsibleContent>
        </SidebarMenuItem>
      </Collapsible>
    );
  };

  const hasNoSearchResults =
    isSearching &&
    visibleOperational.length === 0 &&
    visibleCadastros.length === 0 &&
    visibleSecondary.length === 0;

  return (
    <Sidebar collapsible="icon" className="border-sidebar-border">
      <SidebarHeader className="border-b border-sidebar-border px-2 py-0">
        <Brand />
      </SidebarHeader>

      <SidebarContent className="py-1.5 px-1 gap-1">
        {/* Busca rápida de telas (apenas quando expandida) */}
        {!isIconCollapsed && (
          <div className="px-1.5 pt-1 pb-1.5">
            <div className="relative">
              <Search className="size-3.5 text-sidebar-foreground/45 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                ref={searchInputRef}
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Buscar menu..."
                aria-label="Buscar no menu"
                className="h-8 w-full rounded-md border border-sidebar-border/80 bg-sidebar-accent/35 pl-8 pr-7 text-xs text-sidebar-foreground placeholder:text-sidebar-foreground/45 focus:outline-none focus:border-sidebar-primary/60 focus:bg-sidebar-accent/55 transition-colors"
              />
              {searchTerm ? (
                <button
                  type="button"
                  onClick={() => setSearchTerm("")}
                  aria-label="Limpar busca do menu"
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-sidebar-foreground/50 hover:text-sidebar-foreground cursor-pointer"
                >
                  <X className="size-3.5" />
                </button>
              ) : (
                <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 hidden sm:inline-block rounded border border-sidebar-border/80 px-1 py-0.5 font-mono text-[9px] text-sidebar-foreground/40">
                  Ctrl K
                </span>
              )}
            </div>
          </div>
        )}

        {/* Bloco 1: Operação (telas diárias em 1 clique) */}
        {visibleOperational.length > 0 && (
          <SidebarGroup className="p-1">
            <SidebarGroupLabel className="h-6 px-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-sidebar-foreground/45">
              Operação
            </SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu className="gap-0.5">
                {visibleOperational.map(renderLeafItem)}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        )}

        {visibleOperational.length > 0 && visibleCadastros.length > 0 && (
          <SidebarSeparator className="mx-2 my-0.5 bg-sidebar-border/70" />
        )}

        {/* Bloco 2: Cadastros (organizados em 2 níveis expansíveis) */}
        {visibleCadastros.length > 0 && (
          <SidebarGroup className="p-1">
            <SidebarGroupLabel className="h-6 px-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-sidebar-foreground/45">
              Cadastros
            </SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu className="gap-0.5">
                {visibleCadastros.map((node) =>
                  isNavigationGroup(node)
                    ? renderCadastroGroup(node)
                    : renderLeafItem(node)
                )}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        )}

        {hasNoSearchResults && !isIconCollapsed && (
          <div className="px-3 py-6 text-center text-[11px] text-sidebar-foreground/50">
            Nenhuma tela encontrada para &ldquo;{searchTerm}&rdquo;.
          </div>
        )}
      </SidebarContent>

      <SidebarFooter className="border-t border-sidebar-border p-1.5">
        <SidebarMenu className="gap-0.5">
          {visibleSecondary.map(renderLeafItem)}
        </SidebarMenu>
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}
