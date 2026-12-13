import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/api";
import Dashboard from "../dashboard/page";
import { FlowDetailView } from "../flows/[id]/flow-detail-view";
import { ImprovementsView } from "./improvements-view";

const projects = ["p1", "p2"].map((publicId) => ({
  publicId,
  name: "Ventas",
  score: null,
  conversations: 2,
  flujos: 1,
  suggestionsOpen: 1,
  auditStatus: "idle",
  lastAuditAt: null,
}));
const flows = ["Ingreso", "Devolución"].map((name, i) => ({
  id: "f" + (i + 1),
  name,
  version: "1",
  agentCount: 1,
  createdAt: "2026-01-02",
  json: "{}",
  sizeBytes: 2,
}));
const { globalList, byProject, proposals, detail } = vi.hoisted(() => ({
  globalList: vi.fn(),
  byProject: vi.fn(),
  proposals: vi.fn(),
  detail: vi.fn(),
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({}),
  useSearchParams: () => new URLSearchParams(location.search),
}));
vi.mock("../projects/[id]/sections/flujo-graph", () => ({
  FlujoGraph: () => null,
}));
vi.mock("@/lib/queries", () => ({
  useMe: () => ({ data: { role: "owner" } }),
  useDashboard: () => ({
    data: {
      overview: {
        conversationsEvaluated: 0,
        avgScore: null,
        auditsRun: 2,
        improvementsApplied: 0,
        suggestionsOpen: 2,
        satisfaction: {},
      },
      projectSummaries: projects,
      recentActivity: [],
    },
  }),
  useProjects: () => ({ data: projects }),
  useAllFlows: globalList,
  useFlows: byProject,
  useFlow: detail,
  useFlowImprovements: proposals,
  useUpdateFlow: () => ({}),
  useDeleteFlow: () => ({}),
  useAuditFlow: () => ({}),
  useUpdateImprovement: () => ({}),
}));
afterEach(() => {
  vi.resetAllMocks();
  window.history.replaceState(null, "", "/");
});
const navigate = (url: string) => window.history.replaceState(null, "", url);
function follow(name: string | RegExp) {
  navigate(screen.getByRole("link", { name }).getAttribute("href")!);
}

it("recupera proyecto y búsqueda al volver del flujo recargado, incluso con nombres iguales", () => {
  const dash = render(<Dashboard />);
  expect(
    screen.getByRole("link", { name: "2 sugerencias pendientes" }),
  ).toHaveAttribute("href", "/improvements");
  expect(
    screen.getByRole("link", { name: /1 sugerencia de Ventas · p1/ }),
  ).toHaveAttribute("href", "/improvements?project=p1");
  follow(/1 sugerencia de Ventas · p2/);
  dash.unmount();
  byProject.mockImplementation((id) => ({
    data: [flows[id === "p1" ? 0 : 1]],
  }));
  const list = render(<ImprovementsView />);
  expect(screen.getByRole("combobox")).toHaveDisplayValue("Ventas · p2");
  expect(screen.queryByText("Ingreso")).toBeNull();
  fireEvent.change(screen.getByLabelText("Buscar flujo"), {
    target: { value: "devolucion" },
  });
  follow(/Revisar mejoras/);
  expect(location.pathname).toBe("/flows/f2");
  list.unmount();
  detail.mockReturnValue({ data: flows[1] });
  proposals.mockReturnValue({ data: [] });
  const flow = render(<FlowDetailView flowId="f2" />);
  expect(proposals).toHaveBeenCalledWith("f2");
  flow.unmount();
  const reload = render(<FlowDetailView flowId="f2" />);
  follow("Volver a Mejoras");
  expect(location.search).toBe("?project=p2&q=devolucion");
  reload.unmount();
  render(<ImprovementsView />);
  expect(screen.getByLabelText("Buscar flujo")).toHaveValue("devolucion");
  expect(screen.getByText("Devolución")).toBeVisible();
  expect(byProject).toHaveBeenLastCalledWith("p2");
  expect(globalList).not.toHaveBeenCalled();
});

it("parte de la vista global y conserva una ruta de regreso interna al faltar el flujo", () => {
  navigate("/improvements");
  globalList.mockReturnValue({ data: flows });
  const view = render(<ImprovementsView />);
  expect(screen.getAllByRole("link", { name: /Revisar mejoras/ })).toHaveLength(
    2,
  );
  expect(byProject).not.toHaveBeenCalled();
  follow(/Ingreso/);
  view.unmount();
  detail.mockReturnValue({ error: new ApiError(404, "") });
  proposals.mockReturnValue({});
  render(<FlowDetailView flowId="f1" />);
  expect(screen.getByRole("alert")).toHaveTextContent(
    "No encontramos este flujo",
  );
  expect(
    screen.getByRole("link", { name: "Volver a Mejoras" }),
  ).toHaveAttribute("href", "/improvements");
});

