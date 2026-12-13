"use client";

import * as React from "react";
import { useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Eye, EyeOff, LoaderCircle } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api } from "@/lib/api";
import { loginDestination } from "@/lib/auth/login-destination";
import { createClient } from "@/utils/supabase/client";
import styles from "./login.module.css";

const connectionError =
  "No pudimos conectarnos. Revisá tu conexión y volvé a intentar.";

function loginError(error: {
  code?: string;
  status?: number;
  name: string;
  message: string;
}) {
  if (error.name === "AuthRetryableFetchError" || error.status === 0)
    return connectionError;
  if (error.status === 429 || error.code === "over_request_rate_limit") {
    return "Hubo demasiados intentos. Esperá unos minutos antes de volver a ingresar.";
  }
  if (
    error.code === "email_not_confirmed" ||
    error.message === "Email not confirmed"
  ) {
    return "Revisá tu correo y confirmá tu cuenta antes de iniciar sesión.";
  }
  if (
    error.code === "invalid_credentials" ||
    error.message === "Invalid login credentials"
  ) {
    return "El correo o la contraseña son incorrectos. Revisá los datos y volvé a intentar.";
  }
  return "No pudimos iniciar sesión. Volvé a intentar en unos minutos.";
}

type LoginError = { field?: "email" | "password"; message: string };

// GoTrue solo admite correo y contraseña hasta configurar los retornos OAuth.
export default function LoginPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const email = React.useRef<HTMLInputElement>(null);
  const password = React.useRef<HTMLInputElement>(null);
  const submitting = React.useRef(false);
  const [visible, setVisible] = React.useState(false);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<LoginError | null>(null);

  React.useEffect(() => {
    const url = new URL(window.location.href);
    if (!url.searchParams.has("error")) return;
    setError({
      message:
        "No pudimos validar el enlace. Iniciá sesión con tu correo y contraseña.",
    });
    url.searchParams.delete("error");
    window.history.replaceState(window.history.state, "", url);
  }, []);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current || !email.current || !password.current) return;

    if (!email.current.validity.valid) {
      setError({
        field: "email",
        message: "Ingresá un correo electrónico válido.",
      });
      email.current.focus();
      return;
    }
    if (!password.current.value) {
      setError({ field: "password", message: "Ingresá tu contraseña." });
      password.current.focus();
      return;
    }

    const destination = loginDestination(
      new URLSearchParams(window.location.search).get("next"),
    );
    submitting.current = true;
    setLoading(true);
    setError(null);
    try {
      const { error: authError } = await createClient().auth.signInWithPassword(
        {
          email: email.current.value.trim(),
          password: password.current.value,
        },
      );
      if (authError) {
        setError({ message: loginError(authError) });
      } else {
        // Tras un 401 se puede entrar con otra cuenta sin pasar por el logout.
        queryClient.clear();
        try {
          await api.post("/api/v1/auth/bootstrap");
        } catch {
          // BootstrapGate vuelve a intentar al ingresar al área privada.
        }
        router.replace(destination);
        router.refresh();
        return;
      }
    } catch {
      setError({ message: connectionError });
    }
    submitting.current = false;
    setLoading(false);
  }

  return (
    <form
      className={styles.form}
      aria-labelledby="login-title"
      method="post"
      noValidate
      onSubmit={handleSubmit}
    >
      <h1 id="login-title">Iniciá sesión</h1>
      <div className={styles.field}>
        <Label htmlFor="email">Correo electrónico</Label>
        <Input
          ref={email}
          id="email"
          name="email"
          type="email"
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          placeholder="tu@email.com"
          required
          readOnly={loading}
          aria-invalid={error?.field === "email"}
          aria-describedby={
            error?.field === "email" ? "login-error" : undefined
          }
          onChange={() => setError(null)}
        />
      </div>
      <div className={styles.field}>
        <Label htmlFor="password">Contraseña</Label>
        <div className={styles.password}>
          <Input
            ref={password}
            id="password"
            name="password"
            type={visible ? "text" : "password"}
            autoComplete="current-password"
            required
            readOnly={loading}
            aria-invalid={error?.field === "password"}
            aria-describedby={
              error?.field === "password" ? "login-error" : undefined
            }
            onChange={() => setError(null)}
          />
          <Button
            type="button"
            size="icon"
            variant="ghost"
            className={styles.toggle}
            aria-label={visible ? "Ocultar contraseña" : "Mostrar contraseña"}
            aria-controls="password"
            onClick={() => setVisible((value) => !value)}
          >
            {visible ? (
              <EyeOff aria-hidden="true" />
            ) : (
              <Eye aria-hidden="true" />
            )}
          </Button>
        </div>
      </div>
      <Link className={styles.forgot} href="/forgot-password">
        ¿Olvidaste tu contraseña?
      </Link>
      {error && (
        <p id="login-error" role="alert" className={styles.error}>
          {error.message}
        </p>
      )}
      <Button
        type="submit"
        size="pill"
        disabled={loading}
        className={styles.submit}
      >
        {loading ? (
          <>
            <span role="status">Entrando…</span>
            <LoaderCircle
              aria-hidden="true"
              className="motion-safe:animate-spin"
            />
          </>
        ) : (
          <>
            Iniciar sesión <ArrowRight aria-hidden="true" />
          </>
        )}
      </Button>
      <p className={styles.register}>
        ¿No tenés cuenta? <Link href="/register">Crear cuenta</Link>
      </p>
    </form>
  );
}
