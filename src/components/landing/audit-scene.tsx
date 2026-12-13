"use client";

import { useId, useState } from "react";
import { ArrowUpRight, Minus, Plus, RotateCcw } from "lucide-react";
import { useTranslations } from "next-intl";
import { CONVERSATIONS } from "@/lib/landing/conversations";
import styles from "./audit-scene.module.css";

const layers = ["chat", "rule", "review"] as const;
type Layer = (typeof layers)[number];

export function AuditScene() {
  const t = useTranslations("hero");
  const [play, setPlay] = useState(0);
  const [selected, setSelected] = useState<Layer | null>(null);
  const id = useId();
  const values = [t("reply"), t("rule"), CONVERSATIONS[0].score + "/100"];

  return (
    <div
      className={styles.scene}
      onKeyDown={(event) => {
        if (event.key === "Escape") setSelected(null);
      }}
    >
      <div className={styles.stage} data-zoom={selected}>
        <svg
          key={play}
          viewBox="0 0 600 490"
          role="img"
          aria-label={t("alt")}
          className={styles.art}
        >
          <title>{t("alt")}</title>
          <defs>
            <linearGradient id={id} x2="90%" y2="80%">
              <stop stopColor="var(--lime)" />
              <stop offset=".5" stopColor="var(--lilac)" />
              <stop offset="1" stopColor="var(--lime)" />
            </linearGradient>
          </defs>
          <g fill="none" stroke={`url(#${id})`} strokeWidth="1.45">
            {[0, 1, 2, 3, 4].map((n) => (
              <ellipse
                key={n}
                cx="232"
                cy="244"
                rx={200 + n * 13}
                ry={179 + n * 12}
                opacity={0.22 - n * 0.037}
                transform="rotate(39 232 244)"
              />
            ))}
            <path
              d="M84 110v260M300 92h138M311 244h146M310 390h149"
              strokeDasharray="3 7"
              opacity=".8"
            />
            <path
              className={styles.trace}
              d="M390 92H212V244H419M212 244V390H411"
              strokeWidth="3"
              pathLength="1"
            />
            {[92, 244, 390].map((y, i) => (
              <g key={y}>
                <circle
                  cx={i === 1 ? 364 : 350}
                  cy={y}
                  r="7"
                  fill="var(--forest)"
                />
                <circle
                  cx={i === 1 ? 364 : 350}
                  cy={y}
                  r="3"
                  fill="var(--lime)"
                />
              </g>
            ))}
          </g>
          {layers
            .map((layer, i) => (
              <g key={layer} className={styles.piece} data-layer={layer}>
                <image
                  href={`/images/audit/${layer}.webp`}
                  width="414"
                  height="276"
                  x={0}
                  y={i * 133 - 25}
                />
              </g>
            ))
            .reverse()}
        </svg>
        {layers.map((layer, i) => (
          <button
            key={layer}
            type="button"
            data-panel={layer}
            className={styles.panel}
            aria-pressed={selected === layer}
            aria-label={t("zoom", {
              layer: t(`labels.${layer}`),
              value: values[i],
            })}
            onClick={() => setSelected(selected === layer ? null : layer)}
          >
            <span>{t(`labels.${layer}`)}</span>
            <strong>{values[i]}</strong>
            {selected === layer ? <Minus aria-hidden /> : <Plus aria-hidden />}
          </button>
        ))}
        {selected && (
          <p className={styles.detail} key={selected} role="status">
            {t(`details.${selected}`)}
          </p>
        )}
      </div>
      <div className={styles.controls}>
        <span>{t("sample")}</span>
        <button
          type="button"
          onClick={() => {
            setSelected(null);
            setPlay((value) => value + 1);
          }}
          title={t("replay")}
          aria-label={t("replay")}
        >
          <RotateCcw size={18} aria-hidden />
        </button>
        <a href="#ejemplos">
          {t("explore")}
          <ArrowUpRight size={18} aria-hidden />
        </a>
      </div>
    </div>
  );
}
