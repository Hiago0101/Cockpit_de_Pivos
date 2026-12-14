import { useState, useEffect, type ReactNode } from "react";
import {
  LogOut,
  Menu,
  Info,
  Shield,
  Mail,
  Briefcase,
  Building2,
  User as UserIcon,
  HelpCircle,
  Compass,
  ArrowRight,
  X,
  Sparkles,
} from "lucide-react";
import { Link, useRouter, useRouterState } from "@tanstack/react-router";

import { AppSidebar } from "@/components/app-sidebar";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { HoverCard, HoverCardContent, HoverCardTrigger } from "@/components/ui/hover-card";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { SidebarInset, SidebarProvider, useSidebar } from "@/components/ui/sidebar";
import { getPageBreadcrumb } from "@/config/navigation";
import { api, getStoredUser, type UserData } from "@/services/api";

const SCREEN_QUICK_HELP: Record<
  string,
  { titulo: string; resumo: string; dicas: string[] }
> = {
  "/": {
    titulo: "Cockpit Operacional",
    resumo:
      "Visão consolidada do cronograma Gantt, Mapa Georreferenciado, Indicadores e Alertas.",
    dicas: [
      "Use os filtros unificados (Fazenda, Talhão, Irrigação, Safra e Cultura) — eles sincronizam Cronograma e Mapa.",
      "Alterne a data de referência ('Viagem no Tempo') para consultar o cenário em qualquer data.",
      "Confira as abas Indicadores (já inicia na safra vigente) e Alertas para pendências de datas.",
    ],
  },
  "/planejamento": {
    titulo: "Planejamento Agrícola",
    resumo:
      "Cadastro e manutenção de culturas por talhão físico, ciclos, status e shapes no mapa.",
    dicas: [
      "Filtre por Safra, Fazenda, Ciclo, Cultura, Status e Irrigação (Irrigado / Sequeiro).",
      "Use o ícone de relógio em cada planejamento para abrir o histórico completo de alterações.",
      "Quando habilitado no seu grupo, clique em Sincronização para conciliar atualizações do ERP.",
    ],
  },
  "/talhoes": {
    titulo: "Cadastro de Talhão Físico",
    resumo:
      "Gestão das áreas físicas produtivas (irrigadas e sequeiro), polígonos KML e histórico de vigências.",
    dicas: [
      "Classifique cada talhão como Irrigado (Pivô ou Gotejamento) ou Sequeiro.",
      "Ao alterar área ou KML, escolha entre corrigir a vigência atual ou criar uma nova vigência.",
    ],
  },
  "/pivos-talhao": {
    titulo: "Cadastro de Talhão (Subdivisão)",
    resumo:
      "Partições agronômicas vinculadas a um Talhão Físico para cultivos simultâneos.",
    dicas: [
      "Ao selecionar o Talhão Físico pai, a classificação de irrigação é sugerida automaticamente.",
      "Use o filtro 'Na data' ou o botão de Vigências para consultar o histórico do talhão.",
    ],
  },
  "/configuracoes": {
    titulo: "Administração",
    resumo:
      "Gestão de usuários, grupos de permissões, integrações API, parâmetros e logs de auditoria.",
    dicas: [
      "Configure campos com justificativa obrigatória na aba Log de Alterações.",
      "Personalize modos de conciliação (Merge) e regras automáticas na aba Integrações & API.",
    ],
  },
  "/sistema": {
    titulo: "Sobre & Novidades",
    resumo:
      "Versão instalada da plataforma, status da API e histórico detalhado de evoluções.",
    dicas: [
      "Acesse o Guia Interativo para conhecer o fluxo operacional completo e os responsáveis por etapa.",
    ],
  },
  "/guia": {
    titulo: "Como Funciona — Fluxo Operacional",
    resumo:
      "Mapa interativo do processo de ponta a ponta, responsáveis e papéis por etapa.",
    dicas: [
      "Clique em cada uma das 6 etapas para ver o passo a passo, responsáveis e atalho direto.",
    ],
  },
  "/grupos-produto": {
    titulo: "Grupos de Produto",
    resumo:
      "Categorização dos grupos de insumos e produtos agrícolas com código único e ID externo.",
    dicas: [
      "Cadastre ou sincronize os Grupos de Produto antes de vincular novos Produtos.",
      "Grupos com produtos vinculados são protegidos contra exclusão acidental.",
    ],
  },
  "/produtos": {
    titulo: "Produtos",
    resumo:
      "Catálogo de produtos e insumos vinculados aos seus respectivos Grupos de Produto.",
    dicas: [
      "Utilize o filtro por Grupo de Produto para localizar rapidamente itens de uma categoria.",
      "Configure a API em Administração → Integrações API para importar ou conciliar produtos do ERP.",
    ],
  },
  "/operacoes": {
    titulo: "Operações",
    resumo:
      "Cadastro de operações agrícolas classificadas entre Manual, Mecanizado e Semi-mecanizada.",
    dicas: [
      "Filtre rapidamente por tipo de operação ou pesquise por código, descrição ou ID externo.",
      "Use o botão Sincronizar API quando a integração estiver configurada na Administração.",
    ],
  },
};

