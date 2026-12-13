import { fireEvent, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { expect, it } from "vitest";
import messages from "../../../messages/es.json";
import { ReturnCalculator } from "./return-calculator";

function setup() {
  render(
    <NextIntlClientProvider messages={messages} locale="es" timeZone="UTC">
      <ReturnCalculator />
    </NextIntlClientProvider>,
  );
  return (name: RegExp, value: number) =>
    fireEvent.change(screen.getByRole("slider", { name }), {
      target: { value },
    });
}

it("calcula el valor neto y permite volver a los importes del ejemplo", () => {
  const change = setup();
  expect(screen.getByText("USD 200")).toBeVisible();
  expect(screen.getByText(/7 horas completas/)).toBeVisible();
  change(/Horas de revisión/, 0);
  expect(screen.getByText("Costo mensual sin cubrir")).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Restablecer ejemplo" }));
  expect(screen.getByText("USD 200")).toBeVisible();
});
it("admite costo por hora cero y auditoría gratuita", () => {
  const change = setup();
  change(/Costo por hora/, 0);
  expect(screen.getByText(/Ingresá un costo/)).toBeVisible();
  change(/Costo total/, 0);
  expect(screen.getByText(/Con costo cero/)).toBeVisible();
  expect(screen.queryByText(/NaN|Infinity/)).toBeNull();
});

it("mantiene el umbral como número aunque supere el máximo de horas del control", () => {
  const change = setup();
  change(/Costo por hora/, 1);
  change(/Costo total/, 1000);
  expect(screen.getByText(/1[.,]?000 horas completas/)).toBeVisible();
});
