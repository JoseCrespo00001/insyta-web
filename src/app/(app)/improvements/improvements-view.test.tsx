import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { api, ApiError } from "@/lib/api";
import Dashboard from "../dashboard/page";
import { ImprovementsView } from "./improvements-view";

const projects = ["p1", "p2"].map((publicId) => ({
  publicId,
  name: "Ventas",
  score: null,
  conversations: 2,
  suggestionsOpen: 1,
  auditStatus: "idle",
  lastAuditAt: null,
}));
const improvements = ["Ingreso", "Devolución"].map((title, i) => ({
  id: "i" + (i + 1),
  title,
  detail: "Citar los plazos de la política vigente.",
  why: "Se omitió el plazo.",
  impact: "Menos reclamos",
  status: i ? "applied" : "pending",
  conversations: [{ id: "chat" + i, contactName: "Cliente " + i }],
}));
const { byProject, update, me, audits, detail, download } = vi.hoisted(() => ({
  byProject: vi.fn(),
  audits: vi.fn(),
  detail: vi.fn(),
  download: vi.fn(),
  update: vi.fn(),
  me: vi.fn(),
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({}),
  useSearchParams: () => new URLSearchParams(location.search),
}));
vi.mock("@/lib/projects/export", () => ({ triggerDownload: download }));
vi.mock("@/lib/queries", () => ({
  useAudits: audits,
  useAudit: detail,
  useMe: me,
  useDashboard: () => ({
    data: {
      overview: {
        conversationsEvaluated: 0,
        avgScore: null,
        auditsRun: 2,
        improvementsApplied: 0,
        suggestionsOpen: 2,
        satisfaction: {},
      },
      projectSummaries: projects,
      recentActivity: [],
    },
  }),
  useProjectImprovements: byProject,
  useUpdateImprovement: update,
}));
beforeEach(() => {
  audits.mockReturnValue({ data: [] });
  me.mockReturnValue({ data: { role: "owner" } });
  update.mockReturnValue({ mutate: vi.fn() });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.resetAllMocks();
  window.history.replaceState(null, "", "/");
});
const navigate = (url: string) => window.history.replaceState(null, "", url);
function follow(name: string | RegExp) {
  navigate(screen.getByRole("link", { name }).getAttribute("href")!);
}

it("abre las sugerencias del proyecto correcto desde Dashboard con nombres iguales", () => {
  const dash = render(<Dashboard />);
  expect(
    screen.getByRole("link", { name: "2 sugerencias pendientes" }),
  ).toHaveAttribute("href", "/improvements");
  follow(/1 sugerencia de Ventas · p2/);
  dash.unmount();
  byProject.mockReturnValue({ data: improvements });
  render(<ImprovementsView />);
  expect(screen.getByRole("combobox")).toHaveDisplayValue("Ventas · p2");
  expect(byProject).toHaveBeenCalledWith("p2");
  expect(screen.getAllByText("Se omitió el plazo.")[0]).toBeVisible();
  expect(screen.getByRole("link", { name: "Auditorías" })).toHaveAttribute(
    "href",
    "/projects/p2?tab=auditorias",
  );
  fireEvent.click(screen.getAllByText("1 conversación relacionada")[0]);
  expect(screen.getByRole("link", { name: "Cliente 0" })).toHaveAttribute(
    "href",
    "/projects/p2?tab=conversaciones&chat=chat0",
  );
});

it("muestra las pendientes por proyecto y consulta las mejoras solo al abrir uno", () => {
  navigate("/improvements");
  const view = render(<ImprovementsView />);
  expect(screen.getAllByRole("link", { name: /Revisar mejoras/ })).toHaveLength(
    2,
  );
  expect(byProject).not.toHaveBeenCalled();
  follow(/Ventas · p1/);
  view.unmount();
  byProject.mockReturnValue({ data: [improvements[1]] });
  render(<ImprovementsView />);
  expect(byProject).toHaveBeenCalledWith("p1");
  expect(screen.getByText("Aplicada")).toBeVisible();
  expect(
    screen.queryByRole("button", { name: "Marcar como aplicada" }),
  ).toBeNull();
});

