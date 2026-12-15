import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { SupervisorManager } from "./supervisor-manager";
import { guides } from "./supervisor-guides";

const hooks = vi.hoisted(() => ({
  me: vi.fn(),
  projects: vi.fn(),
  supervisors: vi.fn(),
  create: vi.fn(),
  update: vi.fn(),
  remove: vi.fn(),
}));

vi.mock("@/lib/queries", () => ({
  useProjects: hooks.projects,
  useMe: hooks.me,
  useSupervisors: hooks.supervisors,
  useCreateSupervisor: (project: string) => ({
    mutateAsync: (body: unknown) => hooks.create(project, body),
  }),
  useUpdateSupervisor: () => ({ mutateAsync: hooks.update }),
  useDeleteSupervisor: () => ({ mutateAsync: hooks.remove }),
}));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const saved = {
  id: "sup_a",
  name: "Atención",
  attachedKeys: ["precios"],
  attachedData: { precios: { sopa: 900 } },
  knowledgeBase: "Pedir zona de entrega",
  defaultObjective: "ventas",
  defaultFreeText: "¿Hay cobertura?",
  defaultEmphasis: ["tono"],
};
const projects = [
  { publicId: "p1", name: "Centro" },
  { publicId: "p2", name: "Norte" },
];

beforeEach(() => {
  vi.resetAllMocks();
  hooks.me.mockReturnValue({ data: { role: "owner" } });
  hooks.projects.mockReturnValue({ data: projects });
  hooks.supervisors.mockImplementation((project: string) => ({
    data: project === "p1" ? [saved] : [],
  }));
});

function click(name: string) {
  fireEvent.click(screen.getByRole("button", { name }));
}

function changeProject(id: string) {
  fireEvent.change(screen.getByLabelText("Proyecto"), {
    target: { value: id },
  });
}

function attach(name: string, text: string) {
  fireEvent.change(screen.getByLabelText("Fuentes de referencia"), {
    target: { files: [{ name, text: async () => text }] },
  });
}

it.each(guides)(
  "crea un borrador de $title sin publicar el ejemplo",
  async (guide) => {
    render(<SupervisorManager />);
    click("Usar guía de " + guide.title);
    expect(screen.getByLabelText("Nombre")).toHaveValue(guide.name);
    const question = screen.getByLabelText<HTMLTextAreaElement>(
      "Preguntas y criterios de revisión",
    );
    expect(question.value).toContain(guide.question);
    expect(question.value).toContain("insatisfacción");
    expect(question.value).toContain("Sin plazo, dejalo por definir");
    expect(screen.getByLabelText("CBU de cobro autorizados")).toHaveValue("");
    expect(screen.getByLabelText("Pasos obligatorios")).toHaveValue("");
    expect(screen.getByLabelText("Pasos obligatorios")).toHaveAttribute(
      "placeholder",
      guide.steps,
    );
    expect(hooks.create).not.toHaveBeenCalled();
    expect(hooks.update).not.toHaveBeenCalled();
    expect(
      screen.getByRole("button", { name: "Nuevo supervisor" }),
    ).toBeDisabled();
    click("Crear supervisor");
    await screen.findByText("Del supervisor al reporte");
    expect(hooks.create).toHaveBeenCalledWith("p1", {
      name: guide.name,
      attachedData: null,
      knowledgeBase: null,
      defaultObjective: guide.objective,
      defaultEmphasis: guide.emphasis,
      defaultFreeText: expect.stringContaining(guide.criterion),
    });
    expect(hooks.update).not.toHaveBeenCalled();
  },
);

it("distingue precio unitario, total y moneda en el borrador de Gastronomía", () => {
  render(<SupervisorManager />);
  click("Usar guía de Gastronomía");

  expect(screen.getByLabelText("Nombre")).toHaveValue("Menú y entregas");
  const criteria = screen.getByLabelText<HTMLTextAreaElement>(
    "Preguntas y criterios de revisión",
  );
  expect(criteria.value).toContain(
    "¿Cuánto sale el menú del día y llega a mi barrio?",
  );
  expect(criteria.value).toContain(
    "Si falta la dirección, verificá que el agente pida la zona antes de prometer la entrega.",
  );
  expect(criteria.value).toContain(
    "Compará el precio unitario con el menú vigente para el mismo producto y en la misma moneda.",
  );
  expect(criteria.value).toContain(
    "Verificá el total según el precio unitario, la cantidad y los cargos documentados.",
  );
  expect(criteria.value).toContain(
    "Si falta la moneda o algún dato necesario para comparar, dejá el importe por verificar.",
  );
  expect(screen.getByLabelText("Manual de atención")).toHaveValue("");
  expect(screen.queryAllByRole("button", { name: /^Quitar / })).toHaveLength(0);
  expect(hooks.create).not.toHaveBeenCalled();
  expect(hooks.update).not.toHaveBeenCalled();

  const edited = `${criteria.value}\nConfirmá el horario de entrega.`;
  fireEvent.change(criteria, { target: { value: edited } });
  expect(criteria).toHaveValue(edited);
});

