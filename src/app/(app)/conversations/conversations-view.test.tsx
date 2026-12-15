import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import type { GlobalReview, GlobalUploadGroup } from "@/lib/queries";
import { ProjectDetailView } from "../projects/[id]/project-detail-view";
import { ConversationsView } from "./conversations-view";

vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(window.location.search),
  useRouter: () => ({}),
}));
vi.mock("@/utils/supabase/client", () => ({
  createClient: () => ({
    auth: { getSession: async () => ({ data: { session: null } }) },
  }),
}));

type Chat = GlobalUploadGroup["conversations"][number];
const own: GlobalReview = {
  id: "rev_1",
  audit_id: "aud_1",
  version: 7,
  stage: "todo",
  assignee_id: "user-bruno",
  assignee_name: "Bruno",
  can_move: true,
  needs_intervention: true,
  score: 95,
  topic: "Devolución",
};
function chat(id: string, name: string, review: Chat["review"]): Chat {
  return {
    public_id: id,
    contact_name: name,
    external_id: id,
    preview: "Consulta de prueba",
    message_count: 3,
    satisfaction: null,
    score: review?.score ?? null,
    resolved: null,
    review,
  };
}
function uploads(): GlobalUploadGroup[] {
  return [
    {
      id: "archivo1",
      project_name: "Ventas",
      project_id: "p1",
      filename: "ventas.csv",
      loaded_at: "2026-01-01T00:00:00Z",
      conversations: [
        chat("c1", "Lucía", { ...own }),
        chat("c2", "Leo", null),
        chat("c3", "Julia", {
          ...own,
          id: "rev_3",
          stage: "doing",
          can_move: false,
          assignee_id: "user-carla",
          assignee_name: "Carla",
          score: 5,
          needs_intervention: false,
        }),
      ],
    },
    {
      id: "archivo2",
      project_name: "Soporte",
      project_id: "p2",
      filename: "soporte.csv",
      loaded_at: "2026-01-02T00:00:00Z",
      conversations: [
        chat("c4", "Eva", {
          ...own,
          id: "rev_4",
          audit_id: "aud_2",
          stage: "done",
          can_move: false,
          assignee_id: "user-carla",
          assignee_name: "Carla",
          needs_intervention: null,
          score: 0,
        }),
      ],
    },
  ];
}

const button = (name: RegExp | string) => screen.getByRole("button", { name });
const cards = () =>
  screen.queryAllByRole("button", { name: /^Abrir conversación de/ });

function mount(data = uploads(), search = "", role = "owner") {
  window.history.replaceState(null, "", "/conversations" + search);
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Infinity } },
  });
  client.setQueryData(["me"], { userId: "bruno", orgId: "norte", role });
  client.setQueryData(
    ["projects"],
    [
      { publicId: "p1", name: "Ventas" },
      { publicId: "p2", name: "Soporte" },
    ],
  );
  const request = vi.fn(async (url: string, init: RequestInit) => {
    const path = new URL(url, location.origin).pathname;
    if (path === "/api/v1/settings/llm-keys")
      return Response.json([{ provider: "deepseek", configured: true }]);
    if (path === "/api/v1/projects/p1/reviewers")
      return Response.json({
        members: [{ id: "user-inactivo", name: "Rocío" }],
        readers: [{ id: "user-lector", name: "Lucas" }],
        currentUserId: "bruno",
        canDistribute: true,
      });
    if (path === "/api/v1/conversations" && !init.method)
      return Response.json(data);
    if (
      path === "/api/v1/audits/aud_1/reviews/rev_1" &&
      init.method === "PATCH"
    ) {
      const review = data[0].conversations[0].review!;
      review.stage = JSON.parse(String(init.body)).stage;
      return Response.json({ version: 8 });
    }
    return Response.json({ detail: "Petición inesperada" }, { status: 404 });
  });
  vi.stubGlobal("fetch", request);
  const view = render(<ConversationsView />, {
    wrapper: ({ children }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    ),
  });
  return { client, request, ...view };
}

afterEach(() => {
  vi.unstubAllGlobals();
  window.history.replaceState(null, "", "/");
  localStorage.clear();
});

