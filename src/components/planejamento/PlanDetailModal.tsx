import React, { useState, useEffect } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { StatusBadge } from "./StatusBadge";
import { PlanHistoryModal } from "./PlanHistoryModal";
import {
  api,
  type CropPlan,
  type CropPlanStatus,
  type Crop,
} from "@/services/api";
import {
  Calendar,
  Sprout,
  FileText,
  Edit,
  Trash2,
  History,
} from "lucide-react";

interface PlanDetailModalProps {
  plan: CropPlan | null;
  relatedPlans?: CropPlan[];
  crops?: Crop[];
  isOpen: boolean;
  onClose: () => void;
  onEdit: (plan: CropPlan) => void;
  onDelete?: (plan: CropPlan) => void;
  onTransitionStatus?: (plan: CropPlan, targetStatus: CropPlanStatus) => void;
}

const formatDateBR = (dateStr?: string | null) => {
  if (!dateStr) return "—";
  const parts = dateStr.slice(0, 10).split("-");
  if (parts.length === 3) {
    const [year, month, day] = parts;
    return `${day}/${month}/${year}`;
  }
  return dateStr;
};

export function PlanDetailModal({
  plan,
  relatedPlans,
  crops,
  isOpen,
  onClose,
  onEdit,
  onDelete,
}: PlanDetailModalProps) {
  const [localCrop, setLocalCrop] = useState<Crop | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);

  useEffect(() => {
    if (!plan) return;
    if (plan.cultura_imagem && plan.cultura_cor) return;
    if (crops && crops.length > 0) {
      const found = crops.find(
        (c) =>
          c.id === plan.cultura ||
          c.descricao?.toUpperCase() === plan.cultura_nome?.toUpperCase()
      );
      if (found) {
        setLocalCrop(found);
        return;
      }
    }
    api
      .getCrops()
      .then((list) => {
        const found = list.find(
          (c) =>
            c.id === plan.cultura ||
            c.descricao?.toUpperCase() === plan.cultura_nome?.toUpperCase()
        );
        if (found) setLocalCrop(found);
      })
      .catch(() => {});
  }, [plan?.cultura, plan?.cultura_nome, plan?.cultura_imagem, crops]);

  if (!plan) return null;

  const cropImage = plan.cultura_imagem || localCrop?.imagem;
  const cropColor = plan.cultura_cor || localCrop?.cor || "#10b981";

  // Identificação limpa do Talhão (evita repetir cultura/variedade/ciclo da descrição longa)
  const talhaoCodigo = plan.pivo_talhao_codigo || plan.talhao_codigo;
  const talhaoDescricao = plan.pivo_talhao_nome || plan.talhao_nome;
  const talhaoDisplay =
    talhaoCodigo || talhaoDescricao || (plan.pivo_codigo ? `Talhão ${plan.pivo_codigo}` : "—");

  // Cálculo de progresso de ciclo em dias
  const plantDate = new Date(plan.data_plantio);
  const harvestDate = plan.data_colheita_prevista ? new Date(plan.data_colheita_prevista) : null;
  const today = new Date();
  const totalDays = harvestDate
    ? Math.max(1, Math.round((harvestDate.getTime() - plantDate.getTime()) / (1000 * 60 * 60 * 24)))
    : 1;
  const rawDaysPassed = Math.max(0, Math.round((today.getTime() - plantDate.getTime()) / (1000 * 60 * 60 * 24)));
  const daysPassed = harvestDate ? Math.min(totalDays, rawDaysPassed) : rawDaysPassed;
  const cyclePercent = harvestDate
    ? Math.min(100, Math.max(0, Math.round((daysPassed / totalDays) * 100)))
    : 0;

  const hasMultipleVarieties = Boolean(relatedPlans && relatedPlans.length > 1);
  const consolidatedAreaHa = hasMultipleVarieties
    ? relatedPlans!.reduce((acc, rp) => acc + Number(rp.area_planejada_ha || 0), 0)
    : Number(plan.area_planejada_ha || 0);

  return (
    <>
      <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-3xl w-[95vw] max-h-[90vh] flex flex-col p-0 gap-0 overflow-hidden">
        {/* Banner Visual com parte da Imagem da Cultura */}
        {cropImage && (
          <div className="relative w-full h-16 sm:h-20 shrink-0 overflow-hidden bg-muted border-b border-border/40">
            <img
              src={cropImage}
              alt={plan.cultura_nome}
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-background via-background/60 to-transparent" />
          </div>
        )}

        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3.5">
          <DialogHeader className="space-y-3 pb-1">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                {cropImage ? (
                  <div
                    className="size-12 rounded-xl overflow-hidden border-2 shadow-sm shrink-0 bg-background"
                    style={{ borderColor: cropColor }}
                  >
                    <img
                      src={cropImage}
                      alt={plan.cultura_nome}
                      className="w-full h-full object-cover"
                    />
                  </div>
                ) : (
                  <div
                    className="grid size-12 place-items-center rounded-xl shrink-0"
                    style={{
                      backgroundColor: `${cropColor}18`,
                      color: cropColor,
                      border: `1.5px solid ${cropColor}35`,
                    }}
                  >
                    <Sprout className="size-6" />
                  </div>
                )}
                <div className="min-w-0">
                  <DialogTitle className="text-lg font-bold text-foreground flex flex-wrap items-center gap-2">
                    <span>{plan.cultura_nome}</span>
                    {relatedPlans && relatedPlans.length > 1 ? (
                      <Badge variant="outline" className="text-xs font-semibold bg-primary/10 text-primary border-primary/20">
                        {relatedPlans.length} variedades
                      </Badge>
                    ) : (
                      (plan.variedade_descricao || plan.variedade_nome) && (
                        <Badge variant="outline" className="text-xs font-semibold bg-primary/10 text-primary border-primary/20">
                          {plan.variedade_descricao || plan.variedade_nome}
                        </Badge>
                      )
                    )}
                  </DialogTitle>
                  <DialogDescription className="sr-only">
                    Detalhes do planejamento de {plan.cultura_nome} na safra {plan.safra_nome}
                  </DialogDescription>
                </div>
              </div>
              <StatusBadge status={plan.status} className="text-xs px-2.5 py-1 shrink-0" />
            </div>

            {/* Grade estruturada de identificação (leitura rápida sem texto corrido) */}
            <div className="grid grid-cols-2 sm:grid-cols-12 gap-3 rounded-xl border border-border bg-muted/30 p-3 text-left">
              <div className="col-span-2 sm:col-span-5 min-w-0">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground block">
                  Fazenda
                </span>
                <span className="text-xs font-bold text-foreground block leading-snug break-words mt-0.5">
                  {plan.fazenda_nome || "Fazenda Geral"}
                </span>
              </div>
              <div className="sm:col-span-3 min-w-0">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground block">
                  Talhão
                </span>
                <span className="text-xs font-bold text-foreground block leading-snug break-words mt-0.5">
                  {talhaoDisplay}
                </span>
              </div>
              <div className="sm:col-span-2 min-w-0">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground block">
                  Safra
                </span>
                <span className="text-xs font-bold text-foreground block mt-0.5">
                  {plan.safra_nome || "—"}
                </span>
              </div>
              <div className="sm:col-span-2 min-w-0">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground block">
                  Ciclo
                </span>
                <span className="text-xs font-bold text-foreground block mt-0.5">
                  {plan.ciclo_descricao || "—"}
                </span>
              </div>
            </div>
          </DialogHeader>

          {/* Lista de Variedades Agrupadas (quando houver múltiplas variedades da mesma cultura no mesmo pivô/período) */}
          {hasMultipleVarieties && relatedPlans && (
            <div className="rounded-xl border border-border bg-muted/30 p-3 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wide text-muted-foreground">
                  Variedades neste Talhão ({relatedPlans.length})
                </span>
                <span className="text-xs font-bold text-foreground">
                  Total: {consolidatedAreaHa.toLocaleString("pt-BR", { minimumFractionDigits: 2 })} ha
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {relatedPlans.map((rp) => (
                  <div
                    key={rp.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-border bg-background px-3 py-2 text-xs shadow-2xs"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span
                          className="font-bold text-foreground truncate"
                          title={rp.variedade_descricao || rp.variedade_nome || "Sem variedade informada"}
                        >
                          {rp.variedade_descricao || rp.variedade_nome || "Sem variedade informada"}
                        </span>
                        <StatusBadge status={rp.status} className="text-[10px] px-1.5 py-0 shrink-0" />
                      </div>
                      <div className="text-[11px] text-muted-foreground flex items-center gap-1.5 flex-wrap">
                        <span>
                          {formatDateBR(rp.data_plantio)} → {formatDateBR(rp.data_colheita_prevista)}
                        </span>
                        {rp.area_planejada_ha ? (
                          <span className="font-semibold text-foreground">
                            · {Number(rp.area_planejada_ha).toLocaleString("pt-BR", { minimumFractionDigits: 2 })} ha
                          </span>
                        ) : null}
                      </div>
                    </div>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-7 px-2 text-xs shrink-0 gap-1 cursor-pointer"
                      onClick={() => onEdit(rp)}
                      title="Editar esta variedade"
                    >
                      <Edit className="size-3" />
                      Editar
                    </Button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Parceiro Vinculado */}
          {plan.parceiro_nome && (
            <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-muted/60 border border-border/80 text-xs shadow-2xs">
              {plan.parceiro_logo ? (
                <img
                  src={plan.parceiro_logo}
                  alt={plan.parceiro_nome}
                  className="size-5 rounded object-contain bg-background p-0.5 border shrink-0"
                />
              ) : (
                <span
                  className="size-3 rounded-full border border-black/20 shrink-0"
                  style={{ backgroundColor: plan.parceiro_cor || "#3B82F6" }}
                />
              )}
              <span className="text-muted-foreground">Parceiro Agrícola:</span>
              <span className="font-bold text-foreground">{plan.parceiro_nome}</span>
              {plan.parceiro_cor && (
                <span
                  className="ml-auto font-mono text-[10px] font-semibold px-1.5 py-0.5 rounded border uppercase"
                  style={{
                    backgroundColor: `${plan.parceiro_cor}15`,
                    borderColor: `${plan.parceiro_cor}40`,
                    color: plan.parceiro_cor,
                  }}
                >
                  {plan.parceiro_cor}
                </span>
              )}
            </div>
          )}

          {/* Grid de Métricas Principais (3 cards: Área Planejada, Plantio, Colheita) */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div className="rounded-xl border border-border bg-card p-3 shadow-sm">
              <span className="text-[10px] font-medium text-muted-foreground uppercase tracking-wider">
                {hasMultipleVarieties ? "Área Planejada (Total)" : "Área Planejada"}
              </span>
              <p className="mt-1 text-lg font-bold text-foreground">
                {consolidatedAreaHa.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
                <span className="text-xs font-normal text-muted-foreground ml-1">ha</span>
              </p>
              {plan.talhao_fisico_area_ha != null && Number(plan.talhao_fisico_area_ha) > 0 && (
                <p className="text-[11px] text-muted-foreground mt-0.5">
                  Total{plan.talhao_fisico_codigo ? ` (${plan.talhao_fisico_codigo})` : ""}:{" "}
                  <span className="font-semibold text-foreground">
                    {Number(plan.talhao_fisico_area_ha).toLocaleString("pt-BR", { minimumFractionDigits: 2 })} ha
                  </span>
                </p>
              )}
            </div>

            <div className="rounded-xl border border-border bg-card p-3 shadow-sm">
              <span className="text-[10px] font-medium text-muted-foreground uppercase tracking-wider">
                Plantio (Prev. · Real)
              </span>
              <p className="mt-1 text-xs font-semibold text-foreground flex items-center gap-1">
                <Calendar className="size-3.5 text-primary shrink-0" />
                <span>Prev: {formatDateBR(plan.data_plantio)}</span>
              </p>
              <p className="text-[11px] text-muted-foreground mt-0.5">
                Real: {plan.data_plantio_real ? (
                  <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                    {formatDateBR(plan.data_plantio_real)}
                  </span>
                ) : "Não realizado"}
              </p>
            </div>

            <div className="rounded-xl border border-border bg-card p-3 shadow-sm">
              <span className="text-[10px] font-medium text-muted-foreground uppercase tracking-wider">
                Colheita (Prev. · Real)
              </span>
              <p className="mt-1 text-xs font-semibold text-foreground flex items-center gap-1">
                <Calendar className="size-3.5 text-amber-500 shrink-0" />
                <span>Prev: {formatDateBR(plan.data_colheita_prevista)}</span>
              </p>
              <p className="text-[11px] text-muted-foreground mt-0.5">
                Real: {plan.data_colheita_real ? (
                  <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                    {formatDateBR(plan.data_colheita_real)}
                  </span>
                ) : "Não realizada"}
              </p>
            </div>
          </div>

          {/* Barra de Progresso do Ciclo Agrícola */}
          <div className="rounded-xl border border-border bg-card p-3.5 space-y-2">
            <div className="flex items-center justify-between text-xs font-semibold">
              <span className="text-foreground">Evolução do Ciclo Vegetativo</span>
              <span style={{ color: cropColor }}>{cyclePercent}% decorrido</span>
            </div>
            <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-500"
                style={{ width: `${cyclePercent}%`, backgroundColor: cropColor }}
              />
            </div>
            <div className="flex items-center justify-between text-[11px] text-muted-foreground">
              <span>Plantio: {formatDateBR(plan.data_plantio)}</span>
              <span>{daysPassed} de {totalDays} dias</span>
              <span>Colheita: {formatDateBR(plan.data_colheita_prevista)}</span>
            </div>
          </div>

          {/* Observações Agronômicas */}
          {plan.observacoes && (
            <div className="rounded-xl border border-border bg-card p-3.5 space-y-1.5">
              <h4 className="text-xs font-bold text-foreground uppercase tracking-wider flex items-center gap-1.5">
                <FileText className="size-3.5 text-muted-foreground" />
                Observações & Prescrições
              </h4>
              <p className="text-xs text-muted-foreground whitespace-pre-wrap leading-relaxed">
                {plan.observacoes}
              </p>
            </div>
          )}
        </div>

        <DialogFooter className="shrink-0 border-t border-border px-5 py-3 bg-muted/20">
          <div className="flex items-center justify-between w-full gap-2">
            <Button
              variant="outline"
              size="sm"
              className="text-xs gap-1.5 cursor-pointer"
              onClick={() => setHistoryOpen(true)}
              title="Ver linha do tempo de alterações deste planejamento"
            >
              <History className="size-3.5 text-primary" />
              Histórico
            </Button>

            <div className="flex items-center gap-2">
              {!hasMultipleVarieties && onDelete && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="text-xs gap-1 text-destructive hover:bg-destructive/10 hover:text-destructive cursor-pointer"
                  onClick={() => {
                    onClose();
                    onDelete(plan);
                  }}
                  title="Excluir Planejamento"
                >
                  <Trash2 className="size-3.5" />
                  Excluir
                </Button>
              )}
              {!hasMultipleVarieties && (
                <Button
                  variant="outline"
                  size="sm"
                  className="text-xs gap-1 cursor-pointer"
                  onClick={() => {
                    onClose();
                    onEdit(plan);
                  }}
                >
                  <Edit className="size-3.5" />
                  Editar
                </Button>
              )}
              <Button variant="default" size="sm" onClick={onClose} className="cursor-pointer">
                Fechar
              </Button>
            </div>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>

    <PlanHistoryModal
      plan={plan}
      isOpen={historyOpen}
      onClose={() => setHistoryOpen(false)}
    />
    </>
  );
}
