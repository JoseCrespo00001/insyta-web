"use client";

import * as React from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  BookOpenCheck,
  ClipboardCheck,
  ScanSearch,
  FileJson,
  Pencil,
  Plus,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { QueryError } from "@/components/shared/query-error";
import { guides, instructions, type Guide } from "./supervisor-guides";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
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
import {
  useCreateSupervisor,
  useDeleteSupervisor,
  useFlows,
  useProjects,
  useSupervisors,
  useUpdateSupervisor,
  type Supervisor,
  type SupervisorInput,
} from "@/lib/queries";
import { EMPHASIS_OPTIONS, OBJECTIVES } from "@/lib/projects/emphasis";
import { projectLabel } from "../improvements/links";

type FormState = {
  name: string;
  flujoId: string; // "" = sin flujo
  knowledgeBase: string;
  attachedData: Record<string, unknown>;
  defaultObjective: string; // "" = ninguno
  defaultEmphasis: string[];
  defaultFreeText: string;
};

const EMPTY_FORM: FormState = {
  name: "",
  flujoId: "",
  knowledgeBase: "",
  attachedData: {},
  defaultObjective: "",
  defaultEmphasis: [],
  defaultFreeText: "",
};

function toInput(f: FormState): SupervisorInput {
  return {
    name: f.name.trim(),
    flujoId: f.flujoId || null,
    knowledgeBase: f.knowledgeBase.trim() || null,
    attachedData: Object.keys(f.attachedData).length ? f.attachedData : null,
    defaultObjective: f.defaultObjective || null,
    defaultEmphasis: f.defaultEmphasis.length ? f.defaultEmphasis : null,
    defaultFreeText: f.defaultFreeText.trim() || null,
  };
}

function fromSupervisor(s: Supervisor): FormState {
  return {
    name: s.name,
    flujoId: s.flujoId ?? "",
    knowledgeBase: s.knowledgeBase ?? "",
    attachedData: (s.attachedData as Record<string, unknown>) ?? {},
    defaultObjective: s.defaultObjective ?? "",
    defaultEmphasis: s.defaultEmphasis ?? [],
    defaultFreeText: s.defaultFreeText ?? "",
  };
}

