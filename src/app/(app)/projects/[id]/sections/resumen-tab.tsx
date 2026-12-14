import {
  ArrowUpRight,
  ArrowRight,
  ClipboardList,
  MessagesSquare,
  ShieldAlert,
  Workflow,
} from "lucide-react";

import { MetricCard } from "@/components/shared/metric-card";
import { SatisfactionBreakdown } from "@/components/shared/satisfaction";
import { ScoreBadge } from "@/components/shared/score-badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { formatDateTime } from "@/lib/format";
import type { Audit, Conversation, Flujo } from "@/lib/projects/types";

type Section = "conversaciones" | "auditorias" | "flujos";

function AuditResult({ audit }: { audit: Audit }) {
  if (audit.status === "failed")
    return (
      <p className="text-sm font-semibold text-critical-text">
        Falló{audit.errorMessage && ` · ${audit.errorMessage}`}
      </p>
    );
  if (audit.status === "running")
    return (
      <div className="space-y-1 text-sm font-semibold">
        <p>
          En curso · {audit.evaluatedCount} de {audit.conversationCount}
        </p>
        {audit.conversationCount > 0 && (
          <progress
            className="block h-2 w-full accent-brand-text"
            aria-label="Conversaciones evaluadas"
            value={audit.evaluatedCount}
            max={audit.conversationCount}
          />
        )}
      </div>
    );

  const score = audit.report?.avgScore;
  const attacks = audit.report?.adversarial?.total ?? 0;
  return (
    <div className="flex flex-wrap items-center gap-2 text-sm font-semibold">
      {score != null ? (
        <span className="inline-flex items-baseline gap-1">
          <ScoreBadge score={score} className="px-3 py-1 text-xl" /> / 100
        </span>
      ) : (
        <span className="text-muted-foreground">Sin puntaje</span>
      )}
      {audit.status === "archived" && (
        <span className="rounded-full bg-muted px-3 py-1">Archivada</span>
      )}
      {attacks > 0 && (
        <span className="inline-flex items-center gap-1 rounded-full bg-score-critical/15 px-3 py-1 text-critical-text">
          <ShieldAlert className="size-4" aria-hidden />
          {attacks} {attacks === 1 ? "ataque" : "ataques"}
        </span>
      )}
    </div>
  );
}

function AuditCard({
  audit,
  latest,
  open,
}: {
  audit: Audit;
  latest?: boolean;
  open: (id: string) => void;
}) {
  const action =
    audit.status === "failed"
      ? "Ver error"
      : audit.status === "running"
        ? "Ver avance"
        : "Ver reporte";
  return (
    <Card
      className={
        latest
          ? "flex flex-col gap-4 bg-gradient-to-br from-secondary/30 to-card p-5 sm:p-6"
          : "flex flex-wrap items-center gap-x-5 gap-y-2 p-4"
      }
    >
      <div className="min-w-0 flex-1 basis-auto space-y-1">
        {latest && (
          <p className="mb-2 flex items-center gap-2 text-sm font-semibold text-muted-foreground">
            <ClipboardList className="size-4" aria-hidden />
            Última auditoría
          </p>
        )}
        <h3
          className={
            latest
              ? "text-2xl font-bold leading-tight tracking-tight"
              : "font-semibold"
          }
        >
          {audit.name}
        </h3>
        <p className="text-sm text-muted-foreground">
          {audit.flujoName && `${audit.flujoName} · `}
          {audit.conversationCount}{" "}
          {audit.conversationCount === 1 ? "conversación" : "conversaciones"} ·{" "}
          {formatDateTime(audit.createdAt)}
        </p>
      </div>
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-3">
        <AuditResult audit={audit} />
        <Button
          size="pill"
          variant={latest ? "default" : "outline"}
          className="px-4"
          onClick={() => open(audit.id)}
        >
          {action}
          <span className="sr-only"> de {audit.name}</span>
          <ArrowRight aria-hidden />
        </Button>
      </div>
    </Card>
  );
}

