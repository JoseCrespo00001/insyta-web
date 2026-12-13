"use client";

import { useSyncExternalStore } from "react";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ApiError } from "@/lib/api";
import { loginDestination } from "@/lib/auth/login-destination";

function subscribeToLocation(onChange: () => void) {
  window.addEventListener("popstate", onChange);
  return () => window.removeEventListener("popstate", onChange);
}

function LoginLink() {
  const origin = useSyncExternalStore(
    subscribeToLocation,
    () => window.location.pathname + window.location.search,
    () => "",
  );
  const next = loginDestination(origin);
  const href =
    next === origin ? `/login?next=${encodeURIComponent(next)}` : "/login";
  return (
    <Button asChild>
      <Link href={href}>Iniciar sesión</Link>
    </Button>
  );
}

export function QueryError({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  const status = error instanceof ApiError ? error.status : null;
  return (
    <Card
      role="alert"
      className="flex flex-wrap items-center justify-between gap-3 p-5"
    >
      {status === 403 ? (
        <p>Sin acceso. Pedí permiso al responsable del proyecto.</p>
      ) : status === 404 ? (
        <>
          <p>Este recurso ya no está disponible.</p>
          <Button asChild variant="outline">
            <Link href="/projects">Ver proyectos</Link>
          </Button>
        </>
      ) : status === 401 ? (
        <>
          <p>Tu sesión venció.</p>
          <LoginLink />
        </>
      ) : (
        <>
          <p>No se pudieron cargar los datos.</p>
          <Button variant="outline" onClick={retry}>
            Reintentar
          </Button>
        </>
      )}
    </Card>
  );
}
