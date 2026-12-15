"use client";

import * as React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ArrowUpRight,
  Bookmark,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleAlert,
  CircleDashed,
  Clock3,
  FolderKanban,
  Layers,
  MessagesSquare,
  RefreshCw,
  Search,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import {
  AssigneeFilter,
  AssigneeProgress,
} from "@/components/shared/assignee-filter";
import { ConversationWorkspace } from "@/components/shared/conversation-workspace";
import { QueryError } from "@/components/shared/query-error";
import { ChatList, type ChatNavigation } from "@/components/shared/chat-list";
import { ChatPreview } from "@/components/shared/chat-preview";
import type { Conversation } from "@/lib/projects/types";
import { canEditProject } from "@/lib/projects/permissions";
import { makeConversationStub } from "@/lib/projects/empty";
import {
  useAudit,
  useGlobalConversations,
  useProjects,
  useMe,
  type GlobalReview,
} from "@/lib/queries";
import {
  reviewError,
  useReviewChange,
  useProjectReviewers,
  type Stage,
} from "@/lib/queries/reviews";
import { cn } from "@/lib/utils";
import { projectLabel } from "../improvements/links";
import { stages } from "../projects/[id]/sections/review-controls";
import {
  entries,
  filterEntries,
  reviewerOptions,
  destination,
  pageSize,
  type Entry,
  type Filter,
} from "./conversation-board";

const filters = {
  todo: { label: stages.todo, Icon: CircleDashed },
  doing: { label: stages.doing, Icon: Clock3 },
  done: { label: stages.done, Icon: CheckCircle2 },
  all: { label: "Todas", Icon: Layers },
};
function useBookmarks() {
  const { data: me } = useMe();
  const key =
    me?.userId && me.orgId ? `insyta:guardadas:${me.orgId}:${me.userId}` : null;
  const [state, setState] = React.useState<{ key: string; ids: Set<string> }>();
  React.useEffect(() => {
    if (!key) return;
    const load = () => {
      try {
        const raw = JSON.parse(localStorage.getItem(key) ?? "[]");
        setState({
          key,
          ids: new Set(
            Array.isArray(raw)
              ? raw.filter((id) => typeof id === "string")
              : [],
          ),
        });
      } catch {
        setState({ key, ids: new Set() });
      }
    };
    load();
    window.addEventListener("storage", load);
    return () => window.removeEventListener("storage", load);
  }, [key]);
  const active = state?.key === key ? state : undefined;
  function toggle(id: string) {
    if (!active) return;
    const ids = new Set(active.ids);
    if (ids.has(id)) ids.delete(id);
    else ids.add(id);
    try {
      localStorage.setItem(active.key, JSON.stringify([...ids]));
      setState({ ...active, ids });
    } catch {
      toast.error("El navegador no permite guardar esta conversación.");
    }
  }
  return { ids: active?.ids, toggle };
}

function ChangeStage({ review, name }: { review: GlobalReview; name: string }) {
  const move = useReviewChange(review.audit_id);
  return (
    <label className="relative inline-flex min-w-0 items-center">
      <select
        className="h-11 max-w-full cursor-pointer appearance-none truncate rounded-full bg-transparent pl-1 pr-5 text-sm font-bold outline-offset-2 disabled:opacity-60"
        aria-label={`Estado de ${name}`}
        value={review.stage}
        disabled={move.isPending}
        onChange={(e) =>
          move.mutate(
            {
              version: review.version,
              id: review.id,
              stage: e.target.value as Stage,
            },
            {
              onError: (err) => toast.error(reviewError(err)),
              onSuccess: () => toast.success("Estado actualizado"),
            },
          )
        }
      >
        {Object.entries(stages).map(([value, label]) => (
          <option key={value} value={value}>
            {value === "done" ? "Revisada" : label}
          </option>
        ))}
      </select>
      <ChevronDown
        aria-hidden
        className="pointer-events-none absolute right-0 size-4"
      />
    </label>
  );
}

