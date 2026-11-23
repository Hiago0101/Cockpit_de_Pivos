import React, { useState, useMemo } from "react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Search, ChevronDown, X, Check } from "lucide-react";
import { cn } from "@/lib/utils";

export interface FilterOption {
  id: string;
  label: string;
  sublabel?: string | undefined;
  badge?: string | undefined;
}

interface SearchableFilterSelectProps {
  id?: string;
  name?: string;
  ariaLabel?: string;
  label: string;
  placeholder?: string;
  searchPlaceholder?: string;
  options: FilterOption[];
  selectedIds: string[];
  onChange: (selectedIds: string[]) => void;
  icon?: React.ReactNode;
  allLabel?: string;
  hideAllOption?: boolean;
  singleSelect?: boolean;
  className?: string;
  contentClassName?: string;
  disabled?: boolean;
}

export function SearchableFilterSelect({
  id,
  name,
  ariaLabel,
  label,
  placeholder,
  searchPlaceholder = "Pesquisar...",
  options,
  selectedIds,
  onChange,
  icon,
  allLabel,
  hideAllOption = false,
  singleSelect = false,
  className,
  contentClassName,
  disabled = false,
}: SearchableFilterSelectProps) {
  const [open, setOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");

  const filteredOptions = useMemo(() => {
    if (!searchTerm.trim()) return options;
    const term = searchTerm
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "");

    return options.filter((opt) => {
      const matchLabel = opt.label
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .includes(term);
      const matchSub = opt.sublabel
        ? opt.sublabel
            .toLowerCase()
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .includes(term)
        : false;
      return matchLabel || matchSub;
    });
  }, [options, searchTerm]);

  const defaultAllText = allLabel || (singleSelect ? (placeholder || "Selecione...") : `Todas as ${label}`);

  const triggerText = useMemo(() => {
    if (selectedIds.length === 0) {
      return placeholder || defaultAllText;
    }
    if (selectedIds.length === 1) {
      const found = options.find((o) => o.id === selectedIds[0]);
      return found ? found.label : placeholder || defaultAllText;
    }
    return `${label} (${selectedIds.length})`;
  }, [selectedIds, options, label, placeholder, defaultAllText]);

  const handleToggleOption = (id: string) => {
    if (singleSelect) {
      onChange([id]);
      setOpen(false);
      return;
    }

    if (selectedIds.includes(id)) {
      onChange(selectedIds.filter((item) => item !== id));
    } else {
      onChange([...selectedIds, id]);
    }
  };

  const handleSelectAll = () => {
    onChange(options.map((o) => o.id));
  };

  const handleClear = () => {
    onChange([]);
  };

  const hasSelection = selectedIds.length > 0;
  const areAllSelected = options.length > 0 && selectedIds.length === options.length;

  return (
    <>
      {id && (
        <select
          id={id}
          name={name}
          aria-label={ariaLabel || label}
          disabled={disabled}
          multiple={!singleSelect}
          value={singleSelect ? (selectedIds[0] || "") : selectedIds}
          onChange={(e) => {
            if (singleSelect) {
              onChange(e.target.value ? [e.target.value] : []);
            } else {
              const selected = Array.from(e.target.selectedOptions, (opt) => opt.value);
              onChange(selected);
            }
          }}
          className="sr-only"
          tabIndex={-1}
        >
          <option value="">{placeholder || defaultAllText}</option>
          {options.map((opt) => (
            <option key={opt.id} value={opt.id}>
              {opt.label}
            </option>
          ))}
        </select>
      )}
      <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          disabled={disabled}
          className={cn(
            "flex h-9 w-full items-center justify-between gap-1.5 rounded-md border border-input bg-background px-2.5 text-xs text-foreground shadow-xs transition-colors hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring cursor-pointer",
            hasSelection && "border-primary/50 bg-primary/5 font-medium",
            disabled && "opacity-50 cursor-not-allowed pointer-events-none bg-muted/40",
            className
          )}
        >
          <div className="flex items-center gap-1.5 min-w-0 truncate">
            {icon && <span className="shrink-0">{icon}</span>}
            <span className={cn("truncate", !hasSelection && "text-muted-foreground font-normal")}>
              {triggerText}
            </span>
          </div>

          <div className="flex items-center gap-1 shrink-0 ml-1">
            {hasSelection && (
              <span
                role="button"
                tabIndex={0}
                onClick={(e) => {
                  e.stopPropagation();
                  handleClear();
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.stopPropagation();
                    handleClear();
                  }
                }}
                className="rounded-full p-0.5 hover:bg-muted-foreground/20 text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                title="Limpar seleção"
              >
                <X className="size-3" />
              </span>
            )}
            <ChevronDown className="size-3 text-muted-foreground shrink-0" />
          </div>
        </button>
      </PopoverTrigger>

      <PopoverContent
        className={cn(
          "z-[1050] w-[var(--radix-popover-trigger-width)] min-w-[220px] max-w-[95vw] p-2 shadow-lg",
          contentClassName
        )}
        align="start"
      >
        {/* Barra de Busca */}
        <div className="relative mb-2">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground" />
          <Input
            type="text"
            placeholder={searchPlaceholder}
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="h-8 pl-8 pr-7 text-xs bg-muted/40"
            autoFocus
          />
          {searchTerm && (
            <button
              type="button"
              onClick={() => setSearchTerm("")}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground p-0.5 cursor-pointer"
            >
              <X className="size-3" />
            </button>
          )}
        </div>

        {/* Ações Rápidas (quando multi-select) */}
        {!singleSelect && (
          <div className="flex items-center justify-between pb-2 mb-1 border-b border-border text-[11px]">
            <div className="flex items-center gap-1">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={areAllSelected ? handleClear : handleSelectAll}
                className="h-6 px-1.5 text-[11px] font-semibold text-primary cursor-pointer hover:bg-primary/10"
              >
                {areAllSelected ? "Desmarcar Todos" : "Selecionar Todos"}
              </Button>
              {hasSelection && !areAllSelected && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={handleClear}
                  className="h-6 px-1.5 text-[11px] text-muted-foreground cursor-pointer hover:text-foreground"
                >
                  Limpar
                </Button>
              )}
            </div>

            <Badge variant="outline" className="text-[10px] px-1.5 py-0 h-4 font-mono font-medium">
              {selectedIds.length}/{options.length}
            </Badge>
          </div>
        )}

        {/* Lista de Opções */}
        <div className="max-h-56 overflow-y-auto space-y-0.5 pr-0.5">
          {singleSelect && !hideAllOption && (
            <button
              type="button"
              onClick={() => {
                onChange([]);
                setOpen(false);
              }}
              className={cn(
                "flex w-full items-center justify-between rounded px-2 py-1.5 text-left text-xs transition-colors cursor-pointer",
                selectedIds.length === 0
                  ? "bg-primary/10 text-primary font-semibold"
                  : "hover:bg-muted/60 text-muted-foreground hover:text-foreground"
              )}
            >
              <span>{defaultAllText}</span>
              {selectedIds.length === 0 && <Check className="size-3 text-primary shrink-0" />}
            </button>
          )}

          {filteredOptions.length === 0 ? (
            <div className="py-6 text-center text-xs text-muted-foreground">
              Nenhuma opção encontrada
            </div>
          ) : (
            filteredOptions.map((opt) => {
              const isSelected = selectedIds.includes(opt.id);
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => handleToggleOption(opt.id)}
                  className={cn(
                    "flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-xs transition-colors cursor-pointer",
                    isSelected
                      ? "bg-primary/10 text-foreground font-medium"
                      : "hover:bg-muted/60 text-muted-foreground hover:text-foreground"
                  )}
                >
                  {!singleSelect ? (
                    <Checkbox
                      checked={isSelected}
                      onCheckedChange={() => handleToggleOption(opt.id)}
                      className="pointer-events-none"
                    />
                  ) : (
                    <span className="size-3.5 flex items-center justify-center shrink-0">
                      {isSelected && <Check className="size-3 text-primary stroke-[3]" />}
                    </span>
                  )}

                  <div className="min-w-0 flex-1 truncate">
                    <span className={cn("truncate block", isSelected && "text-foreground font-semibold")}>
                      {opt.label}
                    </span>
                    {opt.sublabel && (
                      <span className="text-[10px] text-muted-foreground block truncate">
                        {opt.sublabel}
                      </span>
                    )}
                  </div>

                  {opt.badge && (
                    <Badge variant="outline" className="text-[9px] px-1 py-0 shrink-0">
                      {opt.badge}
                    </Badge>
                  )}
                </button>
              );
            })
          )}
        </div>
      </PopoverContent>
    </Popover>
    </>
  );
}
