function filters(project: string, query: string) {
  const params = new URLSearchParams();
  if (project) params.set("project", project);
  if (query) params.set("q", query);
  return params;
}

export function improvementsHref(
  project = "",
  query = "",
  audits: string[] = [],
) {
  const search = filters(project, query);
  for (const id of audits) search.append("audit", id);
  const params = search.toString();
  return params ? `/improvements?${params}` : "/improvements";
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