type ActionProps = {
  role?: string;
  row: Entry;
  saved: boolean | undefined;
  toggle: () => void;
};
function ChatActions({ row, saved, toggle, role }: ActionProps) {
  const { chat, name } = row;
  const review = chat.review;
  const oldResult = review === undefined && chat.score != null;
  const target =
    review || oldResult || canEditProject(role) ? destination(row) : null;
  return (
    <>
      {target && (
        <Link
          href={target}
          prefetch={false}
          aria-label={`${review ? "Abrir Kanban de" : oldResult ? "Ver auditorías de" : "Preparar auditoría de"} ${name}`}
          className="ml-auto inline-flex min-h-11 items-center justify-center rounded-full px-1.5 text-[13px] font-bold text-brand-text hover:underline focus-visible:ring-2 focus-visible:ring-ring"
        >
          {review ? "Kanban" : oldResult ? "Auditorías" : "Auditar"}
        </Link>
      )}
      <Button
        size="icon"
        variant={saved ? "secondary" : "ghost"}
        disabled={saved === undefined}
        aria-pressed={!!saved}
        aria-label={`${saved ? "Quitar de guardadas" : "Guardar"} ${name}`}
        title={saved ? "Quitar de guardadas" : "Guardar en este navegador"}
        onClick={toggle}
        className={cn("last:-mr-2", !target && "ml-auto")}
      >
        <Bookmark aria-hidden fill={saved ? "currentColor" : "none"} />
      </Button>
    </>
  );
}

function chatScore({ chat }: Entry) {
  return chat.review
    ? chat.review.score
    : chat.review === undefined
      ? chat.score
      : null;
}

function ChatCard({
  role,
  row,
  saved,
  toggle,
  open,
}: ActionProps & { open: () => void }) {
  const { chat, name, channel, stage, project } = row;
  const review = chat.review;
  const StageIcon = filters[stage].Icon;
  const score = chatScore(row);
  const alert = review?.needs_intervention;
  const oldResult = review === undefined && score != null;
  return (
    <Card
      className={cn(
        "group flex min-w-0 flex-col rounded-[24px] border-border/70 px-4 pt-4 pb-1.5 shadow-none motion-safe:transition-colors hover:border-foreground/40",
        saved && "border-ring ring-1 ring-ring",
      )}
    >
      <ChatPreview
        id={chat.public_id}
        name={name}
        subtitle={project}
        preview={review?.topic || chat.preview}
        channel={channel}
        count={chat.message_count}
        score={score}
        alert={alert}
        open={open}
      />
      {review && (
        <span className="truncate pb-2 text-xs font-medium text-muted-foreground">
          Responsable · {row.assigneeName || "Sin asignar"}
        </span>
      )}
      <div className="flex min-w-0 items-center gap-1 border-t border-border pt-1">
        <StageIcon
          aria-hidden
          className={cn(
            "size-[17px] shrink-0",
            stage === "todo"
              ? "text-critical-text"
              : stage === "done"
                ? "text-brand-text"
                : "text-foreground dark:text-secondary",
          )}
        />
        {review?.can_move && role && role !== "reader" ? (
          <ChangeStage review={review} name={name} />
        ) : (
          <span
            className="truncate text-[13px] font-bold"
            title={
              review
                ? stages[stage]
                : oldResult
                  ? "Estado sin confirmar"
                  : "Sin auditar"
            }
          >
            {oldResult
              ? "Ver estado"
              : stage === "done"
                ? "Revisada"
                : stages[stage]}
          </span>
        )}
        <ChatActions role={role} row={row} saved={saved} toggle={toggle} />
      </div>
    </Card>
  );
}

// Se consulta el informe de la corrida solo al abrir la tarjeta.
// Los veredictos globales pueden corresponder a una auditoría distinta.
function ChatDetail({
  role,
  row,
  back,
  navigation,
  saved,
  toggle,
}: ActionProps & { back: () => void; navigation: ChatNavigation }) {
  const { chat } = row;
  const audit = useAudit(chat.review?.audit_id ?? "");
  if (chat.review && (audit.error || !audit.data)) {
    return (
      <div className="space-y-3">
        <Button variant="outline" onClick={back}>
          Volver al tablero
        </Button>
        {audit.error ? (
          <QueryError error={audit.error} retry={() => void audit.refetch()} />
        ) : (
          <p role="status">Cargando evaluación…</p>
        )}
      </div>
    );
  }
  const snapshot = (
    audit.data?.report.conversations as Conversation[] | undefined
  )?.find((c) => c.id === chat.public_id);
  const summary = {
    ...makeConversationStub({
      id: chat.public_id,
      contactName: row.name,
      externalId: chat.external_id,
      preview: chat.preview,
      score: chat.review ? null : chat.score,
    }),
    messageCount: chat.message_count,
    platform: chat.platform,
    startedAt: chat.started_at,
    resolved: chat.resolved,
  };
  return (
    <ConversationWorkspace
      conversation={snapshot ?? summary}
      audit={audit.data}
      navigation={navigation}
      channelHint={row.channel}
      actions={
        <ChatActions role={role} row={row} saved={saved} toggle={toggle} />
      }
      onBack={back}
      backLabel="Volver al tablero"
    />
  );
}

