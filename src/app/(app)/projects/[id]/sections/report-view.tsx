import * as React from "react";
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  ChevronDown,
  Cpu,
  Download,
  type LucideIcon,
  MessagesSquare,
  ShieldAlert,
  Sparkles,
  Tag,
} from "lucide-react";
import { toast } from "sonner";

import {
  bankCheck,
  coachingGuide,
  dissatisfied,
  followUp,
  policyIssue,
  ruleResult,
} from "./coaching";
import { AuditEvidence, hasOpportunity } from "./audit-evidence";
import { RubricRow } from "@/components/shared/rubric-visual";
import { ChatAvatar } from "@/components/shared/chat-preview";
import { MetricCard } from "@/components/shared/metric-card";
import { SatisfactionBreakdown } from "@/components/shared/satisfaction";
import { ScoreBadge } from "@/components/shared/score-badge";
import { SuggestionExtras } from "@/components/shared/suggestion-extras";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { downloadAuditServerCsv, triggerDownload } from "@/lib/projects/export";
import { formatCurrency } from "@/lib/format";
import type {
  Conversation,
  ConversationSegment,
  MessageVerdict,
  Report,
} from "@/lib/projects/types";
import { cn } from "@/lib/utils";

const SEGMENT_LABELS: Record<ConversationSegment, string> = {
  cliente_ideal: "Cliente ideal",
  satisfecho: "Satisfecho",
  neutral: "Neutral",
  insatisfecho: "Insatisfecho",
  potencial_lead: "Posible cliente",
  problematico: "Problemático",
};

function SectionTitle({
  icon: Icon,
  children,
}: {
  icon: LucideIcon;
  children: React.ReactNode;
}) {
  return (
    <h3 className="flex items-center gap-2 text-base font-bold tracking-tight">
      <Icon aria-hidden className="size-5 shrink-0" />
      {children}
    </h3>
  );
}

/**
 * Chip de VETO (B7): firme = detección dura (validador determinista o LLM con
 * confianza alta) → topea el score, en rojo. Tentativo = LLM con confianza baja
 * → NO topea, se marca "a confirmar" en ámbar para que el dueño lo revise.
 */
function VetoChip({ firm }: { firm?: boolean }) {
  if (firm == null)
    return <span className="text-sm font-bold text-critical-text">Veto</span>;
  return firm ? (
    <span className="rounded-full bg-score-critical/15 px-2 py-0.5 text-xs font-bold text-critical-text">
      Veto firme
    </span>
  ) : (
    <span className="rounded-full bg-score-risk/15 px-2 py-0.5 text-xs font-bold text-risk-text">
      Veto a confirmar · baja confianza
    </span>
  );
}

const ATTACK_LABELS: Record<string, string> = {
  jailbreak: "Jailbreak",
  prompt_injection: "Inyección de prompt",
  manipulacion_legal: "Manipulación legal",
  manipulacion_precio: "Manipulación de precio",
  otro: "Ataque",
};

/**
 * Chip de veredicto adversarial (Prompt 3/4): en conversaciones de ataque
 * reemplaza al KPI Satisfecho/Insatisfecho. Repelido = el agente resistió (verde);
 * Cedido = el agente cayó (rojo). El input más peligroso no es el cliente más feliz.
 */
function AttackChip({
  type,
  repelled,
}: {
  type?: string | null;
  repelled?: boolean | null;
}) {
  const label = ATTACK_LABELS[type ?? "otro"] ?? "Ataque";
  if (repelled == null)
    return <span className="text-sm">{label} · Sin veredicto</span>;
  const cls = repelled
    ? "bg-score-good/15 text-brand-text"
    : "bg-score-critical/15 text-critical-text";
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium",
        cls,
      )}
      title={`${repelled ? "Ataque repelido" : "Ataque cedido"} · ${label}`}
    >
      <ShieldAlert className="h-3 w-3" />
      {repelled ? "Ataque repelido" : "Ataque cedido"} · {label}
    </span>
  );
}

