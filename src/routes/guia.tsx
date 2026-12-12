import { useEffect, useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowLeft,
  ArrowRight,
  BarChart3,
  BookOpen,
  Building2,
  Calendar,
  CalendarDays,
  CalendarRange,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleGauge,
  Clock,
  CloudDownload,
  Compass,
  Dna,
  Droplets,
  Edit3,
  ExternalLink,
  Eye,
  Grid3x3,
  Handshake,
  HelpCircle,
  History,
  Info,
  Layers,
  Lightbulb,
  Loader2,
  Lock,
  Mail,
  PlayCircle,
  RotateCcw,
  Save,
  Shield,
  ShieldCheck,
  Sparkles,
  Sprout,
  UserCheck,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
  api,
  getStoredUser,
  type GuiaFluxoEtapa,
  type GuiaFluxoGrupoResumo,
  type GuiaFluxoResponse,
} from "@/services/api";
import { usePermissions } from "@/hooks/usePermissions";

export const Route = createFileRoute("/guia")({
  head: () => ({
    meta: [
      { title: "Como Funciona — Cockpit Agrícola" },
      {
        name: "description",
        content:
          "Guia interativo do fluxo operacional do Cockpit Agrícola: responsáveis por etapa, ciclo de status, integrações e dúvidas rápidas.",
      },
      { property: "og:title", content: "Como Funciona — Cockpit Agrícola" },
      {
        property: "og:description",
        content:
          "Guia interativo do fluxo operacional do Cockpit Agrícola: responsáveis por etapa, ciclo de status, integrações e dúvidas rápidas.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: GuiaFluxoOperacionalPage,
});

const ETAPA_ICONS: Record<string, typeof CalendarDays> = {
  planejamento: CalendarDays,
  efetivacao: CheckCircle2,
  monitoramento: CircleGauge,
  integracao_erp: CloudDownload,
  indicadores: BarChart3,
  consultas_historico: History,
};

const ETAPA_ACCENT: Record<
  string,
  { bg: string; border: string; text: string; ring: string }
> = {
  planejamento: {
    bg: "bg-emerald-500/12",
    border: "border-emerald-500/35",
    text: "text-emerald-700 dark:text-emerald-300",
    ring: "ring-emerald-500/30",
  },
  efetivacao: {
    bg: "bg-blue-500/12",
    border: "border-blue-500/35",
    text: "text-blue-700 dark:text-blue-300",
    ring: "ring-blue-500/30",
  },
  monitoramento: {
    bg: "bg-sky-500/12",
    border: "border-sky-500/35",
    text: "text-sky-700 dark:text-sky-300",
    ring: "ring-sky-500/30",
  },
  integracao_erp: {
    bg: "bg-violet-500/12",
    border: "border-violet-500/35",
    text: "text-violet-700 dark:text-violet-300",
    ring: "ring-violet-500/30",
  },
  indicadores: {
    bg: "bg-amber-500/12",
    border: "border-amber-500/35",
    text: "text-amber-700 dark:text-amber-300",
    ring: "ring-amber-500/30",
  },
  consultas_historico: {
    bg: "bg-slate-500/12",
    border: "border-slate-500/35",
    text: "text-slate-700 dark:text-slate-300",
    ring: "ring-slate-500/30",
  },
};

const STATUS_META: Record<string, { label: string; badgeClass: string; descricao: string }> = {
  RASCUNHO: {
    label: "Rascunho",
    badgeClass: "bg-slate-500/15 text-slate-700 dark:text-slate-300 border-slate-500/30",
    descricao: "Intenção inicial de plantio ainda em conferência ou ajuste pela equipe.",
  },
  PLANEJADO: {
    label: "Planejado",
    badgeClass: "bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-500/30",
    descricao: "Planejamento aprovado e oficializado no cronograma do Cockpit.",
  },
  FINALIZADO: {
    label: "Plantado",
    badgeClass: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30",
    descricao: "Cultivo efetivamente implantado no campo (data real de plantio registrada).",
  },
  COLHIDO: {
    label: "Colhido",
    badgeClass: "bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/30",
    descricao: "Ciclo concluído com colheita realizada (data real de colheita registrada).",
  },
  CANCELADO: {
    label: "Cancelado",
    badgeClass: "bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30",
    descricao: "Planejamento descartado; preservado para histórico e excluído das áreas ativas.",
  },
};

const CADASTROS_APOIO = [
  {
    nome: "Fazendas",
    rota: "/fazendas" as const,
    modulo: "fazendas",
    icon: Building2,
    resumo: "Unidades agrícolas da empresa e vínculo de acesso por usuário.",
  },
  {
    nome: "Safras",
    rota: "/safras" as const,
    modulo: "safras",
    icon: Calendar,
    resumo: "Anos agrícolas (ex.: 25/26) com datas de início e término.",
  },
  {
    nome: "Ciclos",
    rota: "/ciclos" as const,
    modulo: "ciclos",
    icon: CalendarRange,
    resumo: "Ciclos de produção (ex.: Verão, Safrinha, Inverno) com cor de agrupamento.",
  },
  {
    nome: "Talhão Físico",
    rota: "/talhoes" as const,
    modulo: "talhoes",
    icon: Grid3x3,
    resumo: "Área física principal (irrigada ou sequeiro), KML, tipo de irrigação e vigência.",
  },
  {
    nome: "Talhão",
    rota: "/pivos-talhao" as const,
    modulo: "pivos_talhao",
    icon: Layers,
    resumo: "Subdivisões agronômicas vinculadas a um talhão físico (ex.: P1A, T1-B).",
  },
  {
    nome: "Culturas",
    rota: "/culturas" as const,
    modulo: "culturas",
    icon: Sprout,
    resumo: "Culturas produtivas com cor, imagem e dias padrão de ciclo.",
  },
  {
    nome: "Variedades",
    rota: "/variedades" as const,
    modulo: "variedades",
    icon: Dna,
    resumo: "Híbridos/variedades vinculados a cada cultura e seus dias de ciclo.",
  },
  {
    nome: "Parceiros",
    rota: "/parceiros" as const,
    modulo: "parceiros",
    icon: Handshake,
    resumo: "Clientes/parceiros comerciais associados aos plantios (com cor e logo).",
  },
];

const FAQ_ITEMS = [
  {
    id: "talhao_fisico_vs_logico",
    pergunta: "Qual a diferença entre Talhão Físico e Talhão (Subdivisão)?",
    resposta:
      "O Talhão Físico representa a área principal da fazenda (ex.: PIVO 1 ou TALHAO 10) com sua área total e contorno KML. O Talhão (Subdivisão) representa as partições agronômicas plantadas dentro dele (ex.: P1A e P1B, ou T10-A e T10-B), permitindo planejar culturas diferentes simultaneamente no mesmo talhão físico.",
  },
  {
    id: "vigencia_talhoes",
    pergunta: "Como funciona a Vigência nos cadastros de talhões?",
    resposta:
      "Como áreas podem ser criadas, reformadas, redimensionadas ou desativadas ao longo dos anos, cada talhão possui histórico temporal de versões (área e KML). Ao editar área ou KML, você escolhe entre corrigir a vigência atual ou abrir uma nova vigência preservando o passado. Use o filtro 'Na data' para consultar como o talhão era em qualquer data.",
  },
  {
    id: "irrigado_vs_sequeiro",
    pergunta: "Como funciona a classificação Irrigado (Pivô / Gotejamento) × Sequeiro?",
    resposta:
      "Cada Talhão Físico e Talhão pode ser classificado como Irrigado (com tipo Pivô ou Gotejamento) ou Sequeiro. Em Cockpit, Planejamento, Indicadores, Alertas e Talhões, utilize o filtro hierárquico (drilldown) de Irrigação para filtrar por todo o Irrigado, por um tipo específico (ex.: apenas Pivô) ou apenas Sequeiro.",
  },
  {
    id: "justificativa_obrigatoria",
    pergunta: "Por que o sistema pediu uma justificativa ao salvar uma alteração?",
    resposta:
      "A Administração pode configurar campos sensíveis no Log de Alterações para exigir justificativa sempre que forem modificados (ou quando já possuíam conteúdo anterior). Essa justificativa fica gravada permanentemente na linha do tempo do registro e nos relatórios de auditoria.",
  },
  {
    id: "viagem_tempo_e_datas",
    pergunta: "Como funcionam a Viagem no Tempo e a precedência de datas no Cockpit?",
    resposta:
      "No Cockpit, o seletor de data permite navegar para qualquer data passada ou futura ('Viagem no Tempo'), atualizando tanto o cronograma quanto o Mapa Georreferenciado. As barras do cronograma e as ordenações sempre priorizam a Data Realizada de plantio/colheita quando preenchida, usando a Data Prevista apenas enquanto o realizado ainda não foi apontado.",
  },
];

function GuiaFluxoOperacionalPage() {
  const { isAdmin, canAccess, canCreate, canEdit, canSync } = usePermissions();
  const user = getStoredUser();

  const [data, setData] = useState<GuiaFluxoResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedEtapaId, setSelectedEtapaId] = useState<string>("planejamento");
  const [openFaqIds, setOpenFaqIds] = useState<Set<string>>(() => new Set(["talhao_fisico_vs_logico"]));
  const [showQuemFazOQue, setShowQuemFazOQue] = useState(false);

  // Modal de edição (somente Admin)
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [editBoasVindas, setEditBoasVindas] = useState("");
  const [editEtapas, setEditEtapas] = useState<GuiaFluxoEtapa[]>([]);
  const [editActiveEtapaId, setEditActiveEtapaId] = useState<string>("planejamento");
  const [isSaving, setIsSaving] = useState(false);
  const [isResetting, setIsResetting] = useState(false);

  const loadGuia = async () => {
    setLoading(true);
    try {
      const res = await api.getGuiaFluxo();
      setData(res);
      if (res.etapas.length > 0 && !res.etapas.some((e) => e.id === selectedEtapaId)) {
        setSelectedEtapaId(res.etapas[0]!.id);
      }
    } catch (err: any) {
      toast.error(err?.message || "Não foi possível carregar o guia operacional.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadGuia();
  }, []);

  const etapas = data?.etapas || [];
  const grupos = data?.grupos_disponiveis || [];
  const grupoById = useMemo(
    () => new Map<string, GuiaFluxoGrupoResumo>(grupos.map((g) => [g.id, g])),
    [grupos]
  );

  const selectedIndex = useMemo(() => {
    const idx = etapas.findIndex((e) => e.id === selectedEtapaId);
    return idx >= 0 ? idx : 0;
  }, [etapas, selectedEtapaId]);

  const selectedEtapa = etapas[selectedIndex] || null;

  // Avalia o papel do usuário logado em uma etapa específica
  const getUserRoleInEtapa = (
    etapa: GuiaFluxoEtapa
  ): {
    tipo: "executa" | "consulta" | "restrito";
    label: string;
    badgeClass: string;
  } => {
    if (isAdmin) {
      return {
        tipo: "executa",
        label: "Acesso total",
        badgeClass: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/35",
      };
    }
    const mod = etapa.modulo_codigo;
    const hasAccess = canAccess(mod);
    if (!hasAccess) {
      return {
        tipo: "restrito",
        label: "Outra equipe",
        badgeClass: "bg-muted text-muted-foreground border-border",
      };
    }
    if (etapa.acao_necessaria === "incluir" && canCreate(mod)) {
      return {
        tipo: "executa",
        label: "Você executa",
        badgeClass: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/35",
      };
    }
    if (etapa.acao_necessaria === "alterar" && canEdit(mod)) {
      return {
        tipo: "executa",
        label: "Você aprova/edita",
        badgeClass: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/35",
      };
    }
    if (etapa.acao_necessaria === "sincronizar" && canSync(mod)) {
      return {
        tipo: "executa",
        label: "Você sincroniza",
        badgeClass: "bg-violet-500/15 text-violet-700 dark:text-violet-300 border-violet-500/35",
      };
    }
    return {
      tipo: "consulta",
      label: "Você consulta",
      badgeClass: "bg-sky-500/12 text-sky-700 dark:text-sky-300 border-sky-500/30",
    };
  };

  const fullName = user
    ? user.first_name
      ? `${user.first_name} ${user.last_name || ""}`.trim()
      : user.username
    : "Usuário";
  const groupName = user?.profile?.grupo?.nome || (isAdmin ? "Administrador" : "Sem Grupo");
  const groupColor = user?.profile?.grupo?.cor || (isAdmin ? "#10B981" : "#3B82F6");
  const userFazendasCount =
    (user?.profile as any)?.fazendas_ids?.length ?? user?.profile?.fazendas?.length ?? 0;

  const toggleFaq = (id: string) => {
    setOpenFaqIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleOpenEditModal = () => {
    if (!data) return;
    setEditBoasVindas(data.mensagem_boas_vindas || "");
    setEditEtapas(
      data.etapas.map((e) => ({
        ...e,
        grupos_ids: [...(e.grupos_ids || [])],
        passos: [...(e.passos || [])],
        dicas: [...(e.dicas || [])],
      }))
    );
    setEditActiveEtapaId(selectedEtapa?.id || data.etapas[0]?.id || "planejamento");
    setEditModalOpen(true);
  };

  const updateEditEtapa = (etapaId: string, patch: Partial<GuiaFluxoEtapa>) => {
    setEditEtapas((prev) =>
      prev.map((e) => (e.id === etapaId ? { ...e, ...patch } : e))
    );
  };

  const toggleGrupoInEditEtapa = (etapaId: string, grupoId: string) => {
    setEditEtapas((prev) =>
      prev.map((e) => {
        if (e.id !== etapaId) return e;
        const exists = e.grupos_ids.includes(grupoId);
        return {
          ...e,
          grupos_ids: exists
            ? e.grupos_ids.filter((id) => id !== grupoId)
            : [...e.grupos_ids, grupoId],
        };
      })
    );
  };

  const handleSaveConfig = async () => {
    setIsSaving(true);
    try {
      const updated = await api.saveGuiaFluxo({
        mensagem_boas_vindas: editBoasVindas,
        etapas: editEtapas,
      });
      setData(updated);
      setEditModalOpen(false);
      toast.success("Configuração do Fluxo Operacional salva com sucesso!");
    } catch (err: any) {
      toast.error(err?.message || "Erro ao salvar configuração do fluxo operacional.");
    } finally {
      setIsSaving(false);
    }
  };

  const handleResetConfig = async () => {
    setIsResetting(true);
    try {
      const reset = await api.resetGuiaFluxo();
      setData(reset);
      setEditBoasVindas(reset.mensagem_boas_vindas || "");
      setEditEtapas(reset.etapas.map((e) => ({ ...e })));
      toast.success("Fluxo Operacional restaurado para o padrão do sistema.");
    } catch (err: any) {
      toast.error(err?.message || "Erro ao restaurar configuração padrão.");
    } finally {
      setIsResetting(false);
    }
  };

  const editCurrentEtapa = editEtapas.find((e) => e.id === editActiveEtapaId) || editEtapas[0] || null;

  return (
    <div className="flex-1 min-w-0 w-full space-y-6 p-4 sm:p-6 lg:p-8 2xl:px-10">
      {/* Cabeçalho / Hero */}
      <Card className="border-border overflow-hidden shadow-xs">
        <div className="bg-gradient-to-r from-primary/10 via-sky-500/[0.05] to-transparent p-5 sm:p-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex items-start gap-3.5">
              <div className="grid size-12 shrink-0 place-items-center rounded-xl bg-primary text-primary-foreground shadow-sm">
                <Compass className="size-6" />
              </div>
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-foreground">
                    Como Funciona o Cockpit Agrícola
                  </h1>
                  <Badge
                    variant="outline"
                    className="text-[11px] bg-primary/10 text-primary border-primary/30 font-semibold"
                  >
                    Guia de Fluxo Operacional
                  </Badge>
                </div>
                <p className="text-xs sm:text-sm text-muted-foreground max-w-2xl leading-relaxed">
                  {data?.mensagem_boas_vindas ||
                    "Entenda de ponta a ponta como o Cockpit Agrícola organiza o planejamento de safras, o acompanhamento no campo, as integrações com o ERP e os indicadores gerenciais."}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <Button asChild variant="outline" size="sm" className="h-8.5 text-xs gap-1.5 cursor-pointer">
                <Link to="/sistema">
                  <ArrowLeft className="size-3.5" />
                  Sobre & Novidades
                </Link>
              </Button>
              {isAdmin && (
                <Button
                  type="button"
                  size="sm"
                  onClick={handleOpenEditModal}
                  disabled={loading || !data}
                  className="h-8.5 text-xs gap-1.5 font-semibold cursor-pointer shadow-xs"
                >
                  <Edit3 className="size-3.5" />
                  Editar Responsáveis
                </Button>
              )}
            </div>
          </div>
        </div>
      </Card>

      {/* Bloco A: Seu Papel no Fluxo */}
      <Card className="border-border/80 shadow-xs">
        <CardContent className="p-4 sm:p-5">
          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <div className="flex items-center gap-3 min-w-0">
              <div className="grid size-10 shrink-0 place-items-center rounded-full bg-primary/10 border border-primary/20 text-primary">
                <UserCheck className="size-5" />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Seu Papel no Fluxo
                </p>
                <div className="flex flex-wrap items-center gap-2 mt-0.5">
                  <span className="text-sm font-bold text-foreground truncate">{fullName}</span>
                  <Badge
                    variant="outline"
                    className="text-[10px] font-bold px-2 py-0"
                    style={{
                      backgroundColor: `${groupColor}1A`,
                      borderColor: `${groupColor}66`,
                      color: groupColor,
                    }}
                  >
                    <Shield className="mr-1 size-2.5 inline" />
                    {groupName}
                  </Badge>
                  <span className="text-xs text-muted-foreground">
                    ·{" "}
                    {isAdmin
                      ? "Todas as Fazendas"
                      : userFazendasCount > 0
                        ? `${userFazendasCount} fazenda(s) vinculada(s)`
                        : "Sem restrição por fazenda"}
                  </span>
                </div>
              </div>
            </div>

            {!loading && etapas.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                {etapas.map((et) => {
                  const role = getUserRoleInEtapa(et);
                  const isActive = et.id === selectedEtapa?.id;
                  return (
                    <button
                      key={et.id}
                      type="button"
                      onClick={() => setSelectedEtapaId(et.id)}
                      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-all cursor-pointer ${
                        isActive
                          ? "border-primary bg-primary text-primary-foreground shadow-2xs"
                          : "border-border/80 bg-background hover:bg-muted/60 text-foreground"
                      }`}
                      title={`Etapa ${et.ordem}: ${et.titulo} — ${role.label}`}
                    >
                      <span className="font-mono font-bold">{et.ordem}.</span>
                      <span className="max-w-[110px] truncate">{et.titulo.split(" ")[0]}</span>
                      <span
                        className={`size-1.5 rounded-full ${
                          isActive
                            ? "bg-primary-foreground"
                            : role.tipo === "executa"
                              ? "bg-emerald-500"
                              : role.tipo === "consulta"
                                ? "bg-sky-500"
                                : "bg-muted-foreground/40"
                        }`}
                      />
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Bloco B: Fluxo Interativo em 6 Etapas + Painel de Detalhes */}
      {loading ? (
        <Card className="border-border/80">
          <CardContent className="py-16 flex flex-col items-center justify-center gap-2 text-muted-foreground">
            <Loader2 className="size-6 animate-spin text-primary" />
            <span className="text-xs font-medium">Carregando fluxo operacional...</span>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-foreground flex items-center gap-2">
                <Sparkles className="size-4 text-primary" />
                Jornada do Planejamento Agrícola (Passo a Passo)
              </h2>
              <p className="text-xs text-muted-foreground">
                Clique em qualquer etapa abaixo para ver responsáveis, passo a passo detalhado, regras e atalho direto.
              </p>
            </div>
            {data?.personalizado && data.atualizado_em && (
              <span className="hidden sm:inline text-[11px] text-muted-foreground">
                Atualizado por {data.atualizado_por || "Administrador"}
              </span>
            )}
          </div>

          {/* Stepper Horizontal (6 Etapas) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-2.5">
            {etapas.map((etapa, idx) => {
              const Icon = ETAPA_ICONS[etapa.id] || Compass;
              const accent = ETAPA_ACCENT[etapa.id] || ETAPA_ACCENT.planejamento!;
              const isSelected = selectedEtapa?.id === etapa.id;
              const role = getUserRoleInEtapa(etapa);

              return (
                <button
                  key={etapa.id}
                  type="button"
                  onClick={() => setSelectedEtapaId(etapa.id)}
                  className={`group relative flex flex-col justify-between rounded-xl border p-3.5 text-left transition-all cursor-pointer ${
                    isSelected
                      ? `${accent.border} ${accent.bg} ring-2 ${accent.ring} shadow-sm`
                      : "border-border/80 bg-card hover:border-primary/40 hover:bg-muted/30"
                  }`}
                >
                  {/* Conector visual discreto em telas grandes */}
                  {idx < etapas.length - 1 && (
                    <span
                      aria-hidden="true"
                      className="hidden xl:grid place-items-center absolute -right-2.5 top-1/2 -translate-y-1/2 z-10 size-4 rounded-full bg-background border border-border text-muted-foreground shadow-2xs"
                    >
                      <ChevronRight className="size-3" />
                    </span>
                  )}

                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`inline-flex size-7 items-center justify-center rounded-lg border ${accent.bg} ${accent.border} ${accent.text}`}
                      >
                        <Icon className="size-4" />
                      </span>
                      <span className="text-[11px] font-mono font-bold text-muted-foreground">
                        0{etapa.ordem}
                      </span>
                    </div>

                    <div>
                      <h3 className="text-xs font-bold text-foreground leading-snug">
                        {etapa.titulo}
                      </h3>
                      <p className="mt-1 text-[11px] text-muted-foreground line-clamp-2">
                        {etapa.equipe_responsavel || "Equipe a definir"}
                      </p>
                    </div>
                  </div>

                  <div className="mt-3 pt-2 border-t border-border/50 flex flex-col items-start gap-1">
                    <Badge
                      variant="outline"
                      className={`text-[10px] py-0.5 px-2 leading-none font-semibold whitespace-nowrap shrink-0 ${role.badgeClass}`}
                    >
                      {role.label}
                    </Badge>
                    {etapa.status_relacionados.length > 0 && (() => {
                      const statusChain = etapa.status_relacionados
                        .map((s) => STATUS_META[s]?.label || s)
                        .join(" → ");
                      return (
                        <span
                          className="text-[10px] font-medium text-muted-foreground truncate w-full"
                          title={statusChain}
                        >
                          {statusChain}
                        </span>
                      );
                    })()}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Painel de Detalhes da Etapa Selecionada */}
          {selectedEtapa && (() => {
            const Icon = ETAPA_ICONS[selectedEtapa.id] || Compass;
            const accent = ETAPA_ACCENT[selectedEtapa.id] || ETAPA_ACCENT.planejamento!;
            const role = getUserRoleInEtapa(selectedEtapa);
            const hasRouteAccess = isAdmin || canAccess(selectedEtapa.modulo_codigo);
            const linkedGroups = (selectedEtapa.grupos_ids || [])
              .map((gid) => grupoById.get(gid))
              .filter((g): g is GuiaFluxoGrupoResumo => Boolean(g));

            return (
              <Card className={`border ${accent.border} shadow-sm overflow-hidden`}>
                <CardHeader className={`${accent.bg} border-b border-border/60 pb-4`}>
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="flex items-start gap-3">
                      <div
                        className={`grid size-10 shrink-0 place-items-center rounded-xl border bg-background/80 ${accent.border} ${accent.text} shadow-2xs`}
                      >
                        <Icon className="size-5" />
                      </div>
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge variant="secondary" className="font-mono text-[10px] font-bold">
                            ETAPA {selectedEtapa.ordem} DE {etapas.length}
                          </Badge>
                          <Badge
                            variant="outline"
                            className={`text-[10px] font-semibold ${role.badgeClass}`}
                          >
                            {role.label}
                          </Badge>
                          {selectedEtapa.status_relacionados.map((st) => {
                            const sm = STATUS_META[st];
                            return (
                              <Badge
                                key={st}
                                variant="outline"
                                className={`text-[10px] font-semibold ${sm?.badgeClass || ""}`}
                              >
                                Status: {sm?.label || st}
                              </Badge>
                            );
                          })}
                        </div>
                        <CardTitle className="text-lg font-bold text-foreground">
                          {selectedEtapa.titulo}
                        </CardTitle>
                        <CardDescription className="text-xs text-muted-foreground">
                          {selectedEtapa.subtitulo}
                        </CardDescription>
                      </div>
                    </div>

                    {/* Navegação Anterior / Próxima Etapa */}
                    <div className="flex items-center gap-1.5 shrink-0">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={selectedIndex === 0}
                        onClick={() => {
                          const prev = etapas[selectedIndex - 1];
                          if (prev) setSelectedEtapaId(prev.id);
                        }}
                        className="h-8 px-2.5 text-xs bg-background/80 cursor-pointer"
                      >
                        <ChevronLeft className="size-3.5 mr-0.5" />
                        Anterior
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={selectedIndex >= etapas.length - 1}
                        onClick={() => {
                          const next = etapas[selectedIndex + 1];
                          if (next) setSelectedEtapaId(next.id);
                        }}
                        className="h-8 px-2.5 text-xs bg-background/80 cursor-pointer"
                      >
                        Próxima
                        <ChevronRight className="size-3.5 ml-0.5" />
                      </Button>
                    </div>
                  </div>
                </CardHeader>

                <CardContent className="p-5 space-y-5">
                  {/* Faixa de Responsáveis */}
                  <div className="rounded-lg border border-border/80 bg-muted/25 p-3.5 grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                    <div className="space-y-1">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                        <Users className="size-3 text-primary" />
                        Equipe / Área Responsável
                      </span>
                      <p className="font-semibold text-foreground">
                        {selectedEtapa.equipe_responsavel || "Não definida"}
                      </p>
                    </div>

                    <div className="space-y-1">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                        <UserCheck className="size-3 text-primary" />
                        Pessoas / Referências
                      </span>
                      <p className="font-medium text-foreground">
                        {selectedEtapa.pessoas_responsaveis || (
                          <span className="text-muted-foreground italic">
                            {isAdmin
                              ? "Clique em 'Editar Responsáveis' para informar nomes"
                              : "Consulte a equipe responsável"}
                          </span>
                        )}
                      </p>
                      {selectedEtapa.contato && (
                        <p className="text-[11px] text-muted-foreground flex items-center gap-1">
                          <Mail className="size-3 shrink-0" />
                          <span>{selectedEtapa.contato}</span>
                        </p>
                      )}
                    </div>

                    <div className="space-y-1">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                        <Shield className="size-3 text-primary" />
                        Grupos de Permissão Vinculados
                      </span>
                      {linkedGroups.length > 0 ? (
                        <div className="flex flex-wrap gap-1 pt-0.5">
                          {linkedGroups.map((g) => (
                            <Badge
                              key={g.id}
                              variant="outline"
                              className="text-[10px] font-semibold px-2 py-0"
                              style={{
                                backgroundColor: `${g.cor}1A`,
                                borderColor: `${g.cor}66`,
                                color: g.cor,
                              }}
                            >
                              {g.nome}
                            </Badge>
                          ))}
                        </div>
                      ) : (
                        <p className="text-[11px] text-muted-foreground italic">
                          Definido conforme permissões do grupo no sistema
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Corpo em 2 colunas: Passos + Dicas/Observações */}
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                    <div className="lg:col-span-7 space-y-2.5">
                      <h4 className="text-xs font-bold uppercase tracking-wider text-foreground flex items-center gap-1.5">
                        <BookOpen className="size-3.5 text-primary" />
                        Como executar esta etapa
                      </h4>
                      <ol className="space-y-2">
                        {selectedEtapa.passos.map((passo, i) => (
                          <li
                            key={i}
                            className="flex items-start gap-2.5 rounded-lg border border-border/60 bg-background p-2.5 text-xs text-foreground"
                          >
                            <span className="grid size-5 shrink-0 place-items-center rounded-full bg-primary/10 text-primary font-mono text-[11px] font-bold mt-0.5">
                              {i + 1}
                            </span>
                            <span className="leading-relaxed">{passo}</span>
                          </li>
                        ))}
                      </ol>
                    </div>

                    <div className="lg:col-span-5 space-y-3">
                      <div className="rounded-lg border border-amber-500/25 bg-amber-500/[0.06] p-3.5 space-y-2">
                        <h4 className="text-xs font-bold uppercase tracking-wider text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                          <Lightbulb className="size-3.5" />
                          Regras & Pontos de Atenção
                        </h4>
                        <ul className="space-y-1.5 text-xs text-foreground/90">
                          {selectedEtapa.dicas.map((dica, i) => (
                            <li key={i} className="flex items-start gap-2 leading-relaxed">
                              <span className="text-amber-600 dark:text-amber-400 font-bold mt-0.5">•</span>
                              <span>{dica}</span>
                            </li>
                          ))}
                        </ul>
                      </div>

                      {selectedEtapa.observacoes_internas && (
                        <div className="rounded-lg border border-primary/25 bg-primary/5 p-3.5 space-y-1">
                          <h4 className="text-[11px] font-bold uppercase tracking-wider text-primary flex items-center gap-1.5">
                            <Info className="size-3.5" />
                            Orientações Internas
                          </h4>
                          <p className="text-xs text-foreground leading-relaxed whitespace-pre-line">
                            {selectedEtapa.observacoes_internas}
                          </p>
                        </div>
                      )}

                      {selectedEtapa.link_treinamento_url && (
                        <a
                          href={selectedEtapa.link_treinamento_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-center justify-between gap-2 rounded-lg border border-sky-500/35 bg-sky-500/10 px-3.5 py-2.5 text-xs font-semibold text-sky-800 dark:text-sky-300 hover:bg-sky-500/15 transition-colors"
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            <PlayCircle className="size-4 shrink-0" />
                            <span className="truncate">
                              {selectedEtapa.link_treinamento_titulo || "Abrir Vídeo / Manual desta Etapa"}
                            </span>
                          </span>
                          <ExternalLink className="size-3.5 shrink-0" />
                        </a>
                      )}
                    </div>
                  </div>

                  {/* Rodapé de Ação Direta */}
                  <div className="pt-3 border-t border-border/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="text-xs text-muted-foreground">
                      {hasRouteAccess ? (
                        <span>
                          Pronto para praticar? Acesse diretamente o módulo desta etapa.
                        </span>
                      ) : (
                        <span className="flex items-center gap-1.5 text-amber-700 dark:text-amber-400">
                          <Lock className="size-3.5 shrink-0" />
                          Seu grupo atual não possui acesso a este módulo. Contate{" "}
                          <strong>{selectedEtapa.equipe_responsavel || "a equipe responsável"}</strong> se precisar de liberação.
                        </span>
                      )}
                    </div>

                    {hasRouteAccess ? (
                      <Button asChild size="sm" className="h-9 text-xs font-semibold gap-1.5 cursor-pointer shrink-0">
                        <Link to={selectedEtapa.rota_destino as any}>
                          {selectedEtapa.label_acao}
                          <ArrowRight className="size-3.5" />
                        </Link>
                      </Button>
                    ) : (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled
                        className="h-9 text-xs gap-1.5 shrink-0"
                      >
                        <Lock className="size-3.5" />
                        Acesso Restrito
                      </Button>
                    )}
                  </div>
                </CardContent>
              </Card>
            );
          })()}
        </div>
      )}

      {/* Bloco C: Ciclo de Vida dos Status do Planejamento */}
      <Card className="border-border/80 shadow-xs">
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-bold flex items-center gap-2">
            <Clock className="size-4 text-primary" />
            Ciclo de Vida dos Status do Planejamento
          </CardTitle>
          <CardDescription className="text-xs">
            Como cada planejamento evolui da intenção inicial até a colheita concluída — datas realizadas sempre prevalecem sobre previstas no Cockpit.
          </CardDescription>
        </CardHeader>
        <CardContent className="pt-0">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
            {(["RASCUNHO", "PLANEJADO", "FINALIZADO", "COLHIDO", "CANCELADO"] as const).map(
              (statusKey, idx) => {
                const meta = STATUS_META[statusKey]!;
                return (
                  <div
                    key={statusKey}
                    className="rounded-lg border border-border/70 bg-muted/20 p-3 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-1">
                      <Badge variant="outline" className={`text-[11px] font-bold ${meta.badgeClass}`}>
                        {meta.label}
                      </Badge>
                      {idx < 3 && (
                        <ArrowRight className="size-3 text-muted-foreground hidden lg:inline" />
                      )}
                    </div>
                    <p className="text-[11px] text-muted-foreground leading-relaxed">
                      {meta.descricao}
                    </p>
                  </div>
                );
              }
            )}
          </div>
        </CardContent>
      </Card>

      {/* Bloco D: Base Cadastral de Apoio */}
      <Card className="border-border/80 shadow-xs">
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-bold flex items-center gap-2">
            <Layers className="size-4 text-primary" />
            Base Cadastral de Apoio
          </CardTitle>
          <CardDescription className="text-xs">
            Cadastros estruturais que alimentam o Planejamento, o Cockpit e as integrações via API.
          </CardDescription>
        </CardHeader>
        <CardContent className="pt-0">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            {CADASTROS_APOIO.map((cad) => {
              const Icon = cad.icon;
              const allowed = isAdmin || canAccess(cad.modulo);
              const content = (
                <div
                  className={`h-full rounded-lg border p-3 transition-colors flex flex-col justify-between gap-2 ${
                    allowed
                      ? "border-border/70 bg-background hover:border-primary/40 hover:bg-primary/[0.03]"
                      : "border-border/50 bg-muted/20 opacity-75"
                  }`}
                >
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-foreground flex items-center gap-1.5">
                        <Icon className="size-3.5 text-primary" />
                        {cad.nome}
                      </span>
                      {allowed ? (
                        <ArrowRight className="size-3 text-muted-foreground" />
                      ) : (
                        <Lock className="size-3 text-muted-foreground" />
                      )}
                    </div>
                    <p className="text-[11px] text-muted-foreground leading-relaxed">
                      {cad.resumo}
                    </p>
                  </div>
                </div>
              );

              return allowed ? (
                <Link key={cad.nome} to={cad.rota} className="block">
                  {content}
                </Link>
              ) : (
                <div key={cad.nome} title="Seu grupo atual não possui acesso a este cadastro">
                  {content}
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {/* Bloco E: Visão "Quem Faz o Quê" (Grupos de Acesso) */}
      {grupos.length > 0 && (
        <Card className="border-border/80 shadow-xs">
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between gap-3">
              <div>
                <CardTitle className="text-sm font-bold flex items-center gap-2">
                  <ShieldCheck className="size-4 text-primary" />
                  Quem Faz o Quê (Grupos de Acesso do Sistema)
                </CardTitle>
                <CardDescription className="text-xs">
                  Visão resumida dos perfis ativos no Cockpit Agrícola e quais áreas cada grupo acessa, edita ou sincroniza.
                </CardDescription>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setShowQuemFazOQue((v) => !v)}
                className="h-8 text-xs gap-1 cursor-pointer shrink-0"
              >
                {showQuemFazOQue ? "Ocultar matriz" : `Ver ${grupos.length} grupo(s)`}
                <ChevronDown
                  className={`size-3.5 transition-transform ${showQuemFazOQue ? "rotate-180" : ""}`}
                />
              </Button>
            </div>
          </CardHeader>
          {showQuemFazOQue && (
            <CardContent className="pt-0">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {grupos.map((g) => (
                  <div
                    key={g.id}
                    className="rounded-lg border border-border/80 bg-muted/15 p-3.5 space-y-2 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <Badge
                        variant="outline"
                        className="text-xs font-bold px-2.5 py-0.5"
                        style={{
                          backgroundColor: `${g.cor}1A`,
                          borderColor: `${g.cor}66`,
                          color: g.cor,
                        }}
                      >
                        <Shield className="mr-1 size-3 inline" />
                        {g.nome}
                      </Badge>
                      {g.is_admin_padrao && (
                        <Badge variant="secondary" className="text-[10px]">
                          Acesso Irrestrito
                        </Badge>
                      )}
                    </div>
                    {g.descricao && (
                      <p className="text-[11px] text-muted-foreground">{g.descricao}</p>
                    )}
                    <div className="space-y-1 pt-1 border-t border-border/50 text-[11px]">
                      <div className="flex items-start gap-1.5">
                        <Eye className="size-3 text-sky-600 dark:text-sky-400 shrink-0 mt-0.5" />
                        <span>
                          <strong className="text-foreground">Consulta:</strong>{" "}
                          <span className="text-muted-foreground">
                            {g.modulos_acesso.length > 0 ? g.modulos_acesso.join(", ") : "Nenhum"}
                          </span>
                        </span>
                      </div>
                      <div className="flex items-start gap-1.5">
                        <Edit3 className="size-3 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                        <span>
                          <strong className="text-foreground">Edição:</strong>{" "}
                          <span className="text-muted-foreground">
                            {g.modulos_editar.length > 0 ? g.modulos_editar.join(", ") : "Somente leitura"}
                          </span>
                        </span>
                      </div>
                      <div className="flex items-start gap-1.5">
                        <CloudDownload className="size-3 text-violet-600 dark:text-violet-400 shrink-0 mt-0.5" />
                        <span>
                          <strong className="text-foreground">Sincronização API:</strong>{" "}
                          <span className="text-muted-foreground">
                            {g.modulos_sincronizar.length > 0
                              ? g.modulos_sincronizar.join(", ")
                              : "Não habilitada"}
                          </span>
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          )}
        </Card>
      )}

      {/* Bloco F: Conceitos-Chave & Dúvidas Rápidas */}
      <Card className="border-border/80 shadow-xs">
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-bold flex items-center gap-2">
            <HelpCircle className="size-4 text-primary" />
            Conceitos-Chave & Dúvidas Frequentes
          </CardTitle>
          <CardDescription className="text-xs">
            Respostas rápidas para os principais termos e recursos do sistema.
          </CardDescription>
        </CardHeader>
        <CardContent className="pt-0 divide-y divide-border/60">
          {FAQ_ITEMS.map((faq) => {
            const isOpen = openFaqIds.has(faq.id);
            return (
              <div key={faq.id} className="py-2.5 first:pt-0 last:pb-0">
                <button
                  type="button"
                  onClick={() => toggleFaq(faq.id)}
                  className="flex w-full items-center justify-between gap-3 text-left py-1 cursor-pointer group"
                >
                  <span className="text-xs sm:text-sm font-semibold text-foreground group-hover:text-primary transition-colors">
                    {faq.pergunta}
                  </span>
                  <ChevronDown
                    className={`size-4 text-muted-foreground shrink-0 transition-transform ${
                      isOpen ? "rotate-180 text-primary" : ""
                    }`}
                  />
                </button>
                {isOpen && (
                  <p className="mt-1.5 pb-1 text-xs text-muted-foreground leading-relaxed pr-6">
                    {faq.resposta}
                  </p>
                )}
              </div>
            );
          })}
        </CardContent>
      </Card>

      {/* MODAL ADMIN: Personalizar Responsáveis, Grupos e Orientações por Etapa */}
      {isAdmin && (
        <Dialog open={editModalOpen} onOpenChange={setEditModalOpen}>
          <DialogContent className="max-w-3xl sm:max-w-3xl max-h-[92vh] overflow-y-auto p-5 sm:p-6">
            <DialogHeader>
              <DialogTitle className="text-lg font-bold flex items-center gap-2">
                <Edit3 className="size-4 text-primary" />
                Personalizar Responsáveis e Fluxo Operacional
              </DialogTitle>
              <DialogDescription className="text-xs text-muted-foreground">
                Defina as equipes, pessoas de referência, contatos, grupos vinculados e links de treinamento de cada etapa. As alterações ficam visíveis imediatamente para todos os usuários.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4 py-1">
              {/* Mensagem de introdução */}
              <div className="space-y-1">
                <Label htmlFor="guia_boas_vindas" className="text-xs font-semibold">
                  Mensagem de Introdução do Guia
                </Label>
                <textarea
                  id="guia_boas_vindas"
                  rows={2}
                  value={editBoasVindas}
                  onChange={(e) => setEditBoasVindas(e.target.value)}
                  className="flex w-full rounded-md border border-input bg-background px-3 py-2 text-xs shadow-2xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                />
              </div>

              {/* Seletor de Etapa */}
              <div className="flex flex-wrap gap-1.5 border-b border-border pb-3">
                {editEtapas.map((et) => {
                  const active = et.id === editCurrentEtapa?.id;
                  return (
                    <button
                      key={et.id}
                      type="button"
                      onClick={() => setEditActiveEtapaId(et.id)}
                      className={`rounded-md px-2.5 py-1.5 text-xs font-semibold border transition-colors cursor-pointer ${
                        active
                          ? "bg-primary text-primary-foreground border-primary"
                          : "bg-muted/40 text-muted-foreground border-border hover:text-foreground"
                      }`}
                    >
                      {et.ordem}. {et.titulo}
                    </button>
                  );
                })}
              </div>

              {/* Formulário da Etapa Selecionada */}
              {editCurrentEtapa && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="space-y-1">
                    <Label className="text-xs font-semibold">Título da Etapa</Label>
                    <Input
                      value={editCurrentEtapa.titulo}
                      onChange={(e) =>
                        updateEditEtapa(editCurrentEtapa.id, { titulo: e.target.value })
                      }
                      className="h-9 text-xs"
                    />
                  </div>

                  <div className="space-y-1">
                    <Label className="text-xs font-semibold">Equipe / Área Responsável</Label>
                    <Input
                      value={editCurrentEtapa.equipe_responsavel}
                      onChange={(e) =>
                        updateEditEtapa(editCurrentEtapa.id, {
                          equipe_responsavel: e.target.value,
                        })
                      }
                      placeholder="Ex: Agronomia / Planejamento Agrícola"
                      className="h-9 text-xs"
                    />
                  </div>

                  <div className="space-y-1 sm:col-span-2">
                    <Label className="text-xs font-semibold">Subtítulo / Resumo</Label>
                    <Input
                      value={editCurrentEtapa.subtitulo}
                      onChange={(e) =>
                        updateEditEtapa(editCurrentEtapa.id, { subtitulo: e.target.value })
                      }
                      className="h-9 text-xs"
                    />
                  </div>

                  <div className="space-y-1">
                    <Label className="text-xs font-semibold">Pessoas Responsáveis (Opcional)</Label>
                    <Input
                      value={editCurrentEtapa.pessoas_responsaveis}
                      onChange={(e) =>
                        updateEditEtapa(editCurrentEtapa.id, {
                          pessoas_responsaveis: e.target.value,
                        })
                      }
                      placeholder="Ex: João Silva, Maria Souza"
                      className="h-9 text-xs"
                    />
                  </div>

                  <div className="space-y-1">
                    <Label className="text-xs font-semibold">Contato / Canal (Opcional)</Label>
                    <Input
                      value={editCurrentEtapa.contato}
                      onChange={(e) =>
                        updateEditEtapa(editCurrentEtapa.id, { contato: e.target.value })
                      }
                      placeholder="Ex: planejamento@grupofarroupilha.com / Teams"
                      className="h-9 text-xs"
                    />
                  </div>

                  {/* Grupos de Permissão Vinculados */}
                  {grupos.length > 0 && (
                    <div className="space-y-1.5 sm:col-span-2">
                      <Label className="text-xs font-semibold">
                        Grupos de Permissão Vinculados a Esta Etapa
                      </Label>
                      <div className="flex flex-wrap gap-1.5 p-2.5 rounded-lg border border-border/80 bg-muted/20">
                        {grupos.map((g) => {
                          const checked = editCurrentEtapa.grupos_ids.includes(g.id);
                          return (
                            <button
                              key={g.id}
                              type="button"
                              onClick={() => toggleGrupoInEditEtapa(editCurrentEtapa.id, g.id)}
                              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-all cursor-pointer ${
                                checked
                                  ? "border-primary bg-primary/15 text-primary shadow-2xs"
                                  : "border-border bg-background text-muted-foreground hover:text-foreground"
                              }`}
                            >
                              <span
                                className="size-2 rounded-full"
                                style={{ backgroundColor: g.cor }}
                              />
                              {g.nome}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  <div className="space-y-1">
                    <Label className="text-xs font-semibold">
                      Link de Vídeo / Manual Interno (Opcional)
                    </Label>
                    <Input
                      type="url"
                      value={editCurrentEtapa.link_treinamento_url}
                      onChange={(e) =>
                        updateEditEtapa(editCurrentEtapa.id, {
                          link_treinamento_url: e.target.value,
                        })
                      }
                      placeholder="https://..."
                      className="h-9 text-xs font-mono"
                    />
                  </div>

                  <div className="space-y-1">
                    <Label className="text-xs font-semibold">
                      Título do Link de Treinamento (Opcional)
                    </Label>
                    <Input
                      value={editCurrentEtapa.link_treinamento_titulo}
                      onChange={(e) =>
                        updateEditEtapa(editCurrentEtapa.id, {
                          link_treinamento_titulo: e.target.value,
                        })
                      }
                      placeholder="Ex: Vídeo: Como planejar uma safra (3 min)"
                      className="h-9 text-xs"
                    />
                  </div>

                  <div className="space-y-1 sm:col-span-2">
                    <Label className="text-xs font-semibold">
                      Passo a Passo (1 item por linha)
                    </Label>
                    <textarea
                      rows={4}
                      value={editCurrentEtapa.passos.join("\n")}
                      onChange={(e) =>
                        updateEditEtapa(editCurrentEtapa.id, {
                          passos: e.target.value.split("\n"),
                        })
                      }
                      className="flex w-full rounded-md border border-input bg-background px-3 py-2 text-xs shadow-2xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                    />
                  </div>

                  <div className="space-y-1 sm:col-span-2">
                    <Label className="text-xs font-semibold">
                      Regras & Dicas (1 item por linha)
                    </Label>
                    <textarea
                      rows={3}
                      value={editCurrentEtapa.dicas.join("\n")}
                      onChange={(e) =>
                        updateEditEtapa(editCurrentEtapa.id, {
                          dicas: e.target.value.split("\n"),
                        })
                      }
                      className="flex w-full rounded-md border border-input bg-background px-3 py-2 text-xs shadow-2xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                    />
                  </div>

                  <div className="space-y-1 sm:col-span-2">
                    <Label className="text-xs font-semibold">
                      Observações Internas da Empresa (Opcional)
                    </Label>
                    <textarea
                      rows={2}
                      value={editCurrentEtapa.observacoes_internas}
                      onChange={(e) =>
                        updateEditEtapa(editCurrentEtapa.id, {
                          observacoes_internas: e.target.value,
                        })
                      }
                      placeholder="Ex: Prazo de fechamento até toda sexta-feira às 16h..."
                      className="flex w-full rounded-md border border-input bg-background px-3 py-2 text-xs shadow-2xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                    />
                  </div>
                </div>
              )}
            </div>

            <DialogFooter className="pt-3 border-t border-border/60 flex flex-col-reverse sm:flex-row sm:justify-between gap-2">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={handleResetConfig}
                disabled={isSaving || isResetting}
                className="h-8 text-xs text-muted-foreground hover:text-foreground gap-1.5 cursor-pointer"
              >
                {isResetting ? (
                  <Loader2 className="size-3.5 animate-spin" />
                ) : (
                  <RotateCcw className="size-3.5" />
                )}
                Restaurar Padrão
              </Button>

              <div className="flex items-center justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setEditModalOpen(false)}
                  disabled={isSaving}
                  className="h-8 text-xs cursor-pointer"
                >
                  Cancelar
                </Button>
                <Button
                  type="button"
                  size="sm"
                  onClick={handleSaveConfig}
                  disabled={isSaving}
                  className="h-8 text-xs font-semibold gap-1.5 cursor-pointer"
                >
                  {isSaving ? (
                    <>
                      <Loader2 className="size-3.5 animate-spin" />
                      Salvando...
                    </>
                  ) : (
                    <>
                      <Save className="size-3.5" />
                      Salvar Alterações
                    </>
                  )}
                </Button>
              </div>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
