import { useState } from "react";
import { ArrowRightLeft, Users } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { reviewShare, reviewerLabel } from "@/lib/queries/reviews";
import { getInitials } from "@/lib/auth/session";
import type {
  Board,
  ReviewCard,
  Stage,
  useReviews,
} from "@/lib/queries/reviews";

export const stages = {
  todo: "Por revisar",
  doing: "En revisión",
  done: "Revisadas",
} as const;
export type Controls = {
  board: Board;
  change: ReturnType<typeof useReviews>["change"];
};
export function reviewer(board: Board, id: string | null) {
  if (!id) return "Sin asignar";
  const member = board.members.find((member) => member.id === id);
  return member ? reviewerLabel(member, board.members) : "Integrante anterior";
}

export function Owner({ board, card }: { board: Board; card: ReviewCard }) {
  const name = reviewer(board, card.assigneeId);
  return (
    <span className="flex min-w-0 items-center gap-2 text-sm font-semibold">
      <span
        aria-hidden
        className={`grid size-8 shrink-0 place-items-center rounded-full text-xs font-bold text-secondary-foreground ${card.assigneeId === board.currentUserId ? "bg-primary" : "bg-secondary"}`}
      >
        {card.assigneeId ? getInitials(name) : "—"}
      </span>
      <span title={name} className="truncate">
        <span className="sr-only">Responsable </span>
        {name}
      </span>
    </span>
  );
}

export function Move({
  board,
  card,
  change,
  name,
}: Controls & { card: ReviewCard; name: string }) {
  if (board.currentUserId !== card.assigneeId) return null;
  return (
    <select
      className="min-h-11 max-w-full cursor-pointer rounded-full border border-input bg-card px-3 text-sm font-semibold hover:border-ring disabled:cursor-progress"
      disabled={change.isPending}
      aria-label={`Estado de ${name}`}
      value={card.stage}
      onChange={(e) =>
        change.mutate({
          id: card.id,
          version: card.version,
          stage: e.target.value as Stage,
        })
      }
    >
      {Object.entries(stages).map(([value, label]) => (
        <option key={value} value={value}>
          {label}
        </option>
      ))}
    </select>
  );
}

export function Distribute({
  board,
  change,
  close,
}: Controls & { close: () => void }) {
  const [selected, setSelected] = useState(board.reviewerIds);
  const [version] = useState(board.version);
  const pending = board.cards.filter(
    (c) => c.stage === "todo" && !c.started,
  ).length;
  const unchanged =
    selected.length === board.reviewerIds.length &&
    selected.every((id) => board.reviewerIds.includes(id));
  const outdated =
    version !== board.version ||
    selected.some((id) => !board.members.some((member) => member.id === id));
  return (
    <Card className="space-y-3 p-5">
      <h4 className="font-bold">Elegí revisores</h4>
      <p className="text-sm text-muted-foreground">
        {pending} por repartir. Se conservan las revisiones iniciadas,
        transferidas y cerradas.
        {board.members.length === 1 &&
          " Solo vos tenés acceso a este proyecto."}
      </p>
      <div className="flex flex-wrap gap-2">
        {board.members.map((member) => {
          const { id } = member;
          const name = reviewerLabel(member, board.members);
          const index = selected.indexOf(id);
          const count =
            index < 0
              ? 0
              : unchanged
                ? board.cards.filter(
                    (card) =>
                      !card.started &&
                      card.stage === "todo" &&
                      card.assigneeId === id,
                  ).length
                : reviewShare(pending, selected.length, index);
          return (
            <label
              key={id}
              className="flex min-h-11 cursor-pointer items-center gap-2 rounded-full border px-4 text-sm font-semibold has-[:checked]:bg-primary has-[:checked]:text-primary-foreground focus-within:ring-2 focus-within:ring-ring"
            >
              <input
                type="checkbox"
                aria-label={name}
                disabled={change.isPending || outdated}
                checked={index >= 0}
                onChange={(e) =>
                  setSelected(
                    e.target.checked
                      ? [...selected, id]
                      : selected.filter((i) => i !== id),
                  )
                }
              />
              <span className="min-w-0 [overflow-wrap:anywhere]">{name}</span>
              {index >= 0 && (
                <span className="rounded-full bg-background px-2 py-0.5 text-xs text-foreground tabular-nums">
                  {count}
                  <span className="sr-only"> por revisar</span>
                </span>
              )}
            </label>
          );
        })}
      </div>
      {outdated && (
        <p role="alert">
          El tablero cambió. Volvé a abrir el reparto para revisar las
          pendientes.
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button
          disabled={
            !selected.length || change.isPending || outdated || unchanged
          }
          onClick={() =>
            change.mutate(
              { version, reviewerIds: selected },
              { onSuccess: close },
            )
          }
        >
          <Users aria-hidden />
          Confirmar reparto
        </Button>
        <Button variant="outline" disabled={change.isPending} onClick={close}>
          Cancelar
        </Button>
      </div>
    </Card>
  );
}

export function Transfer({
  board,
  card,
  change,
}: Controls & { card: ReviewCard }) {
  const [to, setTo] = useState("");
  const [reason, setReason] = useState("");
  if (!card.assigneeId)
    return (
      <p className="text-sm text-muted-foreground">
        Falta repartir esta tarjeta.
      </p>
    );
  const own = card.assigneeId === board.currentUserId;
  const candidates = board.members.filter(
    (m) =>
      m.id !== card.assigneeId && (!own || board.reviewerIds.includes(m.id)),
  );
  if (own && card.stage === "done")
    return (
      <p className="text-sm text-muted-foreground">
        Reabrí la revisión antes de pasarla.
      </p>
    );
  if (!own && !board.canDistribute)
    return (
      <p className="text-sm text-muted-foreground">
        Podés leer y anotar. Para moverla, pedí que te pasen la revisión.
      </p>
    );
  if (!candidates.length) return null;
  return (
    <details className="text-sm">
      <summary className="cursor-pointer py-3 font-semibold">
        {own ? "Pasar revisión" : "Recuperar por ausencia"}
      </summary>
      <div className="grid gap-2">
        <select
          aria-label="Nuevo responsable"
          className="h-11 w-full rounded-xl border bg-card px-3"
          value={to}
          onChange={(e) => setTo(e.target.value)}
        >
          <option value="">Seleccioná integrante</option>
          {candidates.map((m) => (
            <option key={m.id} value={m.id}>
              {reviewerLabel(m, board.members)}
            </option>
          ))}
        </select>
        {!own && (
          <Input
            className="h-11"
            placeholder="Motivo de la ausencia"
            aria-label="Motivo de la ausencia"
            maxLength={500}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
        )}
        <Button
          variant="secondary"
          disabled={
            !candidates.some((m) => m.id === to) ||
            change.isPending ||
            (!own && !reason.trim())
          }
          onClick={() =>
            change.mutate({
              id: card.id,
              version: card.version,
              assigneeId: to,
              ...(!own && { reason: reason.trim() }),
            })
          }
        >
          <ArrowRightLeft aria-hidden />
          {own ? "Confirmar traspaso" : "Confirmar recuperación"}
        </Button>
      </div>
    </details>
  );
}
