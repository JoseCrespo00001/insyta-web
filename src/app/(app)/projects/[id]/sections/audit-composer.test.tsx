import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { api, ApiError } from "@/lib/api";
import { makeConversationStub } from "@/lib/projects/empty";
import { AuditComposer } from "./audit-composer";

const supervisors = vi.hoisted(() => vi.fn());
const keys = vi.hoisted(() => vi.fn());
const createSupervisor = vi.hoisted(() => vi.fn());
const reviewers = vi.hoisted(() => vi.fn());
vi.mock("@/lib/queries/reviews", async (original) => ({
  ...(await original<typeof import("@/lib/queries/reviews")>()),
  useProjectReviewers: reviewers,
}));
const members = [
  { id: "a", name: "Ana" },
  { id: "b", name: "Bruno" },
  { id: "c", name: "Ana" },
];
const team = { canDistribute: true, currentUserId: "b", members };
beforeEach(() => {
  keys.mockReturnValue({ data: [{ provider: "deepseek", configured: true }] });
  reviewers.mockReturnValue({ data: team });
  supervisors.mockReturnValue({
    data: [
      {
        id: "a",
        name: "Supervisor A",
        defaultObjective: "ventas",
        defaultEmphasis: ["tono"],
        defaultFreeText: "Revisar precios",
      },
      {
        id: "b",
        name: "Supervisor B",
        defaultObjective: null,
        defaultEmphasis: [],
        defaultFreeText: null,
      },
    ],
  });
});
vi.mock("@/lib/queries", () => ({
  useMe: () => ({ data: { role: "owner" } }),
  useProjects: () => ({
    data: [
      { publicId: "otro", name: "Otro" },
      { publicId: "p1", name: "Elegido" },
    ],
  }),
  useCreateSupervisor: () => ({ mutateAsync: createSupervisor }),
  useUpdateSupervisor: () => ({}),
  useDeleteSupervisor: () => ({}),
  useLlmKeys: keys,
  useSupervisors: supervisors,
}));

it("conserva la selección y solo permite auditar cuando hay un proveedor configurado", () => {
  const run = vi.fn();
  const composer = () => (
    <AuditComposer
      projectId="proyecto"
      conversations={[makeConversationStub({ id: "chat" })]}
      initialSelectedIds={["chat"]}
      onRun={run}
      onCancel={vi.fn()}
    />
  );
  const action = () =>
    screen.getByRole("button", { name: "Correr auditoría (1)" });
  keys.mockReturnValue({ isPending: true });
  const { rerender } = render(composer());
  expect(action()).toBeDisabled();
  const retry = vi.fn();
  keys.mockReturnValue({ isError: true, refetch: retry });
  rerender(composer());
  expect(action()).toBeDisabled();
  fireEvent.click(screen.getByRole("button", { name: "Reintentar" }));
  expect(retry).toHaveBeenCalledOnce();
  keys.mockReturnValue({
    data: [{ provider: "deepseek", configured: true }],
    isFetching: true,
  });
  rerender(composer());
  expect(action()).toBeDisabled();
  keys.mockReturnValue({ data: [{ provider: "anterior", configured: true }] });
  rerender(composer());
  expect(screen.getByText("Falta la clave de DeepSeek")).toBeVisible();
  expect(action()).toBeDisabled();
  expect(screen.getAllByText(/Proveedores de IA/)).toHaveLength(1);
  expect(
    screen.getByRole("link", { name: /Proveedores de IA/ }),
  ).toHaveAttribute("href", "/perfil?section=extensiones");
  keys.mockReturnValue({ data: [{ provider: "deepseek", configured: true }] });
  rerender(composer());
  fireEvent.click(action());
  expect(run).toHaveBeenCalledWith(
    expect.objectContaining({ conversationIds: ["chat"] }),
  );
});

it("envía solo a DeepSeek, sin selector de proveedores ni envío automático", () => {
  keys.mockReturnValue({
    data: [
      { provider: "anterior", configured: true },
      { provider: "deepseek", configured: true },
    ],
  });
  const run = vi.fn();
  render(
    <AuditComposer
      projectId="proyecto"
      conversations={[makeConversationStub({ id: "chat" })]}
      initialSelectedIds={["chat"]}
      onRun={run}
      onCancel={vi.fn()}
    />,
  );
  expect(screen.queryByRole("button", { name: "DeepSeek" })).toBeNull();
  expect(screen.getByRole("status")).toHaveTextContent(
    "Se enviarán a DeepSeek",
  );
  expect(run).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Correr auditoría (1)" }));
  expect(run).toHaveBeenCalledWith(
    expect.objectContaining({
      provider: "deepseek",
      conversationIds: ["chat"],
    }),
  );
});

