import React from "react";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

interface IndeterminateProgressBarProps {
  active: boolean;
  className?: string;
}

/**
 * Barra fina animada no topo de cards ou barras de filtro para sinalizar
 * que uma requisição de atualização está em andamento.
 */
export function IndeterminateProgressBar({
  active,
  className,
}: IndeterminateProgressBarProps) {
  if (!active) return null;

  return (
    <div
      role="progressbar"
      aria-busy="true"
      aria-label="Atualizando dados"
      className={cn(
        "h-[3px] w-full overflow-hidden bg-primary/15",
        className
      )}
    >
      <div className="h-full w-1/2 rounded-full bg-primary animate-indeterminate-bar" />
    </div>
  );
}

interface RefreshingOverlayProps {
  isLoading: boolean;
  message?: string;
  children: React.ReactNode;
  className?: string;
  stickyTopClass?: string;
}

/**
 * Mantém os dados anteriores visíveis (levemente esmaecidos) enquanto os novos
 * dados carregam após troca de filtro, exibindo barra animada no topo e pill
 * flutuante acompanhando a rolagem da tela.
 */
export function RefreshingOverlay({
  isLoading,
  message = "Atualizando dados...",
  children,
  className,
  stickyTopClass = "top-24",
}: RefreshingOverlayProps) {
  return (
    <div className={cn("relative", className)} aria-busy={isLoading}>
      <div
        className={cn(
          "transition-opacity duration-200",
          isLoading && "opacity-55 pointer-events-none select-none"
        )}
      >
        {children}
      </div>

      {isLoading && (
        <div className="absolute inset-0 z-30 pointer-events-none">
          <IndeterminateProgressBar
            active
            className="rounded-t-xl sticky top-0"
          />
          <div
            className={cn(
              "sticky flex justify-center pt-6 px-4",
              stickyTopClass
            )}
          >
            <div className="inline-flex items-center gap-2.5 rounded-full border border-primary/30 bg-card/95 backdrop-blur-md px-4 py-2 text-xs font-semibold text-foreground shadow-lg ring-1 ring-primary/10">
              <Loader2 className="size-3.5 animate-spin text-primary shrink-0" />
              <span>{message}</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