const DEFAULT_QUICK_HELP = {
  titulo: "Cadastro de Apoio",
  resumo:
    "Cadastros base que estruturam o Planejamento Agrícola, o Cockpit e as integrações.",
  dicas: [
    "Utilize a busca, ordenação nas colunas e filtros no topo para localizar registros rapidamente.",
    "Clique abaixo para entender como este cadastro se conecta ao fluxo completo do sistema.",
  ],
};

function AppHeader() {
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const { toggleSidebar } = useSidebar();
  const router = useRouter();
  const breadcrumb = getPageBreadcrumb(pathname);
  const title = breadcrumb.title;
  const breadcrumbTrail = breadcrumb.group
    ? `${breadcrumb.section} › ${breadcrumb.group}`
    : breadcrumb.section;
  const [user, setUser] = useState<UserData | null>(getStoredUser());
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);

  const quickHelp = SCREEN_QUICK_HELP[pathname] || DEFAULT_QUICK_HELP;

  useEffect(() => {
    // Carrega dados atualizados do usuário autenticado
    const stored = getStoredUser();
    if (stored) setUser(stored);

    api.getMe()
      .then((data) => setUser(data))
      .catch(() => { });
  }, []);

  const handleLogout = async () => {
    setIsLoggingOut(true);
    try {
      await api.logout();
    } catch {
      // Ignora erro e prossegue com redirecionamento
    } finally {
      setIsLoggingOut(false);
      router.navigate({ to: "/login" });
    }
  };

  const isUserAdmin = Boolean(
    user?.is_superuser ||
    user?.is_staff ||
    user?.profile?.grupo?.is_admin_padrao
  );
  const groupName =
    user?.profile?.grupo?.nome ||
    (isUserAdmin ? "Administrador" : "Sem Grupo");
  const groupColor =
    user?.profile?.grupo?.cor ||
    (isUserAdmin ? "#10B981" : "#3B82F6");
  const subtitleLabel =
    user?.profile?.cargo ||
    user?.profile?.departamento ||
    (isUserAdmin ? "Administrador" : groupName);

  const fullName = user
    ? (user.first_name ? `${user.first_name} ${user.last_name || ""}`.trim() : user.username)
    : "";

  return (
    <header className="sticky top-0 z-[46] grid h-16 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 border-b border-border bg-background/95 px-4 backdrop-blur sm:px-6 lg:px-8 2xl:px-10">
      <Button variant="ghost" size="icon" onClick={toggleSidebar} aria-label="Abrir ou recolher navegação">
        <Menu />
      </Button>
      <div className="min-w-0">
        <p className="truncate text-[11px] font-medium text-muted-foreground">{breadcrumbTrail}</p>
        <p className="truncate text-sm font-semibold text-foreground">{title}</p>
      </div>
      <div className="flex items-center gap-2.5" aria-label="Status do sistema e usuário">
        {/* Botão ? Ajuda Rápida + Atalho para Como Funciona (/guia) */}
        <Popover open={helpOpen} onOpenChange={setHelpOpen}>
          <PopoverTrigger asChild>
            <button
              type="button"
              aria-label="Ajuda rápida e fluxo operacional"
              title="Ajuda rápida e Como Funciona"
              className="inline-flex size-8 items-center justify-center rounded-full border border-border/80 bg-muted/40 text-muted-foreground hover:bg-primary/10 hover:text-primary hover:border-primary/40 transition-colors cursor-pointer"
            >
              <HelpCircle className="size-4" />
            </button>
          </PopoverTrigger>
          <PopoverContent align="end" sideOffset={8} className="w-80 p-0 shadow-lg border-border overflow-hidden">
            <div className="bg-primary/[0.06] border-b border-border/70 px-4 py-3 flex items-start gap-2.5">
              <div className="grid size-7 shrink-0 place-items-center rounded-lg bg-primary/15 text-primary mt-0.5">
                <HelpCircle className="size-4" />
              </div>
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-wider text-primary">
                  Ajuda Rápida desta Tela
                </p>
                <p className="text-xs font-bold text-foreground truncate">
                  {quickHelp.titulo}
                </p>
              </div>
            </div>

            <div className="p-4 space-y-3 text-xs">
              <p className="text-muted-foreground leading-relaxed">
                {quickHelp.resumo}
              </p>

              <ul className="space-y-1.5">
                {quickHelp.dicas.map((dica, idx) => (
                  <li key={idx} className="flex items-start gap-2 text-[11px] text-foreground/90 leading-relaxed">
                    <span className="text-primary font-bold mt-0.5">•</span>
                    <span>{dica}</span>
                  </li>
                ))}
              </ul>

              <div className="pt-2.5 border-t border-border/60">
                <Button
                  asChild
                  size="sm"
                  onClick={() => setHelpOpen(false)}
                  className="w-full h-8.5 text-xs font-semibold gap-1.5 cursor-pointer"
                >
                  <Link to="/guia">
                    <Compass className="size-3.5" />
                    Como Funciona (Fluxo Completo)
                    <ArrowRight className="size-3.5 ml-auto" />
                  </Link>
                </Button>
              </div>
            </div>
          </PopoverContent>
        </Popover>

        {user && (
          <div className="hidden sm:flex items-center gap-2 border-r border-border pr-3">
            <div className="flex flex-col text-right">
              <span className="text-xs font-semibold text-foreground truncate max-w-[140px]">
                {fullName}
              </span>
              <span className="text-[10px] text-muted-foreground uppercase tracking-wider truncate max-w-[160px]">
                {subtitleLabel}
              </span>
            </div>

            <HoverCard openDelay={120} closeDelay={150}>
              <HoverCardTrigger asChild>
                <button
                  type="button"
                  aria-label="Informações do usuário"
                  className="inline-flex size-7 items-center justify-center rounded-full border border-border/70 bg-muted/40 text-muted-foreground hover:bg-muted hover:text-foreground transition-colors cursor-pointer"
                >
                  <Info className="size-3.5" />
                </button>
              </HoverCardTrigger>
              <HoverCardContent align="end" sideOffset={8} className="w-72 p-4 space-y-3">
                <div className="flex items-start justify-between gap-2 border-b border-border/60 pb-2.5">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="grid size-8 shrink-0 place-items-center rounded-full bg-primary/10 text-primary border border-primary/20">
                      <UserIcon className="size-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-foreground truncate" title={fullName}>
                        {fullName}
                      </p>
                      <p className="text-[11px] text-muted-foreground font-mono truncate" title={user.email || user.username}>
                        {user.email || user.username}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="space-y-2 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] text-muted-foreground flex items-center gap-1.5 shrink-0">
                      <Mail className="size-3 text-muted-foreground" />
                      E-mail
                    </span>
                    <span className="font-mono text-[11px] text-foreground truncate" title={user.email || "—"}>
                      {user.email || "—"}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] text-muted-foreground flex items-center gap-1.5 shrink-0">
                      <Briefcase className="size-3 text-muted-foreground" />
                      Cargo
                    </span>
                    <span className="font-medium text-foreground truncate text-right" title={user.profile?.cargo || "—"}>
                      {user.profile?.cargo || "—"}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] text-muted-foreground flex items-center gap-1.5 shrink-0">
                      <Building2 className="size-3 text-muted-foreground" />
                      Depto
                    </span>
                    <span className="font-medium text-foreground truncate text-right" title={user.profile?.departamento || "—"}>
                      {user.profile?.departamento || "—"}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-1 border-t border-border/50">
                    <span className="text-[11px] text-muted-foreground flex items-center gap-1.5 shrink-0">
                      <Shield className="size-3 text-muted-foreground" />
                      Grupo
                    </span>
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
                  </div>
                </div>
              </HoverCardContent>
            </HoverCard>
          </div>
        )}

        <Button
          variant="ghost"
          size="sm"
          title="Encerrar sessão"
          aria-label="Encerrar sessão"
          onClick={handleLogout}
          disabled={isLoggingOut}
          className="cursor-pointer gap-1.5 text-muted-foreground hover:text-destructive hover:bg-destructive/10"
        >
          <LogOut className="size-4" />
          <span className="hidden text-xs md:inline">Sair</span>
        </Button>
      </div>
    </header >
  );
}