it("separa los borradores, respeta la edición y enlaza el proyecto elegido", async () => {
  render(<SupervisorManager />);
  click("Editar Atención");
  fireEvent.change(screen.getByLabelText("Nombre"), {
    target: { value: "Mi manual" },
  });
  changeProject("p2");
  expect(
    screen.getByRole("link", { name: "Elegir conversaciones" }),
  ).toHaveAttribute("href", "/projects/p2?tab=conversaciones");
  expect(screen.getByRole("link", { name: "Ver auditorías" })).toHaveAttribute(
    "href",
    "/projects/p2?tab=auditorias",
  );
  click("Usar guía de Indumentaria");
  changeProject("p1");
  expect(screen.getByLabelText("Nombre")).toHaveValue("Mi manual");
  click("Guardar cambios");
  await screen.findByText("Del supervisor al reporte");
  expect(hooks.update).toHaveBeenCalledWith({
    id: saved.id,
    name: "Mi manual",
    attachedData: saved.attachedData,
    knowledgeBase: saved.knowledgeBase,
    defaultObjective: saved.defaultObjective,
    defaultEmphasis: saved.defaultEmphasis,
    defaultFreeText: saved.defaultFreeText,
  });
  changeProject("p2");
  expect(screen.getByLabelText("Nombre")).toHaveValue(
    "Talles y disponibilidad",
  );
  click("Cancelar");
  expect(hooks.create).not.toHaveBeenCalled();
});

it("no reemplaza fuentes repetidas ni mezcla adjuntos inválidos", async () => {
  render(<SupervisorManager />);
  click("Editar Atención");
  attach("PRECIOS.json", '{"sopa":2000}');
  expect(await screen.findByRole("alert")).toHaveTextContent("Ya existe");
  attach("otro.json", "{");
  await waitFor(() =>
    expect(screen.getByRole("alert")).toHaveTextContent("formato JSON"),
  );
  attach("zonas.json", '["centro"]');
  await screen.findByRole("button", { name: "Quitar zonas" });
  expect(hooks.update).not.toHaveBeenCalled();
  click("Guardar cambios");
  await screen.findByText("Del supervisor al reporte");
  expect(hooks.update).toHaveBeenCalledWith(
    expect.objectContaining({
      attachedData: { ...saved.attachedData, zonas: ["centro"] },
    }),
  );
});

it("conserva el borrador al fallar el guardado y permite reintentar", async () => {
  hooks.create.mockRejectedValueOnce(new Error("fallo sintético"));
  render(<SupervisorManager />);
  click("Usar guía de Otro rubro");
  click("Crear supervisor");
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Conservamos tu borrador",
  );
  expect(screen.getByLabelText("Nombre")).toHaveValue("Consultas y reservas");
  click("Crear supervisor");
  await screen.findByText("Del supervisor al reporte");
  expect(hooks.create).toHaveBeenCalledTimes(2);
});

it("distingue carga, falta de proyectos y errores de acceso al listado", () => {
  hooks.projects.mockReturnValue({ isLoading: true });
  const view = render(<SupervisorManager />);
  expect(screen.getByRole("status")).toHaveTextContent("Cargando proyectos");
  hooks.projects.mockReturnValue({ data: [] });
  view.rerender(<SupervisorManager />);
  expect(screen.getByRole("link", { name: "Ir a Proyectos" })).toHaveAttribute(
    "href",
    "/projects",
  );
  const retry = vi.fn();
  hooks.projects.mockReturnValue({ data: projects });
  hooks.supervisors.mockReturnValue({ error: new Error(), refetch: retry });
  view.rerender(<SupervisorManager />);
  click("Reintentar");
  expect(retry).toHaveBeenCalledOnce();
  expect(screen.queryByText("Elegí una guía para empezar")).toBeNull();
});

