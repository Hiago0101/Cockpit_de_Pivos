import { SincronizacaoModal } from "@/components/common/SincronizacaoModal";
import { SortableTh, useTableSort } from "@/components/common/SortableTableHeader";
import { useState, useEffect, useMemo } from "react";
import { createFileRoute } from "@tanstack/react-router";
import {
  Calendar,
  Plus,
  Search,
  Edit2,
  Trash2,
  RefreshCw,
  Loader2,
  AlertCircle,
  Copy,
  Check,
  Eye,
  CloudDownload,
  Info,
  Database,
  Server,
  FileCode,
  Clock,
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
import { SearchableFilterSelect } from "@/components/common/SearchableFilterSelect";
import { api, type Season, type SyncPimsResponse } from "@/services/api";
import { usePermissions } from "@/hooks/usePermissions";

export const Route = createFileRoute("/safras")({
  head: () => ({
    meta: [
      { title: "Cadastro de Safras — Cockpit de Pivôs" },
      { name: "description", content: "Cadastro, edição e sincronização de safras e ciclos agrícolas via API externa." },
      { property: "og:title", content: "Cadastro de Safras — Cockpit Agrícola" },
      { property: "og:description", content: "Cadastro, edição e sincronização de safras e ciclos agrícolas via API externa." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: SafrasPage,
});

function SafrasPage() {
  const { canCreate, canEdit, canDelete, canSync } = usePermissions();
  const [seasons, setSeasons] = useState<Season[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedSeasonFilters, setSelectedSeasonFilters] = useState<string[]>([]);

  // Modal de Visualização (Somente Leitura)
  const [viewingSeason, setViewingSeason] = useState<Season | null>(null);

  // Modal de Criação / Edição
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingSeason, setEditingSeason] = useState<Season | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  // Campos do formulário
  const [formNome, setFormNome] = useState("");
  const [formDescricao, setFormDescricao] = useState("");
  const [formIdExterno, setFormIdExterno] = useState("");
  const [formDataInicio, setFormDataInicio] = useState("");
  const [formDataFim, setFormDataFim] = useState("");

  // Modal de Sincronização com PIMS
  const [isSyncModalOpen, setIsSyncModalOpen] = useState(false);
  const [syncAmbiente, setSyncAmbiente] = useState<"PROD" | "TESTE">("PROD");
  const [syncSobrescrever, setSyncSobrescrever] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncResult, setSyncResult] = useState<SyncPimsResponse | null>(null);

  // Paginação
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  // Modal de Exclusão
  const [seasonToDelete, setSeasonToDelete] = useState<Season | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Copiado ID feedback
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const loadData = async () => {
    setIsLoading(true);
    try {
      const data = await api.getSeasons();
      setSeasons(data);
    } catch (err: any) {
      toast.error(err?.message || "Não foi possível carregar as safras.");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleOpenCreate = () => {
    setEditingSeason(null);
    setFormNome("");
    setFormDescricao("");
    setFormIdExterno("");
    setFormDataInicio("");
    setFormDataFim("");
    setModalError(null);
    setIsModalOpen(true);
  };

  const handleOpenEdit = (season: Season) => {
    setEditingSeason(season);
    setFormNome(season.nome);
    setFormDescricao(season.descricao || "");
    setFormIdExterno(season.id_externo || "");
    setFormDataInicio(season.data_inicio || "");
    setFormDataFim(season.data_fim || "");
    setModalError(null);
    setIsModalOpen(true);
  };

  const handleInputChangeNome = (value: string) => {
    let clean = value.replace(/[^\d/]/g, "");
    // Se digitou 5 dígitos corridos sem barra, auto-insere a barra (ex: 2526 -> 25/26)
    if (/^\d{4}$/.test(clean) && !value.includes("/")) {
      clean = clean.slice(0, 2) + "/" + clean.slice(2);
    }
    setFormNome(clean);
    setModalError(null);
  };

  const handleSaveSeason = async (e: React.FormEvent) => {
    e.preventDefault();
    setModalError(null);

    let cleanNome = formNome.trim();

    // 1. Normalização de 4 dígitos (ex: 2025/2026 -> 25/26)
    const match4 = cleanNome.match(/^(\d{4})\/(\d{4})$/);
    if (match4) {
      cleanNome = `${match4[1]!.slice(-2)}/${match4[2]!.slice(-2)}`;
    }

    // 2. Validação do padrão AA/AA (ex: 25/26, 26/27)
    const match2 = cleanNome.match(/^(\d{2})\/(\d{2})$/);
    if (!match2) {
      setModalError("A safra deve seguir o padrão AA/AA (ex: 25/26, 26/27).");
      return;
    }

    // 3. Validação de datas se ambas informadas
    if (formDataInicio && formDataFim && formDataFim < formDataInicio) {
      setModalError("A data de término não pode ser anterior à data de início da safra.");
      return;
    }

    // 4. Validação de duplicidade de nome local
    const duplicadaNome = seasons.find(
      (s) => s.nome.toLowerCase() === cleanNome.toLowerCase() && (!editingSeason || s.id !== editingSeason.id)
    );
    if (duplicadaNome) {
      setModalError(`A safra "${cleanNome}" já está cadastrada no sistema.`);
      return;
    }

    // 5. Validação de duplicidade de ID Externo se informado
    const cleanIdExterno = formIdExterno.trim();
    if (cleanIdExterno) {
      const duplicadaExterno = seasons.find(
        (s) => s.id_externo && s.id_externo.toLowerCase() === cleanIdExterno.toLowerCase() && (!editingSeason || s.id !== editingSeason.id)
      );
      if (duplicadaExterno) {
        setModalError(`O ID Externo "${cleanIdExterno}" já está vinculado à safra "${duplicadaExterno.nome}".`);
        return;
      }
    }

    setIsSubmitting(true);

    try {
      const payload: Partial<Season> = {
        nome: cleanNome,
        descricao: formDescricao.trim().toUpperCase(),
        id_externo: cleanIdExterno,
        data_inicio: formDataInicio || null,
        data_fim: formDataFim || null,
        ativa: true,
        status: "EM_ANDAMENTO",
      };

      if (editingSeason) {
        await api.updateSeason(editingSeason.id, payload);
        toast.success(`Safra "${cleanNome}" atualizada com sucesso!`);
      } else {
        await api.createSeason(payload);
        toast.success(`Safra "${cleanNome}" cadastrada com sucesso!`);
      }

      setIsModalOpen(false);
      await loadData();
    } catch (err: any) {
      setModalError(err?.message || "Erro ao salvar safra no servidor.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!seasonToDelete) return;
    const target = seasonToDelete;
    setIsDeleting(true);

    try {
      await api.deleteSeason(target.id);
      setSeasonToDelete(null);
      toast.success(`Safra "${target.nome}" excluída com sucesso!`);
      await loadData();
    } catch (err: any) {
      toast.error(
        err?.message || `Não foi possível excluir a safra "${target.nome}". Verifique se existem planejamentos vinculados a ela.`
      );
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

  const formatDate = (dateStr?: string | null) => {
    if (!dateStr) return "—";
    try {
      return new Date(dateStr + "T00:00:00").toLocaleDateString("pt-BR");
    } catch {
      return dateStr;
    }
  };

  // Sincronização direta com Oracle
  const handleExecuteSyncSafrasOracle = async () => {
    setIsSyncing(true);
    setSyncResult(null);

    try {
      const res = await api.syncSeasonsPimsOracle({
        sobrescrever_existentes: syncSobrescrever,
        ambiente: syncAmbiente,
      });
      setSyncResult(res);
      if (res.sucesso) {
        toast.success(
          `Sincronização via API concluída: ${res.total_criados} safra(s) criada(s), ${res.total_atualizados} atualizada(s), ${res.total_ignorados} inalterada(s).`
        );
      }
      await loadData();
    } catch (err: any) {
      toast.error(err?.message || "Erro ao consultar e sincronizar safras via API.");
    } finally {
      setIsSyncing(false);
    }
  };

  const seasonOptions = seasons.map((s) => ({
    id: s.id,
    label: s.nome,
    sublabel: s.descricao || undefined,
  }));

  // Filtragem por busca e seleção
  const filteredSeasons = seasons.filter((s) => {
    if (selectedSeasonFilters.length > 0 && !selectedSeasonFilters.includes(s.id)) {
      return false;
    }
    const term = searchTerm.toLowerCase();
    const matchesNome = s.nome?.toLowerCase().includes(term);
    const matchesDescricao = s.descricao?.toLowerCase().includes(term);
    const matchesExterno = s.id_externo?.toLowerCase().includes(term);
    const matchesId = s.id?.toLowerCase().includes(term);
    return matchesNome || matchesDescricao || matchesExterno || matchesId;
  });

  const seasonSortAccessors = useMemo(
    () => ({
      nome: (s: Season) => s.nome || "",
      descricao: (s: Season) => s.descricao || "",
      periodo: (s: Season) => s.data_inicio || s.data_fim || "",
    }),
    []
  );

  const {
    sortedItems: sortedSeasons,
    sortKey: seasonSortKey,
    sortDir: seasonSortDir,
    toggleSort: toggleSeasonSort,
  } = useTableSort(filteredSeasons, seasonSortAccessors);

  const totalPages = Math.ceil(sortedSeasons.length / pageSize) || 1;
  const paginatedSeasons = sortedSeasons.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  return (
    <div className="flex-1 space-y-6 p-4 sm:p-6 lg:p-8 w-full max-w-[1600px] mx-auto">
      {/* Cabeçalho Padronizado */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <div className="grid size-11 place-items-center rounded-xl bg-primary/10 border border-primary/20 text-primary shadow-xs">
            <Calendar className="size-5" />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
              Cadastro de Safras
            </h1>
            <p className="mt-1 text-xs sm:text-sm text-muted-foreground">
              Gerencie os anos e ciclos agrícolas integrados via API para o planejamento de plantio.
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
            title="Atualizar lista de safras"
          >
            <RefreshCw className={`size-3.5 ${isLoading ? "animate-spin" : ""}`} />
            <span className="hidden sm:inline">Atualizar</span>
          </Button>

          {canSync("safras") && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => setIsSyncModalOpen(true)}
              className="h-9 gap-1.5 text-xs font-semibold cursor-pointer shadow-xs border-primary/30 text-primary hover:bg-primary/10"
              title="Sincronização de Safras"
            >
              <CloudDownload className="size-4" />
              <span>Sincronização</span>
            </Button>
          )}

          {canCreate("safras") && (
            <Button
              size="sm"
              onClick={handleOpenCreate}
              className="h-9 gap-1.5 text-xs font-semibold cursor-pointer shadow-xs bg-primary hover:bg-primary/90 text-primary-foreground"
            >
              <Plus className="size-4" />
              Nova Safra
            </Button>
          )}
        </div>
      </div>

      {/* Linha de Busca e Filtros Padronizada */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between pt-1">
        <div className="flex flex-col gap-1.5 flex-1 max-w-md">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="text"
              placeholder="Pesquisar por safra (ex: 25/26), descrição ou ID Externo..."
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                setCurrentPage(1);
              }}
              className="pl-9 h-9 text-xs bg-background border-border/80"
            />
          </div>
          <div className="text-xs font-medium text-muted-foreground pl-1">
            Total de {filteredSeasons.length} safra(s) listada(s)
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {seasons.length > 0 && (
            <div className="w-56 sm:w-64">
              <SearchableFilterSelect
                label="Safras"
                allLabel="Todas as Safras"
                searchPlaceholder="Pesquisar safra..."
                icon={<Calendar className="size-3.5 text-muted-foreground" />}
                options={seasonOptions}
                selectedIds={selectedSeasonFilters}
                onChange={(ids) => {
                  setSelectedSeasonFilters(ids);
                  setCurrentPage(1);
                }}
              />
            </div>
          )}
        </div>
      </div>

      {/* Tabela de Safras Padronizada */}
      <Card className="shadow-xs border-border/80 overflow-hidden">
        <CardContent className="p-0">
          {isLoading ? (
            <div className="flex flex-col items-center justify-center py-16 text-center">
              <Loader2 className="size-8 animate-spin text-primary mb-2" />
              <p className="text-sm font-medium text-muted-foreground">Carregando safras...</p>
            </div>
          ) : filteredSeasons.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-center px-4">
              <div className="size-12 rounded-full bg-muted/60 flex items-center justify-center mb-3">
                <Calendar className="size-6 text-muted-foreground/60" />
              </div>
              <h3 className="text-base font-semibold text-foreground">Nenhuma safra encontrada</h3>
              <p className="text-xs text-muted-foreground max-w-sm mt-1 mb-4">
                {searchTerm
                  ? "Nenhum resultado corresponde aos termos da pesquisa."
                  : "Nenhuma safra agrícola cadastrada. Cadastre a primeira safra ou sincronize via API externa."}
              </p>
              {canCreate("safras") && (
                <Button size="sm" onClick={handleOpenCreate} className="gap-1.5 text-xs font-semibold cursor-pointer">
                  <Plus className="size-3.5" />
                  Cadastrar Primeira Safra
                </Button>
              )}
            </div>
          ) : (
            <>
              <DataTablePagination
                currentPage={currentPage}
                totalPages={totalPages}
                pageSize={pageSize}
                totalItems={filteredSeasons.length}
                onPageChange={setCurrentPage}
                onPageSizeChange={setPageSize}
                itemName="safra(s)"
                position="top"
              />
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                <thead className="bg-muted/40 border-b border-border/60 text-[11px] font-semibold text-muted-foreground uppercase tracking-wider select-none">
                  <tr>
                    <SortableTh columnKey="nome" sortKey={seasonSortKey} sortDir={seasonSortDir} onSort={(k) => { toggleSeasonSort(k); setCurrentPage(1); }} className="px-6 py-3.5">
                      Safra
                    </SortableTh>
                    <SortableTh columnKey="descricao" sortKey={seasonSortKey} sortDir={seasonSortDir} onSort={(k) => { toggleSeasonSort(k); setCurrentPage(1); }} className="px-6 py-3.5">
                      Descrição
                    </SortableTh>
                    <SortableTh columnKey="periodo" sortKey={seasonSortKey} sortDir={seasonSortDir} onSort={(k) => { toggleSeasonSort(k); setCurrentPage(1); }} className="px-6 py-3.5">
                      Período
                    </SortableTh>
                    <th className="px-6 py-3.5 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {paginatedSeasons.map((season) => {
                    const hasDates = season.data_inicio || season.data_fim;
                    return (
                      <tr key={season.id} className="hover:bg-muted/30 transition-colors">
                        {/* Coluna Safra */}
                        <td className="px-6 py-4">
                          <div className="flex items-center gap-2.5">
                            <div className="size-8 rounded-lg bg-primary/10 border border-primary/20 flex items-center justify-center text-primary shrink-0">
                              <Calendar className="size-4" />
                            </div>
                            <span className="font-bold text-foreground text-sm font-mono tracking-wider">
                              {season.nome}
                            </span>
                          </div>
                        </td>

                        {/* Coluna Descrição */}
                        <td className="px-6 py-4">
                          <div className="font-medium text-foreground text-xs">
                            {season.descricao || "—"}
                          </div>
                        </td>

                        {/* Coluna Período */}
                        <td className="px-6 py-4">
                          {hasDates ? (
                            <div className="flex items-center gap-1.5 text-muted-foreground">
                              <Clock className="size-3 shrink-0" />
                              <span className="font-medium text-foreground">
                                {formatDate(season.data_inicio)}
                              </span>
                              <span>→</span>
                              <span className="font-medium text-foreground">
                                {formatDate(season.data_fim)}
                              </span>
                            </div>
                          ) : (
                            <span className="text-muted-foreground italic text-xs">Não informado</span>
                          )}
                        </td>

                        {/* Coluna Ações */}
                        <td className="px-6 py-4 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => setViewingSeason(season)}
                              className="h-8 px-2.5 text-xs text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer"
                              title="Visualizar Detalhes"
                            >
                              <Eye className="size-3.5 text-primary" />
                            </Button>

                            {canEdit("safras") && (
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => handleOpenEdit(season)}
                                className="h-8 px-2.5 text-xs cursor-pointer hover:bg-muted"
                                title="Editar Safra"
                              >
                                <Edit2 className="size-3.5" />
                              </Button>
                            )}

                            {canDelete("safras") && (
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => setSeasonToDelete(season)}
                                className="h-8 px-2.5 text-xs text-destructive hover:bg-destructive/10 hover:text-destructive cursor-pointer"
                                title="Excluir Safra"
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

      {/* Modal / Dialog de Cadastro e Edição */}
      <Dialog open={isModalOpen} onOpenChange={setIsModalOpen}>
        <DialogContent className="sm:max-w-[480px]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base">
              <Calendar className="size-4 text-primary" />
              {editingSeason ? `Editar Safra: ${editingSeason.nome}` : "Cadastrar Nova Safra"}
            </DialogTitle>
            <DialogDescription className="text-xs">
              Informe os dados da safra e seu ID Externo de integração.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSaveSeason} className="space-y-4 pt-2">
            {modalError && (
              <div className="flex items-start gap-2.5 p-3 rounded-lg bg-destructive/10 border border-destructive/20 text-destructive text-xs">
                <AlertCircle className="size-4 shrink-0 mt-0.5" />
                <span className="leading-tight">{modalError}</span>
              </div>
            )}

            {/* Linha 1: Safra e ID Externo */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="nome" className="text-xs font-semibold">
                  Safra <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="nome"
                  placeholder="Ex: 25/26 ou 26/27"
                  value={formNome}
                  onChange={(e) => handleInputChangeNome(e.target.value)}
                  maxLength={7}
                  className="h-9 text-sm font-mono tracking-wider font-bold"
                  required
                  autoFocus
                />
                <p className="text-[10px] text-muted-foreground">
                  Padrão: AA/AA (ex: 25/26)
                </p>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="id-pims" className="text-xs font-semibold">
                  ID Externo <span className="text-muted-foreground font-normal">(opcional)</span>
                </Label>
                <Input
                  id="id-pims"
                  placeholder="Ex: 6111249050237669443"
                  value={formIdExterno}
                  onChange={(e) => setFormIdExterno(e.target.value)}
                  className="h-9 text-xs font-mono"
                />
                <p className="text-[10px] text-muted-foreground">
                  Identificador de integração externa
                </p>
              </div>
            </div>

            {/* Linha 2: Descrição */}
            <div className="space-y-1.5">
              <Label htmlFor="descricao" className="text-xs font-semibold">
                Descrição da Safra
              </Label>
              <Input
                id="descricao"
                placeholder="Ex: SAFRA 2025/26"
                value={formDescricao}
                onChange={(e) => setFormDescricao(e.target.value.toUpperCase())}
                className="h-9 text-sm uppercase"
              />
            </div>

            {/* Linha 3: Data de Início e Término */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="data_inicio" className="text-xs font-semibold">
                  Data de Início
                </Label>
                <Input
                  id="data_inicio"
                  type="date"
                  value={formDataInicio}
                  onChange={(e) => setFormDataInicio(e.target.value)}
                  className="h-9 text-xs"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="data_fim" className="text-xs font-semibold">
                  Data de Término
                </Label>
                <Input
                  id="data_fim"
                  type="date"
                  value={formDataFim}
                  onChange={(e) => setFormDataFim(e.target.value)}
                  className="h-9 text-xs"
                />
              </div>
            </div>

            <DialogFooter className="pt-2 gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setIsModalOpen(false)}
                disabled={isSubmitting}
                className="cursor-pointer"
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={isSubmitting}
                className="cursor-pointer font-semibold"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="size-3.5 animate-spin mr-1.5" />
                    Salvando...
                  </>
                ) : editingSeason ? (
                  "Salvar Alterações"
                ) : (
                  "Cadastrar Safra"
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Modal de Visualização (Somente Leitura) */}
      <Dialog open={Boolean(viewingSeason)} onOpenChange={(open) => !open && setViewingSeason(null)}>
        <DialogContent className="sm:max-w-[480px]">
          <DialogHeader>
            <div className="flex items-center gap-2">
              <div className="grid size-8 place-items-center rounded-lg bg-primary/10 text-primary">
                <Calendar className="size-4" />
              </div>
              <div>
                <DialogTitle className="text-lg font-bold">
                  Detalhes da Safra
                </DialogTitle>
                <DialogDescription className="text-xs text-muted-foreground">
                  Informações cadastrais completas da safra no Cockpit.
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          {viewingSeason && (
            <div className="space-y-4 py-2 text-xs">
              <div className="grid grid-cols-2 gap-3 p-3.5 rounded-lg border border-border/80 bg-muted/20">
                <div className="space-y-1">
                  <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                    Safra
                  </span>
                  <p className="font-bold text-foreground text-base font-mono tracking-wider flex items-center gap-2">
                    <Calendar className="size-4 text-primary" />
                    {viewingSeason.nome}
                  </p>
                </div>

                <div className="space-y-1">
                  <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                    ID Externo
                  </span>
                  <div>
                    {viewingSeason.id_externo ? (
                      <Badge variant="outline" className="font-mono text-xs bg-muted/60 text-foreground border-border">
                        {viewingSeason.id_externo}
                      </Badge>
                    ) : (
                      <span className="text-muted-foreground italic text-xs">Sem ID Externo vinculado</span>
                    )}
                  </div>
                </div>

                <div className="col-span-2 space-y-1 border-t border-border/40 pt-2.5">
                  <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                    Descrição
                  </span>
                  <p className="font-medium text-foreground text-sm">
                    {viewingSeason.descricao || "—"}
                  </p>
                </div>

                <div className="col-span-2 space-y-1 border-t border-border/40 pt-2.5">
                  <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                    Período da Safra
                  </span>
                  <div className="flex items-center gap-2 font-medium text-foreground text-xs">
                    <Clock className="size-3.5 text-primary" />
                    <span>{formatDate(viewingSeason.data_inicio)}</span>
                    <span className="text-muted-foreground">até</span>
                    <span>{formatDate(viewingSeason.data_fim)}</span>
                  </div>
                </div>

                <div className="col-span-2 space-y-1 border-t border-border/40 pt-2.5">
                  <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                    ID do Sistema (Cockpit)
                  </span>
                  <div className="flex items-center gap-2 font-mono text-[11px] text-muted-foreground bg-background p-2 rounded border border-border/60">
                    <span className="truncate flex-1">{viewingSeason.id}</span>
                    <button
                      onClick={() => handleCopyId(viewingSeason.id)}
                      className="p-1 rounded hover:bg-muted text-muted-foreground hover:text-foreground cursor-pointer"
                      title="Copiar ID"
                    >
                      {copiedId === viewingSeason.id ? (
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
              onClick={() => setViewingSeason(null)}
              className="cursor-pointer"
            >
              Fechar
            </Button>
            {canEdit("safras") && viewingSeason && (
              <Button
                size="sm"
                onClick={() => {
                  const target = viewingSeason;
                  setViewingSeason(null);
                  handleOpenEdit(target);
                }}
                className="cursor-pointer font-semibold gap-1.5"
              >
                <Edit2 className="size-3.5" />
                Editar Safra
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* MODAL: Sincronização de Safras */}
      <SincronizacaoModal
        open={isSyncModalOpen}
        onOpenChange={setIsSyncModalOpen}
        entidade="safras"
        titulo="Sincronização de Safras"
        descricao="Consulte e selecione as safras retornadas pela API para importar no sistema."
        colunas={[
          {
            header: "Safra",
            accessor: (it: any) => <span className="font-semibold text-foreground">{it["nome"]}</span>,
          },
          {
            header: "Descrição",
            accessor: (it: any) => <span className="text-muted-foreground">{it["descricao"] || "—"}</span>,
          },
          {
            header: "Período",
            accessor: (it: any) => (
              <span className="font-mono text-[11px] text-muted-foreground">
                {it["data_inicio"] || "—"} até {it["data_fim"] || "—"}
              </span>
            ),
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

      {/* Modal de Confirmação de Exclusão */}
      <AlertDialog open={Boolean(seasonToDelete)} onOpenChange={(open) => !open && setSeasonToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="text-base text-destructive flex items-center gap-2">
              <AlertCircle className="size-4" />
              Excluir Safra
            </AlertDialogTitle>
            <AlertDialogDescription className="text-xs">
              Tem certeza de que deseja excluir a safra{" "}
              <strong className="text-foreground">"{seasonToDelete?.nome}"</strong>?
              Esta ação removerá o registro se não houver planejamentos vinculados.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="gap-2">
            <AlertDialogCancel disabled={isDeleting} className="cursor-pointer">
              Cancelar
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={handleConfirmDelete}
              disabled={isDeleting}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90 cursor-pointer"
            >
              {isDeleting ? "Excluindo..." : "Confirmar Exclusão"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
