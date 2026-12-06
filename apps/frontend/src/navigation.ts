import type { MouseEvent } from "react";

export type Page =
  | "employees"
  | "files"
  | "home"
  | "menu"
  | "order"
  | "design-system"
  | "user-activity"
  | "shared-order"
  | "privacy"
  | "terms"
  | "login"
  | "register"
  | "account"
  | "notifications";

export const employeeNotificationsPath = "/empleados/notificaciones";

export interface NavigationHandlers {
  navigate: (path: string, event: MouseEvent<HTMLAnchorElement>) => void;
  goToContact: (event: MouseEvent<HTMLAnchorElement>) => void;
}

export function getPageFromPath(): Page {
  const path = window.location.pathname.replace(/\/+$/, "");
  if (path === "/entrar" || path === "/login") return "login";
  if (path === "/registro" || path === "/register") return "register";
  if (
    path === employeeNotificationsPath ||
    path === "/notificaciones" ||
    path === "/notifications"
  )
    return "notifications";
  if (path === "/cuenta" || path === "/account") return "account";
  if (path === "/privacidad" || path === "/privacy") return "privacy";
  if (path === "/terminos" || path === "/terms") return "terms";
  if (window.location.pathname === "/design-system") return "design-system";
  if (
    window.location.pathname === "/pedido" ||
    window.location.pathname.startsWith("/pedido/") ||
    window.location.pathname === "/order" ||
    window.location.pathname.startsWith("/order/")
  ) {
    return "order";
  }

  if (window.location.pathname === "/menu") {
    return "menu";
  }

  if (window.location.pathname === "/mesa") {
    return "shared-order";
  }

  if (window.location.pathname === "/actividad") {
    return "user-activity";
  }

  if (
    window.location.pathname === "/archivos" ||
    window.location.pathname === "/files"
  ) {
    return "files";
  }

  if (window.location.pathname === "/empleados") {
    return "employees";
  }

  return "home";
}

export function navigateTo(path: string, replace = false) {
  window.history[replace ? "replaceState" : "pushState"]({}, "", path);
  window.dispatchEvent(new PopStateEvent("popstate"));
  window.scrollTo({ top: 0, behavior: "smooth" });
}
