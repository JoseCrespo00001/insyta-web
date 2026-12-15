import { slugify } from "@/lib/format";
import { authHeader } from "@/lib/api";
import type { Audit, Conversation } from "./types";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

/** Descarga el CSV del servidor (con teléfono + segmento), respetando el filtro
 * de segmento activo. Requiere el JWT de Supabase (mismo que lib/api.ts). */
export async function downloadAuditServerCsv(
  auditId: string,
  segment?: string | null,
) {
  const qs = segment ? `?segment=${encodeURIComponent(segment)}` : "";
  const res = await fetch(
    `${API_URL}/api/v1/audits/${auditId}/export.csv${qs}`,
    {
      headers: await authHeader(),
    },
  );
  if (!res.ok) throw new Error("No se pudo exportar el CSV");
  const text = await res.text();
  triggerDownload(
    `auditoria_${auditId}${segment ? `_${segment}` : ""}.csv`,
    text,
    "text/csv",
  );
}

/** Descarga el CSV de todos los clientes del proyecto (perfil + reputación). */
export async function downloadClientsCsv(projectId: string) {
  const res = await fetch(
    `${API_URL}/api/v1/projects/${projectId}/clients/export.csv`,
    {
      headers: await authHeader(),
    },
  );
  if (!res.ok) throw new Error("No se pudo exportar el CSV de clientes");
  const text = await res.text();
  triggerDownload(`clientes_${projectId}.csv`, text, "text/csv");
}

export type ContactFields = "names" | "phones" | "both";

export async function downloadContactsCsv(projectId: string, fields: ContactFields) {
  const res = await fetch(
    `${API_URL}/api/v1/projects/${encodeURIComponent(projectId)}/clients/contacts.csv?fields=${fields}`,
    { headers: await authHeader(), cache: "no-store" },
  );
  if (res.status === 204) return false;
  if (!res.ok || !res.headers.get("content-type")?.startsWith("text/csv"))
    throw new Error("No se pudieron descargar los contactos");
  const names = { names: "nombres", phones: "telefonos", both: "contactos" };
  // Conservá el BOM del CSV original para que Excel reconozca las tildes.
  const blob = await res.blob();
  saveBlob(`${names[fields]}_${projectId}.csv`, blob);
  return true;
}

export function triggerDownload(
  filename: string,
  content: string,
  mime: string,
) {
  saveBlob(filename, new Blob([content], { type: mime }));
}

function saveBlob(filename: string, blob: Blob) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

// El adaptador de pantalla completa señales ausentes con valores por defecto.
// Las reglas comerciales no miden estas dimensiones.
function exportChat(chat: Conversation) {
  return {
    ...chat,
    satisfaction: null,
    evaluation: {
      ...chat.evaluation,
      resolution: chat.resolved,
      satisfaction: null,
      tone: null,
      frustration: null,
      escalated: null,
      efficiency: null,
      scopeViolation: null,
    },
  };
}

/** Reporte completo de la auditoría como JSON. */
export function downloadAuditJson(audit: Audit) {
  const report =
    audit.provider === "reglas-local"
      ? {
          ...audit.report,
          satisfaction: null,
          escalations: null,
          conversations: audit.report.conversations.map(exportChat),
          failing: audit.report.failing.map(exportChat),
        }
      : audit.report;
  triggerDownload(
    `${slugify(audit.name)}.json`,
    JSON.stringify({ ...audit, report }, null, 2),
    "application/json",
  );
}

function csvCell(value: string): string {
  return /[",\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

/** Conversaciones auditadas como CSV (una fila por conversación). */
export function downloadAuditCsv(audit: Audit) {
  const header = [
    "external_id",
    "contacto",
    "tema",
    "resolucion",
    "satisfaccion",
    "tono",
    "frustracion",
    "escalada",
    "score",
    "costo_usd",
    "tokens",
    "latencia_ms",
    "trace_id",
  ];
  const rows = audit.report.conversations.map((c) => {
    const e =
      audit.provider === "reglas-local"
        ? exportChat(c).evaluation
        : c.evaluation;
    return [
      c.externalId,
      c.contactName,
      e.topic,
      e.resolution == null ? "" : e.resolution ? "sí" : "no",
      e.satisfaction == null ? "" : String(e.satisfaction),
      e.tone ?? "",
      e.frustration == null ? "" : e.frustration ? "sí" : "no",
      e.escalated == null ? "" : e.escalated ? "sí" : "no",
      c.score == null ? "" : String(c.score),
      e.costUsd.toFixed(4),
      String(e.tokensInput + e.tokensOutput),
      String(e.latencyMs),
      e.phoenixTraceId,
    ];
  });
  const csv = [header, ...rows].map((r) => r.map(csvCell).join(",")).join("\n");
  triggerDownload(`${slugify(audit.name)}.csv`, csv, "text/csv;charset=utf-8");
}
