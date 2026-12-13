"use client";

import * as React from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { api, ApiError } from "@/lib/api";
import { switchOrganization } from "@/lib/auth/organization";
import { createClient } from "@/utils/supabase/client";
import styles from "../auth-form.module.css";

const pendingKey = "insyta:pending-invite";
type Identity = { id: string; email?: string };

// El fragmento no viaja al servidor. Nunca lo reenviamos en next ni al proveedor de identidad.
function readInvitation() {
  if (window.location.hash) {
    const value = new URLSearchParams(window.location.hash.slice(1)).get(
      "token",
    );
    window.history.replaceState(window.history.state, "", "/invitacion");
    sessionStorage.removeItem(pendingKey);
    if (value && /^[A-Za-z0-9_-]{43}$/.test(value))
      sessionStorage.setItem(pendingKey, value);
  }
  return sessionStorage.getItem(pendingKey);
}

export default function InvitationPage() {
  const [identity, setIdentity] = React.useState<Identity | null>();
  const [error, setError] = React.useState("");
  const [terminal, setTerminal] = React.useState(false);
  const [pending, setPending] = React.useState(false);
  const token = React.useRef<string | null>(null);

  React.useEffect(() => {
    let current = true;
    async function check() {
      try {
        token.current = readInvitation();
        if (!token.current) {
          setError(
            "Falta un enlace válido. Abrí de nuevo la invitación original.",
          );
          setTerminal(true);
          return;
        }
        const {
          data: { session },
        } = await createClient().auth.getSession();
        if (current) setIdentity(session?.user ?? null);
      } catch {
        if (current) {
          setError(
            "No pudimos verificar la invitación. Habilitá el almacenamiento de la pestaña y abrí de nuevo el enlace.",
          );
          setTerminal(true);
        }
      }
    }
    void check();
    return () => {
      current = false;
    };
  }, []);

  async function accept() {
    if (!identity || !token.current || pending) return;
    setPending(true);
    setError("");
    try {
      const accepted = await api.post<{ orgId: string; projectId: string }>(
        "/api/v1/invitations/accept",
        { token: token.current },
      );
      setTerminal(true);
      token.current = null;
      try {
        sessionStorage.removeItem(pendingKey);
        await switchOrganization(
          accepted.orgId,
          "/projects/" + encodeURIComponent(accepted.projectId),
          identity.id,
        );
      } catch {
        setError(
          "La invitación fue aceptada. Volvé a iniciar sesión y elegí la organización en Perfil → Equipo.",
        );
      }
    } catch (cause) {
      const status = cause instanceof ApiError ? cause.status : 0;
      if (status === 410 || status === 404) {
        token.current = null;
        sessionStorage.removeItem(pendingKey);
        setTerminal(true);
        setError(
          status === 410
            ? "Este enlace ya se usó o venció. Pedí otra invitación."
            : "La invitación no es válida. Pedí otro enlace.",
        );
      } else if (status === 403) {
        setError(
          cause instanceof ApiError &&
            cause.message === "Confirmá el correo de tu cuenta."
            ? "Confirmá tu correo y volvé a intentarlo."
            : "El correo de esta cuenta no coincide con la invitación. Usá la cuenta invitada.",
        );
      } else if (status === 409) {
        setError(
          "Ese correo ya está vinculado a otra cuenta. Consultá a la administración del proyecto.",
        );
      } else if (status === 401) {
        setIdentity(null);
        setError("Tu sesión venció. Iniciá sesión para continuar.");
      } else {
        setError("No pudimos aceptar la invitación. Volvé a intentarlo.");
      }
    } finally {
      setPending(false);
    }
  }

  return (
    <section className={styles.form}>
      <h1 className={styles.intro}>Invitación al proyecto</h1>
      {error && <p role="alert">{error}</p>}
      {terminal ? (
        <Link href="/login">Ir al inicio de sesión</Link>
      ) : identity === undefined ? (
        <p role="status">Verificando sesión…</p>
      ) : identity ? (
        <>
          <p className={styles.description}>
            Vas a unirte al equipo con{" "}
            <strong className="break-all">{identity.email}</strong>.
          </p>
          <Button className={styles.submit} disabled={pending} onClick={accept}>
            {pending ? "Aceptando…" : "Aceptar invitación"}
          </Button>
          {!pending && (
            <Link className="self-center" href="/login?next=/invitacion">
              Usar otra cuenta
            </Link>
          )}
        </>
      ) : (
        <>
          <p className={styles.description}>
            Usá el correo que recibió la invitación. Después podrás confirmar tu
            acceso.
          </p>
          <Button asChild className={styles.submit}>
            <Link href="/login?next=/invitacion">Iniciar sesión</Link>
          </Button>
          <Link className="self-center" href="/register?next=/invitacion">
            Crear cuenta
          </Link>
        </>
      )}
    </section>
  );
}