it("avisa cuando el modelo recibiría una referencia incompleta", async () => {
  const view = render(<SupervisorManager />);
  click("Nuevo supervisor");
  hooks.projects.mockReturnValue({ data: [...projects].reverse() });
  view.rerender(<SupervisorManager />);
  expect(screen.getByLabelText("Proyecto")).toHaveValue("p1");
  attach("manual.json", JSON.stringify({ info: "a".repeat(4000) }));
  expect(await screen.findByRole("status")).toHaveTextContent(
    "supera el límite",
  );
  click("Quitar manual");
  expect(screen.queryByText(/supera el límite/)).toBeNull();
  expect(hooks.create).not.toHaveBeenCalled();
});

it("distingue proyectos homónimos en opciones, borradores y acceso al reporte", () => {
  hooks.projects.mockReturnValue({
    data: projects.map((project) => ({ ...project, name: "Centro" })),
  });
  render(<SupervisorManager />);
  const selector = screen.getByLabelText("Proyecto");
  expect(selector).toHaveDisplayValue("Centro · p1");
  expect(screen.getByRole("option", { name: "Centro · p2" })).toHaveValue("p2");
  click("Editar Atención");
  expect(
    screen.getByRole("heading", { name: "Editar supervisor · Centro · p1" }),
  ).toBeVisible();
  fireEvent.change(screen.getByLabelText("Nombre"), {
    target: { value: "Manual Centro 1" },
  });
  changeProject("p2");
  expect(selector).toHaveDisplayValue("Centro · p2");
  expect(screen.getByText(/En Centro · p2, seleccioná/)).toBeVisible();
  expect(screen.getByRole("link", { name: "Ver auditorías" })).toHaveAttribute(
    "href",
    "/projects/p2?tab=auditorias",
  );
  click("Nuevo supervisor");
  expect(
    screen.getByRole("heading", { name: "Nuevo supervisor · Centro · p2" }),
  ).toBeVisible();
  expect(screen.getByLabelText("Nombre")).toHaveValue("");
  changeProject("p1");
  expect(screen.getByLabelText("Nombre")).toHaveValue("Manual Centro 1");
  expect(hooks.create).not.toHaveBeenCalled();
  expect(hooks.update).not.toHaveBeenCalled();
});

it("señala el borrador del otro proyecto hasta descartarlo", () => {
  render(<SupervisorManager />);
  click("Editar Atención");
  changeProject("p2");
  expect(screen.getByRole("option", { name: /Borrador/ })).toHaveValue("p1");
  changeProject("p1");
  click("Cancelar");
  expect(screen.queryByRole("option", { name: /Borrador/ })).toBeNull();
});

it("abre el proyecto de la auditoría y guarda solo las preguntas elegidas", async () => {
  render(<SupervisorManager initialProject="p2" />);
  expect(screen.getByLabelText("Proyecto")).toHaveValue("p2");
  click("Usar guía de Posventa");
  expect(
    screen.getByRole("checkbox", { name: "Satisfacción estimada" }),
  ).toBeChecked();
  expect(
    screen.getByRole("checkbox", { name: "Políticas del negocio" }),
  ).toBeChecked();
  fireEvent.click(screen.getByRole("checkbox", { name: "Tono" }));
  fireEvent.click(
    screen.getByRole("checkbox", { name: "Oportunidades de venta" }),
  );
  click("Crear supervisor");
  await screen.findByText(/Volvé a Nueva auditoría/);
  expect(hooks.create).toHaveBeenCalledWith(
    "p2",
    expect.objectContaining({
      defaultObjective: "soporte",
      defaultEmphasis: [
        "resolucion",
        "frustracion",
        "satisfaccion",
        "escalacion",
        "politica",
        "upsell",
      ],
      knowledgeBase: null,
      attachedData: null,
    }),
  );
});

it("evita guardar en el primer proyecto al abrir un destino sin acceso", () => {
  render(<SupervisorManager initialProject="otro" />);
  expect(screen.getByRole("alert")).toHaveTextContent("proyecto solicitado");
  expect(
    screen.getByRole("button", { name: "Nuevo supervisor" }),
  ).toBeDisabled();
  expect(hooks.supervisors).not.toHaveBeenCalledWith("p1");
  changeProject("p2");
  expect(screen.getByLabelText("Proyecto")).toHaveValue("p2");
});

