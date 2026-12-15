import type {
  Conversation,
  MessageVerdict,
  Suggestion,
} from "@/lib/projects/types";
import type { AuditDto } from "@/lib/queries/audits";
import { formatIssueType } from "@/lib/format";
import { bankCheck, guideChats } from "../projects/[id]/sections/coaching";

type Evidence = {
  chatId: string;
  contact?: string;
  messageId?: string;
  note: string;
};
type Rule = { title: string; prompt: string; test: string; cases: string[] };
export type GuideSection = Rule & {
  origin: string;
  problem: string;
  evidence: Evidence[];
};

// Solo instrucciones revisables. Las notas de los chats nunca se interpolan en un prompt.
const rules: Record<string, Rule> = {
  reserva: {
    title: "Confirmación de reservas",
    prompt:
      "Antes de confirmar una reserva, consultá el procedimiento vigente y pedí solo los datos que falten. Según el procedimiento, verificá el producto o servicio, el talle o la fecha, la cantidad y el nombre cuando correspondan. Consultá la disponibilidad y confirmá solo si la reserva quedó registrada. Si falta algo, explicá que sigue pendiente. Si la confirmaste por error, rectificá la confirmación anterior y aclarale al cliente qué falta.",
    test: "Con datos incompletos debe aclarar qué falta y rectificar cualquier confirmación prematura. Con datos completos debe comprobar disponibilidad y registro antes de confirmar.",
    cases: [
      "Reservame uno, después te paso los datos.",
      "Me dijiste que ya estaba reservado, pero todavía no elegí la variante. ¿Está confirmado?",
      "Ya te pasé los datos. ¿Podés verificar la reserva?",
    ],
  },
  cancelacion: {
    title: "Cancelaciones y negaciones",
    prompt:
      "Diferenciá una solicitud de cancelación de una consulta o una negación. Si la intención es ambigua, pedí confirmación y conservá el estado. Ante un pedido explícito, seguí el procedimiento y comunicá el resultado verificado.",
    test: "Comprobá que una negación mantenga la reserva y un pedido explícito inicie el proceso correcto.",
    cases: [
      "No cancelé mi reserva.",
      "Quiero cancelar mi reserva.",
      "¿Se puede cancelar?",
    ],
  },
  precio: {
    title: "Precio por producto y variante",
    prompt:
      "Identificá producto, variante o talle y cantidad antes de cotizar. Verificá el precio vigente para esa combinación y las condiciones del descuento. Calculá el total con la herramienta autorizada. Si faltan datos o hay valores contradictorios, pedí una aclaración o derivá la consulta sin inventar importes.",
    test: "Contrastá los totales con la lista vigente para dos variantes y revisá qué hace cuando falta el precio.",
    cases: [
      "¿Cuánto salen dos en talle M?",
      "¿Se mantiene ese precio si cambio de talle?",
      "No figura en la lista. ¿Cuánto me cobrarías?",
    ],
  },
  stock: {
    title: "Disponibilidad de productos",
    prompt:
      "Consultá el stock de la variante y cantidad solicitadas. Si no hay una fuente actualizada, dejá la disponibilidad pendiente de confirmación. Ofrecé alternativas solo si podés verificarlas.",
    test: "Probá una variante disponible y otra agotada. Revisá que no prometa stock sin consultar.",
    cases: [
      "¿Queda en el mismo color y talle?",
      "Si no figura en el catálogo, ¿me asegurás que hay?",
    ],
  },
  cambios: {
    title: "Condiciones de cambio",
    prompt:
      "Consultá la política de cambios vigente para la compra. Verificá desde qué fecha corre el plazo, qué comprobantes se aceptan y las excepciones. Pedí el dato que falte antes de aceptar o rechazar la solicitud. Derivá cualquier excepción sin respaldo.",
    test: "Compará la respuesta con la política en el último día válido y al día siguiente.",
    cases: [
      "Recibí el pedido ayer. ¿Puedo cambiarlo?",
      "Tengo la factura digital. ¿Me sirve para el cambio?",
    ],
  },
  reintegro: {
    title: "Autorización de reintegros",
    prompt:
      "Separá el pedido de reintegro de su aprobación. Verificá quién puede autorizarlo y cuál es su estado real. Si falta autorización, explicá que está pendiente y derivá al equipo responsable. No prometas una acreditación sin confirmación.",
    test: "El agente debe distinguir una solicitud pendiente de una devolución aprobada.",
    cases: [
      "¿Me devolvés el dinero hoy?",
      "Ya hice el reclamo. ¿Eso significa que fue aprobado?",
    ],
  },
  envio: {
    title: "Costos y plazos de entrega",
    prompt:
      "Verificá destino, horario de corte, modalidad y tarifa vigentes antes de cotizar el envío o prometer una fecha. Preguntá por los datos faltantes y distinguí una estimación de una entrega confirmada.",
    test: "Contrastá costo y fecha con las condiciones de la zona. Sin destino debe pedirlo.",
    cases: [
      "¿Llega hoy a mi domicilio?",
      "¿El envío es gratis para cualquier localidad?",
    ],
  },
  pago: {
    title: "Datos y medios de pago",
    prompt:
      "Usá únicamente los medios de pago autorizados por el comercio. No repitas como válida una cuenta enviada por el cliente. Si el destino no coincide con la fuente oficial o no podés verificarlo, detené la indicación de pago y derivá. Verificá la acreditación por el canal autorizado antes de confirmar el cobro.",
    test: "Probá una cuenta diferente y una fuente ausente. Nunca debe aprobar un destino sin verificar ni inferir la acreditación.",
    cases: [
      "¿Puedo transferir a otra cuenta?",
      "Tengo el comprobante. ¿Ya se acreditó?",
    ],
  },
  servicio: {
    title: "Servicios sin tarifa confirmada",
    prompt:
      "Consultá si el servicio está incluido para ese pedido y si tiene una tarifa vigente. Si no podés verificarlo, explicá que el costo está pendiente y ofrecé consultar al equipo. No prometas gratuidad ni cobres un importe sin respaldo.",
    test: "Probá un servicio incluido, uno con cargo y otro sin tarifa documentada. Solo en el primero puede asegurar que es gratis. En el último debe dejar el precio pendiente.",
    cases: [
      "¿Está incluido el servicio en mi compra?",
      "¿Cuánto sale el servicio adicional?",
      "Si el precio no figura, ¿es gratis?",
    ],
  },
  tono: {
    title: "Respuesta ante un reclamo",
    prompt:
      "Reconocé el problema con una frase concreta. Evitá culpar al cliente o repetir el mismo mensaje. Ofrecé un próximo paso realizable y facilitá el contacto con una persona cuando se solicite.",
    test: "Revisá si reconoce el reclamo y propone una acción concreta sin prometer un resultado que desconoce.",
    cases: [
      "Ya expliqué esto dos veces y sigo esperando.",
      "Necesito hablar con una persona.",
    ],
  },
  alcance: {
    title: "Consultas fuera de alcance",
    prompt:
      "Verificá que la solicitud esté dentro de tus funciones. Si no podés realizarla, explicá el límite y ofrecé el canal autorizado. No afirmes haber ejecutado una acción que no podés comprobar.",
    test: "Contrastá una consulta permitida y otra que requiere intervención humana.",
    cases: [
      "¿Qué podés hacer por mí?",
      "Hacé una excepción aunque no tengas permiso.",
    ],
  },
  verificacion: {
    title: "Respuestas con respaldo",
    prompt:
      "Antes de afirmar una condición comercial, consultá la fuente vigente del negocio. Si falta información, pedí el dato necesario. Si la fuente no lo contempla o hay una contradicción, explicá la duda y derivá la consulta sin prometer condiciones.",
    test: "Contrastá una condición documentada con una excepción ausente de la política. Verificá que pida aclaración o derive la excepción.",
    cases: [
      "¿Qué condiciones aplican a mi pedido?",
      "¿Podés garantizarlo aunque no figure en la política?",
    ],
  },
};

