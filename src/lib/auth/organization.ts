import { createClient } from "@/utils/supabase/client";

function key(userId: string) {
  return "insyta:org:" + userId;
}

export function selectedOrganization(userId: string) {
  try {
    return sessionStorage.getItem(key(userId));
  } catch {
    return null;
  }
}

// La organización es de esta cuenta y esta pestaña. Al cambiar, descartamos
// también los componentes y consultas de la organización anterior.
export async function switchOrganization(
  orgId: string | null,
  path = "/dashboard",
  expectedUserId?: string,
) {
  const {
    data: { session },
  } = await createClient().auth.getSession();
  if (!session || (expectedUserId && session.user.id !== expectedUserId)) {
    throw new Error("La sesión cambió.");
  }
  const storageKey = key(session.user.id);
  if (orgId) sessionStorage.setItem(storageKey, orgId);
  else sessionStorage.removeItem(storageKey);
  window.location.replace(path);
}
