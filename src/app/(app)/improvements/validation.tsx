"use client";

import { useEffect, useId, useRef, useState } from "react";
import { ChevronDown, Download, ListChecks } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { ApiError } from "@/lib/api";
import { triggerDownload } from "@/lib/projects/export";
import { slugify } from "@/lib/format";
import { validateImprovement, type Judgment } from "@/lib/queries/improvements";
import type { GuideSection } from "./guide";
import { simulationFailure, simulationTurns } from "./simulation";
import {
  type Batch,
  labels,
  outcome,
  report,
  summary,
} from "./validation-summary";

function Answer({
  title,
  text,
  judgment,
}: {
  title: string;
  text: string;
  judgment: Judgment;
}) {
  return (
    <div className="min-w-0 space-y-2">
      <h5 className="flex flex-wrap items-center justify-between gap-2 font-bold">
        {title}
        <span
          className={
            judgment.verdict === "falla"
              ? "text-critical-text"
              : judgment.verdict === "cumple"
                ? "text-brand-text"
                : "text-muted-foreground"
          }
        >
          {labels[judgment.verdict]}
        </span>
      </h5>
      <p className="whitespace-pre-wrap rounded-2xl rounded-tr-sm bg-background p-4 text-base">
        {text}
      </p>
      <p>{judgment.reason}</p>
      {judgment.source && judgment.quote && (
        <blockquote className="border-l-2 pl-3 text-muted-foreground">
          «{judgment.quote}» · {judgment.source}
        </blockquote>
      )}
    </div>
  );
}

function Results({ batch }: { batch: Batch }) {
  const stats = summary(batch);
  return (
    <>
      <div className="rounded-2xl bg-secondary p-4 text-secondary-foreground">
        <p className="font-bold">Cumplimiento en pares comparables</p>
        <div className="my-2 grid gap-2 text-base font-bold sm:grid-cols-2">
          <span>Original · {stats.before}</span>
          <span>Simulación · {stats.after}</span>
        </div>
        <ul className="flex flex-wrap gap-x-4 gap-y-1">
          {stats.counts.map((text) => (
            <li key={text}>{text}</li>
          ))}
        </ul>
      </div>
      {batch.results.map((r, i) => (
        <details className="border-t" key={r.messageId} open={i === 0}>
          <summary className="cursor-pointer py-3 font-bold">
            Turno {i + 1} · {outcome(r)} · {r.contact || r.conversationId} ·{" "}
            {r.messageId}
          </summary>
          <div className="space-y-3">
            <div className="rounded-2xl rounded-tl-sm bg-muted p-4">
              <strong>Cliente</strong>
              <p className="whitespace-pre-wrap text-base">{r.customer}</p>
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              <Answer
                title="Antes · Original"
                text={r.original}
                judgment={r.before}
              />
              <Answer
                title="Después · Simulación"
                text={r.proposed}
                judgment={r.after}
              />
            </div>
            <p className="text-muted-foreground">
              {r.model} · Fuentes consultadas · {r.sourceNames.join(", ")}
            </p>
          </div>
        </details>
      ))}
    </>
  );
}

