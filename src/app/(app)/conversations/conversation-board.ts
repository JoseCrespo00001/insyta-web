import { conversationChannel } from "@/lib/format";
import type { Stage } from "@/lib/queries/reviews";
import type { GlobalUploadGroup } from "@/lib/queries";
import type { Project } from "@/lib/projects/types";

export const pageSize = 32;
export type Filter = Stage | "all";
type Summary = GlobalUploadGroup["conversations"][number];
export type Entry = {
  chat: Summary;
  projectId: string | null;
  project: string;
  channel: string;
  name: string;
  stage: Stage;
  search: string;
};

const normalize = (value: string) =>
  value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();

export function entries(groups: GlobalUploadGroup[], projects: Project[]) {
  // Compatibilidad con la API anterior. Nunca inferir un destino ambiguo.
  const ids = new Map<string, string | null>();
  for (const p of projects)
    ids.set(p.name, ids.has(p.name) ? null : p.publicId);
  const rows: Entry[] = [];
  for (const group of groups) {
    const project = group.project_name;
    const projectId = group.project_id ?? ids.get(project) ?? null;
    for (const chat of group.conversations) {
      const name = chat.contact_name || chat.external_id;
      const channel = conversationChannel(chat.platform, group.filename);
      rows.push({
        chat,
        project,
        projectId,
        name,
        channel,
        stage: chat.review?.stage ?? "todo",
        search: normalize(
          [
            name,
            chat.external_id,
            project,
            channel,
            group.filename,
            chat.preview,
            chat.review?.topic,
            chat.review?.assignee_name,
          ].join(" "),
        ),
      });
    }
  }
  return rows;
}

export function filterEntries(
  rows: Entry[],
  filters: {
    project: string;
    query: string;
    stage: Filter;
    alerts: boolean;
    saved: boolean;
  },
  bookmarks: Set<string>,
) {
  const q = normalize(filters.query);
  const counts = { todo: 0, doing: 0, done: 0, all: 0 };
  const matches = [];
  let unknownAlerts = 0;
  for (const row of rows) {
    if (
      (filters.project && row.projectId !== filters.project) ||
      (filters.saved && !bookmarks.has(row.chat.public_id)) ||
      (q && !row.search.includes(q))
    )
      continue;
    if (filters.alerts && row.chat.review?.needs_intervention !== true) {
      if (
        row.chat.review?.needs_intervention == null &&
        (filters.stage === "all" || filters.stage === row.stage)
      )
        unknownAlerts++;
      continue;
    }
    counts.all++;
    counts[row.stage]++;
    if (filters.stage === "all" || filters.stage === row.stage)
      matches.push(row);
  }
  return { counts, matches, unknownAlerts };
}

export function destination({ chat, projectId }: Entry) {
  if (!projectId) return null;
  const base = "/projects/" + encodeURIComponent(projectId);
  if (chat.review)
    return (
      base +
      "?tab=auditorias&audit=" +
      encodeURIComponent(chat.review.audit_id) +
      "&view=kanban"
    );
  if (chat.review === undefined && chat.score != null)
    return base + "?tab=auditorias";
  return (
    base + "?tab=conversaciones&compose=" + encodeURIComponent(chat.public_id)
  );
}
