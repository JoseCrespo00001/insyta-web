import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { apiFetch } from "@/lib/api";
import { makeConversationStub } from "@/lib/projects/empty";
import { PersonalAuditPanel } from "./personal-audit-panel";
vi.mock("@/lib/api", () => ({ apiFetch: vi.fn() }));
const chat = {
  ...makeConversationStub({ id: "c1", contactName: "Contacto de prueba" }),
  platform: "instagram",
  messageCount: 1,
};
function mount() {
  vi.stubEnv("NODE_ENV", "development");
  vi.stubEnv("NEXT_PUBLIC_API_URL", "http://127.0.0.1:8000");
  render(
    <PersonalAuditPanel
      projectId="p1"
      chats={[chat, { ...chat, id: "c2", platform: "web" }]}
    />,
  );
  fireEvent.click(screen.getByRole("button", { name: /Auditoría personal/ }));
}
afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetAllMocks();
});
it("procesa solo chats del proyecto en memoria y enlaza la evidencia sin enviar una auditoría", async () => {
  mount();
  vi.mocked(apiFetch).mockResolvedValue({
    public_id: "c1",
    platform: "instagram",
    messages: [
      {
        role: "user",
        content: "¿Texto privado?",
        timestamp: "2026-01-01T12:00:00Z",
      },
    ],
  });
  fireEvent.click(screen.getByRole("button", { name: "Analizar en local" }));
  expect(await screen.findByText(/Finalizado · 1 de 1/)).toBeVisible();
  expect(apiFetch).toHaveBeenCalledTimes(1);
  expect(apiFetch).toHaveBeenCalledWith(
    "/api/v1/conversations/c1",
    expect.objectContaining({ cache: "no-store" }),
  );
  expect(screen.queryByText(/Texto privado/)).toBeNull();
  fireEvent.click(screen.getByText("Contacto de prueba"));
  expect(screen.getByText(/Mensaje 1 · Sin respuesta/)).toBeVisible();
  expect(screen.getByRole("link")).toHaveAttribute(
    "href",
    "/projects/p1?tab=conversaciones&chat=c1",
  );
});
it("separa una lectura fallida de una conversación sin evidencia", async () => {
  mount();
  vi.mocked(apiFetch).mockRejectedValue(new Error("offline"));
  fireEvent.click(screen.getByRole("button", { name: "Analizar en local" }));
  expect(
    await screen.findByText(/0 de 1 chats analizados · 1 fallidos/),
  ).toBeVisible();
  expect(screen.queryByText(/Turnos con pregunta/)).toBeNull();
});
it("bloquea una API que no es local", async () => {
  mount();
  vi.stubEnv("NEXT_PUBLIC_API_URL", "https://example.org");
  fireEvent.click(screen.getByRole("button", { name: "Analizar en local" }));
  expect(apiFetch).not.toHaveBeenCalled();
  expect(screen.getByText(/Detenido ·/)).toBeVisible();
});
