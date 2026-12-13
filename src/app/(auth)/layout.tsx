import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";

import styles from "./auth-layout.module.css";

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className={styles.access}>
      <header className={styles.header}>
        <Link
          href="/"
          className={styles.brand}
          aria-label="Insyta, volver al inicio"
        >
          Insyta
        </Link>
      </header>
      <aside className={styles.intro} aria-hidden="true">
        <div className={styles.scene}>
          <svg className={styles.orbit} viewBox="0 0 640 480" fill="none">
            <g stroke="currentColor" strokeWidth="1">
              <ellipse
                cx="320"
                cy="240"
                rx="315"
                ry="145"
                transform="rotate(-22 320 240)"
              />
              <ellipse
                cx="320"
                cy="240"
                rx="300"
                ry="172"
                transform="rotate(23 320 240)"
                strokeDasharray="3 7"
              />
            </g>
            <circle cx="36" cy="316" r="5" fill="var(--lilac)" />
            <circle cx="560" cy="104" r="5" fill="var(--lime)" />
            <path
              d="M0 -23 Q2 -2 20 0 Q2 2 0 23 Q-2 2 -20 0 Q-2 -2 0 -23Z"
              fill="var(--lilac)"
              transform="translate(139 84) rotate(12)"
            />
            <path
              d="M0 -22 Q2 -2 19 0 Q2 2 0 22 Q-2 2 -19 0 Q-2 -2 0 -22Z"
              fill="var(--lime)"
              transform="translate(536 371) rotate(-10)"
            />
          </svg>
          <Image
            src="/images/login.webp"
            width={1440}
            height={1080}
            alt=""
            unoptimized
            className={styles.bubbles}
          />
        </div>
        <p className={styles.statement}>
          Cada conversación <span>cuenta.</span>
        </p>
      </aside>
      <main className={styles.panel}>
        <div className={styles.form}>{children}</div>
      </main>
    </div>
  );
}
