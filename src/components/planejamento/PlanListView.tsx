import React, { useState, useEffect } from "react";
import {
  api,
  type CropPlan,
  type CropPlanStatus,
  type Season,
  type Ciclo,
  type Farm,
  type Crop,
  type Pivot,
} from "@/services/api";
import { StatusBadge } from "./StatusBadge";
import { PlanFormModal } from "./PlanFormModal";
import { PlanDetailModal } from "./PlanDetailModal";
import { PlanHistoryModal } from "./PlanHistoryModal";
import { StatusTransitionModal } from "./StatusTransitionModal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { toast } from "sonner";
import {
  CalendarDays,
  CalendarRange,
  Plus,
  Search,
  RefreshCw,
  Eye,
  Edit,
  XCircle,
  Trash2,
  Sprout,
  Calendar,
  CircleDot,
  Layers,
  ChevronLeft,
  ChevronRight,
  ArrowUpDown,
  Building2,
  FilterX,
  History,
} from "lucide-react";

import { DataTablePagination } from "@/components/common/DataTablePagination";
import { SearchableFilterSelect } from "@/components/common/SearchableFilterSelect";
import { SortableTh, type SortDirection } from "@/components/common/SortableTableHeader";
import { usePermissions } from "@/hooks/usePermissions";

export function PlanListView() {
  const { canAccess, canViewFull, canCreate, canEdit, canDelete } = usePermissions();
  const [plans, setPlans] = useState<CropPlan[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(true);

  // Filtros
  const [search, setSearch] = useState("");
  const [cicloFilters, setCicloFilters] = useState<string[]>([]);
  const [safraFilters, setSafraFilters] = useState<string[]>([]);
  const [fazendaFilters, setFazendaFilters] = useState<string[]>([]);
  const [pivoFilters, setPivoFilters] = useState<string[]>([]);
  const [culturaFilters, setCulturaFilters] = useState<string[]>([]);
  const [page, setPage] = useState(1);
  const [ordering, setOrdering] = useState("-data_plantio");

  // Catálogos
  const [ciclos, setCiclos] = useState<Ciclo[]>([]);
  const [seasons, setSeasons] = useState<Season[]>([]);
  const [farms, setFarms] = useState<Farm[]>([]);
  const [crops, setCrops] = useState<Crop[]>([]);
  const [pivots, setPivots] = useState<Pivot[]>([]);

  // Modais
  const [formOpen, setFormOpen] = useState(false);
  const [selectedPlanForEdit, setSelectedPlanForEdit] = useState<CropPlan | null>(null);

  const [detailOpen, setDetailOpen] = useState(false);
  const [selectedPlanForDetail, setSelectedPlanForDetail] = useState<CropPlan | null>(null);
  const [historyPlan, setHistoryPlan] = useState<CropPlan | null>(null);

  const [transitionOpen, setTransitionOpen] = useState(false);
  const [planToTransition, setPlanToTransition] = useState<CropPlan | null>(null);
  const [targetTransitionStatus, setTargetTransitionStatus] = useState<CropPlanStatus | null>(null);

  // Exclusão de Planejamento
  const [planToDelete, setPlanToDelete] = useState<CropPlan | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [forceDelete, setForceDelete] = useState(false);

  // Carrega catálogos
  useEffect(() => {
    Promise.all([
      api.getCiclos().catch(() => []),
      api.getSeasons().catch(() => []),
      api.getFarms().catch(() => []),
      api.getCrops().catch(() => []),
      api.getPivots().catch(() => []),
    ]).then(([cicData, sData, fData, cData, pData]) => {
      setCiclos(cicData);
      setSeasons(sData);
      setFarms(fData);
      setCrops(cData);
      setPivots(pData);
    });
  }, []);

  const loadPlans = async () => {
    setLoading(true);
    try {
      const res = await api.getPlans({
        ciclo: cicloFilters.length > 0 ? cicloFilters.join(",") : undefined,
        safra: safraFilters.length > 0 ? safraFilters.join(",") : undefined,
        fazenda: fazendaFilters.length > 0 ? fazendaFilters.join(",") : undefined,
        pivo: pivoFilters.length > 0 ? pivoFilters.join(",") : undefined,
        cultura: culturaFilters.length > 0 ? culturaFilters.join(",") : undefined,
        search: search || undefined,
        ordering: ordering,
        page: page,
      });
      setPlans(res.results || []);
      setTotalCount(res.count || (res.results ? res.results.length : 0));
    } catch {
      setPlans([]);
      setTotalCount(0);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPlans();
  }, [cicloFilters, safraFilters, fazendaFilters, pivoFilters, culturaFilters, search, ordering, page]);

  const handleOpenDetail = (plan: CropPlan) => {
    setSelectedPlanForDetail(plan);
    setDetailOpen(true);
  };

  const handleOpenCreate = () => {
    setSelectedPlanForEdit(null);
    setFormOpen(true);
  };

  const handleOpenEdit = (plan: CropPlan) => {
    setSelectedPlanForEdit(plan);
    setFormOpen(true);
  };

  const handleCancelPlan = (plan: CropPlan) => {
    if (plan.status === "CANCELADO") return;
    setPlanToTransition(plan);
    setTargetTransitionStatus("CANCELADO");
    setTransitionOpen(true);
  };

  const handleOpenDelete = (plan: CropPlan) => {
    setPlanToDelete(plan);
    setForceDelete(false);
  };

  const handleConfirmDelete = async () => {
    if (!planToDelete) return;
    const target = planToDelete;
    setIsDeleting(true);
    try {
      const shouldForce = forceDelete || target.status === "CANCELADO";
      await api.deletePlan(target.id, shouldForce);
      toast.success(
        `Planejamento de "${target.cultura_nome}" (${target.safra_nome}) excluído com sucesso!`
      );
      setPlanToDelete(null);
      if (selectedPlanForDetail?.id === target.id) {
        setDetailOpen(false);
        setSelectedPlanForDetail(null);
      }
      await loadPlans();
    } catch (err: any) {
      toast.error(err?.message || "Não foi possível excluir o planejamento.");
    } finally {
      setIsDeleting(false);
    }
  };

  const toggleSort = (field: string) => {
    setPage(1);
    setOrdering((prev) => (prev === field ? `-${field}` : field));
  };

  const activeSortKey = ordering ? ordering.replace(/^-/, "") : null;
  const activeSortDir: SortDirection = !ordering
    ? null
    : ordering.startsWith("-")
      ? "desc"
      : "asc";

  const formatDate = (dateStr?: string | null) => {
    if (!dateStr) return "—";
    try {
      return new Date(dateStr + "T00:00:00").toLocaleDateString("pt-BR");
    } catch {
      return dateStr;
    }
  };

  const cicloOptions = ciclos.map((c) => ({
    id: c.id,
    label: c.descricao,
  }));
  const seasonOptions = seasons.map((s) => ({ id: s.id, label: s.nome }));
  const farmOptions = farms.map((f) => ({ id: f.id, label: f.nome }));
  const filteredPivotsForFilter = fazendaFilters.length > 0
    ? pivots.filter((p) => fazendaFilters.includes(p.fazenda))
    : pivots;
  const pivotOptions = filteredPivotsForFilter.map((p) => ({
    id: p.id,
    label:
      p.nome && p.codigo && p.nome.trim().toLowerCase() !== p.codigo.trim().toLowerCase()
        ? `${p.codigo} - ${p.nome}`
        : p.nome || p.codigo,
  }));
  const cropOptions = crops.map((c) => ({ id: c.id, label: c.descricao }));

  return (
    <div className="space-y-6 w-full">
      {/* Cabeçalho Padronizado */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <div className="grid size-11 place-items-center rounded-xl bg-primary/10 border border-primary/20 text-primary shadow-xs">
            <CalendarDays className="size-5" />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
              Planejamento de Plantio
            </h1>
            <p className="mt-1 text-xs sm:text-sm text-muted-foreground">
              Gerencie os planos de cultivo, janelas de plantio, colheitas e previsão de produtividade dos pivôs centrais.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={loadPlans}
            disabled={loading}
            className="h-9 gap-1.5 text-xs font-medium cursor-pointer shadow-xs"
            title="Atualizar lista de planos"
          >
            <RefreshCw className={`size-3.5 ${loading ? "animate-spin" : ""}`} />
            <span className="hidden sm:inline">Atualizar</span>
          </Button>

          {canCreate("planejamento") && (
            <Button
              size="sm"
              onClick={handleOpenCreate}
              className="h-9 gap-1.5 text-xs font-semibold cursor-pointer shadow-xs bg-primary hover:bg-primary/90 text-primary-foreground"
            >
              <Plus className="size-4" />
              Novo Planejamento
            </Button>
          )}
        </div>
      </div>

      {/* Linha de Busca e Filtros Padronizada */}
      <div className="space-y-2.5 pt-1">
        <div className="flex flex-wrap items-center gap-2.5">
          {/* Campo de Busca com largura estável e confortável */}
          <div className="relative w-full sm:w-72 lg:w-80 shrink-0">
            <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground pointer-events-none" />
            <Input
              type="text"
              placeholder="Pesquisar por cultura, pivô ou fazenda..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              className="pl-9 h-9 text-xs bg-background border-border/80 w-full shadow-xs"
            />
          </div>

          {/* Filtro Ciclo de Produção */}
          <div className="w-full sm:w-56 shrink-0">
            <SearchableFilterSelect
              label="Ciclos"
              allLabel="Todos os Ciclos"
              searchPlaceholder="Pesquisar ciclo..."
              icon={<CalendarDays className="size-3.5 text-muted-foreground" />}
              options={cicloOptions}
              selectedIds={cicloFilters}
              onChange={(ids) => {
                setCicloFilters(ids);
                setPage(1);
              }}
            />
          </div>

          {/* Filtro Safra */}
          <div className="w-full sm:w-44 shrink-0">
            <SearchableFilterSelect
              label="Safras"
              allLabel="Todas as Safras"
              searchPlaceholder="Pesquisar safra..."
              icon={<Calendar className="size-3.5 text-muted-foreground" />}
              options={seasonOptions}
              selectedIds={safraFilters}
              onChange={(ids) => {
                setSafraFilters(ids);
                setPage(1);
              }}
            />
          </div>

          {/* Filtro Fazenda */}
          <div className="w-full sm:w-48 shrink-0">
            <SearchableFilterSelect
              label="Fazendas"
              allLabel="Todas as Fazendas"
              searchPlaceholder="Pesquisar fazenda..."
              icon={<Building2 className="size-3.5 text-muted-foreground" />}
              options={farmOptions}
              selectedIds={fazendaFilters}
              onChange={(ids) => {
                setFazendaFilters(ids);
                setPivoFilters([]);
                setPage(1);
              }}
            />
          </div>

          {/* Filtro Talhão / Pivô */}
          <div className="w-full sm:w-44 shrink-0">
            <SearchableFilterSelect
              label="Talhões"
              allLabel="Todos os Talhões"
              searchPlaceholder="Pesquisar talhão..."
              icon={<Layers className="size-3.5 text-muted-foreground" />}
              options={pivotOptions}
              selectedIds={pivoFilters}
              onChange={(ids) => {
                setPivoFilters(ids);
                setPage(1);
              }}
            />
          </div>

          {/* Filtro Cultura */}
          <div className="w-full sm:w-44 shrink-0">
            <SearchableFilterSelect
              label="Culturas"
              allLabel="Todas as Culturas"
              searchPlaceholder="Pesquisar cultura..."
              icon={<Sprout className="size-3.5 text-muted-foreground" />}
              options={cropOptions}
              selectedIds={culturaFilters}
              onChange={(ids) => {
                setCulturaFilters(ids);
                setPage(1);
              }}
            />
          </div>
        </div>

        {/* Linha de Rodapé dos Filtros: Total e Limpar */}
        <div className="flex items-center justify-between text-xs text-muted-foreground px-0.5">
          <span>
            Total de <strong className="font-semibold text-foreground">{totalCount}</strong> planejamento(s) listado(s)
          </span>

          {(search ||
            cicloFilters.length > 0 ||
            safraFilters.length > 0 ||
            fazendaFilters.length > 0 ||
            pivoFilters.length > 0 ||
            culturaFilters.length > 0) && (
              <button
                type="button"
                onClick={() => {
                  setSearch("");
                  setCicloFilters([]);
                  setSafraFilters([]);
                  setFazendaFilters([]);
                  setPivoFilters([]);
                  setCulturaFilters([]);
                  setPage(1);
                }}
                className="inline-flex items-center gap-1.5 text-xs text-primary hover:text-primary/80 hover:underline font-medium cursor-pointer transition-colors"
              >
                <FilterX className="size-3.5" />
                Limpar todos os filtros
              </button>
            )}
        </div>
      </div>

      {/* Tabela de 10 colunas estritas */}
      <div className="rounded-xl border border-border/80 bg-card shadow-xs overflow-hidden">
        {loading ? (
          <div className="py-20 text-center text-xs text-muted-foreground flex flex-col items-center gap-2">
            <RefreshCw className="size-6 animate-spin text-primary" />
            <span>Carregando planejamento de plantio...</span>
          </div>
        ) : plans.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 text-center px-4">
            <div className="size-12 rounded-full bg-muted/60 flex items-center justify-center mb-3">
              <CalendarDays className="size-6 text-muted-foreground/60" />
            </div>
            <h3 className="text-base font-semibold text-foreground">Nenhum planejamento encontrado</h3>
            <p className="text-xs text-muted-foreground max-w-sm mt-1 mb-4">
              {search || cicloFilters.length > 0 || safraFilters.length > 0 || fazendaFilters.length > 0 || pivoFilters.length > 0 || culturaFilters.length > 0
                ? "Nenhum resultado corresponde aos filtros aplicados. Tente ajustar os termos."
                : "Nenhum plano de cultivo registrado no sistema. Cadastre o primeiro planejamento de plantio."}
            </p>
            {canCreate("planejamento") && (
              <Button size="sm" onClick={handleOpenCreate} className="gap-1.5 text-xs font-semibold cursor-pointer">
                <Plus className="size-3.5" />
                Cadastrar Primeiro Planejamento
              </Button>
            )}
          </div>
        ) : (
          <>
            {totalCount > 0 && (
              <DataTablePagination
                currentPage={page}
                totalPages={Math.ceil(totalCount / 25) || 1}
                pageSize={25}
                totalItems={totalCount}
                onPageChange={setPage}
                itemName="planejamentos"
                position="top"
              />
            )}
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-muted/40 border-b border-border text-[11px] font-semibold text-muted-foreground select-none">
                  <tr>
                    <SortableTh columnKey="ciclo__descricao" sortKey={activeSortKey} sortDir={activeSortDir} onSort={toggleSort} className="px-3.5 py-3">
                      Ciclo / Safra
                    </SortableTh>
                    <SortableTh columnKey="fazenda__nome" sortKey={activeSortKey} sortDir={activeSortDir} onSort={toggleSort} className="px-3.5 py-3">
                      Fazenda
                    </SortableTh>
                    <SortableTh columnKey="pivo__codigo" sortKey={activeSortKey} sortDir={activeSortDir} onSort={toggleSort} className="px-3.5 py-3">
                      Talhão / Área
                    </SortableTh>
                    <SortableTh columnKey="cultura__descricao" sortKey={activeSortKey} sortDir={activeSortDir} onSort={toggleSort} className="px-3.5 py-3">
                      Cultura
                    </SortableTh>
                    <SortableTh columnKey="data_plantio" sortKey={activeSortKey} sortDir={activeSortDir} onSort={toggleSort} className="px-3 py-3">
                      Previsão de plantio
                    </SortableTh>
                    <SortableTh columnKey="data_plantio_real" sortKey={activeSortKey} sortDir={activeSortDir} onSort={toggleSort} className="px-3 py-3">
                      Plantio realizado
                    </SortableTh>
                    <SortableTh columnKey="data_colheita_prevista" sortKey={activeSortKey} sortDir={activeSortDir} onSort={toggleSort} className="px-3 py-3">
                      Previsão de colheita
                    </SortableTh>
                    <SortableTh columnKey="data_colheita_real" sortKey={activeSortKey} sortDir={activeSortDir} onSort={toggleSort} className="px-3 py-3">
                      Colheita realizada
                    </SortableTh>
                    <SortableTh columnKey="status" sortKey={activeSortKey} sortDir={activeSortDir} onSort={toggleSort} className="px-3.5 py-3">
                      Status
                    </SortableTh>
                    <th className="px-3.5 py-3 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {plans.map((p) => {
                    const talhaoCodigo = p.pivo_talhao_codigo || p.talhao_codigo;
                    const alvoStr = p.pivo_codigo && talhaoCodigo
                      ? `${p.pivo_codigo} · ${talhaoCodigo}`
                      : p.pivo_codigo
                        ? p.pivo_codigo
                        : talhaoCodigo
                          ? `Talhão ${talhaoCodigo}`
                          : "Área Livre";

                    return (
                      <tr
                        key={p.id}
                        className="hover:bg-muted/30 transition-colors group cursor-pointer"
                        onClick={() => handleOpenDetail(p)}
                      >
                        {/* 1. Ciclo / Safra */}
                        <td className="px-3.5 py-3 font-medium text-foreground">
                          {p.ciclo_descricao ? (
                            <div>
                              <span className="font-semibold">{p.ciclo_descricao}</span>
                              {p.safra_nome && (
                                <span className="block text-[10px] text-muted-foreground">{p.safra_nome}</span>
                              )}
                            </div>
                          ) : (
                            p.safra_nome || "—"
                          )}
                        </td>

                        {/* 2. Fazenda */}
                        <td className="px-3.5 py-3 text-muted-foreground">
                          {p.fazenda_nome || "—"}
                        </td>

                        {/* 3. Pivô/Talhão */}
                        <td className="px-3.5 py-3">
                          <div className="font-semibold text-foreground flex items-center gap-1">
                            {p.pivo_codigo ? (
                              <CircleDot className="size-3 text-primary shrink-0" />
                            ) : (
                              <Layers className="size-3 text-muted-foreground shrink-0" />
                            )}
                            <span>{alvoStr}</span>
                          </div>
                          {p.pivo_nome && (
                            <span className="text-[10px] text-muted-foreground block truncate max-w-[120px]">
                              {p.pivo_nome}
                            </span>
                          )}
                        </td>

                        {/* 4. Cultura */}
                        <td className="px-3.5 py-3">
                          <div className="font-bold text-foreground flex items-center gap-1.5">
                            <Sprout className="size-3.5 text-primary shrink-0" />
                            <span>{p.cultura_nome}</span>
                          </div>
                        </td>

                        {/* 5. Previsão de plantio */}
                        <td className="px-3 py-3 text-foreground font-medium">
                          {formatDate(p.data_plantio)}
                        </td>

                        {/* 6. Plantio realizado */}
                        <td className="px-3 py-3">
                          {p.data_plantio_real ? (
                            <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                              {formatDate(p.data_plantio_real)}
                            </span>
                          ) : (
                            <span className="text-muted-foreground/60">—</span>
                          )}
                        </td>

                        {/* 7. Previsão de colheita */}
                        <td className="px-3 py-3 text-foreground font-medium">
                          {formatDate(p.data_colheita_prevista)}
                        </td>

                        {/* 8. Colheita realizada */}
                        <td className="px-3 py-3">
                          {p.data_colheita_real ? (
                            <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                              {formatDate(p.data_colheita_real)}
                            </span>
                          ) : (
                            <span className="text-muted-foreground/60">—</span>
                          )}
                        </td>

                        {/* 9. Status */}
                        <td className="px-3.5 py-3">
                          <StatusBadge status={p.status} />
                        </td>

                        {/* 10. Ações: Visualizar, editar e cancelar */}
                        <td className="px-3.5 py-3 text-right" onClick={(e) => e.stopPropagation()}>
                          <div className="flex items-center justify-end gap-1">
                            <Button
                              variant="ghost"
                              size="sm"
                              title="Histórico Alterações"
                              aria-label="Histórico Alterações"
                              onClick={() => setHistoryPlan(p)}
                              className="h-7 w-7 p-0 text-muted-foreground hover:text-primary cursor-pointer"
                            >
                              <History className="size-3.5" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              title="Visualizar Detalhes"
                              onClick={() => handleOpenDetail(p)}
                              className="h-7 w-7 p-0 text-muted-foreground hover:text-foreground"
                            >
                              <Eye className="size-3.5" />
                            </Button>
                            {canEdit("planejamento") && (
                              <Button
                                variant="ghost"
                                size="sm"
                                title="Editar Planejamento"
                                onClick={() => handleOpenEdit(p)}
                                className="h-7 w-7 p-0 text-muted-foreground hover:text-foreground"
                              >
                                <Edit className="size-3.5" />
                              </Button>
                            )}
                            {canDelete("planejamento") && p.status !== "CANCELADO" && (
                              <Button
                                variant="ghost"
                                size="sm"
                                title="Cancelar Planejamento"
                                onClick={() => handleCancelPlan(p)}
                                className="h-7 w-7 p-0 text-amber-600 hover:text-amber-700 hover:bg-amber-50 dark:hover:bg-amber-950/40 cursor-pointer"
                              >
                                <XCircle className="size-3.5" />
                              </Button>
                            )}
                            {canDelete("planejamento") && (
                              <Button
                                variant="ghost"
                                size="sm"
                                title="Excluir Planejamento"
                                onClick={() => handleOpenDelete(p)}
                                className="h-7 w-7 p-0 text-destructive hover:text-destructive hover:bg-destructive/10 cursor-pointer"
                              >
                                <Trash2 className="size-3.5" />
                              </Button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      {/* Modais */}
      <PlanHistoryModal
        plan={historyPlan}
        isOpen={Boolean(historyPlan)}
        onClose={() => setHistoryPlan(null)}
      />

      {formOpen && (
        <PlanFormModal
          isOpen={formOpen}
          planToEdit={selectedPlanForEdit}
          onClose={() => setFormOpen(false)}
          onSuccess={() => {
            loadPlans();
          }}
        />
      )}

      {detailOpen && selectedPlanForDetail && (
        <PlanDetailModal
          isOpen={detailOpen}
          plan={selectedPlanForDetail}
          crops={crops}
          onClose={() => setDetailOpen(false)}
          onEdit={(plan) => {
            setDetailOpen(false);
            handleOpenEdit(plan);
          }}
          onDelete={(plan) => {
            handleOpenDelete(plan);
          }}
          onTransitionStatus={(plan, nextStatus) => {
            setDetailOpen(false);
            setPlanToTransition(plan);
            setTargetTransitionStatus(nextStatus);
            setTransitionOpen(true);
          }}
        />
      )}

      {transitionOpen && planToTransition && targetTransitionStatus && (
        <StatusTransitionModal
          isOpen={transitionOpen}
          plan={planToTransition}
          targetStatus={targetTransitionStatus}
          onClose={() => setTransitionOpen(false)}
          onSuccess={() => {
            loadPlans();
          }}
        />
      )}

      {/* Confirmação de Exclusão de Planejamento */}
      <AlertDialog open={Boolean(planToDelete)} onOpenChange={(open) => !open && setPlanToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="text-destructive flex items-center gap-2">
              <Trash2 className="size-5" />
              Excluir Planejamento
            </AlertDialogTitle>
            <AlertDialogDescription className="text-sm">
              Tem certeza que deseja excluir o planejamento da cultura{" "}
              <strong className="text-foreground">"{planToDelete?.cultura_nome}"</strong> da safra{" "}
              <strong className="text-foreground">{planToDelete?.safra_nome}</strong>?
              <br />
              <span className="block mt-2 text-xs text-muted-foreground">
                {planToDelete?.pivo_talhao_codigo
                  ? `Talhão: ${planToDelete.pivo_talhao_codigo}${planToDelete.pivo_codigo ? ` (Pivô: ${planToDelete.pivo_codigo})` : ""}`
                  : planToDelete?.pivo_codigo
                    ? `Pivô: ${planToDelete.pivo_codigo}`
                    : planToDelete?.talhao_codigo
                      ? `Talhão: ${planToDelete.talhao_codigo}`
                      : ""}
                {planToDelete?.fazenda_nome ? ` · ${planToDelete.fazenda_nome}` : ""}
                {planToDelete?.area_planejada_ha ? ` (${Number(planToDelete.area_planejada_ha).toFixed(2)} ha)` : ""}
              </span>

              {planToDelete?.status === "EM_ANDAMENTO" && (
                <div className="mt-3 p-3 rounded-lg border border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-300 text-xs space-y-2">
                  <p className="font-semibold">Atenção: Este planejamento já está Em Andamento!</p>
                  <p className="text-[11px] leading-relaxed">
                    Por segurança, o sistema pode cancelar o ciclo ou você pode optar por apagá-lo completamente do banco de dados.
                  </p>
                  <label className="flex items-start gap-2 pt-1 font-medium cursor-pointer text-foreground">
                    <input
                      type="checkbox"
                      checked={forceDelete}
                      onChange={(e) => setForceDelete(e.target.checked)}
                      className="mt-0.5 rounded text-primary size-4 cursor-pointer"
                    />
                    <span>Excluir permanentemente do banco de dados (forçar exclusão física)</span>
                  </label>
                </div>
              )}

              {planToDelete?.status !== "EM_ANDAMENTO" && (
                <span className="block mt-2 text-xs text-muted-foreground">
                  Esta ação removerá o planejamento operacional do calendário agrícola.
                </span>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeleting} className="cursor-pointer">
              Cancelar
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={handleConfirmDelete}
              disabled={isDeleting}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90 cursor-pointer font-semibold"
            >
              {isDeleting ? "Excluindo..." : "Sim, Excluir Planejamento"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
