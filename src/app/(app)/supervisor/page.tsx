import type { Metadata } from "next";

import { SupervisorManager } from "./supervisor-manager";

export const metadata: Metadata = {
  title: "Supervisores",
};

export default async function SupervisorPage({
  searchParams,
}: {
  searchParams: Promise<{ project?: string | string[] }>;
}) {
  const { project } = await searchParams;
  const initialProject = Array.isArray(project) ? "" : project;
  return (
    <SupervisorManager key={initialProject} initialProject={initialProject} />
  );
}