function FirstAccessOnboardingBanner() {
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const storedUser = getStoredUser();
    const uid = storedUser?.id || storedUser?.username || "default";
    const key = `cockpit_onboarding_guide_dismissed_v1_${uid}`;
    if (pathname === "/guia") {
      localStorage.setItem(key, "1");
      setVisible(false);
      return;
    }
    if (!localStorage.getItem(key)) {
      setVisible(true);
    }
  }, [pathname]);

  const handleDismiss = () => {
    if (typeof window !== "undefined") {
      const storedUser = getStoredUser();
      const uid = storedUser?.id || storedUser?.username || "default";
      localStorage.setItem(`cockpit_onboarding_guide_dismissed_v1_${uid}`, "1");
    }
    setVisible(false);
  };

  if (!visible || pathname === "/guia") return null;

  return (
    <div className="border-b border-primary/25 bg-gradient-to-r from-primary/10 via-sky-500/[0.06] to-transparent px-4 py-2.5 sm:px-6 lg:px-8 2xl:px-10">
      <div className="w-full flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-primary text-primary-foreground shadow-2xs">
            <Sparkles className="size-3.5" />
          </span>
          <p className="text-foreground leading-snug">
            <strong>Bem-vindo ao Cockpit Agrícola!</strong> Quer entender em 2 minutos como funciona o fluxo completo (planejamento, aprovação, monitoramento, ERP e indicadores)?
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
          <Button
            asChild
            size="sm"
            onClick={handleDismiss}
            className="h-7.5 px-3 text-[11px] font-semibold gap-1 cursor-pointer"
          >
            <Link to="/guia">
              <Compass className="size-3" />
              Ver Como Funciona
              <ArrowRight className="size-3" />
            </Link>
          </Button>
          <button
            type="button"
            onClick={handleDismiss}
            title="Dispensar boas-vindas"
            aria-label="Dispensar boas-vindas"
            className="inline-flex size-7 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground transition-colors cursor-pointer"
          >
            <X className="size-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  return (
    <SidebarProvider>
      <AppSidebar />
      <SidebarInset className="min-w-0 bg-workspace">
        <AppHeader />
        <FirstAccessOnboardingBanner />
        <div className="min-w-0 flex-1">{children}</div>
      </SidebarInset>
    </SidebarProvider>
  );
}