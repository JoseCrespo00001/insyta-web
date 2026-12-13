import { ArrowUpRight, FolderKanban } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { ScoreBadge } from "@/components/shared/score-badge";
import { Card, CardTitle } from "@/components/ui/card";
import type { Project } from "@/lib/projects/types";

export function ProjectCard({
  project,
  label = project.name,
  children,
  actions,
}: {
  project: Pick<Project, "name" | "publicId" | "score">;
  label?: string;
  children: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <Card className="group/project relative isolate flex flex-col gap-4 p-4 hover:border-ring/50 motion-safe:transition-colors sm:p-5">
      <div className="flex flex-wrap items-center gap-2">
        <span className="mr-auto grid size-11 place-items-center rounded-2xl bg-secondary text-secondary-foreground">
          <FolderKanban aria-hidden className="size-5" />
        </span>
        {project.score == null ? (
          <span className="text-sm font-medium text-muted-foreground">
            Sin evaluar
          </span>
        ) : (
          <ScoreBadge score={project.score} className="px-3 py-1 text-sm" />
        )}
        <span className="grid size-9 place-items-center rounded-full bg-muted text-foreground group-hover/project:bg-primary group-hover/project:text-primary-foreground">
          <ArrowUpRight
            aria-hidden
            className="size-5 motion-safe:transition-transform motion-safe:group-hover/project:-translate-y-0.5 motion-safe:group-hover/project:translate-x-0.5"
          />
        </span>
      </div>
      <div className="space-y-1 [overflow-wrap:anywhere]">
        <CardTitle className="text-xl font-bold">
          <Link
            href={`/projects/${project.publicId}`}
            aria-label={label}
            className="outline-none after:absolute after:inset-0 after:rounded-card focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-ring"
          >
            {project.name}
          </Link>
        </CardTitle>
        {label !== project.name && (
          <p className="text-xs text-muted-foreground">{project.publicId}</p>
        )}
        <div className="text-sm font-medium text-muted-foreground">
          {children}
        </div>
      </div>
      {actions && (
        <div className="relative z-10 mt-auto flex flex-wrap items-center gap-2 border-t pt-3 [&>*]:min-h-11 [&>*]:rounded-full [&>a]:h-auto [&>a]:flex-auto [&>a]:justify-center [&>a]:whitespace-normal [&>a]:text-center [&>button]:min-w-11 [&>button]:shrink-0">
          {actions}
        </div>
      )}
    </Card>
  );
}
