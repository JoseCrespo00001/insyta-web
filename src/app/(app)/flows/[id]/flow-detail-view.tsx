"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { improvementsHref } from "../../improvements/links";
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  Copy,
  GitBranch,
  History,
  Lightbulb,
  Loader2,
  Pencil,
  Play,
  Sparkles,
  Trash2,
  Users,
  Wand2,
  Wrench,
  X,
} from "lucide-react";
import { toast } from "sonner";

import { FlujoGraph } from "@/app/(app)/projects/[id]/sections/flujo-graph";
import { FlowVersionHistory } from "./flow-version-history";
import { QueryError } from "@/components/shared/query-error";
import { SuggestionExtras } from "@/components/shared/suggestion-extras";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ApiError } from "@/lib/api";
import { formatBytes, formatDate } from "@/lib/format";
import {
  analyzeFlow,
  type FlowSuggestion,
  type FlowSuggestionKind,
} from "@/lib/projects/flow-analysis";
import {
  type ImprovementDto,
  useAuditFlow,
  useDeleteFlow,
  useFlow,
  useFlowImprovements,
  useUpdateFlow,
  useUpdateImprovement,
} from "@/lib/queries";
import { cn } from "@/lib/utils";

const KIND_ICON: Record<FlowSuggestionKind, typeof Sparkles> = {
  agent: Users,
  condition: GitBranch,
  structure: AlertTriangle,
  io: AlertTriangle,
};

function SuggestionCard({ s }: { s: FlowSuggestion }) {
  const Icon = KIND_ICON[s.kind] ?? Lightbulb;
  const warn = s.severity === "warning";
  return (
    <div
      className={cn(
        "flex gap-3 rounded-lg border p-3",
        warn && "border-score-risk/30 bg-score-risk/5",
      )}
    >
      <div
        className={cn(
          "flex h-8 w-8 shrink-0 items-center justify-center rounded-full",
          warn
            ? "bg-score-risk/15 text-score-risk"
            : "bg-primary/15 text-primary",
        )}
      >
        <Icon className="h-4 w-4" />
      </div>
      <div className="min-w-0">
        <p className="text-sm font-medium">{s.title}</p>
        <p className="mt-0.5 text-sm text-muted-foreground">{s.detail}</p>
      </div>
    </div>
  );
}

const LLM_TYPE_ICON: Record<string, typeof Sparkles> = {
  add_tool: Wrench,
  multi_agent: Users,
  split_prompt: Lightbulb,
  add_condition: GitBranch,
  add_memory: Sparkles,
  add_fallback: AlertTriangle,
  rag: Sparkles,
  structure: AlertTriangle,
};

function LlmSuggestion({
  s,
  flowJson,
}: {
  s: {
    type: string;
    title: string;
    detail: string;
    target: string;
    severity: string;
    impact: string;
    node_json?: string | null;
    prompt?: string | null;
  };
  flowJson?: string | null;
}) {
  const Icon = LLM_TYPE_ICON[s.type] ?? Sparkles;
  const crit = s.severity === "critical";
  const warn = s.severity === "warning";
  return (
    <div
      className={cn(
        "flex gap-3 rounded-lg border p-3",
        crit && "border-score-critical/30 bg-score-critical/5",
        warn && "border-score-risk/30 bg-score-risk/5",
      )}
    >
      <div
        className={cn(
          "flex h-8 w-8 shrink-0 items-center justify-center rounded-full",
          crit
            ? "bg-score-critical/15 text-score-critical"
            : warn
              ? "bg-score-risk/15 text-score-risk"
              : "bg-primary/15 text-primary",
        )}
      >
        <Icon className="h-4 w-4" />
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2">
          <p className="text-sm font-medium">{s.title}</p>
          {s.impact ? (
            <span className="shrink-0 rounded-full bg-primary/15 px-2 py-0.5 text-xs font-medium text-primary">
              {s.impact}
            </span>
          ) : null}
        </div>
        <p className="mt-0.5 text-sm text-muted-foreground">{s.detail}</p>
        {s.target && s.target !== "flujo" ? (
          <p className="mt-1 text-xs text-muted-foreground">
            En: <span className="font-medium">{s.target}</span>
          </p>
        ) : null}
        <SuggestionExtras
          nodeJson={s.node_json}
          prompt={s.prompt}
          flowJson={flowJson}
        />
      </div>
    </div>
  );
}