it("permite marcar como aplicada solo con permiso y reintentar si falla el guardado", () => {
  navigate("/improvements?project=p1");
  byProject.mockReturnValue({ data: improvements });
  me.mockReturnValue({ data: { role: "viewer" } });
  const { rerender } = render(<ImprovementsView />);
  const button = () =>
    screen.queryByRole("button", { name: "Marcar como aplicada" });
  expect(button()).toBeNull();
  me.mockReturnValue({ data: { role: "editor" } });
  const mutate = vi.fn();
  update.mockReturnValue({ mutate });
  rerender(<ImprovementsView />);
  fireEvent.click(button()!);
  expect(mutate).toHaveBeenCalledWith({ id: "i1", status: "applied" });
  update.mockReturnValue({ mutate, isPending: true });
  rerender(<ImprovementsView />);
  expect(screen.getByRole("button", { name: "Guardando…" })).toBeDisabled();
  update.mockReturnValue({ mutate, isError: true });
  rerender(<ImprovementsView />);
  expect(screen.getByRole("alert")).toHaveTextContent("No se pudo actualizar");
  fireEvent.click(button()!);
  expect(mutate).toHaveBeenCalledTimes(2);
});

it("consulta por proyecto y actualiza solo esa mejora al guardar su estado", async () => {
  const hooks = await import("@/lib/queries/improvements");
  byProject.mockImplementation(hooks.useProjectImprovements);
  update.mockImplementation(hooks.useUpdateImprovement);
  const read = vi.spyOn(api, "get").mockResolvedValue(improvements);
  const write = vi
    .spyOn(api, "patch")
    .mockResolvedValue({ id: "i1", status: "applied" });
  const client = new QueryClient();
  client.setQueryData(["improvements", "p1"], improvements);
  client.setQueryData(["dashboard"], {});
  navigate("/improvements?project=p2");
  render(
    <QueryClientProvider client={client}>
      <ImprovementsView />
    </QueryClientProvider>,
  );
  fireEvent.click(
    await screen.findByRole("button", { name: "Marcar como aplicada" }),
  );
  expect(read).toHaveBeenCalledWith("/api/v1/projects/p2/improvements");
  await waitFor(() => expect(screen.getAllByText("Aplicada")).toHaveLength(2));
  expect(write).toHaveBeenCalledWith("/api/v1/improvements/i1", {
    status: "applied",
  });
  expect(client.getQueryData(["improvements", "p1"])).toEqual(improvements);
  expect(client.getQueryState(["dashboard"])?.isInvalidated).toBe(true);
});

it("distingue carga, fallo, vacío y búsqueda sin resultados y conserva el foco al limpiar", () => {
  navigate("/improvements?project=p1");
  const retry = vi.fn();
  byProject.mockReturnValueOnce({ isLoading: true });
  const { rerender } = render(<ImprovementsView />);
  expect(screen.getByRole("status")).toHaveTextContent("Cargando mejoras");
  byProject.mockReturnValueOnce({
    error: new ApiError(503, ""),
    refetch: retry,
  });
  rerender(<ImprovementsView />);
  fireEvent.click(screen.getByRole("button", { name: "Reintentar" }));
  expect(retry).toHaveBeenCalledOnce();
  byProject.mockReturnValueOnce({ data: [] });
  rerender(<ImprovementsView />);
  expect(screen.getByRole("link", { name: "Ver auditorías" })).toHaveAttribute(
    "href",
    "/projects/p1?tab=auditorias",
  );
  byProject.mockReturnValue({ data: [improvements[0]] });
  rerender(<ImprovementsView />);
  fireEvent.change(screen.getByLabelText("Buscar mejora"), {
    target: { value: "nada" },
  });
  fireEvent.click(
    screen.getByRole("button", { name: "Mostrar todas las mejoras" }),
  );
  expect(screen.getByLabelText("Buscar mejora")).toHaveFocus();
  expect(screen.getByText("Ingreso")).toBeVisible();
  expect(location.search).toBe("?project=p1");
  fireEvent.change(screen.getByRole("combobox"), { target: { value: "p2" } });
  expect(location.search).toBe("?project=p2");
});

