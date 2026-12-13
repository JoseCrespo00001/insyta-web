import { fireEvent, render, screen, within } from "@testing-library/react";
import { expect, it, vi } from "vitest";

import { makeConversationStub } from "@/lib/projects/empty";
import { downloadAuditServerCsv } from "@/lib/projects/export";
import type { Conversation, Report } from "@/lib/projects/types";
import { ReportView } from "./report-view";

vi.mock("@/lib/projects/export", () => ({
  downloadAuditServerCsv: vi.fn().mockResolvedValue(undefined),
}));

function chat(id: string, resolved: boolean): Conversation {
  const base = makeConversationStub({ id, contactName: id, score: 20 });
  return {
    ...base,
    messageCount: 8,
    needsIntervention: true,
    resolved,
    satisfaction: "neutral",
    evaluation: {
      ...base.evaluation,
      resolution: resolved,
      satisfaction: 3,
      hasVeto: true,
      vetoFirm: true,
      confidence: resolved ? 0.5 : 0.8,
      requiereRevisionHumana: true,
      vetoFlags: ["A1_alucinacion"],
      segment: resolved ? "neutral" : "problematico",
      rubric: {
        dimensiones: [
          { id: "E1", score: 4, turn_id: 8, justificacion: "Tono" },
          {
            id: "A1",
            score: 1,
            turn_id: 4,
            justificacion: "Dato sin respaldo",
          },
          {
            id: "B1",
            score: null,
            turn_id: null,
            justificacion: "No verificable",
          },
        ],
        confidence: 0.8,
        requiere_revision_humana: true,
        resumen: "",
        veto_flags: [],
        sentimiento_trayectoria: [],
        fraude_flags: [],
      },
    },
    messageEvaluations: [
      {
        label: "error",
        issueType: "contradiccion",
        issueSubtype: null,
        severity: "alta",
        note: "No coincide con el manual",
      },
    ],
  };
}
function report(conversations: Conversation[]): Report {
  return {
    total: conversations.length,
    satisfaction: {
      satisfecho: 0,
      neutral: conversations.length,
      insatisfecho: 0,
    },
    conversations,
    failing: conversations,
    suggestions: [],
  };
}

it("separa vetos, resolución y satisfacción inferida al priorizar la evidencia por turno", () => {
  const open = vi.fn();
  const a = chat("Uno", true),
    b = chat("Dos", false);
  render(<ReportView report={report([a, b])} onSelectConversation={open} />);
  expect(screen.getAllByText("Veto firme")).toHaveLength(2);
  expect(screen.getByText("Confianza 50%")).toBeVisible();
  expect(screen.getByText("Confianza 80%")).toBeVisible();
  expect(screen.getByText("Resuelta")).toBeVisible();
  expect(screen.getByText("No resuelta")).toBeVisible();
  expect(screen.getByText(/Inferida por IA/)).toHaveTextContent(
    "Sin encuesta directa",
  );
  expect(screen.getAllByText(/Turno 4 · A1 · 1\/5/)).toHaveLength(2);
  expect(screen.getAllByText("No coincide con el manual")).toHaveLength(2);
  expect(screen.queryByText(/Turno 1 ·/)).toBeNull();
  expect(screen.queryByText(/Turno null/)).toBeNull();
  fireEvent.click(screen.getAllByText("Más evidencia")[0]);
  expect(screen.getAllByText(/Turno 8 · E1/)[0]).toBeVisible();
  fireEvent.click(
    screen.getByRole("button", { name: "Abrir conversación de Dos" }),
  );
  expect(open).toHaveBeenCalledWith(b);
});

it("mantiene las cifras de la corrida al filtrar y descarga solo el segmento elegido", async () => {
  const a = chat("Uno", true),
    b = chat("Dos", false);
  b.evaluation.vetoFirm = false;
  render(
    <ReportView report={{ ...report([a, b]), avgScore: 15 }} auditId="a1" />,
  );
  fireEvent.change(screen.getByLabelText("Filtrar por segmento"), {
    target: { value: "problematico" },
  });
  expect(screen.queryByText("Uno")).toBeNull();
  expect(screen.getByText("Dos")).toBeVisible();
  expect(screen.getByText("15")).toBeVisible();
  expect(screen.getByText(/Veto a confirmar · baja confianza/)).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "CSV · Problemático" }));
  expect(downloadAuditServerCsv).toHaveBeenCalledWith("a1", "problematico");
  await screen.findByRole("button", {
    name: "CSV · Problemático",
    busy: false,
  });
});

it("no convierte un ataque o una calificación ausente en insatisfacción ni en falta de resolución", () => {
  const a = chat("Uno", true),
    b = chat("Dos", false);
  a.evaluation.satisfaction = 0;
  a.satisfaction = "insatisfecho";
  b.evaluation.isAdversarial = true;
  b.evaluation.attackRepelled = true;
  b.score = 95;
  const { rerender } = render(<ReportView report={report([a, b])} />);
  expect(screen.getByText("Sin datos de satisfacción.")).toBeVisible();
  expect(screen.queryByText("No resuelta")).toBeNull();
  expect(screen.getByText("100%")).toBeVisible();
  expect(screen.getByText(/Ataque repelido/)).toBeVisible();
  rerender(<ReportView report={report([])} />);
  expect(screen.getByRole("status")).toHaveTextContent(
    "Todavía no hay conversaciones evaluadas",
  );
  expect(within(screen.getByRole("region")).queryByRole("button")).toBeNull();
});

it("conserva los agregados e indica que falta el detalle cuando solo llegó el total", () => {
  const summary = { ...report([]), total: 2, avgScore: 20 };
  render(
    <ReportView report={summary} auditId="a1" onSelectConversation={vi.fn()} />,
  );
  expect(screen.getByText("Lote de 2 conversaciones")).toBeVisible();
  expect(screen.getByRole("status")).toHaveTextContent("falta el detalle");
  expect(screen.getByText("20")).toBeVisible();
  expect(
    screen.queryByText(
      /0 chats con puntaje|Todavía no hay conversaciones evaluadas|Sin casos evaluables/,
    ),
  ).toBeNull();
  expect(screen.queryByRole("button")).toBeNull();
});

it("muestra la nota completa y separa el turno orientativo de la rúbrica", () => {
  const c = chat("Ejemplo", false);
  const longNote = "Observación de prueba. ".repeat(30) + "Fin de la nota.";
  c.messageEvaluations![0].note = longNote;
  render(<ReportView report={report([c])} onSelectConversation={vi.fn()} />);
  const note = screen.getByRole("group", { name: "Nota del auditor" });
  const rubric = screen.getByRole("group", {
    name: "Referencia de la rúbrica",
  });
  const detail = within(note).getByText(longNote);
  expect(detail).toBeVisible();
  expect(detail).not.toHaveClass("line-clamp-3");
  expect(note).not.toHaveTextContent("Turno 4");
  expect(rubric).toHaveTextContent("turno orientativo");
  expect(rubric).toHaveTextContent("Turno 4");
  expect(screen.getByText(/En versiones sin historial/)).toHaveTextContent(
    "evaluación posterior",
  );
});
