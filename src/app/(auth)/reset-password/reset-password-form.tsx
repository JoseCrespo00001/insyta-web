"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { Check, KeyRound } from "lucide-react";
import { Label } from "@/components/ui/label";
import { openRecovery } from "@/lib/auth/recovery";
import {
  MIN_PASSWORD_LENGTH,
  PasswordInput,
  SubmitButton,
} from "../auth-controls";
import styles from "../auth-form.module.css";

type Recovery = Awaited<ReturnType<typeof openRecovery>>;

function readLink() {
  const url = new URL(window.location.href);
  const codes = url.searchParams.getAll("code");
  window.history.replaceState(window.history.state, "", url.pathname);
  if (
    codes.length !== 1 ||
    !codes[0] ||
    url.searchParams.has("error") ||
    url.searchParams.has("error_code") ||
    url.hash
  ) {
    return Promise.reject(new Error("Enlace no válido"));
  }
  return openRecovery(codes[0]);
}

export function ResetPasswordForm() {
  const recovery = useRef<Recovery | null>(null);
  const password = useRef<HTMLInputElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const busy = useRef(false);
  const [stage, setStage] = useState<
    "checking" | "expired" | "ready" | "saving" | "done"
  >("checking");
  const [error, setError] = useState("");

  useEffect(() => {
    // Esperar al montaje efectivo antes de consumir un código de un solo uso.
    let active = true;
    queueMicrotask(async () => {
      if (!active) return;
      try {
        const client = await readLink();
        if (!active) {
          client.close();
          return;
        }
        recovery.current = client;
        setStage("ready");
      } catch {
        if (active) setStage("expired");
      }
    });
    return () => {
      active = false;
      recovery.current?.close();
    };
  }, []);

  useEffect(() => {
    if (stage === "done" || stage === "expired") heading.current?.focus();
  }, [stage]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const input = password.current;
    if (!input || !recovery.current || busy.current) return;
    if (input.value.length < MIN_PASSWORD_LENGTH) {
      setError(`Usá al menos ${MIN_PASSWORD_LENGTH} caracteres.`);
      input.focus();
      return;
    }
    busy.current = true;
    setError("");
    setStage("saving");
    try {
      await recovery.current.update(input.value);
      setStage("done");
    } catch (cause) {
      const { status, code, name } = (cause ?? {}) as {
        name?: string;
        status?: number;
        code?: string;
      };
      if (
        status === 401 ||
        status === 403 ||
        name === "AuthSessionMissingError" ||
        code === "refresh_token_not_found" ||
        code === "refresh_token_already_used" ||
        code === "session_not_found" ||
        code === "session_expired"
      ) {
        recovery.current.close();
        setStage("expired");
        return;
      }
      setStage("ready");
      setError(
        code === "same_password"
          ? "Elegí una contraseña distinta de la anterior."
          : code === "weak_password"
            ? "Elegí una contraseña más segura."
            : "No pudimos guardar el cambio. Volvé a intentar.",
      );
      input.focus();
    } finally {
      busy.current = false;
    }
  }

  if (stage === "checking")
    return (
      <h1 ref={heading} role="status">
        Verificando el enlace…
      </h1>
    );
  if (stage === "expired" || stage === "done") {
    const done = stage === "done";
    return (
      <section className={styles.form} aria-labelledby="result-title">
        <span className={styles.success}>
          {done ? (
            <Check aria-hidden="true" />
          ) : (
            <KeyRound aria-hidden="true" />
          )}
        </span>
        <h1
          id="result-title"
          className={styles.intro}
          ref={heading}
          tabIndex={-1}
        >
          {done ? "Contraseña actualizada" : "Este enlace no funciona"}
        </h1>
        <p className={styles.description}>
          {done
            ? "Ya podés ingresar con tu contraseña nueva."
            : "Pedí otro enlace y abrí el último correo en el mismo navegador donde lo solicitaste."}
        </p>
        <Link
          className={styles.submit}
          href={done ? "/login" : "/forgot-password"}
        >
          {done ? "Iniciar sesión" : "Pedir otro enlace"}
        </Link>
        {!done && (
          <p className={styles.register}>
            <Link href="/login">Volver a iniciar sesión</Link>
          </p>
        )}
      </section>
    );
  }

  return (
    <form
      method="post"
      className={styles.form}
      noValidate
      aria-labelledby="reset-title"
      onSubmit={submit}
    >
      <h1 id="reset-title" ref={heading}>
        Creá una contraseña nueva
      </h1>
      <div className={styles.field}>
        <Label htmlFor="password">Nueva contraseña</Label>
        <PasswordInput
          ref={password}
          id="password"
          name="password"
          required
          minLength={MIN_PASSWORD_LENGTH}
          autoComplete="new-password"
          readOnly={stage === "saving"}
          aria-invalid={!!error}
          aria-describedby={
            error ? "requirement password-error" : "requirement"
          }
          onChange={() => setError("")}
        />
        <p id="requirement" className={styles.hint}>
          Mínimo {MIN_PASSWORD_LENGTH} caracteres.
        </p>
      </div>
      {error && (
        <p className={styles.error} id="password-error" role="alert">
          {error}
        </p>
      )}
      <SubmitButton loading={stage === "saving"} pending="Guardando…">
        Guardar contraseña
      </SubmitButton>
    </form>
  );
}