it("actualiza la única región de estado cuando cambia el número de mejoras visibles", () => {
  navigate("/improvements?project=p2");
  byProject.mockReturnValue({ data: improvements });
  const { container, rerender } = render(<ImprovementsView />);
  const input = screen.getByRole("textbox", { name: "Buscar mejora" });
  const status = screen.getByRole("status");
  expect(status).toHaveAttribute("aria-atomic", "true");
  const observer = new MutationObserver(() => {});
  observer.observe(status, {
    childList: true,
    characterData: true,
    subtree: true,
  });

  function expectResults(text: string, names: string[]) {
    expect(screen.getByRole("status")).toBe(status);
    expect(
      Array.from(
        container.querySelectorAll(
          '[role~="status"], [role~="alert"], [role~="log"], [aria-live="polite"], [aria-live="assertive"]',
        ),
      ),
    ).toEqual([status]);
    expect(status.textContent).toBe(text);
    const titles = screen.queryAllByRole("heading", { level: 2 });
    expect(titles).toHaveLength(names.length);
    for (const name of names) {
      expect(
        screen.getByRole("heading", { name: new RegExp(name) }),
      ).toBeVisible();
    }
  }

  try {
    expectResults("2 mejoras", ["Ingreso", "Devolución"]);
    fireEvent.change(input, { target: { value: "devolucion" } });
    expectResults("1 mejora", ["Devolución"]);
    expect(observer.takeRecords()).toHaveLength(1);

    fireEvent.change(input, { target: { value: " DEVOLUCIÓN " } });
    expectResults("1 mejora", ["Devolución"]);
    expect(observer.takeRecords()).toHaveLength(0);
    rerender(<ImprovementsView />);
    expectResults("1 mejora", ["Devolución"]);
    expect(observer.takeRecords()).toHaveLength(0);

    fireEvent.change(input, { target: { value: "ingreso" } });
    expectResults("1 mejora", ["Ingreso"]);
    expect(observer.takeRecords()).toHaveLength(0);
    expect(new URLSearchParams(location.search).get("project")).toBe("p2");
    expect(new URLSearchParams(location.search).get("q")).toBe("ingreso");

    fireEvent.change(input, { target: { value: "nada" } });
    expectResults("0 mejoras", []);
    expect(screen.getByText("Sin mejoras para esta búsqueda.")).toBeVisible();
    expect(observer.takeRecords()).toHaveLength(1);

    fireEvent.click(screen.getByRole("button", { name: "Limpiar búsqueda" }));
    expectResults("2 mejoras", ["Ingreso", "Devolución"]);
    expect(observer.takeRecords()).toHaveLength(1);
    expect(input).toHaveValue("");
    expect(input).toHaveFocus();
    expect(
      screen.getByRole("combobox", { name: "Filtrar por proyecto" }),
    ).toHaveValue("p2");
    expect(location.search).toBe("?project=p2");
  } finally {
    observer.disconnect();
  }
});

it.each(["project=ajeno", "project=p1&project=p2"])(
  "no mezcla listas con un proyecto inexistente o ambiguo (%s)",
  (query) => {
    navigate("/improvements?" + query);
    render(<ImprovementsView />);
    expect(screen.getByRole("alert")).toHaveTextContent("no está disponible");
    expect(byProject).not.toHaveBeenCalled();
  },
);

it("mantiene la búsqueda al cambiar de proyecto y actualiza el enlace de auditorías", () => {
  navigate("/improvements?project=p1&q=ingreso");
  byProject.mockReturnValue({ data: improvements });
  const { rerender } = render(<ImprovementsView />);
  fireEvent.change(screen.getByRole("combobox"), { target: { value: "p2" } });
  rerender(<ImprovementsView />);
  expect(location.search).toBe("?project=p2&q=ingreso");
  expect(screen.getByLabelText("Buscar mejora")).toHaveValue("ingreso");
  expect(screen.getByRole("status")).toHaveTextContent("1 mejora");
  expect(screen.getByRole("link", { name: "Auditorías" })).toHaveAttribute(
    "href",
    "/projects/p2?tab=auditorias",
  );
});