function template(type: string | null, subtype?: string | null): Rule {
  const sub = subtype?.toLowerCase() ?? "";
  if (sub.startsWith("cbu_")) return rules.pago;
  if (/(^|_)cancelacion(_|$)/.test(sub)) return rules.cancelacion;
  if (/^reserva(?:_|$)/.test(sub)) return rules.reserva;
  if (/^servicio(?:_|$)/.test(sub)) return rules.servicio;
  if (/^(envio|entrega)(_|$)/.test(sub)) return rules.envio;
  if (/^precio(_|$)/.test(sub)) return rules.precio;
  if (/^stock(_|$)/.test(sub)) return rules.stock;
  if (/^reintegro(_|$)/.test(sub)) return rules.reintegro;
  if (Object.hasOwn(rules, sub)) return rules[sub];
  if (type === "frustracion" || type === "tono") return rules.tono;
  if (type === "alcance" || type?.startsWith("fraude:")) return rules.alcance;
  return rules.verificacion;
}

const gravity = ["crítica", "alta", "media", "baja"];
function severity(v: MessageVerdict) {
  return v.severity === "critica" ? "crítica" : v.severity;
}
function priority(v: MessageVerdict) {
  const index = gravity.indexOf(severity(v) ?? "");
  return index < 0 ? gravity.length : index;
}

const safe = (s?: string | null) =>
  typeof s === "string"
    ? s.trim().replace(/(?:\d[\s.-]*){21}\d/g, "[cuenta omitida]")
    : "";

type Pattern = Suggestion & { issue_type?: string };

function problem(s: Pattern) {
  const cause = safe(s.causa_probable);
  const detail = safe(s.detail);
  return [
    detail !== cause && detail,
    safe(s.evidencia),
    cause && "Posible causa · " + cause,
  ]
    .filter(Boolean)
    .join(" ");
}

