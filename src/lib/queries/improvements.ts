"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { api } from "@/lib/api";

// ── Improvements ──────────────────────────────────────────────────────────
export type ImprovementDto = {
  id: string;
  title: string;
  detail: string;
  impact: string;
  why: string;
  status: string;
  conversations: Array<{
    id: string;
    externalId: string;
    contactName: string | null;
    score: number | null;
  }>;
};

export function useProjectImprovements(projectId: string) {
  return useQuery({
    queryKey: ["improvements", projectId],
    queryFn: () =>
      api.get<ImprovementDto[]>(`/api/v1/projects/${projectId}/improvements`),
    enabled: !!projectId,
  });
}

export function useUpdateImprovement(projectId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { id: string; status: string }) =>
      api.patch<{ id: string; status: string }>(
        `/api/v1/improvements/${input.id}`,
        { status: input.status },
      ),
    onSuccess: ({ id, status }) => {
      qc.setQueryData<ImprovementDto[]>(["improvements", projectId], (items) =>
        items?.map((item) => (item.id === id ? { ...item, status } : item)),
      );
      void qc.invalidateQueries({ queryKey: ["dashboard"] });
    },
  });
}

export type SimulationResult = {
  auditId: string;
  conversationId: string;
  messageId: string;
  customer: string;
  original: string;
  proposed: string;
  model: string;
  sourceNames: string[];
};

// Una generación consume saldo. No reintentar ni colocar en una cola de reconexión.
export async function simulateReply(
  project: string,
  auditId: string,
  evidence: { conversationId: string; messageId: string; instruction: string },
) {
  const result = await api.post<SimulationResult>(
    `/api/v1/projects/${encodeURIComponent(project)}/audits/${encodeURIComponent(auditId)}/simulate`,
    evidence,
  );
  if (
    result.auditId !== auditId ||
    result.conversationId !== evidence.conversationId ||
    result.messageId !== evidence.messageId ||
    !result.proposed?.trim()
  ) {
    throw new Error("La respuesta no corresponde al mensaje seleccionado.");
  }
  return result;
}
