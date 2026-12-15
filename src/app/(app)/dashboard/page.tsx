"use client";

import Link from "next/link";
import {
  ArrowRight,
  Bell,
  ClipboardList,
  ChevronDown,
  CircleAlert,
  Info,
  ShoppingBag,
  MessagesSquare,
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
import { scoreLevel } from "@/components/shared/score-badge";
import {
  Popover,
  PopoverTrigger,
  PopoverContent,
} from "@/components/ui/popover";
import { Skeleton } from "@/components/ui/skeleton";
import { formatDate, formatDateTime, formatIssueType } from "@/lib/format";
import { canEditProject } from "@/lib/projects/permissions";
import {
  type ActivityKind,
  type DashboardData,
  useDashboard,
  useMe,
} from "@/lib/queries";

const ACTIVITY_ICON: Record<ActivityKind, typeof Bell> = {
  alert: Bell,
  audit: ClipboardList,
  improvement: Sparkles,
  upload: Upload,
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
    <Card className="space-y-3 p-5">
      <h2 className="font-semibold tracking-tight">{title}</h2>
      <ol className="space-y-2">
        {items.map(([label, count]) => (
          <li
            key={label}
            className="grid grid-cols-[minmax(0,1fr)_28%_auto] items-center gap-3 text-sm"
          >
            <span className="break-words first-letter:uppercase">{label}</span>

            <div
              aria-hidden
              className="h-2 overflow-hidden rounded-full bg-muted"
            >
              <div
                className="h-full rounded-full bg-brand-text"
                style={{ width: `${(count / max) * 100}%` }}
              />
            </div>
            <span className="min-w-5 text-right font-semibold tabular-nums">
              {count}
            </span>
          </li>
        ))}
      </ol>
    </Card>
  );
}

const countFormat = new Intl.NumberFormat("es-AR");
const percentFormat = new Intl.NumberFormat("es-AR", {
  maximumFractionDigits: 1,
});

function scoreCoverage(scored: number, total: number) {
  const percent = (scored / total) * 100;
  // Mantener visibles las muestras pequeñas y las coberturas aún incompletas.
  if (percent > 0 && percent < 0.1) return "< 0,1 %";
  if (percent > 99.9 && percent < 100) return "> 99,9 %";
  return `${percentFormat.format(percent)} %`;
}

