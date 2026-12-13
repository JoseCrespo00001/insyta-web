import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { it, expect, vi, afterEach } from "vitest";
import { ApiError, api } from "@/lib/api";
import InvitationPage from "./page";

const { getSession, changeOrg } = vi.hoisted(() => ({
  getSession: vi.fn(),
  changeOrg: vi.fn(),
}));
vi.mock("@/utils/supabase/client", () => ({
  createClient: () => ({ auth: { getSession } }),
}));
vi.mock("@/lib/auth/organization", () => ({ switchOrganization: changeOrg }));

const token = "a".repeat(43);
function open(signedIn = true, fragment = "#token=" + token) {
  window.history.replaceState(null, "", "/invitacion" + fragment);
  getSession.mockResolvedValue({
    data: {
      session: signedIn
        ? { user: { id: "u1", email: "a@example.test" } }
        : null,
    },
  });
  return render(<InvitationPage />);
}
afterEach(() => {
  window.history.replaceState(null, "", "/");
  sessionStorage.clear();
  vi.restoreAllMocks();
  vi.resetAllMocks();
});

it("limpia el fragmento, conserva la invitación durante el acceso y exige confirmación explícita", async () => {
  const post = vi
    .spyOn(api, "post")
    .mockResolvedValue({ orgId: "o1", projectId: "prj_a" });
  const view = open(false);
  expect(
    await screen.findByRole("link", { name: "Crear cuenta" }),
  ).toHaveAttribute("href", "/register?next=/invitacion");
  expect(screen.getByRole("link", { name: "Iniciar sesión" })).toHaveAttribute(
    "href",
    "/login?next=/invitacion",
  );
  expect(window.location.hash).toBe("");
  view.unmount();
  open(true, "");
  const accept = await screen.findByRole("button", {
    name: "Aceptar invitación",
  });
  expect(post).not.toHaveBeenCalled();
  fireEvent.click(accept);
  await waitFor(() =>
    expect(changeOrg).toHaveBeenCalledWith("o1", "/projects/prj_a", "u1"),
  );
  expect(post).toHaveBeenCalledWith("/api/v1/invitations/accept", { token });
  expect(sessionStorage.length).toBe(0);
});

it.each([404, 410])(
  "descarta la invitación tras el error %i",
  async (status) => {
    vi.spyOn(api, "post").mockRejectedValue(new ApiError(status, ""));
    open();
    fireEvent.click(
      await screen.findByRole("button", { name: "Aceptar invitación" }),
    );
    expect(await screen.findByRole("alert")).toHaveTextContent(/Pedí/);
    expect(sessionStorage.length).toBe(0);
    expect(screen.queryByRole("button")).toBeNull();
    expect(changeOrg).not.toHaveBeenCalled();
  },
);

it("ofrece cambiar de cuenta sin perder la invitación si el correo no coincide", async () => {
  vi.spyOn(api, "post").mockRejectedValue(new ApiError(403, ""));
  open();
  fireEvent.click(
    await screen.findByRole("button", { name: "Aceptar invitación" }),
  );
  expect(await screen.findByRole("alert")).toHaveTextContent(/correo/);
  expect(
    screen.getByRole("link", { name: "Usar otra cuenta" }),
  ).toHaveAttribute("href", "/login?next=/invitacion");
  expect(sessionStorage.length).toBe(1);
  expect(changeOrg).not.toHaveBeenCalled();
});

it("un enlace mal formado no usa la invitación anterior", async () => {
  const view = open(false);
  await screen.findByRole("link", { name: "Crear cuenta" });
  view.unmount();
  open(true, "#token=x");
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Falta un enlace válido",
  );
  expect(window.location.hash).toBe("");
  expect(sessionStorage.length).toBe(0);
});