it("abre Por revisar con las pendientes y las aún no auditadas, y Todas incluye los tres estados", async () => {
  mount();
  expect(
    await screen.findByRole("button", { name: "Por revisar 2" }),
  ).toHaveAttribute("aria-pressed", "true");
  expect(cards()).toHaveLength(2);
  expect(button(/^Abrir conversación de Lucía/)).toBeVisible();
  expect(button(/^Abrir conversación de Leo/)).toBeVisible();
  fireEvent.click(button("Todas 4"));
  expect(cards()).toHaveLength(4);
  fireEvent.click(button("En revisión 1"));
  expect(button(/^Abrir conversación de Julia/)).toBeVisible();
  fireEvent.click(button("Revisadas 1"));
  expect(button(/^Abrir conversación de Eva/)).toBeVisible();
});

it("filtra por responsable en todas las etapas y conserva la selección al recargar", async () => {
  const { request, unmount } = mount();
  const trigger = await screen.findByRole("button", {
    name: /^Filtrar por responsable/,
  });
  fireEvent.keyDown(trigger, { key: "Enter" });
  fireEvent.click(await screen.findByRole("menuitemradio", { name: /^Carla/ }));
  expect(location.search).toBe("?reviewer=user-carla");
  expect(button("Todas 2")).toHaveAttribute("aria-pressed", "true");
  expect(button(/^Abrir conversación de Julia/)).toBeVisible();
  expect(button(/^Abrir conversación de Eva/)).toBeVisible();
  expect(request).toHaveBeenCalledTimes(1);
  unmount();
  mount(uploads(), location.search);
  expect(
    await screen.findByRole("button", { name: "Todas 2" }),
  ).toHaveAttribute("aria-pressed", "true");
  fireEvent.click(button("En revisión 1"));
  expect(cards()).toHaveLength(1);
  expect(button(/^Abrir conversación de Julia/)).toBeVisible();
  expect(screen.getByLabelText("Avance · Carla")).toHaveTextContent(
    "1 de 2 revisadas",
  );
  fireEvent.click(button("Con alertas"));
  expect(cards()).toHaveLength(0);
  fireEvent.click(button("Limpiar filtros"));
  expect(location.search).toBe("");
  expect(cards()).toHaveLength(4);
});

it("conserva responsable y proyecto al abrir el detalle y volver al tablero", async () => {
  const search = "?project=p1&reviewer=user-carla";
  const { client, rerender } = mount(uploads(), search);
  client.setQueryData(["audit", "aud_1"], {
    id: "aud_1",
    name: "Ventas",
    status: "active",
    report: { conversations: [] },
  });
  client.setQueryData(["conversation", "c3"], { messages: [] });
  fireEvent.click(
    await screen.findByRole("button", { name: /^Abrir conversación de Julia/ }),
  );
  expect(location.search).toBe(search + "&chat=c3");
  rerender(<ConversationsView />);
  expect(screen.queryByRole("button", { name: /Lucía/ })).toBeNull();
  fireEvent.click(button("Volver al tablero"));
  await waitFor(() => expect(location.search).toBe(search));
  rerender(<ConversationsView />);
  expect(button(/^Abrir conversación de Julia/)).toHaveFocus();
  expect(cards()).toHaveLength(1);
});

it("separa homónimos por ID y limita la selección al proyecto actual", async () => {
  const groups = uploads();
  groups[0].conversations[0].review!.assignee_name = "Carla";
  const { rerender } = mount(groups, "?project=p1&reviewer=user-carla");
  expect(
    await screen.findByRole("button", { name: /^Abrir conversación de Julia/ }),
  ).toBeVisible();
  expect(cards()).toHaveLength(1);
  expect(
    screen.getByLabelText("Avance · Carla · user-carla"),
  ).toHaveTextContent("0 de 1 revisadas");
  fireEvent.change(
    screen.getByRole("combobox", { name: "Filtrar por proyecto" }),
    {
      target: { value: "p2" },
    },
  );
  expect(location.search).toBe("?project=p2");
  rerender(<ConversationsView />);
  expect(button(/^Abrir conversación de Eva/)).toBeVisible();
  expect(cards()).toHaveLength(1);
});