export function FlowDetailView({ flowId }: { flowId: string }) {
  const router = useRouter();
  const params = useSearchParams();
  const fromImprovements = params.get("from") === "improvements";
  const project = params.get("project") ?? "";
  const fromProject =
    params.get("from") === "project" &&
    params.getAll("project").length === 1 &&
    /^[\w-]+$/.test(project);
  const returnHref = fromProject
    ? `/projects/${project}?tab=flujos`
    : fromImprovements
      ? improvementsHref(project, params.get("q") ?? "")
      : improvementsHref();
  const { data: flujo, isLoading, error, refetch } = useFlow(flowId);
  const updateFlow = useUpdateFlow();
  const deleteFlow = useDeleteFlow();
  const proposals = useFlowImprovements(flowId);
  const improvements = proposals.data ?? [];
  const updateImprovement = useUpdateImprovement();
  const flowAudit = useAuditFlow(flowId);
  const [applyingId, setApplyingId] = React.useState<string | null>(null);

  // El PUT crea una versión por solicitud. Un reintento del PATCH nunca debe repetirlo.
  const [saved, setSaved] = React.useState<
    Record<string, "pending" | "applied">
  >({});

  async function markApplied(id: string) {
    setApplyingId(id);
    try {
      await updateImprovement.mutateAsync({ id, status: "applied" });
      setSaved((prev) => ({ ...prev, [id]: "applied" }));
      toast.success("Mejora aplicada — nueva versión guardada");
    } catch {
      setSaved((prev) => ({ ...prev, [id]: "pending" }));
    } finally {
      setApplyingId(null);
    }
  }

  async function applyImprovement(imp: ImprovementDto, mergedFlowJson: string) {
    if (applyingId || saved[imp.id]) return;
    let parsed: unknown;
    try {
      parsed = JSON.parse(mergedFlowJson);
    } catch {
      toast.error("No se pudo aplicar: el JSON resultante no es válido");
      return;
    }
    setApplyingId(imp.id);
    try {
      await updateFlow.mutateAsync({
        id: flowId,
        flowJson: parsed,
        versionLabel: `Mejora: ${imp.title}`,
        versionSource: "improvement",
      });
    } catch {
      toast.error(
        "No se pudo confirmar el guardado. Revisá el historial antes de reintentar.",
      );
      setApplyingId(null);
      return;
    }
    await markApplied(imp.id);
  }

  const [draft, setDraft] = React.useState("");
  React.useEffect(() => {
    if (flujo?.json) setDraft(flujo.json);
  }, [flujo?.json]);

  // Validez del JSON en vivo (para el editor): null = válido, string = error.
  const jsonError = React.useMemo<string | null>(() => {
    if (!draft.trim()) return "Vacío";
    try {
      JSON.parse(draft);
      return null;
    } catch (e) {
      return e instanceof Error ? e.message : "JSON inválido";
    }
  }, [draft]);
  const jsonValid = jsonError === null;
  const jsonDirty = flujo ? draft !== flujo.json : false;
  const jsonLines = draft ? draft.split("\n").length : 0;
  const [jsonCopied, setJsonCopied] = React.useState(false);

  function formatJson() {
    try {
      setDraft(JSON.stringify(JSON.parse(draft), null, 2));
      toast.success("JSON formateado");
    } catch {
      toast.error("No se puede formatear: el JSON no es válido");
    }
  }

  function copyJson() {
    void navigator.clipboard.writeText(draft);
    setJsonCopied(true);
    window.setTimeout(() => setJsonCopied(false), 1500);
  }

  const analysis = React.useMemo(
    () => analyzeFlow(flujo?.json ?? ""),
    [flujo?.json],
  );

  function runFlowAudit(mode: "standard" | "deep") {
    flowAudit.mutate(mode, {
      onError: (e) => {
        // 402: la org no tiene API key de LLM cargada. Mostramos el mensaje
        // del backend y un CTA directo a la sección de API keys del perfil.
        if (e instanceof ApiError && e.status === 402) {
          toast.error(e.message, {
            duration: 10_000,
            action: {
              label: "Ir a Configuración",
              onClick: () => router.push("/perfil?section=extensiones"),
            },
          });
          return;
        }
        toast.error(
          e instanceof Error ? e.message : "No se pudo auditar el flujo",
        );
      },
    });
  }

  function saveJson() {
    let parsed: unknown;
    try {
      parsed = JSON.parse(draft);
    } catch {
      toast.error("El JSON no es válido");
      return;
    }
    updateFlow.mutate(
      {
        id: flowId,
        flowJson: parsed,
        versionLabel: "Cambio manual en el JSON",
        versionSource: "manual",
      },
      {
        onSuccess: () => toast.success("Flujo actualizado — versión guardada"),
        onError: (err) =>
          toast.error(`No se pudo guardar: ${(err as Error).message}`),
      },
    );
  }

  const [editingName, setEditingName] = React.useState(false);
  const [nameDraft, setNameDraft] = React.useState("");

  function startRename() {
    setNameDraft(flujo?.name ?? "");
    setEditingName(true);
  }
  function saveRename() {
    const name = nameDraft.trim();
    if (!name) {
      toast.error("El nombre no puede estar vacío");
      return;
    }
    updateFlow.mutate(
      { id: flowId, name },
      {
        onSuccess: () => {
          toast.success("Nombre actualizado");
          setEditingName(false);
        },
        onError: (err) =>
          toast.error(`No se pudo renombrar: ${(err as Error).message}`),
      },
    );
  }

  function handleDelete() {
    if (!flujo) return;
    if (!window.confirm(`¿Eliminar el flujo "${flujo.name}"?`)) return;
    const toastId = toast.loading(`Eliminando flujo "${flujo.name}"…`);
    deleteFlow.mutate(flowId, {
      onSuccess: () => {
        toast.success(`Flujo "${flujo.name}" eliminado`, { id: toastId });
        router.replace(returnHref);
      },
      onError: (err) =>
        toast.error(`No se pudo eliminar: ${(err as Error).message}`, {
          id: toastId,
        }),
    });
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 max-w-full">
          <Button variant="outline" size="sm" className="mb-2" asChild>
            <Link replace href={returnHref}>
              <ArrowLeft aria-hidden />{" "}
              {fromProject ? "Volver a Flujos" : "Volver a Mejoras"}
            </Link>
          </Button>
          {editingName ? (
            <div className="flex items-center gap-2">
              <Input
                autoFocus
                value={nameDraft}
                onChange={(e) => setNameDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") saveRename();
                  if (e.key === "Escape") setEditingName(false);
                }}
                className="h-11 w-72 min-w-0 text-lg font-semibold"
              />
              <Button
                size="icon"
                className="h-8 w-8"
                disabled={updateFlow.isPending}
                onClick={saveRename}
                aria-label="Guardar nombre"
              >
                <Check className="h-4 w-4" />
              </Button>
              <Button
                size="icon"
                variant="ghost"
                className="h-8 w-8"
                onClick={() => setEditingName(false)}
                aria-label="Cancelar"
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <h1 className="text-2xl font-semibold tracking-tight [overflow-wrap:anywhere]">
                {flujo?.name ?? "Flujo"}
              </h1>
              {flujo ? (
                <Button
                  size="icon"
                  variant="ghost"
                  className="h-7 w-7 text-muted-foreground"
                  onClick={startRename}
                  aria-label="Renombrar flujo"
                >
                  <Pencil className="h-4 w-4" />
                </Button>
              ) : null}
            </div>
          )}
          {flujo ? (
            <p className="text-sm text-muted-foreground">
              v{flujo.version} · {flujo.agentCount} agentes ·{" "}
              {formatBytes(flujo.sizeBytes)} · {formatDate(flujo.createdAt)}
            </p>
          ) : null}
        </div>
        {flujo ? (
          <Button
            variant="outline"
            size="sm"
            className="text-destructive hover:text-destructive"
            onClick={handleDelete}
          >
            <Trash2 className="h-4 w-4" />
            Eliminar
          </Button>
        ) : null}
      </div>

      {error instanceof ApiError && error.status === 404 ? (
        <Card
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 p-5"
        >
          <p>No encontramos este flujo.</p>
        </Card>
      ) : error || (!isLoading && !flujo) ? (
        <QueryError error={error} retry={() => refetch()} />
      ) : isLoading || !flujo ? (
        <div
          role="status"
          className="flex h-[60vh] items-center justify-center rounded-md border text-sm text-muted-foreground"
        >
          Cargando flujo…
        </div>
      ) : (
        <div className="grid gap-5 lg:grid-cols-2">
          {/* Izquierda: grafo + JSON (toggle dentro de la card) */}
          <Card>
            <CardContent className="p-3">
              <Tabs defaultValue="grafo" className="space-y-3">
                <TabsList>
                  <TabsTrigger value="grafo">Grafo</TabsTrigger>
                  <TabsTrigger value="json">JSON</TabsTrigger>
                  <TabsTrigger value="historial" className="gap-1.5">
                    <History className="h-3.5 w-3.5" />
                    Historial
                  </TabsTrigger>
                </TabsList>
                <TabsContent value="grafo">
                  <FlujoGraph flujo={flujo} />
                </TabsContent>
                <TabsContent value="json" className="space-y-2">
                  {/* Barra de herramientas del editor */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs">
                      {jsonValid ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-score-good/15 px-2 py-0.5 font-medium text-score-good">
                          <Check className="h-3.5 w-3.5" />
                          JSON válido
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-score-critical/15 px-2 py-0.5 font-medium text-score-critical">
                          <AlertTriangle className="h-3.5 w-3.5" />
                          JSON inválido
                        </span>
                      )}
                      <span className="text-muted-foreground">
                        {jsonLines} líneas · {formatBytes(draft.length)}
                        {jsonDirty ? " · sin guardar" : ""}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        className="h-7 gap-1.5 text-xs"
                        onClick={copyJson}
                      >
                        {jsonCopied ? (
                          <Check className="h-3.5 w-3.5 text-score-good" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                        {jsonCopied ? "Copiado" : "Copiar"}
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        className="h-7 gap-1.5 text-xs"
                        onClick={formatJson}
                        disabled={!jsonValid}
                      >
                        <Wand2 className="h-3.5 w-3.5" />
                        Formatear
                      </Button>
                    </div>
                  </div>
                  <textarea
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    spellCheck={false}
                    className={cn(
                      "min-h-[72vh] w-full resize-y rounded-md border bg-muted p-4 font-mono text-xs leading-relaxed focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring",
                      !jsonValid && "border-score-critical/50",
                    )}
                  />
                  {!jsonValid && draft.trim() ? (
                    <p className="text-xs text-score-critical">{jsonError}</p>
                  ) : null}
                  <div className="flex justify-end gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setDraft(flujo.json ?? "")}
                      disabled={!jsonDirty}
                    >
                      Revertir
                    </Button>
                    <Button
                      size="sm"
                      onClick={saveJson}
                      disabled={
                        updateFlow.isPending || !jsonDirty || !jsonValid
                      }
                    >
                      {updateFlow.isPending ? "Guardando…" : "Guardar JSON"}
                    </Button>
                  </div>
                </TabsContent>
                <TabsContent value="historial">
                  <FlowVersionHistory flowId={flowId} embedded />
                </TabsContent>
              </Tabs>
            </CardContent>
          </Card>

          {/* Las propuestas son el primer destino al abrir desde Mejoras. */}
          <div
            className={cn(
              "flex min-w-0 flex-col gap-5",
              fromImprovements && "order-first lg:order-last",
            )}
          >
            {/* Auditoría del flujo (LLM experto en Langflow) */}
            <Card>
              <CardContent className="space-y-3 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Lightbulb className="h-4 w-4 text-primary" />
                    <h3 className="text-sm font-semibold">Auditar el flujo</h3>
                  </div>
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      disabled={flowAudit.isPending}
                      onClick={() => runFlowAudit("standard")}
                    >
                      {flowAudit.isPending &&
                      flowAudit.variables === "standard" ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Play className="h-4 w-4" />
                      )}
                      Auditar
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={flowAudit.isPending}
                      onClick={() => runFlowAudit("deep")}
                    >
                      {flowAudit.isPending && flowAudit.variables === "deep" ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Sparkles className="h-4 w-4" />
                      )}
                      Completo (Plus)
                    </Button>
                  </div>
                </div>
                <p className="text-xs text-muted-foreground">
                  {analysis.stats.nodeCount} nodos · {analysis.stats.edgeCount}{" "}
                  conexiones · {analysis.stats.agentCount} agentes ·{" "}
                  {analysis.stats.hasRouter ? "con ruteo" : "sin ruteo"}
                </p>

                {flowAudit.isPending ? (
                  <div className="flex items-center gap-2 py-6 text-sm text-muted-foreground">
                    <Loader2 className="h-4 w-4 animate-spin text-primary" />
                    Analizando el flujo con el experto en Langflow…
                  </div>
                ) : flowAudit.data ? (
                  <div className="space-y-3">
                    <div className="rounded-lg border p-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs text-muted-foreground">
                          Completitud
                        </span>
                        <span className="text-sm font-semibold">
                          {flowAudit.data.completeness}/100
                        </span>
                      </div>
                      <div className="mt-2 h-2 overflow-hidden rounded-full bg-muted">
                        <div
                          className="h-full rounded-full bg-primary"
                          style={{ width: `${flowAudit.data.completeness}%` }}
                        />
                      </div>
                      {flowAudit.data.summary ? (
                        <p className="mt-2 text-sm text-muted-foreground">
                          {flowAudit.data.summary}
                        </p>
                      ) : null}
                    </div>
                    {flowAudit.data.suggestions.map((s, i) => (
                      <LlmSuggestion key={i} s={s} flowJson={flujo?.json} />
                    ))}
                  </div>
                ) : (
                  // Sin auditoría LLM aún: análisis rápido heurístico.
                  <div className="space-y-2">
                    <p className="text-xs text-muted-foreground">
                      Análisis rápido (sin IA). Tocá “Auditar” para el análisis
                      completo con el experto en Langflow.
                    </p>
                    {analysis.suggestions.map((s, i) => (
                      <SuggestionCard key={i} s={s} />
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Mejoras de auditorías */}
            <Card className={cn(fromImprovements && "order-first")}>
              <CardContent className="space-y-3 p-5">
                <div className="flex items-center gap-2">
                  <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-secondary text-secondary-foreground">
                    <Sparkles className="size-5" aria-hidden />
                  </span>
                  <h2 className="text-lg font-bold">
                    Sugerencias de auditorías
                  </h2>
                  {proposals.data && !proposals.error && (
                    <span className="ml-auto rounded-full bg-muted px-3 py-1 text-sm font-bold">
                      {improvements.length}
                    </span>
                  )}
                </div>
                {proposals.error ? (
                  <QueryError
                    error={proposals.error}
                    retry={() => void proposals.refetch()}
                  />
                ) : proposals.isLoading ? (
                  <p role="status">Cargando sugerencias…</p>
                ) : improvements.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    Todavía no hay mejoras. Corré una auditoría sobre las
                    conversaciones de este flujo para generarlas.
                  </p>
                ) : (
                  <div className="space-y-2">
                    <p className="text-sm text-muted-foreground">
                      Cada mejora aplicada guarda una versión. Podés revertirla
                      en Historial.
                    </p>
                    {improvements.map((imp) => {
                      const applicable = Boolean(imp.nodeJson || imp.prompt);
                      const applied =
                        imp.status === "applied" || saved[imp.id] === "applied";
                      const retryStatus =
                        !applied && saved[imp.id] === "pending";
                      return (
                        <div
                          key={imp.id}
                          className={cn(
                            "rounded-2xl border p-3 [overflow-wrap:anywhere]",
                            applied && "border-score-good/30 bg-score-good/5",
                          )}
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <p className="text-sm font-bold">{imp.title}</p>
                            <div className="flex flex-wrap items-center gap-1.5">
                              {applied ? (
                                <span className="inline-flex items-center gap-1 rounded-full bg-score-good/15 px-2 py-0.5 text-xs font-medium text-brand-text">
                                  <Check className="h-3 w-3" />
                                  Aplicada
                                </span>
                              ) : (
                                <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">
                                  {(
                                    {
                                      pending: "Pendiente",
                                      approved: "Aprobada",
                                      rejected: "Rechazada",
                                      measured: "Medida",
                                    } as Record<string, string>
                                  )[imp.status] ?? "Estado no disponible"}
                                </span>
                              )}
                              {imp.impact ? (
                                <span className="rounded-full bg-primary/15 px-2 py-0.5 text-xs font-medium text-brand-text">
                                  {imp.impact}
                                </span>
                              ) : null}
                            </div>
                          </div>
                          <p className="mt-1 text-sm text-muted-foreground">
                            {imp.detail}
                          </p>
                          {retryStatus && (
                            <div
                              role="alert"
                              className="mt-3 space-y-2 text-sm"
                            >
                              <p>
                                La versión se guardó, pero no se pudo confirmar
                                la mejora como aplicada.
                              </p>
                              <Button
                                size="sm"
                                variant="outline"
                                disabled={!!applyingId}
                                onClick={() => void markApplied(imp.id)}
                              >
                                Reintentar solo el estado
                              </Button>
                            </div>
                          )}
                          {applicable ? (
                            <SuggestionExtras
                              nodeJson={imp.nodeJson}
                              prompt={imp.prompt}
                              flowJson={flujo?.json}
                              onApply={
                                retryStatus ||
                                (applyingId && applyingId !== imp.id)
                                  ? undefined
                                  : (merged) =>
                                      void applyImprovement(imp, merged)
                              }
                              applying={applyingId === imp.id}
                              applied={applied}
                            />
                          ) : (
                            <p className="mt-2 rounded-md border border-dashed bg-muted/30 px-3 py-2 text-xs text-muted-foreground">
                              Esta mejora es de una auditoría vieja y no trae el
                              cambio listo para aplicar. Corré una auditoría
                              nueva para generar el JSON del nodo + el prompt.
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}
