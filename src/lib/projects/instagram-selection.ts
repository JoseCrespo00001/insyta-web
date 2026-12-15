import type { Conversation } from "./types";

// Formato acotado de seleccion-defensa.csv. El listado de la API oculta
// external_id. Solo aceptamos coincidencias exactas y únicas de Instagram.
export function instagramSelection(csv: string, chats: Conversation[]) {
  const [header, ...rows] = csv
    .replace(/^\uFEFF/, "")
    .trimEnd()
    .split(/\r?\n/);
  if (
    header !== "caso_id,carpeta,conversation_id,cliente_sintetico,escenario" ||
    !rows.length
  )
    throw new Error(
      "Elegí el archivo seleccion-defensa.csv con al menos una fila.",
    );

  const byName = new Map<string, string | null>();
  for (const chat of chats) {
    if (chat.platform !== "instagram") continue;
    byName.set(chat.contactName, byName.has(chat.contactName) ? null : chat.id);
  }

  const selected = new Set<string>();
  for (const [index, row] of rows.entries()) {
    const fields = row.split(",");
    const line = "Fila " + (index + 2);
    if (fields.length !== 5 || row.includes('"') || !fields[3].trim())
      throw new Error(line + " inválida. Usá la lista original.");
    const id = byName.get(fields[3]);
    if (id === undefined)
      throw new Error(
        line + " sin coincidencia. Revisá el proyecto y la carga.",
      );
    if (id === null || selected.has(id))
      throw new Error(
        line + " con nombre repetido en la lista o en el proyecto.",
      );
    selected.add(id);
  }
  return selected;
}