it("si el responsable ya no está disponible, conserva el filtro hasta que se quite", async () => {
  mount(uploads(), "?reviewer=anterior");
  expect(await screen.findByText(/Responsable no disponible\./)).toBeVisible();
  expect(cards()).toHaveLength(0);
  fireEvent.click(button("Limpiar filtros"));
  expect(cards()).toHaveLength(4);
});

it("separa las revisiones de un integrante anterior de las que nunca se asignaron", async () => {
  const [group] = uploads();
  const review = {
    ...own,
    assignee_id: null,
    assignee_name: null,
    can_move: false,
  };
  group.conversations.push(
    chat("c5", "Marta", { ...review, id: "rev_5", previous_assignee: false }),
    chat("c6", "Laura", {
      ...review,
      id: "rev_6",
      previous_assignee: true,
      stage: "done",
    }),
  );
  mount([group], "?reviewer=unassigned");
  await screen.findByRole("button", { name: /^Abrir conversación de Marta/ });
  expect(cards()).toHaveLength(1);
  fireEvent.keyDown(button(/^Filtrar por responsable/), { key: "Enter" });
  fireEvent.click(
    await screen.findByRole("menuitemradio", {
      name: /^Integrante anterior, 1 de 1 revisadas/,
    }),
  );
  expect(location.search).toBe("?reviewer=former");
  expect(cards()).toHaveLength(1);
  expect(button(/^Abrir conversación de Laura/)).toBeVisible();
  expect(screen.getByText("Responsable · Integrante anterior")).toBeVisible();
});

it("Sin asignar excluye conversaciones sin revisión y no se activa con una API anterior", async () => {
  const [group] = uploads();
  group.conversations.push(
    chat("c5", "Marta", {
      ...own,
      id: "rev_5",
      assignee_id: null,
      assignee_name: null,
      can_move: false,
    }),
  );
  const { unmount } = mount([group], "?reviewer=unassigned");
  expect(
    await screen.findByRole("button", { name: /^Abrir conversación de Marta/ }),
  ).toBeVisible();
  expect(cards()).toHaveLength(1);
  unmount();
  for (const { review } of group.conversations) {
    if (review) delete review.assignee_id;
  }
  mount([group], "?reviewer=unassigned");
  await screen.findByRole("button", { name: "Por revisar 3" });
  expect(
    screen.queryByRole("button", { name: /^Filtrar por responsable/ }),
  ).toBeNull();
  expect(cards()).toHaveLength(3);
});

it("intersecta proyecto, búsqueda, guardadas y alerta explícita, independientemente del puntaje", async () => {
  mount(uploads(), "?project=p1");
  fireEvent.click(await screen.findByRole("button", { name: "Todas 3" }));
  expect(screen.getByRole("link", { name: "Ver proyecto" })).toHaveAttribute(
    "href",
    "/projects/p1?tab=conversaciones",
  );
  fireEvent.click(button("Guardar Lucía"));
  fireEvent.click(button("Guardar Julia"));
  fireEvent.click(button("Guardadas"));
  expect(cards()).toHaveLength(2);
  fireEvent.change(screen.getByRole("searchbox"), {
    target: { value: "DEVOLUCION" },
  });
  fireEvent.click(button("Con alertas"));
  expect(cards()).toHaveLength(1);
  expect(button(/^Abrir conversación de Lucía/)).toHaveTextContent("95");
  expect(button("Todas 1")).toHaveAttribute("aria-pressed", "true");
  fireEvent.change(screen.getByRole("searchbox"), {
    target: { value: "Julia" },
  });
  expect(screen.getByText("Sin alertas para estos filtros")).toBeVisible();
  fireEvent.click(button("Limpiar filtros"));
  expect(cards()).toHaveLength(4);
  fireEvent.click(button("Con alertas"));
  expect(cards()).toHaveLength(1);
  expect(button(/^Abrir conversación de Lucía/)).toBeVisible();
});

