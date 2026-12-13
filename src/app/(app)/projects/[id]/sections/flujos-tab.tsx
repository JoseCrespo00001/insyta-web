"use client";

import * as React from "react";
import Link from "next/link";
import {
  ArrowRight,
  Bot,
  Eye,
  FileJson2,
  Loader2,
  MessageCircle,
  MessagesSquare,
  Trash2,
  Upload,
} from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ApiError } from "@/lib/api";
import { formatBytes, formatDate } from "@/lib/format";
import { useCreateFlow, useDeleteFlow } from "@/lib/queries";
import type { Flujo } from "@/lib/projects/types";

function FlowGuide() {
  return (
    <Card className="flex flex-col justify-center gap-5 bg-gradient-to-br from-secondary/25 to-card p-5 sm:p-6">
      <h3 className="font-semibold">Ejemplo de recorrido</h3>
      <ol className="flex items-start justify-between gap-1 text-center text-xs font-semibold sm:text-sm">
        {[
          { label: "Mensaje", icon: MessageCircle },
          { label: "Agente", icon: Bot },
          { label: "Respuesta", icon: MessagesSquare },
        ].map(({ label, icon: Icon }, index) => (
          <li
            key={label}
            className="relative flex min-w-0 flex-1 flex-col items-center gap-2"
          >
            <span
              className={
                index === 1
                  ? "rounded-2xl bg-primary p-3 text-primary-foreground"
                  : "rounded-2xl bg-secondary p-3 text-secondary-foreground"
              }
            >
              <Icon aria-hidden className="size-5 sm:size-6" />
            </span>
            {label}
            {index < 2 && (
              <ArrowRight
                aria-hidden
                className="absolute -right-0.5 top-3.5 size-4 translate-x-1/2 text-muted-foreground"
              />
            )}
          </li>
        ))}
      </ol>
      <p className="text-sm text-muted-foreground">
        El JSON de Langflow describe los nodos (<code>nodes</code>) y sus
        conexiones (<code>edges</code>).
      </p>
    </Card>
  );
}

function isObject(data: unknown): data is Record<string, unknown> {
  return typeof data === "object" && data !== null && !Array.isArray(data);
}

// Estos campos se consultan al extraer los agentes en la API.
function validNode(node: unknown) {
  if (!isObject(node)) return false;
  const data = node.data;
  if (data != null && !isObject(data)) return false;
  const kind = data?.type ?? node.type;
  return (
    (kind == null || typeof kind === "string") &&
    (data?.node == null || isObject(data.node))
  );
}

function parseFlow(text: string, filename: string) {
  const flowJson: unknown = JSON.parse(text);
  if (!isObject(flowJson) || !Object.keys(flowJson).length) return null;
  const data = "data" in flowJson ? flowJson.data : flowJson;
  if (
    !isObject(data) ||
    ("nodes" in data &&
      (!Array.isArray(data.nodes) || !data.nodes.every(validNode))) ||
    ("edges" in data && !Array.isArray(data.edges))
  )
    return null;
  const version = flowJson.last_tested_version;
  return {
    name:
      (typeof flowJson.name === "string" && flowJson.name.trim()) ||
      filename.replace(/\.json$/i, "").trim() ||
      "Flujo",
    version:
      typeof version === "number" || typeof version === "string"
        ? String(version).trim() || "1.0"
        : "1.0",
    flowJson,
  };
}

