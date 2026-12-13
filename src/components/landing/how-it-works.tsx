"use client";

import { useEffect, useRef, useState } from "react";
import {
  ArrowDown,
  Files,
  ListChecks,
  Pause,
  Play,
  RotateCcw,
  ScanLine,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { Reveal } from "./reveal";
import styles from "./home.module.css";

// El inicio activa la tarjeta. El salto manual muestra el plano ya compuesto.
const steps = [
  { start: 0, still: 5.3, Icon: Files, id: "integraciones" },
  { start: 7, still: 12.55, Icon: ScanLine, id: "producto" },
  { start: 15, still: 21.8, Icon: ListChecks },
];

function clock(seconds: number) {
  return `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;
}

export function HowItWorks() {
  const t = useTranslations("howItWorks");
  const video = useRef<HTMLVideoElement>(null);
  const pendingSeek = useRef<number | null>(null);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(24);
  const [playing, setPlaying] = useState(false);
  const [ended, setEnded] = useState(false);
  const [issue, setIssue] = useState<"error" | "blocked" | null>(null);
  const action = issue
    ? "retry"
    : playing
      ? "pause"
      : ended
        ? "restart"
        : "play";
  const Control = issue || ended ? RotateCcw : playing ? Pause : Play;
  const step = steps.filter((chapter) => chapter.start <= time).length - 1;

  useEffect(() => {
    const film = video.current;
    if (!film) return;
    // La precarga puede terminar antes de que React hidrate los controles.
    if (film.error) setIssue("error");
    if (Number.isFinite(film.duration)) setDuration(film.duration);
    if (typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting && !film.paused) film.pause();
    });
    observer.observe(film);
    return () => observer.disconnect();
  }, []);

  function seek(seconds: number) {
    const film = video.current;
    if (!film) return;
    setEnded(false);
    setTime(seconds);
    // Si aún falta el índice del video, gana el último salto solicitado.
    if (film.readyState === HTMLMediaElement.HAVE_NOTHING) {
      pendingSeek.current = seconds;
      if (film.networkState === HTMLMediaElement.NETWORK_IDLE) {
        film.preload = "auto";
        film.load();
      }
      return;
    }
    pendingSeek.current = null;
    film.currentTime = seconds;
  }

  function syncTime() {
    const film = video.current;
    if (film && pendingSeek.current === null) setTime(film.currentTime);
  }

  function toggle() {
    const film = video.current;
    if (!film) return;
    if (!film.paused) return film.pause();
    if (issue === "error") film.load();
    setIssue(null);
    if (film.ended || ended) seek(0);
    film.play().catch((error) => {
      if (error.name === "AbortError") return;
      setPlaying(false);
      setIssue(film.error ? "error" : "blocked");
    });
  }

  return (
    <section className={styles.wrap} id="como-funciona" tabIndex={-1}>
      <div className={styles.sectionHeading}>
        <h2>{t("title")}</h2>
        <ArrowDown aria-hidden />
      </div>
      <Reveal className={styles.walkthrough}>
        <div className={styles.player}>
          <video
            id="audit-film"
            ref={video}
            muted
            playsInline
            preload="metadata"
            aria-label={t("video")}
            aria-describedby="audit-steps"
            src="/images/audit/audit.mp4"
            poster="/images/audit/cover.webp"
            onLoadedMetadata={(event) => {
              const length = event.currentTarget.duration;
              if (Number.isFinite(length)) setDuration(length);
              if (pendingSeek.current !== null) seek(pendingSeek.current);
            }}
            onPlay={() => {
              setPlaying(true);
              setEnded(false);
            }}
            onPause={() => setPlaying(false)}
            onEnded={() => {
              setPlaying(false);
              setEnded(true);
              setTime(duration);
            }}
            onError={() => {
              setPlaying(false);
              setIssue("error");
            }}
            onTimeUpdate={syncTime}
            onSeeked={syncTime}
          />
          <div className={styles.controls}>
            <button
              type="button"
              onClick={toggle}
              aria-controls="audit-film"
              aria-label={t(action)}
              title={t(action)}
            >
              <Control aria-hidden size={21} />
            </button>
            <input
              type="range"
              min="0"
              max={duration}
              step="0.05"
              value={time}
              disabled={issue === "error"}
              aria-controls="audit-film"
              aria-label={t("seek")}
              aria-valuetext={t("position", {
                time: clock(time),
                duration: clock(duration),
              })}
              onKeyDown={(event) => {
                // El puntero mantiene la precisión de los fotogramas. Cada flecha avanza un segundo.
                if (event.key !== "ArrowLeft" && event.key !== "ArrowRight")
                  return;
                event.preventDefault();
                const delta = event.key === "ArrowLeft" ? -1 : 1;
                seek(Math.min(duration, Math.max(0, time + delta)));
              }}
              onChange={(event) => seek(event.currentTarget.valueAsNumber)}
            />
            <span aria-hidden>
              {clock(time)} / {clock(duration)}
            </span>
          </div>
          {issue && <p role="alert">{t(issue)}</p>}
        </div>
        <ol className={styles.steps} id="audit-steps">
          {steps.map(({ Icon, still, id }, i) => (
            <li key={i} id={id}>
              <button
                type="button"
                disabled={issue === "error"}
                aria-controls="audit-film"
                aria-pressed={step === i}
                onClick={(event) => {
                  const film = video.current;
                  if (!film) return;
                  film.pause();
                  seek(still);
                  // Con teclado o lector de pantalla, mantené visible el capítulo enfocado.
                  if (event.detail === 0) return;
                  const rect = film.getBoundingClientRect();
                  if (rect.top < 0 || rect.bottom > window.innerHeight) {
                    film.scrollIntoView({
                      block: "nearest",
                      behavior: "instant",
                    });
                  }
                }}
              >
                <Icon aria-hidden size={28} strokeWidth={1.65} />
                <span>
                  <strong>{t(`steps.${i}.title`)}</strong>
                  {t(`steps.${i}.description`)}
                </span>
                <span aria-hidden>0{i + 1}</span>
              </button>
            </li>
          ))}
        </ol>
      </Reveal>
    </section>
  );
}
