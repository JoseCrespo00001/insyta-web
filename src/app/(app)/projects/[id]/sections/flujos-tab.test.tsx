import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { FlujosTab } from "./flujos-tab";

const mutations = vi.hoisted(() => ({ add: vi.fn(), remove: vi.fn() }));
vi.mock("@/lib/queries", () => ({
  useCreateFlow: () => ({ mutate: mutations.add, isPending: false }),
  useDeleteFlow: () => ({ mutate: mutations.remove }),
}));
const flow = {
  id: "f/1",
  name: "Ventas",
  agentCount: 1,
  version: "1",
  sizeBytes: 123,
  createdAt: "2026-11-01",
  json: "{}",
};
afterEach(() => {
  vi.clearAllMocks();
  vi.restoreAllMocks();
});
function choose(content: string, name = "Pedidos.json") {
  fireEvent.change(screen.getByLabelText("Archivo JSON del flujo"), {
    target: { files: [{ name, text: async () => content }] },
  });
}
it("guía la primera carga y conserva el objeto exportado con el nombre del archivo", async () => {
  render(<FlujosTab projectId="p" flujos={[]} canEdit />);
  expect(screen.getByText("Ejemplo de recorrido")).toBeVisible();
  expect(screen.getByText("nodes")).toBeVisible();
  expect(screen.getByText("edges")).toBeVisible();
  const input = screen.getByLabelText("Archivo JSON del flujo");
  const picker = vi.spyOn(input, "click");
  fireEvent.click(screen.getByRole("button", { name: "Subir flujo" }));
  expect(picker).toHaveBeenCalledOnce();
  const json = {
    data: { nodes: [{ type: "Agent" }], edges: [] },
    last_tested_version: 2,
  };
  choose(JSON.stringify(json));
  await waitFor(() =>
    expect(mutations.add).toHaveBeenCalledWith(
      { name: "Pedidos", version: "2", flowJson: json },
      expect.any(Object),
    ),
  );
});
it.each([
  '{"nodes":[{"data":"x"}]}',
  '{"nodes":[{"data":{"node":"x"}}]}',
  '{"nodes":[{"type":["Agent"]}]}',
  "null",
  "[]",
  "{",
  "{}",
  '{"data":{"nodes":[null]}}',
])("rechaza %s sin enviar y permite corregir", async (invalid) => {
  render(<FlujosTab projectId="p" flujos={[]} canEdit />);
  choose(invalid);
  expect(await screen.findByRole("alert")).toBeVisible();
  expect(mutations.add).not.toHaveBeenCalled();
  choose('{"name":"Atención","nodes":[],"edges":[]}');
  await waitFor(() => expect(mutations.add).toHaveBeenCalledOnce());
  expect(screen.queryByRole("alert")).toBeNull();
});
it("permite consultar y volver al proyecto sin ofrecer mutaciones a lectores", () => {
  const { rerender } = render(
    <FlujosTab projectId="a b" flujos={[]} canEdit={false} />,
  );
  expect(screen.queryByRole("button")).toBeNull();
  expect(screen.queryByLabelText("Archivo JSON del flujo")).toBeNull();
  rerender(<FlujosTab projectId="a b" flujos={[flow]} canEdit={false} />);
  expect(screen.getByRole("link", { name: "Ver flujo" })).toHaveAttribute(
    "href",
    "/flows/f%2F1?from=project&project=a%20b",
  );
  expect(screen.queryByRole("button")).toBeNull();
});
it("pide confirmar la eliminación y advierte sobre versiones y mejoras", () => {
  const confirm = vi
    .spyOn(window, "confirm")
    .mockReturnValueOnce(false)
    .mockReturnValueOnce(true);
  render(<FlujosTab projectId="p" flujos={[flow]} canEdit />);
  const remove = screen.getByRole("button", { name: "Eliminar flujo Ventas" });
  fireEvent.click(remove);
  expect(confirm).toHaveBeenCalledWith(
    expect.stringContaining("versiones y mejoras"),
  );
  expect(mutations.remove).not.toHaveBeenCalled();
  fireEvent.click(remove);
  expect(mutations.remove).toHaveBeenCalledWith(flow.id, expect.any(Object));
});
