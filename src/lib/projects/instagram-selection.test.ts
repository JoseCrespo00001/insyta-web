import { expect, it } from "vitest";
import { makeConversationStub } from "./empty";
import { instagramSelection } from "./instagram-selection";

const header = "caso_id,carpeta,conversation_id,cliente_sintetico,escenario";
const row = "caso,dir,ig-1,José Pérez,dato";
const chats = [
  {
    ...makeConversationStub({ id: "a", contactName: "José Pérez" }),
    platform: "instagram",
  },
  {
    ...makeConversationStub({ id: "b", contactName: "Ana" }),
    platform: "whatsapp",
  },
];

it.each([
  [header],
  [header + ",resultado_esperado\n" + row + ",esperado"],
  [header + "\n" + row + "\n" + row],
  [header + "\n" + row + "\notro,dir,ig-2,Ana,dato"],
  [header + "\n" + row.replace("José Pérez", "José")],
  [header + "\n" + row.replace("José Pérez", "Jose Perez")],
])(
  "descarta la lista completa si no es de selección o hay coincidencias inválidas %#",
  (csv) => {
    expect(() => instagramSelection(csv, chats)).toThrow();
  },
);
