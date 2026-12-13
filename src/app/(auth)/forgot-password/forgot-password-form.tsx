"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { MailCheck } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { requestRecovery } from "@/lib/auth/recovery";
import { SubmitButton } from "../auth-controls";
import styles from "../auth-form.module.css";

export function ForgotPasswordForm() {
  const email = useRef<HTMLInputElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const busy = useRef(false);
  const [status, setStatus] = useState<"ready" | "sending" | "sent">("ready");
  const [error, setError] = useState("");
  const [invalid, setInvalid] = useState(false);
  const [address, setAddress] = useState("");

  useEffect(() => {
    if (status === "sent") heading.current?.focus();
  }, [status]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const input = email.current;
    if (busy.current || !input) return;
    if (!input.validity.valid) {
      setInvalid(true);
      setError("Ingresá un correo electrónico válido.");
      input.focus();
      return;
    }
    const value = input.value.trim();
    busy.current = true;
    setError("");
    setAddress(value);
    setStatus("sending");
    try {
      await requestRecovery(value);
      setStatus("sent");
    } catch (cause) {
      if (
        cause &&
        typeof cause === "object" &&
        "code" in cause &&
        cause.code === "user_not_found"
      ) {
        setStatus("sent");
        return;
      }
      setStatus("ready");
      setError(
        cause &&
          typeof cause === "object" &&
          "status" in cause &&
          cause.status === 429
          ? "Esperá unos minutos antes de pedir otro enlace."
          : "No pudimos solicitar el enlace. Revisá tu conexión y volvé a intentar.",
      );
    } finally {
      busy.current = false;
    }
  }

  const back = (
    <p className={styles.register}>
      <Link href="/login">Volver a iniciar sesión</Link>
    </p>
  );
  if (status === "sent") {
    return (
      <section className={styles.form} aria-labelledby="sent-title">
        <span className={styles.success}>
          <MailCheck aria-hidden="true" />
        </span>
        <h1
          className={styles.intro}
          tabIndex={-1}
          ref={heading}
          id="sent-title"
        >
          Revisá tu correo
        </h1>
        <p className={styles.description}>
          Si hay una cuenta con <strong>{address}</strong>, vas a recibir un
          enlace. Abrilo en este navegador.
        </p>
        <p className={styles.hint}>Si no llega, revisá la carpeta de spam.</p>
        <button
          type="button"
          className={styles.secondary}
          onClick={() => setStatus("ready")}
        >
          Revisar correo y volver a pedirlo
        </button>
        {back}
      </section>
    );
  }

  return (
    <form
      method="post"
      noValidate
      className={styles.form}
      onSubmit={submit}
      aria-labelledby="forgot-title"
    >
      <h1 className={styles.intro} id="forgot-title">
        Recuperá tu contraseña
      </h1>
      <p className={styles.description}>
        Ingresá el correo de tu cuenta para recibir un enlace y crear una
        contraseña nueva.
      </p>
      <div className={styles.field}>
        <Label htmlFor="email">Correo electrónico</Label>
        <Input
          id="email"
          name="email"
          ref={email}
          required
          type="email"
          autoComplete="email"
          autoCapitalize="none"
          spellCheck={false}
          placeholder="tu@email.com"
          readOnly={status === "sending"}
          defaultValue={address}
          autoFocus={!!address}
          aria-invalid={invalid}
          aria-describedby={invalid ? "email-error" : undefined}
          onChange={() => {
            setError("");
            setInvalid(false);
          }}
        />
      </div>
      {error && (
        <p id="email-error" className={styles.error} role="alert">
          {error}
        </p>
      )}
      <SubmitButton loading={status === "sending"} pending="Enviando…">
        Enviar enlace
      </SubmitButton>
      {back}
    </form>
  );
}
