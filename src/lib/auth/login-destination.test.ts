import { createElement } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { QueryError } from "@/components/shared/query-error";
import { ApiError } from "@/lib/api";
import { loginDestination } from "./login-destination";

describe("Destino tras autenticar", () => {
  it.each([
    "/dashboard?panel=1",
    "/conversations?project=p1&chat=c2",
    "/projects",
    "/projects/",
    "/projects/proj_123-a?tab=auditorias&audit=aud_1&view=kanban",
    "/projects/demo?compose=c1&compose=c2&q=a%20b%2Bc",
    "/flows/flj_12?version=3",
    "/perfil?section=extensiones",
    "/improvements",
    "/supervisor",
  ])("conserva la ruta y consulta de %s", (value) => {
    expect(loginDestination(value)).toBe(value);
  });

  it.each([
    null,
    "",
    "/",
    "projects",
    "/login",
    "/register",
    "/forgot-password",
    "/auth/callback?next=/projects",
    "/api/v1/projects",
    "/flows",
    "/projects/foo/otro",
    "/projects//sitio.test",
    "/projects/../login",
    "/projects/%2e%2e",
    "/projects/%252f%252fsitio.test",
    "/projects/abc%2fdef",
    "/projects/abc%5cdef",
    "/%2Fprojects",
    "https://insyta.test/projects",
    "https://insyta.test.otro.test/projects",
    "//insyta.test/projects",
    "//insyta.test@otro.test/projects",
    "/projects.ejemplo.test",
    "/projects@otro.test",
    "/projects-falso",
    "/conversations2",
    "/supervisor.fake",
    "/perfil/extra",
    "/projects/ａ",
    "/\\otro.test",
    "/projects\\otro.test",
    "/projects\n",
    "/projects?x=\r",
    " /projects",
    "javascript:void(0)",
  ])("descarta destinos externos, ambiguos o públicos (%s)", (value) => {
    expect(loginDestination(value)).toBe("/dashboard");
  });
});

describe("Enlace de sesión vencida", () => {
  afterEach(() => window.history.replaceState(null, "", "/"));

  it("codifica next una sola vez y conserva el chat y los parámetros repetidos", () => {
    const origin = "/projects/p1?tab=conversaciones&chat=c1&q=a%20b&q=c%2Bd";
    window.history.replaceState(null, "", origin);
    render(
      createElement(QueryError, {
        error: new ApiError(401, ""),
        retry: vi.fn(),
      }),
    );
    const link = screen.getByRole<HTMLAnchorElement>("link", {
      name: "Iniciar sesión",
    });
    const url = new URL(link.href);
    expect(url.pathname).toBe("/login");
    expect(url.searchParams.getAll("next")).toEqual([origin]);
    expect(loginDestination(url.searchParams.get("next"))).toBe(origin);
    window.history.replaceState(null, "", "/perfil?section=extensiones");
    fireEvent(window, new PopStateEvent("popstate"));
    expect(new URL(link.href).searchParams.get("next")).toBe(
      "/perfil?section=extensiones",
    );
  });

  it("evita el bucle en una ruta pública y no ofrece reingresar por un 403", () => {
    window.history.replaceState(null, "", "/login?next=/login");
    const error = (code: number) =>
      createElement(QueryError, {
        error: new ApiError(code, ""),
        retry: vi.fn(),
      });
    const view = render(error(401));
    expect(screen.getByRole("link")).toHaveAttribute("href", "/login");
    view.rerender(error(403));
    expect(screen.queryByRole("link")).toBeNull();
  });
});