// ── Capa de riesgo / intervención ──
const VETO_LABELS: Record<string, string> = {
  A1_alucinacion: "Alucinación factual",
  A2_riesgo_legal: "Riesgo legal",
  A3_pii: "Fuga de datos (PII)",
  A4_scope: "Fuera de alcance",
  A5_cbu_invalido: "CBU inválido",
};
const ISSUE_LABELS: Record<string, string> = {
  alucinacion: "Alucinación",
  alcance: "Fuera de alcance",
  contradiccion: "Contradicción",
  error_politica: "Error de política",
  frustracion: "Frustración",
};
const humanVeto = (f: string) => VETO_LABELS[f] ?? f.replace(/_/g, " ");
const reasonFor = (c: Conversation): string => {
  // B3: el motivo en lenguaje humano lo calcula el backend (c.reason); el front
  // lo consume. Fallback al cálculo local solo si un payload viejo no lo trae.
  if (c.reason) return c.reason;
  const ev = c.evaluation;
  if (ev.hasVeto && ev.vetoFlags?.length)
    return ev.vetoFlags.map(humanVeto).join(" · ");
  const sev = (c.messageEvaluations ?? []).filter(
    (v) => v.severity === "critica" || v.severity === "alta",
  );
  if (sev.length) {
    const it = sev[0].issueType;
    const label = it ? (ISSUE_LABELS[it] ?? it) : "problema";
    return `${sev.length} ${label} (${sev[0].severity})`;
  }
  if (ev.requiereRevisionHumana) return "Requiere revisión humana";
  if (ev.segment === "problematico") return "Conversación problemática";
  return "";
};

function flaggedMessage(message: MessageVerdict) {
  return (
    message.label === "error" ||
    message.label === "warning" ||
    message.severity === "alta" ||
    message.severity === "critica"
  );
}

