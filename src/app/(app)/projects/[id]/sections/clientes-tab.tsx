"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowLeft, ArrowUpRight, Clock, Download, Search } from "lucide-react";
import { toast } from "sonner";

import { QueryError } from "@/components/shared/query-error";
import { ScoreBadge } from "@/components/shared/score-badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { downloadClientsCsv } from "@/lib/projects/export";
import {
  type ClientSummary,
  type ClientProfile,
  useClient,
  useClients,
} from "@/lib/queries/clients";
import { cn } from "@/lib/utils";

function attention(c: ClientSummary) {
  return (
    c.riesgoso ||
    !c.respectful ||
    c.fraudAttempts > 0 ||
    (c.avgSatisfaction != null && c.avgSatisfaction <= 2) ||
    (c.avgScore != null && c.avgScore < 50)
  );
}

function initials(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => Array.from(part)[0])
    .join("")
    .toUpperCase();
}

function Activity({ hours }: { hours: number[] }) {
  const max = Math.max(0, ...hours);
  if (!max) return null;
  const label = (h: number) => String(h).padStart(2, "0") + ":00";
  const values = hours.flatMap((n, h) =>
    n ? [label(h) + " · " + n + (n === 1 ? " mensaje" : " mensajes")] : [],
  );
  return (
    <Card className="space-y-3 p-5">
      <h3 className="flex flex-wrap items-center gap-2 font-semibold">
        <Clock aria-hidden className="size-4" />
        Mensajes del cliente · UTC
        <span className="ml-auto rounded-full bg-muted px-3 py-1 text-xs">
          Pico · {label(hours.indexOf(max))} ({max})
        </span>
      </h3>
      <div
        className="flex h-20 items-end gap-1"
        role="img"
        aria-label={values.join(", ")}
      >
        {hours.map((n, h) => (
          <span
            key={h}
            title={label(h) + " · " + n}
            className={cn(
              "flex-1 rounded-full",
              n === max
                ? "bg-brand-text"
                : n
                  ? "bg-brand-text/50"
                  : "bg-border",
            )}
            style={{ height: n ? (n / max) * 100 + "%" : "2px" }}
          />
        ))}
      </div>
      <div
        className="flex justify-between text-xs tabular-nums text-muted-foreground"
        aria-hidden
      >
        {[0, 6, 12, 18, 23].map((h) => (
          <span key={h}>{label(h)}</span>
        ))}
      </div>
    </Card>
  );
}

