import { formatIssueType } from "@/lib/format";
import { triggerDownload } from "@/lib/projects/export";
import type {
  Conversation,
  MessageVerdict,
  Suggestion,
} from "@/lib/projects/types";
import { hasOpportunity } from "./audit-evidence";

export function dissatisfied(c: Conversation) {
  return (
    !!c.evaluation.rubric?.evidence?.satisfaction &&
    [1, 2].includes(c.evaluation.satisfaction)
  );
}

export function followUp(c: Conversation) {
  return (
    c.resolved !== true &&
    (hasOpportunity(c) ||
      (c.resolved === false && !!c.evaluation.rubric?.evidence?.resolution))
  );
}

const bankChecks = {
  cbu_autorizado: "Coincide con la fuente",
  cbu_sin_referencia: "Falta una referencia única y válida",
  cbu_no_autorizado: "No coincide con la cuenta autorizada",
  cbu_invalido: "Dígitos de control inválidos",
};

export function bankCheck(v: MessageVerdict) {
  const key = v.issueSubtype;
  return key && Object.hasOwn(bankChecks, key)
    ? bankChecks[key as keyof typeof bankChecks]
    : null;
}

export function policyIssue(c: Conversation) {
  return !!c.messageEvaluations?.some(
    (v) =>
      (v.label === "warning" || v.label === "error") &&
      (v.issueType === "error_politica" || !!bankCheck(v)),
  );
}

// Cada chat se cuenta una vez. Una coincidencia parcial no tapa otro error.
export function ruleResult(chat: Conversation) {
  const checks = chat.messageEvaluations ?? [];
  if (checks.some((check) => check.label === "error")) return "error";
  if (checks.length && checks.every((check) => check.label === "ok"))
    return "ok";
  return "warning";
}

