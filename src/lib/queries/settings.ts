"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { api } from "@/lib/api";

// ── Settings · API key del proveedor LLM ────────────────────────────────────
export type LlmKeyStatus = {
  provider: string;
  configured: boolean;
  masked: string | null;
};

// Revalidar al abrir el formulario y al volver desde Perfil.
export function useLlmKeys() {
  return useQuery({
    queryKey: ["llm-keys"],
    refetchOnMount: "always",
    refetchOnWindowFocus: "always",
    queryFn: () => api.get<LlmKeyStatus[]>("/api/v1/settings/llm-keys"),
  });
}

export function useSetLlmKey() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { provider: "deepseek"; apiKey: string }) =>
      api.put<LlmKeyStatus>(`/api/v1/settings/llm-keys/${input.provider}`, {
        apiKey: input.apiKey,
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["llm-keys"] }),
  });
}

export function useDeleteLlmKey() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (provider: "deepseek") =>
      api.del<LlmKeyStatus>(`/api/v1/settings/llm-keys/${provider}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["llm-keys"] }),
  });
}
