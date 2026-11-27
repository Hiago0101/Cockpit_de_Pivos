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
    ])
      .then(([cData, sData, cicData, fData, ptData, pData, vData, partData]) => {
        if (cancelled) return;
        setCrops(cData);
        setSeasons(sData);
        setCiclos(cicData);
        setFarms(fData);
        setPivotsTalhao(ptData);
        setPivots(pData);
        setVariedades(vData);
        setPartners(partData);
      })
      .finally(() => {
        if (!cancelled) setIsLoadingCatalogs(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen]);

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
        talhao: planToEdit.pivo_talhao || planToEdit.talhao || "",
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
  if (selectedSeason && formData.data_plantio && selectedSeason.data_inicio && formData.data_plantio < selectedSeason.data_inicio) {
    validationWarnings.push(`Plantio (${formData.data_plantio}) anterior ao início da safra (${selectedSeason.data_inicio}).`);
  }
  if (selectedSeason && formData.data_colheita_prevista && selectedSeason.data_fim && formData.data_colheita_prevista > selectedSeason.data_fim) {
    validationWarnings.push(`Colheita (${formData.data_colheita_prevista}) posterior ao término da safra (${selectedSeason.data_fim}).`);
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
    if (!formData.talhao) {
      setError("Selecione o Talhão de Cultivo como unidade de planejamento.");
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
      pivo_talhao: formData.talhao || null,
      talhao: selectedPivotTalhao?.pivo_fisico || null,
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
              : "Defina a cultura, safra, unidade de plantio (pivô ou talhão) e os marcos cronológicos."}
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
                1. Identificação da Unidade e Cultura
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
                  onChange={(ids) => setFormData({ ...formData, cultura: ids[0] || "", variedade: "" })}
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
                  onChange={(ids) => setFormData({ ...formData, variedade: ids[0] || "" })}
                  className="h-9 w-full"
                  disabled={!formData.cultura}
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
                  className="h-9 w-full"
                />
              </div>

              {/* Fazenda */}
              <div className="space-y-1">
                <Label htmlFor="form-fazenda" className="text-xs font-semibold">
                  Fazenda / Filial *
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
                  className="h-9 w-full"
                />
                {filteredPivotsTalhao.length === 0 && (
                  <p className="text-[10px] text-amber-600 dark:text-amber-400">
                    Nenhum talhão cadastrado{formData.fazenda ? " nesta fazenda" : ""}. Acesse a aba Talhões para cadastrar ou sincronizar com o PIMS.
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
                  onChange={(e) => setFormData({ ...formData, area_planejada_ha: e.target.value })}
                  className="text-xs h-9"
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

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {/* Data Prevista de Plantio */}
              <div className="space-y-1">
                <Label htmlFor="data_plantio" className="text-xs font-semibold">
                  Previsão de Plantio *
                </Label>
                <Input
                  id="data_plantio"
                  type="date"
                  value={formData.data_plantio}
                  onChange={(e) => setFormData({ ...formData, data_plantio: e.target.value })}
                  className="text-xs h-9"
                  required
                />
              </div>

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
                  onChange={(e) => setFormData({ ...formData, data_plantio_real: e.target.value })}
                  className="text-xs h-9"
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
                  onChange={(e) => setFormData({ ...formData, data_colheita_prevista: e.target.value })}
                  className="text-xs h-9"
                  required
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
                  onChange={(e) => setFormData({ ...formData, data_colheita_real: e.target.value })}
                  className="text-xs h-9"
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
              <Label htmlFor="status_plano" className="text-xs font-semibold">
                Status do Planejamento
              </Label>
              <Select
                value={formData.status}
                onValueChange={(val) =>
                  setFormData({ ...formData, status: val as CropPlanStatus })
                }
              >
                <SelectTrigger id="status_plano" className="h-9 text-xs">
                  <SelectValue placeholder="Selecione o status..." />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="RASCUNHO">Rascunho</SelectItem>
                  <SelectItem value="PLANEJADO">Planejado</SelectItem>
                  <SelectItem value="FINALIZADO">Plantado</SelectItem>
                  <SelectItem value="COLHIDO">Colhido</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {/* Observações */}
            <div className="space-y-1">
              <Label htmlFor="observacoes" className="text-xs font-semibold">
                Observações Operacionais
              </Label>
              <Textarea
                id="observacoes"
                placeholder="Observações agronômicas, variedade de semente, manejo de solo..."
                value={formData.observacoes}
                onChange={(e) => setFormData({ ...formData, observacoes: e.target.value })}
                rows={2}
                className="resize-none text-xs"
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
                disabled={isSubmitting}
                className="text-xs"
              >
                Salvar e cadastrar outro
              </Button>
            )}
            <Button variant="default" size="sm" type="submit" disabled={isSubmitting} className="text-xs">
              {isSubmitting ? "Gravando..." : "Salvar"}
            </Button>
          </DialogFooter>
        </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
