import * as React from "react";
import { useSearchParams } from "next/navigation";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { QueryError } from "@/components/shared/query-error";
import { ReviewBoard } from "./review-board";
import { ArrowLeft, ClipboardList, Plus } from "lucide-react";

import { ReportActions } from "./report-actions";
import { ReportView } from "./report-view";
import { ConversationWorkspace } from "@/components/shared/conversation-workspace";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { formatDateTime } from "@/lib/format";
import { useAudit } from "@/lib/queries";
import { PersonalAuditPanel } from "./personal-audit-panel";
import type { Audit, Report, Conversation } from "@/lib/projects/types";

export function AuditoriasTab({
  audits,
  chats,
  canEdit,
  projectId,
  onNewAudit,
}: {
  audits: Audit[];
  chats: Conversation[];
  canEdit?: boolean;
  projectId: string;
  onNewAudit: () => void;
}) {
  const params = useSearchParams();
  const view = params.get("view");
  const openTeam = view === "repartir";
  const showBoard = openTeam || view === "kanban";
  const viewing = audits.find((a) => a.id === params.get("audit"));
  function setViewing(next: Audit | null, kanban = false) {
    const url = new URL(window.location.href);
    url.searchParams.set("tab", "auditorias");
    if (next?.id !== viewing?.id) url.searchParams.delete("reviewer");
    if (next) url.searchParams.set("audit", next.id);
    else url.searchParams.delete("audit");
    if (kanban) url.searchParams.set("view", "kanban");
    else url.searchParams.delete("view");
    window.history.replaceState(null, "", url);
  }
  const [selection, setSelection] = React.useState<{
    auditId: string;
    conversationId: string;
    messageId?: string;
  } | null>(null);
  // Detalle real: GET /audits/{id} compone el report completo (conversaciones +
  // evaluations + verdicts por mensaje). La lista solo trae el resumen.
  const { data: auditDetail, error, refetch } = useAudit(viewing?.id ?? "");
  const provider = auditDetail?.provider ?? viewing?.provider;
  const rules = provider === "reglas-local";
  const viewingReport: Report = ((
    auditDetail as { report?: Report } | undefined
  )?.report ?? viewing?.report) as Report;

  // Vista dedicada: conversación (desde una fallida del reporte).
  const viewingConv =
    viewing && selection?.auditId === viewing.id && auditDetail && !error
      ? viewingReport?.conversations?.find(
          (c) => c.id === selection.conversationId,
        )
      : undefined;
  const origin = React.useRef<HTMLButtonElement | null>(null);
  React.useLayoutEffect(() => {
    if (!selection && origin.current) {
      origin.current.focus({ preventScroll: true });
      origin.current.scrollIntoView?.({ block: "nearest" });
      origin.current = null;
    }
  }, [selection]);

  // Ocultar sin desmontar conserva filtros, paginación y evidencia expandida.
  if (viewing) {
    return (
      <>
        {viewingConv && (
          <ConversationWorkspace
            key={`${viewing.id}:${viewingConv.id}`}
            conversation={viewingConv}
            initialMessageId={selection?.messageId}
            audit={viewing}
            onBack={() => setSelection(null)}
          />
        )}
        <div className="space-y-4" hidden={!!viewingConv}>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <Button
                variant="ghost"
                size="sm"
                className="-ml-2 mb-1 h-8 text-muted-foreground"
                onClick={() => setViewing(null)}
              >
                <ArrowLeft className="h-4 w-4" />
                Auditorías
              </Button>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-xl font-semibold tracking-tight [overflow-wrap:anywhere]">
                  {viewing.name}
                </h2>
                {viewing.status === "running" ? (
                  <span className="rounded-full bg-primary/15 px-2 py-0.5 text-xs font-medium text-brand-text">
                    En curso…
                  </span>
                ) : viewing.status === "failed" ? (
                  <span className="rounded-full bg-score-critical/15 px-2 py-0.5 text-xs font-medium text-critical-text">
                    Falló
                  </span>
                ) : viewing.status === "archived" ? (
                  <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">
                    Archivada
                  </span>
                ) : null}
              </div>
              <p className="text-sm text-muted-foreground">
                {viewing.conversationCount} conversaciones ·{" "}
                {formatDateTime(viewing.createdAt)}
                {rules && " · Reglas locales · Sin IA"}
                {viewing.status === "active" && (
                  <>
                    {" "}
                    · {viewing.evaluatedCount} de {viewing.conversationCount}{" "}
                    evaluadas
                  </>
                )}
              </p>
            </div>
            {auditDetail &&
              !error &&
              viewing.status !== "running" &&
              viewing.status !== "failed" && (
                <ReportActions
                  audit={{ ...viewing, provider, report: viewingReport }}
                />
              )}
          </div>
          {viewing.status === "failed" ? (
            <Card>
              <CardContent className="space-y-1 p-6">
                <p className="text-sm text-critical-text">
                  {viewing.errorMessage || "La auditoría no se completó."}
                </p>
                <p className="text-xs text-muted-foreground">
                  Revisá la causa antes de iniciar otra corrida.
                </p>
              </CardContent>
            </Card>
          ) : showBoard && viewing.status === "running" ? (
            <Card className="grid gap-3 p-5" role="status">
              <h3 className="font-bold">Preparando el Kanban</h3>
              <progress
                className="h-2 w-full accent-brand-text"
                aria-label="Conversaciones evaluadas"
                max={Math.max(1, viewing.conversationCount)}
                value={viewing.evaluatedCount ?? 0}
              />
              <p className="text-sm text-muted-foreground">
                {viewing.evaluatedCount ?? 0} de {viewing.conversationCount}{" "}
                evaluadas.{" "}
                {openTeam
                  ? "Al terminar vas a poder elegir revisores."
                  : "Al terminar vas a ver las tarjetas asignadas."}
              </p>
            </Card>
          ) : error ? (
            <QueryError error={error} retry={() => refetch()} />
          ) : viewingReport ? (
            <Tabs
              value={showBoard ? "kanban" : "report"}
              onValueChange={(value) => setViewing(viewing, value === "kanban")}
            >
              <TabsList aria-label="Vista de auditoría">
                <TabsTrigger value="report">Reporte</TabsTrigger>
                <TabsTrigger
                  value="kanban"
                  disabled={viewing.status === "running"}
                >
                  Kanban
                </TabsTrigger>
              </TabsList>
              {!auditDetail ? (
                <p role="status">Cargando reporte…</p>
              ) : (
                <>
                  <TabsContent
                    value="report"
                    onClickCapture={(event) => {
                      // Safari no enfoca automáticamente los botones pulsados.
                      if (event.target instanceof Element)
                        origin.current = event.target.closest("button");
                    }}
                  >
                    <ReportView
                      key={viewing.id}
                      provider={provider}
                      report={viewingReport}
                      onSelectConversation={(conversation, messageId) =>
                        setSelection({
                          auditId: viewing.id,
                          conversationId: conversation.id,
                          messageId,
                        })
                      }
                      auditId={viewing.id}
                    />
                  </TabsContent>
                  <TabsContent value="kanban">
                    <ReviewBoard
                      key={viewing.id}
                      initialReviewer={params.get("reviewer") ?? ""}
                      onReviewerChange={(id) => {
                        const url = new URL(window.location.href);
                        if (id) url.searchParams.set("reviewer", id);
                        else url.searchParams.delete("reviewer");
                        window.history.replaceState(null, "", url);
                      }}
                      openTeam={openTeam}
                      onTeamClosed={() => setViewing(viewing, true)}
                      auditId={viewing.id}
                      conversations={viewingReport.conversations}
                    />
                  </TabsContent>
                </>
              )}
            </Tabs>
          ) : (
            <p className="text-sm text-muted-foreground">Cargando reporte…</p>
          )}
        </div>
      </>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">Historial de auditorías</p>
        {canEdit && (
          <Button onClick={onNewAudit}>
            <Plus className="h-4 w-4" />
            Nueva auditoría
          </Button>
        )}
      </div>

      <PersonalAuditPanel projectId={projectId} chats={chats} />
      {/* Historial */}
      {audits.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-4 py-16 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-primary/15">
              <ClipboardList className="h-6 w-6 text-brand-text" />
            </div>
            <p className="text-sm text-muted-foreground">
              {canEdit
                ? "Elegí las conversaciones a evaluar."
                : "Todavía no hay auditorías."}
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {audits.map((a) => (
            <Card key={a.id} className="flex flex-col">
              <CardHeader>
                <CardTitle className="flex flex-wrap items-center gap-2 text-base">
                  {a.name}
                  {a.status === "running" ? (
                    <span className="rounded-full bg-primary/15 px-2 py-0.5 text-xs font-normal text-brand-text">
                      En curso…
                    </span>
                  ) : a.status === "failed" ? (
                    <span className="rounded-full bg-score-critical/15 px-2 py-0.5 text-xs font-normal text-critical-text">
                      Falló
                    </span>
                  ) : a.status === "archived" ? (
                    <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-normal text-muted-foreground">
                      Archivada
                    </span>
                  ) : null}
                </CardTitle>
                <CardDescription>
                  {a.conversationCount} conversaciones ·{" "}
                  {formatDateTime(a.createdAt)}
                </CardDescription>
              </CardHeader>
              <CardContent className="mt-auto space-y-3">
                {a.status === "running" ? (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-sm text-muted-foreground">
                      <span>Evaluadas</span>
                      <span className="tabular-nums">
                        {a.evaluatedCount}/{a.conversationCount}
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                      <div
                        className="h-full rounded-full bg-primary transition-all duration-500"
                        style={{
                          width: `${
                            a.conversationCount
                              ? Math.max(
                                  4,
                                  Math.round(
                                    (a.evaluatedCount / a.conversationCount) *
                                      100,
                                  ),
                                )
                              : 4
                          }%`,
                        }}
                      />
                    </div>
                  </div>
                ) : a.status === "failed" ? (
                  <p className="text-sm text-critical-text">
                    {/key|api|llm/i.test(a.errorMessage ?? "")
                      ? "Revisá la clave del proveedor en Perfil → Proveedores de IA."
                      : a.errorMessage || "La auditoría no se completó."}
                  </p>
                ) : (
                  <span className="text-sm text-muted-foreground">
                    {a.provider === "reglas-local"
                      ? `Reglas locales · Sin IA · ${a.evaluatedCount} de ${a.conversationCount} evaluadas`
                      : `${a.report.satisfaction?.satisfecho ?? 0} satisfechas · ${
                          a.report.total ?? a.conversationCount
                        } auditadas`}
                  </span>
                )}
                <div className="flex flex-wrap justify-end gap-2">
                  {a.status === "active" && (
                    <Button
                      variant="secondary"
                      onClick={() => setViewing(a, true)}
                    >
                      Kanban
                    </Button>
                  )}
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setViewing(a)}
                  >
                    {a.status === "failed"
                      ? "Ver error"
                      : a.status === "running"
                        ? "Ver avance"
                        : "Ver reporte"}
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
