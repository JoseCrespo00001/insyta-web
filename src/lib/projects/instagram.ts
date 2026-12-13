// La carpeta queda en el navegador. Solo se envía el CSV confirmado al proyecto.
const MAX_JSON = 64 * 1024 ** 2;
const MAX_CSV = 50 * 1024 ** 2;
const header = "conversation_id,role,content,timestamp,contact_name\r\n";

type Turn = { sender: string; text: string; time: number };
type Thread = {
  path: string;
  participants: Set<string>;
  title: string;
  turns: Turn[];
  ambiguous: boolean;
};
type ExportFile = Pick<File, "webkitRelativePath" | "text" | "size">;
const decoder = new TextDecoder("utf-8", { fatal: true });

function clean(value: unknown) {
  if (typeof value !== "string") return "";
  let str = value.trim();
  if (/[\x80-\xff]/.test(str) && !/[^\x00-\xff]/.test(str)) {
    try {
      str = decoder.decode(Uint8Array.from(str, (ch) => ch.charCodeAt(0)));
    } catch {
      /* Ya estaba decodificado. */
    }
  }
  return str.normalize("NFC");
}

export async function readInbox(files: Iterable<ExportFile>) {
  const pages = new Map<string, Map<number, ExportFile>>();
  for (const file of files) {
    const match = file.webkitRelativePath.match(
      /(?:^|\/messages\/)inbox\/([^/]+)\/message_([1-9]\d*)\.json$/,
    );
    if (!match || [".", ".."].includes(match[1])) continue;
    if (file.size > MAX_JSON) throw new Error("Un JSON supera 64 MiB.");
    const parts = pages.get(match[1]) ?? new Map<number, ExportFile>();
    const number = Number(match[2]);
    const prior = parts.get(number);
    if (prior && (await prior.text()) !== (await file.text()))
      throw new Error(
        "Dos versiones del mismo chat. Elegí una sola exportación.",
      );
    parts.set(number, file);
    pages.set(match[1], parts);
  }
  if (!pages.size)
    throw new Error(
      "Elegí inbox con los archivos message_1.json de Instagram.",
    );
  const threads: Thread[] = [];
  const frequency = new Map<string, number>();
  let incomplete = 0,
    skipped = 0;
  for (const [path, parts] of pages) {
    if (Math.max(...parts.keys()) !== parts.size) {
      incomplete++;
      continue;
    }
    const participants = new Set<string>();
    const turns: Turn[] = [];
    let title = "",
      ambiguous = false;
    for (let i = parts.size; i > 0; i--) {
      let data;
      try {
        data = JSON.parse(await parts.get(i)!.text());
      } catch {
        throw new Error("No se pudo leer un JSON. Revisá la exportación.");
      }
      if (!Array.isArray(data?.messages) || !Array.isArray(data.participants))
        throw new Error("El formato del historial no coincide con Instagram.");
      title = clean(data.title) || title;
      const names = new Set<string>();
      for (const p of data.participants) {
        const name = clean(p?.name);
        if (!name || names.has(name)) ambiguous = true;
        if (name) {
          names.add(name);
          participants.add(name);
        }
      }
      for (const m of data.messages.reverse()) {
        const sender = clean(m?.sender_name);
        const text = clean(m?.content);
        const time = m?.timestamp_ms;
        if (sender) participants.add(sender);
        if (
          !sender ||
          m.is_unsent ||
          !text ||
          text.includes("\0") ||
          (text.length > 131072 && [...text].length > 131072) ||
          !Number.isSafeInteger(time) ||
          time <= 0 ||
          time >= 253402300800000
        ) {
          skipped++;
          continue;
        }
        turns.push({ sender, text, time });
      }
    }
    for (const name of participants)
      frequency.set(name, (frequency.get(name) ?? 0) + 1);
    threads.push({ path, participants, title, turns, ambiguous });
  }
  const senders = [...frequency].sort((a, b) => b[1] - a[1]);
  const suggested =
    senders.length &&
    senders[0][1] === pages.size &&
    senders[0][1] > (senders[1]?.[1] ?? 0)
      ? senders[0][0]
      : "";
  return { threads, suggested, total: pages.size, incomplete, skipped };
}

export function selectInbox(
  inbox: Awaited<ReturnType<typeof readInbox>>,
  name: string,
  groups: boolean,
) {
  const owner = clean(name);
  let empty = 0,
    uncertain = 0,
    groupCount = 0,
    messages = 0;
  const selected: Thread[] = [];
  for (const chat of inbox.threads) {
    if (!chat.turns.length) {
      empty++;
      continue;
    }
    if (
      !chat.participants.has(owner) ||
      chat.participants.size < 2 ||
      (chat.ambiguous && chat.participants.size === 2)
    ) {
      uncertain++;
      continue;
    }
    if (chat.participants.size > 2) {
      groupCount++;
      if (!groups) continue;
    }
    selected.push(chat);
    messages += chat.turns.length;
  }
  return { owner, selected, messages, empty, uncertain, groupCount };
}

function quote(value: string) {
  return '"' + value.replaceAll('"', '""') + '"';
}

export async function inboxFile(selection: ReturnType<typeof selectInbox>) {
  if (!selection.selected.length)
    throw new Error("No hay conversaciones para importar.");
  const parts = [header];
  const utf8 = new TextEncoder();
  let bytes = header.length;
  for (const chat of selection.selected) {
    const raw = utf8.encode(selection.owner + "\0inbox/" + chat.path);
    const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", raw));
    const id =
      "ig-" +
      [...hash.slice(0, 12)]
        .map((n) => n.toString(16).padStart(2, "0"))
        .join("");
    const group = chat.participants.size > 2;
    const others = [...chat.participants].filter((p) => p !== selection.owner);
    const title = group ? "Grupo · " + (chat.title || id.slice(-6)) : others[0];
    const label = quote([...title.replaceAll("\0", "")].slice(0, 200).join(""));
    const turns = chat.turns.slice().sort((a, b) => a.time - b.time);
    for (const [i, turn] of turns.entries()) {
      const own = turn.sender === selection.owner;
      const text =
        group && !own ? "[" + turn.sender + "] " + turn.text : turn.text;
      if (
        text.includes("\0") ||
        (text.length > 131072 && [...text].length > 131072)
      )
        throw new Error(
          "Un mensaje grupal supera el límite. Probá solo con individuales.",
        );
      const row =
        [
          id,
          own ? "assistant" : "user",
          quote(text),
          new Date(turn.time).toISOString(),
          i ? "" : label,
        ].join(",") + "\r\n";
      bytes += utf8.encode(row).length;
      if (bytes > MAX_CSV)
        throw new Error(
          "La carga supera 50 MiB. Elegí una exportación de menor período.",
        );
      parts.push(row);
    }
  }
  return new File(parts, "instagram-inbox.csv", { type: "text/csv" });
}
