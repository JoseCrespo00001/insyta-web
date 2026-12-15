"use client";

import * as React from "react";
import Link from "next/link";
import {
  BadgeCheck,
  Bell,
  CreditCard,
  Plug,
  User,
  UsersRound,
  KeyRound,
} from "lucide-react";
import { toast } from "sonner";

import { QueryError } from "@/components/shared/query-error";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

import { Input } from "@/components/ui/input";

import { getInitials } from "@/lib/auth/session";
import { useSessionUser } from "@/lib/auth/use-session";
import { canEditProject } from "@/lib/projects/permissions";
import {
  useDeleteLlmKey,
  useLlmKeys,
  useMe,
  useSetLlmKey,
} from "@/lib/queries";
import { cn } from "@/lib/utils";

import { TeamSection } from "./team-section";

const SECTIONS = [
  { key: "perfil", label: "Perfil", icon: User },
  { key: "equipo", label: "Equipo", icon: UsersRound },
  { key: "extensiones", label: "Proveedores de IA", icon: KeyRound },
  { key: "integraciones", label: "Integraciones", icon: Plug },
  { key: "notificaciones", label: "Notificaciones", icon: Bell },
  { key: "facturacion", label: "Facturación", icon: CreditCard },
] as const;

type SectionKey = (typeof SECTIONS)[number]["key"];

function isSectionKey(value: string | undefined): value is SectionKey {
  return SECTIONS.some((s) => s.key === value);
}

export function PerfilView({
  initialSection,
  initialProject,
}: {
  initialSection?: string;
  initialProject?: string;
}) {
  // `initialSection` viene de ?section= (ej: el CTA del 402 apunta a
  // /perfil?section=extensiones, donde viven las API keys de LLM).
  const section = isSectionKey(initialSection) ? initialSection : "perfil";
  const me = useMe();
  const canManageProviders =
    !me.isLoading && !me.error && canEditProject(me.data?.role);
  const sections = SECTIONS.filter(
    ({ key }) => key !== "extensiones" || canManageProviders,
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Perfil</h1>
      </div>

      <div className="space-y-6">
        <nav aria-label="Configuración">
          <div className="flex flex-wrap gap-2">
            {sections.map(({ key, label, icon: Icon }) => (
              <Link
                key={key}
                href={`/perfil?section=${key}`}
                scroll={false}
                aria-current={section === key ? "page" : undefined}
                className={cn(
                  "flex min-h-11 items-center gap-2 rounded-full px-4 py-2 text-sm font-medium transition-colors",
                  section === key
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground",
                )}
              >
                <Icon className="h-4 w-4 shrink-0" />
                {label}
              </Link>
            ))}
          </div>
        </nav>

        <div className="lg:col-span-3">
          {section === "perfil" ? <PerfilSection /> : null}
          {section === "equipo" ? (
            <TeamSection initialProject={initialProject} />
          ) : null}
          {section === "extensiones" &&
            (me.isLoading ? (
              <p role="status">Consultando permisos…</p>
            ) : me.error ? (
              <QueryError error={me.error} retry={() => void me.refetch()} />
            ) : canManageProviders ? (
              <ApiKeyCard />
            ) : (
              <Card className="p-5" role="status">
                Tu rol no permite configurar proveedores de IA. Consultá con
                quien administra la organización.
              </Card>
            ))}
          {section === "integraciones" ? <ExtensionesSection /> : null}
          {section === "notificaciones" ? <NotificacionesSection /> : null}
          {section === "facturacion" ? <FacturacionSection /> : null}
        </div>
      </div>
    </div>
  );
}

const roleLabel: Record<string, string> = {
  owner: "Propietario/a",
  admin: "Administrador/a",
  editor: "Editor/a",
  member: "Integrante",
  viewer: "Revisor/a",
  reader: "Solo lectura",
};

const confirmationLabel = {
  loading: "Consultando confirmación…",
  confirmed: "Cuenta confirmada",
  pending: "Confirmación pendiente",
  unavailable: "Confirmación no disponible",
};

function PerfilSection() {
  const user = useSessionUser();
  return (
    <Card>
      <CardHeader>
        <CardTitle>Datos del usuario</CardTitle>
      </CardHeader>
      <CardContent className="space-y-5">
        <div className="flex items-center gap-4">
          <Avatar className="h-16 w-16">
            <AvatarFallback className="bg-primary/15 text-lg font-semibold">
              {getInitials(user.name)}
            </AvatarFallback>
          </Avatar>
          <div className="min-w-0 [overflow-wrap:anywhere]">
            <p className="text-xl font-semibold">{user.name}</p>
            <p className="text-muted-foreground">{user.email}</p>
            <div
              role="status"
              className="mt-2 flex flex-wrap items-center gap-2 text-sm"
            >
              <span
                className={cn(
                  "inline-flex items-center gap-1 rounded-full px-3 py-1 font-semibold",
                  user.confirmation === "confirmed"
                    ? "bg-primary text-primary-foreground"
                    : "bg-muted text-muted-foreground",
                )}
              >
                {user.confirmation === "confirmed" && (
                  <BadgeCheck aria-hidden className="size-4" />
                )}
                {confirmationLabel[user.confirmation]}
              </span>
              {user.confirmation === "confirmed" && (
                <span className="text-muted-foreground">
                  La confirmación puede ser automática.
                </span>
              )}
            </div>
          </div>
        </div>
        <dl className="grid gap-4 sm:grid-cols-2" aria-live="polite">
          {[
            ["Organización", user.orgName],
            ["Rol", roleLabel[user.role] ?? "Sin verificar"],
          ].map(([field, value]) => (
            <div key={field} className="rounded-2xl bg-muted p-4">
              <dt className="text-sm text-muted-foreground">{field}</dt>
              <dd className="font-semibold">
                {user.loading ? "Cargando…" : value}
              </dd>
            </div>
          ))}
        </dl>
      </CardContent>
    </Card>
  );
}