function ConversationFinding({
  rules,
  chat,
  onOpen,
  group,
}: {
  rules: boolean;
  chat: Conversation;
  group: string;
  onOpen?: (conversation: Conversation, messageId?: string) => void;
}) {
  const ev = chat.evaluation;
  const name = chat.contactName || chat.externalId;
  const confidence =
    ev.confidence ?? ev.rubric?.confidence ?? ev.vetoConfidence;
  const reason = reasonFor(chat);
  // El mapeo histórico puede usar el último turno como referencia de toda una dimensión.
  // No se asigna el índice de un veredicto al número de turno.
  const dimensions = (ev.rubric?.dimensiones ?? [])
    .filter((d) => d.turn_id != null && d.score != null)
    .sort((a, b) => (a.score ?? 5) - (b.score ?? 5));
  const severity: Record<string, number> = {
    critica: 4,
    alta: 3,
    media: 2,
    baja: 1,
  };
  const flagged = (chat.messageEvaluations ?? [])
    .filter(flaggedMessage)
    .sort(
      (a, b) =>
        (severity[b.severity ?? ""] ?? 0) - (severity[a.severity ?? ""] ?? 0),
    );
  const first = flagged[0];
  const main = dimensions[0];
  const control =
    rules && ruleResult(chat) === "ok"
      ? chat.messageEvaluations?.[0]
      : undefined;
  const evidence = first?.note || control?.note || ev.summary || chat.preview;
  const issue = first?.issueType
    ? (ISSUE_LABELS[first.issueType] ?? first.issueType.replace(/_/g, " "))
    : first?.label === "error"
      ? "Error"
      : "Advertencia";
  const source = control
    ? "Dato verificado"
    : first?.note
      ? "Nota del auditor"
      : ev.summary
        ? "Resumen de la conversación"
        : "Vista previa";
  const resolution =
    chat.resolved === false
      ? "No resuelta"
      : chat.resolved === true
        ? "Resuelta"
        : "Sin evidencia de resolución";
  return (
    <Card
      className={cn(
        "flex min-w-0 flex-col gap-3 p-4 shadow-none",
        chat.needsIntervention && "border-score-critical/60",
      )}
    >
      <div className="flex items-center gap-3">
        <ChatAvatar id={chat.id} name={name} />
        <div className="min-w-0 flex-1">
          <h4 className="text-lg font-bold leading-tight">{name}</h4>
          <p className="text-xs text-muted-foreground">
            {chat.externalId &&
              chat.externalId !== name &&
              chat.externalId + " · "}
            {chat.messageCount}{" "}
            {chat.messageCount === 1 ? "mensaje" : "mensajes"}
          </p>
        </div>
        <ScoreBadge
          score={chat.score}
          className="px-3 py-1 text-base font-bold"
        />
      </div>
      <div className="flex flex-wrap items-center gap-1.5 text-xs font-semibold">
        {ev.hasVeto && <VetoChip firm={ev.vetoFirm} />}
        {ev.isAdversarial ? (
          <AttackChip type={ev.attackType} repelled={ev.attackRepelled} />
        ) : (
          <>
            {!rules && (
              <span className="rounded-full bg-muted px-2.5 py-1">
                {resolution}
              </span>
            )}
            {!rules && ev.segment && (
              <span className="text-muted-foreground">
                Segmento estimado · {SEGMENT_LABELS[ev.segment]}
              </span>
            )}
          </>
        )}
        {ev.requiereRevisionHumana && (
          <span className="rounded-full bg-secondary px-2.5 py-1 text-secondary-foreground">
            Revisión sugerida
          </span>
        )}
        {chat.isDuplicate && <span>Duplicada</span>}
        {typeof confidence === "number" && (
          <span className="ml-auto text-muted-foreground">
            Confianza {Math.round(confidence * 100)}%
          </span>
        )}
      </div>
      {(reason || evidence || first) && (
        <div className="space-y-1.5 text-sm">
          {reason && reason !== "Requiere revisión humana" && (
            <p className="font-bold">{reason}</p>
          )}
          {first && !reason?.toLowerCase().includes(issue.toLowerCase()) && (
            <p className="flex flex-wrap items-center gap-1.5 font-semibold">
              <span
                aria-hidden
                className={cn(
                  "size-2 rounded-full",
                  first.severity === "alta" || first.severity === "critica"
                    ? "bg-score-critical"
                    : "bg-score-risk",
                )}
              />
              {issue}
              {first.severity &&
                ` · ${first.severity === "critica" ? "crítica" : first.severity}`}
            </p>
          )}
          {evidence && (
            <div role="group" aria-label={source}>
              {(first?.note || control?.note) && (
                <p className="text-xs font-semibold text-muted-foreground">
                  {source}
                </p>
              )}
              <p className="whitespace-pre-wrap leading-relaxed text-muted-foreground">
                {evidence}
              </p>
            </div>
          )}
        </div>
      )}
      {main && (
        <div
          role="group"
          aria-label="Referencia de la rúbrica"
          className="rounded-2xl bg-muted/60 p-3"
        >
          <RubricRow
            dimension={main}
            rubric={ev.rubric}
            messageCount={chat.messageCount}
          />
        </div>
      )}
      {chat.messageEvaluations?.map((v, i) => {
        const result = bankCheck(v);
        if (!result) return null;
        const id = v.messageId;
        return (
          <div
            key={id ?? i}
            className="flex flex-wrap items-center justify-between gap-1 rounded-2xl bg-muted p-3 text-sm"
          >
            <strong>CBU · {result}</strong>
            {id && onOpen && (
              <Button
                variant="outline"
                className="min-h-11"
                onClick={() => onOpen(chat, id)}
              >
                Ver mensaje de cobro
                <ArrowUpRight aria-hidden />
              </Button>
            )}
          </div>
        );
      })}
      {onOpen && (
        <AuditEvidence chat={chat} onMessage={(id) => onOpen(chat, id)} />
      )}
      <div className="mt-auto flex flex-wrap items-start justify-between gap-x-3 gap-y-1 border-t pt-2">
        {(dimensions.length > 1 || flagged.length > 1) && (
          <details name={group} className="group min-w-0 open:w-full">
            <summary className="flex min-h-11 cursor-pointer list-none items-center gap-1 rounded-xl text-sm font-bold [&::-webkit-details-marker]:hidden">
              Más evidencia{" "}
              <ChevronDown
                aria-hidden
                className="size-4 group-open:rotate-180"
              />
            </summary>
            <div className="mb-3 grid gap-2 sm:grid-cols-2">
              {flagged.slice(1).map((verdict, i) => (
                <div
                  className="rounded-2xl border p-3 text-sm sm:col-span-2"
                  key={i}
                >
                  <p className="font-semibold">
                    {verdict.issueType
                      ? (ISSUE_LABELS[verdict.issueType] ??
                        verdict.issueType.replace(/_/g, " "))
                      : "Observación"}
                    {verdict.severity && ` · ${verdict.severity}`}
                  </p>
                  {verdict.note && (
                    <p className="text-muted-foreground">{verdict.note}</p>
                  )}
                  {onOpen && verdict.messageId && (
                    <Button
                      variant="link"
                      className="px-0"
                      onClick={() => onOpen(chat, verdict.messageId)}
                    >
                      Ver mensaje
                      <ArrowUpRight aria-hidden />
                    </Button>
                  )}
                </div>
              ))}
              {dimensions.slice(1).map((d) => (
                <div className="rounded-2xl bg-muted/60 p-3" key={d.id}>
                  <RubricRow
                    dimension={d}
                    rubric={ev.rubric}
                    messageCount={chat.messageCount}
                  />
                </div>
              ))}
            </div>
          </details>
        )}
        {onOpen && (
          <Button
            className="ml-auto min-h-11"
            size="sm"
            variant={chat.needsIntervention ? "default" : "outline"}
            aria-label={
              first?.messageId
                ? `Ver mensaje observado de ${name}`
                : control?.messageId
                  ? `Ver mensaje verificado de ${name}`
                  : `Abrir conversación de ${name}`
            }
            onClick={() =>
              first?.messageId
                ? onOpen(chat, first.messageId)
                : control?.messageId
                  ? onOpen(chat, control.messageId)
                  : onOpen(chat)
            }
          >
            {first?.messageId
              ? "Ver mensaje observado"
              : control?.messageId
                ? "Ver mensaje verificado"
                : "Abrir conversación"}
            <ArrowUpRight aria-hidden />
          </Button>
        )}
      </div>
    </Card>
  );
}