export function SupervisorManager({
  initialProject,
  onReturn,
}: {
  onReturn?: (savedId?: string) => void;
  initialProject?: string;
}) {
  const projectsQuery = useProjects();
  const projects = projectsQuery.data ?? [];
  const [selectedId, setSelectedId] = React.useState(initialProject);
  const project =
    selectedId === undefined
      ? projects[0]
      : projects.find((p) => p.publicId === selectedId);
  const projectId = project?.publicId ?? "";
  const selectedLabel = project ? projectLabel(project, projects) : "";
  // Keep the same project if a background refresh changes the list order.
  React.useEffect(() => {
    if (projectId && projectId !== selectedId) setSelectedId(projectId);
  }, [projectId, selectedId]);
  const supervisorsQuery = useSupervisors(projectId);
  const supervisors = supervisorsQuery.data ?? [];
  const flowsQuery = useFlows(projectId);
  const flujos = flowsQuery.data;
  const [reading, setReading] = React.useState(false);
  const [fileError, setFileError] = React.useState("");
  const [savedProject, setSavedProject] = React.useState("");
  const [saveError, setSaveError] = React.useState(false);

  // Cada proyecto conserva su borrador solo mientras esta pantalla esté abierta.
  const [drafts, setDrafts] = React.useState<
    Record<string, { form: FormState; editingId: string | null }>
  >({});
  const draft = drafts[projectId];
  const form = draft?.form ?? EMPTY_FORM;
  const editingId = draft?.editingId;

  const createMut = useCreateSupervisor(projectId);
  const updateMut = useUpdateSupervisor(projectId);
  const deleteMut = useDeleteSupervisor(projectId);

  const fileRef = React.useRef<HTMLInputElement>(null);

  function startDraft(supervisor?: Supervisor, guide?: Guide) {
    if (draft) return;
    setFileError("");
    setSaveError(false);
    setDrafts((prev) => ({
      ...prev,
      [projectId]: {
        form: supervisor
          ? fromSupervisor(supervisor)
          : guide
            ? {
                ...EMPTY_FORM,
                name: guide.name,
                defaultObjective: guide.objective,
                defaultEmphasis: guide.emphasis,
                defaultFreeText: instructions(guide),
              }
            : EMPTY_FORM,
        editingId: supervisor?.id ?? null,
      },
    }));
  }

  function setForm(update: (form: FormState) => FormState) {
    setDrafts((prev) => {
      const current = prev[projectId];
      if (!current || current.editingId !== editingId) return prev;
      return {
        ...prev,
        [projectId]: { ...current, form: update(current.form) },
      };
    });
  }

  function closeDraft() {
    setDrafts((prev) => {
      const next = { ...prev };
      delete next[projectId];
      return next;
    });
  }

  async function handleFiles(files: FileList | null) {
    if (!files || files.length === 0) return;
    setReading(true);
    setFileError("");
    // Validate the batch before applying it. An ambiguous filename must
    // never silently replace another source in an existing supervisor.
    const next = { ...form.attachedData };
    try {
      for (const file of Array.from(files)) {
        const key = file.name
          .replace(/\.json$/i, "")
          .trim()
          .toLowerCase();
        if (!key || !/\.json$/i.test(file.name) || key === "__proto__") {
          setFileError("Elegí un archivo con nombre y extensión .json.");
          return;
        }
        if (Object.hasOwn(next, key)) {
          setFileError(
            "Ya existe una fuente con ese nombre. Quitala antes de reemplazarla.",
          );
          return;
        }
        const data: unknown = JSON.parse(await file.text());
        if (!data || typeof data !== "object" || !Object.keys(data).length) {
          setFileError(
            "Usá un objeto o una lista JSON con datos de referencia.",
          );
          return;
        }
        next[key] = data;
      }
      setForm((current) => ({ ...current, attachedData: next }));
    } catch {
      setFileError(
        "No se agregaron fuentes. Revisá el formato JSON y volvé a intentar.",
      );
    } finally {
      setReading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  function removeAttached(key: string) {
    setFileError("");
    setForm((f) => {
      const next = { ...f.attachedData };
      delete next[key];
      return { ...f, attachedData: next };
    });
  }

  function toggleEmphasis(key: string) {
    setForm((f) => ({
      ...f,
      defaultEmphasis: f.defaultEmphasis.includes(key)
        ? f.defaultEmphasis.filter((k) => k !== key)
        : [...f.defaultEmphasis, key],
    }));
  }

  async function save() {
    if (!form.name.trim()) {
      toast.error("Poné un nombre al supervisor.");
      return;
    }
    setSaveError(false);
    try {
      const saved = editingId
        ? await updateMut.mutateAsync({ id: editingId, ...toInput(form) })
        : await createMut.mutateAsync(toInput(form));
      toast.success(
        editingId ? "Supervisor actualizado." : "Supervisor creado.",
      );
      if (onReturn) {
        onReturn(saved.id);
        return;
      }
      setSavedProject(projectId);
      closeDraft();
    } catch {
      setSaveError(true);
    }
  }

  async function remove(s: Supervisor) {
    if (!window.confirm(`¿Eliminar el supervisor «${s.name}»?`)) return;
    try {
      await deleteMut.mutateAsync(s.id);
      if (editingId === s.id) closeDraft();
      toast.success("Supervisor eliminado.");
    } catch {
      toast.error("No se pudo eliminar.");
    }
  }

  const attachedKeys = Object.keys(form.attachedData);
  const truncated = React.useMemo(
    () =>
      Object.values(form.attachedData).some((value) => {
        // El evaluador limita cada JSON compacto a 4.000 caracteres Unicode.
        const text = JSON.stringify(value);
        return text.length > 8000 || Array.from(text).length > 4000;
      }),
    [form.attachedData],
  );
  const saving = createMut.isPending || updateMut.isPending;
  const busy = saving || deleteMut.isPending || reading;
  const base = `/projects/${encodeURIComponent(projectId)}`;
  const controls = "flex flex-wrap items-center gap-2";
  const help = "text-sm leading-relaxed text-muted-foreground";

  if (projectsQuery.error) {
    return (
      <QueryError
        error={projectsQuery.error}
        retry={() => void projectsQuery.refetch()}
      />
    );
  }

  return (
    <div className="mx-auto w-full max-w-7xl space-y-5 [overflow-wrap:anywhere]">
      <div className="flex flex-wrap items-end justify-between gap-4">
        {onReturn && (
          <Button
            variant="outline"
            autoFocus
            disabled={busy}
            onClick={() => {
              if (
                !draft ||
                window.confirm(
                  "¿Descartar este borrador y volver a la auditoría?",
                )
              )
                onReturn();
            }}
          >
            <ArrowLeft aria-hidden /> Volver a la auditoría
          </Button>
        )}
        <div className="max-w-xl space-y-1">
          <h1 className="text-3xl font-bold tracking-tight">Supervisores</h1>
          <p className={help}>
            Un supervisor revisa los chats de tu agente según las reglas de tu
            negocio.
          </p>
        </div>
        {!!projects.length && (
          <div className="grid w-full items-end gap-3 sm:w-auto sm:grid-cols-[minmax(12rem,17rem)_auto]">
            <div className="grid gap-1">
              <Label htmlFor="supervisor-project">Proyecto</Label>
              <select
                id="supervisor-project"
                className="h-11 w-full min-w-0 truncate rounded-full border border-input bg-card px-3 text-sm"
                value={projectId}
                title={selectedLabel}
                disabled={busy || !!onReturn}
                onChange={(event) => {
                  const id = event.target.value;
                  setSelectedId(id);
                  const url = new URL(window.location.href);
                  url.searchParams.set("project", id);
                  window.history.replaceState(null, "", url);
                  setSavedProject("");
                  setFileError("");
                  setSaveError(false);
                }}
              >
                {!project && (
                  <option disabled value="">
                    Elegí un proyecto
                  </option>
                )}
                {projects.map((p) => (
                  <option key={p.publicId} value={p.publicId}>
                    {projectLabel(p, projects)}
                    {drafts[p.publicId] ? " · Borrador" : ""}
                  </option>
                ))}
              </select>
            </div>
            <Button
              onClick={() => startDraft()}
              disabled={!project || !!draft || busy || !!supervisorsQuery.error}
            >
              <Plus aria-hidden /> Nuevo supervisor
            </Button>
          </div>
        )}
      </div>

      {projectsQuery.isLoading ? (
        <p role="status">Cargando proyectos…</p>
      ) : !project && projects.length > 0 ? (
        <Card className="p-5" role="alert">
          El proyecto solicitado no está disponible. Elegí otro proyecto para
          continuar.
        </Card>
      ) : !project ? (
        <Card className="space-y-3 p-6">
          <h2 className="text-xl font-bold">Primero creá un proyecto</h2>
          <p className={help}>
            Ahí vas a reunir las conversaciones y las fuentes de tu negocio.
          </p>
          <Button asChild>
            <Link href="/projects">
              Ir a Proyectos <ArrowRight aria-hidden />
            </Link>
          </Button>
        </Card>
      ) : supervisorsQuery.error ? (
        <QueryError
          error={supervisorsQuery.error}
          retry={() => void supervisorsQuery.refetch()}
        />
      ) : draft ? (
        <Card key={projectId}>
          <CardContent className="space-y-5 p-4 sm:p-6">
            <div className="rounded-card bg-brand-ink p-5 text-white">
              <h2 className="text-xl font-bold">
                {editingId ? "Editar supervisor" : "Nuevo supervisor"} ·{" "}
                {selectedLabel}
              </h2>
              <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
                <span className="rounded-full bg-primary px-3 py-1 font-semibold text-primary-foreground">
                  {form.defaultEmphasis.length} criterios destacados
                </span>
                <span className="rounded-full bg-white/10 px-3 py-1">
                  {form.knowledgeBase.trim() ? "Con manual" : "Sin manual"}
                </span>
                <span className="rounded-full bg-white/10 px-3 py-1">
                  {attachedKeys.length === 1
                    ? "1 archivo"
                    : `${attachedKeys.length} archivos`}
                </span>
                <span className="sm:ml-auto">
                  Guardar no inicia una auditoría.
                </span>
              </div>
            </div>
            <fieldset
              disabled={busy}
              className="grid min-w-0 gap-4 md:grid-cols-2 [&_input]:rounded-2xl [&_textarea]:rounded-2xl [&_button[role=combobox]]:rounded-2xl"
            >
              <div className="space-y-2">
                <Label htmlFor="supervisor-name">Nombre</Label>
                <Input
                  id="supervisor-name"
                  autoFocus
                  maxLength={200}
                  value={form.name}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, name: e.target.value }))
                  }
                  className="min-h-11"
                  placeholder="Ej. Posventa · Bot de Instagram"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="supervisor-flow">
                  Flujo del proyecto (opcional)
                </Label>
                <Select
                  value={form.flujoId || "none"}
                  onValueChange={(v) =>
                    setForm((f) => ({ ...f, flujoId: v === "none" ? "" : v }))
                  }
                >
                  <SelectTrigger id="supervisor-flow">
                    <SelectValue placeholder="Sin flujo" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Sin flujo</SelectItem>
                    {(flujos ?? []).map((fl) => (
                      <SelectItem key={fl.id} value={fl.id}>
                        {fl.name} · v{fl.version}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {flowsQuery.error && (
                  <QueryError
                    error={flowsQuery.error}
                    retry={() => void flowsQuery.refetch()}
                  />
                )}
              </div>

              <div className="space-y-2">
                <Label
                  htmlFor="supervisor-manual"
                  className="text-base font-bold"
                >
                  Manual de atención
                </Label>
                <p className={help}>
                  ¿Qué puede prometer tu agente? Incluí el canal, las
                  excepciones y cuándo debe derivar a una persona.
                </p>
                <Textarea
                  id="supervisor-manual"
                  rows={6}
                  value={form.knowledgeBase}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, knowledgeBase: e.target.value }))
                  }
                  placeholder={
                    "Agente y canal…\nTono y trato esperado…\nReglas de precios, envíos o cambios…\nCuándo derivar y a quién…\nFuente, sucursal y fecha de vigencia…"
                  }
                />
              </div>

              <div className="space-y-2">
                <Label
                  htmlFor="supervisor-files"
                  className="text-base font-bold"
                >
                  Fuentes de referencia
                </Label>
                <p className={help}>
                  Usá <code>precios.json</code> para importes y otro archivo
                  para stock, turnos o cobertura. Adjuntá solo datos aprobados y
                  vigentes.
                </p>
                <p className={help}>
                  El modelo recibe hasta 4.000 caracteres por archivo. Evitá
                  claves y datos personales.
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  {attachedKeys.map((k) => (
                    <Badge
                      key={k}
                      variant="secondary"
                      className="max-w-full gap-1"
                    >
                      <FileJson className="h-3 w-3" /> {k}
                      <button
                        type="button"
                        onClick={() => removeAttached(k)}
                        className="ml-1 grid size-11 shrink-0 place-items-center rounded-full hover:text-destructive"
                        aria-label={`Quitar ${k}`}
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </Badge>
                  ))}
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => fileRef.current?.click()}
                  >
                    <Upload className="mr-1 h-4 w-4" />{" "}
                    {reading ? "Leyendo…" : "Adjuntar JSON"}
                  </Button>
                  <input
                    ref={fileRef}
                    id="supervisor-files"
                    type="file"
                    accept="application/json,.json"
                    multiple
                    className="hidden"
                    onChange={(e) => handleFiles(e.target.files)}
                  />
                </div>
                {fileError && (
                  <p role="alert" className="text-sm font-semibold">
                    {fileError}
                  </p>
                )}
                {truncated && (
                  <p role="status" className="text-sm font-semibold">
                    Una fuente supera el límite de contexto. Dividila para
                    evitar que se omitan datos.
                  </p>
                )}
              </div>

              <div className="space-y-2 md:col-span-2 md:grid md:grid-cols-[1fr_2fr] md:items-end md:gap-4">
                <div className="space-y-2">
                  <Label htmlFor="supervisor-objective">
                    Objetivo de la auditoría
                  </Label>
                  <Select
                    value={form.defaultObjective || "none"}
                    onValueChange={(v) =>
                      setForm((f) => ({
                        ...f,
                        defaultObjective: v === "none" ? "" : v,
                      }))
                    }
                  >
                    <SelectTrigger id="supervisor-objective">
                      <SelectValue placeholder="Ninguno" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">
                        Sin objetivo específico
                      </SelectItem>
                      {OBJECTIVES.map((o) => (
                        <SelectItem key={o.key} value={o.key}>
                          {o.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <p className="rounded-2xl bg-muted/60 px-4 py-3 text-sm">
                  {form.knowledgeBase.trim() ||
                  attachedKeys.length ||
                  form.flujoId
                    ? "Elegí qué observar con más atención. Podés ajustar estos criterios en cada auditoría."
                    : "Podés revisar la experiencia del cliente. Para contrastar una promesa, agregá la política o el dato que la respalda."}
                </p>
              </div>
              <fieldset className="min-w-0 space-y-2 md:col-span-2">
                <legend className="font-bold">Aspectos a revisar</legend>
                <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {EMPHASIS_OPTIONS.map((opt) => (
                    <label
                      key={opt.key}
                      className="flex cursor-pointer items-start gap-3 rounded-2xl border p-3 text-sm has-[[data-state=checked]]:border-transparent has-[[data-state=checked]]:bg-secondary has-[[data-state=checked]]:text-secondary-foreground focus-within:ring-2 focus-within:ring-ring"
                    >
                      <Checkbox
                        className="mt-0.5 size-5 shrink-0 border-current"
                        aria-label={opt.label}
                        aria-describedby={`criterion-${opt.key}`}
                        checked={form.defaultEmphasis.includes(opt.key)}
                        onCheckedChange={() => toggleEmphasis(opt.key)}
                      />
                      <span>
                        <strong>{opt.label}</strong>
                        <span
                          id={`criterion-${opt.key}`}
                          className="mt-0.5 block"
                        >
                          {opt.question}
                        </span>
                      </span>
                    </label>
                  ))}
                </div>
              </fieldset>

              <div className="space-y-2 md:col-span-2">
                <Label htmlFor="supervisor-criteria">
                  Preguntas y criterios de revisión
                </Label>
                <p className={help}>
                  Esta instrucción orienta la evaluación de cada respuesta.
                  Podés ajustarla en Nueva auditoría.
                </p>
                <Textarea
                  id="supervisor-criteria"
                  rows={5}
                  value={form.defaultFreeText}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, defaultFreeText: e.target.value }))
                  }
                  placeholder="Algo específico de tu negocio en lo que quieras que se enfoque…"
                />
              </div>
            </fieldset>
            {saveError && (
              <p role="alert">
                No se pudo guardar. Revisá los permisos del proyecto y volvé a
                intentar. Conservamos tu borrador.
              </p>
            )}
            <div className="sticky bottom-0 z-10 flex flex-wrap justify-end gap-2 border-t bg-card py-3">
              <Button variant="ghost" onClick={closeDraft} disabled={busy}>
                Cancelar
              </Button>
              {onReturn && (
                <p className="mr-auto self-center text-sm">
                  Al guardar, volvés a la auditoría con este supervisor.
                </p>
              )}
              <Button
                onClick={save}
                disabled={busy || !form.name.trim()}
                aria-busy={saving}
              >
                {saving
                  ? "Guardando…"
                  : editingId
                    ? "Guardar cambios"
                    : "Crear supervisor"}
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : (
        <>
          {savedProject === projectId && initialProject === projectId && (
            <p
              role="status"
              className="rounded-2xl bg-secondary p-4 font-semibold text-secondary-foreground"
            >
              Supervisor guardado. Volvé a Nueva auditoría y actualizá la lista
              de supervisores.
            </p>
          )}
          {supervisorsQuery.isLoading ? (
            <p role="status">Cargando supervisores…</p>
          ) : (
            supervisors.length > 0 && (
              <section
                aria-label="Supervisores del proyecto"
                className="grid gap-4 md:grid-cols-2 xl:grid-cols-3"
              >
                {supervisors.map((s) => (
                  <Card key={s.id} className="flex flex-col gap-3 p-5">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <h2 className="min-w-0 flex-1 text-xl font-bold">
                        {s.name}
                      </h2>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => remove(s)}
                        disabled={busy}
                        aria-label={`Eliminar ${s.name}`}
                      >
                        <Trash2 aria-hidden />
                      </Button>
                    </div>
                    <p className={help}>
                      {s.flujoName || "Sin flujo"} ·{" "}
                      {OBJECTIVES.find((o) => o.key === s.defaultObjective)
                        ?.label || "Sin objetivo"}
                    </p>
                    <div className={controls}>
                      {s.knowledgeBase && (
                        <Badge variant="secondary">Manual</Badge>
                      )}
                      {s.attachedKeys.map((key) => (
                        <Badge
                          key={key}
                          variant="outline"
                          className="max-w-full"
                        >
                          {key}.json
                        </Badge>
                      ))}
                      {!s.attachedKeys.length && (
                        <span className={help}>Sin archivos de referencia</span>
                      )}
                    </div>
                    <p className={help}>
                      {s.defaultEmphasis
                        ?.map(
                          (key) =>
                            EMPHASIS_OPTIONS.find((opt) => opt.key === key)
                              ?.label ?? key,
                        )
                        .join(" · ") || "Sin énfasis adicional"}
                    </p>
                    <Button
                      className="mt-auto self-start"
                      variant="outline"
                      onClick={() => startDraft(s)}
                      disabled={busy}
                      aria-label={`Editar ${s.name}`}
                    >
                      <Pencil aria-hidden /> Editar
                    </Button>
                  </Card>
                ))}
              </section>
            )
          )}

          <section
            aria-label="Cómo funciona el supervisor"
            className="grid gap-3 md:grid-cols-3"
          >
            <Card className="space-y-2 border-transparent bg-brand-ink p-5 text-white">
              <BookOpenCheck className="size-6 text-primary" aria-hidden />
              <h2 className="text-lg font-bold">Reglas del agente</h2>
              <p className="text-sm text-white/85">
                Definí un supervisor por canal o política. Vinculá el flujo del
                bot y el manual vigente.
              </p>
            </Card>
            <Card className="space-y-2 border-transparent bg-secondary p-5 text-secondary-foreground">
              <ScanSearch className="size-6" aria-hidden />
              <h2 className="text-lg font-bold">Señales del cliente</h2>
              <p className="text-sm">
                Revisá si la respuesta resolvió el pedido, si hubo frustración o
                si quedó una compra pendiente.
              </p>
            </Card>
            <Card className="space-y-2 border-transparent bg-primary p-5 text-primary-foreground">
              <ClipboardCheck className="size-6" aria-hidden />
              <h2 className="text-lg font-bold">Revisión del equipo</h2>
              <p className="text-sm">
                Contrastá cada hallazgo con el mensaje y la política. Usá el
                Kanban para asignar el seguimiento.
              </p>
            </Card>
          </section>
          <section aria-labelledby="industry-guides" className="space-y-3">
            <h2 id="industry-guides" className="text-xl font-bold">
              {supervisors.length
                ? "Crear desde una guía"
                : "Elegí una guía para empezar"}
            </h2>
            <p className={help}>
              Cada guía propone preguntas y criterios editables. Los ejemplos
              son ficticios y quedan fuera de tus fuentes.
            </p>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {guides.map((guide) => (
                <Card key={guide.title} className="flex flex-col gap-3 p-5">
                  <div className={controls}>
                    <span className="rounded-2xl bg-secondary p-3 text-secondary-foreground">
                      <guide.icon aria-hidden className="size-5" />
                    </span>
                    <h3 className="text-lg font-bold">{guide.title}</h3>
                  </div>
                  <p className="font-semibold">{guide.question}</p>
                  <p className={help}>{guide.source}</p>
                  <details className="mb-1 text-sm">
                    <summary className="cursor-pointer py-3 font-semibold">
                      Ver ejemplo y criterio
                    </summary>
                    <div className="space-y-2">
                      <p>{guide.criterion}</p>
                      <div className="rounded-xl bg-muted p-3">
                        <p className="font-bold">{guide.file}</p>
                        <code className="text-xs">{guide.json}</code>
                      </div>
                      <p>{guide.example}</p>
                    </div>
                  </details>
                  <Button
                    variant="outline"
                    className="mt-auto self-start"
                    disabled={busy}
                    onClick={() => startDraft(undefined, guide)}
                    aria-label={`Usar guía de ${guide.title}`}
                  >
                    Usar guía <ArrowRight aria-hidden />
                  </Button>
                </Card>
              ))}
            </div>
          </section>
          {!onReturn && (
            <Card className="grid items-center gap-4 p-5 lg:grid-cols-[1fr_auto]">
              <div className="space-y-2">
                <h2 className="text-xl font-bold">Del supervisor al reporte</h2>
                <p className={help}>
                  En {selectedLabel}, seleccioná conversaciones y pulsá Auditar.
                  Elegí el supervisor y confirmá el envío al proveedor. Después,
                  abrí el reporte o el Kanban.
                </p>
              </div>
              <div className="flex flex-wrap gap-2 lg:flex-col">
                <Button asChild variant="secondary">
                  <Link href={base + "?tab=conversaciones"}>
                    Elegir conversaciones <ArrowRight aria-hidden />
                  </Link>
                </Button>
                <Button asChild variant="outline">
                  <Link href={base + "?tab=auditorias"}>Ver auditorías</Link>
                </Button>
              </div>
            </Card>
          )}
        </>
      )}
    </div>
  );
}
