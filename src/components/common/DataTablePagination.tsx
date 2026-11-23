import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from "lucide-react";
import { Button } from "@/components/ui/button";

interface DataTablePaginationProps {
  currentPage: number;
  totalPages: number;
  pageSize: number;
  totalItems: number;
  onPageChange: (page: number) => void;
  onPageSizeChange?: (pageSize: number) => void;
  pageSizeOptions?: number[];
  itemName?: string;
  position?: "top" | "bottom";
  className?: string;
}

export function DataTablePagination({
  currentPage,
  totalPages,
  pageSize,
  totalItems,
  onPageChange,
  onPageSizeChange,
  pageSizeOptions = [10, 25, 50],
  itemName = "registro(s)",
  position = "top",
  className = "",
}: DataTablePaginationProps) {
  if (totalItems === 0) return null;

  const startItem = (currentPage - 1) * pageSize + 1;
  const endItem = Math.min(currentPage * pageSize, totalItems);

  // Gerar números de páginas visíveis
  const getVisiblePages = () => {
    const pages: (number | string)[] = [];
    const maxVisible = 5;

    if (totalPages <= maxVisible) {
      for (let i = 1; i <= totalPages; i++) pages.push(i);
    } else {
      if (currentPage <= 3) {
        pages.push(1, 2, 3, 4, "...", totalPages);
      } else if (currentPage >= totalPages - 2) {
        pages.push(1, "...", totalPages - 3, totalPages - 2, totalPages - 1, totalPages);
      } else {
        pages.push(1, "...", currentPage - 1, currentPage, currentPage + 1, "...", totalPages);
      }
    }
    return pages;
  };

  return (
    <div
      className={`flex flex-col sm:flex-row items-center justify-between gap-3 px-4 py-3 bg-card/40 text-xs ${
        position === "bottom" ? "border-t border-border/70" : "border-b border-border/70"
      } ${className}`}
    >
      {/* Contagem e Seleção de Itens por Página */}
      <div className="flex items-center gap-3 text-muted-foreground flex-wrap">
        <span>
          Exibindo <strong className="text-foreground">{startItem}</strong> a{" "}
          <strong className="text-foreground">{endItem}</strong> de{" "}
          <strong className="text-foreground">{totalItems}</strong> {itemName}
        </span>

        {onPageSizeChange && (
          <div className="flex items-center gap-1.5 ml-2">
            <span>Por pág:</span>
            <select
              aria-label="Itens por página"
              value={pageSize}
              onChange={(e) => {
                onPageSizeChange(Number(e.target.value));
                onPageChange(1);
              }}
              className="h-7 rounded border border-input bg-background px-2 text-xs text-foreground cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            >
              {pageSizeOptions.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* Controles de Navegação de Página */}
      {totalPages > 1 && (
        <div className="flex items-center gap-1">
          <Button
            type="button"
            variant="outline"
            size="icon"
            onClick={() => onPageChange(1)}
            disabled={currentPage === 1}
            className="size-7 cursor-pointer"
            title="Primeira Página"
          >
            <ChevronsLeft className="size-3.5" />
          </Button>

          <Button
            type="button"
            variant="outline"
            size="icon"
            onClick={() => onPageChange(currentPage - 1)}
            disabled={currentPage === 1}
            className="size-7 cursor-pointer"
            title="Página Anterior"
          >
            <ChevronLeft className="size-3.5" />
          </Button>

          <div className="flex items-center gap-1 mx-1">
            {getVisiblePages().map((p, idx) =>
              p === "..." ? (
                <span key={`dots-${idx}`} className="px-1 text-muted-foreground select-none">
                  ...
                </span>
              ) : (
                <Button
                  key={`page-${p}`}
                  type="button"
                  variant={p === currentPage ? "default" : "outline"}
                  size="sm"
                  onClick={() => onPageChange(p as number)}
                  className={`size-7 text-xs font-semibold cursor-pointer p-0 ${
                    p === currentPage ? "bg-primary text-primary-foreground shadow-xs" : ""
                  }`}
                >
                  {p}
                </Button>
              )
            )}
          </div>

          <Button
            type="button"
            variant="outline"
            size="icon"
            onClick={() => onPageChange(currentPage + 1)}
            disabled={currentPage === totalPages}
            className="size-7 cursor-pointer"
            title="Próxima Página"
          >
            <ChevronRight className="size-3.5" />
          </Button>

          <Button
            type="button"
            variant="outline"
            size="icon"
            onClick={() => onPageChange(totalPages)}
            disabled={currentPage === totalPages}
            className="size-7 cursor-pointer"
            title="Última Página"
          >
            <ChevronsRight className="size-3.5" />
          </Button>
        </div>
      )}
    </div>
  );
}
