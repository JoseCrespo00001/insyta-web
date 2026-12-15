import {
  focusManager,
  QueryClient,
  QueryClientProvider,
} from "@tanstack/react-query";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import type { Board, ReviewCard } from "@/lib/queries/reviews";
import type { Conversation } from "@/lib/projects/types";
import { ReviewBoard } from "./review-board";

vi.mock("@/utils/supabase/client", () => ({
  createClient: () => ({
    auth: { getSession: async () => ({ data: { session: null } }) },
  }),
}));

const members = [
  { id: "b", name: "Bruno" },
  { id: "c", name: "Carla" },
];
const card: ReviewCard = {
  id: "r1",
  conversationId: "chat1",
  assigneeId: "b",
  stage: "todo",
  version: 3,
  started: false,
  notes: [],
  recoveries: [],
};
const board: Board = {
  version: 5,
  currentUserId: "b",
  canDistribute: false,
  reviewerIds: ["b", "c"],
  members,
  cards: [card],
};
const chat = {
  id: "chat1",
  contactName: "Lucía",
  score: 28,
  needsIntervention: true,
  reason: "El plazo de devolución contradice la política aprobada.",
  messageEvaluations: [
    { messageId: "msg1", label: "error", note: "La política indica 30 días." },
  ],
} as Conversation;
const base = "/api/v1/audits/a1/reviews";
const response = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status });
function mount(
  initial: Board = board,
  openTeam = false,
  client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  }),
) {
  const request = vi.fn().mockResolvedValueOnce(response(initial));
  vi.stubGlobal("fetch", request);
  render(
    <QueryClientProvider client={client}>
      <ReviewBoard auditId="a1" conversations={[chat]} openTeam={openTeam} />
    </QueryClientProvider>,
  );
  return request;
}

afterEach(() => {
  cleanup();
  if (vi.isFakeTimers()) {
    focusManager.setFocused(undefined);
    vi.useRealTimers();
  }
  vi.unstubAllGlobals();
});

function startPollingClock() {
  vi.useFakeTimers();
  focusManager.setFocused(true);
}

async function advancePollingClock(ms: number) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
    // React Query notifica al componente en un temporizador separado.
    await vi.advanceTimersByTimeAsync(1);
  });
}

const updatedBoard: Board = {
  ...board,
  version: 6,
  cards: [{ ...card, stage: "done", started: true, version: 4 }],
};

