"use client";

import { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowUpRight,
  CircleDashed,
  CircleCheck,
  CircleDot,
  MessageSquare,
  Search,
  UserRound,
  X,
  RefreshCw,
  Users,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { QueryError } from "@/components/shared/query-error";
import { hasOpportunity } from "./audit-evidence";
import { ScoreBadge } from "@/components/shared/score-badge";
import { formatDateTime } from "@/lib/format";
import type { Conversation } from "@/lib/projects/types";
import { useReviews, reviewError, type Stage } from "@/lib/queries/reviews";
import { cn } from "@/lib/utils";
import { ApiError } from "@/lib/api";
import { Distribute, Move, Owner, reviewer, stages } from "./review-controls";
import {
  AssigneeFilter,
  AssigneeProgress,
  assignmentSummary,
} from "@/components/shared/assignee-filter";
import { ReviewDetail } from "./review-detail";

const columns = {
  todo: { Icon: CircleDashed, marker: "[--marker:#ffb8ac]" },
  doing: { Icon: CircleDot, marker: "[--marker:var(--lilac)]" },
  done: { Icon: CircleCheck, marker: "[--marker:var(--lime)]" },
};
const stageKeys = Object.keys(stages) as Stage[];

function searchText(text: string) {
  return text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .trim()
    .toLocaleLowerCase("es");
}

export function ReviewBoard({
  auditId,
  conversations,
  openTeam = false,
  onTeamClosed,
  initialReviewer = "",
  onReviewerChange,
}: {
  initialReviewer?: string;
  onReviewerChange?: (id: string) => void;
  openTeam?: boolean;
  onTeamClosed?: () => void;
  auditId: string;
  conversations: Conversation[];
}) {
  const { query, change } = useReviews(auditId);
  const board = query.data;
  const [selected, setSelected] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [assignee, setAssignee] = useState(initialReviewer);
  function filterBy(id: string) {
    setAssignee(id);
    onReviewerChange?.(id);
  }
  const [alerts, setAlerts] = useState(false);
  const [distributing, setDistributing] = useState(openTeam);
  function closeTeam() {
    setDistributing(false);
    if (openTeam) onTeamClosed?.();
  }
  const [over, setOver] = useState<Stage | null>(null);
  const dragged = useRef<{ id: string; version: number } | null>(null);
  const top = useRef<HTMLDivElement>(null);
  const lastCard = useRef<string | null>(null);
  useEffect(() => {
    if (!lastCard.current) return;
    // La tarjeta puede haber cambiado de columna o quedar fuera del filtro.
    const target = selected
      ? document.getElementById("review-return")
      : (document.getElementById(`review-open-${lastCard.current}`) ??
        document.getElementById("review-search"));
    target?.focus({ preventScroll: true });
    if (selected) top.current?.scrollIntoView?.({ block: "start" });
    else target?.scrollIntoView?.({ block: "nearest" });
  }, [selected]);
  if (
    query.error &&
    (!board ||
      (query.error instanceof ApiError &&
        [401, 403, 404].includes(query.error.status)))
  )
    return <QueryError error={query.error} retry={() => query.refetch()} />;
  if (!board) return <p role="status">Cargando revisiones…</p>;
  // El tablero solo incluye en members a quienes pueden revisar el proyecto.
  const canReview =
    board.canDistribute ||
    board.members.some((m) => m.id === board.currentUserId);
  const mine = canReview && board.currentUserId === assignee;
  const { options } = assignmentSummary(board.cards, board.members);
  const chats = new Map(conversations.map((c) => [c.id, c]));
  const cards = board.cards.map((card) => {
    const chat = chats.get(card.conversationId);
    return {
      card,
      chat,
      name: chat?.contactName || chat?.externalId || card.conversationId,
      topic: chat?.evaluation?.topic || chat?.preview,
    };
  });
  const term = searchText(search);
  const filtered = cards.filter(
    ({ card, chat, name, topic }) =>
      (!assignee || (card.assigneeId ?? "unassigned") === assignee) &&
      (!alerts || chat?.needsIntervention) &&
      (!term ||
        searchText(
          [name, topic, chat?.reason, reviewer(board, card.assigneeId)].join(
            " ",
          ),
        ).includes(term)),
  );
  const active = board.cards.find((c) => c.id === selected);
  const done = options[0].done;
  function select(id: string | null) {
    setSelected(id);
    if (distributing) closeTeam();
    if (id) lastCard.current = id;
  }
  function clearFilters() {
    setSearch("");
    setAlerts(false);
    filterBy("");
    document.getElementById("review-search")?.focus();
  }
  return (
    <div ref={top} tabIndex={-1} className="scroll-mt-4 space-y-4 outline-none">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-card bg-card p-4">
        <div className="min-w-40 flex-1 sm:max-w-80">
          <p className="text-xs font-semibold text-muted-foreground">
            Avance del equipo
          </p>
          <h3 className="font-semibold tabular-nums">
            {done} de {cards.length} revisadas
          </h3>
          <progress
            aria-label="Progreso de revisión"
            className="mt-2 block h-2 w-full accent-brand-text"
            max={Math.max(1, cards.length)}
            value={done}
          />
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            size="icon"
            title="Actualizar tablero"
            aria-label="Actualizar tablero"
            disabled={query.isFetching || change.isPending}
            onClick={() => query.refetch()}
          >
            <RefreshCw
              aria-hidden
              className={query.isFetching ? "motion-safe:animate-spin" : ""}
            />
          </Button>
          {!active && board.canDistribute && (
            <Button
              aria-expanded={distributing}
              disabled={!cards.length || change.isPending}
              onClick={() =>
                distributing ? closeTeam() : setDistributing(true)
              }
            >
              <Users aria-hidden />
              Repartir
            </Button>
          )}
        </div>
      </div>
      {!canReview && (
        <p className="text-sm text-muted-foreground">
          Solo lectura · Podés consultar las conversaciones y las notas del
          equipo.
        </p>
      )}
      {query.error && (
        <Card role="alert" className="p-4">
          Falló la actualización. Revisá la conexión y actualizá el tablero.
        </Card>
      )}
      {change.error && (
        <Card
          role="alert"
          className="flex items-center justify-between gap-2 border-score-critical p-3 text-sm"
        >
          {reviewError(change.error)}
          <Button variant="outline" onClick={() => change.reset()}>
            Entendido
          </Button>
        </Card>
      )}
      {change.isPending && (
        <p role="status" className="text-sm">
          Guardando cambios…
        </p>
      )}
      {change.isSuccess && (
        <p role="status" className="sr-only">
          Cambios guardados
        </p>
      )}
      {distributing && !active && !board.canDistribute && (
        <p role="status" className="rounded-card bg-card p-4 text-sm">
          Pedile a un administrador del proyecto que reparta estas tarjetas.
        </p>
      )}
      {distributing && !active && board.canDistribute && (
        <Distribute board={board} change={change} close={closeTeam} />
      )}
      {!cards.length ? (
        <Card className="p-6">
          Esta auditoría todavía no tiene conversaciones para revisar.
        </Card>
      ) : (
        <div
          className={cn(
            active &&
              "grid items-start gap-4 lg:grid-cols-[240px_minmax(0,1fr)]",
          )}
        >
          <div className={cn("min-w-0 space-y-3", active && "hidden lg:block")}>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative w-full sm:w-72 sm:max-w-full">
                <Search
                  aria-hidden
                  size={17}
                  className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-muted-foreground"
                />
                <Input
                  id="review-search"
                  placeholder="Buscar chat o responsable"
                  aria-label="Buscar chat o responsable"
                  className="h-11 min-w-0 rounded-full bg-card pl-10 pr-11"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
                {search && (
                  <button
                    type="button"
                    aria-label="Borrar búsqueda"
                    className="absolute right-0 top-0 grid size-11 place-items-center rounded-full"
                    onClick={() => {
                      setSearch("");
                      document.getElementById("review-search")?.focus();
                    }}
                  >
                    <X aria-hidden size={16} />
                  </button>
                )}
              </div>
              <AssigneeFilter
                options={options}
                value={assignee}
                onChange={filterBy}
              />
              <Button
                variant={mine ? "default" : "outline"}
                aria-pressed={mine}
                disabled={!canReview}
                onClick={() => filterBy(mine ? "" : board.currentUserId)}
              >
                <UserRound aria-hidden /> Mis revisiones
              </Button>
              <Button
                variant={alerts ? "secondary" : "outline"}
                aria-pressed={alerts}
                onClick={() => setAlerts(!alerts)}
              >
                <AlertTriangle aria-hidden /> Alertas
              </Button>
            </div>
            <AssigneeProgress options={options} value={assignee} />
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-card bg-card px-4 py-2 text-sm">
              <p role="status" className="tabular-nums">
                {filtered.length} de {cards.length} tarjetas visibles.
                {!filtered.length && <span> No hay coincidencias.</span>}
              </p>
              {!filtered.length && (
                <Button variant="ghost" onClick={clearFilters}>
                  Limpiar filtros
                </Button>
              )}
            </div>
            {!active && filtered.length > 0 && (
              <div className="grid grid-cols-3 gap-1 md:hidden">
                {stageKeys.map((stage) => (
                  <button
                    key={stage}
                    type="button"
                    aria-label={`Ir a ${stages[stage]}`}
                    className="rounded-2xl bg-card p-2 text-sm font-semibold"
                    onClick={() => {
                      const column = document.getElementById(
                        `review-column-${stage}`,
                      );
                      column?.focus({ preventScroll: true });
                      column?.scrollIntoView?.({ block: "start" });
                    }}
                  >
                    {stages[stage]}
                  </button>
                ))}
              </div>
            )}
            <div
              className={cn(
                "grid gap-3",
                active ? "max-h-[70vh] overflow-y-auto" : "md:grid-cols-3",
              )}
            >
              {stageKeys.map((stage) => {
                const { Icon, marker } = columns[stage];
                const entries = filtered.filter(
                  (entry) => entry.card.stage === stage,
                );
                if (active && !entries.length) return null;
                return (
                  <section
                    key={stage}
                    id={`review-column-${stage}`}
                    tabIndex={-1}
                    aria-label={stages[stage]}
                    className={cn(
                      "min-w-0 scroll-mt-3 rounded-[28px] bg-[var(--forest)] p-2.5 outline-offset-2 focus-visible:outline-ring",
                      marker,
                      over === stage && "ring-2 ring-[var(--marker)]",
                    )}
                    onDragOver={(e) => {
                      if (dragged.current) {
                        e.preventDefault();
                        setOver(stage);
                      }
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      const source = dragged.current;
                      dragged.current = null;
                      setOver(null);
                      const card = board.cards.find((c) => c.id === source?.id);
                      if (
                        !canReview ||
                        !source ||
                        !card ||
                        card.stage === stage ||
                        card.assigneeId !== board.currentUserId ||
                        change.isPending
                      )
                        return;
                      change.mutate({ ...source, stage });
                    }}
                  >
                    <h4 className="flex items-center gap-2 px-2 pb-3 pt-1 text-[17px] font-semibold tracking-tight text-[var(--paper)]">
                      <Icon
                        aria-hidden
                        className="size-5 text-[var(--marker)]"
                      />
                      {stages[stage]}{" "}
                      <span className="ml-auto min-w-8 rounded-full bg-[var(--marker)] px-2 py-1 text-center text-sm font-bold text-[var(--ink)]">
                        {entries.length}
                      </span>
                    </h4>
                    {entries.length === 0 && (
                      <p className="rounded-[20px] border border-dashed border-white/25 p-5 text-center text-sm text-white/75">
                        Sin tarjetas
                      </p>
                    )}
                    <div className="space-y-2">
                      {entries.map(({ card, chat, name, topic }) => {
                        const own =
                          canReview && board.currentUserId === card.assigneeId;
                        return (
                          <Card
                            key={card.id}
                            className={cn(
                              "border-0 p-4 hover:ring-2 hover:ring-inset hover:ring-[var(--marker)]",
                              active?.id === card.id &&
                                "ring-2 ring-inset ring-ring",
                            )}
                          >
                            <button
                              type="button"
                              className="block w-full space-y-2 rounded-xl text-left aria-[current=true]:text-brand-text [&[draggable=true]]:cursor-grab [overflow-wrap:anywhere] hover:text-brand-text"
                              id={`review-open-${card.id}`}
                              aria-label={`Abrir revisión de ${name}`}
                              aria-current={
                                active?.id === card.id ? "true" : undefined
                              }
                              draggable={own && !active && !change.isPending}
                              onDragStart={(e) => {
                                dragged.current = {
                                  id: card.id,
                                  version: card.version,
                                };
                                e.dataTransfer.setData("text/plain", card.id);
                              }}
                              onDragEnd={() => {
                                dragged.current = null;
                                setOver(null);
                              }}
                              onClick={() => select(card.id)}
                            >
                              <span className="flex items-center justify-between gap-2">
                                <strong className="text-[17px] leading-tight tracking-tight">
                                  {name}
                                </strong>
                                <ArrowUpRight
                                  aria-hidden
                                  className="size-4 shrink-0"
                                />
                              </span>
                              <span className="block text-xs text-muted-foreground">
                                {chat?.platform === "whatsapp"
                                  ? "WhatsApp"
                                  : chat?.platform === "custom_sdk"
                                    ? "CSV"
                                    : (chat?.platform ?? "Chat")}{" "}
                                · {formatDateTime(chat?.startedAt)}
                              </span>
                              {topic && (
                                <span className="line-clamp-2 text-sm">
                                  {topic}
                                </span>
                              )}
                              <span className="flex flex-wrap items-center gap-2">
                                <ScoreBadge score={chat?.score ?? null} />
                                {hasOpportunity(chat) && (
                                  <span className="rounded-full bg-secondary px-2 py-1 text-xs font-bold text-secondary-foreground">
                                    Compra pendiente
                                  </span>
                                )}
                                {chat?.needsIntervention && (
                                  <span className="flex items-center gap-1 rounded-full bg-score-critical/15 px-2 py-1 text-xs font-bold text-critical-text">
                                    <AlertTriangle size={14} aria-hidden />
                                    Alerta
                                  </span>
                                )}
                                <span className="ml-auto flex items-center gap-1 text-sm">
                                  <MessageSquare aria-hidden size={15} />
                                  {card.notes.length}
                                  <span className="sr-only"> notas</span>
                                </span>
                              </span>
                              {chat?.reason && (
                                <span className="line-clamp-2 text-sm text-muted-foreground">
                                  {chat.reason}
                                </span>
                              )}
                            </button>
                            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t pt-3">
                              <Owner board={board} card={card} />
                              {!active && own && (
                                <Move {...{ board, change, card, name }} />
                              )}
                            </div>
                          </Card>
                        );
                      })}
                    </div>
                  </section>
                );
              })}
            </div>
          </div>
          {active && (
            <ReviewDetail
              canReview={canReview}
              key={active.id}
              board={board}
              change={change}
              card={active}
              conversation={chats.get(active.conversationId)}
              close={() => select(null)}
            />
          )}
        </div>
      )}
    </div>
  );
}
