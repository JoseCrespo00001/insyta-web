import { fireEvent, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { expect, it, vi } from "vitest";
import es from "../../../messages/es.json";
import en from "../../../messages/en.json";
import { CONVERSATIONS } from "@/lib/landing/conversations";
import { AuditScene } from "./audit-scene";
import { CtaBand } from "./cta";
import { Faq } from "./faq";
import { HowItWorks } from "./how-it-works";
import { Problem } from "./problem";

it.each(["es", "en"])(
  "conecta el resumen y la ayuda con los chats en %s",
  (locale) => {
    const messages = locale === "es" ? es : en;
    render(
      <NextIntlClientProvider
        messages={messages}
        locale={locale}
        timeZone="UTC"
      >
        <AuditScene />
        <Faq />
        <CtaBand />
      </NextIntlClientProvider>,
    );
    expect(screen.getByRole("link", { name: messages.cta.open })).toHaveAttribute(
      "href",
      "/login",
    );
    const scene = screen.getByRole("img", { name: messages.hero.alt });
    for (const value of ["90", "30", String(CONVERSATIONS[0].score)]) {
      expect(scene).toHaveTextContent(value);
      expect(scene).toHaveAccessibleName(new RegExp(value));
    }
    for (const name of [messages.hero.explore, messages.nav.examples]) {
      expect(screen.getByRole("link", { name })).toHaveAttribute(
        "href",
        "#ejemplos",
      );
    }

    const questions = screen.getAllByRole("button", { expanded: false });
    expect(questions).toHaveLength(5);
    fireEvent.click(questions[0]);
    expect(questions[0]).toHaveAttribute("aria-expanded", "true");
    fireEvent.keyDown(questions[0], { key: "ArrowDown" });
    expect(questions[1]).toHaveFocus();
    fireEvent.click(questions[1]);
    expect(questions[0]).toHaveAttribute("aria-expanded", "false");
    expect(
      screen.getByRole("region", { name: messages.faq.formats.q }),
    ).toHaveTextContent("conversation_id");
  },
);

it("permite inspeccionar cada pieza y salir del zoom con Escape", () => {
  render(
    <NextIntlClientProvider messages={es} locale="es" timeZone="UTC">
      <AuditScene />
    </NextIntlClientProvider>,
  );
  const buttons = screen.getAllByRole("button", { pressed: false });
  expect(buttons).toHaveLength(3);
  for (const [i, button] of buttons.entries()) {
    fireEvent.click(button);
    expect(screen.getAllByRole("button", { pressed: true })).toEqual([button]);
    expect(screen.getByRole("status")).toHaveTextContent(
      Object.values(es.hero.details)[i],
    );
  }
  fireEvent.keyDown(buttons[2], { key: "Escape" });
  expect(screen.queryByRole("status")).toBeNull();
  expect(screen.queryByRole("button", { pressed: true })).toBeNull();
});

it("compara la promesa del bot con la corrección y recupera el original", () => {
  render(
    <NextIntlClientProvider messages={es} locale="es" timeZone="UTC">
      <Problem />
    </NextIntlClientProvider>,
  );
  expect(screen.getByText(es.problem.original)).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: es.problem.toggle }));
  expect(screen.getByText(es.problem.better)).toBeVisible();
  expect(screen.getByRole("status")).toHaveTextContent(es.problem.right);
  fireEvent.click(screen.getByRole("button", { name: es.problem.undo }));
  expect(screen.getByRole("status")).toHaveTextContent(es.problem.wrong);
});

function renderWalkthrough() {
  render(
    <NextIntlClientProvider messages={es} locale="es" timeZone="UTC">
      <HowItWorks />
    </NextIntlClientProvider>,
  );
  const film = screen.getByLabelText(es.howItWorks.video) as HTMLVideoElement;
  const pause = vi.spyOn(film, "pause").mockImplementation(() => {});
  const play = vi.spyOn(film, "play").mockResolvedValue(undefined);
  const slider = screen.getByRole("slider", { name: es.howItWorks.seek });
  const chapters = es.howItWorks.steps.map(({ title }) =>
    screen.getByRole("button", { name: new RegExp(title) }),
  );
  function loaded() {
    Object.defineProperty(film, "readyState", {
      value: HTMLMediaElement.HAVE_METADATA,
    });
    fireEvent.loadedMetadata(film);
  }
  return { film, pause, play, slider, chapters, loaded };
}

