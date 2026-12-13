"use client";

import { useEffect, useRef, useState } from "react";
import { motion, useReducedMotion, useSpring } from "framer-motion";
import Link from "next/link";
import { ArrowUpRight, CirclePlay, AudioLines, ArrowLeft } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { ConversationCards } from "./conversation-cards";
import { ConversationExpediente } from "./conversation-expediente";
import type { Conversation } from "@/lib/landing/conversations";
import { AuditScene } from "./audit-scene";
import scene from "./audit-scene.module.css";
import styles from "./home.module.css";

export function Hero() {
  const t = useTranslations("hero");
  const [selected, setSelected] = useState<Conversation | null>(null);
  const report = useRef<HTMLDivElement>(null);
  const examples = useRef<HTMLDivElement>(null);

  const [showChats, setShowChats] = useState(false);

  useEffect(() => {
    function syncExamples() {
      const open = window.location.hash === "#ejemplos";
      setShowChats(open);
      if (!open) setSelected(null);
    }
    syncExamples();
    window.addEventListener("hashchange", syncExamples);
    return () => window.removeEventListener("hashchange", syncExamples);
  }, []);

  const reduce = useReducedMotion();
  const rotateX = useSpring(0, { stiffness: 190, damping: 24 });
  const rotateY = useSpring(0, { stiffness: 190, damping: 24 });

  return (
    <section className={styles.wrap} aria-labelledby="hero-title">
      <div className={styles.hero}>
        <div className={styles.intro}>
          <p className={styles.label}>
            <AudioLines aria-hidden size={23} />
            {t("badge")}
          </p>
          <h1 id="hero-title">
            {t("lineOne")}
            <br />
            {t("lineTwo")}
            <br />
            <span>{t("accent")}</span>
          </h1>
          <p className={styles.description}>{t("subtitle")}</p>
          <div className={styles.actions}>
            <Button asChild size="pill" className={styles.primary}>
              <Link href="/register">
                {t("ctaPrimary")}
                <ArrowUpRight aria-hidden />
              </Link>
            </Button>
            <Button
              asChild
              size="pill"
              variant="outline"
              className={styles.secondary}
            >
              <a href="#como-funciona">
                <CirclePlay aria-hidden />
                {t("ctaSecondary")}
              </a>
            </Button>
          </div>
        </div>
        <div
          id="ejemplos"
          className={styles.demo}
          ref={examples}
          tabIndex={-1}
          onPointerMove={(event) => {
            if (!showChats || reduce || event.pointerType !== "mouse") return;
            const box = event.currentTarget.getBoundingClientRect();
            rotateX.set((0.5 - (event.clientY - box.top) / box.height) * 7);
            rotateY.set(((event.clientX - box.left) / box.width - 0.5) * 9);
          }}
          onPointerLeave={() => {
            rotateX.set(0);
            rotateY.set(0);
          }}
        >
          {showChats ? (
            <>
              <motion.div style={reduce ? undefined : { rotateX, rotateY }}>
                <ConversationCards
                  onSelect={(conversation) => {
                    if (selected?.id === conversation.id) {
                      report.current?.scrollIntoView();
                      return;
                    }
                    setSelected(conversation);
                  }}
                  selectedId={selected?.id}
                />
              </motion.div>
              <button
                type="button"
                className={scene.back}
                onClick={() => {
                  window.history.replaceState(
                    window.history.state,
                    "",
                    window.location.pathname + window.location.search,
                  );
                  setShowChats(false);
                  setSelected(null);
                  examples.current?.focus({ preventScroll: true });
                  examples.current?.scrollIntoView({ block: "center" });
                }}
              >
                <ArrowLeft size={18} aria-hidden />
                {t("back")}
              </button>
            </>
          ) : (
            <AuditScene />
          )}
        </div>
      </div>
      <div ref={report}>
        <ConversationExpediente
          conversation={selected}
          onClose={() => {
            setSelected(null);
            examples.current
              ?.querySelector<HTMLButtonElement>("button[aria-expanded]")
              ?.focus({ preventScroll: true });
            examples.current?.scrollIntoView({ block: "center" });
          }}
        />
      </div>
    </section>
  );
}
