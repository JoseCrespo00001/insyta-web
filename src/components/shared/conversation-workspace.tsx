import * as React from "react";
import {
  ArrowLeft,
  Bot,
  MessageCircle,
  Sparkles,
  ScanText,
  MessagesSquare,
  ArrowUpRight,
  ChevronDown,
  FileText,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Pin,
  PinOff,
  Trash2,
} from "lucide-react";

import { ConversationReport } from "@/components/shared/conversation-report";
import { Button } from "@/components/ui/button";
import { QueryError } from "@/components/shared/query-error";
import { Card } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ChatAvatar } from "./chat-preview";
import type { ChatNavigation } from "./chat-list";
import { conversationChannel, formatDate, formatIssueType } from "@/lib/format";
import { useConversation, type ConversationDetail } from "@/lib/queries";
import type { Audit, Conversation, MessageVerdict } from "@/lib/projects/types";
import { cn } from "@/lib/utils";

const PAGE_SIZE = 80;
const clock = new Intl.DateTimeFormat("es-AR", {
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});
function messageTime(timestamp: string) {
  if (!timestamp) return "—";
  const date = new Date(timestamp);
  return Number.isNaN(date.getTime()) ? "—" : clock.format(date);
}
type Message = ConversationDetail["messages"][number];
type Verdict = Pick<
  MessageVerdict,
  "label" | "note" | "issueType" | "severity"
>;

function MessageAnalysis({
  id,
  verdict,
  fallback,
}: {
  id: string;
  verdict?: Partial<Verdict>;
  fallback: string;
}) {
  const panel = React.useRef<HTMLDivElement>(null);
  React.useLayoutEffect(() => {
    // Al desplegar el último mensaje, desplazá solo la lista, sin mover la página.
    const node = panel.current;
    const list = node?.closest("ol");
    if (!node || !list) return;
    const bounds = list.getBoundingClientRect();
    const detail = node.getBoundingClientRect();
    const overflow = detail.bottom - bounds.bottom;
    if (overflow > 0) {
      // Reservá el alto mínimo del botón enfocado para poder volver a cerrarlo.
      const available = Math.max(0, detail.top - bounds.top - 44);
      list.scrollTop += Math.min(overflow, available);
    }
  }, []);

  const { issueType, severity, label, note } = verdict ?? {};
  // La API añade las referencias al final. Conservamos las citas dentro del texto.
  const citation = note?.match(/\[Fuente:\s*([^\]\n]+)\]\s*$/);
  const source = citation?.[1].trim();
  const explanation = source ? note?.slice(0, citation?.index).trimEnd() : note;
  const empty = !issueType && !severity && !explanation && !source;
  return (
    <div
      ref={panel}
      id={id}
      role="group"
      aria-label="Análisis del mensaje"
      className="px-2 pb-2"
    >
      <div className="space-y-2 rounded-2xl bg-secondary px-3 py-3 text-secondary-foreground">
        {(issueType || severity) && (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <strong className="flex min-w-0 items-center gap-1.5 text-[15px] leading-5">
              <ScanText aria-hidden className="size-4 shrink-0" />
              {issueType ? formatIssueType(issueType) : "Análisis del mensaje"}
            </strong>
            {severity && (
              <span className="rounded-full bg-white/65 px-2 py-1 text-xs font-bold">
                Severidad {severity === "critica" ? "crítica" : severity}
              </span>
            )}
          </div>
        )}
        {explanation && (
          <p className="whitespace-pre-wrap text-sm leading-relaxed">
            {explanation}
          </p>
        )}
        {empty && <p>{label ? "Sin observaciones adicionales." : fallback}</p>}
        {source && (
          <p className="flex items-start gap-1.5 border-t border-current/15 pt-2 text-xs">
            <FileText aria-hidden className="size-4 shrink-0" />
            <span className="font-semibold">Fuente</span>
            <span className="min-w-0">{source}</span>
          </p>
        )}
      </div>
    </div>
  );
}

