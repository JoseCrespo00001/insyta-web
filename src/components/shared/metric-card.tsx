import type { LucideIcon } from "lucide-react";

import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";

export function MetricCard({
  label,
  value,
  sub,
  valueClass,
  icon: Icon,
}: {
  label: string;
  value: string | number;
  sub?: string;
  valueClass?: string;
  icon: LucideIcon;
}) {
  return (
    <Card className="flex flex-col justify-between gap-5 p-4 sm:p-5">
      <div className="flex items-center justify-between gap-2">
        <span className="min-w-0 [overflow-wrap:anywhere] text-sm font-semibold text-muted-foreground">
          {label}
        </span>
        <Icon
          aria-hidden
          className="size-9 shrink-0 rounded-full bg-primary/35 p-2 text-brand-text dark:bg-primary/10 sm:size-10"
        />
      </div>
      <div>
        <p
          className={cn(
            "[overflow-wrap:anywhere] text-3xl font-bold leading-none tracking-tight tabular-nums sm:text-4xl",
            valueClass,
          )}
        >
          {value}
        </p>
        {sub && <p className="mt-2 text-sm text-muted-foreground">{sub}</p>}
      </div>
    </Card>
  );
}
