import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { it, expect, vi } from "vitest";
import { makeConversationStub } from "@/lib/projects/empty";
import type { Conversation, Audit } from "@/lib/projects/types";
import { ConversationWorkspace } from "./conversation-workspace";

const { conversationDetail } = vi.hoisted(() => ({
  conversationDetail: vi.fn(),
}));
vi.mock("@/lib/queries", () => ({ useConversation: conversationDetail }));

function sample(provider?: string) {
  const item = makeConversationStub({
    id: "c",
    contactName: "Persona",
    score: 69,
  });
  const chat: Conversation = {
    ...item,
    messageCount: 82,
    resolved: false,
    evaluation: {
      ...item.evaluation,
      summary: "No se resolvió el pedido.",
      confidence: 0.65,
      topic: "Consulta",
      rubric: {
        dimensiones: [
          { id: "C2", score: 2, turn_id: 0, justificacion: "Resolución" },
          {
            id: "E1",
            score: null,
            turn_id: null,
            justificacion: "Sin evidencia",
          },
          {
            id: "A4",
            score: 4,
            turn_id: 0,
            justificacion: "Alcance y política",
          },
        ],
        evidence: { resolution: "m82", tone: "inexistente" },
        confidence: 0.65,
        veto_flags: [],
        sentimiento_trayectoria: [],
        fraude_flags: [],
        resumen: "",
        requiere_revision_humana: false,
      },
    },
  };
  const audit: Audit = {
    provider,
    id: "audit",
    name: "Control",
    status: "active",
    conversationCount: 1,
    evaluatedCount: 1,
    createdAt: "2026-01-01",
    emphasis: [],
    freeText: "",
    errorMessage: null,
    report: {
      total: 1,
      satisfaction: { satisfecho: 0, neutral: 1, insatisfecho: 0 },
      failing: [],
      suggestions: [],
      conversations: [chat],
    },
  };
  conversationDetail.mockReturnValue({
    data: {
      messages: Array.from({ length: 82 }, (_, index) => ({
        public_id: "m" + (index + 1),
        role: "user",
        content: "Texto " + (index + 1),
        timestamp: "2026-01-01T14:03:00Z",
      })),
      evaluation: { ...item.evaluation, summary: "Evaluación posterior" },
    },
  });
  render(
    <ConversationWorkspace
      conversation={chat}
      onBack={vi.fn()}
      audit={audit}
    />,
  );
  fireEvent.click(screen.getByRole("button", { name: "Evaluación" }));
}

it("muestra la rúbrica de la corrida con referencias orientativas sin inventar ceros ni enlaces", () => {
  sample();
  expect(screen.queryByText("Evaluación posterior")).toBeNull();
  expect(screen.getByText("No se resolvió el pedido.")).toBeVisible();
  expect(screen.getByRole("meter", { name: "Resolución" })).toHaveAttribute(
    "aria-valuenow",
    "2",
  );
  expect(screen.queryByRole("meter", { name: "Tono del agente" })).toBeNull();
  expect(screen.getByText("C2 · Mensaje #82")).toBeVisible();
  expect(screen.getByText("A4 · Turno 1 (orientativo)")).toBeVisible();
  expect(screen.queryByText(/Turno 0/)).toBeNull();
  expect(
    screen.getByRole("button", { name: /Tono del agente · sin mensaje/ }),
  ).toBeDisabled();
  const more = screen.getByText("Más señales y traza técnica");
  expect(more.parentElement).not.toHaveAttribute("open");
  fireEvent.click(more);
  expect(screen.getByText("Latencia")).toBeVisible();
});

it("abre por ID el mensaje de respaldo en la página correcta incluso al repetir el salto", async () => {
  sample();
  for (let n = 0; n < 2; n++) {
    if (n === 1)
      fireEvent.click(screen.getByRole("button", { name: "Evaluación" }));
    fireEvent.click(
      screen.getByRole("button", { name: "Pedido pendiente · #82" }),
    );
    expect(screen.getByText("Página 2 de 2")).toBeVisible();
    const target = screen.getByText("Texto 82").closest("button");
    expect(target).toHaveAttribute("aria-expanded", "true");
    await waitFor(() => expect(target).toHaveFocus());
    fireEvent.click(screen.getByRole("button", { name: "Primera página" }));
  }
});

it("explica el alcance del cotejo local sin interpretar métricas ausentes", () => {
  sample("reglas-local");
  expect(screen.getByText("Reglas locales · Sin IA")).toBeVisible();
  expect(screen.queryByText("Satisfacción estimada")).toBeNull();
  expect(screen.queryByText("Escaló a humano")).toBeNull();
});
