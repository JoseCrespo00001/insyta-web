import Link from "next/link";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ApiError } from "@/lib/api";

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
      ) : status === 401 ? (
        <>
          <p>Tu sesión venció.</p>
          <Button asChild>
            <Link href="/login">Iniciar sesión</Link>
          </Button>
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
