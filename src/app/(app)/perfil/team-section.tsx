"use client";

import * as React from "react";
import Link from "next/link";
import {
  Building2,
  ClipboardCheck,
  Crown,
  Eye,
  FolderKanban,
  RefreshCw,
  UsersRound,
  type LucideIcon,
} from "lucide-react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { getInitials } from "@/lib/auth/session";
import { cn } from "@/lib/utils";
import { useQuery } from "@tanstack/react-query";
import { QueryError } from "@/components/shared/query-error";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { api, ApiError } from "@/lib/api";
import { switchOrganization } from "@/lib/auth/organization";
import { useProjects } from "@/lib/queries";
import { useProjectReviewers, reviewerLabel } from "@/lib/queries/reviews";
import { projectLabel } from "../improvements/links";
import { InvitationPanel, useProjectInvitations } from "./project-invitations";

type Organizations = {
  organizations: { orgId: string; name: string; role: string }[];
  currentOrgId: string;
};
function TeamSelect({
  id,
  label,
  icon: Icon,
  value,
  options,
  onChange,
}: {
  id: string;
  label: string;
  icon: LucideIcon;
  value: string;
  options: { value: string; label: string }[];
  onChange: (value: string) => void;
}) {
  return (
    <div className="min-w-0 flex-1 space-y-2">
      <label
        id={id + "-label"}
        htmlFor={id}
        className="flex items-center gap-2 text-sm font-semibold text-muted-foreground"
      >
        <Icon aria-hidden className="size-4" />
        {label}
      </label>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger
          id={id}
          aria-labelledby={id + "-label"}
          className="h-12 min-w-0 gap-2 rounded-2xl border-border bg-background px-4 text-left text-base font-semibold transition-colors hover:border-input [&>span]:break-all [&>svg]:shrink-0"
        >
          <SelectValue placeholder="Elegí otro proyecto" />
        </SelectTrigger>
        <SelectContent className="w-[var(--radix-select-trigger-width)] max-w-[calc(100vw-2rem)] rounded-2xl border-[#cfd6cf] bg-[#f6f7f1] p-1 text-[#18211b] shadow-lg dark:border-[#414d44] dark:bg-[#212923] dark:text-[#f6f7f1]">
          {options.map((item) => (
            <SelectItem
              key={item.value}
              value={item.value}
              className="min-h-11 cursor-pointer break-words rounded-xl font-medium [overflow-wrap:anywhere] focus:bg-[#d9d6ff] focus:text-[#18211b] data-[state=checked]:bg-[#dfff78] data-[state=checked]:text-[#18211b]"
            >
              {item.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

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
  const switching = !!target && target !== currentOrgId;
  return (
    <div className="space-y-4">
      <Card className="grid gap-5 p-5 md:grid-cols-2 md:items-end">
        {organizations.length > 1 ? (
          <div className="min-w-0 space-y-2">
            <TeamSelect
              id="team-org"
              label="Organización"
              icon={Building2}
              value={target || currentOrgId}
              onChange={setTarget}
              options={organizations.map((org) => ({
                value: org.orgId,
                label:
                  org.name +
                  (organizations.some(
                    (other) =>
                      other.orgId !== org.orgId && org.name === other.name,
                  )
                    ? " · " + org.orgId.slice(-6)
                    : "") +
                  (org.orgId === currentOrgId ? " (actual)" : ""),
              }))}
            />
          </div>
        ) : (
          <div className="flex min-w-0 items-center gap-3 self-center">
            <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-secondary text-secondary-foreground">
              <Building2 aria-hidden className="size-6" />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-medium text-muted-foreground">
                Organización
              </p>
              <h2 className="break-words text-lg font-bold">{current?.name}</h2>
            </div>
          </div>
        )}
        {switching && (
          <div className="flex flex-wrap items-center gap-2">
            <Button onClick={() => void change(target)}>
              Cambiar organización
            </Button>
            <Button variant="ghost" onClick={() => setTarget("")}>
              Cancelar
            </Button>
          </div>
        )}
        {error}
        <div className={switching ? "hidden" : "contents"}>
          <ProjectChoice key={currentOrgId} initialProject={initialProject} />
        </div>
      </Card>
    </div>
  );
}

function ProjectChoice({ initialProject }: { initialProject?: string }) {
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
      <div className="flex flex-wrap items-center gap-2">
        <p>No tenés proyectos en esta organización.</p>
        <Button asChild>
          <Link href="/projects">Ver proyectos</Link>
        </Button>
      </div>
    );
  const selected = choice ?? items[0].publicId;
  const project = items.find((p) => p.publicId === selected);
  return (
    <>
      <TeamSelect
        id="team-project"
        label="Proyecto"
        icon={FolderKanban}
        value={project?.publicId ?? ""}
        options={items.map((p) => ({
          value: p.publicId,
          label: projectLabel(p, items),
        }))}
        onChange={setChoice}
      />
      <div className="min-w-0 border-t pt-5 md:col-span-2">
        {project ? (
          <Members key={selected} projectId={selected} />
        ) : (
          <p role="alert">
            El proyecto solicitado no está disponible en esta organización.
          </p>
        )}
      </div>
    </>
  );
}

function Members({ projectId }: { projectId: string }) {
  const team = useProjectReviewers(projectId);
  const admin = !!team.data?.canDistribute && !team.isError;
  const invitations = useProjectInvitations(projectId, admin);
  if (team.isPending) return <p role="status">Cargando equipo…</p>;
  if (team.isError)
    return <QueryError error={team.error} retry={() => void team.refetch()} />;
  const { members, readers = [], currentUserId } = team.data;
  const people = [...members, ...readers];
  const contacts = new Map(
    (admin && !invitations.isError
      ? (invitations.data?.contacts ?? [])
      : []
    ).map((c) => [c.id, c]),
  );
  const updating = team.isFetching || (admin && invitations.isFetching);
  return (
    <div
      className={cn(
        "grid min-w-0 gap-5",
        admin && "lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]",
      )}
    >
      <section className="min-w-0 space-y-3" aria-labelledby="team-people">
        <div className="flex items-center justify-between gap-2">
          <h3
            id="team-people"
            className="flex items-center gap-2 text-lg font-bold"
          >
            <UsersRound aria-hidden className="size-5 shrink-0" />
            Personas con acceso · {people.length}
          </h3>
          <Button
            variant="outline"
            size="icon"
            aria-label="Actualizar equipo"
            title="Actualizar equipo"
            disabled={updating}
            onClick={() => {
              void team.refetch();
              if (admin) void invitations.refetch();
            }}
          >
            <RefreshCw
              aria-hidden
              className={cn(updating && "motion-safe:animate-spin")}
            />
          </Button>
        </div>
        <ul className={cn("grid gap-2", !admin && "md:grid-cols-2")}>
          {people.map((person) => {
            const contact = contacts.get(person.id);
            const reader = readers.includes(person);
            const manager =
              contact?.role === "owner" || contact?.role === "admin";
            const Icon = reader ? Eye : manager ? Crown : ClipboardCheck;
            const role = reader
              ? "Solo lectura"
              : manager
                ? contact?.role === "owner"
                  ? "Propietario/a"
                  : "Administración"
                : contact?.role === "viewer"
                  ? "Revisor/a"
                  : "Puede revisar";
            return (
              <li
                key={person.id}
                className="flex min-w-0 flex-wrap items-center gap-3 rounded-2xl bg-background p-3 sm:p-4"
              >
                <span
                  aria-hidden
                  className={cn(
                    "grid size-11 shrink-0 place-items-center rounded-full font-bold",
                    reader
                      ? "bg-muted"
                      : manager
                        ? "bg-primary text-primary-foreground"
                        : "bg-secondary text-secondary-foreground",
                  )}
                >
                  {getInitials(person.name)}
                </span>
                <div className="min-w-0 flex-[1_1_10rem]">
                  <p className="font-bold [overflow-wrap:anywhere]">
                    {reviewerLabel(person, people)}
                    {person.id === currentUserId && " (vos)"}
                  </p>
                  {contact && (
                    <p className="text-sm text-muted-foreground [overflow-wrap:anywhere]">
                      {contact.email}
                    </p>
                  )}
                </div>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1.5 text-sm font-semibold">
                  <Icon aria-hidden className="size-4" />
                  {role}
                </span>
              </li>
            );
          })}
        </ul>
        {!admin && (
          <p className="text-sm text-muted-foreground">
            Solo la administración puede invitar a otras personas.
          </p>
        )}
      </section>
      {admin && (
        <section className="min-w-0 lg:border-l lg:pl-5">
          <InvitationPanel projectId={projectId} list={invitations} embedded />
        </section>
      )}
    </div>
  );
}