type Props = { project: string; auditId: string; section: GuideSection };
export function Validation({ project, auditId, section }: Props) {
  const warningId = useId();
  const [expanded, setExpanded] = useState(false);
  const [count, setCount] = useState(1);
  const [batch, setBatch] = useState<Batch>();
  const [state, setState] = useState<"idle" | "running" | "stopping">("idle");
  const active = useRef<AbortController | null>(null);
  useEffect(() => () => active.current?.abort(), []);
  const turns = simulationTurns(section).slice(0, 5);
  if (!turns.length) return null;
  const busy = state !== "idle";
  const instruction = section.prompt.trim();
  const criterion = section.test.trim();
  const selected = Math.min(turns.length, count);
  const valid =
    !!instruction &&
    instruction.length <= 4000 &&
    !!criterion &&
    criterion.length <= 1000;

  async function start() {
    if (active.current || !valid) return;
    const control = new AbortController();
    active.current = control;
    setState("running");
    let current: Batch = {
      started: new Date().toISOString(),
      requested: selected,
      results: [],
    };
    setBatch(current);
    // Solo se detienen los siguientes turnos. El turno en vuelo puede estar facturado.
    for (const { messageId, chatId: conversationId, contact } of turns.slice(
      0,
      selected,
    )) {
      if (control.signal.aborted) break;
      try {
        const next = await validateImprovement(project, auditId, {
          conversationId,
          messageId,
          instruction,
          criterion,
        });
        const first = current.results[0];
        if (
          first &&
          (first.sourceVersion !== next.sourceVersion ||
            first.model !== next.model)
        ) {
          throw new ApiError(
            409,
            "Cambió el modelo o la versión de las fuentes. Se excluyó el turno y se detuvo la prueba.",
          );
        }
        current = {
          ...current,
          results: [...current.results, { ...next, contact }],
        };
        setBatch(current);
      } catch (cause) {
        const reason = simulationFailure(cause);
        setBatch({
          ...current,
          error: {
            conversationId,
            messageId,
            reason:
              typeof reason === "string"
                ? reason
                : "Configurá la clave de DeepSeek en Perfil → Proveedores de IA.",
          },
        });
        break;
      }
    }
    active.current = null;
    setState("idle");
  }

  return (
    <section className="col-span-full min-w-0 space-y-3 border-t pt-4 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <h4 className="mr-auto flex items-center gap-2 text-base font-bold">
          <ListChecks className="size-5 text-brand-text" aria-hidden />
          Prueba del prompt
        </h4>
        <Button
          variant="secondary"
          aria-expanded={expanded}
          disabled={busy}
          onClick={() => setExpanded(!expanded)}
        >
          Validar mejora con DeepSeek{" "}
          <ChevronDown aria-hidden className={expanded ? "rotate-180" : ""} />
        </Button>
      </div>
      {expanded && (
        <>
          <p>
            <strong>Criterio común · </strong>
            {criterion}
          </p>
          <p>
            DeepSeek compara la respuesta original y una simulación con el
            historial previo y las fuentes actuales. El bot y la auditoría
            quedan intactos. Descargá el informe antes de salir o recargar.
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-2 font-bold">
              Turnos a validar
              <select
                aria-label="Turnos a validar"
                className="h-11 cursor-pointer rounded-full border border-input bg-card px-4"
                disabled={busy}
                value={selected}
                onChange={(e) => setCount(Number(e.target.value))}
              >
                {turns.map((_, i) => (
                  <option key={i} value={i + 1}>
                    {i + 1}
                  </option>
                ))}
              </select>
            </label>
            <span className="mr-auto">
              Por orden de evidencia · Hasta {selected * 2} consultas con cargo
            </span>
            {busy ? (
              <Button
                variant="outline"
                disabled={state === "stopping"}
                onClick={() => {
                  active.current?.abort();
                  setState("stopping");
                }}
              >
                {state === "stopping"
                  ? "Deteniendo…"
                  : "Detener después de este turno"}
              </Button>
            ) : (
              <>
                {batch && (
                  <p id={warningId} className="max-w-md font-semibold">
                    Al volver a iniciar, la prueba empieza desde el primer
                    turno, puede generar nuevos cargos y reemplaza este informe.
                  </p>
                )}
                <Button
                  onClick={start}
                  disabled={!valid}
                  aria-describedby={batch ? warningId : undefined}
                >
                  Iniciar validación
                </Button>
              </>
            )}
          </div>
          {!valid && (
            <p role="alert">
              Revisá la longitud de la instrucción y del criterio.
            </p>
          )}
          {batch && (
            <>
              <p role="status" className="font-semibold">
                {busy
                  ? "Validando"
                  : batch.results.length === batch.requested
                    ? "Validación completa"
                    : "Validación detenida"}{" "}
                · {batch.results.length} de {batch.requested}{" "}
                {batch.requested === 1 ? "turno" : "turnos"} con resultado
              </p>
              {busy && (
                <Progress
                  aria-label="Avance de la validación"
                  value={(100 * batch.results.length) / batch.requested}
                />
              )}
              {batch.error && (
                <p role="alert" className="font-semibold text-critical-text">
                  Error · {batch.error.messageId} · {batch.error.reason}
                </p>
              )}
              {!!batch.results.length && <Results batch={batch} />}
              {!busy && (
                <div className="flex flex-wrap items-center gap-3">
                  <Button
                    variant="outline"
                    onClick={() =>
                      triggerDownload(
                        "validacion-" +
                          auditId +
                          "-" +
                          slugify(section.title) +
                          ".txt",
                        report(project, auditId, section, batch),
                        "text/plain;charset=utf-8",
                      )
                    }
                  >
                    <Download aria-hidden /> Descargar informe
                  </Button>
                </div>
              )}
            </>
          )}
        </>
      )}
    </section>
  );
}
