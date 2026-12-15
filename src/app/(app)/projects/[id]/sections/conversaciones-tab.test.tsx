import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/api";
import { makeConversationStub } from "@/lib/projects/empty";
import ProjectDetailPage from "../page";
import { ProjectDetailView } from "../project-detail-view";
import { ConversacionesTab } from "./conversaciones-tab";

const me = vi.hoisted(() => vi.fn());
const { run, dataset, reviewers, audits, detail } = vi.hoisted(() => ({
  run: vi.fn(),
  reviewers: vi.fn(),
  audits: vi.fn(),
  detail: vi.fn(),
  dataset: {
    items: Array.from({ length: 35 }, (_, i) => ({
      public_id: `c${i}`,
      external_id: `id${i}`,
      contact_name: `Persona ${i}`,
      upload_group_id: "lote",
      message_count: 2,
      preview: i === 0 || i === 8 ? "Reembolso pendiente" : "Envío",
    })),
  },
}));
vi.mock("@/utils/supabase/client", () => ({
  createClient: () => ({
    auth: { getSession: async () => ({ data: { session: null } }) },
  }),
}));
vi.mock("next/navigation", async () => {
  const { useSyncExternalStore } = await import("react");
  function subscribe(listener: () => void) {
    window.addEventListener("popstate", listener);
    return () => window.removeEventListener("popstate", listener);
  }
  return {
    useRouter: () => ({}),
    useSearchParams: () =>
      new URLSearchParams(
        useSyncExternalStore(subscribe, () => window.location.search),
      ),
  };
});
vi.mock("@/lib/queries/reviews", async (load) => ({
  ...(await load<typeof import("@/lib/queries/reviews")>()),
  useProjectReviewers: reviewers,
}));
vi.mock("@/lib/queries", () => ({
  useConversations: () => ({ data: dataset }),
  useMe: me,
  useConversation: (id: string) => ({
    data: {
      public_id: id,
      evaluation: null,
      messages: [
        {
          public_id: id + "-pregunta",
          role: "user",
          timestamp: "2026-01-01T10:00:00Z",
          content: "Consulta del chat " + id,
        },
        {
          public_id: id + "-respuesta",
          role: "assistant",
          timestamp: "2026-01-01T10:01:00Z",
          content: "Respuesta del chat " + id,
          label: "error",
          issue_type: "error_politica",
          severity: id === "c0" ? "alta" : "critica",
          note:
            id === "c0"
              ? "Confirmó sin pedir talle. [Fuente: proceso.json]"
              : "Revisar [Fuente: política interna] antes de confirmar.",
        },
      ],
    },
  }),
  useProjects: () => ({ data: [{ publicId: "p", name: "Prueba" }] }),
  useAudits: audits,
  useAudit: detail,
  useCreateAudit: () => ({ mutate: run }),
  useSupervisors: () => ({}),
  useLlmKeys: () => ({ data: [{ provider: "deepseek", configured: true }] }),
  useUploads: () => ({
    data: [
      {
        id: "lote",
        filename: "instagram-inbox.csv",
        status: "completed",
        loadedAt: "2026-01-01",
      },
    ],
  }),
  useDeleteConversation: () => ({}),
  useDeleteUpload: () => ({}),
  useUploadCsv: () => ({}),
  useUploadStatus: () => ({}),
}));

// Next actualiza useSearchParams cuando se navega con el historial nativo.
beforeEach(() => {
  me.mockReturnValue({
    data: { userId: "bruno", orgId: "norte", role: "owner" },
  });
  audits.mockReturnValue({ data: [] });
  detail.mockClear().mockReturnValue({});
  reviewers.mockReturnValue({
    data: {
      currentUserId: "admin",
      canDistribute: true,
      members: [
        { id: "b", name: "Bruno" },
        { id: "c", name: "Carla" },
      ],
    },
  });
  for (const method of ["pushState", "replaceState"] as const) {
    const original = window.history[method].bind(window.history);
    vi.spyOn(window.history, method).mockImplementation(
      (data: unknown, unused: string, url?: string | URL | null) => {
        original(data, unused, url);
        window.dispatchEvent(new PopStateEvent("popstate"));
      },
    );
  }
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  localStorage.clear();
  sessionStorage.clear();
  run.mockClear();
  window.history.replaceState(null, "", "/");
});

