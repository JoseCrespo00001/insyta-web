"use client";

import { useState } from "react";
import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { triggerDownload } from "@/lib/projects/export";
import { slugify } from "@/lib/format";
import type { GuideSection } from "./guide";

const sides = ["before", "after"] as const;
const labels = { before: "Antes", after: "Después" };
const empty = () => ({ text: "", result: "" });
function scenario(question: string) {
  return { question, before: empty(), after: empty() };
}
type Scenario = ReturnType<typeof scenario>;

function summary(rows: Scenario[]) {
  const pairs = rows.filter(
    (r) =>
      r.question.trim() &&
      sides.every(
        (k) => r[k].text.trim() && ["Cumple", "Falla"].includes(r[k].result),
      ),
  );
  const errors = (k: (typeof sides)[number]) =>
    pairs.filter((r) => r[k].result === "Falla").length;
  const regressed = pairs.filter(
    (r) => r.before.result === "Cumple" && r.after.result === "Falla",
  ).length;
  const missing = rows.length - pairs.length;
  return [
    pairs.length
      ? `Fallos antes · ${errors("before")} de ${pairs.length}   /   Después · ${errors("after")} de ${pairs.length}`
      : "Pendiente de comparar",
    pairs.length ? `Casos que empeoraron · ${regressed}` : "",
    `Sin comparar · ${missing} de ${rows.length}`,
  ].filter(Boolean);
}

export function Comparison({
  auditId,
  section,
}: {
  auditId: string;
  section: GuideSection;
}) {
  const instructions = section.origin === "Sugerencia de la auditoría";
  const [rows, setRows] = useState(() =>
    section.cases.map((question) => scenario(instructions ? "" : question)),
  );
  const [index, setIndex] = useState(0);
  const row = rows[index];
  const stats = summary(rows);
  function change(patch: Partial<Scenario>) {
    setRows(rows.map((r, i) => (i === index ? { ...r, ...patch } : r)));
  }
  function download() {
    const body = [
      "Comparación manual · " + section.title,
      "Auditoría " + auditId,
      "Instrucción propuesta · " + section.prompt,
      "Criterio · " + section.test,
      ...stats,
      "Solo se cuentan pares con dos respuestas y dos veredictos evaluables. El resultado describe estos casos.",
      ...rows.flatMap((r, i) => [
        "",
        `Consulta ${i + 1} · ${r.question.trim() || "Sin consulta"}`,
        ...sides.map(
          (k) =>
            labels[k] +
            " · " +
            (r[k].result || "Pendiente") +
            "\n" +
            (r[k].text.trim() || "Sin respuesta registrada"),
        ),
      ]),
    ]
      .join("\n")
      .replace(/(?:\d[\s.-]*){21}\d/g, "[cuenta omitida]");
    triggerDownload(
      "comparacion-" + auditId + "-" + slugify(section.title) + ".txt",
      body,
      "text/plain;charset=utf-8",
    );
  }
  return (
    <details className="min-w-0 border-t text-sm">
      <summary className="cursor-pointer py-3 font-bold">
        Comparar antes y después
      </summary>
      <div className="space-y-3 pb-2">
        <p>
          Probá la misma consulta con ambas versiones del bot. Mantené las
          fuentes y los parámetros. Pegá las respuestas nuevas y evaluá cada una
          con el criterio de arriba.
        </p>
        <div
          className="flex flex-wrap gap-2"
          role="group"
          aria-label="Casos de prueba"
        >
          {rows.map((r, i) => (
            <Button
              key={i}
              size="pill"
              variant={i === index ? "secondary" : "outline"}
              aria-pressed={i === index}
              className="px-4"
              onClick={() => setIndex(i)}
            >
              Caso {i + 1}
            </Button>
          ))}
        </div>
        <label className="block font-bold">
          Consulta de prueba
          <Textarea
            value={row.question}
            placeholder={instructions ? section.cases[index] : undefined}
            className="mt-1 min-h-16 font-normal"
            onChange={(e) =>
              change({
                question: e.target.value,
                before: { ...row.before, result: "" },
                after: { ...row.after, result: "" },
              })
            }
          />
        </label>
        <div className="grid gap-3 [grid-template-columns:repeat(auto-fit,minmax(min(100%,14rem),1fr))]">
          {sides.map((k) => (
            <div key={k} className="min-w-0 space-y-2">
              <label className="block font-bold">
                {labels[k]}
                <Textarea
                  className="mt-1 font-normal"
                  placeholder="Pegá la respuesta del bot"
                  value={row[k].text}
                  onChange={(e) =>
                    change({ [k]: { text: e.target.value, result: "" } })
                  }
                />
              </label>
              <select
                className="h-11 w-full rounded-full border border-input bg-background px-3 font-semibold disabled:opacity-60"
                aria-label={"Evaluación · " + labels[k]}
                disabled={!row.question.trim() || !row[k].text.trim()}
                value={row[k].result}
                onChange={(e) =>
                  change({ [k]: { ...row[k], result: e.target.value } })
                }
              >
                <option value="">Sin evaluar</option>
                <option>Cumple</option>
                <option>Falla</option>
                <option>Sin evidencia</option>
              </select>
            </div>
          ))}
        </div>
        <div
          aria-live="polite"
          className="rounded-2xl bg-muted p-3 tabular-nums"
        >
          {stats.map((line) => (
            <p key={line} className="first:font-bold">
              {line}
            </p>
          ))}
        </div>
        <p className="text-muted-foreground">
          Revisión manual. Solo se cuentan pares evaluables. Descargá los
          resultados antes de cambiar de auditoría o salir. Las respuestas no se
          guardan en Insyta.
        </p>
        <Button
          variant="outline"
          size="pill"
          className="max-w-full px-3"
          onClick={download}
        >
          <Download aria-hidden />
          Descargar comparación
        </Button>
      </div>
    </details>
  );
}
