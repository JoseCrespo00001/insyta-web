import { MessageSquare } from "lucide-react";
import { Button } from "@/components/ui/button";
import type {
  Conversation,
  Rubric,
  RubricDimension,
} from "@/lib/projects/types";
import { cn } from "@/lib/utils";

type Signal = keyof NonNullable<Rubric["evidence"]>;
const criteria: Record<string, { label: string; signal?: Signal }> = {
  A1: { label: "Precisión de los datos" },
  A4: { label: "Alcance y política", signal: "policy" },
  C2: { label: "Resolución", signal: "resolution" },
  C4: { label: "Comprensión y eficiencia", signal: "resolution" },
  E1: { label: "Tono del agente", signal: "tone" },
  E4: { label: "Satisfacción estimada", signal: "satisfaction" },
  F3: { label: "Compra pendiente", signal: "intent" },
};

export function RubricRow({
  dimension,
  rubric,
  messagePositions,
  messageCount,
}: {
  dimension: RubricDimension;
  rubric?: Rubric | null;
  messagePositions?: Map<string, number>;
  messageCount: number;
}) {
  const { id, score, turn_id, justificacion } = dimension;
  const criterion = criteria[id];
  const label = criterion?.label || justificacion || id;
  const reference = criterion?.signal && rubric?.evidence?.[criterion.signal];
  // El worker usa seq desde cero. La versión histórica puede apuntar al último
  // turno. Solo los IDs de evidencia sustentan un salto al mensaje del chat.
  const position = reference ? messagePositions?.get(reference) : undefined;
  const hint =
    !(reference && messagePositions) &&
    turn_id != null &&
    Number.isInteger(turn_id) &&
    turn_id >= 0 &&
    turn_id < messageCount
      ? turn_id + 1
      : null;
  const rated = score != null && score >= 1 && score <= 5;
  return (
    <div className="min-w-0 space-y-1.5">
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-sm font-bold">{label}</span>
        <strong className="shrink-0 text-sm tabular-nums">
          {rated ? `${score}/5` : "—"}
        </strong>
      </div>
      {rated && (
        <div
          role="meter"
          aria-label={label}
          aria-valuemin={1}
          aria-valuemax={5}
          aria-valuenow={score}
          className="grid grid-cols-5 gap-1"
        >
          {[1, 2, 3, 4, 5].map((n) => (
            <span
              key={n}
              className={cn(
                "h-2 rounded-full ring-1 ring-inset ring-black/10",
                n > score
                  ? "bg-foreground/10"
                  : score < 3
                    ? "bg-score-critical"
                    : score === 3
                      ? "bg-score-risk"
                      : "bg-score-good",
              )}
            />
          ))}
        </div>
      )}
      <p className="text-xs text-muted-foreground">
        {id}
        {position
          ? ` · Mensaje #${position}`
          : hint != null
            ? ` · Turno ${hint} (orientativo)`
            : ""}
        {justificacion &&
          justificacion.toLocaleLowerCase() !== label.toLocaleLowerCase() &&
          ` · ${justificacion}`}
      </p>
    </div>
  );
}

export function AuditEvidence({
  chat,
  onMessage,
  messagePositions,
}: {
  chat: Conversation;
  onMessage: (messageId: string) => void;
  messagePositions?: Map<string, number>;
}) {
  const ev = chat.evaluation;
  const evidence = ev?.rubric?.evidence;
  if (!evidence || ev.isAdversarial) return null;
  const labels: Record<Signal, string> = {
    intent: "Compra pendiente",
    policy: "Política del negocio",
    resolution: chat.resolved === false ? "Pedido pendiente" : "Resolución",
    frustration: "Frustración",
    tone: "Tono del agente",
    satisfaction: "Satisfacción estimada",
  };
  const links = (Object.keys(labels) as Signal[]).filter(
    (key) => evidence[key],
  );
  if (!links.length) return null;
  return (
    <div
      role="group"
      aria-label="Mensajes de respaldo"
      className="flex flex-wrap gap-1.5"
    >
      {links.map((key) => {
        const id = evidence[key]!;
        const position = messagePositions?.get(id);
        const missing = !!messagePositions && !position;
        return (
          <Button
            key={key}
            type="button"
            variant={key === "intent" ? "default" : "outline"}
            size="sm"
            className="min-h-11 text-xs"
            disabled={missing}
            onClick={() => onMessage(id)}
          >
            <MessageSquare aria-hidden />
            {labels[key]}
            {position ? ` · #${position}` : missing ? " · sin mensaje" : ""}
          </Button>
        );
      })}
    </div>
  );
}