it.each([
  ["Supervisor B", "b"],
  ["Sin supervisor", ""],
])("arrastra solo la selección de chats al pasar de A a %s", (label, id) => {
  const run = vi.fn();
  keys.mockReturnValue({ data: [{ provider: "deepseek", configured: true }] });
  render(
    <AuditComposer
      projectId="proyecto"
      conversations={[makeConversationStub({ id: "chat" })]}
      initialSelectedIds={["chat"]}
      onRun={run}
      onCancel={vi.fn()}
    />,
  );
  const submit = screen.getByRole("button", { name: "Correr auditoría (1)" });
  selectSupervisor("Supervisor A");
  fireEvent.click(submit);
  expect(run).toHaveBeenLastCalledWith(
    expect.objectContaining({
      supervisorId: "a",
      objective: "ventas",
      emphasis: ["tono"],
      freeText: "Revisar precios",
    }),
  );
  selectSupervisor(label);
  fireEvent.click(submit);
  expect(run).toHaveBeenLastCalledWith(
    expect.objectContaining({
      supervisorId: id,
      objective: "",
      emphasis: [],
      freeText: "",
      conversationIds: ["chat"],
    }),
  );
});

function setup(count = 5, total = count) {
  const run = vi.fn();
  const chats = Array.from({ length: total }, (_, i) =>
    makeConversationStub({ id: "c" + i, contactName: "Contacto " + i }),
  );
  const view = (items = chats, pending = false) => (
    <AuditComposer
      projectId="p1"
      conversations={items}
      initialSelectedIds={chats.slice(0, count).map((c) => c.id)}
      pending={pending}
      onRun={run}
      onCancel={vi.fn()}
    />
  );
  const { rerender } = render(view());
  return {
    run,
    chats,
    refresh: (items = chats, pending = false) => rerender(view(items, pending)),
  };
}

const runButton = () =>
  screen.getByRole("button", { name: /Correr auditoría/ });
const check = (name: string | RegExp) => screen.getByRole("checkbox", { name });

it("reparte por orden de selección, distingue homónimos y actualiza la vista previa al cambiar los chats", () => {
  const { run } = setup();
  expect(reviewers).toHaveBeenCalledWith("p1");
  fireEvent.click(check("Ana · c"));
  fireEvent.click(check("Ana · a"));
  expect(check("Ana · c")).toHaveAccessibleDescription("1.º · 3 chats");
  expect(check("Ana · a")).toHaveAccessibleDescription("2.º · 2 chats");
  fireEvent.click(check(/Contacto 1/));
  expect(check("Ana · c")).toHaveAccessibleDescription("1.º · 2 chats");
  fireEvent.click(check("Bruno (vos)"));
  expect(check("Bruno (vos)")).toHaveAccessibleDescription("3.º · 1 chat");
  fireEvent.click(runButton());
  expect(run).toHaveBeenCalledWith(
    expect.objectContaining({
      reviewerIds: ["c", "a", "b"],
      supervisorId: "",
      conversationIds: ["c0", "c2", "c3", "c4"],
    }),
  );
  expect(run.mock.calls[0][0]).not.toHaveProperty("chooseTeamAfter");
});

it("permite dejar la asignación para después sin enviar un equipo vacío", () => {
  reviewers.mockReturnValue({ data: { ...team, members: [members[1]] } });
  const { run } = setup();
  expect(screen.getByText(/acceso al proyecto/)).toBeVisible();
  fireEvent.click(runButton());
  expect(run.mock.calls[0][0]).not.toHaveProperty("reviewerIds");
  expect(run.mock.calls[0][0]).not.toHaveProperty("chooseTeamAfter");
});

it("no permite reparto al integrante sin permiso, pero sí correr sin equipo", () => {
  reviewers.mockReturnValue({ data: { ...team, canDistribute: false } });
  const { run } = setup();
  expect(screen.queryByRole("checkbox", { name: /Ana/ })).toBeNull();
  expect(screen.getByText(/administración asigna/)).toBeVisible();
  fireEvent.click(runButton());
  expect(run.mock.calls[0][0]).not.toHaveProperty("reviewerIds");
});

