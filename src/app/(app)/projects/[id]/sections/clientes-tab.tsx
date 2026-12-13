"use client";

import * as React from "react";
import { Clock, Download, ShieldAlert, ShieldCheck } from "lucide-react";
import { toast } from "sonner";

import { QueryError } from "@/components/shared/query-error";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { downloadClientsCsv } from "@/lib/projects/export";
import {
  type ClientProfile,
  useClient,
  useClients,
} from "@/lib/queries/clients";
import { cn } from "@/lib/utils";

const ETIQUETA_LABEL: Record<string, string> = {
  lead_calificado: "Lead calificado",
  recurrente: "Recurrente",
  neutral: "Neutral",
  problematico: "Problemático",
};

function HourHistogram({ hours }: { hours: number[] }) {
  const max = Math.max(1, ...hours);
  return (
    <div className="flex h-16 items-end gap-0.5">
      {hours.map((n, h) => (
        <div
          key={h}
          className="flex-1 rounded-sm bg-primary/70"
          style={{ height: `${Math.max(2, (n / max) * 100)}%` }}
          title={`${h}:00 UTC · ${n} mensajes`}
        />
      ))}
    </div>
  );
}

function ProfileView({ p }: { p: ClientProfile }) {
  return (
    <div className="space-y-4 [overflow-wrap:anywhere]">
      <div className="flex items-center gap-2">
        {p.respectful ? (
          <ShieldCheck className="h-5 w-5 text-score-good" />
        ) : (
          <ShieldAlert className="h-5 w-5 text-score-critical" />
        )}
        <div>
          <p className="text-base font-semibold">{p.display}</p>
          <p className="text-xs text-muted-foreground">
            {p.respectful ? "Cliente respetuoso" : "Requiere cuidado"} ·{" "}
            {ETIQUETA_LABEL[p.etiqueta] ?? p.etiqueta}
            {p.fraudAttempts > 0
              ? ` · ${p.fraudAttempts} intento(s) de fraude`
              : ""}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-2 text-center">
        <div className="rounded-lg border p-2">
          <p className="text-lg font-bold">{p.conversations}</p>
          <p className="text-[11px] text-muted-foreground">Chats</p>
        </div>
        <div className="rounded-lg border p-2">
          <p className="text-lg font-bold">{p.avgScore ?? "—"}</p>
          <p className="text-[11px] text-muted-foreground">Puntaje</p>
        </div>
        <div className="rounded-lg border p-2">
          <p className="text-lg font-bold">
            {p.avgSatisfaction ?? "—"}
            <span className="text-xs text-muted-foreground">/5</span>
          </p>
          <p className="text-[11px] text-muted-foreground">Satisfacción</p>
        </div>
      </div>

      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span className="flex items-center gap-1">
            <Clock className="h-3.5 w-3.5" /> A qué hora responde (UTC)
          </span>
          {p.mostActiveHourUtc != null ? (
            <span>pico ~{p.mostActiveHourUtc}:00</span>
          ) : null}
        </div>
        <HourHistogram hours={p.responseHoursUtc} />
      </div>

      {p.topics.length ? (
        <div className="space-y-1.5">
          <p className="text-xs text-muted-foreground">Temas</p>
          <div className="flex flex-wrap gap-1.5">
            {p.topics.slice(0, 8).map(([topic, count]) => (
              <span
                key={topic}
                className="rounded-full bg-muted px-2 py-0.5 text-xs"
              >
                {topic} · {count}
              </span>
            ))}
          </div>
        </div>
      ) : null}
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
  const active = clients.some((client) => client.userKey === selected)
    ? selected
    : null;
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

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="max-w-xl text-sm text-muted-foreground">
          Elegí un cliente para ver sus temas y horarios de actividad (UTC).
        </p>
        <Button
          variant="outline"
          size="sm"
          onClick={handleDownload}
          disabled={downloading || clients.length === 0}
        >
          <Download aria-hidden className="mr-1 size-4" />{" "}
          {downloading ? "Descargando…" : "Descargar CSV"}
        </Button>
      </div>

      {isLoading ? (
        <p role="status" className="text-sm text-muted-foreground">
          Cargando clientes…
        </p>
      ) : clients.length === 0 ? (
        <Card>
          <CardContent className="p-6 text-sm text-muted-foreground">
            Todavía no hay clientes con perfil. Corré una auditoría y volvé.
          </CardContent>
        </Card>
      ) : (
        <div className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
          <div className="max-h-[45vh] space-y-1.5 overflow-y-auto p-1 lg:max-h-[65vh]">
            {clients.map((c) => (
              <button
                key={c.userKey}
                type="button"
                aria-pressed={active === c.userKey}
                onClick={() => setSelected(c.userKey)}
                className={cn(
                  "flex w-full items-center gap-3 rounded-2xl border p-3 text-left hover:bg-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring motion-safe:transition-colors",
                  active === c.userKey && "border-ring bg-primary/15",
                )}
              >
                {c.respectful ? (
                  <ShieldCheck className="h-4 w-4 shrink-0 text-score-good" />
                ) : (
                  <ShieldAlert className="h-4 w-4 shrink-0 text-score-critical" />
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="truncate text-sm font-medium">
                      {c.display}
                    </span>
                    <span
                      className={cn(
                        "rounded-full px-2 py-0.5 text-[11px] font-medium",
                        c.riesgoso
                          ? "bg-score-critical/15 text-score-critical"
                          : "bg-muted text-muted-foreground",
                      )}
                    >
                      {ETIQUETA_LABEL[c.etiqueta] ?? c.etiqueta}
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {c.conversations} {c.conversations === 1 ? "chat" : "chats"}{" "}
                    · Puntaje {c.avgScore ?? "—"} · Satisfacción{" "}
                    {c.avgSatisfaction == null ? "—" : `${c.avgSatisfaction}/5`}
                  </p>
                </div>
              </button>
            ))}
          </div>

          <Card>
            <CardContent className="p-4">
              {!active ? (
                <p className="py-8 text-center text-sm text-muted-foreground">
                  Elegí un cliente para ver su perfil.
                </p>
              ) : profileError ? (
                <QueryError
                  error={profileError}
                  retry={() => void reloadProfile()}
                />
              ) : !profile ? (
                <p
                  role="status"
                  className="py-8 text-center text-sm text-muted-foreground"
                >
                  Cargando perfil…
                </p>
              ) : (
                <ProfileView p={profile} />
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
