import type { LucideIcon } from "lucide-react";

import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";

export function MetricCard({
  label,
  value,
  sub,
  valueClass,
  icon: Icon,
  accent = "primary",
}: {
  label: string;
  value: string | number;
  sub?: string;
  valueClass?: string;
  icon: LucideIcon;
  accent?: "primary" | "secondary";
}) {
  return (
    <Card className="flex flex-col justify-between gap-4 p-4 [overflow-wrap:anywhere] sm:p-5">
      <span className="text-sm font-semibold text-muted-foreground">
        {label}
      </span>
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p
            className={cn(
              "min-w-0 text-3xl font-bold leading-none tracking-tight tabular-nums sm:text-4xl",
              valueClass,
            )}
          >
            {value}
          </p>
          <Icon
            aria-hidden
            className={cn(
              "size-9 shrink-0 rounded-full p-2 sm:size-10",
              accent === "secondary"
                ? "bg-secondary text-secondary-foreground"
                : "bg-primary text-primary-foreground",
            )}
          />
        </div>
        {sub && <p className="mt-2 text-sm text-muted-foreground">{sub}</p>}
      </div>
    </Card>
  );
}
