import * as React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ChatPreview } from "@/components/shared/chat-preview";
import { useQueryClient } from "@tanstack/react-query";
import {
  Check,
  Columns3,
  ChevronDown,
  FileText,
  Loader2,
  Minus,
  MessagesSquare,
  Pin,
  Search,
  Sparkles,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { toast } from "sonner";

import { InstagramImport } from "./instagram-import";
import { ConversationWorkspace } from "@/components/shared/conversation-workspace";
import { ChatList } from "@/components/shared/chat-list";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { ApiError } from "@/lib/api";
import { conversationChannel, formatDate, formatDateTime } from "@/lib/format";
import {
  useDeleteConversation,
  useDeleteUpload,
  useUploadCsv,
  useUploads,
  useUploadStatus,
} from "@/lib/queries";
import type { Conversation, Satisfaction } from "@/lib/projects/types";
import { cn } from "@/lib/utils";

const SAT_CLASS: Record<Satisfaction, string> = {
  satisfecho: "bg-score-good/15 text-foreground",
  neutral: "bg-muted text-muted-foreground",
  insatisfecho: "bg-score-critical/15 text-foreground",
};

function SatisfactionBadge({ value }: { value: Satisfaction | null }) {
  if (!value) return null;
  return (
    <span
      className={cn(
        "rounded-full px-2 py-0.5 text-xs font-medium capitalize",
        SAT_CLASS[value],
      )}
    >
      {value}
    </span>
  );
}

type TriState = "all" | "some" | "none";

/** Checkbox tri-estado para el header del CSV (todas / algunas / ninguna). */
function GroupCheck({
  state,
  onToggle,
  label,
}: {
  state: TriState;
  onToggle: () => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={
        state === "all" ? "true" : state === "some" ? "mixed" : "false"
      }
      aria-label={label}
      onClick={onToggle}
      className={cn(
        "relative grid size-5 shrink-0 place-content-center rounded-md border border-input before:absolute before:-inset-3",
        state !== "none"
          ? "bg-primary text-primary-foreground"
          : "bg-transparent",
      )}
    >
      {state === "all" ? (
        <Check className="h-3.5 w-3.5" />
      ) : state === "some" ? (
        <Minus className="h-3.5 w-3.5" />
      ) : null}
    </button>
  );
}

export function ConversacionesTab({
  conversations,
  canEdit,
  projectId,
  onToggle,
  projectName,
  onSelect,
  onTogglePin,
  onDeleteConversation,
  onAuditSelected,
}: {
  conversations: Conversation[];
  canEdit: boolean;
  projectId: string;
  onToggle: (id: string) => void;
  projectName: string;
  onSelect: (ids: string[], selected: boolean) => void;
  onTogglePin: (id: string) => void;
  onDeleteConversation: (id: string) => void;
  onAuditSelected: (ids: string[]) => void;
}) {
  const [shown, setShown] = React.useState<Record<string, number>>({});
  const pageSize = 30;
  const [query, setQuery] = React.useState("");
  const search = React.useRef<HTMLInputElement>(null);
  function filterChats(value: string) {
    setQuery(value);
    setShown({});
  }
  const params = useSearchParams();
  const viewingId =
    params.getAll("chat").length === 1 ? params.get("chat") : null;
  const list = React.useRef<HTMLDivElement>(null);
  const origin = React.useRef<{ id: string; top: number; y: number } | null>(
    null,
  );
  function viewChat(id: string | null) {
    const url = new URL(window.location.href);
    url.searchParams.delete("compose");
    if (id) url.searchParams.set("chat", id);
    else url.searchParams.delete("chat");
    if (!viewingId && id) {
      origin.current = {
        id,
        top: list.current?.scrollTop ?? 0,
        y: window.scrollY,
      };
      window.history.pushState(null, "", url);
    } else if (!id && origin.current) {
      window.history.back();
    } else {
      window.history.replaceState(null, "", url);
    }
  }
  React.useEffect(() => {
    if (viewingId) return;
    if (origin.current && list.current) {
      list.current.scrollTop = origin.current.top;
      if (origin.current.y) window.scrollTo(0, origin.current.y);
      document
        .getElementById("chat-" + origin.current.id)
        ?.focus({ preventScroll: true });
      origin.current = null;
    }
  }, [viewingId]);
  const [collapsed, setCollapsed] = React.useState<Record<string, boolean>>({});
  const fileRef = React.useRef<HTMLInputElement>(null);
  const qc = useQueryClient();

  const deleteConv = useDeleteConversation(projectId);
  const deleteUpload = useDeleteUpload(projectId);
  const { data: uploadsData } = useUploads(projectId);

  function handleDeleteSelected(ids: string[]) {
    if (ids.length === 0) return;
    if (!window.confirm(`¿Eliminar ${ids.length} conversación(es)?`)) return;
    const toastId = toast.loading(`Eliminando ${ids.length} conversación(es)…`);
    Promise.all(ids.map((id) => deleteConv.mutateAsync(id)))
      .then(() =>
        toast.success(`${ids.length} conversación(es) eliminada(s)`, {
          id: toastId,
        }),
      )
      .catch((e) =>
        toast.error(e instanceof Error ? e.message : "No se pudo eliminar", {
          id: toastId,
        }),
      );
  }

  function handleDeleteCsv(uploadId: string, filename: string) {
    if (!window.confirm(`¿Eliminar el CSV "${filename}" y sus conversaciones?`))
      return;
    const toastId = toast.loading(`Eliminando CSV "${filename}"…`);
    deleteUpload.mutate(uploadId, {
      onSuccess: () =>
        toast.success(`CSV "${filename}" eliminado`, { id: toastId }),
      onError: (e) =>
        toast.error(e instanceof Error ? e.message : "No se pudo eliminar", {
          id: toastId,
        }),
    });
  }

  // Carga de CSV + seguimiento de progreso.
  const uploadCsv = useUploadCsv(projectId);
  const [uploadId, setUploadId] = React.useState<string | null>(null);
  const [uploadName, setUploadName] = React.useState("");
  const active = uploadsData?.find((u) =>
    ["pending", "processing"].includes(u.status),
  );
  const currentId = uploadId ?? active?.id ?? null;
  const {
    data: status,
    error: statusError,
    refetch,
  } = useUploadStatus(currentId);
  const [uploadFailed, setUploadFailed] = React.useState(false);
  const finished = React.useRef<string | null>(null);

  React.useEffect(() => {
    if (
      !status ||
      !currentId ||
      currentId === finished.current ||
      !["completed", "failed"].includes(status.status)
    )
      return;
    finished.current = currentId;
    const complete = status.status === "completed";
    setUploadFailed(!complete);
    if (complete) {
      const count = status.rows_processed;
      toast.success("Importación terminada", {
        description:
          count == null
            ? undefined
            : `${count} ${count === 1 ? "chat procesado" : "chats procesados"}`,
      });
    }
    setUploadId(null);
    void qc.invalidateQueries({ queryKey: ["conversations"] });
    void qc.invalidateQueries({ queryKey: ["dashboard"] });
    void qc.invalidateQueries({ queryKey: ["projects"] });
    void qc.invalidateQueries({ queryKey: ["uploads", projectId] });
  }, [status, currentId, qc, projectId]);
  // Buscamos la conversación viva por id (refleja pin/delete en tiempo real).
  const viewing = conversations.find((c) => c.id === viewingId) ?? null;

  function handleFile(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    upload(file);
  }

  function upload(file: File) {
    setUploadFailed(false);
    setUploadName(file.name);
    uploadCsv.mutate(file, {
      onSuccess: (res) => setUploadId(res.upload_id),
      onError: (err) => {
        toast.error(
          err instanceof ApiError && err.status === 401
            ? "Iniciá sesión para subir conversaciones"
            : "No se pudo confirmar la carga. Revisá el proyecto antes de reintentar.",
        );
      },
    });
  }

  const hidden = (
    <input
      ref={fileRef}
      type="file"
      accept=".csv,.txt,text/csv,text/plain"
      className="hidden"
      onChange={handleFile}
    />
  );

  const uploading =
    uploadCsv.isPending || (!!currentId && currentId !== finished.current);
  const kanban = (
    <Button asChild variant="secondary" size="sm">
      <Link href={`/conversations?project=${encodeURIComponent(projectId)}`}>
        <Columns3 aria-hidden /> Kanban
      </Link>
    </Button>
  );
  const actions = canEdit && (
    <>
      <InstagramImport
        project={projectName}
        disabled={uploading || !projectName}
        upload={upload}
      />
      <Button
        variant="outline"
        disabled={uploading}
        onClick={() => fileRef.current?.click()}
      >
        <Upload /> Subir CSV o TXT
      </Button>
      {hidden}
    </>
  );
  const progressCard =
    statusError && currentId ? (
      <div role="alert" className="flex flex-wrap items-center gap-2 text-sm">
        No se pudo verificar la carga.
        <Button onClick={() => void refetch()}>Consultar estado</Button>
      </div>
    ) : uploading ? (
      <div
        role="status"
        className="flex shrink-0 flex-wrap items-center gap-2 rounded-2xl bg-card px-4 py-2 text-sm"
      >
        <Loader2 aria-hidden className="size-4 motion-safe:animate-spin" />
        <span className="min-w-0 flex-1 truncate">
          {status ? "Procesando" : "Subiendo"}{" "}
          {uploadName || active?.filename || "conversaciones"}…
        </span>
        {status && (
          <>
            <progress
              aria-label="Importación"
              className="h-2 w-24 accent-brand-text"
              value={status.progress_pct}
              max={100}
            />
            <span className="tabular-nums">
              {status.rows_processed ?? 0}/{status.rows_total ?? "?"} ·{" "}
              {status.progress_pct}%
            </span>
          </>
        )}
      </div>
    ) : uploadFailed ? (
      <p role="alert" className="text-sm text-critical-text">
        Falló la importación. Revisá el formato antes de reintentar.
      </p>
    ) : null;

  if (conversations.length === 0) {
    return (
      <div className="space-y-4">
        {progressCard}
        <Card>
          <CardContent className="flex flex-col items-center gap-4 py-16 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-primary/15">
              <MessagesSquare className="size-6 text-brand-text" />
            </div>
            <div className="space-y-1">
              <p className="font-medium">Todavía no hay conversaciones</p>
              {canEdit && (
                <p className="text-sm text-muted-foreground">
                  Elegí la carpeta inbox de Instagram o un archivo de
                  conversaciones.
                </p>
              )}
            </div>
            <div className="flex flex-wrap justify-center gap-2">
              {actions}
              {kanban}
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  const q = query.trim().toLowerCase();
  const matches = (c: Conversation) =>
    !q ||
    c.externalId.toLowerCase().includes(q) ||
    c.contactName.toLowerCase().includes(q) ||
    c.preview.toLowerCase().includes(q);

  // Agrupar por CSV de origen (uploadGroupId real). Las fijadas primero.
  const byPinned = (a: Conversation, b: Conversation) =>
    Number(b.pinned) - Number(a.pinned);
  // Nombre/fecha reales del CSV (del endpoint de uploads), por uploadGroupId.
  const uploadById = new Map((uploadsData ?? []).map((u) => [u.id, u]));
  const groupIds = [...new Set(conversations.map((c) => c.uploadGroupId))];
  const groups = groupIds
    .map((gid, i) => {
      const all = conversations.filter((c) => c.uploadGroupId === gid);
      const up = uploadById.get(gid);
      const meta = {
        id: gid,
        filename:
          up?.filename ??
          (gid === "sin-grupo" ? "Conversaciones" : `CSV ${i + 1}`),
        loadedAt: up?.loadedAt,
      };
      const filtered = all.filter(matches).sort(byPinned);
      return {
        meta,
        all,
        total: filtered.length,
        visible: filtered.slice(0, shown[gid] ?? pageSize),
      };
    })
    .filter((g) => g.all.length > 0 && g.visible.length > 0);

  const results = groups.flatMap((g) =>
    collapsed[g.meta.id] ? [] : g.visible,
  );
  if (viewing) {
    const chats = groups.flatMap((g) =>
      collapsed[g.meta.id] ? [] : g.all.filter(matches).sort(byPinned),
    );
    return (
      <div className="flex min-w-0 flex-col gap-3 lg:min-h-0 lg:flex-1">
        {progressCard}
        <ChatList
          label="Conversaciones del proyecto"
          chats={chats}
          active={viewing.id}
          onOpen={viewChat}
        >
          {(navigation) => (
            <ConversationWorkspace
              conversation={viewing}
              navigation={navigation}
              channelHint={conversationChannel(
                viewing.platform,
                uploadById.get(viewing.uploadGroupId)?.filename,
              )}
              onBack={() => viewChat(null)}
              backLabel="Volver a conversaciones"
              onTogglePin={onTogglePin}
              onDelete={canEdit ? onDeleteConversation : undefined}
              onAudit={
                canEdit ? () => onAuditSelected([viewing.id]) : undefined
              }
            />
          )}
        </ChatList>
      </div>
    );
  }
  const selectedIds = results.filter((c) => c.selected).map((c) => c.id);
  const selectedCount = selectedIds.length;
  const allSelected = selectedCount === results.length && results.length > 0;

  return (
    <div className="flex min-w-0 flex-col gap-3 lg:min-h-0 lg:flex-1">
      <div className="flex shrink-0 flex-wrap items-center gap-2">
        <div className="relative min-w-0 basis-full sm:min-w-48 sm:flex-1">
          <Search
            aria-hidden
            className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
          />
          <Input
            ref={search}
            className="h-11 rounded-full bg-card pl-10 pr-11 focus-visible:ring-inset focus-visible:ring-offset-0"
            aria-label="Buscar por contacto, ID o vista previa"
            placeholder="Buscar chats"
            value={query}
            onChange={(e) => filterChats(e.target.value)}
          />
          {query && (
            <Button
              size="icon"
              variant="ghost"
              aria-label="Limpiar búsqueda"
              className="absolute right-0 top-0"
              onClick={() => {
                filterChats("");
                search.current?.focus();
              }}
            >
              <X aria-hidden />
            </Button>
          )}
        </div>
        {kanban}
        {canEdit && (
          <Button
            variant="outline"
            size="sm"
            disabled={!results.length}
            onClick={() =>
              onSelect(
                results.map((c) => c.id),
                !allSelected,
              )
            }
          >
            {allSelected ? "Quitar selección visible" : "Seleccionar visibles"}
          </Button>
        )}
        {canEdit && selectedCount > 0 ? (
          <>
            <Button size="sm" onClick={() => onAuditSelected(selectedIds)}>
              <Sparkles aria-hidden />
              Auditar ({selectedCount})
            </Button>
            <Button
              variant="outline"
              size="icon"
              aria-label={`Eliminar selección (${selectedCount})`}
              title="Eliminar selección"
              className="text-critical-text"
              disabled={deleteConv.isPending}
              onClick={() => handleDeleteSelected(selectedIds)}
            >
              <Trash2 aria-hidden />
            </Button>
          </>
        ) : (
          actions
        )}
      </div>
      {progressCard}
      {/* Grupos por CSV */}
      {groups.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center text-sm text-muted-foreground [overflow-wrap:anywhere]">
            Sin resultados para &ldquo;{query}&rdquo;.
          </CardContent>
        </Card>
      ) : (
        <div
          ref={list}
          className="space-y-3 lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:overscroll-contain"
        >
          {groups.map(({ meta, all, total, visible }) => {
            const selectedInGroup = visible.filter((c) => c.selected).length;
            const state: TriState =
              selectedInGroup === 0
                ? "none"
                : selectedInGroup === visible.length
                  ? "all"
                  : "some";
            const isCollapsed = collapsed[meta.id] ?? false;

            const toggleCollapse = () =>
              setCollapsed((prev) => ({ ...prev, [meta.id]: !isCollapsed }));

            return (
              <div key={meta.id} className="space-y-2">
                <div className="flex items-center gap-4 rounded-card bg-card px-4 py-1">
                  {canEdit && !isCollapsed && groups.length > 1 && (
                    <GroupCheck
                      state={state}
                      onToggle={() =>
                        onSelect(
                          visible.map((c) => c.id),
                          state !== "all",
                        )
                      }
                      label={`Seleccionar visibles de ${meta.filename}`}
                    />
                  )}
                  <button
                    type="button"
                    aria-expanded={!isCollapsed}
                    onClick={toggleCollapse}
                    className="flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded-xl text-left focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <FileText className="size-4 shrink-0" aria-hidden />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">
                        {meta.filename === "instagram-inbox.csv"
                          ? "Instagram"
                          : meta.filename}
                      </span>
                      <span className="block text-xs text-muted-foreground">
                        {meta.loadedAt && `${formatDate(meta.loadedAt)} · `}
                        {isCollapsed
                          ? `${all.length} conversaciones`
                          : `${visible.length} de ${total} resultados`}
                      </span>
                    </span>
                    {!isCollapsed && selectedInGroup > 0 && (
                      <span className="text-xs tabular-nums">
                        {selectedInGroup}/{visible.length}
                      </span>
                    )}
                    <ChevronDown
                      aria-hidden
                      className={cn(
                        "size-4 shrink-0 transition-transform",
                        isCollapsed && "-rotate-90",
                      )}
                    />
                  </button>
                  {canEdit && meta.id !== "sin-grupo" && !q ? (
                    <Button
                      variant="ghost"
                      size="icon"
                      className="shrink-0 text-muted-foreground hover:text-destructive"
                      disabled={deleteUpload.isPending}
                      aria-label={`Eliminar carga ${meta.filename}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDeleteCsv(meta.id, meta.filename);
                      }}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  ) : null}
                </div>

                {/* Conversaciones del CSV */}
                {!isCollapsed && (
                  <div className="grid grid-cols-1 gap-3 p-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                    {visible.map((c) => (
                      <Card
                        key={c.id}
                        className={cn(
                          "group flex flex-col px-4 pt-4 pb-1 shadow-none transition-colors hover:border-foreground/40",
                          canEdit &&
                            c.selected &&
                            "border-ring ring-1 ring-ring bg-primary/10",
                        )}
                      >
                        <ChatPreview
                          id={c.id}
                          name={c.contactName}
                          subtitle={
                            c.startedAt
                              ? formatDateTime(c.startedAt)
                              : c.externalId
                          }
                          preview={c.preview}
                          channel={conversationChannel(
                            c.platform,
                            meta.filename,
                          )}
                          count={c.messageCount}
                          score={c.score}
                          open={() => viewChat(c.id)}
                        />
                        <div className="flex min-h-12 items-center gap-1 border-t">
                          {canEdit && (
                            <label className="flex min-h-11 min-w-0 cursor-pointer items-center gap-2 text-sm font-bold">
                              <Checkbox
                                className="size-5 shrink-0 rounded-md border-input"
                                checked={c.selected}
                                onCheckedChange={() => onToggle(c.id)}
                                aria-label={`Seleccionar ${c.contactName}`}
                              />
                              <span className="truncate">
                                {c.selected ? "Seleccionada" : "Seleccionar"}
                              </span>
                            </label>
                          )}
                          <span className="ml-auto truncate">
                            <SatisfactionBadge value={c.satisfaction} />
                          </span>
                          <Button
                            size="icon"
                            variant={c.pinned ? "secondary" : "ghost"}
                            className="-mr-2"
                            onClick={() => onTogglePin(c.id)}
                            aria-label={`${c.pinned ? "Desfijar" : "Fijar"} ${c.contactName}`}
                            aria-pressed={c.pinned}
                            title={
                              c.pinned ? "Desfijar" : "Fijar en este navegador"
                            }
                          >
                            <Pin
                              aria-hidden
                              fill={c.pinned ? "currentColor" : "none"}
                            />
                          </Button>
                        </div>
                      </Card>
                    ))}
                    {visible.length < total && (
                      <div className="col-span-full flex flex-wrap items-center justify-center gap-3 p-3">
                        <span className="text-sm text-muted-foreground">
                          {visible.length} de {total} conversaciones
                        </span>
                        <Button
                          variant="outline"
                          onClick={() =>
                            setShown((prev) => ({
                              ...prev,
                              [meta.id]: visible.length + pageSize,
                            }))
                          }
                        >
                          Mostrar {Math.min(pageSize, total - visible.length)}{" "}
                          más
                        </Button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
