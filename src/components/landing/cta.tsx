import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import styles from "./home.module.css";

export function CtaBand() {
  const t = useTranslations();
  return (
    <section className={styles.wrap} id="contacto" tabIndex={-1}>
      <div className={styles.band}>
        <div>
          <p className="mb-3 font-semibold">{t("nav.contact")}</p>
          <h2>{t("cta.title")}</h2>
        </div>
        <Button asChild size="pill" className={styles.primary}>
          <Link href="/login">
            {t("cta.open")}
            <ArrowUpRight aria-hidden />
          </Link>
        </Button>
      </div>
    </section>
  );
}
