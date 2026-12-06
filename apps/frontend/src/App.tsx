import { AuthProvider } from "./auth/AuthProvider";
import { AuthPage } from "./pages/AuthPage";
import { LegalPage } from "./pages/LegalPage";
import { lazy, Suspense, useEffect, useState } from "react";
import type { MouseEvent } from "react";

import { Footer } from "./components/Footer";
import { Header } from "./components/Header";
import { t, useLocale } from "./i18n";
import type { HealthResponse, HealthStatus } from "./health";
import { getPageFromPath } from "./navigation";
import type { Page } from "./navigation";
import { EmployeePanelPage } from "./pages/EmployeePanelPage";
import { HomePage } from "./pages/HomePage";
import { MenuPage } from "./pages/MenuPage";
import { OrderPage } from "./pages/OrderPage";
import { DesignSystemPage } from "./pages/DesignSystemPage";
import { SharedOrderPage } from "./pages/SharedOrderPage";
const UserActivityPage = lazy(() =>
  import("./pages/UserActivityPage").then((module) => ({
    default: module.UserActivityPage,
  })),
);
import { BackendEmployeePanel } from "./pages/BackendEmployeePanel";
import { FilesPage } from "./pages/FilesPage";
import { demoMode } from "./api/client";

export function App() {
  return (
    <AuthProvider>
      <Application />
    </AuthProvider>
  );
}

function Application() {
  const locale = useLocale();
  const [status, setStatus] = useState<HealthStatus>("checking");
  const [page, setPage] = useState<Page>(getPageFromPath);

  useEffect(() => {
    const controller = new AbortController();

    async function checkHealth() {
      try {
        const response = await fetch("/api/health", {
          headers: { Accept: "application/json" },
          signal: controller.signal,
        });

        if (!response.ok) {
          throw new Error("Health check failed");
        }

        const health = (await response.json()) as HealthResponse;
        setStatus(
          health.status === "ok" && health.services.database === "up"
            ? "online"
            : "offline",
        );
      } catch (error) {
        if (!(error instanceof DOMException && error.name === "AbortError")) {
          setStatus("offline");
        }
      }
    }

    void checkHealth();
    return () => controller.abort();
  }, []);

  useEffect(() => {
    function syncPage() {
      setPage(getPageFromPath());
    }

    window.addEventListener("popstate", syncPage);
    return () => window.removeEventListener("popstate", syncPage);
  }, []);

  function navigate(path: string, event: MouseEvent<HTMLAnchorElement>) {
    if (
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    )
      return;
    event.preventDefault();
    window.history.pushState({}, "", path);
    setPage(getPageFromPath());
    window.dispatchEvent(new Event("picasso-navigation"));
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function goToContact(event: MouseEvent<HTMLAnchorElement>) {
    event.preventDefault();

    if (window.location.pathname !== "/") {
      window.history.pushState({}, "", "/");
      setPage("home");
    }

    window.setTimeout(() => {
      document
        .getElementById("contacto")
        ?.scrollIntoView({ behavior: "smooth" });
    }, 0);
  }

  const statusText = t(
    {
      checking: "Comprobando servicios",
      online: "Application and database are online",
      offline: "Servicios no disponibles",
    }[status],
  );

  return (
    <main className="min-h-screen bg-[#242424] text-zinc-100 selection:bg-[#e8b45f] selection:text-zinc-950">
      <Header navigate={navigate} goToContact={goToContact} />
      {page === "login" || page === "register" || page === "account" ? (
        <AuthPage mode={page} navigate={navigate} />
      ) : page === "privacy" || page === "terms" ? (
        <LegalPage kind={page} navigate={navigate} />
      ) : page === "design-system" ? (
        <DesignSystemPage />
      ) : page === "user-activity" ? (
        <Suspense
          fallback={
            <p role="status" className="px-5 py-32">
              {
                {
                  es: "Cargando página…",
                  en: "Loading page…",
                  pt: "A carregar página…",
                }[locale]
              }
            </p>
          }
        >
          <UserActivityPage />
        </Suspense>
      ) : page === "files" ? (
        <FilesPage />
      ) : page === "shared-order" ? (
        <SharedOrderPage navigate={navigate} />
      ) : page === "employees" || page === "notifications" ? (
        demoMode() ? (
          <EmployeePanelPage navigate={navigate} />
        ) : (
          <BackendEmployeePanel
            navigate={navigate}
            showNotifications={page === "notifications"}
          />
        )
      ) : page === "menu" ? (
        <MenuPage navigate={navigate} />
      ) : page === "order" ? (
        <OrderPage navigate={navigate} />
      ) : (
        <HomePage navigate={navigate} goToContact={goToContact} />
      )}
      <Footer navigate={navigate} status={status} statusText={statusText} />
    </main>
  );
}