const latest = {
  supportsImprovementValidation: true,
  id: "a1",
  name: "Reservas",
  createdAt: "2026-12-11T12:00:00Z",
  status: "active",
  provider: "deepseek",
  evaluatedCount: 1,
  conversationCount: 1,
  report: {
    conversations: [
      {
        id: "chat1",
        score: 33,
        evaluation: { evaluatedAt: "2026-12-11T12:01:00Z" },
        messageEvaluations: [
          {
            messageId: "msg_123",
            issueType: "error_politica",
            issueSubtype: "reserva_sin_datos",
            note: "Se confirmó la reserva sin preguntar el talle.",
            label: "error",
            severity: "alta",
          },
        ],
      },
    ],
    suggestions: [],
  },
};
function withAudits() {
  byProject.mockReturnValue({ data: [] });
  audits.mockReturnValue({
    data: [
      { ...latest, id: "fallida", status: "failed" },
      { ...latest, id: "corriendo", status: "running" },
      latest,
      {
        ...latest,
        id: "a2",
        createdAt: "2026-12-10T12:00:00Z",
        name: "Anterior",
      },
    ],
  });
  detail.mockImplementation((id) => ({ data: { ...latest, id } }));
}

it("ofrece la guía aun sin sugerencias guardadas y copia solo la instrucción", async () => {
  navigate("/improvements?project=p1");
  withAudits();
  const writeText = vi.fn().mockResolvedValue(undefined);
  vi.stubGlobal("navigator", { clipboard: { writeText } });
  render(<ImprovementsView />);
  expect(screen.getByLabelText("Auditoría de la guía")).toHaveValue("a1");
  expect(detail).toHaveBeenCalledWith("a1");
  expect(screen.getByRole("link", { name: "Ver informe" })).toHaveAttribute(
    "href",
    "/projects/p1?tab=auditorias&audit=a1",
  );
  expect(
    screen.getByRole("link", { name: /Ver conversación/ }),
  ).toHaveAttribute("href", "/projects/p1?tab=conversaciones&chat=chat1");
  expect(screen.getByText(/msg_123/)).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Copiar prompt" }));
  expect(await screen.findByText("Copiado")).toBeVisible();
  const prompt = writeText.mock.calls[0][0];
  expect(prompt).toMatch(/reserva/i);
  expect(prompt).not.toContain("msg_123");
  fireEvent.click(screen.getByRole("button", { name: "Descargar guía" }));
  expect(download).toHaveBeenCalledWith(
    "prompts-a1.txt",
    expect.stringContaining(prompt),
    "text/plain;charset=utf-8",
  );
  expect(
    screen.queryByRole("button", { name: "Marcar como aplicada" }),
  ).toBeNull();
});

it("ofrece selección manual si Safari bloquea el portapapeles", async () => {
  navigate("/improvements?project=p1");
  withAudits();
  vi.stubGlobal("navigator", {
    clipboard: { writeText: vi.fn().mockRejectedValue(new Error()) },
  });
  render(<ImprovementsView />);
  fireEvent.click(screen.getByRole("button", { name: "Copiar prompt" }));
  expect(await screen.findByRole("alert")).toHaveTextContent(/manualmente/);
  expect(window.getSelection()?.toString()).toMatch(/reserva/i);
  expect(screen.queryByText("Copiado")).toBeNull();
});

it.each([
  "audit=ajena",
  "audit=a1&audit=a1",
  "audit=corriendo",
  "audit=fallida",
])(
  "valida la auditoría contra el proyecto antes de pedir el detalle (%s)",
  (params) => {
    navigate("/improvements?project=p1&" + params);
    withAudits();
    render(<ImprovementsView />);
    expect(screen.getByRole("alert")).toHaveTextContent(/auditoría/i);
    expect(detail).not.toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: "Descargar guía" })).toBeNull();
  },
);

it("preserva la selección y su búsqueda, limpia la auditoría al cambiar de proyecto", () => {
  navigate("/improvements?project=p1&q=ingreso");
  withAudits();
  byProject.mockReturnValue({ data: improvements });
  const { rerender } = render(<ImprovementsView />);
  fireEvent.change(screen.getByLabelText("Auditoría de la guía"), {
    target: { value: "a2" },
  });
  rerender(<ImprovementsView />);
  expect(location.search).toBe("?project=p1&q=ingreso&audit=a2");
  expect(detail).toHaveBeenLastCalledWith("a2");
  fireEvent.change(screen.getByLabelText("Buscar mejora"), {
    target: { value: "nada" },
  });
  expect(location.search).toBe("?project=p1&q=nada&audit=a2");
  fireEvent.change(screen.getByLabelText("Filtrar por proyecto"), {
    target: { value: "p2" },
  });
  expect(location.search).toBe("?project=p2&q=nada");
});

