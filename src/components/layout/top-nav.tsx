"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import {
  FolderKanban,
  ClipboardCheck,
  ChevronRight,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Radio,
  Sparkles,
  Sun,
} from "lucide-react";
import { useTheme } from "next-themes";
import { useEffect, useId, useRef, useState } from "react";

import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  Sheet,
  SheetContent,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { getInitials } from "@/lib/auth/session";
import { useSessionUser } from "@/lib/auth/use-session";
import { createClient } from "@/utils/supabase/client";
import { cn } from "@/lib/utils";

const NAV = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/projects", label: "Proyectos", icon: FolderKanban },
  { href: "/conversations", label: "Conversaciones", icon: MessageSquare },
  { href: "/supervisor", label: "Supervisor", icon: Radio },
  { href: "/improvements", label: "Mejoras", icon: Sparkles },
] as const;

const rail =
  "bg-[#161C18] text-[#F6F7F1] [&_:focus-visible]:outline [&_:focus-visible]:outline-[3px] [&_:focus-visible]:outline-offset-2 [&_:focus-visible]:outline-[#D9D6FF]";
const item =
  "flex min-h-12 w-full items-center gap-3 overflow-hidden rounded-2xl px-3.5 text-left text-[15px] font-semibold text-white/80 hover:bg-white/10 hover:text-white motion-safe:transition-colors [&>svg]:size-5 [&>svg]:shrink-0";
const labelStyle =
  "whitespace-nowrap group-data-[expanded=false]/rail:opacity-0 motion-safe:transition-opacity";

