export const sources = [
  {
    key: "cbu_autorizados",
    id: "supervisor-cbu",
    label: "CBU de cobro autorizados",
    hint: "Uno por línea. Verificá la titularidad. Las personas con acceso al proyecto pueden leer los datos de cobro.",
  },
  {
    key: "pasos_obligatorios",
    id: "supervisor-steps",
    label: "Pasos obligatorios",
    hint: "Un paso por línea, en orden. Indicá en qué casos se exige cada uno.",
  },
] as const;

type Attachments = Record<string, unknown>;

type SourceKey = (typeof sources)[number]["key"];

function isDocument(value: unknown): value is Attachments {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

export function sourceFiles(data: Attachments, key: SourceKey) {
  return Object.keys(data).filter((file) => {
    const doc = data[file];
    return isDocument(doc) && Object.hasOwn(doc, key);
  });
}

// Un documento puede combinar estas listas con otros datos del negocio.
export function readSource(data: Attachments, key: SourceKey) {
  const files = sourceFiles(data, key);
  if (!files.length) return { value: "", conflict: "" };
  const doc = data[files[0]] as Attachments;
  const list = doc[key];
  if (
    files.length > 1 ||
    !Array.isArray(list) ||
    !list.length ||
    !list.every((item) => typeof item === "string" && !/[\r\n]/.test(item))
  ) {
    return { value: "", conflict: files.join(", ") };
  }
  return { value: list.join("\n"), conflict: "" };
}

export function writeSource(data: Attachments, key: SourceKey, value: string) {
  const next = { ...data };
  let file = sourceFiles(data, key)[0] ?? "proceso";
  if (Object.hasOwn(data, file) && !isDocument(data[file])) {
    let index = 2;
    do {
      file = "proceso_" + index++;
    } while (Object.hasOwn(data, file) && !isDocument(data[file]));
  }
  const previous = data[file];
  const doc = isDocument(previous) ? { ...previous } : {};
  if (value) doc[key] = value.split("\n");
  else delete doc[key];
  if (Object.keys(doc).length) next[file] = doc;
  else delete next[file];
  return next;
}

export function cleanSources(data: Attachments) {
  let result = data;
  for (const { key } of sources) {
    const { value, conflict } = readSource(data, key);
    if (conflict || !value) continue;
    const lines = value
      .split("\n")
      .map((item) => item.trim())
      .filter(Boolean);
    const normalized = key === "cbu_autorizados" ? [...new Set(lines)] : lines;
    result = writeSource(result, key, normalized.join("\n"));
  }
  return result;
}

// Como _format_source_of_truth en la API, cada documento se mide por
// separado, sin la lista de cuentas y en puntos de código Unicode.
export function sourceLimits(data: Attachments) {
  let truncated = false;
  let stepsError = "";
  for (const [file, raw] of Object.entries(cleanSources(data))) {
    const doc = isDocument(raw) ? { ...raw } : raw;
    const hasSteps =
      isDocument(doc) && Object.hasOwn(doc, "pasos_obligatorios");
    if (isDocument(doc)) delete doc.cbu_autorizados;
    const text = JSON.stringify(doc);
    if (text.length <= 4000) continue;
    if (!hasSteps) {
      truncated ||= text.length > 8000 || Array.from(text).length > 4000;
      continue;
    }
    const excess = Array.from(text).length - 4000;
    if (excess <= 0) continue;
    const amount = excess === 1 ? "1 carácter" : excess + " caracteres";
    stepsError = `${file}.json supera el límite de 4.000 caracteres. Acortá los pasos o quitá otros datos de ese archivo hasta reducir el JSON en ${amount}.`;
  }
  return { truncated, stepsError };
}

// Mismos ponderadores que app/services/validators/cbu.py, con el
// verificador de cada bloque incluido al final con peso 1.
function validBlock(block: string, weights: number[]) {
  const sum = weights.reduce(
    (total, weight, i) => total + Number(block[i]) * weight,
    0,
  );
  return sum % 10 === 0;
}

export function cbuError(value: string) {
  for (const [index, item] of value.split("\n").entries()) {
    const cbu = item.trim();
    if (!cbu) continue;
    if (!/^\d{22}$/.test(cbu)) {
      return `CBU en línea ${index + 1}. Ingresá 22 dígitos sin espacios ni guiones.`;
    }
    if (
      !validBlock(cbu.slice(0, 8), [7, 1, 3, 9, 7, 1, 3, 1]) ||
      !validBlock(cbu.slice(8), [3, 9, 7, 1, 3, 9, 7, 1, 3, 9, 7, 1, 3, 1])
    ) {
      return `CBU en línea ${index + 1}. Revisá los dígitos verificadores.`;
    }
  }
  return "";
}
