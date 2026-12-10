import React, { useEffect, useMemo, useState } from "react";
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
import { Checkbox } from "@/components/ui/checkbox";
import { SearchableFilterSelect } from "@/components/common/SearchableFilterSelect";
import { StatusBadge } from "./StatusBadge";
import {
  api,
  type PlanningEditRule,
  type PlanningFieldCatalogItem,
  type PlanningStatusCatalogItem,
  type PlanningStatusPermissionsConfig,
  type PlanningTargetGroupOption,
  type PlanningTargetUserOption,
} from "@/services/api";
import { toast } from "sonner";
import {
  ShieldCheck,
  Users,
  User as UserIcon,
  Plus,
  Trash2,
  Loader2,
  Info,
  AlertTriangle,
  Edit3,
  PlusCircle,
  ArrowRight,
  CheckCircle2,
  Lock,
} from "lucide-react";

interface PlanningPermissionsModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved?: () => void;
}

const DEFAULT_STATUS_CATALOG: PlanningStatusCatalogItem[] = [
  { codigo: "RASCUNHO", rotulo: "Rascunho" },
  { codigo: "PLANEJADO", rotulo: "Planejado" },
  { codigo: "FINALIZADO", rotulo: "Plantado" },
  { codigo: "COLHIDO", rotulo: "Colhido" },
  { codigo: "CANCELADO", rotulo: "Cancelado" },
];

function createEmptyConfig(statuses: PlanningStatusCatalogItem[]): PlanningStatusPermissionsConfig {
  const emptyBindings = () =>
    Object.fromEntries(statuses.map((s) => [s.codigo, { grupos: [], usuarios: [] }]));
  return {
    ativo: false,
    inclusao_por_status: emptyBindings(),
    regras_alteracao: [],
    exclusao_por_status: emptyBindings(),
  };
}

