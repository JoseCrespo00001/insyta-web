import { StrictMode } from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, it, expect, vi } from "vitest";
import { openRecovery, requestRecovery } from "@/lib/auth/recovery";
import ForgotPasswordPage from "./forgot-password/page";
import ResetPasswordPage from "./reset-password/page";

vi.mock("@/lib/auth/recovery", () => ({
  openRecovery: vi.fn(),
  requestRecovery: vi.fn(),
}));

afterEach(() => {
  window.history.replaceState(null, "", "/");
  vi.resetAllMocks();
});

function request() {
  render(<ForgotPasswordPage />);
  const email = screen.getByLabelText("Correo electrónico");
  return { email, send: screen.getByRole("button", { name: "Enviar enlace" }) };
}

it("valida el correo, evita envíos dobles y ofrece corregir el destino", async () => {
  const { email, send } = request();
  fireEvent.click(send);
  expect(email).toHaveFocus();
  expect(requestRecovery).not.toHaveBeenCalled();
  let finish!: () => void;
  vi.mocked(requestRecovery).mockReturnValue(
    new Promise<void>((resolve) => {
      finish = resolve;
    }),
  );
  fireEvent.change(email, { target: { value: "persona@example.invalid" } });
  fireEvent.click(send);
  fireEvent.submit(screen.getByRole("form"));
  expect(send).toBeDisabled();
  expect(requestRecovery).toHaveBeenCalledTimes(1);
  expect(requestRecovery).toHaveBeenCalledWith("persona@example.invalid");
  finish();
  expect(await screen.findByText("Revisá tu correo")).toHaveFocus();
  expect(screen.getByText(/Si hay una cuenta/)).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: /volver a pedirlo/ }));
  expect(screen.getByLabelText("Correo electrónico")).toHaveValue(
    "persona@example.invalid",
  );
});
it("mantiene una respuesta neutra si el proveedor indica que no conoce el correo", async () => {
  vi.mocked(requestRecovery).mockRejectedValue({ code: "user_not_found" });
  const { email, send } = request();
  fireEvent.change(email, { target: { value: "otra@example.invalid" } });
  fireEvent.click(send);
  expect(await screen.findByText(/Si hay una cuenta/)).toBeVisible();
});

it.each([
  [429, /Esperá unos minutos/],
  [500, /No pudimos solicitar/],
] as const)(
  "permite volver a intentar tras un error %s",
  async (status, message) => {
    vi.mocked(requestRecovery).mockRejectedValue({ status });
    const { email, send } = request();
    fireEvent.change(email, { target: { value: "otra@example.invalid" } });
    fireEvent.click(send);
    expect(await screen.findByRole("alert")).toHaveTextContent(message);
    expect(send).toBeEnabled();
  },
);

function reset(suffix: string) {
  window.history.replaceState(null, "", "/reset-password" + suffix);
  return render(
    <StrictMode>
      <ResetPasswordPage />
    </StrictMode>,
  );
}

it.each([
  "",
  "?code=",
  "?code=a&code=b",
  "?error=denied&code=a",
  "#type=recovery",
])(
  "sin un único código no permite cambiar la contraseña (%s)",
  async (suffix) => {
    reset(suffix);
    expect(
      await screen.findByRole("link", { name: "Pedir otro enlace" }),
    ).toHaveAttribute("href", "/forgot-password");
    expect(openRecovery).not.toHaveBeenCalled();
    expect(screen.queryByLabelText("Nueva contraseña")).not.toBeInTheDocument();
    expect(location.search + location.hash).toBe("");
  },
);

it("rechaza un código vencido o abierto en otro navegador", async () => {
  vi.mocked(openRecovery).mockRejectedValue(new Error("inválido"));
  reset("?code=ejemplo");
  expect(await screen.findByText("Este enlace no funciona")).toBeVisible();
  expect(screen.queryByLabelText("Nueva contraseña")).not.toBeInTheDocument();
});

it("consume una sola vez el código, valida el mínimo y permite reintentar hasta el éxito", async () => {
  const update = vi
    .fn()
    .mockRejectedValueOnce({ code: "same_password" })
    .mockResolvedValueOnce(undefined);
  const close = vi.fn();
  vi.mocked(openRecovery).mockResolvedValue({ update, close });
  reset("?code=ejemplo");
  const password = await screen.findByLabelText("Nueva contraseña");
  expect(openRecovery).toHaveBeenCalledTimes(1);
  expect(openRecovery).toHaveBeenCalledWith("ejemplo");
  expect(location.search).toBe("");
  const save = screen.getByRole("button", { name: "Guardar contraseña" });
  fireEvent.click(save);
  expect(password).toHaveFocus();
  expect(update).not.toHaveBeenCalled();
  fireEvent.change(password, { target: { value: "clave de prueba" } });
  fireEvent.click(save);
  expect(await screen.findByRole("alert")).toHaveTextContent(/distinta/);
  fireEvent.change(password, { target: { value: "otra de prueba" } });
  fireEvent.click(save);
  fireEvent.submit(screen.getByRole("form"));
  expect(update).toHaveBeenCalledTimes(2);
  expect(await screen.findByText("Contraseña actualizada")).toHaveFocus();
  expect(screen.getByRole("link", { name: "Iniciar sesión" })).toHaveAttribute(
    "href",
    "/login",
  );
});

it.each([
  { status: 401 },
  { status: 403 },
  { status: 400, code: "refresh_token_not_found" },
  { status: 400, code: "refresh_token_already_used" },
  { status: 400, name: "AuthSessionMissingError" },
  { status: 400, code: "session_expired" },
])("descarta la sesión si vence al editar (%o)", async (reason) => {
  const close = vi.fn();
  vi.mocked(openRecovery).mockResolvedValue({
    update: vi.fn().mockRejectedValue(reason),
    close,
  });
  reset("?code=ejemplo");
  fireEvent.change(await screen.findByLabelText("Nueva contraseña"), {
    target: { value: "clave de prueba" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Guardar contraseña" }));
  expect(await screen.findByText("Este enlace no funciona")).toBeVisible();
  expect(close).toHaveBeenCalled();
});

it("descarta la sesión si se sale antes de terminar la verificación", async () => {
  let finish!: (value: Awaited<ReturnType<typeof openRecovery>>) => void;
  vi.mocked(openRecovery).mockReturnValue(
    new Promise((resolve) => {
      finish = resolve;
    }),
  );
  const view = reset("?code=ejemplo");
  await waitFor(() => expect(openRecovery).toHaveBeenCalledTimes(1));
  view.unmount();
  const close = vi.fn();
  finish({ update: vi.fn(), close });
  await waitFor(() => expect(close).toHaveBeenCalledTimes(1));
});
