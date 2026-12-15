"use client";

import * as React from "react";
import Link from "next/link";
import { FolderKanban, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { projectLabel } from "../improvements/links";
import { ProjectCard } from "@/components/shared/project-card";
import { QueryError } from "@/components/shared/query-error";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { canEditProject } from "@/lib/projects/permissions";
import { ApiError } from "@/lib/api";
import {
  useMe,
  useCreateProject,
  useDeleteProject,
  useProjects,
} from "@/lib/queries";

export function ProjectsView() {
  const { data: projects = [], isLoading, error, refetch } = useProjects();
  const { data: me } = useMe();
  const canEdit = canEditProject(me?.role);
  const canCreate = me?.role === "owner" || me?.role === "admin";
  const createProject = useCreateProject();
  const deleteProject = useDeleteProject();

  function handleDeleteProject(id: string, name: string) {
    if (
      !window.confirm(
        `¿Eliminar el proyecto "${name}"? Se borran sus conversaciones y auditorías. No se puede deshacer.`,
      )
    )
      return;
    const toastId = toast.loading(`Eliminando proyecto "${name}"…`);
    deleteProject.mutate(id, {
      onSuccess: () =>
        toast.success(`Proyecto "${name}" eliminado`, { id: toastId }),
      onError: (e) =>
        toast.error(e instanceof Error ? e.message : "No se pudo eliminar", {
          id: toastId,
        }),
    });
  }

  function addProject(name: string, done: () => void) {
    const toastId = toast.loading(`Creando proyecto "${name}"…`);
    createProject.mutate(
      { name },
      {
        onSuccess: () => {
          done();
          toast.success(`Proyecto "${name}" creado`, { id: toastId });
        },
        onError: (err) =>
          toast.error(
            err instanceof ApiError && err.status === 401
              ? "Iniciá sesión para crear proyectos"
              : `No se pudo crear el proyecto: ${(err as Error).message}`,
            { id: toastId },
          ),
      },
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-3xl font-bold tracking-tight">Proyectos</h1>
        {projects.length > 0 && canCreate && (
          <NewProjectDialog
            pending={createProject.isPending}
            onCreate={addProject}
          />
        )}
      </div>

      {error ? (
        <QueryError error={error} retry={() => refetch()} />
      ) : isLoading ? (
        <Card role="status">
          <CardContent className="py-16 text-center text-muted-foreground">
            Cargando proyectos…
          </CardContent>
        </Card>
      ) : projects.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-4 py-16 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-primary/15">
              <FolderKanban className="h-6 w-6 text-brand-text" />
            </div>
            <div className="space-y-1">
              <p className="font-medium">
                {canCreate ? "Tu primer proyecto" : "Sin proyectos disponibles"}
              </p>
              <p className="text-sm text-muted-foreground">
                {canCreate
                  ? "Crealo para importar Instagram, CSV o TXT."
                  : "Pedí acceso al administrador de tu equipo."}
              </p>
            </div>
            {canCreate && (
              <NewProjectDialog
                pending={createProject.isPending}
                onCreate={addProject}
              />
            )}
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {projects.map((project) => {
            const label = projectLabel(project, projects);
            return (
              <ProjectCard
                key={project.publicId}
                project={project}
                label={label}
                actions={
                  <>
                    {canEdit && (
                      <Button asChild size="sm" variant="secondary">
                        <Link
                          href={`/projects/${project.publicId}?tab=conversaciones`}
                          aria-label={`Importar chats a ${label}`}
                        >
                          Importar chats
                        </Link>
                      </Button>
                    )}
                    <Button asChild size="sm" variant="outline">
                      <Link
                        href={`/projects/${project.publicId}?tab=auditorias`}
                        aria-label={`Auditorías de ${label}`}
                      >
                        Auditorías
                      </Link>
                    </Button>
                    {canEdit && (
                      <Button
                        size="icon"
                        variant="ghost"
                        className="ml-auto text-muted-foreground hover:text-critical-text"
                        disabled={deleteProject.isPending}
                        onClick={() =>
                          handleDeleteProject(project.publicId, label)
                        }
                        aria-label={`Eliminar proyecto ${label}`}
                      >
                        <Trash2 className="size-4" />
                      </Button>
                    )}
                  </>
                }
              >
                {project.agentCount}{" "}
                {project.agentCount === 1 ? "agente" : "agentes"} ·{" "}
                {project.conversationCount}{" "}
                {project.conversationCount === 1
                  ? "conversación"
                  : "conversaciones"}
              </ProjectCard>
            );
          })}
        </div>
      )}
    </div>
  );
}

function NewProjectDialog({
  onCreate,
  pending,
}: {
  pending: boolean;
  onCreate: (name: string, done: () => void) => void;
}) {
  const [open, setOpen] = React.useState(false);
  const [name, setName] = React.useState("");

  function submit() {
    const trimmed = name.trim();
    if (!trimmed || pending) return;
    onCreate(trimmed, () => {
      setName("");
      setOpen(false);
    });
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        if (!pending) setOpen(v);
      }}
    >
      <DialogTrigger asChild>
        <Button>
          <Plus className="h-4 w-4" />
          Nuevo proyecto
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Nuevo proyecto</DialogTitle>
          <DialogDescription>
            Elegí un nombre para identificar las conversaciones.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-2 py-4">
          <Label htmlFor="project-name">Nombre</Label>
          <Input
            id="project-name"
            disabled={pending}
            placeholder="Bot Ventas Q1"
            value={name}
            onChange={(event) => setName(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") submit();
            }}
            autoFocus
          />
        </div>
        <DialogFooter>
          <Button onClick={submit} disabled={!name.trim() || pending}>
            Crear proyecto
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
