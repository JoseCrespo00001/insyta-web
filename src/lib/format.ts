export function formatScore(value: number | null | undefined): string {
  if (value === null || value === undefined) return "—";
  return Math.round(value).toString();
}

export function scoreColor(value: number | null | undefined): string {
  if (value === null || value === undefined) return "text-muted-foreground";
  if (value >= 80) return "text-brand-text";
  if (value >= 50) return "text-risk-text";
  return "text-critical-text";
}

export function formatPercent(value: number | null | undefined): string {
  if (value === null || value === undefined) return "—";
  return `${(value * 100).toFixed(0)}%`;
}

export function formatDate(input: string | null | undefined): string {
  if (!input) return "—";
  const date = new Date(input);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("es-AR", {
    year: "numeric",
    month: "short",
    day: "2-digit",
  }).format(date);
}

export function formatDateTime(input: string | null | undefined): string {
  if (!input) return "—";
  const date = new Date(input);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("es-AR", {
    dateStyle: "short",
    timeStyle: "short",
  }).format(date);
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatCurrency(value: number | null | undefined): string {
  if (value === null || value === undefined) return "—";
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 4,
    maximumFractionDigits: 4,
  }).format(value);
}

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .slice(0, 40);
}

export function conversationChannel(platform?: string, filename = "") {
  return platform === "instagram" || filename === "instagram-inbox.csv"
    ? "Instagram"
    : platform === "whatsapp" || /\.txt$/i.test(filename)
      ? "WhatsApp"
      : platform === "web"
        ? "Web"
        : "CSV";
}

const ISSUE_LABELS: Record<string, string> = {
  alucinacion: "Alucinación",
  error_politica: "Error de política",
  alcance: "Fuera de alcance",
  no_resuelve: "No resuelve",
  contradiccion: "Contradicción",
  tono: "Tono",
  frustracion: "Frustración",
  otro: "Otro",
};

export function formatIssueType(issue: string): string {
  return Object.hasOwn(ISSUE_LABELS, issue)
    ? ISSUE_LABELS[issue]
    : issue.replaceAll("_", " ");
}
