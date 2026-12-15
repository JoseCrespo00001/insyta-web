"use client";

import * as React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, ClipboardList, MessagesSquare } from "lucide-react";
import { toast } from "sonner";

import { projectLabel } from "../../improvements/links";
import { AuditComposer } from "./sections/audit-composer";
import { AuditoriasTab } from "./sections/auditorias-tab";
import { ClientesTab } from "./sections/clientes-tab";
import { ConversacionesTab } from "./sections/conversaciones-tab";
import { ResumenTab } from "./sections/resumen-tab";
import { useConversationMarks } from "./use-conversation-marks";
import { QueryError } from "@/components/shared/query-error";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ApiError } from "@/lib/api";
import {
  useAudits,
  useConversations,
  useCreateAudit,
  useDeleteConversation,
  useMe,
  useProjects,
} from "@/lib/queries";
import type { Audit, Conversation } from "@/lib/projects/types";

import { canEditProject } from "@/lib/projects/permissions";
import { makeConversationStub } from "@/lib/projects/empty";

const tabs = {
  conversaciones: "Conversaciones",
  auditorias: "Auditorías",
  resumen: "Resumen",
  clientes: "Clientes",
};

type ConvSummary = {
  public_id: string;
  external_id: string;
  platform?: string;
  started_at?: string | null;
  contact_name: string | null;
  preview: string | null;
  message_count: number;
  upload_group_id: string | null;
  score: number | null;
  satisfaction: Conversation["satisfaction"];
  resolved: boolean | null;
};

function sourceState(
  source: string,
  loading: boolean,
  error: unknown,
  retry: () => unknown,
) {
  if (error) {
    return (
      <div role="group" aria-label={source} className="mb-3 space-y-2">
        <p className="text-sm font-semibold first-letter:uppercase">{source}</p>
        <QueryError error={error} retry={() => void retry()} />
      </div>
    );
  }
  return loading ? (
    <p role="status" className="mb-3 text-sm text-muted-foreground">
      Cargando {source}…
    </p>
  ) : null;
}

export function ProjectDetailView({ projectId }: { projectId: string }) {
  const { data: me, error, refetch } = useMe();
  if (!me && error)
    return <QueryError error={error} retry={() => void refetch()} />;
  if (!me) return <p role="status">Cargando proyecto…</p>;
  const canEdit = canEditProject(me?.role);
  const scope =
    me?.orgId && me.userId
      ? [me.orgId, me.userId, projectId].map(encodeURIComponent).join(":")
      : null;
  // Reiniciar también cualquier borrador al cambiar de cuenta o permisos.
  return (
    <ProjectContent
      key={JSON.stringify([scope, projectId, canEdit])}
      projectId={projectId}
      scope={scope}
      canEdit={canEdit}
    />
  );
}

