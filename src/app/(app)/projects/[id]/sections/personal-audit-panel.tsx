import * as React from "react";
import Link from "next/link";
import { ArrowUpRight, ChevronDown, ScanSearch } from "lucide-react";
import { apiFetch } from "@/lib/api";
import type { ConversationDetail } from "@/lib/queries";
import {
  analyzePersonal,
  personalReference,
  type PersonalResult,
} from "@/lib/projects/personal-audit";
import type { Conversation } from "@/lib/projects/types";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";

type Row = { id: string; value: PersonalResult; extra: number };
type Run = {
  rows: Row[];
  total: number;
  errors: number;
  status: "Leyendo" | "Finalizado" | "Detenido";
};
const fmt = (value: number) => value.toLocaleString("es-AR");
const signals = {
  pending: {
    name: "Sin respuesta",
    test: (v: PersonalResult) => v.questions > v.replied,
  },
  late: { name: "Más de 24 h", test: (v: PersonalResult) => v.late > 0 },
  tone: {
    name: "Con tono identificado",
    test: (v: PersonalResult) => v.tone !== "indeterminado",
  },
  feedback: {
    name: "Con valoración",
    test: (v: PersonalResult) => v.satisfaction !== "indeterminada",
  },
  all: { name: "Todos", test: () => true },
};

