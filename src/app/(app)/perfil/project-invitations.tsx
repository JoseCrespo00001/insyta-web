"use client";

import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import {
  CheckCircle2,
  Clock,
  Copy,
  Link2,
  Mail,
  RefreshCw,
  UserPlus,
  XCircle,
} from "lucide-react";
import { QueryError } from "@/components/shared/query-error";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api, ApiError } from "@/lib/api";
import { formatDateTime } from "@/lib/format";

type Invitation = {
  id: string;
  email: string;
  expiresAt: string;
  status: "pending" | "accepted" | "expired";
};

function creationError(error: unknown) {
  if (error instanceof ApiError) {
    if (error.status === 409)
      return "Ese correo ya tiene acceso o una invitación pendiente.";
    if (error.status === 422) return "Verificá el correo e intentá de nuevo.";
    if (error.status === 403)
      return "Solo la administración puede invitar al proyecto.";
  }
  return "No pudimos crear la invitación. Revisá la lista antes de reintentar.";
}

type InvitationList = {
  invitations: Invitation[];
  contacts?: { id: string; email: string; role: string }[];
};

export function useProjectInvitations(projectId: string, enabled: boolean) {
  const endpoint =
    "/api/v1/projects/" + encodeURIComponent(projectId) + "/invitations";
  return useQuery({
    enabled,
    queryKey: ["project-invitations", projectId],
    queryFn: () => api.get<InvitationList>(endpoint),
    retry: false,
    refetchOnWindowFocus: "always",
  });
}

export function ProjectInvitations({ projectId }: { projectId: string }) {
  const list = useProjectInvitations(projectId, true);
  return <InvitationPanel projectId={projectId} list={list} />;
}

export function InvitationPanel({
  projectId,
  list,
  embedded = false,
}: {
  projectId: string;
  list: ReturnType<typeof useProjectInvitations>;
  embedded?: boolean;
}) {
  const endpoint =
    "/api/v1/projects/" + encodeURIComponent(projectId) + "/invitations";
  const [email, setEmail] = React.useState("");
  const [link, setLink] = React.useState("");
  const [error, setError] = React.useState("");
  const [copyStatus, setCopyStatus] = React.useState("");
  const [pending, setPending] = React.useState(false);
  const linkField = React.useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    if (link) linkField.current?.focus();
  }, [link]);

  async function create(event: React.FormEvent) {
    event.preventDefault();
    if (pending || !email.trim()) return;
    setError("");
    setLink("");
    setCopyStatus("");
    setPending(true);
    try {
      // Mantener la URL temporal fuera de la caché de consultas y mutaciones.
      const created = await api.post<Invitation & { token: string }>(endpoint, {
        email: email.trim(),
      });
      setLink(window.location.origin + "/invitacion#token=" + created.token);
    } catch (cause) {
      setError(creationError(cause));
    } finally {
      setPending(false);
      void list.refetch();
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      setCopyStatus("Enlace copiado.");
    } catch {
      linkField.current?.select();
      setCopyStatus("Copiá el enlace seleccionado de forma manual.");
    }
  }

  if (list.isPending) return <p role="status">Cargando invitaciones…</p>;
  if (list.isError && !link)
    return <QueryError error={list.error} retry={() => void list.refetch()} />;
  return (
    <div className="min-w-0 space-y-4">
      <div className="min-w-0 space-y-3 rounded-2xl bg-background p-4">
        {embedded && (
          <h3 className="flex items-center gap-2 text-lg font-bold">
            <UserPlus aria-hidden className="size-5" />
            Invitar a revisar
          </h3>
        )}
        {link ? (
          <div className="space-y-2 rounded-2xl bg-muted p-4">
            <p className="break-words text-sm">
              Compartilo en privado con{" "}
              <strong className="break-all">{email}</strong>. Solo se muestra
              esta vez.
            </p>
            <Label htmlFor="invitation-link">Enlace de invitación</Label>
            <Input
              id="invitation-link"
              ref={linkField}
              className="min-h-11"
              value={link}
              readOnly
              onFocus={(e) => e.currentTarget.select()}
            />
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                className="min-h-11 rounded-full"
                onClick={copy}
              >
                <Copy aria-hidden />
                Copiar enlace
              </Button>
              <Button
                type="button"
                variant="outline"
                className="min-h-11 rounded-full"
                onClick={() => {
                  setEmail("");
                  setLink("");
                }}
              >
                Invitar a otra persona
              </Button>
            </div>
            <p role="status" className="text-sm">
              {copyStatus}
            </p>
          </div>
        ) : (
          <form onSubmit={create} className="space-y-2">
            <Label htmlFor="invitation-email">Correo de la persona</Label>
            <div className="flex flex-wrap gap-2">
              <Input
                id="invitation-email"
                className="min-h-11 min-w-0 flex-[1_1_12rem] rounded-full bg-card px-4 text-base"
                placeholder="nombre@empresa.com"
                type="email"
                value={email}
                disabled={pending}
                autoComplete="off"
                required
                onChange={(event) => setEmail(event.target.value)}
                aria-describedby="invitation-info"
              />
              <Button
                type="submit"
                className="min-h-11 rounded-full"
                disabled={pending || !email.trim()}
              >
                <Link2 aria-hidden />
                {pending ? "Creando…" : "Crear invitación"}
              </Button>
            </div>
            <p id="invitation-info" className="text-sm text-muted-foreground">
              Compartí el enlace en privado. Vence en 48 horas y se usa una sola
              vez.
            </p>
            {error && (
              <p role="alert" className="text-sm font-semibold">
                {error}
              </p>
            )}
          </form>
        )}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="flex items-center gap-2 font-bold">
          <Mail aria-hidden className="size-5" />
          Invitaciones
        </h4>
        {!embedded && (
          <Button
            aria-label="Actualizar invitaciones"
            title="Actualizar invitaciones"
            type="button"
            variant="ghost"
            size="icon"
            disabled={list.isFetching}
            onClick={() => void list.refetch()}
          >
            <RefreshCw aria-hidden />
          </Button>
        )}
      </div>
      {list.isError ? (
        <p role="alert">No pudimos actualizar las invitaciones.</p>
      ) : list.data?.invitations.length ? (
        <ul className="max-h-64 divide-y overflow-auto">
          {list.data.invitations.map((item) => (
            <li
              key={item.id}
              className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm"
            >
              <div className="min-w-0 flex-[1_1_12rem]">
                <p className="font-semibold [overflow-wrap:anywhere]">
                  {item.email}
                </p>
                {item.status === "pending" && (
                  <p className="text-muted-foreground">
                    Vence el {formatDateTime(item.expiresAt)}
                  </p>
                )}
              </div>
              {item.status === "accepted" ? (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-primary px-3 py-1.5 font-semibold text-primary-foreground">
                  <CheckCircle2 aria-hidden className="size-4" />
                  Aceptada
                </span>
              ) : item.status === "pending" ? (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-secondary px-3 py-1.5 font-semibold text-secondary-foreground">
                  <Clock aria-hidden className="size-4" />
                  Pendiente
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-muted px-3 py-1.5 font-semibold text-muted-foreground">
                  <XCircle aria-hidden className="size-4" />
                  Vencida
                </span>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">
          Todavía no hay invitaciones en este proyecto.
        </p>
      )}
    </div>
  );
}
