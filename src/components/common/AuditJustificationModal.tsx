import { useEffect, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { ArrowRight, MessageSquareWarning, ShieldAlert } from "lucide-react";
import {
  subscribeJustificationRequests,
  type PendingJustificationRequest,
} from "@/lib/audit-justification-bus";

function formatFieldVal(val: any): string {
  if (val === null || val === undefined || val === "") return "Vazio";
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

export function AuditJustificationModal() {
  const [pending, setPending] = useState<PendingJustificationRequest | null>(null);
  const [justification, setJustification] = useState("");
  const [validationError, setValidationError] = useState<string | null>(null);

  useEffect(() => {
    return subscribeJustificationRequests((req) => {
      setPending(req);
      setJustification("");
      setValidationError(null);
    });
  }, []);

  if (!pending) return null;

  const { payload, resolve } = pending;
  const campos = Array.isArray(payload.campos_exigidos) ? payload.campos_exigidos : [];

  const handleCancel = () => {
    resolve(null);
  };

  const handleConfirm = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = justification.trim();
    if (clean.length < 3) {
      setValidationError("Informe uma justificativa com pelo menos 3 caracteres.");
      return;
    }
    resolve(clean);
  };

  return (
    <Dialog
      open={Boolean(pending)}
      onOpenChange={(open) => {
        if (!open) handleCancel();
      }}
    >
      <DialogContent className="sm:max-w-lg max-w-lg max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base">
            <span className="grid size-8 place-items-center rounded-lg bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30 shrink-0">
              <MessageSquareWarning className="size-4" />
            </span>
            <span>Justificativa Obrigatória da Alteração</span>
          </DialogTitle>
          <DialogDescription className="text-xs leading-relaxed">
            Você alterou{" "}
            <strong className="text-foreground">
              {campos.length === 1 ? "1 campo monitorado" : `${campos.length} campos monitorados`}
            </strong>
            {payload.tabela_display ? (
              <>
                {" "}
                em <strong className="text-foreground">{payload.tabela_display}</strong>
              </>
            ) : null}
            . Informe o motivo abaixo para confirmar e registrar esta alteração no histórico.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleConfirm} className="space-y-4 py-1">
          {campos.length > 0 && (
            <div className="rounded-lg border border-amber-500/30 bg-amber-500/5 p-3 space-y-2">
              <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-amber-800 dark:text-amber-300">
                <ShieldAlert className="size-3.5 shrink-0" />
                <span>Campos alterados que exigem justificativa</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {campos.map((c, idx) => {
                  const deText = formatFieldVal(c.de);
                  const paraText = formatFieldVal(c.para);
                  return (
                    <Badge
                      key={`${c.campo}-${idx}`}
                      variant="outline"
                      className="text-[11px] font-normal bg-background border-border/80 py-1 px-2 gap-1.5 max-w-full"
                    >
                      <span className="font-semibold text-foreground">
                        {c.rotulo || c.campo}:
                      </span>
                      <span className="line-through text-rose-600/80 dark:text-rose-400/80 truncate max-w-[110px]" title={deText}>
                        {deText}
                      </span>
                      <ArrowRight className="size-2.5 text-muted-foreground shrink-0" />
                      <span className="font-semibold text-emerald-700 dark:text-emerald-400 truncate max-w-[110px]" title={paraText}>
                        {paraText}
                      </span>
                    </Badge>
                  );
                })}
              </div>
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="audit-justification-input" className="text-xs font-semibold">
              Motivo / Justificativa da Alteração <span className="text-destructive">*</span>
            </Label>
            <Textarea
              id="audit-justification-input"
              placeholder="Descreva o motivo técnico ou operacional desta alteração..."
              value={justification}
              onChange={(e) => {
                setJustification(e.target.value);
                if (validationError) setValidationError(null);
              }}
              rows={3}
              autoFocus
              required
              className="text-xs resize-none"
            />
            {validationError && (
              <p className="text-[11px] font-medium text-destructive">{validationError}</p>
            )}
          </div>

          <DialogFooter className="gap-2 pt-1">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleCancel}
              className="cursor-pointer text-xs"
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              size="sm"
              className="cursor-pointer text-xs font-semibold"
            >
              Confirmar e Salvar
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
