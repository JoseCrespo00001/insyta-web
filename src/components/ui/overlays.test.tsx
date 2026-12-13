import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { Dialog, DialogContent, DialogTitle } from "./dialog";
import { Sheet, SheetContent, SheetTitle } from "./sheet";

it.each(["menú", "diálogo"])(
  "permite cerrar el %s con un control táctil y con Escape",
  (kind) => {
    const change = vi.fn();
    render(
      kind === "menú" ? (
        <Sheet open onOpenChange={change}>
          <SheetContent aria-describedby={undefined}>
            <SheetTitle>Menú</SheetTitle>
          </SheetContent>
        </Sheet>
      ) : (
        <Dialog open onOpenChange={change}>
          <DialogContent aria-describedby={undefined}>
            <DialogTitle>Proyecto</DialogTitle>
          </DialogContent>
        </Dialog>
      ),
    );
    const close = screen.getByRole("button", { name: "Cerrar" });
    expect(close).toHaveClass("size-11");
    expect(screen.getByRole("dialog")).toHaveClass("overflow-y-auto");
    fireEvent.click(close);
    expect(change).toHaveBeenCalledWith(false);
    change.mockClear();
    fireEvent.keyDown(close, { key: "Escape" });
    expect(change).toHaveBeenCalledWith(false);
  },
);
