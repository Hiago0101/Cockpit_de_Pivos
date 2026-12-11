import React, { useMemo, useState } from "react";
import {
  Check,
  ChevronDown,
  ChevronRight,
  Droplets,
  HelpCircle,
  Minus,
  Sun,
  X,
} from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

export type IrrigationFilterKey =
  | "IRRIGADO:PIVO"
  | "IRRIGADO:GOTEJAMENTO"
  | "IRRIGADO:SEM_TIPO"
  | "SEQUEIRO"
  | "NAO_INFORMADO";

export const IRRIGADO_CHILD_KEYS: IrrigationFilterKey[] = [
  "IRRIGADO:PIVO",
  "IRRIGADO:GOTEJAMENTO",
  "IRRIGADO:SEM_TIPO",
];

export const ALL_IRRIGATION_FILTER_KEYS: IrrigationFilterKey[] = [
  ...IRRIGADO_CHILD_KEYS,
  "SEQUEIRO",
  "NAO_INFORMADO",
];

export type IrrigationCounts = Partial<Record<IrrigationFilterKey, number>>;

export function getIrrigationFilterKey(
  condicao?: string | null,
  tipo?: string | null
): IrrigationFilterKey {
  const c = (condicao || "").trim().toUpperCase();
  const t = (tipo || "").trim().toUpperCase();
  if (c === "SEQUEIRO") return "SEQUEIRO";
  if (c === "IRRIGADO") {
    if (t === "PIVO") return "IRRIGADO:PIVO";
    if (t === "GOTEJAMENTO") return "IRRIGADO:GOTEJAMENTO";
    return "IRRIGADO:SEM_TIPO";
  }
  return "NAO_INFORMADO";
}

export function matchesIrrigationFilter(
  selectedKeys: string[],
  condicao?: string | null,
  tipo?: string | null
): boolean {
  if (!selectedKeys || selectedKeys.length === 0) return true;
  const key = getIrrigationFilterKey(condicao, tipo);
  return selectedKeys.includes(key);
}

export function computeIrrigationCounts<T>(
  items: T[],
  extractor: (item: T) => { condicao?: string | null; tipo?: string | null }
): IrrigationCounts {
  const counts: Record<IrrigationFilterKey, number> = {
    "IRRIGADO:PIVO": 0,
    "IRRIGADO:GOTEJAMENTO": 0,
    "IRRIGADO:SEM_TIPO": 0,
    SEQUEIRO: 0,
    NAO_INFORMADO: 0,
  };
  for (const item of items) {
    const { condicao, tipo } = extractor(item);
    const key = getIrrigationFilterKey(condicao, tipo);
    counts[key] += 1;
  }
  return counts;
}

interface IrrigationFilterSelectProps {
  selectedKeys: string[];
  onChange: (keys: string[]) => void;
  allLabel?: string;
  counts?: IrrigationCounts;
  className?: string;
  disabled?: boolean;
}

