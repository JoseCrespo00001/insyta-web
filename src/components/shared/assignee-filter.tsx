"use client";

import { ChevronDown, UsersRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { reviewerLabel, type Stage } from "@/lib/queries/reviews";

export type Assignment = { assigneeId: string | null; stage: Stage };
export type Reviewer = { id: string; name: string };
type Option = Reviewer & Record<Stage | "total", number>;
type Selection = { options: Option[]; value: string };

const empty = (id: string, name: string): Option => ({
  id,
  name,
  todo: 0,
  doing: 0,
  done: 0,
  total: 0,
});

// Los contadores describen la carga actual, antes de buscar o filtrar por alerta.
export function assignmentSummary(cards: Assignment[], members: Reviewer[]) {
  const roster = new Map(members.map((m) => [m.id, m]));
  for (const { assigneeId: id } of cards) {
    if (id && !roster.has(id))
      roster.set(id, { id, name: "Integrante anterior" });
  }
  const people = Array.from(roster.values());
  const byId = new Map(
    people.map((m) => [m.id, empty(m.id, reviewerLabel(m, people))]),
  );
  const unassigned = empty("unassigned", "Sin asignar");
  const all = empty("", "Todo el equipo");
  for (const card of cards) {
    const i = byId.get(card.assigneeId ?? "") ?? unassigned;
    i[card.stage]++;
    i.total++;
    all[card.stage]++;
    all.total++;
  }
  return {
    options: [
      all,
      ...Array.from(byId.values()).sort((a, b) =>
        a.name.localeCompare(b.name, "es"),
      ),
      unassigned,
    ],
  };
}

export function AssigneeFilter({
  options,
  value,
  onChange,
}: Selection & { onChange: (id: string) => void }) {
  const current =
    options.find((o) => o.id === value)?.name ?? "Responsable no disponible";
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant={value ? "secondary" : "outline"}
          aria-label={`Filtrar por responsable · ${current}`}
          className="h-11 min-w-0 max-w-full rounded-full"
        >
          <UsersRound aria-hidden />
          <span className="max-w-48 truncate">{current}</span>
          <ChevronDown aria-hidden />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        collisionPadding={12}
        className="max-h-[min(26rem,var(--radix-dropdown-menu-content-available-height))] w-[min(20rem,calc(100vw-24px))] overflow-y-auto rounded-3xl border-[#cfd6cf] bg-[#f6f7f1] p-2 text-[#18211b] shadow-xl dark:border-[#414d44] dark:bg-[#212923] dark:text-[#f6f7f1]"
      >
        <DropdownMenuLabel className="flex justify-between px-3 text-xs opacity-80">
          <span>Responsable</span>
          <span>Revisadas / total</span>
        </DropdownMenuLabel>
        <DropdownMenuRadioGroup value={value} onValueChange={onChange}>
          {options.map((o) => (
            <DropdownMenuRadioItem
              value={o.id}
              key={o.id}
              textValue={o.name}
              aria-label={
                o.id ? `${o.name}, ${o.done} de ${o.total} revisadas` : o.name
              }
              className="min-h-11 cursor-pointer gap-2 rounded-2xl pr-3 font-semibold focus:bg-[#d9d6ff] focus:text-[#18211b] data-[state=checked]:bg-[#dfff78] data-[state=checked]:text-[#18211b]"
            >
              <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                {o.name}
              </span>
              {o.id && (
                <span className="shrink-0 tabular-nums">
                  {o.done} / {o.total}
                </span>
              )}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function AssigneeProgress({ options, value }: Selection) {
  if (!value) return null;
  const item = options.find((o) => o.id === value);
  if (!item)
    return (
      <p className="text-sm">
        Responsable no disponible. Elegí otro integrante.
      </p>
    );
  const { name, total, done, doing, todo } = item;
  const percent =
    done === total ? 100 : Math.min(99, Math.round((100 * done) / total));
  return (
    <section
      aria-label={`Avance · ${name}`}
      aria-live="polite"
      className="flex min-w-0 flex-wrap items-center gap-x-6 gap-y-2 rounded-card border bg-card px-4 py-3 text-sm tabular-nums"
    >
      <div className="min-w-0 flex-[1_1_15rem]">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3">
          <strong className="min-w-0 [overflow-wrap:anywhere]">{name}</strong>
          <span className="font-semibold">
            {total
              ? `${done} de ${total} revisadas · ${percent} %`
              : "Sin asignaciones"}
          </span>
        </div>
        {total > 0 && (
          <div
            aria-hidden
            className="mt-2 flex h-2 overflow-hidden rounded-full bg-muted"
          >
            <span
              className="bg-[#ffb8ac]"
              style={{ width: (100 * todo) / total + "%" }}
            />
            <span
              className="bg-[var(--lilac)]"
              style={{ width: (100 * doing) / total + "%" }}
            />
            <span
              className="bg-[var(--lime)]"
              style={{ width: (100 * done) / total + "%" }}
            />
          </div>
        )}
      </div>
      {total > 0 && (
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs font-semibold">
          {[
            [todo, "Por revisar", "bg-[#ffb8ac]"],
            [doing, "En revisión", "bg-[var(--lilac)]"],
            [done, "Revisadas", "bg-[var(--lime)]"],
          ].map(([count, label, color]) => (
            <span key={label} className="flex items-center gap-1.5">
              <span
                aria-hidden
                className={`size-2.5 rounded-full border border-black/10 ${color}`}
              />
              {label} <b>{count}</b>
            </span>
          ))}
        </div>
      )}
    </section>
  );
}