function ProfileView({
  p,
  projectId,
}: {
  p: ClientProfile;
  projectId: string;
}) {
  const hasSignals =
    p.avgScore != null || p.avgSatisfaction != null || p.frustratedCount > 0;
  return (
    <div className="space-y-3 [overflow-wrap:anywhere]">
      <Card className="space-y-4 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0 flex-1 basis-40">
            <h2 className="text-2xl font-bold tracking-tight">{p.display}</h2>
            <p className="text-sm text-muted-foreground">
              {p.conversations} {p.conversations === 1 ? "chat" : "chats"}
              {p.etiqueta === "recurrente" && " · Recurrente"}
              {p.etiqueta === "lead_calificado" && " · Lead calificado"}
            </p>
          </div>
          {p.latestConversationId && (
            <Button size="pill" className="px-4" asChild>
              <Link
                href={
                  "/projects/" +
                  encodeURIComponent(projectId) +
                  "?tab=conversaciones&chat=" +
                  encodeURIComponent(p.latestConversationId)
                }
              >
                {p.conversations === 1 ? "Abrir chat" : "Último chat"}
                <ArrowUpRight aria-hidden />
              </Link>
            </Button>
          )}
        </div>
        {hasSignals ? (
          <dl className="grid grid-cols-2 gap-2">
            <div className="rounded-3xl bg-secondary p-4 text-secondary-foreground">
              <dt className="text-sm font-semibold">Puntaje del agente</dt>
              <dd className="mt-1 text-3xl font-bold">
                {p.avgScore ?? "—"}
                {p.avgScore != null && <span className="text-sm"> / 100</span>}
              </dd>
            </div>
            <div className="rounded-3xl bg-muted p-4">
              <dt className="text-sm font-semibold">Satisfacción estimada</dt>
              <dd className="mt-1 text-3xl font-bold">
                {p.avgSatisfaction ?? "—"}
                {p.avgSatisfaction != null && (
                  <span className="text-sm"> / 5</span>
                )}
              </dd>
            </div>
          </dl>
        ) : (
          <p className="rounded-2xl bg-muted p-3 text-sm">
            Sin datos de evaluación
          </p>
        )}
        {p.frustratedCount > 0 && (
          <p className="text-sm font-semibold text-critical-text">
            Frustración en {p.frustratedCount}{" "}
            {p.frustratedCount === 1 ? "chat" : "chats"}
          </p>
        )}
        {(p.riesgoso || !p.respectful || p.fraudAttempts > 0) && (
          <p className="text-sm text-critical-text">
            Revisar conducta
            {p.fraudAttempts > 0 &&
              " · Posible fraude (" + p.fraudAttempts + ")"}
          </p>
        )}
        {p.topics.length > 0 && (
          <ul aria-label="Temas" className="flex flex-wrap gap-2">
            {p.topics.slice(0, 8).map(([topic, n]) => (
              <li
                key={topic}
                className="rounded-2xl bg-muted px-3 py-2 text-sm"
              >
                {topic} · <strong>{n}</strong>
              </li>
            ))}
          </ul>
        )}
      </Card>
      <Activity hours={p.responseHoursUtc} />
    </div>
  );
}

