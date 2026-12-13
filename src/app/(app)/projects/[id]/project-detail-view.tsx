"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { toast } from "sonner";

import { AuditComposer } from "./sections/audit-composer";
import { AuditoriasTab } from "./sections/auditorias-tab";
import { ClientesTab } from "./sections/clientes-tab";
import { ConversacionesTab } from "./sections/conversaciones-tab";
import { FlujosTab } from "./sections/flujos-tab";
import { ResumenTab } from "./sections/resumen-tab";
import { QueryError } from "@/components/shared/query-error";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ApiError } from "@/lib/api";
import {
  useAudits,
  useConversations,
  useCreateAudit,
  useDeleteConversation,
  useFlows,
  useProjects,
} from "@/lib/queries";
import type {
  Audit,
  Conversation,
  ConversationEvaluation,
  Flujo,
} from "@/lib/projects/types";

const EMPTY_EVAL: ConversationEvaluation = {
  resolution: false,
  satisfaction: 0,
  tone: "neutral",
  frustration: false,
  escalated: false,
  efficiency: 0,
  scopeViolation: false,
  topic: "",
  summary: "",
  modelUsed: "",
  tokensInput: 0,
  tokensOutput: 0,
  costUsd: 0,
  latencyMs: 0,
  phoenixTraceId: "",
  phoenixSpanId: "",
  evaluatedAt: "",
};

type ConvSummary = {
  public_id: string;
  external_id: string;
  contact_name: string | null;
  preview: string | null;
  message_count: number;
  upload_group_id: string | null;
  score: number | null;
  satisfaction: Conversation["satisfaction"];
  resolved: boolean | null;
};

