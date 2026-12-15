"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useRef, useState } from "react";
import {
  ArrowUpRight,
  Check,
  ChevronDown,
  FolderKanban,
  Search,
  Sparkles,
  X,
} from "lucide-react";

import { QueryError } from "@/components/shared/query-error";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { canEditProject } from "@/lib/projects/permissions";
import {
  type ImprovementDto,
  useDashboard,
  useMe,
  useProjectImprovements,
  useUpdateImprovement,
} from "@/lib/queries";
import { ProjectGuide } from "./project-guide";
import { improvementsHref, projectLabel } from "./links";

const normalize = (text: string) =>
  text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();

const statusLabels: Record<string, string> = {
  pending: "Pendiente",
  approved: "Aprobada",
  applied: "Aplicada",
  rejected: "Rechazada",
  measured: "Medida",
};

function ImprovementCard({
  improvement,
  canEdit,
  project,
}: {
  improvement: ImprovementDto;
  canEdit: boolean;
  project: string;
}) {
  const update = useUpdateImprovement(project);
  const { id, title, detail, why, impact, conversations, status } = improvement;
  return (
    <Card className="flex flex-col gap-3 p-5 [overflow-wrap:anywhere]">
      <div className="flex flex-wrap items-center gap-2 text-sm font-semibold">
        <span className="inline-flex items-center gap-1 rounded-full bg-secondary px-3 py-1 text-secondary-foreground">
          {status === "applied" && <Check aria-hidden className="size-4" />}
          {statusLabels[status] ?? "Estado no disponible"}
        </span>
        {impact && <span>{impact}</span>}
      </div>
      <h2 className="text-xl font-bold tracking-tight">{title}</h2>
      <p>{detail}</p>
      {why && why !== detail && (
        <p className="text-sm text-muted-foreground">{why}</p>
      )}
      {conversations.length > 0 && (
        <details>
          <summary className="cursor-pointer py-3 text-sm font-bold">
            {conversations.length}{" "}
            {conversations.length === 1
              ? "conversación relacionada"
              : "conversaciones relacionadas"}
          </summary>
          <ul className="max-h-52 overflow-y-auto text-sm">
            {conversations.map((chat) => (
              <li key={chat.id}>
                <Link
                  href={`/projects/${encodeURIComponent(project)}?tab=conversaciones&chat=${encodeURIComponent(chat.id)}`}
                  prefetch={false}
                  className="flex min-h-11 items-center justify-between gap-2 border-t py-2 font-semibold hover:underline"
                >
                  {chat.contactName || chat.externalId}
                  <ArrowUpRight aria-hidden className="size-4 shrink-0" />
                </Link>
              </li>
            ))}
          </ul>
        </details>
      )}
      {canEdit && (status === "pending" || status === "approved") && (
        <div className="mt-auto space-y-2">
          {update.isError && (
            <p role="alert" className="text-sm text-critical-text">
              No se pudo actualizar el estado. Volvé a intentarlo.
            </p>
          )}
          <Button
            size="pill"
            disabled={update.isPending}
            onClick={() => update.mutate({ id, status: "applied" })}
          >
            {update.isPending ? "Guardando…" : "Marcar como aplicada"}
          </Button>
        </div>
      )}
    </Card>
  );
}

function ProjectImprovements({ project }: { project: string }) {
  const canEdit = canEditProject(useMe().data?.role);
  const {
    data: improvements = [],
    error,
    isLoading,
    refetch,
  } = useProjectImprovements(project);
  const params = useSearchParams();
  const [query, setQuery] = useState(params.get("q") ?? "");
  const input = useRef<HTMLInputElement>(null);
  const term = normalize(query);
  const matches = term
    ? improvements.filter(({ title, detail }) =>
        normalize(title + " " + detail).includes(term),
      )
    : improvements;
  function search(value: string) {
    setQuery(value);
    window.history.replaceState(
      null,
      "",
      improvementsHref(project, value, params.getAll("audit")),
    );
  }
  function reset() {
    search("");
    input.current?.focus();
  }

  if (error) return <QueryError error={error} retry={() => void refetch()} />;
  if (isLoading) return <p role="status">Cargando mejoras…</p>;
  if (!improvements.length) return null;

  return (
    <section
      aria-label="Sugerencias de todas las auditorías"
      className="space-y-3 border-t pt-4"
    >
      <p className="text-lg font-bold">Sugerencias del proyecto</p>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="relative w-full sm:max-w-sm">
          <Search
            aria-hidden
            className="pointer-events-none absolute left-4 top-3.5 size-4 text-muted-foreground"
          />
          <Input
            ref={input}
            type="text"
            aria-label="Buscar mejora"
            placeholder="Buscar mejora"
            className="h-11 rounded-full bg-card pl-10 pr-11"
            value={query}
            onChange={(event) => search(event.target.value)}
          />
          {query && (
            <Button
              size="icon"
              variant="ghost"
              aria-label="Limpiar búsqueda"
              className="absolute right-0 top-0 size-11"
              onClick={reset}
            >
              <X aria-hidden />
            </Button>
          )}
        </div>
        <p
          role="status"
          aria-atomic="true"
          className="text-sm font-semibold tabular-nums text-muted-foreground"
        >
          {`${matches.length} ${matches.length === 1 ? "mejora" : "mejoras"}`}
        </p>
      </div>
      {!matches.length ? (
        <Card className="flex flex-wrap items-center justify-between gap-3 p-5">
          <p>Sin mejoras para esta búsqueda.</p>
          <Button variant="outline" onClick={reset}>
            Mostrar todas las mejoras
          </Button>
        </Card>
      ) : (
        <div className="grid items-start gap-3 md:grid-cols-2 xl:grid-cols-3">
          {matches.map((improvement) => (
            <ImprovementCard
              key={improvement.id}
              improvement={improvement}
              canEdit={canEdit}
              project={project}
            />
          ))}
        </div>
      )}
    </section>
  );
}