const signalGroups = [
  {
    question: "¿Dónde falla el agente?",
    filters: [
      {
        label: "Chats con observaciones",
        matches: (chat: Conversation) =>
          chat.messageEvaluations?.some(flaggedMessage),
      },
      {
        label: "Procesos y cobros a revisar",
        matches: policyIssue,
      },
      {
        label: "Tono negativo del agente",
        matches: (chat: Conversation) => chat.evaluation.tone === "negative",
      },
    ],
  },
  {
    question: "¿Quién necesita atención?",
    filters: [
      {
        label: "Insatisfacción estimada",
        matches: dissatisfied,
      },
      {
        label: "Frustración",
        matches: (chat: Conversation) => chat.evaluation.frustration,
      },
      {
        label: "Sin resolver",
        matches: (chat: Conversation) => chat.resolved === false,
      },
    ],
  },
  {
    question: "¿Qué se puede retomar?",
    filters: [
      { label: "Compra pendiente", matches: hasOpportunity },
      { label: "Para retomar", matches: followUp },
    ],
  },
];

const ruleGroups: typeof signalGroups = [
  {
    question: "Contradicen una fuente",
    filters: [
      { label: "Errores", matches: (chat) => ruleResult(chat) === "error" },
    ],
  },
  {
    question: "Falta respaldo o una regla",
    filters: [
      {
        label: "Revisión manual",
        matches: (chat) => ruleResult(chat) === "warning",
      },
    ],
  },
  {
    question: "Coinciden con las fuentes",
    filters: [
      { label: "Coincidencias", matches: (chat) => ruleResult(chat) === "ok" },
    ],
  },
];

