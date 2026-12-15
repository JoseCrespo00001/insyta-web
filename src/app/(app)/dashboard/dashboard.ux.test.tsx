import { fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

import DashboardPage from "./page";

const { query, identity } = vi.hoisted(() => ({
  query: vi.fn(),
  identity: vi.fn(() => ({ data: { role: "owner" } })),
}));
vi.mock("@/lib/queries", () => ({
  useDashboard: query,
  useMe: identity,
}));

afterEach(() => vi.clearAllMocks());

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
  return render(<DashboardPage />);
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

it("usa el singular para la cobertura de un solo chat", () => {
  show({
    projectSummaries: [
      { ...project, conversations: 1, scoredConversations: 1 },
    ],
  });
  expect(screen.getByText("1 de 1 chat con puntaje")).toBeVisible();
  expect(screen.getByRole("progressbar")).toHaveAttribute(
    "aria-valuetext",
    "1 de 1 chat con puntaje",
  );
});

it("muestra la cobertura de cada proyecto homónimo al cambiar la respuesta de la API", () => {
  const partialProject = {
    ...project,
    conversations: 5,
    scoredConversations: 2,
  };
  const legacyProject = { ...project, publicId: "p2", conversations: 4 };
  const emptyProject = { ...project, publicId: "p3", scoredConversations: 0 };
  const { rerender } = show({
    projectSummaries: [
      partialProject,
      { ...legacyProject, scoredConversations: 0 },
      emptyProject,
    ],
  });

  const projectContent = (publicId: string) => {
    const link = screen.getByRole("link", { name: `Consultas · ${publicId}` });
    expect(link).toHaveAttribute("href", `/projects/${publicId}`);
    const content = link.closest("h3")?.parentElement;
    if (!content)
      throw new Error(`Falta el contenido del proyecto ${publicId}`);
    return within(content);
  };

  const partial = projectContent("p1");
  expect(partial.getByText("2 de 5 chats con puntaje")).toBeVisible();
  const partialBar = partial.getByRole("progressbar", {
    name: "Cobertura de puntajes de Consultas · p1",
  });
  expect(partialBar).toHaveProperty("position", 0.4);
  expect(partialBar).toHaveAttribute(
    "aria-valuetext",
    "2 de 5 chats con puntaje",
  );

  const unscored = projectContent("p2");
  expect(unscored.getByText("0 de 4 chats con puntaje")).toBeVisible();
  const unscoredBar = unscored.getByRole("progressbar", {
    name: "Cobertura de puntajes de Consultas · p2",
  });
  expect(unscoredBar).toHaveProperty("position", 0);
  expect(unscoredBar).toHaveAttribute(
    "aria-valuetext",
    "0 de 4 chats con puntaje",
  );

  const empty = projectContent("p3");
  expect(empty.getByText("0 de 0 chats con puntaje")).toBeVisible();
  expect(empty.queryByRole("progressbar")).not.toBeInTheDocument();

  query.mockReturnValue({
    data: {
      overview,
      projectSummaries: [partialProject, legacyProject, emptyProject],
      recentActivity: [],
    },
  });
  rerender(<DashboardPage />);

  const legacy = projectContent("p2");
  expect(legacy.getByText("4 chats")).toBeVisible();
  expect(legacy.getByText("Cobertura no disponible")).toBeVisible();
  expect(legacy.queryByText(/chats con puntaje/)).not.toBeInTheDocument();
  expect(legacy.queryByRole("progressbar")).not.toBeInTheDocument();

  const retained = projectContent("p1").getByRole("progressbar", {
    name: "Cobertura de puntajes de Consultas · p1",
  });
  expect(retained).toHaveProperty("position", 0.4);
  expect(retained).toHaveAttribute(
    "aria-valuetext",
    "2 de 5 chats con puntaje",
  );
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

it("calcula satisfacción solo sobre chats con datos y diferencia cobertura de intención", () => {
  show({
    overview: {
      ...overview,
      conversationsEvaluated: 6,
      scoredConversations: 5,
      avgScore: 57,
      satisfaction: { satisfecho: 1, neutral: 1, insatisfecho: 3 },
    },
    quality: {
      flaggedMessages: 6,
      conversationsWithIssues: 3,
      hallucinations: 0,
      unresolved: 4,
      leadCriteria: "intent",
      leads: 1,
      issuesByType: { frustracion: 1 },
      topics: [{ topic: "Compra", count: 1 }],
    },
  });
  expect(screen.getByText("60%")).toBeVisible();
  expect(screen.getByText("5 chats con puntaje")).toBeVisible();
  expect(screen.getByText("Intención de compra con evidencia")).toBeVisible();
  expect(screen.getByText("Frustración")).toBeVisible();
  expect(screen.getByRole("link", { name: "Abrir tablero" })).toHaveAttribute(
    "href",
    "/conversations?project=p1",
  );
});

it("ofrece revisar en vez de importar cuando el proyecto compartido está vacío", () => {
  identity.mockReturnValueOnce({ data: { role: "viewer" } });
  show({});
  expect(screen.queryByRole("link", { name: "Importar chats" })).toBeNull();
  expect(screen.getByRole("link", { name: "Ver chats" })).toHaveAttribute(
    "href",
    "/projects/p1?tab=conversaciones",
  );
});

it("distingue la nota de la cobertura sobre todos los chats importados", () => {
  show({
    overview: {
      ...overview,
      avgScore: 33,
      scoredConversations: 1,
      conversationsEvaluated: 2,
    },
    projectSummaries: [
      { ...project, conversations: 800, scoredConversations: 1 },
      {
        ...project,
        publicId: "p2",
        conversations: 200,
        scoredConversations: 0,
      },
    ],
  });
  expect(screen.getByText("de 100").parentElement).toHaveTextContent("33");
  expect(screen.getByText("Crítico")).toBeVisible();
  expect(screen.getByText("1 de 1.000")).toBeVisible();
  expect(screen.getByText("Con puntaje")).toBeVisible();
  expect(screen.getByText("chats importados")).toBeVisible();
  expect(screen.getByText("0,1 %")).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Cómo se calcula" }));
  const help = screen.getByRole("dialog", {
    name: "Cómo se calcula el puntaje",
  });
  expect(help).toHaveTextContent("primera evaluación");
  expect(help).toHaveTextContent("un solo chat");
});

it.each([
  [null, 0, 1000, "0 %", "Sin puntaje"],
  [0, 1, 10000, "< 0,1 %", "Crítico"],
  [50, 5, 1000, "0,5 %", "En riesgo"],
  [79, 9999, 10000, "> 99,9 %", "En riesgo"],
  [80, 1, 1, "100 %", "Bueno"],
] as const)(
  "muestra el nivel de %s y conserva coberturas parciales",
  (avgScore, scoredConversations, conversations, percent, label) => {
    show({
      overview: {
        ...overview,
        avgScore,
        scoredConversations,
        conversationsEvaluated: Math.min(
          scoredConversations + 1,
          conversations,
        ),
      },
      projectSummaries: [{ ...project, conversations, scoredConversations }],
    });
    expect(screen.getByText(percent)).toBeVisible();
    expect(screen.getByText(label)).toBeVisible();
  },
);

it("omite la tasa cuando la API no incluye el recuento de puntajes", () => {
  show({
    overview: { ...overview, avgScore: 75, conversationsEvaluated: 3 },
    projectSummaries: [
      { ...project, conversations: 12, scoredConversations: 2 },
    ],
  });
  expect(screen.getByText("Cobertura no disponible")).toBeVisible();
  expect(screen.queryByText("25 %")).not.toBeInTheDocument();
});
