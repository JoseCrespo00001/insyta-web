import { fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { ProjectsView } from "./projects-view";
import { ProjectDetailView } from "./[id]/project-detail-view";

const { list, flows, chats, audits, audit, clients, profile, remove } =
  vi.hoisted(() => ({
    list: vi.fn(),
    flows: vi.fn(),
    chats: vi.fn(),
    audits: vi.fn(),
    audit: vi.fn(),
    clients: vi.fn(),
    profile: vi.fn(),
    remove: vi.fn(),
  }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({}),
  useSearchParams: () => new URLSearchParams(window.location.search),
}));
vi.mock("@/lib/queries", () => ({
  useProjects: list,
  useFlows: flows,
  useConversations: chats,
  useAudits: audits,
  useAudit: audit,
  useFlow: () => ({}),
  useCreateFlow: () => ({}),
  useDeleteFlow: () => ({}),
  useCreateAudit: () => ({}),
  useDeleteConversation: () => ({}),
  useCreateProject: () => ({}),
  useDeleteProject: () => ({ mutate: remove }),
  useMe: () => ({ data: { role: "owner" } }),
}));
vi.mock("@/lib/queries/clients", () => ({
  useClients: clients,
  useClient: profile,
}));

const projects = ["p1", "p2"].map((publicId) => ({
  publicId,
  name: "Ventas",
  score: null,
  agentCount: 0,
  conversationCount: 0,
}));
const run = {
  id: "a1",
  name: "Control de envíos",
  status: "active",
  createdAt: "2026-03-08",
  conversationCount: 2,
  report: {
    total: 2,
    avgScore: 70,
    satisfaction: {},
    conversations: [],
    suggestions: [],
  },
};

beforeEach(() => {
  list.mockReturnValue({ data: projects });
  flows.mockReturnValue({ data: [] });
  chats.mockReturnValue({ data: { items: [] } });
  audits.mockReturnValue({ data: [run] });
  audit.mockReturnValue({ data: run });
  clients.mockReturnValue({ data: [] });
  profile.mockReturnValue({});
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.resetAllMocks();
  window.history.replaceState(null, "", "/");
});

function show(tab: string) {
  window.history.replaceState(null, "", "/projects/p1?tab=" + tab);
  return render(<ProjectDetailView projectId="p1" />);
}

it("identifica un proyecto homónimo al navegar y antes de eliminarlo", () => {
  const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
  render(<ProjectsView />);
  expect(screen.getByRole("link", { name: "Ventas · p1" })).toHaveAttribute(
    "href",
    "/projects/p1",
  );
  expect(
    screen.getByRole("link", { name: "Importar chats a Ventas · p2" }),
  ).toHaveAttribute("href", "/projects/p2?tab=conversaciones");
  expect(
    screen.getByRole("link", { name: "Auditorías de Ventas · p2" }),
  ).toHaveAttribute("href", "/projects/p2?tab=auditorias");
  fireEvent.click(
    screen.getByRole("button", { name: "Eliminar proyecto Ventas · p2" }),
  );
  expect(confirm).toHaveBeenCalledWith(expect.stringContaining("Ventas · p2"));
  expect(remove).not.toHaveBeenCalled();
});

