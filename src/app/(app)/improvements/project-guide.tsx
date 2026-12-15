"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  ArrowUpRight,
  BookOpen,
  Check,
  ChevronDown,
  Copy,
  Download,
  MessagesSquare,
  Sparkles,
} from "lucide-react";
import { QueryError } from "@/components/shared/query-error";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { formatDateTime } from "@/lib/format";
import { triggerDownload } from "@/lib/projects/export";
import { type AuditDto, useAudit, useAudits, useMe } from "@/lib/queries";
import { canEditProject } from "@/lib/projects/permissions";
import { Simulation } from "./simulation";
import { Validation } from "./validation";
import { Comparison } from "./comparison";
import { buildGuide, type GuideSection } from "./guide";
import { improvementsHref } from "./links";

function Prompt({ text }: { text: string }) {
  const content = useRef<HTMLParagraphElement>(null);
  const [state, setState] = useState<"ready" | "copying" | "copied" | "manual">(
    "ready",
  );

  async function copy() {
    setState("copying");
    try {
      await navigator.clipboard.writeText(text);
      setState("copied");
    } catch {
      setState("manual");
      if (content.current) {
        content.current.focus();
        window.getSelection()?.selectAllChildren(content.current);
      }
    }
  }

  return (
    <div className="min-w-0 space-y-3 rounded-2xl bg-secondary p-4 text-secondary-foreground">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="flex items-center gap-2 text-base font-bold">
          <Sparkles className="size-5" aria-hidden /> Instrucción para el agente
        </h4>
        <Button onClick={copy} disabled={state === "copying"}>
          {state === "copied" ? <Check aria-hidden /> : <Copy aria-hidden />}
          <span aria-live="polite">
            {state === "copied" ? "Copiado" : "Copiar prompt"}
          </span>
        </Button>
      </div>
      <p
        ref={content}
        tabIndex={-1}
        className="select-text whitespace-pre-wrap text-base leading-relaxed focus-visible:outline-2"
      >
        {text}
      </p>
      {state === "manual" && (
        <p role="alert" className="text-sm font-bold">
          El navegador bloqueó la copia. Copiá el texto seleccionado
          manualmente.
        </p>
      )}
    </div>
  );
}

function Finding({
  section,
  project,
  auditId,
  canSimulate,
  supportsValidation,
}: {
  supportsValidation: boolean;
  canSimulate: boolean;
  section: GuideSection;
  project: string;
  auditId: string;
}) {
  return (
    <Card className="grid items-start gap-4 p-4 shadow-none [overflow-wrap:anywhere] lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:gap-6 lg:p-5">
      <div className="min-w-0 space-y-3">
        <p className="inline-block rounded-full bg-muted px-3 py-1 text-sm font-semibold">
          {section.origin}
        </p>
        <h3 className="text-xl font-bold leading-tight tracking-tight">
          {section.title}
        </h3>
        {section.problem && (
          <p className="whitespace-pre-line text-sm leading-relaxed">
            {section.problem}
          </p>
        )}
        {section.evidence.length > 0 && (
          <details open={section.evidence.length <= 2} className="border-t">
            <summary className="cursor-pointer py-3 text-sm font-bold">
              Evidencia · {section.evidence.length}
            </summary>
            <ul className="max-h-64 space-y-2 overflow-y-auto">
              {section.evidence.map(({ chatId, messageId, note }, index) => (
                <li
                  key={index}
                  className="rounded-2xl bg-muted/60 px-3 pt-3 text-sm"
                >
                  <p>{note}</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {messageId ?? chatId}
                  </p>
                  <Link
                    href={`/projects/${encodeURIComponent(project)}?tab=conversaciones&chat=${encodeURIComponent(chatId)}`}
                    prefetch={false}
                    className="inline-flex min-h-11 items-center gap-2 font-bold hover:underline"
                  >
                    <MessagesSquare aria-hidden className="size-4" />
                    Ver conversación{" "}
                    <ArrowUpRight aria-hidden className="size-4" />
                  </Link>
                </li>
              ))}
            </ul>
          </details>
        )}
      </div>
      <div className="min-w-0 space-y-3">
        <Prompt key={section.prompt} text={section.prompt} />
        <div className="px-1">
          <h4 className="font-bold">Cómo probar el cambio</h4>
          <p className="mt-1 whitespace-pre-line text-sm leading-relaxed">
            {section.test}
          </p>
        </div>
        <Comparison
          key={auditId + section.title}
          auditId={auditId}
          section={section}
        />
      </div>
      {canSimulate && (
        <>
          {supportsValidation && (
            <Validation
              key={section.test}
              project={project}
              auditId={auditId}
              section={section}
            />
          )}
          <Simulation project={project} auditId={auditId} section={section} />
        </>
      )}
    </Card>
  );
}