export function ProjectDetailView({
  projectId,
  initialTab = "resumen",
}: {
  projectId: string;
  initialTab?: string;
}) {
  const router = useRouter();
  // Datos reales del proyecto desde el backend.
  const { data: projects } = useProjects();
  const project = projects?.find((p) => p.publicId === projectId);
  const { data: flowsData } = useFlows(projectId);
  const {
    data: auditsData,
    isLoading: loadingAudits,
    error: auditError,
    refetch: reloadAudits,
  } = useAudits(projectId);
  const { data: convData } = useConversations(projectId);
  const createAuditMut = useCreateAudit(projectId);
  const deleteConvMut = useDeleteConversation(projectId);

  // Estado local (las tabs mutan/seleccionan); se siembra desde el backend.
  const [flujos, setFlujos] = React.useState<Flujo[]>([]);
  const [conversations, setConversations] = React.useState<Conversation[]>([]);
  const [audits, setAudits] = React.useState<Audit[]>([]);
  const [tab, setTab] = React.useState(initialTab);
  // Cuando !== null se muestra la página inline para armar una auditoría.
  const [composing, setComposing] = React.useState<string[] | null>(null);

  React.useEffect(() => {
    if (flowsData) setFlujos(flowsData as Flujo[]);
  }, [flowsData]);
  React.useEffect(() => {
    if (auditsData) setAudits(auditsData as unknown as Audit[]);
  }, [auditsData]);
  React.useEffect(() => {
    const items = (convData?.items as ConvSummary[] | undefined) ?? [];
    setConversations((prev) => {
      const sel = new Set(prev.filter((c) => c.selected).map((c) => c.id));
      const pin = new Set(prev.filter((c) => c.pinned).map((c) => c.id));
      return items.map((c) => ({
        id: c.public_id,
        uploadGroupId: c.upload_group_id ?? "sin-grupo",
        externalId: c.external_id,
        contactName: c.contact_name ?? "—",
        preview: c.preview ?? "",
        messageCount: c.message_count ?? 0,
        userMessages: 0,
        botMessages: 0,
        messages: [],
        score: c.score ?? null,
        satisfaction: c.satisfaction ?? null,
        resolved: c.resolved ?? null,
        evaluation: EMPTY_EVAL,
        selected: sel.has(c.public_id),
        pinned: pin.has(c.public_id),
      }));
    });
  }, [convData]);

  function toggleConversation(id: string) {
    setConversations((prev) =>
      prev.map((c) => (c.id === id ? { ...c, selected: !c.selected } : c)),
    );
  }

  function toggleAllConversations(selectAll: boolean) {
    setConversations((prev) =>
      prev.map((c) => ({ ...c, selected: selectAll })),
    );
  }

  function toggleGroup(groupId: string, selectAll: boolean) {
    setConversations((prev) =>
      prev.map((c) =>
        c.uploadGroupId === groupId ? { ...c, selected: selectAll } : c,
      ),
    );
  }

  function togglePinConversation(id: string) {
    setConversations((prev) =>
      prev.map((c) => (c.id === id ? { ...c, pinned: !c.pinned } : c)),
    );
    const willPin = !conversations.find((c) => c.id === id)?.pinned;
    toast.success(willPin ? "Conversación fijada" : "Conversación desfijada");
  }

  function deleteConversation(id: string) {
    setConversations((prev) => prev.filter((c) => c.id !== id)); // optimista
    const toastId = toast.loading("Eliminando conversación…");
    deleteConvMut.mutate(id, {
      onSuccess: () => toast.success("Conversación eliminada", { id: toastId }),
      onError: (e) =>
        toast.error(e instanceof Error ? e.message : "No se pudo eliminar", {
          id: toastId,
        }),
    });
  }

  function createAudit(config: {
    name: string;
    objective: string;
    provider: string;
    flujoId: string;
    supervisorId: string;
    conversationIds: string[];
    emphasis: string[];
    freeText: string;
  }) {
    if (config.conversationIds.length === 0) {
      toast.error("Seleccioná al menos una conversación");
      return;
    }
    // POST real -> el backend crea la auditoría en "running" y encola el judge
    // (run_audit). La lista (useAudits) hace polling y refleja el resultado.
    const toastId = toast.loading(
      `Creando auditoría sobre ${config.conversationIds.length} conversaciones…`,
    );
    createAuditMut.mutate(
      {
        name: config.name,
        objective: config.objective,
        provider: config.provider,
        flujoId: config.flujoId,
        supervisorId: config.supervisorId || undefined,
        conversationIds: config.conversationIds,
        emphasis: config.emphasis,
        freeText: config.freeText,
      },
      {
        onSuccess: () => {
          toast.success(
            `Auditoría en curso sobre ${config.conversationIds.length} conversaciones`,
            { id: toastId },
          );
          setComposing(null);
          setTab("auditorias");
        },
        onError: (e) => {
          // 402: la org no tiene API key de LLM cargada. Mostramos el mensaje
          // del backend y un CTA directo a la sección de API keys del perfil.
          if (e instanceof ApiError && e.status === 402) {
            toast.error(e.message, {
              id: toastId,
              duration: 10_000,
              action: {
                label: "Ir a Configuración",
                onClick: () => router.push("/perfil?section=extensiones"),
              },
            });
            return;
          }
          toast.error(
            e instanceof Error ? e.message : "No se pudo crear la auditoría",
            { id: toastId },
          );
        },
      },
    );
  }

  function archiveAudit(id: string) {
    const willArchive = audits.find((a) => a.id === id)?.status !== "archived";
    setAudits((prev) =>
      prev.map((a) =>
        a.id === id
          ? { ...a, status: a.status === "archived" ? "active" : "archived" }
          : a,
      ),
    );
    toast.success(
      willArchive ? "Auditoría archivada" : "Auditoría desarchivada",
    );
  }

  function deleteAudit(id: string) {
    setAudits((prev) => prev.filter((a) => a.id !== id));
    toast.success("Auditoría eliminada");
  }

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <Button
          asChild
          variant="ghost"
          size="sm"
          className="-ml-2 h-8 text-muted-foreground"
        >
          <Link href="/projects">
            <ArrowLeft className="h-4 w-4" />
            Proyectos
          </Link>
        </Button>
        <h1 className="text-2xl font-semibold tracking-tight">
          {project?.name ?? "Proyecto"}
        </h1>
        <p className="text-sm text-muted-foreground">{projectId}</p>
      </div>

      {composing !== null ? (
        <AuditComposer
          flujos={flujos}
          conversations={conversations}
          initialSelectedIds={composing}
          projectId={projectId}
          onCancel={() => setComposing(null)}
          onRun={createAudit}
        />
      ) : (
        <Tabs value={tab} onValueChange={setTab} className="space-y-4">
          <TabsList>
            <TabsTrigger value="resumen">Resumen</TabsTrigger>
            <TabsTrigger value="flujos">Flujos</TabsTrigger>
            <TabsTrigger value="conversaciones">Conversaciones</TabsTrigger>
            <TabsTrigger value="auditorias">Auditorías</TabsTrigger>
            <TabsTrigger value="clientes">Clientes</TabsTrigger>
          </TabsList>

          <TabsContent value="resumen">
            <ResumenTab
              flujos={flujos}
              conversations={conversations}
              audits={audits}
              onArchiveAudit={archiveAudit}
              onDeleteAudit={deleteAudit}
            />
          </TabsContent>

          <TabsContent value="flujos">
            <FlujosTab flujos={flujos} projectId={projectId} />
          </TabsContent>

          <TabsContent value="conversaciones">
            <ConversacionesTab
              conversations={conversations}
              projectId={projectId}
              onToggle={toggleConversation}
              onToggleAll={toggleAllConversations}
              onToggleGroup={toggleGroup}
              onTogglePin={togglePinConversation}
              onDeleteConversation={deleteConversation}
              onAuditSelected={(ids) => setComposing(ids)}
            />
          </TabsContent>

          <TabsContent value="auditorias">
            {auditError ? (
              <QueryError error={auditError} retry={() => void reloadAudits()} />
            ) : loadingAudits ? (
              <p role="status">Cargando auditorías…</p>
            ) : (
              <AuditoriasTab
                audits={audits}
                onNewAudit={() =>
                  setComposing(
                    conversations.filter((c) => c.selected).map((c) => c.id),
                  )
                }
                onArchiveAudit={archiveAudit}
                onDeleteAudit={deleteAudit}
              />
            )}
          </TabsContent>

          <TabsContent value="clientes">
            <ClientesTab projectId={projectId} />
          </TabsContent>
        </Tabs>
      )}
    </div>
  );
}