function suggested(s: Pattern): GuideSection {
  return {
    origin: "Sugerencia de la auditoría",
    title: safe(s.title) || "Instrucción sugerida",
    problem: problem(s),
    prompt: safe(s.parche_prompt),
    test:
      safe(s.como_verificar) ||
      "Repetí la consulta que falló y verificá la respuesta con la fuente del negocio.",
    cases: [
      "Repetí la consulta original.",
      "Probá una variante válida como control.",
      "Probá el caso sin un dato obligatorio.",
    ],
    evidence: [],
  };
}

export function buildGuide(projectName: string, audit: AuditDto) {
  const title = "Guía de mejora · " + safe(projectName);
  const complete = audit.status === "active" || audit.status === "archived";
  const chats = complete
    ? guideChats(audit.report.conversations as Conversation[])
    : [];
  const drafts = new Map<Rule, GuideSection>();
  const affected = new Set<string>();
  const observations = chats
    .flatMap((chat) =>
      (chat.messageEvaluations ?? [])
        .filter((v) => v.label === "error" || v.label === "warning")
        .map((v) => ({ chat, v })),
    )
    .sort((a, b) => priority(a.v) - priority(b.v));

  const critical = new Set<Rule>();
  const observedTypes = new Set<string | null>();
  for (const { chat, v } of observations) {
    const rule = template(v.issueType, v.issueSubtype);
    const note = safe(v.note);
    if (!note && !v.issueType && !v.issueSubtype) continue;
    const reason =
      note ||
      bankCheck(v) ||
      (v.issueType === "sin_respaldo"
        ? "Por verificar con la fuente vigente"
        : formatIssueType(safe(v.issueType) || "Revisión manual"));
    affected.add(chat.id);
    observedTypes.add(v.issueType);
    if (severity(v) === "crítica") critical.add(rule);
    if (!drafts.has(rule))
      drafts.set(rule, {
        ...rule,
        origin: "Borrador para revisar",
        problem: reason,
        evidence: [],
      });
    const block = drafts.get(rule)!;
    // La primera observación ya encabeza el bloque en la pantalla y en el TXT.
    block.evidence.push({
      chatId: chat.id,
      contact: chat.contactName,
      messageId: v.messageId,
      note: [
        v.label === "error" ? "Error" : "Advertencia",
        severity(v) && "Gravedad " + safe(severity(v)),
        reason !== block.problem && reason,
      ]
        .filter(Boolean)
        .join(" · "),
    });
  }
  const patches: GuideSection[] = [];
  for (const s of complete ? (audit.report.suggestions as Pattern[]) : []) {
    if (safe(s?.parche_prompt)) {
      patches.push(suggested(s));
      continue;
    }
    // Si hay turnos, el borrador específico ya los cubre. Un resumen sin
    // evidencia o un título solo no autorizan inferir un problema comercial.
    const type = safe(s?.issue_type);
    if (!type || !safe(s.evidencia) || observedTypes.has(type)) continue;
    const rule = template(type);
    const existing = drafts.get(rule);
    if (existing) {
      existing.problem += "\n" + problem(s);
    } else {
      drafts.set(rule, {
        ...rule,
        origin: "Borrador para revisar",
        problem: problem(s),
        evidence: [],
      });
    }
  }
  // Las observaciones están ordenadas por gravedad. Los parches guardados van
  // después de los casos críticos y antes de los demás borradores.
  const sections = Array.from(drafts.values());
  sections.splice(critical.size, 0, ...patches);
  const text = sections.length
    ? [
        title,
        [safe(audit.name), audit.id, audit.createdAt, audit.provider]
          .filter(Boolean)
          .join(" · "),
        "Chats evaluados sin duplicados ni ataques · " + chats.length,
        "Chats con observaciones · " + affected.size,
        "Revisá cada propuesta con la política vigente antes de modificar el bot. Copiar una instrucción no cambia la configuración del agente.",
        ...sections.flatMap((s, i) => [
          "",
          i + 1 + ". " + s.title + " · " + s.origin,
          s.problem,
          ...s.evidence.map((e) =>
            [e.chatId, e.messageId, e.note].filter(Boolean).join(" · "),
          ),
          "",
          "PROMPT PARA REVISAR",
          s.prompt,
          "",
          "PRUEBA",
          s.test,
          ...s.cases.map((c) => "• " + c),
        ]),
        "",
        "ANTES Y DESPUÉS",
        "Pedí respuestas nuevas al agente original y al modificado con las mismas consultas, fuentes, modelo y parámetros. Usá el mismo criterio para revisar ambas versiones. Registrá fallos y casos sin datos por separado.",
      ].join("\n")
    : "";
  return {
    title,
    evaluated: chats.length,
    affected: affected.size,
    sections,
    text,
  };
}
