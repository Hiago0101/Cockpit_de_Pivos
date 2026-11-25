import { SincronizacaoModal } from "@/components/common/SincronizacaoModal";
import { useState, useEffect } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  Building2,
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
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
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
import { api, type Farm, type Field, type SyncPimsResponse, type UserData } from "@/services/api";
import { usePermissions } from "@/hooks/usePermissions";

export const Route = createFileRoute("/fazendas")({
  head: () => ({
    meta: [
      { title: "Cadastro de Fazendas — Cockpit de Pivôs" },
      { name: "description", content: "Cadastro, edição e manutenção de fazendas e filiais operacionais." },
      { property: "og:title", content: "Cadastro de Fazendas — Cockpit de Pivôs" },
      { property: "og:description", content: "Cadastro, edição e manutenção de fazendas e filiais operacionais." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: FazendasPage,
});

function FazendasPage() {
  const { canAccess, canViewFull, canCreate, canEdit, canDelete } = usePermissions();
  const [farms, setFarms] = useState<Farm[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedFarmFilters, setSelectedFarmFilters] = useState<string[]>([]);

  // Modal de Visualização (Somente Leitura)
  const [viewingFarm, setViewingFarm] = useState<Farm | null>(null);

  // Modal de Criação / Edição
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingFarm, setEditingFarm] = useState<Farm | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  // Campos do formulário
  const [formNome, setFormNome] = useState("");
  const [formFilial, setFormFilial] = useState("");
  const [formIdExterno, setFormIdExterno] = useState("");
  const [formUsuariosIds, setFormUsuariosIds] = useState<string[]>([]);
  const [userSearchTerm, setUserSearchTerm] = useState("");
  const [allUsers, setAllUsers] = useState<UserData[]>([]);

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
  const [farmToDelete, setFarmToDelete] = useState<Farm | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isCheckingRelations, setIsCheckingRelations] = useState(false);
  const [linkedFields, setLinkedFields] = useState<Field[]>([]);

  const handleOpenDelete = async (farm: Farm) => {
    setFarmToDelete(farm);
    setIsCheckingRelations(true);
    setLinkedFields([]);
    try {
      const fields = await api.getFields({ fazenda: farm.id });
      setLinkedFields(fields);
    } catch {
      // Backend garantirá a validação caso a consulta falhe
    } finally {
      setIsCheckingRelations(false);
    }
  };

  // Copiado ID feedback
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const loadFarms = async () => {
    setIsLoading(true);
    try {
      const [data, usersData] = await Promise.all([
        api.getFarms(),
        api.getUsers().catch(() => []),
      ]);
      setFarms(data);
      setAllUsers(usersData);
    } catch (err: any) {
      toast.error(err?.message || "Não foi possível carregar as fazendas.");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadFarms();
  }, []);

  const nonAdminUsers = allUsers
    .filter((u) => {
      const isAdmin =
        u.is_superuser ||
        u.is_staff ||
        u.profile?.role === "ADMIN" ||
        u.profile?.grupo?.is_admin_padrao ||
        (u.profile?.grupo?.nome || "").toLowerCase().includes("admin");
      return !isAdmin;
    })
    .map((u) => {
      const nome = (u.nome_completo || `${u.first_name || ""} ${u.last_name || ""}`.trim() || u.username).trim();
      return {
        id: String(u.id),
        nome,
        email: u.email || "",
        grupo: u.profile?.grupo?.nome || u.profile?.role_display || "",
      };
    })
    .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));

  const filteredModalUsers = nonAdminUsers.filter((u) => {
    const q = userSearchTerm.trim().toLowerCase();
    if (!q) return true;
    return (
      u.nome.toLowerCase().includes(q) ||
      u.email.toLowerCase().includes(q) ||
      u.grupo.toLowerCase().includes(q)
    );
  });

  const toggleFormUsuario = (userId: string) => {
    setFormUsuariosIds((prev) =>
      prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId]
    );
  };

  const handleOpenCreate = () => {
    setEditingFarm(null);
    setFormNome("");
    setFormFilial("");
    setFormIdExterno("");
    setFormUsuariosIds([]);
    setUserSearchTerm("");
    setModalError(null);
    setIsModalOpen(true);
  };

  const handleOpenEdit = (farm: Farm) => {
    setEditingFarm(farm);
    setFormNome((farm.nome || "").toUpperCase());
    setFormFilial(farm.filial || farm.codigo || "");
    setFormIdExterno(farm.id_externo || "");
    setFormUsuariosIds((farm.usuarios_ids || []).map(String));
    setUserSearchTerm("");
    setModalError(null);
    setIsModalOpen(true);
  };

  const handleSaveFarm = async (e: React.FormEvent) => {
    e.preventDefault();
    setModalError(null);

    const cleanNome = formNome.trim().toUpperCase();
    const cleanFilial = formFilial.trim();
    const cleanIdExterno = formIdExterno.trim();

    // 1. Validação de Nome
    if (!cleanNome) {
      setModalError("O Nome da Fazenda é obrigatório.");
      return;
    }

    // 2. Validação de Filial (exatamente 6 dígitos numéricos)
    if (!cleanFilial) {
      setModalError("O campo Filial é obrigatório.");
      return;
    }

    if (cleanFilial.length !== 6 || !/^\d{6}$/.test(cleanFilial)) {
      setModalError("A Filial deve conter exatamente 6 dígitos numéricos.");
      return;
    }

    // 3. Validação de duplicidade da Filial
    const filialDuplicada = farms.find(
      (f) => f.filial === cleanFilial && (!editingFarm || f.id !== editingFarm.id)
    );
    if (filialDuplicada) {
      setModalError(`A Filial "${cleanFilial}" já está cadastrada na fazenda "${filialDuplicada.nome}".`);
      return;
    }

    // 4. Validação de ID Externo
    if (cleanIdExterno && cleanIdExterno.length > 50) {
      setModalError("O ID Externo pode conter no máximo 50 caracteres.");
      return;
    }

    // 5. Validação de duplicidade do ID Externo
    if (cleanIdExterno) {
      const externoDuplicado = farms.find(
        (f) =>
          f.id_externo?.trim().toLowerCase() === cleanIdExterno.toLowerCase() &&
          (!editingFarm || f.id !== editingFarm.id)
      );
      if (externoDuplicado) {
        setModalError(`O ID Externo "${cleanIdExterno}" já está cadastrado na fazenda "${externoDuplicado.nome}".`);
        return;
      }
    }

    setIsSubmitting(true);

    try {
      const payload: Partial<Farm> = {
        nome: cleanNome,
        filial: cleanFilial,
        id_externo: cleanIdExterno,
        codigo: cleanFilial,
        ...(allUsers.length > 0
          ? { usuarios_ids: formUsuariosIds.map((id) => Number(id)).filter((n) => !Number.isNaN(n)) }
          : {}),
      };

      if (editingFarm) {
        await api.updateFarm(editingFarm.id, payload);
        toast.success(`Fazenda "${cleanNome}" atualizada com sucesso!`);
      } else {
        await api.createFarm(payload);
        toast.success(`Fazenda "${cleanNome}" cadastrada com sucesso!`);
      }

      setIsModalOpen(false);
      await loadFarms();
    } catch (err: any) {
      setModalError(err?.message || "Erro ao salvar fazenda no servidor.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!farmToDelete) return;
    const target = farmToDelete;
    setIsDeleting(true);

    try {
      await api.deleteFarm(target.id);
      setFarmToDelete(null);
      toast.success(`Fazenda "${target.nome}" excluída com sucesso!`);
      await loadFarms();
    } catch (err: any) {
      toast.error(err?.message || `Não foi possível excluir a fazenda "${target.nome}".`);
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

  const farmOptions = farms.map((f) => ({
    id: f.id,
    label: f.nome,
    sublabel: f.filial || f.codigo ? `Filial: ${f.filial || f.codigo}` : undefined,
  }));

  const filteredFarms = farms.filter((f) => {
    if (selectedFarmFilters.length > 0 && !selectedFarmFilters.includes(f.id)) {
      return false;
    }
    const term = searchTerm.toLowerCase();
    const matchesNome = f.nome?.toLowerCase().includes(term);
    const matchesFilial = (f.filial || f.codigo || "").toLowerCase().includes(term);
    const matchesId = f.id?.toLowerCase().includes(term);
    const matchesExterno = f.id_externo?.toLowerCase().includes(term);
    return matchesNome || matchesFilial || matchesId || matchesExterno;
  });

  const totalPages = Math.ceil(filteredFarms.length / pageSize) || 1;
  const paginatedFarms = filteredFarms.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  const handleExecuteSyncFazendasOracle = async () => {
    setIsSyncing(true);
    setSyncResult(null);

    try {
      const res = await api.syncFarmsPimsOracle({
        sobrescrever_existentes: syncSobrescrever,
        ambiente: syncAmbiente,
      });
      setSyncResult(res);
      if (res.sucesso) {
        toast.success(
          `Sincronização Oracle concluída: ${res.total_criados} fazenda(s) criada(s), ${res.total_atualizados} atualizada(s), ${res.total_ignorados} inalterada(s).`
        );
      }
      await loadFarms();
    } catch (err: any) {
      toast.error(err?.message || "Erro ao consultar e sincronizar fazendas diretamente do Oracle.");
    } finally {
      setIsSyncing(false);
    }
  };

  return (
    <div className="flex-1 space-y-6 p-4 sm:p-6 lg:p-8 w-full max-w-[1600px] mx-auto">
      {/* Cabeçalho Padronizado */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <div className="grid size-11 place-items-center rounded-xl bg-primary/10 border border-primary/20 text-primary shadow-xs">
            <Building2 className="size-5" />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
              Cadastro de Fazendas
            </h1>
            <p className="mt-1 text-xs sm:text-sm text-muted-foreground">
              Gerencie as unidades agrícolas, filiais operacionais e identificadores integrados ao sistema.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={loadFarms}
            disabled={isLoading}
            className="h-9 gap-1.5 text-xs font-medium cursor-pointer shadow-xs"
            title="Atualizar lista de fazendas"
          >
            <RefreshCw className={`size-3.5 ${isLoading ? "animate-spin" : ""}`} />
            <span className="hidden sm:inline">Atualizar</span>
          </Button>

          {canCreate("fazendas") && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => setIsSyncModalOpen(true)}
              className="h-9 gap-1.5 text-xs font-semibold cursor-pointer shadow-xs border-primary/30 text-primary hover:bg-primary/10"
              title="Sincronização de Fazendas"
            >
              <CloudDownload className="size-4" />
              <span>Sincronização</span>
            </Button>
          )}

          {canCreate("fazendas") && (
            <Button
              size="sm"
              onClick={handleOpenCreate}
              className="h-9 gap-1.5 text-xs font-semibold cursor-pointer shadow-xs bg-primary hover:bg-primary/90 text-primary-foreground"
            >
              <Plus className="size-4" />
              Nova Fazenda
            </Button>
          )}
        </div>
      </div>

      {/* Barra de Busca e Filtros Padronizada */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between pt-1">
        <div className="flex flex-col gap-1.5 flex-1 max-w-md">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="text"
              placeholder="Buscar por nome da fazenda, filial ou ID..."
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                setCurrentPage(1);
              }}
              className="pl-9 h-9 text-xs bg-background border-border/80"
            />
          </div>
          <div className="text-xs font-medium text-muted-foreground pl-1">
            Total de {filteredFarms.length} fazenda(s) listada(s)
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {farms.length > 0 && (
            <div className="w-56 sm:w-64">
              <SearchableFilterSelect
                label="Fazendas"
                allLabel="Todas as Fazendas"
                searchPlaceholder="Pesquisar fazenda..."
                icon={<Building2 className="size-3.5 text-muted-foreground" />}
                options={farmOptions}
                selectedIds={selectedFarmFilters}
                onChange={(ids) => {
                  setSelectedFarmFilters(ids);
                  setCurrentPage(1);
                }}
              />
            </div>
          )}
        </div>
      </div>

      {/* Tabela de Fazendas Padronizada */}
      <Card className="shadow-xs border-border/80 overflow-hidden">
        <CardContent className="p-0">
          {isLoading ? (
            <div className="flex flex-col items-center justify-center py-16 text-center">
              <Loader2 className="size-8 animate-spin text-primary mb-2" />
              <p className="text-sm font-medium text-muted-foreground">Carregando fazendas...</p>
            </div>
          ) : filteredFarms.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-center px-4">
              <div className="size-12 rounded-full bg-muted/60 flex items-center justify-center mb-3">
                <Building2 className="size-6 text-muted-foreground/60" />
              </div>
              <h3 className="text-base font-semibold text-foreground">Nenhuma fazenda encontrada</h3>
              <p className="text-xs text-muted-foreground max-w-sm mt-1 mb-4">
                {searchTerm
                  ? "Nenhum resultado corresponde aos termos de busca aplicados."
                  : "Nenhuma fazenda cadastrada no sistema. Cadastre a primeira unidade agrícola."}
              </p>
              <Button size="sm" onClick={handleOpenCreate} className="gap-1.5 text-xs font-semibold cursor-pointer">
                <Plus className="size-3.5" />
                Cadastrar Primeira Fazenda
              </Button>
            </div>
          ) : (
            <>
              <DataTablePagination
                currentPage={currentPage}
                totalPages={totalPages}
                pageSize={pageSize}
                totalItems={filteredFarms.length}
                onPageChange={setCurrentPage}
                onPageSizeChange={setPageSize}
                itemName="fazenda(s)"
                position="top"
              />
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                <thead className="bg-muted/40 border-b border-border/60 text-[11px] font-semibold text-muted-foreground uppercase tracking-wider select-none">
                  <tr>
                    <th className="px-6 py-3.5">Filial</th>
                    <th className="px-6 py-3.5">Nome Fazenda</th>
                    <th className="px-6 py-3.5">Usuários Vinculados</th>
                    <th className="px-6 py-3.5 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {paginatedFarms.map((farm) => {
                    const filialDisplay = farm.filial || farm.codigo || "—";
                    return (
                      <tr key={farm.id} className="hover:bg-muted/30 transition-colors">
                        {/* Coluna Filial */}
                        <td className="px-6 py-4">
                          <Badge variant="outline" className="font-mono font-semibold bg-primary/5 text-primary border-primary/20 text-xs">
                            {filialDisplay}
                          </Badge>
                        </td>

                        {/* Coluna Nome Fazenda */}
                        <td className="px-6 py-4">
                          <div className="font-semibold text-foreground text-sm">
                            {farm.nome}
                          </div>
                          {(farm.municipio || farm.uf) && (
                            <div className="text-xs text-muted-foreground mt-0.5">
                              {farm.municipio} {farm.uf ? `— ${farm.uf}` : ""}
                            </div>
                          )}
                        </td>

                        {/* Coluna Usuários Vinculados */}
                        <td className="px-6 py-4">
                          {farm.usuarios_autorizados && farm.usuarios_autorizados.length > 0 ? (
                            <div className="flex flex-wrap items-center gap-1">
                              {farm.usuarios_autorizados.slice(0, 2).map((u) => (
                                <Badge key={u.id} variant="secondary" className="text-[11px] font-medium px-2 py-0.5" title={u.email}>
                                  {u.nome}
                                </Badge>
                              ))}
                              {farm.usuarios_autorizados.length > 2 && (
                                <Badge variant="outline" className="text-[10px] font-semibold px-1.5 py-0.5">
                                  +{farm.usuarios_autorizados.length - 2}
                                </Badge>
                              )}
                            </div>
                          ) : (
                            <span className="text-xs text-muted-foreground">—</span>
                          )}
                        </td>

                        {/* Coluna Ações */}
                        <td className="px-6 py-4 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => setViewingFarm(farm)}
                              className="h-8 px-2.5 text-xs text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer"
                              title="Visualizar Fazenda"
                            >
                              <Eye className="size-3.5 text-primary" />
                            </Button>

                            {canEdit("fazendas") && (
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => handleOpenEdit(farm)}
                                className="h-8 px-2.5 text-xs cursor-pointer hover:bg-muted"
                                title="Editar Fazenda"
                              >
                                <Edit2 className="size-3.5" />
                              </Button>
                            )}
                            {canDelete("fazendas") && (
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => handleOpenDelete(farm)}
                                className="h-8 px-2.5 text-xs text-destructive hover:bg-destructive/10 hover:text-destructive cursor-pointer"
                                title="Excluir Fazenda"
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
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Building2 className="size-5 text-primary" />
              {editingFarm ? `Editar Fazenda: ${editingFarm.nome}` : "Cadastrar Nova Fazenda"}
            </DialogTitle>
            <DialogDescription className="text-xs">
              Preencha os dados da unidade agrícola e gerencie os usuários autorizados nesta filial.
            </DialogDescription>
          </DialogHeader>

          {modalError && (
            <div className="flex items-center gap-2 rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
              <AlertCircle className="size-3.5 shrink-0" />
              <span className="leading-normal">{modalError}</span>
            </div>
          )}

          <form onSubmit={handleSaveFarm} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {/* Nome da Fazenda */}
              <div className="sm:col-span-2 space-y-1.5">
                <Label htmlFor="form-nome" className="text-xs font-semibold">
                  Nome Fazenda <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="form-nome"
                  required
                  value={formNome}
                  onChange={(e) => setFormNome(e.target.value.toUpperCase())}
                  placeholder="Ex: FAZENDA FARROUPILHA I"
                  className="h-9 text-sm uppercase"
                />
              </div>

              {/* Filial */}
              <div className="space-y-1.5">
                <Label htmlFor="form-filial" className="text-xs font-semibold">
                  Filial <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="form-filial"
                  required
                  maxLength={6}
                  inputMode="numeric"
                  pattern="[0-9]*"
                  value={formFilial}
                  onChange={(e) => setFormFilial(e.target.value.replace(/\D/g, "").slice(0, 6))}
                  placeholder="000000"
                  className="h-9 text-sm font-mono tracking-wider"
                />
              </div>

              {/* ID Externo */}
              <div className="space-y-1.5">
                <Label htmlFor="form-id-pims" className="text-xs font-semibold">
                  ID Externo <span className="text-muted-foreground font-normal">(não obrigatório)</span>
                </Label>
                <Input
                  id="form-id-pims"
                  maxLength={50}
                  value={formIdExterno}
                  onChange={(e) => setFormIdExterno(e.target.value)}
                  placeholder="Ex: PIMS-SG-01"
                  className="h-9 text-sm"
                />
              </div>
            </div>

            {/* Usuários Vinculados à Filial (mesma tabela de permissão Usuário x Filial) */}
            {allUsers.length > 0 && (
              <div className="space-y-2.5 pt-3 border-t border-border/70">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Label className="text-xs font-semibold flex items-center gap-1.5">
                      <Users className="size-4 text-primary" />
                      Usuários com Acesso a esta Filial
                    </Label>
                    <Badge variant="secondary" className="text-[11px] font-semibold">
                      {formUsuariosIds.length} selecionado(s)
                    </Badge>
                  </div>
                  {nonAdminUsers.length > 0 && (
                    <div className="flex items-center gap-2 text-[11px]">
                      <button
                        type="button"
                        onClick={() => setFormUsuariosIds(nonAdminUsers.map((u) => u.id))}
                        className="text-primary hover:underline font-medium cursor-pointer"
                      >
                        Selecionar todos
                      </button>
                      <span className="text-muted-foreground">·</span>
                      <button
                        type="button"
                        onClick={() => setFormUsuariosIds([])}
                        className="text-muted-foreground hover:text-foreground hover:underline cursor-pointer"
                      >
                        Limpar
                      </button>
                    </div>
                  )}
                </div>

                {nonAdminUsers.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-border bg-muted/20 p-4 text-center text-xs text-muted-foreground">
                    Todos os usuários cadastrados são Administradores (já possuem acesso total a todas as filiais).
                  </div>
                ) : (
                  <>
                    <div className="relative">
                      <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground" />
                      <Input
                        type="text"
                        value={userSearchTerm}
                        onChange={(e) => setUserSearchTerm(e.target.value)}
                        placeholder="Buscar usuário por nome, e-mail ou grupo..."
                        className="pl-8 h-8 text-xs"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-60 overflow-y-auto pr-1 rounded-lg border border-border/60 bg-muted/15 p-2.5">
                      {filteredModalUsers.length === 0 ? (
                        <div className="sm:col-span-2 py-6 text-center text-xs text-muted-foreground">
                          Nenhum usuário encontrado para &quot;{userSearchTerm}&quot;.
                        </div>
                      ) : (
                        filteredModalUsers.map((u) => {
                          const isChecked = formUsuariosIds.includes(u.id);
                          return (
                            <label
                              key={u.id}
                              className={`flex items-start gap-2.5 rounded-lg border p-2.5 cursor-pointer transition-all select-none ${
                                isChecked
                                  ? "border-primary/60 bg-primary/8 shadow-2xs"
                                  : "border-border/70 bg-card hover:bg-muted/40"
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={isChecked}
                                onChange={() => toggleFormUsuario(u.id)}
                                className="mt-0.5 size-4 rounded border-input accent-primary cursor-pointer shrink-0"
                              />
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center justify-between gap-1.5">
                                  <span className="text-xs font-semibold text-foreground truncate" title={u.nome}>
                                    {u.nome}
                                  </span>
                                  {u.grupo && (
                                    <Badge
                                      variant="outline"
                                      className="text-[10px] px-1.5 py-0 h-4 shrink-0 font-normal"
                                    >
                                      {u.grupo}
                                    </Badge>
                                  )}
                                </div>
                                {u.email && (
                                  <p className="text-[11px] text-muted-foreground truncate mt-0.5" title={u.email}>
                                    {u.email}
                                  </p>
                                )}
                              </div>
                            </label>
                          );
                        })
                      )}
                    </div>
                  </>
                )}

                <p className="text-[11px] text-muted-foreground">
                  Alterações aqui atualizam automaticamente a permissão em <strong>Usuários &amp; Acessos</strong>. Administradores já possuem acesso total a todas as filiais.
                </p>
              </div>
            )}

            <DialogFooter className="gap-2 pt-2">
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
                className="cursor-pointer gap-1.5 font-semibold"
              >
                {isSubmitting && <Loader2 className="size-3.5 animate-spin" />}
                {editingFarm ? "Atualizar Fazenda" : "Salvar Fazenda"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* MODAL: Visualização de Fazenda (Somente Leitura) */}
      <Dialog open={Boolean(viewingFarm)} onOpenChange={(open) => !open && setViewingFarm(null)}>
        <DialogContent className="sm:max-w-[500px]">
          <DialogHeader>
            <div className="flex items-center gap-2">
              <div className="grid size-8 place-items-center rounded-lg bg-primary/10 text-primary">
                <Building2 className="size-4" />
              </div>
              <div>
                <DialogTitle className="text-lg font-bold">
                  Detalhes da Fazenda
                </DialogTitle>
                <DialogDescription className="text-xs text-muted-foreground">
                  Informações cadastrais completas da unidade em modo de visualização.
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          {viewingFarm && (
            <div className="space-y-4 py-2 text-xs">
              <div className="grid grid-cols-2 gap-3 p-3.5 rounded-lg border border-border/80 bg-muted/20">
                <div className="col-span-2 space-y-1">
                  <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                    Nome da Fazenda
                  </span>
                  <p className="font-bold text-foreground text-sm flex items-center gap-1.5">
                    <Building2 className="size-4 text-primary" />
                    {viewingFarm.nome}
                  </p>
                </div>

                <div className="space-y-1 border-t border-border/40 pt-2.5">
                  <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                    Código Filial
                  </span>
                  <div>
                    <Badge variant="outline" className="font-mono font-bold text-xs bg-primary/5 text-primary border-primary/20 px-2.5 py-0.5">
                      {viewingFarm.filial || viewingFarm.codigo || "—"}
                    </Badge>
                  </div>
                </div>

                <div className="space-y-1 border-t border-border/40 pt-2.5">
                  <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                    ID Externo
                  </span>
                  <div>
                    {viewingFarm.id_externo ? (
                      <Badge variant="outline" className="font-mono text-xs bg-muted/60 text-foreground border-border">
                        {viewingFarm.id_externo}
                      </Badge>
                    ) : (
                      <span className="text-muted-foreground italic text-xs">Sem vínculo com PIMS</span>
                    )}
                  </div>
                </div>

                {(viewingFarm.municipio || viewingFarm.uf) && (
                  <div className="col-span-2 space-y-1 border-t border-border/40 pt-2.5">
                    <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                      Localização / Município
                    </span>
                    <p className="font-medium text-foreground text-sm">
                      {viewingFarm.municipio} {viewingFarm.uf ? `— ${viewingFarm.uf}` : ""}
                    </p>
                  </div>
                )}

                <div className="col-span-2 space-y-1.5 border-t border-border/40 pt-2.5">
                  <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider flex items-center gap-1.5">
                    <Users className="size-3.5 text-primary" />
                    Usuários Vinculados à Filial
                  </span>
                  {viewingFarm.usuarios_autorizados && viewingFarm.usuarios_autorizados.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5">
                      {viewingFarm.usuarios_autorizados.map((u) => (
                        <Badge
                          key={u.id}
                          variant="secondary"
                          className="text-[11px] font-medium px-2 py-0.5"
                          title={u.email}
                        >
                          {u.nome}
                        </Badge>
                      ))}
                    </div>
                  ) : (
                    <span className="text-muted-foreground italic text-xs">
                      Nenhum usuário específico vinculado (administradores têm acesso total).
                    </span>
                  )}
                </div>

                <div className="col-span-2 space-y-1 border-t border-border/40 pt-2.5">
                  <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                    ID do Sistema (Cockpit)
                  </span>
                  <div className="flex items-center gap-2 font-mono text-[11px] text-muted-foreground bg-background p-2 rounded border border-border/60">
                    <span className="truncate flex-1">{viewingFarm.id}</span>
                    <button
                      onClick={() => handleCopyId(viewingFarm.id)}
                      className="p-1 rounded hover:bg-muted text-muted-foreground hover:text-foreground cursor-pointer"
                      title="Copiar ID"
                    >
                      {copiedId === viewingFarm.id ? (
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
              onClick={() => setViewingFarm(null)}
              className="cursor-pointer"
            >
              Fechar
            </Button>
            {canEdit("fazendas") && viewingFarm && (
              <Button
                size="sm"
                onClick={() => {
                  const target = viewingFarm;
                  setViewingFarm(null);
                  handleOpenEdit(target);
                }}
                className="cursor-pointer font-semibold gap-1.5"
              >
                <Edit2 className="size-3.5" />
                Editar Fazenda
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* MODAL: Sincronização de Fazendas */}
      <SincronizacaoModal
        open={isSyncModalOpen}
        onOpenChange={setIsSyncModalOpen}
        entidade="fazendas"
        titulo="Sincronização de Fazendas"
        descricao="Consulte e selecione as unidades agrícolas e filiais retornadas pela API para importar no sistema."
        colunas={[
          {
            header: "Nome da Fazenda",
            accessor: (it: any) => <span className="font-semibold text-foreground">{it["nome"]}</span>,
          },
          {
            header: "Código da Filial",
            accessor: (it: any) => <code className="font-mono text-xs">{it["filial"]}</code>,
            width: "140px",
          },
          {
            header: "ID Externo",
            accessor: (it: any) => (
              <code className="font-mono text-xs text-muted-foreground">{it["id_externo"] || "—"}</code>
            ),
            width: "160px",
          },
        ]}
        onSuccess={loadFarms}
      />

      {/* Modal de Confirmação de Exclusão */}
      <AlertDialog open={!!farmToDelete} onOpenChange={(open) => !open && setFarmToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="text-destructive flex items-center gap-2">
              <Trash2 className="size-5" />
              Confirmar Exclusão de Fazenda
            </AlertDialogTitle>
            <AlertDialogDescription className="text-sm leading-relaxed">
              Tem certeza que deseja excluir a fazenda{" "}
              <strong className="text-foreground">{farmToDelete?.nome}</strong>{" "}
              {farmToDelete?.filial && (
                <>(Filial: <strong className="text-foreground">{farmToDelete.filial}</strong>)</>
              )}
              ?
            </AlertDialogDescription>
          </AlertDialogHeader>

          {isCheckingRelations ? (
            <div className="flex items-center gap-2 text-xs text-muted-foreground py-2">
              <Loader2 className="size-3.5 animate-spin text-primary" />
              <span>Verificando vínculos da fazenda...</span>
            </div>
          ) : linkedFields.length > 0 ? (
            <div className="rounded-md border border-destructive/30 bg-destructive/10 p-3.5 text-xs text-destructive space-y-2">
              <div className="flex items-center gap-2 font-semibold text-destructive">
                <AlertCircle className="size-4 shrink-0" />
                <span>Exclusão Bloqueada: {linkedFields.length} talhão(ões) vinculado(s)</span>
              </div>
              <p className="text-[11px] leading-relaxed text-destructive/90">
                Esta fazenda possui {linkedFields.length} talhão(ões) registrado(s) ({linkedFields.map((f) => f.codigo).slice(0, 3).join(", ")}{linkedFields.length > 3 ? "..." : ""}). Para manter a integridade dos dados, você deve excluir ou desvincular todos os talhões antes de excluir a fazenda.
              </p>
              <div className="pt-1">
                <Button asChild size="sm" variant="outline" className="h-7 text-xs bg-background cursor-pointer text-foreground">
                  <Link to="/talhoes">Gerenciar Talhões</Link>
                </Button>
              </div>
            </div>
          ) : (
            <p className="text-xs text-muted-foreground">
              Esta ação é irreversível e excluirá o registro da fazenda permanentemente.
            </p>
          )}

          <AlertDialogFooter className="gap-2">
            <AlertDialogCancel disabled={isDeleting} className="cursor-pointer">
              Cancelar
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={handleConfirmDelete}
              disabled={isDeleting || isCheckingRelations || linkedFields.length > 0}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90 cursor-pointer font-semibold gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isDeleting && <Loader2 className="size-3.5 animate-spin" />}
              {linkedFields.length > 0 ? "Exclusão Bloqueada" : "Excluir Definitivamente"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