function Outcomes({ audit }: { audit: Audit }) {
  const resolution = audit.report?.resolution;
  const assessed = resolution?.assessed ?? resolution?.legitimate;
  const withoutEvidence =
    resolution?.assessed != null ? resolution.legitimate - resolution.assessed : 0;
  return (
    <Card className="flex flex-col justify-center gap-4 p-5 sm:p-6">
      {resolution && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-4">
          <div>
            <h3 className="font-semibold">Resolución</h3>
            <p className="text-sm text-muted-foreground">
              {assessed
                ? `${resolution.resolved} de ${assessed} evaluables`
                : "Sin casos evaluables"}
            </p>
            {withoutEvidence > 0 && (
              <p className="text-sm text-muted-foreground">
                {withoutEvidence} sin evidencia de resolución
              </p>
            )}
          </div>
          <strong className="text-3xl tabular-nums tracking-tight">
            {assessed && resolution.pct != null ? `${resolution.pct} %` : "—"}
          </strong>
        </div>
      )}
      <SatisfactionBreakdown counts={audit.report?.satisfaction ?? {}} />
      <p className="text-xs text-muted-foreground">
        Estimación de la IA sobre la última auditoría.
      </p>
    </Card>
  );
}

export function ResumenTab({
  flujos,
  conversations,
  audits,
  onOpenAudit,
  onNavigate,
  canEdit,
}: {
  flujos?: Flujo[];
  conversations?: Conversation[];
  audits?: Audit[];
  onOpenAudit: (id: string) => void;
  onNavigate?: (section: Section) => void;
  canEdit?: boolean;
}) {
  // La API ordena de más reciente a más antigua. No se mezclan muestras de auditorías distintas.
  const latest = audits?.[0];
  const complete =
    latest && (latest.status === "active" || latest.status === "archived");
  const metrics = [
    {
      section: "conversaciones",
      label: "Conversaciones",
      value: conversations?.length,
      icon: MessagesSquare,
    },
    {
      section: "auditorias",
      label: "Auditorías",
      value: audits?.length,
      icon: ClipboardList,
    },
    {
      section: "flujos",
      label: "Flujos",
      value: flujos?.length,
      icon: Workflow,
    },
  ] as const;
  return (
    <div className="space-y-4 [overflow-wrap:anywhere]">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
        {metrics.map((item) => (
          <div
            key={item.section}
            className="relative first:col-span-2 sm:first:col-span-1 [&>div]:h-full"
          >
            <MetricCard
              label={item.label}
              icon={item.icon}
              value={item.value ?? "—"}
              accent={item.section === "auditorias" ? "secondary" : "primary"}
            />
            {onNavigate && item.value != null && (
              <button
                type="button"
                aria-label={`Ver ${item.label.toLowerCase()}`}
                onClick={() => onNavigate(item.section)}
                className="absolute inset-0 rounded-card text-muted-foreground hover:bg-muted/20 hover:text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring"
              >
                <ArrowUpRight
                  aria-hidden
                  className="absolute right-4 top-4 size-4 sm:right-5 sm:top-5"
                />
              </button>
            )}
          </div>
        ))}
      </div>

      {latest && (
        <section
          aria-label="Última auditoría"
          className={
            complete
              ? "grid gap-4 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]"
              : ""
          }
        >
          <AuditCard audit={latest} latest open={onOpenAudit} />
          {complete && <Outcomes audit={latest} />}
        </section>
      )}
      {audits?.length === 0 && (
        <Card className="flex flex-wrap items-center justify-between gap-4 p-5 sm:p-6">
          <div>
            <h3 className="text-xl font-bold tracking-tight">Sin auditorías</h3>
            {canEdit && conversations && (
              <p className="mt-1 text-sm text-muted-foreground">
                {conversations.length
                  ? "Elegí qué conversaciones evaluar."
                  : "Importá las conversaciones para empezar."}
              </p>
            )}
          </div>
          {canEdit && conversations && onNavigate && (
            <Button
              size="pill"
              className="px-5"
              onClick={() => onNavigate("conversaciones")}
            >
              {conversations.length
                ? "Elegir conversaciones"
                : "Importar chats"}
              <ArrowRight aria-hidden />
            </Button>
          )}
        </Card>
      )}
      {audits && audits.length > 1 && (
        <section className="space-y-2">
          <h2 className="py-1 font-semibold">Auditorías anteriores</h2>
          {audits.slice(1, onNavigate ? 5 : undefined).map((a) => (
            <AuditCard key={a.id} audit={a} open={onOpenAudit} />
          ))}
          {audits.length > 5 && onNavigate && (
            <Button
              variant="outline"
              size="pill"
              onClick={() => onNavigate("auditorias")}
            >
              Ver todas las auditorías <ArrowRight aria-hidden />
            </Button>
          )}
        </section>
      )}
    </div>
  );
}