it("solo presenta el vacío de flujos después de completar la consulta", () => {
  const refetch = vi.fn();
  flows.mockReturnValue({ isLoading: true });
  const { rerender } = show("flujos");
  expect(screen.getByRole("heading", { name: "Ventas · p1" })).toBeVisible();
  expect(screen.getByRole("status")).toHaveTextContent("Cargando flujos");
  expect(screen.queryByText("Sin flujos.")).toBeNull();
  flows.mockReturnValue({ error: new Error(), refetch });
  rerender(<ProjectDetailView projectId="p1" />);
  expect(screen.queryByText("Sin flujos.")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Reintentar" }));
  expect(refetch).toHaveBeenCalledOnce();
  flows.mockReturnValue({ data: [] });
  rerender(<ProjectDetailView projectId="p1" />);
  expect(screen.getByText("Sin flujos.")).toBeVisible();
});

it("distingue fuentes pendientes de un resumen sin auditorías", () => {
  const refetch = vi.fn();
  flows.mockReturnValue({ isLoading: true });
  chats.mockReturnValue({ isLoading: true });
  audits.mockReturnValue({ error: new Error(), refetch });
  show("resumen");
  const panel = within(screen.getByRole("tabpanel"));
  expect(panel.queryByText("0")).toBeNull();
  expect(panel.getAllByText("—")).toHaveLength(3);
  expect(panel.queryByText(/Iniciá una corrida/)).toBeNull();
  fireEvent.click(panel.getByRole("button", { name: "Reintentar" }));
  expect(refetch).toHaveBeenCalledOnce();
});

it("permite abrir el detalle de una auditoría fallida aun si no se cargan los flujos", () => {
  flows.mockReturnValue({ error: new Error() });
  audits.mockReturnValue({ data: [{ ...run, status: "failed" }] });
  show("resumen");
  fireEvent.click(
    screen.getByRole("button", { name: "Ver error de Control de envíos" }),
  );
  const params = new URLSearchParams(window.location.search);
  expect(params.get("tab")).toBe("auditorias");
  expect(params.get("audit")).toBe("a1");
});

it("abre el reporte aunque fallen el nombre, los chats y los flujos del proyecto", () => {
  const refetch = vi.fn();
  list.mockReturnValue({ error: new Error(), refetch });
  chats.mockReturnValue({ error: new Error() });
  flows.mockReturnValue({ error: new Error() });
  show("auditorias&audit=a1");
  expect(screen.getByText("Lote de 2 conversaciones")).toBeVisible();
  expect(screen.queryByRole("alert")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Reintentar nombre" }));
  expect(refetch).toHaveBeenCalledOnce();
});

it("permite reintentar solo los chats si fallan al preparar una auditoría", () => {
  const refetch = vi.fn();
  chats.mockReturnValue({ error: new Error(), refetch });
  show("auditorias");
  fireEvent.click(screen.getByRole("button", { name: "Nueva auditoría" }));
  fireEvent.click(screen.getByRole("button", { name: "Reintentar" }));
  expect(refetch).toHaveBeenCalledOnce();
  fireEvent.click(screen.getByRole("button", { name: "Volver" }));
  expect(screen.getByText("Historial de auditorías")).toBeVisible();
});

it("distingue fallo de lista y de perfil sin perder la selección", () => {
  const reloadList = vi.fn();
  const reloadProfile = vi.fn();
  clients.mockReturnValue({ error: new Error(), refetch: reloadList });
  const { rerender } = show("clientes");
  expect(screen.queryByText(/Todavía no hay clientes/)).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Reintentar" }));
  expect(reloadList).toHaveBeenCalledOnce();
  clients.mockReturnValue({
    data: [{ userKey: "c1", display: "Ana", conversations: 2 }],
  });
  profile.mockReturnValue({ error: new Error(), refetch: reloadProfile });
  rerender(<ProjectDetailView projectId="p1" />);
  const client = screen.getByRole("button", { name: /Ana/ });
  fireEvent.click(client);
  expect(client).toHaveAttribute("aria-pressed", "true");
  expect(screen.queryByText(/Cargando perfil/)).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Reintentar" }));
  expect(reloadProfile).toHaveBeenCalledOnce();
  expect(reloadList).toHaveBeenCalledOnce();
});

it.each([
  { selected: "Beta", expected: "Beta", userKey: "k2", chat: "chat-1" },
  { selected: null, expected: "Alfa", userKey: "k1", chat: "chat-0" },
])("restaura el contacto $expected al limpiar los filtros", ({ selected, expected, userKey, chat }) => {
  const contacts = ["Alfa", "Beta", "Gamma", "Delta"].map((display, index) => ({
    display,
    userKey: "k" + (index + 1),
    conversations: 1,
    respectful: true,
    riesgoso: false,
    fraudAttempts: 0,
    avgScore: index === 1 ? 40 : 80,
  }));
  clients.mockReturnValue({ data: contacts });
  profile.mockImplementation((_: string, key: string | null) => {
    const index = contacts.findIndex((contact) => contact.userKey === key);
    if (index === -1) return {};
    return {
      data: {
        ...contacts[index],
        topics: [],
        responseHoursUtc: [],
        latestConversationId: "chat-" + index,
      },
    };
  });
  show("clientes");
  const panel = within(screen.getByRole("tabpanel"));
  const contact = (name: string) =>
    panel.getByRole("button", { name: new RegExp("^" + name + "\\b") });
  const search = panel.getByRole("searchbox", { name: "Buscar cliente" });
  expect(panel.queryByRole("button", { name: "Limpiar filtros" })).toBeNull();
  if (selected) fireEvent.click(contact(selected));
  fireEvent.change(search, { target: { value: "Gamma" } });
  expect(contact("Gamma")).toBeVisible();
  fireEvent.click(panel.getByRole("button", { name: "Atención · 0" }));
  expect(panel.getByRole("status")).toHaveTextContent("Sin coincidencias");
  expect(panel.queryByRole("link", { name: "Abrir chat" })).toBeNull();

  const clear = panel.getByRole("button", { name: "Limpiar filtros" });
  clear.focus();
  fireEvent.click(clear);

  expect(search).toHaveFocus();
  expect(search).toHaveValue("");
  expect(panel.getByRole("button", { name: "Todos · 4" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  expect(panel.getByRole("button", { name: "Atención · 1" })).toHaveAttribute(
    "aria-pressed",
    "false",
  );
  for (const { display } of contacts) {
    expect(contact(display)).toHaveAttribute("aria-pressed", String(display === expected));
  }
  expect(profile).toHaveBeenLastCalledWith("p1", userKey);
  expect(panel.getByRole("link", { name: "Abrir chat" })).toHaveAttribute(
    "href",
    "/projects/p1?tab=conversaciones&chat=" + chat,
  );
});

it("omite limpiar filtros cuando el proyecto no tiene clientes", () => {
  show("clientes");
  expect(screen.getByText("Todavía no hay clientes en este proyecto.")).toBeVisible();
  expect(screen.queryByRole("button", { name: "Limpiar filtros" })).toBeNull();
});

it("distingue una mala respuesta de un chat sin puntaje y abre el contacto filtrado", () => {
  const contacts = [
    { userKey: "k1", display: "Lucía", avgScore: null, avgSatisfaction: null },
    { userKey: "k2", display: "Tomás", avgScore: 0, avgSatisfaction: 1 },
    { userKey: "k3", display: "Luz", avgScore: 83, avgSatisfaction: 2 },
  ].map((c) => ({
    ...c,
    conversations: 1,
    respectful: true,
    riesgoso: false,
    fraudAttempts: 0,
  }));
  clients.mockReturnValue({ data: contacts });
  profile.mockImplementation((_: string, key: string) => ({
    data: {
      ...contacts.find((c) => c.userKey === key),
      topics: [],
      responseHoursUtc: [0, 2],
      latestConversationId: "chat-" + key,
    },
  }));
  show("clientes");
  expect(screen.getByText("Sin datos de evaluación")).toBeInTheDocument();
  const search = screen.getByRole("searchbox");
  fireEvent.click(screen.getByRole("button", { name: "Atención · 2" }));
  expect(screen.queryByRole("button", { name: /Lucía/ })).toBeNull();
  expect(screen.getByRole("link", { name: "Abrir chat" })).toHaveAttribute(
    "href",
    "/projects/p1?tab=conversaciones&chat=chat-k2",
  );
  fireEvent.change(search, { target: { value: "luz" } });
  expect(screen.getByRole("link", { name: "Abrir chat" })).toHaveAttribute(
    "href",
    "/projects/p1?tab=conversaciones&chat=chat-k3",
  );
  fireEvent.change(search, { target: { value: "tomas" } });
  expect(screen.getByRole("button", { name: /Tomás/ })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  fireEvent.change(search, { target: { value: "nadie" } });
  expect(screen.queryByRole("link", { name: "Abrir chat" })).toBeNull();
  expect(screen.getByRole("status")).toHaveTextContent("Sin coincidencias");
});
