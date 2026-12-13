import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/api";
import { PerfilView } from "./perfil-view";

const hooks = vi.hoisted(() => ({ keys: vi.fn(), mutate: vi.fn() }));
vi.mock("@/lib/queries", () => ({
  useLlmKeys: hooks.keys,
  useSetLlmKey: () => ({ mutate: hooks.mutate }),
  useDeleteLlmKey: () => ({}),
}));
vi.mock("@/lib/auth/use-session", () => ({ useSessionUser: () => ({}) }));
afterEach(() => {
  window.history.replaceState(null, "", "/");
  vi.resetAllMocks();
});

it("vuelve a la sección de proveedores al recuperar la sesión", () => {
  window.history.replaceState(null, "", "/perfil?section=extensiones");
  hooks.keys.mockReturnValue({ error: new ApiError(401, "") });
  render(<PerfilView initialSection="extensiones" />);
  expect(screen.getByRole("link", { name: "Iniciar sesión" })).toHaveAttribute(
    "href",
    "/login?next=%2Fperfil%3Fsection%3Dextensiones",
  );
  expect(screen.queryByText("Reintentar")).toBeNull();
});

it("evita editar durante la carga y guarda en el proveedor correcto", () => {
  hooks.keys.mockReturnValue({ isLoading: true });
  const { rerender } = render(<PerfilView initialSection="extensiones" />);
  const field = screen.getByLabelText("Clave de DeepSeek");
  expect(field).toBeDisabled();
  hooks.keys.mockReturnValue({ isLoading: false, data: [] });
  rerender(<PerfilView initialSection="extensiones" />);
  fireEvent.change(field, { target: { value: "solo-prueba" } });
  fireEvent.click(
    screen.getByRole("button", { name: "Guardar clave de DeepSeek" }),
  );
  expect(hooks.mutate).toHaveBeenCalledWith(
    { provider: "deepseek", apiKey: "solo-prueba" },
    expect.any(Object),
  );
});

it("orienta a importar desde el proyecto sin ofrecer conexiones pendientes", () => {
  render(<PerfilView initialSection="integraciones" />);
  expect(screen.getByRole("link", { name: "Elegir proyecto" })).toHaveAttribute(
    "href",
    "/projects",
  );
  expect(screen.queryByRole("button", { name: "Conectar" })).toBeNull();
});
