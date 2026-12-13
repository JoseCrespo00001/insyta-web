"use client";

import Link from "next/link";
import {
  ArrowRight,
  Bell,
  ClipboardList,
  FileUp,
  Loader2,
  MessageSquare,
  Sparkles,
  Upload,
} from "lucide-react";

import { improvementsHref, projectLabel } from "../improvements/links";
import { MetricCard } from "@/components/shared/metric-card";
import { ProjectCard } from "@/components/shared/project-card";
import { QueryError } from "@/components/shared/query-error";
import { SatisfactionBreakdown } from "@/components/shared/satisfaction";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { formatDate, formatDateTime } from "@/lib/format";
import { useDashboard } from "@/lib/queries";

type ActivityKind = "audit" | "improvement" | "alert" | "upload";

type DashboardData = {
  overview: {
    conversationsEvaluated: number;
    avgScore: number | null;
    auditsRun: number;
    improvementsApplied: number;
    suggestionsOpen: number;
    satisfaction: {
      satisfecho?: number;
      neutral?: number;
      insatisfecho?: number;
    };
  };
  quality?: {
    hallucinations: number;
    flaggedMessages: number;
    conversationsWithIssues: number;
    leads: number;
    unresolved: number;
    issuesByType: Record<string, number>;
    topics: Array<{ topic: string; count: number }>;
  };
  projectSummaries: Array<{
    publicId: string;
    name: string;
    score: number | null;
    conversations: number;
    flujos: number;
    suggestionsOpen: number;
    auditStatus: "idle" | "running";
    lastAuditAt: string | null;
  }>;
  recentActivity: Array<{
    id: string;
    kind: ActivityKind;
    text: string;
    at: string;
  }>;
};

const ACTIVITY_ICON: Record<ActivityKind, typeof Bell> = {
  alert: Bell,
  audit: ClipboardList,
  improvement: Sparkles,
  upload: Upload,
};
const ISSUE_LABELS: Record<string, string> = {
  alucinacion: "Alucinación",
  error_politica: "Error de política",
  alcance: "Fuera de alcance",
  no_resuelve: "No resuelve",
  contradiccion: "Contradicción",
  tono: "Tono",
};

function Ranking({
  title,
  items,
}: {
  title: string;
  items: [string, number][];
}) {
  const max = Math.max(...items.map(([, value]) => value), 1);
  return (
    <Card className="space-y-4 p-5">
      <h2 className="font-semibold tracking-tight">{title}</h2>
      <ol className="space-y-3">
        {items.map(([label, count]) => (
          <li
            key={label}
            className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1.5 text-sm"
          >
            <span className="break-words first-letter:uppercase">{label}</span>
            <span className="font-semibold tabular-nums">{count}</span>
            <div
              aria-hidden
              className="col-span-2 h-1.5 overflow-hidden rounded-full bg-muted"
            >
              <div
                className="h-full rounded-full bg-brand-text"
                style={{ width: `${(count / max) * 100}%` }}
              />
            </div>
          </li>
        ))}
      </ol>
    </Card>
  );
}

function ScoreCard({ overview }: { overview: DashboardData["overview"] }) {
  const { avgScore, suggestionsOpen } = overview;
  return (
    <Card className="flex flex-col justify-between gap-5 border-transparent bg-brand-ink p-6 text-white dark:border-border">
      <h2 className="font-semibold">Puntaje promedio</h2>
      <div className="relative mx-auto grid size-36 place-items-center">
        <svg
          viewBox="0 0 120 120"
          className="absolute inset-0 -rotate-90"
          aria-hidden
        >
          <circle
            cx="60"
            cy="60"
            r="54"
            fill="none"
            stroke="currentColor"
            strokeWidth="9"
            className="text-white/15"
          />
          {avgScore != null && avgScore > 0 && (
            <circle
              cx="60"
              cy="60"
              r="54"
              fill="none"
              stroke="currentColor"
              strokeWidth="9"
              pathLength="100"
              strokeDasharray={`${avgScore} 100`}
              strokeLinecap="round"
              className="text-primary"
            />
          )}
        </svg>
        {avgScore == null ? (
          <span className="text-sm text-white/80">Sin evaluar</span>
        ) : (
          <p className="text-center text-5xl font-bold tabular-nums tracking-tight">
            {avgScore}
            <span className="block text-sm font-medium tracking-normal text-white/75">
              de 100
            </span>
          </p>
        )}
      </div>
      {suggestionsOpen > 0 ? (
        <Link
          href="/improvements"
          className="flex min-h-11 items-center justify-between gap-2 rounded-xl bg-white/10 px-3 text-sm font-semibold text-primary hover:bg-white/15 focus-visible:outline-primary"
        >
          {suggestionsOpen}{" "}
          {suggestionsOpen === 1
            ? "sugerencia pendiente"
            : "sugerencias pendientes"}
          <ArrowRight className="size-4 shrink-0" aria-hidden />
        </Link>
      ) : (
        <p className="text-center text-sm text-white/75">
          Sin sugerencias pendientes
        </p>
      )}
    </Card>
  );
}