it("distingue carga, fallo, vacío y búsqueda sin resultados y conserva el foco al limpiar", () => {
  navigate("/improvements?project=p1");
  const retry = vi.fn();
  byProject.mockReturnValueOnce({ isLoading: true });
  const { rerender } = render(<ImprovementsView />);
  expect(screen.getByRole("status")).toHaveTextContent("Cargando flujos");
  byProject.mockReturnValueOnce({
    error: new ApiError(503, ""),
    refetch: retry,
  });
  rerender(<ImprovementsView />);
  fireEvent.click(screen.getByRole("button", { name: "Reintentar" }));
  expect(retry).toHaveBeenCalledOnce();
  byProject.mockReturnValueOnce({ data: [] });
  rerender(<ImprovementsView />);
  expect(screen.getByRole("link", { name: "Ir a Flujos" })).toHaveAttribute(
    "href",
    "/projects/p1?tab=flujos",
  );
  byProject.mockReturnValue({ data: [flows[0]] });
  rerender(<ImprovementsView />);
  fireEvent.change(screen.getByLabelText("Buscar flujo"), {
    target: { value: "nada" },
  });
  fireEvent.click(
    screen.getByRole("button", { name: "Mostrar todos los flujos" }),
  );
  expect(screen.getByLabelText("Buscar flujo")).toHaveFocus();
  expect(screen.getByText("Ingreso")).toBeVisible();
  expect(location.search).toBe("?project=p1");
  fireEvent.change(screen.getByRole("combobox"), { target: { value: "p2" } });
  expect(location.search).toBe("?project=p2");
});

it("actualiza la única región de estado cuando cambia el número de flujos visibles", () => {
  navigate("/improvements?project=p2");
  byProject.mockReturnValue({ data: flows });
  const { container, rerender } = render(<ImprovementsView />);
  const input = screen.getByRole("textbox", { name: "Buscar flujo" });
  const status = screen.getByRole("status");
  expect(status).toHaveAttribute("aria-atomic", "true");
  const observer = new MutationObserver(() => {});
  observer.observe(status, {
    childList: true,
    characterData: true,
    subtree: true,
  });

  function expectResults(text: string, names: string[]) {
    expect(screen.getByRole("status")).toBe(status);
    expect(
      Array.from(
        container.querySelectorAll(
          '[role~="status"], [role~="alert"], [role~="log"], [aria-live="polite"], [aria-live="assertive"]',
        ),
      ),
    ).toEqual([status]);
    expect(status.textContent).toBe(text);
    const links = screen.queryAllByRole("link", { name: /Revisar mejoras/ });
    expect(links).toHaveLength(names.length);
    for (const name of names) {
      expect(
        screen.getByRole("link", { name: new RegExp(name) }),
      ).toBeVisible();
    }
  }

  try {
    expectResults("2 flujos", ["Ingreso", "Devolución"]);
    fireEvent.change(input, { target: { value: "devolucion" } });
    expectResults("1 flujo", ["Devolución"]);
    expect(observer.takeRecords()).toHaveLength(1);

    fireEvent.change(input, { target: { value: " DEVOLUCIÓN " } });
    expectResults("1 flujo", ["Devolución"]);
    expect(observer.takeRecords()).toHaveLength(0);
    rerender(<ImprovementsView />);
    expectResults("1 flujo", ["Devolución"]);
    expect(observer.takeRecords()).toHaveLength(0);

    fireEvent.change(input, { target: { value: "ingreso" } });
    expectResults("1 flujo", ["Ingreso"]);
    expect(observer.takeRecords()).toHaveLength(0);
    expect(new URLSearchParams(location.search).get("project")).toBe("p2");
    expect(new URLSearchParams(location.search).get("q")).toBe("ingreso");

    fireEvent.change(input, { target: { value: "nada" } });
    expectResults("0 flujos", []);
    expect(screen.getByText("Sin flujos para esta búsqueda.")).toBeVisible();
    expect(observer.takeRecords()).toHaveLength(1);

    fireEvent.click(screen.getByRole("button", { name: "Limpiar búsqueda" }));
    expectResults("2 flujos", ["Ingreso", "Devolución"]);
    expect(observer.takeRecords()).toHaveLength(1);
    expect(input).toHaveValue("");
    expect(input).toHaveFocus();
    expect(
      screen.getByRole("combobox", { name: "Filtrar por proyecto" }),
    ).toHaveValue("p2");
    expect(location.search).toBe("?project=p2");
  } finally {
    observer.disconnect();
  }
});

it.each(["project=ajeno", "project=p1&project=p2"])(
  "no mezcla listas con un proyecto inexistente o ambiguo (%s)",
  (query) => {
    navigate("/improvements?" + query);
    render(<ImprovementsView />);
    expect(screen.getByRole("alert")).toHaveTextContent("no está disponible");
    expect(globalList).not.toHaveBeenCalled();
    expect(byProject).not.toHaveBeenCalled();
  },
);

it("mantiene la búsqueda al cambiar de proyecto y actualiza el enlace del flujo", () => {
  navigate("/improvements?project=p1&q=ingreso");
  byProject.mockReturnValue({ data: flows });
  const { rerender } = render(<ImprovementsView />);
  fireEvent.change(screen.getByRole("combobox"), { target: { value: "p2" } });
  rerender(<ImprovementsView />);
  expect(location.search).toBe("?project=p2&q=ingreso");
  expect(screen.getByLabelText("Buscar flujo")).toHaveValue("ingreso");
  expect(screen.getByRole("status")).toHaveTextContent("1 flujo");
  expect(screen.getByRole("link", { name: /Revisar mejoras/ })).toHaveAttribute(
    "href",
    "/flows/f1?project=p2&q=ingreso&from=improvements",
  );
});
