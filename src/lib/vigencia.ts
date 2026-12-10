import type { StatusVigenciaTalhao } from "@/services/api";

export interface VigenciaAware {
  data_inicio_vigencia?: string | null;
  data_fim_vigencia?: string | null;
  status_vigencia?: StatusVigenciaTalhao;
}

export function formatIsoDateBr(iso?: string | null): string {
  if (!iso) return "";
  const clean = String(iso).slice(0, 10);
  const parts = clean.split("-");
  if (parts.length !== 3) return clean;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

export function getTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function computeStatusVigencia(
  item: VigenciaAware,
  refDateIso?: string | null
): StatusVigenciaTalhao {
  if (!refDateIso && item.status_vigencia) {
    return item.status_vigencia;
  }
  const ref = (refDateIso || getTodayIso()).slice(0, 10);
  const ini = item.data_inicio_vigencia ? item.data_inicio_vigencia.slice(0, 10) : null;
  const fim = item.data_fim_vigencia ? item.data_fim_vigencia.slice(0, 10) : null;
  if (ini && ref < ini) return "FUTURO";
  if (fim && ref > fim) return "ENCERRADO";
  return "VIGENTE";
}

export function isVigenteNaData(item: VigenciaAware, dataIso?: string | null): boolean {
  if (!dataIso) return true;
  const ref = dataIso.slice(0, 10);
  const ini = item.data_inicio_vigencia ? item.data_inicio_vigencia.slice(0, 10) : null;
  const fim = item.data_fim_vigencia ? item.data_fim_vigencia.slice(0, 10) : null;
  if (ini && ref < ini) return false;
  if (fim && ref > fim) return false;
  return true;
}

export function isVigenteNoPeriodo(
  item: VigenciaAware,
  periodoInicio?: string | null,
  periodoFim?: string | null
): boolean {
  const pIni = periodoInicio ? periodoInicio.slice(0, 10) : null;
  const pFim = periodoFim ? periodoFim.slice(0, 10) : null;
  if (!pIni && !pFim) return true;
  const ini = item.data_inicio_vigencia ? item.data_inicio_vigencia.slice(0, 10) : null;
  const fim = item.data_fim_vigencia ? item.data_fim_vigencia.slice(0, 10) : null;
  if (fim && pIni && fim < pIni) return false;
  if (pFim && ini && pFim < ini) return false;
  return true;
}

export function formatVigenciaResumo(item: VigenciaAware): string {
  const ini = item.data_inicio_vigencia ? formatIsoDateBr(item.data_inicio_vigencia) : null;
  const fim = item.data_fim_vigencia ? formatIsoDateBr(item.data_fim_vigencia) : null;
  if (!ini && !fim) return "Vigente (contínuo)";
  if (ini && !fim) return `Desde ${ini}`;
  if (!ini && fim) return `Até ${fim}`;
  return `${ini} → ${fim}`;
}

export function getVigenciaBadgeConfig(status: StatusVigenciaTalhao): {
  label: string;
  className: string;
  dotClassName: string;
} {
  if (status === "FUTURO") {
    return {
      label: "Futuro",
      className: "bg-sky-500/10 text-sky-700 dark:text-sky-400 border-sky-500/25",
      dotClassName: "bg-sky-500",
    };
  }
  if (status === "ENCERRADO") {
    return {
      label: "Encerrado",
      className: "bg-muted text-muted-foreground border-border/80",
      dotClassName: "bg-muted-foreground",
    };
  }
  return {
    label: "Vigente",
    className: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/25",
    dotClassName: "bg-emerald-500",
  };
}
