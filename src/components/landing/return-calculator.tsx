"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Calculator, RotateCcw } from "lucide-react";
import { Reveal } from "./reveal";
import home from "./home.module.css";
import styles from "./story.module.css";

const defaults = { hours: 20, rate: 15, cost: 100 };
const fields = [
  { id: "hours", max: 160, step: 1 },
  { id: "rate", max: 100, step: 1 },
  { id: "cost", max: 1000, step: 5 },
] as const;

export function ReturnCalculator() {
  const t = useTranslations("savings");
  const locale = useLocale();
  const [values, setValues] = useState(defaults);
  const { hours, rate, cost } = values;
  const gross = hours * rate;
  const net = gross - cost;
  const format = new Intl.NumberFormat(locale === "es" ? "es-AR" : "en-US");
  const money = (value: number) => "USD " + format.format(value);
  return (
    <section className={home.wrap} id="retorno" tabIndex={-1}>
      <div className={home.sectionHeading}>
        <h2>{t("title")}</h2>
        <Calculator aria-hidden />
      </div>
      <Reveal className={styles.calculator}>
        <div className={styles.inputs}>
          <div className="flex items-center justify-between gap-3">
            <h3>{t("example")}</h3>
            <button
              type="button"
              onClick={() => setValues(defaults)}
              aria-label={t("reset")}
              title={t("reset")}
            >
              <RotateCcw size={18} aria-hidden />
            </button>
          </div>
          {fields.map(({ id, max, step }) => {
            const display =
              id === "hours" ? values[id] + " h" : money(values[id]);
            return (
              <label key={id}>
                <span>{t(id)}</span>
                <strong>{display}</strong>
                <input
                  type="range"
                  min={0}
                  max={max}
                  step={step}
                  value={values[id]}
                  aria-label={t(id)}
                  aria-valuetext={display}
                  onChange={(event) =>
                    setValues({
                      ...values,
                      [id]: event.currentTarget.valueAsNumber,
                    })
                  }
                />
              </label>
            );
          })}
        </div>
        <div className={styles.balance} aria-live="polite" aria-atomic="true">
          <h3>{t(net < 0 ? "loss" : "net")}</h3>
          <strong>{money(Math.abs(net))}</strong>
          <div aria-hidden className={styles.meter}>
            <span style={{ flexGrow: gross }} />
            <span style={{ flexGrow: cost }} />
          </div>
          <p>{t("formula", { gross: money(gross), cost: money(cost) })}</p>
          <div>
            {cost === 0
              ? t("free")
              : rate === 0
                ? t("zero")
                : t("threshold", {
                    hours: Math.ceil(cost / rate),
                  })}
          </div>
        </div>
      </Reveal>
      <p className={styles.note}>{t("note")}</p>
    </section>
  );
}