function ScoreCard({
  overview,
  total,
}: {
  overview: DashboardData["overview"];
  total: number;
}) {
  const {
    avgScore,
    scoredConversations: scored,
    conversationsEvaluated,
  } = overview;
  const level = avgScore == null ? null : scoreLevel(avgScore);
  const hasCount =
    scored != null && scored >= 0 && scored <= conversationsEvaluated;
  const hasCoverage = hasCount && conversationsEvaluated <= total && total > 0;

  return (
    <Card className="flex flex-col justify-between gap-4 border-transparent bg-brand-ink px-5 pt-5 pb-2 text-white dark:border-border">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold tracking-tight">Puntaje promedio</h2>
        {level && (
          <span
            className={`rounded-full px-3 py-1 text-sm font-bold ${level.badge}`}
          >
            {level.label}
          </span>
        )}
      </div>
      <div className="flex items-center justify-center gap-[8%]">
        <div className="relative grid aspect-square w-[44%] max-w-40 shrink-0 place-items-center">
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
                className={level?.text}
              />
            )}
          </svg>
          {avgScore == null ? (
            <span className="text-center text-sm text-white/80">
              Sin puntaje
            </span>
          ) : (
            <p className="text-center text-4xl font-bold tabular-nums tracking-tight sm:text-5xl xl:text-6xl">
              {avgScore}
              <span className="block text-sm font-medium tracking-normal text-white/75">
                de 100
              </span>
            </p>
          )}
        </div>
        {hasCoverage ? (
          <div className="min-w-0 max-w-40 space-y-1">
            <p className="text-sm font-medium text-white/80">Con puntaje</p>
            <p className="text-2xl font-bold tracking-tight tabular-nums xl:text-3xl">
              {scoreCoverage(scored, total)}
            </p>
            <p className="text-sm text-white/80">
              <strong className="block font-semibold text-white">
                {countFormat.format(scored)} de {countFormat.format(total)}
              </strong>{" "}
              {total === 1 ? "chat importado" : "chats importados"}
            </p>
          </div>
        ) : (
          <p className="max-w-40 text-sm text-white/80">
            {hasCount && conversationsEvaluated > 0
              ? `${countFormat.format(scored)} ${scored === 1 ? "chat" : "chats"} con puntaje`
              : "Cobertura no disponible"}
          </p>
        )}
      </div>
      <Popover>
        <div className="border-t border-white/15 pt-1">
          <PopoverTrigger asChild>
            <button
              type="button"
              className="group flex w-full items-center gap-2 rounded-full px-2 text-sm font-semibold text-white/90 [--ring:var(--primary)] hover:text-primary focus-visible:text-primary data-[state=open]:text-primary"
            >
              <Info aria-hidden className="size-4" />
              Cómo se calcula
              <ChevronDown
                aria-hidden
                className="ml-auto size-4 group-aria-expanded:rotate-180"
              />
            </button>
          </PopoverTrigger>
        </div>
        <PopoverContent
          align="start"
          collisionPadding={12}
          aria-label="Cómo se calcula el puntaje"
          className="max-h-[var(--radix-popover-content-available-height)] w-80 max-w-[calc(100vw-2rem)] space-y-3 overflow-y-auto rounded-2xl p-5 text-sm shadow-lg"
        >
          <p>
            <strong>Puntaje promedio.</strong> Se suman las notas de la primera
            evaluación de cada chat y se dividen por la cantidad de chats con
            puntaje. Se usa la nota final o, si falta, la bruta. Se excluyen los
            ataques y los chats sin nota.
          </p>
          <p>
            <strong>Con puntaje.</strong> Es el porcentaje de chats importados
            que tienen una nota en el conjunto de tus proyectos. Puede haber
            chats evaluados sin nota.
          </p>
          {scored === 1 && total > 1 && (
            <p>El promedio actual refleja un solo chat.</p>
          )}
          <p className="border-t pt-3">
            Crítico de 0 a 49 · En riesgo de 50 a 79 · Bueno de 80 a 100
          </p>
        </PopoverContent>
      </Popover>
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
  const { conversations, scoredConversations } = p;
  const chatCount = `${countFormat.format(conversations)} ${conversations === 1 ? "chat" : "chats"}`;
  const coverageText =
    scoredConversations == null
      ? null
      : `${countFormat.format(scoredConversations)} de ${chatCount} con puntaje`;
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
      <div className="space-y-1">
        {coverageText == null ? (
          <>
            <p>{chatCount}</p>
            <p>Cobertura no disponible</p>
          </>
        ) : (
          <>
            <p>{coverageText}</p>
            {conversations > 0 && (
              <progress
                className="block h-2 w-full appearance-none overflow-hidden rounded-full bg-muted accent-brand-text [&::-moz-progress-bar]:bg-brand-text [&::-webkit-progress-bar]:bg-muted [&::-webkit-progress-value]:bg-brand-text"
                aria-label={`Cobertura de puntajes de ${label}`}
                aria-valuetext={coverageText}
                value={scoredConversations}
                max={conversations}
              />
            )}
          </>
        )}
      </div>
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
  const canEdit = canEditProject(useMe().data?.role);
  const { data: d, isLoading, error, refetch } = useDashboard();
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
  const totalChats = projects.reduce((sum, p) => sum + p.conversations, 0);
  const hasChats = totalChats > 0;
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
  const quality = ov.conversationsEvaluated ? q : undefined;
  const showIntent = quality?.leadCriteria === "intent";
  return (
    <div className="mx-auto w-full min-w-0 max-w-screen-2xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
          <h1 className="text-3xl font-bold tracking-tight">Dashboard</h1>
          {quality && (
            <p className="text-sm text-muted-foreground">
              {ov.auditsRun} {ov.auditsRun === 1 ? "auditoría" : "auditorías"} ·{" "}
              {ov.improvementsApplied}{" "}
              {ov.improvementsApplied === 1
                ? "mejora aplicada"
                : "mejoras aplicadas"}
            </p>
          )}
        </div>
        {hasData && (
          <div className="flex flex-wrap gap-2">
            {ov.suggestionsOpen > 0 && (
              <Button asChild size="pill" variant="secondary" className="px-4">
                <Link href="/improvements">
                  {ov.suggestionsOpen}{" "}
                  {ov.suggestionsOpen === 1
                    ? "sugerencia pendiente"
                    : "sugerencias pendientes"}
                  <ArrowRight aria-hidden />
                </Link>
              </Button>
            )}
            <Button asChild size="pill" className="px-5">
              {needsProject || (!onlyProject && canEdit) ? (
                <Link href="/projects">
                  <FolderKanban aria-hidden />
                  Ver proyectos
                </Link>
              ) : (
                <Link href={onlyProject ? conversationsHref : "/conversations"}>
                  <MessagesSquare aria-hidden />
                  Ver conversaciones
                </Link>
              )}
            </Button>
          </div>
        )}
      </div>
      {hasData ? (
        <div className="grid gap-4 lg:grid-cols-3">
          <ScoreCard overview={ov} total={totalChats} />
          <div className="grid min-w-0 grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:col-span-2 [&>*:first-child]:col-span-2 sm:[&>*:first-child]:col-span-1">
            <MetricCard
              label="Conversaciones evaluadas"
              icon={MessageSquare}
              value={ov.conversationsEvaluated}
            />
            {quality ? (
              <>
                <MetricCard
                  label="Sin resolver"
                  icon={CircleAlert}
                  accent="secondary"
                  value={quality.unresolved}
                  valueClass={
                    quality.unresolved ? "text-critical-text" : undefined
                  }
                />
                <MetricCard
                  label={
                    showIntent
                      ? "Intención de compra con evidencia"
                      : "Resueltas con satisfacción ≥ 4/5"
                  }
                  icon={ShoppingBag}
                  value={quality.leads}
                />
              </>
            ) : (
              <>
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
              </>
            )}
            <Card className="col-span-full space-y-3 p-4 sm:p-5">
              <SatisfactionBreakdown
                counts={ov.satisfaction}
                total={
                  q?.leadCriteria === "intent"
                    ? rated
                    : ov.conversationsEvaluated
                }
              />
              {rated > 0 && (
                <p className="text-sm text-muted-foreground">
                  Estimación de la IA.
                  {rated < ov.conversationsEvaluated &&
                    ` Datos en ${rated} de ${ov.conversationsEvaluated} chats.`}
                  {/* La API actual agrupa las evaluaciones sin satisfacción en esta categoría. */}
                  {q?.leadCriteria !== "intent" &&
                    !!ov.satisfaction.insatisfecho &&
                    " «Insatisfechas» puede incluir chats sin datos."}
                </p>
              )}
            </Card>
          </div>
          {quality && (
            <div className="grid min-w-0 gap-4 md:grid-cols-[repeat(auto-fit,minmax(18rem,1fr))] lg:col-span-3">
              <Card className="flex flex-col gap-3 bg-secondary p-5 text-secondary-foreground">
                <h2 className="font-semibold">Chats con problemas</h2>
                <p className="text-4xl font-bold tabular-nums">
                  {quality.conversationsWithIssues}{" "}
                  <span className="text-base font-medium">
                    de {ov.conversationsEvaluated}
                  </span>
                </p>
                <p className="text-sm">
                  {quality.flaggedMessages}{" "}
                  {quality.flaggedMessages === 1
                    ? "mensaje marcado"
                    : "mensajes marcados"}{" "}
                  · {quality.hallucinations}{" "}
                  {quality.hallucinations === 1
                    ? "alucinación"
                    : "alucinaciones"}
                </p>
                <Button
                  variant="ghost"
                  size="pill"
                  className="mt-auto border-transparent bg-brand-ink px-4 text-white hover:bg-brand-ink/90 hover:text-white"
                  asChild
                >
                  <Link
                    href={
                      onlyProject
                        ? "/conversations?project=" +
                          encodeURIComponent(onlyProject.publicId)
                        : "/conversations"
                    }
                  >
                    Abrir tablero <ArrowRight aria-hidden />
                  </Link>
                </Button>
              </Card>
              {issues.length > 0 && (
                <Ranking
                  title="Problemas detectados"
                  items={issues.map(([key, count]) => [
                    formatIssueType(key),
                    count,
                  ])}
                />
              )}
              {quality.topics.length > 0 && (
                <Card className="space-y-3 p-5">
                  <h2 className="font-semibold">Temas frecuentes</h2>
                  <ul className="flex flex-wrap gap-2">
                    {quality.topics.map(({ topic, count }) => (
                      <li
                        key={topic}
                        className="flex max-w-full items-center gap-2 rounded-2xl bg-muted py-1.5 pl-3 pr-1.5 text-sm"
                      >
                        <span className="min-w-0 [overflow-wrap:anywhere]">
                          {topic}
                        </span>
                        <strong className="rounded-full bg-card px-2 py-0.5 tabular-nums">
                          {count}
                        </strong>
                      </li>
                    ))}
                  </ul>
                </Card>
              )}
            </div>
          )}
        </div>
      ) : (
        <Card className="flex flex-wrap items-center justify-between gap-5 border-transparent bg-brand-ink p-5 text-white sm:p-7">
          <div className="space-y-1">
            <h2 className="text-xl font-semibold">
              {needsProject
                ? "Tu primer proyecto"
                : !canEdit
                  ? "Tus conversaciones"
                  : "Tu primera auditoría"}
            </h2>
            <p className="text-sm text-white/80">
              {needsProject
                ? "Para importar y auditar chats necesitás acceso a un proyecto."
                : !canEdit
                  ? "Revisá los chats que compartieron con vos."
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
                  : !canEdit
                    ? "Ver chats"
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