function Document({
  project,
  name,
  auditId,
}: {
  project: string;
  name: string;
  auditId: string;
}) {
  const { data, error, refetch, isLoading } = useAudit(auditId);
  const canSimulate = canEditProject(useMe().data?.role);
  if (error) return <QueryError error={error} retry={() => void refetch()} />;
  if (isLoading) return <p role="status">Preparando la guía…</p>;
  if (!data || data.id !== auditId || !finished(data)) {
    return <p role="alert">El detalle de esta auditoría no está disponible.</p>;
  }
  const guide = buildGuide(name, data);
  return (
    <>
      <div className="flex flex-wrap items-center gap-3 [overflow-wrap:anywhere]">
        <div className="mr-auto min-w-0">
          <h2 className="text-xl font-bold tracking-tight">{guide.title}</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {guide.evaluated === 1
              ? "1 chat evaluado"
              : `${guide.evaluated} chats evaluados`}
            {" · "}
            {guide.affected} con hallazgos
          </p>
        </div>
        <Button asChild variant="outline">
          <Link
            href={`/projects/${encodeURIComponent(project)}?tab=auditorias&audit=${encodeURIComponent(auditId)}`}
          >
            Ver informe <ArrowUpRight aria-hidden />
          </Link>
        </Button>
        {guide.text && (
          <Button
            onClick={() =>
              triggerDownload(
                "prompts-" + auditId + ".txt",
                guide.text,
                "text/plain;charset=utf-8",
              )
            }
          >
            <Download aria-hidden /> Descargar guía
          </Button>
        )}
      </div>
      {!guide.sections.length ? (
        <Card className="p-5 text-sm">
          Esta auditoría no tiene suficiente evidencia para proponer
          instrucciones. Revisá el informe o elegí otra auditoría.
        </Card>
      ) : (
        <>
          <p className="text-sm text-muted-foreground">
            Revisá cada instrucción con las políticas del negocio antes de
            pegarla en tu agente. Copiarla no modifica el bot.
          </p>
          {guide.sections.map((section, index) => (
            <Finding
              key={index + section.title + section.prompt}
              canSimulate={canSimulate}
              supportsValidation={data.supportsImprovementValidation === true}
              section={section}
              project={project}
              auditId={auditId}
            />
          ))}
        </>
      )}
    </>
  );
}

const finished = (audit: { status: string }) =>
  audit.status === "active" || audit.status === "archived";

export function ProjectGuide({
  project,
  name,
}: {
  project: string;
  name: string;
}) {
  const params = useSearchParams();
  const { data = [], error, isLoading, refetch } = useAudits(project);
  if (error) return <QueryError error={error} retry={() => void refetch()} />;
  if (isLoading) return <p role="status">Cargando auditorías…</p>;
  // La API lista las más recientes primero. Solo pedimos detalles incluidos en el proyecto.
  const completed = data.filter(finished);
  const requested = params.getAll("audit");
  if (!completed.length) {
    return (
      <Card className="flex flex-wrap items-center gap-3 p-5">
        <BookOpen aria-hidden className="size-6 text-brand-text" />
        <p className="mr-auto" role={requested.length ? "alert" : undefined}>
          {requested.length
            ? "La auditoría solicitada no está disponible."
            : "Completá una auditoría para ver la guía de mejora del agente."}
        </p>
        <Button asChild variant="outline">
          <Link
            href={`/projects/${encodeURIComponent(project)}?tab=auditorias`}
          >
            Ver auditorías <ArrowUpRight aria-hidden />
          </Link>
        </Button>
      </Card>
    );
  }
  return (
    <CompletedGuide
      project={project}
      name={name}
      completed={completed}
      requested={requested}
    />
  );
}

// Al terminar otra corrida, el sondeo no debe desmontar un ensayo en curso.
function CompletedGuide({
  project,
  name,
  completed,
  requested,
}: {
  project: string;
  name: string;
  completed: AuditDto[];
  requested: string[];
}) {
  const [initial] = useState(completed[0].id);
  const selected =
    requested.length > 1
      ? undefined
      : completed.find(({ id }) => id === (requested[0] ?? initial));
  return (
    <section
      aria-label="Guía de mejora del agente"
      className="min-w-0 space-y-3"
    >
      <div className="flex flex-wrap items-center gap-2">
        <label
          htmlFor="guide-audit"
          className="flex items-center gap-2 font-semibold"
        >
          <BookOpen className="size-5 text-brand-text" aria-hidden /> Auditoría
          de la guía
        </label>
        <div className="relative flex min-w-0 max-w-full items-center">
          <select
            id="guide-audit"
            value={selected ? selected.id : ""}
            onChange={(event) =>
              window.history.replaceState(
                null,
                "",
                improvementsHref(
                  project,
                  new URLSearchParams(window.location.search).get("q") ?? "",
                  [event.target.value],
                ),
              )
            }
            className="h-11 max-w-full cursor-pointer appearance-none truncate rounded-full border border-input bg-card pl-4 pr-9 text-sm font-bold sm:max-w-96"
          >
            {!selected && (
              <option disabled value="">
                Elegí una auditoría
              </option>
            )}
            {completed.map((audit) => (
              <option key={audit.id} value={audit.id}>
                {audit.name} · {formatDateTime(audit.createdAt)}
                {audit.status === "archived" && " · Archivada"}
              </option>
            ))}
          </select>
          <ChevronDown
            aria-hidden
            className="pointer-events-none absolute right-3 size-4"
          />
        </div>
      </div>
      {selected ? (
        <Document
          key={selected.id}
          project={project}
          name={name}
          auditId={selected.id}
        />
      ) : (
        <p role="alert">
          La auditoría solicitada no está disponible. Elegí una auditoría
          terminada del proyecto.
        </p>
      )}
    </section>
  );
}
