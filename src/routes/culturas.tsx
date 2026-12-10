import { SincronizacaoModal } from "@/components/common/SincronizacaoModal";
import { SortableTh, useTableSort } from "@/components/common/SortableTableHeader";
import { useState, useEffect, useMemo } from "react";
import { createFileRoute } from "@tanstack/react-router";
import {
  Sprout,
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
  CheckCircle2,
  Palette,
  Image as ImageIcon,
  Upload,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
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
import { ColorPickerModal } from "@/components/common/ColorPickerModal";
import { api, type Crop, type SyncPimsResponse } from "@/services/api";
import { usePermissions } from "@/hooks/usePermissions";

export const Route = createFileRoute("/culturas")({
  head: () => ({
    meta: [
      { title: "Cadastro de Culturas — Cockpit Agrícola" },
      { name: "description", content: "Cadastro, edição e manutenção de culturas agrícolas e identificadores de integração externa." },
      { property: "og:title", content: "Cadastro de Culturas — Cockpit Agrícola" },
      { property: "og:description", content: "Cadastro, edição e manutenção de culturas agrícolas e identificadores de integração externa." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: CulturasPage,
});


function CulturasPage() {
  const { canCreate, canEdit, canDelete, canSync } = usePermissions();
  const [crops, setCrops] = useState<Crop[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedCropFilters, setSelectedCropFilters] = useState<string[]>([]);

  // Paginação
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  // Modal de Criação / Edição
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingCrop, setEditingCrop] = useState<Crop | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);
  const [isColorPickerOpen, setIsColorPickerOpen] = useState(false);

  // Campos do formulário de Cultura
  const [formDescricaoAbreviada, setFormDescricaoAbreviada] = useState("");
  const [formDescricao, setFormDescricao] = useState("");
  const [formIdExterno, setFormIdExterno] = useState("");
  const [formCor, setFormCor] = useState("#10B981");
  const [formImagem, setFormImagem] = useState<string>("");
  const [formDiasCiclo, setFormDiasCiclo] = useState<string>("");

  // Modal de Visualização (Somente Leitura)
  const [viewingCrop, setViewingCrop] = useState<Crop | null>(null);

  // Modal de Exclusão
  const [cropToDelete, setCropToDelete] = useState<Crop | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Feedback de cópia do ID
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Modal de Sincronização PIMS (Exclusivo Oracle Direto)
  const [isSyncModalOpen, setIsSyncModalOpen] = useState(false);
  const [syncAmbiente, setSyncAmbiente] = useState<"PROD" | "TESTE">("PROD");
  const [syncSobrescrever, setSyncSobrescrever] = useState(true);
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncResult, setSyncResult] = useState<SyncPimsResponse | null>(null);

  const loadData = async () => {
    setIsLoading(true);
    try {
      const cropsData = await api.getCrops();
      setCrops(cropsData);
    } catch (err: any) {
      toast.error(err?.message || "Não foi possível carregar as culturas cadastradas.");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleOpenCreate = () => {
    setEditingCrop(null);
    setFormDescricaoAbreviada("");
    setFormDescricao("");
    setFormIdExterno("");
    setFormCor("#10B981");
    setFormImagem("");
    setFormDiasCiclo("");
    setModalError(null);
    setIsModalOpen(true);
  };

  const handleOpenEdit = (crop: Crop) => {
    setEditingCrop(crop);
    setFormDescricaoAbreviada(crop.descricao_abreviada || "");
    setFormDescricao(crop.descricao || "");
    setFormIdExterno(crop.id_externo || "");
    setFormCor(crop.cor || "#10B981");
    setFormImagem(crop.imagem || "");
    setFormDiasCiclo(crop.dias_ciclo != null ? String(crop.dias_ciclo) : "");
    setModalError(null);
    setIsModalOpen(true);
  };

  const handleImageFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 2 * 1024 * 1024) {
      toast.error("A imagem selecionada deve ter no máximo 2MB.");
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      const dataUrl = event.target?.result as string;
      const img = new Image();
      img.src = dataUrl;
      img.onload = () => {
        const canvas = document.createElement("canvas");
        const maxDim = 320;
        let width = img.width;
        let height = img.height;
        if (width > height) {
          if (width > maxDim) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          }
        } else {
          if (height > maxDim) {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        ctx?.drawImage(img, 0, 0, width, height);
        const optimized = canvas.toDataURL("image/webp", 0.85);
        setFormImagem(optimized);
      };
      img.onerror = () => {
        setFormImagem(dataUrl);
      };
    };
    reader.readAsDataURL(file);
  };

  const handleSaveCrop = async (e: React.FormEvent) => {
    e.preventDefault();
    setModalError(null);

    const cleanDescricaoAbreviada = formDescricaoAbreviada.trim().toUpperCase();
    const cleanDescricao = formDescricao.trim().toUpperCase();
    const cleanIdExterno = formIdExterno.trim();

    // 1. Validação da Descrição Completa
    if (!cleanDescricao) {
      setModalError("A descrição completa da cultura é obrigatória.");
      return;
    }

    // 2. Validação de duplicidade na listagem local
    const duplicada = crops.find(
      (c) =>
        c.descricao?.trim().toUpperCase() === cleanDescricao &&
        (!editingCrop || c.id !== editingCrop.id)
    );

    if (duplicada) {
      setModalError(`Já existe uma cultura cadastrada com a descrição "${cleanDescricao}".`);
      return;
    }

    // 3. Validação de duplicidade do ID Externo na listagem local
    if (cleanIdExterno) {
      const duplicadaExterno = crops.find(
        (c) =>
          c.id_externo?.trim().toUpperCase() === cleanIdExterno.toUpperCase() &&
          (!editingCrop || c.id !== editingCrop.id)
      );
      if (duplicadaExterno) {
        setModalError(
          `Já existe uma cultura cadastrada com o ID Externo "${cleanIdExterno}" (${duplicadaExterno.descricao}).`
        );
        return;
      }
    }

    setIsSubmitting(true);

    try {
      const parsedDias = formDiasCiclo.trim() ? parseInt(formDiasCiclo.trim(), 10) : null;
      const payload: Partial<Crop> = {
        descricao_abreviada: cleanDescricaoAbreviada,
        descricao: cleanDescricao,
        id_externo: cleanIdExterno || "",
        cor: formCor || "#10B981",
        imagem: formImagem || "",
        dias_ciclo: parsedDias && parsedDias > 0 ? parsedDias : null,
      };

      if (editingCrop) {
        await api.updateCrop(editingCrop.id, payload);
        toast.success(`Cultura "${cleanDescricao}" atualizada com sucesso!`);
      } else {
        await api.createCrop(payload);
        toast.success(`Cultura "${cleanDescricao}" cadastrada com sucesso!`);
      }

      setIsModalOpen(false);
      await loadData();
    } catch (err: any) {
      setModalError(err?.message || "Erro ao salvar cultura no servidor.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!cropToDelete) return;
    const target = cropToDelete;
    setIsDeleting(true);

    try {
      await api.deleteCrop(target.id);
      setCropToDelete(null);
      toast.success(`Cultura "${target.descricao}" excluída com sucesso!`);
      await loadData();
    } catch (err: any) {
      toast.error(err?.message || `Não foi possível excluir a cultura.`);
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

  // Sincronização Direta com Oracle PIMS
  const handleSyncOracle = async () => {
    setIsSyncing(true);
    setSyncResult(null);

    try {
      const res = await api.syncCropsPimsOracle({
        ambiente: syncAmbiente,
        sobrescrever_existentes: syncSobrescrever,
      });

      setSyncResult(res);
      toast.success(
        `Sincronização concluída! Criadas: ${res.total_criados}, Atualizadas: ${res.total_atualizados}, Ignoradas: ${res.total_ignorados}`
      );
      await loadData();
    } catch (err: any) {
      toast.error(err?.message || "Erro ao consultar e sincronizar culturas via API.");
    } finally {
      setIsSyncing(false);
    }
  };

  const cropOptions = crops.map((c) => ({
    id: c.id,
    label: c.descricao,
    sublabel: c.descricao_abreviada ? `Sigla: ${c.descricao_abreviada}` : undefined,
  }));

  // Filtragem
  const filteredCrops = crops.filter((crop) => {
    if (selectedCropFilters.length > 0 && !selectedCropFilters.includes(crop.id)) {
      return false;
    }
    const term = searchTerm.toLowerCase();
    const matchesDescricao = (crop.descricao || "").toLowerCase().includes(term);
    const matchesAbreviada = (crop.descricao_abreviada || "").toLowerCase().includes(term);
    const matchesExterno = (crop.id_externo || "").toLowerCase().includes(term);

    return matchesDescricao || matchesAbreviada || matchesExterno;
  });

  const cropSortAccessors = useMemo(
    () => ({
      cultura: (c: Crop) => c.descricao_abreviada || c.descricao || "",
      descricao: (c: Crop) => c.descricao || "",
      dias_ciclo: (c: Crop) => c.dias_ciclo ?? null,
      cor: (c: Crop) => c.cor || "",
    }),
    []
  );

  const {
    sortedItems: sortedCrops,
    sortKey: cropSortKey,
    sortDir: cropSortDir,
    toggleSort: toggleCropSort,
  } = useTableSort(filteredCrops, cropSortAccessors);

  const totalPages = Math.ceil(sortedCrops.length / pageSize) || 1;
  const paginatedCrops = sortedCrops.slice(
    (currentPage - 1) * pageSize,
    currentPage * pageSize
  );

  return (
    <div className="flex-1 space-y-6 p-4 sm:p-6 lg:p-8 w-full max-w-[1600px] mx-auto">
      {/* Cabeçalho Padronizado */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <div className="grid size-11 place-items-center rounded-xl bg-primary/10 border border-primary/20 text-primary shadow-xs">
            <Sprout className="size-5" />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
              Cadastro de Culturas
            </h1>
            <p className="mt-1 text-xs sm:text-sm text-muted-foreground">
              Gestão de culturas agrícolas e identificadores externos para planejamento e manejo.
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
            title="Atualizar catálogo de culturas"
          >
            <RefreshCw className={`size-3.5 ${isLoading ? "animate-spin" : ""}`} />
            <span className="hidden sm:inline">Atualizar</span>
          </Button>

          {canSync("culturas") && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => setIsSyncModalOpen(true)}
              className="h-9 gap-1.5 text-xs font-semibold cursor-pointer shadow-xs border-primary/30 text-primary hover:bg-primary/10"
              title="Sincronização de Culturas"
            >
              <CloudDownload className="size-4" />
              <span>Sincronização</span>
            </Button>
          )}

          {canCreate("culturas") && (
            <Button
              size="sm"
              onClick={handleOpenCreate}
              className="h-9 gap-1.5 text-xs font-semibold cursor-pointer shadow-xs bg-primary hover:bg-primary/90 text-primary-foreground"
            >
              <Plus className="size-4" />
              Nova Cultura
            </Button>
          )}
        </div>
      </div>

      {/* Barra de Busca e Contador Padronizada */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between pt-1">
        <div className="flex flex-col gap-1.5 flex-1 max-w-md">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="text"
              placeholder="Buscar por descrição abreviada ou completa..."
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                setCurrentPage(1);
              }}
              className="pl-9 h-9 text-xs bg-background border-border/80"
            />
          </div>
          <div className="text-xs font-medium text-muted-foreground pl-1">
            Total de {filteredCrops.length} cultura(s) listada(s)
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

      {/* Tabela de Culturas Padronizada */}
      <Card className="shadow-xs border-border/80 overflow-hidden">
        <CardContent className="p-0">
          {isLoading ? (
            <div className="flex flex-col items-center justify-center py-16 text-center">
              <Loader2 className="size-8 animate-spin text-primary mb-2" />
              <p className="text-sm font-medium text-muted-foreground">Carregando catálogo de culturas...</p>
            </div>
          ) : filteredCrops.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-center px-4">
              <div className="size-12 rounded-full bg-muted/60 flex items-center justify-center mb-3">
                <Sprout className="size-6 text-muted-foreground/60" />
              </div>
              <h3 className="text-base font-semibold text-foreground">Nenhuma cultura encontrada</h3>
              <p className="text-xs text-muted-foreground max-w-sm mt-1 mb-4">
                {searchTerm
                  ? "Nenhum resultado corresponde aos termos da pesquisa."
                  : "Nenhuma cultura agronômica cadastrada. Cadastre a primeira cultura ou sincronize via API externa."}
              </p>
              {canCreate("culturas") && (
                <Button size="sm" onClick={handleOpenCreate} className="gap-1.5 text-xs font-semibold cursor-pointer">
                  <Plus className="size-3.5" />
                  Cadastrar Primeira Cultura
                </Button>
              )}
            </div>
          ) : (
            <>
              <DataTablePagination
                currentPage={currentPage}
                totalPages={totalPages}
                pageSize={pageSize}
                totalItems={filteredCrops.length}
                onPageChange={setCurrentPage}
                onPageSizeChange={(size) => {
                  setPageSize(size);
                  setCurrentPage(1);
                }}
                itemName="culturas"
                position="top"
              />
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                <thead className="bg-muted/40 border-b border-border/60 text-[11px] font-semibold text-muted-foreground uppercase tracking-wider select-none">
                  <tr>
                    <SortableTh columnKey="cultura" sortKey={cropSortKey} sortDir={cropSortDir} onSort={(k) => { toggleCropSort(k); setCurrentPage(1); }} className="px-6 py-3.5">
                      Cultura
                    </SortableTh>
                    <SortableTh columnKey="descricao" sortKey={cropSortKey} sortDir={cropSortDir} onSort={(k) => { toggleCropSort(k); setCurrentPage(1); }} className="px-6 py-3.5">
                      Descrição Completa
                    </SortableTh>
                    <SortableTh columnKey="dias_ciclo" sortKey={cropSortKey} sortDir={cropSortDir} onSort={(k) => { toggleCropSort(k); setCurrentPage(1); }} className="px-6 py-3.5">
                      Dias Colheita
                    </SortableTh>
                    <SortableTh columnKey="cor" sortKey={cropSortKey} sortDir={cropSortDir} onSort={(k) => { toggleCropSort(k); setCurrentPage(1); }} className="px-6 py-3.5">
                      Cor da Cultura
                    </SortableTh>
                    <th className="px-6 py-3.5 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y border-border/60">
                  {paginatedCrops.map((crop) => {
                    const descDisplay = crop.descricao || "—";
                    const abrevDisplay = crop.descricao_abreviada || "—";
                    const cropColor = crop.cor || "#10B981";
                    return (
                      <tr key={crop.id} className="hover:bg-muted/30 transition-colors">
                        {/* Imagem / Ícone com Cor e Descrição Abreviada */}
                        <td className="px-6 py-4">
                          <div className="flex items-center gap-3">
                            {crop.imagem ? (
                              <img
                                src={crop.imagem}
                                alt={descDisplay}
                                className="size-9 rounded-lg object-cover border shadow-xs"
                                style={{ borderColor: cropColor }}
                              />
                            ) : (
                              <div
                                className="size-9 rounded-lg border flex items-center justify-center font-bold text-xs shrink-0 shadow-xs"
                                style={{
                                  backgroundColor: `${cropColor}22`,
                                  borderColor: cropColor,
                                  color: cropColor,
                                }}
                              >
                                {abrevDisplay.slice(0, 3)}
                              </div>
                            )}
                            <div>
                              <span className="font-bold text-foreground text-sm font-mono tracking-wider block">
                                {abrevDisplay}
                              </span>
                            </div>
                          </div>
                        </td>

                        {/* Descrição Completa */}
                        <td className="px-6 py-4">
                          <span className="text-foreground text-xs sm:text-sm font-medium uppercase">
                            {descDisplay}
                          </span>
                        </td>

                        {/* Dias para Colheita */}
                        <td className="px-6 py-4">
                          {crop.dias_ciclo ? (
                            <Badge variant="outline" className="font-mono text-xs bg-primary/10 text-primary border-primary/30 font-semibold">
                              {crop.dias_ciclo} dias
                            </Badge>
                          ) : (
                            <span className="text-muted-foreground text-xs italic">—</span>
                          )}
                        </td>

                        {/* Cor Temática */}
                        <td className="px-6 py-4">
                          <div className="flex items-center gap-2">
                            <span
                              className="size-4 rounded-full border border-black/20 shadow-xs shrink-0"
                              style={{ backgroundColor: cropColor }}
                            />
                            <span className="font-mono text-xs text-foreground font-semibold">
                              {cropColor}
                            </span>
                          </div>
                        </td>


                        {/* Ações */}
                        <td className="px-6 py-4 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => setViewingCrop(crop)}
                              className="h-8 px-2.5 text-xs text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer"
                              title="Visualizar Detalhes"
                            >
                              <Eye className="size-3.5 text-primary" />
                            </Button>

                            {canEdit("culturas") && (
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => handleOpenEdit(crop)}
                                className="h-8 px-2.5 text-xs cursor-pointer hover:bg-muted"
                                title="Editar Cultura"
                              >
                                <Edit2 className="size-3.5" />
                              </Button>
                            )}

                            {canDelete("culturas") && (
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => setCropToDelete(crop)}
                                className="h-8 px-2.5 text-xs text-destructive hover:bg-destructive/10 hover:text-destructive cursor-pointer"
                                title="Excluir Cultura"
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

      {/* MODAL: Criação / Edição de Cultura */}
      <Dialog open={isModalOpen} onOpenChange={setIsModalOpen}>
        <DialogContent className="sm:max-w-[480px]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base">
              <Sprout className="size-4 text-primary" />
              <span>{editingCrop ? `Editar Cultura: ${editingCrop.descricao}` : "Cadastrar Nova Cultura"}</span>
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              {editingCrop
                ? "Atualize as informações da cultura agrícola cadastrada."
                : "Preencha a descrição abreviada, completa e o ID Externo de integração."}
            </DialogDescription>
          </DialogHeader>

          {modalError && (
            <div className="rounded-md border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive flex items-center gap-2">
              <AlertCircle className="size-4 shrink-0" />
              <span>{modalError}</span>
            </div>
          )}

          <form onSubmit={handleSaveCrop} className="space-y-4 py-2">
            {/* Linha 1: Descrição Abreviada e ID Externo */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="descricao_abreviada" className="text-xs font-semibold">
                  Descrição Abreviada
                </Label>
                <Input
                  id="descricao_abreviada"
                  placeholder="Ex: ALGODAO, SOJA, MILHO"
                  value={formDescricaoAbreviada}
                  onChange={(e) => setFormDescricaoAbreviada(e.target.value.toUpperCase())}
                  className="h-9 text-xs font-mono uppercase"
                  autoFocus
                />
                <p className="text-[10px] text-muted-foreground">
                  Sigla ou termo abreviado
                </p>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="id_externo" className="text-xs font-semibold">
                  ID Externo <span className="text-muted-foreground font-normal">(opcional)</span>
                </Label>
                <Input
                  id="id_externo"
                  placeholder="Ex: 1, 7005528360593095542"
                  value={formIdExterno}
                  onChange={(e) => setFormIdExterno(e.target.value)}
                  className="h-9 text-xs font-mono"
                />
                <p className="text-[10px] text-muted-foreground">
                  Identificador de integração externa
                </p>
              </div>
            </div>

            {/* Linha 2: Descrição Completa e Dias para Colheita */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2 space-y-1.5">
                <Label htmlFor="descricao" className="text-xs font-semibold">
                  Descrição Completa <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="descricao"
                  placeholder="Ex: ALGODAO, MILHO SAFRINHA, SOJA CONVENCIONAL"
                  value={formDescricao}
                  onChange={(e) => setFormDescricao(e.target.value.toUpperCase())}
                  required
                  className="h-9 text-sm uppercase font-medium"
                />
                <p className="text-[10px] text-muted-foreground">
                  Nome completo agronômico da cultura (DE_OCUPACAO)
                </p>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="dias_ciclo_cultura" className="text-xs font-semibold">
                  Dias Colheita <span className="text-muted-foreground font-normal">(opc.)</span>
                </Label>
                <Input
                  id="dias_ciclo_cultura"
                  type="number"
                  min={1}
                  max={1000}
                  placeholder="Ex: 120"
                  value={formDiasCiclo}
                  onChange={(e) => setFormDiasCiclo(e.target.value)}
                  className="h-9 text-xs font-mono font-semibold"
                />
                <p className="text-[10px] text-muted-foreground">
                  Previsão em dias após plantio
                </p>
              </div>
            </div>

            {/* Linha 3: Cor da Cultura (para Gantt e Mapa) */}
            <div className="space-y-2 border-t border-border/60 pt-3">
              <div className="flex items-center justify-between">
                <Label className="text-xs font-semibold flex items-center gap-1.5">
                  <Palette className="size-3.5 text-primary" />
                  Cor da Cultura <span className="text-destructive">*</span>
                </Label>
                <div className="flex items-center gap-2">
                  <span
                    className="size-3.5 rounded-full border border-black/20 shadow-xs"
                    style={{ backgroundColor: formCor }}
                  />
                  <span className="font-mono text-xs font-semibold text-foreground">
                    {formCor}
                  </span>
                </div>
              </div>

              {/* Botão de Abertura do Modal de Cor + Prévia no Gantt */}
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setIsColorPickerOpen(true)}
                  className="h-9 px-3 gap-2 text-xs font-medium cursor-pointer shadow-xs border-border/80 hover:bg-muted/60 shrink-0"
                  title="Abrir seletor avançado de cor"
                >
                  <span
                    className="size-4 rounded-sm border border-black/20 shadow-xs shrink-0"
                    style={{ backgroundColor: formCor }}
                  />
                  <span className="font-mono uppercase font-semibold text-foreground">{formCor}</span>
                  <Palette className="size-3.5 text-muted-foreground ml-0.5" />
                </Button>

                <button
                  type="button"
                  onClick={() => setIsColorPickerOpen(true)}
                  className="flex-1 h-9 rounded-md border px-3 flex items-center justify-between text-xs font-semibold truncate shadow-xs transition-all hover:opacity-90 cursor-pointer text-left"
                  style={{
                    backgroundColor: `${formCor}20`,
                    borderColor: formCor,
                    color: formCor,
                  }}
                  title="Clique para abrir o seletor de cor"
                >
                  <span className="truncate">
                    Exemplo no Gantt: {formDescricaoAbreviada || formDescricao || "CULTURA"}
                  </span>
                  <span className="text-[10px] font-normal opacity-75 shrink-0 ml-1.5 hidden sm:inline">
                    Alterar cor
                  </span>
                </button>
              </div>
            </div>

            {/* Linha 4: Imagem da Cultura */}
            <div className="space-y-2 border-t border-border/60 pt-3">
              <Label className="text-xs font-semibold flex items-center gap-1.5">
                <ImageIcon className="size-3.5 text-primary" />
                Imagem da Cultura
              </Label>
              <div className="flex items-center gap-3">
                {formImagem ? (
                  <div className="relative size-16 rounded-lg border border-border overflow-hidden bg-muted/40 shrink-0 shadow-xs">
                    <img
                      src={formImagem}
                      alt="Prévia da cultura"
                      className="size-full object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => setFormImagem("")}
                      className="absolute top-1 right-1 size-5 rounded-full bg-destructive text-destructive-foreground flex items-center justify-center hover:bg-destructive/90 cursor-pointer shadow-xs"
                      title="Remover imagem"
                    >
                      <X className="size-3" />
                    </button>
                  </div>
                ) : (
                  <div
                    className="size-16 rounded-lg border border-dashed border-border/80 flex flex-col items-center justify-center text-muted-foreground bg-muted/20 shrink-0"
                    style={{ borderColor: formCor }}
                  >
                    <ImageIcon className="size-6 opacity-40" />
                    <span className="text-[9px] mt-0.5">Sem foto</span>
                  </div>
                )}

                <div className="flex-1 space-y-1.5">
                  <div className="relative">
                    <input
                      id="crop-image-file"
                      type="file"
                      accept="image/*"
                      onChange={handleImageFileChange}
                      className="sr-only"
                    />
                    <Label
                      htmlFor="crop-image-file"
                      className="inline-flex items-center gap-1.5 h-8 px-3 rounded-md border border-input bg-background hover:bg-muted/60 text-xs font-medium cursor-pointer shadow-xs text-foreground"
                    >
                      <Upload className="size-3.5 text-primary" />
                      <span>{formImagem ? "Substituir Imagem" : "Carregar Imagem..."}</span>
                    </Label>
                  </div>
                  <p className="text-[10px] text-muted-foreground leading-relaxed">
                    JPG, PNG ou WebP até 2MB. A imagem será otimizada para o sistema.
                  </p>
                </div>
              </div>
            </div>

            <DialogFooter className="pt-3 gap-2">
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
                    <span>Salvando...</span>
                  </>
                ) : (
                  <span>{editingCrop ? "Salvar Alterações" : "Cadastrar Cultura"}</span>
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* MODAL: Seletor Avançado de Cor (Gradiente 2D + Matiz + Hex/RGB) */}
      <ColorPickerModal
        open={isColorPickerOpen}
        onOpenChange={setIsColorPickerOpen}
        color={formCor}
        onChange={setFormCor}
        title="Personalizar Cor da Cultura"
        previewLabel={`Exemplo no Gantt: ${formDescricaoAbreviada || formDescricao || "CULTURA"}`}
      />

      {/* MODAL: Visualização de Cultura (Somente Leitura) */}
      <Dialog open={Boolean(viewingCrop)} onOpenChange={(open) => !open && setViewingCrop(null)}>
        <DialogContent className="sm:max-w-[480px]">
          <DialogHeader>
            <div className="flex items-center gap-2">
              <div
                className="grid size-9 place-items-center rounded-lg border shadow-xs"
                style={{
                  backgroundColor: `${viewingCrop?.cor || "#10B981"}22`,
                  borderColor: viewingCrop?.cor || "#10B981",
                  color: viewingCrop?.cor || "#10B981",
                }}
              >
                <Sprout className="size-5" />
              </div>
              <div>
                <DialogTitle className="text-lg font-bold">
                  Detalhes da Cultura
                </DialogTitle>
                <DialogDescription className="text-xs text-muted-foreground">
                  Informações cadastrais completas da cultura no Cockpit.
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          {viewingCrop && (
            <div className="space-y-4 py-2 text-xs">
              {viewingCrop.imagem && (
                <div className="w-full h-36 rounded-lg overflow-hidden border border-border shadow-xs bg-muted/20 flex items-center justify-center">
                  <img
                    src={viewingCrop.imagem}
                    alt={viewingCrop.descricao}
                    className="size-full object-cover"
                  />
                </div>
              )}

              <div className="grid grid-cols-2 gap-3 p-3.5 rounded-lg border border-border/80 bg-muted/20">
                <div className="space-y-1">
                  <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                    Descrição Abreviada
                  </span>
                  <p className="font-bold text-foreground text-base font-mono tracking-wider flex items-center gap-2">
                    <Sprout className="size-4 text-primary" />
                    {viewingCrop.descricao_abreviada || "—"}
                  </p>
                </div>

                <div className="space-y-1">
                  <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                    ID Externo
                  </span>
                  <div>
                    {viewingCrop.id_externo ? (
                      <Badge variant="outline" className="font-mono text-xs bg-muted/60 text-foreground border-border">
                        {viewingCrop.id_externo}
                      </Badge>
                    ) : (
                      <span className="text-muted-foreground italic text-xs">Sem ID Externo vinculado</span>
                    )}
                  </div>
                </div>

                <div className="space-y-1 border-t border-border/40 pt-2.5">
                  <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                    Descrição Completa
                  </span>
                  <p className="font-medium text-foreground text-sm uppercase">
                    {viewingCrop.descricao || "—"}
                  </p>
                </div>

                <div className="space-y-1 border-t border-border/40 pt-2.5">
                  <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                    Dias para Colheita
                  </span>
                  <div>
                    {viewingCrop.dias_ciclo ? (
                      <Badge variant="outline" className="font-mono text-xs bg-primary/10 text-primary border-primary/30 font-semibold">
                        {viewingCrop.dias_ciclo} dias
                      </Badge>
                    ) : (
                      <span className="text-muted-foreground italic text-xs">Usa Parâmetro do Sistema</span>
                    )}
                  </div>
                </div>

                <div className="col-span-2 space-y-1 border-t border-border/40 pt-2.5">
                  <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                    Cor da Cultura
                  </span>
                  <div className="flex items-center gap-2">
                    <span
                      className="size-5 rounded-full border border-black/20 shadow-xs"
                      style={{ backgroundColor: viewingCrop.cor || "#10B981" }}
                    />
                    <span className="font-mono text-xs font-semibold text-foreground">
                      {viewingCrop.cor || "#10B981"}
                    </span>
                    <span
                      className="ml-auto px-2 py-0.5 rounded text-[10px] font-semibold border shadow-xs"
                      style={{
                        backgroundColor: `${viewingCrop.cor || "#10B981"}20`,
                        borderColor: viewingCrop.cor || "#10B981",
                        color: viewingCrop.cor || "#10B981",
                      }}
                    >
                      Cor Ativa
                    </span>
                  </div>
                </div>

                <div className="col-span-2 space-y-1 border-t border-border/40 pt-2.5">
                  <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                    ID do Sistema (Cockpit)
                  </span>
                  <div className="flex items-center gap-2 font-mono text-[11px] text-muted-foreground bg-background p-2 rounded border border-border/60">
                    <span className="truncate flex-1">{viewingCrop.id}</span>
                    <button
                      onClick={() => handleCopyId(viewingCrop.id)}
                      className="p-1 rounded hover:bg-muted text-muted-foreground hover:text-foreground cursor-pointer"
                      title="Copiar ID"
                    >
                      {copiedId === viewingCrop.id ? (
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

          <DialogFooter className="pt-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setViewingCrop(null)}
              className="cursor-pointer"
            >
              Fechar
            </Button>
            {viewingCrop && canEdit("culturas") && (
              <Button
                size="sm"
                onClick={() => {
                  const target = viewingCrop;
                  setViewingCrop(null);
                  handleOpenEdit(target);
                }}
                className="cursor-pointer gap-1.5"
              >
                <Edit2 className="size-3.5" />
                Editar Cultura
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* MODAL: Sincronização de Culturas */}
      <SincronizacaoModal
        open={isSyncModalOpen}
        onOpenChange={setIsSyncModalOpen}
        entidade="culturas"
        titulo="Sincronização de Culturas"
        descricao="Consulte e selecione as culturas agrícolas retornadas pela API para importar no sistema."
        colunas={[
          {
            header: "Descrição da Cultura",
            accessor: (it: any) => <span className="font-semibold text-foreground">{it["descricao"]}</span>,
          },
          {
            header: "Abreviada",
            accessor: (it: any) => <span className="font-mono text-xs">{it["descricao_abreviada"] || "—"}</span>,
            width: "140px",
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

      {/* MODAL: Confirmação de Exclusão */}
      <AlertDialog open={!!cropToDelete} onOpenChange={(open) => !open && setCropToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="text-destructive flex items-center gap-2">
              <AlertCircle className="size-5" />
              <span>Confirmar Exclusão</span>
            </AlertDialogTitle>
            <AlertDialogDescription className="text-sm">
              Tem certeza que deseja excluir a cultura{" "}
              <strong>"{cropToDelete?.descricao}"</strong> (Abreviada: {cropToDelete?.descricao_abreviada || "—"})?
              <br /><br />
              <span className="text-xs text-muted-foreground">
                Esta ação só é permitida se a cultura não estiver associada a nenhum plano operacional ou apontamento existente.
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
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90 cursor-pointer"
            >
              {isDeleting ? "Excluindo..." : "Excluir Cultura"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

