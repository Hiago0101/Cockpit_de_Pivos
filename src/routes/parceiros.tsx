import { useState, useEffect, useMemo, useRef } from "react";
import { createFileRoute } from "@tanstack/react-router";
import {
  Handshake,
  Plus,
  Search,
  Edit2,
  Trash2,
  Loader2,
  Upload,
  X,
  Check,
  Database,
  RefreshCw,
  Image as ImageIcon,
  Palette,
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
import { ColorPickerModal } from "@/components/common/ColorPickerModal";
import { SortableTh, useTableSort } from "@/components/common/SortableTableHeader";
import { api, type Partner, type OraclePartnerCandidate } from "@/services/api";
import { usePermissions } from "@/hooks/usePermissions";

export const Route = createFileRoute("/parceiros")({
  head: () => ({
    meta: [
      { title: "Cadastro de Parceiros — Cockpit Agrícola" },
      {
        name: "description",
        content: "Cadastro e gerenciamento de parceiros agrícolas vinculados aos plantios e talhões.",
      },
      { property: "og:title", content: "Cadastro de Parceiros — Cockpit Agrícola" },
      {
        property: "og:description",
        content: "Cadastro e gerenciamento de parceiros agrícolas vinculados aos plantios e talhões.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ParceirosPage,
});

function formatCpfCnpj(val?: string): string {
  if (!val) return "—";
  const digits = val.replace(/\D/g, "");
  if (digits.length === 11) {
    return digits.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, "$1.$2.$3-$4");
  }
  if (digits.length === 14) {
    return digits.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/, "$1.$2.$3/$4-$5");
  }
  return val;
}

function ParceirosPage() {
  const { canCreate, canEdit, canDelete } = usePermissions();
  const [partners, setPartners] = useState<Partner[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");

  // Paginação
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  // Modal de formulário manual
  const [formModalOpen, setFormModalOpen] = useState(false);
  const [editingPartner, setEditingPartner] = useState<Partner | null>(null);
  const [formNome, setFormNome] = useState("");
  const [formCpfCnpj, setFormCpfCnpj] = useState("");
  const [formIdExterno, setFormIdExterno] = useState("");
  const [formDescricao, setFormDescricao] = useState("");
  const [formLogo, setFormLogo] = useState<string>("");
  const [formCor, setFormCor] = useState<string>("#3B82F6");
  const [isColorPickerOpen, setIsColorPickerOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Modal de busca e importação seletiva do Banco (Oracle SA1010 / SA2010)
  const [oracleModalOpen, setOracleModalOpen] = useState(false);
  const [oracleQueryInput, setOracleQueryInput] = useState("");
  const [oracleCandidates, setOracleCandidates] = useState<OraclePartnerCandidate[]>([]);
  const [isSearchingOracle, setIsSearchingOracle] = useState(false);
  const [selectedOracleKeys, setSelectedOracleKeys] = useState<Set<string>>(new Set());
  const [overwriteExisting, setOverwriteExisting] = useState(true);
  const [isImportingOracle, setIsImportingOracle] = useState(false);

  // Modal de exclusão
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [partnerToDelete, setPartnerToDelete] = useState<Partner | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const loadPartners = async () => {
    setIsLoading(true);
    try {
      const data = await api.getPartners();
      setPartners(data);
    } catch {
      toast.error("Erro ao carregar parceiros.");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadPartners();
  }, []);

  const filteredPartners = useMemo(() => {
    return partners.filter((p) => {
      if (!searchTerm.trim()) return true;
      const s = searchTerm.toLowerCase();
      return (
        p.nome.toLowerCase().includes(s) ||
        (p.cpf_cnpj && p.cpf_cnpj.toLowerCase().includes(s)) ||
        (p.id_externo && p.id_externo.toLowerCase().includes(s)) ||
        (p.descricao && p.descricao.toLowerCase().includes(s))
      );
    });
  }, [partners, searchTerm]);

  const partnerSortAccessors = useMemo(
    () => ({
      cor: (p: Partner) => p.cor || "#3B82F6",
      nome: (p: Partner) => p.nome || "",
      cpf_cnpj: (p: Partner) => p.cpf_cnpj || "",
      descricao: (p: Partner) => p.descricao || "",
    }),
    []
  );

  const {
    sortedItems: sortedPartners,
    sortKey: partnerSortKey,
    sortDir: partnerSortDir,
    toggleSort: togglePartnerSort,
  } = useTableSort(filteredPartners, partnerSortAccessors);

  const totalPages = Math.ceil(sortedPartners.length / pageSize) || 1;
  const paginatedPartners = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return sortedPartners.slice(start, start + pageSize);
  }, [sortedPartners, currentPage, pageSize]);

  const handleOpenCreate = () => {
    setEditingPartner(null);
    setFormNome("");
    setFormCpfCnpj("");
    setFormIdExterno("");
    setFormDescricao("");
    setFormLogo("");
    setFormCor("#3B82F6");
    setFormModalOpen(true);
  };

  const handleOpenEdit = (partner: Partner) => {
    setEditingPartner(partner);
    setFormNome(partner.nome);
    setFormCpfCnpj(partner.cpf_cnpj || "");
    setFormIdExterno(partner.id_externo || "");
    setFormDescricao(partner.descricao || "");
    setFormLogo(partner.logo || "");
    setFormCor(partner.cor || "#3B82F6");
    setFormModalOpen(true);
  };

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 2 * 1024 * 1024) {
      toast.warning("A imagem da logo deve ter no máximo 2MB.");
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result as string;
      setFormLogo(result);
      toast.success("Logo carregada com sucesso!");
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formNome.trim()) {
      toast.warning("Informe o nome do parceiro.");
      return;
    }

    setIsSubmitting(true);
    try {
      const payload: Partial<Partner> = {
        nome: formNome.trim(),
        cpf_cnpj: formCpfCnpj.trim(),
        id_externo: formIdExterno.trim(),
        descricao: formDescricao.trim(),
        logo: formLogo.trim() || null,
        cor: formCor || "#3B82F6",
        ativo: true,
      };

      if (editingPartner) {
        await api.updatePartner(editingPartner.id, payload);
        toast.success(`Parceiro "${formNome}" atualizado com sucesso!`);
      } else {
        await api.createPartner(payload);
        toast.success(`Parceiro "${formNome}" cadastrado com sucesso!`);
      }

      setFormModalOpen(false);
      loadPartners();
    } catch (err: any) {
      toast.error(err?.message || "Erro ao salvar parceiro.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!partnerToDelete) return;
    setIsDeleting(true);
    try {
      await api.deletePartner(partnerToDelete.id);
      toast.success(`Parceiro "${partnerToDelete.nome}" removido.`);
      setDeleteModalOpen(false);
      setPartnerToDelete(null);
      loadPartners();
    } catch (err: any) {
      toast.error(err?.message || "Erro ao remover parceiro.");
    } finally {
      setIsDeleting(false);
    }
  };

  // Chave única de seleção por item retornado do Oracle
  const getCandidateKey = (item: OraclePartnerCandidate) =>
    `${item.id_externo || ""}::${item.cpf_cnpj || ""}::${item.nome}`;

  const handleSearchOracle = async (customFilter?: string) => {
    const query = customFilter !== undefined ? customFilter : oracleQueryInput;
    setIsSearchingOracle(true);
    try {
      const res = await api.searchPartnersOracle({
        ambiente: "PROD",
        filtro: query.trim(),
        limit: 300,
      });
      setOracleCandidates(res.itens || []);
    } catch (err: any) {
      toast.error(err?.message || "Erro ao consultar clientes/fornecedores no banco Oracle.");
    } finally {
      setIsSearchingOracle(false);
    }
  };

  const handleOpenOracleModal = () => {
    setOracleModalOpen(true);
    setSelectedOracleKeys(new Set());
    handleSearchOracle(oracleQueryInput);
  };

  // Filtra localmente enquanto digita além da busca no servidor
  const visibleOracleCandidates = useMemo(() => {
    if (!oracleQueryInput.trim()) return oracleCandidates;
    const q = oracleQueryInput.trim().toLowerCase();
    const qDigits = q.replace(/\D/g, "");
    return oracleCandidates.filter((item) => {
      const matchName = item.nome.toLowerCase().includes(q);
      const matchCgc =
        item.cpf_cnpj.toLowerCase().includes(q) ||
        (qDigits.length > 0 && item.cpf_cnpj.replace(/\D/g, "").includes(qDigits));
      const matchRecno = item.id_externo.toLowerCase().includes(q);
      return matchName || matchCgc || matchRecno;
    });
  }, [oracleCandidates, oracleQueryInput]);

  const oracleSortAccessors = useMemo(
    () => ({
      nome: (item: OraclePartnerCandidate) => item.nome || "",
      cpf_cnpj: (item: OraclePartnerCandidate) => item.cpf_cnpj || "",
      id_externo: (item: OraclePartnerCandidate) => item.id_externo || "",
      situacao: (item: OraclePartnerCandidate) => (item.ja_cadastrado ? "Já cadastrado" : "Novo"),
    }),
    []
  );

  const {
    sortedItems: sortedOracleCandidates,
    sortKey: oracleSortKey,
    sortDir: oracleSortDir,
    toggleSort: toggleOracleSort,
  } = useTableSort(visibleOracleCandidates, oracleSortAccessors);

  const toggleCandidateSelection = (item: OraclePartnerCandidate) => {
    const key = getCandidateKey(item);
    setSelectedOracleKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) {
        next.delete(key);
      } else {
        next.add(key);
      }
      return next;
    });
  };

  const handleToggleSelectAllVisible = () => {
    if (visibleOracleCandidates.length === 0) return;
    const allVisibleSelected = visibleOracleCandidates.every((item) =>
      selectedOracleKeys.has(getCandidateKey(item))
    );
    setSelectedOracleKeys((prev) => {
      const next = new Set(prev);
      if (allVisibleSelected) {
        visibleOracleCandidates.forEach((item) => next.delete(getCandidateKey(item)));
      } else {
        visibleOracleCandidates.forEach((item) => next.add(getCandidateKey(item)));
      }
      return next;
    });
  };

  const handleImportSelectedOracle = async () => {
    const selectedItems = oracleCandidates.filter((item) =>
      selectedOracleKeys.has(getCandidateKey(item))
    );
    if (selectedItems.length === 0) {
      toast.warning("Selecione ao menos um parceiro na lista para importar.");
      return;
    }

    setIsImportingOracle(true);
    try {
      const res = await api.importPartnersOracle({
        itens: selectedItems.map((item) => ({
          nome: item.nome,
          cpf_cnpj: item.cpf_cnpj,
          id_externo: item.id_externo,
        })),
        sobrescrever_existentes: overwriteExisting,
      });
      toast.success(
        `Importação concluída: ${res.total_criados} criado(s), ${res.total_atualizados} atualizado(s).`
      );
      setOracleModalOpen(false);
      setSelectedOracleKeys(new Set());
      loadPartners();
    } catch (err: any) {
      toast.error(err?.message || "Erro ao importar parceiros selecionados.");
    } finally {
      setIsImportingOracle(false);
    }
  };

  return (
    <div className="flex-1 space-y-6 p-4 sm:p-6 lg:p-8 w-full max-w-[1600px] mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-border/80 pb-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-foreground flex items-center gap-2.5">
            <Handshake className="size-6 text-primary" />
            Cadastro de Parceiros
          </h1>
          <p className="text-xs sm:text-sm text-muted-foreground mt-0.5">
            Gerenciamento e identificação visual de parceiros vinculados aos planejamentos de cultivo.
          </p>
        </div>

        {canCreate("parceiros") && (
          <div className="flex items-center flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              onClick={handleOpenCreate}
              className="h-9 font-semibold gap-1.5 cursor-pointer shadow-xs"
            >
              <Plus className="size-4" />
              Novo Parceiro
            </Button>
          </div>
        )}
      </div>

      {/* Filtro de Busca */}
      <div className="flex items-center gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-2.5 top-2.5 size-4 text-muted-foreground" />
          <Input
            placeholder="Buscar por nome, CPF/CNPJ, ID externo ou descrição..."
            value={searchTerm}
            onChange={(e) => {
              setSearchTerm(e.target.value);
              setCurrentPage(1);
            }}
            className="pl-9 h-9 text-xs"
          />
          {searchTerm && (
            <button
              onClick={() => setSearchTerm("")}
              className="absolute right-2.5 top-2.5 text-muted-foreground hover:text-foreground cursor-pointer"
            >
              <X className="size-4" />
            </button>
          )}
        </div>
      </div>

      {/* Tabela de Parceiros */}
      <Card className="border border-border/80 shadow-xs overflow-hidden">
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-muted/60 border-b border-border/80 text-[11px] font-bold text-muted-foreground uppercase tracking-wider">
                <tr>
                  <th className="py-3 px-4 w-16 text-center">Logo</th>
                  <SortableTh columnKey="cor" sortKey={partnerSortKey} sortDir={partnerSortDir} onSort={(k) => { togglePartnerSort(k); setCurrentPage(1); }} align="center" className="py-3 px-4 w-32 text-center">
                    Cor
                  </SortableTh>
                  <SortableTh columnKey="nome" sortKey={partnerSortKey} sortDir={partnerSortDir} onSort={(k) => { togglePartnerSort(k); setCurrentPage(1); }} className="py-3 px-4">
                    Nome do Parceiro
                  </SortableTh>
                  <SortableTh columnKey="cpf_cnpj" sortKey={partnerSortKey} sortDir={partnerSortDir} onSort={(k) => { togglePartnerSort(k); setCurrentPage(1); }} className="py-3 px-4 w-44">
                    CPF / CNPJ
                  </SortableTh>
                  <SortableTh columnKey="descricao" sortKey={partnerSortKey} sortDir={partnerSortDir} onSort={(k) => { togglePartnerSort(k); setCurrentPage(1); }} className="py-3 px-4">
                    Descrição
                  </SortableTh>
                  <th className="py-3 px-4 w-24 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {isLoading ? (
                  <tr>
                    <td colSpan={6} className="py-12 text-center text-muted-foreground">
                      <div className="flex items-center justify-center gap-2">
                        <Loader2 className="size-4 animate-spin text-primary" />
                        <span>Carregando parceiros...</span>
                      </div>
                    </td>
                  </tr>
                ) : paginatedPartners.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-12 text-center text-muted-foreground">
                      Nenhum parceiro encontrado.
                    </td>
                  </tr>
                ) : (
                  paginatedPartners.map((partner) => (
                    <tr key={partner.id} className="hover:bg-muted/30 transition-colors">
                      <td className="py-2.5 px-4 text-center">
                        {partner.logo ? (
                          <img
                            src={partner.logo}
                            alt={partner.nome}
                            className="size-8 rounded-md object-contain border border-border/80 mx-auto bg-background p-0.5 shadow-2xs"
                          />
                        ) : (
                          <div className="size-8 rounded-md border border-border/60 bg-muted/50 grid place-items-center mx-auto text-muted-foreground">
                            <Handshake className="size-4" />
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-4 text-center">
                        <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md border border-border/70 bg-background shadow-2xs">
                          <span
                            className="size-3.5 rounded-full border border-black/20 shrink-0"
                            style={{ backgroundColor: partner.cor || "#3B82F6" }}
                          />
                          <span className="font-mono text-[11px] font-semibold text-foreground uppercase">
                            {partner.cor || "#3B82F6"}
                          </span>
                        </div>
                      </td>
                      <td className="py-2.5 px-4 font-semibold text-foreground">
                        {partner.nome}
                      </td>
                      <td className="py-2.5 px-4 font-mono text-muted-foreground">
                        {formatCpfCnpj(partner.cpf_cnpj)}
                      </td>
                      <td className="py-2.5 px-4 text-muted-foreground">
                        {partner.descricao || "—"}
                      </td>
                      <td className="py-2.5 px-4 text-right">
                        <div className="flex items-center justify-end gap-1">
                          {canEdit("parceiros") && (
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={() => handleOpenEdit(partner)}
                              className="size-7 p-0 cursor-pointer text-muted-foreground hover:text-foreground"
                              title="Editar parceiro"
                            >
                              <Edit2 className="size-3.5" />
                            </Button>
                          )}
                          {canDelete("parceiros") && (
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={() => {
                                setPartnerToDelete(partner);
                                setDeleteModalOpen(true);
                              }}
                              className="size-7 p-0 cursor-pointer text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                              title="Excluir parceiro"
                            >
                              <Trash2 className="size-3.5" />
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <DataTablePagination
            currentPage={currentPage}
            totalPages={totalPages}
            pageSize={pageSize}
            totalItems={filteredPartners.length}
            onPageChange={setCurrentPage}
            onPageSizeChange={(newSize) => {
              setPageSize(newSize);
              setCurrentPage(1);
            }}
          />
        </CardContent>
      </Card>

      {/* Modal de Busca e Importação Seletiva do Banco (Oracle SA1010 / SA2010) */}
      <Dialog open={oracleModalOpen} onOpenChange={setOracleModalOpen}>
        <DialogContent className="sm:max-w-3xl rounded-2xl border border-border shadow-2xl bg-card max-h-[90vh] flex flex-col p-0 overflow-hidden">
          <DialogHeader className="p-5 pb-3 border-b border-border/80 shrink-0">
            <div className="flex items-center justify-between gap-2">
              <DialogTitle className="text-base font-bold text-foreground flex items-center gap-2">
                <Database className="size-4.5 text-primary" />
                Buscar Parceiros via API Configurada
              </DialogTitle>
              <a
                href="/configuracoes?tab=integracoes"
                className="text-[11px] font-semibold text-primary hover:underline"
              >
                Configurar API / Amarra de Payload &rarr;
              </a>
            </div>
            <DialogDescription className="text-xs text-muted-foreground">
              Pesquise pelo nome, CPF/CNPJ ou ID Externo na API integrada (com mapeamento De/Para de payload) e selecione quais parceiros deseja importar.
            </DialogDescription>
          </DialogHeader>

          <div className="p-4 space-y-3 flex-1 overflow-hidden flex flex-col">
            {/* Barra de Pesquisa na API */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shrink-0">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-2.5 size-4 text-muted-foreground" />
                <Input
                  placeholder="Digite o nome, CPF/CNPJ ou ID Externo e pressione Enter para buscar na API..."
                  value={oracleQueryInput}
                  onChange={(e) => setOracleQueryInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      handleSearchOracle(oracleQueryInput);
                    }
                  }}
                  className="pl-9 pr-8 h-9 text-xs"
                />
                {oracleQueryInput && (
                  <button
                    type="button"
                    onClick={() => {
                      setOracleQueryInput("");
                      handleSearchOracle("");
                    }}
                    className="absolute right-2.5 top-2.5 text-muted-foreground hover:text-foreground cursor-pointer"
                  >
                    <X className="size-4" />
                  </button>
                )}
              </div>
              <Button
                type="button"
                size="sm"
                onClick={() => handleSearchOracle(oracleQueryInput)}
                disabled={isSearchingOracle}
                className="h-9 px-4 text-xs font-semibold gap-1.5 cursor-pointer shrink-0"
              >
                {isSearchingOracle ? (
                  <Loader2 className="size-3.5 animate-spin" />
                ) : (
                  <RefreshCw className="size-3.5" />
                )}
                Pesquisar na API
              </Button>
            </div>

            {/* Resumo e Seleção */}
            <div className="flex items-center justify-between flex-wrap gap-2 text-xs text-muted-foreground shrink-0">
              <div className="flex items-center gap-2">
                <span>
                  Exibindo <strong className="text-foreground">{visibleOracleCandidates.length}</strong> registro(s)
                </span>
                {selectedOracleKeys.size > 0 && (
                  <Badge variant="default" className="text-[10px] font-bold">
                    {selectedOracleKeys.size} selecionado(s)
                  </Badge>
                )}
              </div>

              <label className="flex items-center gap-1.5 cursor-pointer text-[11px] font-medium text-foreground">
                <input
                  type="checkbox"
                  checked={overwriteExisting}
                  onChange={(e) => setOverwriteExisting(e.target.checked)}
                  className="rounded border-input text-primary focus:ring-primary size-3.5 cursor-pointer"
                />
                Substituir cadastro caso já exista o mesmo ID Externo
              </label>
            </div>

            {/* Lista / Tabela com Scroll */}
            <div className="border border-border/80 rounded-xl overflow-hidden flex-1 flex flex-col min-h-[280px] max-h-[420px]">
              <div className="overflow-y-auto flex-1">
                <table className="w-full text-xs text-left">
                  <thead className="bg-muted/80 border-b border-border/80 text-[10px] font-bold text-muted-foreground uppercase tracking-wider sticky top-0 z-10">
                    <tr>
                      <th className="py-2.5 px-3 w-10 text-center">
                        <input
                          type="checkbox"
                          checked={
                            visibleOracleCandidates.length > 0 &&
                            visibleOracleCandidates.every((item) =>
                              selectedOracleKeys.has(getCandidateKey(item))
                            )
                          }
                          onChange={handleToggleSelectAllVisible}
                          className="rounded border-input text-primary focus:ring-primary size-3.5 cursor-pointer"
                          title="Selecionar todos visíveis"
                        />
                      </th>
                      <SortableTh columnKey="nome" sortKey={oracleSortKey} sortDir={oracleSortDir} onSort={toggleOracleSort} className="py-2.5 px-3">
                        Nome do Parceiro
                      </SortableTh>
                      <SortableTh columnKey="cpf_cnpj" sortKey={oracleSortKey} sortDir={oracleSortDir} onSort={toggleOracleSort} className="py-2.5 px-3 w-40">
                        CPF / CNPJ
                      </SortableTh>
                      <SortableTh columnKey="id_externo" sortKey={oracleSortKey} sortDir={oracleSortDir} onSort={toggleOracleSort} className="py-2.5 px-3 w-28">
                        ID Externo
                      </SortableTh>
                      <SortableTh columnKey="situacao" sortKey={oracleSortKey} sortDir={oracleSortDir} onSort={toggleOracleSort} align="center" className="py-2.5 px-3 w-28 text-center">
                        Situação
                      </SortableTh>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60">
                    {isSearchingOracle ? (
                      <tr>
                        <td colSpan={5} className="py-16 text-center text-muted-foreground">
                          <div className="flex flex-col items-center justify-center gap-2">
                            <Loader2 className="size-5 animate-spin text-primary" />
                            <span>Consultando parceiros via API configurada...</span>
                          </div>
                        </td>
                      </tr>
                    ) : sortedOracleCandidates.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-12 text-center text-muted-foreground">
                          Nenhum registro encontrado para o filtro informado.
                        </td>
                      </tr>
                    ) : (
                      sortedOracleCandidates.map((item) => {
                        const key = getCandidateKey(item);
                        const isSelected = selectedOracleKeys.has(key);
                        return (
                          <tr
                            key={key}
                            onClick={() => toggleCandidateSelection(item)}
                            className={`cursor-pointer transition-colors ${
                              isSelected ? "bg-primary/10 hover:bg-primary/15" : "hover:bg-muted/40"
                            }`}
                          >
                            <td
                              className="py-2 px-3 text-center"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <input
                                type="checkbox"
                                checked={isSelected}
                                onChange={() => toggleCandidateSelection(item)}
                                className="rounded border-input text-primary focus:ring-primary size-3.5 cursor-pointer"
                              />
                            </td>
                            <td className="py-2 px-3 font-semibold text-foreground">
                              {item.nome}
                            </td>
                            <td className="py-2 px-3 font-mono text-muted-foreground">
                              {formatCpfCnpj(item.cpf_cnpj)}
                            </td>
                            <td className="py-2 px-3 font-mono text-muted-foreground">
                              {item.id_externo || "—"}
                            </td>
                            <td className="py-2 px-3 text-center">
                              {item.ja_cadastrado ? (
                                <Badge
                                  variant="outline"
                                  className="text-[10px] bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/20"
                                >
                                  Já cadastrado
                                </Badge>
                              ) : (
                                <Badge
                                  variant="outline"
                                  className="text-[10px] bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/20"
                                >
                                  Disponível
                                </Badge>
                              )}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          <DialogFooter className="p-4 border-t border-border/80 bg-muted/20 gap-2 shrink-0">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setOracleModalOpen(false)}
              disabled={isImportingOracle}
              className="cursor-pointer text-xs"
            >
              Cancelar
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={handleImportSelectedOracle}
              disabled={isImportingOracle || selectedOracleKeys.size === 0}
              className="font-semibold gap-1.5 cursor-pointer text-xs"
            >
              {isImportingOracle ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <Check className="size-3.5" />
              )}
              Importar Selecionados ({selectedOracleKeys.size})
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Modal de Cadastro / Edição */}
      <Dialog open={formModalOpen} onOpenChange={setFormModalOpen}>
        <DialogContent className="sm:max-w-[480px] w-full max-w-[calc(100vw-2rem)] rounded-xl border border-border shadow-2xl bg-card overflow-hidden">
          <DialogHeader className="border-b border-border/80 pb-3">
            <DialogTitle className="text-base font-bold text-foreground flex items-center gap-2">
              <Handshake className="size-4.5 text-primary" />
              <span>{editingPartner ? "Editar Parceiro" : "Novo Parceiro"}</span>
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              Informe os dados de identificação e anexe a logo oficial do parceiro.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSubmit} className="space-y-3.5 pt-1 text-xs w-full min-w-0">
            {/* Nome */}
            <div className="space-y-1 min-w-0">
              <Label className="text-[11px] font-semibold text-muted-foreground">
                Nome do Parceiro *
              </Label>
              <Input
                required
                placeholder="Ex: Fazenda Santa Cruz / Sementes Agro"
                value={formNome}
                onChange={(e) => setFormNome(e.target.value)}
                className="h-9 text-xs w-full min-w-0"
              />
            </div>

            {/* CPF/CNPJ e ID Externo */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 min-w-0">
              <div className="space-y-1 min-w-0">
                <Label className="text-[11px] font-semibold text-muted-foreground">
                  CPF / CNPJ
                </Label>
                <Input
                  placeholder="Somente números ou formatado"
                  value={formCpfCnpj}
                  onChange={(e) => setFormCpfCnpj(e.target.value)}
                  className="h-9 text-xs font-mono w-full min-w-0"
                />
              </div>
              <div className="space-y-1 min-w-0">
                <Label className="text-[11px] font-semibold text-muted-foreground">
                  ID Externo (Opcional)
                </Label>
                <Input
                  placeholder="Ex: 12345"
                  value={formIdExterno}
                  onChange={(e) => setFormIdExterno(e.target.value)}
                  className="h-9 text-xs font-mono w-full min-w-0"
                />
              </div>
            </div>

            {/* Upload da Logo */}
            <div className="space-y-1.5 min-w-0">
              <Label className="text-[11px] font-semibold text-muted-foreground flex items-center gap-1.5">
                <ImageIcon className="size-3 text-primary" />
                Logo do Parceiro
              </Label>

              <div className="flex items-center gap-3 min-w-0">
                {formLogo ? (
                  <div className="relative group shrink-0">
                    <img
                      src={formLogo}
                      alt="Logo Preview"
                      className="size-14 rounded-xl object-contain border border-border/80 bg-background p-1 shadow-xs"
                    />
                    <button
                      type="button"
                      onClick={() => setFormLogo("")}
                      className="absolute -top-1.5 -right-1.5 size-5 rounded-full bg-destructive text-destructive-foreground grid place-items-center shadow-xs cursor-pointer hover:bg-destructive/90"
                      title="Remover logo"
                    >
                      <X className="size-3" />
                    </button>
                  </div>
                ) : (
                  <div className="size-14 rounded-xl border border-dashed border-border/80 bg-muted/40 grid place-items-center text-muted-foreground shrink-0">
                    <ImageIcon className="size-6 opacity-40" />
                  </div>
                )}

                <div className="flex-1 space-y-1.5 min-w-0">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleLogoUpload}
                    className="hidden"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => fileInputRef.current?.click()}
                    className="h-8 text-xs font-semibold gap-1.5 cursor-pointer w-full min-w-0"
                  >
                    <Upload className="size-3.5" />
                    {formLogo ? "Trocar Imagem da Logo" : "Anexar Imagem da Logo"}
                  </Button>
                  <p className="text-[10px] text-muted-foreground truncate">
                    PNG, JPG ou SVG de até 2MB. Exibida no Mapa e no Gantt.
                  </p>
                </div>
              </div>
            </div>

            {/* Cor do Parceiro */}
            <div className="space-y-1.5 border-t border-border/60 pt-2.5 min-w-0">
              <div className="flex items-center justify-between">
                <Label className="text-[11px] font-semibold text-muted-foreground flex items-center gap-1.5">
                  <Palette className="size-3 text-primary" />
                  Cor do Parceiro *
                </Label>
                <div className="flex items-center gap-2">
                  <span
                    className="size-3.5 rounded-full border border-black/20 shadow-xs"
                    style={{ backgroundColor: formCor }}
                  />
                  <span className="font-mono text-xs font-semibold text-foreground uppercase">
                    {formCor}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2 min-w-0">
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

                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => setIsColorPickerOpen(true)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setIsColorPickerOpen(true);
                    }
                  }}
                  className="flex-1 min-w-0 h-9 rounded-md border px-3 flex items-center justify-between gap-2 text-xs font-semibold shadow-xs transition-all hover:opacity-90 cursor-pointer select-none overflow-hidden"
                  style={{
                    backgroundColor: `${formCor}20`,
                    borderColor: formCor,
                    color: formCor,
                  }}
                  title="Clique para abrir o seletor de cor"
                >
                  <span className="truncate min-w-0 flex-1">
                    Prévia: {formNome || "PARCEIRO"}
                  </span>
                  <span className="text-[10px] font-normal opacity-75 shrink-0 whitespace-nowrap">
                    Alterar cor
                  </span>
                </div>
              </div>
            </div>

            {/* Descrição */}
            <div className="space-y-1 min-w-0">
              <Label className="text-[11px] font-semibold text-muted-foreground">
                Descrição / Observações
              </Label>
              <Input
                placeholder="Informações adicionais do parceiro..."
                value={formDescricao}
                onChange={(e) => setFormDescricao(e.target.value)}
                className="h-9 text-xs w-full min-w-0"
              />
            </div>

            <DialogFooter className="border-t border-border/80 pt-3 gap-2 flex flex-row items-center justify-end sm:justify-end">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setFormModalOpen(false)}
                disabled={isSubmitting}
                className="cursor-pointer text-xs"
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={isSubmitting}
                className="font-semibold gap-1.5 cursor-pointer text-xs"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="size-3.5 animate-spin mr-1" />
                    <span>Salvando...</span>
                  </>
                ) : (
                  <>
                    <Check className="size-3.5" />
                    <span>Salvar Parceiro</span>
                  </>
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* MODAL: Seletor Avançado de Cor do Parceiro */}
      <ColorPickerModal
        open={isColorPickerOpen}
        onOpenChange={setIsColorPickerOpen}
        color={formCor}
        onChange={setFormCor}
        title="Personalizar Cor do Parceiro"
        previewLabel={`Exemplo no Mapa/Gantt: ${formNome || "PARCEIRO"}`}
      />

      {/* MODAL: Seletor Avançado de Cor do Parceiro */}

      <ColorPickerModal

        open={isColorPickerOpen}

        onOpenChange={setIsColorPickerOpen}

        color={formCor}

        onChange={setFormCor}

        title="Personalizar Cor do Parceiro"

        previewLabel={`Exemplo no Mapa/Gantt: ${formNome || "PARCEIRO"}`}

      />



      {/* Modal de Exclusão */}
      <AlertDialog open={deleteModalOpen} onOpenChange={setDeleteModalOpen}>
        <AlertDialogContent className="sm:max-w-md rounded-2xl p-6 border border-border shadow-2xl bg-card">
          <AlertDialogHeader>
            <div className="flex items-start gap-3">
              <div className="size-11 rounded-xl bg-destructive/10 text-destructive border border-destructive/20 grid place-items-center shrink-0">
                <Trash2 className="size-5" />
              </div>
              <div className="space-y-1">
                <AlertDialogTitle className="text-base font-bold text-foreground">
                  Remover Parceiro
                </AlertDialogTitle>
                <AlertDialogDescription className="text-xs text-muted-foreground leading-relaxed">
                  Deseja realmente remover o parceiro{" "}
                  <strong className="text-foreground">{partnerToDelete?.nome}</strong>? Esta ação
                  não afeta os planejamentos já salvos.
                </AlertDialogDescription>
              </div>
            </div>
          </AlertDialogHeader>
          <AlertDialogFooter className="mt-4 gap-2 border-t border-border/60 pt-3">
            <AlertDialogCancel disabled={isDeleting} className="cursor-pointer text-xs">
              Cancelar
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={handleConfirmDelete}
              disabled={isDeleting}
              className="bg-destructive hover:bg-destructive/90 text-destructive-foreground font-semibold gap-1.5 cursor-pointer text-xs"
            >
              {isDeleting ? <Loader2 className="size-3.5 animate-spin" /> : <Trash2 className="size-3.5" />}
              Confirmar Exclusão
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
