import * as React from "react";
import { FolderOpen, Instagram } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { inboxFile, readInbox, selectInbox } from "@/lib/projects/instagram";

export function InstagramImport({
  project,
  disabled,
  upload,
}: {
  project: string;
  disabled: boolean;
  upload: (file: File) => void;
}) {
  const [open, setOpen] = React.useState(false);
  const [inbox, setInbox] =
    React.useState<Awaited<ReturnType<typeof readInbox>>>();
  const [owner, setOwner] = React.useState("");
  const [groups, setGroups] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState("");
  const picker = React.useRef<HTMLInputElement>(null);
  const version = React.useRef(0);
  const selection = inbox && selectInbox(inbox, owner, groups);
  function reset(value: boolean) {
    version.current++;
    setOpen(value);
    setInbox(undefined);
    setOwner("");
    setError("");
    setBusy(false);
    setGroups(false);
  }
  React.useEffect(
    () => () => {
      version.current++;
    },
    [],
  );
  async function prepare(files?: File[]) {
    const request = ++version.current;
    setBusy(true);
    setError("");
    try {
      if (files) {
        setInbox(undefined);
        setGroups(false);
        const result = await readInbox(files);
        if (request !== version.current) return;
        setInbox(result);
        setOwner(result.suggested);
      } else if (selection) {
        const file = await inboxFile(selection);
        if (request !== version.current) return;
        upload(file);
        reset(false);
      }
    } catch (e) {
      if (request === version.current)
        setError(
          e instanceof Error && e.constructor === Error
            ? e.message
            : "No se pudo leer la carpeta. Volvé a seleccionarla.",
        );
    } finally {
      if (request === version.current) setBusy(false);
    }
  }
  return (
    <Dialog open={open} onOpenChange={reset}>
      <DialogTrigger asChild>
        <Button disabled={disabled}>
          <Instagram />
          Importar Instagram
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90dvh] w-[calc(100%-2rem)] overflow-y-auto rounded-3xl sm:rounded-3xl">
        <DialogHeader>
          <DialogTitle>Importar en {project}</DialogTitle>
          <DialogDescription>
            Elegí la carpeta inbox de tu exportación JSON. Seleccioná la carpeta
            completa, sin abrirla. El navegador prepara una vista previa.
          </DialogDescription>
        </DialogHeader>
        <input
          ref={picker}
          type="file"
          multiple
          {...{ webkitdirectory: "" }}
          hidden
          onChange={(event) => {
            const files = Array.from(event.target.files ?? []);
            event.target.value = "";
            if (files.length) void prepare(files);
          }}
        />
        <Button
          variant="outline"
          disabled={busy}
          onClick={() => picker.current?.click()}
        >
          <FolderOpen />
          {inbox ? "Cambiar carpeta" : "Elegir carpeta inbox"}
        </Button>
        {selection && inbox && (
          <>
            <label className="grid gap-2 text-sm font-medium">
              Tu nombre en Instagram
              <Input
                value={owner}
                onChange={(e) => setOwner(e.target.value)}
                disabled={busy}
                placeholder="Nombre exacto en el historial"
              />
            </label>
            <p className="text-sm text-muted-foreground">
              Tus mensajes se identificarán como respuestas del agente.
            </p>
            <div role="status" className="grid grid-cols-2 gap-2">
              {[
                [selection.selected.length, "conversaciones"],
                [selection.messages, "mensajes"],
              ].map(([n, label]) => (
                <div
                  key={label}
                  className="rounded-2xl bg-secondary p-3 text-secondary-foreground"
                >
                  <strong className="block text-2xl tabular-nums">
                    {Number(n).toLocaleString("es-AR")}
                  </strong>
                  {label}
                </div>
              ))}
            </div>
            {selection.groupCount > 0 && (
              <label className="flex min-h-11 items-center gap-3 text-sm">
                <input
                  type="checkbox"
                  checked={groups}
                  onChange={(e) => setGroups(e.target.checked)}
                  disabled={busy}
                />
                Incluir {selection.groupCount} grupos con texto
              </label>
            )}
            <p className="text-sm text-muted-foreground">
              {inbox.total} hilos encontrados · {selection.empty} sin texto ·{" "}
              {inbox.incomplete} incompletos · {selection.uncertain} sin autoría
              clara. Se omiten adjuntos, mensajes retirados y registros
              inválidos.
            </p>
            <p className="text-sm">
              Se guardan nombres y textos en el proyecto. Los chats ya
              importados se conservan sin cambios. Auditar es un paso aparte.
            </p>
          </>
        )}
        {error && (
          <p role="alert" className="text-sm">
            {error}
          </p>
        )}
        {busy ? (
          <p role="status">Preparando conversaciones…</p>
        ) : (
          selection && (
            <Button
              disabled={!selection.selected.length || disabled}
              onClick={() => void prepare()}
            >
              Importar {selection.selected.length} conversaciones
            </Button>
          )
        )}
      </DialogContent>
    </Dialog>
  );
}
