import { useEffect, useMemo, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { api, type CropPlan, type PlanAuditItem } from "@/services/api";
import {
  ArrowRight,
  Clock,
  History,
  Loader2,
  MessageSquareText,
  Monitor,
  Pencil,
  PlusCircle,
  RefreshCw,
  Sprout,
  Trash2,
  User as UserIcon,
} from "lucide-react";

interface PlanHistoryModalProps {
  plan: CropPlan | null;
  isOpen: boolean;
  onClose: () => void;
}

const AUDIT_FIELD_LABELS: Record<string, string> = {
  safra: "Safra",
  ciclo: "Ciclo",
  cultura: "Cultura",
  variedade: "Variedade",
  fazenda: "Fazenda",
  talhao: "Talhão Físico",
  pivo_talhao: "Talhão",
  pivo: "Pivô Central",
  parceiro: "Parceiro",
  area_planejada_ha: "Área Planejada (ha)",
  data_plantio: "Data de Plantio Prevista",
  data_colheita_prevista: "Previsão de Colheita",
  data_plantio_real: "Plantio Realizado",
  data_colheita_real: "Colheita Realizada",
  status: "Status",
  observacoes: "Observações",
  permite_sobreposicao: "Permite Sobreposição",
  justificativa_sobreposicao: "Justificativa de Sobreposição",
  lamina_total_planejada_mm: "Lâmina Planejada (mm)",
};

function formatDateTimeBR(iso?: string | null): string {
  if (!iso) return "—";
  try {
    const dt = new Date(iso);
    if (isNaN(dt.getTime())) return iso;
    return dt.toLocaleString("pt-BR", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return iso;
  }
}

function formatAuditValue(val: any): string {
  if (val === null || val === undefined || val === "") return "Vazio";
  if (typeof val === "boolean") return val ? "Sim" : "Não";
  if (typeof val === "string" && /^\d{4}-\d{2}-\d{2}$/.test(val)) {
    const [y, m, d] = val.split("-");
    return `${d}/${m}/${y}`;
  }
  if (typeof val === "object") {
    try {
      return JSON.stringify(val);
    } catch {
      return String(val);
    }
  }
  return String(val);
}

function extractChanges(entry: PlanAuditItem): Array<{ campo: string; rotulo: string; de: any; para: any }> {
  const det = entry.detalhes || {};
  if (Array.isArray(det.alteracoes) && det.alteracoes.length > 0) {
    return det.alteracoes.map((a) => ({
      campo: a.campo,
      rotulo: a.rotulo || AUDIT_FIELD_LABELS[a.campo] || a.campo,
      de: a.de,
      para: a.para,
    }));
  }
  if (det.antigo_status && det.novo_status && det.antigo_status !== det.novo_status) {
    return [
      {
        campo: "status",
        rotulo: "Status",
        de: det.antigo_status,
        para: det.novo_status,
      },
    ];
  }
  return [];
}

function getJustificationText(entry: PlanAuditItem): string {
  const det = entry.detalhes || {};
  const text =
    det.justificativa_alteracao ||
    det.motivo ||
    (entry.acao === "STATUS_CHANGE" ? det.justificativa : "") ||
    "";
  return String(text || "").trim();
}

export function PlanHistoryModal({ plan, isOpen, onClose }: PlanHistoryModalProps) {
  const [logs, setLogs] = useState<PlanAuditItem[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [filterMode, setFilterMode] = useState<"ALL" | "UPDATES" | "JUSTIFIED">("ALL");
  const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set());

  const loadHistory = async (planId: string) => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await api.getPlanAudit(planId);
      setLogs(res.results || []);
    } catch (err: any) {
      setError(err?.message || "Não foi possível carregar o histórico de alterações deste planejamento.");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen && plan?.id) {
      setFilterMode("ALL");
      setExpandedIds(new Set());
      loadHistory(plan.id);
    }
  }, [isOpen, plan?.id]);

  const filteredLogs = useMemo(() => {
    return logs.filter((entry) => {
      if (filterMode === "UPDATES") {
        return entry.acao === "UPDATE" || entry.acao === "STATUS_CHANGE";
      }
      if (filterMode === "JUSTIFIED") {
        return Boolean(getJustificationText(entry));
      }
      return true;
    });
  }, [logs, filterMode]);

  const justifiedCount = useMemo(
    () => logs.filter((entry) => Boolean(getJustificationText(entry))).length,
    [logs]
  );

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  if (!plan) return null;

  const talhaoLabel = plan.pivo_talhao_codigo || plan.talhao_codigo || plan.pivo_codigo || "Talhão";

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-3xl max-w-3xl max-h-[88vh] flex flex-col p-0 gap-0 overflow-hidden">
        {/* Cabeçalho */}
        <DialogHeader className="px-5 py-4 border-b border-border bg-muted/20 shrink-0">
          <div className="flex items-start justify-between gap-3 pr-6">
            <div className="flex items-center gap-3 min-w-0">
              <div className="grid size-10 place-items-center rounded-xl bg-primary/10 border border-primary/20 text-primary shrink-0">
                <History className="size-5" />
              </div>
              <div className="min-w-0">
                <DialogTitle className="text-base font-bold text-foreground flex items-center gap-2 flex-wrap">
                  <span>Histórico de Alterações</span>
                  <Badge variant="outline" className="text-[11px] font-mono font-bold bg-background">
                    {talhaoLabel}
                  </Badge>
                </DialogTitle>
                <DialogDescription className="text-xs text-muted-foreground flex items-center gap-1.5 flex-wrap mt-0.5">
                  <Sprout className="size-3 text-emerald-600 shrink-0" />
                  <span className="font-semibold text-foreground">{plan.cultura_nome || "Cultura"}</span>
                  {plan.variedade_descricao && <span>· {plan.variedade_descricao}</span>}
                  {plan.ciclo_descricao && <span>· {plan.ciclo_descricao}</span>}
                  {plan.safra_nome && <span>· Safra {plan.safra_nome}</span>}
                </DialogDescription>
              </div>
            </div>
          </div>
        </DialogHeader>

        {/* Barra de Filtros da Timeline */}
        <div className="px-5 py-2.5 border-b border-border/60 bg-background flex items-center justify-between gap-2 flex-wrap shrink-0">
          <div className="flex items-center gap-1.5 flex-wrap">
            <Button
              type="button"
              size="sm"
              variant={filterMode === "ALL" ? "default" : "outline"}
              onClick={() => setFilterMode("ALL")}
              className="h-7 px-2.5 text-[11px] font-semibold cursor-pointer"
            >
              Todos ({logs.length})
            </Button>
            <Button
              type="button"
              size="sm"
              variant={filterMode === "UPDATES" ? "default" : "outline"}
              onClick={() => setFilterMode("UPDATES")}
              className="h-7 px-2.5 text-[11px] font-semibold cursor-pointer"
            >
              Edições / Status
            </Button>
            <Button
              type="button"
              size="sm"
              variant={filterMode === "JUSTIFIED" ? "default" : "outline"}
              onClick={() => setFilterMode("JUSTIFIED")}
              className="h-7 px-2.5 text-[11px] font-semibold gap-1 cursor-pointer"
            >
              <MessageSquareText className="size-3" />
              Com Justificativa ({justifiedCount})
            </Button>
          </div>

          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => loadHistory(plan.id)}
            disabled={isLoading}
            className="h-7 px-2.5 text-[11px] gap-1 text-muted-foreground hover:text-foreground cursor-pointer"
          >
            <RefreshCw className={`size-3 ${isLoading ? "animate-spin" : ""}`} />
            Atualizar
          </Button>
        </div>

        {/* Corpo da Timeline */}
        <div className="flex-1 overflow-y-auto px-5 py-4">
          {isLoading ? (
            <div className="py-16 flex flex-col items-center justify-center gap-2 text-muted-foreground">
              <Loader2 className="size-6 animate-spin text-primary" />
              <span className="text-xs">Carregando linha do tempo do planejamento...</span>
            </div>
          ) : error ? (
            <div className="py-12 text-center text-xs text-destructive">{error}</div>
          ) : filteredLogs.length === 0 ? (
            <div className="py-14 flex flex-col items-center justify-center gap-2 text-center text-muted-foreground">
              <History className="size-8 opacity-40" />
              <p className="text-sm font-semibold text-foreground">
                Nenhum registro de histórico encontrado
              </p>
              <p className="text-xs max-w-sm">
                {filterMode !== "ALL"
                  ? "Nenhum evento corresponde ao filtro selecionado."
                  : "As criações e alterações realizadas neste planejamento aparecerão aqui em ordem cronológica."}
              </p>
            </div>
          ) : (
            <div className="relative pl-6 space-y-5 before:absolute before:left-[11px] before:top-2 before:bottom-2 before:w-px before:bg-border">
              {filteredLogs.map((entry) => {
                const isCreate = entry.acao === "CREATE";
                const isDelete = entry.acao === "DELETE" || entry.acao === "CANCEL";
                const isStatus = entry.acao === "STATUS_CHANGE";
                const changes = extractChanges(entry);
                const justificativa = getJustificationText(entry);
                const isExpanded = expandedIds.has(entry.id);
                const visibleChanges = isExpanded ? changes : changes.slice(0, 6);

                const dotClass = isCreate
                  ? "bg-emerald-500 border-emerald-200 dark:border-emerald-900"
                  : isDelete
                    ? "bg-rose-500 border-rose-200 dark:border-rose-900"
                    : isStatus
                      ? "bg-blue-500 border-blue-200 dark:border-blue-900"
                      : "bg-amber-500 border-amber-200 dark:border-amber-900";

                const badgeClass = isCreate
                  ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                  : isDelete
                    ? "border-destructive/30 bg-destructive/10 text-destructive"
                    : isStatus
                      ? "border-blue-500/30 bg-blue-500/10 text-blue-700 dark:text-blue-400"
                      : "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400";

                const authorName =
                  entry.usuario_nome ||
                  entry.usuario_username ||
                  (typeof entry.usuario === "string" ? entry.usuario : "Sistema");
                const authorEmail = entry.usuario_email || "";
                const ip = entry.ip_address || entry.detalhes?.ip || "";
                const dispositivo = entry.detalhes?.dispositivo || "";

                return (
                  <div key={entry.id} className="relative">
                    {/* Ponto da Timeline */}
                    <span
                      className={`absolute -left-6 top-1.5 size-[22px] rounded-full border-4 flex items-center justify-center text-white shadow-xs ${dotClass}`}
                    >
                      {isCreate ? (
                        <PlusCircle className="size-2.5" />
                      ) : isDelete ? (
                        <Trash2 className="size-2.5" />
                      ) : (
                        <Pencil className="size-2.5" />
                      )}
                    </span>

                    {/* Card do Evento */}
                    <div className="rounded-xl border border-border/80 bg-card p-3.5 shadow-2xs space-y-2.5">
                      {/* Linha Superior: Ação + Data/Hora */}
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <div className="flex items-center gap-2 flex-wrap">
                          <Badge variant="outline" className={`text-[10px] font-bold ${badgeClass}`}>
                            {entry.acao_display || entry.acao}
                          </Badge>
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-foreground">
                            <UserIcon className="size-3 text-muted-foreground" />
                            {authorName}
                          </span>
                          {authorEmail && (
                            <span className="text-[11px] font-mono text-muted-foreground hidden sm:inline">
                              ({authorEmail})
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-1.5 text-[11px] font-mono text-muted-foreground shrink-0">
                          <Clock className="size-3 text-primary" />
                          <span>{formatDateTimeBR(entry.criado_em)}</span>
                        </div>
                      </div>

                      {/* Resumo (se houver e não houver lista de campos) */}
                      {entry.detalhes?.resumo && changes.length === 0 && (
                        <p className="text-xs text-muted-foreground">
                          {entry.detalhes.resumo}
                        </p>
                      )}

                      {/* Justificativa em Destaque */}
                      {justificativa && (
                        <div className="rounded-lg border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-xs space-y-1">
                          <div className="flex items-center gap-1.5 font-bold text-amber-900 dark:text-amber-300">
                            <MessageSquareText className="size-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                            <span>Justificativa</span>
                          </div>
                          <p className="text-foreground whitespace-pre-wrap leading-relaxed">
                            {justificativa}
                          </p>
                        </div>
                      )}

                      {/* Badges de Alterações (De -> Para) */}
                      {changes.length > 0 && (
                        <div className="space-y-1.5">
                          <div className="flex flex-wrap gap-1.5">
                            {visibleChanges.map((chg, idx) => {
                              const deText = formatAuditValue(chg.de);
                              const paraText = formatAuditValue(chg.para);
                              return (
                                <div
                                  key={`${chg.campo}-${idx}`}
                                  className="inline-flex items-center gap-1 rounded-md border border-border/80 bg-muted/40 px-2 py-1 text-[11px]"
                                >
                                  <span className="font-semibold text-foreground">
                                    {chg.rotulo}:
                                  </span>
                                  {!isCreate && !isDelete && deText !== "—" && (
                                    <>
                                      <span
                                        className="line-through text-rose-600/80 dark:text-rose-400/80 max-w-[140px] truncate"
                                        title={deText}
                                      >
                                        {deText}
                                      </span>
                                      <ArrowRight className="size-2.5 text-muted-foreground shrink-0" />
                                    </>
                                  )}
                                  <span
                                    className="font-medium text-emerald-700 dark:text-emerald-400 max-w-[180px] truncate"
                                    title={isDelete ? deText : paraText}
                                  >
                                    {isDelete ? deText : paraText}
                                  </span>
                                </div>
                              );
                            })}
                          </div>

                          {changes.length > 6 && (
                            <button
                              type="button"
                              onClick={() => toggleExpand(entry.id)}
                              className="text-[11px] font-semibold text-primary hover:underline cursor-pointer"
                            >
                              {isExpanded
                                ? "Recolher campos"
                                : `Ver todos os ${changes.length} campos`}
                            </button>
                          )}
                        </div>
                      )}

                      {/* Rodapé Técnico (IP / Dispositivo) */}
                      {(ip || dispositivo) && (
                        <div className="pt-1 border-t border-border/40 flex items-center gap-3 text-[10px] text-muted-foreground flex-wrap">
                          {ip && <span className="font-mono">IP: {ip}</span>}
                          {dispositivo && (
                            <span className="inline-flex items-center gap-1">
                              <Monitor className="size-2.5" />
                              {dispositivo}
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <DialogFooter className="px-5 py-3 border-t border-border bg-muted/20 shrink-0">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onClose}
            className="cursor-pointer text-xs"
          >
            Fechar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
