import { ArrowUpRight, FolderKanban } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { ScoreBadge } from "@/components/shared/score-badge";
import { Card, CardTitle } from "@/components/ui/card";
import type { Project } from "@/lib/projects/types";

export function ProjectCard({
  project,
  children,
  actions,
}: {
  project: Pick<Project, "name" | "publicId" | "score">;
  children: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <Card className="group/project relative flex flex-col gap-4 p-4 hover:border-ring/50 motion-safe:transition-colors sm:p-5">
      <div className="flex items-center gap-3">
        <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-secondary text-secondary-foreground">
          <FolderKanban aria-hidden className="size-5" />
        </span>
        <CardTitle className="min-w-0 flex-1 text-lg [overflow-wrap:anywhere]">
          <Link
            href={`/projects/${project.publicId}`}
            className="outline-none after:absolute after:inset-0 after:rounded-card focus-visible:after:ring-2 focus-visible:after:ring-ring focus-visible:after:ring-offset-2"
          >
            {project.name}
          </Link>
        </CardTitle>
        <ScoreBadge score={project.score} />
        <ArrowUpRight
          aria-hidden
          className="size-5 shrink-0 text-muted-foreground group-hover/project:text-brand-text motion-safe:transition-transform motion-safe:group-hover/project:-translate-y-0.5 motion-safe:group-hover/project:translate-x-0.5"
        />
      </div>
      <div className="text-sm font-medium text-muted-foreground">
        {children}
      </div>
      {actions && (
        <div className="pointer-events-none relative mt-auto flex flex-wrap items-center gap-2 border-t pt-4 [&>*]:pointer-events-auto [&>a]:min-h-11 [&>a]:flex-1 [&>a]:justify-center [&>button]:shrink-0">
          {actions}
        </div>
      )}
    </Card>
  );
}
