"use client";

import { useRef } from "react";
import { motion, useScroll } from "framer-motion";
import Link from "next/link";
import { ArrowUpRight, Menu } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import styles from "./home.module.css";

const sections = [
  { id: "como-funciona", key: "howItWorks" },
  { id: "prueba", key: "proof" },
  { id: "retorno", key: "return" },
  { id: "faq", key: "faq" },
  { id: "contacto", key: "contact" },
] as const;

export function Navbar() {
  const t = useTranslations("nav");
  const { scrollYProgress } = useScroll();
  const destination = useRef<string | null>(null);
  return (
    <header id="inicio" className={styles.header}>
      <motion.div
        className={styles.progress}
        aria-hidden
        style={{ scaleX: scrollYProgress }}
      />
      <div className={styles.wrap}>
        <Link href="/" className={styles.brand}>
          Insyta
        </Link>
        <nav className="hidden items-center gap-5 whitespace-nowrap text-[15px] font-medium lg:flex xl:gap-8">
          {sections.map(({ id, key }) => (
            <a key={id} href={`#${id}`} className="py-3">
              {t(key)}
            </a>
          ))}
        </nav>
        <div className="flex items-center gap-2 sm:gap-6">
          <Link
            href="/login"
            className="hidden py-3 text-[15px] font-semibold sm:block"
          >
            {t("login")}
          </Link>
          <Button
            asChild
            variant="outline"
            size="pill"
            className={styles.secondary}
          >
            <Link href="/register">
              {t("cta")} <ArrowUpRight aria-hidden />
            </Link>
          </Button>
          <Sheet>
            <SheetTrigger asChild>
              <button
                type="button"
                className="grid size-11 place-items-center rounded-full lg:hidden"
                aria-label={t("openMenu")}
              >
                <Menu />
              </button>
            </SheetTrigger>
            <SheetContent
              side="right"
              className="w-72 border-none bg-[#161C18] text-[#F6F7F1]"
              aria-describedby={undefined}
              onCloseAutoFocus={(event) => {
                // Safari devuelve el foco al menú y pierde la posición del enlace.
                if (!destination.current) return;
                const target = document.getElementById(destination.current);
                destination.current = null;
                if (!target) return;
                event.preventDefault();
                target.focus({ preventScroll: true });
                target.scrollIntoView();
              }}
            >
              <SheetTitle className="sr-only">Insyta</SheetTitle>
              <nav className="mt-10 flex flex-col">
                {sections.map(({ id, key }) => (
                  <SheetClose key={id} asChild>
                    <a
                      href={`#${id}`}
                      className="py-4"
                      onClick={() => {
                        destination.current = id;
                      }}
                    >
                      {t(key)}
                    </a>
                  </SheetClose>
                ))}
                <SheetClose asChild>
                  <Link
                    href="/login"
                    className="border-t border-white/20 py-4 text-[#DFFF78]"
                  >
                    {t("login")}
                  </Link>
                </SheetClose>
              </nav>
            </SheetContent>
          </Sheet>
        </div>
      </div>
    </header>
  );
}