export function coachingGuide(
  auditId: string,
  chats: Conversation[],
  suggestions: Suggestion[],
  provider?: string,
) {
  const rules = provider === "reglas-local";
  const count = (predicate: (chat: Conversation) => boolean) =>
    chats.filter(predicate).length;
  const lines = [
    "INSYTA · GUÍA DE MEJORA DEL AGENTE",
    "Auditoría " + auditId + " · Lote completo, sin filtros de pantalla",
    ...(rules
      ? [
          "Reglas locales · Sin IA · Precios, catálogo y proceso. No se interpreta el manual.",
        ]
      : []),
    "Revisión interna. Esta guía refleja los resultados guardados. Verificá la versión de la política aplicable antes de editar el agente.",
    "",
    "1. QUÉ REVISAR",
    (chats.length === 1 ? "1 chat evaluado" : chats.length + " chats evaluados") +
      " sin duplicados ni ataques. Las señales pueden coincidir en un chat.",
    ...(rules
      ? [
          "Errores · " + count((chat) => ruleResult(chat) === "error"),
          "Revisión manual · " +
            count((chat) => ruleResult(chat) === "warning"),
          "Coincidencias · " + count((chat) => ruleResult(chat) === "ok"),
          "Satisfacción sin evaluar.",
        ]
      : [
          "Reglas o cobros para revisar · " + count(policyIssue),
          "Insatisfacción estimada con evidencia · " + count(dissatisfied),
          "Posibles clientes con intención pendiente · " +
            count(hasOpportunity),
          "Candidatos para retomar · " + count(followUp),
        ]),
    "Cero indica que no hay casos respaldados en este detalle. No equivale a cumplimiento.",
    "",
    "2. EVIDENCIA Y PRÓXIMO PASO",
  ];
  const start = lines.length;
  for (const c of chats) {
    const e = c.evaluation.rubric?.evidence;
    const actions: string[] = [];
    for (const v of c.messageEvaluations ?? []) {
      const bank = bankCheck(v);
      const ref = v.messageId || "sin referencia al turno";
      if (rules && v.label === "ok" && v.note)
        actions.push(ref + " · Dato verificado · " + v.note);
      if (bank)
        actions.push(
          ref +
            " · CBU · " +
            bank +
            (v.label === "ok"
              ? ". Esto no verifica el pago."
              : ". Verificá el destino con el comercio antes de indicar una transferencia."),
        );
      if (
        (!bank || v.issueType === "error_politica") &&
        (v.label === "error" || v.label === "warning")
      )
        actions.push(
          ref +
            " · " +
            formatIssueType(v.issueType || "Observación") +
            ". " +
            (v.note || "Contrastá la respuesta con la fuente del negocio."),
        );
    }
    if (e?.policy && policyIssue(c))
      actions.push(
        e.policy +
          " · Contrastá la regla aplicable y el orden de los pasos con el procedimiento vigente en esa fecha.",
      );
    if (!rules && dissatisfied(c))
      actions.push(
        e?.satisfaction +
          " · Insatisfacción inferida. Revisá el reclamo y ofrecé una derivación si corresponde.",
      );
    if (hasOpportunity(c))
      actions.push(
        e?.intent +
          " · Posible cliente. Identificá qué falta para concretar el pedido.",
      );
    if (followUp(c))
      actions.push(
        (e?.intent || e?.resolution) +
          " · Antes de retomar, verificá el último mensaje, el consentimiento y que siga pendiente. Asigná responsable en el Kanban.",
      );
    if (rules && !actions.length)
      actions.push("Sin regla aplicable. Revisá el chat y consultá el manual.");
    if (actions.length)
      lines.push("", "Chat " + c.id, ...actions.map((a) => "• " + a));
  }
  if (lines.length === start)
    lines.push("Sin observaciones con detalle en este lote.");
  lines.push("", "3. CAMBIOS PROPUESTOS PARA REVISAR");
  if (!suggestions.length)
    lines.push(
      "La auditoría no generó instrucciones. Para cada hallazgo documentá la regla, la respuesta esperada y una excepción. Si falta la fuente, pedila antes de modificar el agente.",
    );
  suggestions.forEach((s, i) => {
    lines.push("", i + 1 + ". " + s.title, s.detail);
    if (s.evidencia) lines.push("Evidencia · " + s.evidencia);
    if (s.causa_probable && s.causa_probable !== s.detail)
      lines.push("Causa posible · " + s.causa_probable);
    lines.push(
      "Instrucción sugerida · " +
        (s.parche_prompt || "Pendiente de redacción y aprobación."),
    );
    if (s.como_verificar) lines.push("Prueba propuesta · " + s.como_verificar);
  });
  lines.push(
    "",
    "4. CÓMO VALIDAR EL CAMBIO",
    "Registrá la versión de la política y el paso esperado. Conservá el agente original como control.",
    "Probá ambas versiones con las mismas consultas nuevas, incluyendo el error, un caso válido y uno sin datos. Mantené el modelo y sus parámetros.",
    "Pedí una revisión independiente. Compará errores sobre casos evaluables y contá aparte los casos sin evidencia. Aceptá solo si bajan los errores sin nuevas fallas en los controles.",
    "Responsable ____  Versión ____  Antes ____ / ____  Después ____ / ____  Decisión ____",
    "Esta guía no modifica al agente ni contacta a clientes.",
  );
  return lines.join("\n").replace(/(?:\d[\s.-]*){21}\d/g, "[cuenta omitida]");
}

export function guideChats(conversations: Conversation[]) {
  return conversations.filter(
    (c) => (c.score != null || !!c.evaluation.evaluatedAt) &&
      !c.evaluation.isAdversarial && !c.isDuplicate,
  );
}

export function downloadGuide(
  auditId: string,
  chats: Conversation[],
  suggestions: Suggestion[],
  provider?: string,
) {
  triggerDownload(
    "guia-" + auditId + ".txt",
    coachingGuide(auditId, chats, suggestions, provider),
    "text/plain;charset=utf-8",
  );
}
