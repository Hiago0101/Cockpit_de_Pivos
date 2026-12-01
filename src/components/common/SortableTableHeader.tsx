import React, { useMemo, useState } from "react";
import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";

export type SortDirection = "asc" | "desc" | null;
export type SortableValue = string | number | boolean | null | undefined;

export function compareSortableValues(a: SortableValue, b: SortableValue): number {
  const aEmpty = a === null || a === undefined || a === "";
  const bEmpty = b === null || b === undefined || b === "";

  if (aEmpty && bEmpty) return 0;
  if (aEmpty) return 1;
  if (bEmpty) return -1;

  if (typeof a === "number" && typeof b === "number") {
    return a - b;
  }

  if (typeof a === "boolean" && typeof b === "boolean") {
    return Number(a) - Number(b);
  }

  return String(a).localeCompare(String(b), "pt-BR", {
    numeric: true,
    sensitivity: "base",
  });
}

export function useTableSort<T, K extends string>(
  items: T[],
  accessors: Record<K, (item: T) => SortableValue>,
  initialKey: K | null = null,
  initialDirection: SortDirection = null
) {
  const [sortKey, setSortKey] = useState<K | null>(initialKey);
  const [sortDir, setSortDir] = useState<SortDirection>(initialDirection);

  const toggleSort = (key: K) => {
    if (sortKey !== key) {
      setSortKey(key);
      setSortDir("asc");
    } else if (sortDir === "asc") {
      setSortDir("desc");
    } else {
      setSortKey(null);
      setSortDir(null);
    }
  };

  const sortedItems = useMemo(() => {
    if (!sortKey || !sortDir) return items;
    const getter = accessors[sortKey];
    if (!getter) return items;

    const factor = sortDir === "asc" ? 1 : -1;
    return [...items].sort((a, b) => {
      const va = getter(a);
      const vb = getter(b);
      const aEmpty = va === null || va === undefined || va === "";
      const bEmpty = vb === null || vb === undefined || vb === "";
      if (aEmpty && bEmpty) return 0;
      if (aEmpty) return 1;
      if (bEmpty) return -1;
      return compareSortableValues(va, vb) * factor;
    });
  }, [items, sortKey, sortDir, accessors]);

  return {
    sortedItems,
    sortKey,
    sortDir,
    toggleSort,
  };
}

interface SortableThProps<K extends string>
  extends Omit<React.ThHTMLAttributes<HTMLTableCellElement>, "onClick"> {
  columnKey: K;
  sortKey: K | null;
  sortDir: SortDirection;
  onSort: (key: K) => void;
  align?: "left" | "center" | "right";
  children: React.ReactNode;
}

export function SortableTh<K extends string>({
  columnKey,
  sortKey,
  sortDir,
  onSort,
  align = "left",
  className = "",
  children,
  ...rest
}: SortableThProps<K>) {
  const isActive = sortKey === columnKey && sortDir !== null;
  const justifyClass =
    align === "right"
      ? "justify-end"
      : align === "center"
        ? "justify-center"
        : "justify-start";

  return (
    <th
      {...rest}
      onClick={() => onSort(columnKey)}
      className={`cursor-pointer select-none transition-colors hover:text-foreground ${
        isActive ? "text-foreground" : ""
      } ${className}`}
      aria-sort={
        isActive ? (sortDir === "asc" ? "ascending" : "descending") : "none"
      }
      title="Clique para ordenar"
    >
      <div className={`inline-flex items-center gap-1 ${justifyClass} w-full`}>
        <span>{children}</span>
        {isActive ? (
          sortDir === "asc" ? (
            <ArrowUp className="size-3.5 text-primary shrink-0" />
          ) : (
            <ArrowDown className="size-3.5 text-primary shrink-0" />
          )
        ) : (
          <ArrowUpDown className="size-3 text-muted-foreground/50 shrink-0" />
        )}
      </div>
    </th>
  );
}
