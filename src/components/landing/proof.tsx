import { useTranslations } from "next-intl";
import {
  ArrowUpRight,
  ArrowDown,
  Fingerprint,
  FlaskConical,
} from "lucide-react";
import { Reveal } from "./reveal";
import home from "./home.module.css";
import styles from "./story.module.css";

export function Proof() {
  const t = useTranslations("proof");
  return (
    <section id="prueba" className={home.wrap} tabIndex={-1}>
      <div className={home.sectionHeading}>
        <h2>{t("title")}</h2>
        <ArrowDown aria-hidden />
      </div>
      <div className={styles.proof}>
        <Reveal className={styles.market}>
          <h3>{t("now")}</h3>
          <p>{t("why")}</p>
          <strong>{t("size")}</strong>
          <p>{t("scope")}</p>
          <a
            href="https://www.grandviewresearch.com/industry-analysis/conversational-ai-market-report"
            rel="noreferrer"
            target="_blank"
          >
            Grand View Research <ArrowUpRight size={18} aria-hidden />
          </a>
        </Reveal>
        <Reveal delay={0.08}>
          <FlaskConical aria-hidden />
          <h3>{t("test")}</h3>
          <p>{t("method")}</p>
          <a href="#ejemplos">
            {t("examples")} <ArrowUpRight size={18} aria-hidden />
          </a>
        </Reveal>
        <Reveal delay={0.14}>
          <Fingerprint aria-hidden />
          <h3>{t("us")}</h3>
          <p>{t("reason")}</p>
          <a href="#contacto">
            {t("pilot")} <ArrowUpRight size={18} aria-hidden />
          </a>
        </Reveal>
      </div>
    </section>
  );
}