export function PersonalAuditPanel({
  chats,
  projectId,
}: {
  chats: Conversation[];
  projectId: string;
}) {
  const [open, setOpen] = React.useState(false);
  const [run, setRun] = React.useState<Run>();
  const [filter, setFilter] = React.useState<keyof typeof signals>("pending");
  const [limit, setLimit] = React.useState(15);
  const abort = React.useRef<AbortController | null>(null);
  React.useEffect(
    () => () => {
      abort.current?.abort();
      abort.current = null;
    },
    [],
  );
  const inbox = chats.filter((c) => c.platform === "instagram");
  if (!inbox.length || process.env.NODE_ENV !== "development") return null;
  const busy = run?.status === "Leyendo";
  async function start() {
    if (
      abort.current ||
      !["127.0.0.1", "localhost"].includes(location.hostname)
    )
      return;
    const api = new URL(
      process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000",
      location.origin,
    );
    if (!["localhost", "127.0.0.1"].includes(api.hostname)) {
      setRun({ rows: [], total: inbox.length, errors: 0, status: "Detenido" });
      return;
    }
    const controller = new AbortController();
    abort.current = controller;
    const rows: Row[] = [];
    const ref = { ...personalReference, workshopCode: null };
    let cursor = 0,
      errors = 0;
    const publish = (status: Run["status"]) => {
      if (abort.current === controller)
        setRun({ rows: [...rows], total: inbox.length, errors, status });
    };
    publish("Leyendo");
    async function worker() {
      while (!controller.signal.aborted && cursor < inbox.length) {
        const chat = inbox[cursor++];
        try {
          const detail = await apiFetch<ConversationDetail>(
            "/api/v1/conversations/" + encodeURIComponent(chat.id),
            { signal: controller.signal, cache: "no-store" },
          );
          if (controller.signal.aborted) return;
          if (
            detail.public_id !== chat.id ||
            detail.platform !== "instagram" ||
            detail.messages.length !== chat.messageCount
          )
            throw new Error("Listado desactualizado");
          const value = analyzePersonal(detail.messages, ref);
          const comparison = analyzePersonal(detail.messages, {
            ...ref,
            hours: 1,
          });
          rows.push({
            id: chat.id,
            value,
            extra: comparison.late - value.late,
          });
        } catch {
          if (controller.signal.aborted) return;
          if (++errors >= 3) controller.abort();
        }
        if ((rows.length + errors) % 10 === 0) publish("Leyendo");
      }
    }
    await Promise.all([worker(), worker(), worker()]);
    rows.sort(
      (a, b) =>
        b.value.questions -
          b.value.replied -
          (a.value.questions - a.value.replied) ||
        b.value.late - a.value.late ||
        a.id.localeCompare(b.id),
    );
    publish(controller.signal.aborted ? "Detenido" : "Finalizado");
    if (abort.current === controller) abort.current = null;
  }
  const rows = run?.rows ?? [];
  const total = (field: "questions" | "replied" | "late" | "messages") =>
    rows.reduce((n, r) => n + r.value[field], 0);
  const pending = total("questions") - total("replied");
  const visible = rows.filter((r) => signals[filter].test(r.value));
  const labels = new Map(inbox.map((c) => [c.id, c.contactName]));
  return (
    <Card className="space-y-4 p-4 sm:p-5">
      <button
        className="flex w-full items-center gap-3 rounded-xl text-left"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
      >
        <span className="grid size-11 shrink-0 place-items-center rounded-full bg-secondary text-secondary-foreground">
          <ScanSearch aria-hidden className="size-5" />
        </span>
        <span className="flex-1">
          <strong className="block text-lg">Auditoría personal</strong>
          <span className="text-sm text-muted-foreground">
            Instagram · {fmt(inbox.length)} chats · Solo en este dispositivo
          </span>
        </span>
        <ChevronDown
          aria-hidden
          className={cn("size-5", open && "rotate-180")}
        />
      </button>
      {open && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="max-w-2xl text-sm">
              <p>
                ¿Qué preguntas quedaron sin respuesta? ¿Qué tono usó la cuenta?
                ¿Hubo una valoración explícita?
              </p>
              <p className="mt-1 text-muted-foreground">
                Reglas {personalReference.version} · Sin proveedor de IA. El
                reporte se descarta al salir de Auditorías.
              </p>
            </div>
            <Button onClick={busy ? () => abort.current?.abort() : start}>
              {busy
                ? "Detener"
                : run
                  ? "Repetir análisis"
                  : "Analizar en local"}
            </Button>
          </div>
          {run && (
            <div role="status" className="space-y-1 text-sm font-semibold">
              <p>
                {run.status} · {rows.length} de {run.total} chats analizados ·{" "}
                {run.errors} fallidos · {fmt(total("messages"))} mensajes
              </p>
              {busy && (
                <progress
                  className="w-full accent-brand-text"
                  max={run.total}
                  value={rows.length + run.errors}
                />
              )}
              {run.status === "Detenido" && (
                <p>
                  Resultado parcial. Verificá la conexión a la API local y
                  recargá antes de reintentar.
                </p>
              )}
            </div>
          )}
          {run && !busy && rows.length > 0 && (
            <>
              <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
                {(
                  [
                    ["Turnos con pregunta", total("questions")],
                    ["Sin respuesta posterior", pending],
                    ["Respondidos después de 24 h", total("late")],
                    [
                      "Chats con valoración",
                      rows.filter((r) => signals.feedback.test(r.value)).length,
                    ],
                  ] as const
                ).map(([label, n], i) => (
                  <div
                    key={label}
                    className={cn(
                      "rounded-[20px] p-4",
                      i === 1
                        ? "bg-secondary text-secondary-foreground"
                        : i === 0
                          ? "bg-primary text-primary-foreground"
                          : "bg-muted",
                    )}
                  >
                    <p className="text-sm font-bold">{label}</p>
                    <p className="mt-2 text-3xl font-bold tabular-nums">
                      {fmt(n)}
                    </p>
                  </div>
                ))}
              </div>
              <p className="text-sm">
                Se agrupan preguntas consecutivas con signos. La primera
                intervención posterior cuenta como respuesta aunque no resuelva
                la consulta. El silencio no indica satisfacción.
              </p>
              <details className="rounded-2xl bg-muted px-4">
                <summary className="cursor-pointer py-3 font-bold">
                  Comparar referencias · 24 h y 1 h
                </summary>
                <p className="pb-4 text-sm">
                  Con un umbral de 1 h aparecen{" "}
                  {fmt(rows.reduce((n, r) => n + r.extra, 0))} demoras
                  adicionales en {rows.filter((r) => r.extra > 0).length} chats.
                  Es una prueba de sensibilidad. Las 24 h son orientativas y no
                  representan un compromiso de respuesta.
                </p>
              </details>
              <div className="flex flex-wrap gap-1">
                {(Object.keys(signals) as Array<keyof typeof signals>).map(
                  (k) => (
                    <Button
                      key={k}
                      size="sm"
                      variant={filter === k ? "secondary" : "outline"}
                      aria-pressed={filter === k}
                      onClick={() => {
                        setFilter(k);
                        setLimit(15);
                      }}
                    >
                      {signals[k].name} ·{" "}
                      {rows.filter((r) => signals[k].test(r.value)).length}
                    </Button>
                  ),
                )}
              </div>
              <div className="space-y-2">
                {!visible.length && (
                  <p className="text-sm">Sin chats para este filtro.</p>
                )}
                {visible.slice(0, limit).map(({ id, value: v }) => (
                  <details className="rounded-2xl border p-3" key={id}>
                    <summary className="cursor-pointer py-2 text-sm [overflow-wrap:anywhere]">
                      <strong>{labels.get(id)}</strong> · {v.replied}/
                      {v.questions} con respuesta · Tono {v.tone} · Satisfacción{" "}
                      {v.satisfaction}
                    </summary>
                    <div className="max-h-52 overflow-y-auto py-2 text-sm">
                      {v.evidence.length
                        ? v.evidence.map(({ turn, reason }, i) => (
                            <p key={i}>
                              Mensaje {turn} · {reason}
                            </p>
                          ))
                        : "Evidencia insuficiente."}
                    </div>
                    <Button asChild variant="outline" size="sm">
                      <Link
                        href={`/projects/${encodeURIComponent(projectId)}?tab=conversaciones&chat=${encodeURIComponent(id)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        prefetch={false}
                      >
                        Abrir chat en otra pestaña <ArrowUpRight />
                      </Link>
                    </Button>
                  </details>
                ))}
                {visible.length > limit && (
                  <Button
                    variant="outline"
                    onClick={() => setLimit(limit + 15)}
                  >
                    Ver más
                  </Button>
                )}
              </div>
            </>
          )}
        </>
      )}
    </Card>
  );
}
