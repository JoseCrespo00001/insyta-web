"use client";

import type { ReactNode } from "react";
import {
  ArrowUpRight,
  CircleAlert,
  ClipboardCheck,
  FileText,
  KeyRound,
  Upload,
} from "lucide-react";
import { useTranslations } from "next-intl";

import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Reveal } from "./reveal";
import home from "./home.module.css";
import styles from "./faq.module.css";

const questions = [
  ["upload", Upload],
  ["formats", FileText],
  ["audit", ClipboardCheck],
  ["recovery", CircleAlert],
  ["providers", KeyRound],
] as const;

const format = {
  strong: (text: ReactNode) => <strong>{text}</strong>,
  code: (text: ReactNode) => <code>{text}</code>,
};

export function Faq() {
  const t = useTranslations("faq");
  const nav = useTranslations("nav");

  return (
    <section
      id="faq"
      aria-labelledby="faq-heading"
      tabIndex={-1}
      className={`${home.wrap} ${styles.help}`}
    >
      <Reveal>
        <h2 id="faq-heading">{t("title")}</h2>
        <a href="#ejemplos" className={styles.examples}>
          {nav("examples")} <ArrowUpRight size={20} aria-hidden />
        </a>
      </Reveal>
      <Accordion type="single" collapsible className={styles.questions}>
        {questions.map(([id, Icon]) => (
          <AccordionItem key={id} value={id} className={styles.item}>
            <AccordionTrigger className={styles.trigger}>
              <span className={styles.icon} aria-hidden>
                <Icon />
              </span>
              <span>{t(`${id}.q`)}</span>
            </AccordionTrigger>
            <AccordionContent className={styles.answer}>
              <p>{t.rich(`${id}.a`, format)}</p>
              <p>{t.rich(`${id}.b`, format)}</p>
            </AccordionContent>
          </AccordionItem>
        ))}
      </Accordion>
    </section>
  );
}
