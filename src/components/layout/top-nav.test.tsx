import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { TopNav } from "./top-nav";

vi.mock("next/navigation", () => ({
  usePathname: () => "/projects/demo",
  useRouter: () => ({}),
}));
vi.mock("@/lib/auth/use-session", () => ({
  useSessionUser: () => ({ name: "Bruno", orgName: "Equipo de prueba" }),
}));

function mount() {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <TopNav />
    </QueryClientProvider>,
  );
  return screen.getByRole("complementary", { name: "Navegación lateral" });
}

it("conserva el proyecto activo y el acceso al perfil en el menú lateral y el móvil", async () => {
  const desktop = within(mount());
  expect(desktop.getByRole("link", { name: "Proyectos" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  expect(desktop.getByRole("link", { name: "Mi perfil" })).toHaveAttribute(
    "href",
    "/perfil",
  );
  const destinations = [
    "/dashboard",
    "/projects",
    "/projects/demo?tab=auditorias",
    "/conversations",
    "/supervisor",
    "/improvements",
  ];
  expect(
    within(desktop.getByRole("navigation"))
      .getAllByRole("link")
      .map((link) => link.getAttribute("href")),
  ).toEqual(destinations);
  const open = screen.getByRole("button", { name: "Abrir menú" });
  fireEvent.click(open);
  const dialog = await screen.findByRole("dialog", { name: "Menú de Insyta" });
  expect(
    within(dialog).getByRole("link", { name: "Proyectos" }),
  ).toHaveAttribute("aria-current", "page");
  expect(
    within(dialog).getByRole("link", { name: "Conversaciones" }),
  ).toHaveAttribute("href", "/conversations");
  expect(within(dialog).getAllByRole("navigation")).toHaveLength(1);
  expect(
    within(within(dialog).getByRole("navigation"))
      .getAllByRole("link")
      .map((link) => link.getAttribute("href")),
  ).toEqual(destinations);
  fireEvent.keyDown(dialog, { key: "Escape" });
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
});

it("superpone la barra al pasar el puntero y la repliega al salir o pulsar Escape", () => {
  const rail = mount();
  const wrapper = rail.parentElement;
  expect(rail).toHaveAttribute("data-expanded", "false");
  expect(wrapper).toHaveClass("w-[72px]");
  fireEvent.pointerEnter(rail);
  expect(rail).toHaveAttribute("data-expanded", "true");
  expect(rail).toHaveClass("absolute", "w-[232px]");
  expect(wrapper).toHaveClass("w-[72px]");
  fireEvent.pointerLeave(rail);
  expect(rail).toHaveAttribute("data-expanded", "false");
  fireEvent.pointerEnter(rail);
  fireEvent.keyDown(document, { key: "Escape" });
  expect(rail).toHaveAttribute("data-expanded", "false");
});

it("mantiene el foco al replegar con Escape y los nombres accesibles entre enlaces", () => {
  const rail = mount();
  const project = within(rail).getByRole("link", { name: "Proyectos" });
  const audits = within(rail).getByRole("link", { name: "Auditorías" });
  act(() => project.focus());
  expect(rail).toHaveAttribute("data-expanded", "true");
  fireEvent.pointerLeave(rail);
  expect(rail).toHaveAttribute("data-expanded", "true");
  fireEvent.keyDown(project, { key: "Escape" });
  expect(project).toHaveFocus();
  expect(rail).toHaveAttribute("data-expanded", "false");
  act(() => audits.focus());
  expect(rail).toHaveAttribute("data-expanded", "true");
  act(() => audits.blur());
  expect(rail).toHaveAttribute("data-expanded", "false");
});

it("permite abrir, cerrar y salir al tocar fuera del menú táctil", () => {
  const rail = mount();
  const toggle = within(rail).getByRole("button", { name: "Expandir menú" });
  expect(toggle).toHaveAttribute("aria-expanded", "false");
  fireEvent.click(toggle);
  expect(toggle).toHaveAttribute("aria-expanded", "true");
  expect(toggle).toHaveAccessibleName("Contraer menú");
  fireEvent.click(toggle);
  expect(toggle).toHaveAttribute("aria-expanded", "false");
  fireEvent.click(toggle);
  fireEvent.pointerDown(document.body);
  expect(toggle).toHaveAttribute("aria-expanded", "false");
});
