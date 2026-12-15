import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/api";
import { PerfilView } from "./perfil-view";

const hooks = vi.hoisted(() => ({
  keys: vi.fn(),
  mutate: vi.fn(),
  getUser: vi.fn(),
  me: vi.fn(),
}));
vi.mock("@/lib/queries", () => ({
  useMe: hooks.me,
  useLlmKeys: hooks.keys,
  useSetLlmKey: () => ({ mutate: hooks.mutate }),
  useDeleteLlmKey: () => ({}),
}));
vi.mock("@/utils/supabase/client", () => ({
  createClient: () => ({ auth: { getUser: hooks.getUser } }),
}));
beforeEach(() => {
  hooks.me.mockReturnValue({ data: { ...ana, role: "owner" } });
});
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
  expect(screen.getAllByLabelText(/^Clave de /)).toHaveLength(1);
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

const ana = { userId: "a", email: "ana@example.invalid", fullName: "Ana" };
const bruno = {
  userId: "b",
  email: "bruno@example.invalid",
  fullName: "Bruno",
};

function account(profile: typeof ana, confirmed?: string) {
  return {
    data: {
      user: {
        id: profile.userId,
        email: profile.email,
        email_confirmed_at: confirmed,
        user_metadata: { email_verified: true },
      },
    },
  };
}

it("indica la confirmación de la cuenta sin afirmar que se verificó el buzón", async () => {
  hooks.me.mockReturnValue({ data: ana });
  hooks.getUser.mockResolvedValue(account(ana, "2026-12-15T10:00:00Z"));
  render(<PerfilView />);
  expect(await screen.findByText("Cuenta confirmada")).toBeVisible();
  expect(screen.queryByText(/correo verificado/i)).toBeNull();
  expect(hooks.getUser).toHaveBeenCalledOnce();
});

it("no toma la confirmación de metadatos editables", async () => {
  hooks.me.mockReturnValue({ data: ana });
  hooks.getUser.mockResolvedValue(account(ana));
  render(<PerfilView />);
  expect(await screen.findByText("Confirmación pendiente")).toBeVisible();
});

it("no atribuye una confirmación a otra sesión si la respuesta llega tarde", async () => {
  let finish!: (result: ReturnType<typeof account>) => void;
  hooks.me.mockReturnValue({ data: ana });
  hooks.getUser.mockReturnValueOnce(
    new Promise((resolve) => {
      finish = resolve;
    }),
  );
  const { rerender } = render(<PerfilView />);
  hooks.me.mockReturnValue({ data: bruno });
  hooks.getUser.mockResolvedValueOnce(account(bruno));
  rerender(<PerfilView />);
  expect(await screen.findByText("Confirmación pendiente")).toBeVisible();
  await act(async () => finish(account(ana, "2026-12-15T10:00:00Z")));
  expect(screen.queryByText("Cuenta confirmada")).toBeNull();
  expect(screen.queryByText(ana.email)).toBeNull();
  expect(screen.getByText(bruno.email)).toBeVisible();
});

it.each([
  ["identidad diferente", bruno],
  ["correo cambiado", { ...ana, email: bruno.email }],
])("no mezcla el dato si recibe %s", async (_, other) => {
  hooks.me.mockReturnValue({ data: ana });
  hooks.getUser.mockResolvedValue(account(other, "2026-12-15T10:00:00Z"));
  render(<PerfilView />);
  expect(await screen.findByText("Confirmación no disponible")).toBeVisible();
  expect(screen.queryByText(bruno.email)).toBeNull();
});

it("distingue una consulta fallida de una confirmación pendiente", async () => {
  hooks.me.mockReturnValue({ data: ana });
  hooks.getUser.mockResolvedValue({
    data: { user: null },
    error: new Error("Sin red"),
  });
  render(<PerfilView />);
  expect(await screen.findByText("Confirmación no disponible")).toBeVisible();
  expect(screen.queryByText("Confirmación pendiente")).toBeNull();
});

it.each([
  ["viewer", "Revisor/a"],
  ["reader", "Solo lectura"],
])(
  "oculta Proveedores y bloquea el acceso directo sin consultar claves como %s",
  async (role, label) => {
    hooks.me.mockReturnValue({ data: { ...ana, role } });
    hooks.getUser.mockResolvedValue(account(ana));
    const { rerender } = render(<PerfilView />);
    expect(await screen.findByText("Confirmación pendiente")).toBeVisible();
    expect(screen.getByText(label)).toBeVisible();
    expect(
      screen.queryByRole("link", { name: "Proveedores de IA" }),
    ).toBeNull();
    expect(screen.getByRole("link", { name: "Equipo" })).toBeVisible();
    rerender(<PerfilView initialSection="extensiones" />);
    expect(
      screen.getByText(/Tu rol no permite configurar proveedores de IA/),
    ).toBeVisible();
    expect(screen.queryByLabelText("Clave de DeepSeek")).toBeNull();
    expect(hooks.keys).not.toHaveBeenCalled();
  },
);

it("muestra el rol de titular y conserva el acceso a Proveedores", async () => {
  hooks.getUser.mockResolvedValue(account(ana));
  render(<PerfilView />);
  expect(await screen.findByText("Confirmación pendiente")).toBeVisible();
  expect(screen.getByText("Propietario/a")).toBeVisible();
  expect(screen.getByRole("link", { name: "Proveedores de IA" })).toBeVisible();
});

it("espera el permiso y ofrece recuperar la sesión sin consultar claves", () => {
  hooks.me.mockReturnValue({ isLoading: true });
  window.history.replaceState(null, "", "/perfil?section=extensiones");
  const { rerender } = render(<PerfilView initialSection="extensiones" />);
  expect(screen.queryByRole("link", { name: "Proveedores de IA" })).toBeNull();
  hooks.me.mockReturnValue({ error: new ApiError(401, "") });
  rerender(<PerfilView initialSection="extensiones" />);
  expect(screen.getByRole("link", { name: "Iniciar sesión" })).toHaveAttribute(
    "href",
    "/login?next=%2Fperfil%3Fsection%3Dextensiones",
  );
  expect(hooks.keys).not.toHaveBeenCalled();
});