it("conserva la guardada al volver y la aísla por usuario y organización", async () => {
  const first = mount();
  fireEvent.click(await screen.findByRole("button", { name: "Guardar Lucía" }));
  first.unmount();
  const { client } = mount();
  await screen.findByRole("button", { name: "Quitar de guardadas Lucía" });
  fireEvent.click(button("Guardadas"));
  expect(cards()).toHaveLength(1);
  for (const [userId, orgId] of [
    ["carla", "norte"],
    ["bruno", "sur"],
  ]) {
    client.setQueryData(["me"], { userId, orgId });
    expect(
      await screen.findByText("Sin guardadas para estos filtros"),
    ).toBeVisible();
    client.setQueryData(["me"], { userId: "bruno", orgId: "norte" });
    await screen.findByRole("button", { name: "Quitar de guardadas Lucía" });
  }
  fireEvent.click(button("Quitar de guardadas Lucía"));
  expect(cards()).toHaveLength(0);
});

it("solo habilita mover la propia y actualiza el tablero tras el PATCH versionado", async () => {
  const { request } = mount();
  fireEvent.click(await screen.findByRole("button", { name: "Todas 4" }));
  expect(screen.getAllByRole("combobox", { name: /^Estado de / })).toHaveLength(
    1,
  );
  const select = screen.getByRole("combobox", { name: "Estado de Lucía" });
  fireEvent.change(select, { target: { value: "doing" } });
  await waitFor(() => expect(button("En revisión 2")).toBeVisible());
  const writes = request.mock.calls.filter(([, init]) => init.method);
  expect(writes).toHaveLength(1);
  const [url, init] = writes[0];
  expect(new URL(url, location.origin).pathname).toBe(
    "/api/v1/audits/aud_1/reviews/rev_1",
  );
  expect(init.method).toBe("PATCH");
  expect(JSON.parse(String(init.body))).toEqual({ version: 7, stage: "doing" });
});