const EXTENSIONS = [
  { name: "WATI", detail: "WhatsApp Business (LATAM)" },
  { name: "Respond.io", detail: "Multi-canal" },
  { name: "Manychat", detail: "WhatsApp + Instagram" },
  { name: "Slack", detail: "Alertas en tu canal" },
];

const LLM_PROVIDERS = [
  {
    key: "anthropic",
    label: "Anthropic (Claude)",
    placeholder: "sk-ant-…",
    hint: "Al elegir Claude, Anthropic procesa los mensajes de la auditoría.",
  },
  {
    key: "deepseek",
    label: "DeepSeek",
    placeholder: "sk-…",
    hint: "Al elegir este motor, DeepSeek procesa los mensajes de la auditoría.",
  },
];

function ProviderKeyCard({
  provider,
  label,
  placeholder,
  hint,
  status,
  isLoading,
}: {
  provider: string;
  label: string;
  placeholder: string;
  hint: string;
  status?: { configured: boolean; masked: string | null };
  isLoading: boolean;
}) {
  const setKey = useSetLlmKey();
  const deleteKey = useDeleteLlmKey();
  const [value, setValue] = React.useState("");

  const busy = isLoading || setKey.isPending || deleteKey.isPending;
  function save() {
    if (busy) return;
    const key = value.trim();
    if (key.length < 8) {
      toast.error("Pegá una API key válida");
      return;
    }
    const toastId = toast.loading(`Guardando API key de ${label}…`);
    setKey.mutate(
      { provider, apiKey: key },
      {
        onSuccess: () => {
          toast.success(`API key de ${label} guardada`, { id: toastId });
          setValue("");
        },
        onError: (e) =>
          toast.error(
            e instanceof Error ? e.message : "No se pudo guardar la key",
            { id: toastId },
          ),
      },
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">API key — {label}</CardTitle>
        <CardDescription>{hint}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {isLoading ? (
          <p className="text-sm text-muted-foreground">Cargando…</p>
        ) : status?.configured ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3">
            <div className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-score-good" />
              <span className="text-sm">
                Configurada ·{" "}
                <code className="rounded bg-muted px-1.5 py-0.5 text-xs">
                  {status.masked}
                </code>
              </span>
            </div>
            <Button
              variant="outline"
              size="sm"
              className="text-destructive hover:text-destructive"
              disabled={busy}
              aria-label={`Eliminar clave de ${label}`}
              onClick={() => {
                if (
                  !window.confirm(
                    `¿Eliminar la clave de ${label} para tu organización?`,
                  )
                )
                  return;
                const toastId = toast.loading(
                  `Eliminando API key de ${label}…`,
                );
                deleteKey.mutate(provider, {
                  onSuccess: () =>
                    toast.success("API key eliminada", { id: toastId }),
                  onError: (e) =>
                    toast.error(
                      e instanceof Error
                        ? e.message
                        : "No se pudo eliminar la key",
                      { id: toastId },
                    ),
                });
              }}
            >
              Eliminar
            </Button>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">
            Agregá una clave para auditar con este proveedor.
          </p>
        )}

        <form
          className="flex flex-wrap gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            save();
          }}
        >
          <Input
            disabled={busy}
            className="min-w-0 flex-1 basis-36"
            aria-label={`Clave de ${label}`}
            type="password"
            placeholder={placeholder}
            autoComplete="off"
            value={value}
            onChange={(e) => setValue(e.target.value)}
          />
          <Button
            type="submit"
            aria-label={`Guardar clave de ${label}`}
            disabled={busy || !value.trim()}
          >
            {setKey.isPending ? "Guardando…" : "Guardar"}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}

function ApiKeyCard() {
  const { data: keys = [], isLoading, error, refetch } = useLlmKeys();
  if (error) return <QueryError error={error} retry={() => void refetch()} />;
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      {LLM_PROVIDERS.map((p) => (
        <ProviderKeyCard
          key={p.key}
          provider={p.key}
          label={p.label}
          placeholder={p.placeholder}
          hint={p.hint}
          status={keys.find((k) => k.provider === p.key)}
          isLoading={isLoading}
        />
      ))}
    </div>
  );
}

function ExtensionesSection() {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">Integraciones</h2>
          <p className="text-sm text-muted-foreground">
            Importá los chats desde la pestaña Conversaciones de tu proyecto.
          </p>
        </div>
        <Button asChild>
          <Link href="/projects">Elegir proyecto</Link>
        </Button>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        {EXTENSIONS.map((e) => (
          <Card key={e.name}>
            <CardContent className="flex items-center justify-between gap-3 p-4">
              <div className="min-w-0">
                <p className="font-medium">{e.name}</p>
                <p className="text-sm text-muted-foreground">{e.detail}</p>
              </div>
              <span className="text-sm text-muted-foreground">En estudio</span>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}

function NotificacionesSection() {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Notificaciones</CardTitle>
        <CardDescription>
          Las preferencias de notificaciones todavía no están disponibles.
        </CardDescription>
      </CardHeader>
    </Card>
  );
}
function FacturacionSection() {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Facturación</CardTitle>
        <CardDescription>
          La compra de créditos todavía no está disponible.
        </CardDescription>
      </CardHeader>
    </Card>
  );
}
