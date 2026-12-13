import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

import LoginPage from "./page";

const { signIn, bootstrap, replace, refresh } = vi.hoisted(() => ({
  signIn: vi.fn(),
  bootstrap: vi.fn(),
  replace: vi.fn(),
  refresh: vi.fn(),
}));

vi.mock("next/navigation", () => ({ useRouter: () => ({ replace, refresh }) }));
vi.mock("@/utils/supabase/client", () => ({
  createClient: () => ({ auth: { signInWithPassword: signIn } }),
}));
vi.mock("@/lib/api", () => ({ api: { post: bootstrap } }));

afterEach(() => {
  vi.resetAllMocks();
  window.history.replaceState(null, "", "/");
});

const email = "demo@example.com";
const password = " clave ficticia ";
const submit = () => screen.getByRole("button", { name: "Iniciar sesión" });

function renderLogin(client = new QueryClient()) {
  render(
    <QueryClientProvider client={client}>
      <LoginPage />
    </QueryClientProvider>,
  );
}

function fill() {
  fireEvent.change(screen.getByLabelText("Correo electrónico"), {
    target: { value: email },
  });
  fireEvent.change(screen.getByLabelText("Contraseña"), {
    target: { value: password },
  });
}

it("mantiene los accesos reales y permite mostrar y ocultar la contraseña sin enviar", () => {
  renderLogin();
  expect(
    screen.getByRole("heading", { name: "Iniciá sesión", level: 1 }),
  ).toBeVisible();
  expect(screen.getByRole("link", { name: "Crear cuenta" })).toHaveAttribute(
    "href",
    "/register",
  );
  expect(
    screen.getByRole("link", { name: "¿Olvidaste tu contraseña?" }),
  ).toHaveAttribute("href", "/forgot-password");
  expect(screen.queryByText(/google|github/i)).not.toBeInTheDocument();
  fill();
  const input = screen.getByLabelText("Contraseña");
  expect(input).toHaveAttribute("type", "password");
  fireEvent.click(screen.getByRole("button", { name: "Mostrar contraseña" }));
  expect(input).toHaveAttribute("type", "text");
  fireEvent.click(screen.getByRole("button", { name: "Ocultar contraseña" }));
  expect(input).toHaveAttribute("type", "password");
  expect(input).toHaveValue(password);
  expect(signIn).not.toHaveBeenCalled();
});

it("vincula el mensaje con el primer campo inválido y dirige el foco", () => {
  renderLogin();
  const address = screen.getByLabelText("Correo electrónico");
  fireEvent.change(address, { target: { value: "correo-incompleto" } });
  fireEvent.click(submit());
  expect(address).toHaveFocus();
  expect(address).toHaveAccessibleDescription(
    "Ingresá un correo electrónico válido.",
  );
  fireEvent.change(address, { target: { value: email } });
  fireEvent.click(submit());
  const input = screen.getByLabelText("Contraseña");
  expect(input).toHaveFocus();
  expect(input).toHaveAccessibleDescription("Ingresá tu contraseña.");
  expect(signIn).not.toHaveBeenCalled();
});

it("usa el envío nativo, espera el bootstrap sin reenviar y vuelve a la vista solicitada", async () => {
  renderLogin();
  const next = "/projects/demo?tab=auditorias&audit=demo";
  window.history.replaceState(
    null,
    "",
    "/login?next=" + encodeURIComponent(next),
  );
  signIn.mockResolvedValue({ error: null });
  let finish!: () => void;
  bootstrap.mockReturnValue(
    new Promise<void>((resolve) => {
      finish = resolve;
    }),
  );
  fill();
  const form = screen.getByRole("form", { name: "Iniciá sesión" });
  expect(form).toHaveAttribute("method", "post");
  expect(submit()).toHaveAttribute("type", "submit");
  fireEvent.submit(form);
  expect(screen.getByRole("status")).toHaveTextContent("Entrando");
  await waitFor(() =>
    expect(bootstrap).toHaveBeenCalledWith("/api/v1/auth/bootstrap"),
  );
  expect(screen.getByRole("button", { name: /Entrando/ })).toBeDisabled();
  fireEvent.submit(form);
  expect(signIn).toHaveBeenCalledTimes(1);
  expect(signIn).toHaveBeenCalledWith({ email, password });
  expect(replace).not.toHaveBeenCalled();
  finish();
  await waitFor(() => expect(replace).toHaveBeenCalledWith(next));
  expect(refresh).toHaveBeenCalledTimes(1);
});