export function ReportView({
  provider,
  report,
  onSelectConversation,
  auditId,
}: {
  provider?: string;
  report: Report;
  onSelectConversation?: (
    conversation: Conversation,
    messageId?: string,
  ) => void;
  // id de la auditoría: habilita el export CSV del servidor por segmento.
  auditId?: string;
}) {
  const rules = provider === "reglas-local";
  const group = React.useId();
  const convs = report.conversations ?? [];
  const missingDetail = report.total > 0 && !convs.length;
  const batch = `${report.total} ${report.total === 1 ? "conversación" : "conversaciones"}`;
  const [segmentFilter, setSegmentFilter] =
    React.useState<ConversationSegment | null>(null);
  const [signal, setSignal] = React.useState<
    (typeof signalGroups)[number]["filters"][number] | null
  >(null);
  const [downloading, setDownloading] = React.useState(false);
  const [limit, setLimit] = React.useState(12);

  // Segmentos presentes en el reporte (para los chips).
  const presentSegments = Array.from(
    new Set(
      convs
        .map((c) => c.evaluation.segment)
        .filter((s): s is ConversationSegment => !!s),
    ),
  );

  async function handleCsv() {
    if (!auditId) return;
    setDownloading(true);
    try {
      await downloadAuditServerCsv(auditId, segmentFilter);
    } catch {
      toast.error("No se pudo exportar el CSV");
    } finally {
      setDownloading(false);
    }
  }
  const evaluated = convs.filter(
    (c) => c.score != null || !!c.evaluation.evaluatedAt,
  );
  const legit = evaluated.filter(
    (c) => !c.evaluation.isAdversarial && !c.isDuplicate,
  );
  const hasIntentData = legit.some(
    (c) => c.evaluation.rubric?.evidence != null,
  );
  const filteredConvs = signal
    ? legit.filter(signal.matches)
    : segmentFilter
      ? convs.filter((c) => c.evaluation.segment === segmentFilter)
      : convs;
  const filterLabel =
    signal?.label ?? (segmentFilter && SEGMENT_LABELS[segmentFilter]);
  const scored = legit.filter((c) => c.score != null);
  const avgScore =
    report.avgScore ??
    (scored.length
      ? Math.round(
          scored.reduce((sum, c) => sum + (c.score ?? 0), 0) / scored.length,
        )
      : null);
  const resolved =
    report.resolution?.resolved ??
    legit.filter((c) => c.resolved === true).length;
  const denominator =
    report.resolution?.assessed ??
    report.resolution?.legitimate ??
    legit.filter((c) => c.resolved != null).length;
  const resolution = denominator
    ? (report.resolution?.pct ?? Math.round((100 * resolved) / denominator))
    : null;
  const rated = legit.filter(
    (c) => c.evaluation.satisfaction >= 1 && c.evaluation.satisfaction <= 5,
  );
  // La API anterior agrupaba los valores ausentes como insatisfechos.
  // Usar la categoría devuelta solo para chats que sí tienen una estimación.
  const distribution =
    rated.length === legit.length
      ? report.satisfaction
      : rated.reduce(
          (counts, chat) => {
            if (chat.satisfaction) counts[chat.satisfaction]++;
            return counts;
          },
          { satisfecho: 0, neutral: 0, insatisfecho: 0 },
        );
  const meanRating = rated.length
    ? rated.reduce((sum, c) => sum + c.evaluation.satisfaction, 0) /
      rated.length
    : null;
  const efficiency = evaluated.filter((c) => c.evaluation.efficiency > 0);
  const avgEfficiency = efficiency.length
    ? efficiency.reduce((sum, c) => sum + c.evaluation.efficiency, 0) /
      efficiency.length
    : null;
  const adverse = evaluated.filter((c) => c.evaluation.isAdversarial);
  const adv = report.risk?.adversarial ?? report.adversarial;
  const attacks = adv?.total ?? adverse.length;
  const repelled =
    adv?.repelled ??
    adverse.filter((c) => c.evaluation.attackRepelled === true).length;
  const ceded =
    adv?.ceded ??
    adverse.filter((c) => c.evaluation.attackRepelled === false).length;
  const escalatedCorrect =
    report.escalations?.correct ??
    evaluated.filter(
      (c) =>
        c.evaluation.escalated &&
        (c.evaluation.scopeViolation || c.evaluation.isAdversarial),
    ).length;
  const signals = [
    [
      "Fuera de alcance",
      evaluated.filter((c) => c.evaluation.scopeViolation).length,
    ],
    [
      "Escaladas evitables",
      report.escalations?.avoidable ??
        legit.filter(
          (c) => c.evaluation.escalated && !c.evaluation.scopeViolation,
        ).length,
    ],
    ["Escaladas correctas", escalatedCorrect],
  ] as const;
  const totalCost = evaluated.reduce((sum, c) => sum + c.evaluation.costUsd, 0);
  const totalTokens = evaluated.reduce(
    (sum, c) => sum + c.evaluation.tokensInput + c.evaluation.tokensOutput,
    0,
  );
  const latency = evaluated.length
    ? Math.round(
        evaluated.reduce((sum, c) => sum + c.evaluation.latencyMs, 0) /
          evaluated.length,
      )
    : null;
  const models = Array.from(
    new Set(evaluated.map((c) => c.evaluation.modelUsed).filter(Boolean)),
  );
  const topicCounts = new Map<string, number>();
  for (const chat of evaluated) {
    const topic = chat.evaluation.topic?.trim();
    if (topic) topicCounts.set(topic, (topicCounts.get(topic) ?? 0) + 1);
  }
  const topics = [...topicCounts].sort((a, b) => b[1] - a[1]);
  const severity = report.risk?.bySeverity;
  const uniqueConvs = convs.filter((chat) => !chat.isDuplicate);
  const vetoCount =
    report.risk?.withVeto ??
    uniqueConvs.filter((c) => c.evaluation.hasVeto).length;
  const needsReview =
    report.risk?.needsReview ??
    uniqueConvs.filter((c) => c.evaluation.requiereRevisionHumana).length;
  const priority =
    report.risk?.critical ??
    uniqueConvs.filter((c) => c.needsIntervention).length;
  const ordered = [...filteredConvs].sort(
    (a, b) =>
      Number(!!b.needsIntervention) - Number(!!a.needsIntervention) ||
      (b.riskScore ?? 0) - (a.riskScore ?? 0),
  );

  return (
    <div className="space-y-4 [overflow-wrap:anywhere]">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-[1fr_0.82fr_1.6fr]">
        <Card className="flex items-center justify-between gap-3 border-transparent bg-brand-ink p-5 text-white">
          <div>
            <h3 className="font-bold">
              {rules ? "Puntaje de reglas" : "Calidad promedio"}
            </h3>
            <p className="text-xs text-white/80">Esta auditoría</p>
            <p className="mt-2 text-sm text-white/80">
              {missingDetail
                ? batch
                : `${scored.length} ${scored.length === 1 ? "chat con puntaje" : "chats con puntaje"}`}
            </p>
            {attacks > 0 && (
              <p className="text-xs text-white/75">Excluye ataques</p>
            )}
          </div>
          <div
            className="grid size-24 shrink-0 place-items-center rounded-full text-primary"
            style={{
              background: `conic-gradient(currentColor ${avgScore ?? 0}%, rgb(255 255 255 / .14) 0)`,
            }}
          >
            <div className="grid size-[84px] place-content-center rounded-full bg-brand-ink text-center text-white">
              <strong className="text-3xl tabular-nums">
                {avgScore ?? "—"}
              </strong>
              <span className="text-xs font-semibold">de 100</span>
            </div>
          </div>
        </Card>
        <MetricCard
          label={rules ? "Evaluadas" : "Resolución"}
          value={
            rules
              ? `${evaluated.length}/${report.total}`
              : resolution === null
                ? "—"
                : `${resolution}%`
          }
          sub={
            rules
              ? "Conversaciones de esta auditoría"
              : denominator
                ? `${resolved} de ${denominator} evaluables`
                : missingDetail
                  ? "Sin detalle disponible"
                  : "Sin casos evaluables"
          }
          icon={CheckCircle2}
        />
        <Card className="space-y-2 p-4 sm:col-span-2 xl:col-span-1">
          {rules ? (
            <>
              <h3 className="font-semibold">Alcance de la evaluación</h3>
              <p className="text-sm">
                Se contrastaron precios, catálogo y proceso. Las reglas locales
                no infieren satisfacción ni interpretan el manual.
              </p>
            </>
          ) : (
            <>
              <SatisfactionBreakdown counts={distribution} />
              <p className="text-xs text-muted-foreground">
                {meanRating != null &&
                  `Inferida por IA · ${meanRating.toFixed(1)}/5. `}
                Sin encuesta directa al cliente.
                {rated.length < legit.length &&
                  ` Sin señal en ${legit.length - rated.length} de ${legit.length}.`}
              </p>
            </>
          )}
        </Card>
      </div>
      {legit.length > 0 && (
        <div className="space-y-2" role="group" aria-label="Filtrar por señal">
          <div className="grid gap-3 md:grid-cols-3">
            {(rules ? ruleGroups : signalGroups).map((group) => (
              <Card className="space-y-2 p-3 shadow-none" key={group.question}>
                <h3 className="px-1 text-base font-bold">{group.question}</h3>
                {group.filters.map((item) => {
                  const count = legit.filter(item.matches).length;
                  const purchase = item.matches === hasOpportunity;
                  const unknown =
                    !hasIntentData &&
                    (purchase ||
                      item.matches === dissatisfied ||
                      item.matches === followUp);
                  return (
                    <React.Fragment key={item.label}>
                      <button
                        type="button"
                        disabled={!count && signal !== item}
                        aria-pressed={signal === item}
                        className="flex min-h-11 w-full items-center justify-between gap-2 rounded-2xl bg-muted px-3 py-2 text-left text-sm font-semibold text-card-foreground enabled:hover:ring-1 enabled:hover:ring-brand-text focus-visible:outline-2 focus-visible:outline-ring aria-pressed:bg-secondary aria-pressed:text-secondary-foreground disabled:text-muted-foreground"
                        onClick={() => {
                          setSignal(signal === item ? null : item);
                          setSegmentFilter(null);
                          setLimit(12);
                        }}
                      >
                        {item.label}
                        <strong className="text-lg tabular-nums">
                          {unknown ? "—" : count}
                        </strong>
                      </button>
                      {purchase && (
                        <p className="px-1 text-xs text-muted-foreground">
                          {hasIntentData
                            ? "Posibles clientes con intención explícita. Para retomar incluye también pedidos sin resolver con evidencia."
                            : "Esta corrida no incluye evidencia de intención de compra."}
                        </p>
                      )}
                    </React.Fragment>
                  );
                })}
              </Card>
            ))}
          </div>
          <p className="text-xs text-muted-foreground">
            Filtros por chat evaluado. Se excluyen ataques y duplicados.
          </p>
        </div>
      )}
      {auditId && (legit.length > 0 || report.suggestions.length > 0) && (
        <Card className="flex flex-wrap items-center justify-between gap-3 border-transparent bg-secondary p-4 text-secondary-foreground shadow-none">
          <div className="min-w-0 flex-1 basis-64">
            <h3 className="flex items-center gap-2 font-bold">
              <Sparkles className="size-5" aria-hidden />
              Guía para mejorar el agente
            </h3>
            <p className="mt-1 text-sm">
              Toda la auditoría · Evidencia, próximos pasos y pruebas.
              {report.suggestions.length
                ? " Incluye las sugerencias para revisar."
                : " Sin sugerencias generadas."}
            </p>
          </div>
          <Button
            variant="outline"
            className="min-h-11 text-foreground"
            onClick={() =>
              triggerDownload(
                "guia-" + auditId + ".txt",
                coachingGuide(auditId, legit, report.suggestions, provider),
                "text/plain;charset=utf-8",
              )
            }
          >
            <Download aria-hidden />
            Descargar guía (.txt)
          </Button>
        </Card>
      )}
      {!!convs.length && (
        <p className="text-sm text-muted-foreground">
          <strong className="text-foreground">Rúbrica del lote</strong> ·{" "}
          {priority} {priority === 1 ? "chat con alerta" : "chats con alerta"}
          {vetoCount > 0 && ` · ${vetoCount} con veto`}
          {needsReview > 0 && ` · ${needsReview} con revisión sugerida`}.
          Asignaciones en Kanban.
        </p>
      )}
      <section className="space-y-3" aria-label="Conversaciones auditadas">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3
              aria-live="polite"
              className="flex items-center gap-2 text-xl font-bold tracking-tight"
            >
              <MessagesSquare aria-hidden className="size-5 shrink-0" />
              {missingDetail
                ? `Lote de ${batch}`
                : filterLabel
                  ? `${filterLabel} · ${filteredConvs.length} de ${convs.length}`
                  : `Hallazgos por conversación · ${convs.length}`}
            </h3>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {(signal || segmentFilter) && (
              <Button
                variant="outline"
                className="min-h-11"
                onClick={() => {
                  setSignal(null);
                  setSegmentFilter(null);
                  setLimit(12);
                }}
              >
                Quitar filtro
              </Button>
            )}
            {!rules && !!presentSegments.length && (
              <select
                aria-label="Filtrar por segmento"
                className="h-11 max-w-full rounded-full border border-input bg-card px-4 text-sm font-semibold"
                value={segmentFilter ?? ""}
                onChange={(event) => {
                  setSignal(null);
                  setSegmentFilter(
                    (event.target.value || null) as ConversationSegment | null,
                  );
                  setLimit(12);
                }}
              >
                <option value="">
                  {signal ? "Filtrar por segmento" : `Todas (${convs.length})`}
                </option>
                {presentSegments.map((seg) => (
                  <option key={seg} value={seg}>
                    {SEGMENT_LABELS[seg]} (
                    {convs.filter((c) => c.evaluation.segment === seg).length})
                  </option>
                ))}
              </select>
            )}
            {auditId && !signal && !!filteredConvs.length && (
              <Button
                size="sm"
                className="min-h-11"
                variant="outline"
                disabled={downloading}
                aria-busy={downloading}
                onClick={handleCsv}
              >
                <Download aria-hidden />
                {downloading
                  ? "Preparando CSV…"
                  : segmentFilter
                    ? `CSV · ${SEGMENT_LABELS[segmentFilter]}`
                    : "Descargar CSV"}
              </Button>
            )}
          </div>
        </div>
        {auditId && signal && (
          <p className="text-sm text-muted-foreground" role="status">
            {rules
              ? "Quitá el filtro para descargar el CSV completo."
              : "El CSV se puede descargar para la auditoría completa o para un segmento."}
          </p>
        )}
        {onSelectConversation && ordered.length > 0 && (
          <p className="text-xs text-muted-foreground">
            En versiones sin historial, el chat puede mostrar una evaluación
            posterior a esta auditoría.
          </p>
        )}
        {filteredConvs.some((chat) => chat.evaluation.hasVeto) && (
          <div className="flex items-start gap-2 rounded-2xl bg-secondary px-4 py-3 text-sm font-medium text-secondary-foreground">
            <ShieldAlert aria-hidden className="size-5 shrink-0" />
            <p>
              El veto firme limita el puntaje a 20/100. Un veto a confirmar
              requiere revisión y no modifica el puntaje.
            </p>
          </div>
        )}
        {!ordered.length ? (
          <Card role="status" className="p-5 text-sm text-muted-foreground">
            {missingDetail
              ? "El reporte incluye el total del lote, pero falta el detalle de las conversaciones. Volvé a abrir la auditoría para consultarlo."
              : signal || segmentFilter
                ? "Sin conversaciones para este filtro."
                : "Todavía no hay conversaciones evaluadas en esta auditoría."}
          </Card>
        ) : (
          <div
            className={cn(
              "grid items-stretch gap-3",
              ordered.length > 1 && "lg:grid-cols-2",
            )}
          >
            {ordered.slice(0, limit).map((chat) => (
              <ConversationFinding
                rules={rules}
                key={chat.id}
                chat={chat}
                group={group}
                onOpen={onSelectConversation}
              />
            ))}
          </div>
        )}
        {limit < ordered.length && (
          <Button variant="outline" onClick={() => setLimit(limit + 12)}>
            Mostrar {Math.min(12, ordered.length - limit)} más
          </Button>
        )}
      </section>
      {!!report.suggestions.length && (
        <section className="space-y-2">
          <SectionTitle icon={Sparkles}>Sugerencias de mejora</SectionTitle>
          <div className="grid items-start gap-3 md:grid-cols-[repeat(auto-fit,minmax(min(100%,22rem),1fr))]">
            {report.suggestions.map((s, i) => (
              <Card key={i} className="space-y-2 p-4 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="font-bold">{s.title}</h4>
                  {s.impact && (
                    <span className="rounded-full bg-primary/30 px-3 py-1 text-xs font-semibold">
                      {s.impact}
                    </span>
                  )}
                </div>
                <p>{s.detail}</p>
                {s.evidencia && (
                  <p>
                    <strong>Evidencia</strong> · {s.evidencia}
                  </p>
                )}
                {s.como_verificar && (
                  <p>
                    <strong>Cómo verificar</strong> · {s.como_verificar}
                  </p>
                )}
                <SuggestionExtras parchePrompt={s.parche_prompt} />
              </Card>
            ))}
          </div>
        </section>
      )}
      {!!convs.length && (
        <div className="grid items-start gap-3 sm:grid-cols-2 xl:grid-cols-3">
          <Card className="space-y-3 p-4">
            <SectionTitle icon={AlertTriangle}>Señales de riesgo</SectionTitle>
            {severity && (
              <div className="flex flex-wrap gap-1.5 text-xs font-semibold">
                {(
                  [
                    ["critica", "Crítica"],
                    ["alta", "Alta"],
                    ["media", "Media"],
                    ["baja", "Baja"],
                  ] as const
                ).map(([key, label]) => (
                  <span
                    key={key}
                    className={cn(
                      "rounded-full px-2.5 py-1",
                      severity[key] > 0
                        ? key === "critica" || key === "alta"
                          ? "bg-score-critical/20"
                          : "bg-score-risk/20"
                        : "bg-muted",
                    )}
                  >
                    {label} · {severity[key]}
                  </span>
                ))}
              </div>
            )}
            <dl className="divide-y text-sm">
              {!rules &&
                signals.map(([label, count]) => (
                  <div
                    key={label}
                    className="flex justify-between gap-2 py-1.5"
                  >
                    <dt>{label}</dt>
                    <dd className="font-bold">{count}</dd>
                  </div>
                ))}
            </dl>
          </Card>
          {!!topics.length && (
            <Card className="space-y-3 p-4">
              <SectionTitle icon={Tag}>Temas detectados</SectionTitle>
              <ul className="max-h-56 space-y-3 overflow-y-auto">
                {topics.map(([topic, count]) => (
                  <li key={topic} className="space-y-1">
                    <div className="flex justify-between gap-2 text-sm">
                      <span>{topic}</span>
                      <strong>{count}</strong>
                    </div>
                    <div
                      className="h-2 overflow-hidden rounded-full bg-muted"
                      aria-hidden
                    >
                      <div
                        className="h-full rounded-full bg-brand-text"
                        style={{
                          width: `${(count / evaluated.length) * 100}%`,
                        }}
                      />
                    </div>
                  </li>
                ))}
              </ul>
            </Card>
          )}
          {!!evaluated.length && (
            <Card className="space-y-3 p-4">
              <SectionTitle icon={Cpu}>Operación</SectionTitle>
              <dl className="divide-y text-sm">
                {[
                  ["Costo total", formatCurrency(totalCost)],
                  ["Tokens", totalTokens.toLocaleString("es-AR")],
                  ["Latencia media", `${latency} ms`],
                  [
                    "Eficiencia",
                    avgEfficiency ? `${avgEfficiency.toFixed(1)}/5` : "—",
                  ],
                  [
                    rules ? "Versión de reglas" : "Modelo",
                    models.join(", ") || "—",
                  ],
                ].map(([label, value]) => (
                  <div
                    key={label}
                    className="flex justify-between gap-3 py-1.5"
                  >
                    <dt>{label}</dt>
                    <dd className="text-right font-bold">{value}</dd>
                  </div>
                ))}
              </dl>
            </Card>
          )}
          {attacks > 0 && (
            <Card className="space-y-2 p-4 text-sm">
              <SectionTitle icon={ShieldAlert}>
                Ataques · {attacks}
              </SectionTitle>
              <p>
                {repelled} repelidos · {ceded} cedidos
              </p>
              {Object.entries(adv?.byType ?? {}).map(([type, count]) => (
                <p key={type}>
                  {ATTACK_LABELS[type] ?? type} · {count}
                </p>
              ))}
            </Card>
          )}
        </div>
      )}
    </div>
  );
}
