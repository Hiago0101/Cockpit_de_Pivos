import { Fragment, useState, useEffect, useMemo } from "react";
import { createFileRoute } from "@tanstack/react-router";
import {
  Plus,
  Users,
  Shield,
  ShieldCheck,
  UserPlus,
  CheckCircle2,
  Search,
  AlertTriangle,
  Loader2,
  RefreshCw,
  Edit2,
  PowerOff,
  Power,
  Copy,
  Trash2,
  Check,
  Sparkles,
  Webhook,
  ArrowRightLeft,
  Play,
  RotateCcw,
  Save,
  Eye,
  EyeOff,
  PlusCircle,
  Pencil,
  Ban,
  Globe,
  KeyRound,
  Code2,
  History,
  FileDiff,
  LogIn,
  LogOut,
  Monitor,
  Download,
  ArrowRight,
  Clock,
  SlidersHorizontal,
  Sprout,
  Palette,
  MessageSquareText,
  GitMerge,
  Zap,
  ArrowUp,
  ArrowDown,
} from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import { toast } from "sonner";
import { ColorPickerModal } from "@/components/common/ColorPickerModal";
import { SortableTh, useTableSort } from "@/components/common/SortableTableHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { DataTablePagination } from "@/components/common/DataTablePagination";
import {
  api,
  getStoredUser,
  type UserData,
  type Farm,
  type CreateUserData,
  type UpdateUserData,
  type GrupoPermissao,
  type GrupoPermissaoItem,
  type AzureUserInfo,
  type ConfiguracaoIntegracaoAPI,
  type QueryParamItem,
  type QueryParamTipoValor,
  type QueryParamTipoDado,
  type IntegracaoRegraAutomatica,
  type IntegracaoRegraCondicao,
  type IntegracaoRegraOperador,
  type IntegracaoRegraValorTipo,
  type IntegracaoRegraAplicarEm,
  type IntegracaoMergeFieldOption,
  type IntegracaoDeParaItem,
  type AuditLogEntry,
  type AuditLogSummary,
  type AuditLogFieldChange,
  type AuditJustificationConfig,
  type AuditJustificationModuleCatalog,
  type ParametroSistema,
} from "@/services/api";