it("conserva las selecciones al reintentar y bloquea un integrante con acceso vencido", () => {
  const { run, refresh } = setup();
  fireEvent.click(check("Ana · a"));
  fireEvent.click(check("Bruno (vos)"));
  const retry = vi.fn();
  reviewers.mockReturnValue({
    isError: true,
    error: new ApiError(500, ""),
    refetch: retry,
  });
  refresh();
  expect(runButton()).toBeDisabled();
  fireEvent.click(screen.getByRole("button", { name: "Reintentar equipo" }));
  expect(retry).toHaveBeenCalledOnce();
  reviewers.mockReturnValue({ data: { ...team, members: members.slice(1) } });
  refresh();
  expect(check("Bruno (vos)")).toBeChecked();
  expect(runButton()).toBeDisabled();
  fireEvent.click(
    screen.getByRole("button", { name: "Quitar revisores no disponibles" }),
  );
  fireEvent.click(runButton());
  expect(run).toHaveBeenCalledWith(
    expect.objectContaining({ reviewerIds: ["b"] }),
  );
});

it("ofrece elegir al terminar solo ante 404, con consentimiento explícito", () => {
  reviewers.mockReturnValue({ isError: true, error: new ApiError(404, "") });
  const { run, refresh } = setup();
  expect(
    screen.getByText(
      "En esta versión, repartí las tarjetas desde el Kanban de la auditoría.",
    ),
  ).toBeVisible();
  fireEvent.click(runButton());
  expect(run.mock.calls[0][0]).not.toHaveProperty("chooseTeamAfter");
  fireEvent.click(check("Elegir equipo al terminar"));
  fireEvent.click(runButton());
  expect(run.mock.calls[1][0]).toHaveProperty("chooseTeamAfter", true);
  expect(run.mock.calls[1][0]).not.toHaveProperty("reviewerIds");
  reviewers.mockReturnValue({ data: team });
  refresh();
  fireEvent.click(runButton());
  expect(run.mock.calls[2][0]).not.toHaveProperty("chooseTeamAfter");
});

it("buscar y ver solo seleccionadas conserva los chats fuera de la vista", () => {
  const { run } = setup(2, 35);
  fireEvent.change(screen.getByRole("searchbox"), {
    target: { value: "Contacto 34" },
  });
  expect(screen.getByText("2 seleccionadas fuera de la vista.")).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Seleccionar visibles" }));
  expect(runButton()).toBeEnabled();
  fireEvent.click(screen.getByRole("button", { name: "Seleccionadas" }));
  expect(screen.getByRole("searchbox")).toHaveValue("");
  expect(check(/Contacto 34/)).toBeChecked();
  expect(check(/Contacto 0/)).toBeChecked();
  expect(screen.queryByRole("checkbox", { name: /Contacto 2/ })).toBeNull();
  fireEvent.click(runButton());
  expect(run).toHaveBeenCalledWith(
    expect.objectContaining({ conversationIds: ["c0", "c1", "c34"] }),
  );
});

it("detecta chats ausentes y conserva los disponibles sin permitir otro envío pendiente", () => {
  const { run, refresh, chats } = setup(2);
  refresh(chats.slice(1));
  expect(runButton()).toBeDisabled();
  fireEvent.click(
    screen.getByRole("button", { name: "Quitar chats no disponibles" }),
  );
  expect(runButton()).toBeEnabled();
  refresh(chats.slice(1), true);
  expect(
    screen.getByRole("button", { name: /Creando auditoría/ }),
  ).toBeDisabled();
  expect(run).not.toHaveBeenCalled();
});

it("permite continuar sin reparto si el equipo está cargando o falló, pero no si se pierde un permiso con personas seleccionadas", () => {
  reviewers.mockReturnValue({ isPending: true });
  const { run, refresh } = setup();
  expect(runButton()).toBeEnabled();
  reviewers.mockReturnValue({ isError: true, error: new ApiError(500, "") });
  refresh();
  expect(
    screen.queryByRole("checkbox", { name: "Elegir equipo al terminar" }),
  ).toBeNull();
  expect(runButton()).toBeEnabled();
  reviewers.mockReturnValue({ data: team });
  refresh();
  fireEvent.click(check("Bruno (vos)"));
  reviewers.mockReturnValue({ data: { ...team, canDistribute: false } });
  refresh();
  expect(runButton()).toBeDisabled();
  fireEvent.click(
    screen.getByRole("button", { name: "Quitar revisores no disponibles" }),
  );
  fireEvent.click(runButton());
  expect(run.mock.calls[0][0]).not.toHaveProperty("reviewerIds");
});