async function openProject(tab?: string) {
  window.history.replaceState(
    null,
    "",
    "/projects/p" + (tab ? "?tab=" + tab : ""),
  );
  const page = await ProjectDetailPage({
    params: Promise.resolve({ id: "p" }),
  });
  const client = new QueryClient();
  return render(
    <QueryClientProvider client={client}>{page}</QueryClientProvider>,
  );
}

it.each([
  [undefined, "Conversaciones"],
  ["resumen", "Resumen"],
  ["inexistente", "Conversaciones"],
])("con tab=%s abre %s en el proyecto", async (tab, expected) => {
  await openProject(tab);
  expect(screen.getByRole("tab", { name: expected })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  expect(screen.getByRole("tabpanel", { name: expected })).toBeVisible();
});

it("normaliza un enlace retirado y conserva el resto de la consulta", async () => {
  await openProject("flujos&q=envios");
  expect(location.search).toBe("?tab=conversaciones&q=envios");
  expect(
    screen.getByRole("tabpanel", { name: "Conversaciones" }),
  ).toBeVisible();
  expect(screen.getAllByRole("tab")).toHaveLength(4);
});

const button = (name: string | RegExp) => screen.getByRole("button", { name });
const openFirst = () =>
  fireEvent.click(button(/^Abrir conversación de Persona 0\b/));

const mark = (i: number) =>
  screen.getByRole("checkbox", { name: "Seleccionar Persona " + i });

it("restaura las fijaciones y la selección tras recargar el chat sin guardar datos del contacto", async () => {
  const first = await openProject("conversaciones");
  fireEvent.click(mark(8));
  fireEvent.change(screen.getByLabelText(/Buscar por contacto/), {
    target: { value: "Reembolso" },
  });
  openFirst();
  fireEvent.click(button("Fijar"));
  expect(location.search).toBe("?tab=conversaciones&chat=c0");
  expect(Object.values(localStorage)).toEqual([JSON.stringify(["c0"])]);
  expect(Object.values(sessionStorage)).toEqual([JSON.stringify(["c8"])]);
  first.unmount();
  const second = await openProject("conversaciones&chat=c0");
  expect(button("Desfijar")).toBeVisible();
  fireEvent.click(button("Volver a conversaciones"));
  expect(button("Desfijar Persona 0")).toHaveAttribute("aria-pressed", "true");
  expect(screen.getByLabelText(/Buscar por contacto/)).toHaveValue("");
  expect(mark(8)).toBeChecked();
  expect(button("Auditar (1)")).toBeEnabled();
  second.unmount();
  sessionStorage.clear();
  await openProject();
  expect(mark(8)).not.toBeChecked();
  fireEvent.click(button("Desfijar Persona 0"));
  expect(localStorage.length).toBe(0);
  expect(run).not.toHaveBeenCalled();
});

it("combina las fijaciones de dos pestañas abiertas sin recuperar las que quitó la otra", async () => {
  const first = await openProject();
  const second = await openProject();
  const toggle = (tab: typeof first, name: string) =>
    fireEvent.click(within(tab.container).getByRole("button", { name }));
  toggle(first, "Fijar Persona 0");
  toggle(second, "Fijar Persona 8");
  first.unmount();
  second.unmount();
  const reloaded = await openProject();
  expect(button("Desfijar Persona 0")).toBeVisible();
  expect(button("Desfijar Persona 8")).toBeVisible();
  const other = await openProject();
  toggle(reloaded, "Desfijar Persona 0");
  toggle(other, "Fijar Persona 4");
  reloaded.unmount();
  other.unmount();
  await openProject();
  expect(button("Fijar Persona 0")).toBeVisible();
  expect(button("Desfijar Persona 8")).toBeVisible();
  expect(button("Desfijar Persona 4")).toBeVisible();
});

it("descarta IDs ausentes, tolera datos corruptos y limpia la selección visible", async () => {
  const first = await openProject();
  fireEvent.click(mark(0));
  fireEvent.click(button("Fijar Persona 0"));
  first.unmount();
  localStorage.setItem(localStorage.key(0)!, "{");
  sessionStorage.setItem(
    sessionStorage.key(0)!,
    JSON.stringify(["c8", "ajena", 42]),
  );
  await openProject();
  expect(button("Fijar Persona 0")).toBeVisible();
  expect(mark(8)).toBeChecked();
  expect(Object.values(sessionStorage)).toEqual([JSON.stringify(["c8"])]);
  fireEvent.click(button("Seleccionar visibles"));
  expect(button("Auditar (30)")).toBeEnabled();
  fireEvent.click(button("Quitar selección visible"));
  expect(sessionStorage.length).toBe(0);
  expect(run).not.toHaveBeenCalled();
});

it("aísla las marcas al cambiar de cuenta, organización, proyecto o permisos", () => {
  const client = new QueryClient();
  const project = (id = "p") => (
    <QueryClientProvider client={client}>
      <ProjectDetailView projectId={id} />
    </QueryClientProvider>
  );
  const { rerender } = render(project());
  fireEvent.click(mark(8));
  fireEvent.click(button("Fijar Persona 8"));
  rerender(project("otro"));
  expect(mark(8)).not.toBeChecked();
  expect(button("Fijar Persona 8")).toBeVisible();
  for (const [userId, orgId] of [
    ["bruno", "sur"],
    ["ana", "norte"],
  ]) {
    me.mockReturnValue({ data: { userId, orgId, role: "owner" } });
    rerender(project());
    expect(mark(8)).not.toBeChecked();
    expect(button("Fijar Persona 8")).toBeVisible();
  }
  me.mockReturnValue({
    data: { userId: "bruno", orgId: "norte", role: "reader" },
  });
  rerender(project());
  expect(button("Desfijar Persona 8")).toBeVisible();
  expect(screen.queryByRole("checkbox")).toBeNull();
  expect(screen.queryByRole("button", { name: /^Auditar/ })).toBeNull();
  me.mockReturnValue({
    data: { userId: "bruno", orgId: "norte", role: "owner" },
  });
  rerender(project());
  expect(mark(8)).toBeChecked();
  fireEvent.click(button("Auditar (1)"));
  me.mockReturnValue({
    data: { userId: "ana", orgId: "norte", role: "owner" },
  });
  rerender(project());
  expect(screen.queryByText("Nueva auditoría")).toBeNull();
  expect(mark(8)).not.toBeChecked();
  expect(run).not.toHaveBeenCalled();
});

it("permite seleccionar y fijar en memoria si el navegador bloquea ambos almacenamientos", async () => {
  for (const name of ["localStorage", "sessionStorage"] as const) {
    vi.spyOn(window, name, "get").mockImplementation(() => {
      throw new DOMException("Bloqueado", "SecurityError");
    });
  }
  await openProject();
  fireEvent.click(mark(0));
  fireEvent.click(button("Fijar Persona 0"));
  expect(mark(0)).toBeChecked();
  expect(button("Desfijar Persona 0")).toBeVisible();
  expect(button("Auditar (1)")).toBeEnabled();
});

it("separa el hallazgo, la gravedad y la fuente del mensaje sin alterar la nota", async () => {
  await openProject("conversaciones");
  openFirst();
  const response = button(/Respuesta del chat c0/);
  fireEvent.click(response);
  const panel = screen.getByRole("group", { name: "Análisis del mensaje" });
  expect(response).toHaveAttribute("aria-controls", panel.id);
  expect(screen.getByText("Error de política")).toBeVisible();
  expect(screen.getByText("Severidad alta")).toBeVisible();
  expect(screen.getByText("Confirmó sin pedir talle.")).toBeVisible();
  expect(screen.getByText("proceso.json")).toBeVisible();
  fireEvent.click(response);
  expect(panel).not.toBeInTheDocument();
  fireEvent.click(button("Conversación siguiente"));
  fireEvent.click(button(/Respuesta del chat c1/));
  expect(screen.getByText("Severidad crítica")).toBeVisible();
  expect(
    screen.getByText("Revisar [Fuente: política interna] antes de confirmar."),
  ).toBeVisible();
  expect(screen.queryByText("proceso.json")).not.toBeInTheDocument();
});

it("recorre los chats filtrados en orden y conserva búsqueda y selección al volver", async () => {
  await openProject("conversaciones");
  fireEvent.click(
    screen.getByRole("checkbox", { name: "Seleccionar Persona 8" }),
  );
  fireEvent.change(screen.getByLabelText(/Buscar por contacto/), {
    target: { value: "Reembolso" },
  });
  openFirst();
  const messages = () => screen.getByRole("list", { name: "Mensajes" });
  expect(messages()).toHaveTextContent("Consulta del chat c0");
  expect(messages()).toHaveTextContent("Respuesta del chat c0");
  fireEvent.click(button("Conversación siguiente"));
  expect(messages()).toHaveTextContent("Respuesta del chat c8");
  expect(messages()).not.toHaveTextContent("Respuesta del chat c0");
  fireEvent.click(button("Conversación anterior"));
  expect(messages()).toHaveTextContent("Consulta del chat c0");
  fireEvent.click(button("Volver a conversaciones"));
  expect(await screen.findByLabelText(/Buscar por contacto/)).toHaveValue(
    "Reembolso",
  );
  expect(
    screen.getAllByRole("button", { name: /^Abrir conversación de / }),
  ).toHaveLength(2);
  expect(
    screen.getByRole("checkbox", { name: "Seleccionar Persona 8" }),
  ).toBeChecked();
  expect(button("Auditar (1)")).toBeEnabled();
});

it("Auditar desde el detalle prepara únicamente el chat abierto sin enviarlo", async () => {
  await openProject("conversaciones");
  fireEvent.click(
    screen.getByRole("checkbox", { name: "Seleccionar Persona 8" }),
  );
  openFirst();
  fireEvent.click(button("Auditar"));
  expect(button("Correr auditoría (1)")).toBeEnabled();
  expect(button("Volver")).toHaveAccessibleDescription("Volver al chat");
  expect(screen.getByRole("checkbox", { name: /Persona 0\b/ })).toBeChecked();
  expect(
    screen.getByRole("checkbox", { name: /Persona 8\b/ }),
  ).not.toBeChecked();
  expect(run).not.toHaveBeenCalled();
});

it("selecciona y audita solo chats visibles, aun si el filtro encuentra la última fila", () => {
  const chats = Array.from({ length: 579 }, (_, i) => ({
    ...makeConversationStub({ id: String(i), contactName: "Contacto " + i }),
    uploadGroupId: "lote",
    selected: i === 578 || i === 0,
  }));
  const select = vi.fn(),
    audit = vi.fn();
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ConversacionesTab
        canEdit
        conversations={chats}
        projectId="p"
        projectName="Prueba"
        onSelect={select}
        onAuditSelected={audit}
        onToggle={vi.fn()}
        onTogglePin={vi.fn()}
        onDeleteConversation={vi.fn()}
      />
    </QueryClientProvider>,
  );
  expect(screen.getByRole("link", { name: "Kanban" })).toHaveAttribute(
    "href",
    "/conversations?project=p",
  );
  fireEvent.click(screen.getByRole("button", { name: "Seleccionar visibles" }));
  expect(select.mock.calls[0][0]).toHaveLength(30);
  expect(screen.queryByText("Contacto 578")).toBeNull();
  fireEvent.change(screen.getByRole("textbox"), {
    target: { value: "Contacto 578" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Auditar (1)" }));
  expect(audit).toHaveBeenCalledWith(["578"]);
  fireEvent.click(
    screen.getByRole("button", { name: /Instagram .*resultados/ }),
  );
  expect(screen.queryByRole("button", { name: /Auditar \(/ })).toBeNull();
  expect(
    screen.getByRole("button", { name: "Seleccionar visibles" }),
  ).toBeDisabled();
  fireEvent.click(screen.getByRole("button", { name: "Limpiar búsqueda" }));
  expect(screen.getByRole("textbox")).toHaveFocus();
  expect(screen.getByRole("textbox")).toHaveValue("");
});

it("abre desde el Kanban un solo chat válido del proyecto sin enviar y descarta compose al volver", () => {
  const client = new QueryClient();
  const view = () => (
    <QueryClientProvider client={client}>
      <ProjectDetailView projectId="p" />
    </QueryClientProvider>
  );
  const path = "/projects/p?tab=conversaciones";
  window.history.replaceState(null, "", path + "&compose=c34");
  render(view());
  expect(screen.getByRole("checkbox", { name: /Persona 34/ })).toBeChecked();
  expect(
    screen.getByRole("button", { name: "Correr auditoría (1)" }),
  ).toBeEnabled();
  expect(run).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Volver" }));
  expect(window.location.pathname + window.location.search).toBe(path);
  for (const query of ["", "&compose=ajeno", "&compose=c1&compose=c2"]) {
    act(() => window.history.replaceState(null, "", path + query));
    expect(screen.queryByText("Nueva auditoría")).toBeNull();
    expect(screen.getByRole("link", { name: "Kanban" })).toBeVisible();
  }
  expect(run).not.toHaveBeenCalled();
});

it.each([false, true])(
  "envía la selección exacta y abre el Kanban de la corrida nueva (equipo al terminar = %s)",
  async (later) => {
    if (later)
      reviewers.mockReturnValue({
        isError: true,
        error: new ApiError(404, "Not found"),
      });
    await openProject("conversaciones");
    for (const n of [0, 8])
      fireEvent.click(
        screen.getByRole("checkbox", { name: "Seleccionar Persona " + n }),
      );
    fireEvent.click(button("Auditar (2)"));
    expect(reviewers).toHaveBeenCalledWith("p");
    for (const name of later
      ? [/Elegir equipo al terminar/i]
      : [/Carla/, /Bruno/])
      fireEvent.click(screen.getByRole("checkbox", { name }));
    expect(run).not.toHaveBeenCalled();
    fireEvent.click(button("Correr auditoría (2)"));
    expect(run).toHaveBeenCalledTimes(1);
    const [payload, events] = run.mock.calls[0];
    expect(payload.conversationIds).toEqual(["c0", "c8"]);
    expect(payload).not.toHaveProperty("chooseTeamAfter");
    if (later) expect(payload).not.toHaveProperty("reviewerIds");
    else expect(payload.reviewerIds).toEqual(["c", "b"]);
    audits.mockReturnValue({
      data: [
        {
          id: "a1",
          name: "Control",
          status: "running",
          conversationCount: 2,
          evaluatedCount: 1,
          createdAt: "2026-01-01",
        },
      ],
    });
    act(() => events.onSuccess({ auditId: "a1", status: "running" }));
    expect(window.location.search).toBe(
      "?tab=auditorias&audit=a1&view=" + (later ? "repartir" : "kanban"),
    );
    expect(
      screen.getByRole("progressbar", { name: "Conversaciones evaluadas" }),
    ).toHaveValue(1);
  },
);

it.each([
  [0, "Preparando la auditoría"],
  [3, "Procesando conversaciones"],
  [10, "Generando el informe"],
])(
  "muestra el avance real de %i evaluadas en historial, reporte y enlace directo al Kanban",
  async (evaluatedCount, phase) => {
    audits.mockReturnValue({
      data: [
        {
          id: "a1",
          name: "Control",
          status: "running",
          conversationCount: 10,
          evaluatedCount,
          createdAt: "2026-01-01",
          provider: "deepseek",
          report: { total: 0 },
        },
      ],
    });
    const list = await openProject("auditorias");
    const checkProgress = () => {
      expect(screen.getByText(phase)).toBeVisible();
      const bar = screen.getByRole("progressbar", {
        name: "Conversaciones evaluadas",
      });
      expect(bar).toHaveAttribute("max", "10");
      expect(bar).toHaveAttribute("value", String(evaluatedCount));
      expect(screen.getByRole("status")).toHaveTextContent(
        evaluatedCount + " de 10 evaluadas",
      );
      expect(detail).not.toHaveBeenCalledWith("a1");
    };
    checkProgress();
    fireEvent.click(button("Ver avance"));
    checkProgress();
    expect(screen.queryByText(/10 conversaciones ·/)).toBeNull();
    expect(screen.queryByText("En curso…")).toBeNull();
    expect(screen.queryByText("Cargando reporte…")).toBeNull();
    expect(screen.queryByRole("button", { name: "Descargar" })).toBeNull();
    list.unmount();
    await openProject("auditorias&audit=a1&view=kanban");
    checkProgress();
    expect(
      screen.getByText(/Al terminar vas a ver las tarjetas/),
    ).toBeVisible();
  },
);

it.each([0, 2, 5])(
  "conserva el último recuento de %i evaluadas al fallar, sin ofrecer informe",
  async (evaluatedCount) => {
    audits.mockReturnValue({
      data: [
        {
          id: "a1",
          name: "Control",
          status: "failed",
          conversationCount: 5,
          evaluatedCount,
          createdAt: "2026-01-01",
          errorMessage: "Se interrumpió la corrida.",
        },
      ],
    });
    const checkFailure = () => {
      expect(
        screen.getByText(evaluatedCount + " de 5 evaluadas antes del fallo"),
      ).toBeVisible();
      expect(screen.queryByRole("progressbar")).toBeNull();
      expect(screen.queryByRole("button", { name: "Descargar" })).toBeNull();
    };
    const list = await openProject("auditorias");
    checkFailure();
    fireEvent.click(button("Ver error"));
    checkFailure();
    list.unmount();
    await openProject("resumen");
    checkFailure();
  },
);

it("no confunde un conteo ausente con cero evaluadas", async () => {
  audits.mockReturnValue({
    data: [
      {
        id: "a1",
        name: "Control",
        status: "running",
        conversationCount: 10,
        createdAt: "2026-01-01",
      },
    ],
  });
  await openProject("auditorias&audit=a1");
  expect(screen.getByRole("progressbar")).not.toHaveAttribute("value");
  expect(screen.queryByText(/0 de 10/)).toBeNull();
});

it("ofrece una nueva auditoría con DeepSeek ante un proveedor histórico retirado", async () => {
  audits.mockReturnValue({
    data: [
      {
        id: "a1",
        name: "Control",
        status: "failed",
        conversationCount: 3,
        createdAt: "2026-01-01",
        provider: "anterior",
        errorMessage: "Configurá la API key anterior.",
      },
    ],
  });
  await openProject("auditorias");
  expect(screen.getByText(/nueva auditoría con DeepSeek/)).toBeVisible();
  fireEvent.click(button("Ver error"));
  expect(screen.getByText(/nueva auditoría con DeepSeek/)).toBeVisible();
  expect(screen.queryByText(/API key anterior/)).toBeNull();
});

it.each([
  [
    "Falta API key del motor de fallback",
    "Falló el proveedor alternativo. Se desconoce el motivo del fallo inicial.",
  ],
  [
    "DeepSeek informó saldo insuficiente. Revisá tu cuenta.",
    "DeepSeek informó saldo insuficiente. Revisá tu cuenta.",
  ],
])(
  "distingue el motivo de la falla sin recomendar una clave equivocada (%s)",
  async (errorMessage, expected) => {
    audits.mockReturnValue({
      data: [
        {
          id: "a1",
          name: "Control",
          status: "failed",
          conversationCount: 2,
          createdAt: "2026-01-01",
          provider: "deepseek",
          errorMessage,
        },
      ],
    });
    await openProject("auditorias&audit=a1");
    expect(screen.getByText(expected)).toBeVisible();
    expect(screen.queryByText(/Revisá la clave/)).toBeNull();
  },
);

it("al terminar abre el equipo de esa auditoría y permite cancelar sin repartir", async () => {
  const chat = makeConversationStub({ id: "c1", contactName: "Persona 1" });
  audits.mockReturnValue({
    data: [
      {
        id: "a1",
        name: "Control",
        status: "active",
        conversationCount: 1,
        createdAt: "2026-01-01",
      },
    ],
  });
  detail.mockReturnValue({ data: { report: { conversations: [chat] } } });
  const request = vi.fn().mockResolvedValueOnce(
    new Response(
      JSON.stringify({
        ...reviewers().data,
        version: 0,
        reviewerIds: [],
        cards: [
          {
            id: "r1",
            conversationId: "c1",
            assigneeId: null,
            stage: "todo",
            started: false,
            version: 0,
            notes: [],
            recoveries: [],
          },
        ],
      }),
    ),
  );
  vi.stubGlobal("fetch", request);
  await openProject("auditorias&audit=a1&view=repartir");
  const choice = await screen.findByRole("checkbox", { name: "Carla" });
  expect(request.mock.calls[0][0]).toContain("/audits/a1/reviews");
  fireEvent.click(choice);
  expect(button("Confirmar reparto")).toBeEnabled();
  fireEvent.click(button("Cancelar"));
  expect(window.location.search).toBe("?tab=auditorias&audit=a1&view=kanban");
  expect(request).toHaveBeenCalledTimes(1);
  expect(screen.queryByRole("checkbox", { name: "Carla" })).toBeNull();
});

it("ofrece reintentar si falla la carga del reporte antes del reparto", async () => {
  const refetch = vi.fn();
  audits.mockReturnValue({
    data: [
      {
        id: "a1",
        name: "Control",
        status: "active",
        conversationCount: 1,
        createdAt: "2026-01-01",
      },
    ],
  });
  detail.mockReturnValue({ error: new Error("Sin red"), refetch });
  await openProject("auditorias&audit=a1&view=repartir");
  fireEvent.click(button("Reintentar"));
  expect(refetch).toHaveBeenCalledTimes(1);
  expect(run).not.toHaveBeenCalled();
});

it("usa una sola acción de vuelta y conserva la selección al salir de Nueva auditoría", async () => {
  await openProject("conversaciones");
  for (const n of [0, 8])
    fireEvent.click(
      screen.getByRole("checkbox", { name: "Seleccionar Persona " + n }),
    );
  fireEvent.click(button("Auditar (2)"));
  expect(
    screen.getByRole("heading", { name: "Nueva auditoría", level: 1 }),
  ).toBeVisible();
  expect(screen.queryByRole("link", { name: /Volver a Proyectos/ })).toBeNull();
  const back = button("Volver");
  expect(back).toHaveAccessibleDescription("Volver a Conversaciones");
  fireEvent.click(screen.getByRole("checkbox", { name: /Persona 0\b/ }));
  fireEvent.click(screen.getByRole("checkbox", { name: /Persona 4\b/ }));
  fireEvent.click(back);
  expect(
    screen.getByRole("checkbox", { name: "Seleccionar Persona 0" }),
  ).not.toBeChecked();
  expect(
    screen.getByRole("checkbox", { name: "Seleccionar Persona 4" }),
  ).toBeChecked();
  expect(
    screen.getByRole("checkbox", { name: "Seleccionar Persona 8" }),
  ).toBeChecked();
  expect(run).not.toHaveBeenCalled();
});

it("volver de una auditoría filtrada conserva las selecciones externas y no la ejecuta", async () => {
  await openProject("conversaciones");
  for (const n of [0, 1])
    fireEvent.click(
      screen.getByRole("checkbox", { name: "Seleccionar Persona " + n }),
    );
  fireEvent.change(screen.getByLabelText(/Buscar por contacto/), {
    target: { value: "Reembolso" },
  });
  fireEvent.click(button("Auditar (1)"));
  fireEvent.click(screen.getByRole("checkbox", { name: /Persona 0\b/ }));
  fireEvent.click(screen.getByRole("checkbox", { name: /Persona 8\b/ }));
  fireEvent.click(button("Volver"));
  expect(
    screen.getByRole("checkbox", { name: "Seleccionar Persona 0" }),
  ).not.toBeChecked();
  expect(
    screen.getByRole("checkbox", { name: "Seleccionar Persona 1" }),
  ).toBeChecked();
  expect(
    screen.getByRole("checkbox", { name: "Seleccionar Persona 8" }),
  ).toBeChecked();
  expect(run).not.toHaveBeenCalled();
});

it("abre la evidencia de compra de la corrida en el mensaje exacto", async () => {
  const chat = makeConversationStub({
    id: "c1",
    contactName: "Persona 1",
    score: 90,
  });
  const row = {
    ...chat,
    evaluation: {
      ...chat.evaluation,
      rubric: { evidence: { intent: "c1-pregunta" }, dimensiones: [] },
    },
  };
  audits.mockReturnValue({
    data: [
      {
        id: "a1",
        name: "Control",
        status: "active",
        conversationCount: 1,
        createdAt: "2026-01-01",
      },
    ],
  });
  detail.mockReturnValue({
    data: {
      report: {
        total: 1,
        conversations: [row],
        suggestions: [],
        satisfaction: {},
      },
    },
  });
  await openProject("auditorias&audit=a1");
  expect(screen.getByRole("link", { name: "Ver prompts" })).toHaveAttribute(
    "href",
    "/improvements?project=p&audit=a1",
  );
  fireEvent.click(button("Compra pendiente"));
  expect(
    screen.getByText("Mensaje de respaldo de esta auditoría."),
  ).toBeVisible();
  expect(
    screen.getByText("Consulta del chat c1").closest("button"),
  ).toHaveAttribute("aria-expanded", "true");
});

it.each(["viewer", "reader"])(
  "mantiene Kanban sin ofrecer importar, borrar o auditar como %s",
  async (role) => {
    me.mockReturnValue({ data: { role } });
    await openProject("conversaciones&compose=c0");
    expect(screen.getByRole("link", { name: "Kanban" })).toBeVisible();
    expect(screen.queryByText("Importar Instagram")).toBeNull();
    expect(screen.queryByText("Nueva auditoría")).toBeNull();
    expect(screen.queryByLabelText(/Eliminar carga/)).toBeNull();
    expect(screen.queryByText("Seleccionar visibles")).toBeNull();
    openFirst();
    expect(screen.queryByLabelText("Eliminar conversación")).toBeNull();
    expect(screen.queryByText("Auditar")).toBeNull();
    fireEvent.mouseDown(screen.getByRole("tab", { name: "Auditorías" }), {
      button: 0,
    });
    expect(await screen.findByText("Historial de auditorías")).toBeVisible();
    expect(screen.queryByText("Nueva auditoría")).toBeNull();
  },
);