export function FlujosTab({
  flujos,
  projectId,
  canEdit = false,
}: {
  flujos: Flujo[];
  projectId: string;
  canEdit?: boolean;
}) {
  const fileRef = React.useRef<HTMLInputElement>(null);
  const createFlow = useCreateFlow(projectId);
  const deleteFlow = useDeleteFlow(projectId);
  const [reading, setReading] = React.useState(false);
  const [problem, setProblem] = React.useState("");
  const [deletingId, setDeletingId] = React.useState<string | null>(null);
  const uploading = reading || createFlow.isPending;
  const busy = uploading || deletingId !== null;
  async function handleFile(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file || !canEdit || busy) return;
    event.target.value = "";
    setProblem("");
    if (!/\.json$/i.test(file.name)) {
      setProblem("Elegí un archivo con extensión .json.");
      return;
    }
    setReading(true);
    let payload;
    try {
      payload = parseFlow(await file.text(), file.name);
    } catch {
      setProblem(
        "No pudimos leer el JSON. Revisá el archivo y volvé a subirlo.",
      );
      return;
    } finally {
      setReading(false);
    }
    if (!payload) {
      setProblem(
        "El archivo no tiene la estructura de un flujo. Revisá la exportación de Langflow.",
      );
      return;
    }
    createFlow.mutate(payload, {
      onSuccess: (flow) => toast.success(`Flujo «${flow.name}» subido.`),
      onError: (err) =>
        setProblem(
          err instanceof ApiError && err.status === 401
            ? "Iniciá sesión para subir flujos."
            : err instanceof ApiError && err.status === 403
              ? "No tenés permiso para subir flujos en este proyecto."
              : "No se pudo subir el flujo. Volvé a elegir el archivo para reintentar.",
        ),
    });
  }
  function handleDelete(flow: Flujo) {
    if (
      !canEdit ||
      busy ||
      !window.confirm(
        `¿Eliminar «${flow.name}»? También se quitarán sus versiones y mejoras.`,
      )
    )
      return;
    setDeletingId(flow.id);
    deleteFlow.mutate(flow.id, {
      onSuccess: () => toast.success(`Flujo «${flow.name}» eliminado.`),
      onError: (err) =>
        toast.error(
          err instanceof ApiError && err.status === 403
            ? "No tenés permiso para eliminar este flujo."
            : "No se pudo eliminar el flujo. Volvé a intentarlo.",
        ),
      onSettled: () => setDeletingId(null),
    });
  }
  const upload = canEdit && (
    <>
      <Button
        type="button"
        size="pill"
        className="px-5"
        disabled={busy}
        onClick={() => fileRef.current?.click()}
      >
        {uploading ? (
          <Loader2 aria-hidden className="motion-safe:animate-spin" />
        ) : (
          <Upload aria-hidden />
        )}
        {reading
          ? "Leyendo…"
          : createFlow.isPending
            ? "Subiendo…"
            : "Subir flujo"}
      </Button>
      <input
        ref={fileRef}
        type="file"
        className="hidden"
        aria-label="Archivo JSON del flujo"
        accept=".json,application/json"
        disabled={busy}
        onChange={handleFile}
      />
    </>
  );
  const error = problem && (
    <p role="alert" className="text-sm font-semibold text-critical-text">
      {problem}
    </p>
  );

  if (!flujos.length)
    return (
      <div className="grid gap-4 [overflow-wrap:anywhere] md:grid-cols-2">
        <Card className="flex flex-col items-start justify-between gap-5 p-5 sm:p-6">
          <div className="flex items-center gap-3 text-sm font-medium text-muted-foreground">
            <FileJson2
              aria-hidden
              className="size-11 rounded-2xl bg-muted p-2.5 text-foreground"
            />
            Sin flujos.
          </div>
          <div className="space-y-2">
            <h2 className="text-2xl font-bold leading-tight tracking-tight">
              {canEdit ? "Importá tu flujo de Langflow" : "Flujos del proyecto"}
            </h2>
            <p className="max-w-md text-sm text-muted-foreground">
              {canEdit
                ? "Exportá el flujo como JSON y subilo para contrastar los chats con las instrucciones del agente."
                : "Cuando el equipo suba un flujo, vas a poder consultar sus instrucciones acá."}
            </p>
          </div>
          {upload}
          {error}
        </Card>
        <FlowGuide />
      </div>
    );
  return (
    <div className="space-y-4 [overflow-wrap:anywhere]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-bold tracking-tight">
          Flujos del proyecto{" "}
          <span className="text-muted-foreground">· {flujos.length}</span>
        </h2>
        {upload}
      </div>
      {error}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {flujos.map((flow) => (
          <Card key={flow.id} className="flex flex-col gap-4 p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <FileJson2
                className="size-10 rounded-2xl bg-secondary p-2 text-secondary-foreground"
                aria-hidden
              />
              <span className="min-w-0 rounded-2xl bg-muted px-3 py-1 text-xs font-semibold">
                v{flow.version}
              </span>
            </div>
            <div className="space-y-1">
              <h3 className="text-lg font-bold leading-tight">{flow.name}</h3>
              <p className="text-sm text-muted-foreground">
                {flow.agentCount} {flow.agentCount === 1 ? "agente" : "agentes"}{" "}
                · {formatBytes(flow.sizeBytes)} · {formatDate(flow.createdAt)}
              </p>
            </div>
            <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t pt-3">
              <Button variant="outline" size="pill" className="px-4" asChild>
                <Link
                  href={`/flows/${encodeURIComponent(flow.id)}?from=project&project=${encodeURIComponent(projectId)}`}
                  aria-label={
                    flujos.length > 1 ? `Ver flujo ${flow.name}` : undefined
                  }
                >
                  <Eye aria-hidden /> Ver flujo
                </Link>
              </Button>
              {canEdit && (
                <Button
                  type="button"
                  variant="ghost"
                  size="pill"
                  className="px-3 text-critical-text"
                  disabled={busy}
                  onClick={() => handleDelete(flow)}
                >
                  {deletingId === flow.id ? (
                    <Loader2 className="motion-safe:animate-spin" aria-hidden />
                  ) : (
                    <Trash2 aria-hidden />
                  )}
                  {deletingId === flow.id ? "Eliminando…" : "Eliminar"}
                  <span className="sr-only"> flujo {flow.name}</span>
                </Button>
              )}
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}
