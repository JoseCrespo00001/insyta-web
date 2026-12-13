import {
  ArrowUpRight,
  CircleAlert,
  Instagram,
  MessageCircle,
} from "lucide-react";
import { ScoreBadge } from "./score-badge";
import { cn } from "@/lib/utils";

const colors = ["bg-secondary", "bg-primary", "bg-[#ffd9cc]", "bg-[#b9e6eb]"];

export function ChatAvatar({
  id,
  name,
  className,
}: {
  id: string;
  name: string;
  className?: string;
}) {
  const initials = name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((x) => Array.from(x)[0])
    .join("")
    .toUpperCase();
  const tint =
    Array.from(id).reduce((sum, c) => sum + c.charCodeAt(0), 0) % colors.length;
  return (
    <span
      aria-hidden
      className={cn(
        "grid size-10 shrink-0 place-items-center rounded-full text-sm font-extrabold text-primary-foreground",
        colors[tint],
        className,
      )}
    >
      {initials || "·"}
    </span>
  );
}

export function ChatPreview({
  id,
  name,
  subtitle,
  preview,
  channel,
  count,
  score,
  alert,
  open,
}: {
  id: string;
  name: string;
  subtitle: string;
  preview: string | null;
  channel: string;
  count: number;
  score: number | null;
  alert?: boolean | null;
  open: () => void;
}) {
  const Channel = channel === "Instagram" ? Instagram : MessageCircle;
  return (
    <button
      type="button"
      id={"chat-" + id}
      onClick={open}
      aria-label={`Abrir conversación de ${name}, ${subtitle}, ${count} ${count === 1 ? "mensaje" : "mensajes"}${alert ? ", con alerta" : ""}`}
      className="flex min-w-0 flex-1 flex-col gap-3 rounded-xl text-left"
    >
      <span className="flex w-full min-w-0 items-center gap-2.5">
        <ChatAvatar id={id} name={name} />
        <span className="min-w-0 flex-1">
          <strong
            className="block truncate text-[17px] font-extrabold tracking-tight"
            title={name}
          >
            {name}
          </strong>
          <span
            className="block truncate text-xs font-semibold text-muted-foreground"
            title={subtitle}
          >
            {subtitle}
          </span>
        </span>
        <ArrowUpRight
          aria-hidden
          className="size-5 shrink-0 motion-safe:transition-transform motion-safe:group-hover:translate-x-0.5 motion-safe:group-hover:-translate-y-0.5"
        />
      </span>
      <span className="flex min-h-10 w-full items-start gap-1.5 text-sm leading-5">
        {alert && (
          <CircleAlert
            aria-label="Con alerta"
            className="mt-0.5 size-4 shrink-0 text-critical-text"
          />
        )}
        <span className="line-clamp-2 [overflow-wrap:anywhere]">
          {preview || "Sin vista previa"}
        </span>
      </span>
      <span className="mt-auto flex w-full flex-wrap items-center gap-x-2 gap-y-1 pb-3 text-xs font-semibold text-muted-foreground">
        <span className="inline-flex items-center gap-1">
          <Channel className="size-4" aria-hidden />
          {channel}
        </span>
        <span>
          · {count.toLocaleString("es-AR")}{" "}
          {count === 1 ? "mensaje" : "mensajes"}
        </span>
        {score != null && <ScoreBadge className="ml-auto" score={score} />}
      </span>
    </button>
  );
}
