import type { Judgment, ValidationResult } from "@/lib/queries/improvements";
import type { GuideSection } from "./guide";

export const labels = {
  cumple: "Cumple",
  falla: "Falla",
  sin_evidencia: "Sin evidencia",
};

export function outcome({ before, after }: ValidationResult) {
  if (before.verdict === "sin_evidencia" || after.verdict === "sin_evidencia")
    return "Sin evidencia";
  if (before.verdict === after.verdict) return "Sin cambio";
  return after.verdict === "cumple" ? "Mejora" : "Retroceso";
}

export type Batch = {
  requested: number;
  started: string;
  results: (ValidationResult & { contact?: string })[];
  error?: { conversationId: string; messageId: string; reason: string };
};

export function summary({ results, error }: Batch) {
  const comparable = results.filter((r) => outcome(r) !== "Sin evidencia");
  const total = comparable.length;
  function rate(side: "before" | "after") {
    const n = comparable.filter((r) => r[side].verdict === "cumple").length;
    return total
      ? n + " de " + total + " (" + Math.round((100 * n) / total) + "%)"
      : "Sin pares comparables";
  }
  return {
    before: rate("before"),
    after: rate("after"),
    counts: [
      ...(["Mejora", "Retroceso", "Sin cambio", "Sin evidencia"] as const).map(
        (label) =>
          label + " · " + results.filter((r) => outcome(r) === label).length,
      ),
      "Error · " + Number(!!error),
    ],
  };
}

function judgmentText(j: Judgment) {
  return [
    labels[j.verdict],
    j.reason,
    j.source && j.quote && j.source + " · «" + j.quote + "»",
  ]
    .filter(Boolean)
    .join(" · ");
}

export function report(
  project: string,
  auditId: string,
  section: GuideSection,
  batch: Batch,
) {
  const { results, requested, error } = batch;
  const stats = summary(batch);
  const hideAccount = (text: string) =>
    text.replace(/(?:\d[ .-]*){21}\d/g, "[cuenta omitida]");
  return [
    "Validación simulada · " + section.title,
    "Inicio · " + batch.started,
    "Proyecto " + project + " · Auditoría " + auditId,
    "Instrucción · " + hideAccount(section.prompt),
    "Criterio · " + hideAccount(section.test),
    "Resultados · " +
      results.length +
      " de " +
      requested +
      " turnos solicitados",
    "Cumplimiento entre pares comparables · Original " +
      stats.before +
      " · Simulación " +
      stats.after,
    stats.counts.join("   /   "),
    "Se evaluaron ambas respuestas con las fuentes disponibles al validar. La prueba no modifica el bot ni demuestra una mejora en producción.",
    ...(results.length
      ? ["Versión de fuentes · " + results[0].sourceVersion]
      : []),
    ...results.flatMap((r, i) => [
      "",
      "Turno " +
        (i + 1) +
        " · " +
        outcome(r) +
        " · " +
        r.conversationId +
        " · " +
        r.messageId,
      "Modelo · " + r.model + " · Fuentes · " + r.sourceNames.join(", "),
      hideAccount(r.contact || "Cliente") + " · " + hideAccount(r.customer),
      "Original · " + hideAccount(r.original),
      hideAccount(judgmentText(r.before)),
      "Simulación · " + hideAccount(r.proposed),
      hideAccount(judgmentText(r.after)),
    ]),
    ...(error
      ? [
          "",
          "Error · " +
            error.conversationId +
            " · " +
            error.messageId +
            " · " +
            error.reason,
        ]
      : []),
  ].join("\n");
}