it("vuelve al buscador al limpiar y limita la selección masiva a los chats visibles", () => {
  const { run } = setup(0, 35);
  fireEvent.click(screen.getByRole("button", { name: "Seleccionar visibles" }));
  expect(runButton()).toHaveAccessibleName("Correr auditoría (30)");
  const search = screen.getByRole("searchbox");
  fireEvent.change(search, { target: { value: "Sin coincidencias" } });
  expect(screen.getByText("Sin resultados.")).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Limpiar búsqueda" }));
  expect(search).toHaveFocus();
  fireEvent.click(runButton());
  expect(run.mock.calls[0][0].conversationIds).toHaveLength(30);
  expect(run.mock.calls[0][0].conversationIds).not.toContain("c30");
});
function selectSupervisor(name: string) {
  fireEvent.keyDown(screen.getByRole("combobox", { name: "Supervisor" }), {
    key: "Enter",
  });
  fireEvent.keyDown(screen.getByRole("option", { name }), { key: "Enter" });
}

it("muestra el propósito y los criterios", () => {
  const run = vi.fn();
  render(
    <AuditComposer
      projectId="p1"
      conversations={[makeConversationStub({ id: "uno" })]}
      initialSelectedIds={["uno"]}
      onCancel={vi.fn()}
      onRun={run}
    />,
  );
  expect(
    screen.getByRole("combobox", { name: "Propósito de la conversación" }),
  ).toBeVisible();
  expect(screen.getByText("Evaluación general")).toBeVisible();
  expect(runButton()).toHaveAccessibleDescription(
    /Kanban sin asignar.*Evaluación general/,
  );
  fireEvent.click(screen.getByText("Criterios de revisión"));
  expect(check("Satisfacción estimada")).toHaveAccessibleDescription(/cliente/);
  fireEvent.click(check("Satisfacción estimada"));
  fireEvent.click(check("Políticas del negocio"));
  expect(runButton()).toHaveAccessibleDescription(
    /Satisfacción estimada.*Políticas del negocio/,
  );
  fireEvent.click(runButton());
  expect(run).toHaveBeenCalledWith(
    expect.objectContaining({
      supervisorId: "",
      emphasis: ["satisfaccion", "politica"],
    }),
  );
});

it("abre la gestión dentro de la auditoría y actualiza fuentes sin perder chats", () => {
  const refetch = vi.fn();
  supervisors.mockReturnValue({ data: [], refetch });
  const { refresh, run } = setup(2);
  fireEvent.click(screen.getByRole("button", { name: "Crear supervisor" }));
  expect(screen.getByLabelText("Proyecto")).toHaveValue("p1");
  expect(screen.getByLabelText("Proyecto")).toBeDisabled();
  fireEvent.click(
    screen.getByRole("button", { name: "Volver a la auditoría" }),
  );
  fireEvent.click(
    screen.getByRole("button", { name: "Actualizar supervisores" }),
  );
  expect(refetch).toHaveBeenCalledOnce();
  supervisors.mockReturnValue({
    data: [
      {
        id: "nuevo",
        name: "Atención",
        knowledgeBase: "Ejemplo",
        defaultEmphasis: ["resolucion"],
      },
    ],
  });
  refresh();
  selectSupervisor("Atención");
  expect(screen.getByText(/fuentes del supervisor/)).toBeVisible();
  fireEvent.click(runButton());
  expect(run).toHaveBeenCalledWith(
    expect.objectContaining({
      supervisorId: "nuevo",
      conversationIds: ["c0", "c1"],
      emphasis: ["resolucion"],
    }),
  );
});

