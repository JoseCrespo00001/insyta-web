import { AuthClient } from "@supabase/supabase-js";

const verifierSlot = "insyta.recovery.verifier";

// El SDK añade "-code-verifier" a storageKey. Solo ese valor cruza pestañas.
// La sesión de recuperación queda en memoria, aislada del login y sus cookies.
function recoveryClient() {
  const storageKey = "insyta.recovery." + crypto.randomUUID();
  const verifierKey = storageKey + "-code-verifier";
  const memory = new Map<string, string>();
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;
  const auth = new AuthClient({
    url: new URL("/auth/v1", process.env.NEXT_PUBLIC_SUPABASE_URL!).href,
    headers: { apikey: key, Authorization: "Bearer " + key },
    flowType: "pkce",
    autoRefreshToken: false,
    detectSessionInUrl: false,
    storageKey,
    persistSession: true, // Activa el adaptador de memoria provisto aquí.
    storage: {
      getItem: (k) => memory.get(k) ?? null,
      setItem(k, value) {
        memory.set(k, value);
      },
      removeItem(k) {
        memory.delete(k);
      },
    },
  });
  function close() {
    memory.clear();
    void auth.dispose();
  }
  return { auth, memory, verifierKey, close };
}

export async function requestRecovery(email: string): Promise<void> {
  const storage = window.localStorage;
  const { auth, memory, verifierKey, close } = recoveryClient();
  try {
    const { error } = await auth.resetPasswordForEmail(email.trim(), {
      redirectTo: window.location.origin + "/reset-password",
    });
    if (error) throw error;
    const verifier = memory.get(verifierKey);
    if (!verifier) throw new Error("Falta el verificador de recuperación");
    // Un reenvío rechazado no invalida el último enlace solicitado.
    storage.setItem(verifierSlot, verifier);
  } finally {
    close();
  }
}

export async function openRecovery(code: string) {
  const storage = window.localStorage;
  const verifier = storage.getItem(verifierSlot);
  if (!code || !verifier) throw new Error("Enlace no disponible");
  const { auth, memory, verifierKey, close } = recoveryClient();
  try {
    memory.set(verifierKey, verifier);
    const { data, error } = await auth.exchangeCodeForSession(code);
    if (error || !data.session) throw error ?? new Error("Enlace no válido");
    if (storage.getItem(verifierSlot) === verifier)
      storage.removeItem(verifierSlot);
    return {
      close,
      async update(password: string) {
        const { error } = await auth.updateUser({ password });
        if (error) throw error;
        // Una falla de cierre no debe presentar el cambio ya guardado como fallido.
        try {
          await auth.signOut({ scope: "local" });
        } catch {
          // Se descarta la sesión en memoria igualmente.
        } finally {
          close();
        }
      },
    };
  } catch (error) {
    close();
    throw error;
  }
}
