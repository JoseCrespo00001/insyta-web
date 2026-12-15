import { AuditEvidence } from "./audit-evidence";
import { useState } from "react";
import { ArrowLeft, CheckCheck, MessageSquare } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { ScoreBadge } from "@/components/shared/score-badge";
import { QueryError } from "@/components/shared/query-error";
import { formatDateTime } from "@/lib/format";
import { useConversation } from "@/lib/queries/conversations";
import type { Conversation } from "@/lib/projects/types";
import type { ReviewCard } from "@/lib/queries/reviews";
import { cn } from "@/lib/utils";
import {
  type Controls,
  Move,
  Owner,
  reviewer,
  stages,
  Transfer,
} from "./review-controls";

export function ReviewDetail({
  board,
  canReview,
  card,
  change,
  conversation,
  close,
}: Controls & {
  card: ReviewCard;
  canReview: boolean;
  conversation?: Conversation;
  close: () => void;
}) {
  const [missing, setMissing] = useState(false);
  const [draft, setDraft] = useState("");
  const { data, error, refetch } = useConversation(card.conversationId);
  const name =
    conversation?.contactName ||
    conversation?.externalId ||
    card.conversationId;
  // Solo el texto y la hora proceden del chat. Los veredictos corresponden a esta auditoría.
  const findings = (conversation?.messageEvaluations ?? []).filter(
    (v) => v.label === "error" || v.label === "warning",
  );
  const evidence = new Set(findings.map((v) => v.messageId).filter(Boolean));
  function showMessage(id: string) {
    const node = document.getElementById(`turn-${id}`);
    node?.focus({ preventScroll: true });
    node?.scrollIntoView?.({ block: "center" });
  }
  const own = canReview && card.assigneeId === board.currentUserId;
  const done = card.stage === "done";
  return (
    <div className="min-w-0 space-y-3 [overflow-wrap:anywhere]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button id="review-return" onClick={close} variant="outline">
          <ArrowLeft aria-hidden />
          Volver al Kanban
        </Button>
        {own && (
          <Button
            disabled={change.isPending}
            onClick={() =>
              change.mutate({
                id: card.id,
                version: card.version,
                stage: done ? "doing" : "done",
              })
            }
          >
            <CheckCheck aria-hidden />
            {done ? "Reabrir" : "Marcar revisada"}
          </Button>
        )}
      </div>
      <div className="grid items-start gap-3 xl:grid-cols-[minmax(0,1fr)_minmax(290px,0.85fr)]">
        <Card className="space-y-4 p-4">
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-lg font-bold tracking-tight">{name}</h4>
            <ScoreBadge score={conversation?.score ?? null} />
          </div>
          {error ? (
            <QueryError error={error} retry={() => refetch()} />
          ) : !data ? (
            <p role="status">Cargando conversación…</p>
          ) : (
            <ol
              aria-label="Mensajes"
              className="max-h-[58vh] space-y-3 overflow-y-auto p-1"
            >
              {!data.messages.length && <li>Sin mensajes disponibles.</li>}
              {data.messages.map((message) => {
                const bot = message.role === "assistant";
                const marked = evidence.has(message.public_id);
                return (
                  <li
                    key={message.public_id}
                    id={`turn-${message.public_id}`}
                    tabIndex={-1}
                    className={cn(
                      "max-w-[90%] rounded-2xl px-4 py-3 text-sm focus:outline-2 focus:outline-offset-2 focus:outline-ring",
                      bot
                        ? "ml-auto rounded-br-sm bg-brand-ink text-white"
                        : "rounded-bl-sm bg-muted",
                      marked && "ring-2 ring-score-risk",
                    )}
                  >
                    <span className="mb-1 block text-xs font-semibold">
                      {bot
                        ? "Bot"
                        : message.role === "system"
                          ? "Sistema"
                          : "Cliente"}{" "}
                      · {formatDateTime(message.timestamp)}
                    </span>
                    <p className="whitespace-pre-wrap">{message.content}</p>
                    {marked && (
                      <span className="mt-2 block text-xs font-bold">
                        Mensaje observado
                      </span>
                    )}
                  </li>
                );
              })}
            </ol>
          )}
        </Card>
        <div className="min-w-0 space-y-3">
          <Card className="space-y-3 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Owner card={card} board={board} />
              {own ? (
                <Move {...{ card, board, change, name }} />
              ) : (
                <span className="text-sm">{stages[card.stage]}</span>
              )}
            </div>
            {canReview && (
              <Transfer key={card.assigneeId} {...{ card, board, change }} />
            )}
            {card.recoveries?.map((entry, i) => (
              <p className="text-sm" key={i}>
                {entry.authorName} · {formatDateTime(entry.createdAt)}
                <br />
                {reviewer(board, entry.fromId)} → {reviewer(board, entry.toId)}{" "}
                · {entry.reason}
              </p>
            ))}
          </Card>
          <Card className="space-y-2 bg-secondary p-4 text-secondary-foreground">
            <h4 className="font-bold">Evaluación</h4>
            <p className="text-sm">
              {conversation?.reason ||
                conversation?.evaluation?.summary ||
                (conversation
                  ? "Sin observaciones adicionales."
                  : "Sin evaluación disponible.")}
            </p>
            {conversation && data && (
              <AuditEvidence
                chat={conversation}
                onMessage={(id) => {
                  const found = data.messages.some((m) => m.public_id === id);
                  setMissing(!found);
                  if (found) showMessage(id);
                }}
              />
            )}
            {missing && (
              <p role="status">El mensaje de respaldo ya no está disponible.</p>
            )}
            {findings.map((item, i) => (
              <div
                className="border-t border-black/20 pt-2 text-sm"
                key={item.messageId ?? i}
              >
                <strong className="capitalize">
                  {item.issueType?.replace(/_/g, " ") || "Hallazgo"}{" "}
                  {item.severity && `· ${item.severity}`}
                </strong>
                <p>{item.note}</p>
                {item.messageId &&
                  data?.messages.some(
                    (m) => m.public_id === item.messageId,
                  ) && (
                    <button
                      className="inline-flex min-h-11 items-center gap-2 rounded-full bg-brand-ink px-4 font-semibold text-white focus-visible:!outline-[var(--ink)]"
                      type="button"
                      onClick={() => showMessage(item.messageId!)}
                    >
                      <MessageSquare size={16} aria-hidden />
                      Ver mensaje
                    </button>
                  )}
              </div>
            ))}
          </Card>
          <Card className="space-y-3 p-4">
            <h4 className="font-bold">Notas internas · {card.notes.length}</h4>
            {card.notes.map((note, i) => (
              <div className="border-t pt-2 text-sm" key={i}>
                <strong>{note.authorName}</strong>{" "}
                <span className="text-xs text-muted-foreground">
                  {formatDateTime(note.createdAt)}
                </span>
                <p className="whitespace-pre-wrap">{note.text}</p>
              </div>
            ))}
            {canReview && (
              <form
                className="space-y-2"
                onSubmit={(event) => {
                  event.preventDefault();
                  if (!draft.trim() || change.isPending) return;
                  change.mutate(
                    { id: card.id, version: card.version, text: draft.trim() },
                    { onSuccess: () => setDraft("") },
                  );
                }}
              >
                <Textarea
                  aria-label="Nota interna"
                  maxLength={2000}
                  placeholder="Escribí para tu equipo"
                  disabled={change.isPending}
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                />
                <Button disabled={change.isPending || !draft.trim()}>
                  Agregar nota
                </Button>
              </form>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}
