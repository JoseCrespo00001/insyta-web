import { fireEvent, render, screen, within } from "@testing-library/react";
import { expect, it, vi } from "vitest";

import { makeConversationStub } from "@/lib/projects/empty";
import { downloadAuditServerCsv, triggerDownload } from "@/lib/projects/export";
import type { Audit, Conversation, Report } from "@/lib/projects/types";
import { ReportView } from "./report-view";
import { AuditoriasTab } from "./auditorias-tab";

const { detail } = vi.hoisted(() => ({ detail: vi.fn() }));
vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams("audit=a1"),
}));
vi.mock("@/lib/queries", () => ({ useAudit: detail }));
vi.mock("@/components/shared/conversation-workspace", () => ({
  ConversationWorkspace: ({
    initialMessageId,
    onBack,
  }: {
    initialMessageId?: string;
    onBack: () => void;
  }) => <button onClick={onBack}>Volver desde {initialMessageId}</button>,
}));

vi.mock("@/lib/projects/export", () => ({
  triggerDownload: vi.fn(),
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
          { id: "E1", score: 4, turn_id: 7, justificacion: "Tono" },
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

it("conserva la evidencia, las instrucciones y el parche de una sugerencia", () => {
  const auditReport = report([chat("Uno", false)]);
  auditReport.suggestions = [
    {
      title: "Verificar plazos",
      detail: "La respuesta omitió el plazo.",
      impact: "1 mensaje afectado",
      evidencia: "No se indicó la fecha de entrega.",
      como_verificar: "Revisar la fecha en el próximo chat.",
      parche_prompt: "Consultá los plazos vigentes antes de responder.",
    },
  ];
  render(<ReportView report={auditReport} />);
  expect(screen.getByText(/No se indicó la fecha/)).toBeVisible();
  expect(screen.getByText(/Revisar la fecha/)).toBeVisible();
  expect(screen.getByText(/Consultá los plazos/)).toBeVisible();
  expect(screen.getByRole("button", { name: "Copiar parche" })).toBeVisible();
});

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
  expect(screen.getAllByText(/A1 · Turno 5 \(orientativo\)/)).toHaveLength(2);
  expect(
    screen.getAllByRole("meter", { name: "Precisión de los datos" }),
  ).toHaveLength(2);
  expect(screen.getAllByText("No coincide con el manual")).toHaveLength(2);
  expect(screen.queryByText(/Turno 1 ·/)).toBeNull();
  expect(screen.queryByText(/Turno null/)).toBeNull();
  fireEvent.click(screen.getAllByText("Más evidencia")[0]);
  expect(screen.getAllByText(/E1 · Turno 8/)[0]).toBeVisible();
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
  expect(
    screen.getByRole("heading", { name: "Problemático · 1 de 2" }),
  ).toBeVisible();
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
  expect(note).not.toHaveTextContent("Turno 5");
  expect(rubric).toHaveTextContent("orientativo");
  expect(rubric).toHaveTextContent("Turno 5");
  expect(screen.getByText(/En versiones sin historial/)).toHaveTextContent(
    "evaluación posterior",
  );
});

it("filtra oportunidades con mensaje aunque haya frustración y no infiere compras de un segmento histórico", () => {
  const open = vi.fn();
  const a = chat("Interés", false),
    b = chat("Anterior", true),
    c = chat("Copia", false),
    d = chat("Ataque", true);
  for (const row of [a, c, d]) {
    row.evaluation.rubric!.evidence = {
      intent: "m1",
      frustration: "m3",
      tone: "m2",
    };
    row.evaluation.frustration = true;
  }
  a.evaluation.segment = "insatisfecho";
  a.evaluation.satisfaction = 0;
  a.satisfaction = null;
  b.evaluation.segment = "potencial_lead";
  c.isDuplicate = true;
  d.evaluation.isAdversarial = true;
  render(
    <ReportView
      report={report([a, b, c, d])}
      auditId="a1"
      onSelectConversation={open}
    />,
  );
  expect(screen.getByText(/Sin señal en 1 de 2/)).toBeVisible();
  const filters = within(
    screen.getByRole("group", { name: "Filtrar por señal" }),
  );
  fireEvent.click(filters.getByRole("button", { name: "Compra pendiente 1" }));
  expect(screen.queryByText("Anterior")).toBeNull();
  expect(screen.queryByText("Copia")).toBeNull();
  expect(screen.queryByText("Ataque")).toBeNull();
  expect(screen.queryByRole("button", { name: /CSV/ })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Compra pendiente" }));
  expect(open).toHaveBeenCalledWith(a, "m1");
  fireEvent.click(filters.getByRole("button", { name: "Frustración 1" }));
  fireEvent.click(screen.getByRole("button", { name: "Frustración" }));
  expect(open).toHaveBeenCalledWith(a, "m3");
  fireEvent.click(screen.getByRole("button", { name: "Quitar filtro" }));
  expect(screen.getByText("Anterior")).toBeVisible();
  expect(screen.getByRole("button", { name: "Descargar CSV" })).toBeEnabled();
});

it("explica el alcance del CSV al filtrar por señal y exporta el segmento elegido al quitarla", async () => {
  const download = vi.mocked(downloadAuditServerCsv);
  download.mockClear();
  render(
    <ReportView
      report={report([chat("Uno", true), chat("Dos", false)])}
      auditId="a1"
    />,
  );
  const filters = within(
    screen.getByRole("group", { name: "Filtrar por señal" }),
  );
  const conversations = within(
    screen.getByRole("region", { name: "Conversaciones auditadas" }),
  );
  const csvHelp =
    "El CSV se puede descargar para la auditoría completa o para un segmento.";

  fireEvent.click(filters.getByRole("button", { name: /^Sin resolver/ }));
  expect(conversations.queryByRole("button", { name: /CSV/ })).toBeNull();
  expect(conversations.getByText(csvHelp)).toBeVisible();

  fireEvent.click(conversations.getByRole("button", { name: "Quitar filtro" }));
  expect(conversations.queryByText(csvHelp)).toBeNull();
  expect(
    conversations.getByRole("button", { name: "Descargar CSV" }),
  ).toBeEnabled();

  fireEvent.change(conversations.getByLabelText("Filtrar por segmento"), {
    target: { value: "neutral" },
  });
  expect(download).not.toHaveBeenCalled();
  fireEvent.click(conversations.getByRole("button", { name: "CSV · Neutral" }));
  expect(download.mock.calls).toEqual([["a1", "neutral"]]);
  await conversations.findByRole("button", {
    name: "CSV · Neutral",
    busy: false,
  });
});

it("calcula resolución solo con casos respaldados y distingue evidencia ausente de cero oportunidades", () => {
  const a = chat("Primero", true),
    b = chat("Segundo", false);
  b.resolved = null;
  const { rerender } = render(
    <ReportView
      report={{
        ...report([a, b]),
        resolution: {
          legitimate: 2,
          assessed: 1,
          resolved: 1,
          pct: 100,
          correctlyRejected: 0,
        },
      }}
    />,
  );
  expect(screen.getByText("1 de 1 evaluables")).toBeVisible();
  expect(screen.getByText("Sin evidencia de resolución")).toBeVisible();
  expect(
    screen.getByRole("button", { name: "Compra pendiente —" }),
  ).toBeDisabled();
  a.evaluation.rubric!.evidence = {};
  rerender(<ReportView report={report([a])} />);
  expect(
    screen.getByRole("button", { name: "Compra pendiente 0" }),
  ).toBeDisabled();
});

it("vuelve del mensaje sin perder el filtro de compra, el contador ni el foco", () => {
  const one = chat("Uno", false);
  one.evaluation.rubric!.evidence = { intent: "m-compra" };
  const result = report([
    one,
    chat("Dos", false),
    chat("Tres", true),
    chat("Cuatro", true),
  ]);
  const audit: Audit = {
    id: "a1",
    name: "Control",
    status: "active",
    conversationCount: 4,
    evaluatedCount: 4,
    createdAt: "2026-01-01",
    emphasis: [],
    freeText: "",
    errorMessage: null,
    report: result,
  };
  detail.mockReturnValue({ data: audit });
  render(
    <AuditoriasTab
      audits={[audit]}
      projectId="p1"
      chats={[]}
      onNewAudit={vi.fn()}
    />,
  );
  fireEvent.click(screen.getByRole("button", { name: "Compra pendiente 1" }));
  const trigger = screen.getByRole("button", { name: "Compra pendiente" });
  fireEvent.click(trigger);
  expect(screen.queryByRole("button", { name: "Quitar filtro" })).toBeNull();
  fireEvent.click(
    screen.getByRole("button", { name: "Volver desde m-compra" }),
  );
  expect(
    screen.getByRole("heading", { name: "Compra pendiente · 1 de 4" }),
  ).toBeVisible();
  expect(
    screen.getByRole("button", { name: "Compra pendiente 1", pressed: true }),
  ).toBeVisible();
  expect(trigger).toHaveFocus();
  expect(screen.queryByText("Dos")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Quitar filtro" }));
  expect(
    screen.getByRole("heading", { name: "Hallazgos por conversación · 4" }),
  ).toBeVisible();
});

it("separa alertas de asignaciones y abre el veredicto más grave solo si tiene respaldo", () => {
  const one = chat("Uno", true);
  const two = chat("Dos", false);
  for (const item of [one, two]) {
    item.evaluation.hasVeto = false;
    item.evaluation.requiereRevisionHumana = false;
  }
  one.messageEvaluations!.push({
    ...one.messageEvaluations![0],
    severity: "critica",
    messageId: "m7",
  });
  two.messageEvaluations = [];
  const open = vi.fn();
  render(
    <ReportView report={report([one, two])} onSelectConversation={open} />,
  );
  expect(screen.getByText("Rúbrica del lote").parentElement).toHaveTextContent(
    "2 chats con alerta. Asignaciones en Kanban.",
  );
  expect(screen.queryByText(/0 para revisión humana/)).toBeNull();
  for (const question of [
    "¿Dónde falla el agente?",
    "¿Quién necesita atención?",
    "¿Qué se puede retomar?",
  ]) {
    expect(screen.getByRole("heading", { name: question })).toBeVisible();
  }
  fireEvent.click(
    screen.getByRole("button", { name: "Chats con observaciones 1" }),
  );
  expect(screen.queryByText("Dos")).toBeNull();
  fireEvent.click(
    screen.getByRole("button", { name: "Ver mensaje observado de Uno" }),
  );
  expect(open).toHaveBeenCalledWith(one, "m7");
});

it("numera desde uno y oculta posiciones fuera del chat sin perder la evaluación", () => {
  const a = chat("Inicio", false);
  a.evaluation.rubric!.dimensiones[1].turn_id = 0;
  a.evaluation.rubric!.dimensiones[0].turn_id = 8;
  render(<ReportView report={report([a])} onSelectConversation={vi.fn()} />);
  expect(screen.getByText(/A1 · Turno 1 /)).toBeVisible();
  expect(screen.queryByText(/Turno (0|9)/)).toBeNull();
  expect(
    screen.queryByRole("button", { name: /Ver mensaje observado/ }),
  ).toBeNull();
  const summary = screen.getByText("Más evidencia");
  expect(summary.parentElement).not.toHaveAttribute("open");
  fireEvent.click(summary);
  expect(
    screen.getByRole("meter", { name: "Tono del agente" }),
  ).toHaveAttribute("aria-valuenow", "4");
  expect(screen.queryByText(/Turno 9/)).toBeNull();
});

it("distingue insatisfacción, intención y casos para retomar con evidencia", () => {
  const rows = [
    "Compra",
    "Reclamo",
    "Resuelta",
    "Sin señal",
    "Duplicada",
    "Ataque",
  ].map((id, i) => {
    const c = chat(id, i === 2);
    c.evaluation.satisfaction = 2;
    c.evaluation.rubric!.evidence =
      i === 3
        ? {}
        : i === 0
          ? { intent: "m1", resolution: "m2" }
          : { resolution: "m2", satisfaction: "m3" };
    c.isDuplicate = i === 4;
    c.evaluation.isAdversarial = i === 5;
    return c;
  });
  render(<ReportView auditId="aud-prueba" report={report(rows)} />);
  fireEvent.click(
    screen.getByRole("button", { name: "Insatisfacción estimada 2" }),
  );
  expect(screen.queryByText("Sin señal")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Para retomar 2" }));
  expect(screen.getByText("Compra")).toBeVisible();
  expect(screen.getByText("Reclamo")).toBeVisible();
  expect(screen.queryByText("Resuelta")).toBeNull();
  expect(screen.getByRole("button", { name: /Descargar guía/ })).toBeEnabled();
});

it("ubica la discrepancia bancaria y descarga una guía completa sin exponer la cuenta", () => {
  const a = chat("uno", false),
    b = chat("dos", true),
    open = vi.fn();
  a.messageEvaluations = [
    {
      label: "error",
      severity: "critica",
      messageId: "pago-1",
      issueType: "contradiccion",
      issueSubtype: "cbu_no_autorizado",
      note: "Revisar destino",
    },
  ];
  b.messageEvaluations![0].messageId = "otro-2";
  const r = report([a, b]);
  r.suggestions = [
    {
      title: "Corregir cobros",
      detail: "Comparar el destino",
      impact: "",
      parche_prompt: "Verificar cuenta 1234567890123456789012",
      como_verificar: "Repetir con destino distinto",
    },
  ];
  render(
    <ReportView auditId="aud-prueba" report={r} onSelectConversation={open} />,
  );
  fireEvent.click(
    screen.getByRole("button", { name: "Procesos y cobros a revisar 1" }),
  );
  fireEvent.click(screen.getByRole("button", { name: "Ver mensaje de cobro" }));
  expect(open).toHaveBeenCalledWith(a, "pago-1");
  fireEvent.click(screen.getByRole("button", { name: /Descargar guía/ }));
  const [file, txt] = vi.mocked(triggerDownload).mock.calls.at(-1)!;
  expect(file).toBe("guia-aud-prueba.txt");
  for (const text of [
    "pago-1",
    "otro-2",
    "No coincide",
    "Repetir con destino distinto",
    "[cuenta omitida]",
    "Antes",
  ])
    expect(txt).toContain(text);
  expect(txt).not.toContain("1234567890123456789012");
});

it("una regla citada que sí se cumplió no es una infracción", () => {
  const c = chat("Correcta", true);
  c.evaluation.rubric!.evidence = { policy: "m2" };
  c.messageEvaluations = [
    {
      messageId: "m2",
      issueSubtype: null,
      issueType: null,
      note: null,
      label: "ok",
      severity: null,
    },
  ];
  render(<ReportView report={report([c])} auditId="ok" />);
  expect(
    screen.getByRole("button", { name: "Procesos y cobros a revisar 0" }),
  ).toBeDisabled();
  fireEvent.click(screen.getByRole("button", { name: /Descargar guía/ }));
  expect(vi.mocked(triggerDownload).mock.calls.at(-1)![1]).toContain(
    "1 chat evaluado sin duplicados",
  );
  expect(vi.mocked(triggerDownload).mock.calls.at(-1)![1]).toContain(
    "Reglas o cobros para revisar · 0",
  );
});

it("identifica las reglas locales en el reporte y la guía sin inferir satisfacción", () => {
  const result = report([chat("Control", true)]);
  render(<ReportView provider="reglas-local" report={result} auditId="a1" />);
  expect(
    screen.getByText(/Las reglas locales no infieren satisfacción/),
  ).toBeVisible();
  expect(screen.queryByText(/Inferida por IA/)).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: /Descargar guía/ }));
  expect(triggerDownload).toHaveBeenLastCalledWith(
    "guia-a1.txt",
    expect.stringContaining("Reglas locales · Sin IA"),
    "text/plain;charset=utf-8",
  );
});

it("agrupa por el resultado de mayor riesgo y permite contrastar un control correcto", () => {
  const correct = chat("Control", true);
  const ok = {
    ...correct.messageEvaluations![0],
    label: "ok",
    severity: null,
    issueType: null,
    messageId: "msg1",
    note: "Coincide con precios.json",
  };
  correct.messageEvaluations = [ok];
  const mixed = chat("Error", true);
  mixed.messageEvaluations!.push(ok);
  const unknown = chat("Sin regla", true);
  unknown.messageEvaluations = [];
  const open = vi.fn();
  render(
    <ReportView
      provider="reglas-local"
      report={report([correct, mixed, unknown])}
      onSelectConversation={open}
    />,
  );
  expect(screen.getByRole("button", { name: "Errores 1" })).toBeVisible();
  expect(
    screen.getByRole("button", { name: "Revisión manual 1" }),
  ).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Coincidencias 1" }));
  expect(screen.queryByText("Error")).toBeNull();
  expect(screen.getByText("Coincide con precios.json")).toBeVisible();
  fireEvent.click(
    screen.getByRole("button", { name: "Ver mensaje verificado de Control" }),
  );
  expect(open).toHaveBeenCalledWith(correct, "msg1");
});
