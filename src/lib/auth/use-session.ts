"use client";

import * as React from "react";

import { useMe } from "@/lib/queries";
import { createClient } from "@/utils/supabase/client";

export type SessionUser = {
  name: string;
  email: string;
  orgName: string;
  role: string;
  loading: boolean;
  confirmation: "loading" | "confirmed" | "pending" | "unavailable";
};

type Account = {
  id: string;
  email: string;
  name: string;
  confirmed: boolean;
};

// /me aporta el rol y la organización. El estado de confirmación viene de
// getUser, nunca de los metadatos editables de la cuenta.
export function useSessionUser(): SessionUser {
  const { data: me, isLoading } = useMe();
  const [account, setAccount] = React.useState<Account | null>();

  React.useEffect(() => {
    if (isLoading) return;
    let cancelled = false;
    setAccount(undefined);
    async function loadAccount() {
      try {
        const { data, error } = await createClient().auth.getUser();
        if (cancelled) return;
        const user = data.user;
        if (error || !user?.email) {
          setAccount(null);
          return;
        }
        const name = user.user_metadata?.full_name;
        setAccount({
          id: user.id,
          email: user.email,
          name: typeof name === "string" ? name : "",
          confirmed: !!user.email_confirmed_at,
        });
      } catch {
        if (!cancelled) setAccount(null);
      }
    }
    void loadAccount();
    return () => {
      cancelled = true;
    };
  }, [isLoading, me?.userId, me?.email]);

  // Si cambió la sesión, no mostrar ni siquiera durante un render los datos
  // de otra identidad o la confirmación de su correo anterior.
  const current =
    account && (!me || (me.userId === account.id && me.email === account.email))
      ? account
      : null;
  const email = me?.email || current?.email;
  return {
    name: me?.fullName || current?.name || email?.split("@")[0] || "Usuario",
    email: email || "—",
    orgName: me?.orgName || "—",
    role: me?.role || "",
    loading: isLoading,
    confirmation:
      isLoading || account === undefined
        ? "loading"
        : !current
          ? "unavailable"
          : current.confirmed
            ? "confirmed"
            : "pending",
  };
}
