function filters(project: string, query: string) {
  const params = new URLSearchParams();
  if (project) params.set("project", project);
  if (query) params.set("q", query);
  return params;
}

export function improvementsHref(project = "", query = "") {
  const params = filters(project, query).toString();
  return params ? `/improvements?${params}` : "/improvements";
}

export function flowHref(flowId: string, project: string, query: string) {
  const params = filters(project, query);
  params.set("from", "improvements");
  return `/flows/${encodeURIComponent(flowId)}?${params}`;
}

// Un nombre repetido se distingue por la misma referencia en Dashboard y Mejoras.
export function projectLabel(
  project: { name: string; publicId: string },
  projects: { name: string; publicId: string }[],
) {
  return projects.some(
    (item) => item.publicId !== project.publicId && item.name === project.name,
  )
    ? `${project.name} · ${project.publicId}`
    : project.name;
}
