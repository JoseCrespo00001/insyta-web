import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

import { SatisfactionBreakdown } from "@/components/shared/satisfaction";
import { ApiError } from "@/lib/api";
import Dashboard from "./page";
import { ProjectsView } from "../projects/projects-view";

const { query, remove, identity, create } = vi.hoisted(() => ({
  query: vi.fn(),
  identity: vi.fn(() => ({ data: { role: "owner" } })),
  create: vi.fn(),
  remove: vi.fn(),
}));
vi.mock("@/lib/queries", () => ({
  useDashboard: query,
  useMe: identity,
  useProjects: () => ({
    data: [
      {
        publicId: "demo",
        name: "Ventas",
        score: 0,
        agentCount: 1,
        conversationCount: 0,
      },
    ],
  }),
  useCreateProject: () => ({ mutate: create }),
  useDeleteProject: () => ({ mutate: remove }),
}));

afterEach(() => {
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

it("distingue la carga del primer proyecto", () => {
  query.mockReturnValueOnce({ isLoading: true });
  const { rerender } = render(<Dashboard />);
  expect(screen.getByRole("status")).toHaveTextContent("Cargando");
  query.mockReturnValueOnce({
    data: {
      overview: {
        conversationsEvaluated: 0,
        avgScore: null,
        auditsRun: 0,
        improvementsApplied: 0,
        suggestionsOpen: 0,
        satisfaction: {},
      },
      projectSummaries: [],
      recentActivity: [],
    },
  });
  rerender(<Dashboard />);
  expect(screen.getByRole("link", { name: "Ir a proyectos" })).toHaveAttribute(
    "href",
    "/projects",
  );
  expect(screen.queryByText(/1 conversación/)).not.toBeInTheDocument();
});

it("mantiene el cero y permite revisar las sugerencias sin inventar satisfacción", () => {
  query.mockReturnValueOnce({
    data: {
      overview: {
        conversationsEvaluated: 0,
        avgScore: 0,
        auditsRun: 1,
        improvementsApplied: 0,
        suggestionsOpen: 1,
        satisfaction: {},
      },
      projectSummaries: [],
      recentActivity: [],
    },
  });
  render(<Dashboard />);
  expect(screen.getByText("Sin datos de satisfacción.")).toBeVisible();
  expect(screen.queryByText(/1 conversación/)).not.toBeInTheDocument();
  expect(
    screen.getByRole("link", { name: "1 sugerencia pendiente" }),
  ).toHaveAttribute("href", "/improvements");
});

it("respeta el tamaño del lote aunque haya resultados parciales", () => {
  render(<SatisfactionBreakdown counts={{ satisfecho: 2 }} total={4} />);
  expect(screen.getByText("50%")).toBeVisible();
  expect(screen.getByText("4 conversaciones")).toBeVisible();
});

it("ofrece reintentar un fallo y distingue los permisos de una sesión vencida", () => {
  const refetch = vi.fn();
  query.mockReturnValueOnce({ error: new ApiError(500, ""), refetch });
  const { rerender } = render(<Dashboard />);
  fireEvent.click(screen.getByRole("button", { name: "Reintentar" }));
  expect(refetch).toHaveBeenCalledOnce();
  query.mockReturnValueOnce({ error: new ApiError(403, "") });
  rerender(<Dashboard />);
  expect(screen.getByRole("alert")).toHaveTextContent("Sin acceso");
  expect(
    screen.queryByRole("button", { name: "Reintentar" }),
  ).not.toBeInTheDocument();
  query.mockReturnValueOnce({ error: new ApiError(401, "") });
  rerender(<Dashboard />);
  expect(screen.getByRole("link", { name: "Iniciar sesión" })).toHaveAttribute(
    "href",
    "/login",
  );
});

it("separa abrir un proyecto, cargar CSV y cancelar la eliminación", () => {
  const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
  render(<ProjectsView />);
  const project = screen.getByRole("link", { name: "Ventas" });
  expect(project).toHaveAttribute("href", "/projects/demo");
  expect(
    screen.getByRole("link", { name: "Importar chats a Ventas" }),
  ).toHaveAttribute("href", "/projects/demo?tab=conversaciones");
  const button = screen.getByRole("button", {
    name: "Eliminar proyecto Ventas",
  });
  expect(project).not.toContainElement(button);
  fireEvent.click(button);
  expect(confirm).toHaveBeenCalledOnce();
  expect(remove).not.toHaveBeenCalled();
});

it("solo ofrece el alta a administración", () => {
  identity.mockReturnValueOnce({ data: { role: "viewer" } });
  render(<ProjectsView />);
  expect(screen.queryByRole("button", { name: "Nuevo proyecto" })).toBeNull();
});
it("mantiene el nombre y el diálogo mientras el servidor no confirme el alta", () => {
  render(<ProjectsView />);
  fireEvent.click(screen.getByRole("button", { name: "Nuevo proyecto" }));
  fireEvent.change(screen.getByLabelText("Nombre"), {
    target: { value: "Prueba" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Crear proyecto" }));
  expect(create).toHaveBeenCalledOnce();
  expect(screen.getByLabelText("Nombre")).toHaveValue("Prueba");
});

it("distingue intención comercial respaldada del contador histórico de chats resueltos", () => {
  const data = {
    overview: {
      conversationsEvaluated: 2,
      avgScore: 75,
      auditsRun: 1,
      improvementsApplied: 0,
      suggestionsOpen: 0,
      satisfaction: { insatisfecho: 1 },
    },
    projectSummaries: [],
    recentActivity: [],
    quality: {
      topics: [],
      leads: 1,
      flaggedMessages: 0,
      conversationsWithIssues: 0,
      hallucinations: 0,
      unresolved: 0,
    },
  };
  query.mockReturnValueOnce({ data });
  const view = render(<Dashboard />);
  expect(screen.getByText("Resueltas con satisfacción ≥ 4/5")).toBeVisible();
  query.mockReturnValueOnce({
    data: { ...data, quality: { ...data.quality, leadCriteria: "intent" } },
  });
  view.rerender(<Dashboard />);
  expect(screen.getByText("Intención de compra con evidencia")).toBeVisible();
  expect(screen.queryByText(/puede incluir chats sin datos/)).toBeNull();
});