export function ClientesTab({ projectId }: { projectId: string }) {
  const {
    data: clients = [],
    isLoading,
    error,
    refetch,
  } = useClients(projectId);
  const [selected, setSelected] = React.useState<string | null>(null);
  const [query, setQuery] = React.useState("");
  const [priority, setPriority] = React.useState(false);
  const [detail, setDetail] = React.useState(false);
  const search = React.useRef<HTMLInputElement>(null);
  const back = React.useRef<HTMLButtonElement>(null);
  const list = React.useRef<HTMLDivElement>(null);
  const normalize = (value: string) =>
    value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();
  const key = normalize(query);
  const matched = clients.filter((c) => normalize(c.display).includes(key));
  const flagged = matched.filter(attention);
  const visible = priority ? flagged : matched;
  const active =
    visible.find((c) => c.userKey === selected)?.userKey ??
    visible[0]?.userKey ??
    null;
  const {
    data: profile,
    error: profileError,
    refetch: reloadProfile,
  } = useClient(projectId, active);
  const [downloading, setDownloading] = React.useState(false);
  async function handleDownload() {
    setDownloading(true);
    try {
      await downloadClientsCsv(projectId);
    } catch {
      toast.error("No se pudo exportar el CSV de clientes");
    } finally {
      setDownloading(false);
    }
  }
  if (error) return <QueryError error={error} retry={() => void refetch()} />;
  if (isLoading) return <p role="status">Cargando clientes…</p>;
  if (!clients.length)
    return (
      <Card className="p-6 text-sm">
        Todavía no hay clientes en este proyecto.
      </Card>
    );
  return (
    <div className="grid min-w-0 gap-4 lg:h-full lg:grid-cols-[minmax(0,4fr)_minmax(0,6fr)] lg:grid-rows-[minmax(0,1fr)]">
      <Card
        className={cn(
          "min-h-0 flex-col gap-3 p-3 sm:p-4 lg:flex",
          detail && active ? "hidden" : "flex",
        )}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-xl font-bold">
            Clientes{" "}
            <span className="text-sm text-muted-foreground">
              {clients.length}
            </span>
          </h2>
          <Button
            variant="outline"
            size="pill"
            className="px-4"
            aria-label="Descargar CSV de todos los clientes"
            onClick={handleDownload}
            disabled={downloading}
          >
            <Download aria-hidden />
            {downloading ? "Descargando…" : "CSV"}
          </Button>
        </div>
        <div className="relative">
          <Search aria-hidden className="absolute left-4 top-3.5 size-4" />
          <Input
            ref={search}
            type="search"
            className="h-11 rounded-full pl-10"
            aria-label="Buscar cliente"
            placeholder="Buscar cliente"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setDetail(false);
            }}
          />
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            size="pill"
            className="px-4"
            variant={!priority ? "default" : "outline"}
            aria-pressed={!priority}
            onClick={() => setPriority(false)}
          >
            Todos · {matched.length}
          </Button>
          <Button
            size="pill"
            className="px-4"
            variant={priority ? "secondary" : "outline"}
            aria-pressed={priority}
            onClick={() => setPriority(true)}
          >
            Atención · {flagged.length}
          </Button>
        </div>
        {priority && (
          <p className="text-xs text-muted-foreground">
            Agente por debajo de 50, satisfacción de 2 o menos o alerta de
            conducta.
          </p>
        )}
        <div
          ref={list}
          className="min-h-0 space-y-1 overflow-y-auto overscroll-contain p-1"
        >
          {!visible.length && (
            <div className="space-y-2 p-3">
              <p role="status" className="text-sm">
                Sin coincidencias.
              </p>
              <Button
                type="button"
                variant="outline"
                size="pill"
                className="min-h-11 px-4"
                onClick={() => {
                  setQuery("");
                  setPriority(false);
                  setDetail(false);
                  search.current?.focus();
                }}
              >
                Limpiar filtros
              </Button>
            </div>
          )}
          {visible.map((c) => (
            <button
              type="button"
              key={c.userKey}
              aria-pressed={active === c.userKey}
              className={cn(
                "flex w-full items-center gap-3 rounded-3xl p-3 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring",
                active === c.userKey
                  ? "bg-primary text-primary-foreground"
                  : "hover:bg-muted",
              )}
              onClick={() => {
                setSelected(c.userKey);
                if (window.matchMedia?.("(max-width: 1023px)")?.matches) {
                  setDetail(true);
                  requestAnimationFrame(() => back.current?.focus());
                }
              }}
            >
              <span
                aria-hidden
                className="grid size-10 shrink-0 place-items-center rounded-full bg-card text-sm font-bold text-card-foreground"
              >
                {initials(c.display)}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold">
                  {c.display}
                </span>
                <span className="block text-sm">
                  {c.conversations} {c.conversations === 1 ? "chat" : "chats"}
                  {attention(c) && " · Atención"}
                </span>
              </span>
              <ScoreBadge score={c.avgScore} />
            </button>
          ))}
        </div>
      </Card>
      {active && (
        <section
          aria-label="Perfil del cliente"
          className={cn(
            "min-h-0 min-w-0 space-y-3 overflow-y-auto overscroll-contain lg:block lg:space-y-0",
            !detail && "hidden",
          )}
        >
          <Button
            ref={back}
            variant="outline"
            size="pill"
            className="lg:hidden"
            onClick={() => {
              setDetail(false);
              requestAnimationFrame(() =>
                list.current
                  ?.querySelector<HTMLButtonElement>("[aria-pressed=true]")
                  ?.focus(),
              );
            }}
          >
            <ArrowLeft aria-hidden />
            Clientes
          </Button>
          {profileError ? (
            <QueryError
              error={profileError}
              retry={() => void reloadProfile()}
            />
          ) : !profile || profile.userKey !== active ? (
            <p role="status">Cargando perfil…</p>
          ) : (
            <ProfileView p={profile} projectId={projectId} />
          )}
        </section>
      )}
    </div>
  );
}
