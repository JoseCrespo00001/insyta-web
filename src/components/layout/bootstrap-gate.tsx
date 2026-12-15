"use client";

import * as React from "react";
import { useQueryClient } from "@tanstack/react-query";

import { api, ApiError } from "@/lib/api";
import { selectedOrganization } from "@/lib/auth/organization";
import { useMe } from "@/lib/queries/me";
import { createClient } from "@/utils/supabase/client";

// El login ya hizo el alta. Compartimos la consulta de identidad del menú y
// solo recuperamos una sesión autenticada sin organización al entrar al panel.
export function BootstrapGate() {
  const qc = useQueryClient();
  const { data, error } = useMe();
  const attempted = React.useRef(false);
  const needsBootstrap =
    data?.role === "unknown" ||
    (error instanceof ApiError && error.status === 403);

  React.useEffect(() => {
    if (!needsBootstrap || attempted.current) return;
    let cancelled = false;
    (async () => {
      try {
        const {
          data: { session },
        } = await createClient().auth.getSession();
        if (!session || cancelled || selectedOrganization(session.user.id))
          return;
        attempted.current = true;
        await api.post("/api/v1/auth/bootstrap");
        if (!cancelled) {
          qc.invalidateQueries({ queryKey: ["me"] });
          qc.invalidateQueries({ queryKey: ["projects"] });
          qc.invalidateQueries({ queryKey: ["dashboard"] });
        }
      } catch {
        // Las páginas muestran el error de acceso sin repetir el alta en bucle.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [qc, needsBootstrap]);

  return null;
}
