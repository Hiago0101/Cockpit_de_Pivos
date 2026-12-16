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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  api,
  type CropPlan,
  type Crop,
  type Season,
  type Ciclo,
  type Farm,
  type Field,
  type PivotTalhao,
  type Pivot,
  type CropPlanStatus,
  type Variedade,
  type Partner,
  type EffectivePlanningPermissions,
} from "@/services/api";
import {
  Calendar,
  CalendarRange,
  Sprout,
  Dna,
  Handshake,
  MapPin,
  AlertCircle,
  ShieldAlert,
  Info,
  Layers,
  CircleDot,
  CheckCircle2,
  Loader2,
  Lock,
} from "lucide-react";
import { SearchableFilterSelect } from "@/components/common/SearchableFilterSelect";

interface PlanFormModalProps {
  planToEdit?: CropPlan | null;
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export function PlanFormModal({
  planToEdit,
  isOpen,
  onClose,
  onSuccess,
}: PlanFormModalProps) {
  const isEditing = Boolean(planToEdit);

  const [crops, setCrops] = useState<Crop[]>([]);
  const [seasons, setSeasons] = useState<Season[]>([]);
  const [ciclos, setCiclos] = useState<Ciclo[]>([]);
  const [farms, setFarms] = useState<Farm[]>([]);
  const [pivotsTalhao, setPivotsTalhao] = useState<PivotTalhao[]>([]);
  const [pivots, setPivots] = useState<Pivot[]>([]);
  const [variedades, setVariedades] = useState<Variedade[]>([]);
  const [partners, setPartners] = useState<Partner[]>([]);
  const [defaultCicloColheitaDias, setDefaultCicloColheitaDias] = useState<number>(120);
  const [diasColheita, setDiasColheita] = useState<string>("");
  const [diasOrigem, setDiasOrigem] = useState<string>("");
  const [myPlanningPerms, setMyPlanningPerms] = useState<EffectivePlanningPermissions | null>(null);

  const [formData, setFormData] = useState({
    ciclo: "",
    safra: "",
    cultura: "",
    variedade: "",
    parceiro: "",
    fazenda: "",
    talhao: "",
    pivo: "",
    data_plantio: "",
    data_colheita_prevista: "",
    data_plantio_real: "",
    data_colheita_real: "",
    area_planejada_ha: "",
    lamina_total_planejada_mm: "450.00",
    status: "RASCUNHO" as CropPlanStatus,
    permite_sobreposicao: false,
    justificativa_sobreposicao: "",
    observacoes: "",
  });

  const [isLoadingCatalogs, setIsLoadingCatalogs] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [conflictWarning, setConflictWarning] = useState<string | null>(null);

  const resolveDiasColheitaInfo = (
    culturaId?: string,
    variedadeId?: string,
    cropsList = crops,
    variedadesList = variedades,
    defaultDays = defaultCicloColheitaDias
  ): { dias: number; origem: string } => {
    if (variedadeId) {
      const varObj = variedadesList.find((v) => v.id === variedadeId);
      if (varObj?.dias_ciclo && varObj.dias_ciclo > 0) {
        return { dias: varObj.dias_ciclo, origem: "Variedade" };
      }
    }
    if (culturaId) {
      const cropObj = cropsList.find((c) => c.id === culturaId);
      if (cropObj?.dias_ciclo && cropObj.dias_ciclo > 0) {
        return { dias: cropObj.dias_ciclo, origem: "Cultura" };
      }
    }
    return { dias: defaultDays || 120, origem: "Parâmetro" };
  };

  const addDaysToIsoDate = (dateIso: string, days: number): string => {
    if (!dateIso || isNaN(days)) return "";
    const parts = dateIso.split("-").map(Number);
    if (parts.length !== 3 || !parts[0] || !parts[1] || !parts[2]) return "";
    const dt = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
    dt.setUTCDate(dt.getUTCDate() + days);
    return dt.toISOString().split("T")[0] || "";
  };

  const diffDaysBetweenIsoDates = (startIso: string, endIso: string): number | null => {
    if (!startIso || !endIso) return null;
    const sParts = startIso.split("-").map(Number);
    const eParts = endIso.split("-").map(Number);
    if (sParts.length !== 3 || eParts.length !== 3 || !sParts[0] || !sParts[1] || !sParts[2] || !eParts[0] || !eParts[1] || !eParts[2]) {
      return null;
    }
    const sDate = Date.UTC(sParts[0], sParts[1] - 1, sParts[2]);
    const eDate = Date.UTC(eParts[0], eParts[1] - 1, eParts[2]);
    return Math.round((eDate - sDate) / 86400000);
  };

  // Carrega catálogos de apoio
  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    setIsLoadingCatalogs(true);

    Promise.all([
      api.getCrops().catch(() => []),
      api.getSeasons({ ativa: true }).catch(() => []),
      api.getCiclos({ ativo: true }).catch(() => []),
      api.getFarms().catch(() => []),
      api.getPivotsTalhao().catch(() => []),
      api.getPivots().catch(() => []),
      api.getVariedades({ ativo: true }).catch(() => []),
      api.getPartners({ ativo: true }).catch(() => []),
      api.getParametros().catch(() => []),
      api.getMyPlanningPermissions().catch(() => null),
    ])
      .then(([cData, sData, cicData, fData, ptData, pData, vData, partData, paramData, permsData]) => {
        if (cancelled) return;
        setCrops(cData);
        setSeasons(sData);
        setCiclos(cicData);
        setFarms(fData);
        setPivotsTalhao(ptData);
        setPivots(pData);
        setVariedades(vData);
        setPartners(partData);
        setMyPlanningPerms(permsData);
        if (!planToEdit && permsData && permsData.ativo && !permsData.is_admin) {
          const allowedCreate = permsData.pode_incluir_status || [];
          if (allowedCreate.length > 0) {
            setFormData((prev) =>
              allowedCreate.includes(prev.status)
                ? prev
                : { ...prev, status: allowedCreate[0] as CropPlanStatus }
            );
          }
        }
        const paramCiclo = paramData.find((p) => p.chave === "dias_ciclo_colheita_padrao");
        const defDias = paramCiclo && Number(paramCiclo.valor) > 0 ? Number(paramCiclo.valor) : 120;
        setDefaultCicloColheitaDias(defDias);

        if (planToEdit) {
          const diff = diffDaysBetweenIsoDates(
            planToEdit.data_plantio || "",
            planToEdit.data_colheita_prevista || ""
          );
          const resolved = resolveDiasColheitaInfo(
            planToEdit.cultura || "",
            planToEdit.variedade || "",
            cData,
            vData,
            defDias
          );
          if (diff !== null && diff >= 0) {
            setDiasColheita(String(diff));
            setDiasOrigem(diff === resolved.dias ? resolved.origem : "Manual");
          } else {
            setDiasColheita(String(resolved.dias));
            setDiasOrigem(resolved.origem);
          }
        }
      })
      .finally(() => {
        if (!cancelled) setIsLoadingCatalogs(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen]);

  const MODAL_STATUS_OPTIONS: { id: CropPlanStatus; label: string }[] = [
    { id: "RASCUNHO", label: "Rascunho" },
    { id: "PLANEJADO", label: "Planejado" },
    { id: "FINALIZADO", label: "Plantado" },
    { id: "COLHIDO", label: "Colhido" },
    { id: "CANCELADO", label: "Cancelado" },
  ];

  const canEditModalField = (campo: string): boolean => {
    if (!planToEdit) return true;
    if (!myPlanningPerms || !myPlanningPerms.ativo || myPlanningPerms.is_admin) return true;
    const rule = myPlanningPerms.alteracao_por_status?.[planToEdit.status];
    if (!rule || !rule.pode_alterar) return false;
    return rule.todos_campos || rule.campos.includes(campo);
  };

  const modalStatusOptions = (() => {
    if (!myPlanningPerms || !myPlanningPerms.ativo || myPlanningPerms.is_admin) {
      return MODAL_STATUS_OPTIONS.filter(
        (s) => s.id !== "CANCELADO" || (planToEdit && s.id === planToEdit.status)
      );
    }
    if (!planToEdit) {
      const allowedCreate = new Set(myPlanningPerms.pode_incluir_status || []);
      return MODAL_STATUS_OPTIONS.filter((s) => allowedCreate.has(s.id));
    }
    const rule = myPlanningPerms.alteracao_por_status?.[planToEdit.status];
    if (!rule || !rule.pode_alterar || (!rule.todos_campos && !rule.campos.includes("status"))) {
      return MODAL_STATUS_OPTIONS.filter((s) => s.id === planToEdit.status);
    }
    if (rule.status_destino && rule.status_destino.length > 0) {
      const allowedSet = new Set([planToEdit.status, ...rule.status_destino]);
      return MODAL_STATUS_OPTIONS.filter((s) => allowedSet.has(s.id));
    }
    return MODAL_STATUS_OPTIONS;
  })();

  const isEditingLockedCompletely = Boolean(
    planToEdit &&
      myPlanningPerms &&
      myPlanningPerms.ativo &&
      !myPlanningPerms.is_admin &&
      !myPlanningPerms.alteracao_por_status?.[planToEdit.status]?.pode_alterar
  );

  // Inicializa dados para criação ou edição
  useEffect(() => {
    if (planToEdit) {
      setFormData({
        ciclo: planToEdit.ciclo || "",
        safra: planToEdit.safra || "",
        cultura: planToEdit.cultura || "",
        variedade: planToEdit.variedade || "",
        parceiro: planToEdit.parceiro || (planToEdit as any).parceiro_id || "",
        fazenda: planToEdit.fazenda || "",
        talhao: planToEdit.pivo_talhao || "",
        pivo: planToEdit.pivo || "",
        data_plantio: planToEdit.data_plantio || "",
        data_colheita_prevista: planToEdit.data_colheita_prevista || "",
        data_plantio_real: planToEdit.data_plantio_real || "",
        data_colheita_real: planToEdit.data_colheita_real || "",
        area_planejada_ha: String(planToEdit.area_planejada_ha || ""),
        lamina_total_planejada_mm: String(planToEdit.lamina_total_planejada_mm || "450.00"),
        status: planToEdit.status,
        permite_sobreposicao: Boolean(planToEdit.permite_sobreposicao),
        justificativa_sobreposicao: planToEdit.justificativa_sobreposicao || "",
        observacoes: planToEdit.observacoes || "",
      });
    } else {
      setFormData({
        ciclo: "",
        safra: "",
        cultura: "",
        variedade: "",
        parceiro: "",
        fazenda: "",
        talhao: "",
        pivo: "",
        data_plantio: "",
        data_colheita_prevista: "",
        data_plantio_real: "",
        data_colheita_real: "",
        area_planejada_ha: "",
        lamina_total_planejada_mm: "0",
        status: "PLANEJADO",
        permite_sobreposicao: true,
        justificativa_sobreposicao: "Cultivo simultâneo / subdivisão de culturas no talhão",
        observacoes: "",
      });
      setDiasColheita("");
      setDiasOrigem("");
    }
    setError(null);
    setConflictWarning(null);
  }, [planToEdit, isOpen]);

  const handlePivotTalhaoChange = (talhaoId: string) => {
    const selected = pivotsTalhao.find((pt) => pt.id === talhaoId);
    if (selected) {
      // Procura pivô associado ao pivô talhão (via pivo_fisico ou código/id_externo)
      const associatedPivot = pivots.find(
        (p: any) =>
          (selected.pivo_fisico && (p.talhao === selected.pivo_fisico || p.talhao_id === selected.pivo_fisico)) ||
          (selected.pivo_fisico_codigo && p.codigo === selected.pivo_fisico_codigo) ||
          (selected.id_externo_fisico && p.id_externo === selected.id_externo_fisico)
      );

      setFormData((prev) => ({
        ...prev,
        talhao: talhaoId,
        fazenda: selected.fazenda || prev.fazenda,
        pivo: associatedPivot ? associatedPivot.id : prev.pivo,
        area_planejada_ha: selected.area_ha ? String(selected.area_ha) : prev.area_planejada_ha,
      }));
    } else {
      setFormData((prev) => ({ ...prev, talhao: "", pivo: "" }));
    }
  };

  const filteredPivotsTalhao = formData.fazenda
    ? pivotsTalhao.filter((pt) => pt.fazenda === formData.fazenda)
    : pivotsTalhao;

  const filteredPivots = formData.fazenda
    ? pivots.filter((p) => p.fazenda === formData.fazenda)
    : pivots;

  const selectedSeason = seasons.find((s) => s.id === formData.safra);
  const selectedPivotTalhao = pivotsTalhao.find((pt) => pt.id === formData.talhao);
  const selectedPivot = pivots.find((p) => p.id === formData.pivo);

  const seasonOptions = seasons.map((s) => ({
    id: s.id,
    label: s.nome,
  }));

  const cicloOptions = ciclos.map((c) => ({
    id: c.id,
    label: c.descricao,
  }));

  const handleCicloChange = (cicloId: string) => {
    setFormData((prev) => ({ ...prev, ciclo: cicloId }));
  };

  const cropOptions = crops.map((c) => ({
    id: c.id,
    label: `${c.descricao}${c.id_externo ? ` · ID: ${c.id_externo}` : ""}`,
  }));

  const farmOptions = farms.map((f) => ({
    id: f.id,
    label: f.nome,
  }));

  const pivotTalhaoOptions = filteredPivotsTalhao.map((pt) => {
    const farmName = !formData.fazenda
      ? pt.fazenda_nome || farms.find((f) => f.id === pt.fazenda)?.nome || ""
      : "";
    return {
      id: pt.id,
      label: `${pt.codigo} - ${pt.nome || pt.descricao || "Talhão"}${pt.area_ha ? ` (${pt.area_ha} ha)` : ""}${pt.pivo_fisico_codigo ? ` · Talhão Físico: ${pt.pivo_fisico_codigo}` : ""}${farmName ? ` · ${farmName}` : ""}`,
    };
  });

  // Alertas dinâmicos de validação visual
  const validationWarnings: string[] = [];
  if (formData.data_plantio && formData.data_colheita_prevista && formData.data_colheita_prevista < formData.data_plantio) {
    validationWarnings.push("A data prevista de colheita não pode ser anterior à data de plantio.");
  }
  if (formData.data_plantio_real && formData.data_colheita_real && formData.data_colheita_real < formData.data_plantio_real) {
    validationWarnings.push("A data real de colheita não pode ser anterior à data real de plantio.");
  }
  const fmtIsoBR = (iso?: string | null) => {
    if (!iso) return "";
    const [y, m, d] = iso.slice(0, 10).split("-");
    return y && m && d ? `${d}/${m}/${y}` : iso;
  };
  if (selectedSeason && formData.data_plantio && selectedSeason.data_inicio && formData.data_plantio < selectedSeason.data_inicio) {
    validationWarnings.push(`Plantio (${fmtIsoBR(formData.data_plantio)}) anterior ao início da safra (${fmtIsoBR(selectedSeason.data_inicio)}) — permitido, mas o cultivo cruza a virada da safra.`);
  }
  if (selectedSeason && formData.data_colheita_prevista && selectedSeason.data_fim && formData.data_colheita_prevista > selectedSeason.data_fim) {
    validationWarnings.push(`Colheita prevista (${fmtIsoBR(formData.data_colheita_prevista)}) posterior ao término da safra (${fmtIsoBR(selectedSeason.data_fim)}) — permitido, mas o cultivo cruza a virada da safra.`);
  }
  if (formData.area_planejada_ha && Number(formData.area_planejada_ha) <= 0) {
    validationWarnings.push("A área planejada deve ser maior que 0 ha.");
  }
  if (selectedPivotTalhao && formData.area_planejada_ha && selectedPivotTalhao.area_ha && Number(formData.area_planejada_ha) > selectedPivotTalhao.area_ha) {
    validationWarnings.push(`Área excede a capacidade cadastrada do talhão (${selectedPivotTalhao.area_ha} ha).`);
  } else if (selectedPivot && !selectedPivotTalhao && formData.area_planejada_ha && selectedPivot.area_irrigada_ha && Number(formData.area_planejada_ha) > selectedPivot.area_irrigada_ha) {
    validationWarnings.push(`Área excede a área irrigada de projeto do talhão físico (${selectedPivot.area_irrigada_ha} ha).`);
  }

  const executeSave = async (andCreateAnother = false) => {
    if (!formData.safra || !formData.cultura || !formData.data_plantio || !formData.data_colheita_prevista) {
      setError("Preencha todos os campos obrigatórios marcados com asterisco (*).");
      return;
    }
    const canEditTalhaoField = !isEditing || canEditModalField("pivo_talhao");
    if (canEditTalhaoField && (!formData.talhao || !selectedPivotTalhao)) {
      setError("Selecione um Talhão cadastrado (Talhão Lógico) como unidade de planejamento.");
      return;
    }
    if (!formData.area_planejada_ha || Number(formData.area_planejada_ha) <= 0) {
      setError("Informe uma área planejada em hectares válida maior que zero.");
      return;
    }

    if (formData.permite_sobreposicao && !formData.justificativa_sobreposicao.trim()) {
      setError("Para autorizar sobreposição de ciclo, é obrigatório preencher a justificativa auditável.");
      return;
    }

    setIsSubmitting(true);
    setError(null);
    setConflictWarning(null);

    const payload: Partial<CropPlan> = {
      ciclo: formData.ciclo || null,
      safra: formData.safra,
      cultura: formData.cultura,
      variedade: formData.variedade || null,
      parceiro: formData.parceiro || null,
      fazenda: formData.fazenda || null,
      ...(selectedPivotTalhao
        ? {
            pivo_talhao: selectedPivotTalhao.id,
            talhao: selectedPivotTalhao.pivo_fisico || null,
          }
        : {}),
      pivo: formData.pivo || null,
      data_plantio: formData.data_plantio,
      data_colheita_prevista: formData.data_colheita_prevista,
      data_plantio_real: formData.data_plantio_real || null,
      data_colheita_real: formData.data_colheita_real || null,
      area_planejada_ha: Number(formData.area_planejada_ha),
      lamina_total_planejada_mm: Number(formData.lamina_total_planejada_mm || "0"),
      status: formData.status,
      permite_sobreposicao: formData.permite_sobreposicao,
      justificativa_sobreposicao: formData.justificativa_sobreposicao,
      observacoes: formData.observacoes,
    };

    try {
      if (isEditing && planToEdit) {
        await api.updatePlan(planToEdit.id, payload);
      } else {
        await api.createPlan(payload);
      }

      onSuccess();

      if (andCreateAnother) {
        // Limpa datas e cultura, mantendo safra e fazenda
        setFormData((prev) => ({
          ...prev,
          cultura: "",
          data_plantio: "",
          data_colheita_prevista: "",
          data_plantio_real: "",
          data_colheita_real: "",
          area_planejada_ha: "",
          permite_sobreposicao: false,
          justificativa_sobreposicao: "",
          observacoes: "",
        }));
        setError(null);
        setConflictWarning(null);
      } else {
        onClose();
      }
    } catch (err: any) {
      // Se for erro de sobreposição retornado pelo backend
      const responseData = err.data || {};
      if (responseData.conflito_sobreposicao) {
        setConflictWarning(responseData.conflito_sobreposicao);
      } else {
        setError(err.message || "Erro ao salvar plano de planejamento.");
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    executeSave(false);
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
        <DialogHeader className="border-b border-border pb-3">
          <DialogTitle className="flex items-center gap-2 text-foreground text-lg">
            <Sprout className="size-5 text-primary" />
            {isEditing ? "Editar Planejamento de Plantio" : "Novo Planejamento de Plantio"}
          </DialogTitle>
          <DialogDescription className="text-xs">
            {isEditing
              ? "Atualize o cronograma, datas previstas e reais, área e status deste planejamento."
              : "Defina a cultura, safra, talhão de plantio e os marcos cronológicos."}
          </DialogDescription>
        </DialogHeader>

        {isLoadingCatalogs ? (
          <div className="flex flex-col items-center justify-center gap-3 py-16 text-muted-foreground">
            <Loader2 className="size-8 animate-spin text-primary" />
            <div className="text-center space-y-0.5">
              <p className="text-sm font-semibold text-foreground">
                Carregando dados do planejamento...
              </p>
              <p className="text-xs text-muted-foreground">
                Buscando safras, culturas, variedades, fazendas e talhões.
              </p>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-5 py-2">
            {/* Alerta de erro geral */}
            {error && (
              <div className="flex items-center gap-2 rounded-lg border border-destructive/20 bg-destructive/10 p-3 text-xs text-destructive">
                <AlertCircle className="size-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {/* Alerta de conflito de sobreposição com autorização auditável */}
            {conflictWarning && (
              <div className="rounded-xl border border-amber-400 bg-amber-50 dark:bg-amber-950/30 p-4 space-y-3">
                <div className="flex items-start gap-2 text-xs text-amber-900 dark:text-amber-200">
                  <ShieldAlert className="size-5 text-amber-600 shrink-0 mt-0.5" />
                  <div>
                    <h4 className="font-bold text-sm text-amber-900 dark:text-amber-100">
                      Conflito de Sobreposição Detectado
                    </h4>
                    <p className="mt-1 leading-relaxed">{conflictWarning}</p>
                  </div>
                </div>

                <div className="border-t border-amber-200 dark:border-amber-900/40 pt-2 space-y-2">
                  <label className="flex items-center gap-2 text-xs font-semibold text-amber-950 dark:text-amber-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={formData.permite_sobreposicao}
                      onChange={(e) => setFormData({ ...formData, permite_sobreposicao: e.target.checked })}
                      className="rounded border-amber-400 text-primary focus:ring-primary size-4"
                    />
                    <span>Autorizar sobreposição de planejamento com justificativa técnica</span>
                  </label>

                  {formData.permite_sobreposicao && (
                    <div className="space-y-1">
                      <Label htmlFor="justificativa_sobreposicao" className="text-xs font-medium text-amber-900 dark:text-amber-300">
                        Justificativa Auditável para Conflito *
                      </Label>
                      <Input
                        id="justificativa_sobreposicao"
                        placeholder="Ex: Autorizado pelo agrônomo responsável para transição escalonada."
                        value={formData.justificativa_sobreposicao}
                        onChange={(e) => setFormData({ ...formData, justificativa_sobreposicao: e.target.value })}
                        className="text-xs h-8 bg-white dark:bg-card"
                      />
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Avisos de Validação Local */}
            {validationWarnings.length > 0 && (
              <div className="space-y-1 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-700 dark:text-amber-400">
                <div className="flex items-center gap-1.5 font-semibold">
                  <AlertCircle className="size-4" />
                  Avisos Agronômicos:
                </div>
                <ul className="list-disc pl-5 space-y-0.5">
                  {validationWarnings.map((w, i) => (
                    <li key={i}>{w}</li>
                  ))}
                </ul>
              </div>
            )}

            {/* SEÇÃO 1: IDENTIFICAÇÃO */}
            <div className="space-y-3">
              <div className="flex items-center gap-2 pb-1 border-b border-border">
                <Layers className="size-4 text-primary" />
                <h3 className="text-xs font-bold uppercase tracking-wider text-foreground">
                  1. Identificação da Fazenda e Cultura
                </h3>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {/* Ciclo de Produção */}
                <div className="col-span-1 sm:col-span-2 space-y-1">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="form-ciclo" className="text-xs font-semibold">
                      Ciclo
                    </Label>
                    <a
                      href="/ciclos"
                      target="_blank"
                      rel="noreferrer"
                      className="text-[10px] text-primary hover:underline font-semibold"
                      title="Acessar Ciclos em outra aba"
                    >
                      + Novo Ciclo
                    </a>
                  </div>
                  <SearchableFilterSelect
                    id="form-ciclo"
                    label="Ciclo"
                    placeholder="Selecione o ciclo de produção..."
                    searchPlaceholder="Buscar ciclo por descrição..."
                    icon={<CalendarRange className="size-3.5 text-muted-foreground" />}
                    singleSelect={true}
                    hideAllOption={true}
                    options={cicloOptions}
                    selectedIds={formData.ciclo ? [formData.ciclo] : []}
                    onChange={(ids) => handleCicloChange(ids[0] || "")}
                    disabled={!canEditModalField("ciclo")}
                    className="h-9 w-full"
                  />
                </div>

                {/* Safra */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <Label className="text-xs font-semibold">
                      Safra / Ciclo Agrícola *
                    </Label>
                    <a
                      href="/safras"
                      target="_blank"
                      rel="noreferrer"
                      className="text-[10px] text-primary hover:underline font-semibold"
                      title="Cadastrar nova safra em outra aba"
                    >
                      + Nova Safra
                    </a>
                  </div>
                  <SearchableFilterSelect
                    label="Safra"
                    placeholder="Selecione a safra..."
                    searchPlaceholder="Buscar safra..."
                    icon={<Calendar className="size-3.5 text-muted-foreground" />}
                    singleSelect={true}
                    hideAllOption={true}
                    options={seasonOptions}
                    selectedIds={formData.safra ? [formData.safra] : []}
                    onChange={(ids) => setFormData({ ...formData, safra: ids[0] || "" })}
                    disabled={!canEditModalField("safra")}
                    className="h-9 w-full"
                  />
                  {seasons.length === 0 && (
                    <p className="text-[10px] text-amber-600 dark:text-amber-400">
                      Nenhuma safra cadastrada. Clique em "+ Nova Safra" para cadastrar.
                    </p>
                  )}
                </div>

                {/* Cultura */}
                <div className="space-y-1">
                  <Label className="text-xs font-semibold">
                    Cultura Agrícola *
                  </Label>
                  <SearchableFilterSelect
                    label="Cultura"
                    placeholder="Selecione a cultura..."
                    searchPlaceholder="Buscar cultura..."
                    icon={<Sprout className="size-3.5 text-muted-foreground" />}
                    singleSelect={true}
                    hideAllOption={true}
                    options={cropOptions}
                    selectedIds={formData.cultura ? [formData.cultura] : []}
                    disabled={!canEditModalField("cultura")}
                    onChange={(ids) => {
                      const newCropId = ids[0] || "";
                      const allowColheita = canEditModalField("data_colheita_prevista");
                      const allowVar = canEditModalField("variedade");
                      if (newCropId) {
                        const info = resolveDiasColheitaInfo(newCropId, "");
                        if (allowColheita) {
                          setDiasColheita(String(info.dias));
                          setDiasOrigem(info.origem);
                        }
                        const nextColheita =
                          allowColheita && formData.data_plantio
                            ? addDaysToIsoDate(formData.data_plantio, info.dias)
                            : formData.data_colheita_prevista;
                        setFormData({
                          ...formData,
                          cultura: newCropId,
                          variedade: allowVar ? "" : formData.variedade,
                          data_colheita_prevista: nextColheita,
                        });
                      } else {
                        if (allowColheita) {
                          setDiasColheita("");
                          setDiasOrigem("");
                        }
                        setFormData({
                          ...formData,
                          cultura: "",
                          variedade: allowVar ? "" : formData.variedade,
                        });
                      }
                    }}
                    className="h-9 w-full"
                  />
                </div>

                {/* Variedade */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <Label className="text-xs font-semibold">
                      Variedade da Cultura
                    </Label>
                    <a
                      href="/variedades"
                      target="_blank"
                      rel="noreferrer"
                      className="text-[10px] text-primary hover:underline font-semibold"
                      title="Cadastrar nova variedade em outra aba"
                    >
                      + Nova Variedade
                    </a>
                  </div>
                  <SearchableFilterSelect
                    label="Variedade"
                    placeholder={formData.cultura ? "Selecione a variedade..." : "Selecione a cultura primeiro..."}
                    searchPlaceholder="Buscar variedade..."
                    icon={<Dna className="size-3.5 text-muted-foreground" />}
                    singleSelect={true}
                    hideAllOption={true}
                    options={variedades
                      .filter((v) => !formData.cultura || v.cultura === formData.cultura)
                      .map((v) => ({ id: v.id, label: v.descricao }))}
                    selectedIds={formData.variedade ? [formData.variedade] : []}
                    onChange={(ids) => {
                      const newVarId = ids[0] || "";
                      const allowColheita = canEditModalField("data_colheita_prevista");
                      const info = resolveDiasColheitaInfo(formData.cultura, newVarId);
                      if (allowColheita) {
                        setDiasColheita(String(info.dias));
                        setDiasOrigem(info.origem);
                      }
                      const nextColheita =
                        allowColheita && formData.data_plantio
                          ? addDaysToIsoDate(formData.data_plantio, info.dias)
                          : formData.data_colheita_prevista;
                      setFormData({
                        ...formData,
                        variedade: newVarId,
                        data_colheita_prevista: nextColheita,
                      });
                    }}
                    className="h-9 w-full"
                    disabled={!formData.cultura || !canEditModalField("variedade")}
                  />
                </div>

                {/* Parceiro Agrícola (Opcional) */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <Label className="text-xs font-semibold">
                      Parceiro Agrícola (Opcional)
                    </Label>
                    <a
                      href="/parceiros"
                      target="_blank"
                      rel="noreferrer"
                      className="text-[10px] text-primary hover:underline font-semibold"
                      title="Cadastrar parceiro em outra aba"
                    >
                      + Novo Parceiro
                    </a>
                  </div>
                  <SearchableFilterSelect
                    label="Parceiro"
                    placeholder="Selecione o parceiro (se houver)..."
                    searchPlaceholder="Buscar parceiro..."
                    icon={<Handshake className="size-3.5 text-muted-foreground" />}
                    singleSelect={true}
                    hideAllOption={true}
                    options={partners.map((p) => ({
                      id: p.id,
                      label: p.nome,
                      badge: p.cpf_cnpj ? p.cpf_cnpj.slice(-6) : undefined,
                    }))}
                    selectedIds={formData.parceiro ? [formData.parceiro] : []}
                    onChange={(ids) => setFormData({ ...formData, parceiro: ids[0] || "" })}
                    disabled={!canEditModalField("parceiro")}
                    className="h-9 w-full"
                  />
                </div>

                {/* Fazenda */}
                <div className="space-y-1">
                  <Label htmlFor="form-fazenda" className="text-xs font-semibold">
                    Fazenda *
                  </Label>
                  <SearchableFilterSelect
                    id="form-fazenda"
                    label="Fazenda"
                    placeholder="Selecione uma fazenda..."
                    searchPlaceholder="Buscar fazenda..."
                    icon={<MapPin className="size-3.5 text-muted-foreground" />}
                    singleSelect={true}
                    hideAllOption={true}
                    options={farmOptions}
                    selectedIds={formData.fazenda ? [formData.fazenda] : []}
                    onChange={(ids) => setFormData({ ...formData, fazenda: ids[0] || "", talhao: "", pivo: "" })}
                    disabled={!canEditModalField("pivo_talhao")}
                    className="h-9 w-full"
                  />
                </div>

                {/* Talhão de Cultivo - sempre visível buscando dos talhões cadastrados */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="form-talhao" className="text-xs font-semibold">
                      Talhão de Cultivo *
                    </Label>
                    <a
                      href="/pivos-talhao"
                      target="_blank"
                      rel="noreferrer"
                      className="text-[10px] text-primary hover:underline font-semibold"
                      title="Acessar Cadastro de Talhões em outra aba"
                    >
                      + Novo Talhão
                    </a>
                  </div>
                  <SearchableFilterSelect
                    id="form-talhao"
                    label="Talhão"
                    placeholder="Selecione o talhão..."
                    searchPlaceholder="Buscar talhão..."
                    icon={<Layers className="size-3.5 text-muted-foreground" />}
                    singleSelect={true}
                    hideAllOption={true}
                    options={pivotTalhaoOptions}
                    selectedIds={formData.talhao ? [formData.talhao] : []}
                    onChange={(ids) => handlePivotTalhaoChange(ids[0] || "")}
                    disabled={!canEditModalField("pivo_talhao")}
                    className="h-9 w-full"
                  />
                  {filteredPivotsTalhao.length === 0 && (
                    <p className="text-[10px] text-amber-600 dark:text-amber-400">
                      Nenhum talhão cadastrado{formData.fazenda ? " nesta fazenda" : ""}. Acesse a aba Talhões para cadastrar ou sincronizar via API externa.
                    </p>
                  )}
                  {selectedPivotTalhao && (
                    <div className="rounded-md bg-muted/40 border border-border/60 p-2 text-[11px] text-muted-foreground flex flex-wrap items-center justify-between gap-1.5 mt-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-semibold text-foreground">{selectedPivotTalhao.codigo}</span>
                        {selectedPivotTalhao.descricao && selectedPivotTalhao.descricao !== selectedPivotTalhao.codigo && (
                          <span>· {selectedPivotTalhao.descricao}</span>
                        )}
                        {selectedPivotTalhao.pivo_fisico_codigo && (
                          <span>· Talhão Físico: <strong className="text-foreground">{selectedPivotTalhao.pivo_fisico_codigo}</strong></span>
                        )}
                      </div>
                      {selectedPivotTalhao.area_ha ? (
                        <span className="font-medium text-foreground bg-background px-1.5 py-0.5 rounded border border-border/40 text-[10px]">
                          Capacidade: {selectedPivotTalhao.area_ha} ha
                        </span>
                      ) : null}
                    </div>
                  )}
                </div>

                {/* Área planejada */}
                <div className="space-y-1">
                  <Label htmlFor="area_planejada_ha" className="text-xs font-semibold">
                    Área Planejada (ha) *
                  </Label>
                  <Input
                    id="area_planejada_ha"
                    type="number"
                    step="0.01"
                    min="0.01"
                    placeholder="Ex: 85.50"
                    value={formData.area_planejada_ha}
                    disabled={!canEditModalField("area_planejada_ha")}
                    onChange={(e) => setFormData({ ...formData, area_planejada_ha: e.target.value })}
                    className="text-xs h-9 disabled:opacity-60"
                    required
                  />
                </div>
              </div>
            </div>

            {/* SEÇÃO 2: DATAS */}
            <div className="space-y-3">
              <div className="flex items-center gap-2 pb-1 border-b border-border">
                <Calendar className="size-4 text-primary" />
                <h3 className="text-xs font-bold uppercase tracking-wider text-foreground">
                  2. Cronograma de Plantio e Colheita
                </h3>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                {/* Data Prevista de Plantio */}
                <div className="space-y-1">
                  <Label htmlFor="data_plantio" className="text-xs font-semibold">
                    Previsão de Plantio *
                  </Label>
                  <Input
                    id="data_plantio"
                    type="date"
                    value={formData.data_plantio}
                    disabled={!canEditModalField("data_plantio")}
                    onChange={(e) => {
                      const val = e.target.value;
                      const allowColheita = canEditModalField("data_colheita_prevista");
                      if (val && allowColheita) {
                        let currentDias = parseInt(diasColheita, 10);
                        if (isNaN(currentDias) || currentDias <= 0) {
                          const info = resolveDiasColheitaInfo(formData.cultura, formData.variedade);
                          currentDias = info.dias;
                          setDiasColheita(String(info.dias));
                          setDiasOrigem(info.origem);
                        }
                        setFormData({
                          ...formData,
                          data_plantio: val,
                          data_colheita_prevista: addDaysToIsoDate(val, currentDias),
                        });
                      } else if (allowColheita) {
                        setFormData({ ...formData, data_plantio: "", data_colheita_prevista: "" });
                      } else {
                        setFormData({ ...formData, data_plantio: val });
                      }
                    }}
                    className="text-xs h-9 disabled:opacity-60"
                    required
                  />
                </div>

                {/* Dias para Colheita (Bidirecional) */}
                <div className="space-y-1">
                  <Label htmlFor="dias_colheita_modal" className="text-xs font-semibold flex items-center justify-between">
                    <span>Dias para Colheita</span>
                    {diasOrigem && (
                      <span className="text-[10px] font-semibold px-1.5 py-0.2 rounded bg-primary/10 text-primary">
                        {diasOrigem}
                      </span>
                    )}
                  </Label>
                  <Input
                    id="dias_colheita_modal"
                    type="number"
                    min={0}
                    max={1000}
                    placeholder="Ex: 120"
                    value={diasColheita}
                    disabled={!canEditModalField("data_colheita_prevista")}
                    onChange={(e) => {
                      const val = e.target.value;
                      setDiasColheita(val);
                      setDiasOrigem("Manual");
                      const parsed = parseInt(val, 10);
                      if (!isNaN(parsed) && parsed >= 0 && formData.data_plantio) {
                        setFormData({
                          ...formData,
                          data_colheita_prevista: addDaysToIsoDate(formData.data_plantio, parsed),
                        });
                      }
                    }}
                    className="text-xs h-9 font-mono font-semibold disabled:opacity-60"
                  />
                </div>

                {/* Data Prevista de Colheita */}
                <div className="space-y-1">
                  <Label htmlFor="data_colheita_prevista" className="text-xs font-semibold">
                    Previsão de Colheita *
                  </Label>
                  <Input
                    id="data_colheita_prevista"
                    type="date"
                    value={formData.data_colheita_prevista}
                    disabled={!canEditModalField("data_colheita_prevista")}
                    onChange={(e) => {
                      const val = e.target.value;
                      setFormData({ ...formData, data_colheita_prevista: val });
                      if (val && formData.data_plantio) {
                        const diff = diffDaysBetweenIsoDates(formData.data_plantio, val);
                        if (diff !== null) {
                          setDiasColheita(String(diff));
                          setDiasOrigem("Manual");
                        }
                      }
                    }}
                    className="text-xs h-9 disabled:opacity-60"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {/* Data Real de Plantio */}
                <div className="space-y-1">
                  <Label htmlFor="data_plantio_real" className="text-xs font-semibold text-muted-foreground flex items-center justify-between">
                    <span>Plantio Realizado</span>
                    <span className="text-[10px] font-normal">Opcional</span>
                  </Label>
                  <Input
                    id="data_plantio_real"
                    type="date"
                    value={formData.data_plantio_real}
                    disabled={!canEditModalField("data_plantio_real")}
                    onChange={(e) => setFormData({ ...formData, data_plantio_real: e.target.value })}
                    className="text-xs h-9 disabled:opacity-60"
                  />
                </div>

                {/* Data Real de Colheita */}
                <div className="space-y-1">
                  <Label htmlFor="data_colheita_real" className="text-xs font-semibold text-muted-foreground flex items-center justify-between">
                    <span>Colheita Realizada</span>
                    <span className="text-[10px] font-normal">Opcional</span>
                  </Label>
                  <Input
                    id="data_colheita_real"
                    type="date"
                    value={formData.data_colheita_real}
                    disabled={!canEditModalField("data_colheita_real")}
                    onChange={(e) => setFormData({ ...formData, data_colheita_real: e.target.value })}
                    className="text-xs h-9 disabled:opacity-60"
                  />
                </div>
              </div>
            </div>

            {/* SEÇÃO 3: INFORMAÇÕES COMPLEMENTARES */}
            <div className="space-y-3">
              <div className="flex items-center gap-2 pb-1 border-b border-border">
                <CircleDot className="size-4 text-primary" />
                <h3 className="text-xs font-bold uppercase tracking-wider text-foreground">
                  3. Informações Complementares
                </h3>
              </div>

              {/* Status do Planejamento */}
              <div className="space-y-1">
                <Label htmlFor="status_plano" className="text-xs font-semibold flex items-center gap-1">
                  <span>Status do Planejamento</span>
                  {!canEditModalField("status") && <Lock className="size-3 text-amber-500" />}
                </Label>
                <Select
                  value={formData.status}
                  onValueChange={(val) =>
                    setFormData({ ...formData, status: val as CropPlanStatus })
                  }
                  disabled={!canEditModalField("status")}
                >
                  <SelectTrigger id="status_plano" className="h-9 text-xs disabled:opacity-60">
                    <SelectValue placeholder="Selecione o status..." />
                  </SelectTrigger>
                  <SelectContent>
                    {modalStatusOptions.map((opt) => (
                      <SelectItem key={opt.id} value={opt.id}>
                        {opt.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {/* Observações */}
              <div className="space-y-1">
                <Label htmlFor="observacoes" className="text-xs font-semibold flex items-center gap-1">
                  <span>Observações Operacionais</span>
                  {!canEditModalField("observacoes") && <Lock className="size-3 text-amber-500" />}
                </Label>
                <Textarea
                  id="observacoes"
                  placeholder="Observações agronômicas, variedade de semente, manejo de solo..."
                  value={formData.observacoes}
                  disabled={!canEditModalField("observacoes")}
                  onChange={(e) => setFormData({ ...formData, observacoes: e.target.value })}
                  rows={2}
                  className="resize-none text-xs disabled:opacity-60"
                />
              </div>
            </div>

            <DialogFooter className="gap-2 sm:gap-2 pt-3 border-t border-border">
              <Button variant="outline" size="sm" type="button" onClick={onClose} disabled={isSubmitting}>
                Cancelar
              </Button>
              {!isEditing && (
                <Button
                  variant="secondary"
                  size="sm"
                  type="button"
                  onClick={() => executeSave(true)}
                  disabled={isSubmitting || modalStatusOptions.length === 0}
                  className="text-xs"
                >
                  Salvar e cadastrar outro
                </Button>
              )}
              <Button
                variant="default"
                size="sm"
                type="submit"
                disabled={isSubmitting || isEditingLockedCompletely || (!isEditing && modalStatusOptions.length === 0)}
                className="text-xs"
              >
                {isSubmitting ? "Gravando..." : "Salvar"}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