export function PlanningPermissionsModal({
  open,
  onOpenChange,
  onSaved,
}: PlanningPermissionsModalProps) {
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [activeTab, setActiveTab] = useState<"inclusao" | "alteracao" | "exclusao">("inclusao");

  const [catalogoStatus, setCatalogoStatus] = useState<PlanningStatusCatalogItem[]>(DEFAULT_STATUS_CATALOG);
  const [catalogoCampos, setCatalogoCampos] = useState<PlanningFieldCatalogItem[]>([]);
  const [grupos, setGrupos] = useState<PlanningTargetGroupOption[]>([]);
  const [usuarios, setUsuarios] = useState<PlanningTargetUserOption[]>([]);
  const [config, setConfig] = useState<PlanningStatusPermissionsConfig>(() =>
    createEmptyConfig(DEFAULT_STATUS_CATALOG)
  );

  // Estado da aba Alteração & Campos (suporta múltiplos grupos e usuários por regra)
  const [selectedEditStatus, setSelectedEditStatus] = useState<string>("RASCUNHO");
  const [newRuleGrupoIds, setNewRuleGrupoIds] = useState<string[]>([]);
  const [newRuleUsuarioIds, setNewRuleUsuarioIds] = useState<string[]>([]);

  const normalizeRule = (r: PlanningEditRule): PlanningEditRule => {
    const grupos = Array.isArray(r.grupos) ? [...r.grupos] : [];
    const usuarios = Array.isArray(r.usuarios) ? [...r.usuarios] : [];
    if (r.alvo_id) {
      if (r.alvo_tipo === "grupo" && !grupos.includes(r.alvo_id)) grupos.push(r.alvo_id);
      if (r.alvo_tipo === "usuario" && !usuarios.includes(r.alvo_id)) usuarios.push(r.alvo_id);
    }
    return {
      ...r,
      grupos,
      usuarios,
    };
  };

  const loadConfig = async () => {
    setLoading(true);
    try {
      const res = await api.getPlanningPermissionsConfig();
      const sts = res.catalogo_status?.length ? res.catalogo_status : DEFAULT_STATUS_CATALOG;
      setCatalogoStatus(sts);
      setCatalogoCampos(res.catalogo_campos || []);
      setGrupos(res.grupos || []);
      setUsuarios(res.usuarios || []);
      const loadedCfg = res.config || createEmptyConfig(sts);
      setConfig({
        ...loadedCfg,
        regras_alteracao: (loadedCfg.regras_alteracao || []).map(normalizeRule),
      });
      if (sts.length > 0 && !sts.some((s) => s.codigo === selectedEditStatus)) {
        setSelectedEditStatus(sts[0]!.codigo);
      }
    } catch (err: any) {
      toast.error(err?.message || "Erro ao carregar permissões específicas do Planejamento.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (open) {
      setNewRuleGrupoIds([]);
      setNewRuleUsuarioIds([]);
      loadConfig();
    }
  }, [open]);

  // Alvos elegíveis por ação (respeitando estritamente o grupo padrão em Administração > Grupos)
  const gruposIncluir = useMemo(() => grupos.filter((g) => g.pode_incluir), [grupos]);
  const usuariosIncluir = useMemo(() => usuarios.filter((u) => u.pode_incluir), [usuarios]);

  const gruposAlterar = useMemo(() => grupos.filter((g) => g.pode_alterar), [grupos]);
  const usuariosAlterar = useMemo(() => usuarios.filter((u) => u.pode_alterar), [usuarios]);

  const gruposExcluir = useMemo(() => grupos.filter((g) => g.pode_excluir), [grupos]);
  const usuariosExcluir = useMemo(() => usuarios.filter((u) => u.pode_excluir), [usuarios]);

  const groupById = useMemo(() => new Map(grupos.map((g) => [g.id, g])), [grupos]);
  const userById = useMemo(() => new Map(usuarios.map((u) => [u.id, u])), [usuarios]);

  const toGroupFilterOptions = (list: PlanningTargetGroupOption[]) =>
    list.map((g) => ({ id: g.id, label: g.nome }));

  const toUserFilterOptions = (list: PlanningTargetUserOption[]) =>
    list.map((u) => ({
      id: u.id,
      label: u.nome,
      sublabel: u.grupo_nome ? `${u.grupo_nome}${u.email ? ` · ${u.email}` : ""}` : u.email || u.username,
    }));

  // Atualiza inclusão ou exclusão por status
  const handleUpdateStatusBinding = (
    section: "inclusao_por_status" | "exclusao_por_status",
    statusCode: string,
    targetField: "grupos" | "usuarios",
    ids: string[]
  ) => {
    setConfig((prev) => {
      const currentSection = prev[section] || {};
      const currentEntry = currentSection[statusCode] || { grupos: [], usuarios: [] };
      return {
        ...prev,
        [section]: {
          ...currentSection,
          [statusCode]: {
            ...currentEntry,
            [targetField]: ids,
          },
        },
      };
    });
  };

  // Regras de alteração filtradas pelo status selecionado
  const rulesForSelectedStatus = useMemo(
    () => config.regras_alteracao.filter((r) => r.status === selectedEditStatus),
    [config.regras_alteracao, selectedEditStatus]
  );

  const alterarGroupOptions = useMemo(
    () => toGroupFilterOptions(gruposAlterar),
    [gruposAlterar]
  );

  const alterarUserOptions = useMemo(
    () => toUserFilterOptions(usuariosAlterar),
    [usuariosAlterar]
  );

  const handleAddEditRule = () => {
    if (newRuleGrupoIds.length === 0 && newRuleUsuarioIds.length === 0) {
      toast.warning("Selecione ao menos um grupo ou usuário para criar a regra de alteração.");
      return;
    }
    const newRule: PlanningEditRule = {
      id: `tmp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      status: selectedEditStatus,
      grupos: [...newRuleGrupoIds],
      usuarios: [...newRuleUsuarioIds],
      todos_campos: false,
      campos: [],
      status_destino: [],
    };
    setConfig((prev) => ({
      ...prev,
      regras_alteracao: [...prev.regras_alteracao, newRule],
    }));
    setNewRuleGrupoIds([]);
    setNewRuleUsuarioIds([]);
  };

  const handleRemoveEditRule = (ruleId: string) => {
    setConfig((prev) => ({
      ...prev,
      regras_alteracao: prev.regras_alteracao.filter((r) => r.id !== ruleId),
    }));
  };

  const handleUpdateEditRule = (
    ruleId: string,
    updater: (rule: PlanningEditRule) => PlanningEditRule
  ) => {
    setConfig((prev) => ({
      ...prev,
      regras_alteracao: prev.regras_alteracao.map((r) => (r.id === ruleId ? updater(r) : r)),
    }));
  };

  const handleToggleFieldInRule = (ruleId: string, campo: string) => {
    handleUpdateEditRule(ruleId, (rule) => {
      const exists = rule.campos.includes(campo);
      const nextCampos = exists
        ? rule.campos.filter((c) => c !== campo)
        : [...rule.campos, campo];
      return {
        ...rule,
        todos_campos: false,
        campos: nextCampos,
        status_destino: nextCampos.includes("status") ? rule.status_destino : [],
      };
    });
  };

  const handleToggleTargetStatusInRule = (ruleId: string, destCode: string) => {
    handleUpdateEditRule(ruleId, (rule) => {
      const exists = rule.status_destino.includes(destCode);
      return {
        ...rule,
        status_destino: exists
          ? rule.status_destino.filter((s) => s !== destCode)
          : [...rule.status_destino, destCode],
      };
    });
  };

  const handleSave = async () => {
    // Valida se há regra de alteração criada sem grupo/usuário vinculado
    const regraSemAlvo = config.regras_alteracao.find(
      (r) => (r.grupos?.length || 0) === 0 && (r.usuarios?.length || 0) === 0
    );
    if (regraSemAlvo) {
      const stLabel =
        catalogoStatus.find((s) => s.codigo === regraSemAlvo.status)?.rotulo ||
        regraSemAlvo.status;
      toast.warning(
        `Vincule ao menos um grupo ou usuário na regra de alteração do status "${stLabel}" (ou remova a regra vazia).`
      );
      setActiveTab("alteracao");
      setSelectedEditStatus(regraSemAlvo.status);
      return;
    }

    // Valida se há regra de alteração criada sem nenhum campo marcado
    const regraSemCampo = config.regras_alteracao.find(
      (r) => !r.todos_campos && r.campos.length === 0
    );
    if (regraSemCampo) {
      const stLabel =
        catalogoStatus.find((s) => s.codigo === regraSemCampo.status)?.rotulo ||
        regraSemCampo.status;
      toast.warning(
        `Selecione ao menos um campo editável (ou marque "Todos os campos") na regra de alteração do status "${stLabel}".`
      );
      setActiveTab("alteracao");
      setSelectedEditStatus(regraSemCampo.status);
      return;
    }

    setSaving(true);
    try {
      const res = await api.updatePlanningPermissionsConfig(config);
      setConfig({
        ...res.config,
        regras_alteracao: (res.config.regras_alteracao || []).map(normalizeRule),
      });
      setGrupos(res.grupos || []);
      setUsuarios(res.usuarios || []);
      toast.success("Permissões específicas do Planejamento salvas com sucesso.");
      if (onSaved) onSaved();
      onOpenChange(false);
    } catch (err: any) {
      toast.error(err?.message || "Erro ao salvar permissões do Planejamento.");
    } finally {
      setSaving(false);
    }
  };

  const countStatusBindings = (section: "inclusao_por_status" | "exclusao_por_status") => {
    const map = config[section] || {};
    return Object.values(map).reduce(
      (acc, entry) => acc + (entry?.grupos?.length || 0) + (entry?.usuarios?.length || 0),
      0
    );
  };

  const inclusaoTotalCount = countStatusBindings("inclusao_por_status");
  const exclusaoTotalCount = countStatusBindings("exclusao_por_status");
  const alteracaoTotalCount = config.regras_alteracao.length;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl w-[95vw] max-h-[90vh] p-0 overflow-hidden rounded-2xl border border-border bg-card shadow-2xl flex flex-col">
        {/* Cabeçalho */}
        <DialogHeader className="p-4 sm:p-5 border-b border-border/80 bg-muted/20 shrink-0">
          <div className="flex items-start justify-between gap-3 pr-6">
            <div className="flex items-start gap-3">
              <div className="grid size-10 place-items-center rounded-xl bg-primary/10 border border-primary/20 text-primary shrink-0 mt-0.5">
                <ShieldCheck className="size-5" />
              </div>
              <div>
                <DialogTitle className="text-base sm:text-lg font-bold text-foreground">
                  Permissões Específicas do Planejamento
                </DialogTitle>
                <DialogDescription className="text-xs text-muted-foreground mt-0.5">
                  Configure por status quem pode incluir, alterar (por campo) e excluir planejamentos. As regras refinam o que já está liberado em{" "}
                  <strong className="text-foreground">Administração &gt; Grupos</strong>.
                </DialogDescription>
              </div>
            </div>
          </div>
        </DialogHeader>

        {loading ? (
          <div className="flex-1 py-20 flex flex-col items-center justify-center gap-2 text-xs text-muted-foreground">
            <Loader2 className="size-6 animate-spin text-primary" />
            <span>Carregando configuração de permissões...</span>
          </div>
        ) : (
          <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
            {/* Switch Mestre */}
            <div
              className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border p-3.5 transition-colors ${
                config.ativo
                  ? "border-primary/40 bg-primary/5"
                  : "border-border bg-muted/20"
              }`}
            >
              <div className="space-y-0.5">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-bold text-foreground">
                    Ativar controle de permissões por status
                  </span>
                  <Badge
                    variant={config.ativo ? "default" : "secondary"}
                    className="text-[10px] font-bold"
                  >
                    {config.ativo ? "Ativo" : "Inativo"}
                  </Badge>
                </div>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  {config.ativo
                    ? "Usuários não-administradores seguem as regras abaixo além da permissão padrão do grupo. Administradores mantêm acesso total."
                    : "Enquanto desativado, vale apenas a matriz padrão de Administração > Grupos sem restrição por status ou campo."}
                </p>
              </div>

              <button
                type="button"
                onClick={() => setConfig((prev) => ({ ...prev, ativo: !prev.ativo }))}
                className={`inline-flex h-6 w-11 shrink-0 items-center rounded-full p-0.5 transition-colors cursor-pointer ${
                  config.ativo ? "bg-primary justify-end" : "bg-muted-foreground/30 justify-start"
                }`}
                aria-label="Ativar controle de permissões por status"
              >
                <span className="size-5 rounded-full bg-white shadow-sm" />
              </button>
            </div>

            {/* Abas: Inclusão / Alteração & Campos / Exclusão */}
            <div className="flex flex-wrap items-center gap-1.5 border-b border-border pb-2">
              <button
                type="button"
                onClick={() => setActiveTab("inclusao")}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                  activeTab === "inclusao"
                    ? "bg-primary text-primary-foreground shadow-xs"
                    : "bg-muted/40 text-muted-foreground hover:bg-muted hover:text-foreground"
                }`}
              >
                <PlusCircle className="size-3.5" />
                <span>Inclusão por Status</span>
                <Badge
                  variant="secondary"
                  className={`text-[10px] px-1.5 py-0 ${
                    activeTab === "inclusao" ? "bg-white/20 text-primary-foreground" : ""
                  }`}
                >
                  {inclusaoTotalCount}
                </Badge>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab("alteracao")}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                  activeTab === "alteracao"
                    ? "bg-primary text-primary-foreground shadow-xs"
                    : "bg-muted/40 text-muted-foreground hover:bg-muted hover:text-foreground"
                }`}
              >
                <Edit3 className="size-3.5" />
                <span>Alteração &amp; Campos</span>
                <Badge
                  variant="secondary"
                  className={`text-[10px] px-1.5 py-0 ${
                    activeTab === "alteracao" ? "bg-white/20 text-primary-foreground" : ""
                  }`}
                >
                  {alteracaoTotalCount}
                </Badge>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab("exclusao")}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                  activeTab === "exclusao"
                    ? "bg-primary text-primary-foreground shadow-xs"
                    : "bg-muted/40 text-muted-foreground hover:bg-muted hover:text-foreground"
                }`}
              >
                <Trash2 className="size-3.5" />
                <span>Exclusão por Status</span>
                <Badge
                  variant="secondary"
                  className={`text-[10px] px-1.5 py-0 ${
                    activeTab === "exclusao" ? "bg-white/20 text-primary-foreground" : ""
                  }`}
                >
                  {exclusaoTotalCount}
                </Badge>
              </button>
            </div>

            {/* ABA 1: INCLUSÃO POR STATUS */}
            {activeTab === "inclusao" && (
              <div className="space-y-3">
                <div className="flex items-start gap-2 rounded-lg border border-blue-500/20 bg-blue-500/5 px-3 py-2 text-[11px] text-muted-foreground">
                  <Info className="size-4 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
                  <span>
                    Somente grupos e usuários com <strong className="text-foreground">Pode Incluir</strong> habilitado para Planejamento em{" "}
                    <strong className="text-foreground">Administração &gt; Grupos</strong> aparecem para seleção. Status sem vínculos ficam restritos a Administradores.
                  </span>
                </div>

                {gruposIncluir.length === 0 && usuariosIncluir.length === 0 ? (
                  <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-xs text-amber-900 dark:text-amber-200">
                    <AlertTriangle className="size-4 shrink-0 mt-0.5 text-amber-600" />
                    <div>
                      <p className="font-semibold">Nenhum grupo ou usuário elegível para inclusão</p>
                      <p className="mt-0.5 text-[11px] opacity-90">
                        Habilite a permissão <strong>Pode Incluir</strong> no módulo Planejamento em{" "}
                        <strong>Administração &gt; Grupos</strong> para os grupos desejados antes de configurar os status aqui.
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {catalogoStatus.map((st) => {
                      const entry = config.inclusao_por_status?.[st.codigo] || {
                        grupos: [],
                        usuarios: [],
                      };
                      const total = entry.grupos.length + entry.usuarios.length;

                      return (
                        <div
                          key={st.codigo}
                          className="rounded-xl border border-border bg-background/70 p-3.5 space-y-2.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <StatusBadge status={st.codigo} />
                              <span className="text-xs font-semibold text-foreground">
                                Quem pode incluir como {st.rotulo}
                              </span>
                            </div>
                            <span className="text-[11px] text-muted-foreground">
                              {total > 0 ? (
                                <span className="font-semibold text-primary">
                                  {entry.grupos.length} grupo(s) · {entry.usuarios.length} usuário(s)
                                </span>
                              ) : (
                                "Apenas Administradores"
                              )}
                            </span>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            <div className="space-y-1">
                              <span className="text-[11px] font-medium text-muted-foreground flex items-center gap-1">
                                <Users className="size-3" />
                                Grupos autorizados
                              </span>
                              <SearchableFilterSelect
                                label="Grupos"
                                placeholder="Selecionar grupos..."
                                searchPlaceholder="Buscar grupo..."
                                icon={<Users className="size-3.5 text-muted-foreground" />}
                                hideAllOption={true}
                                options={toGroupFilterOptions(gruposIncluir)}
                                selectedIds={entry.grupos}
                                onChange={(ids) =>
                                  handleUpdateStatusBinding(
                                    "inclusao_por_status",
                                    st.codigo,
                                    "grupos",
                                    ids
                                  )
                                }
                                disabled={gruposIncluir.length === 0}
                              />
                            </div>

                            <div className="space-y-1">
                              <span className="text-[11px] font-medium text-muted-foreground flex items-center gap-1">
                                <UserIcon className="size-3" />
                                Usuários específicos
                              </span>
                              <SearchableFilterSelect
                                label="Usuários"
                                placeholder="Selecionar usuários..."
                                searchPlaceholder="Buscar usuário..."
                                icon={<UserIcon className="size-3.5 text-muted-foreground" />}
                                hideAllOption={true}
                                options={toUserFilterOptions(usuariosIncluir)}
                                selectedIds={entry.usuarios}
                                onChange={(ids) =>
                                  handleUpdateStatusBinding(
                                    "inclusao_por_status",
                                    st.codigo,
                                    "usuarios",
                                    ids
                                  )
                                }
                                disabled={usuariosIncluir.length === 0}
                              />
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* ABA 2: ALTERAÇÃO E CAMPOS POR STATUS */}
            {activeTab === "alteracao" && (
              <div className="space-y-3.5">
                <div className="flex items-start gap-2 rounded-lg border border-blue-500/20 bg-blue-500/5 px-3 py-2 text-[11px] text-muted-foreground">
                  <Info className="size-4 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
                  <span>
                    Somente grupos e usuários com <strong className="text-foreground">Pode Alterar</strong> no grupo padrão ficam disponíveis. Caso um usuário tenha regra pelo Grupo e também regra individual no mesmo status, os campos autorizados são somados.
                  </span>
                </div>

                {/* Seletor de Status */}
                <div className="flex flex-wrap items-center gap-1.5">
                  {catalogoStatus.map((st) => {
                    const count = config.regras_alteracao.filter(
                      (r) => r.status === st.codigo
                    ).length;
                    const isSelected = selectedEditStatus === st.codigo;
                    return (
                      <button
                        key={st.codigo}
                        type="button"
                        onClick={() => {
                          setSelectedEditStatus(st.codigo);
                          setNewRuleGrupoIds([]);
                          setNewRuleUsuarioIds([]);
                        }}
                        className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                          isSelected
                            ? "border-primary bg-primary/10 text-primary shadow-2xs"
                            : "border-border bg-background text-muted-foreground hover:bg-muted/50 hover:text-foreground"
                        }`}
                      >
                        <span>{st.rotulo}</span>
                        <Badge
                          variant={count > 0 ? "default" : "secondary"}
                          className="text-[10px] px-1.5 py-0"
                        >
                          {count}
                        </Badge>
                      </button>
                    );
                  })}
                </div>

                {gruposAlterar.length === 0 && usuariosAlterar.length === 0 ? (
                  <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-xs text-amber-900 dark:text-amber-200">
                    <AlertTriangle className="size-4 shrink-0 mt-0.5 text-amber-600" />
                    <div>
                      <p className="font-semibold">Nenhum grupo ou usuário elegível para alteração</p>
                      <p className="mt-0.5 text-[11px] opacity-90">
                        Habilite a permissão <strong>Pode Alterar</strong> no módulo Planejamento em{" "}
                        <strong>Administração &gt; Grupos</strong> para os grupos desejados.
                      </p>
                    </div>
                  </div>
                ) : (
                  <>
                    {/* Barra para adicionar nova regra ao status selecionado (multi-seleção de grupos e usuários) */}
                    <div className="rounded-xl border border-dashed border-primary/40 bg-primary/[0.03] p-3 space-y-2.5">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <div className="min-w-0 space-y-1">
                          <span className="text-[11px] font-semibold text-muted-foreground block">
                            Grupos com permissão de alteração
                          </span>
                          <SearchableFilterSelect
                            label="Grupos"
                            allLabel="Nenhum grupo selecionado"
                            placeholder="Selecionar um ou mais grupos..."
                            searchPlaceholder="Pesquisar grupo..."
                            icon={<Users className="size-3.5 text-muted-foreground" />}
                            hideAllOption={true}
                            options={alterarGroupOptions}
                            selectedIds={newRuleGrupoIds}
                            onChange={setNewRuleGrupoIds}
                            disabled={alterarGroupOptions.length === 0}
                          />
                        </div>

                        <div className="min-w-0 space-y-1">
                          <span className="text-[11px] font-semibold text-muted-foreground block">
                            Usuários específicos com permissão de alteração
                          </span>
                          <SearchableFilterSelect
                            label="Usuários"
                            allLabel="Nenhum usuário selecionado"
                            placeholder="Selecionar um ou mais usuários..."
                            searchPlaceholder="Pesquisar usuário..."
                            icon={<UserIcon className="size-3.5 text-muted-foreground" />}
                            hideAllOption={true}
                            options={alterarUserOptions}
                            selectedIds={newRuleUsuarioIds}
                            onChange={setNewRuleUsuarioIds}
                            disabled={alterarUserOptions.length === 0}
                          />
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                        <span className="text-[11px] text-muted-foreground">
                          Selecione um ou vários grupos e/ou usuários que compartilharão os mesmos campos editáveis nesta regra.
                        </span>
                        <Button
                          type="button"
                          size="sm"
                          onClick={handleAddEditRule}
                          disabled={newRuleGrupoIds.length === 0 && newRuleUsuarioIds.length === 0}
                          className="h-8 px-3.5 gap-1.5 text-xs font-semibold cursor-pointer shrink-0"
                        >
                          <Plus className="size-3.5" />
                          Adicionar Regra
                          {newRuleGrupoIds.length + newRuleUsuarioIds.length > 0 && (
                            <Badge variant="secondary" className="text-[10px] px-1.5 py-0 ml-0.5">
                              {newRuleGrupoIds.length + newRuleUsuarioIds.length}
                            </Badge>
                          )}
                        </Button>
                      </div>
                    </div>

                    {/* Lista de Regras configuradas para o status selecionado */}
                    {rulesForSelectedStatus.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-border bg-muted/15 py-8 px-4 text-center space-y-1">
                        <Lock className="size-5 mx-auto text-muted-foreground/60" />
                        <p className="text-xs font-semibold text-foreground">
                          Nenhuma regra de alteração para{" "}
                          {catalogoStatus.find((s) => s.codigo === selectedEditStatus)?.rotulo}
                        </p>
                        <p className="text-[11px] text-muted-foreground">
                          Quando o controle estiver ativo, apenas Administradores poderão alterar planejamentos neste status.
                        </p>
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {rulesForSelectedStatus.map((rule, ruleIdx) => {
                          const ruleGrupos = rule.grupos || [];
                          const ruleUsuarios = rule.usuarios || [];
                          const totalAlvos = ruleGrupos.length + ruleUsuarios.length;
                          const canChangeStatusField =
                            rule.todos_campos || rule.campos.includes("status");

                          return (
                            <div
                              key={rule.id}
                              className="rounded-xl border border-border bg-background p-3.5 space-y-3 shadow-2xs"
                            >
                              {/* Cabeçalho da Regra com chips de grupos e usuários vinculados */}
                              <div className="flex flex-wrap items-start justify-between gap-2 pb-2.5 border-b border-border/60">
                                <div className="space-y-1.5 min-w-0 flex-1">
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <span className="text-xs font-bold text-foreground">
                                      Regra #{ruleIdx + 1}
                                    </span>
                                    <Badge variant="outline" className="text-[10px] py-0 bg-muted/40">
                                      {totalAlvos} vínculo(s)
                                    </Badge>
                                  </div>
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    {ruleGrupos.map((gid) => {
                                      const gObj = groupById.get(gid);
                                      return (
                                        <Badge
                                          key={`g-${gid}`}
                                          variant="outline"
                                          className="text-[11px] font-semibold bg-primary/10 text-primary border-primary/25 gap-1 py-0.5"
                                        >
                                          <Users className="size-3" />
                                          {gObj?.nome || `Grupo (${gid})`}
                                        </Badge>
                                      );
                                    })}
                                    {ruleUsuarios.map((uid) => {
                                      const uObj = userById.get(uid);
                                      return (
                                        <Badge
                                          key={`u-${uid}`}
                                          variant="outline"
                                          className="text-[11px] font-semibold bg-sky-500/10 text-sky-700 dark:text-sky-300 border-sky-500/25 gap-1 py-0.5"
                                        >
                                          <UserIcon className="size-3" />
                                          {uObj?.nome || `Usuário (${uid})`}
                                        </Badge>
                                      );
                                    })}
                                    {totalAlvos === 0 && (
                                      <span className="text-[11px] text-amber-600 dark:text-amber-400 font-medium">
                                        Selecione ao menos um grupo ou usuário abaixo
                                      </span>
                                    )}
                                  </div>
                                </div>

                                <div className="flex items-center gap-2 shrink-0">
                                  <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-foreground cursor-pointer select-none bg-muted/40 border border-border rounded-md px-2.5 py-1">
                                    <Checkbox
                                      checked={rule.todos_campos}
                                      onCheckedChange={(checked) => {
                                        const isAll = Boolean(checked);
                                        handleUpdateEditRule(rule.id, (r) => ({
                                          ...r,
                                          todos_campos: isAll,
                                          campos: isAll
                                            ? catalogoCampos.map((c) => c.campo)
                                            : [],
                                          status_destino: isAll ? r.status_destino : [],
                                        }));
                                      }}
                                    />
                                    <span>Todos os campos</span>
                                  </label>

                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => handleRemoveEditRule(rule.id)}
                                    className="h-7 w-7 p-0 text-muted-foreground hover:text-destructive hover:bg-destructive/10 cursor-pointer"
                                    title="Remover regra"
                                  >
                                    <Trash2 className="size-3.5" />
                                  </Button>
                                </div>
                              </div>

                              {/* Edição rápida dos Grupos e Usuários vinculados nesta regra */}
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                <div className="min-w-0 space-y-1">
                                  <span className="text-[11px] font-semibold text-muted-foreground block">
                                    Grupos vinculados nesta regra
                                  </span>
                                  <SearchableFilterSelect
                                    label="Grupos"
                                    allLabel="Nenhum grupo"
                                    placeholder="Selecionar grupos..."
                                    searchPlaceholder="Pesquisar grupo..."
                                    icon={<Users className="size-3.5 text-muted-foreground" />}
                                    hideAllOption={true}
                                    options={alterarGroupOptions}
                                    selectedIds={ruleGrupos}
                                    onChange={(ids) =>
                                      handleUpdateEditRule(rule.id, (r) => ({
                                        ...r,
                                        grupos: ids,
                                      }))
                                    }
                                    disabled={alterarGroupOptions.length === 0}
                                  />
                                </div>
                                <div className="min-w-0 space-y-1">
                                  <span className="text-[11px] font-semibold text-muted-foreground block">
                                    Usuários vinculados nesta regra
                                  </span>
                                  <SearchableFilterSelect
                                    label="Usuários"
                                    allLabel="Nenhum usuário"
                                    placeholder="Selecionar usuários..."
                                    searchPlaceholder="Pesquisar usuário..."
                                    icon={<UserIcon className="size-3.5 text-muted-foreground" />}
                                    hideAllOption={true}
                                    options={alterarUserOptions}
                                    selectedIds={ruleUsuarios}
                                    onChange={(ids) =>
                                      handleUpdateEditRule(rule.id, (r) => ({
                                        ...r,
                                        usuarios: ids,
                                      }))
                                    }
                                    disabled={alterarUserOptions.length === 0}
                                  />
                                </div>
                              </div>

                              {/* Grade de Campos Permitidos */}
                              <div className="space-y-1.5">
                                <div className="flex items-center justify-between">
                                  <span className="text-[11px] font-semibold text-muted-foreground">
                                    Campos liberados para alteração:
                                  </span>
                                  {!rule.todos_campos && (
                                    <div className="flex items-center gap-2 text-[11px]">
                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleUpdateEditRule(rule.id, (r) => ({
                                            ...r,
                                            todos_campos: false,
                                            campos: catalogoCampos.map((c) => c.campo),
                                          }))
                                        }
                                        className="text-primary hover:underline font-medium cursor-pointer"
                                      >
                                        Marcar todos
                                      </button>
                                      <span className="text-muted-foreground">·</span>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleUpdateEditRule(rule.id, (r) => ({
                                            ...r,
                                            todos_campos: false,
                                            campos: [],
                                            status_destino: [],
                                          }))
                                        }
                                        className="text-muted-foreground hover:text-foreground hover:underline cursor-pointer"
                                      >
                                        Limpar
                                      </button>
                                    </div>
                                  )}
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-1.5">
                                  {catalogoCampos.map((campoDef) => {
                                    const checked =
                                      rule.todos_campos || rule.campos.includes(campoDef.campo);
                                    return (
                                      <label
                                        key={campoDef.campo}
                                        className={`flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs transition-colors select-none ${
                                          rule.todos_campos
                                            ? "border-primary/25 bg-primary/5 text-foreground/80 cursor-default"
                                            : checked
                                              ? "border-primary/50 bg-primary/10 text-foreground font-medium cursor-pointer"
                                              : "border-border/70 bg-muted/15 text-muted-foreground hover:bg-muted/40 hover:text-foreground cursor-pointer"
                                        }`}
                                      >
                                        <Checkbox
                                          checked={checked}
                                          disabled={rule.todos_campos}
                                          onCheckedChange={() =>
                                            handleToggleFieldInRule(rule.id, campoDef.campo)
                                          }
                                        />
                                        <span className="truncate">{campoDef.rotulo}</span>
                                      </label>
                                    );
                                  })}
                                </div>
                              </div>

                              {/* Status de destino (quando o campo Status está liberado) */}
                              {canChangeStatusField && (
                                <div className="pt-2.5 border-t border-border/60 space-y-1.5">
                                  <div className="flex items-center justify-between gap-2 flex-wrap">
                                    <span className="text-[11px] font-semibold text-muted-foreground flex items-center gap-1">
                                      <ArrowRight className="size-3 text-primary" />
                                      Status de destino permitidos (opcional — vazio = qualquer status):
                                    </span>
                                    {rule.status_destino.length > 0 && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleUpdateEditRule(rule.id, (r) => ({
                                            ...r,
                                            status_destino: [],
                                          }))
                                        }
                                        className="text-[11px] text-muted-foreground hover:text-foreground hover:underline cursor-pointer"
                                      >
                                        Liberar todos
                                      </button>
                                    )}
                                  </div>
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    {catalogoStatus
                                      .filter((s) => s.codigo !== rule.status)
                                      .map((dest) => {
                                        const isDestSelected = rule.status_destino.includes(
                                          dest.codigo
                                        );
                                        return (
                                          <button
                                            key={dest.codigo}
                                            type="button"
                                            onClick={() =>
                                              handleToggleTargetStatusInRule(rule.id, dest.codigo)
                                            }
                                            className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                                              isDestSelected
                                                ? "border-primary bg-primary/15 text-primary"
                                                : "border-border bg-muted/20 text-muted-foreground hover:bg-muted/50 hover:text-foreground"
                                            }`}
                                          >
                                            {isDestSelected && (
                                              <CheckCircle2 className="size-3 shrink-0" />
                                            )}
                                            <span>{dest.rotulo}</span>
                                          </button>
                                        );
                                      })}
                                  </div>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </>
                )}
              </div>
            )}

            {/* ABA 3: EXCLUSÃO POR STATUS */}
            {activeTab === "exclusao" && (
              <div className="space-y-3">
                <div className="flex items-start gap-2 rounded-lg border border-blue-500/20 bg-blue-500/5 px-3 py-2 text-[11px] text-muted-foreground">
                  <Info className="size-4 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
                  <span>
                    Somente grupos e usuários com <strong className="text-foreground">Pode Excluir</strong> habilitado para Planejamento em{" "}
                    <strong className="text-foreground">Administração &gt; Grupos</strong> aparecem aqui. Quem não pode excluir no grupo padrão não pode ser selecionado.
                  </span>
                </div>

                {gruposExcluir.length === 0 && usuariosExcluir.length === 0 ? (
                  <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-xs text-amber-900 dark:text-amber-200">
                    <AlertTriangle className="size-4 shrink-0 mt-0.5 text-amber-600" />
                    <div>
                      <p className="font-semibold">
                        Nenhum grupo ou usuário elegível para exclusão
                      </p>
                      <p className="mt-0.5 text-[11px] opacity-90">
                        Nenhum grupo não-administrador possui <strong>Pode Excluir</strong> habilitado no módulo Planejamento em{" "}
                        <strong>Administração &gt; Grupos</strong>. Libere a exclusão no grupo padrão primeiro caso deseje configurar a exclusão por status.
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {catalogoStatus.map((st) => {
                      const entry = config.exclusao_por_status?.[st.codigo] || {
                        grupos: [],
                        usuarios: [],
                      };
                      const total = entry.grupos.length + entry.usuarios.length;

                      return (
                        <div
                          key={st.codigo}
                          className="rounded-xl border border-border bg-background/70 p-3.5 space-y-2.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <StatusBadge status={st.codigo} />
                              <span className="text-xs font-semibold text-foreground">
                                Quem pode excluir em {st.rotulo}
                              </span>
                            </div>
                            <span className="text-[11px] text-muted-foreground">
                              {total > 0 ? (
                                <span className="font-semibold text-primary">
                                  {entry.grupos.length} grupo(s) · {entry.usuarios.length} usuário(s)
                                </span>
                              ) : (
                                "Apenas Administradores"
                              )}
                            </span>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            <div className="space-y-1">
                              <span className="text-[11px] font-medium text-muted-foreground flex items-center gap-1">
                                <Users className="size-3" />
                                Grupos autorizados
                              </span>
                              <SearchableFilterSelect
                                label="Grupos"
                                placeholder="Selecionar grupos..."
                                searchPlaceholder="Buscar grupo..."
                                icon={<Users className="size-3.5 text-muted-foreground" />}
                                hideAllOption={true}
                                options={toGroupFilterOptions(gruposExcluir)}
                                selectedIds={entry.grupos}
                                onChange={(ids) =>
                                  handleUpdateStatusBinding(
                                    "exclusao_por_status",
                                    st.codigo,
                                    "grupos",
                                    ids
                                  )
                                }
                                disabled={gruposExcluir.length === 0}
                              />
                            </div>

                            <div className="space-y-1">
                              <span className="text-[11px] font-medium text-muted-foreground flex items-center gap-1">
                                <UserIcon className="size-3" />
                                Usuários específicos
                              </span>
                              <SearchableFilterSelect
                                label="Usuários"
                                placeholder="Selecionar usuários..."
                                searchPlaceholder="Buscar usuário..."
                                icon={<UserIcon className="size-3.5 text-muted-foreground" />}
                                hideAllOption={true}
                                options={toUserFilterOptions(usuariosExcluir)}
                                selectedIds={entry.usuarios}
                                onChange={(ids) =>
                                  handleUpdateStatusBinding(
                                    "exclusao_por_status",
                                    st.codigo,
                                    "usuarios",
                                    ids
                                  )
                                }
                                disabled={usuariosExcluir.length === 0}
                              />
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* Rodapé */}
        <DialogFooter className="p-4 sm:px-5 border-t border-border/80 bg-muted/20 shrink-0 gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onOpenChange(false)}
            disabled={saving}
            className="h-9 text-xs cursor-pointer"
          >
            Cancelar
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={handleSave}
            disabled={loading || saving}
            className="h-9 px-4 text-xs font-semibold gap-1.5 cursor-pointer"
          >
            {saving ? (
              <>
                <Loader2 className="size-3.5 animate-spin" />
                Salvando...
              </>
            ) : (
              <>
                <ShieldCheck className="size-3.5" />
                Salvar Permissões
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
