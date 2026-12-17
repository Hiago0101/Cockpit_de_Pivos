import React, { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { SearchableFilterSelect } from "@/components/common/SearchableFilterSelect";
import {
  api,
  type IntegracaoMergeAnalysisResponse,
  type IntegracaoMergeApplyOperation,
  type IntegracaoMergeFieldOption,
  type IntegracaoMergeItem,
  type IntegracaoMergeLocalRecord,
  type IntegracaoRegraAplicadaPreview,
  type IntegracaoRegraAutomatica,
} from "@/services/api";
import { toast } from "sonner";
import {
  Search,
  RefreshCw,
  Loader2,
  GitMerge,
  PlusCircle,
  Ban,
  CheckCircle2,
  AlertTriangle,
  Link2,
  Lock,
  ChevronDown,
  ChevronUp,
  ArrowRight,
  Sparkles,
  Zap,
  Filter,
  X,
  Check,
} from "lucide-react";

interface SyncMergePanelProps {
  entidade: string;
  titulo: string;
  onClose: () => void;
  onSuccess?: () => void;
  queryParams?: Record<string, string>;
  autoFetch?: boolean;
  fetchTrigger?: number;
  validateQueryParams?: () => boolean;
}

interface ItemDecision {
  acao: "INCLUIR" | "MERGE" | "DESCARTAR";
  registroLocalId: string | null;
  vincularIdExterno: boolean;
  camposEscolhidosApi: string[];
}

const STATUS_LABELS: Record<string, string> = {
  RASCUNHO: "Rascunho",
  PLANEJADO: "Planejado",
  FINALIZADO: "Plantado",
  COLHIDO: "Colhido",
  CANCELADO: "Cancelado",
};

const TIPO_OPERACAO_LABELS: Record<string, string> = {
  MANUAL: "Manual",
  MECANIZADO: "Mecanizado",
  SEMI_MECANIZADA: "Semi-mecanizada",
};

function normCompareVal(val: string | undefined | null): string {
  return (val || "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toUpperCase();
}

function formatDisplayVal(campo: string, val: string | undefined | null): string {
  const clean = (val || "").trim();
  if (!clean) return "—";
  if (campo === "status" && STATUS_LABELS[clean]) {
    return STATUS_LABELS[clean]!;
  }
  if (campo === "tipo" && TIPO_OPERACAO_LABELS[clean]) {
    return TIPO_OPERACAO_LABELS[clean]!;
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(clean)) {
    const [y, m, d] = clean.split("-");
    return `${d}/${m}/${y}`;
  }
  if (campo === "area_ha" || campo === "area_planejada_ha") {
    return `${clean} ha`;
  }
  if (campo === "dias_ciclo") {
    return `${clean} dias`;
  }
  return clean;
}

const REGRA_OP_LABELS: Record<string, string> = {
  PREENCHIDO: "está preenchido",
  VAZIO: "está vazio",
  IGUAL: "=",
  DIFERENTE: "≠",
  MENOR: "<",
  MENOR_IGUAL: "≤",
  MAIOR: ">",
  MAIOR_IGUAL: "≥",
  CONTEM: "contém",
};

function getTodayIsoLocal(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function normalizeDateIso(val: string | undefined | null): string {
  const s = (val || "").trim();
  if (!s) return "";
  const clean = s.slice(0, 10).replace(/\//g, "-");
  if (/^\d{4}-\d{2}-\d{2}$/.test(clean)) return clean;
  const parts = clean.split("-");
  if (parts.length === 3 && parts[2]?.length === 4) {
    return `${parts[2]}-${parts[1].padStart(2, "0")}-${parts[0].padStart(2, "0")}`;
  }
  return clean;
}

function evaluateAutomaticRulesPreview(
  regras: IntegracaoRegraAutomatica[] | undefined,
  catalogo: IntegracaoMergeFieldOption[] | undefined,
  valoresContexto: Record<string, string>,
  contexto: "MERGE" | "INCLUSAO"
): Record<string, IntegracaoRegraAplicadaPreview> {
  if (!regras || regras.length === 0) return {};
  const metaByCampo = new Map((catalogo || []).map((c) => [c.campo, c]));
  const hoje = getTodayIsoLocal();
  const work: Record<string, string> = { ...valoresContexto };
  const aplicadas: Record<string, IntegracaoRegraAplicadaPreview> = {};
  const resolved = new Set<string>();

  for (const regra of regras) {
    if (!regra || !regra.ativa) continue;
    if (regra.aplicar_em !== "AMBOS" && regra.aplicar_em !== contexto) continue;
    const dest = (regra.campo_destino || "").trim();
    if (!dest || resolved.has(dest)) continue;
    const conds = regra.condicoes || [];
    if (conds.length === 0) continue;

    const allOk = conds.every((cond) => {
      const leftStr = (work[cond.campo] || "").trim();
      if (cond.operador === "PREENCHIDO") return Boolean(leftStr);
      if (cond.operador === "VAZIO") return !leftStr;

      const rightStr =
        cond.valor_tipo === "HOJE"
          ? hoje
          : cond.valor_tipo === "CAMPO"
            ? (work[cond.valor] || "").trim()
            : (cond.valor || "").trim();

      const tipo = metaByCampo.get(cond.campo)?.tipo || "text";
      if (["MENOR", "MENOR_IGUAL", "MAIOR", "MAIOR_IGUAL"].includes(cond.operador)) {
        if (!leftStr || !rightStr) return false;
        if (tipo === "date") {
          const l = normalizeDateIso(leftStr);
          const r = normalizeDateIso(rightStr);
          if (!l || !r) return false;
          if (cond.operador === "MENOR") return l < r;
          if (cond.operador === "MENOR_IGUAL") return l <= r;
          if (cond.operador === "MAIOR") return l > r;
          return l >= r;
        }
        if (tipo === "number") {
          const l = Number(leftStr.replace(",", "."));
          const r = Number(rightStr.replace(",", "."));
          if (Number.isNaN(l) || Number.isNaN(r)) return false;
          if (cond.operador === "MENOR") return l < r;
          if (cond.operador === "MENOR_IGUAL") return l <= r;
          if (cond.operador === "MAIOR") return l > r;
          return l >= r;
        }
        const l = normCompareVal(leftStr);
        const r = normCompareVal(rightStr);
        if (cond.operador === "MENOR") return l < r;
        if (cond.operador === "MENOR_IGUAL") return l <= r;
        if (cond.operador === "MAIOR") return l > r;
        return l >= r;
      }

      if (cond.operador === "CONTEM") {
        const l = normCompareVal(leftStr);
        const r = normCompareVal(rightStr);
        return Boolean(r) && l.includes(r);
      }

      if (cond.operador === "IGUAL" || cond.operador === "DIFERENTE") {
        let eq = false;
        if (tipo === "date") {
          eq = normalizeDateIso(leftStr) === normalizeDateIso(rightStr);
        } else if (tipo === "number") {
          const l = leftStr ? Number(leftStr.replace(",", ".")) : NaN;
          const r = rightStr ? Number(rightStr.replace(",", ".")) : NaN;
          eq = Number.isNaN(l) && Number.isNaN(r) ? true : l === r;
        } else {
          eq = normCompareVal(leftStr) === normCompareVal(rightStr);
        }
        return cond.operador === "IGUAL" ? eq : !eq;
      }
      return false;
    });

    if (allOk) {
      const valDest = (regra.valor_destino || "").trim();
      work[dest] = valDest;
      resolved.add(dest);
      const condSummary = conds
        .map((c) => {
          const rot = metaByCampo.get(c.campo)?.rotulo || c.campo;
          const op = REGRA_OP_LABELS[c.operador] || c.operador;
          if (c.operador === "PREENCHIDO" || c.operador === "VAZIO") return `${rot} ${op}`;
          const vLabel =
            c.valor_tipo === "HOJE"
              ? "HOJE"
              : c.valor_tipo === "CAMPO"
                ? metaByCampo.get(c.valor)?.rotulo || c.valor
                : c.campo === "status" && STATUS_LABELS[c.valor]
                  ? STATUS_LABELS[c.valor]
                  : c.valor;
          return `${rot} ${op} ${vLabel}`;
        })
        .join(" E ");
      const destRot = metaByCampo.get(dest)?.rotulo || dest;
      const destValLabel = dest === "status" && STATUS_LABELS[valDest] ? STATUS_LABELS[valDest] : valDest;
      aplicadas[dest] = {
        regra_id: regra.id,
        regra_nome: regra.nome || "",
        valor: valDest,
        resumo: `SE ${condSummary} → ${destRot} = ${destValLabel}`,
      };
    }
  }
  return aplicadas;
}

function computeDivergentAllowedFields(
  item: IntegracaoMergeItem,
  local: IntegracaoMergeLocalRecord | undefined,
  allowedFields: Set<string>,
  regras?: IntegracaoRegraAutomatica[],
  catalogo?: IntegracaoMergeFieldOption[]
): string[] {
  if (!local) return [];
  const divergent = new Set<string>();
  const ctx: Record<string, string> = { ...(local.valores || {}) };

  for (const campo of allowedFields) {
    const apiVal = (item.valores_api?.[campo] || "").trim();
    if (!apiVal) continue;
    ctx[campo] = apiVal;
    const locVal = (local.valores?.[campo] || "").trim();
    if (normCompareVal(apiVal) !== normCompareVal(locVal)) {
      divergent.add(campo);
    }
  }

  const ruleHits = evaluateAutomaticRulesPreview(regras, catalogo, ctx, "MERGE");
  for (const [campoDest, hit] of Object.entries(ruleHits)) {
    const locVal = (local.valores?.[campoDest] || "").trim();
    if (normCompareVal(hit.valor) !== normCompareVal(locVal)) {
      divergent.add(campoDest);
    } else {
      divergent.delete(campoDest);
    }
  }

  return Array.from(divergent);
}

function computeAllDivergentFields(
  item: IntegracaoMergeItem,
  local: IntegracaoMergeLocalRecord | undefined,
  allFields: string[],
  ruleOverrides?: Record<string, IntegracaoRegraAplicadaPreview>
): string[] {
  if (!local) return [];
  const divergent: string[] = [];
  for (const campo of allFields) {
    const apiVal = (ruleOverrides?.[campo]?.valor ?? item.valores_api?.[campo] ?? "").trim();
    const locVal = (local.valores?.[campo] || "").trim();
    if (!apiVal && !locVal) continue;
    if (normCompareVal(apiVal) !== normCompareVal(locVal)) {
      divergent.push(campo);
    }
  }
  return divergent;
}

export function SyncMergePanel({
  entidade,
  titulo,
  onClose,
  onSuccess,
  queryParams,
  autoFetch = true,
  fetchTrigger = 0,
  validateQueryParams,
}: SyncMergePanelProps) {
  const [queryInput, setQueryInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [applying, setApplying] = useState(false);
  const [applyingItemKey, setApplyingItemKey] = useState<string | null>(null);
  const [confirmedItemKeys, setConfirmedItemKeys] = useState<Set<string>>(new Set());
  const [analysis, setAnalysis] = useState<IntegracaoMergeAnalysisResponse | null>(null);
  const [filterType, setFilterType] = useState<
    "PENDENTES" | "NOVOS" | "ALTERADOS" | "SUGERIDO" | "IGUAIS" | "TODOS"
  >("PENDENTES");
  const [selectedFieldFilter, setSelectedFieldFilter] = useState<string | null>(null);
  const [decisionsByKey, setDecisionsByKey] = useState<Record<string, ItemDecision>>({});
  const [expandedKeys, setExpandedKeys] = useState<Set<string>>(new Set());

  const runAnalysis = async (filtroTexto: string) => {
    if (validateQueryParams && !validateQueryParams()) {
      return;
    }
    setLoading(true);
    try {
      const res = await api.analisarMergeIntegracao(
        entidade,
        filtroTexto.trim(),
        300,
        queryParams
      );
      setAnalysis(res);

      const localMap = new Map(res.registros_locais.map((r) => [r.id, r]));
      const allowedSet = new Set(res.config_merge?.campos_alteracao_permitidos || []);
      const regras = res.config_merge?.regras_automaticas || [];
      const catalogo = res.catalogo_campos_alteracao || [];
      const initDecisions: Record<string, ItemDecision> = {};
      const autoExpand = new Set<string>();

      for (const item of res.itens) {
        const local = item.registro_sugerido_id ? localMap.get(item.registro_sugerido_id) : undefined;
        const divAllowed = computeDivergentAllowedFields(item, local, allowedSet, regras, catalogo);
        const isIdMigration = Boolean(
          item.match_por_id_anterior &&
            item.id_externo &&
            local &&
            local.id_externo &&
            local.id_externo !== item.id_externo
        );
        const needsLink = Boolean(
          item.id_externo && local && (!local.id_externo || isIdMigration)
        );

        if (item.tipo_match === "EXATO" && local) {
          if (divAllowed.length > 0 || needsLink) {
            initDecisions[item.item_key] = {
              acao: "MERGE",
              registroLocalId: local.id,
              vincularIdExterno: needsLink,
              camposEscolhidosApi: divAllowed,
            };
            if (autoExpand.size < 2) autoExpand.add(item.item_key);
          } else {
            initDecisions[item.item_key] = {
              acao: "DESCARTAR",
              registroLocalId: local.id,
              vincularIdExterno: false,
              camposEscolhidosApi: [],
            };
          }
        } else if (item.tipo_match === "SUGERIDO" && local) {
          initDecisions[item.item_key] = {
            acao: "MERGE",
            registroLocalId: local.id,
            vincularIdExterno: needsLink,
            camposEscolhidosApi: divAllowed,
          };
          if (autoExpand.size < 3) autoExpand.add(item.item_key);
        } else {
          initDecisions[item.item_key] = {
            acao: "INCLUIR",
            registroLocalId: null,
            vincularIdExterno: Boolean(item.id_externo),
            camposEscolhidosApi: [],
          };
        }
      }

      setDecisionsByKey(initDecisions);
      setExpandedKeys(autoExpand);
      setSelectedFieldFilter(null);
      setConfirmedItemKeys(new Set());
    } catch (err: any) {
      toast.error(err?.message || `Erro ao analisar conciliação de ${titulo}.`);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (autoFetch) {
      runAnalysis("");
    } else {
      setAnalysis(null);
      setDecisionsByKey({});
    }
  }, [entidade, autoFetch]);

  useEffect(() => {
    if (fetchTrigger > 0) {
      runAnalysis(queryInput);
    }
  }, [fetchTrigger]);

  const localById = useMemo(
    () => new Map((analysis?.registros_locais || []).map((r) => [r.id, r])),
    [analysis?.registros_locais]
  );

  const allowedFieldsSet = useMemo(
    () => new Set(analysis?.config_merge?.campos_alteracao_permitidos || []),
    [analysis?.config_merge?.campos_alteracao_permitidos]
  );

  const allCatalogFieldCodes = useMemo(
    () => (analysis?.catalogo_campos_alteracao || []).map((c) => c.campo),
    [analysis?.catalogo_campos_alteracao]
  );

  const catalogLabelByCampo = useMemo(
    () => new Map((analysis?.catalogo_campos_alteracao || []).map((c) => [c.campo, c.rotulo])),
    [analysis?.catalogo_campos_alteracao]
  );

  // Classificação e resumo de alterações por item (usado nos filtros, contadores e badges)
  const itemMetaByKey = useMemo(() => {
    const map = new Map<
      string,
      {
        linkedLocal: IntegracaoMergeLocalRecord | undefined;
        liveRuleHits: Record<string, IntegracaoRegraAplicadaPreview>;
        changedRuleHits: Record<string, IntegracaoRegraAplicadaPreview>;
        allowedChanges: {
          campo: string;
          rotulo: string;
          de: string;
          para: string;
          isRule: boolean;
        }[];
        allDivFields: string[];
        needsIdLink: boolean;
        isNew: boolean;
        isSuggested: boolean;
        hasAllowedChanges: boolean;
        isUnchanged: boolean;
        isPending: boolean;
        isManualLink: boolean;
      }
    >();

    const regrasAtivas = analysis?.config_merge?.regras_automaticas || [];
    const catalogo = analysis?.catalogo_campos_alteracao || [];

    for (const item of analysis?.itens || []) {
      const dec = decisionsByKey[item.item_key] || {
        acao: "DESCARTAR" as const,
        registroLocalId: item.registro_sugerido_id,
        vincularIdExterno: false,
        camposEscolhidosApi: [],
      };
      const linkedLocal = dec.registroLocalId ? localById.get(dec.registroLocalId) : undefined;

      const liveRuleHits: Record<string, IntegracaoRegraAplicadaPreview> = (() => {
        if (linkedLocal && dec.acao !== "INCLUIR") {
          const ctxVals: Record<string, string> = { ...(linkedLocal.valores || {}) };
          for (const campo of allowedFieldsSet) {
            const v = (item.valores_api?.[campo] || "").trim();
            if (v && (dec.acao !== "MERGE" || dec.camposEscolhidosApi.includes(campo))) {
              ctxVals[campo] = v;
            }
          }
          return evaluateAutomaticRulesPreview(regrasAtivas, catalogo, ctxVals, "MERGE");
        }
        if (dec.acao === "INCLUIR" || !linkedLocal) {
          return evaluateAutomaticRulesPreview(
            regrasAtivas,
            catalogo,
            item.valores_api || {},
            "INCLUSAO"
          );
        }
        return {};
      })();

      const allowedChanges: {
        campo: string;
        rotulo: string;
        de: string;
        para: string;
        isRule: boolean;
      }[] = [];

      if (linkedLocal) {
        for (const cDef of catalogo) {
          const ruleHit = liveRuleHits[cDef.campo];
          const isAllowed = allowedFieldsSet.has(cDef.campo) || Boolean(ruleHit);
          if (!isAllowed) continue;
          const locVal = (linkedLocal.valores?.[cDef.campo] || "").trim();
          const apiVal = (ruleHit ? ruleHit.valor : item.valores_api?.[cDef.campo] || "").trim();
          if (!apiVal) continue;
          if (normCompareVal(apiVal) !== normCompareVal(locVal)) {
            allowedChanges.push({
              campo: cDef.campo,
              rotulo: cDef.rotulo,
              de: formatDisplayVal(cDef.campo, locVal),
              para: formatDisplayVal(cDef.campo, apiVal),
              isRule: Boolean(ruleHit),
            });
          }
        }
      }

      const allDivFields = computeAllDivergentFields(
        item,
        linkedLocal,
        allCatalogFieldCodes,
        liveRuleHits
      );
      const isIdReplacement = Boolean(
        item.id_externo &&
          linkedLocal &&
          linkedLocal.id_externo &&
          linkedLocal.id_externo !== item.id_externo &&
          (item.match_por_id_anterior || dec.vincularIdExterno)
      );
      const needsIdLink = Boolean(
        item.id_externo && linkedLocal && (!linkedLocal.id_externo || isIdReplacement)
      );
      const isConfirmed = confirmedItemKeys.has(item.item_key);
      const isNew = !isConfirmed && item.tipo_match === "SEM_MATCH" && !linkedLocal;
      const isSuggested = !isConfirmed && item.tipo_match === "SUGERIDO";
      const hasAllowedChanges = !isConfirmed && allowedChanges.length > 0;
      const isUnchanged =
        !isConfirmed && item.tipo_match === "EXATO" && !hasAllowedChanges && !needsIdLink;
      const isPending = !isConfirmed && (isNew || isSuggested || hasAllowedChanges || needsIdLink);
      const isManualLink = Boolean(
        dec.registroLocalId && dec.registroLocalId !== item.registro_sugerido_id
      );

      const changedRuleHits: Record<string, IntegracaoRegraAplicadaPreview> = {};
      for (const [campo, hit] of Object.entries(liveRuleHits)) {
        if (!linkedLocal || dec.acao === "INCLUIR") {
          changedRuleHits[campo] = hit;
        } else {
          const locVal = (linkedLocal.valores?.[campo] || "").trim();
          if (normCompareVal(hit.valor) !== normCompareVal(locVal)) {
            changedRuleHits[campo] = hit;
          }
        }
      }

      map.set(item.item_key, {
        linkedLocal,
        liveRuleHits,
        changedRuleHits,
        allowedChanges,
        allDivFields,
        needsIdLink,
        isIdReplacement,
        isNew,
        isSuggested,
        hasAllowedChanges,
        isUnchanged,
        isPending,
        isManualLink,
      });
    }
    return map;
  }, [
    analysis?.itens,
    analysis?.config_merge?.regras_automaticas,
    analysis?.catalogo_campos_alteracao,
    decisionsByKey,
    localById,
    allowedFieldsSet,
    allCatalogFieldCodes,
    confirmedItemKeys,
  ]);

  // Indicador agregado de quais campos serão alterados + quantidade de registros por campo
  const changedFieldsSummary = useMemo(() => {
    const byCampo = new Map<
      string,
      { campo: string; rotulo: string; total: number; viaRegra: number }
    >();
    let totalVincularId = 0;
    let totalTrocarId = 0;

    for (const item of analysis?.itens || []) {
      if (confirmedItemKeys.has(item.item_key)) continue;
      const meta = itemMetaByKey.get(item.item_key);
      if (!meta) continue;
      const dec = decisionsByKey[item.item_key];
      const isActiveMerge = dec?.acao === "MERGE";

      if (meta.needsIdLink && (!dec || (isActiveMerge && dec.vincularIdExterno))) {
        totalVincularId += 1;
        if (meta.isIdReplacement) {
          totalTrocarId += 1;
        }
      }

      for (const ch of meta.allowedChanges) {
        // Conta registros onde o campo tem alteração pendente (e não foi descartado explicitamente)
        if (dec && dec.acao === "DESCARTAR") continue;
        if (dec && isActiveMerge && !dec.camposEscolhidosApi.includes(ch.campo)) continue;
        const curr = byCampo.get(ch.campo);
        if (curr) {
          curr.total += 1;
          if (ch.isRule) curr.viaRegra += 1;
        } else {
          byCampo.set(ch.campo, {
            campo: ch.campo,
            rotulo: ch.rotulo,
            total: 1,
            viaRegra: ch.isRule ? 1 : 0,
          });
        }
      }
    }

    const list = Array.from(byCampo.values()).sort(
      (a, b) => b.total - a.total || a.rotulo.localeCompare(b.rotulo, "pt-BR")
    );
    if (totalVincularId > 0) {
      const idChipLabel =
        totalTrocarId === totalVincularId
          ? "Troca de ID Externo"
          : totalTrocarId > 0
            ? "Vínculo / Troca de ID Externo"
            : "Vínculo de ID Externo";
      list.push({
        campo: "__vincular_id__",
        rotulo: idChipLabel,
        total: totalVincularId,
        viaRegra: 0,
      });
    }
    return list;
  }, [analysis?.itens, itemMetaByKey, decisionsByKey, confirmedItemKeys]);

  const visibleItems = useMemo(() => {
    const items = analysis?.itens || [];
    const q = queryInput.trim().toLowerCase();

    return items.filter((item) => {
      const meta = itemMetaByKey.get(item.item_key);
      if (q) {
        const linked = meta?.linkedLocal;
        const haystack = [
          item.rotulo,
          item.subtitulo,
          item.id_externo,
          item.id_externo_anterior || "",
          ...Object.values(item.valores_api || {}),
          linked?.rotulo || "",
          linked?.subtitulo || "",
          linked?.id_externo || "",
          ...(meta?.allowedChanges || []).map((c) => `${c.rotulo} ${c.de} ${c.para}`),
        ]
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }

      if (selectedFieldFilter) {
        if (selectedFieldFilter === "__vincular_id__") {
          if (!meta?.needsIdLink) return false;
        } else if (!meta?.allowedChanges.some((c) => c.campo === selectedFieldFilter)) {
          return false;
        }
      }

      if (filterType === "PENDENTES") return Boolean(meta?.isPending);
      if (filterType === "NOVOS") return Boolean(meta?.isNew);
      if (filterType === "ALTERADOS") return Boolean(meta?.hasAllowedChanges);
      if (filterType === "SUGERIDO") return Boolean(meta?.isSuggested);
      if (filterType === "IGUAIS") return Boolean(meta?.isUnchanged);
      return true;
    });
  }, [analysis?.itens, queryInput, filterType, selectedFieldFilter, itemMetaByKey]);

  const updateDecision = (itemKey: string, patch: Partial<ItemDecision>) => {
    setDecisionsByKey((prev) => {
      const current = prev[itemKey] || {
        acao: "DESCARTAR" as const,
        registroLocalId: null,
        vincularIdExterno: false,
        camposEscolhidosApi: [],
      };
      return {
        ...prev,
        [itemKey]: { ...current, ...patch },
      };
    });
  };

  const handleSelectLocalRecord = (item: IntegracaoMergeItem, newLocalId: string) => {
    const local = localById.get(newLocalId);
    const divAllowed = computeDivergentAllowedFields(
      item,
      local,
      allowedFieldsSet,
      analysis?.config_merge?.regras_automaticas,
      analysis?.catalogo_campos_alteracao
    );
    updateDecision(item.item_key, {
      acao: "MERGE",
      registroLocalId: newLocalId || null,
      vincularIdExterno: Boolean(
        item.id_externo &&
          local &&
          (!local.id_externo || (item.match_por_id_anterior && local.id_externo !== item.id_externo))
      ),
      camposEscolhidosApi: divAllowed,
    });
    setExpandedKeys((prev) => new Set(prev).add(item.item_key));
  };

  const handleToggleFieldChoice = (itemKey: string, campo: string, useApi: boolean) => {
    setDecisionsByKey((prev) => {
      const current = prev[itemKey];
      if (!current) return prev;
      const nextCampos = useApi
        ? Array.from(new Set([...current.camposEscolhidosApi, campo]))
        : current.camposEscolhidosApi.filter((c) => c !== campo);
      return {
        ...prev,
        [itemKey]: { ...current, camposEscolhidosApi: nextCampos },
      };
    });
  };

  const toggleExpand = (itemKey: string) => {
    setExpandedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(itemKey)) next.delete(itemKey);
      else next.add(itemKey);
      return next;
    });
  };

  // Resumo em tempo real das decisões
  const summary = useMemo(() => {
    let incluir = 0;
    let merge = 0;
    let mergeCampos = 0;
    let descartar = 0;
    let mergeSemVinculo = 0;

    for (const item of analysis?.itens || []) {
      if (confirmedItemKeys.has(item.item_key)) continue;
      const dec = decisionsByKey[item.item_key];
      if (!dec || dec.acao === "DESCARTAR") {
        descartar += 1;
      } else if (dec.acao === "INCLUIR") {
        incluir += 1;
      } else if (dec.acao === "MERGE") {
        if (!dec.registroLocalId) {
          mergeSemVinculo += 1;
        } else {
          const local = localById.get(dec.registroLocalId);
          const willLinkId = Boolean(dec.vincularIdExterno && item.id_externo && local?.id_externo !== item.id_externo);
          if (dec.camposEscolhidosApi.length > 0 || willLinkId) {
            merge += 1;
            mergeCampos += dec.camposEscolhidosApi.length;
          } else {
            descartar += 1;
          }
        }
      }
    }
    return { incluir, merge, mergeCampos, descartar, mergeSemVinculo };
  }, [analysis?.itens, decisionsByKey, localById, confirmedItemKeys]);

  const handleConfirmSingleItem = async (item: IntegracaoMergeItem) => {
    if (!analysis || applying || applyingItemKey) return;
    const dec = decisionsByKey[item.item_key];
    if (!dec || dec.acao === "DESCARTAR") return;

    let op: IntegracaoMergeApplyOperation;
    if (dec.acao === "INCLUIR") {
      op = {
        acao: "INCLUIR",
        item_key: item.item_key,
        rotulo: item.rotulo,
        dados_api: item.dados_api,
      };
    } else {
      if (!dec.registroLocalId) {
        toast.warning("Selecione um registro local vinculado antes de confirmar o Merge.");
        setExpandedKeys((prev) => new Set(prev).add(item.item_key));
        return;
      }
      const local = localById.get(dec.registroLocalId);
      const willLinkId = Boolean(
        dec.vincularIdExterno && item.id_externo && local?.id_externo !== item.id_externo
      );
      if (dec.camposEscolhidosApi.length === 0 && !willLinkId) {
        toast.warning("Nenhum campo selecionado para alteração neste registro.");
        return;
      }
      op = {
        acao: "MERGE",
        item_key: item.item_key,
        rotulo: item.rotulo,
        registro_local_id: dec.registroLocalId,
        vincular_id_externo: dec.vincularIdExterno,
        id_externo: item.id_externo,
        campos_selecionados: dec.camposEscolhidosApi,
        dados_api: item.dados_api,
      };
    }

    setApplyingItemKey(item.item_key);
    try {
      const res = await api.aplicarMergeIntegracao(entidade, [op]);
      const errosList = Array.isArray(res.erros) ? res.erros : [];
      if (errosList.length > 0 && res.total_incluidos === 0 && res.total_atualizados === 0) {
        const firstErr = errosList[0];
        const msg =
          typeof firstErr === "string" ? firstErr : firstErr?.erro || JSON.stringify(firstErr);
        toast.error(`Erro ao confirmar "${item.rotulo}": ${msg}`);
        return;
      }

      setConfirmedItemKeys((prev) => new Set(prev).add(item.item_key));
      setExpandedKeys((prev) => {
        const next = new Set(prev);
        next.delete(item.item_key);
        return next;
      });
      toast.success(
        dec.acao === "INCLUIR"
          ? `"${item.rotulo}" incluído com sucesso.`
          : `"${item.rotulo}" atualizado via merge com sucesso.`
      );
      if (onSuccess) onSuccess();
    } catch (err: any) {
      if (err?.message && !String(err.message).toLowerCase().includes("cancelada")) {
        toast.error(err.message);
      }
    } finally {
      setApplyingItemKey(null);
    }
  };

  const handleConfirmMerge = async () => {
    if (!analysis) return;
    if (summary.mergeSemVinculo > 0) {
      toast.warning(
        `Existem ${summary.mergeSemVinculo} item(ns) marcados como Merge sem registro local vinculado. Vincule um registro ou altere a ação para Incluir/Descartar.`
      );
      return;
    }
    if (summary.incluir === 0 && summary.merge === 0) {
      toast.warning("Nenhuma inclusão ou alteração de merge selecionada para aplicar.");
      return;
    }

    const operacoes: IntegracaoMergeApplyOperation[] = [];
    for (const item of analysis.itens) {
      if (confirmedItemKeys.has(item.item_key)) continue;
      const dec = decisionsByKey[item.item_key];
      if (!dec || dec.acao === "DESCARTAR") {
        operacoes.push({ acao: "DESCARTAR", item_key: item.item_key, rotulo: item.rotulo });
      } else if (dec.acao === "INCLUIR") {
        operacoes.push({
          acao: "INCLUIR",
          item_key: item.item_key,
          rotulo: item.rotulo,
          dados_api: item.dados_api,
        });
      } else if (dec.acao === "MERGE" && dec.registroLocalId) {
        const local = localById.get(dec.registroLocalId);
        const willLinkId = Boolean(
          dec.vincularIdExterno && item.id_externo && local?.id_externo !== item.id_externo
        );
        if (dec.camposEscolhidosApi.length === 0 && !willLinkId) {
          operacoes.push({ acao: "DESCARTAR", item_key: item.item_key, rotulo: item.rotulo });
        } else {
          operacoes.push({
            acao: "MERGE",
            item_key: item.item_key,
            rotulo: item.rotulo,
            registro_local_id: dec.registroLocalId,
            vincular_id_externo: dec.vincularIdExterno,
            id_externo: item.id_externo,
            campos_selecionados: dec.camposEscolhidosApi,
            dados_api: item.dados_api,
          });
        }
      }
    }

    setApplying(true);
    try {
      const res = await api.aplicarMergeIntegracao(entidade, operacoes);
      const errosList = Array.isArray(res.erros) ? res.erros : [];
      const parts: string[] = [];
      if (res.total_incluidos > 0) parts.push(`${res.total_incluidos} incluído(s)`);
      if (res.total_atualizados > 0) parts.push(`${res.total_atualizados} atualizado(s) via merge`);
      if (res.total_vinculados_id_externo > 0)
        parts.push(`${res.total_vinculados_id_externo} ID(s) externo(s) vinculado(s)`);
      if (res.total_descartados > 0) parts.push(`${res.total_descartados} descartado(s)`);

      if (errosList.length > 0 && res.total_incluidos === 0 && res.total_atualizados === 0) {
        const firstErr = errosList[0];
        const msg = typeof firstErr === "string" ? firstErr : firstErr?.erro || JSON.stringify(firstErr);
        toast.error(`Falha na conciliação (${errosList.length} erro(s)): ${msg}`);
      } else if (errosList.length > 0) {
        toast.warning(`Conciliação parcial: ${parts.join(", ")} · ${errosList.length} erro(s).`);
        onClose();
        if (onSuccess) onSuccess();
      } else {
        toast.success(`Conciliação concluída: ${parts.join(", ") || "nenhuma alteração aplicada"}.`);
        onClose();
        if (onSuccess) onSuccess();
      }
    } catch (err: any) {
      if (err?.message && !String(err.message).toLowerCase().includes("cancelada")) {
        toast.error(err.message);
      }
    } finally {
      setApplying(false);
    }
  };

  // Opções de busca para vínculo manual de um item (prioriza candidatos sugeridos no topo)
  const buildLocalRecordOptions = (item: IntegracaoMergeItem) => {
    const suggestedSet = new Set(item.candidatos_sugeridos || []);
    const all = analysis?.registros_locais || [];
    const sorted = [...all].sort((a, b) => {
      const aSug = suggestedSet.has(a.id) ? 1 : 0;
      const bSug = suggestedSet.has(b.id) ? 1 : 0;
      if (aSug !== bSug) return bSug - aSug;
      return a.rotulo.localeCompare(b.rotulo, "pt-BR", { numeric: true });
    });
    return sorted.map((r) => ({
      id: r.id,
      label: r.rotulo,
      sublabel: [
        r.origem_manual ? "Manual (sem ID Externo)" : `ID Ext: ${r.id_externo}`,
        r.subtitulo,
      ]
        .filter(Boolean)
        .join(" · "),
      badge: suggestedSet.has(r.id) ? "Sugerido" : r.origem_manual ? "Manual" : undefined,
    }));
  };

  const countByMatch = useMemo(() => {
    const items = analysis?.itens || [];
    let pendentes = 0;
    let novos = 0;
    let alterados = 0;
    let sugerido = 0;
    let iguais = 0;
    for (const item of items) {
      const m = itemMetaByKey.get(item.item_key);
      if (!m) continue;
      if (m.isPending) pendentes += 1;
      if (m.isNew) novos += 1;
      if (m.hasAllowedChanges) alterados += 1;
      if (m.isSuggested) sugerido += 1;
      if (m.isUnchanged) iguais += 1;
    }
    return {
      total: items.length,
      pendentes,
      novos,
      alterados,
      sugerido,
      iguais,
    };
  }, [analysis?.itens, itemMetaByKey]);

  return (
    <div className="flex flex-col flex-1 min-h-0">
      <div className="p-4 sm:p-5 space-y-3 overflow-hidden flex-1 flex flex-col">
        {/* Barra de Pesquisa + Recarregar */}
        <div className="flex items-center gap-2 shrink-0">
          <div className="relative flex-1">
            <Search className="absolute left-2.5 top-2.5 size-4 text-muted-foreground" />
            <Input
              placeholder="Filtrar registros recebidos da API ou vínculos locais..."
              value={queryInput}
              onChange={(e) => setQueryInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") runAnalysis(queryInput);
              }}
              className="pl-9 h-9 text-xs"
            />
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => runAnalysis(queryInput)}
            disabled={loading}
            className="h-9 px-3.5 text-xs font-semibold gap-1.5 cursor-pointer shrink-0"
          >
            {loading ? <Loader2 className="size-3.5 animate-spin" /> : <RefreshCw className="size-3.5" />}
            Analisar API
          </Button>
        </div>

        {/* Filtros Rápidos + Info de Campos Alteráveis */}
        <div className="flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: "PENDENTES", label: `Pendentes (${countByMatch.pendentes})` },
                { id: "NOVOS", label: `Novos (${countByMatch.novos})` },
                { id: "ALTERADOS", label: `Com alterações (${countByMatch.alterados})` },
                { id: "SUGERIDO", label: `Possível vínculo (${countByMatch.sugerido})` },
                { id: "IGUAIS", label: `Sem alterações (${countByMatch.iguais})` },
                { id: "TODOS", label: `Todos (${countByMatch.total})` },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setFilterType(f.id)}
                className={`rounded-md border px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                  filterType === f.id
                    ? "border-primary bg-primary/10 text-primary"
                    : "border-border bg-background text-muted-foreground hover:bg-muted/50 hover:text-foreground"
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          {analysis && (
            <div className="flex items-center gap-2 text-[11px] text-muted-foreground flex-wrap">
              <span>
                <strong className="text-foreground">{allowedFieldsSet.size}</strong> campo(s) liberado(s) na API
              </span>
              {(analysis.config_merge?.regras_automaticas || []).filter((r) => r.ativa).length > 0 && (
                <Badge
                  variant="outline"
                  className="text-[10px] py-0 gap-1 border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-300"
                >
                  <Zap className="size-2.5" />
                  {(analysis.config_merge?.regras_automaticas || []).filter((r) => r.ativa).length} regra(s) automática(s)
                </Badge>
              )}
            </div>
          )}
        </div>

        {/* Indicador interativo de Campos que serão alterados (clique para filtrar) */}
        {analysis && changedFieldsSummary.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-border/70 bg-muted/25 px-3 py-2 shrink-0">
            <span className="text-[11px] font-semibold text-muted-foreground inline-flex items-center gap-1 mr-1">
              <Filter className="size-3 text-primary" />
              Campos a alterar (clique para filtrar):
            </span>
            {changedFieldsSummary.map((entry) => {
              const isActive = selectedFieldFilter === entry.campo;
              const isLinkEntry = entry.campo === "__vincular_id__";
              return (
                <button
                  key={entry.campo}
                  type="button"
                  onClick={() => {
                    const next = isActive ? null : entry.campo;
                    setSelectedFieldFilter(next);
                    if (next && (filterType === "NOVOS" || filterType === "IGUAIS")) {
                      setFilterType("PENDENTES");
                    }
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition-all cursor-pointer ${
                    isActive
                      ? "border-primary bg-primary text-primary-foreground shadow-2xs"
                      : entry.viaRegra > 0
                        ? "border-amber-500/40 bg-amber-500/10 text-amber-900 dark:text-amber-200 hover:bg-amber-500/20"
                        : isLinkEntry
                          ? "border-sky-500/40 bg-sky-500/10 text-sky-800 dark:text-sky-200 hover:bg-sky-500/20"
                          : "border-primary/30 bg-background text-foreground hover:bg-primary/10 hover:border-primary/50"
                  }`}
                  title={
                    isActive
                      ? "Clique para remover o filtro deste campo"
                      : `Filtrar os ${entry.total} registro(s) com alteração em "${entry.rotulo}"`
                  }
                >
                  {entry.viaRegra > 0 && (
                    <Zap className={`size-2.5 shrink-0 ${isActive ? "text-primary-foreground" : "text-amber-600"}`} />
                  )}
                  {isLinkEntry && (
                    <Link2 className={`size-2.5 shrink-0 ${isActive ? "text-primary-foreground" : "text-sky-600"}`} />
                  )}
                  <span>{entry.rotulo}</span>
                  <span
                    className={`rounded-full px-1.5 py-0 font-mono text-[10px] font-bold ${
                      isActive
                        ? "bg-primary-foreground/20 text-primary-foreground"
                        : "bg-muted text-foreground"
                    }`}
                  >
                    {entry.total}
                  </span>
                </button>
              );
            })}
            {selectedFieldFilter && (
              <button
                type="button"
                onClick={() => setSelectedFieldFilter(null)}
                className="inline-flex items-center gap-0.5 text-[11px] text-muted-foreground hover:text-foreground ml-1 cursor-pointer"
                title="Limpar filtro de campo"
              >
                <X className="size-3" />
                Limpar
              </button>
            )}
          </div>
        )}

        {/* Lista de Conciliação */}
        <div className="flex-1 overflow-y-auto space-y-2.5 pr-1">
          {loading ? (
            <div className="py-16 flex flex-col items-center justify-center gap-2 text-xs text-muted-foreground">
              <Loader2 className="size-6 animate-spin text-primary" />
              <span>Consultando API externa e analisando correspondências...</span>
            </div>
          ) : !analysis ? (
            <div className="py-16 text-center text-xs text-muted-foreground border border-dashed border-border rounded-xl px-4">
              {autoFetch
                ? "Nenhum registro carregado."
                : "Preencha os parâmetros da consulta acima e clique em \"Consultar API\" para analisar os registros."}
            </div>
          ) : visibleItems.length === 0 ? (
            <div className="py-14 text-center text-xs text-muted-foreground border border-dashed border-border rounded-xl px-4 space-y-2">
              {filterType === "PENDENTES" && countByMatch.total > 0 && !queryInput.trim() ? (
                <>
                  <div className="flex items-center justify-center gap-1.5 text-emerald-700 dark:text-emerald-400 font-semibold text-sm">
                    <CheckCircle2 className="size-4" />
                    Tudo atualizado!
                  </div>
                  <p>
                    Todos os <strong className="text-foreground">{countByMatch.total}</strong> registro(s) retornados pela API já existem no sistema e não possuem alterações nos campos permitidos.
                  </p>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setFilterType("IGUAIS")}
                    className="h-7 text-[11px] mt-1 cursor-pointer"
                  >
                    Ver registros sem alterações ({countByMatch.iguais})
                  </Button>
                </>
              ) : (
                <span>Nenhum registro encontrado para os filtros aplicados.</span>
              )}
            </div>
          ) : (
            visibleItems.map((item) => {
              const dec = decisionsByKey[item.item_key] || {
                acao: "DESCARTAR" as const,
                registroLocalId: null,
                vincularIdExterno: false,
                camposEscolhidosApi: [],
              };
              const meta = itemMetaByKey.get(item.item_key);
              const linkedLocal = meta?.linkedLocal;
              const isExpanded = expandedKeys.has(item.item_key);
              const liveRuleHits = meta?.liveRuleHits || {};
              const changedRuleHits = meta?.changedRuleHits || {};
              const changedRuleEntries = Object.entries(changedRuleHits);
              const allowedChanges = meta?.allowedChanges || [];
              const allDivFields = meta?.allDivFields || [];
              const needsIdLink = Boolean(meta?.needsIdLink);
              const isIdReplacement = Boolean(meta?.isIdReplacement);
              const isNew = Boolean(meta?.isNew);
              const isUnchanged = Boolean(meta?.isUnchanged);
              const isManualLink = Boolean(meta?.isManualLink);
              const isConfirmed = confirmedItemKeys.has(item.item_key);
              const isApplyingThis = applyingItemKey === item.item_key;
              const canConfirmIndividual =
                !isConfirmed &&
                (dec.acao === "INCLUIR" ||
                  (dec.acao === "MERGE" &&
                    Boolean(dec.registroLocalId) &&
                    (dec.camposEscolhidosApi.length > 0 ||
                      Boolean(
                        dec.vincularIdExterno &&
                          item.id_externo &&
                          linkedLocal?.id_externo !== item.id_externo
                      ))));

              return (
                <div
                  key={item.item_key}
                  className={`rounded-xl border transition-all overflow-hidden ${
                    isConfirmed
                      ? "border-emerald-500/40 bg-emerald-500/[0.06]"
                      : dec.acao === "DESCARTAR"
                        ? "border-border/60 bg-muted/20 opacity-80"
                        : dec.acao === "INCLUIR"
                          ? "border-emerald-500/40 bg-emerald-500/[0.04]"
                          : "border-primary/40 bg-card shadow-2xs"
                  }`}
                >
                  {/* Cabeçalho do Card de Conciliação */}
                  <div className="p-3 flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {/* Badge Claro: Novo vs Já Existe (Com/Sem alteração) vs Possível Vínculo */}
                        {isManualLink ? (
                          <Badge variant="outline" className="text-[10px] font-bold bg-sky-500/10 text-sky-700 dark:text-sky-300 border-sky-500/30 gap-1">
                            <Link2 className="size-2.5" />
                            Vínculo Manual
                          </Badge>
                        ) : isNew ? (
                          <Badge variant="outline" className="text-[10px] font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/40 gap-1">
                            <PlusCircle className="size-2.5" />
                            Novo registro
                          </Badge>
                        ) : item.tipo_match === "SUGERIDO" ? (
                          <Badge variant="outline" className="text-[10px] font-bold bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/40 gap-1">
                            <AlertTriangle className="size-2.5" />
                            Possível vínculo ({item.score_match}%) · Revisar
                          </Badge>
                        ) : allowedChanges.length > 0 ? (
                          <Badge variant="outline" className="text-[10px] font-bold bg-primary/15 text-primary border-primary/40 gap-1">
                            <GitMerge className="size-2.5" />
                            Já existe · {isIdReplacement ? "Trocar ID + " : ""}
                            {allowedChanges.length}{" "}
                            {allowedChanges.length === 1 ? "alteração" : "alterações"}
                          </Badge>
                        ) : needsIdLink ? (
                          <Badge variant="outline" className="text-[10px] font-bold bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/35 gap-1">
                            <Link2 className="size-2.5" />
                            {isIdReplacement
                              ? "Já existe · Atualizar ID Externo"
                              : "Já existe · Vincular ID Externo"}
                          </Badge>
                        ) : (
                          <Badge variant="outline" className="text-[10px] font-semibold bg-muted text-muted-foreground border-border gap-1">
                            <CheckCircle2 className="size-2.5" />
                            Já existe · Sem alterações
                          </Badge>
                        )}

                        <span className="font-bold text-xs text-foreground truncate">
                          {item.rotulo}
                        </span>

                        {item.id_externo && (
                          <code className="text-[10px] font-mono bg-muted px-1.5 py-0.5 rounded text-muted-foreground">
                            ID Ext: {item.id_externo}
                          </code>
                        )}

                        {changedRuleEntries.length > 0 && dec.acao !== "DESCARTAR" && (
                          <Badge
                            variant="outline"
                            className="text-[10px] font-semibold bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/40 gap-1"
                            title={changedRuleEntries.map(([, h]) => h.resumo).join("\n")}
                          >
                            <Zap className="size-2.5" />
                            {changedRuleEntries.length === 1
                              ? `Regra: ${catalogLabelByCampo.get(changedRuleEntries[0][0]) || changedRuleEntries[0][0]} → ${formatDisplayVal(changedRuleEntries[0][0], changedRuleEntries[0][1].valor)}`
                              : `${changedRuleEntries.length} regras automáticas`}
                          </Badge>
                        )}
                      </div>

                      {item.subtitulo && (
                        <div className="text-[11px] text-muted-foreground truncate">
                          API: {item.subtitulo}
                        </div>
                      )}

                      {/* Resumo direto das alterações detectadas (visível mesmo com card recolhido!) */}
                      {(allowedChanges.length > 0 || (isIdReplacement && linkedLocal)) && (
                        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                          {isIdReplacement && linkedLocal && (
                            <span className="inline-flex items-center gap-1 rounded-md border border-sky-500/40 bg-sky-500/10 text-sky-900 dark:text-sky-200 px-2 py-0.5 text-[10.5px]">
                              <Link2 className="size-2.5 text-sky-600 shrink-0" />
                              <strong className="font-semibold">ID Externo:</strong>
                              <code className="font-mono text-muted-foreground line-through decoration-muted-foreground/60">
                                {linkedLocal.id_externo}
                              </code>
                              <ArrowRight className="size-2.5 text-muted-foreground shrink-0" />
                              <code className="font-mono font-bold text-sky-700 dark:text-sky-300">
                                {item.id_externo}
                              </code>
                            </span>
                          )}
                          {allowedChanges.slice(0, 3).map((ch) => (
                            <span
                              key={ch.campo}
                              className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10.5px] ${
                                ch.isRule
                                  ? "border-amber-500/40 bg-amber-500/10 text-amber-900 dark:text-amber-200"
                                  : "border-primary/30 bg-primary/[0.06] text-foreground"
                              }`}
                            >
                              {ch.isRule && <Zap className="size-2.5 text-amber-600 shrink-0" />}
                              <strong className="font-semibold">{ch.rotulo}:</strong>
                              <span className="text-muted-foreground line-through decoration-muted-foreground/60">
                                {ch.de}
                              </span>
                              <ArrowRight className="size-2.5 text-muted-foreground shrink-0" />
                              <strong className="font-bold text-primary">{ch.para}</strong>
                            </span>
                          ))}
                          {allowedChanges.length > 3 && (
                            <span className="text-[10.5px] font-medium text-muted-foreground">
                              +{allowedChanges.length - 3} campo(s)
                            </span>
                          )}
                        </div>
                      )}

                      {isUnchanged && (
                        <div className="text-[10.5px] text-muted-foreground">
                          Já cadastrado no sistema · Nenhuma alteração nos {allowedFieldsSet.size} campo(s) permitidos na API.
                          {allDivFields.length > 0 && (
                            <span>
                              {" "}
                              ({allDivFields.length} diferença(s) apenas em campos bloqueados na API)
                            </span>
                          )}
                        </div>
                      )}

                      {needsIdLink && allowedChanges.length === 0 && (
                        <div className="text-[10.5px] text-sky-700 dark:text-sky-300 font-medium flex items-center gap-1">
                          <Link2 className="size-3 shrink-0" />
                          {isIdReplacement && linkedLocal ? (
                            <span>
                              Registro encontrado pelo ID Externo Anterior — pronto para atualizar o ID Externo de{" "}
                              <code className="font-mono">{linkedLocal.id_externo}</code> para{" "}
                              <code className="font-mono font-bold">{item.id_externo}</code> mantendo o mesmo cadastro (sem alteração de outros campos).
                            </span>
                          ) : (
                            <span>
                              Cadastro manual encontrado no sistema — pronto para vincular o ID Externo{" "}
                              <code className="font-mono">{item.id_externo}</code> (sem alteração de outros campos).
                            </span>
                          )}
                        </div>
                      )}

                      {item.motivos_match.length > 0 && !isUnchanged && (
                        <div className="flex items-center gap-1.5 flex-wrap text-[10px] text-muted-foreground">
                          <Sparkles className="size-3 text-amber-500 shrink-0" />
                          <span>{item.motivos_match.join(" · ")}</span>
                        </div>
                      )}
                    </div>

                    {/* Botões de Decisão (Incluir / Merge / Descartar) + Confirmação Individual + Expandir */}
                    <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
                      {isConfirmed ? (
                        <Badge
                          variant="outline"
                          className="h-7 px-2.5 text-[11px] font-semibold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/40 gap-1"
                        >
                          <CheckCircle2 className="size-3.5" />
                          Confirmado
                        </Badge>
                      ) : (
                        <>
                          <div className="inline-flex rounded-lg border border-border bg-background p-0.5">
                            <button
                              type="button"
                              disabled={applying || Boolean(applyingItemKey)}
                              onClick={() => updateDecision(item.item_key, { acao: "INCLUIR" })}
                              className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold transition-colors cursor-pointer disabled:opacity-50 ${
                                dec.acao === "INCLUIR"
                                  ? "bg-emerald-600 text-white shadow-2xs"
                                  : "text-muted-foreground hover:text-foreground"
                              }`}
                              title="Incluir como novo registro no sistema"
                            >
                              <PlusCircle className="size-3" />
                              Incluir
                            </button>
                            <button
                              type="button"
                              disabled={applying || Boolean(applyingItemKey)}
                              onClick={() => {
                                updateDecision(item.item_key, { acao: "MERGE" });
                                setExpandedKeys((prev) => new Set(prev).add(item.item_key));
                              }}
                              className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold transition-colors cursor-pointer disabled:opacity-50 ${
                                dec.acao === "MERGE"
                                  ? "bg-primary text-primary-foreground shadow-2xs"
                                  : "text-muted-foreground hover:text-foreground"
                              }`}
                              title="Vincular a um registro existente e revisar campo a campo"
                            >
                              <GitMerge className="size-3" />
                              Merge
                            </button>
                            <button
                              type="button"
                              disabled={applying || Boolean(applyingItemKey)}
                              onClick={() => updateDecision(item.item_key, { acao: "DESCARTAR" })}
                              className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold transition-colors cursor-pointer disabled:opacity-50 ${
                                dec.acao === "DESCARTAR"
                                  ? "bg-slate-600 text-white shadow-2xs"
                                  : "text-muted-foreground hover:text-foreground"
                              }`}
                              title="Ignorar / descartar este registro da sincronização"
                            >
                              <Ban className="size-3" />
                              Descartar
                            </button>
                          </div>

                          {canConfirmIndividual && (
                            <Button
                              type="button"
                              size="sm"
                              disabled={applying || Boolean(applyingItemKey)}
                              onClick={() => handleConfirmSingleItem(item)}
                              className={`h-7 px-2.5 text-[11px] font-semibold gap-1 cursor-pointer shadow-2xs ${
                                dec.acao === "INCLUIR"
                                  ? "bg-emerald-600 hover:bg-emerald-700 text-white"
                                  : "bg-primary hover:bg-primary/90 text-primary-foreground"
                              }`}
                              title={
                                dec.acao === "INCLUIR"
                                  ? "Confirmar e incluir apenas este registro agora"
                                  : "Confirmar e aplicar o Merge apenas neste registro agora"
                              }
                            >
                              {isApplyingThis ? (
                                <Loader2 className="size-3 animate-spin" />
                              ) : (
                                <Check className="size-3" />
                              )}
                              Confirmar
                            </Button>
                          )}

                          {dec.acao === "MERGE" && (
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={() => toggleExpand(item.item_key)}
                              className="h-7 w-7 p-0 text-muted-foreground hover:text-foreground cursor-pointer"
                              title={isExpanded ? "Recolher comparação" : "Expandir comparação campo a campo"}
                            >
                              {isExpanded ? <ChevronUp className="size-4" /> : <ChevronDown className="size-4" />}
                            </Button>
                          )}
                        </>
                      )}
                    </div>
                  </div>

                  {/* Painel Expandido de Conciliação / Diff Lado a Lado (modo MERGE) */}
                  {dec.acao === "MERGE" && isExpanded && (
                    <div className="border-t border-border/70 bg-muted/15 p-3.5 space-y-3">
                      {/* Seletor de Vínculo com Registro Local + Checkbox Vincular ID Externo */}
                      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-end">
                        <div className="lg:col-span-8 space-y-1">
                          <span className="text-[11px] font-semibold text-muted-foreground flex items-center gap-1">
                            <Link2 className="size-3 text-primary" />
                            Registro do Sistema vinculado para Merge (inclusive cadastros manuais):
                          </span>
                          <SearchableFilterSelect
                            label="Registro do Sistema"
                            placeholder="Pesquisar e selecionar registro existente no sistema..."
                            searchPlaceholder="Pesquisar por nome, código, pivô, cultura, ID..."
                            icon={<Link2 className="size-3.5 text-muted-foreground" />}
                            singleSelect={true}
                            hideAllOption={true}
                            options={buildLocalRecordOptions(item)}
                            selectedIds={dec.registroLocalId ? [dec.registroLocalId] : []}
                            onChange={(ids) => handleSelectLocalRecord(item, ids[0] || "")}
                          />
                        </div>

                        <div className="lg:col-span-4 flex items-center h-9">
                          {item.id_externo ? (
                            <label className="flex items-center gap-2 text-xs text-foreground cursor-pointer select-none">
                              <Checkbox
                                checked={dec.vincularIdExterno}
                                onCheckedChange={(checked) =>
                                  updateDecision(item.item_key, {
                                    vincularIdExterno: Boolean(checked),
                                  })
                                }
                              />
                              <span
                                className="truncate"
                                title={
                                  linkedLocal?.id_externo && linkedLocal.id_externo !== item.id_externo
                                    ? `Substituir ID Externo de ${linkedLocal.id_externo} para ${item.id_externo} no mesmo registro`
                                    : `Gravar ID Externo ${item.id_externo} no registro do sistema`
                                }
                              >
                                {linkedLocal?.id_externo && linkedLocal.id_externo !== item.id_externo ? (
                                  <>
                                    Substituir ID Externo (
                                    <code className="font-mono text-[11px] line-through opacity-75">
                                      {linkedLocal.id_externo}
                                    </code>{" "}
                                    &rarr;{" "}
                                    <code className="font-mono text-[11px] font-bold">
                                      {item.id_externo}
                                    </code>
                                    )
                                  </>
                                ) : (
                                  <>
                                    Vincular ID Externo (
                                    <code className="font-mono text-[11px]">{item.id_externo}</code>)
                                  </>
                                )}
                              </span>
                            </label>
                          ) : (
                            <span className="text-[11px] text-muted-foreground italic">
                              Registro da API sem ID Externo
                            </span>
                          )}
                        </div>
                      </div>

                      {!linkedLocal ? (
                        <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2.5 text-xs text-amber-900 dark:text-amber-200 flex items-center gap-2">
                          <AlertTriangle className="size-4 shrink-0 text-amber-600" />
                          <span>
                            Selecione acima o registro do sistema para comparar os campos e confirmar o Merge (ou altere a ação para <strong>Incluir</strong> / <strong>Descartar</strong>).
                          </span>
                        </div>
                      ) : (
                        <div className="space-y-2">
                          {/* Atalhos rápidos do Diff */}
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2 text-[11px]">
                              <span className="font-semibold text-foreground">
                                Comparação Campo a Campo:
                              </span>
                              {linkedLocal.origem_manual ? (
                                <Badge variant="outline" className="text-[10px] bg-blue-500/10 text-blue-700 dark:text-blue-300 border-blue-500/30">
                                  Cadastro Manual
                                </Badge>
                              ) : (
                                <Badge variant="outline" className="text-[10px]">
                                  Integrado ({linkedLocal.id_externo})
                                </Badge>
                              )}
                            </div>

                            <div className="flex items-center gap-2 text-[11px]">
                              <button
                                type="button"
                                onClick={() => {
                                  const allDivAllowed = computeDivergentAllowedFields(
                                    item,
                                    linkedLocal,
                                    allowedFieldsSet,
                                    analysis.config_merge?.regras_automaticas,
                                    analysis.catalogo_campos_alteracao
                                  );
                                  updateDecision(item.item_key, {
                                    camposEscolhidosApi: allDivAllowed,
                                  });
                                }}
                                className="text-primary hover:underline font-semibold cursor-pointer"
                              >
                                Usar todos da API (permitidos)
                              </button>
                              <span className="text-muted-foreground">·</span>
                              <button
                                type="button"
                                onClick={() =>
                                  updateDecision(item.item_key, { camposEscolhidosApi: [] })
                                }
                                className="text-muted-foreground hover:text-foreground hover:underline cursor-pointer"
                              >
                                Manter todos do Sistema
                              </button>
                            </div>
                          </div>

                          {/* Tabela de Comparação Lado a Lado */}
                          <div className="rounded-lg border border-border overflow-hidden bg-background">
                            <table className="w-full text-left text-xs">
                              <thead className="bg-muted/50 text-[10.5px] font-semibold text-muted-foreground border-b border-border">
                                <tr>
                                  <th className="py-2 px-3 w-[22%]">Campo</th>
                                  <th className="py-2 px-3 w-[27%]">Sistema (Atual)</th>
                                  <th className="py-2 px-1 w-[4%] text-center"></th>
                                  <th className="py-2 px-3 w-[27%]">API / Regra Automática</th>
                                  <th className="py-2 px-3 w-[20%] text-right">Decisão</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-border/70">
                                {(analysis.catalogo_campos_alteracao || []).map((cDef) => {
                                  const locVal = linkedLocal.valores?.[cDef.campo] || "";
                                  const rawRuleHit = liveRuleHits[cDef.campo];
                                  const ruleHit = changedRuleHits[cDef.campo];
                                  const apiVal = rawRuleHit
                                    ? rawRuleHit.valor
                                    : item.valores_api?.[cDef.campo] || "";
                                  const isDifferent =
                                    Boolean(apiVal || locVal) &&
                                    normCompareVal(apiVal) !== normCompareVal(locVal);
                                  const isAllowed =
                                    allowedFieldsSet.has(cDef.campo) || Boolean(ruleHit);
                                  const useApi = dec.camposEscolhidosApi.includes(cDef.campo);
                                  const canApplyApi =
                                    isAllowed && isDifferent && Boolean(apiVal.trim());

                                  return (
                                    <tr
                                      key={cDef.campo}
                                      className={
                                        isDifferent
                                          ? isAllowed
                                            ? useApi
                                              ? ruleHit
                                                ? "bg-amber-500/[0.09]"
                                                : "bg-primary/[0.06]"
                                              : "bg-amber-500/[0.05]"
                                            : "bg-muted/30"
                                          : ""
                                      }
                                    >
                                      <td className="py-2 px-3 font-semibold text-foreground">
                                        {cDef.rotulo}
                                      </td>
                                      <td
                                        className={`py-2 px-3 ${
                                          isDifferent && !useApi
                                            ? "font-semibold text-foreground"
                                            : "text-muted-foreground"
                                        }`}
                                      >
                                        {formatDisplayVal(cDef.campo, locVal)}
                                      </td>
                                      <td className="py-2 px-1 text-center text-muted-foreground">
                                        {isDifferent && <ArrowRight className="size-3 mx-auto" />}
                                      </td>
                                      <td
                                        className={`py-2 px-3 ${
                                          isDifferent && useApi
                                            ? ruleHit
                                              ? "font-bold text-amber-700 dark:text-amber-300"
                                              : "font-bold text-primary"
                                            : isDifferent
                                              ? "font-medium text-foreground"
                                              : "text-muted-foreground"
                                        }`}
                                      >
                                        <div className="flex items-center gap-1.5 flex-wrap">
                                          <span>{formatDisplayVal(cDef.campo, apiVal)}</span>
                                          {ruleHit && (
                                            <Badge
                                              variant="outline"
                                              className="text-[9.5px] py-0 px-1.5 gap-0.5 border-amber-500/50 bg-amber-500/15 text-amber-800 dark:text-amber-200 font-semibold"
                                              title={`${ruleHit.regra_nome ? `${ruleHit.regra_nome}: ` : ""}${ruleHit.resumo}`}
                                            >
                                              <Zap className="size-2.5" />
                                              Regra automática
                                            </Badge>
                                          )}
                                        </div>
                                      </td>
                                      <td className="py-2 px-3 text-right">
                                        {!isDifferent ? (
                                          <span className="text-[10.5px] text-muted-foreground">
                                            Igual
                                          </span>
                                        ) : !isAllowed ? (
                                          <span
                                            className="inline-flex items-center gap-1 text-[10.5px] font-medium text-muted-foreground"
                                            title="Campo não habilitado para alteração na configuração desta API"
                                          >
                                            <Lock className="size-3" />
                                            Bloqueado na API
                                          </span>
                                        ) : !apiVal.trim() ? (
                                          <span className="text-[10.5px] text-muted-foreground">
                                            Vazio na API
                                          </span>
                                        ) : (
                                          <div className="inline-flex rounded-md border border-border bg-background p-0.5">
                                            <button
                                              type="button"
                                              onClick={() =>
                                                handleToggleFieldChoice(item.item_key, cDef.campo, false)
                                              }
                                              className={`rounded px-2 py-0.5 text-[10px] font-semibold transition-colors cursor-pointer ${
                                                !useApi
                                                  ? "bg-muted text-foreground"
                                                  : "text-muted-foreground hover:text-foreground"
                                              }`}
                                            >
                                              Sistema
                                            </button>
                                            <button
                                              type="button"
                                              disabled={!canApplyApi}
                                              onClick={() =>
                                                handleToggleFieldChoice(item.item_key, cDef.campo, true)
                                              }
                                              className={`rounded px-2 py-0.5 text-[10px] font-semibold transition-colors cursor-pointer ${
                                                useApi
                                                  ? ruleHit
                                                    ? "bg-amber-600 text-white"
                                                    : "bg-primary text-primary-foreground"
                                                  : "text-muted-foreground hover:text-foreground"
                                              }`}
                                            >
                                              {ruleHit ? "Usar Regra" : "Usar API"}
                                            </button>
                                          </div>
                                        )}
                                      </td>
                                    </tr>
                                  );
                                })}
                              </tbody>
                            </table>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Rodapé de Confirmação do Merge */}
      <div className="p-4 sm:px-5 border-t border-border/80 bg-muted/20 shrink-0 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          {summary.incluir > 0 && (
            <Badge variant="outline" className="bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30 font-semibold">
              {summary.incluir} incluir
            </Badge>
          )}
          {summary.merge > 0 && (
            <Badge variant="outline" className="bg-primary/10 text-primary border-primary/30 font-semibold">
              {summary.merge} merge ({summary.mergeCampos} campo(s))
            </Badge>
          )}
          {summary.descartar > 0 && (
            <Badge variant="outline" className="text-muted-foreground font-medium">
              {summary.descartar} descartado(s)
            </Badge>
          )}
          {summary.mergeSemVinculo > 0 && (
            <Badge variant="destructive" className="text-[10px] font-bold">
              {summary.mergeSemVinculo} merge(s) sem vínculo
            </Badge>
          )}
        </div>

        <div className="flex items-center gap-2 justify-end">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onClose}
            disabled={applying || Boolean(applyingItemKey)}
            className="h-9 text-xs cursor-pointer"
          >
            Cancelar
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={handleConfirmMerge}
            disabled={loading || applying || Boolean(applyingItemKey) || (summary.incluir === 0 && summary.merge === 0)}
            className="h-9 px-4 text-xs font-semibold gap-1.5 cursor-pointer"
          >
            {applying ? (
              <>
                <Loader2 className="size-3.5 animate-spin" />
                Aplicando Conciliação...
              </>
            ) : (
              <>
                <GitMerge className="size-3.5" />
                Confirmar Conciliação ({summary.incluir + summary.merge})
              </>
            )}
          </Button>
        </div>
      </div>
    </div>
  );
}
