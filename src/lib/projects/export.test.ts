import { afterEach, expect, it, vi } from "vitest";
import { makeConversationStub } from "./empty";
import { downloadAuditCsv, downloadAuditJson } from "./export";
import type { Audit } from "./types";

vi.mock("@/lib/api", () => ({ authHeader: vi.fn() }));
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it("deja vacíos los indicadores no evaluados y conserva el dato observado en ambas listas", async () => {
  const chat = makeConversationStub({ id: "c", contactName: "Ana", score: 0 });
  chat.evaluation.topic = "Precio";
  const audit: Audit = {
    id: "a",
    name: "Control",
    provider: "reglas-local",
    status: "active",
    errorMessage: null,
    conversationCount: 1,
    evaluatedCount: 1,
    createdAt: "2026-12-14",
    emphasis: [],
    freeText: "",
    report: {
      total: 1,
      satisfaction: { satisfecho: 0, neutral: 0, insatisfecho: 0 },
      failing: [chat],
      conversations: [chat],
      suggestions: [],
    },
  };
  const blobs: Blob[] = [];
  vi.stubGlobal("URL", {
    createObjectURL: (blob: Blob) => {
      blobs.push(blob);
      return "blob:test";
    },
    revokeObjectURL: vi.fn(),
  });
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
  function read(blob: Blob) {
    return new Promise<string>((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.readAsText(blob);
    });
  }
  downloadAuditJson(audit);
  downloadAuditCsv(audit);
  const data = JSON.parse(await read(blobs[0]));
  for (const key of ["failing", "conversations"]) {
    expect(data.report[key][0].evaluation).toMatchObject({
      resolution: null,
      satisfaction: null,
      tone: null,
      frustration: null,
      escalated: null,
      efficiency: null,
      scopeViolation: null,
      topic: "Precio",
    });
  }
  expect((await read(blobs[1])).split("\n")[1]).toContain("Ana,Precio,,,,,,0,");
  expect(chat.evaluation.satisfaction).toBe(0);
  downloadAuditJson({ ...audit, provider: "deepseek" });
  expect(JSON.parse(await read(blobs[2])).report).toEqual(audit.report);
});