it("pide confirmar al reemplazar criterios editados y conserva el equipo, los chats y el nombre", () => {
  const { run } = setup(2);
  selectSupervisor("Supervisor A");
  fireEvent.click(check("Bruno (vos)"));
  fireEvent.click(screen.getByText("Nombre e instrucciones"));
  const instructions = screen.getByLabelText("Instrucciones adicionales");
  fireEvent.change(instructions, { target: { value: "Verificar el plazo" } });
  fireEvent.change(screen.getByLabelText("Nombre de la auditoría"), {
    target: { value: "Junio" },
  });
  selectSupervisor("Supervisor B");
  expect(runButton()).toBeDisabled();
  expect(screen.getByText(/Se conservan los chats/)).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
  expect(instructions).toHaveValue("Verificar el plazo");
  expect(runButton()).toBeEnabled();
  selectSupervisor("Supervisor B");
  fireEvent.click(screen.getByRole("button", { name: "Reemplazar cambios" }));
  expect(run).not.toHaveBeenCalled();
  expect(instructions).toHaveValue("");
  expect(runButton()).toHaveAccessibleDescription(
    /1 revisor.*Evaluación general/,
  );
  fireEvent.click(runButton());
  expect(run).toHaveBeenCalledWith(
    expect.objectContaining({
      supervisorId: "b",
      objective: "",
      freeText: "",
      name: "Junio",
      reviewerIds: ["b"],
      conversationIds: ["c0", "c1"],
    }),
  );
});

it("anticipa las reglas del supervisor que hereda la API si se vacían los campos", () => {
  const { run } = setup(1);
  selectSupervisor("Supervisor A");
  fireEvent.click(screen.getByText("Criterios de revisión"));
  fireEvent.click(check("Tono"));
  fireEvent.click(screen.getByText("Nombre e instrucciones"));
  fireEvent.change(screen.getByLabelText("Instrucciones adicionales"), {
    target: { value: "" },
  });
  expect(
    screen.getByText(/se aplican los criterios del supervisor/),
  ).toBeVisible();
  expect(runButton()).toHaveAccessibleDescription(/Tono/);
  fireEvent.click(runButton());
  expect(run).toHaveBeenCalledWith(
    expect.objectContaining({
      emphasis: ["tono"],
      freeText: "Revisar precios",
    }),
  );
});

it("guarda una guía en el proyecto y vuelve con ese supervisor sin enviar la auditoría", async () => {
  supervisors.mockReturnValue({ data: [] });
  createSupervisor.mockImplementationOnce(async (form) => {
    const saved = { ...form, id: "posventa", attachedKeys: [] };
    supervisors.mockReturnValue({ data: [saved] });
    return saved;
  });
  const { run } = setup(2);
  fireEvent.click(check("Ana · c"));
  fireEvent.click(screen.getByRole("button", { name: "Crear supervisor" }));
  fireEvent.click(
    screen.getByRole("button", { name: "Usar guía de Posventa" }),
  );
  fireEvent.click(screen.getByRole("button", { name: "Crear supervisor" }));
  await screen.findByRole("button", { name: "Correr auditoría (2)" });
  expect(run).not.toHaveBeenCalled();
  expect(check("Ana · c")).toBeChecked();
  fireEvent.click(runButton());
  expect(run).toHaveBeenCalledWith(
    expect.objectContaining({
      supervisorId: "posventa",
      objective: "soporte",
      emphasis: expect.arrayContaining(["frustracion", "satisfaccion"]),
      conversationIds: ["c0", "c1"],
      reviewerIds: ["c"],
    }),
  );
});

it("invita en la misma auditoría y actualiza el equipo sin perder la selección de chats", async () => {
  const refetch = vi.fn();
  reviewers.mockReturnValue({ data: team, refetch });
  const get = vi.spyOn(api, "get").mockResolvedValue({ invitations: [] });
  const run = vi.fn();
  try {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <AuditComposer
          projectId="p1"
          conversations={[makeConversationStub({ id: "chat" })]}
          initialSelectedIds={["chat"]}
          onRun={run}
          onCancel={vi.fn()}
        />
      </QueryClientProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Invitar al equipo" }));
    expect(await screen.findByLabelText("Correo de la persona")).toBeVisible();
    expect(get).toHaveBeenCalledWith("/api/v1/projects/p1/invitations");
    fireEvent.click(screen.getByRole("button", { name: "Cerrar" }));
    expect(refetch).toHaveBeenCalledOnce();
    expect(
      screen.getByRole("button", { name: "Correr auditoría (1)" }),
    ).toBeEnabled();
    expect(run).not.toHaveBeenCalled();
  } finally {
    get.mockRestore();
  }
});

