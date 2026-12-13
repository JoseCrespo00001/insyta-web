// @vitest-environment node
import { describe, expect, it } from "vitest";
import { readInbox, selectInbox, inboxFile } from "./instagram";

const turn = (sender_name: string, timestamp_ms: number, content = "Hola") => ({
  sender_name,
  timestamp_ms,
  content,
});
function page(id: string, n: number, names: string[], messages: unknown[]) {
  const data = JSON.stringify({
    participants: names.map((name) => ({ name })),
    messages,
  });
  return {
    webkitRelativePath: `inbox/${id}/message_${n}.json`,
    size: data.length,
    text: async () => data,
  };
}

describe("Importación local de Instagram", () => {
  it("une páginas, mantiene repeticiones, decodifica y escapa el CSV", async () => {
    const people = ["Bot", "JosÃ©"];
    const a = page("directo", 1, people, [
      turn("Bot", 3000, 'Sí, "claro"\n🙂'),
      turn("JosÃ©", 2000),
    ]);
    const b = page("directo", 2, people, [turn("JosÃ©", 1000)]);
    const data = await readInbox([a, b]);
    expect(data.suggested).toBe("");
    const selected = selectInbox(data, "Bot", false);
    expect(selected.messages).toBe(3);
    const csv = await (await inboxFile(selected)).text();
    expect(csv).toContain('"José"');
    expect(csv).toContain('assistant,"Sí, ""claro""\n🙂"');
    expect(csv.match(/user,"Hola"/g)).toHaveLength(2);
    expect(csv.indexOf("01.000Z")).toBeLessThan(csv.indexOf("02.000Z"));
    expect(csv).toBe(
      await (
        await inboxFile(selectInbox(await readInbox([b, a]), "Bot", false))
      ).text(),
    );
    expect(csv).not.toContain("directo");
  });
  it("sugiere el único emisor común y deja los grupos a elección", async () => {
    const data = await readInbox([
      page("uno", 1, ["Bot", "A"], [turn("Bot", 1)]),
      page("dos", 1, ["B", "Bot", "C"], [turn("B", 2)]),
    ]);
    expect(data.suggested).toBe("Bot");
    expect(selectInbox(data, "Bot", false)).toMatchObject({
      messages: 1,
      groupCount: 1,
    });
    const both = selectInbox(data, "Bot", true);
    expect(both.selected).toHaveLength(2);
    expect(await (await inboxFile(both)).text()).toContain("[B] Hola");
    expect(selectInbox(data, "otro", true).uncertain).toBe(2);
  });
  it("omite adjuntos, turnos retirados, hilos ambiguos y páginas incompletas", async () => {
    const data = await readInbox([
      page(
        "sin-texto",
        1,
        ["A", "B"],
        [{ ...turn("A", 1), is_unsent: true }, turn("A", 2, "")],
      ),
      page("duplicado", 1, ["A", "A"], [turn("A", 1)]),
      page("falta", 2, ["A", "C"], [turn("C", 2)]),
    ]);
    expect(data).toMatchObject({ total: 3, incomplete: 1, skipped: 2 });
    const selection = selectInbox(data, "A", true);
    expect(selection).toMatchObject({ empty: 1, uncertain: 1, messages: 0 });
    await expect(inboxFile(selection)).rejects.toThrow("No hay");
  });
  it("rechaza carpetas equivocadas y versiones incompatibles", async () => {
    await expect(readInbox([])).rejects.toThrow("Elegí inbox");
    await expect(
      readInbox([page("x", 1, [], []), page("x", 1, [], [turn("A", 4)])]),
    ).rejects.toThrow("Dos versiones");
  });
});
