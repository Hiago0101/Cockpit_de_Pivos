import { useEffect, useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import {
  Wrench,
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
  Hand,
  Tractor,
  Cog,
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
import { api, type Operacao, type OperacaoTipo } from "@/services/api";
import { usePermissions } from "@/hooks/usePermissions";
import { cn } from "@/lib/utils";

const TIPO_OPERACAO_CONFIG: Record<
  OperacaoTipo,
  { label: string; badgeClass: string; icon: typeof Hand }
> = {
  MANUAL: {
    label: "Manual",
    badgeClass: "bg-amber-500/12 text-amber-700 dark:text-amber-300 border-amber-500/30",
    icon: Hand,
  },
  MECANIZADO: {
    label: "Mecanizado",
    badgeClass: "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/30",
    icon: Tractor,
  },
  SEMI_MECANIZADA: {
    label: "Semi-mecanizada",
    badgeClass: "bg-sky-500/12 text-sky-700 dark:text-sky-300 border-sky-500/30",
    icon: Cog,
  },
};

function OperacaoTipoBadge({ tipo }: { tipo: OperacaoTipo }) {
  const cfg = TIPO_OPERACAO_CONFIG[tipo] || TIPO_OPERACAO_CONFIG.MECANIZADO;
  const Icon = cfg.icon;
  return (
    <Badge variant="outline" className={cn("text-[11px] font-semibold gap-1", cfg.badgeClass)}>
      <Icon className="size-3 shrink-0" />
      {cfg.label}
    </Badge>
  );
}

export const Route = createFileRoute("/operacoes")({
  head: () => ({
    meta: [
      { title: "Operações — Cockpit Agrícola" },
      {
        name: "description",
        content: "Cadastro, consulta e manutenção de operações agrícolas (Manual, Mecanizado e Semi-mecanizada).",
      },
      { property: "og:title", content: "Operações — Cockpit Agrícola" },
      { property: "og:type", content: "website" },
    ],
  }),
  component: OperacoesPage,
});

function OperacoesPage() {
  const { canCreate, canEdit, canDelete, canSync } = usePermissions();
  const [operacoes, setOperacoes] = useState<Operacao[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedTipoFilters, setSelectedTipoFilters] = useState<string[]>([]);

  // Paginação
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  // Modal Criar / Editar
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingOperacao, setEditingOperacao] = useState<Operacao | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  // Campos do formulário
  const [formCodigo, setFormCodigo] = useState("");
  const [formDescricao, setFormDescricao] = useState("");
  const [formTipo, setFormTipo] = useState<OperacaoTipo>("MECANIZADO");
  const [formIdExterno, setFormIdExterno] = useState("");

  // Modal Visualização
  const [viewingOperacao, setViewingOperacao] = useState<Operacao | null>(null);

  // Modal Exclusão
  const [operacaoToDelete, setOperacaoToDelete] = useState<Operacao | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Modal Sincronização API
  const [isSyncModalOpen, setIsSyncModalOpen] = useState(false);

  // Feedback cópia
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const loadData = async () => {
    setIsLoading(true);
    try {
      const data = await api.getOperacoes();
      setOperacoes(data);
    } catch (err: any) {
      toast.error(err?.message || "Erro ao carregar operações.");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const tipoFilterOptions = useMemo(
    () => [
      { id: "MANUAL", label: "Manual" },
      { id: "MECANIZADO", label: "Mecanizado" },
      { id: "SEMI_MECANIZADA", label: "Semi-mecanizada" },
    ],
    []
  );

  const filteredOperacoes = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return operacoes.filter((op) => {
      if (selectedTipoFilters.length > 0 && !selectedTipoFilters.includes(op.tipo)) {
        return false;
      }
      if (!q) return true;
      const tipoLabel = TIPO_OPERACAO_CONFIG[op.tipo]?.label || op.tipo;
      return (
        (op.codigo || "").toLowerCase().includes(q) ||
        (op.descricao || "").toLowerCase().includes(q) ||
        (op.id_externo || "").toLowerCase().includes(q) ||
        tipoLabel.toLowerCase().includes(q)
      );
    });
  }, [operacoes, searchTerm, selectedTipoFilters]);

  const { sortedItems, sortKey, sortDir, toggleSort } = useTableSort(
    filteredOperacoes,
    {
      codigo: (op) => op.codigo || "",
      descricao: (op) => op.descricao || "",
      tipo: (op) => TIPO_OPERACAO_CONFIG[op.tipo]?.label || op.tipo,
      id_externo: (op) => op.id_externo || "",
    },
    "codigo",
    "asc"
  );

  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, selectedTipoFilters, pageSize]);

  const totalPages = Math.max(1, Math.ceil(sortedItems.length / pageSize));
  const paginatedOperacoes = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return sortedItems.slice(start, start + pageSize);
  }, [sortedItems, currentPage, pageSize]);

  const counts = useMemo(
    () => ({
      manual: operacoes.filter((o) => o.tipo === "MANUAL").length,
      mecanizado: operacoes.filter((o) => o.tipo === "MECANIZADO").length,
      semi: operacoes.filter((o) => o.tipo === "SEMI_MECANIZADA").length,
    }),
    [operacoes]
  );

  const handleOpenCreate = () => {
    setEditingOperacao(null);
    setFormCodigo("");
    setFormDescricao("");
    setFormTipo("MECANIZADO");
    setFormIdExterno("");
    setModalError(null);
    setIsModalOpen(true);
  };

  const handleOpenEdit = (op: Operacao) => {
    setEditingOperacao(op);
    setFormCodigo(op.codigo || "");
    setFormDescricao(op.descricao || "");
    setFormTipo(op.tipo || "MECANIZADO");
    setFormIdExterno(op.id_externo || "");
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
      setModalError("Informe o código da operação.");
      return;
    }
    if (!descClean) {
      setModalError("Informe a descrição da operação.");
      return;
    }

    setIsSubmitting(true);
    try {
      const payload: Partial<Operacao> = {
        codigo: codClean,
        descricao: descClean,
        tipo: formTipo,
        id_externo: idExtClean,
      };
      if (editingOperacao) {
        await api.updateOperacao(editingOperacao.id, payload);
        toast.success(`Operação "${codClean} - ${descClean}" atualizada com sucesso.`);
      } else {
        await api.createOperacao(payload);
        toast.success(`Operação "${codClean} - ${descClean}" cadastrada com sucesso.`);
      }
      setIsModalOpen(false);
      await loadData();
    } catch (err: any) {
      setModalError(err?.message || "Não foi possível salvar a operação.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (!operacaoToDelete) return;
    setIsDeleting(true);
    try {
      await api.deleteOperacao(operacaoToDelete.id);
      toast.success(`Operação "${operacaoToDelete.codigo} - ${operacaoToDelete.descricao}" excluída.`);
      setOperacaoToDelete(null);
      await loadData();
    } catch (err: any) {
      toast.error(err?.message || "Não foi possível excluir a operação.");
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
            <Wrench className="size-5" />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight text-foreground">Operações</h1>
            <p className="text-xs text-muted-foreground">
              Catálogo de operações agrícolas classificadas como Manual, Mecanizado ou Semi-mecanizada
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
          {canSync("operacoes") && (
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
          {canCreate("operacoes") && (
            <Button size="sm" onClick={handleOpenCreate} className="gap-1.5 cursor-pointer">
              <Plus className="size-4" />
              Nova Operação
            </Button>
          )}
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <Card className="border-border shadow-xs">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-muted-foreground">Total de Operações</p>
              <p className="text-2xl font-bold text-foreground mt-1">{operacoes.length}</p>
            </div>
            <div className="grid size-10 place-items-center rounded-lg bg-primary/10 text-primary">
              <Wrench className="size-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-border shadow-xs">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-muted-foreground">Mecanizadas</p>
              <p className="text-2xl font-bold text-emerald-600 dark:text-emerald-400 mt-1">
                {counts.mecanizado}
              </p>
            </div>
            <div className="grid size-10 place-items-center rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
              <Tractor className="size-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-border shadow-xs">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-muted-foreground">Semi-mecanizadas</p>
              <p className="text-2xl font-bold text-sky-600 dark:text-sky-400 mt-1">
                {counts.semi}
              </p>
            </div>
            <div className="grid size-10 place-items-center rounded-lg bg-sky-500/10 text-sky-600 dark:text-sky-400">
              <Cog className="size-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-border shadow-xs">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-muted-foreground">Manuais</p>
              <p className="text-2xl font-bold text-amber-600 dark:text-amber-400 mt-1">
                {counts.manual}
              </p>
            </div>
            <div className="grid size-10 place-items-center rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400">
              <Hand className="size-5" />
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
                placeholder="Buscar por código, descrição, tipo ou ID externo..."
                className="pl-9 h-8 text-xs"
              />
            </div>

            <div className="w-full sm:w-56">
              <SearchableFilterSelect
                label="Tipo"
                allLabel="Todos os Tipos"
                searchPlaceholder="Pesquisar tipo..."
                icon={<Wrench className="size-3.5 text-muted-foreground" />}
                options={tipoFilterOptions}
                selectedIds={selectedTipoFilters}
                onChange={setSelectedTipoFilters}
              />
            </div>
          </div>

          <span className="text-xs text-muted-foreground shrink-0">
            {sortedItems.length} {sortedItems.length === 1 ? "operação encontrada" : "operações encontradas"}
          </span>
        </div>

        {isLoading ? (
          <div className="py-16 flex flex-col items-center justify-center gap-2 text-xs text-muted-foreground">
            <Loader2 className="size-5 animate-spin text-primary" />
            <span>Carregando operações...</span>
          </div>
        ) : sortedItems.length === 0 ? (
          <div className="py-16 text-center space-y-2">
            <Wrench className="size-10 text-muted-foreground/40 mx-auto" />
            <p className="text-sm font-medium text-foreground">
              {searchTerm || selectedTipoFilters.length > 0
                ? "Nenhuma operação encontrada para os filtros aplicados."
                : "Nenhuma operação cadastrada."}
            </p>
            {!searchTerm && selectedTipoFilters.length === 0 && canCreate("operacoes") && (
              <Button size="sm" variant="outline" onClick={handleOpenCreate} className="mt-2 gap-1.5 cursor-pointer">
                <Plus className="size-3.5" />
                Cadastrar primeira operação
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
                      columnKey="tipo"
                      sortKey={sortKey}
                      sortDir={sortDir}
                      onSort={(k) => {
                        toggleSort(k);
                        setCurrentPage(1);
                      }}
                      className="py-2.5 px-4 w-[190px]"
                    >
                      Tipo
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
                  {paginatedOperacoes.map((op) => (
                    <tr key={op.id} className="hover:bg-muted/25 transition-colors">
                      <td className="py-3 px-4 font-mono font-semibold text-foreground whitespace-nowrap">
                        {op.codigo}
                      </td>
                      <td className="py-3 px-4 font-medium text-foreground">
                        {op.descricao}
                      </td>
                      <td className="py-3 px-4">
                        <OperacaoTipoBadge tipo={op.tipo} />
                      </td>
                      <td className="py-3 px-4 font-mono text-muted-foreground">
                        {op.id_externo ? (
                          <Badge variant="outline" className="font-mono text-[11px]">
                            {op.id_externo}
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
                            onClick={() => setViewingOperacao(op)}
                            title="Visualizar detalhes"
                          >
                            <Eye className="size-3.5" />
                          </Button>
                          {canEdit("operacoes") && (
                            <Button
                              variant="ghost"
                              size="icon"
                              className="size-7 text-muted-foreground hover:text-primary cursor-pointer"
                              onClick={() => handleOpenEdit(op)}
                              title="Editar"
                            >
                              <Edit2 className="size-3.5" />
                            </Button>
                          )}
                          {canDelete("operacoes") && (
                            <Button
                              variant="ghost"
                              size="icon"
                              className="size-7 text-muted-foreground hover:text-destructive cursor-pointer"
                              onClick={() => setOperacaoToDelete(op)}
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
                itemName="operações"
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
              <Wrench className="size-4 text-primary" />
              {editingOperacao ? "Editar Operação" : "Nova Operação"}
            </DialogTitle>
            <DialogDescription>
              Informe o código, descrição, classificação do tipo e ID externo opcional.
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
              <Label htmlFor="operacao-codigo">Código *</Label>
              <Input
                id="operacao-codigo"
                value={formCodigo}
                onChange={(e) => setFormCodigo(e.target.value.toUpperCase())}
                placeholder="Ex.: OP-010"
                maxLength={50}
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="operacao-descricao">Descrição *</Label>
              <Input
                id="operacao-descricao"
                value={formDescricao}
                onChange={(e) => setFormDescricao(e.target.value.toUpperCase())}
                placeholder="Ex.: PULVERIZAÇÃO TERRESTRE"
                maxLength={255}
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label>Tipo de Operação *</Label>
              <div className="grid grid-cols-3 gap-2">
                {(["MANUAL", "MECANIZADO", "SEMI_MECANIZADA"] as OperacaoTipo[]).map((tipoKey) => {
                  const cfg = TIPO_OPERACAO_CONFIG[tipoKey];
                  const Icon = cfg.icon;
                  const active = formTipo === tipoKey;
                  return (
                    <button
                      key={tipoKey}
                      type="button"
                      onClick={() => setFormTipo(tipoKey)}
                      className={cn(
                        "flex flex-col items-center justify-center gap-1.5 rounded-lg border p-2.5 text-xs font-semibold transition-all cursor-pointer",
                        active
                          ? "border-primary bg-primary/10 text-primary shadow-xs"
                          : "border-border bg-muted/20 text-muted-foreground hover:bg-muted/50 hover:text-foreground"
                      )}
                    >
                      <Icon className="size-4" />
                      <span className="text-[11px] text-center leading-tight">{cfg.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="operacao-id-externo">ID Externo (opcional)</Label>
              <Input
                id="operacao-id-externo"
                value={formIdExterno}
                onChange={(e) => setFormIdExterno(e.target.value)}
                placeholder="Identificador da operação no ERP / sistema externo"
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
                {editingOperacao ? "Salvar Alterações" : "Cadastrar"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Modal Visualização */}
      <Dialog open={Boolean(viewingOperacao)} onOpenChange={(open) => !open && setViewingOperacao(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Wrench className="size-4 text-primary" />
              Detalhes da Operação
            </DialogTitle>
          </DialogHeader>
          {viewingOperacao && (
            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3 rounded-lg border border-border bg-muted/20 p-3">
                <div>
                  <span className="text-[10px] uppercase text-muted-foreground block">Código</span>
                  <span className="font-mono font-bold text-foreground text-sm">{viewingOperacao.codigo}</span>
                </div>
                <div>
                  <span className="text-[10px] uppercase text-muted-foreground block">Tipo</span>
                  <div className="mt-0.5">
                    <OperacaoTipoBadge tipo={viewingOperacao.tipo} />
                  </div>
                </div>
                <div className="col-span-2">
                  <span className="text-[10px] uppercase text-muted-foreground block">Descrição</span>
                  <span className="font-semibold text-foreground">{viewingOperacao.descricao}</span>
                </div>
                <div className="col-span-2">
                  <span className="text-[10px] uppercase text-muted-foreground block">ID Externo</span>
                  <div className="flex items-center gap-2 mt-0.5">
                    <span className="font-mono text-foreground">
                      {viewingOperacao.id_externo || "Não informado"}
                    </span>
                    {viewingOperacao.id_externo && (
                      <button
                        type="button"
                        onClick={() => handleCopy(viewingOperacao.id_externo!)}
                        className="text-muted-foreground hover:text-foreground cursor-pointer"
                        title="Copiar ID Externo"
                      >
                        {copiedId === viewingOperacao.id_externo ? (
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
                <Button variant="outline" size="sm" onClick={() => setViewingOperacao(null)}>
                  Fechar
                </Button>
                {canEdit("operacoes") && (
                  <Button
                    size="sm"
                    onClick={() => {
                      const target = viewingOperacao;
                      setViewingOperacao(null);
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
      <AlertDialog open={Boolean(operacaoToDelete)} onOpenChange={(open) => !open && setOperacaoToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir Operação?</AlertDialogTitle>
            <AlertDialogDescription>
              Tem certeza que deseja excluir a operação{" "}
              <strong>
                {operacaoToDelete?.codigo} - {operacaoToDelete?.descricao}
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
        entidade="operacoes"
        titulo="Sincronização de Operações"
        descricao="Consulte e importe operações agrícolas retornadas pela API externa configurada."
        onSuccess={loadData}
        colunas={[
          { header: "ID Externo", accessor: (it) => <span className="font-mono">{it.id_externo || "—"}</span> },
          { header: "Código", accessor: (it) => <span className="font-mono font-semibold">{it.codigo || "—"}</span> },
          { header: "Descrição", accessor: (it) => it.descricao || "—" },
          { header: "Tipo", accessor: (it) => it.tipo || "—" },
        ]}
      />
    </div>
  );
}
