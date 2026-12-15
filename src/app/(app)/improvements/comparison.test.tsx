import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { triggerDownload } from "@/lib/projects/export";
import { Comparison } from "./comparison";
vi.mock("@/lib/projects/export", () => ({ triggerDownload: vi.fn() }));
const section = {
  title: "Stock",
  origin: "Borrador",
  problem: "Faltó stock",
  prompt: "Verificá stock.",
  test: "Pedir existencias.",
  cases: ["¿Queda?", "¿Y en M?"],
  evidence: [],
};
function fill(label: string, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}
function pair(a: string, b: string) {
  fill("Antes", "Original");
  fill("Después", "Cambio");
  fill("Evaluación · Antes", a);
  fill("Evaluación · Después", b);
}
it("compara los mismos casos, excluye pares incompletos y separa las regresiones", () => {
  render(<Comparison auditId="a1" section={section} />);
  fireEvent.click(screen.getByText("Comparar antes y después"));
  expect(screen.getByLabelText("Evaluación · Antes")).toBeDisabled();
  pair("Falla", "Cumple");
  expect(
    screen.getByText(/Fallos antes · 1 de 1 .*Después · 0 de 1/),
  ).toBeVisible();
  fireEvent.click(screen.getByText("Caso 2"));
  pair("Cumple", "Sin evidencia");
  expect(screen.getByText("Sin comparar · 1 de 2")).toBeVisible();
  fill("Evaluación · Después", "Falla");
  expect(screen.getByText("Casos que empeoraron · 1")).toBeVisible();
  fireEvent.click(screen.getByText("Descargar comparación"));
  const body = vi.mocked(triggerDownload).mock.calls[0][1];
  for (const t of [
    "a1",
    "¿Queda?",
    "¿Y en M?",
    "Cambio",
    "1 de 2",
    "Verificá stock.",
  ])
    expect(body).toContain(t);
  fill("Después", "Respuesta distinta");
  expect(screen.getByLabelText("Evaluación · Después")).toHaveValue("");
  fill("Consulta de prueba", "Nueva pregunta");
  expect(screen.getByLabelText("Evaluación · Antes")).toHaveValue("");
});

it("una consigna del informe no cuenta como consulta de prueba", () => {
  render(
    <Comparison
      auditId="a1"
      section={{
        ...section,
        origin: "Sugerencia de la auditoría",
        cases: ["Repetí la consulta original."],
      }}
    />,
  );
  fireEvent.click(screen.getByText("Comparar antes y después"));
  expect(screen.getByLabelText("Consulta de prueba")).toHaveValue("");
  fill("Antes", "Original");
  expect(screen.getByLabelText("Evaluación · Antes")).toBeDisabled();
  fill("Consulta de prueba", "¿Me reservás dos?");
  expect(screen.getByLabelText("Evaluación · Antes")).toBeEnabled();
});
