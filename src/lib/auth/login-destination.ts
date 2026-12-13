// Solo páginas existentes del área autenticada. Los IDs públicos son segmentos
// simples, sin escapes, separadores de ruta ni navegación relativa.
const protectedPath =
  /^\/(?:dashboard|conversations|improvements|perfil|supervisor|projects(?:\/[\w-]+)?|flows\/[\w-]+)\/?$/;

export function loginDestination(next: string | null): string {
  if (next === "/invitacion") return next;
  if (!next || /[\p{Cc}\\]/u.test(next)) return "/dashboard";
  // next ya fue decodificado por URLSearchParams. Validar la ruta sin volver
  // a decodificar ni reserializar la consulta (puede incluir claves repetidas).
  const path = next.split(/[?#]/, 1)[0];
  return protectedPath.test(path) ? next : "/dashboard";
}
