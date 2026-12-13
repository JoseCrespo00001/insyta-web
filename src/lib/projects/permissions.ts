// La API vuelve a comprobar el rol y el acceso al proyecto en cada escritura.
export function canEditProject(role?: string) {
  return !!role && ["owner", "admin", "editor", "member"].includes(role);
}
