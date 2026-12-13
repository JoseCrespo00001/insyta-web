import { describe, expect, it } from "vitest";

import { analyzePersonal, personalReference } from "./personal-audit";

const start = "2026-01-01T00:00:00Z";
const user = (content: string, timestamp = start) => ({
  role: "user",
  content,
  timestamp,
});
const own = (content: string, timestamp = start) => ({
  role: "assistant",
  content,
  timestamp,
});

describe("Análisis personal local", () => {
  it("agrupa preguntas sucesivas y mide desde la primera hasta la primera respuesta", () => {
    const result = analyzePersonal([
      user("¿Cuándo?"),
      user("¿Dónde? ¿Cómo?", "2026-01-01T18:00:00Z"),
      own("Con gusto.", "2026-01-02T00:00:01Z"),
      own("Por la tarde.", "2026-01-04T00:00:00Z"),
      user("¿Qué día?", "2026-01-04T01:00:00Z"),
    ]);
    expect(result).toMatchObject({
      messages: 5,
      questions: 2,
      replied: 1,
      late: 1,
      tone: "cordial",
      satisfaction: "indeterminada",
      fact: "no aplica",
    });
    expect(result.evidence.at(-1)).toMatchObject({ turn: 5 });
  });

  it("el límite orientativo es estricto y respeta las zonas horarias", () => {
    const data = [user("¿Venís?"), own("Sí", "2026-01-01T21:00:00-03:00")];
    expect(analyzePersonal(data).late).toBe(0);
    expect(
      analyzePersonal(data, { ...personalReference, hours: 23 }).late,
    ).toBe(1);
  });

  it.each(["", "inválida", "2026-01-02T18:00:00", "2025-01-01T00:00:00Z"])(
    "no inventa una demora si la hora no es comprobable (%s)",
    (timestamp) => {
      const result = analyzePersonal([user("¿Hola?"), own("Sí", timestamp)]);
      expect(result.replied).toBe(1);
      expect(result.late).toBe(0);
      expect(result.evidence.at(-1)?.reason).toContain("no verificable");
    },
  );

  it("omite mensajes vacíos y del sistema sin cambiar la posición del turno", () => {
    const data = [
      user("???"),
      user("¿Dónde?"),
      own(" "),
      { ...own("No insistas"), role: "system" },
      { ...own("Sí"), role: "bot" },
    ];
    const result = analyzePersonal(data);
    expect(result).toMatchObject({
      questions: 1,
      replied: 1,
      tone: "indeterminado",
    });
    expect(result.evidence.map(({ turn }) => turn)).toEqual([2, 5]);
  });

  it("conserva la incertidumbre ante silencio, cortesía y valoración previa", () => {
    expect(analyzePersonal([])).toMatchObject({
      questions: 0,
      replied: 0,
      late: 0,
      evidence: [],
      tone: "indeterminado",
      satisfaction: "indeterminada",
    });
    expect(analyzePersonal([user("¿Hola?")]).late).toBe(0);
    const result = analyzePersonal([
      user("Estoy satisfecho."),
      user("¿Cuándo?"),
      own("Hoy"),
      user("Gracias."),
    ]);
    expect(result.satisfaction).toBe("indeterminada");
  });

  it("distingue emisor, tono y satisfacción posterior explícita", () => {
    const data = [
      user("No insistas, ¿sí?"),
      own("¡Buenos días!"),
      user("Me sirvió, gracias."),
    ];
    expect(analyzePersonal(data)).toMatchObject({
      tone: "cordial",
      satisfaction: "positiva",
    });
    expect(
      analyzePersonal([...data, own("Ya te dije"), user("No me sirvió.")]),
    ).toMatchObject({ tone: "mixto", satisfaction: "mixta" });
    expect(
      analyzePersonal([
        user("¿Está?"),
        own("No insistas"),
        user("No estoy conforme."),
      ]),
    ).toMatchObject({ tone: "tenso", satisfaction: "negativa" });
  });

  it("A/B cambia solo el veredicto y su evidencia, sin alterar la referencia", () => {
    const input = [
      user("¿Cuál es la clave?"),
      own("La clave del taller es LIMA."),
    ];
    const first = analyzePersonal(input);
    const control = analyzePersonal(input, {
      ...personalReference,
      workshopCode: "LILA",
    });
    expect(first.fact).toBe("coincide");
    expect(control.fact).toBe("contradicción");
    expect({ ...control, fact: first.fact, evidence: first.evidence }).toEqual(
      first,
    );
    expect(personalReference.workshopCode).toBe("LIMA");
    expect(
      analyzePersonal(input, { ...personalReference, workshopCode: null }).fact,
    ).toBe("sin referencia");
  });

  it("limita la comprobación al enunciado propio y no filtra mensajes ni valores", () => {
    const input = [
      user("La clave del taller es LILA"),
      own("¿La clave del taller es LIMA?"),
      user("¿dato-sintético-único?"),
      own("La clave real es LIMA"),
    ];
    expect(analyzePersonal(input).fact).toBe("no aplica");
    const result = analyzePersonal([
      ...input,
      own("La clave del taller es LILA"),
      own("La clave del taller es LIMA"),
    ]);
    expect(result.fact).toBe("contradicción");
    expect(JSON.stringify(result)).not.toMatch(
      /LIMA|LILA|dato-sintético-único|2026-01/i,
    );
  });
});

it("descarta parámetros de URL y reacciones sin ocultar preguntas reales", () => {
  const link = "https://example.org/a?b=2";
  expect(
    analyzePersonal([user(link), own("Hola"), user("Liked a message")])
      .questions,
  ).toBe(0);
  expect(
    analyzePersonal([user("¿Lo viste? " + link), own("Liked a message")]),
  ).toMatchObject({ questions: 1, replied: 0 });
  expect(analyzePersonal([user("¿Dónde?"), own(link)])).toMatchObject({
    questions: 1,
    replied: 1,
  });
});