it("descarta un destino externo y permite que BootstrapGate reintente si falla la API", async () => {
  window.history.replaceState(null, "", "/login?next=https://example.org");
  signIn.mockResolvedValue({ error: null });
  bootstrap.mockRejectedValue(new Error("API"));
  renderLogin();
  fill();
  fireEvent.click(submit());
  await waitFor(() => expect(replace).toHaveBeenCalledWith("/dashboard"));
  expect(refresh).toHaveBeenCalledTimes(1);
});

it.each([
  [{ code: "invalid_credentials" }, /correo o la contraseña son incorrectos/],
  [{ code: "email_not_confirmed" }, /confirmá tu cuenta/],
  [{ status: 429 }, /demasiados intentos/],
  [{ name: "AuthRetryableFetchError" }, /Revisá tu conexión/],
  [{ status: 503 }, /Volvé a intentar/],
])(
  "traduce el error de autenticación %o y habilita el reintento",
  async (error, expected) => {
    signIn.mockResolvedValue({
      error: { ...error, message: "Internal details" },
    });
    renderLogin();
    fill();
    fireEvent.click(submit());
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(expected);
    expect(alert).not.toHaveTextContent("Internal details");
    expect(submit()).toBeEnabled();
    expect(bootstrap).not.toHaveBeenCalled();
    expect(replace).not.toHaveBeenCalled();
  },
);

it("recupera una caída de red sin volver a pedir los datos", async () => {
  signIn
    .mockRejectedValueOnce(new TypeError("Failed to fetch"))
    .mockResolvedValueOnce({ error: null });
  renderLogin();
  fill();
  fireEvent.click(submit());
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Revisá tu conexión",
  );
  fireEvent.click(submit());
  await waitFor(() => expect(replace).toHaveBeenCalledWith("/dashboard"));
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});

it("quita el error de retorno sin mostrar el contenido de la URL ni perder next", () => {
  window.history.replaceState(null, "", "/login?error=Internal&next=/projects");
  renderLogin();
  const alert = screen.getByRole("alert");
  expect(alert).toHaveTextContent("No pudimos validar el enlace");
  expect(alert).not.toHaveTextContent("Internal");
  const params = new URLSearchParams(window.location.search);
  expect(params.has("error")).toBe(false);
  expect(params.get("next")).toBe("/projects");
});

it("descarta las conversaciones de la sesión anterior antes del bootstrap al volver a entrar", async () => {
  const client = new QueryClient({
    defaultOptions: { queries: { staleTime: 30_000 } },
  });
  const key = ["conversation", "ficticia"];
  client.setQueryData(key, "cuenta A");
  renderLogin(client);
  fill();
  signIn
    .mockResolvedValueOnce({ error: { code: "invalid_credentials" } })
    .mockResolvedValueOnce({ error: null });
  fireEvent.click(submit());
  await screen.findByRole("alert");
  expect(client.getQueryData(key)).toBe("cuenta A");
  const readCache = vi.fn(() => client.getQueryData(key));
  bootstrap.mockImplementation(readCache);
  fireEvent.click(submit());
  await waitFor(() => expect(replace).toHaveBeenCalledWith("/dashboard"));
  expect(readCache).toHaveReturnedWith(undefined);
  const load = vi.fn().mockResolvedValue("cuenta B");
  expect(await client.fetchQuery({ queryKey: key, queryFn: load })).toBe(
    "cuenta B",
  );
  expect(load).toHaveBeenCalledTimes(1);
});

it("vuelve al paso de confirmación cuando se inició desde una invitación", async () => {
  window.history.replaceState(null, "", "/login?next=/invitacion");
  signIn.mockResolvedValue({ error: null });
  renderLogin();
  expect(screen.getByRole("link", { name: "Crear cuenta" })).toHaveAttribute(
    "href",
    "/register?next=/invitacion",
  );
  fill();
  fireEvent.click(submit());
  await waitFor(() => expect(replace).toHaveBeenCalledWith("/invitacion"));
});
