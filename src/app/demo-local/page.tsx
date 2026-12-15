import { ArrowUpRight, ClipboardCheck, Crown, Eye } from "lucide-react";
import { cookies, headers } from "next/headers";
import Link from "next/link";
import { notFound } from "next/navigation";

import { hebraEmail, hebraNames, isLocalDemo } from "@/lib/local-demo";
import { createClient } from "@/utils/supabase/server";

export const metadata = { title: "Equipo de Hebra", robots: { index: false } };

const review = {
  role: "viewer",
  icon: ClipboardCheck,
  color: "bg-[#d9d6ff]",
  description:
    "Revisa conversaciones, deja notas y cambia el estado de sus tarjetas asignadas.",
};

const profiles = {
  Ana: {
    role: "owner",
    label: "Propietaria",
    icon: Crown,
    color: "bg-[#dfff78]",
    description:
      "Administra el negocio, importa chats, configura supervisores, invita al equipo y ejecuta auditorías.",
  },
  Bruno: { ...review, label: "Revisor" },
  Carla: { ...review, label: "Revisora" },
  Lucas: {
    role: "reader",
    label: "Observador",
    icon: Eye,
    color: "bg-[#bce8e4]",
    description:
      "Consulta conversaciones y resultados en modo de solo lectura.",
  },
};

export default async function DemoLocalPage() {
  if (!isLocalDemo((await headers()).get("host"))) notFound();

  const auth = createClient(await cookies());
  const { data } = await auth.auth.getUser();
  const team = "/perfil?section=equipo";

  return (
    <main className="min-h-dvh bg-[#161c18] px-5 py-8 text-[#f6f7f1] sm:px-10 sm:py-12">
      <div className="mx-auto max-w-4xl">
        <header className="flex items-center justify-between gap-3 border-b border-white/15 pb-5">
          <span className="flex items-center gap-2 text-2xl font-bold tracking-tight">
            <span
              aria-hidden
              className="size-8 bg-[#dfff78] [mask:url(/logos/logo_verde.svg)_center/contain_no-repeat]"
            />
            Insyta
          </span>
          <span className="rounded-full bg-white/10 px-4 py-2 text-sm font-semibold">
            Equipo local
          </span>
        </header>
        <h1 className="mt-8 text-4xl font-bold tracking-tight sm:text-5xl">
          Hebra del Suquía
        </h1>
        <p className="mb-6 mt-3 text-[#c7d0c9]">
          Elegí un perfil e ingresá con su contraseña para abrir Equipo.
        </p>
        <div className="grid gap-4 md:grid-cols-2">
          {hebraNames.map((name) => {
            const {
              role,
              label,
              description,
              icon: Icon,
              color,
            } = profiles[name];
            const email = hebraEmail(name);
            const active = data.user?.email === email;
            return (
              <Link
                key={name}
                prefetch={false}
                href={
                  active
                    ? team
                    : `/login?next=${encodeURIComponent(team)}&hebra=${name}`
                }
                className={`group flex flex-col rounded-3xl border bg-[#212923] p-5 transition-colors hover:border-[#dfff78] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#dfff78] sm:p-6 ${active ? "border-[#dfff78]" : "border-white/15"}`}
              >
                <div className="flex items-center gap-3">
                  <span
                    className={`grid size-12 shrink-0 place-items-center rounded-2xl text-[#161c18] ${color}`}
                  >
                    <Icon aria-hidden />
                  </span>
                  <div>
                    <h2 className="text-2xl font-bold">{name}</h2>
                    <p className="text-sm font-semibold">
                      {label} · {role}
                    </p>
                  </div>
                </div>
                <p className="mt-4 break-all font-medium">{email}</p>
                <p className="mb-5 mt-1 flex-1 text-[#c7d0c9]">{description}</p>
                <span className="flex min-h-11 items-center justify-between rounded-full bg-white/10 px-4 font-bold group-hover:bg-[#dfff78] group-hover:text-[#161c18]">
                  {active
                    ? `Ir a Equipo como ${name}`
                    : `Ingresar como ${name}`}
                  <ArrowUpRight aria-hidden size={19} />
                </span>
              </Link>
            );
          })}
        </div>
        <p className="mt-5 text-sm text-[#c7d0c9]">
          Para probar varios roles a la vez, usá un perfil de navegador
          diferente para cada persona.
        </p>
      </div>
    </main>
  );
}