it.each([
  [401, "Tu sesión venció."],
  [403, "Sin acceso."],
  [404, "Este recurso ya no está disponible."],
] as const)(
  "pausa el sondeo tras un %i y lo reanuda después de recargar la consulta",
  async (status, message) => {
    startPollingClock();
    const client = new QueryClient();
    const request = mount(board, false, client)
      .mockResolvedValueOnce(response({ detail: "Tablero no disponible" }, status))
      .mockResolvedValueOnce(response(updatedBoard))
      .mockResolvedValueOnce(response(updatedBoard));

    await advancePollingClock(0);
    expect(screen.getByText("0 de 1 revisadas")).toBeVisible();
    expect(request).toHaveBeenCalledTimes(1);

    await advancePollingClock(5000);
    expect(request).toHaveBeenCalledTimes(2);
    expect(screen.getByRole("alert")).toHaveTextContent(message);

    await advancePollingClock(15000);
    expect(request).toHaveBeenCalledTimes(2);

    await act(async () => {
      await client.refetchQueries({ queryKey: ["reviews", "a1"], exact: true });
    });
    await advancePollingClock(0);
    expect(request).toHaveBeenCalledTimes(3);
    expect(screen.getByText("1 de 1 revisadas")).toBeVisible();
    expect(screen.queryByRole("alert")).toBeNull();

    await advancePollingClock(5000);
    expect(request).toHaveBeenCalledTimes(4);
    expect(request).toHaveBeenLastCalledWith(
      expect.stringContaining(base),
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
  },
);

it("recupera el tablero en el siguiente sondeo tras un 500", async () => {
  startPollingClock();
  const request = mount()
    .mockResolvedValueOnce(response({ detail: "Error temporal" }, 500))
    .mockResolvedValueOnce(response(updatedBoard));

  await advancePollingClock(0);
  expect(screen.getByText("0 de 1 revisadas")).toBeVisible();
  expect(request).toHaveBeenCalledTimes(1);

  await advancePollingClock(5000);
  expect(request).toHaveBeenCalledTimes(2);
  expect(screen.getByRole("alert")).toHaveTextContent("Falló la actualización");

  await advancePollingClock(5000);
  expect(request).toHaveBeenCalledTimes(3);
  expect(screen.getByText("1 de 1 revisadas")).toBeVisible();
  expect(screen.queryByRole("alert")).toBeNull();
});

it("reparte a los miembros seleccionados y muestra la asignación confirmada", async () => {
  const request = mount({
    ...board,
    canDistribute: true,
    reviewerIds: [],
    cards: [{ ...card, assigneeId: null }],
  });
  fireEvent.click(await screen.findByRole("button", { name: "Repartir" }));
  expect(
    screen.getByRole("button", { name: "Confirmar reparto" }),
  ).toBeDisabled();
  for (const member of members)
    fireEvent.click(screen.getByRole("checkbox", { name: member.name }));
  request.mockResolvedValueOnce(
    response({ ...board, canDistribute: true, version: 6 }),
  );
  fireEvent.click(screen.getByRole("button", { name: "Confirmar reparto" }));
  await screen.findByRole("combobox", { name: "Estado de Lucía" });
  expect(request).toHaveBeenLastCalledWith(
    expect.stringContaining(base + "/distribute"),
    expect.objectContaining({
      method: "POST",
      body: JSON.stringify({ version: 5, reviewerIds: ["b", "c"] }),
    }),
  );
  fireEvent.change(screen.getByRole("textbox", { name: /Buscar chat/ }), {
    target: { value: "bruno" },
  });
  expect(screen.getByText("Bruno")).toBeVisible();
});

it("conserva alerta y puntaje al cerrar por selector, y reabre con la versión nueva", async () => {
  const request = mount();
  const closed = { ...card, version: 4, started: true, stage: "done" };
  request.mockResolvedValueOnce(
    response({ ...board, version: 6, cards: [closed] }),
  );
  fireEvent.change(await screen.findByRole("combobox"), {
    target: { value: "done" },
  });
  await screen.findByText("1 de 1 revisadas");
  const column = within(screen.getByRole("region", { name: "Revisadas" }));
  expect(column.getByText("Alerta")).toBeVisible();
  expect(column.getByText("28")).toBeVisible();
  request.mockResolvedValueOnce(response({ messages: [] }));
  fireEvent.click(column.getByRole("button", { name: /Abrir revisión/ }));
  await screen.findByText("Sin mensajes disponibles.");
  request.mockResolvedValueOnce(
    response({
      ...board,
      version: 7,
      cards: [{ ...closed, stage: "doing", version: 5 }],
    }),
  );
  fireEvent.click(screen.getByRole("button", { name: "Reabrir" }));
  await screen.findByRole("button", { name: "Marcar revisada" });
  expect(request).toHaveBeenLastCalledWith(
    expect.stringContaining(base + "/r1"),
    expect.objectContaining({
      method: "PATCH",
      body: JSON.stringify({ version: 4, stage: "doing" }),
    }),
  );
});

it("el lector puede anotar con evidencia de esta auditoría, pero no mover ni reasignar", async () => {
  const other = { ...board, currentUserId: "c" };
  const request = mount(other);
  const open = await screen.findByRole("button", { name: /Abrir revisión/ });
  expect(screen.queryByRole("combobox")).toBeNull();
  expect(screen.queryByRole("button", { name: "Repartir" })).toBeNull();
  request.mockResolvedValueOnce(
    response({
      messages: [
        {
          public_id: "msg1",
          role: "assistant",
          content: "Tenés 90 días.",
          note: "Otra auditoría",
        },
      ],
    }),
  );
  fireEvent.click(open);
  expect(await screen.findByText("Mensaje observado")).toBeVisible();
  expect(screen.queryByText("Otra auditoría")).toBeNull();
  expect(screen.queryByText("Pasar revisión")).toBeNull();
  expect(screen.queryByText("Marcar revisada")).toBeNull();
  const text = "Verificar con Ventas";
  fireEvent.change(screen.getByRole("textbox", { name: "Nota interna" }), {
    target: { value: text },
  });
  request.mockResolvedValueOnce(
    response({
      ...other,
      version: 6,
      cards: [{ ...card, version: 4, notes: [{ authorName: "Carla", text }] }],
    }),
  );
  fireEvent.click(screen.getByRole("button", { name: "Agregar nota" }));
  await screen.findByText("Carla");
  expect(request).toHaveBeenLastCalledWith(
    expect.stringContaining(base + "/r1/notes"),
    expect.objectContaining({
      method: "POST",
      body: JSON.stringify({ version: 3, text }),
    }),
  );
  expect(screen.getByRole("textbox", { name: "Nota interna" })).toHaveValue("");
});

it("tras un 409 recarga la tarjeta, respeta el traspaso y no repite el cambio", async () => {
  const request = mount();
  const select = await screen.findByRole("combobox");
  request
    .mockResolvedValueOnce(response({ detail: "conflicto" }, 409))
    .mockResolvedValueOnce(
      response({
        ...board,
        version: 6,
        cards: [{ ...card, assigneeId: "c", version: 4 }],
      }),
    );
  fireEvent.change(select, { target: { value: "doing" } });
  expect(await screen.findByRole("alert")).toHaveTextContent("Otra persona");
  expect(screen.getByText("Carla")).toBeVisible();
  expect(screen.queryByRole("combobox")).toBeNull();
  expect(request).toHaveBeenCalledTimes(3);
  fireEvent.click(screen.getByRole("button", { name: "Mis revisiones" }));
  expect(screen.getByText("No hay coincidencias.")).toBeVisible();
});

it("el traspaso conserva la nota y retira controles al responsable anterior", async () => {
  const request = mount();
  request.mockResolvedValueOnce(response({ messages: [] }));
  fireEvent.click(
    await screen.findByRole("button", { name: /Abrir revisión/ }),
  );
  await screen.findByText("Sin mensajes disponibles.");
  fireEvent.click(screen.getByText("Pasar revisión"));
  fireEvent.change(
    screen.getByRole("combobox", { name: "Nuevo responsable" }),
    { target: { value: "c" } },
  );
  request.mockResolvedValueOnce(
    response({
      ...board,
      version: 6,
      cards: [
        {
          ...card,
          assigneeId: "c",
          started: true,
          version: 4,
          notes: [{ text: "Nota previa", authorName: "Bruno" }],
        },
      ],
    }),
  );
  fireEvent.click(screen.getByRole("button", { name: "Confirmar traspaso" }));
  await screen.findByText("Nota previa");
  await waitFor(() => expect(screen.queryByText("Marcar revisada")).toBeNull());
  expect(request).toHaveBeenLastCalledWith(
    expect.stringContaining(base + "/r1"),
    expect.objectContaining({
      method: "PATCH",
      body: JSON.stringify({ version: 3, assigneeId: "c" }),
    }),
  );
});

it("mantiene el foco al saltar de columna, volver del detalle y limpiar filtros", async () => {
  const request = mount();
  fireEvent.click(
    await screen.findByRole("button", { name: "Ir a En revisión" }),
  );
  expect(screen.getByRole("region", { name: "En revisión" })).toHaveFocus();
  request.mockResolvedValueOnce(response({ messages: [] }));
  fireEvent.click(screen.getByRole("button", { name: /Abrir revisión/ }));
  const back = screen.getByRole("button", { name: "Volver al Kanban" });
  expect(back).toHaveFocus();
  fireEvent.click(back);
  expect(screen.getByRole("button", { name: /Abrir revisión/ })).toHaveFocus();
  const search = screen.getByRole("textbox", {
    name: "Buscar chat o responsable",
  });
  fireEvent.change(search, { target: { value: "sin chat" } });
  fireEvent.click(screen.getByRole("button", { name: "Limpiar filtros" }));
  expect(search).toHaveFocus();
  expect(search).toHaveValue("");
  expect(screen.getByRole("button", { name: /Abrir revisión/ })).toBeVisible();
});

it("abre el reparto solicitado, distingue homónimos y anticipa el reparto sin guardar", async () => {
  const request = mount(
    {
      ...board,
      canDistribute: true,
      reviewerIds: [],
      members: members.map((m) => ({ ...m, name: "Alex" })),
      cards: [1, 2, 3].map((n) => ({
        ...card,
        id: "r" + n,
        conversationId: "chat" + n,
        assigneeId: null,
      })),
    },
    true,
  );
  const second = await screen.findByRole("checkbox", { name: "Alex · c" });
  const first = screen.getByRole("checkbox", { name: "Alex · b" });
  fireEvent.click(second);
  fireEvent.click(first);
  expect(second.closest("label")).toHaveTextContent("2 por revisar");
  expect(first.closest("label")).toHaveTextContent("1 por revisar");
  expect(request).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
  expect(screen.queryByText("Elegí revisores")).toBeNull();
});

it("no abre el selector de reparto a quien no tiene permiso", async () => {
  mount(board, true);
  expect(await screen.findByText(/Pedile a un administrador/)).toBeVisible();
  expect(screen.queryByText("Confirmar reparto")).toBeNull();
});

it("anuncia en la misma región el conteo combinado y conserva el progreso global", async () => {
  const conversations = [
    { ...chat, contactName: "Alfa", preview: "Reserva" },
    { ...chat, id: "chat2", contactName: "Beta", preview: "Reserva", needsIntervention: false },
    { ...chat, id: "chat3", contactName: "Gamma", preview: "Reserva" },
    { ...chat, id: "chat4", contactName: "Delta", preview: "Consulta" },
  ];
  const initial: Board = {
    ...board,
    cards: [
      card,
      { ...card, id: "r2", conversationId: "chat2" },
      { ...card, id: "r3", conversationId: "chat3", assigneeId: "c", stage: "done" },
      { ...card, id: "r4", conversationId: "chat4" },
    ],
  };
  vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(response(initial)));
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const view = (items: Conversation[]) => (
    <QueryClientProvider client={client}>
      <ReviewBoard auditId="a1" conversations={items} />
    </QueryClientProvider>
  );
  const { rerender } = render(view(conversations));
  const search = await screen.findByRole("textbox", { name: "Buscar chat o responsable" });
  fireEvent.change(search, { target: { value: "reserva" } });
  const status = screen.getByRole("status");
  const progress = screen.getByRole("progressbar", { name: "Progreso de revisión" });

  function expectCount(count: number) {
    expect(screen.getByRole("status")).toBe(status);
    expect(status).toBeVisible();
    expect(status.textContent?.match(new RegExp(`\\b${count} de 4\\b`, "g"))).toHaveLength(1);
    expect(screen.queryAllByRole("button", { name: /^Abrir revisión de / })).toHaveLength(count);
    expect(progress).toHaveAttribute("value", "1");
    expect(progress).toHaveAttribute("max", "4");
    expect(screen.getByText("1 de 4 revisadas")).toBeVisible();
  }

  expectCount(3);
  fireEvent.click(screen.getByRole("button", { name: "Mis revisiones" }));
  expectCount(2);
  fireEvent.click(screen.getByRole("button", { name: "Alertas" }));
  expectCount(1);
  expect(screen.getByRole("button", { name: "Abrir revisión de Alfa" })).toBeVisible();

  rerender(view([{ ...conversations[0], needsIntervention: false }, ...conversations.slice(1)]));
  expectCount(0);
  expect(within(status).getByText("No hay coincidencias.")).toBeVisible();
  expect(screen.queryByText(/no tiene conversaciones para revisar/i)).toBeNull();

  fireEvent.click(screen.getByRole("button", { name: "Limpiar filtros" }));
  expectCount(4);
  expect(within(status).queryByText("No hay coincidencias.")).toBeNull();
  expect(search).toHaveFocus();
});