it("ofrece ejemplos solo en borradores nuevos y deja las fuentes vacías", () => {
  render(<SupervisorManager />);
  click("Nuevo supervisor");
  click("Reservas");
  expect(screen.getByLabelText("Nombre")).toHaveValue("Reservas pendientes");
  const input = screen.getByLabelText<HTMLTextAreaElement>(
    "Preguntas y criterios de revisión",
  );
  expect(input.value).toContain("«Reservame» y «Resérvame»");
  expect(screen.getByLabelText("Manual de atención")).toHaveValue("");
  expect(
    screen.queryByRole("button", { name: "Seguimiento comercial" }),
  ).toBeNull();
  expect(hooks.create).not.toHaveBeenCalled();
});

it("un lector ve los supervisores y ejemplos sin controles de escritura", () => {
  hooks.me.mockReturnValue({ data: { role: "viewer" } });
  render(<SupervisorManager />);
  expect(screen.getByRole("heading", { name: "Atención" })).toBeVisible();
  expect(
    screen.queryByRole("button", {
      name: /^(Editar |Eliminar |Usar guía de |Nuevo supervisor)/,
    }),
  ).toBeNull();
});

// Mismos bloques sintéticos que en tests/test_validator_cbu.py de la API.
const validCbu = "0170099222000006779737";

function fill(label: string, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}

it("guarda la fuente de cobro como texto y los pasos en orden junto al catálogo", async () => {
  render(<SupervisorManager />);
  click("Usar guía de Seguimiento comercial");
  fill("CBU de cobro autorizados", validCbu + "\n" + validCbu);
  fill("Pasos obligatorios", " Confirmar monto\n\nFacilitar el pago ");
  attach("precios.json", '{"sopa":900}');
  await screen.findByRole("button", { name: "Quitar precios" });
  click("Crear supervisor");
  await screen.findByText("Del supervisor al reporte");
  expect(hooks.create).toHaveBeenCalledWith(
    "p1",
    expect.objectContaining({
      attachedData: {
        ...saved.attachedData,
        proceso: {
          cbu_autorizados: [validCbu],
          pasos_obligatorios: ["Confirmar monto", "Facilitar el pago"],
        },
      },
    }),
  );
});

it("bloquea formatos incorrectos y errores en ambos verificadores sin mostrar el CBU", () => {
  render(<SupervisorManager />);
  click("Usar guía de Reservas");
  const save = screen.getByRole("button", { name: "Crear supervisor" });
  const cbu = screen.getByLabelText("CBU de cobro autorizados");
  for (const invalid of [
    "123",
    "a" + validCbu.slice(1),
    validCbu.slice(0, 7) + "3" + validCbu.slice(8),
    validCbu.slice(0, -1) + "9",
  ]) {
    fill("CBU de cobro autorizados", validCbu + "\n" + invalid);
    expect(cbu).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByRole("alert")).toHaveTextContent("línea 2");
    expect(screen.getByRole("alert")).not.toHaveTextContent(invalid);
    expect(save).toBeDisabled();
  }
  fill("CBU de cobro autorizados", "");
  expect(save).toBeEnabled();
  expect(hooks.create).not.toHaveBeenCalled();
});

it("edita y quita listas sin repetirlas ni sobrescribir datos del proyecto", async () => {
  const attachedData = {
    ...saved.attachedData,
    cobros: {
      moneda: "ARS",
      cbu_autorizados: [validCbu],
      pasos_obligatorios: ["Pedir zona", "Confirmar envío"],
    },
  };
  hooks.supervisors.mockReturnValue({
    data: [{ ...saved, attachedData, attachedKeys: Object.keys(attachedData) }],
  });
  render(<SupervisorManager />);
  click("Editar Atención");
  expect(screen.getByLabelText("CBU de cobro autorizados")).toHaveValue(
    validCbu,
  );
  expect(screen.getByLabelText("Pasos obligatorios")).toHaveValue(
    "Pedir zona\nConfirmar envío",
  );
  expect(
    screen.queryByRole("button", { name: "Quitar cbu_autorizados" }),
  ).toBeNull();
  attach("alternativo.json", '{"cbu_autorizados":["otro"]}');
  expect(await screen.findByRole("alert")).toHaveTextContent("Ya existe");
  fill("CBU de cobro autorizados", "");
  fill("Pasos obligatorios", "Confirmar envío");
  click("Guardar cambios");
  await screen.findByText("Del supervisor al reporte");
  expect(hooks.update).toHaveBeenCalledWith(
    expect.objectContaining({
      attachedData: {
        ...saved.attachedData,
        cobros: { moneda: "ARS", pasos_obligatorios: ["Confirmar envío"] },
      },
    }),
  );
});

