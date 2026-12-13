"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { ArrowRight, Bot, Check, RotateCcw, ScanLine, X } from "lucide-react";
import { Reveal } from "./reveal";
import home from "./home.module.css";
import styles from "./story.module.css";

export function Problem() {
  const t = useTranslations("problem");
  const [fixed, setFixed] = useState(false);
  const Verdict = fixed ? Check : X;
  return (
    <section id="problema" className={home.wrap}>
      <div className={home.sectionHeading}>
        <h2>{t("eyebrow")}</h2>
        <ScanLine aria-hidden />
      </div>
      <Reveal className={styles.problem}>
        <div className={styles.exchange}>
          <h3>{t("title")}</h3>
          <p className={styles.question}>{t("question")}</p>
          <div className={styles.reply} aria-live="polite" aria-atomic="true">
            <Bot aria-hidden />
            <div key={String(fixed)}>
              <strong>{t(fixed ? "after" : "before")}</strong>
              <p>{t(fixed ? "better" : "original")}</p>
            </div>
          </div>
          <button type="button" onClick={() => setFixed((value) => !value)}>
            {t(fixed ? "undo" : "toggle")}
            {fixed ? (
              <RotateCcw size={19} aria-hidden />
            ) : (
              <ArrowRight size={19} aria-hidden />
            )}
          </button>
        </div>
        <div className={styles.policy} data-fixed={fixed}>
          <h3>{t("policy")}</h3>
          <dl>
            {(["deadline", "condition"] as const).map((key, i) => (
              <div key={key}>
                <dt>{t(key)}</dt>
                <dd>
                  {t(i ? "yes" : "days")} <Verdict aria-hidden />
                </dd>
              </div>
            ))}
          </dl>
          <p role="status">{t(fixed ? "right" : "wrong")}</p>
        </div>
      </Reveal>
    </section>
  );
}
