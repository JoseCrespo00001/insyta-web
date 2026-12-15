import { it, expect, vi, afterEach } from "vitest";
import { authHeader } from "@/lib/api";
import { switchOrganization } from "./organization";
import { loginDestination } from "./login-destination";
import {
  downloadAuditServerCsv,
  downloadClientsCsv,
  downloadContactsCsv,
} from "@/lib/projects/export";

const { getSession } = vi.hoisted(() => ({ getSession: vi.fn() }));
vi.mock("@/utils/supabase/client", () => ({
  createClient: () => ({ auth: { getSession } }),
}));
function session(id: string) {
  getSession.mockResolvedValue({
    data: { session: { access_token: "demo", user: { id } } },
  });
}
afterEach(() => {
  sessionStorage.clear();
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});

it("recarga al cambiar, separa la selección por identidad y excluye bootstrap y aceptación", async () => {
  const replace = vi.fn();
  vi.stubGlobal("window", { location: { replace } });
  session("a");
  await switchOrganization("org-a", "/projects/p1", "a");
  expect(replace).toHaveBeenCalledWith("/projects/p1");
  const bearer = { Authorization: "Bearer demo" };
  expect(await authHeader("/api/v1/projects")).toEqual({
    ...bearer,
    "X-Insyta-Org": "org-a",
  });
  expect(await authHeader("/api/v1/auth/bootstrap")).toEqual(bearer);
  expect(await authHeader("/api/v1/invitations/accept")).toEqual(bearer);
  session("b");
  expect(await authHeader()).toEqual(bearer);
  await expect(switchOrganization("org-a", "/dashboard", "a")).rejects.toThrow(
    "La sesión cambió",
  );
  expect(replace).toHaveBeenCalledTimes(1);
  session("a");
  expect(await authHeader("/api/v1/auth/organizations")).toHaveProperty(
    "X-Insyta-Org",
    "org-a",
  );
  await switchOrganization(null);
  expect(await authHeader()).toEqual(bearer);
});

it("reutiliza la organización activa en todas las descargas", async () => {
  const fetch = vi.fn().mockResolvedValue({ ok: false });
  vi.stubGlobal("window", { location: { replace: vi.fn() } });
  vi.stubGlobal("fetch", fetch);
  session("a");
  await switchOrganization("org-a");
  await expect(downloadClientsCsv("project")).rejects.toThrow();
  await expect(downloadAuditServerCsv("audit")).rejects.toThrow();
  await expect(downloadContactsCsv("project", "names")).rejects.toThrow();
  for (const [, options] of fetch.mock.calls)
    expect(options.headers["X-Insyta-Org"]).toBe("org-a");
  expect(fetch).toHaveBeenCalledTimes(3);
});

it("solo permite el retorno a invitación sin token ni parámetros", () => {
  expect(loginDestination("/invitacion")).toBe("/invitacion");
  expect(loginDestination("/invitacion#token=x")).toBe("/dashboard");
  expect(loginDestination("/invitacion?token=x")).toBe("/dashboard");
});

it("distingue una exportación vacía de un error de descarga", async () => {
  const fetch = vi.fn().mockResolvedValue({ ok: true, status: 204 });
  vi.stubGlobal("fetch", fetch);
  session("a");
  await expect(downloadContactsCsv("proyecto", "phones")).resolves.toBe(false);
  expect(fetch).toHaveBeenCalledWith(
    expect.stringContaining("/projects/proyecto/clients/contacts.csv?fields=phones"),
    expect.objectContaining({ cache: "no-store" }),
  );
});
