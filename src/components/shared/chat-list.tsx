import * as React from "react";
import { Bookmark, Pin, Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { ChatAvatar } from "./chat-preview";
import { ScoreBadge } from "./score-badge";
import type { Conversation } from "@/lib/projects/types";
import { cn } from "@/lib/utils";

export type ChatNavigation = { previous?: () => void; next?: () => void };
type ChatSummary = Pick<
  Conversation,
  "id" | "contactName" | "externalId" | "preview" | "messageCount" | "score"
> & {
  pinned?: boolean;
  saved?: boolean;
  project?: string;
};

const normalize = (value: string) =>
  value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();

export function ChatList({
  label,
  chats,
  active,
  onOpen,
  children,
}: {
  label: string;
  chats: ChatSummary[];
  active: string;
  onOpen: (id: string) => void;
  children: (navigation: ChatNavigation) => React.ReactNode;
}) {
  const [term, setTerm] = React.useState("");
  const query = normalize(term);
  const filtered = query
    ? chats.filter((c) =>
        normalize(
          [c.contactName, c.externalId, c.preview, c.project].join(" "),
        ).includes(query),
      )
    : chats;
  const index = filtered.findIndex((c) => c.id === active);
  const previous = index > 0 ? filtered[index - 1] : undefined;
  const next = filtered[index + 1];
  const current = React.useRef<HTMLButtonElement>(null);
  React.useEffect(() => {
    current.current?.scrollIntoView?.({ block: "nearest" });
  }, [active, term]);
  return (
    <div className="grid min-w-0 gap-3 lg:min-h-0 lg:flex-1 lg:grid-cols-[minmax(14rem,22%)_minmax(0,1fr)] lg:grid-rows-[minmax(0,1fr)]">
      <aside
        aria-label={label}
        className="hidden min-h-0 flex-col gap-3 rounded-card bg-foreground/[.045] p-3 dark:bg-black/30 lg:flex"
      >
        <div className="flex items-center justify-between gap-1 px-1 pt-1">
          <h2 className="text-lg font-extrabold">Conversaciones</h2>
          <span className="rounded-full bg-secondary px-2.5 py-1 text-xs font-bold tabular-nums text-secondary-foreground">
            {filtered.length}
          </span>
        </div>
        <div className="relative">
          <Search
            aria-hidden
            className="pointer-events-none absolute left-3 top-3.5 size-4 text-muted-foreground"
          />
          <Input
            type="search"
            className="h-11 rounded-full border-transparent bg-card pl-9"
            aria-label="Buscar en esta lista"
            placeholder="Buscar en esta lista"
            value={term}
            onChange={(e) => setTerm(e.target.value)}
          />
        </div>
        <div className="min-h-0 space-y-2 overflow-y-auto overscroll-contain p-1">
          {!filtered.length && (
            <p role="status" className="p-2 text-sm">
              Sin coincidencias
            </p>
          )}
          {filtered.map((c) => {
            const selected = c.id === active;
            return (
              <button
                key={c.id}
                ref={selected ? current : null}
                type="button"
                aria-current={selected ? "true" : undefined}
                onClick={() => onOpen(c.id)}
                className={cn(
                  "flex w-full items-center gap-2 rounded-[20px] border border-transparent p-3 text-left transition-colors hover:border-input",
                  selected ? "bg-primary text-primary-foreground" : "bg-card",
                )}
              >
                <ChatAvatar
                  id={c.id}
                  name={c.contactName}
                  className={selected ? "bg-brand-ink text-primary" : ""}
                />
                <span className="min-w-0 flex-1">
                  <strong className="block truncate">{c.contactName}</strong>
                  <span className="block truncate text-sm opacity-80">
                    {c.project && `${c.project} · `}
                    {c.preview || "Sin vista previa"}
                  </span>
                  <span className="mt-1 flex items-center gap-1 text-xs font-semibold">
                    {c.saved && (
                      <Bookmark
                        className="size-3"
                        fill="currentColor"
                        aria-label="Guardada"
                      />
                    )}
                    {c.pinned && <Pin className="size-3" aria-label="Fijada" />}
                    {c.messageCount}{" "}
                    {c.messageCount === 1 ? "mensaje" : "mensajes"}
                    {c.score != null && (
                      <ScoreBadge className="ml-auto" score={c.score} />
                    )}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      </aside>
      {children({
        previous: previous ? () => onOpen(previous.id) : undefined,
        next: next ? () => onOpen(next.id) : undefined,
      })}
    </div>
  );
}