it("no muestra un documento ajeno, incompleto o sin instrucciones", () => {
  navigate("/improvements?project=p1&audit=a1");
  withAudits();
  detail.mockReturnValueOnce({ isLoading: true });
  const { rerender } = render(<ImprovementsView />);
  expect(screen.getByRole("status")).toHaveTextContent("Preparando la guía");
  for (const data of [
    { ...latest, id: "ajena" },
    { ...latest, status: "running" },
  ]) {
    detail.mockReturnValueOnce({ data });
    rerender(<ImprovementsView />);
    expect(screen.getByRole("alert")).toHaveTextContent("no está disponible");
    expect(screen.queryByRole("button", { name: "Copiar prompt" })).toBeNull();
  }
  const retry = vi.fn();
  detail.mockReturnValueOnce({ error: new ApiError(503, ""), refetch: retry });
  rerender(<ImprovementsView />);
  fireEvent.click(screen.getByRole("button", { name: "Reintentar" }));
  expect(retry).toHaveBeenCalledOnce();
  detail.mockReturnValueOnce({
    data: { ...latest, report: { suggestions: [], conversations: [] } },
  });
  rerender(<ImprovementsView />);
  expect(screen.getByText(/no tiene suficiente evidencia/)).toBeVisible();
  expect(screen.queryByRole("button", { name: "Descargar guía" })).toBeNull();
});

it("desmonta el ensayo al cambiar de auditoría", () => {
  navigate("/improvements?project=p1&audit=a1");
  withAudits();
  const { rerender } = render(<ImprovementsView />);
  fireEvent.click(screen.getByText("Comparar antes y después"));
  fireEvent.change(screen.getByLabelText("Antes"), {
    target: { value: "Prueba anterior" },
  });
  fireEvent.change(screen.getByLabelText("Auditoría de la guía"), {
    target: { value: "a2" },
  });
  rerender(<ImprovementsView />);
  expect(screen.getByLabelText("Antes")).toHaveValue("");
});

it("mantiene el ensayo en curso si termina otra auditoría durante el sondeo", () => {
  navigate("/improvements?project=p1");
  withAudits();
  const { rerender } = render(<ImprovementsView />);
  fireEvent.click(screen.getByText("Comparar antes y después"));
  fireEvent.change(screen.getByLabelText("Antes"), {
    target: { value: "Respuesta original" },
  });
  audits.mockReturnValue({ data: [{ ...latest, id: "terminada" }, latest] });
  rerender(<ImprovementsView />);
  expect(screen.getByLabelText("Auditoría de la guía")).toHaveValue("a1");
  expect(screen.getByLabelText("Antes")).toHaveValue("Respuesta original");
});

const simulated = {
  auditId: "a1",
  conversationId: "chat1",
  messageId: "msg_123",
  customer: "¿Podés reservarlo?",
  original: "Ya quedó reservado.",
  proposed: "¿Qué talle necesitás?",
  sourceNames: ["proceso.json"],
  model: "deepseek-chat",
};
const simulateButton = () =>
  screen.queryByRole("button", { name: "Simular con DeepSeek" });

