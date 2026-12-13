"use client";

import Link from "next/link";
import {
  ArrowRight,
  Bell,
  ClipboardList,
  FileUp,
  FolderKanban,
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
    <Card className="flex flex-col justify-between gap-4 border-transparent bg-brand-ink p-5 text-white dark:border-border">
      <h2 className="font-semibold">Puntaje promedio</h2>
      <div className="relative mx-auto grid size-32 place-items-center sm:size-36">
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
          className="flex min-h-11 items-center justify-between gap-2 rounded-full bg-primary px-4 py-2 text-sm font-bold text-primary-foreground hover:bg-primary/90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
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

function ProjectSummaryCard({
  project: p,
  label,
}: {
  project: DashboardData["projectSummaries"][number];
  label: string;
}) {
  const running = p.auditStatus === "running";
  const suggestions = `${p.suggestionsOpen} ${p.suggestionsOpen === 1 ? "sugerencia" : "sugerencias"}`;
  const actions = (running || p.suggestionsOpen > 0) && (
    <>
      {running && (
        <Button asChild variant="outline" size="sm">
          <Link
            href={`/projects/${p.publicId}?tab=auditorias`}
            aria-label={`Auditoría en curso de ${label}`}
          >
            <Loader2 aria-hidden className="motion-safe:animate-spin" />
            Auditoría en curso
          </Link>
        </Button>
      )}
      {p.suggestionsOpen > 0 && (
        <Button asChild variant="secondary" size="sm">
          <Link
            href={improvementsHref(p.publicId)}
            aria-label={`${suggestions} de ${label}`}
          >
            {suggestions}
            <ArrowRight aria-hidden />
          </Link>
        </Button>
      )}
    </>
  );
  return (
    <ProjectCard project={p} label={label} actions={actions}>
      <p>
        {p.conversations}{" "}
        {p.conversations === 1 ? "conversación" : "conversaciones"} · {p.flujos}{" "}
        {p.flujos === 1 ? "flujo" : "flujos"}
      </p>
      {!running && p.lastAuditAt && (
        <p>
          Última auditoría ·{" "}
          <time dateTime={p.lastAuditAt}>{formatDate(p.lastAuditAt)}</time>
        </p>
      )}
    </ProjectCard>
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
  if (error || !d) {
    return (
      <div className="space-y-5">
        <h1 className="text-3xl font-bold tracking-tight">Dashboard</h1>
        <QueryError error={error} retry={() => refetch()} />
      </div>
    );
  }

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
  const onlyProject = projects.length === 1 ? projects[0] : null;
  const conversationsHref = onlyProject
    ? `/projects/${onlyProject.publicId}?tab=conversaciones`
    : "/projects";
  const hasChats = projects.some((p) => p.conversations > 0);
  const rated =
    (ov.satisfaction.satisfecho ?? 0) +
    (ov.satisfaction.neutral ?? 0) +
    (ov.satisfaction.insatisfecho ?? 0);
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
    {
      label: "Resueltas con satisfacción ≥ 4/5",
      count: q.leads,
      tone: "text-brand-text",
    },
  ];
  return (
    <div className="mx-auto w-full min-w-0 max-w-screen-2xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-bold tracking-tight">Dashboard</h1>
        {hasData && (
          <Button asChild size="pill" className="px-5">
            <Link href={conversationsHref}>
              {onlyProject ? (
                <FileUp aria-hidden />
              ) : (
                <FolderKanban aria-hidden />
              )}
              {onlyProject ? "Importar chats" : "Ver proyectos"}
            </Link>
          </Button>
        )}
      </div>
      {hasData ? (
        <div className="grid gap-4 lg:grid-cols-3">
          <ScoreCard overview={ov} />
          <div className="grid min-w-0 grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:col-span-2 [&>*:first-child]:col-span-2 sm:[&>*:first-child]:col-span-1">
            <MetricCard
              label="Conversaciones evaluadas"
              icon={MessageSquare}
              value={ov.conversationsEvaluated}
            />
            <MetricCard
              label="Auditorías"
              accent="secondary"
              icon={ClipboardList}
              value={ov.auditsRun}
            />
            <MetricCard
              label="Mejoras aplicadas"
              icon={Sparkles}
              value={ov.improvementsApplied}
            />
            <Card className="col-span-full space-y-3 p-4 sm:p-5">
              <SatisfactionBreakdown
                counts={ov.satisfaction}
                total={ov.conversationsEvaluated}
              />
              {rated > 0 && (
                <p className="text-sm text-muted-foreground">
                  Estimación de la IA, sin encuesta directa.
                  {rated < ov.conversationsEvaluated &&
                    ` Con datos en ${rated} de ${ov.conversationsEvaluated} chats.`}
                  {/* La API actual agrupa las evaluaciones sin satisfacción en esta categoría. */}
                  {!!ov.satisfaction.insatisfecho &&
                    " «Insatisfechas» puede incluir chats sin datos."}
                </p>
              )}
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
        <Card className="flex flex-wrap items-center justify-between gap-5 border-transparent bg-brand-ink p-5 text-white sm:p-7">
          <div className="space-y-1">
            <h2 className="text-xl font-semibold">
              {needsProject ? "Tu primer proyecto" : "Tu primera auditoría"}
            </h2>
            <p className="text-sm text-white/80">
              {needsProject
                ? "Para importar y auditar chats necesitás acceso a un proyecto."
                : hasChats
                  ? "Seleccioná las conversaciones que querés auditar."
                  : "Importá conversaciones en tu proyecto para empezar."}
            </p>
          </div>
          <Button asChild size="pill" className="px-5">
            <Link href={conversationsHref}>
              {needsProject
                ? "Ir a proyectos"
                : !onlyProject
                  ? "Elegir proyecto"
                  : hasChats
                    ? "Elegir chats"
                    : "Importar chats"}{" "}
              <ArrowRight aria-hidden />
            </Link>
          </Button>
        </Card>
      )}

      {!needsProject && (
        <section className="space-y-3">
          <h2 className="text-lg font-semibold tracking-tight">Proyectos</h2>
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {projects.map((p) => (
              <ProjectSummaryCard
                key={p.publicId}
                project={p}
                label={projectLabel(p, projects)}
              />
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