function Transcript({
  messages,
  auditVerdicts,
  contact,
  initialMessageId,
}: {
  initialMessageId?: string;
  messages: Message[];
  auditVerdicts?: MessageVerdict[];
  contact: Conversation;
}) {
  const target = initialMessageId
    ? messages.findIndex((m) => m.public_id === initialMessageId)
    : -1;
  const [page, setPage] = React.useState(
    () => Math.floor(Math.max(0, target) / PAGE_SIZE) + 1,
  );
  const [selected, setSelected] = React.useState<string | null>(
    initialMessageId ?? null,
  );
  const anchor = React.useRef<HTMLButtonElement>(null);
  React.useEffect(() => {
    if (!initialMessageId) return;
    const frame = requestAnimationFrame(() => {
      anchor.current?.focus({ preventScroll: true });
      anchor.current?.scrollIntoView?.({ block: "center" });
    });
    return () => cancelAnimationFrame(frame);
  }, [initialMessageId]);
  const listId = React.useId();
  const pages = Math.ceil(messages.length / PAGE_SIZE);
  const current = Math.min(page, pages);
  const start = (current - 1) * PAGE_SIZE;
  // Un mapa vacío indica que esta corrida no tiene veredictos. Solo la vista
  // general (sin mapa) puede mostrar los últimos resultados del chat.
  const verdicts = React.useMemo(() => {
    if (!auditVerdicts) return null;
    const byId = new Map<string, Verdict>();
    for (const v of auditVerdicts) {
      if (v.messageId) byId.set(v.messageId, v);
    }
    return byId;
  }, [auditVerdicts]);

  if (!messages.length)
    return <Card className="p-5">Sin mensajes disponibles.</Card>;

  function goTo(next: number) {
    setPage(next);
    setSelected(null);
  }

  return (
    <Card className="flex min-h-0 min-w-0 flex-col gap-2 border-transparent p-3 shadow-none sm:p-4">
      <div className="flex flex-wrap items-center justify-between gap-2 px-1">
        <h3 className="font-semibold">Mensajes</h3>
        {initialMessageId && target < 0 && (
          <p role="status">El mensaje de respaldo ya no está disponible.</p>
        )}
        <span
          role="status"
          className="text-sm tabular-nums text-muted-foreground"
        >
          {start + 1}–{Math.min(start + PAGE_SIZE, messages.length)} de{" "}
          {messages.length}
        </span>
      </div>
      {pages > 1 && (
        <nav
          aria-label="Páginas de mensajes"
          className="flex flex-wrap items-center justify-center gap-1"
        >
          {[
            { Icon: ChevronsLeft, label: "Primera página", target: 1 },
            {
              Icon: ChevronLeft,
              label: "Página anterior",
              target: current - 1,
            },
            {
              Icon: ChevronRight,
              label: "Página siguiente",
              target: current + 1,
            },
            { Icon: ChevronsRight, label: "Última página", target: pages },
          ].map(({ Icon, label, target }) => (
            <Button
              key={label}
              type="button"
              variant="outline"
              size="icon"
              title={label}
              aria-label={label}
              aria-controls={listId}
              disabled={target === current || target < 1 || target > pages}
              onClick={() => goTo(target)}
            >
              <Icon aria-hidden />
            </Button>
          ))}
          <span className="text-sm tabular-nums">
            Página {current} de {pages}
          </span>
        </nav>
      )}
      <ol
        id={listId}
        key={current}
        start={start + 1}
        aria-label="Mensajes"
        className="relative max-h-[65vh] min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain p-1.5 lg:max-h-none"
      >
        {messages.slice(start, start + PAGE_SIZE).map((m, index) => {
          const bot = m.role === "assistant" || m.role === "bot";
          const system = m.role === "system";
          const active = m.public_id === selected;
          const verdict = verdicts
            ? verdicts.get(m.public_id)
            : {
                label: m.label,
                issueType: m.issue_type,
                severity: m.severity,
                note: m.note,
              };
          const label = verdict?.label;
          const analysisId = `${listId}-analysis-${start + index}`;
          const result =
            label === "error"
              ? "Error"
              : label === "warning"
                ? "Advertencia"
                : label === "ok"
                  ? "OK"
                  : null;
          const day = formatDate(m.timestamp);
          const newDay =
            !index || day !== formatDate(messages[start + index - 1].timestamp);
          return (
            <li key={m.public_id} className="text-sm [overflow-wrap:anywhere]">
              {newDay && day !== "—" && (
                <div className="mb-4 flex items-center gap-3 text-xs font-semibold text-muted-foreground before:h-px before:flex-1 before:bg-border after:h-px after:flex-1 after:bg-border">
                  {day}
                </div>
              )}
              <div
                className={cn(
                  "flex items-start gap-2",
                  bot && "flex-row-reverse",
                  system && "justify-center",
                )}
              >
                {bot ? (
                  <span
                    aria-hidden
                    className="mt-5 grid size-8 shrink-0 place-items-center rounded-full bg-secondary text-secondary-foreground"
                  >
                    <Bot className="size-5" />
                  </span>
                ) : (
                  !system && (
                    <ChatAvatar
                      name={contact.contactName}
                      id={contact.id}
                      className="mt-5 size-8 text-xs"
                    />
                  )
                )}
                <div className="min-w-0 max-w-[82%]">
                  <div
                    className={cn(
                      "mb-1 flex items-baseline gap-2 text-xs",
                      bot && "justify-end",
                    )}
                  >
                    <strong className="truncate">
                      {system
                        ? "Sistema"
                        : bot
                          ? "Agente"
                          : contact.contactName}
                    </strong>
                    <span className="shrink-0 text-muted-foreground">
                      {messageTime(m.timestamp)} · #{start + index + 1}
                    </span>
                  </div>
                  <div
                    className={cn(
                      "rounded-[20px]",
                      system
                        ? "border border-dashed"
                        : bot
                          ? "rounded-tr-sm bg-brand-ink text-[var(--paper)] dark:bg-[var(--paper)] dark:text-brand-ink"
                          : "rounded-tl-sm bg-muted dark:bg-[color-mix(in_srgb,var(--lilac)_12%,hsl(var(--card)))]",
                    )}
                  >
                    <button
                      type="button"
                      className="block w-full rounded-2xl px-4 py-3 text-left text-[15px] font-medium leading-relaxed hover:underline-offset-4"
                      ref={
                        m.public_id === initialMessageId ? anchor : undefined
                      }
                      aria-expanded={active}
                      aria-controls={active ? analysisId : undefined}
                      onClick={() => setSelected(active ? null : m.public_id)}
                    >
                      <span className="whitespace-pre-wrap">{m.content}</span>
                      {result && (
                        <span
                          className={cn(
                            "mt-2 flex w-fit items-center gap-1 rounded-full px-2 py-1 text-xs font-bold text-brand-ink",
                            label === "error"
                              ? "bg-score-critical"
                              : label === "warning"
                                ? "bg-score-risk"
                                : "bg-score-good",
                          )}
                        >
                          {result}
                          <ChevronDown
                            aria-hidden
                            className={cn("size-3.5", active && "rotate-180")}
                          />
                        </span>
                      )}
                      <span className="sr-only">
                        {" "}
                        · {active ? "Ocultar" : "Ver"} análisis del mensaje
                      </span>
                    </button>
                    {active && (
                      <MessageAnalysis
                        id={analysisId}
                        verdict={verdict}
                        fallback={
                          m.public_id === initialMessageId
                            ? "Mensaje de respaldo de esta auditoría."
                            : bot
                              ? "Sin veredicto para este mensaje."
                              : "Mensaje de contexto sin veredicto."
                        }
                      />
                    )}
                  </div>
                </div>
              </div>
            </li>
          );
        })}
      </ol>
    </Card>
  );
}

