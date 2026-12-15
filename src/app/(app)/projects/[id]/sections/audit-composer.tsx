import * as React from "react";
import { SupervisorManager } from "../../../supervisor/supervisor-manager";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowUpRight,
  BrainCircuit,
  ChevronDown,
  Play,
  RefreshCw,
  Search,
  SlidersHorizontal,
  UsersRound,
  X,
} from "lucide-react";

import { ProjectInvitations } from "../../../perfil/project-invitations";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { isLocalDemo } from "@/lib/local-demo";
import { instagramSelection } from "@/lib/projects/instagram-selection";
import { ApiError } from "@/lib/api";
import {
  reviewShare,
  reviewerLabel,
  useProjectReviewers,
} from "@/lib/queries/reviews";
import { EMPHASIS_OPTIONS, OBJECTIVES } from "@/lib/projects/emphasis";
import { useLlmKeys, useSupervisors } from "@/lib/queries";
import type { Conversation } from "@/lib/projects/types";
import { cn } from "@/lib/utils";

type Criteria = {
  objective: string;
  emphasis: string[];
  freeText: string;
};

export function AuditComposer({
  conversations,
  pending = false,
  initialSelectedIds,
  projectId,
  projectName,
  backLabel = "Volver a Conversaciones",
  onCancel,
  onRun,
}: {
  conversations: Conversation[];
  pending?: boolean;
  initialSelectedIds: string[];
  projectId: string;
  projectName?: string;
  backLabel?: string;
  onCancel: (selectedIds: string[]) => void;
  onRun: (config: {
    name: string;
    objective: string;
    provider: string;
    supervisorId: string;
    conversationIds: string[];
    reviewerIds?: string[];
    chooseTeamAfter?: boolean;
    emphasis: string[];
    freeText: string;
  }) => void;
}) {
  const [managing, setManaging] = React.useState(false);
  const manageButton = React.useRef<HTMLButtonElement>(null);
  const supervisorQuery = useSupervisors(projectId);
  const supervisors = supervisorQuery.data;
  const team = useProjectReviewers(projectId);
  const [reviewerIds, setReviewerIds] = React.useState<string[]>([]);
  const [chooseTeamAfter, setChooseTeamAfter] = React.useState(false);
  const previousApi =
    team.isError && team.error instanceof ApiError && team.error.status === 404;
  const members = team.data?.members ?? [];
  const canDistribute = team.data?.canDistribute && !team.isError;
  const eligible = reviewerIds.filter(
    (id) => canDistribute && members.some((m) => m.id === id),
  );
  const staleTeam = eligible.length !== reviewerIds.length;
  const [name, setName] = React.useState("");
  const [choice, setProvider] = React.useState<string>();
  const [supervisorId, setSupervisorId] = React.useState("");
  const [changes, setChanges] = React.useState<Partial<Criteria>>({});
  const [nextSupervisor, setNextSupervisor] = React.useState<string | null>(
    null,
  );
  const supervisor = supervisors?.find((s) => s.id === supervisorId);
  const staleSupervisor =
    !!supervisorId && (supervisorQuery.isError || !supervisor);
  const defaults: Criteria = {
    objective: supervisor?.defaultObjective ?? "",
    emphasis: supervisor?.defaultEmphasis ?? [],
    freeText: supervisor?.defaultFreeText ?? "",
  };
  const { objective, emphasis, freeText } = {
    ...defaults,
    ...changes,
  };
  const edited =
    objective !== defaults.objective ||
    freeText !== defaults.freeText ||
    emphasis.length !== defaults.emphasis.length ||
    emphasis.some((key) => !defaults.emphasis.includes(key));
  // El servidor aplica los valores del supervisor si llegan campos vacíos.
  const criteria = emphasis.length ? emphasis : defaults.emphasis;
  const criterionNames = criteria.map(
    (key) => EMPHASIS_OPTIONS.find((item) => item.key === key)?.label ?? key,
  );
  const instructions = freeText.trim() ? freeText : defaults.freeText;

  function applySupervisor(id: string) {
    setChanges({});
    setSupervisorId(id);
    setNextSupervisor(null);
  }

  function requestSupervisor(id: string) {
    if (edited) setNextSupervisor(id);
    else applySupervisor(id);
  }

  const [reading, setReading] = React.useState(false);
  const [picked, setPicked] = React.useState<Set<string>>(
    () => new Set(initialSelectedIds),
  );
  const availableChats = React.useMemo(
    () => new Set(conversations.map((chat) => chat.id)),
    [conversations],
  );
  const selectedIds = [...picked].filter((id) => availableChats.has(id));
  const selectedCount = selectedIds.length;
  const staleChats = selectedCount !== picked.size;
  const keys = useLlmKeys();
  const hasKey = (id: string) =>
    keys.data?.some((k) => k.provider === id && k.configured);
  const [local, setLocal] = React.useState(false);
  React.useEffect(() => setLocal(isLocalDemo(location.host)), []);
  const provider =
    choice ??
    (hasKey("deepseek") && (local || !hasKey("anthropic"))
      ? "deepseek"
      : "anthropic");
  const rules = provider === "reglas-local";
  const configured = rules
    ? local &&
      ["precios", "catalogo", "proceso"].every((key) => {
        const doc = supervisor?.attachedData?.[key];
        return (
          !!doc &&
          typeof doc === "object" &&
          !Array.isArray(doc) &&
          Object.keys(doc).length > 0
        );
      })
    : !keys.isPending && !keys.isError && hasKey(provider);
  const canRun =
    !pending &&
    !reading &&
    selectedCount > 0 &&
    configured === true &&
    !staleTeam &&
    !staleSupervisor &&
    nextSupervisor === null &&
    !staleChats;
  const providerName = provider === "deepseek" ? "DeepSeek" : "Anthropic";

  const teamSummary = staleTeam
    ? "Revisá el equipo"
    : reviewerIds.length
      ? `Asignación en Kanban · ${reviewerIds.length} ${reviewerIds.length === 1 ? "revisor" : "revisores"}`
      : previousApi && chooseTeamAfter
        ? "Elegís el equipo al terminar"
        : "Kanban sin asignar";
  return (
    <>
      {managing && (
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
          <SupervisorManager
            initialProject={projectId}
            onReturn={(id) => {
              setManaging(false);
              if (id) requestSupervisor(id);
              requestAnimationFrame(() => manageButton.current?.focus());
            }}
          />
        </div>
      )}
      <div
        hidden={managing}
        className={
          managing ? "hidden" : "flex min-h-0 min-w-0 flex-1 flex-col gap-3"
        }
      >
        <header className="flex shrink-0 flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="icon"
            aria-label="Volver"
            aria-describedby="audit-back"
            title={backLabel}
            disabled={pending}
            onClick={() => onCancel(selectedIds)}
          >
            <ArrowLeft aria-hidden />
          </Button>
          <span className="sr-only" id="audit-back">
            {backLabel}
          </span>
          <div className="mr-auto min-w-0 flex-[1_1_9rem]">
            <h1 className="text-xl font-bold tracking-tight">
              Nueva auditoría
            </h1>
            {projectName && (
              <p
                className="truncate text-sm text-muted-foreground"
                title={projectName}
              >
                {projectName}
              </p>
            )}
          </div>
          {configured && selectedCount > 0 && (
            <div
              className="text-sm font-semibold text-muted-foreground sm:text-right"
              role="status"
              id="audit-summary"
            >
              <p>
                {rules
                  ? "Reglas locales · Sin IA"
                  : `Se enviarán a ${providerName}`}
              </p>
              <p>{teamSummary}</p>
            </div>
          )}
          <Button
            onClick={() => {
              if (!canRun) return;
              onRun({
                name,
                objective: rules ? "" : objective,
                provider,
                supervisorId,
                conversationIds: selectedIds,
                ...(reviewerIds.length ? { reviewerIds } : {}),
                ...(previousApi && chooseTeamAfter
                  ? { chooseTeamAfter: true }
                  : {}),
                emphasis: rules ? [] : criteria,
                freeText: rules ? "" : instructions,
              });
            }}
            disabled={!canRun}
            aria-describedby={
              canRun ? "audit-summary audit-criteria-summary" : undefined
            }
            aria-busy={pending}
            size="pill"
            className="w-full px-5 sm:w-auto"
          >
            <Play aria-hidden />
            {pending
              ? "Creando auditoría…"
              : `Correr auditoría (${selectedCount})`}
          </Button>
        </header>

        <div className="grid min-h-0 min-w-0 flex-1 grid-cols-1 gap-3 lg:min-h-[330px] lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.2fr)] lg:grid-rows-[minmax(0,1fr)]">
          <div className="min-w-0 space-y-3 lg:min-h-0 lg:overflow-y-auto lg:overscroll-contain lg:pr-1">
            <Card className="space-y-3 border-transparent bg-brand-ink p-4 text-white">
              <h3 className="font-bold" id="audit-provider">
                {local ? "Método de evaluación" : "Proveedor de IA"}
              </h3>
              <div
                role="group"
                aria-labelledby="audit-provider"
                className="grid grid-cols-2 gap-2"
              >
                {["anthropic", "deepseek"].map((id) => (
                  <Button
                    key={id}
                    variant={provider === id ? "default" : "ghost"}
                    size="pill"
                    aria-pressed={provider === id}
                    disabled={pending}
                    onClick={() => setProvider(id)}
                    className={cn(
                      "px-2",
                      provider !== id && "bg-white/10 text-white",
                    )}
                  >
                    {id === "anthropic" ? "Anthropic" : "DeepSeek"}
                  </Button>
                ))}
                {local && (
                  <Button
                    variant={rules ? "default" : "ghost"}
                    size="pill"
                    aria-pressed={rules}
                    disabled={pending}
                    onClick={() => setProvider("reglas-local")}
                    className={cn(
                      "col-span-2",
                      !rules && "bg-white/10 text-white",
                    )}
                  >
                    Reglas locales
                  </Button>
                )}
              </div>
              {rules ? (
                <p className="text-sm">
                  Se cotejan los datos del comercio sin IA ni envío externo. Las
                  reglas no interpretan el manual ni las instrucciones libres.
                </p>
              ) : keys.isPending ? (
                <p role="status" className="text-sm">
                  Verificando el proveedor…
                </p>
              ) : keys.isError ? (
                <div
                  role="alert"
                  className="flex flex-wrap items-center justify-between gap-2 text-sm"
                >
                  No pudimos verificar el proveedor.
                  <Button
                    variant="secondary"
                    onClick={() => void keys.refetch()}
                  >
                    Reintentar
                  </Button>
                </div>
              ) : !configured ? (
                <div
                  role="status"
                  className="space-y-2 rounded-2xl bg-card p-3 text-card-foreground"
                >
                  <p className="flex items-center gap-2 text-sm font-bold">
                    <AlertTriangle
                      aria-hidden
                      className="size-5 shrink-0 text-critical-text"
                    />
                    Falta la clave de {providerName}
                  </p>
                  <div className="flex items-center gap-2">
                    <Button
                      asChild
                      size="sm"
                      variant="secondary"
                      className="flex-1"
                    >
                      <Link
                        href="/perfil?section=extensiones"
                        target="_blank"
                        rel="noopener"
                      >
                        Proveedores de IA <ArrowUpRight aria-hidden />
                        <span className="sr-only"> (nueva pestaña)</span>
                      </Link>
                    </Button>
                    <Button
                      variant="outline"
                      size="icon"
                      aria-label="Volver a verificar la clave"
                      disabled={keys.isFetching}
                      onClick={() => void keys.refetch()}
                    >
                      <RefreshCw
                        aria-hidden
                        className={
                          keys.isFetching ? "motion-safe:animate-spin" : ""
                        }
                      />
                    </Button>
                  </div>
                  <p className="text-sm text-muted-foreground">
                    Configurala en otra pestaña sin perder tu selección.
                  </p>
                </div>
              ) : null}
            </Card>

            <Card className="space-y-3 p-4">
              <div className="flex flex-wrap items-center gap-2">
                <BrainCircuit aria-hidden className="size-5 text-brand-text" />
                <Label
                  htmlFor="audit-supervisor"
                  className="mr-auto text-base font-bold"
                >
                  Supervisor
                </Label>
                <Button
                  ref={manageButton}
                  size="sm"
                  variant="secondary"
                  disabled={pending || nextSupervisor !== null}
                  onClick={() => setManaging(true)}
                >
                  {supervisors?.length ||
                  supervisorQuery.isError ||
                  supervisorQuery.isPending
                    ? "Gestionar"
                    : "Crear supervisor"}
                </Button>
                <Button
                  variant="outline"
                  size="icon"
                  aria-label="Actualizar supervisores"
                  title="Actualizar supervisores"
                  disabled={pending || supervisorQuery.isFetching}
                  onClick={() => void supervisorQuery.refetch()}
                >
                  <RefreshCw
                    aria-hidden
                    className={
                      supervisorQuery.isFetching
                        ? "motion-safe:animate-spin"
                        : ""
                    }
                  />
                </Button>
              </div>
              {supervisorQuery.isError ? (
                <p className="text-sm text-critical-text" role="alert">
                  No pudimos cargar los supervisores. Usá el botón de actualizar
                  para reintentar.
                </p>
              ) : supervisorQuery.isPending ? (
                <p className="text-sm text-muted-foreground" aria-live="polite">
                  Cargando supervisores…
                </p>
              ) : (
                <Select
                  value={supervisorId || "none"}
                  onValueChange={(v) =>
                    requestSupervisor(v === "none" ? "" : v)
                  }
                  disabled={pending || !supervisors?.length}
                >
                  <SelectTrigger
                    id="audit-supervisor"
                    aria-label="Supervisor"
                    className="h-11 rounded-2xl"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Sin supervisor</SelectItem>
                    {supervisors?.map((s) => (
                      <SelectItem key={s.id} value={s.id}>
                        {s.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
              {staleSupervisor && nextSupervisor === null && (
                <div role="alert" className="space-y-2 text-sm">
                  <p>El supervisor elegido ya no está disponible.</p>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => requestSupervisor("")}
                  >
                    Quitar supervisor
                  </Button>
                </div>
              )}
              {nextSupervisor !== null ? (
                <div
                  role="alert"
                  className="space-y-2 rounded-2xl bg-muted p-3 text-sm"
                >
                  <p>
                    {nextSupervisor
                      ? `Al elegir ${supervisors?.find((s) => s.id === nextSupervisor)?.name ?? "otro supervisor"}`
                      : "Al quitar el supervisor"}{" "}
                    se reemplazarán tus cambios de propósito, criterios e
                    instrucciones. Se conservan los chats y el equipo.
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      onClick={() => applySupervisor(nextSupervisor)}
                    >
                      Reemplazar cambios
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setNextSupervisor(null)}
                    >
                      Cancelar
                    </Button>
                  </div>
                </div>
              ) : rules ? (
                <p
                  id="audit-criteria-summary"
                  className="text-sm text-muted-foreground"
                  role="status"
                >
                  {configured
                    ? "Fuentes listas · Precios, catálogo y proceso."
                    : "Elegí un supervisor con precios.json, catalogo.json y proceso.json completos."}
                </p>
              ) : (
                <p className="text-sm text-muted-foreground">
                  {supervisor
                    ? supervisor.knowledgeBase?.trim() ||
                      supervisor.attachedKeys?.length
                      ? "La IA usará las fuentes del supervisor para contrastar las respuestas."
                      : "Este supervisor no tiene manual ni datos de referencia cargados."
                    : supervisors?.length ||
                        supervisorQuery.isError ||
                        supervisorQuery.isPending
                      ? "El supervisor aporta el manual y los datos de referencia del negocio."
                      : "Podés auditar sin supervisor. Para usar fuentes del negocio, creá uno y actualizá la lista."}
                </p>
              )}

              <div hidden={rules} className="space-y-2">
                <Label htmlFor="audit-objective" className="font-bold">
                  Propósito de la conversación
                </Label>
                <Select
                  value={objective || "none"}
                  disabled={pending}
                  onValueChange={(v) =>
                    setChanges({ ...changes, objective: v === "none" ? "" : v })
                  }
                >
                  <SelectTrigger
                    id="audit-objective"
                    className="h-11 rounded-2xl"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {!defaults.objective && (
                      <SelectItem value="none">
                        Sin propósito específico
                      </SelectItem>
                    )}
                    {OBJECTIVES.map((o) => (
                      <SelectItem key={o.key} value={o.key}>
                        {o.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <details hidden={rules} className="group/rules border-t pt-2">
                <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-xl px-1 text-sm font-bold">
                  <span className="min-w-0">
                    Criterios de revisión
                    <span
                      id={rules ? undefined : "audit-criteria-summary"}
                      className="block font-medium text-muted-foreground [overflow-wrap:anywhere]"
                    >
                      {criterionNames.length
                        ? criterionNames.join(" · ")
                        : "Evaluación general"}
                    </span>
                  </span>
                  <ChevronDown
                    aria-hidden
                    className="ml-auto size-4 shrink-0 group-open/rules:rotate-180"
                  />
                </summary>
                <fieldset disabled={pending} className="min-w-0 space-y-1 pt-2">
                  <legend className="pt-2 text-sm text-muted-foreground">
                    ¿Qué querés que la IA revise con más atención?
                  </legend>
                  {EMPHASIS_OPTIONS.map((opt) => {
                    const selected = emphasis.includes(opt.key);
                    return (
                      <label
                        key={opt.key}
                        className={cn(
                          "flex min-h-11 cursor-pointer items-center gap-3 rounded-2xl px-3 py-2 text-sm focus-within:ring-2 focus-within:ring-ring",
                          selected
                            ? "bg-secondary text-secondary-foreground"
                            : "hover:bg-muted",
                        )}
                      >
                        <Checkbox
                          aria-label={opt.label}
                          aria-describedby={`criterion-${opt.key}`}
                          checked={selected}
                          className="size-5 rounded-md border-current"
                          onCheckedChange={(checked) =>
                            setChanges({
                              ...changes,
                              emphasis: checked
                                ? [...emphasis, opt.key]
                                : emphasis.filter((key) => key !== opt.key),
                            })
                          }
                        />
                        <span>
                          <span className="block font-semibold">
                            {opt.label}
                          </span>
                          <span
                            className={cn(
                              "block",
                              !selected && "text-muted-foreground",
                            )}
                            id={`criterion-${opt.key}`}
                          >
                            {opt.question}
                          </span>
                        </span>
                      </label>
                    );
                  })}
                  {!emphasis.length && defaults.emphasis.length > 0 && (
                    <p className="text-sm text-muted-foreground">
                      Sin otra selección se aplican los criterios del
                      supervisor.
                    </p>
                  )}
                </fieldset>
              </details>

              <details className="group/options border-t pt-2">
                <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-xl px-1 text-sm font-bold">
                  <SlidersHorizontal aria-hidden className="size-4 shrink-0" />
                  <span className="min-w-0">
                    {rules
                      ? "Nombre de la auditoría"
                      : "Nombre e instrucciones"}
                    {!rules && instructions && (
                      <span className="block truncate font-medium text-muted-foreground">
                        Con instrucciones
                      </span>
                    )}
                  </span>
                  <ChevronDown
                    aria-hidden
                    className="ml-auto size-4 shrink-0 group-open/options:rotate-180"
                  />
                </summary>
                <fieldset
                  disabled={pending}
                  className="grid min-w-0 gap-3 pt-2"
                >
                  <Label htmlFor="audit-name">Nombre de la auditoría</Label>
                  <Input
                    id="audit-name"
                    className="h-11 rounded-2xl"
                    placeholder="Nombre automático"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                  />
                  {!rules && (
                    <>
                      <Label htmlFor="audit-details">
                        Instrucciones adicionales
                      </Label>
                      <Textarea
                        id="audit-details"
                        className="rounded-2xl"
                        placeholder="Qué revisar en las respuestas…"
                        value={freeText}
                        onChange={(e) =>
                          setChanges({ ...changes, freeText: e.target.value })
                        }
                        rows={3}
                      />
                      {!freeText.trim() && defaults.freeText && (
                        <p className="text-sm text-muted-foreground">
                          Si dejás este campo vacío se usarán las instrucciones
                          del supervisor.
                        </p>
                      )}
                    </>
                  )}
                </fieldset>
              </details>
            </Card>

            <Card className="space-y-2 p-4">
              <h3 className="flex items-center gap-2 font-bold">
                <UsersRound aria-hidden className="size-5 text-brand-text" />
                Revisión humana
                <span className="ml-auto text-xs font-medium text-muted-foreground">
                  Opcional
                </span>
              </h3>
              {team.isPending ? (
                <p className="text-sm text-muted-foreground" aria-live="polite">
                  Cargando equipo…
                </p>
              ) : team.isError ? (
                <div className="space-y-2 text-sm" role="alert">
                  {previousApi ? (
                    <>
                      <p>
                        En esta versión, repartí las tarjetas desde el Kanban de
                        la auditoría.
                      </p>
                      <label className="flex min-h-11 cursor-pointer items-center gap-2 rounded-2xl bg-muted px-3 font-semibold focus-within:ring-2 focus-within:ring-ring">
                        <Checkbox
                          className="size-5 rounded-md border-current"
                          disabled={pending}
                          checked={chooseTeamAfter}
                          onCheckedChange={(checked) =>
                            setChooseTeamAfter(checked === true)
                          }
                        />
                        Elegir equipo al terminar
                      </label>
                    </>
                  ) : (
                    <>
                      <p>
                        No pudimos cargar el equipo. Podés repartir las tarjetas
                        después en el Kanban.
                      </p>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => void team.refetch()}
                      >
                        Reintentar equipo
                      </Button>
                    </>
                  )}
                </div>
              ) : !canDistribute ? (
                <p className="text-sm text-muted-foreground">
                  La administración asigna las revisiones en el Kanban de la
                  auditoría.
                </p>
              ) : (
                <>
                  <p className="text-sm text-muted-foreground">
                    {reviewerIds.length
                      ? "Los revisores reciben tarjetas en el Kanban por orden de selección."
                      : "Elegí quién revisará en el Kanban. También podés asignar después."}
                  </p>
                  <div className="max-h-52 space-y-1 overflow-y-auto p-1">
                    {members.map((member) => {
                      const order = reviewerIds.indexOf(member.id);
                      const label = `${reviewerLabel(member, members)}${team.data?.currentUserId === member.id ? " (vos)" : ""}`;
                      const count = reviewShare(
                        selectedCount,
                        reviewerIds.length,
                        order,
                      );
                      return (
                        <label
                          key={member.id}
                          className={cn(
                            "flex min-h-11 cursor-pointer flex-wrap items-center gap-2 rounded-2xl px-3 py-2 text-sm font-semibold focus-within:ring-2 focus-within:ring-ring",
                            order >= 0
                              ? "bg-secondary text-secondary-foreground"
                              : "bg-muted/60 hover:bg-muted",
                          )}
                        >
                          <Checkbox
                            aria-label={label}
                            aria-describedby={
                              order >= 0 && !staleTeam
                                ? `share-${member.id}`
                                : undefined
                            }
                            disabled={pending}
                            checked={order >= 0}
                            className="size-5 rounded-md border-current"
                            onCheckedChange={(checked) =>
                              setReviewerIds((prev) =>
                                checked
                                  ? [...prev, member.id]
                                  : prev.filter((id) => id !== member.id),
                              )
                            }
                          />
                          <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                            {label}
                          </span>
                          {order >= 0 && !staleTeam && (
                            <span
                              id={`share-${member.id}`}
                              className="text-xs font-bold tabular-nums"
                            >
                              {order + 1}.º · {count}{" "}
                              {count === 1 ? "chat" : "chats"}
                            </span>
                          )}
                        </label>
                      );
                    })}
                  </div>
                  {members.length <= 1 && (
                    <p className="text-sm text-muted-foreground">
                      Cuando alguien acepte, tendrá acceso al proyecto.
                      Actualizá el equipo para seleccionarlo.
                    </p>
                  )}
                  <div className="flex flex-wrap gap-2">
                    <Dialog
                      onOpenChange={(open) => {
                        if (!open) void team.refetch();
                      }}
                    >
                      <DialogTrigger asChild>
                        <Button
                          type="button"
                          variant="outline"
                          disabled={pending}
                          className="min-h-11 rounded-full"
                        >
                          Invitar al equipo
                        </Button>
                      </DialogTrigger>
                      <DialogContent className="max-h-[90dvh] overflow-y-auto">
                        <DialogHeader>
                          <DialogTitle>Invitar al equipo</DialogTitle>
                          <DialogDescription>
                            La persona podrá revisar conversaciones de este
                            proyecto al aceptar el enlace.
                          </DialogDescription>
                        </DialogHeader>
                        <ProjectInvitations
                          key={projectId}
                          projectId={projectId}
                        />
                      </DialogContent>
                    </Dialog>
                    <Button
                      type="button"
                      variant="ghost"
                      className="min-h-11 rounded-full"
                      disabled={team.isFetching || pending}
                      onClick={() => void team.refetch()}
                    >
                      Actualizar equipo
                    </Button>
                  </div>
                </>
              )}
              {staleTeam && (
                <div role="alert" className="space-y-2 text-sm">
                  <p>
                    Hay revisores que ya no podemos verificar. Revisá la
                    selección antes de continuar.
                  </p>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setReviewerIds(eligible)}
                  >
                    Quitar revisores no disponibles
                  </Button>
                </div>
              )}
            </Card>
          </div>

          <ConversationPicker
            conversations={conversations}
            picked={picked}
            selectedIds={selectedIds}
            setPicked={setPicked}
            local={local}
            reading={reading}
            setReading={setReading}
            pending={pending || reading}
          />
        </div>
      </div>
    </>
  );
}

function ConversationPicker({
  conversations,
  picked,
  selectedIds,
  setPicked,
  local,
  reading,
  setReading,
  pending,
}: {
  conversations: Conversation[];
  picked: Set<string>;
  selectedIds: string[];
  local: boolean;
  reading: boolean;
  setReading: (value: boolean) => void;
  setPicked: React.Dispatch<React.SetStateAction<Set<string>>>;
  pending: boolean;
}) {
  const search = React.useRef<HTMLInputElement>(null);
  const list = React.useRef<HTMLInputElement>(null);
  const [listError, setListError] = React.useState("");
  async function selectFromFile(file: File) {
    setListError("");
    setReading(true);
    try {
      if (file.size > 1024 * 1024) throw new Error("La lista supera 1 MiB.");
      setPicked(instagramSelection(await file.text(), conversations));
      filterChats("", true);
    } catch (error) {
      setListError(
        error instanceof Error ? error.message : "No se pudo leer la lista.",
      );
    } finally {
      setReading(false);
    }
  }
  const selectedCount = selectedIds.length;
  const staleChats = picked.size !== selectedCount;
  const [query, setQuery] = React.useState("");
  const [limit, setLimit] = React.useState(30);

  const [selectedOnly, setSelectedOnly] = React.useState(false);
  function togglePick(id: string) {
    setPicked((prev) => {
      const n = new Set(prev);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  }

  const q = query.trim().toLowerCase();
  const filtered = conversations.filter(
    (c) =>
      (!selectedOnly || picked.has(c.id)) &&
      (!q ||
        c.contactName.toLowerCase().includes(q) ||
        c.externalId.toLowerCase().includes(q) ||
        c.preview.toLowerCase().includes(q)),
  );
  const visible = filtered.slice(0, limit);
  const hiddenCount =
    selectedCount - visible.filter((c) => picked.has(c.id)).length;
  const allVisiblePicked =
    visible.length > 0 && visible.every((c) => picked.has(c.id));
  // Las cargas no cambian de número al buscar o filtrar.
  const loads = React.useMemo(
    () => [...new Set(conversations.map((c) => c.uploadGroupId))],
    [conversations],
  );
  const groupIds = [...new Set(visible.map((c) => c.uploadGroupId))];
  const groups = groupIds.map((gid) => {
    const items = visible.filter((c) => c.uploadGroupId === gid);
    return {
      id: gid,
      label:
        gid && gid !== "sin-grupo"
          ? `Carga ${loads.indexOf(gid) + 1}`
          : "Sin archivo",
      items,
      allPicked: items.every((c) => picked.has(c.id)),
    };
  });
  function toggleGroup(items: Conversation[], select: boolean) {
    setPicked((prev) => {
      const n = new Set(prev);
      items.forEach((c) => (select ? n.add(c.id) : n.delete(c.id)));
      return n;
    });
  }

  function filterChats(search: string, onlyPicked: boolean) {
    setQuery(search);
    setSelectedOnly(onlyPicked);
    setLimit(30);
  }

  return (
    <Card className="flex min-h-0 min-w-0 flex-col gap-3 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-lg font-bold tracking-tight">Conversaciones</h3>
        <span
          aria-live="polite"
          className="rounded-full bg-secondary px-3 py-1 text-sm font-bold tabular-nums text-secondary-foreground"
        >
          {selectedCount} de {conversations.length}
        </span>
      </div>
      {staleChats && (
        <div className="flex flex-wrap items-center gap-2 text-sm" role="alert">
          Hay chats que ya no están disponibles.
          <Button
            variant="outline"
            size="sm"
            onClick={() => setPicked(new Set(selectedIds))}
          >
            Quitar chats no disponibles
          </Button>
        </div>
      )}
      {!conversations.length ? (
        <p className="text-sm text-muted-foreground">
          Importá chats desde la pestaña Conversaciones.
        </p>
      ) : (
        <>
          {local && conversations.some((c) => c.platform === "instagram") && (
            <div className="space-y-1">
              <input
                hidden
                ref={list}
                type="file"
                accept=".csv"
                aria-label="Lista de selección CSV"
                disabled={pending}
                onChange={(event) => {
                  const file = event.currentTarget.files?.[0];
                  event.currentTarget.value = "";
                  if (file) void selectFromFile(file);
                }}
              />
              <Button
                type="button"
                variant="outline"
                disabled={pending}
                onClick={() => list.current?.click()}
              >
                {reading ? "Leyendo lista…" : "Seleccionar desde CSV"}
              </Button>
              <p className="text-sm text-muted-foreground">
                Reemplazá la selección por nombre exacto con
                seleccion-defensa.csv. El archivo queda en este navegador.
              </p>
              {listError && (
                <p role="alert" className="text-sm">
                  {listError} Se conservó la selección anterior.
                </p>
              )}
            </div>
          )}
          <div className="relative">
            <Search
              aria-hidden
              className="pointer-events-none absolute left-4 top-3.5 size-4 text-muted-foreground"
            />
            <Input
              type="search"
              ref={search}
              aria-label="Buscar contacto, ID o vista previa"
              placeholder="Buscar contacto, ID o mensaje…"
              value={query}
              onChange={(e) => filterChats(e.target.value, selectedOnly)}
              className="h-11 rounded-full pl-10 pr-11 text-base [&::-webkit-search-cancel-button]:hidden"
            />
            {query && (
              <Button
                variant="ghost"
                size="icon"
                className="absolute right-0 top-0"
                aria-label="Limpiar búsqueda"
                onClick={() => {
                  filterChats("", selectedOnly);
                  search.current?.focus();
                }}
              >
                <X aria-hidden />
              </Button>
            )}
          </div>
          <div className="flex flex-wrap justify-between gap-2">
            <Button
              type="button"
              variant={selectedOnly ? "secondary" : "ghost"}
              aria-pressed={selectedOnly}
              size="sm"
              onClick={() => filterChats("", !selectedOnly)}
            >
              Seleccionadas
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={!visible.length || pending}
              onClick={() => toggleGroup(visible, !allVisiblePicked)}
            >
              {allVisiblePicked ? "Quitar visibles" : "Seleccionar visibles"}
            </Button>
          </div>
          {hiddenCount > 0 && (
            <p className="text-sm text-muted-foreground">
              {hiddenCount}{" "}
              {hiddenCount === 1 ? "seleccionada" : "seleccionadas"} fuera de la
              vista.
            </p>
          )}
          <div className="max-h-[60vh] min-h-0 space-y-3 overflow-y-auto p-1 lg:max-h-none lg:flex-1 lg:overscroll-contain">
            {!visible.length ? (
              <div className="space-y-2 p-2 text-sm">
                <p>
                  {selectedOnly && !query
                    ? "Todavía no seleccionaste chats."
                    : "Sin resultados."}
                </p>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => filterChats("", false)}
                >
                  Ver todas
                </Button>
              </div>
            ) : (
              groups.map((g) => (
                <div key={g.id || "sin-grupo"} className="space-y-1">
                  {loads.length > 1 && (
                    <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-xl bg-muted px-3 font-semibold focus-within:ring-2 focus-within:ring-ring">
                      <Checkbox
                        aria-label={`Seleccionar visibles de ${g.label}`}
                        disabled={pending}
                        className="size-5 rounded-md border-current"
                        checked={g.allPicked}
                        onCheckedChange={() =>
                          toggleGroup(g.items, !g.allPicked)
                        }
                      />
                      <span className="text-sm">
                        {g.label} ·{" "}
                        {g.items.filter((c) => picked.has(c.id)).length}/
                        {g.items.length}
                      </span>
                    </label>
                  )}
                  {g.items.map((c) => {
                    const on = picked.has(c.id);
                    return (
                      <label
                        key={c.id}
                        className={cn(
                          "flex min-h-14 cursor-pointer items-center gap-3 rounded-2xl px-3 py-2 text-sm focus-within:ring-2 focus-within:ring-ring",
                          on ? "bg-primary/15" : "hover:bg-muted",
                        )}
                      >
                        <Checkbox
                          disabled={pending}
                          checked={on}
                          className="size-5 rounded-md border-current"
                          onCheckedChange={() => togglePick(c.id)}
                        />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-semibold">
                            {c.contactName}
                          </span>
                          <span className="block truncate text-muted-foreground">
                            {c.externalId && c.externalId !== c.contactName
                              ? `#${c.externalId} · `
                              : ""}
                            {c.preview || `${c.messageCount} mensajes`}
                          </span>
                        </span>
                      </label>
                    );
                  })}
                </div>
              ))
            )}
            {filtered.length > visible.length && (
              <Button
                type="button"
                variant="outline"
                onClick={() => setLimit((n) => n + 30)}
              >
                Mostrar más ({visible.length} de {filtered.length})
              </Button>
            )}
          </div>
        </>
      )}
    </Card>
  );
}
