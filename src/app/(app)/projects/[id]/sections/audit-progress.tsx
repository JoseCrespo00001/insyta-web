import { Loader2 } from "lucide-react";
import type { Audit } from "@/lib/projects/types";

export function auditFailure({ provider, errorMessage }: Audit) {
  if (
    /fallback/i.test(errorMessage ?? "") &&
    /key|clave/i.test(errorMessage ?? "")
  )
    return "Falló el proveedor alternativo. Se desconoce el motivo del fallo inicial.";
  // Las corridas históricas no pueden volver a usar proveedores retirados.
  if (provider && provider !== "deepseek" && provider !== "reglas-local")
    return "El proveedor de esta corrida ya no está disponible. Creá una nueva auditoría con DeepSeek.";
  if (/API key/i.test(errorMessage ?? ""))
    return "Revisá la clave de DeepSeek en Perfil → Proveedores de IA.";
  return errorMessage || "La auditoría no se completó.";
}

export function AuditProgress({ audit }: { audit: Audit }) {
  const { conversationCount: total, evaluatedCount: done } = audit;
  const known =
    Number.isInteger(total) &&
    total > 0 &&
    Number.isInteger(done) &&
    done >= 0 &&
    done <= total;
  if (audit.status === "failed")
    return known ? (
      <p className="text-sm font-semibold tabular-nums">
        {done} de {total} evaluadas antes del fallo
      </p>
    ) : null;
  const phase = !known
    ? "Auditoría en curso"
    : done === 0
      ? "Preparando la auditoría"
      : done === total
        ? "Generando el informe"
        : "Procesando conversaciones";
  return (
    <div
      role="status"
      aria-atomic="true"
      className="min-w-0 flex-1 space-y-2 text-sm"
    >
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <strong className="flex items-center gap-2">
          <Loader2
            aria-hidden
            className="size-4 shrink-0 motion-safe:animate-spin"
          />
          {phase}
        </strong>
        {known && (
          <span className="font-semibold tabular-nums">
            {done} de {total} evaluadas
          </span>
        )}
      </div>
      <progress
        className="block h-2 w-full accent-brand-text"
        aria-label="Conversaciones evaluadas"
        max={known ? total : undefined}
        value={known ? done : undefined}
      />
    </div>
  );
}