function ProjectContent({
  projectId,
  scope,
  canEdit,
}: {
  projectId: string;
  scope: string | null;
  canEdit: boolean;
}) {
  // Datos reales del proyecto desde el backend.
  const {
    data: projects,
    isLoading: loadingProject,
    error: projectError,
    refetch: reloadProject,
  } = useProjects();
  const project = projects?.find((p) => p.publicId === projectId);
  const heading =
    project && projects
      ? projectLabel(project, projects)
      : loadingProject
        ? "Cargando proyecto…"
        : `Proyecto · ${projectId}`;
  const {
    data: auditsData,
    isLoading: loadingAudits,
    error: auditError,
    refetch: reloadAudits,
  } = useAudits(projectId);
  const {
    data: convData,
    isLoading: loadingChats,
    error: chatError,
    refetch: reloadChats,
  } = useConversations(projectId);
  const createAuditMut = useCreateAudit(projectId);
  const deleteConvMut = useDeleteConversation(projectId);

  // Estado local (las tabs mutan/seleccionan); se siembra desde el backend.
  const [chatRows, setConversations] = React.useState<Conversation[] | null>(
    null,
  );
  const conversations = chatRows ?? [];
  const audits = (auditsData ?? []) as unknown as Audit[];
  const initialPins = useConversationMarks(scope, "pinned", chatRows);
  const initialSelection = useConversationMarks(
    canEdit ? scope : null,
    "selected",
    chatRows,
  );
  const params = useSearchParams();
  const requestedTab = params.get("tab");
  const tab =
    requestedTab && Object.hasOwn(tabs, requestedTab)
      ? requestedTab
      : "conversaciones";
  React.useEffect(() => {
    if (requestedTab === null || requestedTab === tab) return;
    const url = new URL(window.location.href);
    url.searchParams.set("tab", tab);
    window.history.replaceState(null, "", url);
  }, [requestedTab, tab]);

  function showTab(
    next: string,
    auditId?: string,
    view?: "kanban" | "repartir",
  ) {
    const url = new URL(window.location.href);
    url.searchParams.set("tab", next);
    if (auditId !== url.searchParams.get("audit"))
      url.searchParams.delete("reviewer");
    if (auditId) url.searchParams.set("audit", auditId);
    else url.searchParams.delete("audit");
    if (view) url.searchParams.set("view", view);
    else url.searchParams.delete("view");
    url.searchParams.delete("compose");
    url.searchParams.delete("chat");
    window.history.replaceState(null, "", url);
  }
  const [selection, setSelection] = React.useState<string[] | null>(null);
  // El Kanban solo propone una selección. El formulario requiere confirmación.
  const requested = params.getAll("compose");
  const fromKanban =
    tab === "conversaciones" &&
    requested.length === 1 &&
    !chatError &&
    (convData?.items as ConvSummary[] | undefined)?.some(
      (item) => item.public_id === requested[0],
    )
      ? conversations.find((c) => c.id === requested[0])
      : undefined;
  const composing = fromKanban ? [fromKanban.id] : selection;

  React.useEffect(() => {
    if (!convData) return;
    const items = convData.items as ConvSummary[];
    setConversations((rows) => {
      const sel = rows
        ? new Set(rows.filter((c) => c.selected).map((c) => c.id))
        : initialSelection;
      const pin = rows
        ? new Set(rows.filter((c) => c.pinned).map((c) => c.id))
        : initialPins;
      return items.map((c) => ({
        ...makeConversationStub({
          id: c.public_id,
          externalId: c.external_id,
          contactName: c.contact_name || c.external_id,
          preview: c.preview,
          score: c.score,
        }),
        platform: c.platform,
        startedAt: c.started_at,
        uploadGroupId: c.upload_group_id ?? "sin-grupo",
        messageCount: c.message_count ?? 0,
        satisfaction: c.satisfaction ?? null,
        resolved: c.resolved ?? null,

        selected: sel.has(c.public_id),
        pinned: pin.has(c.public_id),
      }));
    });
  }, [convData, initialSelection, initialPins]);

  function toggleConversation(id: string) {
    setConversations(
      (prev) =>
        prev?.map((c) => (c.id === id ? { ...c, selected: !c.selected } : c)) ??
        null,
    );
  }

  function selectChats(ids: string[], selected: boolean) {
    const matches = new Set(ids);
    setConversations(
      (prev) =>
        prev?.map((c) => (matches.has(c.id) ? { ...c, selected } : c)) ?? null,
    );
  }

  function togglePinConversation(id: string) {
    setConversations(
      (prev) =>
        prev?.map((c) => (c.id === id ? { ...c, pinned: !c.pinned } : c)) ??
        null,
    );
    const willPin = !conversations.find((c) => c.id === id)?.pinned;
    toast.success(willPin ? "Conversación fijada" : "Conversación desfijada");
  }

  function deleteConversation(id: string) {
    const toastId = toast.loading("Eliminando conversación…");
    deleteConvMut.mutate(id, {
      onSuccess: () => {
        setConversations((prev) => prev?.filter((c) => c.id !== id) ?? null);
        toast.success("Conversación eliminada", { id: toastId });
      },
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
    supervisorId: string;
    conversationIds: string[];
    reviewerIds?: string[];
    chooseTeamAfter?: boolean;
    emphasis: string[];
    freeText: string;
  }) {
    if (createAuditMut.isPending) return;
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
        supervisorId: config.supervisorId || undefined,
        conversationIds: config.conversationIds,
        ...(config.reviewerIds?.length
          ? { reviewerIds: config.reviewerIds }
          : {}),
        emphasis: config.emphasis,
        freeText: config.freeText,
      },
      {
        onSuccess: ({ auditId }) => {
          toast.success(
            `Auditoría en curso sobre ${config.conversationIds.length} conversaciones`,
            { id: toastId },
          );
          setSelection(null);
          if (config.reviewerIds?.length || config.chooseTeamAfter)
            showTab(
              "auditorias",
              auditId,
              config.reviewerIds?.length ? "kanban" : "repartir",
            );
          else showTab("auditorias");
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
                onClick: () =>
                  window.open(
                    "/perfil?section=extensiones",
                    "_blank",
                    "noopener,noreferrer",
                  ),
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

  const chatState = sourceState(
    "conversaciones",
    loadingChats || chatRows === null,
    chatError,
    reloadChats,
  );
  const auditState = sourceState(
    "auditorías",
    loadingAudits,
    auditError,
    reloadAudits,
  );

  function cancelComposer(selectedIds?: string[]) {
    // La grilla puede tener selecciones fuera del filtro con el que se abrió.
    if (selectedIds && composing !== null) {
      const original = new Set(composing);
      const updated = new Set(selectedIds);
      setConversations(
        (rows) =>
          rows?.map((chat) =>
            original.has(chat.id) || updated.has(chat.id)
              ? { ...chat, selected: updated.has(chat.id) }
              : chat,
          ) ?? null,
      );
    }
    setSelection(null);
    if (requested.length) showTab("conversaciones");
  }

  const projectSummary = (
    <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
      <Button asChild variant="outline" size="icon">
        <Link
          href="/projects"
          aria-label="Volver a Proyectos"
          title="Volver a Proyectos"
        >
          <ArrowLeft aria-hidden />
        </Link>
      </Button>
      <h1
        title={heading}
        className="min-w-0 text-xl font-bold tracking-tight [overflow-wrap:anywhere]"
      >
        {heading}
      </h1>
      {projectError && (
        <Button
          variant="outline"
          size="sm"
          onClick={() => void reloadProject()}
        >
          Reintentar nombre
        </Button>
      )}
      <div className="flex shrink-0 gap-1 text-sm font-semibold tabular-nums">
        <span
          title="Conversaciones"
          className="inline-flex items-center gap-1 rounded-full bg-card px-2 py-1"
        >
          <MessagesSquare aria-hidden className="size-4" />
          {convData && !chatError ? convData.items.length : "—"}
          <span className="sr-only"> conversaciones</span>
        </span>
        <span
          title="Auditorías"
          className="inline-flex items-center gap-1 rounded-full bg-secondary px-2 py-1 text-secondary-foreground"
        >
          <ClipboardList aria-hidden className="size-4" />
          {auditError ? "—" : (auditsData?.length ?? "—")}
          <span className="sr-only"> auditorías</span>
        </span>
      </div>
    </div>
  );
  const layout = "flex min-h-0 min-w-0 flex-1 flex-col gap-3";
  const panel =
    "mt-0 min-w-0 lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:overscroll-contain";
  if (canEdit && composing !== null) {
    const backLabel =
      tab === "auditorias"
        ? "Volver a Auditorías"
        : params.get("chat")
          ? "Volver al chat"
          : "Volver a Conversaciones";
    return (
      <div className={`${panel} lg:flex lg:flex-col`}>
        {chatState ? (
          <div className="space-y-3">
            <Button
              type="button"
              variant="outline"
              title={backLabel}
              onClick={() => cancelComposer()}
            >
              <ArrowLeft aria-hidden /> Volver
            </Button>
            {chatState}
          </div>
        ) : (
          <AuditComposer
            key={fromKanban?.id}
            conversations={
              fromKanban
                ? [
                    fromKanban,
                    ...conversations.filter((c) => c.id !== fromKanban.id),
                  ]
                : conversations
            }
            pending={createAuditMut.isPending}
            initialSelectedIds={composing}
            projectId={projectId}
            projectName={heading}
            backLabel={backLabel}
            onCancel={cancelComposer}
            onRun={createAudit}
          />
        )}
      </div>
    );
  }

  return (
    <Tabs value={tab} onValueChange={showTab} className={layout}>
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2">
        {projectSummary}
        <TabsList
          aria-label="Secciones del proyecto"
          className="h-auto max-w-full flex-wrap rounded-3xl"
        >
          {Object.entries(tabs).map(([key, label]) => (
            <TabsTrigger key={key} value={key}>
              {label}
            </TabsTrigger>
          ))}
        </TabsList>
      </div>
      <TabsContent value="resumen" className={panel}>
        {chatState}
        {auditState}
        <ResumenTab
          canEdit={canEdit}
          onNavigate={showTab}
          conversations={chatState ? undefined : conversations}
          audits={auditState ? undefined : audits}
          onOpenAudit={(id) => showTab("auditorias", id)}
        />
      </TabsContent>

      <TabsContent
        value="conversaciones"
        className={`${panel} lg:data-[state=active]:flex lg:flex-col`}
      >
        {chatState ?? (
          <ConversacionesTab
            canEdit={canEdit}
            conversations={conversations}
            projectId={projectId}
            onToggle={toggleConversation}
            projectName={project?.name ?? ""}
            onSelect={selectChats}
            onTogglePin={togglePinConversation}
            onDeleteConversation={deleteConversation}
            onAuditSelected={(ids) => setSelection(ids)}
          />
        )}
      </TabsContent>

      <TabsContent value="auditorias" className={panel}>
        {auditState ?? (
          <AuditoriasTab
            canEdit={canEdit}
            projectId={projectId}
            chats={chatState ? [] : conversations}
            audits={audits}
            onNewAudit={() =>
              setSelection(
                conversations.filter((c) => c.selected).map((c) => c.id),
              )
            }
          />
        )}
      </TabsContent>

      <TabsContent value="clientes" className={panel}>
        <ClientesTab projectId={projectId} scope={scope} />
      </TabsContent>
    </Tabs>
  );
}
