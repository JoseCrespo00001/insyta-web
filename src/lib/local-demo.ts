// La demo usa el mismo inicio de sesión, API y permisos que el resto de la web.
export function isLocalDemo(host: string | null) {
  return (
    process.env.NODE_ENV === "development" &&
    host === "127.0.0.1:3000" &&
    process.env.NEXT_PUBLIC_API_URL === "http://127.0.0.1:8000" &&
    process.env.NEXT_PUBLIC_SUPABASE_URL === "http://127.0.0.1:9999"
  );
}

export const hebraNames = ["Ana", "Bruno", "Carla", "Lucas"] as const;

export function hebraEmail(name: string | null) {
  const profile = hebraNames.find((item) => item === name);
  return profile ? `hebra.${profile.toLowerCase()}@insyta.space` : null;
}