it("distingue un tablero vacío de un filtro sin coincidencias", async () => {
  mount({ ...board, cards: [] });
  expect(await screen.findByText("Esta auditoría todavía no tiene conversaciones para revisar.")).toBeVisible();
  expect(screen.queryByRole("status")).toBeNull();
  expect(screen.queryByRole("textbox", { name: "Buscar chat o responsable" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Limpiar filtros" })).toBeNull();
});

it("permite leer notas pero bloquea cambios si se pierde el permiso de revisión", async () => {
  mount({
    ...board,
    members: [members[1]],
    cards: [
      {
        ...card,
        notes: [
          {
            authorId: "c",
            authorName: "Carla",
            text: "Ya lo revisé",
            createdAt: "2026-01-01T00:00:00Z",
          },
        ],
      },
    ],
  }).mockResolvedValueOnce(response({ messages: [] }));
  const open = await screen.findByRole("button", {
    name: "Abrir revisión de Lucía",
  });
  expect(open).toHaveAttribute("draggable", "false");
  expect(screen.queryByLabelText("Estado de Lucía")).toBeNull();
  fireEvent.click(open);
  expect(await screen.findByText("Ya lo revisé")).toBeVisible();
  expect(screen.getByText(/Solo lectura/)).toBeVisible();
  expect(screen.queryByLabelText("Nota interna")).toBeNull();
  expect(screen.queryByText("Marcar revisada")).toBeNull();
  expect(screen.queryByText("Pasar revisión")).toBeNull();
});

async function chooseReviewer(label: RegExp) {
  const trigger = await screen.findByRole("button", {
    name: /Filtrar por responsable/,
  });
  fireEvent.keyDown(trigger, { key: "Enter" });
  fireEvent.click(await screen.findByRole("menuitemradio", { name: label }));
}

it("permite al lector ver carga y avance de cada responsable, incluso tras un traspaso", async () => {
  const request = mount({
    ...board,
    currentUserId: "reader",
    reviewerIds: ["c"],
    cards: [
      card,
      { ...card, id: "r2", conversationId: "chat2", stage: "done" },
      {
        ...card,
        id: "r3",
        conversationId: "chat3",
        assigneeId: "c",
        stage: "doing",
      },
      { ...card, id: "r4", conversationId: "chat4", assigneeId: null },
    ],
  });
  await chooseReviewer(/^Bruno/);
  const progress = screen.getByRole("region", { name: "Avance · Bruno" });
  expect(progress).toHaveTextContent("1 de 2 revisadas · 50 %");
  expect(
    screen.getAllByRole("button", { name: /Abrir revisión de/ }),
  ).toHaveLength(2);
  expect(screen.queryByRole("combobox")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Alertas" }));
  expect(
    screen.getAllByRole("button", { name: /Abrir revisión de/ }),
  ).toHaveLength(1);
  expect(progress).toHaveTextContent("1 de 2 revisadas · 50 %");
  fireEvent.click(screen.getByRole("button", { name: "Alertas" }));
  await chooseReviewer(/^Carla/);
  expect(
    screen.getByRole("region", { name: "Avance · Carla" }),
  ).toHaveTextContent("En revisión 1");
  expect(
    screen.getByRole("button", { name: "Abrir revisión de chat3" }),
  ).toBeVisible();
  await chooseReviewer(/^Sin asignar/);
  expect(
    screen.getByRole("button", { name: "Abrir revisión de chat4" }),
  ).toBeVisible();
  await chooseReviewer(/^Todo el equipo/);
  expect(
    screen.getAllByRole("button", { name: /Abrir revisión de/ }),
  ).toHaveLength(4);
  expect(request).toHaveBeenCalledTimes(1);
});

it("reserva el 100 % para cuando se completa la última tarjeta", async () => {
  mount({
    ...board,
    cards: Array.from({ length: 200 }, (_, i) => ({
      ...card,
      id: "r" + i,
      conversationId: "c" + i,
      stage: i === 199 ? "doing" : "done",
    })),
  });
  await chooseReviewer(/^Bruno/);
  expect(
    screen.getByRole("region", { name: "Avance · Bruno" }),
  ).toHaveTextContent("199 de 200 revisadas · 99 %");
});