export const Route = createFileRoute("/configuracoes")({
  head: () => ({
    meta: [
      { title: "Administração — Cockpit Agrícola" },
      { name: "description", content: "Gerenciamento de colaboradores Microsoft 365, grupos de permissões por tela e configuração de APIs e payloads de integração." },
      { property: "og:title", content: "Administração — Cockpit Agrícola" },
      { property: "og:description", content: "Gerenciamento de colaboradores Microsoft 365, grupos de permissões por tela e configuração de APIs e payloads de integração." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ConfiguracoesPage,
});

export interface AbaPermissaoDef {
  codigo: string;
  nome: string;
  rota: string;
  isCadastro: boolean;
  suportaSincronizacao: boolean;
  subtitulo: string;
}

export const ABAS_SISTEMA: AbaPermissaoDef[] = [
  {
    codigo: "cockpit",
    nome: "Cockpit",
    rota: "/",
    isCadastro: false,
    suportaSincronizacao: false,
    subtitulo: "Mapa interativo de talhões, linha do tempo (data atual) e cronograma Gantt consolidado",
  },
  {
    codigo: "planejamento",
    nome: "Planejamento",
    rota: "/planejamento",
    isCadastro: true,
    suportaSincronizacao: true,
    subtitulo: "Planejamento de culturas por talhão e ciclo, divisão de shapes e datas de plantio/colheita",
  },
  {
    codigo: "ciclos",
    nome: "Ciclos",
    rota: "/ciclos",
    isCadastro: true,
    suportaSincronizacao: false,
    subtitulo: "Cadastro e manutenção de ciclos de produção agrícola (1º Ciclo, 2º Ciclo, etc.)",
  },
  {
    codigo: "safras",
    nome: "Safras",
    rota: "/safras",
    isCadastro: true,
    suportaSincronizacao: true,
    subtitulo: "Cadastro de safras agrícolas e sincronização via API externa",
  },
  {
    codigo: "fazendas",
    nome: "Fazendas",
    rota: "/fazendas",
    isCadastro: true,
    suportaSincronizacao: true,
    subtitulo: "Cadastro de fazendas e sincronização via API externa",
  },
  {
    codigo: "talhoes",
    nome: "Talhão Físico",
    rota: "/talhoes",
    isCadastro: true,
    suportaSincronizacao: true,
    subtitulo: "Cadastro de talhões físicos (irrigados e sequeiro), importação de shapes KML e sincronização via API",
  },
  {
    codigo: "pivos_talhao",
    nome: "Talhão",
    rota: "/pivos-talhao",
    isCadastro: true,
    suportaSincronizacao: true,
    subtitulo: "Cadastro de subdivisões agronômicas vinculadas a talhões físicos e ciclos",
  },
  {
    codigo: "culturas",
    nome: "Culturas",
    rota: "/culturas",
    isCadastro: true,
    suportaSincronizacao: true,
    subtitulo: "Catálogo de culturas agrícolas, cores/imagens e sincronização via API",
  },
  {
    codigo: "variedades",
    nome: "Variedades",
    rota: "/variedades",
    isCadastro: true,
    suportaSincronizacao: true,
    subtitulo: "Catálogo de variedades vinculadas às culturas e sincronização via API",
  },
  {
    codigo: "parceiros",
    nome: "Parceiros",
    rota: "/parceiros",
    isCadastro: true,
    suportaSincronizacao: true,
    subtitulo: "Cadastro de parceiros (clientes/fornecedores), CPF/CNPJ, ID Externo e importação via API",
  },
  {
    codigo: "grupos_produto",
    nome: "Grupos de Produto",
    rota: "/grupos-produto",
    isCadastro: true,
    suportaSincronizacao: true,
    subtitulo: "Cadastro de grupos de produto (código, descrição e ID externo) e sincronização via API",
  },
  {
    codigo: "produtos",
    nome: "Produtos",
    rota: "/produtos",
    isCadastro: true,
    suportaSincronizacao: true,
    subtitulo: "Cadastro de produtos vinculados a grupos de produto e sincronização via API",
  },
  {
    codigo: "operacoes",
    nome: "Operações",
    rota: "/operacoes",
    isCadastro: true,
    suportaSincronizacao: true,
    subtitulo: "Cadastro de operações agrícolas (Manual, Mecanizado, Semi-mecanizada) e sincronização via API",
  },
  {
    codigo: "usuarios_grupos",
    nome: "Administração",
    rota: "/configuracoes",
    isCadastro: true,
    suportaSincronizacao: false,
    subtitulo: "Gestão de colaboradores Microsoft 365, grupos de permissões e integrações de API",
  },
];

function ConfiguracoesPage() {
  const currentUser = getStoredUser();
  const isAdmin = Boolean(
    currentUser?.is_superuser ||
    currentUser?.is_staff ||
    currentUser?.profile?.grupo?.is_admin_padrao ||
    currentUser?.permissoes?.["usuarios_grupos"]?.pode_alterar ||
    currentUser?.permissoes?.["usuarios_grupos"]?.pode_incluir
  );

  const initialTab = (() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const t = params.get("tab");
      if (
        t === "grupos" ||
        t === "parametros" ||
        t === "integracoes" ||
        t === "usuarios" ||
        t === "logs_alteracoes" ||
        t === "logs_acessos"
      ) {
        return t;
      }
    }
    return "usuarios";
  })();

  const [activeTab, setActiveTab] = useState<string>(initialTab);

  // Estados principais
  const [users, setUsers] = useState<UserData[]>([]);
  const [grupos, setGrupos] = useState<GrupoPermissao[]>([]);
  const [modulosDisponiveis, setModulosDisponiveis] = useState<AbaPermissaoDef[]>(ABAS_SISTEMA);
  const [farms, setFarms] = useState<Farm[]>([]);
  const [, setAzureStatus] = useState<any>(null);

  // Estados de Parâmetros Operacionais do Sistema
  const [parametros, setParametros] = useState<ParametroSistema[]>([]);
  const [isSavingParametro, setIsSavingParametro] = useState(false);
  const [diasSobreposicaoVal, setDiasSobreposicaoVal] = useState<number>(5);
  const [diasCicloColheitaPadraoVal, setDiasCicloColheitaPadraoVal] = useState<number>(120);

  const handleSalvarParametros = async () => {
    setIsSavingParametro(true);
    try {
      let currentList = parametros;
      const hasSobreposicao = currentList.some((p) => p.chave === "dias_sobreposicao_maximo");
      const hasCicloPadrao = currentList.some((p) => p.chave === "dias_ciclo_colheita_padrao");
      if (!hasSobreposicao || !hasCicloPadrao) {
        currentList = await api.getParametros();
        setParametros(currentList);
      }

      const paramSobreposicao = currentList.find((p) => p.chave === "dias_sobreposicao_maximo");
      if (paramSobreposicao) {
        const updated = await api.updateParametro(paramSobreposicao.id, {
          valor: String(diasSobreposicaoVal),
        });
        setParametros((prev) =>
          prev.map((item) => (item.id === updated.id ? updated : item))
        );
      }

      const paramCicloPadrao = currentList.find((p) => p.chave === "dias_ciclo_colheita_padrao");
      if (paramCicloPadrao) {
        const updatedCiclo = await api.updateParametro(paramCicloPadrao.id, {
          valor: String(diasCicloColheitaPadraoVal),
        });
        setParametros((prev) =>
          prev.map((item) => (item.id === updatedCiclo.id ? updatedCiclo : item))
        );
      }

      toast.success("Parâmetros do sistema salvos com sucesso!");
    } catch (err: any) {
      toast.error(err?.message || "Erro ao salvar parâmetros do sistema.");
    } finally {
      setIsSavingParametro(false);
    }
  };

  // Estados de Integrações API & Payload
  const [integracoes, setIntegracoes] = useState<ConfiguracaoIntegracaoAPI[]>([]);
  const [selectedEntidade, setSelectedEntidade] = useState<string>("fazendas");
  const [editIntegracao, setEditIntegracao] = useState<ConfiguracaoIntegracaoAPI | null>(null);
  const [expandedDeParaCampos, setExpandedDeParaCampos] = useState<Record<string, boolean>>({});
  const [isSavingIntegracao, setIsSavingIntegracao] = useState(false);
  const [isTestingApi, setIsTestingApi] = useState(false);
  const [apiTestResult, setApiTestResult] = useState<{
    sucesso: boolean;
    status_code?: number | null;
    tempo_ms: number;
    total_itens?: number;
    mensagem: string;
    detalhe?: string;
    amostra_recebida?: any[];
    amostra_mapeada?: any[];
    query_params_enviados?: Record<string, string>;
  } | null>(null);

  const handleTestarConexaoApi = async () => {
    if (!editIntegracao) return;
    if (!editIntegracao.url_endpoint?.trim()) {
      toast.warning("Informe a URL da API para realizar o teste.");
      return;
    }

    setIsTestingApi(true);
    setApiTestResult(null);
    try {
      const res = await api.testarConexaoApi(editIntegracao.id, {
        url_endpoint: editIntegracao.url_endpoint,
        metodo_http: editIntegracao.metodo_http,
        headers_requisicao: editIntegracao.headers_requisicao || [],
        parametros_query: editIntegracao.parametros_query || [],
        caminho_lista_json: editIntegracao.caminho_lista_json,
        mapeamento_payload: editIntegracao.mapeamento_payload,
        de_para_valores: editIntegracao.config_merge?.de_para_valores || {},
      });

      setApiTestResult(res);
      if (res.sucesso) {
        toast.success(res.mensagem);
      } else {
        toast.error(res.mensagem);
      }
    } catch (err: any) {
      const msg = err?.message || "Falha ao executar teste da API.";
      setApiTestResult({
        sucesso: false,
        tempo_ms: 0,
        mensagem: msg,
      });
      toast.error(msg);
    } finally {
      setIsTestingApi(false);
    }
  };
  const [showToken, setShowToken] = useState(false);
  const [showHeaders, setShowHeaders] = useState<Record<number, boolean>>({});

  const handleAddHeader = () => {
    if (!editIntegracao) return;
    const current = editIntegracao.headers_requisicao || [];
    setEditIntegracao({
      ...editIntegracao,
      headers_requisicao: [...current, { chave: "", valor: "" }],
    });
  };

  const handleUpdateHeader = (index: number, field: "chave" | "valor", value: string) => {
    if (!editIntegracao) return;
    const current = [...(editIntegracao.headers_requisicao || [])];
    if (current[index]) {
      current[index] = { ...current[index], [field]: value };
      setEditIntegracao({
        ...editIntegracao,
        headers_requisicao: current,
      });
    }
  };

  const handleRemoveHeader = (index: number) => {
    if (!editIntegracao) return;
    const current = (editIntegracao.headers_requisicao || []).filter((_, i) => i !== index);
    setEditIntegracao({
      ...editIntegracao,
      headers_requisicao: current,
    });
  };

  const handleAddQueryParam = () => {
    if (!editIntegracao) return;
    const current = editIntegracao.parametros_query || [];
    setEditIntegracao({
      ...editIntegracao,
      parametros_query: [
        ...current,
        {
          chave: "",
          rotulo: "",
          tipo_valor: "FIXO",
          tipo_dado: "text",
          valor: "",
          obrigatorio: false,
        },
      ],
    });
  };

  const handleUpdateQueryParam = (index: number, patch: Partial<QueryParamItem>) => {
    if (!editIntegracao) return;
    const current = [...(editIntegracao.parametros_query || [])];
    if (current[index]) {
      current[index] = { ...current[index], ...patch };
      setEditIntegracao({
        ...editIntegracao,
        parametros_query: current,
      });
    }
  };

  const handleRemoveQueryParam = (index: number) => {
    if (!editIntegracao) return;
    const current = (editIntegracao.parametros_query || []).filter((_, i) => i !== index);
    setEditIntegracao({
      ...editIntegracao,
      parametros_query: current,
    });
  };
  const [isTestingPayload, setIsTestingPayload] = useState(false);
  const [sampleIncomingJson, setSampleIncomingJson] = useState<string>("");
  const [mappedResultPreview, setMappedResultPreview] = useState<any[] | null>(null);
  const [payloadTestError, setPayloadTestError] = useState<string | null>(null);

  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Filtros de Usuários
  const [searchTerm, setSearchTerm] = useState("");
  const [grupoFilter, setGrupoFilter] = useState<string>("TODOS");

  // --- Modal de Usuário ---
  const [isUserModalOpen, setIsUserModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<UserData | null>(null);
  const [isSubmittingUser, setIsSubmittingUser] = useState(false);
  const [userModalError, setUserModalError] = useState<string | null>(null);

  // Formulário de Usuário (SEM SENHA)
  const [formEmail, setFormEmail] = useState("");
  const [formFirstName, setFormFirstName] = useState("");
  const [formLastName, setFormLastName] = useState("");
  const [formGrupoId, setFormGrupoId] = useState("");
  const [formCargo, setFormCargo] = useState("");
  const [formDepartamento, setFormDepartamento] = useState("Operações Agrícolas");
  const [formEmpresa, setFormEmpresa] = useState("Grupo Farroupilha");
  const [formTelefone, setFormTelefone] = useState("");
  const [formAtivo, setFormAtivo] = useState(true);
  const [formSelectedFarms, setFormSelectedFarms] = useState<string[]>([]);
  const [formAdOid, setFormAdOid] = useState("");

  // Estado de Busca no Azure AD
  const [isSearchingAzure, setIsSearchingAzure] = useState(false);
  const [azureSearchResult, setAzureSearchResult] = useState<AzureUserInfo | null>(null);

  // --- Modal de Grupo de Permissões ---
  const [isGrupoModalOpen, setIsGrupoModalOpen] = useState(false);
  const [editingGrupo, setEditingGrupo] = useState<GrupoPermissao | null>(null);
  const [isSubmittingGrupo, setIsSubmittingGrupo] = useState(false);
  const [grupoModalError, setGrupoModalError] = useState<string | null>(null);

  // Formulário de Grupo
  const [grupoNome, setGrupoNome] = useState("");
  const [grupoDescricao, setGrupoDescricao] = useState("");
  const [grupoCor, setGrupoCor] = useState<string>("#3B82F6");
  const [isGrupoColorPickerOpen, setIsGrupoColorPickerOpen] = useState(false);
  const [grupoIsAdmin, setGrupoIsAdmin] = useState(false);
  const [grupoPermissoes, setGrupoPermissoes] = useState<Record<string, GrupoPermissaoItem>>({});

  // --- Estados de Auditoria (Log de Alterações & Log de Acesso — paginação no servidor) ---
  const [logsAlteracoes, setLogsAlteracoes] = useState<AuditLogEntry[]>([]);
  const [logAltTotal, setLogAltTotal] = useState(0);
  const [logAltSummary, setLogAltSummary] = useState<AuditLogSummary>({
    total: 0,
    inclusoes: 0,
    edicoes_status: 0,
    exclusoes_sync: 0,
  });
  const [logAltPage, setLogAltPage] = useState(1);
  const [logAltPageSize, setLogAltPageSize] = useState(50);
  const [isLoadingLogAlt, setIsLoadingLogAlt] = useState(false);
  const [isExportingLogAlt, setIsExportingLogAlt] = useState(false);

  const [logsAcessos, setLogsAcessos] = useState<AuditLogEntry[]>([]);
  const [logAccTotal, setLogAccTotal] = useState(0);
  const [logAccSummary, setLogAccSummary] = useState<AuditLogSummary>({
    total: 0,
    login_azure_365: 0,
    login_local_logout: 0,
    acessos_negados: 0,
  });
  const [logAccPage, setLogAccPage] = useState(1);
  const [logAccPageSize, setLogAccPageSize] = useState(50);
  const [isLoadingLogAcc, setIsLoadingLogAcc] = useState(false);
  const [isExportingLogAcc, setIsExportingLogAcc] = useState(false);

  const [selectedAuditLog, setSelectedAuditLog] = useState<AuditLogEntry | null>(null);

  // Filtros: Log de Alterações
  const [logAltSearch, setLogAltSearch] = useState("");
  const [logAltTabela, setLogAltTabela] = useState("TODAS");
  const [logAltAcao, setLogAltAcao] = useState("TODAS");
  const [logAltUsuario, setLogAltUsuario] = useState("TODOS");
  const [logAltDataInicio, setLogAltDataInicio] = useState("");
  const [logAltDataFim, setLogAltDataFim] = useState("");

  // Filtros: Log de Acesso
  const [logAccSearch, setLogAccSearch] = useState("");
  const [logAccAcao, setLogAccAcao] = useState("TODAS");
  const [logAccUsuario, setLogAccUsuario] = useState("TODOS");
  const [logAccDataInicio, setLogAccDataInicio] = useState("");
  const [logAccDataFim, setLogAccDataFim] = useState("");

  // Regras de Justificativa Obrigatória por Campo (Log de Alterações)
  const [justConfig, setJustConfig] = useState<AuditJustificationConfig>({
    habilitado: false,
    modulos: {},
    somente_com_conteudo_anterior: {},
    catalogo: [],
  });
  const [isJustConfigModalOpen, setIsJustConfigModalOpen] = useState(false);
  const [draftJustHabilitado, setDraftJustHabilitado] = useState(false);
  const [draftJustModulos, setDraftJustModulos] = useState<Record<string, string[]>>({});
  const [draftJustSomenteComConteudo, setDraftJustSomenteComConteudo] = useState<Record<string, string[]>>({});
  const [justSelectedTabela, setJustSelectedTabela] = useState<string>("PlanoOperacional");
  const [justFieldSearch, setJustFieldSearch] = useState<string>("");
  const [isSavingJustRules, setIsSavingJustRules] = useState(false);

  const totalJustFieldsSelected = useMemo(
    () =>
      Object.values(justConfig.modulos || {}).reduce(
        (acc, arr) => acc + (Array.isArray(arr) ? arr.length : 0),
        0
      ),
    [justConfig.modulos]
  );

  const handleOpenJustConfigModal = () => {
    setDraftJustHabilitado(Boolean(justConfig.habilitado));
    const cloned: Record<string, string[]> = {};
    Object.entries(justConfig.modulos || {}).forEach(([k, v]) => {
      cloned[k] = Array.isArray(v) ? [...v] : [];
    });
    setDraftJustModulos(cloned);
    const clonedSomente: Record<string, string[]> = {};
    Object.entries(justConfig.somente_com_conteudo_anterior || {}).forEach(([k, v]) => {
      clonedSomente[k] = Array.isArray(v) ? [...v] : [];
    });
    setDraftJustSomenteComConteudo(clonedSomente);
    if (justConfig.catalogo.length > 0 && !justConfig.catalogo.some((m) => m.tabela === justSelectedTabela)) {
      setJustSelectedTabela(justConfig.catalogo[0]!.tabela);
    }
    setJustFieldSearch("");
    setIsJustConfigModalOpen(true);
  };

  const handleToggleDraftJustCampo = (tabela: string, campo: string) => {
    setDraftJustModulos((prev) => {
      const current = prev[tabela] || [];
      const exists = current.includes(campo);
      const nextList = exists ? current.filter((c) => c !== campo) : [...current, campo];
      if (exists) {
        setDraftJustSomenteComConteudo((prevSomente) => ({
          ...prevSomente,
          [tabela]: (prevSomente[tabela] || []).filter((c) => c !== campo),
        }));
      }
      return { ...prev, [tabela]: nextList };
    });
  };

  const handleToggleDraftJustSomenteComConteudo = (tabela: string, campo: string) => {
    setDraftJustSomenteComConteudo((prev) => {
      const current = prev[tabela] || [];
      const exists = current.includes(campo);
      const nextList = exists ? current.filter((c) => c !== campo) : [...current, campo];
      return { ...prev, [tabela]: nextList };
    });
  };

  const handleSetAllDraftJustModulo = (tabela: string, campos: string[]) => {
    setDraftJustModulos((prev) => ({ ...prev, [tabela]: [...campos] }));
    if (campos.length === 0) {
      setDraftJustSomenteComConteudo((prev) => ({ ...prev, [tabela]: [] }));
    }
  };

  const handleSaveJustRules = async () => {
    setIsSavingJustRules(true);
    try {
      const saved = await api.saveAuditJustificationRules({
        habilitado: draftJustHabilitado,
        modulos: draftJustModulos,
        somente_com_conteudo_anterior: draftJustSomenteComConteudo,
      });
      setJustConfig(saved);
      setIsJustConfigModalOpen(false);
      toast.success("Regras de justificativa obrigatória salvas com sucesso!");
    } catch (err: any) {
      toast.error(err?.message || "Erro ao salvar regras de justificativa.");
    } finally {
      setIsSavingJustRules(false);
    }
  };

  const fetchLogsAlteracoes = async (pageOverride?: number) => {
    setIsLoadingLogAlt(true);
    try {
      const res = await api.getAuditLogsPaginated({
        categoria: "ALTERACAO",
        tabela: logAltTabela !== "TODAS" ? logAltTabela : undefined,
        acao: logAltAcao !== "TODAS" ? logAltAcao : undefined,
        usuario: logAltUsuario !== "TODOS" ? logAltUsuario : undefined,
        data_inicio: logAltDataInicio || undefined,
        data_fim: logAltDataFim || undefined,
        search: logAltSearch.trim() || undefined,
        page: pageOverride ?? logAltPage,
        page_size: logAltPageSize,
      });
      setLogsAlteracoes(res.results || []);
      setLogAltTotal(res.count ?? (res.results?.length || 0));
      setLogAltSummary(
        res.summary || {
          total: res.count ?? 0,
          inclusoes: 0,
          edicoes_status: 0,
          exclusoes_sync: 0,
        }
      );
    } catch {
      setLogsAlteracoes([]);
    } finally {
      setIsLoadingLogAlt(false);
    }
  };

  const fetchLogsAcessos = async (pageOverride?: number) => {
    setIsLoadingLogAcc(true);
    try {
      const res = await api.getAuditLogsPaginated({
        categoria: "ACESSO",
        acao: logAccAcao !== "TODAS" ? logAccAcao : undefined,
        usuario: logAccUsuario !== "TODOS" ? logAccUsuario : undefined,
        data_inicio: logAccDataInicio || undefined,
        data_fim: logAccDataFim || undefined,
        search: logAccSearch.trim() || undefined,
        page: pageOverride ?? logAccPage,
        page_size: logAccPageSize,
      });
      setLogsAcessos(res.results || []);
      setLogAccTotal(res.count ?? (res.results?.length || 0));
      setLogAccSummary(
        res.summary || {
          total: res.count ?? 0,
          login_azure_365: 0,
          login_local_logout: 0,
          acessos_negados: 0,
        }
      );
    } catch {
      setLogsAcessos([]);
    } finally {
      setIsLoadingLogAcc(false);
    }
  };

  useEffect(() => {
    const t = window.setTimeout(() => {
      fetchLogsAlteracoes();
    }, 220);
    return () => window.clearTimeout(t);
  }, [logAltTabela, logAltAcao, logAltUsuario, logAltDataInicio, logAltDataFim, logAltSearch, logAltPage, logAltPageSize]);

  useEffect(() => {
    const t = window.setTimeout(() => {
      fetchLogsAcessos();
    }, 220);
    return () => window.clearTimeout(t);
  }, [logAccAcao, logAccUsuario, logAccDataInicio, logAccDataFim, logAccSearch, logAccPage, logAccPageSize]);

  const loadData = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const [farmsData, gruposData, modulosData, azureCfg, integracoesData, parametrosData, justRulesData] = await Promise.all([
        api.getFarms().catch(() => []),
        api.getGruposPermissao().catch(() => []),
        api.getModulosDisponiveis().catch(() => []),
        api.getAzureStatus().catch(() => null),
        api.getIntegracoesApi().catch(() => []),
        api.getParametros().catch(() => []),
        api.getAuditJustificationRules().catch(() => null),
      ]);
      setFarms(farmsData);
      setGrupos(gruposData);
      setIntegracoes(integracoesData);
      setParametros(parametrosData);
      fetchLogsAlteracoes();
      fetchLogsAcessos();
      if (justRulesData) {
        setJustConfig(justRulesData);
      }
      const paramSobreposicao = parametrosData.find((p) => p.chave === "dias_sobreposicao_maximo");
      if (paramSobreposicao) {
        setDiasSobreposicaoVal(Number(paramSobreposicao.valor) || 0);
      }
      const paramCicloPadrao = parametrosData.find((p) => p.chave === "dias_ciclo_colheita_padrao");
      if (paramCicloPadrao) {
        setDiasCicloColheitaPadraoVal(Number(paramCicloPadrao.valor) || 120);
      }

      // Sincroniza os módulos com as 11 telas oficiais do sistema
      const abasMapeadas = ABAS_SISTEMA.map((aba) => {
        const itemBackend = Array.isArray(modulosData)
          ? modulosData.find((m: any) => m.codigo === aba.codigo)
          : null;
        return {
          ...aba,
          nome: itemBackend?.nome || aba.nome,
          isCadastro: itemBackend?.is_cadastro !== undefined ? Boolean(itemBackend.is_cadastro) : aba.isCadastro,
          suportaSincronizacao:
            itemBackend?.suporta_sincronizacao !== undefined
              ? Boolean(itemBackend.suporta_sincronizacao)
              : aba.suportaSincronizacao,
        };
      });
      setModulosDisponiveis(abasMapeadas);
      setAzureStatus(azureCfg);

      if (integracoesData.length > 0) {
        const currentCfg =
          integracoesData.find((i) => i.entidade === selectedEntidade) || integracoesData[0]!;
        setSelectedEntidade(currentCfg.entidade);
        const headersInit = currentCfg.headers_requisicao && currentCfg.headers_requisicao.length > 0
          ? currentCfg.headers_requisicao
          : currentCfg.header_autenticacao || currentCfg.token_autenticacao
            ? [{ chave: currentCfg.header_autenticacao || "client_id", valor: currentCfg.token_autenticacao || "" }]
            : [{ chave: "client_id", valor: "" }];

        setEditIntegracao({
          ...currentCfg,
          headers_requisicao: headersInit,
          mapeamento_payload: { ...(currentCfg.mapeamento_payload || {}) },
        });
        setSampleIncomingJson(
          JSON.stringify(currentCfg.exemplo_payload_recebimento || {}, null, 2)
        );
        setMappedResultPreview(
          currentCfg.exemplo_payload_gravacao ? [currentCfg.exemplo_payload_gravacao] : null
        );
      }

      if (isAdmin) {
        const usersData = await api.getUsers();
        setUsers(usersData);
      }
    } catch (err: any) {
      setError(err?.message || "Erro ao carregar dados de usuários e grupos.");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [isAdmin]);

  // Limpa mensagens após 5 segundos
  useEffect(() => {
    if (successMessage) {
      const timer = setTimeout(() => setSuccessMessage(null), 5000);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [successMessage]);

  const handleSelectEntidadeIntegracao = (entidade: string) => {
    setSelectedEntidade(entidade);
    setExpandedDeParaCampos({});
    setPayloadTestError(null);
    setApiTestResult(null);
    const found = integracoes.find((i) => i.entidade === entidade);
    if (found) {
      const headersInit = found.headers_requisicao && found.headers_requisicao.length > 0
        ? found.headers_requisicao
        : found.header_autenticacao || found.token_autenticacao
          ? [{ chave: found.header_autenticacao || "client_id", valor: found.token_autenticacao || "" }]
          : [{ chave: "client_id", valor: "" }];

      setEditIntegracao({
        ...found,
        headers_requisicao: headersInit,
        mapeamento_payload: { ...(found.mapeamento_payload || {}) },
      });
      setSampleIncomingJson(JSON.stringify(found.exemplo_payload_recebimento || {}, null, 2));
      setMappedResultPreview(found.exemplo_payload_gravacao ? [found.exemplo_payload_gravacao] : null);
    }
  };

  const handleUpdateMapeamentoField = (campoSistema: string, caminhoRecebimento: string) => {
    if (!editIntegracao) return;
    setEditIntegracao({
      ...editIntegracao,
      mapeamento_payload: {
        ...(editIntegracao.mapeamento_payload || {}),
        [campoSistema]: caminhoRecebimento,
      },
    });
  };

  const updateDeParaCampo = (
    campoSistema: string,
    updater: (prev: IntegracaoDeParaItem[]) => IntegracaoDeParaItem[]
  ) => {
    if (!editIntegracao) return;
    const prevMerge = editIntegracao.config_merge || {
      modo_sem_equivalencia: "INCLUIR_DIRETO" as const,
      campos_correspondencia: [],
      campos_alteracao_permitidos: [],
      regras_automaticas: [],
      de_para_valores: {},
    };
    const prevMap = { ...(prevMerge.de_para_valores || {}) };
    const nextList = updater(prevMap[campoSistema] || []);
    if (nextList.length > 0) {
      prevMap[campoSistema] = nextList;
    } else {
      delete prevMap[campoSistema];
    }
    setEditIntegracao({
      ...editIntegracao,
      config_merge: {
        ...prevMerge,
        de_para_valores: prevMap,
      },
    });
  };

  const handleToggleDeParaPanel = (campoSistema: string) => {
    setExpandedDeParaCampos((prev) => ({
      ...prev,
      [campoSistema]: !prev[campoSistema],
    }));
  };

  const handleAddDeParaRow = (campoSistema: string, defaultPara = "") => {
    setExpandedDeParaCampos((prev) => ({ ...prev, [campoSistema]: true }));
    updateDeParaCampo(campoSistema, (prev) => [...prev, { de: "", para: defaultPara }]);
  };

  const handleFillSystemOptionsDePara = (
    campoSistema: string,
    opcoes: Array<{ valor: string; rotulo: string }>
  ) => {
    setExpandedDeParaCampos((prev) => ({ ...prev, [campoSistema]: true }));
    updateDeParaCampo(campoSistema, (prev) => {
      const existingPara = new Set(prev.map((it) => (it.para || "").trim().toUpperCase()));
      const novos = opcoes
        .filter((o) => !existingPara.has(o.valor.toUpperCase()))
        .map((o) => ({ de: "", para: o.valor }));
      return [...prev, ...novos];
    });
  };

  const handleUpdateMergeMode = (modo: "INCLUIR_DIRETO" | "FLUXO_CONFIRMACAO") => {
    if (!editIntegracao) return;
    const prevMerge = editIntegracao.config_merge || {
      modo_sem_equivalencia: "INCLUIR_DIRETO" as const,
      campos_correspondencia: [],
      campos_alteracao_permitidos: [],
    };
    setEditIntegracao({
      ...editIntegracao,
      config_merge: {
        ...prevMerge,
        modo_sem_equivalencia: modo,
      },
    });
  };

  const handleToggleMergeField = (
    listKey: "campos_correspondencia" | "campos_alteracao_permitidos",
    campo: string
  ) => {
    if (!editIntegracao) return;
    const prevMerge = editIntegracao.config_merge || {
      modo_sem_equivalencia: "INCLUIR_DIRETO" as const,
      campos_correspondencia: [],
      campos_alteracao_permitidos: [],
    };
    const currentList = prevMerge[listKey] || [];
    const exists = currentList.includes(campo);
    const nextList = exists
      ? currentList.filter((c) => c !== campo)
      : [...currentList, campo];
    setEditIntegracao({
      ...editIntegracao,
      config_merge: {
        ...prevMerge,
        [listKey]: nextList,
      },
    });
  };

  const handleSetAllMergeFields = (
    listKey: "campos_correspondencia" | "campos_alteracao_permitidos",
    campos: string[]
  ) => {
    if (!editIntegracao) return;
    const prevMerge = editIntegracao.config_merge || {
      modo_sem_equivalencia: "INCLUIR_DIRETO" as const,
      campos_correspondencia: [],
      campos_alteracao_permitidos: [],
      regras_automaticas: [],
    };
    setEditIntegracao({
      ...editIntegracao,
      config_merge: {
        ...prevMerge,
        [listKey]: campos,
      },
    });
  };

  const updateRegrasAutomaticas = (
    updater: (prev: IntegracaoRegraAutomatica[]) => IntegracaoRegraAutomatica[]
  ) => {
    if (!editIntegracao) return;
    const prevMerge = editIntegracao.config_merge || {
      modo_sem_equivalencia: "INCLUIR_DIRETO" as const,
      campos_correspondencia: [],
      campos_alteracao_permitidos: [],
      regras_automaticas: [],
    };
    const nextRegras = updater(prevMerge.regras_automaticas || []);
    setEditIntegracao({
      ...editIntegracao,
      config_merge: {
        ...prevMerge,
        regras_automaticas: nextRegras,
      },
    });
  };

  const handleAddRegraAutomatica = (template?: Partial<IntegracaoRegraAutomatica>) => {
    if (!editIntegracao) return;
    const camposAlt = editIntegracao.catalogo_campos_alteracao || [];
    const defaultDateField = camposAlt.find((c) => c.tipo === "date")?.campo || camposAlt[0]?.campo || "";
    const defaultStatusField = camposAlt.find((c) => c.campo === "status") || camposAlt[0];
    const defaultDestField = template?.campo_destino || defaultStatusField?.campo || "";
    const defaultDestVal =
      template?.valor_destino !== undefined
        ? template.valor_destino
        : defaultStatusField?.opcoes?.[0]?.valor || "";
    const defaultCond: IntegracaoRegraCondicao = template?.condicoes?.[0] || {
      campo: defaultDateField,
      operador: camposAlt.find((c) => c.campo === defaultDateField)?.tipo === "date" ? "MENOR_IGUAL" : "PREENCHIDO",
      valor_tipo: camposAlt.find((c) => c.campo === defaultDateField)?.tipo === "date" ? "HOJE" : "FIXO",
      valor: "",
    };

    const novaRegra: IntegracaoRegraAutomatica = {
      id: `regra-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      nome: template?.nome || "",
      ativa: true,
      aplicar_em: template?.aplicar_em || "AMBOS",
      condicoes: template?.condicoes || [defaultCond],
      campo_destino: defaultDestField,
      valor_destino: defaultDestVal,
    };

    updateRegrasAutomaticas((prev) => [...prev, novaRegra]);
  };

  const handleUpdateRegraAutomatica = (
    regraId: string,
    patch: Partial<IntegracaoRegraAutomatica>
  ) => {
    updateRegrasAutomaticas((prev) =>
      prev.map((r) => (r.id === regraId ? { ...r, ...patch } : r))
    );
  };

  const handleRemoveRegraAutomatica = (regraId: string) => {
    updateRegrasAutomaticas((prev) => prev.filter((r) => r.id !== regraId));
  };

  const handleMoveRegraAutomatica = (idx: number, delta: -1 | 1) => {
    updateRegrasAutomaticas((prev) => {
      const target = idx + delta;
      if (target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      const [item] = copy.splice(idx, 1);
      copy.splice(target, 0, item);
      return copy;
    });
  };

  const handleUpdateCondicaoRegra = (
    regraId: string,
    condIdx: number,
    patch: Partial<IntegracaoRegraCondicao>
  ) => {
    updateRegrasAutomaticas((prev) =>
      prev.map((r) => {
        if (r.id !== regraId) return r;
        const nextConds = (r.condicoes || []).map((c, i) =>
          i === condIdx ? { ...c, ...patch } : c
        );
        return { ...r, condicoes: nextConds };
      })
    );
  };

  const handleAddCondicaoRegra = (regraId: string) => {
    if (!editIntegracao) return;
    const camposAlt = editIntegracao.catalogo_campos_alteracao || [];
    const firstCampo = camposAlt[0]?.campo || "";
    updateRegrasAutomaticas((prev) =>
      prev.map((r) => {
        if (r.id !== regraId) return r;
        return {
          ...r,
          condicoes: [
            ...(r.condicoes || []),
            { campo: firstCampo, operador: "PREENCHIDO", valor_tipo: "FIXO", valor: "" },
          ],
        };
      })
    );
  };

  const handleRemoveCondicaoRegra = (regraId: string, condIdx: number) => {
    updateRegrasAutomaticas((prev) =>
      prev.map((r) => {
        if (r.id !== regraId) return r;
        if ((r.condicoes || []).length <= 1) return r;
        return { ...r, condicoes: r.condicoes.filter((_, i) => i !== condIdx) };
      })
    );
  };

  const handleTestarMapeamento = async () => {
    if (!editIntegracao) return;
    setPayloadTestError(null);
    setIsTestingPayload(true);
    try {
      let parsedSample: any = undefined;
      if (sampleIncomingJson.trim()) {
        try {
          parsedSample = JSON.parse(sampleIncomingJson);
        } catch {
          setPayloadTestError("O JSON informado no Payload de Recebimento de exemplo é inválido.");
          setIsTestingPayload(false);
          return;
        }
      }
      const res = await api.testIntegracaoMapeamento(editIntegracao.id, {
        payload_recebimento: parsedSample,
        mapeamento_payload: editIntegracao.mapeamento_payload,
        de_para_valores: editIntegracao.config_merge?.de_para_valores || {},
      });
      setMappedResultPreview(res.payload_gravacao_sistema || []);
    } catch (err: any) {
      setPayloadTestError(err?.message || "Erro ao testar amarra de payload.");
    } finally {
      setIsTestingPayload(false);
    }
  };

  const handleSaveIntegracao = async () => {
    if (!editIntegracao) return;
    setIsSavingIntegracao(true);
    setError(null);
    try {
      const updated = await api.updateIntegracaoApi(editIntegracao.id, {
        nome_integracao: editIntegracao.nome_integracao,
        url_endpoint: editIntegracao.url_endpoint,
        metodo_http: editIntegracao.metodo_http,
        headers_requisicao: editIntegracao.headers_requisicao || [],
        parametros_query: editIntegracao.parametros_query || [],
        caminho_lista_json: editIntegracao.caminho_lista_json,
        mapeamento_payload: editIntegracao.mapeamento_payload,
        config_merge: editIntegracao.config_merge,
        ativo: editIntegracao.ativo,
      });
      setIntegracoes((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
      setEditIntegracao({
        ...updated,
        mapeamento_payload: { ...(updated.mapeamento_payload || {}) },
      });
      if (updated.exemplo_payload_gravacao) {
        setMappedResultPreview([updated.exemplo_payload_gravacao]);
      }
      setSuccessMessage(`Configuração de API e Amarra de Payload para '${updated.entidade_display}' salva com sucesso.`);
      fetchLogsAlteracoes();
    } catch (err: any) {
      setError(err?.message || "Erro ao salvar configuração de integração.");
    } finally {
      setIsSavingIntegracao(false);
    }
  };

  const handleRestoreDefaultIntegracao = async () => {
    if (!editIntegracao) return;
    setIsSavingIntegracao(true);
    setError(null);
    try {
      const restored = await api.restoreDefaultIntegracaoApi(editIntegracao.id);
      setIntegracoes((prev) => prev.map((item) => (item.id === restored.id ? restored : item)));
      setEditIntegracao({
        ...restored,
        mapeamento_payload: { ...(restored.mapeamento_payload || {}) },
      });
      setSampleIncomingJson(JSON.stringify(restored.exemplo_payload_recebimento || {}, null, 2));
      setMappedResultPreview(
        restored.exemplo_payload_gravacao ? [restored.exemplo_payload_gravacao] : null
      );
      setSuccessMessage(`Mapeamento de payload padrão restaurado para '${restored.entidade_display}'.`);
      fetchLogsAlteracoes();
    } catch (err: any) {
      setError(err?.message || "Erro ao restaurar mapeamento padrão.");
    } finally {
      setIsSavingIntegracao(false);
    }
  };

  // =========================================================================
  // GESTÃO DE USUÁRIOS
  // =========================================================================
  const handleOpenCreateUser = () => {
    setEditingUser(null);
    setFormEmail("");
    setFormFirstName("");
    setFormLastName("");
    setFormGrupoId(grupos[0]?.id || "");
    setFormCargo("");
    setFormDepartamento("Operações Agrícolas");
    setFormEmpresa("Grupo Farroupilha");
    setFormTelefone("");
    setFormAtivo(true);
    setFormSelectedFarms([]);
    setFormAdOid("");
    setAzureSearchResult(null);
    setUserModalError(null);
    setIsUserModalOpen(true);
  };

  const handleOpenEditUser = (user: UserData) => {
    setEditingUser(user);
    setFormEmail(user.email);
    setFormFirstName(user.first_name || "");
    setFormLastName(user.last_name || "");
    setFormGrupoId(user.profile?.grupo?.id || grupos[0]?.id || "");
    setFormCargo(user.profile?.cargo || "");
    setFormDepartamento(user.profile?.departamento || "Operações Agrícolas");
    setFormEmpresa(user.profile?.empresa_nome || "Grupo Farroupilha");
    setFormTelefone(user.profile?.telefone || "");
    setFormAtivo(user.is_active && (user.profile?.ativo ?? true));
    const savedFarms =
      (user.profile as any)?.fazendas_ids ??
      user.profile?.fazendas ??
      [];
    setFormSelectedFarms(Array.isArray(savedFarms) ? savedFarms.map(String) : []);
    setFormAdOid(user.profile?.ad_oid || "");
    setAzureSearchResult(null);
    setUserModalError(null);
    setIsUserModalOpen(true);
  };

  const handleLookupAzureUser = async () => {
    const emailToSearch = formEmail.trim().toLowerCase();
    if (!emailToSearch || !emailToSearch.includes("@")) {
      setUserModalError("Informe um e-mail corporativo válido para buscar no Azure AD.");
      return;
    }

    setIsSearchingAzure(true);
    setUserModalError(null);
    try {
      const info = await api.lookupAzureUser(emailToSearch);
      setAzureSearchResult(info);

      if (info.found) {
        if (info.givenName) setFormFirstName(info.givenName);
        if (info.surname) setFormLastName(info.surname);
        else if (info.displayName && !formFirstName) {
          const parts = info.displayName.split(" ");
          setFormFirstName(parts[0] || "");
          setFormLastName(parts.slice(1).join(" ") || "");
        }
        if (info.jobTitle) setFormCargo(info.jobTitle);
        if (info.department) setFormDepartamento(info.department);
        if (info.mobilePhone) setFormTelefone(info.mobilePhone);
        if (info.id) setFormAdOid(info.id);

        if (info.accountEnabled === false) {
          setUserModalError("Atenção: Este usuário está bloqueado no Active Directory (Azure AD). Ele não conseguirá acessar até ser desbloqueado no AD.");
        }
      } else if (info.detail) {
        setUserModalError(info.detail);
      }
    } catch (err: any) {
      setUserModalError(err.message || "Erro ao consultar usuário no Azure AD.");
    } finally {
      setIsSearchingAzure(false);
    }
  };

  const handleToggleFarm = (farmId: string) => {
    setFormSelectedFarms((prev) =>
      prev.includes(farmId) ? prev.filter((id) => id !== farmId) : [...prev, farmId]
    );
  };

  const handleSelectAllFarms = () => {
    setFormSelectedFarms(farms.map((f) => f.id));
  };

  const handleDeselectAllFarms = () => {
    setFormSelectedFarms([]);
  };

  const areAllFarmsSelected = farms.length > 0 && formSelectedFarms.length === farms.length;
  const selectedGrupo = grupos.find((g) => g.id === formGrupoId);
  const isGrupoAdmin = selectedGrupo?.is_admin_padrao ?? false;

  const handleSaveUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setUserModalError(null);

    const emailClean = formEmail.trim().toLowerCase();
    if (!emailClean) {
      setUserModalError("O e-mail corporativo é obrigatório.");
      return;
    }
    if (!formFirstName.trim()) {
      setUserModalError("O primeiro nome é obrigatório.");
      return;
    }
    if (!formGrupoId) {
      setUserModalError("Selecione um grupo de permissões.");
      return;
    }

    setIsSubmittingUser(true);
    try {
      if (editingUser) {
        const updateData: UpdateUserData = {
          email: emailClean,
          first_name: formFirstName.trim(),
          last_name: formLastName.trim(),
          grupo_id: formGrupoId,
          cargo: formCargo.trim(),
          departamento: formDepartamento.trim(),
          empresa_nome: formEmpresa.trim(),
          telefone: formTelefone.trim(),
          ativo: formAtivo,
          fazendas: formSelectedFarms,
        };
        await api.updateUser(editingUser.id, updateData);
        setSuccessMessage(`Usuário @${editingUser.username} atualizado com sucesso.`);
      } else {
        const createData: CreateUserData = {
          email: emailClean,
          first_name: formFirstName.trim(),
          last_name: formLastName.trim(),
          grupo_id: formGrupoId,
          cargo: formCargo.trim(),
          departamento: formDepartamento.trim(),
          empresa_nome: formEmpresa.trim(),
          telefone: formTelefone.trim(),
          ativo: formAtivo,
          fazendas: formSelectedFarms,
          ad_oid: formAdOid,
          ad_upn: emailClean,
        };
        await api.createUser(createData);
        setSuccessMessage(`Colaborador ${emailClean} pré-cadastrado com sucesso via Microsoft 365.`);
      }
      setIsUserModalOpen(false);
      await loadData();
    } catch (err: any) {
      setUserModalError(err?.message || "Erro ao salvar usuário.");
    } finally {
      setIsSubmittingUser(false);
    }
  };

  const handleToggleUserActive = async (user: UserData) => {
    try {
      await api.toggleUserActive(user.id);
      setSuccessMessage(
        `Conta de @${user.username} ${user.is_active ? "desativada" : "ativada"} com sucesso.`
      );
      await loadData();
    } catch (err: any) {
      setError(err?.message || "Não foi possível alterar o status do usuário.");
    }
  };

  // =========================================================================
  // GESTÃO DE GRUPOS DE PERMISSÕES POR TELA DO SISTEMA
  // =========================================================================
  const handleOpenCreateGrupo = () => {
    setEditingGrupo(null);
    setGrupoNome("");
    setGrupoDescricao("");
    setGrupoCor("#3B82F6");
    setGrupoIsAdmin(false);

    const initialPerms: Record<string, GrupoPermissaoItem> = {};
    modulosDisponiveis.forEach((m) => {
      initialPerms[m.codigo] = {
        modulo: m.codigo,
        modulo_display: m.nome,
        pode_acessar_tela: true,
        pode_visualizar_completo: true,
        pode_incluir: false,
        pode_alterar: false,
        pode_excluir: false,
        pode_sincronizar: false,
      };
    });
    setGrupoPermissoes(initialPerms);
    setGrupoModalError(null);
    setIsGrupoModalOpen(true);
  };

  const handleOpenEditGrupo = (grupo: GrupoPermissao) => {
    setEditingGrupo(grupo);
    setGrupoNome(grupo.nome);
    setGrupoDescricao(grupo.descricao || "");
    setGrupoCor(grupo.cor || (grupo.is_admin_padrao ? "#10B981" : "#3B82F6"));
    setGrupoIsAdmin(grupo.is_admin_padrao);

    const permsMap: Record<string, GrupoPermissaoItem> = {};
    modulosDisponiveis.forEach((m) => {
      const existing = grupo.permissoes?.find((p) => p.modulo === m.codigo);
      const isCad = m.isCadastro;
      const canSyncMod = m.suportaSincronizacao;
      const canAccess = existing ? existing.pode_acessar_tela : grupo.is_admin_padrao;
      permsMap[m.codigo] = {
        modulo: m.codigo,
        modulo_display: m.nome,
        pode_acessar_tela: canAccess,
        pode_visualizar_completo: canAccess,
        pode_incluir: isCad ? (existing ? existing.pode_incluir : grupo.is_admin_padrao) : false,
        pode_alterar: isCad ? (existing ? existing.pode_alterar : grupo.is_admin_padrao) : false,
        pode_excluir: isCad ? (existing ? existing.pode_excluir : grupo.is_admin_padrao) : false,
        pode_sincronizar: canSyncMod ? (existing ? Boolean(existing.pode_sincronizar) : grupo.is_admin_padrao) : false,
      };
    });
    setGrupoPermissoes(permsMap);
    setGrupoModalError(null);
    setIsGrupoModalOpen(true);
  };

  const handleTogglePermissao = (
    moduloCodigo: string,
    field: keyof Omit<GrupoPermissaoItem, "id" | "modulo" | "modulo_display">
  ) => {
    const moduloDef = modulosDisponiveis.find((m) => m.codigo === moduloCodigo);
    if (!moduloDef?.isCadastro && (field === "pode_incluir" || field === "pode_alterar" || field === "pode_excluir")) {
      return;
    }
    if (!moduloDef?.suportaSincronizacao && field === "pode_sincronizar") {
      return;
    }

    setGrupoPermissoes((prev) => {
      const current = prev[moduloCodigo] || {
        modulo: moduloCodigo,
        modulo_display: moduloDef?.nome || moduloCodigo,
        pode_acessar_tela: true,
        pode_visualizar_completo: true,
        pode_incluir: false,
        pode_alterar: false,
        pode_excluir: false,
        pode_sincronizar: false,
      };

      const nextValue = !current[field];
      const updated: GrupoPermissaoItem = {
        ...current,
        [field]: nextValue,
      };

      if (field === "pode_acessar_tela") {
        updated.pode_visualizar_completo = nextValue;
        if (!nextValue) {
          updated.pode_incluir = false;
          updated.pode_alterar = false;
          updated.pode_excluir = false;
          updated.pode_sincronizar = false;
        }
      } else if (
        (field === "pode_incluir" || field === "pode_alterar" || field === "pode_excluir" || field === "pode_sincronizar") &&
        nextValue
      ) {
        updated.pode_acessar_tela = true;
        updated.pode_visualizar_completo = true;
      }

      return {
        ...prev,
        [moduloCodigo]: updated,
      };
    });
  };

  const handleSetRowPreset = (moduloCodigo: string, mode: "COMPLETO" | "LEITURA" | "BLOQUEAR") => {
    const moduloDef = modulosDisponiveis.find((m) => m.codigo === moduloCodigo);
    const isCad = Boolean(moduloDef?.isCadastro);
    const canSyncMod = Boolean(moduloDef?.suportaSincronizacao);
    setGrupoPermissoes((prev) => ({
      ...prev,
      [moduloCodigo]: {
        modulo: moduloCodigo,
        modulo_display: moduloDef?.nome || moduloCodigo,
        pode_acessar_tela: mode !== "BLOQUEAR",
        pode_visualizar_completo: mode !== "BLOQUEAR",
        pode_incluir: mode === "COMPLETO" && isCad,
        pode_alterar: mode === "COMPLETO" && isCad,
        pode_excluir: mode === "COMPLETO" && isCad,
        pode_sincronizar: mode === "COMPLETO" && canSyncMod,
      },
    }));
  };

  const handleSetAllInColumn = (
    field: keyof Omit<GrupoPermissaoItem, "id" | "modulo" | "modulo_display">,
    value: boolean
  ) => {
    setGrupoPermissoes((prev) => {
      const next = { ...prev };
      modulosDisponiveis.forEach((m) => {
        const isWriteAction = field === "pode_incluir" || field === "pode_alterar" || field === "pode_excluir";
        const isSyncAction = field === "pode_sincronizar";
        const valToSet =
          (isWriteAction && !m.isCadastro) || (isSyncAction && !m.suportaSincronizacao)
            ? false
            : value;
        const current = next[m.codigo] || {
          pode_acessar_tela: false,
          pode_visualizar_completo: false,
          pode_incluir: false,
          pode_alterar: false,
          pode_excluir: false,
          pode_sincronizar: false,
          modulo: m.codigo,
          modulo_display: m.nome,
        };
        const updated: GrupoPermissaoItem = {
          ...current,
          modulo: m.codigo,
          modulo_display: m.nome,
          [field]: valToSet,
        };
        if (field === "pode_acessar_tela") {
          updated.pode_visualizar_completo = valToSet;
          if (!valToSet) {
            updated.pode_incluir = false;
            updated.pode_alterar = false;
            updated.pode_excluir = false;
            updated.pode_sincronizar = false;
          }
        } else if ((isWriteAction || isSyncAction) && valToSet) {
          updated.pode_acessar_tela = true;
          updated.pode_visualizar_completo = true;
        }
        next[m.codigo] = updated;
      });
      return next;
    });
  };

  const handleSaveGrupo = async (e: React.FormEvent) => {
    e.preventDefault();
    setGrupoModalError(null);

    const nomeClean = grupoNome.trim();
    if (!nomeClean) {
      setGrupoModalError("O nome do grupo de permissões é obrigatório.");
      return;
    }

    setIsSubmittingGrupo(true);
    try {
      const sanitizedPermissoes = modulosDisponiveis.map((m) => {
        const p = grupoPermissoes[m.codigo];
        const isCad = m.isCadastro;
        const canSyncMod = m.suportaSincronizacao;
        const canAccess = grupoIsAdmin ? true : Boolean(p?.pode_acessar_tela);
        return {
          modulo: m.codigo,
          modulo_display: m.nome,
          pode_acessar_tela: canAccess,
          pode_visualizar_completo: canAccess,
          pode_incluir: isCad && canAccess ? (grupoIsAdmin ? true : Boolean(p?.pode_incluir)) : false,
          pode_alterar: isCad && canAccess ? (grupoIsAdmin ? true : Boolean(p?.pode_alterar)) : false,
          pode_excluir: isCad && canAccess ? (grupoIsAdmin ? true : Boolean(p?.pode_excluir)) : false,
          pode_sincronizar: canSyncMod && canAccess ? (grupoIsAdmin ? true : Boolean(p?.pode_sincronizar)) : false,
        };
      });

      const payload: Partial<GrupoPermissao> = {
        nome: nomeClean,
        descricao: grupoDescricao.trim(),
        cor: grupoCor || "#3B82F6",
        is_admin_padrao: grupoIsAdmin,
        ativo: true,
        permissoes: sanitizedPermissoes,
      };

      if (editingGrupo) {
        await api.updateGrupoPermissao(editingGrupo.id, payload);
        setSuccessMessage(`Grupo '${nomeClean}' atualizado com sucesso.`);
      } else {
        await api.createGrupoPermissao(payload);
        setSuccessMessage(`Grupo de permissões '${nomeClean}' criado com sucesso.`);
      }
      setIsGrupoModalOpen(false);
      await loadData();
    } catch (err: any) {
      setGrupoModalError(err?.message || "Erro ao salvar grupo de permissões.");
    } finally {
      setIsSubmittingGrupo(false);
    }
  };

  const handleCloneGrupo = async (grupo: GrupoPermissao) => {
    try {
      await api.cloneGrupoPermissao(grupo.id);
      setSuccessMessage(`Cópia do grupo '${grupo.nome}' criada com sucesso.`);
      await loadData();
    } catch (err: any) {
      setError(err?.message || "Erro ao clonar grupo.");
    }
  };

  const handleDeleteGrupo = async (grupo: GrupoPermissao) => {
    if ((grupo.usuarios_count || 0) > 0) {
      setError(`O grupo possui ${grupo.usuarios_count} usuário(s) vinculado(s). Reatribua-os antes de excluir.`);
      return;
    }
    if (!confirm(`Deseja realmente remover o grupo de permissões '${grupo.nome}'?`)) {
      return;
    }

    try {
      await api.deleteGrupoPermissao(grupo.id);
      setSuccessMessage(`Grupo '${grupo.nome}' excluído com sucesso.`);
      await loadData();
    } catch (err: any) {
      setError(err?.message || "Erro ao excluir grupo.");
    }
  };

  // Filtragem de usuários
  const filteredUsers = users.filter((u) => {
    const matchSearch =
      u.username.toLowerCase().includes(searchTerm.toLowerCase()) ||
      u.email.toLowerCase().includes(searchTerm.toLowerCase()) ||
      `${u.first_name} ${u.last_name}`.toLowerCase().includes(searchTerm.toLowerCase());

    const matchGrupo =
      grupoFilter === "TODOS" ||
      u.profile?.grupo?.id === grupoFilter ||
      (grupoFilter === "SEM_GRUPO" && !u.profile?.grupo);

    return matchSearch && matchGrupo;
  });

  const defaultSchemasEntidade: Record<string, Array<{ campo: string; label: string; obrigatorio?: boolean }>> = {
    fazendas: [
      { campo: "id_externo", label: "ID Externo", obrigatorio: false },
      { campo: "id_externo_anterior", label: "ID Externo Anterior (Troca de ID — Opcional)", obrigatorio: false },
      { campo: "filial", label: "Código da Fazenda (6 dígitos)", obrigatorio: true },
      { campo: "nome", label: "Nome da Fazenda", obrigatorio: true },
    ],
    talhoes_fisicos: [
      { campo: "id_externo", label: "ID Externo", obrigatorio: false },
      { campo: "id_externo_anterior", label: "ID Externo Anterior (Troca de ID — Opcional)", obrigatorio: false },
      { campo: "codigo", label: "Código do Talhão Físico", obrigatorio: true },
      { campo: "descricao", label: "Descrição / Nome", obrigatorio: true },
      { campo: "area_ha", label: "Área Produtiva (ha)", obrigatorio: false },
      { campo: "fazenda_id_externo", label: "Código ou ID Externo da Fazenda", obrigatorio: true },
    ],
    talhoes: [
      { campo: "id_externo", label: "ID Externo", obrigatorio: false },
      { campo: "id_externo_anterior", label: "ID Externo Anterior (Troca de ID — Opcional)", obrigatorio: false },
      { campo: "codigo", label: "Código do Talhão", obrigatorio: true },
      { campo: "descricao", label: "Descrição", obrigatorio: true },
      { campo: "area_ha", label: "Área (ha)", obrigatorio: false },
      { campo: "id_externo_fisico", label: "ID Externo do Talhão Físico Pai", obrigatorio: false },
      { campo: "fazenda_id_externo", label: "Código ou ID Externo da Fazenda", obrigatorio: true },
    ],
    safras: [
      { campo: "id_externo", label: "ID Externo", obrigatorio: false },
      { campo: "id_externo_anterior", label: "ID Externo Anterior (Troca de ID — Opcional)", obrigatorio: false },
      { campo: "nome", label: "Safra (AA/AA)", obrigatorio: true },
      { campo: "descricao", label: "Descrição da Safra", obrigatorio: false },
      { campo: "data_inicio", label: "Data de Início", obrigatorio: false },
      { campo: "data_fim", label: "Data de Término", obrigatorio: false },
    ],
    culturas: [
      { campo: "id_externo", label: "ID Externo", obrigatorio: false },
      { campo: "id_externo_anterior", label: "ID Externo Anterior (Troca de ID — Opcional)", obrigatorio: false },
      { campo: "descricao_abreviada", label: "Descrição Abreviada", obrigatorio: false },
      { campo: "descricao", label: "Descrição Completa", obrigatorio: true },
      { campo: "dias_ciclo", label: "Dias de Ciclo", obrigatorio: false },
    ],
    variedades: [
      { campo: "id_externo", label: "ID Externo", obrigatorio: false },
      { campo: "id_externo_anterior", label: "ID Externo Anterior (Troca de ID — Opcional)", obrigatorio: false },
      { campo: "descricao", label: "Descrição da Variedade", obrigatorio: true },
      { campo: "cultura_id_externo", label: "ID Externo da Cultura", obrigatorio: true },
      { campo: "dias_ciclo", label: "Dias de Ciclo", obrigatorio: false },
    ],
    parceiros: [
      { campo: "id_externo", label: "ID Externo (RECNO)", obrigatorio: false },
      { campo: "id_externo_anterior", label: "ID Externo Anterior (Troca de ID — Opcional)", obrigatorio: false },
      { campo: "nome", label: "Nome do Parceiro", obrigatorio: true },
      { campo: "cpf_cnpj", label: "CPF / CNPJ", obrigatorio: false },
      { campo: "descricao", label: "Descrição / Observações", obrigatorio: false },
    ],
    grupos_produto: [
      { campo: "id_externo", label: "ID Externo", obrigatorio: false },
      { campo: "id_externo_anterior", label: "ID Externo Anterior (Troca de ID — Opcional)", obrigatorio: false },
      { campo: "codigo", label: "Código do Grupo", obrigatorio: true },
      { campo: "descricao", label: "Descrição do Grupo", obrigatorio: true },
    ],
    produtos: [
      { campo: "id_externo", label: "ID Externo", obrigatorio: false },
      { campo: "id_externo_anterior", label: "ID Externo Anterior (Troca de ID — Opcional)", obrigatorio: false },
      { campo: "codigo", label: "Código do Produto", obrigatorio: true },
      { campo: "descricao", label: "Descrição do Produto", obrigatorio: true },
      { campo: "grupo_produto_id_externo", label: "Grupo de Produto (ID, Código ou Descrição)", obrigatorio: true },
    ],
    operacoes: [
      { campo: "id_externo", label: "ID Externo", obrigatorio: false },
      { campo: "id_externo_anterior", label: "ID Externo Anterior (Troca de ID — Opcional)", obrigatorio: false },
      { campo: "codigo", label: "Código da Operação", obrigatorio: true },
      { campo: "descricao", label: "Descrição da Operação", obrigatorio: true },
      { campo: "tipo", label: "Tipo de Operação", obrigatorio: true },
    ],
    planejamento: [
      { campo: "id_externo", label: "ID Externo (Ordem / Plano)", obrigatorio: false },
      { campo: "id_externo_anterior", label: "ID Externo Anterior (Troca de ID — Opcional)", obrigatorio: false },
      { campo: "fazenda_id_externo", label: "Código ou ID Externo da Fazenda", obrigatorio: true },
      { campo: "safra_id_externo", label: "Safra Agrícola (AA/AA)", obrigatorio: true },
      { campo: "ciclo_numero", label: "Ciclo de Produção", obrigatorio: false },
      { campo: "cultura_id_externo", label: "Cultura (ID ou Nome)", obrigatorio: true },
      { campo: "variedade_id_externo", label: "Variedade / Cultivar", obrigatorio: false },
      { campo: "parceiro_id_externo", label: "Parceiro Agrícola (ID, CNPJ ou Nome)", obrigatorio: false },
      { campo: "talhao_fisico_codigo", label: "Pivô / Talhão Físico", obrigatorio: true },
      { campo: "pivo_talhao_codigo", label: "Subdivisão / Talhão", obrigatorio: false },
      { campo: "data_plantio", label: "Data Prevista de Plantio", obrigatorio: true },
      { campo: "data_colheita_prevista", label: "Data Prevista de Colheita", obrigatorio: true },
      { campo: "data_plantio_real", label: "Data Real de Plantio", obrigatorio: false },
      { campo: "data_colheita_real", label: "Data Real de Colheita", obrigatorio: false },
      { campo: "area_planejada_ha", label: "Área Planejada (ha)", obrigatorio: false },
      { campo: "status", label: "Status do Plano", obrigatorio: false },
      { campo: "observacoes", label: "Observações", obrigatorio: false },
    ],
  };

  const camposSistemaParaEditar = useMemo(() => {
    if (!editIntegracao) return [];
    if (editIntegracao.campos_gravacao_sistema && editIntegracao.campos_gravacao_sistema.length > 0) {
      return editIntegracao.campos_gravacao_sistema.map((c) => ({
        campo: c.campo,
        label: c.label || (c as any).rotulo || c.campo,
        obrigatorio: Boolean(c.obrigatorio),
      }));
    }
    return defaultSchemasEntidade[editIntegracao.entidade] || [];
  }, [editIntegracao]);

  // =========================================================================
  // LOG DE ALTERAÇÕES & LOG DE ACESSO — DERIVADOS, FILTROS E EXPORTAÇÃO
  // =========================================================================
  const ACCESS_ACTION_CODES = useMemo(
    () =>
      new Set([
        "LOGIN_SUCESSO",
        "LOGIN_AZURE_365",
        "LOGOUT",
        "LOGIN_NEGADO",
        "LOGIN_NEGADO_CREDENCIAIS",
        "LOGIN_NEGADO_DESATIVADO",
        "LOGIN_NEGADO_AD_BLOQUEADO",
        "LOGIN_NEGADO_GRUPO_INATIVO",
      ]),
    []
  );

  const formatDateTimeLog = (isoString: string) => {
    if (!isoString) return "—";
    try {
      const d = new Date(isoString);
      return d.toLocaleString("pt-BR", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      });
    } catch {
      return isoString;
    }
  };

  const AUDIT_FIELD_LABELS: Record<string, string> = {
    nome: "Nome",
    descricao: "Descrição",
    descricao_abreviada: "Descrição Abreviada",
    codigo: "Código",
    filial: "Código da Fazenda",
    id_externo: "ID Externo",
    id_externo_fisico: "ID Externo Físico",
    cpf_cnpj: "CPF / CNPJ",
    cnpj: "CNPJ",
    municipio: "Município",
    uf: "UF",
    latitude: "Latitude",
    longitude: "Longitude",
    area_ha: "Área (ha)",
    area_total_ha: "Área Total (ha)",
    area_planejada_ha: "Área Planejada (ha)",
    area_kml_ha: "Área KML (ha)",
    kml_nome: "Arquivo KML",
    geojson_geometria: "Geometria",
    data_inicio: "Data de Início",
    data_fim: "Data de Término",
    data_plantio: "Data de Plantio Prevista",
    data_colheita_prevista: "Data de Colheita Prevista",
    data_plantio_real: "Data de Plantio Real",
    data_colheita_real: "Data de Colheita Real",
    status: "Status",
    ativo: "Ativo",
    ativa: "Ativa",
    empresa: "Empresa",
    fazenda: "Fazenda",
    talhao: "Talhão Físico",
    pivo_fisico: "Talhão Físico",
    pivo_talhao: "Talhão",
    pivo: "Pivô Central",
    cultura: "Cultura",
    variedade: "Variedade",
    safra: "Safra",
    ciclo: "Ciclo",
    parceiro: "Parceiro",
    observacoes: "Observações",
    motivo: "Motivo",
    total_criados: "Criados",
    total_atualizados: "Atualizados",
    total_processados: "Processados",
  };

  const formatAuditValue = (val: unknown): string => {
    if (val === null || val === undefined || val === "") return "—";
    if (typeof val === "boolean") return val ? "Sim" : "Não";
    if (typeof val === "object") {
      try {
        return JSON.stringify(val);
      } catch {
        return String(val);
      }
    }
    return String(val);
  };

  const getAuditFieldLabel = (key: string): string => {
    if (AUDIT_FIELD_LABELS[key]) return AUDIT_FIELD_LABELS[key];
    return key
      .replace(/_/g, " ")
      .replace(/\b\w/g, (c) => c.toUpperCase());
  };

  const extractAlteracoesFromLog = (entry: AuditLogEntry): AuditLogFieldChange[] => {
    const det = (entry.detalhes || {}) as Record<string, any>;
    if (Array.isArray(det["alteracoes"]) && det["alteracoes"].length > 0) {
      return det["alteracoes"];
    }

    const dadosAnteriores =
      det["dados_anteriores"] && typeof det["dados_anteriores"] === "object"
        ? (det["dados_anteriores"] as Record<string, unknown>)
        : null;
    const dadosNovos =
      det["dados_novos"] && typeof det["dados_novos"] === "object"
        ? (det["dados_novos"] as Record<string, unknown>)
        : null;

    const derived: AuditLogFieldChange[] = [];

    // Caso 1: Temos estado anterior e novo -> compara campo a campo
    if (dadosAnteriores && dadosNovos) {
      const keys = Array.from(
        new Set([...Object.keys(dadosAnteriores), ...Object.keys(dadosNovos)])
      );
      for (const key of keys) {
        const prev = dadosAnteriores[key];
        const next = dadosNovos[key];
        const normPrev = prev === null || prev === undefined ? "" : String(prev);
        const normNext = next === null || next === undefined ? "" : String(next);
        if (normPrev !== normNext) {
          derived.push({
            campo: key,
            rotulo: getAuditFieldLabel(key),
            de: formatAuditValue(prev),
            para: formatAuditValue(next),
          });
        }
      }
      if (derived.length > 0) return derived;
    }

    // Caso 2: Exclusão (apenas dados_anteriores)
    if (dadosAnteriores && !dadosNovos) {
      for (const [key, prev] of Object.entries(dadosAnteriores)) {
        if (prev === null || prev === undefined || prev === "") continue;
        derived.push({
          campo: key,
          rotulo: getAuditFieldLabel(key),
          de: formatAuditValue(prev),
          para: entry.acao === "DELETE" ? "Excluído" : "—",
        });
      }
      if (derived.length > 0) return derived;
    }

    // Caso 3: Inclusão (apenas dados_novos)
    if (!dadosAnteriores && dadosNovos) {
      for (const [key, next] of Object.entries(dadosNovos)) {
        if (next === null || next === undefined || next === "") continue;
        derived.push({
          campo: key,
          rotulo: getAuditFieldLabel(key),
          de: "—",
          para: formatAuditValue(next),
        });
      }
      if (derived.length > 0) return derived;
    }

    // Fallback para registros legados sem array `alteracoes`
    const fallback: AuditLogFieldChange[] = [];
    if (det["antigo_status"] !== undefined || det["novo_status"] !== undefined) {
      fallback.push({
        campo: "status",
        rotulo: "Status",
        de: formatAuditValue(det["antigo_status"]),
        para: formatAuditValue(det["novo_status"]),
      });
    } else if (det["de"] !== undefined || det["para"] !== undefined) {
      fallback.push({
        campo: "status",
        rotulo: "Status",
        de: formatAuditValue(det["de"]),
        para: formatAuditValue(det["para"]),
      });
    }
    if (det["comando"]) {
      fallback.push({
        campo: "comando",
        rotulo: "Comando Executado",
        de: "—",
        para: String(det["comando"]),
      });
    }
    if (det["criados"] !== undefined || det["atualizados"] !== undefined) {
      fallback.push({
        campo: "sincronizacao",
        rotulo: "Resultado da Sincronização",
        de: "—",
        para: `Criados: ${det["criados"] ?? 0} | Atualizados: ${det["atualizados"] ?? 0}`,
      });
    }
    if (det["total_criados"] !== undefined || det["total_atualizados"] !== undefined) {
      fallback.push({
        campo: "sincronizacao",
        rotulo: "Resultado da Sincronização",
        de: "—",
        para: `Criados: ${det["total_criados"] ?? 0} | Atualizados: ${det["total_atualizados"] ?? 0}`,
      });
    }
    return fallback;
  };

  const getRegistroNomeFromLog = (entry: AuditLogEntry): string => {
    const det = entry.detalhes || {};
    if (det.entidade_nome) return String(det.entidade_nome);
    if (det.registro_nome) return String(det.registro_nome);
    if (det.nome) return String(det.nome);
    if (det.username) return `@${det.username}`;
    if (det.email) return String(det.email);
    if (det.cultura) return String(det.cultura);
    if (det.pivo) return String(det.pivo);
    if (det.entidade) return String(det.entidade);
    return entry.entidade_id || "—";
  };

  const getIpFromLog = (entry: AuditLogEntry): string => {
    return String(entry.ip_address || entry.detalhes?.ip || "");
  };

  const getUsuarioLabelFromLog = (entry: AuditLogEntry): { nome: string; email: string } => {
    const det = entry.detalhes || {};
    const nome =
      entry.usuario_nome ||
      det.usuario_nome ||
      entry.usuario_username ||
      det.username_tentativa ||
      det.email ||
      "Sistema / Automático";
    const email =
      entry.usuario_email ||
      det.usuario_email ||
      det.email ||
      (det.username_tentativa ? `@${det.username_tentativa}` : "");
    return { nome: String(nome), email: String(email) };
  };

  const normalizeTabelaKey = (tabela: string): string => {
    const t = (tabela || "").toLowerCase();
    if (t === "planooperacional" || t === "operations_planooperacional" || t === "plano_operacional")
      return "plano_operacional";
    if (t === "janelaoportunidade" || t === "operations_janelaoportunidade" || t === "janela_oportunidade")
      return "janela_oportunidade";
    if (
      t === "fazenda" ||
      t === "fazendas" ||
      t === "sincronizacao_fazendas" ||
      t === "pivots_fazenda"
    )
      return "fazenda";
    if (
      t === "talhao" ||
      t === "talhoes_fisicos" ||
      t === "sincronizacao_talhoes_fisicos" ||
      t === "pivots_talhao"
    )
      return "talhao";
    if (
      t === "pivotalhao" ||
      t === "pivo_talhao" ||
      t === "talhoes" ||
      t === "sincronizacao_talhoes" ||
      t === "pivots_pivotalhao"
    )
      return "pivo_talhao";
    if (t === "pivo" || t === "pivots_pivo" || t === "pivos_pivo") return "pivo";
    if (
      t === "cultura" ||
      t === "culturas" ||
      t === "sincronizacao_culturas" ||
      t === "operations_cultura"
    )
      return "cultura";
    if (
      t === "variedade" ||
      t === "variedades" ||
      t === "sincronizacao_variedades" ||
      t === "operations_variedade"
    )
      return "variedade";
    if (
      t === "safra" ||
      t === "safras" ||
      t === "sincronizacao_safras" ||
      t === "operations_safra"
    )
      return "safra";
    if (t === "ciclo" || t === "ciclos" || t === "operations_ciclo") return "ciclo";
    if (
      t === "parceiro" ||
      t === "parceiros" ||
      t === "sincronizacao_parceiros" ||
      t === "operations_parceiro"
    )
      return "parceiro";
    if (
      t === "grupoproduto" ||
      t === "grupo_produto" ||
      t === "grupos_produto" ||
      t === "sincronizacao_grupos_produto" ||
      t === "operations_grupoproduto"
    )
      return "grupo_produto";
    if (
      t === "produto" ||
      t === "produtos" ||
      t === "sincronizacao_produtos" ||
      t === "operations_produto"
    )
      return "produto";
    if (
      t === "operacao" ||
      t === "operacoes" ||
      t === "sincronizacao_operacoes" ||
      t === "operations_operacao"
    )
      return "operacao";
    if (t === "user" || t === "auth_user" || t === "core_userprofile" || t === "usuario")
      return "usuario";
    if (t === "grupopermissao" || t === "core_grupopermissao" || t === "grupo_permissao")
      return "grupo_permissao";
    if (t === "configuracaointegracaoapi" || t === "core_configuracaointegracaoapi" || t === "integracao_api")
      return "integracao_api";
    return t;
  };

  // Os filtros de Log de Alterações e Log de Acesso são executados diretamente no servidor com paginação real
  const filteredLogsAlteracoes = logsAlteracoes;
  const filteredLogsAcessos = logsAcessos;
  const logAltTotalPages = Math.max(1, Math.ceil(logAltTotal / logAltPageSize));
  const logAccTotalPages = Math.max(1, Math.ceil(logAccTotal / logAccPageSize));

  // Ordenação das tabelas de Configurações (Usuários, Grupos, Logs de Alterações e Logs de Acesso)
  const userSortAccessors = useMemo(
    () => ({
      colaborador: (u: UserData) =>
        `${u.first_name ? `${u.first_name} ${u.last_name || ""}` : u.username} ${u.email || ""}`.trim(),
      grupo: (u: UserData) => u.profile?.grupo?.nome || "Sem Grupo",
      cargo_depto: (u: UserData) =>
        `${u.profile?.cargo || ""} ${u.profile?.departamento || ""}`.trim(),
      fazendas: (u: UserData) => {
        const isGrpAdmin = Boolean(u.is_superuser || u.profile?.grupo?.is_admin_padrao);
        if (isGrpAdmin) return 999999;
        return Number((u.profile as any)?.fazendas_ids?.length || u.profile?.fazendas?.length || 0);
      },
      status: (u: UserData) => (u.is_active && (u.profile?.ativo ?? true) ? "Ativo" : "Bloqueado"),
    }),
    []
  );

  const {
    sortedItems: sortedUsers,
    sortKey: userSortKey,
    sortDir: userSortDir,
    toggleSort: toggleUserSort,
  } = useTableSort(filteredUsers, userSortAccessors);

  const grupoSortAccessors = useMemo(
    () => ({
      cor: (g: GrupoPermissao) => g.cor || (g.is_admin_padrao ? "#10B981" : "#3B82F6"),
      nome: (g: GrupoPermissao) => g.nome || "",
      descricao: (g: GrupoPermissao) => g.descricao || "",
      colaboradores: (g: GrupoPermissao) => Number(g.usuarios_count || 0),
    }),
    []
  );

  const {
    sortedItems: sortedGrupos,
    sortKey: grupoSortKey,
    sortDir: grupoSortDir,
    toggleSort: toggleGrupoSort,
  } = useTableSort(grupos, grupoSortAccessors);

  const logAltSortAccessors = useMemo(
    () => ({
      data_hora: (entry: AuditLogEntry) => entry.criado_em || "",
      usuario: (entry: AuditLogEntry) => {
        const { nome, email } = getUsuarioLabelFromLog(entry);
        return `${nome} ${email}`.trim();
      },
      modulo: (entry: AuditLogEntry) => entry.tabela_display || entry.tabela || "",
      acao: (entry: AuditLogEntry) => entry.acao_display || entry.acao || "",
      registro: (entry: AuditLogEntry) => getRegistroNomeFromLog(entry) || "",
    }),
    []
  );

  const {
    sortedItems: sortedLogsAlteracoes,
    sortKey: logAltSortKey,
    sortDir: logAltSortDir,
    toggleSort: toggleLogAltSort,
  } = useTableSort(filteredLogsAlteracoes, logAltSortAccessors);

  const logAccSortAccessors = useMemo(
    () => ({
      data_hora: (entry: AuditLogEntry) => entry.criado_em || "",
      colaborador: (entry: AuditLogEntry) => {
        const { nome, email } = getUsuarioLabelFromLog(entry);
        return `${nome} ${email}`.trim();
      },
      evento: (entry: AuditLogEntry) => entry.acao_display || entry.acao || "",
      metodo: (entry: AuditLogEntry) => {
        const det = entry.detalhes || {};
        const isLogout = entry.acao === "LOGOUT";
        const isAzure = entry.acao === "LOGIN_AZURE_365";
        return String(
          det.metodo ||
            (isAzure
              ? "Microsoft 365 (SSO)"
              : isLogout
                ? "Encerramento de Sessão"
                : "Credenciais Locais")
        );
      },
      ip: (entry: AuditLogEntry) => getIpFromLog(entry) || "",
      dispositivo: (entry: AuditLogEntry) =>
        String(entry.detalhes?.dispositivo || entry.detalhes?.user_agent || ""),
      status_obs: (entry: AuditLogEntry) =>
        String(entry.detalhes?.motivo || entry.detalhes?.status_acesso || "SUCESSO"),
    }),
    []
  );

  const {
    sortedItems: sortedLogsAcessos,
    sortKey: logAccSortKey,
    sortDir: logAccSortDir,
    toggleSort: toggleLogAccSort,
  } = useTableSort(filteredLogsAcessos, logAccSortAccessors);

  const handleExportLogsAlteracoesCsv = async () => {
    if (logAltTotal === 0) {
      toast.warning("Não há registros de alterações para exportar com os filtros atuais.");
      return;
    }
    setIsExportingLogAlt(true);
    try {
      const res = await api.getAuditLogsPaginated({
        categoria: "ALTERACAO",
        tabela: logAltTabela !== "TODAS" ? logAltTabela : undefined,
        acao: logAltAcao !== "TODAS" ? logAltAcao : undefined,
        usuario: logAltUsuario !== "TODOS" ? logAltUsuario : undefined,
        data_inicio: logAltDataInicio || undefined,
        data_fim: logAltDataFim || undefined,
        search: logAltSearch.trim() || undefined,
        page: 1,
        page_size: 10000,
      });
      const exportList = res.results || [];
      if (exportList.length === 0) {
        toast.warning("Não há registros de alterações para exportar com os filtros atuais.");
        return;
      }
      const headers = [
        "Data/Hora",
        "Usuario",
        "E-mail",
        "Modulo",
        "Acao",
        "Registro",
        "O que foi alterado (De -> Para)",
        "Justificativa",
        "Endereco IP",
        "Navegador / Dispositivo",
      ];
      const rows = exportList.map((entry) => {
        const { nome, email } = getUsuarioLabelFromLog(entry);
        const regNome = getRegistroNomeFromLog(entry);
        const altList = extractAlteracoesFromLog(entry);
        const diffStr =
          altList.length > 0
            ? altList.map((a) => `${a.rotulo}: "${a.de}" -> "${a.para}"`).join(" | ")
            : String(entry.detalhes?.resumo || "—");
        return [
          formatDateTimeLog(entry.criado_em),
          nome,
          email,
          entry.tabela_display || entry.tabela,
          entry.acao_display || entry.acao,
          regNome,
          diffStr,
          String(entry.detalhes?.justificativa_alteracao || "—"),
          getIpFromLog(entry) || "—",
          String(entry.detalhes?.dispositivo || "—"),
        ];
      });
      const csvContent =
        "\uFEFF" +
        [headers, ...rows]
          .map((r) => r.map((v) => `"${String(v ?? "").replace(/"/g, '""')}"`).join(";"))
          .join("\n");
      const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `log_alteracoes_cockpit_${new Date().toISOString().slice(0, 10)}.csv`;
      link.click();
      URL.revokeObjectURL(url);
      toast.success(`${exportList.length.toLocaleString("pt-BR")} registro(s) exportado(s) em CSV.`);
    } catch {
      toast.error("Não foi possível exportar o log de alterações.");
    } finally {
      setIsExportingLogAlt(false);
    }
  };

  const handleExportLogsAcessosCsv = async () => {
    if (logAccTotal === 0) {
      toast.warning("Não há registros de acesso para exportar com os filtros atuais.");
      return;
    }
    setIsExportingLogAcc(true);
    try {
      const res = await api.getAuditLogsPaginated({
        categoria: "ACESSO",
        acao: logAccAcao !== "TODAS" ? logAccAcao : undefined,
        usuario: logAccUsuario !== "TODOS" ? logAccUsuario : undefined,
        data_inicio: logAccDataInicio || undefined,
        data_fim: logAccDataFim || undefined,
        search: logAccSearch.trim() || undefined,
        page: 1,
        page_size: 10000,
      });
      const exportList = res.results || [];
      if (exportList.length === 0) {
        toast.warning("Não há registros de acesso para exportar com os filtros atuais.");
        return;
      }
      const headers = [
        "Data/Hora",
        "Colaborador",
        "E-mail",
        "Evento de Acesso",
        "Metodo de Autenticacao",
        "Endereco IP",
        "Navegador / Dispositivo",
        "Status / Motivo",
      ];
      const rows = exportList.map((entry) => {
        const { nome, email } = getUsuarioLabelFromLog(entry);
        const det = entry.detalhes || {};
        return [
          formatDateTimeLog(entry.criado_em),
          nome,
          email,
          entry.acao_display || entry.acao,
          String(det.metodo || (entry.acao === "LOGIN_AZURE_365" ? "Microsoft 365 (SSO)" : "Credenciais Locais")),
          getIpFromLog(entry) || "—",
          String(det.dispositivo || det.user_agent || "—"),
          String(det.motivo || det.status_acesso || "SUCESSO"),
        ];
      });
      const csvContent =
        "\uFEFF" +
        [headers, ...rows]
          .map((r) => r.map((v) => `"${String(v ?? "").replace(/"/g, '""')}"`).join(";"))
          .join("\n");
      const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `log_acessos_cockpit_${new Date().toISOString().slice(0, 10)}.csv`;
      link.click();
      URL.revokeObjectURL(url);
      toast.success(`${exportList.length.toLocaleString("pt-BR")} evento(s) exportado(s) em CSV.`);
    } catch {
      toast.error("Não foi possível exportar o log de acessos.");
    } finally {
      setIsExportingLogAcc(false);
    }
  };

  return (
    <div className="flex-1 min-w-0 w-full space-y-6 p-4 sm:p-6 lg:p-8 2xl:px-10">
      {/* Header */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
            Administração
          </h1>
          <p className="text-sm text-muted-foreground">
            Acesso corporativo Microsoft 365, matriz de permissões por tela e amarra de payloads de integração externa.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={loadData}
            disabled={isLoading}
            className="cursor-pointer gap-1.5"
          >
            <RefreshCw className={`size-3.5 ${isLoading ? "animate-spin" : ""}`} />
            Atualizar
          </Button>
          {isAdmin && activeTab === "usuarios" && (
            <Button
              size="sm"
              onClick={handleOpenCreateUser}
              className="cursor-pointer gap-1.5 font-semibold shadow-sm"
            >
              <UserPlus className="size-4" />
              Novo Usuário
            </Button>
          )}
          {isAdmin && activeTab === "grupos" && (
            <Button
              size="sm"
              onClick={handleOpenCreateGrupo}
              className="cursor-pointer gap-1.5 font-semibold shadow-sm"
            >
              <Shield className="size-4" />
              Novo Grupo de Permissões
            </Button>
          )}
        </div>
      </div>

      {/* Alertas */}
      {successMessage && (
        <Alert className="border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400">
          <CheckCircle2 className="size-4" />
          <AlertDescription className="text-xs font-medium">
            {successMessage}
          </AlertDescription>
        </Alert>
      )}

      {error && (
        <Alert variant="destructive" className="border-destructive/30 bg-destructive/10 text-destructive">
          <AlertTriangle className="size-4" />
          <AlertDescription className="text-xs font-medium">
            {error}
          </AlertDescription>
        </Alert>
      )}

      {/* Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-6">
        <TabsList className="bg-muted/70 p-1 flex-wrap h-auto">
          <TabsTrigger value="usuarios" className="gap-2 cursor-pointer text-xs sm:text-sm">
            <Users className="size-4" />
            Usuários
          </TabsTrigger>
          <TabsTrigger value="grupos" className="gap-2 cursor-pointer text-xs sm:text-sm">
            <Shield className="size-4" />
            Grupos de Permissões
          </TabsTrigger>
          <TabsTrigger value="parametros" className="gap-2 cursor-pointer text-xs sm:text-sm">
            <SlidersHorizontal className="size-4" />
            Parâmetros do Sistema
          </TabsTrigger>
          <TabsTrigger value="integracoes" className="gap-2 cursor-pointer text-xs sm:text-sm">
            <Webhook className="size-4" />
            Integrações & API (Payload)
          </TabsTrigger>
          <TabsTrigger value="logs_alteracoes" className="gap-2 cursor-pointer text-xs sm:text-sm">
            <FileDiff className="size-4" />
            Log de Alterações
          </TabsTrigger>
          <TabsTrigger value="logs_acessos" className="gap-2 cursor-pointer text-xs sm:text-sm">
            <History className="size-4" />
            Log de Acesso
          </TabsTrigger>
        </TabsList>

        {/* TAB 1: Gestão de Usuários */}
        <TabsContent value="usuarios" className="space-y-6">
          {!isAdmin ? (
            <Card className="border-amber-500/30 bg-amber-500/5">
              <CardHeader>
                <div className="flex items-center gap-3">
                  <Shield className="size-6 text-amber-500" />
                  <div>
                    <CardTitle className="text-base text-foreground">
                      Acesso Restrito a Administradores
                    </CardTitle>
                    <CardDescription className="text-xs text-muted-foreground">
                      Seu usuário atual pertence ao grupo{" "}
                      <strong className="text-foreground">
                        {currentUser?.profile?.grupo?.nome || "Sem Grupo"}
                      </strong>.
                    </CardDescription>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="text-xs text-muted-foreground leading-relaxed">
                Apenas Administradores do Sistema têm privilégios para pré-cadastrar colaboradores do Microsoft 365,
                atribuir grupos de permissões ou alterar o status de acesso.
              </CardContent>
            </Card>
          ) : (
            <>
              {/* Filtros e Busca */}
              <div className="grid gap-4 sm:grid-cols-12">
                <div className="relative sm:col-span-7">
                  <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    type="text"
                    placeholder="Buscar por nome, e-mail corporativo ou cargo..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="pl-9 h-10 text-sm bg-background"
                  />
                </div>
                <div className="sm:col-span-5 flex gap-2">
                  <select
                    value={grupoFilter}
                    onChange={(e) => setGrupoFilter(e.target.value)}
                    className="h-10 w-full rounded-md border border-input bg-background px-3 py-1 text-xs sm:text-sm shadow-sm focus:outline-none focus:ring-1 focus:ring-primary cursor-pointer"
                  >
                    <option value="TODOS">Todos os Grupos de Permissão</option>
                    {grupos.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.nome}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Tabela de Usuários */}
              <Card className="border-border">
                <CardHeader className="pb-3 border-b border-border/50">
                  <div className="flex items-center justify-between">
                    <div>
                      <CardTitle className="text-base">Colaboradores Cadastrados</CardTitle>
                      <CardDescription className="text-xs">
                        {filteredUsers.length} colaborador(es) autorizado(s) no sistema.
                      </CardDescription>
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="p-0">
                  {isLoading ? (
                    <div className="flex items-center justify-center py-12 text-muted-foreground gap-2">
                      <Loader2 className="size-5 animate-spin text-primary" />
                      <span className="text-sm">Carregando usuários...</span>
                    </div>
                  ) : filteredUsers.length === 0 ? (
                    <div className="py-12 text-center text-muted-foreground text-sm">
                      Nenhum usuário encontrado com os filtros selecionados.
                    </div>
                  ) : (
                    <div className="overflow-x-auto w-full">
                      <table className="w-full text-left text-xs min-w-[760px]">
                        <thead className="bg-muted/40 text-[11px] font-semibold uppercase text-muted-foreground border-b border-border">
                          <tr>
                            <SortableTh columnKey="colaborador" sortKey={userSortKey} sortDir={userSortDir} onSort={toggleUserSort} className="py-3 px-4">
                              Colaborador / E-mail
                            </SortableTh>
                            <SortableTh columnKey="grupo" sortKey={userSortKey} sortDir={userSortDir} onSort={toggleUserSort} className="py-3 px-4">
                              Grupo de Permissões
                            </SortableTh>
                            <SortableTh columnKey="cargo_depto" sortKey={userSortKey} sortDir={userSortDir} onSort={toggleUserSort} className="py-3 px-4">
                              Cargo / Depto
                            </SortableTh>
                            <SortableTh columnKey="fazendas" sortKey={userSortKey} sortDir={userSortDir} onSort={toggleUserSort} className="py-3 px-4">
                              Fazendas
                            </SortableTh>
                            <SortableTh columnKey="status" sortKey={userSortKey} sortDir={userSortDir} onSort={toggleUserSort} align="center" className="py-3 px-4 text-center">
                              Status
                            </SortableTh>
                            <th className="py-3 px-4 text-right">Ações</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border">
                          {sortedUsers.map((u) => {
                            const grupoName = u.profile?.grupo?.nome || "Sem Grupo";
                            const matchedGrupo = u.profile?.grupo?.id
                              ? grupos.find((g) => g.id === u.profile?.grupo?.id)
                              : null;
                            const isUserGroupAdmin = Boolean(
                              u.is_superuser ||
                              u.profile?.grupo?.is_admin_padrao
                            );
                            const grupoColor =
                              u.profile?.grupo?.cor ||
                              matchedGrupo?.cor ||
                              (isUserGroupAdmin ? "#10B981" : "#3B82F6");
                            const isUserActive = u.is_active && (u.profile?.ativo ?? true);
                            const isSelf = u.id === currentUser?.id;

                            return (
                              <tr key={u.id} className="hover:bg-muted/30 transition-colors">
                                <td className="py-3 px-4">
                                  <div className="font-semibold text-foreground">
                                    {u.first_name ? `${u.first_name} ${u.last_name || ""}` : u.username}
                                  </div>
                                  <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground font-mono">
                                    <span className="microsoft-mark grid size-2.5 grid-cols-2 gap-0.5 shrink-0" aria-hidden="true">
                                      <span className="bg-[#f25022]" />
                                      <span className="bg-[#7fba00]" />
                                      <span className="bg-[#00a4ef]" />
                                      <span className="bg-[#ffb900]" />
                                    </span>
                                    <span>{u.email || "—"}</span>
                                  </div>
                                </td>
                                <td className="py-3 px-4">
                                  <Badge
                                    variant="outline"
                                    className="text-[10px] font-bold"
                                    style={{
                                      backgroundColor: `${grupoColor}1A`,
                                      borderColor: `${grupoColor}66`,
                                      color: grupoColor,
                                    }}
                                  >
                                    <Shield className="mr-1 size-2.5 inline" />
                                    {grupoName}
                                  </Badge>
                                </td>
                                <td className="py-3 px-4">
                                  <div className="text-foreground">{u.profile?.cargo || "—"}</div>
                                  <div className="text-[10px] text-muted-foreground">{u.profile?.departamento || "—"}</div>
                                </td>
                                <td className="py-3 px-4 text-muted-foreground">
                                  {isUserGroupAdmin ? (
                                    <span className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                                      Todas as Fazendas
                                    </span>
                                  ) : ((u.profile as any)?.fazendas_ids?.length || u.profile?.fazendas?.length) ? (
                                    <span>
                                      {((u.profile as any)?.fazendas_ids?.length || u.profile?.fazendas?.length)} fazenda(s)
                                    </span>
                                  ) : (
                                    <span className="text-muted-foreground/60">Nenhuma atribuída</span>
                                  )}
                                </td>
                                <td className="py-3 px-4 text-center">
                                  <Badge
                                    variant="outline"
                                    className={
                                      isUserActive
                                        ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-600"
                                        : "border-destructive/30 bg-destructive/10 text-destructive"
                                    }
                                  >
                                    {isUserActive ? "Ativo" : "Bloqueado"}
                                  </Badge>
                                </td>
                                <td className="py-3 px-4 text-right">
                                  <div className="flex items-center justify-end gap-1.5">
                                    <Button
                                      variant="ghost"
                                      size="sm"
                                      onClick={() => handleOpenEditUser(u)}
                                      className="h-8 px-2 text-xs cursor-pointer gap-1"
                                      title="Editar Usuário"
                                    >
                                      <Edit2 className="size-3.5" />
                                      <span className="hidden sm:inline">Editar</span>
                                    </Button>
                                    <Button
                                      variant="ghost"
                                      size="sm"
                                      disabled={isSelf}
                                      onClick={() => handleToggleUserActive(u)}
                                      className={`h-8 px-2 text-xs cursor-pointer gap-1 ${isUserActive
                                          ? "text-destructive hover:bg-destructive/10"
                                          : "text-emerald-600 hover:bg-emerald-50"
                                        }`}
                                      title={isUserActive ? "Desativar Conta" : "Ativar Conta"}
                                    >
                                      {isUserActive ? <PowerOff className="size-3.5" /> : <Power className="size-3.5" />}
                                      <span className="hidden sm:inline">{isUserActive ? "Desativar" : "Ativar"}</span>
                                    </Button>
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </CardContent>
              </Card>
            </>
          )}
        </TabsContent>

        {/* TAB 2: Grupos de Permissões */}
        <TabsContent value="grupos" className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-foreground">
                Grupos de Permissões
              </h2>
              <p className="text-xs text-muted-foreground">
                Gerencie os grupos de acesso. Para visualizar ou configurar as permissões por tela, clique em Acessar no registro desejado.
              </p>
            </div>
            {isAdmin && (
              <Button
                size="sm"
                onClick={handleOpenCreateGrupo}
                className="cursor-pointer gap-1.5 font-semibold shadow-xs shrink-0"
              >
                <Plus className="size-4" />
                Novo Grupo de Permissões
              </Button>
            )}
          </div>

          <Card className="border border-border/80 shadow-xs overflow-hidden">
            <CardContent className="p-0">
              <div className="overflow-x-auto w-full">
                <table className="w-full text-xs text-left min-w-[680px]">
                  <thead className="bg-muted/60 border-b border-border/80 text-[11px] font-bold text-muted-foreground uppercase tracking-wider">
                    <tr>
                      <SortableTh columnKey="cor" sortKey={grupoSortKey} sortDir={grupoSortDir} onSort={toggleGrupoSort} align="center" className="py-3 px-4 w-32 text-center">
                        Cor
                      </SortableTh>
                      <SortableTh columnKey="nome" sortKey={grupoSortKey} sortDir={grupoSortDir} onSort={toggleGrupoSort} className="py-3 px-4 w-72">
                        Nome do Grupo
                      </SortableTh>
                      <SortableTh columnKey="descricao" sortKey={grupoSortKey} sortDir={grupoSortDir} onSort={toggleGrupoSort} className="py-3 px-4">
                        Descrição
                      </SortableTh>
                      <SortableTh columnKey="colaboradores" sortKey={grupoSortKey} sortDir={grupoSortDir} onSort={toggleGrupoSort} align="center" className="py-3 px-4 w-44 text-center">
                        Colaboradores
                      </SortableTh>
                      <th className="py-3 px-4 w-48 text-right">Ações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60">
                    {sortedGrupos.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-12 text-center text-muted-foreground">
                          Nenhum grupo de permissões cadastrado.
                        </td>
                      </tr>
                    ) : (
                      sortedGrupos.map((g) => {
                        const gColor = g.cor || (g.is_admin_padrao ? "#10B981" : "#3B82F6");
                        return (
                        <tr
                          key={g.id}
                          className="hover:bg-muted/30 transition-colors"
                        >
                          <td className="py-3 px-4 text-center">
                            <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md border border-border/70 bg-background shadow-2xs">
                              <span
                                className="size-3.5 rounded-full border border-black/20 shrink-0"
                                style={{ backgroundColor: gColor }}
                              />
                              <span className="font-mono text-[11px] font-semibold text-foreground uppercase">
                                {gColor}
                              </span>
                            </div>
                          </td>
                          <td className="py-3 px-4">
                            <div className="flex items-center gap-2">
                              <Badge
                                variant="outline"
                                className="text-xs font-bold px-2.5 py-0.5"
                                style={{
                                  backgroundColor: `${gColor}1A`,
                                  borderColor: `${gColor}66`,
                                  color: gColor,
                                }}
                              >
                                <Shield className="mr-1 size-3 inline" />
                                {g.nome}
                              </Badge>
                            </div>
                          </td>
                          <td className="py-3 px-4 text-muted-foreground">
                            {g.descricao || "—"}
                          </td>
                          <td className="py-3 px-4 text-center">
                            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-muted/50 border border-border/60 text-muted-foreground font-medium text-xs">
                              <Users className="size-3.5 text-primary" />
                              <span>{g.usuarios_count || 0} colaborador(es)</span>
                            </div>
                          </td>
                          <td className="py-3 px-4 text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => handleOpenEditGrupo(g)}
                                className="h-8 text-xs cursor-pointer gap-1.5 font-semibold border-border hover:bg-muted"
                                title="Acessar e configurar permissões do grupo"
                              >
                                <Edit2 className="size-3.5" />
                                <span>Acessar / Configurar</span>
                              </Button>
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => handleCloneGrupo(g)}
                                className="size-8 p-0 cursor-pointer text-muted-foreground hover:text-foreground"
                                title="Clonar Grupo"
                              >
                                <Copy className="size-3.5" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => handleDeleteGrupo(g)}
                                className="size-8 p-0 cursor-pointer text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                                title="Excluir Grupo"
                              >
                                <Trash2 className="size-3.5" />
                              </Button>
                            </div>
                          </td>
                        </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB: Parâmetros do Sistema */}
        <TabsContent value="parametros" className="space-y-4">
          <Card className="border border-border/80 shadow-xs overflow-hidden">
            <CardHeader className="py-4 px-5 border-b border-border/60 bg-muted/20 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <CardTitle className="text-base font-bold text-foreground flex items-center gap-2">
                  <SlidersHorizontal className="size-4 text-primary" />
                  Parâmetros do Sistema
                </CardTitle>
                <CardDescription className="text-xs">
                  Diretrizes e limites operacionais que controlam as regras do cockpit.
                </CardDescription>
              </div>
              {isAdmin && (
                <Button
                  size="sm"
                  onClick={handleSalvarParametros}
                  disabled={isSavingParametro}
                  className="cursor-pointer gap-1.5 font-semibold text-xs shadow-xs shrink-0"
                >
                  {isSavingParametro ? (
                    <Loader2 className="size-3.5 animate-spin" />
                  ) : (
                    <Save className="size-3.5" />
                  )}
                  Salvar Alterações
                </Button>
              )}
            </CardHeader>
            <CardContent className="p-0">
              <div className="overflow-x-auto w-full">
                <table className="w-full text-left text-xs min-w-[680px]">
                  <thead className="bg-muted/40 text-[11px] font-semibold uppercase text-muted-foreground border-b border-border">
                    <tr>
                      <th className="py-3 px-5 w-64">Parâmetro</th>
                      <th className="py-3 px-5">O que ele impacta</th>
                      <th className="py-3 px-5 w-44 text-right">Valor Configurado</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60">
                    <tr className="hover:bg-muted/20 transition-colors">
                      <td className="py-4 px-5 align-middle">
                        <div className="font-semibold text-foreground text-sm">
                          Dias de Sobreposição
                        </div>
                        <span className="text-[11px] text-muted-foreground">
                          Planejamento Agrícola
                        </span>
                      </td>
                      <td className="py-4 px-5 align-middle text-muted-foreground leading-relaxed text-xs">
                        Define a quantidade máxima de dias em que você permite cadastrar uma cultura sobreposta a outra no mesmo pivô. Permite que a data inicial da próxima cultura seja até essa quantidade de dias antes de colher a cultura atual sem acusar conflito no cronograma Gantt nem bloquear o cadastro.
                      </td>
                      <td className="py-4 px-5 align-middle text-right">
                        <div className="inline-flex items-center justify-end gap-2">
                          <Input
                            id="dias_sobreposicao"
                            type="number"
                            min={0}
                            max={90}
                            step={1}
                            value={diasSobreposicaoVal}
                            onChange={(e) => setDiasSobreposicaoVal(Math.max(0, parseInt(e.target.value) || 0))}
                            disabled={!isAdmin}
                            className="w-24 text-center font-bold text-sm h-9 bg-background"
                          />
                          <span className="text-xs text-muted-foreground font-medium">dias</span>
                        </div>
                      </td>
                    </tr>
                    <tr className="hover:bg-muted/20 transition-colors">
                      <td className="py-4 px-5 align-middle">
                        <div className="font-semibold text-foreground text-sm">
                          Dias Padrão para Previsão de Colheita
                        </div>
                        <span className="text-[11px] text-muted-foreground">
                          Planejamento Agrícola
                        </span>
                      </td>
                      <td className="py-4 px-5 align-middle text-muted-foreground leading-relaxed text-xs">
                        Define a quantidade padrão de dias que o sistema sugere entre a Data de Plantio e a Previsão de Colheita no momento do planejamento, caso nem a Variedade e nem a Cultura selecionadas possuam dias de ciclo configurados em seus cadastros (ordem de busca: <strong>Cadastro de Variedade → Cadastro de Cultura → Parâmetro do Sistema</strong>).
                      </td>
                      <td className="py-4 px-5 align-middle text-right">
                        <div className="inline-flex items-center justify-end gap-2">
                          <Input
                            id="dias_ciclo_colheita_padrao"
                            type="number"
                            min={1}
                            max={1000}
                            step={1}
                            value={diasCicloColheitaPadraoVal}
                            onChange={(e) => setDiasCicloColheitaPadraoVal(Math.max(1, parseInt(e.target.value) || 1))}
                            disabled={!isAdmin}
                            className="w-24 text-center font-bold text-sm h-9 bg-background"
                          />
                          <span className="text-xs text-muted-foreground font-medium">dias</span>
                        </div>
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 4: Integrações via API Configurável & Amarra de Payload */}
        <TabsContent value="integracoes" className="space-y-4">
          {/* Barra superior de seleção de cadastro */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card p-3 shadow-2xs">
            <div className="flex flex-wrap items-center gap-1.5">
              {integracoes.map((item) => {
                const isSelected = item.entidade === selectedEntidade;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelectEntidadeIntegracao(item.entidade)}
                    className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer ${isSelected
                        ? "bg-primary text-primary-foreground shadow-xs"
                        : "text-muted-foreground hover:text-foreground hover:bg-muted"
                      }`}
                  >
                    {item.entidade_display}
                  </button>
                );
              })}
            </div>

            {editIntegracao && (
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleTestarConexaoApi}
                  disabled={isTestingApi || !editIntegracao.url_endpoint?.trim()}
                  className="h-8 text-xs cursor-pointer gap-1.5 font-semibold border-primary/30 text-primary hover:bg-primary/10 shadow-xs"
                >
                  {isTestingApi ? (
                    <Loader2 className="size-3.5 animate-spin" />
                  ) : (
                    <Play className="size-3.5 fill-current" />
                  )}
                  Testar API
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={handleRestoreDefaultIntegracao}
                  disabled={isSavingIntegracao}
                  className="h-8 text-xs text-muted-foreground hover:text-foreground cursor-pointer gap-1.5"
                >
                  <RotateCcw className="size-3.5" />
                  Restaurar Padrão
                </Button>
                <Button
                  type="button"
                  size="sm"
                  onClick={handleSaveIntegracao}
                  disabled={isSavingIntegracao}
                  className="h-8 text-xs cursor-pointer gap-1.5 font-semibold"
                >
                  {isSavingIntegracao ? (
                    <Loader2 className="size-3.5 animate-spin" />
                  ) : (
                    <Save className="size-3.5" />
                  )}
                  Salvar Integração
                </Button>
              </div>
            )}
          </div>

          {editIntegracao ? (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
              {/* Coluna Principal: URL + De/Para */}
              <Card className="lg:col-span-8 border-border shadow-2xs">
                <CardContent className="p-5 space-y-6">
                  {/* 1. Conexão da API */}
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
                        <Globe className="size-4 text-primary" />
                        Endpoint da API — {editIntegracao.entidade_display}
                      </h3>
                      <span className="text-[11px] text-muted-foreground">
                        Opcional se os dados forem enviados diretamente para a rota do sistema
                      </span>
                    </div>

                    {/* Linha 1: Método + URL Completa (Espaçosa e sem corte) */}
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                      <div className="sm:col-span-2">
                        <Label className="text-[11px] font-medium text-muted-foreground mb-1 block">Método</Label>
                        <select
                          value={editIntegracao.metodo_http}
                          onChange={(e) =>
                            setEditIntegracao({
                              ...editIntegracao,
                              metodo_http: e.target.value as "GET" | "POST",
                            })
                          }
                          className="h-9 w-full rounded-md border border-input bg-background px-2.5 text-xs font-semibold cursor-pointer focus:outline-none focus:ring-1 focus:ring-ring"
                        >
                          <option value="GET">GET</option>
                          <option value="POST">POST</option>
                        </select>
                      </div>

                      <div className="sm:col-span-10">
                        <Label className="text-[11px] font-medium text-muted-foreground mb-1 block">
                          URL da API Externa
                        </Label>
                        <Input
                          value={editIntegracao.url_endpoint}
                          onChange={(e) =>
                            setEditIntegracao({ ...editIntegracao, url_endpoint: e.target.value })
                          }
                          title={editIntegracao.url_endpoint}
                          placeholder={`https://api.empresa.com.br/${editIntegracao.entidade}`}
                          className="h-9 text-xs font-mono w-full"
                        />
                      </div>
                    </div>

                    {/* Cabeçalhos HTTP da Requisição (Múltiplos Headers Dinâmicos) */}
                    <div className="space-y-2 pt-2 border-t border-border/40">
                      <div className="flex items-center justify-between">
                        <div>
                          <Label className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                            <KeyRound className="size-3.5 text-primary" />
                            Cabeçalhos HTTP da Requisição (Headers)
                          </Label>
                          <span className="text-[11px] text-muted-foreground">
                            Configure quantos parâmetros de cabeçalho forem necessários (ex: client_id, client_secret, Authorization, etc.)
                          </span>
                        </div>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={handleAddHeader}
                          className="h-7 text-xs px-2.5 gap-1 cursor-pointer font-medium border-dashed text-primary hover:bg-primary/10"
                        >
                          <PlusCircle className="size-3.5" />
                          Adicionar Header
                        </Button>
                      </div>

                      {(!editIntegracao.headers_requisicao || editIntegracao.headers_requisicao.length === 0) ? (
                        <div className="rounded-md border border-dashed border-border/70 p-3 text-center text-xs text-muted-foreground">
                          Nenhum cabeçalho configurado. Clique em <strong className="text-foreground">"Adicionar Header"</strong> para incluir parâmetros como <code>client_id</code>.
                        </div>
                      ) : (
                        <div className="space-y-2">
                          <div className="grid grid-cols-12 gap-2 text-[11px] font-semibold text-muted-foreground px-1">
                            <div className="col-span-5 sm:col-span-4">Nome do Header (Chave)</div>
                            <div className="col-span-6 sm:col-span-7">Valor do Parâmetro</div>
                            <div className="col-span-1 text-center"></div>
                          </div>

                          {editIntegracao.headers_requisicao.map((hdr, idx) => (
                            <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                              <div className="col-span-5 sm:col-span-4">
                                <Input
                                  value={hdr.chave}
                                  onChange={(e) => handleUpdateHeader(idx, "chave", e.target.value)}
                                  placeholder="ex: client_id"
                                  className="h-8.5 text-xs font-mono"
                                />
                              </div>
                              <div className="col-span-6 sm:col-span-7 relative">
                                <Input
                                  type={showHeaders[idx] ? "text" : "password"}
                                  value={hdr.valor}
                                  onChange={(e) => handleUpdateHeader(idx, "valor", e.target.value)}
                                  placeholder="Valor do header..."
                                  className="h-8.5 text-xs font-mono pr-8"
                                />
                                <button
                                  type="button"
                                  onClick={() =>
                                    setShowHeaders((prev) => ({ ...prev, [idx]: !prev[idx] }))
                                  }
                                  className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer p-0.5"
                                  title={showHeaders[idx] ? "Ocultar" : "Exibir"}
                                >
                                  {showHeaders[idx] ? (
                                    <EyeOff className="size-3.5" />
                                  ) : (
                                    <Eye className="size-3.5" />
                                  )}
                                </button>
                              </div>
                              <div className="col-span-1 flex justify-center">
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => handleRemoveHeader(idx)}
                                  className="h-8 w-8 p-0 text-muted-foreground hover:text-destructive cursor-pointer"
                                  title="Remover este header"
                                >
                                  <Trash2 className="size-3.5" />
                                </Button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Parâmetros Query da Requisição (URL Query String para GET) */}
                    <div className="space-y-2.5 pt-3 border-t border-border/40">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <div>
                          <Label className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                            <SlidersHorizontal className="size-3.5 text-primary" />
                            Parâmetros de Consulta na URL (Query Params — GET)
                          </Label>
                          <span className="text-[11px] text-muted-foreground">
                            Enviados na URL (ex.: <code>?safra=2526&amp;filial=010101</code>). Defina um <strong>Valor Fixo</strong> ou escolha <strong>Solicitar na sincronização</strong> para o usuário informar antes de consultar a API.
                          </span>
                        </div>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={handleAddQueryParam}
                          className="h-7 text-xs px-2.5 gap-1 cursor-pointer font-medium border-dashed text-primary hover:bg-primary/10"
                        >
                          <PlusCircle className="size-3.5" />
                          Adicionar Parâmetro Query
                        </Button>
                      </div>

                      {(!editIntegracao.parametros_query || editIntegracao.parametros_query.length === 0) ? (
                        <div className="rounded-md border border-dashed border-border/70 p-3 text-center text-xs text-muted-foreground">
                          Nenhum parâmetro Query configurado. Clique em <strong className="text-foreground">"Adicionar Parâmetro Query"</strong> para enviar filtros na URL da requisição GET.
                        </div>
                      ) : (
                        <div className="space-y-2">
                          {editIntegracao.parametros_query.map((qp, idx) => {
                            const isSolicitar = qp.tipo_valor === "SOLICITAR";
                            return (
                              <div
                                key={idx}
                                className={`rounded-lg border p-2.5 space-y-2 ${
                                  isSolicitar
                                    ? "border-primary/35 bg-primary/[0.03]"
                                    : "border-border/80 bg-muted/15"
                                }`}
                              >
                                <div className="grid grid-cols-12 gap-2 items-center">
                                  <div className="col-span-5 sm:col-span-3 space-y-0.5">
                                    <span className="text-[10px] font-semibold text-muted-foreground block">
                                      Parâmetro (Chave)
                                    </span>
                                    <Input
                                      value={qp.chave}
                                      onChange={(e) =>
                                        handleUpdateQueryParam(idx, { chave: e.target.value })
                                      }
                                      placeholder="ex: safra"
                                      className="h-8 text-xs font-mono"
                                    />
                                  </div>

                                  <div className="col-span-6 sm:col-span-3 space-y-0.5">
                                    <span className="text-[10px] font-semibold text-muted-foreground block">
                                      Origem do Valor
                                    </span>
                                    <select
                                      value={qp.tipo_valor || "FIXO"}
                                      onChange={(e) => {
                                        const nextTipo = e.target.value as QueryParamTipoValor;
                                        handleUpdateQueryParam(idx, {
                                          tipo_valor: nextTipo,
                                          obrigatorio:
                                            nextTipo === "SOLICITAR"
                                              ? Boolean(qp.obrigatorio)
                                              : false,
                                        });
                                      }}
                                      className="h-8 w-full rounded-md border border-input bg-background px-2 text-xs font-medium text-foreground"
                                    >
                                      <option value="FIXO">Valor Fixo</option>
                                      <option value="SOLICITAR">Solicitar na sincronização</option>
                                    </select>
                                  </div>

                                  {!isSolicitar ? (
                                    <div className="col-span-11 sm:col-span-5 space-y-0.5">
                                      <span className="text-[10px] font-semibold text-muted-foreground block">
                                        Valor Fixo
                                      </span>
                                      <Input
                                        value={qp.valor}
                                        onChange={(e) =>
                                          handleUpdateQueryParam(idx, { valor: e.target.value })
                                        }
                                        placeholder="ex: 25/26"
                                        className="h-8 text-xs font-mono"
                                      />
                                    </div>
                                  ) : (
                                    <div className="col-span-11 sm:col-span-5 space-y-0.5">
                                      <span className="text-[10px] font-semibold text-muted-foreground block">
                                        Rótulo exibido na sincronização
                                      </span>
                                      <Input
                                        value={qp.rotulo || ""}
                                        onChange={(e) =>
                                          handleUpdateQueryParam(idx, { rotulo: e.target.value })
                                        }
                                        placeholder="ex: Safra ou Data Inicial"
                                        className="h-8 text-xs"
                                      />
                                    </div>
                                  )}

                                  <div className="col-span-1 flex justify-center pt-4">
                                    <Button
                                      type="button"
                                      variant="ghost"
                                      size="sm"
                                      onClick={() => handleRemoveQueryParam(idx)}
                                      className="h-8 w-8 p-0 text-muted-foreground hover:text-destructive cursor-pointer"
                                      title="Remover parâmetro Query"
                                    >
                                      <Trash2 className="size-3.5" />
                                    </Button>
                                  </div>
                                </div>

                                {isSolicitar && (
                                  <div className="grid grid-cols-12 gap-2 items-center pt-1.5 border-t border-border/50">
                                    <div className="col-span-5 sm:col-span-3 space-y-0.5">
                                      <span className="text-[10px] font-semibold text-muted-foreground block">
                                        Tipo de Campo
                                      </span>
                                      <select
                                        value={qp.tipo_dado || "text"}
                                        onChange={(e) =>
                                          handleUpdateQueryParam(idx, {
                                            tipo_dado: e.target.value as QueryParamTipoDado,
                                          })
                                        }
                                        className="h-7.5 w-full rounded-md border border-input bg-background px-2 text-xs text-foreground"
                                      >
                                        <option value="text">Texto</option>
                                        <option value="date">Data</option>
                                        <option value="number">Número</option>
                                      </select>
                                    </div>
                                    <div className="col-span-7 sm:col-span-5 space-y-0.5">
                                      <span className="text-[10px] font-semibold text-muted-foreground block">
                                        Valor Padrão / Teste (opcional)
                                      </span>
                                      <Input
                                        type={
                                          qp.tipo_dado === "date"
                                            ? "date"
                                            : qp.tipo_dado === "number"
                                              ? "number"
                                              : "text"
                                        }
                                        value={qp.valor}
                                        onChange={(e) =>
                                          handleUpdateQueryParam(idx, { valor: e.target.value })
                                        }
                                        placeholder="Pré-preenchido na sincronização e usado no Teste..."
                                        className="h-7.5 text-xs font-mono"
                                      />
                                    </div>
                                    <div className="col-span-12 sm:col-span-4 flex items-center pt-3">
                                      <label className="flex items-center gap-2 text-xs text-foreground cursor-pointer select-none">
                                        <Checkbox
                                          checked={Boolean(qp.obrigatorio)}
                                          onCheckedChange={(checked) =>
                                            handleUpdateQueryParam(idx, {
                                              obrigatorio: Boolean(checked),
                                            })
                                          }
                                        />
                                        <span>Obrigatório na sincronização</span>
                                      </label>
                                    </div>
                                  </div>
                                )}
                              </div>
                            );
                          })}

                          {/* Prévia da Query String */}
                          {editIntegracao.parametros_query.some((q) => q.chave.trim()) && (
                            <div className="rounded-md bg-muted/40 border border-border/60 px-2.5 py-1.5 text-[11px] font-mono text-muted-foreground break-all">
                              <span className="font-sans font-semibold text-foreground mr-1.5">
                                Prévia GET:
                              </span>
                              ?
                              {editIntegracao.parametros_query
                                .filter((q) => q.chave.trim())
                                .map((q) =>
                                  q.tipo_valor === "SOLICITAR"
                                    ? `${q.chave.trim()}=${q.valor.trim() || `{${q.rotulo?.trim() || q.chave.trim()}}`}`
                                    : `${q.chave.trim()}=${q.valor.trim()}`
                                )
                                .join("&")}
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    {apiTestResult && (
                      <div
                        className={`p-3.5 rounded-lg border text-xs space-y-1.5 transition-all ${apiTestResult.sucesso
                            ? "bg-emerald-500/10 border-emerald-500/30 text-foreground"
                            : "bg-destructive/10 border-destructive/30 text-foreground"
                          }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 font-semibold text-sm">
                            {apiTestResult.sucesso ? (
                              <CheckCircle2 className="size-4 text-emerald-600 dark:text-emerald-400" />
                            ) : (
                              <AlertTriangle className="size-4 text-destructive" />
                            )}
                            <span className={apiTestResult.sucesso ? "text-emerald-700 dark:text-emerald-300 font-bold" : "text-destructive font-bold"}>
                              {apiTestResult.sucesso
                                ? "Teste da API Concluído com Sucesso"
                                : "Falha na Comunicação com a API"}
                            </span>
                          </div>
                          <div className="flex items-center gap-2">
                            {apiTestResult.status_code && (
                              <Badge variant={apiTestResult.sucesso ? "outline" : "destructive"} className="text-[11px] font-mono">
                                HTTP {apiTestResult.status_code}
                              </Badge>
                            )}
                            <span className="text-[11px] text-muted-foreground font-mono">
                              {apiTestResult.tempo_ms}ms
                            </span>
                          </div>
                        </div>
                        <p className="text-xs text-foreground/90 font-medium">
                          {apiTestResult.mensagem}
                        </p>
                        {apiTestResult.query_params_enviados &&
                          Object.keys(apiTestResult.query_params_enviados).length > 0 && (
                            <p className="text-[11px] font-mono text-muted-foreground">
                              Query enviados:{" "}
                              {Object.entries(apiTestResult.query_params_enviados)
                                .map(([k, v]) => `${k}=${v}`)
                                .join("&")}
                            </p>
                          )}
                        {apiTestResult.detalhe && (
                          <p className="text-[11px] font-mono text-muted-foreground bg-background/50 p-2 rounded border border-border/40">
                            {apiTestResult.detalhe}
                          </p>
                        )}
                      </div>
                    )}
                  </div>

                  {/* 2. Mapeamento De/Para Simplificado */}
                  <div className="space-y-3 pt-2 border-t border-border/60">
                    <div>
                      <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
                        <ArrowRightLeft className="size-4 text-primary" />
                        Amarração de Campos (Payload Recebido &rarr; Gravação no Sistema)
                      </h3>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        Informe o nome do campo que vem no JSON da API externa para cada campo do sistema. Use <strong>De/Para</strong> quando a API enviar siglas ou códigos diferentes (ex.: <code className="font-mono">M</code> &rarr; <code className="font-mono">MECANIZADO</code>).
                      </p>
                    </div>

                    <div className="rounded-lg border border-border overflow-hidden">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-muted/50 text-[11px] font-semibold text-muted-foreground border-b border-border">
                          <tr>
                            <th className="py-2.5 px-4 w-[46%]">Campo no Payload Recebido (API Externa)</th>
                            <th className="py-2.5 px-2 text-center w-[5%]"></th>
                            <th className="py-2.5 px-4 w-[49%]">Campo de Gravação (Sistema)</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border">
                          {camposSistemaParaEditar.map((campoDef: { campo: string; label: string; obrigatorio?: boolean }) => {
                            const valorAtual =
                              editIntegracao.mapeamento_payload?.[campoDef.campo] ?? "";
                            const regrasDePara: IntegracaoDeParaItem[] =
                              editIntegracao.config_merge?.de_para_valores?.[campoDef.campo] || [];
                            const isDeParaExpanded = Boolean(expandedDeParaCampos[campoDef.campo]);
                            const campoCatalogo = (
                              editIntegracao.catalogo_campos_alteracao || []
                            ).find((c) => c.campo === campoDef.campo);
                            const opcoesSistema = campoCatalogo?.opcoes || [];
                            const labelPorValor = new Map(
                              opcoesSistema.map((o) => [o.valor.toUpperCase(), o.rotulo])
                            );

                            return (
                              <Fragment key={campoDef.campo}>
                                <tr className="hover:bg-muted/20">
                                  <td className="py-2.5 px-4 align-top">
                                    <Input
                                      value={valorAtual}
                                      onChange={(e) =>
                                        handleUpdateMapeamentoField(campoDef.campo, e.target.value)
                                      }
                                      placeholder={
                                        campoDef.campo === "id_externo_anterior"
                                          ? "Opcional (ex: ID_ANTIGO) — preencher só para trocar ID"
                                          : campoDef.campo
                                      }
                                      className="h-8 text-xs font-mono bg-background"
                                    />
                                    {!isDeParaExpanded && regrasDePara.length > 0 && (
                                      <div className="flex flex-wrap items-center gap-1 mt-1.5">
                                        {regrasDePara.slice(0, 6).map((dp, idx) => {
                                          const paraRotulo =
                                            labelPorValor.get((dp.para || "").toUpperCase()) || dp.para;
                                          return (
                                            <span
                                              key={`${campoDef.campo}_chip_${idx}`}
                                              className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium bg-primary/10 text-primary border border-primary/20"
                                            >
                                              <code className="font-mono font-bold">{dp.de || "?"}</code>
                                              <span>&rarr;</span>
                                              <span>{paraRotulo || "?"}</span>
                                            </span>
                                          );
                                        })}
                                        {regrasDePara.length > 6 && (
                                          <span className="text-[10px] text-muted-foreground">
                                            +{regrasDePara.length - 6} regra(s)
                                          </span>
                                        )}
                                      </div>
                                    )}
                                  </td>
                                  <td className="py-2.5 px-2 text-center text-muted-foreground font-bold align-top pt-4">
                                    &rarr;
                                  </td>
                                  <td className="py-2.5 px-4 align-top">
                                    <div className="flex items-center justify-between gap-2 flex-wrap">
                                      <div>
                                        <div className="flex items-center gap-1.5 flex-wrap">
                                          <span className="font-semibold text-foreground">
                                            {campoDef.label}
                                          </span>
                                          {campoDef.campo === "id_externo_anterior" && (
                                            <span className="inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-semibold bg-sky-500/10 text-sky-700 dark:text-sky-300 border border-sky-500/25">
                                              Opcional · Troca de ID
                                            </span>
                                          )}
                                        </div>
                                        <code className="text-[11px] text-primary font-mono">
                                          {campoDef.campo}
                                        </code>
                                        {campoDef.campo === "id_externo_anterior" && (
                                          <p className="text-[10.5px] text-muted-foreground mt-0.5 leading-snug">
                                            Preencha somente quando precisar migrar a chave externa: localiza o registro pelo ID antigo e atualiza para o novo ID Externo preservando o cadastro existente.
                                          </p>
                                        )}
                                      </div>
                                      <div className="flex items-center gap-2">
                                        {campoDef.obrigatorio && (
                                          <span className="text-[10px] font-semibold text-amber-600 dark:text-amber-400">
                                            Obrigatório
                                          </span>
                                        )}
                                        <Button
                                          type="button"
                                          size="sm"
                                          variant={regrasDePara.length > 0 ? "secondary" : "outline"}
                                          onClick={() => {
                                            if (!isDeParaExpanded && regrasDePara.length === 0) {
                                              handleAddDeParaRow(
                                                campoDef.campo,
                                                opcoesSistema[0]?.valor || ""
                                              );
                                            } else {
                                              handleToggleDeParaPanel(campoDef.campo);
                                            }
                                          }}
                                          className={`h-7 px-2 text-[11px] gap-1 cursor-pointer ${
                                            regrasDePara.length > 0
                                              ? "bg-primary/10 text-primary border border-primary/30 hover:bg-primary/20 font-semibold"
                                              : "text-muted-foreground hover:text-foreground"
                                          }`}
                                          title="Configurar tabela De/Para de valores recebidos pela API para este campo"
                                        >
                                          <ArrowRightLeft className="size-3" />
                                          <span>
                                            {regrasDePara.length > 0
                                              ? `De/Para (${regrasDePara.length})`
                                              : "De/Para"}
                                          </span>
                                        </Button>
                                      </div>
                                    </div>
                                  </td>
                                </tr>

                                {isDeParaExpanded && (
                                  <tr className="bg-muted/25">
                                    <td colSpan={3} className="px-4 py-3 border-t border-dashed border-border/80">
                                      <div className="rounded-lg border border-primary/25 bg-background p-3 space-y-2.5">
                                        <div className="flex flex-wrap items-center justify-between gap-2">
                                          <div>
                                            <p className="text-xs font-bold text-foreground flex items-center gap-1.5">
                                              <ArrowRightLeft className="size-3.5 text-primary" />
                                              Tabela De/Para de Valores — {campoDef.label}
                                            </p>
                                            <p className="text-[11px] text-muted-foreground">
                                              Traduza siglas ou códigos enviados pela API antes da gravação (tem prioridade sobre o padrão). Aceita múltiplos valores de origem separados por vírgula (ex.: <code className="font-mono">M, MEC</code>).
                                            </p>
                                          </div>
                                          <div className="flex items-center gap-1.5">
                                            {opcoesSistema.length > 0 && (
                                              <Button
                                                type="button"
                                                size="sm"
                                                variant="outline"
                                                onClick={() =>
                                                  handleFillSystemOptionsDePara(
                                                    campoDef.campo,
                                                    opcoesSistema
                                                  )
                                                }
                                                className="h-7 px-2 text-[11px] gap-1 cursor-pointer border-primary/30 text-primary hover:bg-primary/10"
                                                title="Cria uma linha para cada opção válida deste campo no sistema"
                                              >
                                                <Sparkles className="size-3" />
                                                Preencher opções
                                              </Button>
                                            )}
                                            <Button
                                              type="button"
                                              size="sm"
                                              variant="outline"
                                              onClick={() =>
                                                handleAddDeParaRow(
                                                  campoDef.campo,
                                                  opcoesSistema[0]?.valor || ""
                                                )
                                              }
                                              className="h-7 px-2 text-[11px] gap-1 cursor-pointer"
                                            >
                                              <Plus className="size-3" />
                                              Nova regra
                                            </Button>
                                            <Button
                                              type="button"
                                              size="sm"
                                              variant="ghost"
                                              onClick={() => handleToggleDeParaPanel(campoDef.campo)}
                                              className="h-7 px-2 text-[11px] text-muted-foreground cursor-pointer"
                                            >
                                              Recolher
                                            </Button>
                                          </div>
                                        </div>

                                        {regrasDePara.length === 0 ? (
                                          <p className="text-[11px] text-muted-foreground italic py-1">
                                            Nenhuma regra De/Para cadastrada para este campo. Clique em <strong>Nova regra</strong> para adicionar.
                                          </p>
                                        ) : (
                                          <div className="space-y-1.5">
                                            <div className="grid grid-cols-12 gap-2 px-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                                              <div className="col-span-5">Valor recebido na API (DE)</div>
                                              <div className="col-span-1 text-center"></div>
                                              <div className="col-span-5">Valor no sistema (PARA)</div>
                                              <div className="col-span-1 text-right"></div>
                                            </div>
                                            {regrasDePara.map((dp, idx) => (
                                              <div
                                                key={`${campoDef.campo}_dp_${idx}`}
                                                className="grid grid-cols-12 gap-2 items-center"
                                              >
                                                <div className="col-span-5">
                                                  <Input
                                                    value={dp.de}
                                                    onChange={(e) => {
                                                      const val = e.target.value;
                                                      updateDeParaCampo(campoDef.campo, (prev) =>
                                                        prev.map((item, i) =>
                                                          i === idx ? { ...item, de: val } : item
                                                        )
                                                      );
                                                    }}
                                                    placeholder="Ex.: M, S, E..."
                                                    className="h-8 text-xs font-mono bg-background"
                                                  />
                                                </div>
                                                <div className="col-span-1 text-center text-muted-foreground font-bold">
                                                  &rarr;
                                                </div>
                                                <div className="col-span-5">
                                                  {opcoesSistema.length > 0 ? (
                                                    <select
                                                      value={dp.para}
                                                      onChange={(e) => {
                                                        const val = e.target.value;
                                                        updateDeParaCampo(campoDef.campo, (prev) =>
                                                          prev.map((item, i) =>
                                                            i === idx ? { ...item, para: val } : item
                                                          )
                                                        );
                                                      }}
                                                      className="flex h-8 w-full rounded-md border border-input bg-background px-2.5 py-1 text-xs shadow-xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                                                    >
                                                      <option value="">Selecione o valor no sistema...</option>
                                                      {opcoesSistema.map((opt) => (
                                                        <option key={opt.valor} value={opt.valor}>
                                                          {opt.rotulo} ({opt.valor})
                                                        </option>
                                                      ))}
                                                    </select>
                                                  ) : (
                                                    <Input
                                                      value={dp.para}
                                                      onChange={(e) => {
                                                        const val = e.target.value;
                                                        updateDeParaCampo(campoDef.campo, (prev) =>
                                                          prev.map((item, i) =>
                                                            i === idx ? { ...item, para: val } : item
                                                          )
                                                        );
                                                      }}
                                                      placeholder="Valor padronizado no sistema..."
                                                      className="h-8 text-xs font-mono bg-background"
                                                    />
                                                  )}
                                                </div>
                                                <div className="col-span-1 flex justify-end">
                                                  <Button
                                                    type="button"
                                                    size="sm"
                                                    variant="ghost"
                                                    onClick={() =>
                                                      updateDeParaCampo(campoDef.campo, (prev) =>
                                                        prev.filter((_, i) => i !== idx)
                                                      )
                                                    }
                                                    className="size-7 p-0 text-muted-foreground hover:text-destructive hover:bg-destructive/10 cursor-pointer"
                                                    title="Remover regra De/Para"
                                                  >
                                                    <Trash2 className="size-3.5" />
                                                  </Button>
                                                </div>
                                              </div>
                                            ))}
                                          </div>
                                        )}
                                      </div>
                                    </td>
                                  </tr>
                                )}
                              </Fragment>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* 3. Modo de Sincronização, Alteração e Regras Automáticas */}
                  {(() => {
                    const modoAtual =
                      editIntegracao.config_merge?.modo_sem_equivalencia || "INCLUIR_DIRETO";
                    const isFluxoConfirmacao = modoAtual === "FLUXO_CONFIRMACAO";
                    const catalogoAlt: IntegracaoMergeFieldOption[] =
                      editIntegracao.catalogo_campos_alteracao || [];
                    const catalogoCorr: IntegracaoMergeFieldOption[] =
                      editIntegracao.catalogo_campos_correspondencia || [];
                    const camposCondicaoUnificados: IntegracaoMergeFieldOption[] = [
                      ...catalogoAlt,
                      ...catalogoCorr.filter(
                        (cc) => !catalogoAlt.some((ca) => ca.campo === cc.campo)
                      ),
                    ];
                    const regrasAutomaticas =
                      editIntegracao.config_merge?.regras_automaticas || [];

                    return (
                      <div className="space-y-4 pt-3 border-t border-border/60">
                        <div>
                          <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
                            <GitMerge className="size-4 text-primary" />
                            Modo de Sincronização, Alteração e Regras Automáticas
                          </h3>
                          <p className="text-xs text-muted-foreground mt-0.5">
                            Escolha como a API trata registros novos e existentes, quais campos podem ser atualizados e defina regras automáticas de preenchimento.
                          </p>
                        </div>

                        {/* 3.1 Modo de Sincronização */}
                        <div className="space-y-2">
                          <Label className="text-xs font-semibold text-foreground">
                            1. Modo de Sincronização:
                          </Label>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            <button
                              type="button"
                              onClick={() => handleUpdateMergeMode("INCLUIR_DIRETO")}
                              className={`rounded-lg border p-3.5 text-left transition-all cursor-pointer ${
                                !isFluxoConfirmacao
                                  ? "border-primary bg-primary/10 ring-1 ring-primary/30"
                                  : "border-border bg-background hover:bg-muted/40"
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-bold text-foreground">
                                  Inclusão / Atualização Direta (Padrão)
                                </span>
                                {!isFluxoConfirmacao && (
                                  <Badge variant="default" className="text-[10px] py-0">
                                    Ativo
                                  </Badge>
                                )}
                              </div>
                              <ul className="text-[11px] text-muted-foreground mt-1.5 space-y-1 leading-relaxed list-disc pl-4">
                                <li>
                                  <strong>Sem ID Externo no sistema:</strong> inclui direto, sem buscar possíveis correspondências.
                                </li>
                                <li>
                                  <strong>Com ID Externo encontrado:</strong> atualiza <strong>apenas os campos permitidos</strong> abaixo (sem tela de confirmação).
                                </li>
                              </ul>
                            </button>

                            <button
                              type="button"
                              onClick={() => handleUpdateMergeMode("FLUXO_CONFIRMACAO")}
                              className={`rounded-lg border p-3.5 text-left transition-all cursor-pointer ${
                                isFluxoConfirmacao
                                  ? "border-primary bg-primary/10 ring-1 ring-primary/30"
                                  : "border-border bg-background hover:bg-muted/40"
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-bold text-foreground">
                                  Fluxo de Confirmação (Conciliação / Merge)
                                </span>
                                {isFluxoConfirmacao && (
                                  <Badge variant="default" className="text-[10px] py-0">
                                    Ativo
                                  </Badge>
                                )}
                              </div>
                              <ul className="text-[11px] text-muted-foreground mt-1.5 space-y-1 leading-relaxed list-disc pl-4">
                                <li>
                                  <strong>Todos os itens</strong> (com ou sem ID Externo) passam pela tela de confirmação.
                                </li>
                                <li>
                                  Usa os <strong>campos de correspondência</strong> para sugerir vínculos (inclusive cadastros manuais) e permite escolher <strong>Incluir</strong>, <strong>Merge</strong> ou <strong>Descartar</strong>.
                                </li>
                              </ul>
                            </button>
                          </div>
                        </div>

                        {/* 3.2 Campos de Correspondência — exibido SOMENTE no Fluxo de Confirmação */}
                        {isFluxoConfirmacao && catalogoCorr.length > 0 && (
                          <div className="space-y-2 rounded-lg border border-primary/30 bg-primary/5 p-3.5">
                            <div className="flex items-center justify-between gap-2 flex-wrap">
                              <div>
                                <div className="flex items-center gap-2">
                                  <span className="text-xs font-bold text-foreground">
                                    2. Campos para Buscar Possível Correspondência
                                  </span>
                                  <Badge variant="outline" className="text-[10px] py-0 border-primary/40 text-primary">
                                    Exclusivo do Fluxo de Confirmação
                                  </Badge>
                                </div>
                                <span className="text-[11px] text-muted-foreground block mt-0.5">
                                  Quando um item da API não tiver ID Externo igual no sistema, estes campos serão cruzados para sugerir vinculação com cadastros manuais ou divergentes.
                                </span>
                              </div>
                              <div className="flex items-center gap-2 text-[11px]">
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleSetAllMergeFields(
                                      "campos_correspondencia",
                                      catalogoCorr.map((c) => c.campo)
                                    )
                                  }
                                  className="text-primary hover:underline font-medium cursor-pointer"
                                >
                                  Marcar todos
                                </button>
                                <span className="text-muted-foreground">·</span>
                                <button
                                  type="button"
                                  onClick={() => handleSetAllMergeFields("campos_correspondencia", [])}
                                  className="text-muted-foreground hover:text-foreground hover:underline cursor-pointer"
                                >
                                  Limpar
                                </button>
                              </div>
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-1.5">
                              {catalogoCorr.map((c) => {
                                const checked = (
                                  editIntegracao.config_merge?.campos_correspondencia || []
                                ).includes(c.campo);
                                return (
                                  <label
                                    key={c.campo}
                                    className={`flex items-center gap-2 rounded-md border px-2.5 py-1.5 text-xs cursor-pointer select-none transition-colors ${
                                      checked
                                        ? "border-primary/50 bg-primary/10 text-foreground font-medium"
                                        : "border-border/70 bg-background text-muted-foreground hover:bg-muted/40"
                                    }`}
                                  >
                                    <Checkbox
                                      checked={checked}
                                      onCheckedChange={() =>
                                        handleToggleMergeField("campos_correspondencia", c.campo)
                                      }
                                    />
                                    <span className="truncate">{c.rotulo}</span>
                                  </label>
                                );
                              })}
                            </div>
                          </div>
                        )}

                        {/* 3.3 Campos Permitidos na Alteração (vale em ambos os modos) */}
                        {catalogoAlt.length > 0 && (
                          <div className="space-y-2 rounded-lg border border-border/80 bg-muted/15 p-3.5">
                            <div className="flex items-center justify-between gap-2 flex-wrap">
                              <div>
                                <div className="flex items-center gap-2">
                                  <span className="text-xs font-bold text-foreground">
                                    {isFluxoConfirmacao ? "3." : "2."} Campos Permitidos na Alteração
                                  </span>
                                  <Badge variant="outline" className="text-[10px] py-0 border-emerald-500/40 text-emerald-700 dark:text-emerald-300">
                                    {isFluxoConfirmacao ? "Merge / Confirmação" : "Atualização Direta e Merge"}
                                  </Badge>
                                </div>
                                <span className="text-[11px] text-muted-foreground block mt-0.5">
                                  {isFluxoConfirmacao
                                    ? "Apenas os campos marcados poderão ser atualizados no Merge. Campos desmarcados aparecem somente para conferência (alterações em campos monitorados no Log exigem justificativa)."
                                    : "Quando o ID Externo já existir no sistema, apenas os campos marcados serão atualizados. Campos desmarcados são preservados intactos."}
                                </span>
                              </div>
                              <div className="flex items-center gap-2 text-[11px]">
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleSetAllMergeFields(
                                      "campos_alteracao_permitidos",
                                      catalogoAlt.map((c) => c.campo)
                                    )
                                  }
                                  className="text-primary hover:underline font-medium cursor-pointer"
                                >
                                  Marcar todos
                                </button>
                                <span className="text-muted-foreground">·</span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleSetAllMergeFields("campos_alteracao_permitidos", [])
                                  }
                                  className="text-muted-foreground hover:text-foreground hover:underline cursor-pointer"
                                >
                                  Limpar
                                </button>
                              </div>
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-1.5">
                              {catalogoAlt.map((c) => {
                                const checked = (
                                  editIntegracao.config_merge?.campos_alteracao_permitidos || []
                                ).includes(c.campo);
                                return (
                                  <label
                                    key={c.campo}
                                    className={`flex items-center gap-2 rounded-md border px-2.5 py-1.5 text-xs cursor-pointer select-none transition-colors ${
                                      checked
                                        ? "border-emerald-500/50 bg-emerald-500/10 text-foreground font-medium"
                                        : "border-border/70 bg-background text-muted-foreground hover:bg-muted/40"
                                    }`}
                                  >
                                    <Checkbox
                                      checked={checked}
                                      onCheckedChange={() =>
                                        handleToggleMergeField("campos_alteracao_permitidos", c.campo)
                                      }
                                    />
                                    <span className="truncate">{c.rotulo}</span>
                                  </label>
                                );
                              })}
                            </div>
                          </div>
                        )}

                        {/* 3.4 Regras Automáticas de Preenchimento / Alteração (SE ... ENTÃO ...) */}
                        {catalogoAlt.length > 0 && (
                          <div className="space-y-3 rounded-lg border border-amber-500/30 bg-amber-500/5 p-3.5">
                            <div className="flex items-start justify-between gap-2 flex-wrap">
                              <div>
                                <div className="flex items-center gap-2">
                                  <Zap className="size-3.5 text-amber-600 dark:text-amber-400" />
                                  <span className="text-xs font-bold text-foreground">
                                    {isFluxoConfirmacao ? "4." : "3."} Regras Automáticas de Alteração (SE ... ENTÃO ...)
                                  </span>
                                  {regrasAutomaticas.length > 0 && (
                                    <Badge variant="secondary" className="text-[10px] py-0">
                                      {regrasAutomaticas.filter((r) => r.ativa).length} ativa(s)
                                    </Badge>
                                  )}
                                </div>
                                <span className="text-[11px] text-muted-foreground block mt-0.5">
                                  Defina condições para alterar campos automaticamente durante a integração (ex.: <em>SE Data de Colheita Real ≤ HOJE ENTÃO Status = Colhido</em>). Regras são avaliadas de cima para baixo; para o mesmo campo de destino, a primeira regra atendida tem prioridade.
                                </span>
                              </div>
                              <div className="flex items-center gap-1.5">
                                {editIntegracao.entidade === "planejamento" &&
                                  regrasAutomaticas.length === 0 && (
                                    <Button
                                      type="button"
                                      variant="outline"
                                      size="sm"
                                      className="h-7 text-[11px] gap-1 border-amber-500/40 text-amber-700 dark:text-amber-300 hover:bg-amber-500/10"
                                      onClick={() =>
                                        handleAddRegraAutomatica({
                                          nome: "Marcar como Colhido quando Colheita Real ≤ Hoje",
                                          aplicar_em: "AMBOS",
                                          condicoes: [
                                            {
                                              campo: "data_colheita_real",
                                              operador: "MENOR_IGUAL",
                                              valor_tipo: "HOJE",
                                              valor: "",
                                            },
                                          ],
                                          campo_destino: "status",
                                          valor_destino: "COLHIDO",
                                        })
                                      }
                                    >
                                      <Sparkles className="size-3" />
                                      Exemplo: Colheita Real ≤ Hoje
                                    </Button>
                                  )}
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  className="h-7 text-[11px] gap-1"
                                  onClick={() => handleAddRegraAutomatica()}
                                >
                                  <Plus className="size-3" />
                                  Nova Regra
                                </Button>
                              </div>
                            </div>

                            {regrasAutomaticas.length === 0 ? (
                              <div className="rounded-md border border-dashed border-border/80 bg-background/60 px-3 py-4 text-center text-[11px] text-muted-foreground">
                                Nenhuma regra automática configurada para esta integração. Clique em <strong>Nova Regra</strong> para criar regras condicionais.
                              </div>
                            ) : (
                              <div className="space-y-2.5">
                                {regrasAutomaticas.map((regra, rIdx) => {
                                  const destMeta = catalogoAlt.find(
                                    (c) => c.campo === regra.campo_destino
                                  );
                                  return (
                                    <div
                                      key={regra.id}
                                      className={`rounded-lg border p-3 space-y-2.5 transition-colors ${
                                        regra.ativa
                                          ? "border-border bg-background"
                                          : "border-border/60 bg-muted/30 opacity-75"
                                      }`}
                                    >
                                      {/* Cabeçalho da Regra */}
                                      <div className="flex flex-wrap items-center gap-2 justify-between">
                                        <div className="flex items-center gap-2 flex-1 min-w-[200px]">
                                          <Badge
                                            variant="outline"
                                            className="text-[10px] font-mono px-1.5 py-0 shrink-0"
                                          >
                                            #{rIdx + 1}
                                          </Badge>
                                          <label className="flex items-center gap-1.5 text-[11px] font-medium cursor-pointer select-none shrink-0">
                                            <Checkbox
                                              checked={regra.ativa}
                                              onCheckedChange={(v) =>
                                                handleUpdateRegraAutomatica(regra.id, {
                                                  ativa: Boolean(v),
                                                })
                                              }
                                            />
                                            Ativa
                                          </label>
                                          <Input
                                            value={regra.nome}
                                            onChange={(e) =>
                                              handleUpdateRegraAutomatica(regra.id, {
                                                nome: e.target.value,
                                              })
                                            }
                                            placeholder="Descrição opcional da regra (ex.: Marcar Colhido)"
                                            className="h-7 text-xs flex-1"
                                          />
                                        </div>

                                        <div className="flex items-center gap-1.5 shrink-0">
                                          <select
                                            value={regra.aplicar_em}
                                            onChange={(e) =>
                                              handleUpdateRegraAutomatica(regra.id, {
                                                aplicar_em: e.target
                                                  .value as IntegracaoRegraAplicarEm,
                                              })
                                            }
                                            className="h-7 rounded-md border border-input bg-background px-2 text-[11px] font-medium text-foreground"
                                            title="Em qual operação esta regra deve ser executada"
                                          >
                                            <option value="AMBOS">Merge e Inclusão</option>
                                            <option value="MERGE">Apenas Alteração / Merge</option>
                                            <option value="INCLUSAO">Apenas Inclusão</option>
                                          </select>
                                          <Button
                                            type="button"
                                            variant="ghost"
                                            size="icon"
                                            className="h-7 w-7"
                                            disabled={rIdx === 0}
                                            onClick={() => handleMoveRegraAutomatica(rIdx, -1)}
                                            title="Aumentar prioridade (mover para cima)"
                                          >
                                            <ArrowUp className="size-3.5" />
                                          </Button>
                                          <Button
                                            type="button"
                                            variant="ghost"
                                            size="icon"
                                            className="h-7 w-7"
                                            disabled={rIdx === regrasAutomaticas.length - 1}
                                            onClick={() => handleMoveRegraAutomatica(rIdx, 1)}
                                            title="Reduzir prioridade (mover para baixo)"
                                          >
                                            <ArrowDown className="size-3.5" />
                                          </Button>
                                          <Button
                                            type="button"
                                            variant="ghost"
                                            size="icon"
                                            className="h-7 w-7 text-destructive hover:text-destructive"
                                            onClick={() => handleRemoveRegraAutomatica(regra.id)}
                                            title="Remover regra"
                                          >
                                            <Trash2 className="size-3.5" />
                                          </Button>
                                        </div>
                                      </div>

                                      {/* Bloco SE (Condições) */}
                                      <div className="space-y-1.5 pl-1">
                                        {(regra.condicoes || []).map((cond, cIdx) => {
                                          const cMeta = camposCondicaoUnificados.find(
                                            (f) => f.campo === cond.campo
                                          );
                                          const isUnary =
                                            cond.operador === "PREENCHIDO" ||
                                            cond.operador === "VAZIO";
                                          const isDateField = cMeta?.tipo === "date";
                                          const isNumField = cMeta?.tipo === "number";
                                          return (
                                            <div
                                              key={`${regra.id}-c-${cIdx}`}
                                              className="flex flex-wrap items-center gap-1.5"
                                            >
                                              <span className="text-[10px] font-bold uppercase tracking-wide px-1.5 py-0.5 rounded bg-muted text-muted-foreground w-8 text-center shrink-0">
                                                {cIdx === 0 ? "SE" : "E"}
                                              </span>
                                              <select
                                                value={cond.campo}
                                                onChange={(e) => {
                                                  const novoCampo = e.target.value;
                                                  const novaMeta = camposCondicaoUnificados.find(
                                                    (f) => f.campo === novoCampo
                                                  );
                                                  const nextTipo: IntegracaoRegraValorTipo =
                                                    cond.valor_tipo === "HOJE" &&
                                                    novaMeta?.tipo !== "date"
                                                      ? "FIXO"
                                                      : cond.valor_tipo;
                                                  handleUpdateCondicaoRegra(regra.id, cIdx, {
                                                    campo: novoCampo,
                                                    valor_tipo: nextTipo,
                                                    valor:
                                                      novaMeta?.opcoes && nextTipo === "FIXO"
                                                        ? novaMeta.opcoes[0]?.valor || ""
                                                        : cond.valor,
                                                  });
                                                }}
                                                className="h-7 rounded-md border border-input bg-background px-2 text-xs text-foreground min-w-[165px]"
                                              >
                                                {camposCondicaoUnificados.map((f) => (
                                                  <option key={f.campo} value={f.campo}>
                                                    {f.rotulo}
                                                  </option>
                                                ))}
                                              </select>

                                              <select
                                                value={cond.operador}
                                                onChange={(e) =>
                                                  handleUpdateCondicaoRegra(regra.id, cIdx, {
                                                    operador: e.target
                                                      .value as IntegracaoRegraOperador,
                                                  })
                                                }
                                                className="h-7 rounded-md border border-input bg-background px-2 text-xs text-foreground"
                                              >
                                                <option value="PREENCHIDO">está preenchido</option>
                                                <option value="VAZIO">está vazio</option>
                                                <option value="IGUAL">= (igual a)</option>
                                                <option value="DIFERENTE">≠ (diferente de)</option>
                                                <option value="MENOR">&lt; (menor que)</option>
                                                <option value="MENOR_IGUAL">≤ (menor ou igual)</option>
                                                <option value="MAIOR">&gt; (maior que)</option>
                                                <option value="MAIOR_IGUAL">≥ (maior ou igual)</option>
                                                <option value="CONTEM">contém</option>
                                              </select>

                                              {!isUnary && (
                                                <>
                                                  <select
                                                    value={cond.valor_tipo}
                                                    onChange={(e) => {
                                                      const vt = e.target
                                                        .value as IntegracaoRegraValorTipo;
                                                      handleUpdateCondicaoRegra(regra.id, cIdx, {
                                                        valor_tipo: vt,
                                                        valor:
                                                          vt === "HOJE"
                                                            ? ""
                                                            : vt === "CAMPO"
                                                              ? camposCondicaoUnificados[0]?.campo ||
                                                                ""
                                                              : cMeta?.opcoes?.[0]?.valor || "",
                                                      });
                                                    }}
                                                    className="h-7 rounded-md border border-input bg-background px-2 text-xs text-foreground"
                                                  >
                                                    {isDateField && (
                                                      <option value="HOJE">HOJE (data atual)</option>
                                                    )}
                                                    <option value="FIXO">Valor fixo</option>
                                                    <option value="CAMPO">Outro campo</option>
                                                  </select>

                                                  {cond.valor_tipo === "CAMPO" && (
                                                    <select
                                                      value={cond.valor}
                                                      onChange={(e) =>
                                                        handleUpdateCondicaoRegra(regra.id, cIdx, {
                                                          valor: e.target.value,
                                                        })
                                                      }
                                                      className="h-7 rounded-md border border-input bg-background px-2 text-xs text-foreground min-w-[150px]"
                                                    >
                                                      {camposCondicaoUnificados.map((f) => (
                                                        <option key={f.campo} value={f.campo}>
                                                          {f.rotulo}
                                                        </option>
                                                      ))}
                                                    </select>
                                                  )}

                                                  {cond.valor_tipo === "FIXO" &&
                                                    (cMeta?.opcoes ? (
                                                      <select
                                                        value={cond.valor}
                                                        onChange={(e) =>
                                                          handleUpdateCondicaoRegra(
                                                            regra.id,
                                                            cIdx,
                                                            { valor: e.target.value }
                                                          )
                                                        }
                                                        className="h-7 rounded-md border border-input bg-background px-2 text-xs text-foreground min-w-[130px]"
                                                      >
                                                        {cMeta.opcoes.map((op) => (
                                                          <option key={op.valor} value={op.valor}>
                                                            {op.rotulo}
                                                          </option>
                                                        ))}
                                                      </select>
                                                    ) : (
                                                      <Input
                                                        type={
                                                          isDateField
                                                            ? "date"
                                                            : isNumField
                                                              ? "number"
                                                              : "text"
                                                        }
                                                        step={isNumField ? "any" : undefined}
                                                        value={cond.valor}
                                                        onChange={(e) =>
                                                          handleUpdateCondicaoRegra(
                                                            regra.id,
                                                            cIdx,
                                                            { valor: e.target.value }
                                                          )
                                                        }
                                                        placeholder="Valor..."
                                                        className="h-7 text-xs w-[140px]"
                                                      />
                                                    ))}
                                                </>
                                              )}

                                              {(regra.condicoes || []).length > 1 && (
                                                <Button
                                                  type="button"
                                                  variant="ghost"
                                                  size="icon"
                                                  className="h-6 w-6 text-muted-foreground hover:text-destructive"
                                                  onClick={() =>
                                                    handleRemoveCondicaoRegra(regra.id, cIdx)
                                                  }
                                                  title="Remover condição"
                                                >
                                                  <Trash2 className="size-3" />
                                                </Button>
                                              )}
                                            </div>
                                          );
                                        })}

                                        <button
                                          type="button"
                                          onClick={() => handleAddCondicaoRegra(regra.id)}
                                          className="text-[11px] text-primary hover:underline font-medium inline-flex items-center gap-1 ml-9 cursor-pointer"
                                        >
                                          <Plus className="size-3" />
                                          Adicionar condição (E)
                                        </button>
                                      </div>

                                      {/* Bloco ENTÃO (Ação) */}
                                      <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-border/60 pl-1">
                                        <span className="text-[10px] font-bold uppercase tracking-wide px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-800 dark:text-amber-300 shrink-0">
                                          ENTÃO
                                        </span>
                                        <span className="text-xs text-muted-foreground">
                                          Alterar
                                        </span>
                                        <select
                                          value={regra.campo_destino}
                                          onChange={(e) => {
                                            const novoDest = e.target.value;
                                            const novoMeta = catalogoAlt.find(
                                              (c) => c.campo === novoDest
                                            );
                                            handleUpdateRegraAutomatica(regra.id, {
                                              campo_destino: novoDest,
                                              valor_destino: novoMeta?.opcoes?.[0]?.valor || "",
                                            });
                                          }}
                                          className="h-7 rounded-md border border-input bg-background px-2 text-xs font-medium text-foreground min-w-[165px]"
                                        >
                                          {catalogoAlt.map((c) => (
                                            <option key={c.campo} value={c.campo}>
                                              {c.rotulo}
                                            </option>
                                          ))}
                                        </select>
                                        <span className="text-xs text-muted-foreground">para</span>
                                        {destMeta?.opcoes ? (
                                          <select
                                            value={regra.valor_destino}
                                            onChange={(e) =>
                                              handleUpdateRegraAutomatica(regra.id, {
                                                valor_destino: e.target.value,
                                              })
                                            }
                                            className="h-7 rounded-md border border-amber-500/40 bg-amber-500/5 px-2 text-xs font-semibold text-foreground min-w-[140px]"
                                          >
                                            {destMeta.opcoes.map((op) => (
                                              <option key={op.valor} value={op.valor}>
                                                {op.rotulo}
                                              </option>
                                            ))}
                                          </select>
                                        ) : (
                                          <Input
                                            type={
                                              destMeta?.tipo === "date"
                                                ? "date"
                                                : destMeta?.tipo === "number"
                                                  ? "number"
                                                  : "text"
                                            }
                                            step={destMeta?.tipo === "number" ? "any" : undefined}
                                            value={regra.valor_destino}
                                            onChange={(e) =>
                                              handleUpdateRegraAutomatica(regra.id, {
                                                valor_destino: e.target.value,
                                              })
                                            }
                                            placeholder="Novo valor..."
                                            className="h-7 text-xs w-[170px] border-amber-500/40"
                                          />
                                        )}
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })()}
                </CardContent>
              </Card>

              {/* Coluna Lateral: Resumo Visual do Contrato JSON */}
              <Card className="lg:col-span-4 border-border shadow-2xs bg-muted/10">
                <CardContent className="p-5 space-y-4">
                  <div className="flex items-center gap-2">
                    <Code2 className="size-4 text-primary" />
                    <h3 className="text-sm font-bold text-foreground">
                      Prévia do Contrato JSON
                    </h3>
                  </div>

                  <div className="space-y-1.5">
                    <span className="text-[11px] font-semibold text-muted-foreground block">
                      1. JSON Recebido da API Externa:
                    </span>
                    <pre className="rounded-lg border border-border bg-background p-3 font-mono text-[11px] text-foreground overflow-x-auto">
                      {JSON.stringify(
                        Object.fromEntries(
                          camposSistemaParaEditar.map((c: { campo: string; label: string; obrigatorio?: boolean }) => {
                            const rawMap = editIntegracao.mapeamento_payload?.[c.campo] || c.campo;
                            const firstKey = rawMap.split(",")[0]?.trim() || c.campo;
                            const sampleVal =
                              (editIntegracao.exemplo_payload_gravacao as any)?.[c.campo] ??
                              (c.campo === "id_externo" ? "101" : "VALOR");
                            return [firstKey, sampleVal];
                          })
                        ),
                        null,
                        2
                      )}
                    </pre>
                  </div>

                  <div className="space-y-1.5">
                    <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 block">
                      2. JSON Gravado no Sistema:
                    </span>
                    <pre className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3 font-mono text-[11px] text-foreground overflow-x-auto">
                      {JSON.stringify(
                        Object.fromEntries(
                          camposSistemaParaEditar.map((c: { campo: string; label: string; obrigatorio?: boolean }) => {
                            const sampleVal =
                              (editIntegracao.exemplo_payload_gravacao as any)?.[c.campo] ??
                              (c.campo === "id_externo" ? "101" : "VALOR");
                            return [c.campo, sampleVal];
                          })
                        ),
                        null,
                        2
                      )}
                    </pre>
                  </div>
                </CardContent>
              </Card>
            </div>
          ) : null}
        </TabsContent>

        {/* TAB 4: Log de Alterações (O que foi alterado: De -> Para) */}
        <TabsContent value="logs_alteracoes" className="space-y-4">
          {/* Cards de Resumo de Auditoria de Alterações */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <Card className="border-border shadow-2xs">
              <CardContent className="p-4 flex items-center justify-between">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Total de Alterações
                  </p>
                  <p className="text-2xl font-bold text-foreground mt-0.5">
                    {(logAltSummary.total ?? logAltTotal).toLocaleString("pt-BR")}
                  </p>
                </div>
                <div className="size-9 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
                  <FileDiff className="size-4" />
                </div>
              </CardContent>
            </Card>
            <Card className="border-border shadow-2xs">
              <CardContent className="p-4 flex items-center justify-between">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Inclusões
                  </p>
                  <p className="text-2xl font-bold text-emerald-600 dark:text-emerald-400 mt-0.5">
                    {(logAltSummary.inclusoes ?? 0).toLocaleString("pt-BR")}
                  </p>
                </div>
                <div className="size-9 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                  <PlusCircle className="size-4" />
                </div>
              </CardContent>
            </Card>
            <Card className="border-border shadow-2xs">
              <CardContent className="p-4 flex items-center justify-between">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Edições / Status
                  </p>
                  <p className="text-2xl font-bold text-amber-600 dark:text-amber-400 mt-0.5">
                    {(logAltSummary.edicoes_status ?? 0).toLocaleString("pt-BR")}
                  </p>
                </div>
                <div className="size-9 rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center">
                  <Pencil className="size-4" />
                </div>
              </CardContent>
            </Card>
            <Card className="border-border shadow-2xs">
              <CardContent className="p-4 flex items-center justify-between">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Exclusões / Sinc.
                  </p>
                  <p className="text-2xl font-bold text-rose-600 dark:text-rose-400 mt-0.5">
                    {(logAltSummary.exclusoes_sync ?? 0).toLocaleString("pt-BR")}
                  </p>
                </div>
                <div className="size-9 rounded-lg bg-rose-500/10 text-rose-600 dark:text-rose-400 flex items-center justify-center">
                  <Trash2 className="size-4" />
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Painel de Governança: Justificativa Obrigatória por Campo */}
          <Card className="border-border shadow-2xs bg-muted/15">
            <CardContent className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-3">
                <div
                  className={`size-9 rounded-lg flex items-center justify-center shrink-0 border ${
                    justConfig.habilitado
                      ? "bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30"
                      : "bg-muted text-muted-foreground border-border"
                  }`}
                >
                  <MessageSquareText className="size-4" />
                </div>
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-sm font-bold text-foreground">
                      Justificativa Obrigatória em Alterações
                    </h3>
                    <Badge
                      variant="outline"
                      className={
                        justConfig.habilitado
                          ? "text-[10px] font-bold bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/30"
                          : "text-[10px] font-semibold bg-muted text-muted-foreground border-border"
                      }
                    >
                      {justConfig.habilitado
                        ? `Ativa · ${totalJustFieldsSelected} campo(s) marcado(s)`
                        : "Desativada"}
                    </Badge>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Quando habilitada, qualquer alteração nos campos selecionados exige que o usuário informe uma justificativa antes de salvar.
                  </p>
                </div>
              </div>

              {isAdmin && (
                <Button
                  type="button"
                  variant={justConfig.habilitado ? "outline" : "default"}
                  size="sm"
                  onClick={handleOpenJustConfigModal}
                  className="h-9 px-3.5 text-xs font-semibold gap-1.5 cursor-pointer shrink-0 shadow-xs"
                >
                  <SlidersHorizontal className="size-3.5" />
                  Configurar Campos Obrigatórios
                </Button>
              )}
            </CardContent>
          </Card>

          {/* Barra de Filtros */}
          <Card className="border-border shadow-2xs">
            <CardContent className="p-4 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                <div className="relative sm:col-span-4">
                  <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    type="text"
                    placeholder="Buscar por registro, campo alterado, valor De/Para ou usuário..."
                    value={logAltSearch}
                    onChange={(e) => {
                      setLogAltSearch(e.target.value);
                      setLogAltPage(1);
                    }}
                    className="pl-9 h-9 text-xs bg-background"
                  />
                </div>
                <div className="sm:col-span-3">
                  <select
                    value={logAltTabela}
                    onChange={(e) => {
                      setLogAltTabela(e.target.value);
                      setLogAltPage(1);
                    }}
                    className="h-9 w-full rounded-md border border-input bg-background px-2.5 text-xs shadow-2xs focus:outline-none focus:ring-1 focus:ring-primary cursor-pointer"
                  >
                    <option value="TODAS">Todos os Módulos / Cadastros</option>
                    <option value="plano_operacional">Planejamento Agrícola</option>
                    <option value="janela_oportunidade">Janelas de Oportunidade</option>
                    <option value="fazenda">Fazendas</option>
                    <option value="talhao">Talhão Físico</option>
                    <option value="pivo_talhao">Talhão (Subdivisão)</option>
                    <option value="pivo">Pivôs Centrais</option>
                    <option value="cultura">Culturas</option>
                    <option value="variedade">Variedades</option>
                    <option value="safra">Safras</option>
                    <option value="ciclo">Ciclos</option>
                    <option value="parceiro">Parceiros</option>
                    <option value="grupo_produto">Grupos de Produto</option>
                    <option value="produto">Produtos</option>
                    <option value="operacao">Operações</option>
                    <option value="usuario">Usuários & Acessos</option>
                    <option value="grupo_permissao">Grupos de Permissões</option>
                    <option value="integracao_api">Integrações & API</option>
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <select
                    value={logAltAcao}
                    onChange={(e) => {
                      setLogAltAcao(e.target.value);
                      setLogAltPage(1);
                    }}
                    className="h-9 w-full rounded-md border border-input bg-background px-2.5 text-xs shadow-2xs focus:outline-none focus:ring-1 focus:ring-primary cursor-pointer"
                  >
                    <option value="TODAS">Todas as Ações</option>
                    <option value="CREATE">Inclusão</option>
                    <option value="UPDATE">Alteração</option>
                    <option value="DELETE">Exclusão</option>
                    <option value="STATUS_CHANGE">Transição de Status / Comando</option>
                    <option value="SYNC">Sincronização API</option>
                  </select>
                </div>
                <div className="sm:col-span-3">
                  <select
                    value={logAltUsuario}
                    onChange={(e) => {
                      setLogAltUsuario(e.target.value);
                      setLogAltPage(1);
                    }}
                    className="h-9 w-full rounded-md border border-input bg-background px-2.5 text-xs shadow-2xs focus:outline-none focus:ring-1 focus:ring-primary cursor-pointer"
                  >
                    <option value="TODOS">Todos os Colaboradores</option>
                    {users.map((u) => (
                      <option key={u.id} value={String(u.id)}>
                        {u.first_name ? `${u.first_name} ${u.last_name || ""}` : u.username} ({u.email})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[11px] font-medium text-muted-foreground">De:</span>
                    <Input
                      type="date"
                      value={logAltDataInicio}
                      onChange={(e) => {
                        setLogAltDataInicio(e.target.value);
                        setLogAltPage(1);
                      }}
                      className="h-8 text-xs w-36 bg-background"
                    />
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="text-[11px] font-medium text-muted-foreground">Até:</span>
                    <Input
                      type="date"
                      value={logAltDataFim}
                      onChange={(e) => {
                        setLogAltDataFim(e.target.value);
                        setLogAltPage(1);
                      }}
                      className="h-8 text-xs w-36 bg-background"
                    />
                  </div>
                  {(logAltSearch ||
                    logAltTabela !== "TODAS" ||
                    logAltAcao !== "TODAS" ||
                    logAltUsuario !== "TODOS" ||
                    logAltDataInicio ||
                    logAltDataFim) && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          setLogAltSearch("");
                          setLogAltTabela("TODAS");
                          setLogAltAcao("TODAS");
                          setLogAltUsuario("TODOS");
                          setLogAltDataInicio("");
                          setLogAltDataFim("");
                          setLogAltPage(1);
                        }}
                        className="h-8 text-xs text-muted-foreground hover:text-foreground cursor-pointer"
                      >
                        Limpar Filtros
                      </Button>
                    )}
                </div>

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={isExportingLogAlt}
                  onClick={handleExportLogsAlteracoesCsv}
                  className="h-8 text-xs cursor-pointer gap-1.5 font-semibold"
                >
                  {isExportingLogAlt ? <Loader2 className="size-3.5 animate-spin" /> : <Download className="size-3.5" />}
                  Exportar CSV
                </Button>
              </div>
            </CardContent>
          </Card>

          {/* Tabela de Log de Alterações */}
          <Card className="border-border shadow-2xs overflow-hidden">
            <CardHeader className="py-3 px-4 border-b border-border/60 bg-muted/20">
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle className="text-sm font-bold">
                    Histórico de Alterações no Sistema (Trilha de Auditoria)
                  </CardTitle>
                  <CardDescription className="text-xs">
                    {logAltTotal.toLocaleString("pt-BR")} registro(s) encontrado(s) no histórico completo. Clique em{" "}
                    <strong className="text-foreground">Ver Detalhes</strong> para inspecionar o comparativo completo de campos (Antes e Depois).
                  </CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent className="p-0">
              {isLoading || isLoadingLogAlt ? (
                <div className="flex items-center justify-center py-12 text-muted-foreground gap-2">
                  <Loader2 className="size-5 animate-spin text-primary" />
                  <span className="text-sm">Carregando trilha de auditoria...</span>
                </div>
              ) : logsAlteracoes.length === 0 ? (
                <div className="py-12 text-center text-muted-foreground text-sm">
                  Nenhuma alteração encontrada para os filtros selecionados.
                </div>
              ) : (
                <>
                <DataTablePagination
                  currentPage={logAltPage}
                  totalPages={logAltTotalPages}
                  pageSize={logAltPageSize}
                  totalItems={logAltTotal}
                  pageSizeOptions={[25, 50, 100, 200]}
                  onPageChange={setLogAltPage}
                  onPageSizeChange={(size) => {
                    setLogAltPageSize(size);
                    setLogAltPage(1);
                  }}
                  itemName="alterações"
                  position="top"
                />
                <div className="overflow-x-auto w-full">
                  <table className="w-full text-left text-xs min-w-[980px]">
                    <thead className="bg-muted/50 text-[11px] font-semibold uppercase text-muted-foreground border-b border-border">
                      <tr>
                        <SortableTh columnKey="data_hora" sortKey={logAltSortKey} sortDir={logAltSortDir} onSort={toggleLogAltSort} className="py-3 px-4 w-36 whitespace-nowrap">
                          Data / Hora
                        </SortableTh>
                        <SortableTh columnKey="usuario" sortKey={logAltSortKey} sortDir={logAltSortDir} onSort={toggleLogAltSort} className="py-3 px-4 w-48">
                          Usuário
                        </SortableTh>
                        <SortableTh columnKey="modulo" sortKey={logAltSortKey} sortDir={logAltSortDir} onSort={toggleLogAltSort} className="py-3 px-4 w-36">
                          Módulo
                        </SortableTh>
                        <SortableTh columnKey="acao" sortKey={logAltSortKey} sortDir={logAltSortDir} onSort={toggleLogAltSort} align="center" className="py-3 px-4 w-28 text-center">
                          Ação
                        </SortableTh>
                        <SortableTh columnKey="registro" sortKey={logAltSortKey} sortDir={logAltSortDir} onSort={toggleLogAltSort} className="py-3 px-4 min-w-[300px]">
                          Registro & O que foi alterado (De &rarr; Para)
                        </SortableTh>
                        <th className="py-3 px-4 w-36 text-right whitespace-nowrap">Detalhes</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/70">
                      {sortedLogsAlteracoes.map((entry) => {
                        const { nome, email } = getUsuarioLabelFromLog(entry);
                        const regNome = getRegistroNomeFromLog(entry);
                        const altList = extractAlteracoesFromLog(entry);
                        const isCreate = entry.acao === "CREATE";
                        const isDelete = entry.acao === "DELETE";
                        const isSync = entry.acao.includes("SYNC");

                        const badgeClass = isCreate
                          ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                          : isDelete
                            ? "border-destructive/30 bg-destructive/10 text-destructive"
                            : isSync
                              ? "border-purple-500/30 bg-purple-500/10 text-purple-600 dark:text-purple-400"
                              : "border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-400";

                        return (
                          <tr key={entry.id} className="hover:bg-muted/25 transition-colors align-top">
                            <td className="py-3 px-4 whitespace-nowrap font-mono text-[11px] text-muted-foreground">
                              <div className="flex items-center gap-1.5 text-foreground font-medium">
                                <Clock className="size-3 text-primary shrink-0" />
                                <span>{formatDateTimeLog(entry.criado_em)}</span>
                              </div>
                              {getIpFromLog(entry) && (
                                <div className="text-[10px] text-muted-foreground mt-0.5">
                                  IP: {getIpFromLog(entry)}
                                </div>
                              )}
                            </td>
                            <td className="py-3 px-4">
                              <div className="font-semibold text-foreground">{nome}</div>
                              {email && (
                                <div className="text-[11px] text-muted-foreground font-mono truncate max-w-[200px]">
                                  {email}
                                </div>
                              )}
                            </td>
                            <td className="py-3 px-4">
                              <span className="font-medium text-foreground">
                                {entry.tabela_display || entry.tabela}
                              </span>
                            </td>
                            <td className="py-3 px-4 text-center">
                              <Badge variant="outline" className={`text-[10px] font-bold ${badgeClass}`}>
                                {entry.acao_display || entry.acao}
                              </Badge>
                            </td>
                            <td className="py-3 px-4 space-y-1.5">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="font-semibold text-foreground">
                                  {regNome}
                                </span>
                                {entry.detalhes?.resumo && (
                                  <span className="text-[11px] text-muted-foreground">
                                    — {entry.detalhes.resumo}
                                  </span>
                                )}
                              </div>

                              {altList.length > 0 ? (
                                <div className="flex flex-wrap gap-1.5 pt-0.5">
                                  {altList.slice(0, 4).map((chg, idx) => {
                                    const deText = formatAuditValue(chg.de);
                                    const paraText = formatAuditValue(chg.para);
                                    return (
                                      <div
                                        key={`${chg.campo}-${idx}`}
                                        className="inline-flex items-center gap-1 rounded-md border border-border/80 bg-muted/40 px-2 py-0.5 text-[11px]"
                                      >
                                        <span className="font-semibold text-foreground">
                                          {chg.rotulo || chg.campo}:
                                        </span>
                                        {!isCreate && !isDelete && deText !== "—" && (
                                          <>
                                            <span className="line-through text-rose-600/80 dark:text-rose-400/80 max-w-[140px] truncate" title={deText}>
                                              {deText}
                                            </span>
                                            <ArrowRight className="size-2.5 text-muted-foreground shrink-0" />
                                          </>
                                        )}
                                        <span className="font-medium text-emerald-700 dark:text-emerald-400 max-w-[180px] truncate" title={isDelete ? deText : paraText}>
                                          {isDelete ? deText : paraText}
                                        </span>
                                      </div>
                                    );
                                  })}
                                  {altList.length > 4 && (
                                    <span className="inline-flex items-center rounded-md bg-primary/10 px-2 py-0.5 text-[10px] font-semibold text-primary">
                                      +{altList.length - 4} campo(s)
                                    </span>
                                  )}
                                </div>
                              ) : null}

                              {entry.detalhes?.justificativa_alteracao && (
                                <div className="mt-1.5 flex items-start gap-1.5 rounded-md border border-amber-500/30 bg-amber-500/10 px-2.5 py-1.5 text-[11px] text-amber-950 dark:text-amber-200">
                                  <MessageSquareText className="size-3.5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                                  <div className="min-w-0 leading-snug">
                                    <span className="font-bold mr-1">Justificativa:</span>
                                    <span className="break-words">{String(entry.detalhes.justificativa_alteracao)}</span>
                                  </div>
                                </div>
                              )}
                            </td>
                            <td className="py-3 px-4 text-right whitespace-nowrap w-36">
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => setSelectedAuditLog(entry)}
                                className="h-7 px-2.5 text-xs cursor-pointer gap-1 font-medium whitespace-nowrap shrink-0"
                              >
                                <Eye className="size-3.5" />
                                Ver Detalhes
                              </Button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                <DataTablePagination
                  currentPage={logAltPage}
                  totalPages={logAltTotalPages}
                  pageSize={logAltPageSize}
                  totalItems={logAltTotal}
                  pageSizeOptions={[25, 50, 100, 200]}
                  onPageChange={setLogAltPage}
                  onPageSizeChange={(size) => {
                    setLogAltPageSize(size);
                    setLogAltPage(1);
                  }}
                  itemName="alterações"
                  position="bottom"
                />
                </>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 5: Log de Acesso (Logins, Logouts e Tentativas Negadas) */}
        <TabsContent value="logs_acessos" className="space-y-4">
          {/* Cards de Resumo de Acessos */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <Card className="border-border shadow-2xs">
              <CardContent className="p-4 flex items-center justify-between">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Total de Eventos
                  </p>
                  <p className="text-2xl font-bold text-foreground mt-0.5">
                    {(logAccSummary.total ?? logAccTotal).toLocaleString("pt-BR")}
                  </p>
                </div>
                <div className="size-9 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
                  <History className="size-4" />
                </div>
              </CardContent>
            </Card>
            <Card className="border-border shadow-2xs">
              <CardContent className="p-4 flex items-center justify-between">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Logins Microsoft 365
                  </p>
                  <p className="text-2xl font-bold text-blue-600 dark:text-blue-400 mt-0.5">
                    {(logAccSummary.login_azure_365 ?? 0).toLocaleString("pt-BR")}
                  </p>
                </div>
                <div className="size-9 rounded-lg bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center">
                  <LogIn className="size-4" />
                </div>
              </CardContent>
            </Card>
            <Card className="border-border shadow-2xs">
              <CardContent className="p-4 flex items-center justify-between">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Logins Locais / Logouts
                  </p>
                  <p className="text-2xl font-bold text-emerald-600 dark:text-emerald-400 mt-0.5">
                    {(logAccSummary.login_local_logout ?? 0).toLocaleString("pt-BR")}
                  </p>
                </div>
                <div className="size-9 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                  <LogOut className="size-4" />
                </div>
              </CardContent>
            </Card>
            <Card className="border-border shadow-2xs">
              <CardContent className="p-4 flex items-center justify-between">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Acessos Negados
                  </p>
                  <p className="text-2xl font-bold text-rose-600 dark:text-rose-400 mt-0.5">
                    {(logAccSummary.acessos_negados ?? 0).toLocaleString("pt-BR")}
                  </p>
                </div>
                <div className="size-9 rounded-lg bg-rose-500/10 text-rose-600 dark:text-rose-400 flex items-center justify-center">
                  <Ban className="size-4" />
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Barra de Filtros do Log de Acesso */}
          <Card className="border-border shadow-2xs">
            <CardContent className="p-4 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                <div className="relative sm:col-span-5">
                  <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    type="text"
                    placeholder="Buscar por colaborador, e-mail, endereço IP, navegador ou motivo..."
                    value={logAccSearch}
                    onChange={(e) => {
                      setLogAccSearch(e.target.value);
                      setLogAccPage(1);
                    }}
                    className="pl-9 h-9 text-xs bg-background"
                  />
                </div>
                <div className="sm:col-span-3">
                  <select
                    value={logAccAcao}
                    onChange={(e) => {
                      setLogAccAcao(e.target.value);
                      setLogAccPage(1);
                    }}
                    className="h-9 w-full rounded-md border border-input bg-background px-2.5 text-xs shadow-2xs focus:outline-none focus:ring-1 focus:ring-primary cursor-pointer"
                  >
                    <option value="TODAS">Todos os Eventos de Acesso</option>
                    <option value="LOGIN_AZURE_365">Login Microsoft 365 (SSO)</option>
                    <option value="LOGIN_SUCESSO">Login Local Autorizado</option>
                    <option value="LOGOUT">Logout (Encerramento de Sessão)</option>
                    <option value="LOGIN_NEGADO">Tentativas de Acesso Negadas / Bloqueadas</option>
                  </select>
                </div>
                <div className="sm:col-span-4">
                  <select
                    value={logAccUsuario}
                    onChange={(e) => {
                      setLogAccUsuario(e.target.value);
                      setLogAccPage(1);
                    }}
                    className="h-9 w-full rounded-md border border-input bg-background px-2.5 text-xs shadow-2xs focus:outline-none focus:ring-1 focus:ring-primary cursor-pointer"
                  >
                    <option value="TODOS">Todos os Colaboradores</option>
                    {users.map((u) => (
                      <option key={u.id} value={String(u.id)}>
                        {u.first_name ? `${u.first_name} ${u.last_name || ""}` : u.username} ({u.email})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[11px] font-medium text-muted-foreground">De:</span>
                    <Input
                      type="date"
                      value={logAccDataInicio}
                      onChange={(e) => {
                        setLogAccDataInicio(e.target.value);
                        setLogAccPage(1);
                      }}
                      className="h-8 text-xs w-36 bg-background"
                    />
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="text-[11px] font-medium text-muted-foreground">Até:</span>
                    <Input
                      type="date"
                      value={logAccDataFim}
                      onChange={(e) => {
                        setLogAccDataFim(e.target.value);
                        setLogAccPage(1);
                      }}
                      className="h-8 text-xs w-36 bg-background"
                    />
                  </div>
                  {(logAccSearch ||
                    logAccAcao !== "TODAS" ||
                    logAccUsuario !== "TODOS" ||
                    logAccDataInicio ||
                    logAccDataFim) && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          setLogAccSearch("");
                          setLogAccAcao("TODAS");
                          setLogAccUsuario("TODOS");
                          setLogAccDataInicio("");
                          setLogAccDataFim("");
                          setLogAccPage(1);
                        }}
                        className="h-8 text-xs text-muted-foreground hover:text-foreground cursor-pointer"
                      >
                        Limpar Filtros
                      </Button>
                    )}
                </div>

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={isExportingLogAcc}
                  onClick={handleExportLogsAcessosCsv}
                  className="h-8 text-xs cursor-pointer gap-1.5 font-semibold"
                >
                  {isExportingLogAcc ? <Loader2 className="size-3.5 animate-spin" /> : <Download className="size-3.5" />}
                  Exportar CSV
                </Button>
              </div>
            </CardContent>
          </Card>

          {/* Tabela de Log de Acesso */}
          <Card className="border-border shadow-2xs overflow-hidden">
            <CardHeader className="py-3 px-4 border-b border-border/60 bg-muted/20">
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle className="text-sm font-bold">
                    Histórico de Acessos ao Sistema
                  </CardTitle>
                  <CardDescription className="text-xs">
                    {logAccTotal.toLocaleString("pt-BR")} evento(s) de autenticação e sessão encontrado(s) no histórico completo.
                  </CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent className="p-0">
              {isLoading || isLoadingLogAcc ? (
                <div className="flex items-center justify-center py-12 text-muted-foreground gap-2">
                  <Loader2 className="size-5 animate-spin text-primary" />
                  <span className="text-sm">Carregando histórico de acessos...</span>
                </div>
              ) : logsAcessos.length === 0 ? (
                <div className="py-12 text-center text-muted-foreground text-sm">
                  Nenhum evento de acesso encontrado com os filtros selecionados.
                </div>
              ) : (
                <>
                <DataTablePagination
                  currentPage={logAccPage}
                  totalPages={logAccTotalPages}
                  pageSize={logAccPageSize}
                  totalItems={logAccTotal}
                  pageSizeOptions={[25, 50, 100, 200]}
                  onPageChange={setLogAccPage}
                  onPageSizeChange={(size) => {
                    setLogAccPageSize(size);
                    setLogAccPage(1);
                  }}
                  itemName="eventos de acesso"
                  position="top"
                />
                <div className="overflow-x-auto w-full">
                  <table className="w-full text-left text-xs min-w-[960px]">
                    <thead className="bg-muted/50 text-[11px] font-semibold uppercase text-muted-foreground border-b border-border">
                      <tr>
                        <SortableTh columnKey="data_hora" sortKey={logAccSortKey} sortDir={logAccSortDir} onSort={toggleLogAccSort} className="py-3 px-4 w-40 whitespace-nowrap">
                          Data / Hora
                        </SortableTh>
                        <SortableTh columnKey="colaborador" sortKey={logAccSortKey} sortDir={logAccSortDir} onSort={toggleLogAccSort} className="py-3 px-4 w-52">
                          Colaborador / E-mail
                        </SortableTh>
                        <SortableTh columnKey="evento" sortKey={logAccSortKey} sortDir={logAccSortDir} onSort={toggleLogAccSort} align="center" className="py-3 px-4 w-36 text-center whitespace-nowrap">
                          Evento de Acesso
                        </SortableTh>
                        <SortableTh columnKey="metodo" sortKey={logAccSortKey} sortDir={logAccSortDir} onSort={toggleLogAccSort} className="py-3 px-4 w-36 whitespace-nowrap">
                          Método
                        </SortableTh>
                        <SortableTh columnKey="ip" sortKey={logAccSortKey} sortDir={logAccSortDir} onSort={toggleLogAccSort} className="py-3 px-4 w-32 whitespace-nowrap">
                          Endereço IP
                        </SortableTh>
                        <SortableTh columnKey="dispositivo" sortKey={logAccSortKey} sortDir={logAccSortDir} onSort={toggleLogAccSort} className="py-3 px-4 min-w-[180px]">
                          Navegador / Dispositivo
                        </SortableTh>
                        <SortableTh columnKey="status_obs" sortKey={logAccSortKey} sortDir={logAccSortDir} onSort={toggleLogAccSort} className="py-3 px-4 min-w-[160px]">
                          Status / Observação
                        </SortableTh>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/70">
                      {sortedLogsAcessos.map((entry) => {
                        const { nome, email } = getUsuarioLabelFromLog(entry);
                        const det = entry.detalhes || {};
                        const isDenied =
                          entry.acao.startsWith("LOGIN_NEGADO") || det.status_acesso === "NEGADO";
                        const isLogout = entry.acao === "LOGOUT";
                        const isAzure = entry.acao === "LOGIN_AZURE_365";

                        const badgeClass = isDenied
                          ? "border-destructive/40 bg-destructive/10 text-destructive"
                          : isLogout
                            ? "border-border bg-muted text-muted-foreground"
                            : isAzure
                              ? "border-blue-500/40 bg-blue-500/10 text-blue-600 dark:text-blue-400"
                              : "border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400";

                        return (
                          <tr key={entry.id} className="hover:bg-muted/25 transition-colors">
                            <td className="py-3 px-4 whitespace-nowrap font-mono text-[11px]">
                              <div className="flex items-center gap-1.5 text-foreground font-medium">
                                <Clock className="size-3 text-primary shrink-0" />
                                <span>{formatDateTimeLog(entry.criado_em)}</span>
                              </div>
                            </td>
                            <td className="py-3 px-4">
                              <div className="font-semibold text-foreground">{nome}</div>
                              {email && (
                                <div className="text-[11px] text-muted-foreground font-mono">
                                  {email}
                                </div>
                              )}
                            </td>
                            <td className="py-3 px-4 text-center">
                              <Badge variant="outline" className={`text-[10px] font-bold ${badgeClass}`}>
                                {entry.acao_display || entry.acao}
                              </Badge>
                            </td>
                            <td className="py-3 px-4 text-muted-foreground font-medium">
                              {det.metodo ||
                                (isAzure
                                  ? "Microsoft 365 (SSO)"
                                  : isLogout
                                    ? "Encerramento de Sessão"
                                    : "Credenciais Locais")}
                            </td>
                            <td className="py-3 px-4 font-mono text-[11px] text-foreground">
                              {getIpFromLog(entry) || "—"}
                            </td>
                            <td className="py-3 px-4">
                              <div
                                className="flex items-center gap-1.5 text-foreground"
                                title={det.user_agent || ""}
                              >
                                <Monitor className="size-3.5 text-muted-foreground shrink-0" />
                                <span>{det.dispositivo || "Navegador Web"}</span>
                              </div>
                            </td>
                            <td className="py-3 px-4">
                              {isDenied ? (
                                <span className="text-destructive font-medium">
                                  {det.motivo || "Acesso negado"}
                                </span>
                              ) : (
                                <span className="text-emerald-600 dark:text-emerald-400 font-medium">
                                  {det.resumo || (isLogout ? "Sessão finalizada" : "Acesso autorizado")}
                                </span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                <DataTablePagination
                  currentPage={logAccPage}
                  totalPages={logAccTotalPages}
                  pageSize={logAccPageSize}
                  totalItems={logAccTotal}
                  pageSizeOptions={[25, 50, 100, 200]}
                  onPageChange={setLogAccPage}
                  onPageSizeChange={(size) => {
                    setLogAccPageSize(size);
                    setLogAccPage(1);
                  }}
                  itemName="eventos de acesso"
                  position="bottom"
                />
                </>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* =====================================================================
          MODAL DE CADASTRO / EDIÇÃO DE USUÁRIO (MICROSOFT 365 — SEM SENHA)
         ===================================================================== */}
      <Dialog open={isUserModalOpen} onOpenChange={setIsUserModalOpen}>
        <DialogContent className="sm:max-w-3xl max-w-3xl max-h-[92vh] overflow-y-auto p-5 sm:p-6">
          <DialogHeader>
            <DialogTitle>
              {editingUser ? `Editar Colaborador: @${editingUser.username}` : "Novo Colaborador"}
            </DialogTitle>
            <DialogDescription className="text-xs">
              Pré-cadastro corporativo integrado ao Active Directory. O usuário utilizará a conta corporativa para login.
            </DialogDescription>
          </DialogHeader>

          {userModalError && (
            <Alert variant="destructive" className="py-2 text-xs">
              <AlertTriangle className="size-3.5 inline mr-1" />
              {userModalError}
            </Alert>
          )}

          {azureSearchResult?.found && (
            <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-800 dark:text-emerald-300 space-y-1">
              <div className="flex items-center gap-1.5 font-semibold">
                <Check className="size-4 text-emerald-600" />
                <span>Colaborador verificado no Active Directory</span>
              </div>
              <p className="text-[11px] text-emerald-700 dark:text-emerald-400">
                Dados oficiais importados: {azureSearchResult.displayName} ({azureSearchResult.jobTitle || "Sem cargo"}) — {azureSearchResult.department || "Geral"}.
              </p>
            </div>
          )}

          <form onSubmit={handleSaveUser} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="form-email" className="text-xs font-semibold">
                E-mail Corporativo*
              </Label>
              <div className="flex gap-2">
                <Input
                  id="form-email"
                  type="email"
                  required
                  value={formEmail}
                  onChange={(e) => setFormEmail(e.target.value)}
                  placeholder="colaborador@grupofarroupilha.com"
                  className="h-9 text-xs"
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleLookupAzureUser}
                  disabled={isSearchingAzure || !formEmail.trim()}
                  className="h-9 shrink-0 gap-1.5 text-xs font-semibold cursor-pointer"
                  title="Buscar dados do colaborador no Azure AD"
                >
                  {isSearchingAzure ? (
                    <Loader2 className="size-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="size-3.5 text-primary" />
                  )}
                  Buscar no AD
                </Button>
              </div>
              <p className="text-[10px] text-muted-foreground">
                Ao clicar em "Buscar no AD", o sistema preenche automaticamente o nome, cargo e departamento do Microsoft Graph.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="form-first-name" className="text-xs font-semibold">
                  Nome*
                </Label>
                <Input
                  id="form-first-name"
                  required
                  value={formFirstName}
                  onChange={(e) => setFormFirstName(e.target.value)}
                  placeholder="Ex: Carlos"
                  className="h-9 text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="form-last-name" className="text-xs font-semibold">
                  Sobrenome
                </Label>
                <Input
                  id="form-last-name"
                  value={formLastName}
                  onChange={(e) => setFormLastName(e.target.value)}
                  placeholder="Ex: Silveira"
                  className="h-9 text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="form-grupo" className="text-xs font-semibold">
                  Grupo de Permissões*
                </Label>
                <select
                  id="form-grupo"
                  required
                  value={formGrupoId}
                  onChange={(e) => setFormGrupoId(e.target.value)}
                  className="h-9 w-full rounded-md border border-input bg-background px-3 text-xs shadow-sm focus:outline-none focus:ring-1 focus:ring-primary cursor-pointer"
                >
                  {grupos.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.nome}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="form-cargo" className="text-xs font-semibold">
                  Cargo
                </Label>
                <Input
                  id="form-cargo"
                  value={formCargo}
                  onChange={(e) => setFormCargo(e.target.value)}
                  placeholder="Ex: Engenheiro Agrônomo"
                  className="h-9 text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="form-departamento" className="text-xs font-semibold">
                  Departamento
                </Label>
                <Input
                  id="form-departamento"
                  value={formDepartamento}
                  onChange={(e) => setFormDepartamento(e.target.value)}
                  placeholder="Operações Agrícolas"
                  className="h-9 text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="form-empresa" className="text-xs font-semibold">
                  Empresa
                </Label>
                <Input
                  id="form-empresa"
                  value={formEmpresa}
                  onChange={(e) => setFormEmpresa(e.target.value)}
                  placeholder="Grupo Farroupilha"
                  className="h-9 text-xs"
                />
              </div>
            </div>

            {!isGrupoAdmin && farms.length > 0 && (
              <div className="space-y-2.5 border-t border-border pt-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <Label className="text-xs font-semibold">
                        Fazendas com Acesso Autorizado
                      </Label>
                      <Badge
                        variant={areAllFarmsSelected ? "default" : formSelectedFarms.length > 0 ? "secondary" : "outline"}
                        className="text-[10px] font-semibold"
                      >
                        {areAllFarmsSelected
                          ? "Todas selecionadas"
                          : `${formSelectedFarms.length} de ${farms.length} selecionadas`}
                      </Badge>
                    </div>
                    <p className="text-[11px] text-muted-foreground mt-0.5">
                      Defina quais fazendas este colaborador poderá visualizar e operar.
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={areAllFarmsSelected ? handleDeselectAllFarms : handleSelectAllFarms}
                      className="h-7 px-2.5 text-xs font-medium cursor-pointer"
                    >
                      {areAllFarmsSelected ? "Desmarcar Tudo" : "Selecionar Tudo"}
                    </Button>
                    {formSelectedFarms.length > 0 && !areAllFarmsSelected && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={handleDeselectAllFarms}
                        className="h-7 px-2 text-xs text-muted-foreground hover:text-foreground cursor-pointer"
                      >
                        Limpar
                      </Button>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2 max-h-48 overflow-y-auto rounded-lg border border-border bg-muted/20 p-2.5">
                  {farms.map((farm) => {
                    const isSelected = formSelectedFarms.includes(farm.id);
                    return (
                      <button
                        key={farm.id}
                        type="button"
                        onClick={() => handleToggleFarm(farm.id)}
                        className={`flex items-center gap-2.5 p-2 rounded-md border text-left text-xs transition-all cursor-pointer ${isSelected
                            ? "border-primary/50 bg-primary/10 text-foreground font-medium shadow-xs ring-1 ring-primary/20"
                            : "border-border/60 bg-background/80 text-muted-foreground hover:text-foreground hover:border-border hover:bg-muted/50"
                          }`}
                      >
                        <div
                          className={`size-4 rounded flex items-center justify-center shrink-0 border transition-colors ${isSelected
                              ? "bg-primary border-primary text-primary-foreground"
                              : "border-muted-foreground/40 bg-background"
                            }`}
                        >
                          {isSelected && <Check className="size-3 stroke-[3]" />}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="truncate font-medium text-foreground">{farm.nome}</div>
                          {farm.filial || farm.codigo ? (
                            <div className="text-[10px] text-muted-foreground truncate">
                              {farm.codigo ? `Cód: ${farm.codigo}` : ""} {farm.filial ? `${farm.codigo ? "• " : ""}Cód. Fazenda: ${farm.filial}` : ""}
                            </div>
                          ) : null}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="flex items-center gap-2 border-t border-border pt-3">
              <input
                type="checkbox"
                id="form-ativo"
                checked={formAtivo}
                onChange={(e) => setFormAtivo(e.target.checked)}
                className="rounded border-input text-primary focus:ring-primary cursor-pointer"
              />
              <Label htmlFor="form-ativo" className="text-xs font-semibold cursor-pointer">
                Colaborador Ativo no Cockpit Agrícola
              </Label>
            </div>

            <DialogFooter className="pt-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setIsUserModalOpen(false)}
                disabled={isSubmittingUser}
                className="cursor-pointer"
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={isSubmittingUser}
                className="cursor-pointer font-semibold gap-1.5"
              >
                {isSubmittingUser ? (
                  <>
                    <Loader2 className="size-3.5 animate-spin" />
                    Salvando...
                  </>
                ) : editingUser ? (
                  "Salvar Alterações"
                ) : (
                  "Concluir Cadastro"
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* =====================================================================
          MODAL DE GRUPO DE PERMISSÕES POR TELA
         ===================================================================== */}
      <Dialog open={isGrupoModalOpen} onOpenChange={setIsGrupoModalOpen}>
        <DialogContent className="sm:max-w-5xl max-w-5xl max-h-[92vh] overflow-y-auto p-5 sm:p-6">
          <DialogHeader>
            <DialogTitle>
              {editingGrupo ? `Editar Grupo de Permissões: ${editingGrupo.nome}` : "Novo Grupo de Permissões"}
            </DialogTitle>
            <DialogDescription className="text-xs">
              Defina as permissões de acesso para cada uma das {modulosDisponiveis.length} telas do sistema: visualização, inclusão, alteração e exclusão.
            </DialogDescription>
          </DialogHeader>

          {grupoModalError && (
            <Alert variant="destructive" className="py-2 text-xs">
              <AlertTriangle className="size-3.5 inline mr-1" />
              {grupoModalError}
            </Alert>
          )}

          <form onSubmit={handleSaveGrupo} className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-end">
              <div className="space-y-1.5 sm:col-span-4">
                <Label htmlFor="grupo-nome" className="text-xs font-semibold">
                  Nome do Grupo *
                </Label>
                <Input
                  id="grupo-nome"
                  required
                  value={grupoNome}
                  onChange={(e) => setGrupoNome(e.target.value)}
                  placeholder="Ex: Planejamento Agrícola / Operação"
                  className="h-9 text-xs"
                />
              </div>

              <div className="space-y-1.5 sm:col-span-4">
                <Label htmlFor="grupo-descricao" className="text-xs font-semibold">
                  Descrição
                </Label>
                <Input
                  id="grupo-descricao"
                  value={grupoDescricao}
                  onChange={(e) => setGrupoDescricao(e.target.value)}
                  placeholder="Finalidade e escopo de atuação do grupo"
                  className="h-9 text-xs"
                />
              </div>

              {/* Cor do Grupo (igual ao cadastro de Parceiros) */}
              <div className="space-y-1.5 sm:col-span-4 min-w-0">
                <div className="flex items-center justify-between">
                  <Label className="text-xs font-semibold flex items-center gap-1.5">
                    <Palette className="size-3.5 text-primary" />
                    Cor do Grupo *
                  </Label>
                  <div className="flex items-center gap-1.5">
                    <span
                      className="size-3 rounded-full border border-black/20 shadow-xs"
                      style={{ backgroundColor: grupoCor }}
                    />
                    <span className="font-mono text-[11px] font-semibold text-foreground uppercase">
                      {grupoCor}
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-2 min-w-0">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setIsGrupoColorPickerOpen(true)}
                    className="h-9 px-2.5 gap-1.5 text-xs font-medium cursor-pointer shadow-xs border-border/80 hover:bg-muted/60 shrink-0"
                    title="Abrir seletor avançado de cor"
                  >
                    <span
                      className="size-3.5 rounded-sm border border-black/20 shadow-xs shrink-0"
                      style={{ backgroundColor: grupoCor }}
                    />
                    <span className="font-mono uppercase font-semibold text-foreground">{grupoCor}</span>
                    <Palette className="size-3.5 text-muted-foreground" />
                  </Button>
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => setIsGrupoColorPickerOpen(true)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        setIsGrupoColorPickerOpen(true);
                      }
                    }}
                    className="flex-1 min-w-0 h-9 rounded-md border px-2.5 flex items-center justify-between gap-1.5 text-xs font-semibold shadow-xs transition-all hover:opacity-90 cursor-pointer select-none overflow-hidden"
                    style={{
                      backgroundColor: `${grupoCor}20`,
                      borderColor: grupoCor,
                      color: grupoCor,
                    }}
                    title="Clique para abrir o seletor de cor"
                  >
                    <span className="truncate min-w-0 flex-1 flex items-center gap-1">
                      <Shield className="size-3 shrink-0" />
                      <span className="truncate">{grupoNome || "GRUPO"}</span>
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Checkbox Administrador Padrão */}
            <div className="rounded-lg border border-border bg-muted/30 p-3 flex items-center justify-between">
              <div>
                <Label htmlFor="grupo-is-admin" className="text-xs font-semibold cursor-pointer block">
                  Acesso Total Irrestrito (Perfil Administrador)
                </Label>
                <p className="text-[11px] text-muted-foreground">
                  Se marcado, os usuários deste grupo terão acesso irrestrito a todas as telas, ações e fazendas do sistema.
                </p>
              </div>
              <input
                type="checkbox"
                id="grupo-is-admin"
                checked={grupoIsAdmin}
                onChange={(e) => setGrupoIsAdmin(e.target.checked)}
                className="size-4 rounded border-input text-primary focus:ring-primary cursor-pointer"
              />
            </div>

            {/* Matriz de Permissões por Tela */}
            {!grupoIsAdmin && (
              <div className="space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-foreground">
                    Matriz de Permissões por Tela ({modulosDisponiveis.length} telas)
                  </h3>
                  <div className="flex flex-wrap gap-1.5">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        handleSetAllInColumn("pode_acessar_tela", true);
                        handleSetAllInColumn("pode_incluir", false);
                        handleSetAllInColumn("pode_alterar", false);
                        handleSetAllInColumn("pode_excluir", false);
                        handleSetAllInColumn("pode_sincronizar", false);
                      }}
                      className="h-7 text-[11px] cursor-pointer"
                    >
                      Apenas Visualização
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        handleSetAllInColumn("pode_acessar_tela", true);
                        handleSetAllInColumn("pode_incluir", true);
                        handleSetAllInColumn("pode_alterar", true);
                        handleSetAllInColumn("pode_excluir", false);
                        handleSetAllInColumn("pode_sincronizar", false);
                      }}
                      className="h-7 text-[11px] cursor-pointer"
                    >
                      Incluir + Alterar (Sem Excluir)
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        handleSetAllInColumn("pode_acessar_tela", true);
                        handleSetAllInColumn("pode_incluir", true);
                        handleSetAllInColumn("pode_alterar", true);
                        handleSetAllInColumn("pode_excluir", true);
                        handleSetAllInColumn("pode_sincronizar", true);
                      }}
                      className="h-7 text-[11px] cursor-pointer"
                    >
                      Liberar Tudo
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        handleSetAllInColumn("pode_acessar_tela", false);
                      }}
                      className="h-7 text-[11px] text-muted-foreground cursor-pointer"
                    >
                      Desmarcar Tudo
                    </Button>
                  </div>
                </div>

                <div className="overflow-x-auto rounded-lg border border-border">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-muted/50 text-[11px] font-semibold text-muted-foreground uppercase border-b border-border">
                      <tr>
                        <th className="py-2.5 px-3">Tela do Sistema</th>
                        <th className="py-2.5 px-3 text-center">
                          <button
                            type="button"
                            onClick={() => handleSetAllInColumn("pode_acessar_tela", true)}
                            className="hover:underline font-bold text-emerald-700 dark:text-emerald-400 cursor-pointer"
                            title="Marcar visualização em todas as telas"
                          >
                            Acessar / Visualizar
                          </button>
                        </th>
                        <th className="py-2.5 px-3 text-center">
                          <button
                            type="button"
                            onClick={() => handleSetAllInColumn("pode_incluir", true)}
                            className="hover:underline font-bold text-blue-700 dark:text-blue-400 cursor-pointer"
                            title="Marcar inclusão em todas as telas com cadastro"
                          >
                            Incluir
                          </button>
                        </th>
                        <th className="py-2.5 px-3 text-center">
                          <button
                            type="button"
                            onClick={() => handleSetAllInColumn("pode_alterar", true)}
                            className="hover:underline font-bold text-amber-700 dark:text-amber-400 cursor-pointer"
                            title="Marcar alteração em todas as telas com cadastro"
                          >
                            Alterar
                          </button>
                        </th>
                        <th className="py-2.5 px-3 text-center">
                          <button
                            type="button"
                            onClick={() => handleSetAllInColumn("pode_excluir", true)}
                            className="hover:underline font-bold text-rose-700 dark:text-rose-400 cursor-pointer"
                            title="Marcar exclusão em todas as telas com cadastro"
                          >
                            Excluir
                          </button>
                        </th>
                        <th className="py-2.5 px-3 text-center">
                          <button
                            type="button"
                            onClick={() => handleSetAllInColumn("pode_sincronizar", true)}
                            className="hover:underline font-bold text-cyan-700 dark:text-cyan-400 cursor-pointer"
                            title="Marcar sincronização em todas as telas com integração API"
                          >
                            Sincronizar
                          </button>
                        </th>
                        <th className="py-2.5 px-3 text-right">Atalho por Tela</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {modulosDisponiveis.map((m) => {
                        const perm = grupoPermissoes[m.codigo] || {
                          modulo: m.codigo,
                          pode_acessar_tela: true,
                          pode_visualizar_completo: true,
                          pode_incluir: false,
                          pode_alterar: false,
                          pode_excluir: false,
                          pode_sincronizar: false,
                        };

                        const isCadastro = m.isCadastro;
                        const suportaSync = m.suportaSincronizacao;

                        return (
                          <tr key={m.codigo} className="hover:bg-muted/20 transition-colors">
                            <td className="py-2.5 px-3">
                              <div className="flex items-center gap-2">
                                <span className="font-semibold text-foreground text-xs">{m.nome}</span>
                                <span className="text-[10px] font-mono text-muted-foreground">{m.rota}</span>
                                {!isCadastro && (
                                  <Badge
                                    variant="outline"
                                    className="text-[10px] py-0 px-1.5 font-normal text-muted-foreground border-border bg-muted/30"
                                  >
                                    Painel de Visualização (Mapa & Gantt)
                                  </Badge>
                                )}
                              </div>
                              <span className="block text-[11px] text-muted-foreground">
                                {m.subtitulo}
                              </span>
                            </td>
                            <td className="py-2.5 px-3 text-center">
                              <input
                                type="checkbox"
                                checked={perm.pode_acessar_tela}
                                onChange={() => handleTogglePermissao(m.codigo, "pode_acessar_tela")}
                                className="size-4 rounded border-input text-emerald-600 focus:ring-emerald-600 cursor-pointer"
                              />
                            </td>
                            <td className="py-2.5 px-3 text-center">
                              {isCadastro ? (
                                <input
                                  type="checkbox"
                                  checked={perm.pode_incluir}
                                  onChange={() => handleTogglePermissao(m.codigo, "pode_incluir")}
                                  className="size-4 rounded border-input text-blue-600 focus:ring-blue-600 cursor-pointer"
                                />
                              ) : (
                                <span className="text-muted-foreground/40 font-mono text-xs select-none">
                                  —
                                </span>
                              )}
                            </td>
                            <td className="py-2.5 px-3 text-center">
                              {isCadastro ? (
                                <input
                                  type="checkbox"
                                  checked={perm.pode_alterar}
                                  onChange={() => handleTogglePermissao(m.codigo, "pode_alterar")}
                                  className="size-4 rounded border-input text-amber-600 focus:ring-amber-600 cursor-pointer"
                                />
                              ) : (
                                <span className="text-muted-foreground/40 font-mono text-xs select-none">
                                  —
                                </span>
                              )}
                            </td>
                            <td className="py-2.5 px-3 text-center">
                              {isCadastro ? (
                                <input
                                  type="checkbox"
                                  checked={perm.pode_excluir}
                                  onChange={() => handleTogglePermissao(m.codigo, "pode_excluir")}
                                  className="size-4 rounded border-input text-rose-600 focus:ring-rose-600 cursor-pointer"
                                />
                              ) : (
                                <span className="text-muted-foreground/40 font-mono text-xs select-none">
                                  —
                                </span>
                              )}
                            </td>
                            <td className="py-2.5 px-3 text-center">
                              {suportaSync ? (
                                <input
                                  type="checkbox"
                                  checked={Boolean(perm.pode_sincronizar)}
                                  onChange={() => handleTogglePermissao(m.codigo, "pode_sincronizar")}
                                  className="size-4 rounded border-input text-cyan-600 focus:ring-cyan-600 cursor-pointer"
                                  title="Permite executar sincronização via API externa nesta tela"
                                />
                              ) : (
                                <span className="text-muted-foreground/40 font-mono text-xs select-none">
                                  —
                                </span>
                              )}
                            </td>
                            <td className="py-2.5 px-3 text-right">
                              <div className="inline-flex items-center gap-1">
                                {isCadastro && (
                                  <button
                                    type="button"
                                    onClick={() => handleSetRowPreset(m.codigo, "COMPLETO")}
                                    className="rounded border border-border bg-background px-1.5 py-0.5 text-[10px] font-medium hover:bg-muted cursor-pointer"
                                  >
                                    Completo
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => handleSetRowPreset(m.codigo, "LEITURA")}
                                  className="rounded border border-border bg-background px-1.5 py-0.5 text-[10px] font-medium hover:bg-muted cursor-pointer"
                                >
                                  Leitura
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleSetRowPreset(m.codigo, "BLOQUEAR")}
                                  className="rounded border border-border bg-background px-1.5 py-0.5 text-[10px] font-medium text-destructive hover:bg-destructive/10 cursor-pointer"
                                >
                                  Bloquear
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            <DialogFooter className="pt-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setIsGrupoModalOpen(false)}
                disabled={isSubmittingGrupo}
                className="cursor-pointer"
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={isSubmittingGrupo}
                className="cursor-pointer font-semibold gap-1.5"
              >
                {isSubmittingGrupo ? (
                  <>
                    <Loader2 className="size-3.5 animate-spin" />
                    Salvando Matriz...
                  </>
                ) : (
                  "Salvar Grupo e Permissões"
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* MODAL: Seletor Avançado de Cor do Grupo de Permissões */}
      <ColorPickerModal
        open={isGrupoColorPickerOpen}
        onOpenChange={setIsGrupoColorPickerOpen}
        color={grupoCor}
        onChange={setGrupoCor}
        title="Personalizar Cor do Grupo de Permissões"
        previewLabel={`Grupo: ${grupoNome || "GRUPO"}`}
      />

      {/* =====================================================================
          MODAL DE DETALHES DA ALTERAÇÃO (COMPARATIVO CAMPO A CAMPO: DE -> PARA)
         ===================================================================== */}
      <Dialog
        open={Boolean(selectedAuditLog)}
        onOpenChange={(open) => {
          if (!open) setSelectedAuditLog(null);
        }}
      >
        <DialogContent className="sm:max-w-2xl max-w-2xl max-h-[85vh] overflow-y-auto overflow-x-hidden p-5 sm:p-6">
          {selectedAuditLog && (() => {
            const { nome, email } = getUsuarioLabelFromLog(selectedAuditLog);
            const regNome = getRegistroNomeFromLog(selectedAuditLog);
            const altList = extractAlteracoesFromLog(selectedAuditLog);
            const det = (selectedAuditLog.detalhes || {}) as Record<string, any>;
            const hiddenMetaKeys = new Set([
              "ip",
              "dispositivo",
              "user_agent",
              "entidade_nome",
              "registro_nome",
              "dados_anteriores",
              "dados_novos",
              "alteracoes",
              "resumo",
              "usuario_nome",
              "usuario_email",
            ]);
            const extraSummaryEntries = Object.entries(det).filter(
              ([k, v]) => !hiddenMetaKeys.has(k) && v !== null && v !== undefined && v !== ""
            );
            const sectionTitle =
              selectedAuditLog.acao === "DELETE"
                ? `Dados do Registro Excluído (${altList.length})`
                : selectedAuditLog.acao === "CREATE"
                  ? `Dados Cadastrados (${altList.length})`
                  : `Campos Alterados (${altList.length})`;

            return (
              <div className="min-w-0 space-y-4">
                <DialogHeader>
                  <div className="flex items-center justify-between gap-2 pr-6 min-w-0">
                    <DialogTitle className="flex items-center gap-2 text-base min-w-0">
                      <FileDiff className="size-4 text-primary shrink-0" />
                      <span className="truncate">
                        Detalhes da Auditoria — {selectedAuditLog.tabela_display || selectedAuditLog.tabela}
                      </span>
                    </DialogTitle>
                    <Badge variant="outline" className="text-xs font-bold shrink-0">
                      {selectedAuditLog.acao_display || selectedAuditLog.acao}
                    </Badge>
                  </div>
                  <DialogDescription className="text-xs break-words">
                    Registro alvo: <strong className="text-foreground">{regNome}</strong>
                  </DialogDescription>
                </DialogHeader>

                {/* Metadados essenciais da operação */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-lg border border-border bg-muted/30 p-3 text-xs">
                  <div className="min-w-0">
                    <span className="text-[10px] font-semibold uppercase text-muted-foreground block">
                      Realizado por
                    </span>
                    <span className="font-semibold text-foreground block mt-0.5 truncate">{nome}</span>
                    {email && (
                      <span className="text-[11px] text-muted-foreground font-mono block truncate">
                        {email}
                      </span>
                    )}
                  </div>
                  <div className="min-w-0">
                    <span className="text-[10px] font-semibold uppercase text-muted-foreground block">
                      Data e Hora
                    </span>
                    <span className="font-mono font-medium text-foreground block mt-0.5">
                      {formatDateTimeLog(selectedAuditLog.criado_em)}
                    </span>
                  </div>
                </div>

                {/* Bloco de Justificativa (quando informada pelo usuário) */}
                {det["justificativa_alteracao"] && (
                  <div className="rounded-lg border border-amber-500/35 bg-amber-500/10 p-3.5 space-y-1.5 text-xs">
                    <div className="flex items-center gap-1.5 font-bold text-amber-900 dark:text-amber-300">
                      <MessageSquareText className="size-4 text-amber-600 dark:text-amber-400 shrink-0" />
                      <span>Justificativa Informada</span>
                    </div>
                    <p className="text-foreground whitespace-pre-wrap leading-relaxed">
                      {String(det["justificativa_alteracao"])}
                    </p>
                    {Array.isArray(det["campos_justificados"]) && det["campos_justificados"].length > 0 && (
                      <div className="pt-1 flex items-center gap-1.5 flex-wrap">
                        <span className="text-[10px] font-semibold uppercase text-muted-foreground">
                          Campos monitorados alterados:
                        </span>
                        {det["campos_justificados"].map((c: string, i: number) => (
                          <Badge
                            key={`${c}-${i}`}
                            variant="outline"
                            className="text-[10px] bg-background/80 border-amber-500/30 text-foreground"
                          >
                            {c}
                          </Badge>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* Tabela Comparativa de Campos Alterados (Anterior -> Atual) */}
                <div className="space-y-2 min-w-0">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-foreground">
                    {sectionTitle}
                  </h4>

                  {altList.length > 0 ? (
                    <div className="rounded-lg border border-border overflow-hidden">
                      <table className="w-full table-fixed text-left text-xs">
                        <thead className="bg-muted/60 text-[11px] font-semibold uppercase text-muted-foreground border-b border-border">
                          <tr>
                            <th className="py-2.5 px-3 w-[28%]">Campo</th>
                            <th className="py-2.5 px-3 w-[36%]">Valor Anterior</th>
                            <th className="py-2.5 px-3 w-[36%]">Valor Atual</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border">
                          {altList.map((chg, idx) => (
                            <tr key={`${chg.campo}-${idx}`} className="hover:bg-muted/20">
                              <td className="py-2.5 px-3 align-top break-words">
                                <div className="font-semibold text-foreground">
                                  {chg.rotulo || getAuditFieldLabel(chg.campo)}
                                </div>
                              </td>
                              <td className="py-2.5 px-3 align-top font-mono text-[11px] text-rose-600 dark:text-rose-400 bg-rose-500/5 break-words whitespace-pre-wrap">
                                {formatAuditValue(chg.de)}
                              </td>
                              <td className="py-2.5 px-3 align-top font-mono text-[11px] text-emerald-700 dark:text-emerald-400 bg-emerald-500/5 font-medium break-words whitespace-pre-wrap">
                                {formatAuditValue(chg.para)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <div className="rounded-lg border border-border bg-muted/20 p-4 text-xs text-muted-foreground space-y-2">
                      <p className="text-foreground font-medium">
                        {det["resumo"] || "Nenhuma alteração de valor registrada para este evento."}
                      </p>
                      {extraSummaryEntries.length > 0 && (
                        <div className="divide-y divide-border rounded-md border border-border bg-background">
                          {extraSummaryEntries.map(([key, val]) => (
                            <div
                              key={key}
                              className="flex items-start justify-between gap-3 px-3 py-2 text-xs"
                            >
                              <span className="font-semibold text-foreground shrink-0">
                                {getAuditFieldLabel(key)}
                              </span>
                              <span className="font-mono text-[11px] text-muted-foreground text-right break-words min-w-0">
                                {formatAuditValue(val)}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                <DialogFooter>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setSelectedAuditLog(null)}
                    className="cursor-pointer"
                  >
                    Fechar
                  </Button>
                </DialogFooter>
              </div>
            );
          })()}
        </DialogContent>
      </Dialog>

      {/* =====================================================================
          MODAL: CONFIGURAÇÃO DE JUSTIFICATIVA OBRIGATÓRIA POR CAMPO
         ===================================================================== */}
      <Dialog open={isJustConfigModalOpen} onOpenChange={setIsJustConfigModalOpen}>
        <DialogContent className="sm:max-w-3xl max-w-3xl max-h-[88vh] flex flex-col p-0 gap-0 overflow-hidden">
          <DialogHeader className="px-5 py-4 border-b border-border bg-muted/20 shrink-0">
            <DialogTitle className="flex items-center gap-2 text-base font-bold">
              <MessageSquareText className="size-4.5 text-primary" />
              Configurar Justificativa Obrigatória em Alterações
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              Habilite a exigência e marque os campos que, ao serem alterados, exigirão que o usuário informe o motivo antes de concluir o salvamento (uma única justificativa por operação).
            </DialogDescription>
          </DialogHeader>

          <div className="p-5 space-y-4 overflow-y-auto flex-1">
            {/* Switch Principal */}
            <div className="flex items-center justify-between gap-4 rounded-xl border border-border bg-card p-3.5 shadow-2xs">
              <div className="space-y-0.5">
                <p className="text-xs font-bold text-foreground">
                  Habilitar exigência de justificativa
                </p>
                <p className="text-[11px] text-muted-foreground">
                  Ativa a verificação automática ao salvar alterações em qualquer campo marcado abaixo.
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={draftJustHabilitado}
                onClick={() => setDraftJustHabilitado((prev) => !prev)}
                className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2 ${
                  draftJustHabilitado ? "bg-primary" : "bg-muted-foreground/30"
                }`}
              >
                <span
                  className={`pointer-events-none inline-block size-5 transform rounded-full bg-white shadow-sm transition-transform ${
                    draftJustHabilitado ? "translate-x-5" : "translate-x-0"
                  }`}
                />
              </button>
            </div>

            {/* Grade: Lista de Módulos (esquerda) + Checkboxes de Campos (direita) */}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-4 min-h-[340px]">
              {/* Coluna Módulos */}
              <div className="md:col-span-5 rounded-xl border border-border bg-muted/15 overflow-hidden flex flex-col">
                <div className="px-3 py-2 border-b border-border bg-muted/40 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                  Módulos / Cadastros
                </div>
                <div className="divide-y divide-border/60 overflow-y-auto max-h-[340px]">
                  {justConfig.catalogo.map((mod: AuditJustificationModuleCatalog) => {
                    const selectedCount = (draftJustModulos[mod.tabela] || []).length;
                    const isSelected = justSelectedTabela === mod.tabela;
                    return (
                      <button
                        key={mod.tabela}
                        type="button"
                        onClick={() => {
                          setJustSelectedTabela(mod.tabela);
                          setJustFieldSearch("");
                        }}
                        className={`w-full px-3 py-2.5 text-left text-xs flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                          isSelected
                            ? "bg-primary/10 text-primary font-bold"
                            : "hover:bg-muted/50 text-foreground"
                        }`}
                      >
                        <span className="truncate">{mod.nome}</span>
                        {selectedCount > 0 ? (
                          <Badge
                            variant="default"
                            className="text-[10px] h-5 px-1.5 font-mono shrink-0"
                          >
                            {selectedCount}
                          </Badge>
                        ) : (
                          <span className="text-[10px] text-muted-foreground font-mono shrink-0">
                            0
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Coluna Campos do Módulo Selecionado */}
              <div className="md:col-span-7 rounded-xl border border-border bg-card overflow-hidden flex flex-col">
                {(() => {
                  const activeMod =
                    justConfig.catalogo.find((m) => m.tabela === justSelectedTabela) ||
                    justConfig.catalogo[0];
                  if (!activeMod) {
                    return (
                      <div className="p-8 text-center text-xs text-muted-foreground">
                        Nenhum módulo disponível para configuração.
                      </div>
                    );
                  }
                  const selectedInMod = new Set(draftJustModulos[activeMod.tabela] || []);
                  const somenteComConteudoInMod = new Set(
                    draftJustSomenteComConteudo[activeMod.tabela] || []
                  );
                  const filteredFields = activeMod.campos.filter((c) => {
                    if (!justFieldSearch.trim()) return true;
                    const q = justFieldSearch.trim().toLowerCase();
                    return (
                      c.rotulo.toLowerCase().includes(q) || c.campo.toLowerCase().includes(q)
                    );
                  });

                  return (
                    <>
                      <div className="px-3.5 py-2.5 border-b border-border bg-muted/30 flex items-center justify-between gap-2 flex-wrap">
                        <div>
                          <p className="text-xs font-bold text-foreground">{activeMod.nome}</p>
                          <p className="text-[10px] text-muted-foreground">
                            {selectedInMod.size} de {activeMod.campos.length} campo(s) selecionado(s)
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() =>
                              handleSetAllDraftJustModulo(
                                activeMod.tabela,
                                activeMod.campos.map((c) => c.campo)
                              )
                            }
                            className="h-7 px-2 text-[10px] cursor-pointer"
                          >
                            Marcar todos
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => handleSetAllDraftJustModulo(activeMod.tabela, [])}
                            className="h-7 px-2 text-[10px] cursor-pointer text-muted-foreground"
                          >
                            Limpar
                          </Button>
                        </div>
                      </div>

                      <div className="p-2.5 border-b border-border/60">
                        <div className="relative">
                          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground" />
                          <Input
                            type="text"
                            placeholder={`Filtrar campos de ${activeMod.nome}...`}
                            value={justFieldSearch}
                            onChange={(e) => setJustFieldSearch(e.target.value)}
                            className="h-8 pl-8 text-xs"
                          />
                        </div>
                      </div>

                      <div className="divide-y divide-border/50 overflow-y-auto max-h-[260px]">
                        {filteredFields.map((f) => {
                          const checked = selectedInMod.has(f.campo);
                          const onlyIfFilled = somenteComConteudoInMod.has(f.campo);
                          return (
                            <div
                              key={f.campo}
                              className={`flex items-center justify-between gap-2 px-3.5 py-2.5 text-xs transition-colors ${
                                checked ? "bg-primary/5" : "hover:bg-muted/30"
                              }`}
                            >
                              <label className="flex items-center gap-2.5 min-w-0 flex-1 cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() =>
                                    handleToggleDraftJustCampo(activeMod.tabela, f.campo)
                                  }
                                  className="size-4 rounded border-input text-primary focus:ring-primary cursor-pointer shrink-0"
                                />
                                <div className="min-w-0">
                                  <span
                                    className={`block truncate ${
                                      checked ? "font-semibold text-foreground" : "text-foreground/90"
                                    }`}
                                  >
                                    {f.rotulo}
                                  </span>
                                  <span className="text-[10px] font-mono text-muted-foreground">
                                    {f.campo}
                                  </span>
                                </div>
                              </label>

                              {checked && (
                                <label
                                  className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-[10px] font-semibold cursor-pointer shrink-0 transition-colors ${
                                    onlyIfFilled
                                      ? "border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-300"
                                      : "border-border bg-background text-muted-foreground hover:text-foreground"
                                  }`}
                                  title="Quando marcado, só exige justificativa se o campo já possuía conteúdo antes da edição. Preencher um campo vazio não pedirá justificativa."
                                >
                                  <input
                                    type="checkbox"
                                    checked={onlyIfFilled}
                                    onChange={() =>
                                      handleToggleDraftJustSomenteComConteudo(
                                        activeMod.tabela,
                                        f.campo
                                      )
                                    }
                                    className="size-3 rounded border-input text-amber-600 focus:ring-amber-500 cursor-pointer"
                                  />
                                  <span>Só se já preenchido</span>
                                </label>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </>
                  );
                })()}
              </div>
            </div>
          </div>

          <DialogFooter className="px-5 py-3.5 border-t border-border bg-muted/20 gap-2 shrink-0">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setIsJustConfigModalOpen(false)}
              disabled={isSavingJustRules}
              className="cursor-pointer text-xs"
            >
              Cancelar
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={handleSaveJustRules}
              disabled={isSavingJustRules}
              className="cursor-pointer text-xs font-semibold gap-1.5"
            >
              {isSavingJustRules ? (
                <>
                  <Loader2 className="size-3.5 animate-spin" />
                  Salvando...
                </>
              ) : (
                <>
                  <Save className="size-3.5" />
                  Salvar Configurações
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
