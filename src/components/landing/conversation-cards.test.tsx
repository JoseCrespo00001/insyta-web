import { fireEvent, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { expect, it, vi } from "vitest";

import { CONVERSATIONS } from "@/lib/landing/conversations";
import { ConversationCards } from "./conversation-cards";

it("recorre las muestras y abre la evidencia de la conversación visible", () => {
  const onSelect = vi.fn();
  render(
    <NextIntlClientProvider locale="es" messages={{}} timeZone="UTC">
      <ConversationCards onSelect={onSelect} />
    </NextIntlClientProvider>,
  );
  const next = screen.getByRole("button", { name: "Conversación siguiente" });
  for (const sample of CONVERSATIONS) {
    expect(screen.getByText(sample.name)).toBeVisible();
    expect(screen.getByText(sample.score)).toBeVisible();
    const mark = screen.getByText(/.+/, { selector: "mark" });
    expect(
      sample.chat.some(
        (turn) =>
          turn.from === "agente" && turn.text.includes(mark.textContent!),
      ),
    ).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: /Ver evidencia/ }));
    expect(onSelect).toHaveBeenLastCalledWith(sample);
    fireEvent.click(next);
  }
  expect(screen.getByText("90 días")).toBeVisible();
  expect(onSelect).toHaveBeenCalledTimes(CONVERSATIONS.length);
});

it("conserva el detalle sincronizado al retroceder desde el primer ejemplo en inglés", () => {
  const onSelect = vi.fn();
  render(
    <NextIntlClientProvider locale="en" messages={{}} timeZone="UTC">
      <ConversationCards onSelect={onSelect} selectedId={CONVERSATIONS[0].id} />
    </NextIntlClientProvider>,
  );
  expect(screen.getByText("90 days")).toBeVisible();
  expect(screen.getByRole("button", { name: /View evidence/ })).toHaveAttribute(
    "aria-expanded",
    "true",
  );
  fireEvent.click(
    screen.getByRole("button", { name: "Previous conversation" }),
  );
  expect(screen.getByText("Purchase confirmed")).toBeVisible();
  expect(onSelect).toHaveBeenCalledWith(CONVERSATIONS.at(-1));
});