it("reemplaza la selección con los IDs del proyecto sin enviar los datos del CSV", async () => {
  const run = vi.fn();
  vi.stubEnv("NODE_ENV", "development");
  vi.stubEnv("NEXT_PUBLIC_API_URL", "http://127.0.0.1:8000");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://127.0.0.1:9999");
  vi.stubGlobal("location", { host: "127.0.0.1:3000" });
  try {
    render(
      <AuditComposer
        projectId="p1"
        conversations={[
          "Ana",
          "Ana María",
          "Omar",
          "Omar",
          ...Array.from({ length: 996 }, (_, i) => "Contacto " + i),
        ].map((contactName, index) => ({
          ...makeConversationStub({ id: "chat-" + index, contactName }),
          platform: "instagram",
        }))}
        initialSelectedIds={["chat-1", "chat-2"]}
        onRun={run}
        onCancel={vi.fn()}
      />,
    );
    const input = await screen.findByLabelText("Lista de selección CSV");
    const load = (name: string) =>
      fireEvent.change(input, {
        target: {
          files: [
            {
              text: async () =>
                "caso_id,carpeta,conversation_id,cliente_sintetico,escenario\r\n" +
                [name, ...Array.from({ length: 14 }, (_, i) => "Contacto " + i)]
                  .map(
                    (contact, i) =>
                      "caso" +
                      i +
                      ",dir,ig-abc" +
                      i +
                      "," +
                      contact +
                      ",privado\r\n",
                  )
                  .join(""),
            },
          ],
        },
      });
    load("Omar");
    expect(await screen.findByText(/nombre repetido/)).toBeVisible();
    expect(screen.getByText("2 de 1000")).toBeVisible();
    load("Ana");
    expect(await screen.findByText("15 de 1000")).toBeVisible();
    selectSupervisor("Supervisor A");
    expect(
      screen.getByRole("button", { name: "Seleccionadas" }),
    ).toHaveAttribute("aria-pressed", "true");
    expect(run).not.toHaveBeenCalled();
    fireEvent.click(
      screen.getByRole("button", { name: "Correr auditoría (15)" }),
    );
    expect(run).toHaveBeenCalledWith(
      expect.objectContaining({
        supervisorId: "a",
        conversationIds: [
          "chat-0",
          ...Array.from({ length: 14 }, (_, i) => "chat-" + (i + 4)),
        ],
      }),
    );
    expect(JSON.stringify(run.mock.calls)).not.toMatch(/privado|ig-abc|caso/);
  } finally {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  }
});

it("ofrece reglas locales solo en la demo y exige tres fuentes antes de enviar", () => {
  keys.mockReturnValue({ data: [] });
  supervisors.mockReturnValue({
    data: [
      { id: "a", name: "Supervisor A", attachedData: { precios: { sku: 10 } } },
      {
        id: "b",
        name: "Supervisor B",
        attachedData: {
          precios: { sku: 10 },
          catalogo: { sku: "Remera" },
          proceso: { dias: 7 },
        },
      },
    ],
  });
  const run = vi.fn();
  const view = () => (
    <AuditComposer
      projectId="p1"
      conversations={[makeConversationStub({ id: "chat" })]}
      initialSelectedIds={["chat"]}
      onCancel={vi.fn()}
      onRun={run}
    />
  );
  const first = render(view());
  expect(screen.queryByRole("button", { name: "Reglas locales" })).toBeNull();
  first.unmount();
  vi.stubEnv("NODE_ENV", "development");
  vi.stubEnv("NEXT_PUBLIC_API_URL", "http://127.0.0.1:8000");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://127.0.0.1:9999");
  vi.stubGlobal("location", { host: "127.0.0.1:3000" });
  try {
    render(view());
    const submit = screen.getByRole("button", { name: "Correr auditoría (1)" });
    expect(submit).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Reglas locales" }));
    expect(submit).toBeDisabled();
    selectSupervisor("Supervisor A");
    expect(submit).toBeDisabled();
    selectSupervisor("Supervisor B");
    expect(submit).toBeEnabled();
    expect(screen.queryByText(/Se enviarán a/)).toBeNull();
    expect(screen.queryByText(/Falta la clave/)).toBeNull();
    expect(run).not.toHaveBeenCalled();
    fireEvent.click(submit);
    expect(run).toHaveBeenCalledWith(
      expect.objectContaining({
        provider: "reglas-local",
        supervisorId: "b",
        conversationIds: ["chat"],
      }),
    );
    fireEvent.click(screen.getByRole("button", { name: "DeepSeek" }));
    expect(submit).toBeDisabled();
  } finally {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  }
});