export function TopNav() {
  const pathname = usePathname();
  const router = useRouter();
  const { resolvedTheme, setTheme } = useTheme();
  const user = useSessionUser();
  const client = useQueryClient();
  const [open, setOpen] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const aside = useRef<HTMLElement>(null);
  const railId = useId();

  // Escape también debe funcionar cuando el puntero abrió el panel sin foco.
  useEffect(() => {
    if (!expanded) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setExpanded(false);
    }
    function dismissOutside(event: PointerEvent) {
      if (
        event.target instanceof Node &&
        !aside.current?.contains(event.target)
      ) {
        setExpanded(false);
      }
    }
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", dismissOutside);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", dismissOutside);
    };
  }, [expanded]);

  function closeMenus() {
    setExpanded(false);
    setOpen(false);
  }

  async function handleLogout() {
    await createClient().auth.signOut();
    client.clear();
    router.push("/login");
    router.refresh();
  }

  const brand = (
    <Link
      href="/dashboard"
      onClick={closeMenus}
      className="flex min-h-12 w-fit max-w-full shrink-0 items-center gap-2 overflow-hidden rounded-xl text-3xl font-bold tracking-tight lg:px-2"
    >
      <span
        aria-hidden
        className="size-8 shrink-0 bg-[#DFFF78] [mask:url(/logos/logo_verde.svg)_center/contain_no-repeat]"
      />
      <span className={labelStyle}>Insyta</span>
    </Link>
  );

  const projectDetail = /^\/projects\/[^/]+$/.test(pathname);
  const links = (
    <>
      <nav
        aria-label="Principal"
        className="my-5 grid shrink-0 grid-cols-1 gap-1.5"
      >
        {NAV.map(({ href, label, icon: Icon }) => {
          const active = pathname === href || pathname.startsWith(`${href}/`);
          return (
            <div key={href}>
              <Link
                href={href}
                onClick={closeMenus}
                aria-current={active ? "page" : undefined}
                className={cn(
                  item,
                  active &&
                    "bg-[#DFFF78] text-[#18211B] hover:bg-[#DFFF78] hover:text-[#18211B]",
                )}
              >
                <Icon aria-hidden size={20} strokeWidth={1.8} />
                <span className={labelStyle}>{label}</span>
              </Link>
              {href === "/projects" && projectDetail && (
                <Link
                  href={`${pathname}?tab=auditorias`}
                  className={cn(
                    item,
                    "mt-1 min-h-11 bg-white/5 text-sm text-[#D9D6FF]",
                  )}
                  onClick={closeMenus}
                >
                  <ClipboardCheck aria-hidden size={17} />
                  <span className={labelStyle}>Auditorías</span>
                </Link>
              )}
            </div>
          );
        })}
      </nav>
      <div className="mt-auto grid shrink-0 grid-cols-1 gap-1 border-t border-white/15 pt-3">
        <button
          type="button"
          onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
          className={item}
        >
          <Sun aria-hidden size={19} className="hidden dark:block" />
          <Moon aria-hidden size={19} className="dark:hidden" />
          <span className={labelStyle}>Cambiar tema</span>
        </button>
        <button type="button" onClick={handleLogout} className={item}>
          <LogOut aria-hidden size={19} />
          <span className={labelStyle}>Cerrar sesión</span>
        </button>
        <Link
          href="/perfil"
          aria-label="Mi perfil"
          aria-current={pathname === "/perfil" ? "page" : undefined}
          onClick={closeMenus}
          className="mt-2 flex min-w-0 items-center gap-3 overflow-hidden rounded-2xl bg-white/[0.065] p-1 hover:bg-white/10 hover:text-[#DFFF78] aria-[current=page]:ring-2 aria-[current=page]:ring-[#D9D6FF]"
        >
          <Avatar aria-hidden>
            <AvatarFallback className="bg-[#D9D6FF] font-bold text-[#18211B]">
              {getInitials(user.name)}
            </AvatarFallback>
          </Avatar>
          <span className={cn(labelStyle, "min-w-0")}>
            <strong className="block truncate text-[15px]">{user.name}</strong>
            <span className="block truncate text-sm text-white/70">
              {user.orgName}
            </span>
          </span>
          <ChevronRight
            aria-hidden
            size={16}
            className={cn(labelStyle, "ml-auto mr-1.5 shrink-0")}
          />
        </Link>
      </div>
    </>
  );

  return (
    <>
      {/* La reserva no cambia de ancho. El panel crece sobre el contenido. */}
      <div className="relative z-40 hidden w-[72px] shrink-0 lg:block">
        <aside
          ref={aside}
          data-expanded={expanded}
          aria-label="Navegación lateral"
          onPointerEnter={(event) => {
            if (event.pointerType !== "touch") setExpanded(true);
          }}
          onPointerLeave={(event) => {
            if (
              event.pointerType !== "touch" &&
              !event.currentTarget.querySelector(":focus-visible")
            ) {
              setExpanded(false);
            }
          }}
          onFocus={(event) => {
            if (event.target.matches(":focus-visible")) setExpanded(true);
          }}
          onBlur={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget))
              setExpanded(false);
          }}
          className={cn(
            rail,
            "group/rail absolute inset-y-0 left-0 flex w-full flex-col overflow-x-hidden overflow-y-auto px-3 py-5 [scrollbar-width:none] motion-safe:transition-[width,box-shadow] motion-safe:duration-200 motion-safe:ease-out",
            expanded && "w-[232px] shadow-2xl",
          )}
        >
          {brand}
          <button
            type="button"
            aria-expanded={expanded}
            aria-controls={railId}
            onClick={() => setExpanded(!expanded)}
            className={cn(
              item,
              "mt-2 hidden [@media(any-pointer:coarse)]:flex [@media(hover:none)]:flex",
            )}
          >
            {expanded ? (
              <PanelLeftClose aria-hidden />
            ) : (
              <PanelLeftOpen aria-hidden />
            )}
            <span className={labelStyle}>
              {expanded ? "Contraer menú" : "Expandir menú"}
            </span>
          </button>
          <div id={railId} className="flex flex-1 flex-col">
            {links}
          </div>
        </aside>
      </div>
      <header
        className={cn(
          rail,
          "flex items-center justify-between px-4 py-3 lg:hidden",
        )}
      >
        {brand}
        <Sheet open={open} onOpenChange={setOpen}>
          <SheetTrigger asChild>
            <button
              type="button"
              className="grid size-11 place-items-center rounded-full border border-white/20"
              aria-label="Abrir menú"
            >
              <Menu aria-hidden />
            </button>
          </SheetTrigger>
          <SheetContent
            side="left"
            aria-describedby={undefined}
            className={cn(
              rail,
              "flex w-[min(310px,90vw)] flex-col rounded-r-[26px] gap-0 overflow-y-auto border-0 px-4 pb-6 pt-5 [&>button:last-child]:grid [&>button:last-child]:size-11 [&>button:last-child]:place-items-center",
            )}
          >
            <SheetTitle className="sr-only">Menú de Insyta</SheetTitle>
            {brand}
            {links}
          </SheetContent>
        </Sheet>
      </header>
    </>
  );
}
