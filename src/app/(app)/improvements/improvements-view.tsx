"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useRef, useState } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  Bot,
  ChevronDown,
  FolderKanban,
  Search,
  Workflow,
  X,
} from "lucide-react";

import { QueryError } from "@/components/shared/query-error";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { formatDate } from "@/lib/format";
import { useAllFlows, useFlows, useProjects } from "@/lib/queries";
import { flowHref, improvementsHref, projectLabel } from "./links";

const normalize = (text: string) =>
  text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();

function FlowList({
  result,
  project,
}: {
  result: ReturnType<typeof useFlows>;
  project: string;
}) {
  const params = useSearchParams();
  const [query, setQuery] = useState(params.get("q") ?? "");
  const input = useRef<HTMLInputElement>(null);
  const { data: flows = [], error, isLoading, refetch } = result;
  const term = normalize(query);
  const matches = term
    ? flows.filter((flow) => normalize(flow.name).includes(term))
    : flows;
  function search(value: string) {
    setQuery(value);
    window.history.replaceState(null, "", improvementsHref(project, value));
  }
  function reset() {
    search("");
    input.current?.focus();
  }

  if (error) return <QueryError error={error} retry={() => void refetch()} />;
  if (isLoading) return <p role="status">Cargando flujos…</p>;
  if (!flows.length)
    return (
      <Card className="flex flex-col items-center gap-3 px-5 py-12 text-center">
        <Workflow aria-hidden className="size-8 text-brand-text" />
        <h2 className="text-xl font-bold">
          {project
            ? "Este proyecto todavía no tiene flujos"
            : "Todavía no hay flujos"}
        </h2>
        <p className="text-sm text-muted-foreground">
          Subí un flujo en Proyectos para revisar las mejoras de sus auditorías.
        </p>
        <Button asChild>
          <Link
            href={
              project
                ? `/projects/${encodeURIComponent(project)}?tab=flujos`
                : "/projects"
            }
          >
            {project ? "Ir a Flujos" : "Ir a Proyectos"}{" "}
            <ArrowRight aria-hidden />
          </Link>
        </Button>
      </Card>
    );

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="relative w-full sm:max-w-sm">
          <Search
            aria-hidden
            className="pointer-events-none absolute left-4 top-3.5 size-4 text-muted-foreground"
          />
          <Input
            ref={input}
            type="text"
            aria-label="Buscar flujo"
            placeholder="Buscar flujo"
            className="h-11 rounded-full bg-card pl-10 pr-11"
            value={query}
            onChange={(event) => search(event.target.value)}
          />
          {query && (
            <Button
              size="icon"
              variant="ghost"
              aria-label="Limpiar búsqueda"
              className="absolute right-0 top-0"
              onClick={reset}
            >
              <X aria-hidden />
            </Button>
          )}
        </div>
        <p
          role="status"
          className="text-sm font-semibold tabular-nums text-muted-foreground"
        >
          {term ? `${matches.length} de ${flows.length}` : flows.length}{" "}
          {flows.length === 1 ? "flujo" : "flujos"}
        </p>
      </div>
      {!matches.length ? (
        <Card className="flex flex-wrap items-center justify-between gap-3 p-5">
          <p>Sin flujos para esta búsqueda.</p>
          <Button variant="outline" onClick={reset}>
            Mostrar todos los flujos
          </Button>
        </Card>
      ) : (
        <div className="min-h-0 overflow-y-auto p-1.5 -m-1.5">
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
            {matches.map((flow) => (
              <Link
                key={flow.id}
                href={flowHref(flow.id, project, query)}
                prefetch={false}
                className="group min-w-0 rounded-card outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
              >
                <Card className="flex h-full flex-col gap-4 p-5 shadow-none group-hover:border-ring motion-safe:transition-colors">
                  <div className="flex items-center justify-between gap-3">
                    <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-secondary text-secondary-foreground">
                      <Workflow aria-hidden className="size-5" />
                    </span>
                    <span className="truncate rounded-full bg-muted px-3 py-1 text-sm font-bold">
                      v{flow.version}
                    </span>
                  </div>
                  <div className="space-y-1">
                    <h2 className="text-xl font-bold tracking-tight [overflow-wrap:anywhere]">
                      {flow.name}
                    </h2>
                    <p className="flex flex-wrap items-center gap-1.5 text-sm text-muted-foreground">
                      <Bot aria-hidden className="size-4" />
                      {flow.agentCount}{" "}
                      {flow.agentCount === 1 ? "agente" : "agentes"}
                      {flow.createdAt && (
                        <time dateTime={flow.createdAt}>
                          · {formatDate(flow.createdAt)}
                        </time>
                      )}
                    </p>
                  </div>
                  <span className="mt-auto flex items-center justify-between gap-2 border-t pt-3 text-sm font-bold">
                    Revisar mejoras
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
    </>
  );
}

// Mantener separados los hooks evita pedir todos los flujos al abrir un proyecto.
function ProjectFlows({ project }: { project: string }) {
  return <FlowList result={useFlows(project)} project={project} />;
}
function AllFlows() {
  return <FlowList result={useAllFlows()} project="" />;
}

export function ImprovementsView() {
  const params = useSearchParams();
  const { data: projects = [], isLoading, error, refetch } = useProjects();
  const ids = params.getAll("project");
  const selected =
    ids.length === 1 ? projects.find((p) => p.publicId === ids[0]) : undefined;
  const scoped = ids.length > 0;
  const unavailable = scoped && !selected;
  return (
    <section
      className="flex min-h-0 min-w-0 flex-1 flex-col gap-4"
      aria-label="Mejoras de flujos"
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
                improvementsHref(event.target.value),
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
              href={`/projects/${encodeURIComponent(selected.publicId)}?tab=flujos`}
            >
              Ver proyecto <ArrowUpRight aria-hidden />
            </Link>
          </Button>
        )}
      </header>
      {error && <QueryError error={error} retry={() => void refetch()} />}
      {!scoped ? (
        <AllFlows />
      ) : error ? null : isLoading ? (
        <p role="status">Cargando proyecto…</p>
      ) : selected ? (
        <ProjectFlows key={selected.publicId} project={selected.publicId} />
      ) : (
        <Card
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 p-5"
        >
          <p>El proyecto solicitado no está disponible.</p>
          <Button asChild>
            <Link href="/improvements">Ver todos los proyectos</Link>
          </Button>
        </Card>
      )}
    </section>
  );
}
