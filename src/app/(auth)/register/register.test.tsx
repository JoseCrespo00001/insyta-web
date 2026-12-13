import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

import RegisterPage from "./page";

const { signUp, bootstrap, replace, refresh } = vi.hoisted(() => ({
  signUp: vi.fn(),
  bootstrap: vi.fn(),
  replace: vi.fn(),
  refresh: vi.fn(),
}));

vi.mock("next/navigation", () => ({ useRouter: () => ({ replace, refresh }) }));
vi.mock("@/utils/supabase/client", () => ({
  createClient: () => ({ auth: { signUp } }),
}));
vi.mock("@/lib/api", () => ({ api: { post: bootstrap } }));

afterEach(() => vi.resetAllMocks());

const address = "prueba@example.com";
const password = " abcdef ";
const confirmed = { data: { session: {} }, error: null };
const pending = { data: { session: null }, error: null };
const submit = () => screen.getByRole("button", { name: "Crear cuenta" });

function setup() {
  const client = new QueryClient();
  client.setQueryData(["me"], { previous: true });
  render(
    <QueryClientProvider client={client}>
      <RegisterPage />
    </QueryClientProvider>,
  );
  return {
    client,
    name: screen.getByLabelText("Nombre"),
    email: screen.getByLabelText("Correo electrónico"),
    password: screen.getByLabelText("Contraseña"),
    form: screen.getByRole("form", { name: "Creá tu cuenta" }),
  };
}

function fill() {
  const fields = setup();
  fireEvent.change(fields.name, { target: { value: "  Ana Sol  " } });
  fireEvent.change(fields.email, { target: { value: address } });
  fireEvent.change(fields.password, { target: { value: password } });
  return fields;
}

it("valida el nombre, el correo y el mínimo de ocho caracteres antes del alta", () => {
  const fields = setup();
  expect(fields.form).toHaveAttribute("method", "post");
  expect(submit()).toHaveAttribute("type", "submit");
  expect(screen.getByRole("link", { name: "Iniciá sesión" })).toHaveAttribute(
    "href",
    "/login",
  );
  expect(screen.queryByText(/google|github/i)).not.toBeInTheDocument();
  fireEvent.change(fields.name, { target: { value: "   " } });
  fireEvent.submit(fields.form);
  expect(fields.name).toHaveFocus();
  expect(fields.name).toHaveAccessibleDescription("Ingresá tu nombre.");
  fireEvent.change(fields.name, { target: { value: "Ana" } });
  fireEvent.change(fields.email, { target: { value: "incompleto" } });
  fireEvent.click(submit());
  expect(fields.email).toHaveFocus();
  expect(fields.email).toHaveAccessibleDescription(
    "Ingresá un correo electrónico válido.",
  );
  fireEvent.change(fields.email, { target: { value: address } });
  expect(fields.password).toHaveAttribute("autocomplete", "new-password");
  expect(fields.password).toHaveAttribute("minlength", "8");
  expect(fields.password).toHaveAccessibleDescription("Mínimo 8 caracteres.");
  fireEvent.change(fields.password, { target: { value: "1234567" } });
  fireEvent.click(screen.getByRole("button", { name: "Mostrar contraseña" }));
  expect(fields.password).toHaveAttribute("type", "text");
  fireEvent.submit(fields.form);
  expect(fields.password).toHaveFocus();
  expect(fields.password).toHaveAccessibleDescription(
    /Mínimo 8 caracteres.*demasiado corta/,
  );
  expect(signUp).not.toHaveBeenCalled();
});

it("con sesión respeta el contrato, limpia la caché y evita reenvíos hasta terminar el alta", async () => {
  signUp.mockResolvedValue(confirmed);
  let finish!: () => void;
  bootstrap.mockReturnValue(
    new Promise<void>((resolve) => {
      finish = resolve;
    }),
  );
  const { client, form } = fill();
  fireEvent.submit(form);
  expect(screen.getByRole("status")).toHaveTextContent("Creando cuenta");
  expect(screen.getByRole("button", { name: /Creando cuenta/ })).toBeDisabled();
  await waitFor(() =>
    expect(bootstrap).toHaveBeenCalledWith("/api/v1/auth/bootstrap"),
  );
  expect(client.getQueryData(["me"])).toBeUndefined();
  fireEvent.submit(form);
  expect(signUp).toHaveBeenCalledTimes(1);
  expect(signUp).toHaveBeenCalledWith({
    email: address,
    password,
    options: {
      data: { full_name: "Ana Sol" },
      emailRedirectTo: `${window.location.origin}/auth/callback?next=/dashboard`,
    },
  });
  expect(replace).not.toHaveBeenCalled();
  finish();
  await waitFor(() => expect(replace).toHaveBeenCalledWith("/dashboard"));
  expect(refresh).toHaveBeenCalledTimes(1);
});

