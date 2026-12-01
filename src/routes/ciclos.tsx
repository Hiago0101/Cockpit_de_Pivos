import { useState, useEffect, useMemo } from "react";
import { createFileRoute } from "@tanstack/react-router";
import {
  CalendarRange,
  Plus,
  Search,
  Edit2,
  Trash2,
  RefreshCw,
  Loader2,
  AlertCircle,
  Eye,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
import { api, type Ciclo } from "@/services/api";
import { usePermissions } from "@/hooks/usePermissions";

export const Route = createFileRoute("/ciclos")({
  head: () => ({
    meta: [
      { title: "Cadastro de Ciclos — Cockpit de Pivôs" },
      { name: "description", content: "Cadastro, edição e manutenção de ciclos agrícolas de produção." },
      { property: "og:title", content: "Cadastro de Ciclos — Cockpit de Pivôs" },
      { property: "og:description", content: "Cadastro, edição e manutenção de ciclos agrícolas de produção." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: CiclosPage,
});

function CiclosPage() {
  const { canCreate, canEdit, canDelete } = usePermissions();
  const [ciclos, setCiclos] = useState<Ciclo[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");

  // Paginação
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  // Modal de Visualização (Somente Leitura)
  const [viewingCiclo, setViewingCiclo] = useState<Ciclo | null>(null);

  // Modal de Criação / Edição
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingCiclo, setEditingCiclo] = useState<Ciclo | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  // Campos do formulário (apenas a descrição)
  const [formDescricao, setFormDescricao] = useState("");

  // Modal de Exclusão
  const [cicloToDelete, setCicloToDelete] = useState<Ciclo | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const loadData = async () => {
    setIsLoading(true);
    try {
      const data = await api.getCiclos();
      setCiclos(data);
    } catch (err: any) {
      toast.error(err?.message || "Não foi possível carregar os ciclos de produção.");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleOpenCreate = () => {
    setEditingCiclo(null);
    setFormDescricao("");
    setModalError(null);
    setIsModalOpen(true);
  };

  const handleOpenEdit = (ciclo: Ciclo) => {
    setEditingCiclo(ciclo);
    setFormDescricao(ciclo.descricao || "");
    setModalError(null);
    setIsModalOpen(true);
  };

  const handleSaveCiclo = async (e: React.FormEvent) => {
    e.preventDefault();
    setModalError(null);

    const cleanDescricao = formDescricao.trim().toUpperCase();

    if (!cleanDescricao) {
      setModalError("A descrição do ciclo é obrigatória.");
      return;
    }

    setIsSubmitting(true);
    try {
      if (editingCiclo) {
        await api.updateCiclo(editingCiclo.id, {
          descricao: cleanDescricao,
        });
        toast.success(`Ciclo "${cleanDescricao}" atualizado com sucesso!`);
      } else {
        await api.createCiclo({
          descricao: cleanDescricao,
        });
        toast.success(`Ciclo "${cleanDescricao}" cadastrado com sucesso!`);
      }
      setIsModalOpen(false);
      loadData();
    } catch (err: any) {
      setModalError(err?.message || "Erro ao salvar ciclo de produção.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteCiclo = async () => {
    if (!cicloToDelete) return;
    setIsDeleting(true);
    try {
      await api.deleteCiclo(cicloToDelete.id);
      toast.success(`Ciclo "${cicloToDelete.descricao}" excluído com sucesso!`);
      setCicloToDelete(null);
      loadData();
    } catch (err: any) {
      toast.error(err?.message || "Não foi possível excluir o ciclo de produção.");
    } finally {
      setIsDeleting(false);
    }
  };

  // Filtragem
  const filteredCiclos = useMemo(() => {
    return ciclos.filter((c) => {
      if (!searchTerm) return true;
      const term = searchTerm.toLowerCase();
      return c.descricao.toLowerCase().includes(term);
    });
  }, [ciclos, searchTerm]);

  const cicloSortAccessors = useMemo(
    () => ({
      descricao: (c: Ciclo) => c.descricao || "",
    }),
    []
  );

  const {
    sortedItems: sortedCiclos,
    sortKey: cicloSortKey,
    sortDir: cicloSortDir,
    toggleSort: toggleCicloSort,
  } = useTableSort(filteredCiclos, cicloSortAccessors);

  // Paginação
  const totalPages = Math.max(1, Math.ceil(sortedCiclos.length / pageSize));
  const paginatedCiclos = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return sortedCiclos.slice(start, start + pageSize);
  }, [sortedCiclos, currentPage, pageSize]);

  return (
    <div className="flex-1 space-y-6 p-4 sm:p-6 lg:p-8 w-full max-w-[1600px] mx-auto">
      {/* Cabeçalho */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <div className="grid size-11 place-items-center rounded-xl bg-primary/10 border border-primary/20 text-primary shadow-xs">
            <CalendarRange className="size-5" />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
              Cadastro de Ciclos
            </h1>
            <p className="mt-1 text-xs sm:text-sm text-muted-foreground">
              Gerencie os ciclos produtivos agrícolas para vinculação nos planejamentos operacionais.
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
            title="Atualizar lista de ciclos"
          >
            <RefreshCw className={`size-3.5 ${isLoading ? "animate-spin" : ""}`} />
            <span className="hidden sm:inline">Atualizar</span>
          </Button>

          {canCreate("ciclos") && (
            <Button
              size="sm"
              onClick={handleOpenCreate}
              className="h-9 gap-1.5 text-xs font-semibold cursor-pointer shadow-xs bg-primary hover:bg-primary/90 text-primary-foreground"
            >
              <Plus className="size-4" />
              Novo Ciclo
            </Button>
          )}
        </div>
      </div>

      {/* Busca */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between pt-1">
        <div className="flex flex-col gap-1.5 flex-1 max-w-md">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="text"
              placeholder="Buscar ciclo por descrição..."
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                setCurrentPage(1);
              }}
              className="pl-9 h-9 text-xs bg-background border-border/80"
            />
          </div>
          <div className="text-xs font-medium text-muted-foreground pl-1">
            Total de {filteredCiclos.length} ciclo(s) listado(s)
          </div>
        </div>
      </div>

      {/* Tabela de Ciclos */}
      <Card className="shadow-xs border-border/80 overflow-hidden">
        <CardContent className="p-0">
          {isLoading ? (
            <div className="flex flex-col items-center justify-center py-16 text-center">
              <Loader2 className="size-8 animate-spin text-primary mb-2" />
              <p className="text-sm font-medium text-muted-foreground">Carregando ciclos...</p>
            </div>
          ) : filteredCiclos.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-center px-4">
              <div className="size-12 rounded-full bg-muted/60 flex items-center justify-center mb-3">
                <CalendarRange className="size-6 text-muted-foreground/60" />
              </div>
              <h3 className="text-base font-semibold text-foreground">Nenhum ciclo encontrado</h3>
              <p className="text-xs text-muted-foreground max-w-sm mt-1 mb-4">
                {searchTerm
                  ? "Nenhum resultado corresponde aos termos da pesquisa."
                  : "Nenhum ciclo cadastrado. Clique no botão abaixo para adicionar o primeiro ciclo."}
              </p>
              {canCreate("ciclos") && (
                <Button size="sm" onClick={handleOpenCreate} className="gap-1.5 text-xs font-semibold cursor-pointer">
                  <Plus className="size-3.5" />
                  Cadastrar Primeiro Ciclo
                </Button>
              )}
            </div>
          ) : (
            <>
              <DataTablePagination
                currentPage={currentPage}
                totalPages={totalPages}
                pageSize={pageSize}
                totalItems={filteredCiclos.length}
                onPageChange={setCurrentPage}
                onPageSizeChange={(size) => {
                  setPageSize(size);
                  setCurrentPage(1);
                }}
                itemName="ciclos"
                position="top"
              />
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-muted/40 border-b border-border/60 text-[11px] font-semibold text-muted-foreground uppercase tracking-wider select-none">
                    <tr>
                      <SortableTh columnKey="descricao" sortKey={cicloSortKey} sortDir={cicloSortDir} onSort={(k) => { toggleCicloSort(k); setCurrentPage(1); }} className="px-6 py-3.5">
                        Descrição do Ciclo
                      </SortableTh>
                      <th className="px-6 py-3.5 text-right">Ações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60">
                    {paginatedCiclos.map((ciclo) => (
                      <tr key={ciclo.id} className="hover:bg-muted/30 transition-colors">
                        {/* Descrição */}
                        <td className="px-6 py-4">
                          <span className="font-semibold text-foreground text-sm">
                            {ciclo.descricao}
                          </span>
                        </td>

                        {/* Ações */}
                        <td className="px-6 py-4 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => setViewingCiclo(ciclo)}
                              className="h-8 px-2.5 text-xs text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer"
                              title="Visualizar Ciclo"
                            >
                              <Eye className="size-3.5 text-primary" />
                            </Button>

                            {canEdit("ciclos") && (
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => handleOpenEdit(ciclo)}
                                className="h-8 px-2.5 text-xs cursor-pointer hover:bg-muted"
                                title="Editar Ciclo"
                              >
                                <Edit2 className="size-3.5" />
                              </Button>
                            )}

                            {canDelete("ciclos") && (
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => setCicloToDelete(ciclo)}
                                className="h-8 px-2.5 text-xs text-destructive hover:bg-destructive/10 hover:text-destructive cursor-pointer"
                                title="Excluir Ciclo"
                              >
                                <Trash2 className="size-3.5" />
                              </Button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      {/* MODAL: Criação / Edição de Ciclo (pede apenas descrição) */}
      <Dialog open={isModalOpen} onOpenChange={setIsModalOpen}>
        <DialogContent className="max-w-md p-5 sm:p-6">
          <DialogHeader className="pb-1">
            <DialogTitle className="text-lg font-bold">
              {editingCiclo ? "Editar Ciclo" : "Novo Ciclo"}
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              {editingCiclo
                ? "Atualize a descrição do ciclo agrícola de produção."
                : "Informe a descrição para cadastrar um novo ciclo agrícola."}
            </DialogDescription>
          </DialogHeader>

          {modalError && (
            <div className="rounded-md border border-destructive/30 bg-destructive/10 p-2.5 text-xs text-destructive flex items-center gap-2">
              <AlertCircle className="size-4 shrink-0" />
              <span>{modalError}</span>
            </div>
          )}

          <form onSubmit={handleSaveCiclo} className="space-y-4 pt-1">
            <div className="space-y-1.5">
              <Label htmlFor="descricao" className="text-xs font-semibold">
                Descrição do Ciclo *
              </Label>
              <Input
                id="descricao"
                placeholder="Ex: 1º CICLO, SAFRINHA, CICLO DE INVERNO"
                value={formDescricao}
                onChange={(e) => setFormDescricao(e.target.value.toUpperCase())}
                className="h-9 text-xs font-medium uppercase"
                autoFocus
              />
              <span className="text-[11px] text-muted-foreground">
                Descrição identificadora do ciclo utilizada nos planejamentos.
              </span>
            </div>

            <DialogFooter className="pt-3 gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setIsModalOpen(false)}
                disabled={isSubmitting}
                className="text-xs cursor-pointer"
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={isSubmitting}
                className="text-xs font-semibold cursor-pointer bg-primary hover:bg-primary/90 text-primary-foreground"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="size-3.5 mr-1.5 animate-spin" />
                    Salvando...
                  </>
                ) : (
                  editingCiclo ? "Salvar Alterações" : "Cadastrar Ciclo"
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* MODAL: Visualização de Ciclo */}
      <Dialog open={Boolean(viewingCiclo)} onOpenChange={(open) => !open && setViewingCiclo(null)}>
        <DialogContent className="max-w-md p-5 sm:p-6">
          <DialogHeader className="pb-1">
            <DialogTitle className="text-lg font-bold flex items-center gap-2">
              <CalendarRange className="size-5 text-primary" />
              Detalhes do Ciclo
            </DialogTitle>
          </DialogHeader>

          {viewingCiclo && (
            <div className="space-y-4 pt-2">
              <div className="space-y-1">
                <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                  Descrição do Ciclo
                </span>
                <p className="text-base font-bold text-foreground">
                  {viewingCiclo.descricao}
                </p>
              </div>
            </div>
          )}

          <DialogFooter className="pt-4">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setViewingCiclo(null)}
              className="text-xs cursor-pointer"
            >
              Fechar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ALERT DIALOG: Confirmação de Exclusão */}
      <AlertDialog open={Boolean(cicloToDelete)} onOpenChange={(open) => !open && setCicloToDelete(null)}>
        <AlertDialogContent className="max-w-md">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-base font-bold">
              Confirmar exclusão de ciclo
            </AlertDialogTitle>
            <AlertDialogDescription className="text-xs text-muted-foreground">
              Tem certeza que deseja excluir o ciclo{" "}
              <strong className="text-foreground">{cicloToDelete?.descricao}</strong>?
              Esta ação não pode ser desfeita.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="gap-2">
            <AlertDialogCancel disabled={isDeleting} className="text-xs cursor-pointer">
              Cancelar
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeleteCiclo}
              disabled={isDeleting}
              className="text-xs font-semibold bg-destructive hover:bg-destructive/90 text-destructive-foreground cursor-pointer"
            >
              {isDeleting ? "Excluindo..." : "Sim, Excluir"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
