import Link from "next/link";
import { ArrowUp, ArrowUpRight } from "lucide-react";
import { useTranslations } from "next-intl";
import { Reveal } from "./reveal";
import styles from "./home.module.css";

export function Footer() {
  const t = useTranslations("nav");
  const faq = useTranslations("faq");
  return (
    <footer className={styles.wrap}>
      <Reveal className={styles.footerMain}>
        <a href="#inicio" className={styles.wordmark} aria-label={t("top")}>
          Insyta
        </a>
        <div className={styles.footerContact}>
          <h2>{t("contact")}</h2>
          <a href="mailto:info@insyta.space">
            info@insyta.space
            <ArrowUpRight aria-hidden size="1em" />
          </a>
        </div>
      </Reveal>
      <div className={styles.footerLinks}>
        <span>© {new Date().getFullYear()} Insyta</span>
        <a href="#faq">{faq("title")}</a>
        <Link href="/login">{t("login")}</Link>
        <a
          href="#inicio"
          aria-label={t("top")}
          className="grid size-11 place-items-center rounded-full border border-white/20"
        >
          <ArrowUp aria-hidden size={18} />
        </a>
      </div>
    </footer>
  );
}
