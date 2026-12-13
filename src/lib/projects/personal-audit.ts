import referenceData from "./personal-reference.json";

export type PersonalReference = {
  version: string;
  /** Indicador descriptivo de demora. No representa un SLA. */
  hours: number;
  /** Dato ficticio para el control A/B. */
  workshopCode?: string | null;
};

export const personalReference = Object.freeze(referenceData);

export type PersonalResult = {
  messages: number;
  questions: number;
  replied: number;
  late: number;
  tone: "cordial" | "tenso" | "mixto" | "indeterminado";
  satisfaction: "positiva" | "negativa" | "mixta" | "indeterminada";
  fact: "coincide" | "contradicción" | "sin referencia" | "no aplica";
  evidence: { turn: number; reason: string }[];
};

type Message = { role: string; content: string; timestamp: string };

function normalize(text: string) {
  return text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();
}

function instant(timestamp: string) {
  // No depender del huso horario del navegador para calcular las demoras.
  return /T\d{2}:\d{2}.*(?:Z|[+-]\d{2}:?\d{2})$/i.test(timestamp)
    ? Date.parse(timestamp)
    : NaN;
}

const cordial =
  /\b(?:buenos dias|buenas tardes|buenas noches|por favor|con gusto|muchas gracias|un placer|de nada)\b/;
const tense =
  /\b(?:dejame en paz|ya te dije|no me molestes|me tenes hart[oa]|basta de insistir|no insistas)\b/;
// Fórmulas explícitas en primera persona o sobre la respuesta. Una cortesía
// por sí sola, una pregunta o el silencio no prueban satisfacción.
const positive =
  /^(?:(?:estoy|quede) (?:muy )?(?:satisfech[oa]|conforme)|me (?:sirvio|ayudo)|me resolviste (?:la duda|el problema)|eso era lo que necesitaba|quedo resuelto)$/;
const negative =
  /^(?:(?:estoy|quede) (?:muy )?(?:insatisfech[oa]|disconforme)|no (?:estoy|quede) (?:satisfech[oa]|conforme)|no me (?:sirvio|ayudo)|no me resolviste (?:la duda|el problema)|no quedo resuelto)$/;

function reaction(text: string) {
  let good = false;
  let bad = false;
  for (const clause of text.split(/[,.!¡;\n]+/)) {
    good ||= positive.test(clause.trim());
    bad ||= negative.test(clause.trim());
  }
  return { good, bad };
}

/**
 * Entrada en orden del chat. Se cuentan turnos de preguntas, no signos.
 * Una respuesta indica que la cuenta intervino, sin afirmar que resolvió.
 * La evidencia solo señala posiciones originales (desde 1) y motivos fijos.
 */
export function analyzePersonal(
  messages: Message[],
  reference: PersonalReference = personalReference,
): PersonalResult {
  const result: PersonalResult = {
    messages: messages.length,
    questions: 0,
    replied: 0,
    late: 0,
    tone: "indeterminado",
    satisfaction: "indeterminada",
    fact: "no aplica",
    evidence: [],
  };
  const code = reference.workshopCode?.trim().toUpperCase();
  const threshold = reference.hours * 3_600_000;
  let waiting: { turn: number; time: number } | undefined;
  let afterReply = false;
  let friendly = false;
  let tenseSignal = false;
  let satisfied = false;
  let dissatisfied = false;

  for (const [index, message] of messages.entries()) {
    const turn = index + 1;
    const text = normalize(message.content);
    if (
      !text ||
      /^(?:liked a message|reacted .* to your message|le gusto un mensaje|reacciono .* a tu mensaje)[.!]?$/.test(
        text,
      )
    )
      continue;
    // Instagram incluye parámetros de seguimiento. El signo de la URL
    // no expresa una pregunta, pero un enlace sí puede ser una respuesta.
    const prose = text.replace(/(?:https?:\/\/|www\.)\S+/gu, " ").trim();
    const record = (reason: string) => result.evidence.push({ turn, reason });

    if (message.role === "user") {
      if (afterReply && !/[¿?]/.test(prose)) {
        const { good, bad } = reaction(prose);
        if (good)
          record("Valoración positiva explícita posterior a una respuesta.");
        if (bad)
          record("Valoración negativa explícita posterior a una respuesta.");
        satisfied ||= good;
        dissatisfied ||= bad;
      }
      if (!waiting && /[¿?]/.test(prose) && /[\p{L}\p{N}]/u.test(prose)) {
        waiting = { turn, time: instant(message.timestamp) };
        result.questions++;
        record("Comienzo de un turno entrante con pregunta.");
        afterReply = false;
      }
      continue;
    }
    if (message.role !== "assistant" && message.role !== "bot") continue;

    if (waiting) {
      result.replied++;
      const elapsed = instant(message.timestamp) - waiting.time;
      if (
        !Number.isFinite(elapsed) ||
        elapsed < 0 ||
        !Number.isFinite(threshold) ||
        threshold <= 0
      ) {
        record("Primera respuesta con demora no verificable.");
      } else if (elapsed > threshold) {
        result.late++;
        record("Primera respuesta después del intervalo orientativo.");
      } else {
        record("Primera respuesta dentro del intervalo orientativo.");
      }
      waiting = undefined;
    }
    afterReply = true;
    if (cordial.test(prose)) {
      friendly = true;
      record("Expresión cordial de la cuenta.");
    }
    if (tense.test(prose)) {
      tenseSignal = true;
      record("Expresión de tensión de la cuenta.");
    }

    // Único enunciado ficticio admitido. No extraer secretos o códigos reales
    // de otras frases ni evaluar preguntas o datos del interlocutor.
    const literal = /^la clave del taller es (lima|lila)[.!]?$/.exec(text);
    if (literal) {
      if (!code || !/^(LIMA|LILA)$/.test(code)) {
        result.fact = "sin referencia";
        record("Falta una referencia válida para el control sintético.");
      } else if (literal[1].toUpperCase() !== code) {
        result.fact = "contradicción";
        record("El dato de control contradice la referencia.");
      } else {
        if (result.fact === "no aplica") result.fact = "coincide";
        record("El dato de control coincide con la referencia.");
      }
    }
  }

  if (waiting) {
    result.evidence.push({
      turn: waiting.turn,
      reason: "Sin respuesta observada en el tramo disponible.",
    });
  }
  if (friendly) result.tone = tenseSignal ? "mixto" : "cordial";
  else if (tenseSignal) result.tone = "tenso";
  if (satisfied) result.satisfaction = dissatisfied ? "mixta" : "positiva";
  else if (dissatisfied) result.satisfaction = "negativa";
  return result;
}
