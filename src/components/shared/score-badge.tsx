import { cn } from "@/lib/utils";

function scoreClasses(score: number): string {
  if (score >= 80) return "bg-score-good text-black";
  if (score >= 50) return "bg-score-risk text-black";
  return "bg-score-critical text-brand-ink";
}

/**
 * Badge de score 0-100 con color por umbral.
 * score = null → "—" (todavía no evaluado).
 */
export function ScoreBadge({
  score,
  className,
}: {
  score: number | null;
  className?: string;
}) {
  if (score === null) {
    return (
      <span
        className={cn(
          "relative inline-flex shrink-0 items-center rounded-full tabular-nums bg-muted px-2.5 py-0.5 text-xs font-semibold text-muted-foreground",
          className,
        )}
      >
        <span className="sr-only">Sin evaluar</span>
        <span aria-hidden="true">—</span>
      </span>
    );
  }

  return (
    <span
      className={cn(
        "relative inline-flex shrink-0 items-center rounded-full tabular-nums px-2.5 py-0.5 text-xs font-semibold",
        scoreClasses(score),
        className,
      )}
    >
      <span className="sr-only">Puntaje </span>
      {Math.round(score)}
    </span>
  );
}
