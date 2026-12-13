import type { Satisfaction } from "@/lib/projects/types";

const buckets = [
  { key: "satisfecho", label: "Satisfechas", color: "bg-score-good" },
  { key: "neutral", label: "Neutrales", color: "bg-score-risk" },
  { key: "insatisfecho", label: "Insatisfechas", color: "bg-score-critical" },
] as const;

export function SatisfactionBreakdown({
  counts,
  total: sampleSize,
}: {
  total?: number;
  counts: Partial<Record<Satisfaction, number>>;
}) {
  const rated = buckets.reduce((sum, { key }) => sum + (counts[key] ?? 0), 0);

  const total = sampleSize ?? rated;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-1">
        <h3 className="font-semibold tracking-tight">Satisfacción</h3>
        {total > 0 && (
          <span className="text-sm text-muted-foreground">
            {total} {total === 1 ? "conversación" : "conversaciones"}
          </span>
        )}
      </div>
      {!rated || !total ? (
        <p className="text-sm text-muted-foreground">
          Sin datos de satisfacción.
        </p>
      ) : (
        <>
          <div
            aria-hidden
            className="flex h-3 overflow-hidden rounded-full bg-muted"
          >
            {buckets.map(({ key, color }) => (
              <div
                key={key}
                className={color}
                style={{ width: `${((counts[key] ?? 0) / total) * 100}%` }}
              />
            ))}
          </div>
          <ul className="flex flex-wrap justify-between gap-x-4 gap-y-2 text-sm">
            {buckets.map(({ key, label, color }) => {
              const count = counts[key] ?? 0;
              return (
                <li key={key} className="flex items-center gap-2 tabular-nums">
                  <span
                    aria-hidden
                    className={`size-2 rounded-full ${color}`}
                  />
                  {label}
                  <strong>{count}</strong>
                  <span className="text-muted-foreground">
                    {Math.round((count / total) * 100)}%
                  </span>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </div>
  );
}
