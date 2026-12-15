"use client";

import * as React from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { QueryError } from "@/components/shared/query-error";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { api, ApiError } from "@/lib/api";
import { switchOrganization } from "@/lib/auth/organization";
import { useProjects } from "@/lib/queries";
import { useProjectReviewers, reviewerLabel } from "@/lib/queries/reviews";
import { projectLabel } from "../improvements/links";
import { ProjectInvitations } from "./project-invitations";

type Organizations = {
  organizations: { orgId: string; name: string; role: string }[];
  currentOrgId: string;
};
const selectClass =
  "min-h-11 w-full max-w-full rounded-xl border border-input bg-background px-3 focus-visible:ring-2 focus-visible:ring-ring";

export function TeamSection({ initialProject }: { initialProject?: string }) {
  const orgs = useQuery({
    queryKey: ["organizations"],
    queryFn: () => api.get<Organizations>("/api/v1/auth/organizations"),
    retry: false,
  });
  const [target, setTarget] = React.useState("");
  const [failed, setFailed] = React.useState(false);
  const change = async (orgId: string | null) => {
    setFailed(false);
    try {
      await switchOrganization(orgId);
    } catch {
      setFailed(true);
    }
  };
  if (orgs.isPending) return <p role="status">Cargando organizaciones…</p>;
  const error = failed && (
    <p role="alert">
      No pudimos cambiar de organización. Revisá la sesión y el almacenamiento
      de la pestaña.
    </p>
  );
  if (orgs.isError)
    return (
      <div className="space-y-3">
        <QueryError error={orgs.error} retry={() => void orgs.refetch()} />
        {orgs.error instanceof ApiError &&
          [403, 404].includes(orgs.error.status) && (
            <Button onClick={() => void change(null)}>
              Volver a mi organización inicial
            </Button>
          )}
        {error}
      </div>
    );
  const { organizations, currentOrgId } = orgs.data;
  const current = organizations.find((org) => org.orgId === currentOrgId);
  return (
    <div className="space-y-4">
      <Card className="space-y-3 p-5">
        <h2 className="text-xl font-bold">Equipo</h2>
        {organizations.length > 1 ? (
          <>
            <label className="block font-semibold" htmlFor="team-org">
              Organización
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <select
                className={selectClass + " min-w-0 flex-[1_1_15rem]"}
                id="team-org"
                value={target || currentOrgId}
                onChange={(event) => setTarget(event.target.value)}
              >
                {organizations.map((org) => (
                  <option key={org.orgId} value={org.orgId}>
                    {org.name}
                    {organizations.some(
                      (other) =>
                        other.orgId !== org.orgId && org.name === other.name,
                    )
                      ? " · " + org.orgId.slice(-6)
                      : ""}
                    {org.orgId === currentOrgId ? " (actual)" : ""}
                  </option>
                ))}
              </select>
              <Button
                className="min-h-11 rounded-full"
                disabled={!target || target === currentOrgId}
                onClick={() => void change(target)}
              >
                Cambiar organización
              </Button>
            </div>
            <p className="text-sm text-muted-foreground">
              El cambio abre el inicio de esa organización en esta pestaña.
            </p>
          </>
        ) : (
          <p className="break-words">{current?.name}</p>
        )}
        {error}
      </Card>
      <Projects initialProject={initialProject} key={currentOrgId} />
    </div>
  );
}

function Projects({ initialProject }: { initialProject?: string }) {
  const projects = useProjects();
  const [choice, setChoice] = React.useState(initialProject);
  if (projects.isPending) return <p role="status">Cargando proyectos…</p>;
  if (projects.isError)
    return (
      <QueryError
        error={projects.error}
        retry={() => void projects.refetch()}
      />
    );
  const items = projects.data;
  if (!items.length)
    return (
      <Card className="space-y-2 p-5">
        <p>No tenés proyectos en esta organización.</p>
        <Button asChild>
          <Link href="/projects">Ver proyectos</Link>
        </Button>
      </Card>
    );
  const selected = choice ?? items[0].publicId;
  const project = items.find((p) => p.publicId === selected);
  return (
    <Card className="space-y-4 p-5">
      <label htmlFor="team-project" className="block font-semibold">
        Proyecto
      </label>
      <select
        id="team-project"
        className={selectClass}
        value={project?.publicId ?? ""}
        onChange={(event) => setChoice(event.target.value)}
      >
        {!project && (
          <option value="" disabled>
            Elegí otro proyecto
          </option>
        )}
        {items.map((p) => (
          <option key={p.publicId} value={p.publicId}>
            {projectLabel(p, items)}
          </option>
        ))}
      </select>
      {project ? (
        <Members key={selected} projectId={selected} />
      ) : (
        <p role="alert">
          El proyecto solicitado no está disponible en esta organización.
        </p>
      )}
    </Card>
  );
}

function Members({ projectId }: { projectId: string }) {
  const team = useProjectReviewers(projectId);
  if (team.isPending) return <p role="status">Cargando equipo…</p>;
  if (team.isError)
    return <QueryError error={team.error} retry={() => void team.refetch()} />;
  const { members, readers = [], currentUserId, canDistribute } = team.data;
  const people = [...members, ...readers];
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-bold">Personas con acceso · {people.length}</h3>
        <Button
          variant="ghost"
          className="min-h-11 rounded-full"
          onClick={() => void team.refetch()}
          disabled={team.isFetching}
        >
          Actualizar equipo
        </Button>
      </div>
      <ul className="flex flex-wrap gap-2">
        {people.map((member) => (
          <li
            key={member.id}
            className="break-all rounded-2xl bg-muted px-3 py-2 text-sm"
          >
            {reviewerLabel(member, people)}
            {member.id === currentUserId && " (vos)"}
            {readers.length > 0 && (
              <span className="block text-xs text-muted-foreground">
                {readers.includes(member) ? "Solo lectura" : "Puede revisar"}
              </span>
            )}
          </li>
        ))}
      </ul>
      {canDistribute ? (
        <ProjectInvitations projectId={projectId} />
      ) : (
        <p className="text-sm text-muted-foreground">
          Solo la administración puede invitar a otras personas.
        </p>
      )}
    </>
  );
}
