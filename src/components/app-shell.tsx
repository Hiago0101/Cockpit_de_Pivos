import { useState, useEffect, type ReactNode } from "react";
import { LogOut, Menu, Info, Shield, Mail, Briefcase, Building2, User as UserIcon } from "lucide-react";
import { useRouter, useRouterState } from "@tanstack/react-router";

import { AppSidebar } from "@/components/app-sidebar";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { HoverCard, HoverCardContent, HoverCardTrigger } from "@/components/ui/hover-card";
import { SidebarInset, SidebarProvider, useSidebar } from "@/components/ui/sidebar";
import { getPageTitle } from "@/config/navigation";
import { api, getStoredUser, type UserData } from "@/services/api";

function AppHeader() {
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const { toggleSidebar } = useSidebar();
  const router = useRouter();
  const title = getPageTitle(pathname);
  const [user, setUser] = useState<UserData | null>(getStoredUser());
  const [isLoggingOut, setIsLoggingOut] = useState(false);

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
    user?.profile?.grupo?.is_admin_padrao ||
    (!user?.profile?.grupo && user?.profile?.role === "ADMIN")
  );
  const groupName =
    user?.profile?.grupo?.nome ||
    user?.profile?.role_display ||
    (isUserAdmin ? "Administrador" : "Usuário");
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
    <header className="sticky top-0 z-[46] grid h-16 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 border-b border-border bg-background/95 px-4 backdrop-blur sm:px-6">
      <Button variant="ghost" size="icon" onClick={toggleSidebar} aria-label="Abrir ou recolher navegação">
        <Menu />
      </Button>
      <div className="min-w-0">
        <p className="truncate text-[11px] font-medium text-muted-foreground">Gestão agrícola</p>
        <p className="truncate text-sm font-semibold text-foreground">{title}</p>
      </div>
      <div className="flex items-center gap-2.5" aria-label="Status do sistema e usuário">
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

export function AppShell({ children }: { children: ReactNode }) {
  return (
    <SidebarProvider>
      <AppSidebar />
      <SidebarInset className="min-w-0 bg-workspace">
        <AppHeader />
        <div className="min-w-0 flex-1">{children}</div>
      </SidebarInset>
    </SidebarProvider>
  );
}