export function ConversationWorkspace({
  conversation,
  initialMessageId,
  audit,
  backLabel,
  onBack,
  onTogglePin,
  onDelete,
  onAudit,
  navigation,
  actions,
  channelHint,
}: {
  conversation: Conversation;
  initialMessageId?: string;
  audit?: Pick<Audit, "id" | "name" | "provider">;
  backLabel?: string;
  onBack: () => void;
  onTogglePin?: (id: string) => void;
  onDelete?: (id: string) => void;
  onAudit?: () => void;
  navigation?: ChatNavigation;
  actions?: React.ReactNode;
  channelHint?: string;
}) {
  const [confirmDelete, setConfirmDelete] = React.useState(false);
  const { data: detail, error, refetch } = useConversation(conversation.id);
  const evaluation = audit ? conversation.evaluation : detail?.evaluation;
  const counts = React.useMemo(() => {
    let user = 0,
      bot = 0,
      system = 0;
    for (const message of detail?.messages ?? []) {
      if (message.role === "system") system++;
      else if (message.role === "assistant" || message.role === "bot") bot++;
      else user++;
    }
    return { user, bot, system };
  }, [detail?.messages]);

  const [reportId, setReportId] = React.useState<string | null>(null);
  const showReport = reportId === conversation.id;
  const transcriptId = `${audit?.id ?? "global"}:${conversation.id}`;
  const [jump, setJump] = React.useState<{
    transcript: string;
    id: string;
    request: number;
  }>();
  const activeJump = jump?.transcript === transcriptId ? jump : undefined;
  const messagePositions = React.useMemo(() => {
    if (!showReport || !detail) return undefined;
    return new Map(
      detail.messages.map((message, index) => [message.public_id, index + 1]),
    );
  }, [showReport, detail]);
  const evaluated =
    !!evaluation && (!!evaluation.evaluatedAt || conversation.score != null);
  const heading = React.useRef<HTMLHeadingElement>(null);
  React.useEffect(() => {
    heading.current?.focus({ preventScroll: true });
    if (window.scrollY) heading.current?.scrollIntoView?.({ block: "center" });
  }, []);
  const count = detail?.messages.length ?? conversation.messageCount;
  const platform = (detail?.platform || conversation.platform)?.toLowerCase();
  const channel =
    channelHint && channelHint !== "CSV"
      ? channelHint
      : platform === "wati"
        ? "WATI"
        : platform === "respondio"
          ? "Respond.io"
          : platform
            ? conversationChannel(platform)
            : detail
              ? channelHint
              : undefined;
  const date = formatDate(conversation.startedAt ?? detail?.started_at);
  const back = backLabel ?? (audit ? "Volver al reporte" : "Volver");
  return (
    <div
      className={cn(
        "flex min-h-0 min-w-0 flex-col gap-3 [overflow-wrap:anywhere]",
        !navigation && "lg:h-[max(28rem,calc(100dvh-10rem))]",
      )}
    >
      <header className="flex shrink-0 flex-wrap items-center gap-2 rounded-card bg-card p-3 sm:gap-3 sm:p-4">
        <Button
          variant="outline"
          size="icon"
          aria-label={back}
          title={back}
          onClick={onBack}
        >
          <ArrowLeft aria-hidden />
        </Button>
        <ChatAvatar
          id={conversation.id}
          name={conversation.contactName}
          className="size-12 text-lg sm:size-14"
        />
        <div className="min-w-0 flex-1 basis-32">
          <h2
            ref={heading}
            tabIndex={-1}
            aria-live="polite"
            title={conversation.contactName}
            className="truncate text-xl font-extrabold tracking-tight outline-none sm:text-2xl"
          >
            {conversation.contactName}
          </h2>
          <p className="text-sm font-medium text-muted-foreground">
            {channel && `${channel} · `}
            {count} {count === 1 ? "mensaje" : "mensajes"}
            {date !== "—" && <span className="inline-block"> · {date}</span>}
          </p>
          {audit && (
            <p className="truncate text-sm font-medium">
              Auditoría · {audit.name}
            </p>
          )}
        </div>
        <div className="ml-auto flex flex-wrap items-center gap-1">
          {onTogglePin && (
            <Button
              variant={conversation.pinned ? "secondary" : "outline"}
              size="icon"
              aria-label={conversation.pinned ? "Desfijar" : "Fijar"}
              title={
                conversation.pinned ? "Desfijar" : "Fijar en este navegador"
              }
              aria-pressed={conversation.pinned}
              onClick={() => onTogglePin(conversation.id)}
            >
              {conversation.pinned ? <PinOff /> : <Pin />}
            </Button>
          )}
          {actions}
          {navigation && (
            <>
              <Button
                variant="outline"
                size="icon"
                aria-label="Conversación anterior"
                disabled={!navigation.previous}
                onClick={navigation.previous}
              >
                <ChevronLeft />
              </Button>
              <Button
                variant="outline"
                size="icon"
                aria-label="Conversación siguiente"
                disabled={!navigation.next}
                onClick={navigation.next}
              >
                <ChevronRight />
              </Button>
            </>
          )}
          {onDelete && (
            <Button
              variant="ghost"
              size="icon"
              aria-label="Eliminar conversación"
              title="Eliminar conversación"
              className="text-critical-text"
              onClick={() => setConfirmDelete(true)}
            >
              <Trash2 />
            </Button>
          )}
        </div>
      </header>
      {error ? (
        <QueryError error={error} retry={() => refetch()} />
      ) : !detail ? (
        <p role="status">Cargando conversación…</p>
      ) : (
        <>
          <div className="flex shrink-0 flex-wrap items-center gap-1 p-1">
            <Button
              variant={showReport ? "ghost" : "secondary"}
              aria-pressed={!showReport}
              onClick={() => setReportId(null)}
            >
              <MessageCircle />
              Conversación
            </Button>
            <Button
              variant={showReport ? "secondary" : "ghost"}
              aria-pressed={showReport}
              onClick={() => setReportId(conversation.id)}
            >
              <ScanText />
              Evaluación
            </Button>
            {onAudit && (
              <Button className="ml-auto" onClick={onAudit}>
                <Sparkles />
                Auditar
              </Button>
            )}
          </div>
          <div
            className={cn(
              "grid min-h-0 flex-1 gap-3 lg:grid-rows-[minmax(0,1fr)]",
              !showReport &&
                "lg:grid-cols-[minmax(0,1fr)_clamp(13rem,19vw,18rem)]",
            )}
          >
            <div
              className={cn(
                "min-h-0 min-w-0 flex-col [&>*]:flex-1",
                showReport ? "hidden" : "flex",
              )}
            >
              <Transcript
                key={`${transcriptId}:${activeJump?.request ?? 0}`}
                contact={conversation}
                initialMessageId={activeJump?.id ?? initialMessageId}
                messages={detail.messages}
                auditVerdicts={
                  audit ? (conversation.messageEvaluations ?? []) : undefined
                }
              />
            </div>
            <section
              aria-label="Evaluación de la conversación"
              key={conversation.id + String(showReport)}
              className="min-h-0 min-w-0 space-y-3 lg:overflow-y-auto lg:overscroll-contain"
            >
              {showReport && evaluated ? (
                <ConversationReport
                  provider={audit?.provider}
                  conversation={{ ...conversation, evaluation }}
                  messagePositions={messagePositions}
                  onMessage={(id) => {
                    setJump((previous) => ({
                      transcript: transcriptId,
                      id,
                      request: (previous?.request ?? 0) + 1,
                    }));
                    setReportId(null);
                  }}
                />
              ) : (
                <>
                  <div className="space-y-4 rounded-card bg-secondary p-5 text-secondary-foreground">
                    <div className="flex items-center gap-2 text-sm font-bold">
                      <Sparkles className="size-4" aria-hidden />
                      Evaluación del chat
                    </div>
                    {evaluated ? (
                      <>
                        {conversation.score != null && (
                          <div
                            className="mx-auto grid size-28 place-items-center rounded-full"
                            style={{
                              background: `conic-gradient(currentColor ${conversation.score}%,rgb(24 33 27 / .14) 0)`,
                            }}
                          >
                            <div className="grid size-[100px] place-content-center rounded-full bg-secondary text-center">
                              <strong className="text-4xl">
                                {conversation.score}
                              </strong>
                              <span className="text-xs font-bold">de 100</span>
                            </div>
                          </div>
                        )}
                        <h3 className="text-xl font-extrabold leading-tight">
                          {evaluation.topic || "Evaluación disponible"}
                        </h3>
                        {evaluation.summary && (
                          <p className="line-clamp-4 text-sm font-medium">
                            {evaluation.summary}
                          </p>
                        )}
                        <button
                          className="flex w-full items-center justify-between rounded-full bg-white/60 px-4 text-sm font-bold hover:bg-white"
                          onClick={() => setReportId(conversation.id)}
                        >
                          Ver evaluación
                          <ArrowUpRight className="size-4" />
                        </button>
                      </>
                    ) : (
                      <>
                        <h3 className="text-2xl font-extrabold leading-tight tracking-tight">
                          Evaluación pendiente
                        </h3>
                        <p className="text-sm font-medium">
                          {audit
                            ? "Esta auditoría todavía no tiene una evaluación de la conversación."
                            : onAudit
                              ? "Elegí Auditar para configurar la evaluación de este chat."
                              : "Corré una auditoría desde el proyecto para obtener un resultado."}
                        </p>
                      </>
                    )}
                  </div>
                  <div className="rounded-card bg-card p-5">
                    <h3 className="flex items-center gap-2 text-sm font-bold">
                      <MessagesSquare className="size-4" aria-hidden />
                      Participación
                    </h3>
                    <div
                      className="mt-4 flex h-2 overflow-hidden rounded-full bg-muted"
                      aria-hidden
                    >
                      <span
                        className="bg-secondary"
                        style={{ flex: counts.user }}
                      />
                      <span
                        className="bg-primary"
                        style={{ flex: counts.bot }}
                      />
                      {counts.system > 0 && (
                        <span style={{ flex: counts.system }} />
                      )}
                    </div>
                    <dl className="mt-4 space-y-2 text-sm font-semibold tabular-nums">
                      <div className="flex justify-between">
                        <dt className="flex items-center gap-2">
                          <span className="size-2.5 rounded-full bg-secondary" />
                          Contacto
                        </dt>
                        <dd>{counts.user}</dd>
                      </div>
                      <div className="flex justify-between">
                        <dt className="flex items-center gap-2">
                          <span className="size-2.5 rounded-full bg-primary" />
                          Agente
                        </dt>
                        <dd>{counts.bot}</dd>
                      </div>
                      {counts.system > 0 && (
                        <div className="flex justify-between">
                          <dt>Sistema</dt>
                          <dd>{counts.system}</dd>
                        </div>
                      )}
                    </dl>
                  </div>
                  {conversation.reason && (
                    <div className="rounded-card bg-primary p-5 text-primary-foreground">
                      <h3 className="font-bold">Hallazgo</h3>
                      <p className="mt-2 text-sm">{conversation.reason}</p>
                    </div>
                  )}
                </>
              )}
            </section>
          </div>
        </>
      )}
      <Dialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Eliminar conversación</DialogTitle>
            <DialogDescription>
              Se va a eliminar la conversación de{" "}
              <span className="font-medium">{conversation.contactName}</span> (#
              {conversation.externalId}). Esta acción no se puede deshacer.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmDelete(false)}>
              Cancelar
            </Button>
            <Button
              variant="destructive"
              onClick={() => {
                onDelete?.(conversation.id);
                setConfirmDelete(false);
                onBack();
              }}
            >
              <Trash2 className="h-4 w-4" />
              Eliminar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
