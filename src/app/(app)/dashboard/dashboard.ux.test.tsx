import { render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

import DashboardPage from "./page";

const { query } = vi.hoisted(() => ({ query: vi.fn() }));
vi.mock("@/lib/queries", () => ({ useDashboard: query }));

afterEach(() => vi.resetAllMocks());

const overview = {
  conversationsEvaluated: 0,
  avgScore: null,
  auditsRun: 0,
  improvementsApplied: 0,
  suggestionsOpen: 0,
  satisfaction: {},
};

const project = {
  publicId: "p1",
  name: "Consultas",
  conversations: 0,
  flujos: 0,
  score: null,
  suggestionsOpen: 0,
  auditStatus: "idle",
  lastAuditAt: null,
};

function show(overrides: Record<string, unknown>) {
  query.mockReturnValue({
    data: {
      overview,
      projectSummaries: [project],
      recentActivity: [],
      ...overrides,
    },
  });
  render(<DashboardPage />);
}

it.each([
  [0, "Importar chats"],
  [1, "Elegir chats"],
] as const)(
  "lleva al primer paso disponible cuando el único proyecto tiene %i chats",
  (conversations, name) => {
    show({ projectSummaries: [{ ...project, conversations }] });
    expect(screen.getByRole("link", { name })).toHaveAttribute(
      "href",
      "/projects/p1?tab=conversaciones",
    );
    expect(screen.getByText("Sin evaluar")).toBeVisible();
    expect(screen.queryByText("Puntaje promedio")).not.toBeInTheDocument();
  },
);

it("distingue proyectos homónimos y separa las acciones de auditoría y mejora", () => {
  show({
    overview: { ...overview, suggestionsOpen: 1 },
    projectSummaries: [
      { ...project, auditStatus: "running", suggestionsOpen: 1 },
      { ...project, publicId: "p2" },
    ],
  });
  const link = (name: string) => screen.getByRole("link", { name });
  expect(link("Ver proyectos")).toHaveAttribute("href", "/projects");
  expect(link("Consultas · p2")).toHaveAttribute("href", "/projects/p2");
  const audit = link("Auditoría en curso de Consultas · p1");
  const suggestion = link("1 sugerencia de Consultas · p1");
  expect(audit).toHaveAttribute("href", "/projects/p1?tab=auditorias");
  expect(suggestion).toHaveAttribute("href", "/improvements?project=p1");
  expect(link("Consultas · p1")).not.toContainElement(audit);
  expect(link("Consultas · p1")).not.toContainElement(suggestion);
});

it("mantiene el denominador de satisfacción y explica el origen de los indicadores", () => {
  show({
    overview: {
      ...overview,
      conversationsEvaluated: 4,
      avgScore: 0,
      satisfaction: { satisfecho: 2, insatisfecho: 1 },
    },
    quality: {
      flaggedMessages: 1,
      conversationsWithIssues: 1,
      hallucinations: 0,
      unresolved: 2,
      leads: 1,
      issuesByType: {},
      topics: [],
    },
  });
  expect(screen.getByText("50%")).toBeVisible();
  expect(screen.getByText("25%")).toBeVisible();
  const explanation = screen.getByText(/Estimación de la IA/);
  expect(explanation).toHaveTextContent("3 de 4 chats");
  expect(explanation).toHaveTextContent("puede incluir chats sin datos");
  expect(screen.getByText("Resueltas con satisfacción ≥ 4/5")).toBeVisible();
  expect(screen.queryByText("Clientes potenciales")).not.toBeInTheDocument();
  expect(screen.getByText("de 100").parentElement).toHaveTextContent(
    /^0\s*de 100$/,
  );
});
