"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, apiFetch, ApiError } from "@/lib/api";

export type Stage = "todo" | "doing" | "done";
export type ReviewCard = {
  id: string;
  conversationId: string;
  assigneeId: string | null;
  stage: Stage;
  started: boolean;
  version: number;
  notes: {
    authorId: string;
    authorName: string;
    text: string;
    createdAt: string;
  }[];
  recoveries: {
    authorName: string;
    fromId: string;
    toId: string;
    reason: string;
    createdAt: string;
  }[];
};
export type ProjectReviewers = {
  currentUserId: string;
  canDistribute: boolean;
  members: { id: string; name: string }[];
  readers?: { id: string; name: string }[];
};
export type Board = ProjectReviewers & {
  version: number;
  reviewerIds: string[];
  cards: ReviewCard[];
};
export type Change =
  | { version: number; reviewerIds: string[] }
  | { version: number; id: string; stage: Stage }
  | { version: number; id: string; assigneeId: string; reason?: string }
  | { version: number; id: string; text: string };

// El reparto sigue el orden de selección tanto al crear como al editar el equipo.
export function reviewShare(total: number, teamSize: number, index: number) {
  if (index < 0 || index >= teamSize) return 0;
  return Math.floor(total / teamSize) + Number(index < total % teamSize);
}

export function reviewerLabel(
  member: ProjectReviewers["members"][number],
  members: ProjectReviewers["members"],
) {
  const same = members.some(
    (other) => other.id !== member.id && other.name === member.name,
  );
  return same ? `${member.name} · ${member.id}` : member.name;
}

export function useProjectReviewers(projectId: string) {
  return useQuery({
    queryKey: ["project-reviewers", projectId],
    enabled: !!projectId,
    queryFn: ({ signal }) =>
      apiFetch<ProjectReviewers>(
        `/api/v1/projects/${encodeURIComponent(projectId)}/reviewers`,
        { signal },
      ),
    refetchOnWindowFocus: "always",
    staleTime: 0,
    retry: false,
  });
}

export function useReviews(auditId: string) {
  const queryKey = ["reviews", auditId];
  const path = `/api/v1/audits/${encodeURIComponent(auditId)}/reviews`;
  const query = useQuery({
    queryKey,
    queryFn: ({ signal }) => apiFetch<Board>(path, { signal }),
    refetchInterval: ({ state: { error } }) => {
      if (error instanceof ApiError && [401, 403, 404].includes(error.status)) {
        return false;
      }
      return 5000;
    },
    refetchOnWindowFocus: "always",
    staleTime: 0,
    retry: false,
  });
  const change = useReviewChange(auditId);
  return { query, change };
}

// Compartir el contrato y la versión con el Kanban sin sondear una vez por tarjeta.
export function useReviewChange(auditId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (action: Change) => {
      const path = `/api/v1/audits/${encodeURIComponent(auditId)}/reviews`;

      if ("reviewerIds" in action)
        return api.post<Board>(path + "/distribute", action);
      const { id, ...body } = action;
      const resource = path + "/" + encodeURIComponent(id);
      if ("text" in body) return api.post<Board>(resource + "/notes", body);
      return api.patch<Board>(resource, body);
    },
    retry: false,
    onSuccess: async (board) => {
      const queryKey = ["reviews", auditId];
      await client.cancelQueries({ queryKey });
      client.setQueryData<Board>(queryKey, (current) =>
        current && current.version > board.version ? current : board,
      );
    },
    onError: () => client.invalidateQueries({ queryKey: ["reviews", auditId] }),
    onSettled: () =>
      client.invalidateQueries({ queryKey: ["conversations", "all"] }),
  });
}

export function reviewError(error: Error) {
  if (error instanceof ApiError) {
    if (error.status === 409)
      return "Otra persona modificó la revisión. Comprobá la versión actual antes de volver a intentar.";
    if (error.status === 403 || error.status === 404)
      return "Ya no tenés permiso para realizar esta acción. Revisá la asignación.";
    if (error.status === 422)
      return "Revisá los datos de la revisión y los integrantes elegidos.";
  }
  return "No pudimos confirmar el cambio. Actualizá el tablero antes de volver a intentar.";
}
