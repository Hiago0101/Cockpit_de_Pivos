import { useEffect, useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import {
  FolderKanban,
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
  Package,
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
import { SincronizacaoModal } from "@/components/common/SincronizacaoModal";
import { api, type GrupoProduto } from "@/services/api";
import { usePermissions } from "@/hooks/usePermissions";

export const Route = createFileRoute("/grupos-produto")({
  head: () => ({
    meta: [
      { title: "Grupos de Produto — Cockpit Agrícola" },
      {
        name: "description",
        content: "Cadastro, consulta e manutenção de grupos de produto e identificadores de integração externa.",
      },
      { property: "og:title", content: "Grupos de Produto — Cockpit Agrícola" },
      { property: "og:type", content: "website" },
    ],
  }),
  component: GruposProdutoPage,
});

function GruposProdutoPage() {
  const { canCreate, canEdit, canDelete, canSync } = usePermissions();
  const [grupos, setGrupos] = useState<GrupoProduto[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");

  // Paginação
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  // Modal de Criação / Edição
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingGrupo, setEditingGrupo] = useState<GrupoProduto | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  // Campos do formulário
  const [formCodigo, setFormCodigo] = useState("");
  const [formDescricao, setFormDescricao] = useState("");
  const [formIdExterno, setFormIdExterno] = useState("");

  // Modal de Visualização
  const [viewingGrupo, setViewingGrupo] = useState<GrupoProduto | null>(null);

  // Modal de Exclusão
  const [grupoToDelete, setGrupoToDelete] = useState<GrupoProduto | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Modal de Sincronização API
  const [isSyncModalOpen, setIsSyncModalOpen] = useState(false);

  // Feedback de cópia
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const loadData = async () => {
    setIsLoading(true);
    try {
      const data = await api.getGruposProduto();
      setGrupos(data);
    } catch (err: any) {
      toast.error(err?.message || "Erro ao carregar grupos de produto.");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const filteredGrupos = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return grupos;
    return grupos.filter(
      (g) =>
        (g.codigo || "").toLowerCase().includes(q) ||
        (g.descricao || "").toLowerCase().includes(q) ||
        (g.id_externo || "").toLowerCase().includes(q)
    );
  }, [grupos, searchTerm]);

  const { sortedItems, sortKey, sortDir, toggleSort } = useTableSort(
    filteredGrupos,
    {
      codigo: (g) => g.codigo || "",
      descricao: (g) => g.descricao || "",
      produtos_count: (g) => g.produtos_count ?? 0,
      id_externo: (g) => g.id_externo || "",
    },
    "codigo",
    "asc"
  );

  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, pageSize]);

  const totalPages = Math.max(1, Math.ceil(sortedItems.length / pageSize));
  const paginatedGrupos = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return sortedItems.slice(start, start + pageSize);
  }, [sortedItems, currentPage, pageSize]);

  const totalProdutosVinculados = useMemo(
    () => grupos.reduce((acc, g) => acc + (g.produtos_count || 0), 0),
    [grupos]
  );

  const totalIntegrados = useMemo(
    () => grupos.filter((g) => Boolean((g.id_externo || "").trim())).length,
    [grupos]
  );

  const handleOpenCreate = () => {
    setEditingGrupo(null);
    setFormCodigo("");
    setFormDescricao("");
    setFormIdExterno("");
    setModalError(null);
    setIsModalOpen(true);
  };

  const handleOpenEdit = (grupo: GrupoProduto) => {
    setEditingGrupo(grupo);
    setFormCodigo(grupo.codigo || "");
    setFormDescricao(grupo.descricao || "");
    setFormIdExterno(grupo.id_externo || "");
    setModalError(null);
    setIsModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setModalError(null);

    const codClean = formCodigo.trim().toUpperCase();
    const descClean = formDescricao.trim().toUpperCase();
    const idExtClean = formIdExterno.trim();

    if (!codClean) {
      setModalError("Informe o código do grupo de produto.");
      return;
    }
    if (!descClean) {
      setModalError("Informe a descrição do grupo de produto.");
      return;
    }

    setIsSubmitting(true);
    try {
      const payload: Partial<GrupoProduto> = {
        codigo: codClean,
        descricao: descClean,
        id_externo: idExtClean,
      };
      if (editingGrupo) {
        await api.updateGrupoProduto(editingGrupo.id, payload);
        toast.success(`Grupo de produto "${codClean} - ${descClean}" atualizado com sucesso.`);
      } else {
        await api.createGrupoProduto(payload);
        toast.success(`Grupo de produto "${codClean} - ${descClean}" cadastrado com sucesso.`);
      }
      setIsModalOpen(false);
      await loadData();
    } catch (err: any) {
      setModalError(err?.message || "Não foi possível salvar o grupo de produto.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (!grupoToDelete) return;
    setIsDeleting(true);
    try {
      await api.deleteGrupoProduto(grupoToDelete.id);
      toast.success(`Grupo "${grupoToDelete.codigo} - ${grupoToDelete.descricao}" excluído.`);
      setGrupoToDelete(null);
      await loadData();
    } catch (err: any) {
      toast.error(err?.message || "Não foi possível excluir o grupo de produto.");
    } finally {
      setIsDeleting(false);
    }
  };

  const handleCopy = (val: string) => {
    navigator.clipboard.writeText(val);
    setCopiedId(val);
    setTimeout(() => setCopiedId(null), 1800);
  };

  return (
    <div className="flex-1 min-w-0 w-full space-y-6 p-4 sm:p-6 lg:p-8 2xl:px-10">
      {/* Cabeçalho */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="grid size-11 place-items-center rounded-xl bg-primary/10 text-primary border border-primary/20 shadow-xs shrink-0">
            <FolderKanban className="size-5" />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight text-foreground">
              Grupos de Produto
            </h1>
            <p className="text-xs text-muted-foreground">
              Categorização de insumos e produtos agrícolas com código e vínculo externo
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <Button
            variant="outline"
            size="sm"
            onClick={loadData}
            disabled={isLoading}
            className="gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`size-3.5 ${isLoading ? "animate-spin" : ""}`} />
            Atualizar
          </Button>
          {canSync("grupos_produto") && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => setIsSyncModalOpen(true)}
              className="gap-1.5 border-primary/40 text-primary hover:bg-primary/5 cursor-pointer"
            >
              <CloudDownload className="size-3.5" />
              Sincronizar API
            </Button>
          )}
          {canCreate("grupos_produto") && (
            <Button size="sm" onClick={handleOpenCreate} className="gap-1.5 cursor-pointer">
              <Plus className="size-4" />
              Novo Grupo
            </Button>
          )}
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <Card className="border-border shadow-xs">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-muted-foreground">Grupos Cadastrados</p>
              <p className="text-2xl font-bold text-foreground mt-1">{grupos.length}</p>
            </div>
            <div className="grid size-10 place-items-center rounded-lg bg-primary/10 text-primary">
              <FolderKanban className="size-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-border shadow-xs">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-muted-foreground">Produtos Vinculados</p>
              <p className="text-2xl font-bold text-foreground mt-1">{totalProdutosVinculados}</p>
            </div>
            <div className="grid size-10 place-items-center rounded-lg bg-blue-500/10 text-blue-600 dark:text-blue-400">
              <Package className="size-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-border shadow-xs">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-muted-foreground">Integrados (ID Externo)</p>
              <p className="text-2xl font-bold text-foreground mt-1">{totalIntegrados}</p>
            </div>
            <div className="grid size-10 place-items-center rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
              <Database className="size-5" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Filtro & Tabela */}
      <Card className="border-border shadow-xs overflow-hidden">
        <div className="p-4 border-b border-border flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="size-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
            <Input
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Buscar por código, descrição ou ID externo..."
              className="pl-9 h-9 text-xs"
            />
          </div>
          <span className="text-xs text-muted-foreground">
            {sortedItems.length} {sortedItems.length === 1 ? "grupo encontrado" : "grupos encontrados"}
          </span>
        </div>

        {isLoading ? (
          <div className="py-16 flex flex-col items-center justify-center gap-2 text-xs text-muted-foreground">
            <Loader2 className="size-5 animate-spin text-primary" />
            <span>Carregando grupos de produto...</span>
          </div>
        ) : sortedItems.length === 0 ? (
          <div className="py-16 text-center space-y-2">
            <FolderKanban className="size-10 text-muted-foreground/40 mx-auto" />
            <p className="text-sm font-medium text-foreground">
              {searchTerm ? "Nenhum grupo encontrado para a busca." : "Nenhum grupo de produto cadastrado."}
            </p>
            {!searchTerm && canCreate("grupos_produto") && (
              <Button size="sm" variant="outline" onClick={handleOpenCreate} className="mt-2 gap-1.5 cursor-pointer">
                <Plus className="size-3.5" />
                Cadastrar primeiro grupo
              </Button>
            )}
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-muted/40 border-b border-border text-[11px] font-semibold text-muted-foreground uppercase tracking-wider select-none">
                  <tr>
                    <SortableTh
                      columnKey="codigo"
                      sortKey={sortKey}
                      sortDir={sortDir}
                      onSort={(k) => {
                        toggleSort(k);
                        setCurrentPage(1);
                      }}
                      className="py-2.5 px-4 w-[160px]"
                    >
                      Código
                    </SortableTh>
                    <SortableTh
                      columnKey="descricao"
                      sortKey={sortKey}
                      sortDir={sortDir}
                      onSort={(k) => {
                        toggleSort(k);
                        setCurrentPage(1);
                      }}
                      className="py-2.5 px-4"
                    >
                      Descrição
                    </SortableTh>
                    <SortableTh
                      columnKey="produtos_count"
                      sortKey={sortKey}
                      sortDir={sortDir}
                      onSort={(k) => {
                        toggleSort(k);
                        setCurrentPage(1);
                      }}
                      className="py-2.5 px-4 w-[130px]"
                    >
                      Produtos
                    </SortableTh>
                    <SortableTh
                      columnKey="id_externo"
                      sortKey={sortKey}
                      sortDir={sortDir}
                      onSort={(k) => {
                        toggleSort(k);
                        setCurrentPage(1);
                      }}
                      className="py-2.5 px-4 w-[180px]"
                    >
                      ID Externo
                    </SortableTh>
                    <th className="py-2.5 px-4 text-right font-semibold uppercase tracking-wider text-[11px] w-[140px]">
                      Ações
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/70">
                  {paginatedGrupos.map((grupo) => (
                    <tr key={grupo.id} className="hover:bg-muted/25 transition-colors">
                      <td className="py-3 px-4 font-mono font-semibold text-foreground whitespace-nowrap">
                        {grupo.codigo}
                      </td>
                      <td className="py-3 px-4 font-medium text-foreground">
                        {grupo.descricao}
                      </td>
                      <td className="py-3 px-4">
                        <Badge variant="secondary" className="text-[11px] font-mono">
                          {grupo.produtos_count ?? 0} {(grupo.produtos_count ?? 0) === 1 ? "produto" : "produtos"}
                        </Badge>
                      </td>
                      <td className="py-3 px-4 font-mono text-muted-foreground">
                        {grupo.id_externo ? (
                          <Badge variant="outline" className="font-mono text-[11px]">
                            {grupo.id_externo}
                          </Badge>
                        ) : (
                          <span className="text-muted-foreground/60">—</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center gap-1">
                          <Button
                            variant="ghost"
                            size="icon"
                            className="size-7 text-muted-foreground hover:text-foreground cursor-pointer"
                            onClick={() => setViewingGrupo(grupo)}
                            title="Visualizar detalhes"
                          >
                            <Eye className="size-3.5" />
                          </Button>
                          {canEdit("grupos_produto") && (
                            <Button
                              variant="ghost"
                              size="icon"
                              className="size-7 text-muted-foreground hover:text-primary cursor-pointer"
                              onClick={() => handleOpenEdit(grupo)}
                              title="Editar"
                            >
                              <Edit2 className="size-3.5" />
                            </Button>
                          )}
                          {canDelete("grupos_produto") && (
                            <Button
                              variant="ghost"
                              size="icon"
                              className="size-7 text-muted-foreground hover:text-destructive cursor-pointer"
                              onClick={() => setGrupoToDelete(grupo)}
                              title="Excluir"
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

            <div className="p-3 border-t border-border">
              <DataTablePagination
                currentPage={currentPage}
                totalPages={totalPages}
                pageSize={pageSize}
                totalItems={sortedItems.length}
                onPageChange={setCurrentPage}
                onPageSizeChange={setPageSize}
                itemName="grupos"
              />
            </div>
          </>
        )}
      </Card>

      {/* Modal Criar / Editar */}
      <Dialog open={isModalOpen} onOpenChange={setIsModalOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <FolderKanban className="size-4 text-primary" />
              {editingGrupo ? "Editar Grupo de Produto" : "Novo Grupo de Produto"}
            </DialogTitle>
            <DialogDescription>
              Informe o código, a descrição e o identificador externo opcional para integração.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSubmit} className="space-y-4">
            {modalError && (
              <div className="rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive flex items-start gap-2">
                <AlertCircle className="size-4 shrink-0 mt-0.5" />
                <span>{modalError}</span>
              </div>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="grupo-codigo">Código *</Label>
              <Input
                id="grupo-codigo"
                value={formCodigo}
                onChange={(e) => setFormCodigo(e.target.value.toUpperCase())}
                placeholder="Ex.: HERB, FUNG, ADUBO..."
                maxLength={50}
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="grupo-descricao">Descrição *</Label>
              <Input
                id="grupo-descricao"
                value={formDescricao}
                onChange={(e) => setFormDescricao(e.target.value.toUpperCase())}
                placeholder="Ex.: HERBICIDAS, FUNGICIDAS, FERTILIZANTES..."
                maxLength={255}
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="grupo-id-externo">ID Externo (opcional)</Label>
              <Input
                id="grupo-id-externo"
                value={formIdExterno}
                onChange={(e) => setFormIdExterno(e.target.value)}
                placeholder="Identificador do grupo no ERP / sistema externo"
                maxLength={100}
              />
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsModalOpen(false)}
                disabled={isSubmitting}
              >
                Cancelar
              </Button>
              <Button type="submit" disabled={isSubmitting} className="gap-1.5">
                {isSubmitting && <Loader2 className="size-3.5 animate-spin" />}
                {editingGrupo ? "Salvar Alterações" : "Cadastrar"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Modal Visualização */}
      <Dialog open={Boolean(viewingGrupo)} onOpenChange={(open) => !open && setViewingGrupo(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <FolderKanban className="size-4 text-primary" />
              Detalhes do Grupo de Produto
            </DialogTitle>
          </DialogHeader>
          {viewingGrupo && (
            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3 rounded-lg border border-border bg-muted/20 p-3">
                <div>
                  <span className="text-[10px] uppercase text-muted-foreground block">Código</span>
                  <span className="font-mono font-bold text-foreground text-sm">{viewingGrupo.codigo}</span>
                </div>
                <div>
                  <span className="text-[10px] uppercase text-muted-foreground block">Produtos Vinculados</span>
                  <span className="font-semibold text-foreground text-sm">
                    {viewingGrupo.produtos_count ?? 0}
                  </span>
                </div>
                <div className="col-span-2">
                  <span className="text-[10px] uppercase text-muted-foreground block">Descrição</span>
                  <span className="font-semibold text-foreground">{viewingGrupo.descricao}</span>
                </div>
                <div className="col-span-2">
                  <span className="text-[10px] uppercase text-muted-foreground block">ID Externo</span>
                  <div className="flex items-center gap-2 mt-0.5">
                    <span className="font-mono text-foreground">{viewingGrupo.id_externo || "Não informado"}</span>
                    {viewingGrupo.id_externo && (
                      <button
                        type="button"
                        onClick={() => handleCopy(viewingGrupo.id_externo!)}
                        className="text-muted-foreground hover:text-foreground cursor-pointer"
                        title="Copiar ID Externo"
                      >
                        {copiedId === viewingGrupo.id_externo ? (
                          <Check className="size-3.5 text-emerald-500" />
                        ) : (
                          <Copy className="size-3.5" />
                        )}
                      </button>
                    )}
                  </div>
                </div>
              </div>
              <DialogFooter>
                <Button variant="outline" size="sm" onClick={() => setViewingGrupo(null)}>
                  Fechar
                </Button>
                {canEdit("grupos_produto") && (
                  <Button
                    size="sm"
                    onClick={() => {
                      const target = viewingGrupo;
                      setViewingGrupo(null);
                      handleOpenEdit(target);
                    }}
                  >
                    Editar
                  </Button>
                )}
              </DialogFooter>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Modal Exclusão */}
      <AlertDialog open={Boolean(grupoToDelete)} onOpenChange={(open) => !open && setGrupoToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir Grupo de Produto?</AlertDialogTitle>
            <AlertDialogDescription>
              Tem certeza que deseja excluir o grupo{" "}
              <strong>
                {grupoToDelete?.codigo} - {grupoToDelete?.descricao}
              </strong>
              ? Esta ação não poderá ser desfeita (grupos com produtos vinculados não podem ser excluídos).
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeleting}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              disabled={isDeleting}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {isDeleting ? "Excluindo..." : "Confirmar Exclusão"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Modal Sincronização API */}
      <SincronizacaoModal
        open={isSyncModalOpen}
        onOpenChange={setIsSyncModalOpen}
        entidade="grupos_produto"
        titulo="Sincronização de Grupos de Produto"
        descricao="Consulte e importe grupos de produto retornados pela API externa configurada."
        onSuccess={loadData}
        colunas={[
          { header: "ID Externo", accessor: (it) => <span className="font-mono">{it.id_externo || "—"}</span> },
          { header: "Código", accessor: (it) => <span className="font-mono font-semibold">{it.codigo || "—"}</span> },
          { header: "Descrição", accessor: (it) => it.descricao || "—" },
        ]}
      />
    </div>
  );
}
