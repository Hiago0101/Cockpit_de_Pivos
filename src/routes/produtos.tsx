import { useEffect, useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import {
  Package,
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
  FolderKanban,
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
import { SincronizacaoModal } from "@/components/common/SincronizacaoModal";
import { api, type Produto, type GrupoProduto } from "@/services/api";
import { usePermissions } from "@/hooks/usePermissions";

export const Route = createFileRoute("/produtos")({
  head: () => ({
    meta: [
      { title: "Produtos — Cockpit Agrícola" },
      {
        name: "description",
        content: "Cadastro, consulta e manutenção de produtos e insumos vinculados aos grupos de produto.",
      },
      { property: "og:title", content: "Produtos — Cockpit Agrícola" },
      { property: "og:type", content: "website" },
    ],
  }),
  component: ProdutosPage,
});

function ProdutosPage() {
  const { canCreate, canEdit, canDelete, canSync } = usePermissions();
  const [produtos, setProdutos] = useState<Produto[]>([]);
  const [grupos, setGrupos] = useState<GrupoProduto[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedGrupoFilters, setSelectedGrupoFilters] = useState<string[]>([]);

  // Paginação
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  // Modal Criar / Editar
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingProduto, setEditingProduto] = useState<Produto | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  // Campos do formulário
  const [formCodigo, setFormCodigo] = useState("");
  const [formDescricao, setFormDescricao] = useState("");
  const [formGrupoId, setFormGrupoId] = useState("");
  const [formIdExterno, setFormIdExterno] = useState("");

  // Modal Visualização
  const [viewingProduto, setViewingProduto] = useState<Produto | null>(null);

  // Modal Exclusão
  const [produtoToDelete, setProdutoToDelete] = useState<Produto | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Modal Sincronização API
  const [isSyncModalOpen, setIsSyncModalOpen] = useState(false);

  // Feedback cópia
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const loadData = async () => {
    setIsLoading(true);
    try {
      const [gruposData, produtosData] = await Promise.all([
        api.getGruposProduto(),
        api.getProdutos(),
      ]);
      setGrupos(gruposData);
      setProdutos(produtosData);
    } catch (err: any) {
      toast.error(err?.message || "Erro ao carregar produtos.");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const grupoFilterOptions = useMemo(
    () =>
      grupos.map((g) => ({
        id: g.id,
        label: `${g.codigo} - ${g.descricao}`,
      })),
    [grupos]
  );

  const filteredProdutos = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return produtos.filter((p) => {
      if (selectedGrupoFilters.length > 0 && !selectedGrupoFilters.includes(String(p.grupo_produto))) {
        return false;
      }
      if (!q) return true;
      return (
        (p.codigo || "").toLowerCase().includes(q) ||
        (p.descricao || "").toLowerCase().includes(q) ||
        (p.id_externo || "").toLowerCase().includes(q) ||
        (p.grupo_produto_codigo || "").toLowerCase().includes(q) ||
        (p.grupo_produto_descricao || "").toLowerCase().includes(q)
      );
    });
  }, [produtos, searchTerm, selectedGrupoFilters]);

  const { sortedItems, sortKey, sortDir, toggleSort } = useTableSort(
    filteredProdutos,
    {
      codigo: (p) => p.codigo || "",
      descricao: (p) => p.descricao || "",
      grupo: (p) => `${p.grupo_produto_codigo || ""} ${p.grupo_produto_descricao || ""}`,
      id_externo: (p) => p.id_externo || "",
    },
    "codigo",
    "asc"
  );

  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, selectedGrupoFilters, pageSize]);

  const totalPages = Math.max(1, Math.ceil(sortedItems.length / pageSize));
  const paginatedProdutos = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return sortedItems.slice(start, start + pageSize);
  }, [sortedItems, currentPage, pageSize]);

  const totalGruposUtilizados = useMemo(
    () => new Set(produtos.map((p) => p.grupo_produto).filter(Boolean)).size,
    [produtos]
  );

  const totalIntegrados = useMemo(
    () => produtos.filter((p) => Boolean((p.id_externo || "").trim())).length,
    [produtos]
  );

  const handleOpenCreate = () => {
    setEditingProduto(null);
    setFormCodigo("");
    setFormDescricao("");
    setFormGrupoId(grupos[0]?.id || "");
    setFormIdExterno("");
    setModalError(null);
    setIsModalOpen(true);
  };

  const handleOpenEdit = (produto: Produto) => {
    setEditingProduto(produto);
    setFormCodigo(produto.codigo || "");
    setFormDescricao(produto.descricao || "");
    setFormGrupoId(produto.grupo_produto || "");
    setFormIdExterno(produto.id_externo || "");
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
      setModalError("Informe o código do produto.");
      return;
    }
    if (!descClean) {
      setModalError("Informe a descrição do produto.");
      return;
    }
    if (!formGrupoId) {
      setModalError("Selecione o grupo de produto vinculado.");
      return;
    }

    setIsSubmitting(true);
    try {
      const payload: Partial<Produto> = {
        codigo: codClean,
        descricao: descClean,
        grupo_produto: formGrupoId,
        id_externo: idExtClean,
      };
      if (editingProduto) {
        await api.updateProduto(editingProduto.id, payload);
        toast.success(`Produto "${codClean} - ${descClean}" atualizado com sucesso.`);
      } else {
        await api.createProduto(payload);
        toast.success(`Produto "${codClean} - ${descClean}" cadastrado com sucesso.`);
      }
      setIsModalOpen(false);
      await loadData();
    } catch (err: any) {
      setModalError(err?.message || "Não foi possível salvar o produto.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (!produtoToDelete) return;
    setIsDeleting(true);
    try {
      await api.deleteProduto(produtoToDelete.id);
      toast.success(`Produto "${produtoToDelete.codigo} - ${produtoToDelete.descricao}" excluído.`);
      setProdutoToDelete(null);
      await loadData();
    } catch (err: any) {
      toast.error(err?.message || "Não foi possível excluir o produto.");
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
            <Package className="size-5" />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight text-foreground">Produtos</h1>
            <p className="text-xs text-muted-foreground">
              Catálogo de produtos e insumos vinculados aos grupos de produto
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
          {canSync("produtos") && (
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
          {canCreate("produtos") && (
            <Button size="sm" onClick={handleOpenCreate} className="gap-1.5 cursor-pointer">
              <Plus className="size-4" />
              Novo Produto
            </Button>
          )}
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <Card className="border-border shadow-xs">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-muted-foreground">Produtos Cadastrados</p>
              <p className="text-2xl font-bold text-foreground mt-1">{produtos.length}</p>
            </div>
            <div className="grid size-10 place-items-center rounded-lg bg-primary/10 text-primary">
              <Package className="size-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-border shadow-xs">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-muted-foreground">Grupos Utilizados</p>
              <p className="text-2xl font-bold text-foreground mt-1">
                {totalGruposUtilizados}
                <span className="text-xs font-normal text-muted-foreground ml-1">/ {grupos.length}</span>
              </p>
            </div>
            <div className="grid size-10 place-items-center rounded-lg bg-blue-500/10 text-blue-600 dark:text-blue-400">
              <FolderKanban className="size-5" />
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

      {/* Filtros & Tabela */}
      <Card className="border-border shadow-xs overflow-hidden">
        <div className="p-4 border-b border-border flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 flex-1">
            <div className="relative flex-1 max-w-md">
              <Search className="size-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
              <Input
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Buscar por código, descrição, grupo ou ID externo..."
                className="pl-9 h-8 text-xs"
              />
            </div>

            <div className="w-full sm:w-64">
              <SearchableFilterSelect
                label="Grupos"
                allLabel="Todos os Grupos de Produto"
                searchPlaceholder="Pesquisar grupo..."
                icon={<FolderKanban className="size-3.5 text-muted-foreground" />}
                options={grupoFilterOptions}
                selectedIds={selectedGrupoFilters}
                onChange={setSelectedGrupoFilters}
              />
            </div>
          </div>

          <span className="text-xs text-muted-foreground shrink-0">
            {sortedItems.length} {sortedItems.length === 1 ? "produto encontrado" : "produtos encontrados"}
          </span>
        </div>

        {isLoading ? (
          <div className="py-16 flex flex-col items-center justify-center gap-2 text-xs text-muted-foreground">
            <Loader2 className="size-5 animate-spin text-primary" />
            <span>Carregando produtos...</span>
          </div>
        ) : sortedItems.length === 0 ? (
          <div className="py-16 text-center space-y-2">
            <Package className="size-10 text-muted-foreground/40 mx-auto" />
            <p className="text-sm font-medium text-foreground">
              {searchTerm || selectedGrupoFilters.length > 0
                ? "Nenhum produto encontrado para os filtros aplicados."
                : "Nenhum produto cadastrado."}
            </p>
            {!searchTerm && selectedGrupoFilters.length === 0 && canCreate("produtos") && (
              <Button size="sm" variant="outline" onClick={handleOpenCreate} className="mt-2 gap-1.5 cursor-pointer">
                <Plus className="size-3.5" />
                Cadastrar primeiro produto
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
                      className="py-2.5 px-4 w-[150px]"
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
                      columnKey="grupo"
                      sortKey={sortKey}
                      sortDir={sortDir}
                      onSort={(k) => {
                        toggleSort(k);
                        setCurrentPage(1);
                      }}
                      className="py-2.5 px-4 w-[260px]"
                    >
                      Grupo de Produto
                    </SortableTh>
                    <SortableTh
                      columnKey="id_externo"
                      sortKey={sortKey}
                      sortDir={sortDir}
                      onSort={(k) => {
                        toggleSort(k);
                        setCurrentPage(1);
                      }}
                      className="py-2.5 px-4 w-[170px]"
                    >
                      ID Externo
                    </SortableTh>
                    <th className="py-2.5 px-4 text-right font-semibold uppercase tracking-wider text-[11px] w-[140px]">
                      Ações
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/70">
                  {paginatedProdutos.map((produto) => (
                    <tr key={produto.id} className="hover:bg-muted/25 transition-colors">
                      <td className="py-3 px-4 font-mono font-semibold text-foreground whitespace-nowrap">
                        {produto.codigo}
                      </td>
                      <td className="py-3 px-4 font-medium text-foreground">
                        {produto.descricao}
                      </td>
                      <td className="py-3 px-4">
                        <Badge
                          variant="outline"
                          className="text-[11px] gap-1 bg-primary/5 text-primary border-primary/25 font-medium"
                        >
                          <FolderKanban className="size-3 shrink-0" />
                          <span className="truncate max-w-[210px]">
                            {produto.grupo_produto_codigo
                              ? `${produto.grupo_produto_codigo} - ${produto.grupo_produto_descricao || ""}`
                              : produto.grupo_produto_descricao || "—"}
                          </span>
                        </Badge>
                      </td>
                      <td className="py-3 px-4 font-mono text-muted-foreground">
                        {produto.id_externo ? (
                          <Badge variant="outline" className="font-mono text-[11px]">
                            {produto.id_externo}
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
                            onClick={() => setViewingProduto(produto)}
                            title="Visualizar detalhes"
                          >
                            <Eye className="size-3.5" />
                          </Button>
                          {canEdit("produtos") && (
                            <Button
                              variant="ghost"
                              size="icon"
                              className="size-7 text-muted-foreground hover:text-primary cursor-pointer"
                              onClick={() => handleOpenEdit(produto)}
                              title="Editar"
                            >
                              <Edit2 className="size-3.5" />
                            </Button>
                          )}
                          {canDelete("produtos") && (
                            <Button
                              variant="ghost"
                              size="icon"
                              className="size-7 text-muted-foreground hover:text-destructive cursor-pointer"
                              onClick={() => setProdutoToDelete(produto)}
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
                itemName="produtos"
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
              <Package className="size-4 text-primary" />
              {editingProduto ? "Editar Produto" : "Novo Produto"}
            </DialogTitle>
            <DialogDescription>
              Preencha o código, descrição, grupo de produto vinculado e ID externo opcional.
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
              <Label htmlFor="produto-grupo">Grupo de Produto *</Label>
              <select
                id="produto-grupo"
                value={formGrupoId}
                onChange={(e) => setFormGrupoId(e.target.value)}
                required
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              >
                <option value="">Selecione um grupo de produto...</option>
                {grupos.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.codigo} - {g.descricao}
                  </option>
                ))}
              </select>
              {grupos.length === 0 && (
                <p className="text-[11px] text-amber-600 dark:text-amber-400">
                  Cadastre ao menos um Grupo de Produto antes de incluir produtos.
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="produto-codigo">Código *</Label>
              <Input
                id="produto-codigo"
                value={formCodigo}
                onChange={(e) => setFormCodigo(e.target.value.toUpperCase())}
                placeholder="Ex.: PRD-001"
                maxLength={50}
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="produto-descricao">Descrição *</Label>
              <Input
                id="produto-descricao"
                value={formDescricao}
                onChange={(e) => setFormDescricao(e.target.value.toUpperCase())}
                placeholder="Ex.: GLIFOSATO 480 SL"
                maxLength={255}
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="produto-id-externo">ID Externo (opcional)</Label>
              <Input
                id="produto-id-externo"
                value={formIdExterno}
                onChange={(e) => setFormIdExterno(e.target.value)}
                placeholder="Identificador do produto no ERP / sistema externo"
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
              <Button type="submit" disabled={isSubmitting || grupos.length === 0} className="gap-1.5">
                {isSubmitting && <Loader2 className="size-3.5 animate-spin" />}
                {editingProduto ? "Salvar Alterações" : "Cadastrar"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Modal Visualização */}
      <Dialog open={Boolean(viewingProduto)} onOpenChange={(open) => !open && setViewingProduto(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Package className="size-4 text-primary" />
              Detalhes do Produto
            </DialogTitle>
          </DialogHeader>
          {viewingProduto && (
            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3 rounded-lg border border-border bg-muted/20 p-3">
                <div>
                  <span className="text-[10px] uppercase text-muted-foreground block">Código</span>
                  <span className="font-mono font-bold text-foreground text-sm">{viewingProduto.codigo}</span>
                </div>
                <div>
                  <span className="text-[10px] uppercase text-muted-foreground block">Grupo de Produto</span>
                  <span className="font-semibold text-foreground">
                    {viewingProduto.grupo_produto_codigo
                      ? `${viewingProduto.grupo_produto_codigo} - ${viewingProduto.grupo_produto_descricao || ""}`
                      : viewingProduto.grupo_produto_descricao || "—"}
                  </span>
                </div>
                <div className="col-span-2">
                  <span className="text-[10px] uppercase text-muted-foreground block">Descrição</span>
                  <span className="font-semibold text-foreground">{viewingProduto.descricao}</span>
                </div>
                <div className="col-span-2">
                  <span className="text-[10px] uppercase text-muted-foreground block">ID Externo</span>
                  <div className="flex items-center gap-2 mt-0.5">
                    <span className="font-mono text-foreground">{viewingProduto.id_externo || "Não informado"}</span>
                    {viewingProduto.id_externo && (
                      <button
                        type="button"
                        onClick={() => handleCopy(viewingProduto.id_externo!)}
                        className="text-muted-foreground hover:text-foreground cursor-pointer"
                        title="Copiar ID Externo"
                      >
                        {copiedId === viewingProduto.id_externo ? (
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
                <Button variant="outline" size="sm" onClick={() => setViewingProduto(null)}>
                  Fechar
                </Button>
                {canEdit("produtos") && (
                  <Button
                    size="sm"
                    onClick={() => {
                      const target = viewingProduto;
                      setViewingProduto(null);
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
      <AlertDialog open={Boolean(produtoToDelete)} onOpenChange={(open) => !open && setProdutoToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir Produto?</AlertDialogTitle>
            <AlertDialogDescription>
              Tem certeza que deseja excluir o produto{" "}
              <strong>
                {produtoToDelete?.codigo} - {produtoToDelete?.descricao}
              </strong>
              ? Esta ação não poderá ser desfeita.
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
        entidade="produtos"
        titulo="Sincronização de Produtos"
        descricao="Consulte e importe produtos retornados pela API externa vinculando-os aos Grupos de Produto."
        onSuccess={loadData}
        colunas={[
          { header: "ID Externo", accessor: (it) => <span className="font-mono">{it.id_externo || "—"}</span> },
          { header: "Código", accessor: (it) => <span className="font-mono font-semibold">{it.codigo || "—"}</span> },
          { header: "Descrição", accessor: (it) => it.descricao || "—" },
          { header: "Grupo (API)", accessor: (it) => <span className="font-mono">{it.grupo_produto_id_externo || "—"}</span> },
        ]}
      />
    </div>
  );
}
