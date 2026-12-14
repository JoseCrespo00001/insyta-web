import { fireEvent, render, screen, within } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import type { Audit } from "@/lib/projects/types";
import { makeConversationStub } from "@/lib/projects/empty";
import { ResumenTab } from "./resumen-tab";

const latest: Audit = {
  id: "audit_1",
  name: "Cambios",
  createdAt: "2026-12-01",
  status: "active",
  flujoId: "",
  flujoName: "",
  conversationCount: 4,
  evaluatedCount: 4,
  emphasis: [],
  freeText: "",
  errorMessage: null,
  report: {
    total: 4,
    avgScore: 0,
    satisfaction: { satisfecho: 1, neutral: 0, insatisfecho: 1 },
    resolution: {
      assessed: 2,
      resolved: 0,
      legitimate: 4,
      pct: 0,
      correctlyRejected: 0,
    },
    conversations: [],
    failing: [],
    suggestions: [],
  },
};
it("enlaza las métricas y abre la última auditoría sin mezclar los denominadores", () => {
  const onNav = vi.fn(),
    open = vi.fn();
  render(
    <ResumenTab
      audits={[
        latest,
        { ...latest, id: "prev", name: "Otro", status: "archived" },
      ]}
      conversations={[]}
      flujos={[]}
      onNavigate={onNav}
      onOpenAudit={open}
    />,
  );
  for (const label of ["Ver conversaciones", "Ver auditorías", "Ver flujos"])
    fireEvent.click(screen.getByRole("button", { name: label }));
  expect(onNav.mock.calls).toEqual([
    ["conversaciones"],
    ["auditorias"],
    ["flujos"],
  ]);
  const region = within(
    screen.getByRole("region", { name: "Última auditoría" }),
  );
  expect(region.getByText("0 de 2 evaluables")).toBeVisible();
  expect(region.getByText("2 conversaciones")).toBeVisible();
  expect(region.getByText(/4 conversaciones/)).toBeVisible();
  expect(region.getByText("Puntaje").parentElement).toHaveTextContent(
    "Puntaje 0",
  );
  fireEvent.click(
    region.getByRole("button", { name: "Ver reporte de Cambios" }),
  );
  expect(open).toHaveBeenCalledWith(latest.id);
  expect(screen.getByText("Archivada")).toBeVisible();
});
it("mantiene ataques y ausencias visibles sin representar porcentajes ficticios", () => {
  const run = {
    ...latest,
    report: {
      ...latest.report,
      avgScore: null,
      satisfaction: { satisfecho: 0, neutral: 0, insatisfecho: 0 },
      adversarial: { total: 1, repelled: 0, ceded: 1, byType: {} },
      resolution: {
        assessed: 0,
        resolved: 0,
        legitimate: 3,
        pct: null,
        correctlyRejected: 0,
      },
    },
  };
  render(<ResumenTab audits={[run]} onOpenAudit={vi.fn()} />);
  expect(screen.getByText("1 ataque")).toBeVisible();
  expect(screen.getByText("Sin casos evaluables")).toBeVisible();
  expect(screen.getByText("Sin puntaje")).toBeVisible();
  expect(screen.getByText("Sin datos de satisfacción.")).toBeVisible();
  expect(screen.queryByText(/%/)).toBeNull();
});
it.each([
  {
    name: "cobertura parcial",
    resolution: { legitimate: 4, assessed: 2, resolved: 1, pct: 50 },
    coverage: "1 de 2 evaluables",
    percentage: "50 %",
    withoutEvidence: "2 sin evidencia de resolución",
  },
  {
    name: "cero evaluables",
    resolution: { legitimate: 4, assessed: 0, resolved: 0, pct: null },
    coverage: "Sin casos evaluables",
    percentage: null,
    withoutEvidence: "4 sin evidencia de resolución",
  },
  {
    name: "auditoría histórica",
    resolution: { legitimate: 4, resolved: 1, pct: 25 },
    coverage: "1 de 4 evaluables",
    percentage: "25 %",
    withoutEvidence: null,
  },
])("explica la resolución con $name", ({ resolution, coverage, percentage, withoutEvidence }) => {
  const run: Audit = {
    ...latest,
    report: {
      ...latest.report,
      satisfaction: { satisfecho: 0, neutral: 0, insatisfecho: 0 },
      resolution: { correctlyRejected: 0, ...resolution },
    },
  };
  render(<ResumenTab audits={[run]} onOpenAudit={vi.fn()} />);
  const region = within(screen.getByRole("region", { name: "Última auditoría" }));
  expect(region.getByRole("heading", { name: "Resolución" })).toBeVisible();
  expect(region.getByRole("button", { name: "Ver reporte de Cambios" })).toBeVisible();
  expect(region.getByText(coverage)).toBeVisible();
  if (withoutEvidence) {
    expect(region.getByText(withoutEvidence)).toBeVisible();
  } else {
    expect(region.queryByText(/sin evidencia de resolución/i)).toBeNull();
  }
  if (percentage) {
    expect(region.getByText(percentage)).toBeVisible();
  } else {
    expect(region.queryByText(/%/)).toBeNull();
  }
});
it("distingue progreso, fallo y resultados de una corrida anterior", () => {
  const open = vi.fn();
  render(
    <ResumenTab
      audits={[
        { ...latest, status: "running", evaluatedCount: 2 },
        {
          ...latest,
          id: "fail",
          status: "failed",
          errorMessage: "Revisá el proveedor",
        },
      ]}
      onOpenAudit={open}
    />,
  );
  expect(screen.getByRole("progressbar")).toHaveAttribute("value", "2");
  expect(screen.queryByText("Satisfacción")).toBeNull();
  expect(screen.getByText(/Revisá el proveedor/)).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Ver error de Cambios" }));
  expect(open).toHaveBeenCalledWith("fail");
});
it("solo ofrece importar o elegir chats con permisos y datos disponibles", () => {
  const base = { audits: [], onNavigate: vi.fn(), onOpenAudit: vi.fn() };
  const { rerender } = render(<ResumenTab {...base} conversations={[]} />);
  expect(screen.queryByText("Importar chats")).toBeNull();
  rerender(<ResumenTab {...base} canEdit />);
  expect(screen.queryByText("Importar chats")).toBeNull();
  rerender(<ResumenTab {...base} canEdit conversations={[]} />);
  fireEvent.click(screen.getByRole("button", { name: "Importar chats" }));
  expect(base.onNavigate).toHaveBeenCalledWith("conversaciones");
  const chat = makeConversationStub({
    id: "c",
    externalId: "c",
    contactName: "Cliente",
    preview: "",
    score: null,
  });
  rerender(<ResumenTab {...base} canEdit conversations={[chat]} />);
  expect(
    screen.getByRole("button", { name: "Elegir conversaciones" }),
  ).toBeVisible();
});