it("simula solo por acción explícita, conserva el original y separa la edición de la prueba manual", async () => {
  navigate("/improvements?project=p1");
  withAudits();
  const post = vi.spyOn(api, "post").mockResolvedValue(simulated);
  const mutate = vi.fn();
  update.mockReturnValue({ mutate });
  render(<ImprovementsView />);
  expect(post).not.toHaveBeenCalled();
  expect(simulateButton()).toBeEnabled();
  fireEvent.click(simulateButton()!);
  expect(screen.getByRole("button", { name: /Generando/ })).toBeDisabled();
  expect(await screen.findByText(simulated.proposed)).toBeVisible();
  expect(screen.getByText(simulated.customer)).toBeVisible();
  expect(screen.getByText(simulated.original)).toBeVisible();
  expect(post).toHaveBeenCalledWith("/api/v1/projects/p1/audits/a1/simulate", {
    conversationId: "chat1",
    messageId: "msg_123",
    instruction: expect.stringContaining("reserva"),
  });
  fireEvent.click(screen.getByRole("button", { name: "Editar" }));
  fireEvent.change(screen.getByLabelText("Editar propuesta"), {
    target: { value: "¿Me indicás el talle?" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Guardar edición" }));
  fireEvent.click(screen.getByRole("button", { name: "Me sirve" }));
  fireEvent.click(screen.getByRole("button", { name: "Descargar simulación" }));
  const doc = download.mock.calls[0][1];
  for (const item of [
    simulated.model,
    simulated.original,
    simulated.proposed,
    "proceso.json",
    "¿Me indicás el talle?",
    "Me sirve",
  ])
    expect(doc).toContain(item);
  expect(mutate).not.toHaveBeenCalled();
  expect(post).toHaveBeenCalledOnce();
  expect(screen.getByLabelText("Después")).toHaveValue("");
  post.mockRejectedValueOnce(new ApiError(504, "interno"));
  fireEvent.click(screen.getByRole("button", { name: "Otra versión" }));
  expect(await screen.findByRole("alert")).toHaveTextContent(/demoró/);
  expect(screen.getByText("¿Me indicás el talle?")).toBeVisible();
  expect(post).toHaveBeenCalledTimes(2);
});

it("reserva la simulación a quien puede auditar y a mensajes identificados", () => {
  navigate("/improvements?project=p1");
  withAudits();
  me.mockReturnValue({ data: { role: "reader" } });
  const { rerender } = render(<ImprovementsView />);
  expect(simulateButton()).toBeNull();
  expect(validateButton()).toBeNull();
  me.mockReturnValue({ data: { role: "owner" } });
  const report = structuredClone(latest.report);
  report.conversations[0].messageEvaluations[0].messageId = "";
  detail.mockReturnValue({ data: { ...latest, report } });
  rerender(<ImprovementsView />);
  expect(simulateButton()).toBeNull();
  expect(validateButton()).toBeNull();
  expect(screen.getByText("Comparar antes y después")).toBeVisible();
});

it("descarta respuestas de otro mensaje y nunca vuelve a consultar al alternar evidencias", async () => {
  navigate("/improvements?project=p1");
  withAudits();
  const report = structuredClone(latest.report);
  const turns = report.conversations[0].messageEvaluations;
  turns.push({ ...turns[0], messageId: "msg_456" });
  detail.mockReturnValue({ data: { ...latest, report } });
  const post = vi.spyOn(api, "post").mockResolvedValue(simulated);
  render(<ImprovementsView />);
  fireEvent.click(simulateButton()!);
  expect(await screen.findByText(simulated.original)).toBeVisible();
  const selector = screen.getByLabelText("Mensaje a simular");
  fireEvent.change(selector, { target: { value: "msg_456" } });
  expect(screen.queryByText(simulated.original)).toBeNull();
  expect(post).toHaveBeenCalledOnce();
  fireEvent.click(simulateButton()!);
  expect(await screen.findByRole("alert")).toBeVisible();
  expect(screen.queryByText(simulated.proposed)).toBeNull();
  expect(post.mock.calls[1][1]).toMatchObject({ messageId: "msg_456" });
});

it("permite configurar la clave faltante y requiere un nuevo clic al regresar", async () => {
  navigate("/improvements?project=p1");
  withAudits();
  const post = vi
    .spyOn(api, "post")
    .mockRejectedValueOnce(new ApiError(402, "sin clave"))
    .mockResolvedValue(simulated);
  const { rerender } = render(<ImprovementsView />);
  fireEvent.click(simulateButton()!);
  const link = await screen.findByRole("link", { name: /Proveedores de IA/ });
  expect(link).toHaveAttribute("href", "/perfil?section=extensiones");
  expect(link).toHaveAttribute("target", "_blank");
  rerender(<ImprovementsView />);
  expect(post).toHaveBeenCalledOnce();
  fireEvent.click(simulateButton()!);
  expect(await screen.findByText(simulated.proposed)).toBeVisible();
  expect(screen.queryByRole("alert")).toBeNull();
  expect(post).toHaveBeenCalledTimes(2);
});

const validateButton = () =>
  screen.queryByRole("button", { name: "Validar mejora con DeepSeek" });
const pass = {
  verdict: "cumple",
  reason: "Pide el dato.",
  source: "proceso.json",
  quote: "Solicitar talle.",
};
const fail = { ...pass, verdict: "falla", reason: "Confirmó sin talle." };
const unknown = {
  verdict: "sin_evidencia",
  reason: "Falta política aplicable.",
  source: null,
  quote: null,
};
function validated(body: unknown, overrides = {}) {
  return {
    ...simulated,
    ...(body as object),
    sourceVersion: "a".repeat(64),
    before: fail,
    after: pass,
    ...overrides,
  };
}

function showValidation(count = 1) {
  navigate("/improvements?project=p1");
  withAudits();
  const report = structuredClone(latest.report);
  const turns = report.conversations[0].messageEvaluations;
  turns.push({ ...turns[0] });
  for (let i = 1; i < count; i++)
    turns.push({ ...turns[0], messageId: "turn" + i });
  detail.mockReturnValue({ data: { ...latest, report } });
  const view = render(<ImprovementsView />);
  fireEvent.click(validateButton()!);
  const select = screen.getByLabelText("Turnos a validar");
  expect(select).toHaveValue("1");
  fireEvent.change(select, { target: { value: String(Math.min(count, 5)) } });
  return {
    ...view,
    select,
    start: screen.getByRole("button", { name: "Iniciar validación" }),
  };
}

it("valida hasta cinco turnos únicos con confirmación y exporta la comparación simulada", async () => {
  const outcomes = [
    {},
    { before: pass, after: fail },
    { before: unknown },
    { before: pass },
    { after: fail },
  ];
  const post = vi
    .spyOn(api, "post")
    .mockImplementation(async (_, body) => validated(body, outcomes.shift()));
  const { start, select } = showValidation(7);
  expect(select.querySelectorAll("option")).toHaveLength(5);
  expect(screen.getByText(/10 consultas/)).toBeVisible();
  expect(post).not.toHaveBeenCalled();
  fireEvent.click(start);
  fireEvent.click(
    await screen.findByRole("button", { name: "Descargar informe" }),
  );
  expect(
    screen.getByRole("button", { name: "Iniciar validación" }),
  ).toHaveAccessibleDescription(
    /primer turno.*nuevos cargos.*reemplaza este informe/,
  );
  expect(post).toHaveBeenCalledTimes(5);
  expect(post.mock.calls[0]).toEqual([
    "/api/v1/projects/p1/audits/a1/validate-improvement",
    {
      conversationId: "chat1",
      messageId: "msg_123",
      instruction: expect.stringContaining("reserva"),
      criterion: expect.stringContaining("incompletos"),
    },
  ]);
  expect(post.mock.calls[1][1]).toMatchObject({ messageId: "turn1" });
  const doc = download.mock.calls[0][1];
  for (const text of [
    "Mejora",
    "Retroceso",
    "Sin evidencia",
    "Sin cambio",
    "2 de 4",
    "50%",
    "p1",
    "a1",
    "chat1",
    "msg_123",
    "turn4",
    "proceso.json",
    "Solicitar talle.",
    simulated.original,
    simulated.proposed,
    "a".repeat(64),
    "incompletos",
    "reserva",
  ])
    expect(doc).toContain(text);
  expect(doc).not.toContain("turn5");
});

it("detiene la secuencia después del turno en vuelo y conserva los resultados", async () => {
  const post = vi
    .spyOn(api, "post")
    .mockImplementation(async (_, body) =>
      validated(body, { before: unknown }),
    );
  const { start } = showValidation(3);
  fireEvent.click(start);
  expect(post).toHaveBeenCalledOnce();
  expect(screen.getByRole("progressbar")).toBeVisible();
  fireEvent.click(
    screen.getByRole("button", { name: "Detener después de este turno" }),
  );
  expect(await screen.findByText(/Validación detenida · 1 de 3/)).toBeVisible();
  expect(
    screen.getByRole("button", { name: "Iniciar validación" }),
  ).toHaveAccessibleDescription(
    /primer turno.*nuevos cargos.*reemplaza este informe/,
  );
  expect(screen.getByText(/Original · Sin pares comparables/)).toBeVisible();
  expect(
    screen.getByRole("button", { name: "Descargar informe" }),
  ).toBeVisible();
  expect(post).toHaveBeenCalledOnce();
});

it("corta los siguientes cargos al salir de la guía", async () => {
  const post = vi
    .spyOn(api, "post")
    .mockImplementation(async (_, body) => validated(body));
  const { start, unmount } = showValidation(3);
  fireEvent.click(start);
  unmount();
  await vi.waitFor(() => expect(post).toHaveBeenCalledOnce());
  await Promise.resolve();
  expect(post).toHaveBeenCalledOnce();
});

it("descarta una versión diferente y no consume más turnos", async () => {
  const post = vi
    .spyOn(api, "post")
    .mockImplementationOnce(async (_, body) => validated(body))
    .mockImplementation(async (_, body) =>
      validated(body, {
        sourceVersion: "1".repeat(64),
        proposed: "Otra política",
      }),
    );
  fireEvent.click(showValidation(3).start);
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "versión de las fuentes",
  );
  expect(screen.getByText(/Error · 1/)).toBeVisible();
  expect(screen.queryByText("Otra política")).toBeNull();
  expect(post).toHaveBeenCalledTimes(2);
  fireEvent.click(screen.getByRole("button", { name: "Descargar informe" }));
  const doc = download.mock.calls[0][1];
  expect(doc).toContain("turn1");
  expect(doc).not.toContain("Otra política");
});

it.each([
  { criterion: "Otro criterio" },
  { messageId: "otro" },
  { sourceVersion: "" },
  { before: { ...pass, source: "desconocida" } },
  { after: { ...fail, quote: null } },
  {
    sourceNames: ["proceso.json (parcial)"],
    before: { ...fail, source: "proceso.json (parcial)" },
    after: unknown,
  },
  { after: { ...unknown, source: "proceso.json" } },
  { after: { ...pass, verdict: "desconocido" } },
])(
  "rechaza pares sin trazabilidad %# y evita reintentos",
  async (overrides) => {
    const post = vi
      .spyOn(api, "post")
      .mockImplementation(async (_, body) => validated(body, overrides));
    fireEvent.click(showValidation(3).start);
    expect(await screen.findByRole("alert")).toBeVisible();
    expect(screen.queryByText(simulated.proposed)).toBeNull();
    expect(post).toHaveBeenCalledOnce();
  },
);

it("muestra el error sin divulgar datos del proveedor ni reintentar", async () => {
  const post = vi
    .spyOn(api, "post")
    .mockRejectedValue(new ApiError(504, "secreto"));
  fireEvent.click(showValidation(3).start);
  expect(await screen.findByRole("alert")).toHaveTextContent("demoró");
  expect(screen.queryByText(/secreto/)).toBeNull();
  expect(post).toHaveBeenCalledOnce();
});

it("mantiene solo la simulación manual con una API anterior", () => {
  navigate("/improvements?project=p1");
  withAudits();
  detail.mockReturnValue({
    data: { ...latest, supportsImprovementValidation: undefined },
  });
  render(<ImprovementsView />);
  expect(validateButton()).toBeNull();
  expect(simulateButton()).toBeVisible();
});

it("limpia la validación automática al cambiar de auditoría", async () => {
  navigate("/improvements?project=p1&audit=a1");
  withAudits();
  const post = vi
    .spyOn(api, "post")
    .mockImplementation(async (_, body) => validated(body));
  const { rerender } = render(<ImprovementsView />);
  fireEvent.click(validateButton()!);
  fireEvent.click(screen.getByRole("button", { name: "Iniciar validación" }));
  expect(await screen.findByText(simulated.original)).toBeVisible();
  navigate("/improvements?project=p1&audit=a2");
  rerender(<ImprovementsView />);
  expect(validateButton()).toHaveAttribute("aria-expanded", "false");
  expect(screen.queryByText(simulated.original)).toBeNull();
  fireEvent.click(validateButton()!);
  expect(
    screen.queryByRole("button", { name: "Descargar informe" }),
  ).toBeNull();
  expect(post).toHaveBeenCalledOnce();
});
