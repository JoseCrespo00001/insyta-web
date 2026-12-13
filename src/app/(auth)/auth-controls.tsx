"use client";

import * as React from "react";
import { ArrowRight, Eye, EyeOff, LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, type InputProps } from "@/components/ui/input";
import styles from "./auth-form.module.css";

export const MIN_PASSWORD_LENGTH = 8;

export const PasswordInput = React.forwardRef<
  HTMLInputElement,
  Omit<InputProps, "type">
>(function PasswordInput({ id, ...props }, ref) {
  const [visible, setVisible] = React.useState(false);
  return (
    <div className={styles.password}>
      <Input
        {...props}
        ref={ref}
        id={id}
        type={visible ? "text" : "password"}
      />
      <Button
        type="button"
        size="icon"
        variant="ghost"
        className={styles.toggle}
        aria-label={visible ? "Ocultar contraseña" : "Mostrar contraseña"}
        aria-controls={id}
        onClick={() => setVisible((v) => !v)}
      >
        {visible ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
      </Button>
    </div>
  );
});

export function SubmitButton({
  loading,
  pending,
  children,
}: {
  loading: boolean;
  pending: string;
  children: React.ReactNode;
}) {
  return (
    <Button
      type="submit"
      size="pill"
      disabled={loading}
      className={styles.submit}
    >
      {loading ? (
        <>
          <span role="status">{pending}</span>
          <LoaderCircle
            aria-hidden="true"
            className="motion-safe:animate-spin"
          />
        </>
      ) : (
        <>
          {children} <ArrowRight aria-hidden="true" />
        </>
      )}
    </Button>
  );
}
