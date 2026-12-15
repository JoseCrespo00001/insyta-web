"use client";

import Link from "next/link";
import { type ReactNode, useEffect, useRef, useState } from "react";
import {
  Bot,
  ChevronDown,
  Download,
  Pencil,
  Play,
  RefreshCw,
  Sparkles,
  ThumbsUp,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { ApiError } from "@/lib/api";
import { triggerDownload } from "@/lib/projects/export";
import {
  simulateReply,
  type SimulationResult,
} from "@/lib/queries/improvements";
import type { GuideSection } from "./guide";

export function simulationFailure(error: unknown) {
  if (error instanceof ApiError) {
    switch (error.status) {
      case 402:
        return (
          <>
            Configurá la clave de DeepSeek en{" "}
            <Link
              className="underline"
              href="/perfil?section=extensiones"
              target="_blank"
              rel="noopener"
            >
              Proveedores de IA (nueva pestaña)
            </Link>
            .
          </>
        );
      case 401:
      case 403:
        return "Necesitás una sesión con permiso para auditar.";
      case 404:
        return "El mensaje ya no está disponible para esta auditoría. Revisá la evidencia.";
      case 409:
        return error.message || "Revisá el chat y las fuentes del supervisor.";
      case 429:
        return "Alcanzaste el límite de consultas. Probá más tarde.";
      case 502:
        return "DeepSeek no devolvió una respuesta válida. Probá más tarde.";
      case 504:
        return "DeepSeek demoró demasiado. Probá más tarde.";
    }
  }
  return "No pudimos obtener una simulación válida. Revisá la conexión e intentá de nuevo.";
}

type Props = { project: string; auditId: string; section: GuideSection };

export function simulationTurns(section: GuideSection) {
  const seen = new Set<string>();
  return section.evidence.flatMap((e) => {
    if (!e.chatId.trim() || !e.messageId?.trim() || seen.has(e.messageId))
      return [];
    seen.add(e.messageId);
    return [{ ...e, messageId: e.messageId }];
  });
}

export function Simulation({ project, auditId, section }: Props) {
  const turns = simulationTurns(section);
  const [selected, setSelected] = useState("");
  const turn = turns.find((t) => t.messageId === selected) ?? turns[0];
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const [error, setError] = useState<ReactNode>();
  const [result, setResult] = useState<SimulationResult>();
  const [liked, setLiked] = useState(false);
  const [edited, setEdited] = useState("");
  const [draft, setDraft] = useState<string>();
  const editing = draft !== undefined;
  const editor = useRef<HTMLTextAreaElement>(null);
  const editButton = useRef<HTMLButtonElement>(null);
  const wasEditing = useRef(false);
  useEffect(() => {
    if (editing) editor.current?.focus();
    else if (wasEditing.current) editButton.current?.focus();
    wasEditing.current = editing;
  }, [editing]);

  if (!turn) return null;
  const instruction = section.prompt.trim();
  const valid = instruction.length > 0 && instruction.length <= 4000;
  const current =
    result?.messageId === turn.messageId &&
    result?.conversationId === turn.chatId
      ? result
      : undefined;

  function reset(next?: SimulationResult) {
    setError(undefined);
    setResult(next);
    setLiked(false);
    setEdited("");
    setDraft(undefined);
  }
  async function run() {
    if (lock.current || !valid || editing) return;
    lock.current = true;
    setBusy(true);
    setError(undefined);
    try {
      reset(
        await simulateReply(project, auditId, {
          conversationId: turn.chatId,
          messageId: turn.messageId,
          instruction,
        }),
      );
    } catch (cause) {
      setError(simulationFailure(cause));
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  function download() {
    if (!current) return;
    const text = [
      "Simulación · " + section.title,
      "Auditoría " +
        auditId +
        " · " +
        current.conversationId +
        " · " +
        current.messageId,
      "Fuentes actuales · " + current.sourceNames.join(", "),
      "Instrucción · " + instruction,
      "Cliente · " + current.customer,
      "Antes · " + current.original,
      "Después simulado (" + current.model + ") · " + current.proposed,
      edited && "Edición manual · " + edited,
      liked && "Preferencia · Me sirve",
      "La simulación no modifica el bot ni demuestra una mejora efectiva.",
    ]
      .filter(Boolean)
      .join("\n\n")
      .replace(/(?:\d[\s.-]*){21}\d/g, "[cuenta omitida]");
    triggerDownload(
      "simulacion-" + auditId + "-" + current.messageId + ".txt",
      text,
      "text/plain;charset=utf-8",
    );
  }
  return (
    <section className="col-span-full min-w-0 space-y-3 border-t pt-4 text-sm">
      <div className="flex flex-wrap items-center gap-3">
        <h4 className="mr-auto flex items-center gap-2 text-base font-bold">
          <Sparkles className="size-5 text-brand-text" aria-hidden /> Simulador
          de respuestas
        </h4>
        {turns.length > 1 && (
          <label className="relative flex min-w-0 w-full items-center sm:max-w-sm">
            <span className="sr-only">Mensaje a simular</span>
            <select
              className="h-11 w-full min-w-0 cursor-pointer appearance-none truncate rounded-full border border-input bg-card pl-4 pr-9 font-semibold"
              disabled={busy || editing}
              value={turn.messageId}
              onChange={(e) => {
                setSelected(e.target.value);
                reset();
              }}
            >
              {turns.map((t, i) => (
                <option key={t.messageId} value={t.messageId}>
                  {i + 1}. {t.contact || t.chatId} · {t.note.slice(0, 80)}
                </option>
              ))}
            </select>
            <ChevronDown
              className="pointer-events-none absolute right-3 size-4"
              aria-hidden
            />
          </label>
        )}
        <Button
          disabled={!valid || busy || editing}
          aria-busy={busy}
          onClick={run}
          variant={current ? "outline" : "default"}
        >
          {busy || current ? (
            <RefreshCw
              className={busy ? "motion-safe:animate-spin" : ""}
              aria-hidden
            />
          ) : (
            <Play aria-hidden />
          )}
          {busy
            ? "Generando…"
            : current
              ? "Otra versión"
              : "Simular con DeepSeek"}
        </Button>
      </div>
      <p className="text-muted-foreground">
        {valid
          ? "DeepSeek recibe el historial previo y las fuentes actuales del negocio. Cada generación consume saldo y deja el bot sin cambios."
          : "La instrucción debe tener entre 1 y 4.000 caracteres."}
      </p>
      {error && (
        <p role="alert" className="font-semibold text-critical-text">
          {error}
        </p>
      )}
      {current && (
        <>
          <div className="space-y-1 rounded-2xl bg-muted p-4">
            <strong>{turn.contact || "Cliente"}</strong>
            <p className="whitespace-pre-wrap text-base">{current.customer}</p>
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            <div className="min-w-0 space-y-2">
              <h5 className="flex items-center gap-2 font-bold">
                <Bot className="size-5" aria-hidden />
                Antes · Bot original
              </h5>
              <p className="whitespace-pre-wrap rounded-2xl rounded-tr-sm bg-background p-4 text-base">
                {current.original}
              </p>
              <p className="text-muted-foreground">{turn.note}</p>
            </div>
            <div className="min-w-0 space-y-2">
              <h5 className="flex items-center gap-2 font-bold">
                <Sparkles className="size-5" aria-hidden />
                Después · {edited ? "Edición manual" : "Simulación"}
              </h5>
              {editing ? (
                <>
                  <Textarea
                    ref={editor}
                    aria-label="Editar propuesta"
                    rows={5}
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                  />
                  <div className="flex flex-wrap gap-2">
                    <Button
                      disabled={!draft.trim()}
                      onClick={() => {
                        setEdited(
                          draft.trim() === current.proposed ? "" : draft.trim(),
                        );
                        setLiked(false);
                        setDraft(undefined);
                      }}
                    >
                      Guardar edición
                    </Button>
                    <Button
                      variant="outline"
                      onClick={() => setDraft(undefined)}
                    >
                      Cancelar
                    </Button>
                  </div>
                </>
              ) : (
                <>
                  <p
                    role="status"
                    className="whitespace-pre-wrap rounded-2xl rounded-tr-sm bg-secondary p-4 text-base text-secondary-foreground"
                  >
                    {edited || current.proposed}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      variant={liked ? "default" : "outline"}
                      disabled={busy}
                      aria-pressed={liked}
                      onClick={() => setLiked(!liked)}
                    >
                      <ThumbsUp aria-hidden />
                      Me sirve
                    </Button>
                    <Button
                      variant="outline"
                      disabled={busy}
                      ref={editButton}
                      onClick={() => setDraft(edited || current.proposed)}
                    >
                      <Pencil aria-hidden />
                      Editar
                    </Button>
                  </div>
                </>
              )}
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-3">
            <p className="min-w-0 flex-1 basis-60 text-muted-foreground">
              {current.model} · Fuentes actuales ·{" "}
              {current.sourceNames.join(", ")}
            </p>
            <Button
              variant="outline"
              disabled={editing || busy}
              onClick={download}
            >
              <Download aria-hidden />
              Descargar simulación
            </Button>
          </div>
          <p className="text-muted-foreground">
            Tu edición y preferencia quedan solo en esta vista. Descargalas
            antes de cambiar de mensaje, generar otra versión o salir.
          </p>
        </>
      )}
    </section>
  );
}