it("pausa en el último capítulo elegido aunque los metadatos demoren", () => {
  const { film, play, pause, chapters, loaded } = renderWalkthrough();
  expect(film.autoplay).toBe(false);
  expect(film).toHaveAccessibleDescription(/90 días.*30 días con etiqueta/);
  fireEvent.click(chapters[0]);
  fireEvent.click(chapters[2]);
  expect(film.currentTime).toBe(0);
  loaded();
  expect(film.currentTime).toBe(21.8);
  expect(screen.getByRole("button", { pressed: true })).toBe(chapters[2]);
  fireEvent.click(chapters[1]);
  expect(film.currentTime).toBe(12.55);
  fireEvent.click(chapters[0]);
  expect(film.currentTime).toBe(5.3);
  expect(pause).toHaveBeenCalledTimes(4);
  expect(play).not.toHaveBeenCalled();
});

it("sincroniza avance, capítulos, desplazamiento y repetición con el video", () => {
  const { film, play, chapters, slider, loaded } = renderWalkthrough();
  loaded();
  fireEvent.click(screen.getByRole("button", { name: es.howItWorks.play }));
  fireEvent.play(film);
  expect(
    screen.getByRole("button", { name: es.howItWorks.pause }),
  ).toBeVisible();
  film.currentTime = 7;
  fireEvent.timeUpdate(film);
  expect(slider).toHaveValue("7");
  fireEvent.keyDown(slider, { key: "ArrowLeft" });
  expect(film.currentTime).toBe(6);
  expect(screen.getByRole("button", { pressed: true })).toBe(chapters[0]);
  fireEvent.keyDown(slider, { key: "ArrowRight" });
  expect(film.currentTime).toBe(7);
  expect(screen.getByRole("button", { pressed: true })).toBe(chapters[1]);
  fireEvent.change(slider, { target: { value: "15" } });
  expect(film.currentTime).toBe(15);
  expect(screen.getByRole("button", { pressed: true })).toBe(chapters[2]);
  fireEvent.ended(film);
  expect(slider).toHaveValue("24");
  fireEvent.click(screen.getByRole("button", { name: es.howItWorks.restart }));
  expect(film.currentTime).toBe(0);
  expect(play).toHaveBeenCalledTimes(2);
});

it("permite volver a reproducir y mantiene los pasos legibles ante un fallo de red", async () => {
  const { film, play, slider, chapters } = renderWalkthrough();
  const load = vi.spyOn(film, "load").mockImplementation(() => {});
  play.mockRejectedValueOnce(new DOMException("", "NotAllowedError"));
  fireEvent.click(screen.getByRole("button", { name: es.howItWorks.play }));
  expect(await screen.findByRole("alert")).toHaveTextContent(
    es.howItWorks.blocked,
  );
  expect(slider).toBeEnabled();
  fireEvent.click(screen.getByRole("button", { name: es.howItWorks.retry }));
  expect(load).not.toHaveBeenCalled();
  fireEvent.error(film);
  expect(screen.getByRole("alert")).toHaveTextContent(es.howItWorks.error);
  expect(slider).toBeDisabled();
  expect(chapters[2]).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: es.howItWorks.retry }));
  expect(load).toHaveBeenCalledOnce();
  expect(play).toHaveBeenCalledTimes(3);
  expect(slider).toBeEnabled();
});

it("conserva el foco visible al elegir un capítulo con teclado", () => {
  const { film, chapters, loaded } = renderWalkthrough();
  loaded();
  film.scrollIntoView = vi.fn();
  vi.spyOn(film, "getBoundingClientRect").mockReturnValue(
    new DOMRect(0, -300, 320, 240),
  );
  chapters[2].focus();
  fireEvent.click(chapters[2], { detail: 0 });
  expect(chapters[2]).toHaveFocus();
  expect(film.currentTime).toBe(21.8);
  expect(film.scrollIntoView).not.toHaveBeenCalled();
  fireEvent.click(chapters[2], { detail: 1 });
  expect(film.scrollIntoView).toHaveBeenCalledOnce();
});
