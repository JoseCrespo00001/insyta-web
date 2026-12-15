import { ChartNoAxesColumn, ChevronDown, ScanText } from "lucide-react";
import { Card } from "@/components/ui/card";
import { formatCurrency } from "@/lib/format";
import type { Conversation } from "@/lib/projects/types";
import { cn } from "@/lib/utils";
import { AuditEvidence, RubricRow } from "./rubric-visual";

const tone = { positive: "Positivo", neutral: "Neutral", negative: "Negativo" };
const yesNo = (value: boolean | null | undefined) =>
  value == null ? "Sin señal" : value ? "Sí" : "No";

function Readings({ items }: { items: [string, string][] }) {
  return (
    <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
      {items.map(([label, value]) => (
        <div className="min-w-0 rounded-2xl bg-muted/65 px-3 py-2" key={label}>
          <dt className="text-xs text-muted-foreground">{label}</dt>
          <dd className="mt-1 text-sm font-bold tabular-nums">
            {value || "—"}
          </dd>
        </div>
      ))}
    </dl>
  );
}

export function ConversationReport({
  provider,
  conversation,
  messagePositions,
  onMessage,
}: {
  provider?: string;
  conversation: Conversation;
  messagePositions?: Map<string, number>;
  onMessage?: (messageId: string) => void;
}) {
  const { evaluation: e, score } = conversation;
  const rules = provider === "reglas-local" || e.modelUsed === "comercio-v1";
  const rubric = e.rubric;
  const grounded = rubric?.evidence;
  const dimensions = (rubric?.dimensiones ?? []).filter(
    (d) => !rules || d.score != null,
  );
  const confidence = e.confidence ?? rubric?.confidence;
  const measured = dimensions.filter((d) => d.score != null);
  const summary = e.summary || rubric?.resumen;
  if (score == null && !e.evaluatedAt)
    return <Card className="p-5">Sin evaluar todavía</Card>;
  return (
    <div className="space-y-3 [overflow-wrap:anywhere]">
      <div className="grid gap-3 md:grid-cols-[minmax(15rem,1fr)_2fr]">
        <Card className="flex items-center justify-between gap-3 border-transparent bg-secondary p-4 text-secondary-foreground shadow-none">
          <div>
            <p className="text-sm font-semibold">
              {rules ? "Puntaje de reglas" : "Calidad del agente"}
            </p>
            <p className="mt-1 text-xl font-bold">
              {score == null
                ? "Sin puntaje"
                : score >= 80
                  ? "Bueno"
                  : score >= 50
                    ? "En riesgo"
                    : "Crítico"}
            </p>
            {typeof confidence === "number" && (
              <p className="mt-1 text-xs font-medium">
                Confianza {Math.round(confidence * 100)}%
              </p>
            )}
          </div>
          <div
            className="grid size-24 shrink-0 place-items-center rounded-full"
            style={{
              background: `conic-gradient(currentColor ${score ?? 0}%,rgb(24 33 27 / .14) 0)`,
            }}
          >
            <div className="grid size-[82px] place-content-center rounded-full bg-secondary text-center">
              <strong className="text-3xl tabular-nums">{score ?? "—"}</strong>
              <span className="text-xs font-semibold">de 100</span>
            </div>
          </div>
        </Card>
        <Card className="space-y-2 p-4 shadow-none">
          <div className="flex flex-wrap items-center gap-2">
            <ScanText className="size-5 text-brand-text" aria-hidden />
            <h3 className="text-lg font-bold">{e.topic || "Resumen"}</h3>
            {!rules && e.segment && (
              <span className="rounded-full bg-muted px-2 py-1 text-xs font-semibold capitalize">
                {e.segment.replace(/_/g, " ")}
              </span>
            )}
            {e.hasVeto && (
              <span
                className={cn(
                  "rounded-2xl px-2 py-1 text-xs font-bold text-brand-ink",
                  e.vetoFirm === false ? "bg-score-risk" : "bg-score-critical",
                )}
              >
                {e.vetoFirm === false
                  ? "Veto a confirmar"
                  : e.vetoFirm
                    ? "Veto firme"
                    : "Veto"}
                {e.vetoFlags?.length
                  ? " · " + e.vetoFlags.join(", ").replace(/_/g, " ")
                  : ""}
              </span>
            )}
            {e.requiereRevisionHumana && (
              <span className="rounded-full bg-secondary px-2 py-1 text-xs font-bold text-secondary-foreground">
                Revisión sugerida
              </span>
            )}
          </div>
          {summary && <p className="text-sm leading-relaxed">{summary}</p>}
          {onMessage && (
            <AuditEvidence
              chat={conversation}
              onMessage={onMessage}
              messagePositions={messagePositions}
            />
          )}
        </Card>
      </div>
      {dimensions.length > 0 && (
        <Card className="space-y-3 p-4 shadow-none">
          <div className="flex flex-wrap items-center gap-2">
            <ChartNoAxesColumn aria-hidden className="size-5 text-brand-text" />
            <h3 className="text-lg font-bold">Rúbrica</h3>
            <span className="ml-auto text-xs font-semibold text-muted-foreground">
              {measured.length} de {dimensions.length} con puntaje
            </span>
          </div>
          <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
            {dimensions.map((d) => (
              <div key={d.id} className="rounded-2xl bg-muted/60 p-3">
                <RubricRow
                  dimension={d}
                  rubric={rubric}
                  messagePositions={messagePositions}
                  messageCount={
                    messagePositions?.size ?? conversation.messageCount
                  }
                />
              </div>
            ))}
          </div>
        </Card>
      )}
      {rules ? (
        <Card className="space-y-2 p-4 shadow-none">
          <h3 className="font-bold">Reglas locales · Sin IA</h3>
          <p className="text-sm">
            El puntaje refleja únicamente los datos cotejados con las fuentes
            del comercio.
          </p>
          <Readings
            items={[
              ["Versión de reglas", e.modelUsed],
              ["Latencia", e.latencyMs + " ms"],
            ]}
          />
        </Card>
      ) : (
        <Card className="space-y-2 p-4 shadow-none">
          <h3 className="font-bold">Señales del chat</h3>
          <Readings
            items={[
              [
                "Resolución",
                grounded && !grounded.resolution
                  ? "Sin señal"
                  : yesNo(conversation.resolved ?? e.resolution),
              ],
              [
                "Satisfacción estimada",
                e.satisfaction && (!grounded || grounded.satisfaction)
                  ? e.satisfaction + "/5"
                  : "Sin señal",
              ],
              [
                "Tono del agente",
                grounded && !grounded.tone ? "Sin señal" : tone[e.tone],
              ],
              [
                "Frustración",
                grounded && !grounded.frustration
                  ? "Sin señal"
                  : yesNo(e.frustration),
              ],
            ]}
          />
          <details className="group">
            <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 rounded-xl text-sm font-semibold [&::-webkit-details-marker]:hidden">
              Más señales y traza técnica
              <ChevronDown
                aria-hidden
                className="size-4 group-open:rotate-180"
              />
            </summary>
            <Readings
              items={[
                [
                  "Eficiencia",
                  e.efficiency ? e.efficiency + "/5" : "Sin señal",
                ],
                ["Escaló a humano", yesNo(e.escalated)],
                ["Fuera del alcance", yesNo(e.scopeViolation)],
                ["Modelo", e.modelUsed],
                ["Tokens", String(e.tokensInput + e.tokensOutput)],
                ["Costo", formatCurrency(e.costUsd)],
                ["Latencia", e.latencyMs + " ms"],
              ]}
            />
            {(e.phoenixTraceId || e.phoenixSpanId) && (
              <div className="mt-3 space-y-1 text-xs text-muted-foreground">
                {e.phoenixTraceId && (
                  <p>
                    trace_id <code>{e.phoenixTraceId}</code>
                  </p>
                )}
                {e.phoenixSpanId && (
                  <p>
                    span_id <code>{e.phoenixSpanId}</code>
                  </p>
                )}
              </div>
            )}
          </details>
        </Card>
      )}
    </div>
  );
}
