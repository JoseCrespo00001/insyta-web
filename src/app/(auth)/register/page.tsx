"use client";

import * as React from "react";
import { useQueryClient } from "@tanstack/react-query";
import { MailCheck } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api } from "@/lib/api";
import { createClient } from "@/utils/supabase/client";
import {
  MIN_PASSWORD_LENGTH,
  PasswordInput,
  SubmitButton,
} from "../auth-controls";
import styles from "../auth-form.module.css";

type RegistrationError = {
  field?: "name" | "email" | "password";
  message: string;
};

const connectionError =
  "No pudimos conectarnos. Revisá tu conexión y volvé a intentar.";

function registrationError(error: {
  code?: string;
  status?: number;
  name: string;
  message: string;
}): RegistrationError {
  if (error.name === "AuthRetryableFetchError" || error.status === 0) {
    return { message: connectionError };
  }
  if (error.status === 429 || error.code === "over_email_send_rate_limit") {
    return {
      message:
        "Hubo demasiados intentos. Esperá unos minutos antes de volver a registrarte.",
    };
  }
  if (error.code === "weak_password") {
    return {
      field: "password",
      message:
        "Elegí una contraseña más segura. Combiná letras, números y símbolos.",
    };
  }
  if (error.code === "email_address_invalid") {
    return {
      field: "email",
      message: "Revisá la dirección de correo o probá con otra.",
    };
  }
  if (
    error.code === "email_exists" ||
    error.code === "user_already_exists" ||
    error.message === "User already registered"
  ) {
    return {
      field: "email",
      message: "Si ya tenés una cuenta, iniciá sesión o usá otro correo.",
    };
  }
  return {
    message: "No pudimos crear la cuenta. Volvé a intentar en unos minutos.",
  };
}

export default function RegisterPage() {
  const router = useRouter();
  const [destination, setDestination] = React.useState("/dashboard");
  React.useEffect(() => {
    if (
      new URLSearchParams(window.location.search).get("next") === "/invitacion"
    ) {
      setDestination("/invitacion");
    }
  }, []);
  const loginLink =
    destination === "/invitacion" ? "/login?next=/invitacion" : "/login";
  const queryClient = useQueryClient();
  const name = React.useRef<HTMLInputElement>(null);
  const email = React.useRef<HTMLInputElement>(null);
  const password = React.useRef<HTMLInputElement>(null);
  const submitting = React.useRef(false);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<RegistrationError | null>(null);
  const [sentTo, setSentTo] = React.useState<string | null>(null);
  const [fullName, setFullName] = React.useState("");

  function showError(problem: RegistrationError) {
    setError(problem);
    if (problem.field) {
      const fields = { name, email, password };
      fields[problem.field].current?.focus();
    }
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (
      submitting.current ||
      !name.current ||
      !email.current ||
      !password.current
    )
      return;
    const displayName = name.current.value.trim();
    const address = email.current.value.trim();
    if (!displayName) {
      return showError({ field: "name", message: "Ingresá tu nombre." });
    }
    if (!email.current.validity.valid) {
      return showError({
        field: "email",
        message: "Ingresá un correo electrónico válido.",
      });
    }
    if (password.current.value.length < MIN_PASSWORD_LENGTH) {
      return showError({
        field: "password",
        message: "La contraseña es demasiado corta.",
      });
    }

    submitting.current = true;
    setLoading(true);
    setError(null);
    try {
      const { data, error: authError } = await createClient().auth.signUp({
        email: address,
        password: password.current.value,
        options: {
          data: { full_name: displayName },
          emailRedirectTo: `${window.location.origin}/auth/callback?next=${destination}`,
        },
      });
      if (authError) {
        showError(registrationError(authError));
      } else if (data.session) {
        queryClient.clear();
        try {
          await api.post("/api/v1/auth/bootstrap");
        } catch {
          // BootstrapGate vuelve a intentar al ingresar al área privada.
        }
        router.replace(destination);
        router.refresh();
        return;
      } else {
        setFullName(displayName);
        setSentTo(address);
      }
    } catch {
      showError({ message: connectionError });
    }
    submitting.current = false;
    setLoading(false);
  }

  if (sentTo) {
    return (
      <section className={styles.form} aria-labelledby="confirm-title">
        <span className={styles.success} aria-hidden="true">
          <MailCheck />
        </span>
        <h1
          id="confirm-title"
          className={styles.intro}
          tabIndex={-1}
          ref={(title) => title?.focus()}
        >
          Revisá tu correo
        </h1>
        <p className={styles.description}>
          Te enviamos un enlace a{" "}
          <strong className="break-words">{sentTo}</strong>. Abrilo en este
          navegador para activar tu cuenta. Si no lo ves, revisá la carpeta de
          spam.
          {destination === "/invitacion" &&
            " Después, volvé a abrir tu invitación al proyecto."}
        </p>
        <Button
          type="button"
          variant="outline"
          size="pill"
          className={styles.secondary}
          onClick={() => setSentTo(null)}
        >
          Usar otro correo
        </Button>
        <p className={styles.register}>
          <Link href={loginLink}>Volver a iniciar sesión</Link>
        </p>
      </section>
    );
  }

  return (
    <form
      className={styles.form}
      aria-labelledby="register-title"
      method="post"
      noValidate
      onSubmit={handleSubmit}
    >
      <h1 id="register-title">Creá tu cuenta</h1>
      <div className={styles.field}>
        <Label htmlFor="name">Nombre</Label>
        <Input
          ref={name}
          id="name"
          name="name"
          autoComplete="name"
          placeholder="Tu nombre"
          required
          defaultValue={fullName}
          readOnly={loading}
          aria-invalid={error?.field === "name"}
          aria-describedby={
            error?.field === "name" ? "register-error" : undefined
          }
          onChange={() => setError(null)}
        />
      </div>
      <div className={styles.field}>
        <Label htmlFor="email">Correo electrónico</Label>
        <Input
          ref={email}
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          autoCapitalize="none"
          spellCheck={false}
          placeholder="tu@email.com"
          required
          autoFocus={Boolean(fullName)}
          readOnly={loading}
          aria-invalid={error?.field === "email"}
          aria-describedby={
            error?.field === "email" ? "register-error" : undefined
          }
          onChange={() => setError(null)}
        />
      </div>
      <div className={styles.field}>
        <Label htmlFor="password">Contraseña</Label>
        <PasswordInput
          ref={password}
          id="password"
          name="password"
          minLength={MIN_PASSWORD_LENGTH}
          autoComplete="new-password"
          required
          readOnly={loading}
          aria-invalid={error?.field === "password"}
          aria-describedby={
            error?.field === "password"
              ? "password-requirement register-error"
              : "password-requirement"
          }
          onChange={() => setError(null)}
        />
        <p id="password-requirement" className={styles.hint}>
          Mínimo {MIN_PASSWORD_LENGTH} caracteres.
        </p>
      </div>
      {error && (
        <p id="register-error" role="alert" className={styles.error}>
          {error.message}
        </p>
      )}
      <SubmitButton loading={loading} pending="Creando cuenta…">
        Crear cuenta
      </SubmitButton>
      <p className={`${styles.hint} mt-3 text-center`}>
        Al registrarte aceptás los términos y la política de privacidad.
      </p>
      <p className={styles.register}>
        ¿Ya tenés cuenta? <Link href={loginLink}>Iniciá sesión</Link>
      </p>
    </form>
  );
}
