import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  act,
  render,
  screen,
  fireEvent,
  waitFor,
} from "@testing-library/react";
import { it, expect, vi, afterEach } from "vitest";
import * as apiModule from "@/lib/api";
import { ApiError, api } from "@/lib/api";
import { TeamSection } from "./team-section";

for (const name of [
  "scrollIntoView",
  "hasPointerCapture",
  "releasePointerCapture",
]) {
  if (!(name in HTMLElement.prototype))
    Object.defineProperty(HTMLElement.prototype, name, {
      configurable: true,
      value: vi.fn(),
    });
}

const { changeOrg } = vi.hoisted(() => ({ changeOrg: vi.fn() }));
vi.mock("@/lib/auth/organization", () => ({ switchOrganization: changeOrg }));
vi.mock("@/lib/queries", () => ({
  useProjects: () => ({
    data: [
      { name: "Proyecto", publicId: "p1" },
      { name: "Proyecto", publicId: "p2" },
    ],
  }),
}));

function setup(admin = true, project = "p2") {
  const client = new QueryClient();
  const get = vi.spyOn(api, "get").mockImplementation(async (path) => {
    if (path.endsWith("/organizations"))
      return {
        currentOrgId: "a",
        organizations: [
          { name: "Personal", orgId: "a", role: "owner" },
          { name: "Equipo", orgId: "b", role: "viewer" },
        ],
      };
    if (path.endsWith("/invitations"))
      return {
        contacts: [
          { id: "u1", email: "ana@actual.test", role: "owner" },
          { id: "u2", email: "bruno@actual.test", role: "reader" },
        ],
        invitations: ["accepted", "pending", "expired"].map((status, i) => ({
          id: String(i),
          status,
          email: i ? status + "@destino.test" : "bruno@actual.test",
          expiresAt: "2027-01-01T10:00:00Z",
        })),
      };
    throw new Error("Ruta imprevista");
  });
  const fetch = vi.spyOn(apiModule, "apiFetch").mockResolvedValue({
    members: [{ id: "u1", name: "Ana" }],
    readers: [{ id: "u2", name: "Bruno" }],
    currentUserId: "u1",
    canDistribute: admin,
  });
  render(
    <QueryClientProvider client={client}>
      <TeamSection initialProject={project} />
    </QueryClientProvider>,
  );
  return { client, get, fetch };
}
afterEach(() => {
  vi.restoreAllMocks();
  vi.resetAllMocks();
});

async function invite() {
  const email = await screen.findByRole("textbox", {
    name: "Correo de la persona",
  });
  fireEvent.change(email, { target: { value: "invitada@example.test" } });
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "Crear invitación" }));
  });
}

it("usa el proyecto elegido y descarta el enlace al cambiar de proyecto sin cachear el secreto", async () => {
  const token = "x".repeat(43);
  const post = vi.spyOn(api, "post").mockResolvedValue({ token });
  const { client } = setup();
  await invite();
  const link = await screen.findByRole("textbox", {
    name: "Enlace de invitación",
  });
  expect(link).toHaveValue(
    window.location.origin + "/invitacion#token=" + token,
  );
  expect(post).toHaveBeenCalledWith("/api/v1/projects/p2/invitations", {
    email: "invitada@example.test",
  });
  expect(client.getMutationCache().getAll()).toHaveLength(0);
  expect(JSON.stringify(client.getQueriesData({}))).not.toContain(token);
  const select = screen.getByRole("combobox", { name: "Proyecto" });
  expect(select).toHaveTextContent("Proyecto · p2");
  fireEvent.keyDown(select, { key: "Enter" });
  fireEvent.click(await screen.findByRole("option", { name: "Proyecto · p1" }));
  expect(screen.queryByLabelText("Enlace de invitación")).toBeNull();
  expect(await screen.findByLabelText("Correo de la persona")).toHaveValue("");
});

it("no consulta invitaciones del proyecto sin permisos y permite cambiar de organización", async () => {
  const { get } = setup(false);
  expect(await screen.findByText(/Solo la administración/)).toBeVisible();
  expect(get).not.toHaveBeenCalledWith("/api/v1/projects/p2/invitations");
  expect(screen.queryByLabelText("Correo de la persona")).toBeNull();
  expect(screen.queryByText("ana@actual.test")).toBeNull();
  fireEvent.keyDown(screen.getByRole("combobox", { name: "Organización" }), {
    key: "Enter",
  });
  fireEvent.click(await screen.findByRole("option", { name: "Equipo" }));
  fireEvent.click(screen.getByRole("button", { name: "Cambiar organización" }));
  await waitFor(() => expect(changeOrg).toHaveBeenCalledWith("b"));
});

it("no genera un nuevo enlace para una invitación pendiente", async () => {
  vi.spyOn(api, "post").mockRejectedValue(new ApiError(409, ""));
  setup();
  await invite();
  expect(await screen.findByRole("alert")).toHaveTextContent(
    /invitación pendiente/,
  );
  expect(screen.queryByLabelText("Enlace de invitación")).toBeNull();
});

it("no sustituye el proyecto solicitado por otro si falta el acceso", async () => {
  const { fetch } = setup(true, "desconocido");
  expect(await screen.findByRole("alert")).toHaveTextContent(
    /proyecto solicitado/,
  );
  expect(fetch).not.toHaveBeenCalled();
});

it("muestra por separado el permiso de revisión y el de solo lectura", async () => {
  setup(false);
  expect(await screen.findByText("Personas con acceso · 2")).toBeVisible();
  expect(screen.getByText("Solo lectura").closest("li")).toHaveTextContent(
    "Bruno",
  );
  expect(screen.getByText("Puede revisar").closest("li")).toHaveTextContent(
    "Ana (vos)",
  );
});

it("distingue integrantes e invitaciones y actualiza ambas listas con un único botón", async () => {
  const { get, fetch } = setup();
  expect(await screen.findByText("Propietario/a")).toBeVisible();
  expect(screen.getAllByText("bruno@actual.test")).toHaveLength(2);
  for (const status of ["Aceptada", "Pendiente", "Vencida"])
    expect(screen.getByText(status)).toBeVisible();
  expect(
    screen.queryByRole("button", { name: "Actualizar invitaciones" }),
  ).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Actualizar equipo" }));
  await waitFor(() => expect(fetch).toHaveBeenCalledTimes(2));
  expect(
    get.mock.calls.filter(([url]) => url.endsWith("/invitations")),
  ).toHaveLength(2);
});

it("conserva el enlace de un solo uso al cancelar el cambio de organización", async () => {
  vi.spyOn(api, "post").mockResolvedValue({ token: "y".repeat(43) });
  setup();
  await invite();
  const link = await screen.findByLabelText("Enlace de invitación");
  fireEvent.keyDown(screen.getByRole("combobox", { name: "Organización" }), {
    key: "Enter",
  });
  fireEvent.click(await screen.findByRole("option", { name: "Equipo" }));
  fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
  expect(screen.getByLabelText("Enlace de invitación")).toBe(link);
});
