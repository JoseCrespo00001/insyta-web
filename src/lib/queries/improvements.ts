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

export type Judgment = {
  verdict: "cumple" | "falla" | "sin_evidencia";
  reason: string;
  source: string | null;
  quote: string | null;
};

export type ValidationResult = SimulationResult & {
  criterion: string;
  sourceVersion: string;
  before: Judgment;
  after: Judgment;
};

function validJudgment(item: Judgment, sources: string[]): boolean {
  if (!item?.reason?.trim()) return false;
  if (item.verdict === "sin_evidencia")
    return item.source == null && item.quote == null;
  return (
    (item.verdict === "cumple" || item.verdict === "falla") &&
    typeof item.source === "string" &&
    !item.source.endsWith(" (parcial)") &&
    sources.includes(item.source) &&
    !!item.quote?.trim()
  );
}

export async function validateImprovement(
  project: string,
  auditId: string,
  input: {
    conversationId: string;
    messageId: string;
    instruction: string;
    criterion: string;
  },
) {
  const result = await api.post<ValidationResult>(
    `/api/v1/projects/${encodeURIComponent(project)}/audits/${encodeURIComponent(auditId)}/validate-improvement`,
    input,
  );
  if (
    result.auditId !== auditId ||
    result.conversationId !== input.conversationId ||
    result.messageId !== input.messageId ||
    result.criterion !== input.criterion ||
    !result.customer?.trim() ||
    !result.original?.trim() ||
    !result.proposed?.trim() ||
    !result.model?.trim() ||
    typeof result.sourceVersion !== "string" ||
    !/^[0-9a-f]{64}$/i.test(result.sourceVersion) ||
    !Array.isArray(result.sourceNames) ||
    !result.sourceNames.length ||
    !result.sourceNames.every((s) => typeof s === "string" && s.trim()) ||
    !validJudgment(result.before, result.sourceNames) ||
    !validJudgment(result.after, result.sourceNames)
  ) {
    throw new Error(
      "La validación recibida está incompleta o corresponde a otro mensaje.",
    );
  }
  return result;
}
