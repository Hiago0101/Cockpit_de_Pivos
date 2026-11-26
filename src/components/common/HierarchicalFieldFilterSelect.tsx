import React, { useState, useMemo } from "react";
import { Building2, Check, ChevronDown, ChevronRight, Grid3x3, Minus, Search, X } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

export interface HierarchicalFieldChild {
  id: string;
  label: string;
  badge?: string | undefined;
}

export interface HierarchicalFieldGroup {
  id: string;
  label: string;
  subtitle?: string | undefined;
  badge?: string | undefined;
  /** ID próprio do talhão físico caso ele mesmo apareça como linha/feature selecionável */
  selfId?: string | undefined;
  children: HierarchicalFieldChild[];
}

interface HierarchicalFieldFilterSelectProps {
  allLabel?: string;
  searchPlaceholder?: string;
  groups: HierarchicalFieldGroup[];
  selectedIds: string[];
  onChange: (ids: string[]) => void;
  className?: string;
}

export function HierarchicalFieldFilterSelect({
  allLabel = "Todos os Talhões",
  searchPlaceholder = "Pesquisar talhão físico ou divisão...",
  groups,
  selectedIds,
  onChange,
  className,
}: HierarchicalFieldFilterSelectProps) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({});

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);

  // Todos os IDs selecionáveis de um grupo (selfId + filhos)
  const getGroupLeafIds = (group: HierarchicalFieldGroup): string[] => {
    const ids: string[] = [];
    if (group.selfId) ids.push(group.selfId);
    for (const c of group.children) {
      if (!ids.includes(c.id)) ids.push(c.id);
    }
    return ids;
  };

  // Todos os IDs selecionáveis visíveis
  const allLeafIds = useMemo(() => {
    const set = new Set<string>();
    for (const g of groups) {
      for (const id of getGroupLeafIds(g)) set.add(id);
    }
    return Array.from(set);
  }, [groups]);

  // Filtragem pela busca
  const filteredGroups = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return groups;

    const result: HierarchicalFieldGroup[] = [];
    for (const g of groups) {
      const groupMatches =
        g.label.toLowerCase().includes(q) ||
        (g.subtitle || "").toLowerCase().includes(q);

      if (groupMatches) {
        result.push(g);
      } else {
        const matchedChildren = g.children.filter((c) =>
          c.label.toLowerCase().includes(q)
        );
        if (matchedChildren.length > 0) {
          result.push({ ...g, children: matchedChildren });
        }
      }
    }
    return result;
  }, [groups, search]);

  const toggleExpand = (groupId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setExpandedGroups((prev) => ({ ...prev, [groupId]: !prev[groupId] }));
  };

  const toggleGroup = (group: HierarchicalFieldGroup) => {
    const leafIds = getGroupLeafIds(group);
    if (leafIds.length === 0) return;

    const allSelected = leafIds.every((id) => selectedSet.has(id));
    if (allSelected) {
      const toRemove = new Set(leafIds);
      onChange(selectedIds.filter((id) => !toRemove.has(id)));
    } else {
      const next = new Set(selectedIds);
      for (const id of leafIds) next.add(id);
      onChange(Array.from(next));
    }
  };

  const toggleLeaf = (leafId: string) => {
    if (selectedSet.has(leafId)) {
      onChange(selectedIds.filter((id) => id !== leafId));
    } else {
      onChange([...selectedIds, leafId]);
    }
  };

  const handleSelectAll = () => {
    if (selectedIds.length === allLeafIds.length && allLeafIds.length > 0) {
      onChange([]);
    } else {
      onChange(allLeafIds);
    }
  };

  const handleClear = (e: React.MouseEvent) => {
    e.stopPropagation();
    onChange([]);
  };

  const triggerText = useMemo(() => {
    if (selectedIds.length === 0) return allLabel;
    if (selectedIds.length === 1) {
      const targetId = selectedIds[0];
      for (const g of groups) {
        if (g.selfId === targetId) return g.label;
        const child = g.children.find((c) => c.id === targetId);
        if (child) return child.label;
      }
      return "1 talhão selecionado";
    }
    // Se selecionou exatamente 1 grupo inteiro, mostra o nome do Talhão Físico
    const fullySelectedGroups = groups.filter((g) => {
      const leaves = getGroupLeafIds(g);
      return leaves.length > 0 && leaves.every((id) => selectedSet.has(id));
    });
    if (
      fullySelectedGroups.length === 1 &&
      getGroupLeafIds(fullySelectedGroups[0]!).length === selectedIds.length
    ) {
      return `${fullySelectedGroups[0]!.label} (${selectedIds.length})`;
    }
    return `${selectedIds.length} talhões selecionados`;
  }, [selectedIds, selectedSet, groups, allLabel]);

  const isSearching = search.trim().length > 0;

  // Agrupa os talhões físicos por Fazenda (subtitle) para separação clara no dropdown
  const farmSections = useMemo(() => {
    const hasAnySubtitle = filteredGroups.some((g) => Boolean(g.subtitle?.trim()));
    if (!hasAnySubtitle) {
      return [
        {
          farmName: "",
          groups: [...filteredGroups].sort((a, b) =>
            a.label.localeCompare(b.label, "pt-BR", { numeric: true })
          ),
        },
      ];
    }

    const byFarm = new Map<string, HierarchicalFieldGroup[]>();
    for (const g of filteredGroups) {
      const farmName = g.subtitle?.trim() || "OUTRAS FAZENDAS";
      const list = byFarm.get(farmName);
      if (list) {
        list.push(g);
      } else {
        byFarm.set(farmName, [g]);
      }
    }

    return Array.from(byFarm.entries())
      .sort(([a], [b]) => a.localeCompare(b, "pt-BR", { numeric: true }))
      .map(([farmName, sectionGroups]) => ({
        farmName,
        groups: [...sectionGroups].sort((a, b) =>
          a.label.localeCompare(b.label, "pt-BR", { numeric: true })
        ),
      }));
  }, [filteredGroups]);

  const toggleFarmSection = (sectionGroups: HierarchicalFieldGroup[]) => {
    const leafIds: string[] = [];
    for (const g of sectionGroups) {
      for (const id of getGroupLeafIds(g)) {
        if (!leafIds.includes(id)) leafIds.push(id);
      }
    }
    if (leafIds.length === 0) return;

    const allSelected = leafIds.every((id) => selectedSet.has(id));
    if (allSelected) {
      const toRemove = new Set(leafIds);
      onChange(selectedIds.filter((id) => !toRemove.has(id)));
    } else {
      const next = new Set(selectedIds);
      for (const id of leafIds) next.add(id);
      onChange(Array.from(next));
    }
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          className={cn(
            "flex h-9 w-full items-center justify-between gap-1.5 rounded-md border border-input bg-background px-2.5 text-xs text-foreground shadow-xs transition-colors hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring cursor-pointer",
            selectedIds.length > 0 && "border-primary/50 bg-primary/5 font-medium",
            className
          )}
        >
          <div className="flex items-center gap-1.5 min-w-0 truncate">
            <Grid3x3 className="size-3.5 text-muted-foreground shrink-0" />
            <span
              className={cn(
                "truncate",
                selectedIds.length === 0 && "text-muted-foreground font-normal"
              )}
            >
              {triggerText}
            </span>
          </div>

          <div className="flex items-center gap-1 shrink-0 ml-1">
            {selectedIds.length > 0 && (
              <span
                role="button"
                tabIndex={0}
                onClick={handleClear}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onChange([]);
                  }
                }}
                className="grid size-4 place-items-center rounded-full hover:bg-muted text-muted-foreground hover:text-foreground cursor-pointer transition-colors"
                title="Limpar filtro de talhões"
              >
                <X className="size-2.5" />
              </span>
            )}
            <ChevronDown
              className={cn(
                "size-3.5 text-muted-foreground transition-transform duration-200",
                open && "rotate-180"
              )}
            />
          </div>
        </button>
      </PopoverTrigger>

      <PopoverContent className="w-80 p-0 shadow-lg" align="start">
        <div className="p-2 border-b border-border/60">
          <div className="relative">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground" />
            <Input
              type="text"
              placeholder={searchPlaceholder}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="h-8 pl-8 pr-7 text-xs bg-muted/30"
              autoFocus
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch("")}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
              >
                <X className="size-3" />
              </button>
            )}
          </div>
        </div>

        {groups.length > 0 && (
          <div className="px-2.5 py-1.5 border-b border-border/40 bg-muted/20 flex items-center justify-between text-[11px]">
            <button
              type="button"
              onClick={handleSelectAll}
              className="text-primary hover:underline font-semibold cursor-pointer"
            >
              {selectedIds.length === allLeafIds.length && allLeafIds.length > 0
                ? "Desmarcar Todos"
                : "Selecionar Todos"}
            </button>
            <Badge variant="outline" className="text-[10px] font-mono px-1.5 py-0 h-4">
              {selectedIds.length}/{allLeafIds.length}
            </Badge>
          </div>
        )}

        <div className="max-h-80 overflow-y-auto">
          {filteredGroups.length === 0 ? (
            <div className="py-6 text-center text-xs text-muted-foreground">
              Nenhum talhão encontrado.
            </div>
          ) : (
            <div className="divide-y divide-border/70">
              {farmSections.map((section) => {
                const sectionLeafIds: string[] = [];
                for (const g of section.groups) {
                  for (const id of getGroupLeafIds(g)) {
                    if (!sectionLeafIds.includes(id)) sectionLeafIds.push(id);
                  }
                }
                const sectionSelectedCount = sectionLeafIds.filter((id) =>
                  selectedSet.has(id)
                ).length;
                const isFarmAllSelected =
                  sectionLeafIds.length > 0 &&
                  sectionSelectedCount === sectionLeafIds.length;
                const isFarmPartial =
                  sectionSelectedCount > 0 &&
                  sectionSelectedCount < sectionLeafIds.length;

                return (
                  <div key={section.farmName || "__all__"} className="pb-1.5 last:pb-1">
                    {/* Cabeçalho sticky da Fazenda */}
                    {section.farmName && (
                      <button
                        type="button"
                        onClick={() => toggleFarmSection(section.groups)}
                        className="sticky top-0 z-10 flex w-full items-center gap-2 bg-muted/95 backdrop-blur-xs px-2.5 py-1.5 border-b border-border/60 text-left hover:bg-muted transition-colors cursor-pointer"
                        title={`Selecionar ou desmarcar todos os talhões de ${section.farmName}`}
                      >
                        <span
                          className={cn(
                            "grid size-3.5 shrink-0 place-items-center rounded border transition-colors",
                            isFarmAllSelected || isFarmPartial
                              ? "border-primary bg-primary text-primary-foreground"
                              : "border-muted-foreground/40 bg-background"
                          )}
                        >
                          {isFarmAllSelected ? (
                            <Check className="size-2.5 stroke-[3]" />
                          ) : isFarmPartial ? (
                            <Minus className="size-2.5 stroke-[3]" />
                          ) : null}
                        </span>
                        <Building2 className="size-3.5 text-primary/80 shrink-0" />
                        <span className="flex-1 truncate text-[11px] font-bold uppercase tracking-wide text-foreground">
                          {section.farmName}
                        </span>
                        <span className="text-[10px] font-medium text-muted-foreground shrink-0">
                          {sectionSelectedCount > 0
                            ? `${sectionSelectedCount}/${sectionLeafIds.length}`
                            : `${section.groups.length} ${
                                section.groups.length === 1 ? "pivô" : "pivôs"
                              }`}
                        </span>
                      </button>
                    )}

                    {/* Lista de Talhões Físicos da Fazenda */}
                    <div className="p-1.5 space-y-0.5">
                      {section.groups.map((group) => {
                        const leafIds = getGroupLeafIds(group);
                        const selectedCount = leafIds.filter((id) =>
                          selectedSet.has(id)
                        ).length;
                        const isAllSelected =
                          leafIds.length > 0 && selectedCount === leafIds.length;
                        const isPartial =
                          selectedCount > 0 && selectedCount < leafIds.length;
                        const hasChildren = group.children.length > 0;
                        const isExpanded =
                          isSearching || Boolean(expandedGroups[group.id]);

                        return (
                          <div key={group.id} className="rounded-md">
                            {/* Linha do Talhão Físico */}
                            <div
                              className={cn(
                                "flex items-center gap-1.5 rounded-md px-1.5 py-1 text-xs transition-colors",
                                isAllSelected || isPartial
                                  ? "bg-primary/10 text-foreground font-semibold"
                                  : "hover:bg-muted text-foreground"
                              )}
                            >
                              {/* Botão Expandir / Recolher Divisões */}
                              {hasChildren ? (
                                <button
                                  type="button"
                                  onClick={(e) => toggleExpand(group.id, e)}
                                  className="grid size-5 shrink-0 place-items-center rounded hover:bg-muted-foreground/15 text-muted-foreground hover:text-foreground cursor-pointer"
                                  title={
                                    isExpanded
                                      ? "Recolher divisões"
                                      : "Expandir divisões"
                                  }
                                >
                                  {isExpanded ? (
                                    <ChevronDown className="size-3.5" />
                                  ) : (
                                    <ChevronRight className="size-3.5" />
                                  )}
                                </button>
                              ) : (
                                <span className="size-5 shrink-0" />
                              )}

                              {/* Checkbox + Nome do Talhão Físico */}
                              <button
                                type="button"
                                onClick={() => toggleGroup(group)}
                                className="flex flex-1 items-center gap-2 min-w-0 text-left cursor-pointer"
                              >
                                <span
                                  className={cn(
                                    "grid size-4 shrink-0 place-items-center rounded border transition-colors",
                                    isAllSelected || isPartial
                                      ? "border-primary bg-primary text-primary-foreground"
                                      : "border-muted-foreground/40 bg-background"
                                  )}
                                >
                                  {isAllSelected ? (
                                    <Check className="size-3 stroke-[3]" />
                                  ) : isPartial ? (
                                    <Minus className="size-3 stroke-[3]" />
                                  ) : null}
                                </span>
                                <span className="size-2 rounded-full bg-emerald-500 shrink-0" />
                                <span className="flex-1 truncate leading-tight">
                                  {group.label}
                                </span>
                                {group.badge && (
                                  <Badge
                                    variant="outline"
                                    className="text-[10px] px-1.5 py-0 h-4 font-normal shrink-0"
                                  >
                                    {group.badge}
                                  </Badge>
                                )}
                              </button>
                            </div>

                            {/* Divisões (Talhões filhos) quando expandido */}
                            {hasChildren && isExpanded && (
                              <div className="ml-6 mt-0.5 pl-2 border-l border-border/70 space-y-0.5">
                                {group.children.map((child) => {
                                  const childChecked = selectedSet.has(child.id);
                                  return (
                                    <button
                                      key={child.id}
                                      type="button"
                                      onClick={() => toggleLeaf(child.id)}
                                      className={cn(
                                        "flex w-full items-center gap-2 rounded-md px-2 py-1 text-xs text-left transition-colors cursor-pointer",
                                        childChecked
                                          ? "bg-primary/10 text-primary font-semibold"
                                          : "hover:bg-muted text-foreground/90"
                                      )}
                                    >
                                      <span
                                        className={cn(
                                          "grid size-3.5 shrink-0 place-items-center rounded border transition-colors",
                                          childChecked
                                            ? "border-primary bg-primary text-primary-foreground"
                                            : "border-muted-foreground/40 bg-background"
                                        )}
                                      >
                                        {childChecked && (
                                          <Check className="size-2.5 stroke-[3]" />
                                        )}
                                      </span>
                                      <span className="size-1.5 rounded-full bg-sky-500 shrink-0" />
                                      <span className="truncate flex-1">
                                        {child.label}
                                      </span>
                                      {child.badge && (
                                        <span className="text-[10px] text-muted-foreground shrink-0">
                                          {child.badge}
                                        </span>
                                      )}
                                    </button>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
