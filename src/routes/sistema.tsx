import { useEffect, useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  Leaf,
  Sparkles,
  RefreshCw,
  Globe,
  ExternalLink,
  CheckCircle2,
  AlertTriangle,
  ShieldCheck,
  Calendar,
  Tag,
  Search,
  ChevronDown,
  ChevronUp,
  Wrench,
  Bug,
  Layers,
  GitMerge,
  User as UserIcon,
  Server,
  Compass,
  ArrowRight,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { api, getStoredUser } from "@/services/api";
import {
  APP_INFO,
  APP_RELEASES,
  type ReleaseChangeCategory,
} from "@/config/releases";

export const Route = createFileRoute("/sistema")({
  head: () => ({
    meta: [
      { title: "Sobre & Novidades — Cockpit Agrícola" },
      {
        name: "description",
        content:
          "Informações sobre o Cockpit Agrícola e histórico de novidades e melhorias de cada versão liberada.",
      },
      { property: "og:title", content: "Sobre & Novidades — Cockpit Agrícola" },
      {
        property: "og:description",
        content:
          "Informações sobre o Cockpit Agrícola e histórico de novidades e melhorias de cada versão liberada.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: SobreENovidadesPage,
});

const CATEGORY_META: Record<
  ReleaseChangeCategory,
  {
    label: string;
    badgeClass: string;
    icon: typeof Sparkles;
  }
> = {
  novidade: {
    label: "Novidade",
    badgeClass:
      "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/35",
    icon: Sparkles,
  },
  melhoria: {
    label: "Melhoria",
    badgeClass:
      "bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/35",
    icon: Wrench,
  },
  seguranca: {
    label: "Segurança",
    badgeClass:
      "bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/35",
    icon: ShieldCheck,
  },
  correcao: {
    label: "Correção",
    badgeClass:
      "bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/35",
    icon: Bug,
  },
};

function SobreENovidadesPage() {
  const [healthState, setHealthState] = useState<"checking" | "ok" | "error">("checking");
  const [healthLabel, setHealthLabel] = useState<string>("Verificando...");
  const [isChecking, setIsChecking] = useState(false);

  const [searchQuery, setSearchQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<"TODAS" | ReleaseChangeCategory>("TODAS");
  const [expandedVersions, setExpandedVersions] = useState<Set<string>>(
    () => new Set(APP_RELEASES.slice(0, 2).map((r) => r.versao))
  );

  const user = getStoredUser();
  const currentYear = new Date().getFullYear();

  const checkApi = async () => {
    setIsChecking(true);
    setHealthState("checking");
    try {
      const res = await api.checkHealth();
      if (res.status === "ok") {
        setHealthState("ok");
        setHealthLabel("Operacional");
      } else {
        setHealthState("ok");
        setHealthLabel(res.status || "Operacional");
      }
    } catch {
      setHealthState("error");
      setHealthLabel("Indisponível");
    } finally {
      setIsChecking(false);
    }
  };

  useEffect(() => {
    checkApi();
  }, []);

  const isUserAdmin = Boolean(
    user?.is_superuser || user?.is_staff || user?.profile?.grupo?.is_admin_padrao
  );
  const fullName = user
    ? user.first_name
      ? `${user.first_name} ${user.last_name || ""}`.trim()
      : user.username
    : "—";
  const groupName =
    user?.profile?.grupo?.nome || (isUserAdmin ? "Administrador" : "Usuário");

  const isFiltering = searchQuery.trim().length > 0 || categoryFilter !== "TODAS";

  const filteredReleases = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return APP_RELEASES.map((release) => {
      const releaseMatchesHeader =
        !q ||
        release.versao.toLowerCase().includes(q) ||
        release.titulo.toLowerCase().includes(q) ||
        release.resumo.toLowerCase().includes(q) ||
        release.data.toLowerCase().includes(q);

      const matchedChanges = release.alteracoes.filter((item) => {
        if (categoryFilter !== "TODAS" && item.categoria !== categoryFilter) {
          return false;
        }
        if (!q) return true;
        if (releaseMatchesHeader && categoryFilter === "TODAS") return true;
        const haystack = [item.titulo, item.descricao, item.modulo || "", item.categoria]
          .join(" ")
          .toLowerCase();
        return haystack.includes(q);
      });

      return {
        ...release,
        alteracoes: matchedChanges,
      };
    }).filter((r) => r.alteracoes.length > 0);
  }, [searchQuery, categoryFilter]);

  const totalAlteracoesCount = useMemo(
    () => APP_RELEASES.reduce((acc, r) => acc + r.alteracoes.length, 0),
    []
  );

  const toggleVersion = (versao: string) => {
    setExpandedVersions((prev) => {
      const next = new Set(prev);
      if (next.has(versao)) next.delete(versao);
      else next.add(versao);
      return next;
    });
  };

  const allExpanded =
    filteredReleases.length > 0 &&
    filteredReleases.every((r) => expandedVersions.has(r.versao));

  const handleToggleExpandAll = () => {
    if (allExpanded) {
      setExpandedVersions(new Set(APP_RELEASES.slice(0, 1).map((r) => r.versao)));
    } else {
      setExpandedVersions(new Set(APP_RELEASES.map((r) => r.versao)));
    }
  };

  return (
    <div className="flex-1 min-w-0 w-full space-y-6 p-4 sm:p-6 lg:p-8 2xl:px-10">
      {/* Banner Institucional / Hero */}
      <Card className="border-border overflow-hidden shadow-xs">
        <div className="bg-gradient-to-r from-primary/10 via-primary/[0.04] to-transparent p-5 sm:p-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3.5">
              <div className="grid size-12 shrink-0 place-items-center rounded-xl bg-primary text-primary-foreground shadow-sm">
                <Leaf className="size-6" strokeWidth={2.2} />
              </div>
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-foreground">
                    {APP_INFO.nome}
                  </h1>
                  <Badge className="font-mono text-xs px-2 py-0.5 bg-primary/15 text-primary border border-primary/30 hover:bg-primary/20">
                    v{APP_INFO.versaoAtual}
                  </Badge>
                  <Badge
                    variant="outline"
                    className={`text-[11px] gap-1 ${
                      healthState === "ok"
                        ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                        : healthState === "error"
                          ? "border-destructive/40 bg-destructive/10 text-destructive"
                          : "border-border text-muted-foreground"
                    }`}
                  >
                    {healthState === "ok" ? (
                      <CheckCircle2 className="size-3" />
                    ) : healthState === "error" ? (
                      <AlertTriangle className="size-3" />
                    ) : (
                      <RefreshCw className="size-3 animate-spin" />
                    )}
                    API {healthLabel}
                  </Badge>
                </div>
                <p className="text-xs sm:text-sm text-muted-foreground max-w-2xl">
                  {APP_INFO.subtitulo} — desenvolvido para centralizar o cronograma de plantio,
                  colheita, mapas georreferenciados e integrações do{" "}
                  <strong className="text-foreground">{APP_INFO.organizacao}</strong>.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <Button
                asChild
                size="sm"
                className="h-8.5 text-xs gap-1.5 font-semibold cursor-pointer shadow-xs"
              >
                <Link to="/guia">
                  <Compass className="size-3.5" />
                  Como Funciona o Sistema
                  <ArrowRight className="size-3.5" />
                </Link>
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={checkApi}
                disabled={isChecking}
                className="h-8.5 text-xs gap-1.5 cursor-pointer"
              >
                <RefreshCw className={`size-3.5 ${isChecking ? "animate-spin" : ""}`} />
                Verificar Conexão
              </Button>
              <a
                href={APP_INFO.siteUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-8.5 items-center gap-1.5 rounded-md border border-border bg-background px-3 text-xs font-medium text-foreground hover:bg-muted transition-colors"
              >
                <Globe className="size-3.5 text-primary" />
                {APP_INFO.organizacao}
                <ExternalLink className="size-3 text-muted-foreground" />
              </a>
            </div>
          </div>
        </div>
      </Card>

      {/* Destaque Interativo: Guia de Fluxo Operacional */}
      <Card className="border-primary/30 bg-gradient-to-r from-primary/[0.06] via-sky-500/[0.04] to-transparent shadow-xs">
        <CardContent className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/15 text-primary border border-primary/25">
              <Compass className="size-5" />
            </div>
            <div className="space-y-0.5">
              <h2 className="text-sm font-bold text-foreground">
                Novo no Cockpit Agrícola? Conheça o Fluxo Operacional
              </h2>
              <p className="text-xs text-muted-foreground max-w-2xl leading-relaxed">
                Veja passo a passo como funciona o ciclo completo — do planejamento e aprovação ao monitoramento no Cockpit, atualizações via integração ERP, indicadores e histórico de auditoria — além de quem é responsável por cada etapa.
              </p>
            </div>
          </div>
          <Button
            asChild
            variant="outline"
            size="sm"
            className="h-9 text-xs font-semibold gap-1.5 border-primary/40 text-primary hover:bg-primary/10 shrink-0 cursor-pointer"
          >
            <Link to="/guia">
              Abrir Guia Interativo
              <ArrowRight className="size-3.5" />
            </Link>
          </Button>
        </CardContent>
      </Card>

      {/* Seção 1: Informações sobre o Sistema */}
      <div className="grid gap-4 md:grid-cols-3">
        {/* Card 1: Dados da Versão & Organização */}
        <Card className="border-border">
          <CardHeader className="pb-2.5">
            <CardTitle className="text-sm font-bold flex items-center gap-2">
              <Tag className="size-4 text-primary" />
              Sobre a Plataforma
            </CardTitle>
            <CardDescription className="text-xs">
              Identificação e ciclo de liberações
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            <div className="flex items-center justify-between border-b border-border/50 pb-1.5">
              <span className="text-muted-foreground">Versão instalada</span>
              <span className="font-mono font-bold text-foreground">
                v{APP_INFO.versaoAtual}
              </span>
            </div>
            <div className="flex items-center justify-between border-b border-border/50 pb-1.5">
              <span className="text-muted-foreground">Última atualização</span>
              <span className="font-medium text-foreground">{APP_INFO.dataUltimaVersao}</span>
            </div>
            <div className="flex items-center justify-between border-b border-border/50 pb-1.5">
              <span className="text-muted-foreground">Versões publicadas</span>
              <span className="font-medium text-foreground">
                {APP_INFO.totalVersoes} ({totalAlteracoesCount} melhorias)
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Organização</span>
              <span className="font-semibold text-foreground">{APP_INFO.organizacao}</span>
            </div>
          </CardContent>
        </Card>

        {/* Card 2: Sessão e Conectividade */}
        <Card className="border-border">
          <CardHeader className="pb-2.5">
            <CardTitle className="text-sm font-bold flex items-center gap-2">
              <Server className="size-4 text-primary" />
              Ambiente & Sessão Atual
            </CardTitle>
            <CardDescription className="text-xs">
              Status de comunicação e acesso ativo
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            <div className="flex items-center justify-between border-b border-border/50 pb-1.5">
              <span className="text-muted-foreground">Serviço da API</span>
              <span
                className={`font-semibold ${
                  healthState === "ok"
                    ? "text-emerald-600 dark:text-emerald-400"
                    : healthState === "error"
                      ? "text-destructive"
                      : "text-muted-foreground"
                }`}
              >
                {healthLabel}
              </span>
            </div>
            <div className="flex items-center justify-between border-b border-border/50 pb-1.5 gap-2">
              <span className="text-muted-foreground shrink-0">Usuário conectado</span>
              <span className="font-medium text-foreground truncate flex items-center gap-1">
                <UserIcon className="size-3 text-muted-foreground shrink-0" />
                {fullName}
              </span>
            </div>
            <div className="flex items-center justify-between border-b border-border/50 pb-1.5">
              <span className="text-muted-foreground">Grupo de acesso</span>
              <span className="font-medium text-foreground">{groupName}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Autenticação</span>
              <span className="font-medium text-foreground">Microsoft 365 / RBAC</span>
            </div>
          </CardContent>
        </Card>

        {/* Card 3: Pilares da Solução */}
        <Card className="border-border">
          <CardHeader className="pb-2.5">
            <CardTitle className="text-sm font-bold flex items-center gap-2">
              <Layers className="size-4 text-primary" />
              Principais Recursos
            </CardTitle>
            <CardDescription className="text-xs">
              Módulos integrados do Cockpit Agrícola
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5 text-xs text-muted-foreground">
            <div className="flex items-start gap-2">
              <Calendar className="size-3.5 text-primary shrink-0 mt-0.5" />
              <span>
                <strong className="text-foreground">Cockpit & Mapa:</strong> cronograma Gantt de
                talhões irrigados e de sequeiro, subdivisões, janelas livres e mapa georreferenciado.
              </span>
            </div>
            <div className="flex items-start gap-2">
              <GitMerge className="size-3.5 text-primary shrink-0 mt-0.5" />
              <span>
                <strong className="text-foreground">Integrações API:</strong> sincronização
                configurável com conciliação (Merge), Query Params e regras automáticas.
              </span>
            </div>
            <div className="flex items-start gap-2">
              <ShieldCheck className="size-3.5 text-primary shrink-0 mt-0.5" />
              <span>
                <strong className="text-foreground">Governança:</strong> permissões por fazenda,
                status e campo, além de auditoria com justificativa e timeline.
              </span>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Seção 2: Novidades das Versões (Release Notes) */}
      <div className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="text-lg font-bold tracking-tight text-foreground flex items-center gap-2">
              <Sparkles className="size-5 text-primary" />
              Novidades por Versão
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Acompanhe tudo o que foi entregue, aprimorado e corrigido em cada liberação do
              sistema.
            </p>
          </div>

          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={handleToggleExpandAll}
            className="h-8 text-xs text-muted-foreground hover:text-foreground gap-1 self-start sm:self-auto cursor-pointer"
          >
            {allExpanded ? (
              <>
                <ChevronUp className="size-3.5" />
                Recolher versões antigas
              </>
            ) : (
              <>
                <ChevronDown className="size-3.5" />
                Expandir todas ({APP_RELEASES.length})
              </>
            )}
          </Button>
        </div>

        {/* Barra de Pesquisa e Filtros de Categoria */}
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between rounded-xl border border-border bg-card p-3">
          <div className="relative flex-1 max-w-md">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Pesquisar novidade, módulo ou versão (ex: Merge, Cockpit, 1.5)..."
              className="pl-8 h-8.5 text-xs"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: "TODAS", label: "Todas" },
                { id: "novidade", label: "Novidades" },
                { id: "melhoria", label: "Melhorias" },
                { id: "seguranca", label: "Segurança" },
                { id: "correcao", label: "Correções" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setCategoryFilter(opt.id)}
                className={`rounded-md border px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                  categoryFilter === opt.id
                    ? "border-primary bg-primary/10 text-primary"
                    : "border-border bg-background text-muted-foreground hover:bg-muted/50 hover:text-foreground"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Timeline de Versões */}
        {filteredReleases.length === 0 ? (
          <Card className="border-dashed border-border">
            <CardContent className="py-12 text-center text-xs text-muted-foreground">
              Nenhuma novidade encontrada para os filtros aplicados.
            </CardContent>
          </Card>
        ) : (
          <div className="relative space-y-4 before:absolute before:left-[15px] before:top-4 before:bottom-4 before:w-px before:bg-border/80 pl-10">
            {filteredReleases.map((release) => {
              const isLatest = release.versao === APP_INFO.versaoAtual;
              const isExpanded = isFiltering || expandedVersions.has(release.versao);

              return (
                <div key={release.versao} className="relative">
                  {/* Marcador da Timeline */}
                  <span
                    className={`absolute -left-10 top-5 grid size-8 place-items-center rounded-full border-2 bg-background ${
                      isLatest
                        ? "border-primary text-primary shadow-xs"
                        : "border-border text-muted-foreground"
                    }`}
                  >
                    <Sparkles className="size-3.5" />
                  </span>

                  <Card
                    className={`border-border transition-colors ${
                      isLatest ? "border-primary/40 shadow-xs" : ""
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => toggleVersion(release.versao)}
                      className="w-full text-left p-4 sm:p-5 flex items-start justify-between gap-3 hover:bg-muted/20 transition-colors cursor-pointer"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge
                            variant={isLatest ? "default" : "secondary"}
                            className="font-mono text-xs px-2 py-0"
                          >
                            v{release.versao}
                          </Badge>
                          {isLatest && (
                            <Badge
                              variant="outline"
                              className="text-[10px] py-0 border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 font-semibold"
                            >
                              Mais recente
                            </Badge>
                          )}
                          <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground font-medium">
                            <Calendar className="size-3" />
                            {release.data}
                          </span>
                          <span className="text-[11px] text-muted-foreground">
                            · {release.alteracoes.length}{" "}
                            {release.alteracoes.length === 1 ? "item" : "itens"}
                          </span>
                        </div>
                        <h3 className="text-sm sm:text-base font-bold text-foreground">
                          {release.titulo}
                        </h3>
                        <p className="text-xs text-muted-foreground leading-relaxed">
                          {release.resumo}
                        </p>
                      </div>

                      <span className="mt-1 text-muted-foreground shrink-0">
                        {isExpanded ? (
                          <ChevronUp className="size-4" />
                        ) : (
                          <ChevronDown className="size-4" />
                        )}
                      </span>
                    </button>

                    {isExpanded && (
                      <CardContent className="pt-0 pb-4 sm:pb-5 px-4 sm:px-5">
                        <div className="border-t border-border/60 pt-3.5 space-y-2.5">
                          {release.alteracoes.map((item, idx) => {
                            const meta = CATEGORY_META[item.categoria];
                            const CatIcon = meta.icon;
                            return (
                              <div
                                key={`${release.versao}-${idx}`}
                                className="rounded-lg border border-border/60 bg-muted/20 p-3 flex flex-col gap-1.5"
                              >
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <Badge
                                    variant="outline"
                                    className={`text-[10px] py-0 px-1.5 gap-1 font-semibold ${meta.badgeClass}`}
                                  >
                                    <CatIcon className="size-2.5" />
                                    {meta.label}
                                  </Badge>
                                  {item.modulo && (
                                    <Badge
                                      variant="outline"
                                      className="text-[10px] py-0 px-1.5 font-medium text-muted-foreground"
                                    >
                                      {item.modulo}
                                    </Badge>
                                  )}
                                  <span className="text-xs font-bold text-foreground">
                                    {item.titulo}
                                  </span>
                                </div>
                                <p className="text-xs text-muted-foreground leading-relaxed">
                                  {item.descricao}
                                </p>
                              </div>
                            );
                          })}
                        </div>
                      </CardContent>
                    )}
                  </Card>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Rodapé Institucional */}
      <div className="border-t border-border/70 pt-4 pb-2 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-muted-foreground">
        <span>
          © {currentYear}. Todos os direitos reservados. —{" "}
          <strong className="text-foreground">{APP_INFO.organizacao}</strong>
        </span>
        <a
          href={APP_INFO.siteUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 text-primary hover:underline font-medium"
        >
          <Globe className="size-3.5" />
          www.grupofarroupilha.com
          <ExternalLink className="size-3" />
        </a>
      </div>
    </div>
  );
}
