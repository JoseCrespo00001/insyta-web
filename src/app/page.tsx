import { getTranslations } from "next-intl/server";
import { Navbar } from "@/components/landing/navbar";
import { Hero } from "@/components/landing/hero";
import { Problem } from "@/components/landing/problem";
import { Proof } from "@/components/landing/proof";
import { ReturnCalculator } from "@/components/landing/return-calculator";
import { HowItWorks } from "@/components/landing/how-it-works";
import { Faq } from "@/components/landing/faq";
import { CtaBand } from "@/components/landing/cta";
import { Footer } from "@/components/landing/footer";
import styles from "@/components/landing/home.module.css";

export async function generateMetadata() {
  const t = await getTranslations("hero");
  return { title: t("pageTitle"), description: t("subtitle") };
}

export default function HomePage() {
  return (
    <div className={styles.home}>
      <Navbar />
      <main>
        <Hero />
        <Problem />
        <HowItWorks />
        <Proof />
        <ReturnCalculator />
        <Faq />
        <CtaBand />
      </main>
      <Footer />
    </div>
  );
}