it("abre el Kanban de la auditoría indicada por la tarjeta", async () => {
  const { client, rerender, request } = mount();
  const link = await screen.findByRole("link", {
    name: "Abrir Kanban de Lucía",
  });
  const href = link.getAttribute("href")!;
  expect(href).toBe("/projects/p1?tab=auditorias&audit=aud_1&view=kanban");
  const audit = {
    id: "aud_1",
    name: "Auditoría de ventas",
    status: "active",
    report: { conversations: [] },
  };
  client.setQueryData(["audits", "p1"], [audit]);
  client.setQueryData(["audit", "aud_1"], audit);
  client.setQueryData(["conversations", "p1"], { items: [] });
  client.setQueryData(["reviews", "aud_1"], {
    cards: [],
    members: [],
    canDistribute: false,
  });
  window.history.pushState(null, "", href);
  rerender(<ProjectDetailView projectId="p1" />);
  expect(screen.getByRole("tab", { name: "Kanban" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  expect(screen.getByRole("heading", { name: audit.name })).toBeVisible();
  expect(screen.getByLabelText("Progreso de revisión")).toBeVisible();
  expect(request.mock.calls.some(([, init]) => init.method)).toBe(false);
});

it("prepara solo el chat elegido y no inicia la auditoría al abrir el proyecto", async () => {
  const groups = uploads();
  const { client, rerender, request } = mount(groups);
  const link = await screen.findByRole("link", {
    name: "Preparar auditoría de Leo",
  });
  const href = link.getAttribute("href")!;
  expect(href).toBe("/projects/p1?tab=conversaciones&compose=c2");
  client.setQueryData(["conversations", "p1"], {
    items: groups[0].conversations,
  });
  client.setQueryData(["audits", "p1"], []);
  client.setQueryData(["uploads", "p1"], []);
  client.setQueryData(["supervisors", "p1"], []);
  client.setQueryData(["llm-keys"], []);
  window.history.pushState(null, "", href);
  rerender(<ProjectDetailView projectId="p1" />);
  await waitFor(() => expect(button("Correr auditoría (1)")).toBeEnabled());
  expect(screen.getByRole("checkbox", { name: /Leo/ })).toBeChecked();
  expect(screen.getByRole("checkbox", { name: /Lucía/ })).not.toBeChecked();
  expect(request.mock.calls.some(([, init]) => init.method)).toBe(false);
});

it("pagina las tarjetas y busca también fuera de la página visible", async () => {
  const [group] = uploads();
  group.conversations = Array.from({ length: 579 }, (_, i) =>
    chat("chat" + i, "Contacto " + i, null),
  );
  mount([group]);
  const next = await screen.findByRole("button", { name: "Página siguiente" });
  expect(cards()).toHaveLength(32);
  fireEvent.click(next);
  expect(screen.getByRole("status")).toHaveTextContent("33–64 de 579");
  fireEvent.change(screen.getByRole("searchbox"), {
    target: { value: "Contacto 578" },
  });
  expect(screen.getByRole("status")).toHaveTextContent("1–1 de 1");
  expect(button(/^Abrir conversación de Contacto 578/)).toBeVisible();
});

it("con datos anteriores no inventa auditorías ni deriva al proyecto equivocado si hay homónimos", async () => {
  const [group] = uploads();
  delete group.project_id;
  group.conversations = [chat("c1", "Luz", undefined)];
  group.conversations[0].score = 0;
  const { client } = mount([group]);
  expect(
    await screen.findByRole("link", { name: "Ver auditorías de Luz" }),
  ).toHaveAttribute("href", "/projects/p1?tab=auditorias");
  client.setQueryData(
    ["projects"],
    [
      { publicId: "p1", name: "Ventas" },
      { publicId: "p2", name: "Ventas" },
    ],
  );
  await waitFor(() => expect(screen.queryByRole("link")).toBeNull());
  expect(button(/^Abrir conversación de Luz/)).toBeVisible();
});

it("abre la corrida indicada sin atribuir al chat una evaluación posterior", async () => {
  const { client } = mount(uploads(), "?chat=c1");
  client.setQueryData(["audit", "aud_1"], {
    id: "aud_1",
    name: "Entrega anterior",
    status: "active",
    report: { conversations: [] },
  });
  client.setQueryData(["conversation", "c1"], {
    messages: [],
    evaluation: { evaluatedAt: "2026-01-04", summary: "Conclusión posterior" },
  });
  expect(
    await screen.findByRole("button", { name: "Volver al tablero" }),
  ).toBeVisible();
  expect(screen.getByText(/Auditoría · Entrega anterior/)).toBeVisible();
  expect(screen.getByText("Evaluación pendiente")).toBeVisible();
  expect(screen.queryByText("Conclusión posterior")).toBeNull();
});

it("distingue una alerta desconocida de una evaluación sin alertas en el proyecto elegido", async () => {
  mount(uploads(), "?project=p2");
  fireEvent.click(await screen.findByRole("button", { name: "Todas 1" }));
  fireEvent.click(button("Con alertas"));
  expect(screen.getByText("Sin alertas confirmadas")).toBeVisible();
  expect(
    screen.getByText(/1 conversación sin resultado de alertas/),
  ).toBeVisible();
  fireEvent.click(button("Con alertas"));
  expect(screen.queryByText(/sin resultado de alertas/)).toBeNull();
  expect(cards()).toHaveLength(1);
});

it("conserva el enlace al Kanban sin ofrecer cambios ni auditorías al lector", async () => {
  mount(uploads(), "", "reader");
  expect(
    await screen.findByRole("link", { name: "Abrir Kanban de Lucía" }),
  ).toBeVisible();
  expect(screen.queryByRole("link", { name: /Preparar auditoría/ })).toBeNull();
  expect(
    screen.queryByRole("combobox", { name: /Estado de Lucía/ }),
  ).toBeNull();
});

it("incluye integrantes sin tarjetas al elegir proyecto y excluye observadores", async () => {
  mount(uploads(), "?project=p1");
  fireEvent.keyDown(
    await screen.findByRole("button", { name: /Filtrar por responsable/ }),
    { key: "Enter" },
  );
  const person = await screen.findByRole("menuitemradio", {
    name: /^Rocío, 0 de 0/,
  });
  expect(screen.queryByRole("menuitemradio", { name: /Lucas/ })).toBeNull();
  fireEvent.click(person);
  expect(await screen.findByText("Sin asignaciones")).toBeVisible();
  expect(cards()).toHaveLength(0);
});
