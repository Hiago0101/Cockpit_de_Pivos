import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  useRouterState,
  redirect,
  HeadContent,
  Scripts,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import { useEffect, useState, type ReactNode } from "react";

import appCss from "../styles.css?url";
import { reportLovableError } from "../lib/lovable-error-reporting";
import { AppShell } from "@/components/app-shell";
import { AuditJustificationModal } from "@/components/common/AuditJustificationModal";
import { Toaster } from "@/components/ui/sonner";
import { api, getAuthToken } from "@/services/api";

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">Page not found</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          The page you're looking for doesn't exist or has been moved.
        </p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Go home
          </Link>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: ErrorComponentProps) {
  console.error(error);
  const router = useRouter();
  useEffect(() => {
    reportLovableError(error, { boundary: "tanstack_root_error_component" });
  }, [error]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          This page didn't load
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Something went wrong on our end. You can try refreshing or head back home.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Try again
          </button>
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            Go home
          </a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  beforeLoad: ({ location }) => {
    if (typeof window !== "undefined") {
      const token = getAuthToken();
      const isAuth = localStorage.getItem("cockpit_authenticated") === "true";
      const isLoginPath = location.pathname === "/login";

      if (!isLoginPath && (!token || !isAuth)) {
        throw redirect({
          to: "/login",
          replace: true,
        });
      }
    }
  },
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { name: "author", content: "Cockpit Agrícola" },
    ],
    links: [
      {
        rel: "stylesheet",
        href: appCss,
      },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Manrope:wght@400;500;600;700&display=swap",
      },
      { rel: "icon", href: "/favicon.svg", type: "image/svg+xml" },
      { rel: "shortcut icon", href: "/favicon.svg", type: "image/svg+xml" },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  const isLogin = useRouterState({ select: (state) => state.location.pathname === "/login" });
  const router = useRouter();
  const [hasMounted, setHasMounted] = useState(false);

  useEffect(() => {
    setHasMounted(true);
  }, []);

  // Evita hydration mismatch (React #418) entre SSR e cliente mantendo render inicial idêntico até montar
  const isAuthenticated = hasMounted
    ? Boolean(getAuthToken()) && localStorage.getItem("cockpit_authenticated") === "true"
    : false;

  useEffect(() => {
    if (!hasMounted) return;

    const token = getAuthToken();
    const isAuth = localStorage.getItem("cockpit_authenticated") === "true";

    if ((!token || !isAuth) && !isLogin) {
      router.navigate({ to: "/login", replace: true });
    } else if (token && isAuth && !isLogin) {
      // Valida silenciosamente a sessão no backend para manter dados de usuário atualizados
      api.getMe().catch((err) => {
        console.warn("Sessão expirada ou inválida:", err.message);
        router.navigate({ to: "/login", replace: true });
      });
    }
  }, [isLogin, hasMounted, router]);

  // Se não estiver na rota de login e não estiver autenticado, NÃO renderiza nada do sistema
  if (!isLogin && !isAuthenticated) {
    return (
      <QueryClientProvider client={queryClient}>
        <div className="min-h-screen w-full bg-background" />
      </QueryClientProvider>
    );
  }

  return (
    <QueryClientProvider client={queryClient}>
      {isLogin ? <Outlet /> : <AppShell><Outlet /></AppShell>}
      <AuditJustificationModal />
      <Toaster richColors position="top-right" closeButton />
    </QueryClientProvider>
  );
}
