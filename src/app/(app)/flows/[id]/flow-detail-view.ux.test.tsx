import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { FlujosTab } from "../../projects/[id]/sections/flujos-tab";
import { FlowDetailView } from "./flow-detail-view";

const { saveVersion, markApplied, success, error } = vi.hoisted(() => ({
  saveVersion: vi.fn(),
  markApplied: vi.fn(),
  success: vi.fn(),
  error: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({}),
  useSearchParams: () => new URLSearchParams(location.search),
}));
vi.mock("sonner", () => ({ toast: { success, error } }));
vi.mock("../../projects/[id]/sections/flujo-graph", () => ({
  FlujoGraph: () => null,
}));
vi.mock("@/lib/queries", () => ({
  useFlow: () => ({
    data: {
      id: "f1",
      name: "Consultas",
      version: "1",
      agentCount: 0,
      createdAt: "2026-01-02",
      json: "{}",
      sizeBytes: 2,
    },
  }),
  useFlowImprovements: () => ({
    data: [
      {
        id: "m1",
        title: "Agregar ayuda",
        detail: "Incluir respuestas",
        status: "pending",
        nodeJson: '{"type":"Help"}',
      },
    ],
  }),
  useUpdateFlow: () => ({ mutateAsync: saveVersion }),
  useUpdateImprovement: () => ({ mutateAsync: markApplied }),
  useCreateFlow: () => ({}),
  useDeleteFlow: () => ({}),
  useAuditFlow: () => ({}),
}));

beforeEach(() => vi.resetAllMocks());

function apply() {
  render(<FlowDetailView flowId="f1" />);
  fireEvent.click(
    screen.getByRole("button", { name: "Aplicar al flujo y guardar" }),
  );
}

it("permite salir a Mejoras al entrar directamente sin historial", () => {
  render(<FlowDetailView flowId="f1" />);
  expect(
    screen.getByRole("link", { name: "Volver a Mejoras" }),
  ).toHaveAttribute("href", "/improvements");
});

it("si falla el guardado conserva la propuesta y no cambia su estado", async () => {
  saveVersion.mockRejectedValueOnce(new Error());
  apply();
  await waitFor(() => expect(error).toHaveBeenCalledOnce());
  expect(markApplied).not.toHaveBeenCalled();
  expect(success).not.toHaveBeenCalled();
  expect(
    screen.getByRole("button", { name: "Aplicar al flujo y guardar" }),
  ).toBeEnabled();
});

it("si falla el estado, reintenta solo ese paso sin agregar otra versión", async () => {
  saveVersion.mockResolvedValueOnce({});
  markApplied.mockRejectedValueOnce(new Error()).mockResolvedValueOnce({
    id: "m1",
    status: "applied",
  });
  apply();
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "La versión se guardó",
  );
  expect(success).not.toHaveBeenCalled();
  expect(
    screen.queryByRole("button", { name: "Aplicar al flujo y guardar" }),
  ).toBeNull();
  fireEvent.click(
    screen.getByRole("button", { name: "Reintentar solo el estado" }),
  );
  expect(await screen.findByText("Aplicada al flujo")).toBeDisabled();
  expect(screen.queryByRole("alert")).toBeNull();
  expect(success).toHaveBeenCalledOnce();
  expect(markApplied).toHaveBeenCalledTimes(2);
  expect(markApplied).toHaveBeenLastCalledWith({ id: "m1", status: "applied" });
  expect(saveVersion).toHaveBeenCalledOnce();
  expect(saveVersion).toHaveBeenCalledWith(
    expect.objectContaining({
      id: "f1",
      versionSource: "improvement",
      flowJson: { nodes: [expect.any(Object)], edges: [] },
    }),
  );
});

it("vuelve a Flujos del mismo proyecto tras recargar el detalle", () => {
  const tab = render(
    <FlujosTab
      projectId="proj_1"
      flujos={[
        {
          id: "f1",
          name: "Ventas",
          version: "1",
          agentCount: 1,
          sizeBytes: 2,
          json: "{}",
          createdAt: "2026-01-02",
        },
      ]}
    />,
  );
  const href = screen
    .getByRole("link", { name: "Ver flujo" })
    .getAttribute("href")!;
  expect(href).toMatch(/^\/flows\/f1\?/);
  tab.unmount();
  window.history.replaceState(null, "", href);
  try {
    render(<FlowDetailView flowId="f1" />);
    expect(
      screen.getByRole("link", { name: "Volver a Flujos" }),
    ).toHaveAttribute("href", "/projects/proj_1?tab=flujos");
  } finally {
    window.history.replaceState(null, "", "/");
  }
});