it("permite reintentar el bootstrap desde el panel si ya se obtuvo una sesión", async () => {
  signUp.mockResolvedValue(confirmed);
  bootstrap.mockRejectedValue(new Error("API"));
  fill();
  fireEvent.click(submit());
  await waitFor(() => expect(replace).toHaveBeenCalledWith("/dashboard"));
  expect(refresh).toHaveBeenCalledTimes(1);
});

it("sin sesión pide confirmar el correo y ofrece corregirlo sin conservar la contraseña", async () => {
  signUp.mockResolvedValue(pending);
  const { client } = fill();
  fireEvent.click(submit());
  expect(
    await screen.findByRole("heading", { name: "Revisá tu correo" }),
  ).toHaveFocus();
  expect(screen.getByText(address)).toBeVisible();
  expect(screen.getByText(/Abrilo en este navegador/)).toBeVisible();
  expect(
    screen.getByRole("link", { name: "Volver a iniciar sesión" }),
  ).toHaveAttribute("href", "/login");
  expect(bootstrap).not.toHaveBeenCalled();
  expect(replace).not.toHaveBeenCalled();
  expect(client.getQueryData(["me"])).toEqual({ previous: true });
  fireEvent.click(screen.getByRole("button", { name: "Usar otro correo" }));
  expect(screen.getByLabelText("Nombre")).toHaveValue("Ana Sol");
  expect(screen.getByLabelText("Correo electrónico")).toHaveFocus();
  expect(screen.getByLabelText("Contraseña")).toHaveValue("");
  expect(submit()).toBeEnabled();
});

it.each([
  [{ code: "weak_password" }, /contraseña más segura/],
  [{ code: "email_exists" }, /iniciá sesión/],
  [{ code: "email_address_invalid" }, /Revisá la dirección/],
  [{ status: 429 }, /demasiados intentos/],
  [{ name: "AuthRetryableFetchError" }, /Revisá tu conexión/],
  [{ status: 500 }, /No pudimos crear/],
])(
  "traduce el error %o sin exponer datos técnicos",
  async (error, expected) => {
    signUp.mockResolvedValue({
      error: { ...error, message: "Internal details" },
    });
    const { client } = fill();
    fireEvent.click(submit());
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(expected);
    expect(alert).not.toHaveTextContent("Internal details");
    expect(submit()).toBeEnabled();
    expect(bootstrap).not.toHaveBeenCalled();
    expect(replace).not.toHaveBeenCalled();
    expect(client.getQueryData(["me"])).toEqual({ previous: true });
  },
);

it("reintenta después de un fallo de red sin perder el formulario", async () => {
  signUp
    .mockRejectedValueOnce(new TypeError("Failed to fetch"))
    .mockResolvedValueOnce(pending);
  fill();
  fireEvent.click(submit());
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Revisá tu conexión",
  );
  fireEvent.click(submit());
  expect(
    await screen.findByRole("heading", { name: "Revisá tu correo" }),
  ).toBeVisible();
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});

it("preserva el regreso a una invitación sin reenviar el secreto al registro", async () => {
  window.history.replaceState(null, "", "/register?next=/invitacion");
  try {
    signUp.mockResolvedValue(confirmed);
    const { form } = fill();
    expect(screen.getByRole("link", { name: "Iniciá sesión" })).toHaveAttribute(
      "href",
      "/login?next=/invitacion",
    );
    fireEvent.submit(form);
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/invitacion"));
    expect(signUp.mock.calls[0][0].options.emailRedirectTo).toBe(
      window.location.origin + "/auth/callback?next=/invitacion",
    );
  } finally {
    window.history.replaceState(null, "", "/");
  }
});
