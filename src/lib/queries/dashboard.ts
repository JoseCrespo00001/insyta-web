"use client";

import { useQuery } from "@tanstack/react-query";

import { api } from "@/lib/api";

export type ActivityKind = "audit" | "improvement" | "alert" | "upload";

export type DashboardData = {
  overview: {
    conversationsEvaluated: number;
    scoredConversations?: number;
    avgScore: number | null;
    auditsRun: number;
    improvementsApplied: number;
    suggestionsOpen: number;
    satisfaction: {
      satisfecho?: number;
      neutral?: number;
      insatisfecho?: number;
    };
  };
  quality?: {
    hallucinations: number;
    flaggedMessages: number;
    conversationsWithIssues: number;
    leads: number;
    leadCriteria?: "intent";
    unresolved: number;
    issuesByType: Record<string, number>;
    topics: Array<{ topic: string; count: number }>;
  };
  projectSummaries: Array<{
    publicId: string;
    name: string;
    score: number | null;
    conversations: number;
    scoredConversations?: number;
    suggestionsOpen: number;
    auditStatus: "idle" | "running";
    lastAuditAt: string | null;
  }>;
  recentActivity: Array<{
    id: string;
    kind: ActivityKind;
    text: string;
    at: string;
  }>;
};

// ── Dashboard ─────────────────────────────────────────────────────────────
export function useDashboard() {
  return useQuery({
    queryKey: ["dashboard"],
    queryFn: () => api.get<DashboardData>("/api/v1/dashboard"),
  });
}