const noBookmarks = new Set<string>();
export function ConversationsView() {
  const { data, isLoading, refetch, isFetching, error } =
    useGlobalConversations();
  const projects = useProjects();
  const params = useSearchParams();
  const project = params.get("project") ?? "";
  const chatId = params.get("chat");
  const [selectedStage, setStage] = React.useState<Filter>();
  const [alerts, setAlerts] = React.useState(false);
  const [saved, setSaved] = React.useState(false);
  const [query, setQuery] = React.useState("");
  const [page, setPage] = React.useState(0);
  const list = React.useRef<HTMLDivElement>(null);
  const returnTo = React.useRef<
    { id: string; top: number; y: number } | undefined
  >(undefined);
  const role = useMe().data?.role;
  const bookmarks = useBookmarks();
  const rows = React.useMemo(
    () => entries(data ?? [], projects.data ?? []),
    [data, projects.data],
  );
  const projectRows = React.useMemo(
    () => (project ? rows.filter((row) => row.projectId === project) : rows),
    [rows, project],
  );
  // Con un único proyecto también podemos mostrar quién aún no recibió tarjetas.
  const teamId =
    project || (projects.data?.length === 1 ? projects.data[0].publicId : "");
  const team = useProjectReviewers(teamId);
  const roster = team.isError ? undefined : team.data?.members;
  const options = React.useMemo(
    () => reviewerOptions(projectRows, roster),
    [projectRows, roster],
  );
  const reviewer = options.length ? (params.get("reviewer") ?? "") : "";
  const stage = selectedStage ?? (reviewer ? "all" : "todo");
  const { matches, counts, unknownAlerts } = filterEntries(
    projectRows,
    { query, stage, alerts, saved, reviewer },
    bookmarks.ids ?? noBookmarks,
  );
  const lastPage = Math.max(0, Math.ceil(matches.length / pageSize) - 1);
  const current = Math.min(page, lastPage);
  const visible = matches.slice(current * pageSize, (current + 1) * pageSize);
  const selected = chatId
    ? projectRows.find((r) => r.chat.public_id === chatId)
    : null;
  function reset() {
    setPage(0);
    list.current?.scrollTo?.(0, 0);
  }
  function changeProject(value: string, nextStage = stage) {
    const url = new URL(location.href);
    if (value) url.searchParams.set("project", value);
    else url.searchParams.delete("project");
    url.searchParams.delete("reviewer");
    window.history.replaceState(null, "", url);
    setStage(nextStage);
    reset();
  }
  function changeReviewer(value: string) {
    const url = new URL(location.href);
    if (value) url.searchParams.set("reviewer", value);
    else url.searchParams.delete("reviewer");
    window.history.replaceState(null, "", url);
    setStage("all");
    reset();
  }
  function open(id: string) {
    const url = new URL(location.href);
    url.searchParams.set("chat", id);
    if (chatId) {
      window.history.replaceState(null, "", url);
      return;
    }
    returnTo.current = {
      id,
      top: list.current?.scrollTop ?? 0,
      y: window.scrollY,
    };
    window.history.pushState(null, "", url);
  }
  function back() {
    if (returnTo.current) {
      window.history.back();
      return;
    }
    const url = new URL(location.href);
    url.searchParams.delete("chat");
    window.history.replaceState(null, "", url);
  }
  React.useEffect(() => {
    if (chatId) return;
    const origin = returnTo.current;
    if (origin && list.current) {
      list.current.scrollTop = origin.top;
      if (origin.y) window.scrollTo(0, origin.y);
      document
        .getElementById("chat-" + origin.id)
        ?.focus({ preventScroll: true });
      returnTo.current = undefined;
    }
  }, [chatId]);
  if (error) return <QueryError error={error} retry={() => void refetch()} />;
  if (isLoading || (project && projects.isLoading))
    return <p role="status">Cargando conversaciones…</p>;
  if (chatId) {
    if (!selected)
      return (
        <div className="space-y-3">
          <p role="alert">Conversación no disponible.</p>
          <Button onClick={back}>Volver al tablero</Button>
        </div>
      );
    const chats = matches.map((row) => ({
      id: row.chat.public_id,
      contactName: row.name,
      externalId: row.chat.external_id,
      project: row.project,
      preview: row.chat.review?.topic || row.chat.preview || "",
      score: chatScore(row),
      messageCount: row.chat.message_count,
      saved: bookmarks.ids?.has(row.chat.public_id),
    }));
    return (
      <ChatList
        label="Conversaciones del tablero"
        chats={chats}
        active={chatId}
        onOpen={open}
      >
        {(navigation) => (
          <ChatDetail
            role={role}
            row={selected}
            key={selected.chat.public_id}
            navigation={navigation}
            saved={bookmarks.ids?.has(chatId)}
            toggle={() => bookmarks.toggle(chatId)}
            back={back}
          />
        )}
      </ChatList>
    );
  }
  const currentProject = projects.data?.find((p) => p.publicId === project);
  return (
    <section
      className="flex min-h-0 min-w-0 flex-1 flex-col gap-4"
      aria-label="Kanban de conversaciones"
    >
      <header className="flex flex-wrap items-center gap-2">
        <h1 className="mr-auto text-3xl font-extrabold tracking-tight">
          Conversaciones
        </h1>
        <div className="relative flex min-w-0 max-w-full items-center">
          <FolderKanban
            className="pointer-events-none absolute left-4 size-4"
            aria-hidden
          />
          <select
            className="h-11 max-w-full cursor-pointer appearance-none truncate rounded-full border border-input bg-card pl-10 pr-9 text-sm font-bold sm:max-w-72"
            aria-label="Filtrar por proyecto"
            value={project}
            onChange={(e) => changeProject(e.target.value)}
          >
            <option value="">Todos los proyectos</option>
            {project && !currentProject && (
              <option value={project}>Proyecto no disponible</option>
            )}
            {projects.data?.map((p) => (
              <option key={p.publicId} value={p.publicId}>
                {projectLabel(p, projects.data ?? [])}
              </option>
            ))}
          </select>
          <ChevronDown
            className="pointer-events-none absolute right-3 size-4"
            aria-hidden
          />
        </div>
        {options.length > 0 && (
          <AssigneeFilter
            options={options}
            value={reviewer}
            onChange={changeReviewer}
          />
        )}
        {project && currentProject && (
          <Button asChild variant="outline">
            <Link href={`/projects/${project}?tab=conversaciones`}>
              Ver proyecto <ArrowUpRight aria-hidden />
            </Link>
          </Button>
        )}
        <Button
          size="icon"
          variant="outline"
          aria-label="Actualizar conversaciones"
          disabled={isFetching}
          onClick={() => {
            void refetch();
            void projects.refetch();
            if (teamId) void team.refetch();
          }}
        >
          <RefreshCw
            aria-hidden
            className={cn(isFetching && "motion-safe:animate-spin")}
          />
        </Button>
      </header>
      {projects.error && (
        <QueryError
          error={projects.error}
          retry={() => void projects.refetch()}
        />
      )}
      <AssigneeProgress options={options} value={reviewer} />
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[210px] flex-1">
          <Search
            aria-hidden
            className="pointer-events-none absolute left-4 top-3 size-5"
          />
          <Input
            aria-label="Buscar por nombre, tema, proyecto o vista previa"
            type="search"
            placeholder="Buscar nombre, tema o vista previa"
            className="h-11 rounded-full border-border bg-card pl-11 text-sm font-semibold placeholder:text-muted-foreground"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              reset();
            }}
          />
        </div>
        <div
          role="group"
          aria-label="Estado de revisión"
          className="flex flex-wrap items-center gap-1 rounded-[26px] bg-muted/70 p-1"
        >
          {(Object.keys(filters) as Filter[]).map((key) => {
            const { label, Icon } = filters[key];
            return (
              <Button
                key={key}
                size="sm"
                variant={stage === key ? "default" : "ghost"}
                aria-pressed={stage === key}
                onClick={() => {
                  setStage(key);
                  reset();
                }}
                className="gap-1.5 px-2.5"
              >
                <Icon aria-hidden />
                {label}
                <span className="text-xs font-bold tabular-nums opacity-80">
                  {counts[key]}
                </span>
              </Button>
            );
          })}
        </div>
        <Button
          size="sm"
          variant={alerts ? "secondary" : "outline"}
          aria-pressed={alerts}
          onClick={() => {
            setAlerts(!alerts);
            reset();
          }}
        >
          <CircleAlert aria-hidden />
          Con alertas
        </Button>
        <Button
          size="sm"
          variant={saved ? "secondary" : "outline"}
          aria-pressed={saved}
          disabled={!bookmarks.ids}
          onClick={() => {
            setSaved(!saved);
            reset();
          }}
          title="Guardadas en este navegador"
        >
          <Bookmark aria-hidden fill={saved ? "currentColor" : "none"} />
          Guardadas
        </Button>
      </div>
      <div
        ref={list}
        role="region"
        aria-label="Tarjetas de conversaciones"
        tabIndex={0}
        className="-mx-1 min-h-0 flex-1 rounded-[24px] px-1 py-1 focus-visible:outline-ring lg:overflow-y-auto lg:overscroll-contain"
      >
        {unknownAlerts > 0 && (
          <p role="status" className="mb-3 px-2 text-sm text-muted-foreground">
            {unknownAlerts === 1
              ? "1 conversación sin resultado de alertas"
              : `${unknownAlerts} conversaciones sin resultado de alertas`}
            . Quitá «Con alertas» para verlas.
          </p>
        )}
        {matches.length ? (
          <div className="grid grid-cols-1 gap-3 pb-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:gap-4">
            {visible.map((row) => (
              <ChatCard
                role={role}
                key={row.chat.public_id}
                row={row}
                saved={bookmarks.ids?.has(row.chat.public_id)}
                toggle={() => bookmarks.toggle(row.chat.public_id)}
                open={() => open(row.chat.public_id)}
              />
            ))}
          </div>
        ) : (
          <Card className="flex flex-col items-center gap-3 p-8 text-center">
            <MessagesSquare
              aria-hidden
              className="size-8 text-muted-foreground"
            />
            <h2 className="text-lg font-bold">
              {!rows.length
                ? "Todavía no hay conversaciones"
                : alerts
                  ? unknownAlerts
                    ? "Sin alertas confirmadas"
                    : "Sin alertas para estos filtros"
                  : saved
                    ? "Sin guardadas para estos filtros"
                    : "No hay conversaciones en esta vista"}
            </h2>
            <p className="text-sm text-muted-foreground">
              {!rows.length
                ? "Importá conversaciones desde un proyecto."
                : alerts
                  ? "Las alertas surgen de la evaluación de cada auditoría."
                  : saved
                    ? "Usá el marcador de una tarjeta para guardarla en este navegador."
                    : stage === "doing" || stage === "done"
                      ? "Las revisiones se organizan por auditoría."
                      : "Probá con otro proyecto o quitá los filtros."}
            </p>
            {!rows.length ? (
              <Button asChild>
                <Link href="/projects">Ir a proyectos</Link>
              </Button>
            ) : (
              <Button
                variant="outline"
                onClick={() => {
                  setQuery("");
                  setAlerts(false);
                  setSaved(false);
                  changeProject("", "all");
                }}
              >
                <X aria-hidden />
                Limpiar filtros
              </Button>
            )}
          </Card>
        )}
      </div>
      {matches.length > 0 && (
        <footer className="flex items-center gap-2 text-sm">
          <span
            role="status"
            className="mr-auto tabular-nums text-muted-foreground"
          >
            {current * pageSize + 1}–{current * pageSize + visible.length} de{" "}
            {matches.length}
          </span>
          {lastPage > 0 && (
            <>
              <Button
                variant="outline"
                size="icon"
                aria-label="Página anterior"
                disabled={!current}
                onClick={() => {
                  setPage(current - 1);
                  list.current?.scrollTo?.(0, 0);
                }}
              >
                <ChevronLeft aria-hidden />
              </Button>
              <span className="px-2 font-semibold tabular-nums">
                {current + 1} / {lastPage + 1}
              </span>
              <Button
                variant="outline"
                size="icon"
                aria-label="Página siguiente"
                disabled={current === lastPage}
                onClick={() => {
                  setPage(current + 1);
                  list.current?.scrollTo?.(0, 0);
                }}
              >
                <ChevronRight aria-hidden />
              </Button>
            </>
          )}
        </footer>
      )}
    </section>
  );
}