export default function DashboardPage() {
  const { data, isLoading, error, refetch } = useDashboard();
  const d = data as DashboardData | undefined;
  if (isLoading) {
    return (
      <div role="status" className="space-y-5">
        <h1 className="text-3xl font-bold">Dashboard</h1>
        <span className="sr-only">Cargando dashboard…</span>
        <div aria-hidden className="grid gap-4 sm:grid-cols-3">
          <Skeleton className="h-72 rounded-card bg-border motion-reduce:animate-none" />
          <div className="grid grid-cols-3 gap-4 sm:col-span-2">
            {[0, 1, 2].map((key) => (
              <Skeleton
                key={key}
                className="h-32 rounded-card bg-border motion-reduce:animate-none"
              />
            ))}
            <Skeleton className="col-span-full h-36 rounded-card bg-border motion-reduce:animate-none" />
          </div>
        </div>
      </div>
    );
  }
  if (error || !d) return <QueryError error={error} retry={() => refetch()} />;

  const {
    overview: ov,
    quality: q,
    projectSummaries: projects,
    recentActivity,
  } = d;
  const issues = Object.entries(q?.issuesByType ?? {}).sort(
    (a, b) => b[1] - a[1],
  );
  const needsProject = projects.length === 0;
  const hasData =
    projects.some((p) => p.auditStatus === "running") ||
    ov.conversationsEvaluated > 0 ||
    ov.auditsRun > 0 ||
    ov.improvementsApplied > 0 ||
    ov.suggestionsOpen > 0;
  const metrics = q && [
    {
      label: "Mensajes marcados",
      count: q.flaggedMessages,
      tone: "text-risk-text",
    },
    { label: "Conversaciones afectadas", count: q.conversationsWithIssues },
    {
      label: "Alucinaciones",
      count: q.hallucinations,
      tone: "text-critical-text",
    },
    { label: "Sin resolver", count: q.unresolved, tone: "text-critical-text" },
    { label: "Clientes potenciales", count: q.leads, tone: "text-brand-text" },
  ];
  return (
    <div className="mx-auto max-w-screen-2xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-bold tracking-tight">Dashboard</h1>
        {hasData && (
          <Button asChild>
            <Link href="/projects">
              <FileUp aria-hidden />
              Subir conversaciones
            </Link>
          </Button>
        )}
      </div>
      {hasData ? (
        <div className="grid gap-4 lg:grid-cols-3">
          <ScoreCard overview={ov} />
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:col-span-2 [&>*:first-child]:col-span-2 sm:[&>*:first-child]:col-span-1">
            <MetricCard
              label="Conversaciones evaluadas"
              icon={MessageSquare}
              value={ov.conversationsEvaluated}
            />
            <MetricCard
              label="Auditorías"
              icon={ClipboardList}
              value={ov.auditsRun}
            />
            <MetricCard
              label="Mejoras aplicadas"
              icon={Sparkles}
              value={ov.improvementsApplied}
            />
            <Card className="col-span-full p-5">
              <SatisfactionBreakdown counts={ov.satisfaction} />
            </Card>
          </div>
          {q && metrics && ov.conversationsEvaluated > 0 && (
            <div className="grid gap-4 sm:grid-cols-[repeat(auto-fit,minmax(17rem,1fr))] lg:col-span-3">
              <Card className="p-5">
                <h2 className="font-semibold tracking-tight">Calidad</h2>
                <dl className="mt-2 divide-y text-sm">
                  {metrics.map(({ label, count, tone }) => (
                    <div
                      key={label}
                      className="flex items-center justify-between gap-2 py-2.5"
                    >
                      <dt>{label}</dt>
                      <dd
                        className={`font-semibold tabular-nums ${count ? (tone ?? "") : "text-muted-foreground"}`}
                      >
                        {count}
                      </dd>
                    </div>
                  ))}
                </dl>
              </Card>
              {issues.length > 0 && (
                <Ranking
                  title="Problemas detectados"
                  items={issues.map(([key, count]) => [
                    ISSUE_LABELS[key] ?? key.replaceAll("_", " "),
                    count,
                  ])}
                />
              )}
              {q.topics.length > 0 && (
                <Ranking
                  title="Temas frecuentes"
                  items={q.topics.map(({ topic, count }) => [topic, count])}
                />
              )}
            </div>
          )}
        </div>
      ) : (
        <Card className="flex flex-wrap items-center justify-between gap-5 bg-brand-ink p-7 text-white">
          <div className="space-y-1">
            <h2 className="text-xl font-semibold">
              {needsProject ? "Tu primer proyecto" : "Tu primera auditoría"}
            </h2>
            <p className="text-sm text-white/80">
              {needsProject
                ? "Creá un proyecto para subir conversaciones."
                : "Elegí un proyecto, cargá un CSV y seleccioná qué evaluar."}
            </p>
          </div>
          <Button asChild>
            <Link href="/projects">
              Ir a proyectos <ArrowRight aria-hidden />
            </Link>
          </Button>
        </Card>
      )}

      {!needsProject && (
        <section className="space-y-3">
          <h2 className="text-lg font-semibold tracking-tight">Proyectos</h2>
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {projects.map((p) => (
              <ProjectCard
                key={p.publicId}
                project={p}
                actions={
                  p.suggestionsOpen > 0 && (
                    <Link
                      href={improvementsHref(p.publicId)}
                      aria-label={`${p.suggestionsOpen} ${p.suggestionsOpen === 1 ? "sugerencia" : "sugerencias"} de ${projectLabel(p, projects)}`}
                      className="inline-flex min-h-11 items-center gap-2 rounded-full bg-secondary px-3 text-sm font-bold text-secondary-foreground hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                    >
                      {p.suggestionsOpen}{" "}
                      {p.suggestionsOpen === 1 ? "sugerencia" : "sugerencias"}{" "}
                      <ArrowRight aria-hidden className="size-4" />
                    </Link>
                  )
                }
              >
                {projectLabel(p, projects) !== p.name && (
                  <p className="break-all text-xs">{p.publicId}</p>
                )}
                <p>
                  {p.conversations}{" "}
                  {p.conversations === 1 ? "conversación" : "conversaciones"} ·{" "}
                  {p.flujos} {p.flujos === 1 ? "flujo" : "flujos"}
                </p>
                {p.auditStatus === "running" ? (
                  <span className="mt-1 inline-flex items-center gap-1 font-semibold text-brand-text">
                    <Loader2
                      aria-hidden
                      className="size-4 motion-safe:animate-spin"
                    />{" "}
                    Auditoría en curso
                  </span>
                ) : (
                  p.lastAuditAt && (
                    <p>Última auditoría · {formatDate(p.lastAuditAt)}</p>
                  )
                )}
              </ProjectCard>
            ))}
          </div>
        </section>
      )}
      {recentActivity.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-lg font-semibold tracking-tight">
            Actividad reciente
          </h2>
          <Card className="divide-y px-5">
            {recentActivity.map((a) => {
              const Icon = ACTIVITY_ICON[a.kind] ?? Bell;
              return (
                <div key={a.id} className="flex items-center gap-3 py-4">
                  <Icon
                    aria-hidden
                    className="size-4 shrink-0 text-brand-text"
                  />
                  <div className="flex min-w-0 flex-1 flex-wrap justify-between gap-x-3 gap-y-1 text-sm">
                    <p className="min-w-0 break-words">{a.text}</p>
                    <time className="text-muted-foreground" dateTime={a.at}>
                      {formatDateTime(a.at)}
                    </time>
                  </div>
                </div>
              );
            })}
          </Card>
        </section>
      )}
    </div>
  );
}