it("preserva una fuente anterior de otro formato hasta que se quite explícitamente", async () => {
  const attachedData = {
    ...saved.attachedData,
    proceso: { pasos_obligatorios: { zona: "centro" } },
  };
  hooks.supervisors.mockReturnValue({
    data: [{ ...saved, attachedData, attachedKeys: Object.keys(attachedData) }],
  });
  render(<SupervisorManager />);
  click("Editar Atención");
  expect(screen.getByLabelText("Pasos obligatorios")).toBeDisabled();
  click("Guardar cambios");
  await screen.findByText("Del supervisor al reporte");
  expect(hooks.update).toHaveBeenCalledWith(
    expect.objectContaining({ attachedData }),
  );
});

it("rechaza valores numéricos en JSON y conserva otras claves al editar la lista importada", async () => {
  render(<SupervisorManager />);
  click("Usar guía de Indumentaria");
  attach("empresa.json", '{"cbu_autorizados":[123]}');
  expect(await screen.findByRole("alert")).toHaveTextContent("lista de textos");
  attach("empresa.json", '{"cbu_autorizados":[""]}');
  expect(await screen.findByRole("alert")).toHaveTextContent("lista de textos");
  attach(
    "empresa.json",
    JSON.stringify({
      sede: "Centro",
      cbu_autorizados: [validCbu],
    }),
  );
  await screen.findByRole("button", { name: "Quitar empresa" });
  expect(screen.getByLabelText("CBU de cobro autorizados")).toHaveValue(
    validCbu,
  );
  fill("CBU de cobro autorizados", "");
  click("Crear supervisor");
  await screen.findByText("Del supervisor al reporte");
  expect(hooks.create).toHaveBeenCalledWith(
    "p1",
    expect.objectContaining({
      attachedData: { empresa: { sede: "Centro" } },
    }),
  );
});

it("respeta un archivo proceso.json anterior con una lista independiente", async () => {
  render(<SupervisorManager />);
  click("Editar Atención");
  attach("proceso.json", '["Regla anterior"]');
  await screen.findByRole("button", { name: "Quitar proceso" });
  fill("CBU de cobro autorizados", validCbu);
  fill("Pasos obligatorios", "Confirmar el total");
  click("Guardar cambios");
  await screen.findByText("Del supervisor al reporte");
  expect(hooks.update).toHaveBeenCalledWith(
    expect.objectContaining({
      attachedData: {
        ...saved.attachedData,
        proceso: ["Regla anterior"],
        proceso_2: {
          cbu_autorizados: [validCbu],
          pasos_obligatorios: ["Confirmar el total"],
        },
      },
    }),
  );
});

it("limita los pasos según el JSON compacto sin contar los CBU y permite corregirlos", () => {
  render(<SupervisorManager />);
  click("Usar guía de Seguimiento comercial");
  expect(screen.getByText(/personas con acceso al proyecto/)).toBeVisible();
  expect(screen.getByText(/22 dígitos seguidos/)).toBeVisible();
  fill("CBU de cobro autorizados", validCbu);
  const step = "🟢".repeat(
    4000 - JSON.stringify({ pasos_obligatorios: [""] }).length,
  );
  const save = screen.getByRole("button", { name: "Crear supervisor" });
  fill("Pasos obligatorios", step + "ab");
  expect(screen.getByRole("alert")).toHaveTextContent("proceso.json");
  expect(screen.getByRole("alert")).toHaveTextContent("2 caracteres");
  expect(screen.getByLabelText("Pasos obligatorios")).toHaveAttribute(
    "aria-invalid",
    "true",
  );
  expect(save).toBeDisabled();
  fill("Pasos obligatorios", step);
  expect(screen.queryByRole("alert")).toBeNull();
  expect(screen.queryByText(/supera el límite/)).toBeNull();
  expect(save).toBeEnabled();
});

it("cuenta también los datos adjuntos en el mismo archivo que los pasos", async () => {
  render(<SupervisorManager />);
  click("Editar Atención");
  attach(
    "empresa.json",
    JSON.stringify({
      reglas: "a".repeat(3960),
      pasos_obligatorios: ["Confirmar el monto"],
    }),
  );
  expect(await screen.findByRole("alert")).toHaveTextContent("empresa.json");
  expect(
    screen.getByRole("button", { name: "Guardar cambios" }),
  ).toBeDisabled();
  click("Quitar empresa");
  expect(screen.getByRole("button", { name: "Guardar cambios" })).toBeEnabled();
});