export function ImprovementsView() {
  const params = useSearchParams();
  const { data, isLoading, error, refetch } = useDashboard();
  const projects = data?.projectSummaries ?? [];
  const ids = params.getAll("project");
  const selected =
    ids.length === 1 ? projects.find((p) => p.publicId === ids[0]) : undefined;
  const unavailable = ids.length > 0 && !selected;
  return (
    <section
      className="flex min-h-0 min-w-0 flex-1 flex-col gap-4"
      aria-label="Mejoras de auditorías"
    >
      <header className="flex flex-wrap items-center gap-2">
        <h1 className="mr-auto text-3xl font-extrabold tracking-tight">
          Mejoras
        </h1>
        <div className="relative flex min-w-0 max-w-full items-center">
          <FolderKanban
            aria-hidden
            className="pointer-events-none absolute left-4 size-4"
          />
          <select
            aria-label="Filtrar por proyecto"
            disabled={isLoading || !!error}
            className="h-11 max-w-full cursor-pointer appearance-none truncate rounded-full border border-input bg-card pl-10 pr-9 text-sm font-bold sm:max-w-80"
            value={unavailable ? "__unknown" : (selected?.publicId ?? "")}
            onChange={(event) =>
              window.history.replaceState(
                null,
                "",
                improvementsHref(
                  event.target.value,
                  new URLSearchParams(window.location.search).get("q") ?? "",
                ),
              )
            }
          >
            <option value="">Todos los proyectos</option>
            {unavailable && (
              <option disabled value="__unknown">
                {isLoading ? "Cargando proyecto…" : "Proyecto no disponible"}
              </option>
            )}
            {projects.map((p) => (
              <option key={p.publicId} value={p.publicId}>
                {projectLabel(p, projects)}
              </option>
            ))}
          </select>
          <ChevronDown
            aria-hidden
            className="pointer-events-none absolute right-3 size-4"
          />
        </div>
        {selected && (
          <Button variant="outline" asChild>
            <Link
              href={`/projects/${encodeURIComponent(selected.publicId)}?tab=auditorias`}
            >
              Auditorías <ArrowUpRight aria-hidden />
            </Link>
          </Button>
        )}
      </header>
      {error ? (
        <QueryError error={error} retry={() => void refetch()} />
      ) : isLoading ? (
        <p role="status">Cargando proyectos…</p>
      ) : selected ? (
        <div
          key={selected.publicId}
          className="min-h-0 space-y-5 p-1.5 -m-1.5 lg:overflow-y-auto"
        >
          <ProjectGuide
            project={selected.publicId}
            name={projectLabel(selected, projects)}
          />
          <ProjectImprovements project={selected.publicId} />
        </div>
      ) : unavailable ? (
        <Card
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 p-5"
        >
          <p>El proyecto solicitado no está disponible.</p>
          <Button asChild>
            <Link href="/improvements">Ver todos los proyectos</Link>
          </Button>
        </Card>
      ) : !projects.length ? (
        <Card className="flex flex-wrap items-center justify-between gap-3 p-5">
          <p>Creá un proyecto para empezar a auditar conversaciones.</p>
          <Button asChild>
            <Link href="/projects">Ir a Proyectos</Link>
          </Button>
        </Card>
      ) : (
        <div className="min-h-0 overflow-y-auto p-1.5 -m-1.5">
          <p className="mb-4 text-sm text-muted-foreground">
            Elegí un proyecto para revisar los hallazgos, copiar instrucciones y
            comparar las respuestas del agente.
          </p>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
            {projects.map((project) => (
              <Link
                key={project.publicId}
                href={improvementsHref(project.publicId, params.get("q") ?? "")}
                prefetch={false}
                className="group min-w-0 rounded-card outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
              >
                <Card className="flex h-full flex-col gap-3 p-5 shadow-none group-hover:border-ring motion-safe:transition-colors">
                  <div className="flex items-center gap-2 text-sm font-semibold text-muted-foreground">
                    <Sparkles
                      aria-hidden
                      className="size-5 shrink-0 text-brand-text"
                    />
                    {project.suggestionsOpen}{" "}
                    {project.suggestionsOpen === 1
                      ? "sugerencia pendiente"
                      : "sugerencias pendientes"}
                  </div>
                  <h2 className="text-xl font-bold tracking-tight [overflow-wrap:anywhere]">
                    {projectLabel(project, projects)}
                  </h2>
                  <span className="mt-auto flex items-center justify-between gap-2 border-t pt-3 text-sm font-bold">
                    Revisar mejoras y guía
                    <span className="grid size-9 place-items-center rounded-full bg-primary text-primary-foreground group-hover:bg-brand-ink group-hover:text-primary">
                      <ArrowUpRight aria-hidden className="size-4" />
                    </span>
                  </span>
                </Card>
              </Link>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