export function IrrigationFilterSelect({
  selectedKeys,
  onChange,
  allLabel = "Todas as Irrigações",
  counts,
  className,
  disabled = false,
}: IrrigationFilterSelectProps) {
  const [open, setOpen] = useState(false);
  const [irrigadoExpanded, setIrrigadoExpanded] = useState(true);

  const selectedSet = useMemo(() => new Set(selectedKeys), [selectedKeys]);

  const showSemTipo =
    !counts ||
    (counts["IRRIGADO:SEM_TIPO"] ?? 0) > 0 ||
    selectedSet.has("IRRIGADO:SEM_TIPO");

  const showNaoInformado =
    !counts ||
    (counts.NAO_INFORMADO ?? 0) > 0 ||
    selectedSet.has("NAO_INFORMADO");

  const visibleIrrigadoChildren = useMemo(
    () =>
      [
        { key: "IRRIGADO:PIVO" as IrrigationFilterKey, label: "Pivô" },
        { key: "IRRIGADO:GOTEJAMENTO" as IrrigationFilterKey, label: "Gotejamento" },
        ...(showSemTipo
          ? [{ key: "IRRIGADO:SEM_TIPO" as IrrigationFilterKey, label: "Sem tipo definido" }]
          : []),
      ],
    [showSemTipo]
  );

  const irrigadoSelectedCount = IRRIGADO_CHILD_KEYS.filter((k) => selectedSet.has(k)).length;
  const isIrrigadoAllSelected = irrigadoSelectedCount === IRRIGADO_CHILD_KEYS.length;
  const isIrrigadoPartial = irrigadoSelectedCount > 0 && !isIrrigadoAllSelected;

  const irrigadoTotalCount = counts
    ? (counts["IRRIGADO:PIVO"] ?? 0) +
      (counts["IRRIGADO:GOTEJAMENTO"] ?? 0) +
      (counts["IRRIGADO:SEM_TIPO"] ?? 0)
    : undefined;

  const toggleIrrigadoGroup = () => {
    if (isIrrigadoAllSelected) {
      const toRemove = new Set<string>(IRRIGADO_CHILD_KEYS);
      onChange(selectedKeys.filter((k) => !toRemove.has(k)));
    } else {
      const next = new Set(selectedKeys);
      for (const k of IRRIGADO_CHILD_KEYS) next.add(k);
      onChange(Array.from(next));
    }
  };

  const toggleKey = (key: IrrigationFilterKey) => {
    if (selectedSet.has(key)) {
      onChange(selectedKeys.filter((k) => k !== key));
    } else {
      onChange([...selectedKeys, key]);
    }
  };

  const handleClear = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    onChange([]);
  };

  const triggerText = useMemo(() => {
    if (selectedKeys.length === 0) return allLabel;

    const hasSequeiro = selectedSet.has("SEQUEIRO");
    const hasNaoInf = selectedSet.has("NAO_INFORMADO");
    const hasPivo = selectedSet.has("IRRIGADO:PIVO");
    const hasGotejo = selectedSet.has("IRRIGADO:GOTEJAMENTO");
    const hasSemTipo = selectedSet.has("IRRIGADO:SEM_TIPO");

    if (isIrrigadoAllSelected && !hasSequeiro && !hasNaoInf) {
      return "Irrigado";
    }
    if (selectedKeys.length === 1) {
      if (hasPivo) return "Irrigado › Pivô";
      if (hasGotejo) return "Irrigado › Gotejamento";
      if (hasSemTipo) return "Irrigado › Sem tipo";
      if (hasSequeiro) return "Sequeiro";
      if (hasNaoInf) return "Não informado";
    }
    if (!hasSequeiro && !hasNaoInf && irrigadoSelectedCount > 0) {
      return `Irrigado (${irrigadoSelectedCount} tipos)`;
    }

    const semanticCount =
      (isIrrigadoAllSelected ? 1 : irrigadoSelectedCount) +
      (hasSequeiro ? 1 : 0) +
      (hasNaoInf ? 1 : 0);
    return `Irrigação (${semanticCount})`;
  }, [selectedKeys, selectedSet, isIrrigadoAllSelected, irrigadoSelectedCount, allLabel]);

  const hasSelection = selectedKeys.length > 0;

  return (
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
            <Droplets
              className={cn(
                "size-3.5 shrink-0",
                hasSelection ? "text-sky-600 dark:text-sky-400" : "text-muted-foreground"
              )}
            />
            <span className={cn("truncate", !hasSelection && "text-muted-foreground font-normal")}>
              {triggerText}
            </span>
          </div>

          <div className="flex items-center gap-1 shrink-0 ml-1">
            {hasSelection && (
              <span
                role="button"
                tabIndex={0}
                onClick={handleClear}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    e.stopPropagation();
                    onChange([]);
                  }
                }}
                className="grid size-4 place-items-center rounded-full hover:bg-muted text-muted-foreground hover:text-foreground cursor-pointer transition-colors"
                title="Limpar filtro de irrigação"
              >
                <X className="size-3" />
              </span>
            )}
            <ChevronDown className="size-3.5 text-muted-foreground shrink-0" />
          </div>
        </button>
      </PopoverTrigger>

      <PopoverContent align="start" className="w-64 p-0 shadow-md border-border">
        <div className="flex items-center justify-between px-3 py-2 border-b border-border/70 bg-muted/30">
          <span className="text-[11px] font-semibold text-foreground">
            Condição e Tipo de Irrigação
          </span>
          {hasSelection && (
            <button
              type="button"
              onClick={() => onChange([])}
              className="text-[11px] font-medium text-primary hover:underline cursor-pointer"
            >
              Limpar
            </button>
          )}
        </div>

        <div className="p-1.5 space-y-0.5 text-xs">
          {/* Grupo Drilldown: Irrigado -> Pivô / Gotejamento */}
          <div>
            <div className="flex items-center gap-1 rounded-md px-1.5 py-1.5 hover:bg-muted/60 transition-colors">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setIrrigadoExpanded((prev) => !prev);
                }}
                className="grid size-5 place-items-center rounded hover:bg-muted text-muted-foreground hover:text-foreground cursor-pointer shrink-0"
                title={irrigadoExpanded ? "Recolher tipos de irrigação" : "Expandir tipos de irrigação"}
              >
                {irrigadoExpanded ? (
                  <ChevronDown className="size-3.5" />
                ) : (
                  <ChevronRight className="size-3.5" />
                )}
              </button>

              <button
                type="button"
                onClick={toggleIrrigadoGroup}
                className="flex flex-1 items-center justify-between gap-2 text-left cursor-pointer min-w-0"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className={cn(
                      "grid size-4 place-items-center rounded border shrink-0 transition-colors",
                      isIrrigadoAllSelected || isIrrigadoPartial
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-muted-foreground/40 bg-background"
                    )}
                  >
                    {isIrrigadoAllSelected ? (
                      <Check className="size-3 stroke-[2.5]" />
                    ) : isIrrigadoPartial ? (
                      <Minus className="size-3 stroke-[2.5]" />
                    ) : null}
                  </span>
                  <Droplets className="size-3.5 text-sky-600 dark:text-sky-400 shrink-0" />
                  <span className="font-semibold text-foreground truncate">Irrigado</span>
                </div>

                {irrigadoTotalCount !== undefined && (
                  <Badge
                    variant="secondary"
                    className="h-4.5 px-1.5 text-[10px] font-mono font-semibold"
                  >
                    {irrigadoTotalCount}
                  </Badge>
                )}
              </button>
            </div>

            {irrigadoExpanded && (
              <div className="ml-5 pl-2.5 mt-0.5 space-y-0.5 border-l border-border/80">
                {visibleIrrigadoChildren.map((child) => {
                  const isChecked = selectedSet.has(child.key);
                  const countVal = counts ? counts[child.key] ?? 0 : undefined;
                  return (
                    <button
                      key={child.key}
                      type="button"
                      onClick={() => toggleKey(child.key)}
                      className={cn(
                        "flex w-full items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left transition-colors cursor-pointer",
                        isChecked ? "bg-primary/10 text-foreground font-medium" : "hover:bg-muted/60 text-muted-foreground hover:text-foreground"
                      )}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className={cn(
                            "grid size-3.5 place-items-center rounded border shrink-0 transition-colors",
                            isChecked
                              ? "border-primary bg-primary text-primary-foreground"
                              : "border-muted-foreground/40 bg-background"
                          )}
                        >
                          {isChecked && <Check className="size-2.5 stroke-[2.5]" />}
                        </span>
                        <span className="truncate">{child.label}</span>
                      </div>
                      {countVal !== undefined && (
                        <span className="text-[10px] font-mono text-muted-foreground">
                          {countVal}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Sequeiro */}
          <button
            type="button"
            onClick={() => toggleKey("SEQUEIRO")}
            className={cn(
              "flex w-full items-center justify-between gap-2 rounded-md px-2 py-1.5 pl-7 text-left transition-colors cursor-pointer",
              selectedSet.has("SEQUEIRO")
                ? "bg-primary/10 text-foreground font-medium"
                : "hover:bg-muted/60 text-foreground"
            )}
          >
            <div className="flex items-center gap-2 min-w-0">
              <span
                className={cn(
                  "grid size-4 place-items-center rounded border shrink-0 transition-colors",
                  selectedSet.has("SEQUEIRO")
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-muted-foreground/40 bg-background"
                )}
              >
                {selectedSet.has("SEQUEIRO") && <Check className="size-3 stroke-[2.5]" />}
              </span>
              <Sun className="size-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
              <span className="font-semibold truncate">Sequeiro</span>
            </div>
            {counts !== undefined && (
              <Badge
                variant="secondary"
                className="h-4.5 px-1.5 text-[10px] font-mono font-semibold"
              >
                {counts.SEQUEIRO ?? 0}
              </Badge>
            )}
          </button>

          {/* Não informado */}
          {showNaoInformado && (
            <button
              type="button"
              onClick={() => toggleKey("NAO_INFORMADO")}
              className={cn(
                "flex w-full items-center justify-between gap-2 rounded-md px-2 py-1.5 pl-7 text-left transition-colors cursor-pointer",
                selectedSet.has("NAO_INFORMADO")
                  ? "bg-primary/10 text-foreground font-medium"
                  : "hover:bg-muted/60 text-muted-foreground hover:text-foreground"
              )}
            >
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className={cn(
                    "grid size-4 place-items-center rounded border shrink-0 transition-colors",
                    selectedSet.has("NAO_INFORMADO")
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-muted-foreground/40 bg-background"
                  )}
                >
                  {selectedSet.has("NAO_INFORMADO") && <Check className="size-3 stroke-[2.5]" />}
                </span>
                <HelpCircle className="size-3.5 text-muted-foreground shrink-0" />
                <span className="truncate">Não informado</span>
              </div>
              {counts !== undefined && (
                <span className="text-[10px] font-mono text-muted-foreground">
                  {counts.NAO_INFORMADO ?? 0}
                </span>
              )}
            </button>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
