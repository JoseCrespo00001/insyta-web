import * as React from "react";
import { toast } from "sonner";
import type { Conversation } from "@/lib/projects/types";

function parseIds(raw: string | null): Set<string> {
  try {
    const ids: unknown = JSON.parse(raw ?? "[]");
    if (Array.isArray(ids))
      return new Set(ids.filter((id): id is string => typeof id === "string"));
  } catch {
    // Descartar datos corruptos.
  }
  return new Set();
}

// ProjectContent se monta por cuenta, organización, proyecto y permiso de edición.
export function useConversationMarks(
  scope: string | null,
  mark: "pinned" | "selected",
  rows: Conversation[] | null,
) {
  const storage = mark === "pinned" ? "localStorage" : "sessionStorage";
  const key = scope && `insyta:chats:${mark}:${scope}`;
  const [initial] = React.useState(() => {
    try {
      if (key) return parseIds(window[storage].getItem(key));
    } catch {
      // La grilla sigue funcionando en memoria si el navegador bloquea el acceso.
    }
    return new Set<string>();
  });
  const previous = React.useRef(initial);
  React.useEffect(() => {
    if (!key || !rows) return;
    const before = previous.current;
    const next = new Set(rows.filter((row) => row[mark]).map((row) => row.id));
    const added = [...next].filter((id) => !before.has(id));
    const removed = [...before].filter((id) => !next.has(id));
    if (!added.length && !removed.length) return;
    previous.current = next;
    try {
      const store = window[storage];
      // Aplicar solo los cambios de esta pestaña sobre las últimas fijaciones.
      let ids = next;
      if (mark === "pinned") {
        ids = parseIds(store.getItem(key));
        for (const id of added) ids.add(id);
        for (const id of removed) ids.delete(id);
      }
      if (ids.size) store.setItem(key, JSON.stringify([...ids]));
      else store.removeItem(key);
    } catch {
      toast.warning("No se pudo guardar el cambio. Se perderá al recargar.", {
        id: "conversation-storage",
      });
    }
  }, [key, mark, rows, storage]);
  return initial;
}
