import { SincronizacaoModal } from "@/components/common/SincronizacaoModal";
import { useState, useEffect, useMemo } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  Dna,
  Plus,
  Search,
  Eye,
  Edit2,
  Trash2,
  RefreshCw,
  Loader2,
  AlertCircle,
  Copy,
  Check,
  CloudDownload,
  Database,
  Sprout,
  CheckCircle2,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
import { DataTablePagination } from "@/components/common/DataTablePagination";
import { SortableTh, useTableSort } from "@/components/common/SortableTableHeader";
import { SearchableFilterSelect } from "@/components/common/SearchableFilterSelect";
import { api, type Variedade, type Crop, type SyncPimsResponse } from "@/services/api";
import { usePermissions } from "@/hooks/usePermissions";

export const Route = createFileRoute("/variedades")({
  head: () => ({
    meta: [
      { title: "Cadastro de Variedades — Cockpit de Pivôs" },
      {
        name: "description",
        content: "Cadastro, edição e manutenção de variedades e híbridos de culturas agrícolas e identificadores de integração externa.",
      },
      { property: "og:title", content: "Cadastro de Variedades — Cockpit de Pivôs" },
      {
        property: "og:description",
        content: "Cadastro, edição e manutenção de variedades e híbridos de culturas agrícolas e identificadores de integração externa.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: VariedadesPage,
});

function VariedadesPage() {
  const { canCreate, canEdit, canDelete, canSync } = usePermissions();
  const [variedades, setVariedades] = useState<Variedade[]>([]);
  const [crops, setCrops] = useState<Crop[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedCropFilters, setSelectedCropFilters] = useState<string[]>([]);

  // Paginação
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  // Modal de Criação / Edição
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingVariedade, setEditingVariedade] = useState<Variedade | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  // Campos do formulário
  const [formCulturaId, setFormCulturaId] = useState("");
  const [formDescricao, setFormDescricao] = useState("");
  const [formIdExterno, setFormIdExterno] = useState("");
  const [formDiasCiclo, setFormDiasCiclo] = useState("");

  // Modal de Visualização (Somente Leitura)
  const [viewingVariedade, setViewingVariedade] = useState<Variedade | null>(null);

  // Modal de Exclusão
  const [variedadeToDelete, setVariedadeToDelete] = useState<Variedade | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Modal de Sincronização com PIMS (Oracle Direto)
  const [isSyncModalOpen, setIsSyncModalOpen] = useState(false);
  const [syncAmbiente, setSyncAmbiente] = useState<"PROD" | "TESTE">("PROD");
  const [syncSobrescrever, setSyncSobrescrever] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncResult, setSyncResult] = useState<SyncPimsResponse | null>(null);

  // Feedback de cópia do ID
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const loadData = async () => {
    setIsLoading(true);
    try {
      const [cropsData, variedadesData] = await Promise.all([
        api.getCrops(),
        api.getVariedades(),
      ]);
      setCrops(cropsData);
      setVariedades(variedadesData);
    } catch (err: any) {
      toast.error(err?.message || "Não foi possível carregar as variedades agrícolas.");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleOpenCreate = () => {
    setEditingVariedade(null);
    setFormCulturaId(selectedCropFilters.length === 1 && selectedCropFilters[0] ? selectedCropFilters[0] : crops.length === 1 && crops[0] ? crops[0].id : "");
    setFormDescricao("");
    setFormIdExterno("");
    setFormDiasCiclo("");
    setModalError(null);
    setIsModalOpen(true);
  };

  const handleOpenEdit = (variedade: Variedade) => {
    setEditingVariedade(variedade);
    setFormCulturaId(variedade.cultura || "");
    setFormDescricao(variedade.descricao || "");
    setFormIdExterno(variedade.id_externo || "");
    setFormDiasCiclo(variedade.dias_ciclo != null ? String(variedade.dias_ciclo) : "");
    setModalError(null);
    setIsModalOpen(true);
  };

  const handleSaveVariedade = async (e: React.FormEvent) => {
    e.preventDefault();
    setModalError(null);

    const cleanCulturaId = formCulturaId.trim();
    const cleanDescricao = formDescricao.trim().toUpperCase();
    const cleanIdExterno = formIdExterno.trim();

    if (!cleanCulturaId) {
      setModalError("Selecione a cultura vinculada à variedade.");
      return;
    }

    if (!cleanDescricao) {
      setModalError("A descrição da variedade é obrigatória.");
      return;
    }

    setIsSubmitting(true);

    try {
      const parsedDias = formDiasCiclo.trim() ? parseInt(formDiasCiclo.trim(), 10) : null;
      const payload: Partial<Variedade> = {
        cultura: cleanCulturaId,
        descricao: cleanDescricao,
        id_externo: cleanIdExterno || "",
        dias_ciclo: parsedDias && parsedDias > 0 ? parsedDias : null,
      };

      if (editingVariedade) {
        await api.updateVariedade(editingVariedade.id, payload);
        toast.success(`Variedade "${cleanDescricao}" atualizada com sucesso!`);
      } else {
        await api.createVariedade(payload);
        toast.success(`Variedade "${cleanDescricao}" cadastrada com sucesso!`);
      }

      setIsModalOpen(false);
      await loadData();
    } catch (err: any) {
      setModalError(err?.message || "Erro ao salvar variedade.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!variedadeToDelete) return;
    const target = variedadeToDelete;
    setIsDeleting(true);

    try {
      await api.deleteVariedade(target.id);
      setVariedadeToDelete(null);
      toast.success(`Variedade "${target.descricao}" excluída com sucesso!`);
      await loadData();
    } catch (err: any) {
      toast.error(err?.message || `Não foi possível excluir a variedade "${target.descricao}".`);
    } finally {
      setIsDeleting(false);
    }
  };

  const handleCopyId = (id: string) => {
    navigator.clipboard.writeText(id);
    setCopiedId(id);
    toast.info("ID copiado para a área de transferência");
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleExecuteSyncOracle = async () => {
    setIsSyncing(true);
    setSyncResult(null);

    try {
      const res = await api.syncVariedadesPimsOracle({
        sobrescrever_existentes: syncSobrescrever,
        ambiente: syncAmbiente,
      });
      setSyncResult(res);
      if (res.sucesso) {
        toast.success(
          `Sincronização Oracle concluída: ${res.total_criados} criada(s), ${res.total_atualizados} atualizada(s), ${res.total_ignorados} mantida(s).`
        );
      }
      await loadData();
    } catch (err: any) {
      toast.error(err?.message || "Erro ao consultar e sincronizar variedades do Oracle.");
    } finally {
      setIsSyncing(false);
    }
  };

  const cropOptions = useMemo(() => {
    const existingCropIds = new Set(variedades.map((v) => v.cultura).filter(Boolean));
    return crops
      .filter((c) => existingCropIds.has(c.id) || selectedCropFilters.includes(c.id))
      .map((c) => ({ id: c.id, label: c.descricao }));
  }, [crops, variedades, selectedCropFilters]);

  // Filtragem
  const filteredVariedades = useMemo(() => {
    return variedades.filter((v) => {
      if (selectedCropFilters.length > 0 && !selectedCropFilters.includes(v.cultura)) {
        return false;
      }
      if (!searchTerm) return true;
      const term = searchTerm.toLowerCase();
      const matchesDesc = (v.descricao || "").toLowerCase().includes(term);
      const matchesCultura = (v.cultura_descricao || v.cultura_nome || "").toLowerCase().includes(term);
      const matchesExterno = (v.id_externo || "").toLowerCase().includes(term);
      const matchesId = (v.id || "").toLowerCase().includes(term);
      return matchesDesc || matchesCultura || matchesExterno || matchesId;
    });
  }, [variedades, selectedCropFilters, searchTerm]);

  const variedadeSortAccessors = useMemo(
    () => ({
      cultura: (v: Variedade) => {
        const cropObj = crops.find((c) => c.id === v.cultura);
        return v.cultura_descricao || v.cultura_nome || cropObj?.descricao || "";
      },
      descricao: (v: Variedade) => v.descricao || "",
      dias_ciclo: (v: Variedade) => {
        const cropObj = crops.find((c) => c.id === v.cultura);
        return v.dias_ciclo ?? cropObj?.dias_ciclo ?? null;
      },
    }),
    [crops]
  );

  const {
    sortedItems: sortedVariedades,
    sortKey: variedadeSortKey,
    sortDir: variedadeSortDir,
    toggleSort: toggleVariedadeSort,
  } = useTableSort(filteredVariedades, variedadeSortAccessors);

  const totalPages = Math.max(1, Math.ceil(sortedVariedades.length / pageSize));
  const paginatedVariedades = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return sortedVariedades.slice(start, start + pageSize);
  }, [sortedVariedades, currentPage, pageSize]);

  return (
    <div className="flex-1 space-y-6 p-4 sm:p-6 lg:p-8 w-full max-w-[1600px] mx-auto">
      {/* Cabeçalho */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <div className="grid size-11 place-items-center rounded-xl bg-primary/10 border border-primary/20 text-primary shadow-xs">
            <Dna className="size-5" />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
              Cadastro de Variedades
            </h1>
            <p className="mt-1 text-xs sm:text-sm text-muted-foreground">
              Catálogo de cultivares, variedades e híbridos vinculados às culturas para o planejamento agrícola.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={loadData}
            disabled={isLoading}
            className="h-9 gap-1.5 text-xs font-medium cursor-pointer shadow-xs"
            title="Atualizar lista de variedades"
          >
            <RefreshCw className={`size-3.5 ${isLoading ? "animate-spin" : ""}`} />
            <span className="hidden sm:inline">Atualizar</span>
          </Button>

          {canSync("variedades") && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setSyncResult(null);
                setIsSyncModalOpen(true);
              }}
              className="h-9 gap-1.5 text-xs font-medium cursor-pointer shadow-xs border-primary/30 text-primary hover:bg-primary/5"
              title="Sincronização de Variedades"
            >
              <CloudDownload className="size-4" />
              <span>Sincronização</span>
            </Button>
          )}

          {canCreate("variedades") && (
            <Button
              size="sm"
              onClick={handleOpenCreate}
              className="h-9 gap-1.5 text-xs font-semibold cursor-pointer shadow-xs bg-primary hover:bg-primary/90 text-primary-foreground"
            >
              <Plus className="size-4" />
              Nova Variedade
            </Button>
          )}
        </div>
      </div>

      {/* Alerta se não houver culturas */}
      {!isLoading && crops.length === 0 && (
        <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-800 dark:text-amber-300 flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <AlertCircle className="size-5 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
            <div>
              <p className="font-semibold">Nenhuma cultura agrícola cadastrada</p>
              <p className="text-xs mt-0.5 text-amber-700 dark:text-amber-400">
                Para cadastrar variedades, você precisa vincular a uma cultura existente. Sincronize ou cadastre as culturas primeiro.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Busca e Filtros */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between pt-1">
        <div className="flex flex-col gap-1.5 flex-1 max-w-md">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="text"
              placeholder="Buscar por variedade, cultura ou ID Externo..."
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                setCurrentPage(1);
              }}
              className="pl-9 h-9 text-xs bg-background border-border/80"
            />
          </div>
          <div className="text-xs font-medium text-muted-foreground pl-1">
            Total de {filteredVariedades.length} variedade(s) listada(s)
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {crops.length > 0 && (
            <div className="w-56 sm:w-64">
              <SearchableFilterSelect
                label="Culturas"
                allLabel="Todas as Culturas"
                searchPlaceholder="Pesquisar cultura..."
                icon={<Sprout className="size-3.5 text-muted-foreground" />}
                options={cropOptions}
                selectedIds={selectedCropFilters}
                onChange={(ids) => {
                  setSelectedCropFilters(ids);
                  setCurrentPage(1);
                }}
              />
            </div>
          )}
        </div>
      </div>

      {/* Tabela de Variedades */}
      <Card className="shadow-xs border-border/80 overflow-hidden">
        <CardContent className="p-0">
          {isLoading ? (
            <div className="flex flex-col items-center justify-center py-16 text-center">
              <Loader2 className="size-8 animate-spin text-primary mb-2" />
              <p className="text-sm font-medium text-muted-foreground">Carregando variedades...</p>
            </div>
          ) : filteredVariedades.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-center px-4">
              <div className="size-12 rounded-full bg-muted/60 flex items-center justify-center mb-3">
                <Dna className="size-6 text-muted-foreground/60" />
              </div>
              <h3 className="text-base font-semibold text-foreground">Nenhuma variedade encontrada</h3>
              <p className="text-xs text-muted-foreground max-w-sm mt-1 mb-4">
                {searchTerm || selectedCropFilters.length > 0
                  ? "Nenhum resultado corresponde aos filtros aplicados. Tente ajustar os termos."
                  : "Nenhuma variedade cadastrada. Sincronize via API externa ou adicione uma nova variedade."}
              </p>
              {canCreate("variedades") && (
                <Button size="sm" onClick={handleOpenCreate} className="gap-1.5 text-xs font-semibold cursor-pointer">
                  <Plus className="size-3.5" />
                  Cadastrar Primeira Variedade
                </Button>
              )}
            </div>
          ) : (
            <>
              <DataTablePagination
                currentPage={currentPage}
                totalPages={totalPages}
                pageSize={pageSize}
                totalItems={filteredVariedades.length}
                onPageChange={setCurrentPage}
                onPageSizeChange={(newSize) => {
                  setPageSize(newSize);
                  setCurrentPage(1);
                }}
                itemName="variedades"
                position="top"
              />
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-muted/40 border-b border-border/60 text-[11px] font-semibold text-muted-foreground uppercase tracking-wider select-none">
                    <tr>
                      <SortableTh columnKey="cultura" sortKey={variedadeSortKey} sortDir={variedadeSortDir} onSort={(k) => { toggleVariedadeSort(k); setCurrentPage(1); }} className="px-6 py-3.5">
                        Cultura Vinculada
                      </SortableTh>
                      <SortableTh columnKey="descricao" sortKey={variedadeSortKey} sortDir={variedadeSortDir} onSort={(k) => { toggleVariedadeSort(k); setCurrentPage(1); }} className="px-6 py-3.5">
                        Descrição da Variedade
                      </SortableTh>
                      <SortableTh columnKey="dias_ciclo" sortKey={variedadeSortKey} sortDir={variedadeSortDir} onSort={(k) => { toggleVariedadeSort(k); setCurrentPage(1); }} className="px-6 py-3.5">
                        Dias Colheita
                      </SortableTh>
                      <th className="px-6 py-3.5 text-right">Ações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60">
                    {paginatedVariedades.map((v) => {
                      const cropObj = crops.find((c) => c.id === v.cultura);
                      const cropNome = v.cultura_descricao || v.cultura_nome || cropObj?.descricao || "Cultura";
                      const cropImg = cropObj?.imagem;

                      return (
                        <tr key={v.id} className="hover:bg-muted/30 transition-colors">
                          {/* Coluna Cultura */}
                          <td className="px-6 py-4">
                            <div className="flex items-center gap-2.5">
                              {cropImg ? (
                                <img
                                  src={cropImg}
                                  alt={cropNome}
                                  className="size-8 rounded-lg object-cover border border-border shadow-xs shrink-0"
                                />
                              ) : (
                                <div className="size-8 rounded-lg grid place-items-center shrink-0 border border-border/80 bg-muted/60 text-muted-foreground">
                                  <Sprout className="size-4 text-emerald-600 dark:text-emerald-400" />
                                </div>
                              )}
                              <span className="font-semibold text-foreground text-sm">{cropNome}</span>
                            </div>
                          </td>

                          {/* Coluna Descrição da Variedade */}
                          <td className="px-6 py-4">
                            <span className="font-bold text-foreground text-sm font-mono">
                              {v.descricao}
                            </span>
                          </td>

                          {/* Coluna Dias para Colheita */}
                          <td className="px-6 py-4">
                            {v.dias_ciclo ? (
                              <Badge variant="outline" className="font-mono text-xs bg-primary/10 text-primary border-primary/30 font-semibold">
                                {v.dias_ciclo} dias
                              </Badge>
                            ) : cropObj?.dias_ciclo ? (
                              <span className="text-muted-foreground text-xs" title="Herdado da cultura vinculada">
                                {cropObj.dias_ciclo} dias <span className="text-[10px] italic">(Cultura)</span>
                              </span>
                            ) : (
                              <span className="text-muted-foreground text-xs italic">—</span>
                            )}
                          </td>

                          {/* Coluna Ações */}
                          <td className="px-6 py-4 text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => setViewingVariedade(v)}
                                className="h-8 px-2.5 text-xs text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer"
                                title="Visualizar Variedade"
                              >
                                <Eye className="size-3.5 text-primary" />
                              </Button>

                              {canEdit("variedades") && (
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => handleOpenEdit(v)}
                                  className="h-8 px-2.5 text-xs cursor-pointer hover:bg-muted"
                                  title="Editar Variedade"
                                >
                                  <Edit2 className="size-3.5" />
                                </Button>
                              )}

                              {canDelete("variedades") && (
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => setVariedadeToDelete(v)}
                                  className="h-8 px-2.5 text-xs text-destructive hover:bg-destructive/10 hover:text-destructive cursor-pointer"
                                  title="Excluir Variedade"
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
        </CardContent>
      </Card>

      {/* MODAL: Criação / Edição de Variedade */}
      <Dialog open={isModalOpen} onOpenChange={setIsModalOpen}>
        <DialogContent className="max-w-md p-5 sm:p-6">
          <DialogHeader className="pb-1">
            <DialogTitle className="text-lg font-bold">
              {editingVariedade ? "Editar Variedade" : "Nova Variedade"}
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              {editingVariedade
                ? "Atualize as informações da variedade selecionada."
                : "Preencha os dados para cadastrar uma nova variedade agrícola."}
            </DialogDescription>
          </DialogHeader>

          {modalError && (
            <div className="rounded-md border border-destructive/30 bg-destructive/10 p-2.5 text-xs text-destructive flex items-center gap-2">
              <AlertCircle className="size-4 shrink-0" />
              <span>{modalError}</span>
            </div>
          )}

          <form onSubmit={handleSaveVariedade} className="space-y-3.5 pt-1">
            {/* Cultura Vinculada */}
            <div className="space-y-1">
              <Label className="text-xs font-semibold">Cultura Vinculada *</Label>
              <SearchableFilterSelect
                label="Cultura"
                placeholder="Selecione uma cultura..."
                searchPlaceholder="Buscar cultura..."
                icon={<Sprout className="size-3.5 text-muted-foreground" />}
                options={cropOptions}
                selectedIds={formCulturaId ? [formCulturaId] : []}
                onChange={(ids) => setFormCulturaId(ids[0] || "")}
                singleSelect={true}
                className="h-9 w-full"
              />
            </div>

            {/* Descrição */}
            <div className="space-y-1">
              <Label htmlFor="var-descricao" className="text-xs font-semibold">
                Descrição da Variedade *
              </Label>
              <Input
                id="var-descricao"
                placeholder="Ex: DKB 390 PRO3, B2401 PWU, MONSOY 5916"
                value={formDescricao}
                onChange={(e) => setFormDescricao(e.target.value.toUpperCase())}
                required
                className="h-9 text-xs sm:text-sm uppercase font-mono"
              />
            </div>

            {/* ID Externo e Dias para Colheita */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label htmlFor="var-id-pims" className="text-xs font-semibold">
                  ID Externo (Opcional)
                </Label>
                <Input
                  id="var-id-pims"
                  placeholder="Ex: 10420, VAR-01"
                  value={formIdExterno}
                  onChange={(e) => setFormIdExterno(e.target.value)}
                  className="h-9 text-xs sm:text-sm font-mono"
                />
              </div>

              <div className="space-y-1">
                <Label htmlFor="var-dias-ciclo" className="text-xs font-semibold">
                  Dias para Colheita <span className="text-muted-foreground font-normal">(opc.)</span>
                </Label>
                <Input
                  id="var-dias-ciclo"
                  type="number"
                  min={1}
                  max={1000}
                  placeholder="Ex: 115"
                  value={formDiasCiclo}
                  onChange={(e) => setFormDiasCiclo(e.target.value)}
                  className="h-9 text-xs sm:text-sm font-mono font-semibold"
                />
              </div>
            </div>

            <DialogFooter className="pt-2 gap-2 sm:justify-end">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setIsModalOpen(false)}
                disabled={isSubmitting}
                className="h-8 text-xs cursor-pointer"
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={isSubmitting}
                className="h-8 text-xs cursor-pointer font-semibold bg-primary hover:bg-primary/90 text-primary-foreground"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="size-3.5 animate-spin mr-1.5" />
                    Salvando...
                  </>
                ) : editingVariedade ? (
                  "Salvar Alterações"
                ) : (
                  "Cadastrar Variedade"
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* MODAL: Visualização de Variedade */}
      <Dialog open={Boolean(viewingVariedade)} onOpenChange={(open) => !open && setViewingVariedade(null)}>
        <DialogContent className="sm:max-w-[480px]">
          <DialogHeader>
            <div className="flex items-center gap-2">
              <div className="grid size-8 place-items-center rounded-lg bg-primary/10 text-primary">
                <Dna className="size-4" />
              </div>
              <div>
                <DialogTitle className="text-lg font-bold">
                  Detalhes da Variedade
                </DialogTitle>
                <DialogDescription className="text-xs text-muted-foreground">
                  Informações cadastrais completas da variedade agrícola.
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          {viewingVariedade && (
            <div className="space-y-3 py-2 text-xs">
              <div className="grid grid-cols-2 gap-3 p-3.5 rounded-lg border border-border/80 bg-muted/20">
                <div className="col-span-2 space-y-1">
                  <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                    Cultura Vinculada
                  </span>
                  <p className="font-bold text-foreground text-sm flex items-center gap-1.5">
                    <Sprout className="size-3.5 text-muted-foreground" />
                    {viewingVariedade.cultura_descricao || viewingVariedade.cultura_nome || "—"}
                  </p>
                </div>

                <div className="col-span-2 space-y-1 border-t border-border/40 pt-2.5">
                  <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                    Descrição da Variedade
                  </span>
                  <p className="font-bold text-foreground text-sm font-mono">
                    {viewingVariedade.descricao}
                  </p>
                </div>

                <div className="space-y-1 border-t border-border/40 pt-2.5">
                  <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                    ID Externo
                  </span>
                  <div>
                    {viewingVariedade.id_externo ? (
                      <Badge variant="outline" className="font-mono text-xs bg-muted/60 text-foreground border-border">
                        {viewingVariedade.id_externo}
                      </Badge>
                    ) : (
                      <span className="text-muted-foreground italic text-xs">Sem ID Externo</span>
                    )}
                  </div>
                </div>

                <div className="space-y-1 border-t border-border/40 pt-2.5">
                  <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                    Dias para Colheita
                  </span>
                  <div>
                    {viewingVariedade.dias_ciclo ? (
                      <Badge variant="outline" className="font-mono text-xs bg-primary/10 text-primary border-primary/30 font-semibold">
                        {viewingVariedade.dias_ciclo} dias
                      </Badge>
                    ) : (
                      <span className="text-muted-foreground italic text-xs">Usa Cultura / Parâmetro</span>
                    )}
                  </div>
                </div>

                <div className="col-span-2 space-y-1 border-t border-border/40 pt-2.5">
                  <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                    ID do Sistema (Cockpit)
                  </span>
                  <div className="flex items-center gap-2 font-mono text-[11px] text-muted-foreground bg-background p-2 rounded border border-border/60">
                    <span className="truncate flex-1">{viewingVariedade.id}</span>
                    <button
                      onClick={() => handleCopyId(viewingVariedade.id)}
                      className="p-1 rounded hover:bg-muted text-muted-foreground hover:text-foreground cursor-pointer"
                      title="Copiar ID"
                    >
                      {copiedId === viewingVariedade.id ? (
                        <Check className="size-3.5 text-emerald-500" />
                      ) : (
                        <Copy className="size-3.5" />
                      )}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          <DialogFooter className="gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setViewingVariedade(null)}
              className="cursor-pointer"
            >
              Fechar
            </Button>
            {canEdit("variedades") && viewingVariedade && (
              <Button
                size="sm"
                onClick={() => {
                  const target = viewingVariedade;
                  setViewingVariedade(null);
                  handleOpenEdit(target);
                }}
                className="cursor-pointer font-semibold gap-1.5"
              >
                <Edit2 className="size-3.5" />
                Editar Variedade
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* MODAL: Sincronização de Variedades */}
      <SincronizacaoModal
        open={isSyncModalOpen}
        onOpenChange={setIsSyncModalOpen}
        entidade="variedades"
        titulo="Sincronização de Variedades"
        descricao="Consulte e selecione as variedades retornadas pela API para importar no sistema."
        colunas={[
          {
            header: "Descrição da Variedade",
            accessor: (it: any) => <span className="font-semibold text-foreground">{it["descricao"]}</span>,
          },
          {
            header: "Cultura",
            accessor: (it: any) => <span className="text-muted-foreground">{it["cultura_id_externo"] || "—"}</span>,
            width: "160px",
          },
          {
            header: "Dias de Ciclo",
            accessor: (it: any) => (
              <span className="font-mono text-xs text-muted-foreground">
                {it["dias_ciclo"] ? `${it["dias_ciclo"]} dias` : "—"}
              </span>
            ),
            sortValue: (it: any) => (it["dias_ciclo"] ? Number(it["dias_ciclo"]) : null),
            width: "120px",
          },
          {
            header: "ID Externo",
            accessor: (it: any) => (
              <code className="font-mono text-xs text-muted-foreground">{it["id_externo"] || "—"}</code>
            ),
            width: "140px",
          },
        ]}
        onSuccess={loadData}
      />

      {/* ALERT DIALOG: Confirmação de Exclusão */}
      <AlertDialog open={Boolean(variedadeToDelete)} onOpenChange={(open) => !open && setVariedadeToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="text-destructive flex items-center gap-2">
              <Trash2 className="size-5" />
              Excluir Variedade
            </AlertDialogTitle>
            <AlertDialogDescription className="text-sm">
              Tem certeza que deseja excluir a variedade{" "}
              <strong className="text-foreground font-mono font-bold">"{variedadeToDelete?.descricao}"</strong>?
              <br />
              <span className="block mt-2 text-xs text-muted-foreground">
                Esta ação não pode ser desfeita e pode afetar planejamentos agrícolas que a utilizam.
              </span>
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
              {isDeleting ? (
                <>
                  <Loader2 className="size-3.5 animate-spin mr-1.5" />
                  Excluindo...
                </>
              ) : (
                "Sim, Excluir Variedade"
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
