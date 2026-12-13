import type { Conversation } from "@/lib/projects/types";
export { AuditEvidence } from "@/components/shared/rubric-visual";

export function hasOpportunity(chat?: Conversation) {
  return (
    !!chat?.evaluation?.rubric?.evidence?.intent &&
    !chat.evaluation.isAdversarial
  );
}
