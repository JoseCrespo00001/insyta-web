"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { api, ApiError } from "@/lib/api";

// ── Audits ────────────────────────────────────────────────────────────────
export type AuditPayload = {
  name?: string;
  objective?: string;
  provider: "deepseek" | "reglas-local";
  supervisorId?: string;
  conversationIds: string[];
  reviewerIds?: string[];
  emphasis: string[];
  freeText: string;
};

// El detalle/lista de auditorías ya viene en camelCase desde el backend y
// calza con el tipo `Audit` del front (status incluye "running" mientras corre
// el judge). Se tipa laxo acá y se castea en la vista.
export type AuditDto = {
  supportsImprovementValidation?: boolean;
  provider?: string;
  id: string;
  name: string;
  conversationCount: number;
  evaluatedCount: number;
  emphasis: string[];
  freeText: string;
  createdAt: string;
  status: string;
  errorMessage: string | null;
  report: {
    total: number;
    satisfaction: Record<string, number>;
    avgScore?: number | null;
    adversarial?: {
      total: number;
      repelled: number;
      ceded: number;
      byType: Record<string, number>;
    } | null;
    resolution?: {
      resolved: number;
      legitimate: number;
      assessed?: number;
      pct: number | null;
    } | null;
    failing: unknown[];
    conversations: unknown[];
    suggestions: unknown[];
  };
};

const pollMs = 1000;

export function useAudits(projectId: string) {
  return useQuery({
    queryKey: ["audits", projectId],
    queryFn: () => api.get<AuditDto[]>(`/api/v1/projects/${projectId}/audits`),
    enabled: !!projectId,
    // La lista alimenta el avance tanto en el historial como en enlaces directos.
    refetchInterval: ({ state }) =>
      !state.error && state.data?.some((a) => a.status === "running")
        ? pollMs
        : false,
  });
}

export function useCreateAudit(projectId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: AuditPayload) =>
      api.post<{ auditId: string; status: string }>(
        `/api/v1/projects/${projectId}/audits`,
        payload,
      ),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["audits", projectId] }),
    onError: (error, payload) => {
      if (!(error instanceof ApiError)) return;
      if (error.status === 402)
        void qc.invalidateQueries({ queryKey: ["llm-keys"] });
      if (payload.reviewerIds?.length && [403, 404, 422].includes(error.status))
        void qc.invalidateQueries({
          queryKey: ["project-reviewers", projectId],
        });
    },
  });
}

export function useAudit(auditId: string) {
  return useQuery({
    queryKey: ["audit", auditId],
    queryFn: () => api.get<AuditDto>(`/api/v1/audits/${auditId}`),
    enabled: !!auditId,
    refetchInterval: ({ state }) =>
      !state.error && state.data?.status === "running" ? pollMs : false,
  });
}
